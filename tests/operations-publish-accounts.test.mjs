import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {publishingCountries,publishingName,publisherChange,publisherRows,labelsConfirmed,publishingMatches,
  changeSelection,selectionState} from '../operations-service/web-publish-model.js';

const local={origin:'http://127.0.0.1:18440',publishSamples:true};
const endpoint='publishing/accounts',labels='publishing/labels';
const targets=(...rows)=>rows.map(({key,revision})=>({key,revision}));
const sample=(key,opts={})=>({key,revision:0,displayName:'同名',username:'test_'+key,country:null,
  tags:[],note:'',reconnect:false,statsReconnect:false,followers:0,likes:null,videos:1,connectedAt:null,...opts});

test('198: two search scopes and exact group conditions',()=>{
  const a=sample('a',{country:'TH',tags:['一号','服装'],note:'和小云对接'}),b=sample('b',{tags:['服装']}),c=sample('c',{country:'US',tags:['服装店']});
  const rows=[a,b,c];
  assert.equal(publishingCountries.size,16);
  assert.deepEqual([...publishingCountries.keys()],'US MX BR GB IE FR DE ES IT JP ID TH VN MY PH SG'.split(' '));
  assert.deepEqual(publishingMatches(rows,{search:'同名'}),rows);
  assert.deepEqual(publishingMatches(rows,{search:' @TEST_B '}),[b]);
  assert.deepEqual(publishingMatches(rows,{search:'小云',country:'TH',tag:'一号'}),[a]);
  assert.deepEqual(publishingMatches(rows,{search:'小云',country:'US'}),[]);
  assert.deepEqual(publishingMatches(rows,{search:'服装'}),rows);
  assert.deepEqual(publishingMatches(rows,{tag:'服装'}),[a,b]);
  assert.deepEqual(publishingMatches(rows,{country:'none'}),[b]);
  assert.deepEqual(publishingMatches(rows,{search:'泰国'}),[]);
  assert.deepEqual(publishingMatches(rows,{search:'泰国'},true),[a]);
  assert.notEqual(publishingName(a),publishingName(b));
});

test('198: visible select-all only toggles visible keys across every subset',()=>{
  const rows=Array.from({length:5},(_,i)=>sample(String(i)));
  const subset=mask=>rows.filter((_,i)=>mask&(1<<i));
  for(let a=0;a<32;a++)for(let b=0;b<32;b++){
    const chosen=new Set(subset(a).map(r=>r.key));
    const shown=subset(b);
    const snapshot=selectionState(shown,chosen);
    assert.equal(snapshot.hidden,subset(a&~b).length);
    assert.equal(snapshot.partial,!!(a&b)&&!!(b&~a));
    assert.equal(snapshot.checked,!!b&&(b&a)===b);
    assert.equal(snapshot.disabled,!b);
    for(const on of [true,false])assert.deepEqual(changeSelection(chosen,shown,on),
      new Set(subset(on?(a|b):(a&~b)).map(r=>r.key)));
    assert.equal(chosen.size,subset(a).length);
  }
});

test('198: reject malformed profiles, partial receipts and ambiguous batch or tag values',()=>{
  const one=sample('a',{tags:['原有']}),two=sample('b',{tags:['二号']}),rows=[one,two];
  const request={action:'tags',targets:targets(one,two),tags:['新增','原有']};
  const preview=publisherChange(rows,request);
  assert.deepEqual(preview.map(r=>r.tags),[['原有','新增'],['二号','新增','原有']]);
  assert.deepEqual(one.tags,['原有']);
  const saved=targets(...preview);
  assert.ok(labelsConfirmed(preview,{saved},preview));
  assert.ok(!labelsConfirmed(preview,{saved:saved.slice(1)},preview));
  assert.ok(!labelsConfirmed(preview,{saved},rows));
  assert.ok(!labelsConfirmed(preview,{saved},[preview[0],{...preview[1],tags:['错']}]));
  for(const extra of [{action:'post'},{tags:[]},{targets:[]},{targets:targets(one,one)},{tags:['']},{tags:['x','x']},
    {tags:[' x']},{tags:['\0']},{tags:['\ud83d']},{tags:[null]},{tags:['1','2','3','4','5','6','7','8']},
    {note:'意外替换'},{targets:[{key:'a',revision:-1}]},{targets:[null]}]){
    assert.throws(()=>publisherChange(rows,{...request,...extra}),{status:400});
  }
  for(const accounts of [null,[],[one,one],[{...two,country:'xx'}],[{...one,revision:1.2}],[{...two,statsReconnect:null}]]){
    assert.throws(()=>publisherRows({sample:true,accounts}));
  }
  assert.throws(()=>publisherRows({accounts:rows}));
});

test('194/198: only the signed-in website of an explicitly seeded loopback fixture has publisher profiles',async t=>{
  for(const options of [{...local,fixtureMode:false},{...local,publishSamples:false},{...local,origin:'https://operations.invalid'}]){
    const f=await fixture(t,options),web=await f.website();
    await f.request(endpoint,web,undefined,404);
    await f.request(labels,web,{},404);
    assert.equal((await f.request('overview',web)).data.publishingSample,undefined);
    assert.equal((await f.db.query("SELECT to_regclass('operations_publish_samples') AS table_name")).rows[0].table_name,null);
  }
});

test('198: single and batch edits survive restart without changing store data or issuing any grants',async t=>{
  const f=await fixture(t,local),web=await f.website(),device=await f.device();
  const overview=(await f.request('overview',web)).data;
  assert.equal(overview.publishingSample,true);
  assert.ok(!JSON.stringify(overview).includes('sample_orbit'));
  assert.equal((await f.request('device/overview',device)).data.publishingSample,undefined);
  await f.request(endpoint,{},undefined,401);
  await f.request(endpoint,device,undefined,401);
  await f.request('device/'+endpoint,device,undefined,404);
  await f.request('device/'+labels,device,{},404);
  await f.request(labels,{...web,origin:'https://example.invalid'},{},403);
  const read=async()=>publisherRows((await f.request(endpoint,web)).data);
  const before=await read(),[a,b,c]=before;
  assert.equal(before.length,5);
  const single={action:'edit',targets:targets(a),country:'GB',tags:['日用','主号'],note:'   <b>试验</b>  '};
  const saved=(await f.request(labels,web,single)).data;
  const after=await read();
  assert.ok(labelsConfirmed(publisherChange(before,single),saved,after));
  assert.equal(after[0].note,'<b>试验</b>');
  assert.deepEqual(before.slice(1),after.slice(1));
  await f.request(labels,web,single,409);
  await f.request(labels,web,{action:'tags',targets:targets(b,a),tags:['不保存']},409);
  await f.request(labels,web,{action:'country',targets:targets(b,{...c,key:'store-other'}),country:null},409);
  assert.deepEqual(await read(),after);
  for(const patch of [{country:'CN'},{country:'ZZ'},{note:'a'.repeat(201)},{targets:targets(b,c)},{reconnect:false}]){
    await f.request(labels,web,{...single,targets:targets(b),...patch},400);
  }
  const change={action:'country',targets:targets(b,c),country:null};
  const second=(await f.request(labels,web,change)).data;
  const cleared=await read();
  assert.ok(labelsConfirmed(publisherChange(after,change),second,cleared));
  assert.equal(cleared[1].country,null);
  assert.equal(cleared[2].country,null);
  const add={action:'tags',targets:targets(cleared[0],cleared[1]),tags:['日用','小组']};
  const added=(await f.request(labels,web,add)).data;
  await f.restart();
  const fresh=await read();
  assert.ok(labelsConfirmed(publisherChange(cleared,add),added,fresh));
  assert.deepEqual(fresh[0].tags,['日用','主号','小组']);
  assert.deepEqual(fresh[1].tags,['日用','小组']);
  assert.deepEqual(fresh.slice(2),cleared.slice(2));
  assert.deepEqual((await f.request('overview',web)).data,overview);
  await f.request('logout',web,{});
  await f.request(endpoint,web,undefined,401);
  await f.request(labels,web,add,401);
});

test('198: simultaneous changes have one winner, expired access and removed identities cannot write',async t=>{
  const f=await fixture(t,local),web=await f.website(),other=await f.website();
  const [a,b]=publisherRows((await f.request(endpoint,web)).data);
  const draft={action:'edit',targets:targets(a),note:'a'.repeat(200),tags:[],country:'JP'};
  const races=await Promise.all([web,other].map((login,i)=>f.request(labels,login,
    {...draft,note:(i?'A':'B').repeat(200)},[200,409])));
  assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
  const data=publisherRows((await f.request(endpoint,web)).data);
  assert.equal(data[0].revision,1);
  assert.equal(data[0].note.length,200);
  await f.db.query('DELETE FROM operations_publish_samples WHERE profile_key=$1',[b.key]);
  await f.request(labels,web,{...draft,targets:targets(b)},409);
  f.advance(86400001);
  await f.request(labels,web,{...draft,targets:targets(data[0])},401);
  await f.request(endpoint,web,undefined,401);
  assert.deepEqual(publisherRows((await f.request(endpoint,await f.website())).data),data.filter(r=>r.key!==b.key));
});
