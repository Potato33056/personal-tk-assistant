import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';

const th='sample-orbit-th',us='sample-orbit-us';
const clips=account=>({account,offset:0});
const report={account:'',period:'14'};

// Both tabs keep valid website logins. Only the platform connection changes
// between computing a result and the final database wait before sending it.
async function tabs(t){
  const f=await fixture(t,{origin:'http://127.0.0.1',adsSamples:true,publishSamples:true});
  const a=await f.website(),b=await f.website();
  const query=f.db.query.bind(f.db);
  let pending;
  t.mock.method(f.db,'query',async(...args)=>{
    if(pending&&args[0]==='SELECT expires_at FROM operations_sessions WHERE digest=$1'){
      const run=pending;
      pending=null;
      await run();
    }
    return query(...args);
  });
  async function read(route,input,change,status=409){
    pending=change;
    const result=await f.request(route,a,input,status);
    assert.equal(pending,null);
    if(status===409){
      assert.deepEqual(Object.keys(result.data),['error']);
      assert.match(result.data.error,/变化|更新/);
    }
    return result.data;
  }
  const connect=async body=>(await f.request('advertising/connection',b,body)).data;
  async function dropAd(revision,restore){
    await connect({action:'disconnect',account:'8101',revision});
    if(restore){
      const {id}=await connect({action:'begin',revision:revision+1});
      await connect({action:'confirm',accounts:['8101'],id,revision:revision+1});
    }
  }
  async function dropPublisher(revision,restore){
    const change=(action,n)=>f.request('publishing/connection',b,{action,key:th,revision:n});
    await change('disconnect',revision);
    if(restore)await change('connect',revision+1);
  }
  return {f,a,b,read,dropAd,dropPublisher};
}

test('182/190/193: a late ad report or rule directory does not disclose an old connected scope',async t=>{
  const {read,dropAd,f,a}=await tabs(t);
  await read('advertising/report',report,()=>dropAd(0,true));
  await read('advertising/rules',{},()=>dropAd(2,false));
  const refreshed=(await f.request('advertising/report',a,report)).data;
  assert.equal(refreshed.sampleAdScope.revision,3);
  assert.ok(refreshed.plans.length&&refreshed.plans.every(p=>p.account!=='8101'));
});

test('194/201/206: disconnect invalidates pending video pages and publisher lists even across an immediate reconnect',async t=>{
  const {read,dropPublisher,f,a}=await tabs(t);
  await read('publishing/videos',clips(th),()=>dropPublisher(0,true));
  await read('publishing/videos',{account:'all',offset:16},()=>dropPublisher(2,true));
  await read('publishing/accounts',undefined,()=>dropPublisher(4,false));
  const refreshed=(await f.request('publishing/videos',a,clips('all'))).data;
  assert.equal(refreshed.total,11);
  assert.ok(refreshed.entries.every(row=>row.owner===us));
});

test('182/194/201: changes to another account or service leave an unrelated read intact',async t=>{
  const {read,dropPublisher,dropAd}=await tabs(t);
  const page=await read('publishing/videos',clips(us),()=>dropPublisher(0,true),200);
  assert.equal(page.total,11);
  assert.deepEqual(await read('publishing/videos',clips(us),()=>dropAd(0,false),200),page);
  const data=await read('advertising/report',report,()=>dropPublisher(2,false),200);
  assert.equal(data.sampleAdScope.revision,1);
});

test('182/194/197/203: publication history reflects both grants, and a pending schedule list needs its original publisher',async t=>{
  const {read,dropPublisher,dropAd,f,a}=await tabs(t);
  const history='publishing/records',schedule='publishing/times';
  const before=(await f.request(history,a)).data;
  const times=(await f.request(schedule,a)).data;
  await read(history,undefined,()=>dropAd(0,true));
  await read(history,undefined,()=>dropPublisher(0,true));
  await read(schedule,undefined,()=>dropPublisher(2,true));
  const after=(await f.request(history,a)).data;
  assert.deepEqual(after.rows.map(r=>r.key),before.rows.map(r=>r.key));
  assert.deepEqual(after.local,before.local);
  assert.deepEqual((await f.request(schedule,a)).data,times);
});

test('182/193/194: failed disconnect does not discard a valid read, and expired login still takes priority',async t=>{
  const {read,f,b,a,dropAd}=await tabs(t);
  const before=(await f.request('publishing/videos',a,clips(th))).data;
  const current=await read('publishing/videos',clips(th),()=>f.request('publishing/connection',b,
    {action:'disconnect',key:th,revision:99},409),200);
  assert.deepEqual(current,before);
  const expired=await read('advertising/report',report,async()=>{
    await dropAd(0,false);
    f.advance(86400000);
  },401);
  assert.deepEqual(Object.keys(expired),['error']);
});
