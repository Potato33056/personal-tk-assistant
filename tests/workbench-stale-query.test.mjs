import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {initialWorkbenchState} from '../src/workbench-model.js';
import {collectionQuota} from '../src/workbench-query.js';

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
  finally{collect.resolve({sourceId:'12345',collected:true,collectionCheck:'tiktok_pending'});await f.engine.drain();await tick();}
});

function liveTask({erp={},model={}}={}){
 const state=initialWorkbenchState();
 state.settings={...state.settings,temporaryShop:'mx',modelsMode:'manual',latestModels:['iPhone 16 Pro'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-12-01'};
 state.capability={passed:true,signature:'signature'};
 state.products=[{id:'p',sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',accountId:'A',status:'collected',collected:true,version:1}];
 const source={text:'Funda para iPhone 16 Pro',title:'Funda protectora para iPhone 16 Pro',description:'TPU flexible.',urls:['https://example.test/p.png'],sku:['iPhone 16 Pro']};
 const draft={title:'Funda protectora para iPhone 16 Pro',description:'TPU flexible.',models:['iPhone 16 Pro']};
 const actual={...draft,images:source.urls,sku:source.sku};
 const analysis={template_name:'大孔仿液态TPU',confidence:1,material_evidence:'TPU',case_type:'Funda',image_issues:[],needs_review:false,supported_models:[{name:'iPhone 16 Pro',evidence:'iPhone 16 Pro'}]};
 const store=createMemoryWorkbenchStore(state),clock=()=>Date.parse('2026-12-04T12:00:00Z');
 const executor={runtime:{accountId:'A'},context:async()=>({erp:{connected:true,accountId:'A',shops:[{id:'mx',name:'MX',site:'MX'}]}}),
  sourceDetails:async row=>({sourceId:row.sid,title:'Funda TPU',category:'Fundas para móviles',features:'TPU',image:source.urls[0]}),
  editSource:async row=>({sourceId:row.sid,title:source.title,description:source.description,specifications:['iPhone 16 Pro']}),
  erp:async(action,args)=>erp[action]?erp[action](args):({source,template:{sku:source.sku},fill:actual,save:actual})[action]||{}};
 const engine=createWorkbenchEngine({store,createExecutor:()=>executor,createModel:()=>({
  signature:async()=>'signature',
  polish:async(_input,before)=>{await before({signature:'signature'});return draft;},
  ...model
 }),loadResources:async()=>({catalog:{entries:[{name:analysis.template_name,sha256:'fixture'}]},rules:{}}),now:clock});
 return {store,engine,executor,draft,actual};
}

for(const takeover of ['same-action-new-version','new-action','different-item','new-batch','settled-batch-item'])test('late AI success cannot replace '+takeover,async()=>{
 const entered=deferred(),response=deferred();
 const f=liveTask({model:{polish:async(_input,before)=>{await before({signature:'signature'});entered.resolve();return response.promise;}}});
 const {runId}=await f.engine.start({workflow:'edit',quantity:1,ids:['p'],urls:[]});
 await entered.promise;
 const sent=await f.store.readProduct('p');
 assert.equal(sent.receiptFence.batchId,runId);assert.equal(sent.receiptFence.itemId,'p');
 assert.equal(sent.receiptFence.actionId,sent.pending.id);assert.equal(sent.receiptFence.version,sent.version);
 await f.store.change(s=>{
  const row=s.products[0];
  if(takeover==='same-action-new-version')row.version++;
  if(takeover==='new-action')row.pending={id:'new-action',runId,kind:'save'};
  if(takeover==='different-item')row.receiptFence={...row.receiptFence,itemId:'different-item'};
  if(takeover==='new-batch'){
   row.pending={id:sent.pending.id,runId:'new-run',kind:'ai'};
   row.receiptFence={...row.receiptFence,batchId:'new-run'};
  }
  if(takeover==='settled-batch-item')s.runs[0].results={p:'review'};
  row.title='new local title';row.status='needs_review';
 });
 const current=await f.store.readProduct('p');
 response.resolve({...f.draft,description:'Stale description.'});
 await f.engine.drain();
 assert.deepEqual(await f.store.readProduct('p'),current);
 const run=await f.store.readRun(runId);
 assert.equal(run.calls[0].status,'sending');
 assert.equal(run.done.length,0);
});

test('late save with the same action ID cannot clear a newer lock version or grant publish readiness',async()=>{
 const entered=deferred(),response=deferred();
 const f=liveTask({erp:{save:async()=>{entered.resolve();return response.promise;}}});
 const {runId}=await f.engine.start({workflow:'edit',quantity:1,ids:['p'],urls:[]});
 await entered.promise;
 await f.store.change(s=>{const row=s.products[0];row.version++;row.pending.unknown=true;row.status='needs_review';row.error='new save evidence';});
 const pending=await f.store.readProduct('p');
 response.resolve(f.actual);await f.engine.drain();
 assert.deepEqual(await f.store.readProduct('p'),pending);
 assert.equal((await f.store.readRun(runId)).done.length,0);
 await assert.rejects(()=>f.engine.previewPublish({ids:['p'],shop:'mx'}));
});

test('late AI rejection cannot change an acknowledged or superseded call or a newer pending operation',async()=>{
 const entered=deferred(),response=deferred();
 const f=liveTask({model:{polish:async(_input,before)=>{await before({signature:'signature'});entered.resolve();return response.promise;}}});
 const {runId}=await f.engine.start({workflow:'edit',quantity:1,ids:['p'],urls:[]});
 await entered.promise;
 await f.store.change(s=>{
  const row=s.products[0],run=s.runs.find(value=>value.id===runId);
  run.calls[0].status='acknowledged';
  row.pending={id:'new-paid',runId:'other',kind:'ai'};row.version++;row.status='needs_review';
 });
 const current=await f.store.readProduct('p');
 response.reject(Object.assign(Error('old timeout'),{outcomeUnknown:true}));
 await f.engine.drain();
 assert.deepEqual(await f.store.readProduct('p'),current);
 assert.equal((await f.store.readRun(runId)).calls[0].status,'acknowledged');
});

test('late collection callback cannot move the reserved slot or clear a claim owned by another operation',async()=>{
 const f=liveTask(),entered=deferred(),resume=deferred();
 await f.store.change(s=>{s.products[0].status='candidate';s.products[0].collected=false;});
 f.executor.collect=async(row,mark)=>{
  entered.resolve();
  await resume.promise;
  await mark({sourceId:row.sid,collected:true,status:'collected',collectionOrigin:'new',collectionCheck:'tiktok_pending',pending:null});
  return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending'};
 };
 const {runId}=await f.engine.start({workflow:'collect',quantity:1,ids:['p'],urls:[]});
 await entered.promise;
 await f.store.change(s=>{const row=s.products[0];row.version++;row.pending={id:'new-claim',runId:'other-run',kind:'claim',unknown:true};});
 const current=await f.store.readProduct('p');
 resume.resolve();await f.engine.drain();
 assert.deepEqual(await f.store.readProduct('p'),current);
 const run=await f.store.readRun(runId);
 assert.equal(collectionQuota(run).success,0);
 assert.equal(run.items.p.collectionSlot,'active');
 assert.deepEqual(run.done,[]);
});
