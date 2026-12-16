import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {publisherConnection,publisherRows,connectionConfirmed} from '../operations-service/web-publish-model.js';
import {historyRows} from '../operations-service/web-ad-posts.js';

const origin='http://127.0.0.1:18440',options={origin,publishSamples:true,adsSamples:true};
const route='publishing/connection';
const change=(action,{key,revision})=>({action,key,revision});
const list=async(f,web)=>(await f.request('publishing/accounts',web)).data;
const media=(account,offset=0)=>({account,offset});
const expectedError={status:409};

test('194: disabled unless the authenticated local website explicitly requests the publishing fixture',async t=>{
  const f=await fixture(t,{origin,adsSamples:true});
  await f.request(route,await f.website(),{},404);
  const enabled=await fixture(t,options),web=await enabled.website(),device=await enabled.device();
  const data=await list(enabled,web);
  const input=change('connect',data.available[0]);
  await enabled.request(route,{origin},input,401);
  await enabled.request(route,device,input,403);
  await enabled.request('device/'+route,device,input,404);
  await enabled.request(route,{...web,origin:'https://other.invalid'},input,403);
  await enabled.request(route,web,undefined,404);
  for(const patch of [{code:'oauth'},{url:'https://example.invalid'},{key:1},{key:null},{revision:-1},{action:'authorize'},
    {country:'US'},{permissions:['publish']},{action:'connect',note:'x'}])await enabled.request(route,web,{...input,...patch},400);
  await enabled.request(route,web,{...input,key:'unknown'},409);
  await enabled.request(route,web,change('reconnect',data.accounts[0]),409);
  await enabled.request(route,web,change('connect',data.accounts[0]),409);
  await enabled.request(route,web,change('disconnect',data.available[0]),409);
  assert.deepEqual(await list(enabled,web),data);
  enabled.advance(86400000);
  await enabled.request(route,web,input,401);
});

test('194/198: upgrade keeps labels, disconnect clears them, races and stale labels cannot restore them',async t=>{
  const f=await fixture(t,{...options,prepare:db=>db.exec(`CREATE TABLE operations_publish_samples
    (profile_key text PRIMARY KEY, revision integer NOT NULL DEFAULT 0, label jsonb NOT NULL);
    INSERT INTO operations_publish_samples VALUES ('sample-orbit-th',7,
    '{"country":"JP","tags":["节日"],"note":"上次设置"}')`)});
  const web=await f.website(),second=await f.website();
  const first=await list(f,web);
  const target=first.accounts.find(p=>p.key==='sample-orbit-th');
  assert.deepEqual([target.revision,target.country,target.note],[7,'JP','上次设置']);
  const input=change('disconnect',target);
  const preview=publisherConnection(first,input);
  const results=await Promise.all([web,second].map(headers=>f.request(route,headers,input,[200,409])));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const receipt=results.find(r=>r.status===200).data;
  const next=await list(f,web);
  assert.ok(connectionConfirmed(preview,receipt,next));
  assert.ok(!connectionConfirmed(preview,receipt,first));
  for(const patch of [{key:'sample-orbit-us'},{revision:7},{action:'reconnect'},{sample:false}])
    assert.equal(connectionConfirmed(preview,{...receipt,...patch},next),false);
  assert.deepEqual(next.accounts,first.accounts.filter(p=>p.key!==target.key));
  const fromProvider=next.available.find(p=>p.key===target.key);
  assert.equal(fromProvider.revision,8);
  assert.throws(()=>publisherRows({...first,available:[fromProvider]}));
  assert.throws(()=>publisherRows({...next,available:[{...fromProvider,note:'leak'}]}));
  const {rows:[removed]}=await f.db.query('SELECT * FROM operations_publish_samples WHERE profile_key=$1',[target.key]);
  assert.deepEqual(removed.label,{country:null,tags:[],note:''});
  assert.equal(removed.connected,false);
  assert.equal(removed.activated_at,null);
  const stale={action:'tags',tags:['旧标签'],targets:[{key:target.key,revision:7}]};
  await f.request('publishing/labels',second,stale,409);
  await f.restart();
  assert.deepEqual(await list(f,web),next);
  const connect=change('connect',fromProvider);
  const result=(await f.request(route,web,connect)).data;
  const after=await list(f,web);
  assert.ok(connectionConfirmed(publisherConnection(next,connect),result,after));
  const changed=after.accounts.find(p=>p.key===target.key);
  assert.deepEqual([changed.revision,changed.country,changed.tags,changed.note],[9,null,[],'']);
  await f.request(route,second,input,409);
  await f.request(route,second,connect,409);
  await f.request('publishing/labels',second,stale,409);
  await f.restart();
  assert.deepEqual(await list(f,web),after);
});

test('194/197/201/202/203: old posts and schedules remain, statistics and new writes require a current connection',async t=>{
  const f=await fixture(t,options),web=await f.website();
  const data=await list(f,web);
  const target=data.accounts[0];
  const read=async path=>(await f.request('publishing/'+path,web)).data;
  const history=await read('records');
  const overview=(await f.request('overview',web)).data;
  const before=(await f.request('publishing/videos',web,media('all'))).data;
  assert.equal(before.total,43);
  const schedule={key:randomUUID(),account:target.key,revision:target.revision,zone:'TH',
    instant:Date.UTC(2026,11,15,1),value:'2026-12-15T08:00',durationMs:4000};
  await f.request('publishing/times',web,schedule);
  await f.request(route,web,change('disconnect',target));
  await f.restart();
  const next=await list(f,web);
  const posts=await read('records');
  const checked=historyRows(posts,next.accounts,next.available);
  assert.deepEqual(posts.rows.map(r=>r.id),history.rows.map(r=>r.id));
  assert.ok(checked.some(p=>p.r.owner===target.key&&p.r.id));
  for(const p of checked.filter(p=>p.r.owner===target.key)){
    assert.equal(p.link,null);
    assert.equal(p.r.author,null);
    assert.equal(p.r.disconnected,true);
    assert.throws(()=>historyRows({sample:true,rows:[{...p.r,eligible:true}]},next.accounts,next.available));
  }
  assert.ok(checked.some(p=>p.r.owner!==target.key&&p.link));
  assert.equal((await read('times')).items[0].disconnected,true);
  await f.request('publishing/times',web,{key:schedule.key,cancel:true},404);
  await f.request('publishing/times',web,schedule,403);
  await f.request('publishing/videos',web,media(target.key),403);
  const after=(await f.request('publishing/videos',web,media('all'))).data;
  assert.equal(after.total,11);
  assert.ok(after.entries.every(p=>p.owner!==target.key));
  assert.notEqual(before.version,after.version);
  await f.request(route,web,change('connect',next.available.find(p=>p.key===target.key)));
  assert.deepEqual(await read('records'),history);
  assert.equal((await read('times')).items[0].disconnected,undefined);
  await f.request('publishing/times',web,schedule,409);
  const renewed=(await f.request('publishing/videos',web,media('all'))).data;
  assert.notEqual(before.version,renewed.version);
  assert.deepEqual(renewed.entries,before.entries);
  assert.deepEqual((await f.request('overview',web)).data,overview);
});

test('194/198/201: reconnect changes only the selected profile, valid empty roster and new account',async t=>{
  const f=await fixture(t,options),web=await f.website();
  const before=await list(f,web);
  const garden=before.accounts.find(p=>p.key==='sample-garden');
  assert.equal(garden.reconnect,false);
  assert.equal(garden.statsReconnect,true);
  await f.request('publishing/videos',web,media(garden.key),403);
  const retry=change('reconnect',garden);
  const result=(await f.request(route,web,retry)).data;
  const after=await list(f,web);
  assert.ok(connectionConfirmed(publisherConnection(before,retry),result,after));
  assert.equal((await f.request('publishing/videos',web,media(garden.key))).data.total,16);
  const updated=after.accounts.find(p=>p.key===garden.key);
  assert.deepEqual(updated.tags,garden.tags);
  assert.equal(updated.country,garden.country);
  assert.equal(updated.note,garden.note);
  assert.throws(()=>publisherConnection(after,retry),expectedError);
  for(const row of after.accounts)await f.request(route,web,change('disconnect',row));
  const cleared=await list(f,web);
  assert.deepEqual(publisherRows(cleared),[]);
  assert.equal(cleared.available.length,6);
  await f.request('publishing/videos',web,media('all'),403);
  await f.request(route,web,change('connect',cleared.available.find(c=>c.key==='sample-canvas')));
  const final=await list(f,web);
  assert.equal(final.accounts.length,1);
  assert.equal(final.accounts[0].username,'sample_canvas');
});
