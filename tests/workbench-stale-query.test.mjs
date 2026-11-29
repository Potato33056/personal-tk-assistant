import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {initialWorkbenchState} from '../src/workbench-model.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const expected={title:'verified title',description:'verified description',images:['https://example.invalid/image'],sku:['iPhone 16 Pro']};
function fixture(row){
  const state=initialWorkbenchState();state.products=[{id:'p',sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',accountId:'A',status:'needs_review',version:1,updatedAt:1,...row}];
  const store=createMemoryWorkbenchStore(state),response=deferred(),entered=deferred();let sequence=0;
  const remote=()=>{entered.resolve();return response.promise;};
  const exec={runtime:{accountId:'A'},context:async()=>({erp:{connected:true,accountId:'A',shops:[]}}),verifyCollection:remote,publication:remote,erp:remote};
  const engine=createWorkbenchEngine({store,createExecutor:()=>exec,createModel:()=>({}),loadResources:async()=>({catalog:{entries:[{name:'大孔仿液态TPU',sha256:'fixture'}]},rules:{}}),id:()=>String(++sequence)});
  return {store,engine,response,entered,exec};
}
for(const action of ['verifyCollection','checkPublish','checkSave'])test(`stale ${action} result cannot clear a newer product intent`,async()=>{
  const f=fixture(action==='checkSave'?{pending:{id:'old-save',kind:'save'},saveExpected:expected}:action==='checkPublish'?{status:'publish_unknown',pending:{id:'old-publish',kind:'publish'}}:{});
  const result=f.engine.dispatch(action,action==='checkPublish'?{ids:['p']}:{id:'p'});await f.entered.promise;
  await f.store.change(state=>{Object.assign(state.products[0],{pending:{id:'new-claim',kind:'claim',unknown:true},status:'needs_review',version:2,updatedAt:2,verificationDifferences:['new-difference']});});
  f.response.resolve(action==='checkSave'?expected:action==='checkPublish'?{status:'published'}:{found:true,collected:true,status:'collected',collectionCheck:'tiktok_pending'});
  await assert.rejects(result,/变化|更新|执行|任务/);
  const row=await f.store.readProduct('p');assert.equal(row.pending.id,'new-claim');assert.equal(row.status,'needs_review');assert.equal(row.version,2);assert.deepEqual(row.verificationDifferences,['new-difference']);
});
for(const rejected of [false,true])test(`stale save ${rejected?'error':'mismatch'} cannot replace a newer recovery difference`,async()=>{
  const f=fixture({pending:{id:'old-save',kind:'save'},saveExpected:expected});const result=f.engine.dispatch('checkSave',{id:'p'});await f.entered.promise;
  await f.store.change(state=>{Object.assign(state.products[0],{pending:{id:'new-fill',kind:'fill'},saveExpected:{...expected,title:'new expected'},version:2,verificationDifferences:['new-difference']});});
  if(rejected)f.response.reject(Object.assign(new Error('old mismatch'),{verificationDifferences:['title']}));else f.response.resolve({...expected,title:'old mismatch'});
  await assert.rejects(result);const row=await f.store.readProduct('p');assert.equal(row.pending.id,'new-fill');assert.equal(row.saveExpected.title,'new expected');assert.deepEqual(row.verificationDifferences,['new-difference']);
});
test('collection verification started while idle cannot clear a subsequently started real run intent',async()=>{
  const f=fixture(),collect=deferred(),collectEntered=deferred();let reads=0;
  f.exec.verifyCollection=()=>{reads++;f.entered.resolve();return f.response.promise;};
  f.exec.sourceDetails=async()=>({sourceId:'12345',title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda'});
  f.exec.collect=()=>{collectEntered.resolve();return collect.promise;};
  const stale=f.engine.dispatch('verifyCollection',{id:'p'});await f.entered.promise;
  await f.engine.start({workflow:'collect',quantity:1,ids:['p'],urls:[]});await collectEntered.promise;
  const current=await f.store.readProduct('p');assert.equal(current.pending.kind,'collect');
  f.response.resolve({found:true,collected:true,status:'collected',collectionCheck:'tiktok_pending'});
  try{await assert.rejects(stale,/变化|更新|执行|任务/);assert.equal((await f.store.readProduct('p')).pending.id,current.pending.id);assert.equal(reads,1);}
  finally{collect.resolve({collected:true});await f.engine.drain();await tick();}
});
