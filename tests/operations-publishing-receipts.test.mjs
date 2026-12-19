import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {checkLocalPosts,checkPostResult} from '../operations-service/web-posting-receipts.js';

const origin='http://127.0.0.1:18441';
const options={origin,publishSamples:true};
const path='publishing/receipts',records='publishing/records';
const task=(fields={})=>({id:randomUUID(),action:'direct',account:'sample-orbit-th',revision:0,
  source:'generated',item:'g-bag',durationMs:4000,ai:true,...fields});
const check=id=>({id,action:'review'});
const remove=post=>({id:randomUUID(),action:'remove',target:post.id,publishId:post.publishId});
async function ready(t,adsSamples=false){
  const f=await fixture(t,{...options,adsSamples}),web=await f.website();
  const post=async (input,status=200,headers=web)=>(await f.request(path,headers,input,status)).data;
  const history=async(headers=web)=>(await f.request(records,headers)).data;
  return {f,web,post,history};
}

test('194/203: publication receipts are restricted to a signed-in, loopback publishing exercise',async t=>{
  for(const flags of [{origin},{publishSamples:true},{...options,fixtureMode:false}]){
    const f=await fixture(t,flags),web=await f.website();
    await f.request(records,web,undefined,404);
    await f.request(path,web,task(),404);
    assert.equal((await f.db.query("SELECT to_regclass('operations_publish_receipts') AS n")).rows[0].n,null);
  }
  const {f,web,post,history}=await ready(t);
  const device=await f.device();
  await f.request(records,{origin},undefined,401);
  await f.request('device/'+records,device,undefined,404);
  await f.request('device/'+path,device,task(),404);
  await post(task(),401,{origin});
  await post(task(),403,{...web,origin:'https://not-allowed.invalid'});
  await post(task(),403,device);
  await post(undefined,404);
  await f.request(records,web,task(),404);
  assert.deepEqual(await history(),{sample:true,local:[],rows:[]});
  f.advance(86400001);
  await post(task(),401);
});

test('194/196/197/203: explicit mock duration only applies to new requests for this connected profile',async t=>{
  const {f,web,post,history}=await ready(t);
  const schedule=(row,status=200)=>f.request('publishing/times',web,row,status);
  const create=()=>({key:randomUUID(),account:'sample-orbit-th',revision:0,zone:'TH',
    value:'2026-12-15T08:00',instant:Date.UTC(2026,11,15,1),durationMs:4000});
  const saved=task(),scheduled=create();
  const receipt=await post(saved);
  await schedule(scheduled);
  await f.db.query('UPDATE operations_publish_samples SET max_video_seconds=3 WHERE profile_key=$1',[saved.account]);
  const profiles=async()=>(await f.request('publishing/accounts',web)).data.accounts;
  assert.equal((await profiles()).find(p=>p.key===saved.account).maxVideoSeconds,3);
  for(const action of ['direct','inbox']){
    const row=task({action,ai:action==='inbox'?null:true,durationMs:3001,source:'upload',item:null});
    await post(row,400);
    await post({...row,durationMs:3000});
  }
  await schedule(create(),400);
  await schedule({...create(),durationMs:3001},400);
  assert.equal((await schedule()).data.items.length,1);
  assert.equal((await history()).local.length,3);
  await schedule({...create(),durationMs:3000});
  await schedule({...create(),account:'sample-orbit-us'});
  await post(task({account:'sample-orbit-us'}));
  assert.deepEqual(await post(saved),receipt);
  await schedule(scheduled);
  const change=async(action,revision)=>f.request('publishing/connection',web,{action,key:saved.account,revision});
  await change('disconnect',0);await change('connect',1);
  assert.equal((await profiles()).find(p=>p.key===saved.account).maxVideoSeconds,undefined);
  assert.deepEqual(await post(check(saved.id)),receipt);
});

test('194/197/203: direct and inbox checkpoints, strict fields, AI disclosure and identity changes',async t=>{
  const {f,web,post,history}=await ready(t);
  for(const fields of [{id:'bad'},{source:'file'},{action:'live'},{revision:-1},{durationMs:2999},
    {durationMs:600001},{source:'upload'},{caption:'do not retain'},{videoId:'client'},
    {name:'private.mov'},{cover:'blob:not-persisted'},{ai:false},{ai:'true'},{action:'inbox'},
    {action:'inbox',ai:false},{source:'assets',item:'a-flask',ai:false}]){
    await post(task(fields),400);
  }
  await post(task({item:'g-archived'}),404);
  await post(task({item:'g-marked'}),409);
  await post(task({account:'missing'}),409);
  await post(task({account:'sample-travel'}),409);
  assert.deepEqual((await history()).local,[]);
  const generated=task(),inbox=task({action:'inbox',ai:null});
  const direct=await post(generated);
  assert.equal(checkPostResult(direct,generated,generated),'recorded');
  assert.match(direct.post.videoId,/^sample-video-/);
  assert.notEqual(direct.post.publishId,direct.post.videoId);
  f.advance(1);
  const draft=await post(inbox);
  assert.equal(draft.post.videoId,null);
  assert.equal(draft.post.ai,null);
  assert.match(draft.post.publishId,/^sample-publish-/);
  assert.deepEqual((await history()).local,[draft.post,direct.post]);
  for(const ai of [true,false]){
    const upload=await post(task({source:'upload',item:null,ai,durationMs:ai?600000:3000}));
    assert.equal(upload.post.ai,ai);
  }
  const asset=await post(task({source:'assets',item:'a-bag',ai:false}));
  assert.equal(asset.post.ai,false);
  const before=await history();
  assert.doesNotMatch(JSON.stringify(before.local),/username|displayName|caption|name|file|blob:|cover|url|sample_orbit/);
  await f.request('publishing/connection',web,{action:'disconnect',key:generated.account,revision:0});
  await post(task(),409);
  assert.deepEqual((await history()).local,before.local.map(r=>({...r,disconnected:true})));
  assert.deepEqual(await post(check(generated.id)),direct);
  await f.request('publishing/connection',web,{action:'connect',key:generated.account,revision:1});
  assert.deepEqual((await history()).local,before.local);
  await post(task(),409);
  const fresh=await post(task({revision:2}));
  assert.equal(fresh.post.revision,2);
});

test('197/202/203: reviewing a lost reply fences late requests, deleting one post clears both IDs but no ads or schedules',async t=>{
  const {f,web,post,history}=await ready(t,true);
  const initial=await history();
  assert.ok(initial.rows.some(r=>r.eligible));
  const schedule=(await f.request('publishing/times',web)).data.items;
  const never=task();
  const stop=await post(check(never.id));
  assert.equal(checkPostResult(stop,never),'notApplied');
  await post(never,409);
  const a=task(),b=task({action:'inbox',ai:null});
  const [one,retry]=await Promise.all([post(a),post(a)]);
  assert.deepEqual(one,retry);
  const second=await post(b);
  assert.deepEqual(await post(check(a.id)),one);
  await post({...a,item:'g-lamp'},409);
  const deletion=remove(one.post);
  const prevented=remove(second.post);
  await post(check(prevented.id));
  await post(prevented,409);
  await post({...deletion,target:b.id},409);
  await post({...deletion,target:initial.rows[0].key},400);
  await post({...deletion,publishId:'real-id'},400);
  assert.equal((await history()).local.length,2);
  const result=await post(deletion);
  assert.equal(checkPostResult(result,deletion,deletion),'removed');
  assert.deepEqual(await post(check(deletion.id)),result);
  assert.deepEqual(await post(deletion),result);
  await post({...deletion,id:randomUUID()},409);
  await post(a,409);
  assert.equal((await post(check(a.id))).state,'gone');
  assert.deepEqual((await history()).local,[second.post]);
  assert.deepEqual((await history()).rows,initial.rows);
  assert.deepEqual((await f.request('publishing/times',web)).data.items,schedule);
  const stored=JSON.stringify((await f.db.query('SELECT * FROM operations_publish_receipts')).rows);
  assert.ok(!stored.includes(one.post.publishId)&&!stored.includes(one.post.videoId));
  await f.restart();
  const session=await f.website();
  assert.deepEqual((await history(session)).local,[second.post]);
  assert.deepEqual(await post(check(deletion.id),200,session),result);
  await post(a,409,session);
});

test('203: partial, unrelated, repeated or inconsistent history can never confirm an operation',()=>{
  const request=task(),profiles=new Set([request.account]);
  const row={...request,at:1000,publishId:'sample-publish-0123456789abcdef',videoId:'sample-video-0123456789abcdef'};
  const reply={sample:true,state:'recorded',id:request.id,post:row};
  assert.equal(checkPostResult(reply,request,request),'recorded');
  assert.deepEqual(checkLocalPosts([row],profiles),[row]);
  for(const invalid of [{videoId:null},{ai:false},{publishId:row.videoId},{at:-1},{action:'inbox'},{durationMs:600001}]){
    assert.throws(()=>checkPostResult({...reply,post:{...row,...invalid}},request,request),/核对/);
    assert.throws(()=>checkLocalPosts([{...row,...invalid}],profiles),/核对/);
  }
  assert.throws(()=>checkLocalPosts([row,{...row,id:randomUUID()}],profiles),/核对/);
  assert.throws(()=>checkLocalPosts([row],new Set()),/核对/);
  for(const bad of [{id:randomUUID()},{state:'notApplied'},{sample:false},{post:{...row,revision:1}},
    {post:{...row,account:'different'}},{post:{...row,id:randomUUID()}}])
    assert.throws(()=>checkPostResult({...reply,...bad},request,request),/核对/);
});
