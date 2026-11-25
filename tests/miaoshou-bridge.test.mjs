import assert from 'node:assert/strict';
import {test} from 'node:test';

const sellerId='9007199254740993123',pageUrl='https://seller-th.tiktok.com/product/opportunity';
const expected={sellerId,region:'TH',origin:'https://seller-th.tiktok.com'};
const key=`miaoshou-sync-pending:TH:${sellerId}`;
const urls=['https://detail.1688.com/offer/9007199254740993456.html'];
const recordIds=['record-9007199254740993789'];
let sequence=0;
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

async function harness(t){
  const saved={chrome:globalThis.chrome,location:globalThis.location,policy:globalThis.TKPagePolicy};
  const data={},listeners=[],state={sellerId,pageUrl,requests:[],uploads:0,final:()=>Response.json({result:'success'})};
  const get=async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in data).map(key=>[key,structuredClone(data[key])]));
  const chrome={runtime:{id:'miaoshou-fixture',getURL:path=>`chrome-extension://miaoshou-fixture/${path}`,
    onInstalled:{addListener(){}},onMessage:{addListener:listener=>listeners.push(listener)}},
    storage:{local:{get,set:async values=>{
      await state.beforeSet?.(values);Object.assign(data,structuredClone(values));await state.afterSet?.(values);
    },remove:async keys=>{await state.beforeRemove?.(keys);for(const item of Array.isArray(keys)?keys:[keys])delete data[item];},setAccessLevel(){}},
    session:{get:async()=>({}),set:async()=>{},remove:async()=>{},setAccessLevel(){}},onChanged:{addListener(){}}},
    tabs:{onRemoved:{addListener(){}},get:async()=>({id:1,url:state.pageUrl}),query:async()=>[],sendMessage:async()=>{}},
    action:{onClicked:{addListener(){}}},scripting:{executeScript:async({func,args})=>[{result:await func(...args)}]}};
  globalThis.chrome=chrome;globalThis.location={href:pageUrl};
  t.mock.method(globalThis,'fetch',async(address,init)=>{
    const url=new URL(address);
    if(url.pathname==='/api/v3/seller/common/get')return new Response(`{"code":0,"data":{"seller":{"seller_id":${state.sellerId},"shop_region":"TH","seller_type":2}}}`);
    assert.equal(url.origin,'https://erp.91miaoshou.com','no remote endpoint outside fixture');
    state.requests.push({path:url.pathname,init});assert.equal(init.credentials,'include');
    if(url.pathname.endsWith('/fetchItem')){
      state.uploads++;assert.ok(data[key]?.operationId,'durable claim precedes final upload');return state.final();
    }
    if(url.pathname.endsWith('/getAccountInfo'))return Response.json({result:'success'});
    if(url.pathname.endsWith('/getFinishDataMigratePlatformList'))return Response.json({platformList:['REAL-ERP-PLATFORM']});
    if(url.pathname.endsWith('/initCollectBoxSetting'))return Response.json({result:'success',originalSetting:{enabled:true}});
    throw new Error('Unexpected ERP request '+url.pathname);
  });
  const suffix=++sequence;
  await import(`../src/page-policy.js?miaoshou-policy-${suffix}`);
  await import(`../src/background.js?miaoshou-bridge-${suffix}`);
  assert.ok(listeners.length>0);
  const sender={id:chrome.runtime.id,url:chrome.runtime.getURL('app.html'),tab:{id:1,url:pageUrl},frameId:1};
  const rpc=message=>new Promise(resolve=>{assert.equal(listeners.some(listener=>listener(message,sender,resolve)===true),true);});
  chrome.runtime.sendMessage=rpc;
  const platform=await import(`../src/platform.js?miaoshou-platform-${suffix}`);
  return {data,state,platform,rpc,sync:()=>platform.syncMiaoshouRecords({expected,urls,recordIds,runId:'fixture-run'},0),
    close(){for(const [name,value] of [['chrome',saved.chrome],['location',saved.location],['TKPagePolicy',saved.policy]]){if(value===undefined)delete globalThis[name];else globalThis[name]=value;}}};
}

test('actual ERP worker and platform retain a successful receipt until the UI acknowledges committed local IDs',async t=>{
  const f=await harness(t);
  try{
    assert.deepEqual(await f.platform.readMiaoshouAccount(expected,0),{connected:true,pending:null});
    const result=await f.sync();assert.equal(result.status,'synced');assert.equal(result.syncedCount,1);
    const marker=structuredClone(f.data[key]);assert.equal(marker.status,'synced');assert.deepEqual(marker.recordIds,recordIds);
    assert.equal(marker.runId,'fixture-run');assert.equal(marker.syncedCount,1);assert.equal(typeof marker.operationId,'string');
    assert.deepEqual(result.pending,marker);assert.equal(f.state.uploads,1);
    const form=Object.fromEntries(f.state.requests.at(-1).init.body);
    assert.equal(form['fetchInfo[collectLinks]'],urls[0]);assert.equal(form['autoClaimedConfig[claimedPlatforms][0]'],'tiktok');
    assert.equal('recordIds' in form,false);assert.equal('runId' in form,false);
    const blocked=await f.sync();assert.equal(blocked.status,'unknown');assert.equal(blocked.stop,true);assert.equal(f.state.uploads,1);
    // UI integration commits real IDB first; its actual call to this ACK is covered by the browser smoke.
    await f.platform.acknowledgeMiaoshouSync(expected,0,result.pending);assert.equal(key in f.data,false);
    assert.equal((await f.sync()).status,'synced');assert.equal(f.state.uploads,2);
  }finally{f.close();}
});

test('claim persistence failure or shop changes during the awaited claim produce no final ERP upload and clear unsent claims',async t=>{
  const f=await harness(t);
  try{
    f.state.beforeSet=async values=>{if(key in values)throw new Error('claim storage failed');};
    await assert.rejects(f.sync(),error=>error.requestNotSent===true&&/claim storage failed/.test(error.message));
    assert.equal(f.state.uploads,0);assert.equal(key in f.data,false);
    f.state.beforeSet=null;f.state.afterSet=async values=>{if(key in values)f.state.sellerId='9007199254740993999';};
    await assert.rejects(f.sync(),error=>error.requestNotSent===true&&error.scopeChanged===true);
    assert.equal(f.state.uploads,0);assert.equal(key in f.data,false);
  }finally{f.close();}
});

test('unknown native outcomes stay pending, block later uploads, and require the current operation token to acknowledge',async t=>{
  const f=await harness(t);
  try{
    f.state.final=()=>{throw new Error('response lost');};
    const result=await f.sync();assert.equal(result.status,'unknown');assert.equal(result.stop,true);assert.equal(f.state.uploads,1);
    const first=structuredClone(f.data[key]);assert.deepEqual(first.recordIds,recordIds);
    assert.equal((await f.sync()).status,'unknown');assert.equal(f.state.uploads,1);
    await assert.rejects(f.platform.acknowledgeMiaoshouSync(expected,0,{...first,operationId:'stale-operation'}),/已更新/);
    assert.deepEqual(f.data[key],first);
    // Chrome storage may reorder object keys: operation identity, not JSON key order, is authoritative.
    const reordered=Object.fromEntries(Object.entries(first).reverse());
    await f.platform.acknowledgeMiaoshouSync(expected,0,reordered);assert.equal(key in f.data,false);
    f.state.final=()=>Response.json({result:'failed',reason:'真实拒绝'});
    assert.equal((await f.sync()).status,'failed');assert.equal(key in f.data,false);assert.equal(f.state.uploads,2);
  }finally{f.close();}
});

test('same-shop active lock covers in-flight upload and acknowledgement removal',async t=>{
  const f=await harness(t);
  try{
    const sent=deferred(),release=deferred();
    f.state.final=async()=>{sent.resolve();await release.promise;return Response.json({result:'success'});};
    const first=f.sync();await sent.promise;
    await assert.rejects(f.sync(),error=>error.requestNotSent===true&&/正在同步/.test(error.message));
    await assert.rejects(f.platform.acknowledgeMiaoshouSync(expected,0,f.data[key]),/正在同步/);
    assert.equal(f.state.uploads,1);release.resolve();await first;
    const removing=deferred(),allowRemove=deferred();
    f.state.beforeRemove=async()=>{removing.resolve();await allowRemove.promise;};
    const ack=f.platform.acknowledgeMiaoshouSync(expected,0,f.data[key]);await removing.promise;
    await assert.rejects(f.sync(),/正在同步/);assert.equal(f.state.uploads,1);
    allowRemove.resolve();await ack;assert.equal(key in f.data,false);
  }finally{f.close();}
});

test('failure to persist the success receipt preserves the original durable marker and prevents another upload',async t=>{
  const f=await harness(t);
  try{
    f.state.beforeSet=async values=>{if(values[key]?.status==='synced')throw new Error('receipt save failed');};
    const result=await f.sync();assert.equal(result.status,'synced');assert.equal(result.stop,true);assert.ok(result.pending.operationId);
    assert.equal(f.data[key].status,undefined);assert.deepEqual(f.data[key].recordIds,recordIds);
    assert.equal((await f.sync()).status,'unknown');assert.equal(f.state.uploads,1);
    f.state.beforeSet=null;await f.platform.acknowledgeMiaoshouSync(expected,0,result.pending);
    assert.equal(key in f.data,false);
  }finally{f.close();}
});

test('wrong merchant or document epoch cannot upload or erase an existing ERP pending receipt',async t=>{
  const f=await harness(t);
  try{
    const result=await f.sync();assert.equal(result.status,'synced');
    await assert.rejects(f.platform.acknowledgeMiaoshouSync(expected,1,result.pending),error=>error.scopeChanged===true);
    f.state.sellerId='9007199254740993999';
    await assert.rejects(f.sync(),error=>error.scopeChanged===true);
    await assert.rejects(f.platform.acknowledgeMiaoshouSync(expected,0,result.pending),error=>error.scopeChanged===true);
    assert.equal(f.state.uploads,1);assert.equal(f.data[key].operationId,result.pending.operationId);
  }finally{f.close();}
});
