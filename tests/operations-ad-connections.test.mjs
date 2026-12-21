import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {adReport} from '../operations-service/web-ad-model.js';
import {checkAdScope,verifyAdChoices,checkedAdResult} from '../operations-service/web-ad-connections.js';
import {createAdConnections} from '../operations-service/advertising-connections.mjs';
import {readCenter} from '../operations-service/web-bc-model.js';
import {checkDirectory,freshGroup,ruleDraft} from '../operations-service/web-rule-model.js';

const origin='http://127.0.0.1:18441';
const route='advertising/connection',options={origin,adsSamples:true,publishSamples:true};
const all=['8101','8102','8103','8104'];
const begin=revision=>({revision,action:'begin'});
const confirm=({id,revision},accounts)=>({id,revision,action:'confirm',accounts});
const drop=(account,revision)=>({account,revision,action:'disconnect'});
async function sample(t) {
  const f=await fixture(t,options);
  const web=await f.website(),second=await f.website();
  const post=async(input,status=200,headers=web)=>(await f.request(route,headers,input,status)).data;
  const get=async(part,input,rev=0,status=200)=>(await f.request('advertising/'+part,
    {...web,'x-xinggui-sample-revision':String(rev)},input,status)).data;
  const report=async(account='')=>{
    const input={account,period:'14'};
    const data=await get('report',input);
    return data.disconnected?data:adReport(data,input);
  };
  const scope=async()=>(await f.request('overview',web)).data.sampleAdScope;
  return {f,web,second,post,get,scope,report};
}

test('182: consent exists only for local ad fixtures and authenticated websites',async t=>{
  for(const flags of [{origin,publishSamples:true},{origin,adsSamples:true,fixtureMode:false},{adsSamples:true}]){
    const f=await fixture(t,flags),web=await f.website();
    await f.request(route,web,begin(0),404);
    assert.equal((await f.request('overview',web)).data.sampleAdScope,undefined);
    assert.equal((await f.db.query("SELECT to_regclass('operations_ad_sample_scope') AS n")).rows[0].n,null);
  }
  const {f,web,post,scope}=await sample(t);
  const device=await f.device();
  await post(begin(0),401,{origin});
  await post(begin(0),403,{...web,origin:'https://other.invalid'});
  await post(begin(0),403,device);
  await f.request('device/'+route,device,begin(0),404);
  assert.equal((await f.request('device/overview',device)).data.sampleAdScope,undefined);
  await post(undefined,404);
  for(const bad of [{},null,{...begin(0),redirect:'https://example.invalid'},begin('0'),begin(-1),{action:'connect',revision:0,code:'ignored'}])
    await post(bad,400);
  assert.deepEqual(await scope(),{revision:0,ids:all});
  f.advance(86400001);
  await post(begin(0),401);
});

for(const action of ['confirm','disconnect']){
  test('182/193: '+action+' rolls back if its deadline is reached during the account update',async t=>{
    const {f,post}=await sample(t);
    const ticket=await post(begin(0));
    const connecting=action==='confirm';
    const input=connecting?confirm(ticket,['8201']):drop('8101',0);
    f.advance((connecting?3600000:86400000)-1);
    const another=await f.website();
    const transaction=f.db.transaction.bind(f.db);
    let writes=0;
    t.mock.method(f.db,'transaction',fn=>transaction(tx=>fn({...tx,async query(...args){
      const result=await tx.query(...args);
      if(String(args[0]).includes('UPDATE operations_ad_sample_scope')&&++writes===1)f.advance(1);
      return result;
    }})));
    const denied=await post(input,connecting?409:401);
    assert.equal(writes,1);
    assert.deepEqual(Object.keys(denied),['error']);
    const read=async()=>(await f.request('overview',another)).data.sampleAdScope;
    const expected={revision:0,ids:all};
    assert.deepEqual(await read(),expected);
    if(connecting)await post(input,409);
    await f.restart();
    assert.deepEqual(await read(),expected);
    const retry=connecting?confirm(await post(begin(0),200,another),['8201']):input;
    await post(retry,200,another);
    assert.deepEqual(await read(),{revision:1,ids:connecting?[...all,'8201']:all.slice(1)});
  });
}

test('182: reject expired consent, switch of session, cancellation and duplicate confirmation',async t=>{
  const {post,scope,second,f}=await sample(t);
  const pending=await post(begin(0));
  assert.equal(pending.expires,Date.UTC(2026,11,15,1));
  assert.equal(pending.choices.length,5);
  assert.doesNotMatch(JSON.stringify(pending),/token|secret|digest|oauth/);
  await post(confirm(pending,['8201']),403,second);
  const cancel={action:'cancel',id:pending.id,revision:0};
  assert.equal((await post(cancel)).canceled,true);
  await post(confirm(pending,['8201']),409);
  for(const items of [[],[1],['8105'],['8201','8201'],null])await post(confirm(await post(begin(0)),items),400);
  const timeout=await post(begin(0));
  f.advance(3600000);
  await post(confirm(timeout,['8201']),409);
  assert.deepEqual(await scope(),{revision:0,ids:all});
  const ok=await post(begin(0));
  f.advance(3599999);
  assert.deepEqual((await post(confirm(ok,['8201']))).ids,[...all,'8201']);
  await post(confirm(ok,['8201']),409);
  const again=await post(begin(1));
  const result=await Promise.all([post(confirm(again,['8101']),[200,409]),post(drop('8102',1),[200,409],second)]);
  assert.equal(result.filter(r=>r.sample).length,1);
  assert.equal((await scope()).revision,2);
});

test('182: expiration is checked again when the session lock becomes available',async t=>{
  const {f}=await sample(t);
  const {rows:[{digest}]}=await f.db.query('SELECT digest FROM operations_sessions LIMIT 1');
  let tick=Date.UTC(2026,11,15);
  const tracker=await createAdConnections(f.db,()=>tick);
  const offer=await tracker.change(begin(0),digest);
  tick=offer.expires-1;
  const result=tracker.change(confirm(offer,['8201']),digest);
  tick++;
  await assert.rejects(result,e=>e.status===409&&e.message.includes('一小时'));
  assert.deepEqual(tracker.scope(),{revision:0,ids:all});
});

test('182: reject incomplete, mismatched or duplicate report, choice and receipt data',()=>{
  const scope={revision:0,ids:all};
  const data={sample:true,sampleAdScope:scope,accounts:all.map(id=>({id}))};
  assert.deepEqual(checkAdScope(data),scope);
  for(const bad of [{sample:false},{disconnected:true},{accounts:[...data.accounts.slice(1),data.accounts[1]]},
    {sampleAdScope:{revision:1,ids:[...all,'8201']}},{sampleAdScope:{revision:-1,ids:all}}])
    assert.throws(()=>checkAdScope({...data,...bad}),/报表不完整/);
  const ticket={...scope,id:randomUUID(),sample:true,expires:Date.UTC(2026,11,15,1),
    choices:[...all,'8201'].map(id=>({id,name:id,currency:'USD'}))};
  assert.equal(verifyAdChoices(ticket,scope),ticket);
  for(const bad of [{revision:1},{choices:ticket.choices.slice(1)},{choices:[...ticket.choices,ticket.choices[0]]},{expires:''}])
    assert.throws(()=>verifyAdChoices({...ticket,...bad},scope),/报表不完整/);
  const command=drop('8101',0),receipt={sample:true,action:'disconnect',revision:1,ids:all.slice(1)};
  assert.deepEqual(checkedAdResult(scope,command,receipt),{revision:1,ids:all.slice(1)});
  for(const bad of [{action:'confirm'},{ids:all.slice(0,3)},{ids:all},{revision:0},{revision:2}])
    assert.throws(()=>checkedAdResult(scope,command,{...receipt,...bad}),/报表不完整/);
});

test('182/183/185/187/193/202: independent grants, same plan number, membership and lost-reply review after revocation',async t=>{
  const {f,web,report,get,post,scope}=await sample(t);
  const current=await report();
  const readHistory=async()=>(await f.request('publishing/records',web)).data.rows;
  const history=await readHistory();
  const profile=(await f.request('publishing/accounts',web)).data;
  const [west,east]=current.plans.filter(p=>p.id==='11001');
  const row=({account,id,revision},value)=>({account,id,revision,value});
  const update=items=>({action:'budget',id:randomUUID(),rows:items});
  const edit=update([row(west,173.25)]);
  const done=await get('adjust',edit);
  const query={account:'',before:0};
  const changes=await get('adjustments',query);
  assert.deepEqual(changes.rows.map(r=>[r.account,r.before,r.after]),[['8101',120,173.25]]);
  assert.equal((await report('8101')).plans[0].budget,173.25);
  const old=await post(begin(0));
  await post(drop('8101',0));
  await post(confirm(old,['8101']),409);
  const filtered=await report();
  assert.deepEqual(filtered.accounts.map(a=>a.id),all.slice(1));
  assert.ok(filtered.plans.every(p=>p.account!=='8101'));
  assert.equal(filtered.plans.find(p=>p.id===east.id).name,east.name);
  assert.ok(filtered.other.every(p=>p.account!=='8101'));
  assert.ok(!filtered.periods['8101']);
  await get('report',{account:west.account,period:'14'},1,400);
  const bc=readCenter(await get('center',{center:'9101'}),'9101');
  const detached=bc.advertisers.find(a=>a.id==='8101');
  assert.deepEqual([detached.connected,detached.balance,detached.spend7d,detached.stores],[false,null,null,null]);
  assert.ok((await get('studio',{})).stores.every(s=>s.owner!=='8101'));
  await get('studio',{id:west.id,account:west.account,shop:west.shop,revision:west.revision,range:null},1,403);
  const stale=update([row(west,192),row(east,180)]);
  await get('adjust',stale,0,409);
  await get('adjust',stale,1,403);
  await get('submit',{id:randomUUID(),action:'authorize',rows:[{shop:west.shop,account:west.account,code:'valid'}]},1,403);
  assert.deepEqual(await get('review',{id:edit.id},1),done);
  await get('adjustments',query,0,409);
  await get('adjustments',{...query,account:'8101'},1,403);
  assert.deepEqual((await get('adjustments',query,1)).rows,[]);
  assert.equal((await report(east.account)).plans[0].budget,east.budget);
  const hidden=await readHistory();
  assert.ok(history.some(p=>p.eligible&&!hidden.find(r=>r.key===p.key).eligible));
  assert.ok(hidden.some(p=>p.eligible));
  assert.deepEqual((await f.request('publishing/accounts',web)).data,profile);
  await post(confirm(await post(begin(1)),['8101']));
  await get('adjust',update([row(east,170)]),0,409);
  assert.deepEqual(await readHistory(),history);
  assert.equal((await report('8101')).plans[0].budget,173.25);
  const revised=(await report('8101')).plans[0];
  await get('adjust',update([row(revised,183.25)]),2);
  const recent=await get('adjustments',query,2);
  assert.deepEqual(recent.rows.map(r=>[r.before,r.after]),[[173.25,183.25],[120,173.25]]);
  assert.deepEqual(recent.rows[1],changes.rows[0]);
  assert.deepEqual((await get('adjustments',{...query,account:'8102'},2)).rows,[]);
  assert.equal((await report('8101')).plans[0].budget,183.25);
  assert.deepEqual(await scope(),{revision:2,ids:all});
});

test('182/190: filter trial targets without deleting stored groups, stale snapshots cannot replace assignments',async t=>{
  const {post,get}=await sample(t);
  const read=async()=>checkDirectory(await get('rules',{}));
  const stamp=data=>({snapshot:data.snapshot,version:data.version});
  const draft={...freshGroup('USD'),name:'两户测试',scope:{stores:['s1','s3'],plans:[]}};
  const data=await read();
  const command=(d,group)=>({...stamp(d),action:'save',id:randomUUID(),group});
  await get('rules-change',command(data,draft));
  const before=await read();
  await post(drop('8101',0));
  const next=await read();
  assert.deepEqual(next.groups[0].scope.stores,['s3']);
  assert.ok(next.plans.every(p=>p.account!=='8101'));
  assert.deepEqual(next.paused,[next.groups[0].id]);
  assert.notEqual(next.snapshot,before.snapshot);
  await get('rules-change',command(before,before.groups[0]),1,409);
  await get('rules-change',command(next,next.groups[0]),1,409);
  await get('rules-preview',{...stamp(before),group:before.groups[0]},1,409);
  await post(confirm(await post(begin(1)),['8101']));
  const restored=await read();
  assert.deepEqual(restored.groups,before.groups);
  assert.notEqual(restored.snapshot,before.snapshot);
  assert.deepEqual(restored.paused,[]);
});

test('182/190/193/206: account-scoped conflicts, old receipts and the example follow disconnection separately',async t=>{
  const {post,get}=await sample(t);
  const read=async()=>checkDirectory(await get('rules',{}));
  async function run(action,group,revision=0){
    const {version,snapshot}=await read();
    return get('rules-change',{action,id:randomUUID(),version,snapshot,group},revision);
  }
  const {group}=await run('save',{...freshGroup('USD'),name:'两户同号',scope:{stores:['s1','s3'],plans:[]},
    rules:[ruleDraft('第一次',[],{type:'setBudget',value:151}),ruleDraft('第二次',[],{type:'setBudget',value:152})]});
  const trial=await run('trial',group);
  const original=await read();
  assert.ok(trial.conflicts>0&&original.example);
  assert.ok(['8101','8102'].every(id=>original.logs.some(row=>row.key.startsWith(id+'/'))));
  await post(drop('8102',0));
  const single=await read();
  assert.equal(single.example,null);
  assert.deepEqual(single.logs,original.logs.filter(row=>row.key.startsWith('8101/')));
  assert.deepEqual(await get('rules-receipt',{id:trial.id},1),trial);
  const other=await run('trial',group,1);
  assert.equal(other.count,single.logs.length);
  await post(drop('8101',1));
  assert.deepEqual((await read()).logs,[]);
  await post(confirm(await post(begin(2)),['8101','8102']));
  const restored=await read();
  assert.deepEqual(restored.logs.filter(row=>row.run===trial.id),original.logs);
  assert.deepEqual(restored.example,original.example);
  assert.equal(restored.logs.length,trial.count+other.count);
  await run('delete',group,3);
  await post(drop('8101',3));
  assert.deepEqual((await read()).logs,original.logs.filter(row=>row.key.startsWith('8102/')));
});

test('184/191/193: the service clock expires trial rows without losing manual changes, original results or group settings',async t=>{
  const {f,get,report}=await sample(t);
  const plan=(await report('8101')).plans[0];
  const change={action:'budget',id:randomUUID(),rows:[
    {account:plan.account,id:plan.id,revision:plan.revision,value:139.58}]};
  await get('adjust',change);
  const draft={...freshGroup(),name:'月度样例',scope:{stores:['s1'],plans:[]},
    rules:[ruleDraft('恢复日预算',[],{type:'setBudget',value:150})]};
  async function command(action,group){
    const {version,snapshot}=await get('rules',{});
    return get('rules-change',{action,id:randomUUID(),version,snapshot,group});
  }
  const saved=await command('save',draft);
  const trial=await command('trial',saved.group);
  assert.ok(trial.count>0);
  const manualQuery={account:'8101',before:0};
  const afterTrial=await get('adjustments',manualQuery);
  assert.deepEqual(afterTrial.rows.map(r=>r.action),['budget']);
  const initial=await get('studio',{account:plan.account,shop:plan.shop,id:plan.id,revision:2,range:null});
  assert.equal(initial.plan.budget,139.58);
  const row={shop:plan.shop,account:plan.account,code:'valid'};
  await get('submit',{id:randomUUID(),action:'authorize',rows:[row]});
  const afterManual=await get('adjustments',manualQuery);
  assert.deepEqual(afterManual.rows.map(r=>r.action),['authorize','budget']);
  f.advance(30*86400000-1);
  await get('rules',{},0,401);
  const web=await f.website();
  const read=async(route,input={})=>(await f.request('advertising/'+route,web,input)).data;
  assert.equal((await read('rules')).logs.length,trial.count);
  f.advance(1);
  const expired=await read('rules');
  assert.deepEqual(expired.logs,[]);
  assert.equal(expired.example,null);
  assert.equal(expired.groups[0].id,saved.group);
  assert.deepEqual(await read('rules-receipt',{id:trial.id}),trial);
  const manual=await read('adjustments',manualQuery);
  assert.deepEqual(manual,afterManual);
  assert.deepEqual(manual.rows.map(r=>[r.before,r.after]),[['未获有效授权','已授权'],[plan.budget,139.58]]);
});
test('182: last connection, empty center, fresh permission after restart, zero-plan account',async t=>{
  const {f,get,post,report,scope}=await sample(t);
  for(const [i,id] of all.entries())await post(drop(id,i));
  assert.equal((await report()).disconnected,true);
  assert.deepEqual((await get('studio',{})).stores,[]);
  assert.deepEqual(checkDirectory(await get('rules',{})).plans,[]);
  await get('center',{center:''},4,404);
  await f.restart();
  assert.deepEqual(await scope(),{revision:4,ids:[]});
  await post(confirm(await post(begin(4)),['8201']));
  const extra=await report('8201');
  assert.deepEqual(extra.accounts.map(a=>a.id),['8201']);
  assert.deepEqual(extra.plans,[]);
  assert.deepEqual(extra.other,[]);
  const center=readCenter(await get('center',{center:''}),'');
  assert.equal(center.centers.length,1);
  assert.ok(center.advertisers.find(a=>a.id==='8201').connected);
  await get('center',{center:'9102'},5,404);
});
