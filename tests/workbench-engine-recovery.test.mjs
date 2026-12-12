import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {initialWorkbenchState,sourceUrl} from '../src/workbench-model.js';
import {runSummary,collectionQuota,collectionActions} from '../src/workbench-query.js';
import {installWorkbenchBridge} from '../src/workbench-bridge.js';

const now=Date.parse('2026-12-02T12:00:00Z');
const proof={title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg'};
const catalog={entries:[{name:'大孔仿液态TPU',sha256:'fixture'}]};
const source={text:proof.title,title:proof.title,description:'TPU flexible',urls:[proof.image],sku:['iPhone 16 Pro']};
test('automatic models need no manual fields and are pinned per run without changing defaults',async()=>{
 const f=fixture();await f.store.change(s=>{s.settings.latestModels=[];s.settings.modelsReferenceUrl='';s.settings.modelsReviewedOn='';s.settings.modelsMode='auto';});
 const catalog={version:1,sources:[{id:'apple',name:'Apple',url:'https://support.apple.com/en-us/108044',checkedAt:now,models:['iPhone 18 Pro','iPhone 17 Pro','iPhone 16 Pro']}]};
 const engine=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>({catalog:{entries:[{name:'大孔仿液态TPU',sha256:'fixture'}]},rules:{}}),loadModels:async()=>catalog,now:()=>now});
 await engine.start({workflow:'edit',quantity:1,nativeItems:[{sid:'99',id:'erp-B',accountId:'A'}]});await engine.drain();
 const state=await f.store.read();assert.equal(state.products[0].status,'saved_verified',state.products[0].error);
 assert.deepEqual(state.settings.latestModels,[]);assert.equal(state.settings.modelsReferenceUrl,'');
 assert.deepEqual(state.runs[0].settings.latestModels,catalog.sources[0].models);
 assert.equal(state.runs[0].modelSources[0].url,catalog.sources[0].url);assert.equal(state.runs[0].modelSources[0].checkedAt,now);
 const detail=await engine.dispatch('detail',{id:state.products[0].id});assert.equal(detail.reuse.copy.status,'compatible');
});
function fixture(){
 const state=initialWorkbenchState(),calls=[];
 Object.assign(state.settings,{temporaryShop:'MX',modelsMode:'manual',latestModels:['iPhone 16 Pro'],modelsReviewedOn:'2026-12-02',modelsReferenceUrl:'https://example.test/models'});
 state.capability={passed:true,signature:'sig'};
 const store=createMemoryWorkbenchStore(state),exec={
  runtime:{accountId:'A'},context:async()=>({erp:{connected:true,accountId:'A',shops:[{id:'shop',name:'MX',site:'MX'}]}}),
  discover:async()=>{calls.push('discover');return [];},
  sourceDetails:async p=>({...proof,sourceId:p.sid}),collect:async p=>{calls.push(p.sid);return {sourceId:p.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};},
  editSource:async p=>({...proof,sourceId:p.collectionReceiptSourceId||p.sid,specifications:['iPhone 16 Pro']}),
  verifyCollection:async()=>({found:true,collected:true,collectionOrigin:'verified',collectionCheck:'tiktok_pending'}),
  resolveNativeItems:async items=>items.map(row=>({...row,url:sourceUrl(row.sid),accountId:'A'})),
  erp:async(action,args)=>{calls.push([action,args.expectedItemId]);if(action==='source')return source;if(action==='fill')return {...args.draft,images:source.urls,sku:source.sku};if(action==='save'||action==='verifySaved')return args.expected;return {};}
 };
 const model={signature:async()=> 'sig',analyze:async(s,settings,before)=>{await before({signature:'sig'});calls.push('analyze');return {template_name:'大孔仿液态TPU',confidence:1,needs_review:false,image_issues:[],material_evidence:'TPU',case_type:'funda',supported_models:[{name:'iPhone 16 Pro',evidence:'iPhone 16 Pro'}]};},copy:async(a,s,sku,settings,before)=>{await before({signature:'sig'});calls.push('copy');return {title:proof.title,description:'TPU flexible',models:['iPhone 16 Pro']};}};
 model.polish=async(_input,before)=>model.copy(null,null,null,null,before);
 let seq=0,clock=now;
 const build=()=>createWorkbenchEngine({store,createExecutor:()=>exec,createModel:()=>model,loadResources:async()=>({catalog,rules:{}}),id:()=>String(++seq),now:()=>clock});
 return {engine:build(),store,exec,model,calls,build,advance:ms=>{clock+=ms;}};
}
test('per-batch shop never changes defaults on rejected or successful starts',async()=>{
 const {engine,store}=fixture();await engine.ready();
 const selected=[{sid:'99',id:'erp-B',accountId:'A'}];
 await assert.rejects(engine.start({workflow:'edit',quantity:1,nativeItems:selected,temporaryShop:'unknown'}));
 assert.equal((await store.read()).settings.temporaryShop,'MX');
 await store.change(s=>{s.settings.temporaryShop='';});
 await engine.start({workflow:'edit',quantity:1,nativeItems:selected,temporaryShop:'MX'});
 await engine.drain();
 const state=await store.read();assert.equal(state.settings.temporaryShop,'');
 assert.equal(state.runs[0].settings.temporaryShop,'MX');assert.equal(state.products[0].status,'saved_verified');
});
test('empty edit fails before discovery and native selections retain the ERP id through every write',async()=>{
 const {engine,store,calls,exec}=fixture();await engine.ready();
 await assert.rejects(engine.start({workflow:'edit',quantity:1,ids:[]}),/勾选/);
 await assert.rejects(engine.start({workflow:'edit',quantity:1,urls:[sourceUrl('99')]}),/勾选/);
 const selected=[{sid:'99',id:'erp-B',accountId:'A'}];
 await store.change(s=>s.products.push({id:'another',accountId:'A',erpId:'erp-A',sid:'99',draft:{title:'unrelated'},status:'saved_verified'}));
 const resolve=exec.resolveNativeItems;exec.resolveNativeItems=async()=>[{sid:'99',id:'erp-C',accountId:'A'}];
 await assert.rejects(engine.start({workflow:'edit',quantity:1,nativeItems:selected}),/已变化/);
 assert.equal((await store.read()).runs.length,0);
 exec.resolveNativeItems=resolve;await engine.start({workflow:'edit',quantity:1,nativeItems:selected});await engine.drain();
 const raw=await store.read(),row=raw.products.find(p=>p.erpId==='erp-B');assert.equal(row.status,'saved_verified',row.error);
 assert.deepEqual(raw.products.find(p=>p.erpId==='erp-A').draft,{title:'unrelated'});
 assert.ok(!calls.includes('discover'));assert.ok(calls.filter(Array.isArray).every(([,id])=>id==='erp-B'));
});
test('source urls deduplicate by SID before applying quantity, preserving independent per-item receipts',async()=>{
 const {engine,calls,store}=fixture();const {runId}=await engine.start({workflow:'collect',quantity:2,urls:[sourceUrl('91'),'https://www.shein.com.mx/Case-p-91.html?x=1',sourceUrl('92'),sourceUrl('93')]});
 await engine.drain();assert.deepEqual(calls,['91','92']);
 const record=await engine.dispatch('records',{runId});assert.equal(record.itemPageInfo.total,2);assert.deepEqual(record.items.map(p=>[p.sid,p.outcome]),[['91','success'],['92','success']]);
 assert.equal(record.run.progress.collection.new,2);await store.change(s=>{s.products[0].title='from a later run';});
 assert.equal((await engine.dispatch('records',{runId})).items[0].title,proof.title);
});
test('task records page pending and uncertain items before completed history',async()=>{
 const state=initialWorkbenchState(),completed=Array.from({length:22},(_,i)=>'done-'+i);
 state.runs=[{id:'original',accountId:'A',workflow:'collect',status:'stopped',productIds:[...completed,'retry','claim','unknown','published','untouched'],done:[...completed,'retry','published'],
  items:{retry:{id:'retry',outcome:'review',collectionSlot:'failed'},claim:{id:'claim',outcome:'review',collectionSlot:'claim'},unknown:{id:'unknown',outcome:'review',collectionSlot:'unknown'},published:{id:'published',outcome:'skip',status:'published',collectionSlot:'unknown',collectionCheck:'tiktok_published',collectionPending:false}}}];
 const store=createMemoryWorkbenchStore(state);
 const first=await store.readRecords({accountId:'A',runId:'original',itemPage:1});
 const second=await store.readRecords({accountId:'A',runId:'original',itemPage:2});
 assert.equal(first.itemPageInfo.total,27);
 assert.equal(first.itemPageInfo.pendingTotal,4);
 assert.deepEqual(first.items.slice(0,5).map(item=>[item.id,item.outcome]),[['claim','review'],['unknown','review'],['retry','review'],['untouched','pending'],['done-0','processed']]);
 assert.equal(first.items.length,20);
 assert.deepEqual(second.items.map(item=>item.id),[...completed.slice(16),'published']);
});
test('a shop-bound native selection must match the actual target, while TIKTOKGLOBAL without a shop accepts an authorized MX shop',async()=>{
 const {engine,exec,store,calls}=fixture(),normal=exec.erp,seen=[];
 exec.erp=async(action,args)=>{seen.push(args.expectedShopId);return normal(action,args);};
 const first={sid:'91',id:'910',accountId:'A',shopId:'shop',site:'MX'},second={sid:'92',id:'920',accountId:'A',shopId:'another-shop',site:'MX'};
 const input={workflow:'edit',quantity:2,nativeItems:[first,second]};
 await assert.rejects(engine.start(input),error=>error.code==='WORKBENCH_SHOP');assert.equal((await store.read()).runs.length,0);assert.deepEqual(calls,[]);
 const wrong=input.nativeItems.map(row=>({...row,shopId:'shop'}));exec.resolveNativeItems=async()=>[first,second];
 await assert.rejects(engine.start({...input,nativeItems:wrong}),/绑定其他店铺/);
 const global={...second,shopId:'',site:'TIKTOKGLOBAL'};exec.resolveNativeItems=async()=>[first,global];
 const {runId}=await engine.start({...input,nativeItems:[first,global]});await engine.drain();
 const run=await store.readRun(runId);assert.equal(run.succeeded,2);assert.equal(run.editShopId,'shop');assert.ok(seen.length>0&&seen.every(id=>id==='shop'));
});
test('retry selected failure never quietly finishes a run with unattempted siblings',async()=>{
 const {engine,exec,store,calls}=fixture(),normal=exec.collect;let denied=true;
 exec.collect=async p=>{if(denied)throw Object.assign(new Error('permission'),{code:'WORKBENCH_PERMISSION',requestNotSent:true});return normal(p);};
 const {runId}=await engine.start({workflow:'collect',quantity:3,urls:['31','32','33'].map(sourceUrl)});await engine.drain();let raw=await store.read();
 denied=false;await engine.dispatch('retryIssues',{runId,ids:[raw.products[0].id]});await engine.drain();raw=await store.read();
 assert.equal(raw.runs[0].status,'interrupted');assert.equal(raw.runs[0].issues,0);assert.equal(raw.runs[0].remaining,2);
 await engine.control({runId,command:'resume'});await engine.drain();raw=await store.read();assert.deepEqual(calls,['31','32','33']);assert.equal(raw.runs[0].succeeded,3);assert.equal(raw.runs[0].remaining,0);
});
test('unknown collection readback reconciles both records, skips a later write, and is repeatable',async()=>{
 const {engine,exec,store}=fixture();let sends=0;exec.collect=async()=>{sends++;throw Object.assign(new Error('lost reply'),{outcomeUnknown:true});};
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('88')]});await engine.drain();
 const id=(await store.read()).products[0].id;
 await engine.dispatch('verifyCollection',{id});await engine.dispatch('verifyCollection',{id});
 const records=await engine.dispatch('records',{runId});assert.equal(records.run.status,'finished');assert.equal(records.run.succeeded,1);assert.equal(records.run.issues,0);assert.equal(records.items[0].outcome,'success');assert.equal(records.items[0].stage,'已核验 TikTok 入箱');assert.equal(sends,1);
});

test('a recorded redirect stays in diagnostics while only the original receipt settles the reserved slot',async()=>{
 const {engine,exec,store}=fixture();
 const expected='731112',observed='731113';
 const navigationDiagnostics={from:sourceUrl(expected),omitted:0,hops:[{observer:'webRequest.onBeforeRedirect',at:now+1,
  url:sourceUrl(expected),redirectTo:sourceUrl(observed),httpStatus:302,requestId:'request-1',initiator:'https://www.shein.com.mx'}]};
 let writes=0;
 exec.collect=async(row,mark)=>{
  writes++;
  await mark({collectIntent:true,pending:{kind:'collect'},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{dispatchAt:now-1,clickedAt:now}});
  await mark({collectionTrace:{navigation:{from:expected,to:observed,at:now+1,observer:'tabs.onUpdated'},navigationDiagnostics}});
  throw Object.assign(new Error('variant changed'),{outcomeUnknown:true});
 };
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl(expected),sourceUrl('731115')]});
 await engine.drain();
 let [row]=(await store.read()).products;
 assert.equal(row.collectionTrace.actionId,row.pending.id);
 assert.equal(row.collectionTrace.requestReceipt,null);
 const id=row.id;
 exec.verifyCollection=async()=>({found:false,collectionCheck:'missing'});
 await engine.dispatch('verifyCollection',{id});
 row=await store.readProduct(id);
 assert.match(row.error,/按钮已触发，未收到接单回执/);
 assert.match(row.error,/尚未在当前账号确认原货源入箱/);
 assert.equal(collectionQuota(await store.readRun(runId)).unknown,1);
 const evidence={sourceId:expected,observedId:observed,at:now+2,originalCheck:'missing',observedCheck:'common_unclaimed',erpId:'881892',recordAt:''};
 await store.change(state=>{const previous=state.products.find(item=>item.id===id);previous.pending.variantEvidence=evidence;previous.collectionCheck='suspected_wrong_variant';});
 exec.verifyCollection=async()=>({found:true,collectionCheck:'tiktok_pending',collected:true,erpId:'881893'});
 await engine.dispatch('verifyCollection',{id});
 row=await store.readProduct(id);
 const run=await store.readRun(runId),quota=collectionQuota(run);
 assert.equal(row.collectionCheck,'tiktok_pending');assert.equal(row.pending,null);
 assert.deepEqual(row.collectionTrace.navigationDiagnostics,navigationDiagnostics);
 assert.deepEqual([quota.unknown,quota.available,quota.success,writes],[0,0,1,1]);
 const records=await engine.dispatch('records',{runId});
 assert.ok(records.events.some(event=>event.stage==='采集页跳转'&&event.message.includes(observed)));
 const diagnostics=records.events.filter(event=>event.stage==='采集跳转诊断').map(event=>event.message);
 assert.equal(diagnostics.length,3);
 assert.ok(diagnostics.some(message=>message.includes('页面记录的点击时间 '+new Date(now).toISOString())));
 assert.ok(diagnostics.some(message=>message.includes('HTTP 302')&&message.includes('请求发起来源 https://www.shein.com.mx')));
 assert.ok(records.events.some(event=>event.stage==='入箱结果核验'&&event.message.includes('已核验 TikTok 入箱')));
});
test('a redirected receipt keeps both IDs, reserves one slot and prevents a second click or duplicate receipt',async()=>{
 const {engine,exec,store,calls}=fixture(),alternate='809',erpId='90809';
 const makeReceipt=sid=>({sourceId:sid,collectionReceiptSourceId:alternate,erpId,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'});
 exec.collect=async(row,mark)=>{
  calls.push(row.sid);
  await mark({collectIntent:true,pending:{kind:'collect',sid:row.sid},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{redirectReceiptCandidate:{sid:alternate,at:now}}});
  const receipt=makeReceipt(row.sid);
  await mark({...receipt,pending:null});
  return receipt;
 };
 const {runId}=await engine.start({workflow:'collect',quantity:3,urls:['801',alternate,'802'].map(sourceUrl)});
 await engine.drain();
 const {runs,products}=await store.read(),run=runs.find(r=>r.id===runId);
 const original=products.find(row=>row.sid==='801'),contender=products.find(row=>row.sid==='802');
 assert.deepEqual(calls,['801','802']);
 assert.deepEqual([original.sid,original.collectionReceiptSourceId,original.erpId],['801',alternate,erpId]);
 assert.equal(contender.pending?.kind,'collect');
 assert.equal(contender.erpId,undefined);
 assert.deepEqual([collectionQuota(run).success,collectionQuota(run).unknown],[1,1]);
 exec.verifyCollection=async row=>makeReceipt(row.sid);
 await assert.rejects(()=>engine.dispatch('verifyCollection',{id:contender.id,runId}),/唯一归属/);
 assert.equal((await store.readProduct(contender.id)).pending.kind,'collect');
});
test('the original task stays selectable while the edit operation uses the verified redirected source ID',async()=>{
 const {engine,exec,store}=fixture(),erp=exec.erp;
 exec.collect=async(row,mark)=>{
  await mark({collectIntent:true,pending:{kind:'collect',sid:row.sid},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{redirectReceiptCandidate:{sid:'809',at:now}}});
  const receipt={sourceId:row.sid,collectionReceiptSourceId:'809',erpId:'90809',collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};
  await mark({...receipt,pending:null});
  return receipt;
 };
 await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('801')]});
 await engine.drain();
 exec.erp=async(action,target)=>{assert.equal(target.sourceId,'809');assert.equal(target.expectedItemId,'90809');return erp(action,target);};
 await engine.start({workflow:'edit',quantity:1,nativeItems:[{sid:'809',id:'90809',accountId:'A'}]});
 await engine.drain();
 const [row]=(await store.read()).products;
 assert.deepEqual([row.sid,row.collectionReceiptSourceId,row.erpId,row.status],['801','809','90809','saved_verified']);
});
test('unknown first item stays pending while the same batch continues to untouched items',async()=>{
 const {engine,exec,store,calls}=fixture(),normal=exec.collect;
 exec.collect=async(p,mark)=>{
  if(p.sid!=='41')return normal(p,mark);
  calls.push(p.sid);
  await mark({collectIntent:true,pending:{kind:'collect',tabId:1,documentId:'original'}});
  throw Object.assign(Error('original receipt missing'),{outcomeUnknown:true});
 };
 exec.findCollected=async p=>p.sid==='42'?{collected:true,collectionOrigin:'existing',collectionCheck:'tiktok_pending',erpId:'420'}:null;
 const {runId}=await engine.start({workflow:'collect',quantity:3,urls:['41','42','43'].map(sourceUrl)});
 await engine.drain();
 const run=await store.readRun(runId);
 assert.deepEqual([run.succeeded,run.issues,run.remaining],[1,1,0]);
 assert.deepEqual(calls,['41','43']);
 const first=(await store.read()).products.find(p=>p.sid==='41');
 assert.equal(first.pending.kind,'collect');
});
test('an external claim without a tab does not block another batch and keeps ownership of its late receipt',async()=>{
 const {engine,exec,store,advance,calls}=fixture(),normal=exec.collect;
 exec.collect=async(p,mark)=>{
  if(p.sid!=='41')return normal(p,mark);
  calls.push(p.sid);
  await mark({pending:{kind:'claim',external:true}});
  throw Object.assign(Error('old response missing'),{outcomeUnknown:true});
 };
 const old=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('41')]});
 await engine.drain();advance(1000);
 const fresh=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('43')]});
 await engine.drain();
 assert.deepEqual(calls,['41','43']);
 const prior=(await store.read()).products.find(row=>row.sid==='41');
 assert.equal(prior.pending.runId,old.runId);
 assert.equal(prior.pending.tabId,undefined);
 await engine.dispatch('verifyCollection',{id:prior.id,runId:old.runId});
 const original=await engine.dispatch('records',old),latest=await engine.dispatch('records',fresh);
 assert.deepEqual([original.run.progress.collection.new,original.run.progress.collection.verified],[0,1]);
 assert.deepEqual([latest.run.progress.collection.new,latest.run.progress.collection.verified],[1,0]);
});
test('read-only polling reconciles a delayed receipt once and a long absence stays unknown',async()=>{
 const {engine,exec,store,advance}=fixture();
 let writes=0,reads=0,visible=false;
 exec.collect=async(p,mark)=>{
  writes++;
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect'}});
  throw Object.assign(Error('lost reply'),{outcomeUnknown:true});
 };
 exec.verifyCollection=async p=>{
  reads++;
  return visible&&p.sid==='51'?{found:true,collected:true,collectionCheck:'tiktok_pending',erpId:'510'}:{found:false,collectionCheck:'missing'};
 };
 const first=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('51')]});await engine.drain();
 advance(30000);await engine.pollCollection();
 assert.equal((await store.readRun(first.runId)).issues,1);
 advance(41000);visible=true;await Promise.all([engine.pollCollection(),engine.pollCollection()]);
 let run=await store.readRun(first.runId);
 assert.deepEqual([run.succeeded,run.issues,reads,writes],[1,0,2,1]);
 const firstRow=(await store.read()).products.find(p=>p.sid==='51');
 assert.equal(firstRow.collectionPresence,'appeared');
 assert.equal(firstRow.collectionMethod,'readback');
 const second=await engine.start({workflow:'collect',quantity:2,urls:['52','53'].map(sourceUrl)});await engine.drain();
 advance(400000);await engine.pollCollection();
 run=await store.readRun(second.runId);
 assert.deepEqual([run.succeeded,run.issues,run.remaining,reads,writes],[0,2,0,2,3]);
 const row=(await store.read()).products.find(p=>p.sid==='52');
 await engine.dispatch('verifyCollection',{id:row.id});
 assert.equal((await store.readProduct(row.id)).collectionCheck,'missing');
 assert.equal((await store.readProduct(row.id)).pending.kind,'collect');
 assert.equal(writes,3);
});
test('a spent Step A readback budget retains the slot and allows only an explicit inbox check',async()=>{
 const {engine,exec,store,advance}=fixture();
 let reads=0,sends=0;
 exec.collect=async(_row,mark)=>{
  sends++;
  await mark({collectIntent:true,pending:{kind:'collect'}});
  await mark({collectionReadbackExhausted:true});
  throw Object.assign(new Error('fixture: six receipt rounds expired'),{outcomeUnknown:true});
 };
 exec.verifyCollection=async()=>{reads++;return {found:false,collectionCheck:'missing'};};
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('730')]});
 await engine.drain();
 const [row]=(await store.read()).products;
 assert.equal(row.pending.readbackExhausted,true);
 assert.equal((await store.readRun(runId)).items[row.id].collectionSlot,'unknown');
 advance(30000);await engine.pollCollection();assert.equal(reads,0);
 await engine.dispatch('verifyCollection',{id:row.id});
 assert.equal(reads,1);assert.equal(sends,1);
});
test('two valid misses release the slot, keep the original dispatch, and allow one replacement',async()=>{
 const {engine,exec,store,advance}=fixture(),collect=exec.collect;
 const sources=['741','742','743','744'].map(sid=>({sid,url:sourceUrl(sid)}));
 let checks=0;
 exec.discover=async(_workflow,_limit,skip)=>sources.filter(item=>!skip.has(item.sid)).slice(0,1);
 exec.collect=async(row,mark)=>{
  if(row.sid!=='743')return collect(row,mark);
  await mark({collectIntent:true,pending:{kind:'collect',awaitingSubmissionNotice:true},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now}});
  await mark({collectionTrace:{submittedAt:now+500}});
  return {sourceId:row.sid,accountId:'A',collectionCheck:'not_in_box'};
 };
 exec.verifyCollection=async()=>{checks++;throw new Error('No work was left for background lookup');};
 const {runId}=await engine.start({workflow:'collect',quantity:3});
 await engine.drain();
 const run=await store.readRun(runId),missed=(await store.read()).products.find(row=>row.sid==='743');
 assert.equal(run.status,'finished');
 assert.deepEqual([collectionQuota(run).success,collectionQuota(run).unknown],[3,0]);
 assert.equal(run.results[missed.id],'skip');
 assert.equal(missed.stage,'本轮未入箱');
 assert.equal(missed.pending,null);
 assert.equal(missed.collectIntent,true);
 assert.deepEqual(run.progress.skipped,1);
 advance(30000);await engine.pollCollection();
 assert.equal(checks,0);
 await assert.rejects(engine.start({workflow:'collect',quantity:1,ids:[missed.id]}),/请选择其他货源/);
 const edit=await engine.start({workflow:'edit',quantity:1,nativeItems:[{sid:missed.sid,id:'543',accountId:'A'}]});
 await engine.drain();
 assert.equal((await store.readRun(edit.runId)).succeeded,1);
 assert.equal((await store.readProduct(missed.id)).erpId,'543');
});
test('pending without a submission notice skips background lookup and allows manual verification',async()=>{
 const {engine,exec,store,advance}=fixture();
 let reads=0,sends=0;
 exec.collect=async(row,mark)=>{
  sends++;
  await mark({collectIntent:true,pending:{kind:'collect',awaitingSubmissionNotice:true},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:0}});
  if(row.sid==='731')await mark({collectionTrace:{submittedAt:500}});
  throw Object.assign(new Error('fixture: missing receipt'),{outcomeUnknown:true});
 };
 exec.verifyCollection=async row=>{reads++;return {found:true,collected:true,collectionCheck:'tiktok_pending',erpId:row.sid};};
 await engine.start({workflow:'collect',quantity:2,urls:['731','732'].map(sourceUrl)});
 await engine.drain();
 const [submitted,pending]=(await store.read()).products;
 assert.equal(submitted.pending.awaitingSubmissionNotice,undefined);
 assert.equal(pending.pending.awaitingSubmissionNotice,true);
 advance(30000);await engine.pollCollection();
 assert.equal(reads,1);
 assert.equal((await store.readProduct(submitted.id)).pending,null);
 assert.equal((await store.readProduct(pending.id)).pending.awaitingSubmissionNotice,true);
 await engine.dispatch('verifyCollection',{id:pending.id});
 assert.equal(reads,2);
 assert.equal((await store.readProduct(pending.id)).pending,null);
 assert.equal(sends,2);
});
test('unconfirmed inbox keeps its slot while free slots advance in listing order',async()=>{
 const {engine,exec,store,calls}=fixture(),normal=exec.collect;
 const sources=['860','861','862','863'].map(sid=>({sid,url:sourceUrl(sid)}));
 exec.discover=async(_workflow,limit,skip)=>{
  assert.equal(limit,1);
  const next=sources.find(item=>!skip.has(item.sid));
  if(next.sid==='861')assert.deepEqual(calls,['860']);
  return [next];
 };
 exec.findCollected=async row=>row.sid==='861'?{sourceId:'861',collected:true,collectionOrigin:'existing',collectionCheck:'tiktok_pending'}:null;
 exec.collect=async(row,mark)=>{
  if(row.sid!=='860')return normal(row);
  calls.push(row.sid);
  await mark({collectIntent:true,pending:{kind:'collect'}});
  await mark({collectionReadbackExhausted:true});
  throw Object.assign(Error('原货源六轮核验无回执'),{outcomeUnknown:true});
 };
 const {runId}=await engine.start({workflow:'collect',quantity:2});
 await engine.drain();
 const state=await store.read(),run=state.runs.find(row=>row.id===runId),pending=state.products.find(row=>row.sid==='860');
 assert.deepEqual(calls,['860','862']);
 assert.deepEqual([collectionQuota(run).success,collectionQuota(run).unknown,collectionQuota(run).available],[1,1,0]);
 assert.equal(pending.pending.runId,runId);
 assert.equal(pending.pending.readbackExhausted,true);
 assert.equal(pending.collectIntent,true);
 assert.equal(pending.status,'needs_review');
 assert.ok(run.events.some(event=>event.stage==='采集待核对'&&event.message.includes('860')));
});
test('Step A only accepts inbox receipts with the original source ID and TikTok pending status',async()=>{
 for(const receipt of [{collected:true},{sourceId:'991',collected:true,collectionCheck:'tiktok_pending'},
  {sourceId:'990',collected:true,collectionCheck:'common_unclaimed'}]){
  const {engine,exec,store}=fixture();
  exec.collect=async(_row,mark)=>{
   await mark({collectIntent:true,pending:{kind:'collect'}});
   return receipt;
  };
  const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('990')]});
  await engine.drain();
  const [row]=(await store.read()).products,run=await store.readRun(runId);
  assert.equal(row.status,'needs_review');
  assert.equal(row.collectIntent,true);
  assert.equal(row.pending.unknown,true);
  assert.deepEqual([collectionQuota(run).success,collectionQuota(run).unknown],[0,1]);
 }
});
test('the engine uses the same read-only preparation for skipping existing receipts and dispatch',async()=>{
 const {engine,exec,store}=fixture(),prepared=new Map(),writes=[];
 exec.findCollected=async()=>assert.fail('the legacy precheck must not run in parallel with the new preparation');
 exec.sourceDetails=async()=>assert.fail('the engine must not open a second editable source context');
 exec.prepareCollection=async row=>{
  const existing=row.sid==='871'?{sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'existing',erpId:'123'}:null;
  const result={anchor:{sid:row.sid},box:{existing}};
  prepared.set(row.sid,result);
  return result;
 };
 exec.collect=async(row,_mark,preparation)=>{
  assert.equal(preparation,prepared.get(row.sid));
  writes.push(row.sid);
  return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};
 };
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:['871','872'].map(sourceUrl)});
 await engine.drain();
 const state=await store.read(),run=state.runs.find(row=>row.id===runId);
 assert.deepEqual([...prepared.keys()],['871','872']);
 assert.deepEqual(writes,['872']);
 assert.deepEqual([collectionQuota(run).existing,collectionQuota(run).success],[1,1]);
});
test('a source detail timeout releases its slot and continues to the next product in the batch',async()=>{
 const {engine,exec,store}=fixture(),reads=[],writes=[];
 exec.prepareCollection=async row=>{
  reads.push(row.sid);
  if(row.sid==='871')throw Object.assign(new Error('希音商品详情属性未加载完整，已跳过。'),{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
  return {anchor:{sid:row.sid},box:{}};
 };
 exec.collect=async row=>{
  writes.push(row.sid);
  return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};
 };
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:['871','872'].map(sourceUrl)});
 await engine.drain();
 const state=await store.read(),run=state.runs.find(row=>row.id===runId),skipped=state.products.find(row=>row.sid==='871');
 assert.deepEqual(reads,['871','872']);
 assert.deepEqual(writes,['872']);
 assert.equal(run.status,'finished');
 assert.equal(run.results[skipped.id],'skip');
 assert.equal(Boolean(skipped.pending||skipped.collectIntent),false);
 assert.deepEqual([collectionQuota(run).success,collectionQuota(run).unknown],[1,0]);
});
test('automatic collection readback is due at the minimum spacing and ends five minutes after the original intent',async()=>{
 const {engine,exec,store,advance}=fixture();
 let sends=0,reads=0;
 exec.collect=async(_row,mark)=>{
  sends++;
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect'}});
  throw Object.assign(new Error('fixture collection timeout'),{outcomeUnknown:true});
 };
 exec.verifyCollection=async()=>{reads++;return {found:false,collectionCheck:'missing'};};
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('731')]});
 await engine.drain();
 const {id,pending}=(await store.read()).products[0];
 assert.equal(pending.startedAt,now);
 for(const [delta,expected] of [[24999,0],[1,1],[24999,1],[1,2],[250000,3],[1,3]]){
  advance(delta);await engine.pollCollection();assert.equal(reads,expected);
 }
 const row=await store.readProduct(id),run=await store.readRun(runId);
 assert.equal(row.pending.id,pending.id);
 assert.equal(row.pending.startedAt,pending.startedAt);
 assert.equal(run.items[id].collectionSlot,'unknown');
 assert.equal(run.succeeded,0);
 await engine.dispatch('verifyCollection',{id});
 assert.equal(reads,4);assert.equal(sends,1);
 assert.equal((await store.readProduct(id)).pending.id,pending.id);
});
test('an unresolved collection schedules the next background check in half a minute', {timeout:2000}, async t=>{
 const store=createMemoryWorkbenchStore(initialWorkbenchState());
 const scheduled=Promise.withResolvers();
 const {promise,resolve}=scheduled;
 store.readActivity=async()=>({pending:true,active:false});
 const bridge=installWorkbenchBridge({
  store,resourcesLoader:async()=>({}),
  chromeApi:{
   runtime:{onMessage:{addListener(){},removeListener(){}}},
   alarms:{create:(name,options)=>resolve({name,options}),clear:()=>resolve(null)}
  }
 });
 t.after(()=>bridge.dispose());
 const alarm=await promise;
 assert.ok(alarm?.name);
 assert.deepEqual(alarm.options,{delayInMinutes:0.5});
});
test('the background alarm resumes allocation after restart and fills the original batch with no workbench requests', {timeout:3000},async t=>{
 const {engine,exec,store}=fixture();
 let sends=0,activeAccount=false;
 const batches=[],arrived=new Set();
 exec.collect=async(row,mark)=>{
  sends++;
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect',autoAllocate:true,awaitingSubmissionNotice:true},
   collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now,submittedAt:now+1000}});
  return {sourceId:row.sid,accountId:row.accountId,collectionCheck:'common_allocating',
   allocation:{sourceId:row.sid,erpId:row.sid,receivedAt:now+2000}};
 };
 exec.verifyAllocations=async rows=>{
  batches.push(rows.map(row=>row.sid));
  if(!activeAccount)throw Error('Original account offline');
  return rows.filter(row=>arrived.has(row.sid)).map(row=>({id:row.id,sourceId:row.sid,accountId:row.accountId,
   found:true,collected:true,collectionCheck:'tiktok_pending',erpId:row.sid}));
 };
 const {runId}=await engine.start({workflow:'collect',quantity:2,urls:['801','802'].map(sourceUrl)});
 await engine.drain();
 let run=await store.readRun(runId);
 assert.deepEqual([run.status,collectionQuota(run).allocating,collectionQuota(run).available],['blocked',2,0]);
 assert.deepEqual(collectionActions(run).verify,[]);
 assert.deepEqual(collectionActions(run).claim,[]);

 // A new bridge models a reloaded service worker. No page opens or sends a message.
 assert.deepEqual(batches,[['801']]);
 batches.length=0;
 let onAlarm,onStartup,scheduled=Promise.withResolvers();
 const bridge=installWorkbenchBridge({store,resourcesLoader:async()=>({}),createExecutor:()=>exec,chromeApi:{
  runtime:{onMessage:{addListener(){},removeListener(){}},onStartup:{addListener(fn){onStartup=fn},removeListener(){}},sendMessage:async()=>{}},
  alarms:{onAlarm:{addListener(fn){onAlarm=fn},removeListener(){}},create:name=>scheduled.resolve(name),clear:()=>scheduled.resolve(null)}
 }});
 t.after(()=>bridge.dispose());
 const alarm=await scheduled.promise;
 assert.ok(alarm);
 const wake=fn=>{scheduled=Promise.withResolvers();fn();return scheduled.promise;};
 assert.equal(await wake(()=>onStartup()),alarm);
 assert.deepEqual(batches,[['801','802']]);
 assert.equal((await store.readRun(runId)).succeeded,0);
 activeAccount=true;arrived.add('801');
 assert.equal(await wake(()=>onAlarm({name:alarm})),alarm);
 assert.deepEqual(batches,[['801','802'],['801','802']]);
 run=await store.readRun(runId);
 assert.deepEqual([run.succeeded,collectionQuota(run).allocating],[1,1]);
 arrived.add('802');
 assert.equal(await wake(()=>onAlarm({name:alarm})),null);
 run=await store.readRun(runId);
 assert.deepEqual([run.status,run.succeeded,collectionQuota(run).allocating,sends],['finished',2,0,2]);
 assert.deepEqual(batches.at(-1),['802']);
});
test('a closed batch reserves a submitted item, avoids a replacement and fills the original batch in the background',async()=>{
 const {engine,store,exec,build,advance}=fixture();
 const sent=[],checks=[];
 exec.collect=async(row,mark)=>{
  sent.push(row.sid);
  if(row.sid!=='811')return {sourceId:row.sid,accountId:row.accountId,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect',autoAllocate:true,responseRequired:true,awaitingSubmissionNotice:true},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now,submittedAt:now+1000,submissionId:'matched-uuid'}});
  return {sourceId:row.sid,accountId:row.accountId,collectionCheck:'common_allocating',allocation:{sourceId:row.sid,nextCheckAt:now+661000}};
 };
 exec.verifyAllocations=async rows=>{
  checks.push(rows.map(row=>row.sid));
  return rows.map(row=>({id:row.id,sourceId:row.sid,accountId:row.accountId,found:true,collected:true,collectionCheck:'tiktok_pending',erpId:'9911'}));
 };
 const {runId}=await engine.start({workflow:'collect',quantity:2,urls:['811','812','813'].map(sourceUrl)});
 await engine.drain();
 let run=await store.readRun(runId);
 assert.deepEqual([run.status,run.collectionClosed,collectionQuota(run).success,collectionQuota(run).allocating,collectionQuota(run).available],['incomplete',true,1,1,0]);
 assert.deepEqual(sent,['811','812']);
 const background=build();await background.ready();
 await background.pollCollection();
 assert.deepEqual(checks,[]);
 advance(661000);
 await background.pollCollection();
 run=await store.readRun(runId);
 assert.deepEqual([run.status,collectionQuota(run).success,collectionQuota(run).allocating],['finished',2,0]);
 assert.deepEqual(checks,[['811']]);
 assert.deepEqual(sent,['811','812']);
});
test('confirmed clicks without responses share an account readback after restart and never start a replacement',async()=>{
 const {engine,store,exec,build,advance}=fixture();
 const sent=[],arrived=new Set(),checks=[];
 exec.collect=async(row,mark)=>{
  sent.push(row.sid);
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect',sid:row.sid,accountId:row.accountId,autoAllocate:true,
    responseRequired:true,awaitingSubmissionNotice:true},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now}});
  throw Object.assign(Error('document changed before response'),{outcomeUnknown:true});
 };
 exec.verifyAllocations=async rows=>{
  checks.push(rows.map(row=>row.sid));
  return rows.filter(row=>arrived.has(row.sid)).map(row=>({
    id:row.id,sourceId:row.sid,accountId:row.accountId,found:true,collected:true,collectionCheck:'tiktok_pending',erpId:'99'+row.sid
  }));
 };
 const {runId}=await engine.start({workflow:'collect',quantity:2,urls:['821','822','823'].map(sourceUrl)});
 await engine.drain();
 let run=await store.readRun(runId);
 assert.deepEqual([run.status,run.collectionClosed,collectionQuota(run).allocating,collectionQuota(run).available],['incomplete',true,2,0]);
 assert.deepEqual(sent,['821','822']);
 assert.deepEqual(checks,[['821']]);
 checks.length=0;
 const background=build();await background.ready();
 await background.pollCollection();
 assert.deepEqual(checks,[['821','822']]);
 arrived.add('822');advance(60000);await background.pollCollection();
 assert.deepEqual([collectionQuota(await store.readRun(runId)).success,collectionQuota(await store.readRun(runId)).allocating],[1,1]);
 arrived.add('821');advance(60000);await background.pollCollection();
 run=await store.readRun(runId);
 assert.deepEqual([run.status,collectionQuota(run).success,collectionQuota(run).allocating],['finished',2,0]);
 assert.deepEqual(checks,[['821','822'],['821','822'],['821']]);
 assert.deepEqual(sent,['821','822']);
});
test('a five-item batch records earlier arrivals while later items are still being collected',async()=>{
 const {engine,store,exec,advance}=fixture();
 const sent=[],checks=[];
 let successBeforeLast;
 exec.collect=async(row,mark)=>{
  if(row.sid==='835'){
   const current=(await store.read()).runs.find(run=>run.status==='running');
   successBeforeLast=collectionQuota(current).success;
  }
  sent.push(row.sid);
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect',sid:row.sid,accountId:row.accountId,autoAllocate:true,
    responseRequired:true,awaitingSubmissionNotice:true},collectionTrace:{sourceId:row.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now+sent.length}});
  advance(20000);
  throw Object.assign(Error('document changed before response'),{outcomeUnknown:true});
 };
 exec.verifyAllocations=async rows=>{
  checks.push(rows.map(row=>row.sid));
  if(sent.length===1)return [];
  return rows.map(row=>({id:row.id,sourceId:row.sid,accountId:row.accountId,found:true,collected:true,collectionCheck:'tiktok_pending',erpId:'99'+row.sid}));
 };
 const {runId}=await engine.start({workflow:'collect',quantity:5,urls:['831','832','833','834','835','836'].map(sourceUrl)});
 await engine.drain();
 assert.deepEqual(sent,['831','832','833','834','835']);
 assert.equal(successBeforeLast,4);
 assert.deepEqual(checks,[['831'],['831','832'],['833'],['834']]);
 const {status}=await store.readRun(runId);
 assert.equal(status,'incomplete');
 await engine.pollCollection();
 assert.deepEqual(sent,['831','832','833','834','835']);
 const finished=await store.readRun(runId);
 assert.deepEqual([finished.status,collectionQuota(finished).success],['finished',5]);
});
test('automatic badge selection does not reuse finished history or disturb unresolved work',async()=>{
 const {engine,exec,store}=fixture();await engine.ready();
 const url='https://www.shein.com.mx/Cases-c-3340.html?sort=8&page=2';
 const history={id:'prior',sid:'71',url:sourceUrl('71'),accountId:'A',status:'collected',collected:true,collectIntent:true,erpId:'701'};
 const pending={id:'unresolved',sid:'72',accountId:'A',status:'needs_review',pending:{id:'waiting',kind:'collect',runId:'previous'}};
 await store.change(s=>s.products.push(structuredClone(history),structuredClone(pending)));
 const skipped=[],prepared=[];
 exec.discover=async(_workflow,_limit,skip)=>{
  skipped.push([...skip]);
  return [{sid:'71',url:sourceUrl('71'),listingUrl:url}];
 };
 exec.prepareCollection=async(p,opts)=>{prepared.push([p.id,opts.listingUrl]);return {box:{listingUrl:opts.listingUrl}};};
 exec.verifyCollection=exec.findCollected=async()=>{throw Error('no legacy precheck');};
 exec.collect=async(p,mark)=>{
  await mark({collectIntent:true,collectionAbsentBefore:false,pending:{kind:'collect',sid:p.sid,accountId:p.accountId,
    listingChecked:true,autoAllocate:true,responseRequired:true,awaitingSubmissionNotice:true},collectionTrace:{sourceId:p.sid}});
  await mark({collectionClick:'collect',collectionTrace:{clickedAt:now}});
  throw Object.assign(Error('no submission response'),{outcomeUnknown:true});
 };
 const {runId}=await engine.start({workflow:'collect',quantity:1});await engine.drain();
 const snapshot=await store.read(),fresh=snapshot.products.find(p=>p.sid==='71'&&p.id!=='prior');
 assert.deepEqual(skipped,[['72']]);
 assert.deepEqual(prepared,[[fresh.id,url]]);
 assert.equal(fresh.pending.allocation.confirmedClickAt,now);
 assert.equal(fresh.collectionAbsentBefore,false);
 assert.deepEqual(snapshot.products.find(p=>p.id==='prior'),history);
 assert.deepEqual(snapshot.products.find(p=>p.id==='unresolved'),pending);
 let erpId='701';
 exec.verifyAllocations=async()=>[{id:fresh.id,accountId:'A',sourceId:'71',erpId,collected:true,found:true,collectionCheck:'tiktok_pending'}];
 await engine.pollCollection();
 assert.equal(collectionQuota(await store.readRun(runId)).success,0,'never assign a previously credited ERP row');
 erpId='702';await store.change(s=>{s.products.find(p=>p.id===fresh.id).pending.allocation.nextCheckAt=0;});
 await engine.pollCollection();
 assert.equal(collectionQuota(await store.readRun(runId)).success,1);
 assert.equal((await store.read()).products.find(p=>p.id===fresh.id).erpId,erpId);
});
test('old in-box evidence never counts as a receipt when this batch cannot read the TK row',async()=>{
 const {engine,store,exec}=fixture();await engine.ready();
 await store.change(s=>s.products.push({id:'history',sid:'85',url:sourceUrl('85'),accountId:'A',status:'collected',collected:true,collectionVerified:true,collectionCheck:'tiktok_pending',collectionOrigin:'new',stage:'已确认入箱'}));
 const confirmed=exec.verifyCollection;exec.verifyCollection=async()=>{throw Error('列表状态不可读');};
 const {runId}=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('85')]});await engine.drain();
 let records=await engine.dispatch('records',{runId});
 assert.equal(records.run.succeeded,0);assert.equal(records.run.issues,1);assert.equal(records.run.progress.collection?.verified||0,0);assert.equal(records.items[0].collectionOrigin,'');
 exec.verifyCollection=async()=>({found:false,collectionCheck:'missing'});
 await engine.dispatch('verifyCollection',{id:'history'});records=await engine.dispatch('records',{runId});
 assert.equal(records.run.issues,1);assert.equal(records.run.succeeded,0);assert.equal(records.items[0].collectionOrigin,'');
 exec.verifyCollection=confirmed;
 await engine.dispatch('verifyCollection',{id:'history'});records=await engine.dispatch('records',{runId});
 assert.deepEqual(records.run.progress.collection,{existing:1,new:0,claimed:0,verified:1});assert.equal(records.run.succeeded,0);assert.equal(records.items[0].collectionOrigin,'existing');
});
test('a newly confirmed collection remains counted exactly once if that batch later fails editing',async()=>{
 const {engine,store,exec}=fixture();exec.collect=async(p,mark)=>{const receipt={sourceId:p.sid,collected:true,collectionVerified:true,collectionCheck:'tiktok_pending',collectionOrigin:'new',pending:null};await mark(receipt);return receipt;};
 exec.erp=async()=>{throw Object.assign(Error('shop read failed'),{requestNotSent:true});};
 const {runId}=await engine.start({workflow:'collect_edit',quantity:1,urls:[sourceUrl('84')]});await engine.drain();
 const record=await engine.dispatch('records',{runId});assert.equal(record.run.issues,1);
 assert.deepEqual(record.run.progress.collection,{existing:0,new:1,claimed:0,verified:0});assert.equal(record.items[0].collectionOrigin,'new');
 const second=await engine.start({workflow:'collect_edit',quantity:1,ids:[(await store.read()).products[0].id]});await engine.drain();
 const repeated=await engine.dispatch('records',second);assert.equal(repeated.run.issues,0);assert.equal(repeated.run.collectionQuota.success,0);assert.equal(repeated.run.progress.collection?.new||0,0);
});
for(const target of [1,2,3])test(`collection goal ${target} skips duplicates and failures and resumes discovery at the saved cursor`,async()=>{
 const {store,model,exec,calls}=fixture(),normal=exec.collect;
 let cursor=0;
 exec.discover=async(_,limit,skip,saved)=>{
  assert.equal(saved?.cursor||0,cursor);
  const candidates=['91','92','93','94','95','96'].filter(sid=>!skip.has(sid)).slice(0,limit).map(sid=>({sid,url:sourceUrl(sid)}));
  cursor+=candidates.length;
  return candidates;
 };
 exec.findCollected=async p=>p.sid==='91'?{collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'existing',erpId:'910'}:null;
 exec.collect=async p=>{
  if(p.sid==='92'){calls.push(p.sid);throw Object.assign(new Error('fixture explicitly not sent'),{requestNotSent:true});}
  return normal(p);
 };
 // Emit a production-style checkpoint on each discovery slice.
 const runner=createWorkbenchEngine({store,createExecutor:({onProgress})=>({...exec,discover:async(...args)=>{
  const candidates=await exec.discover(...args);
  await onProgress({selectionCheckpoint:{cursor:(args[3]?.cursor||0)+candidates.length,result:candidates}});
  return candidates;
 }}),createModel:()=>model,loadResources:async()=>({catalog,rules:{}}),now:()=>now});
 const run=await runner.start({workflow:'collect',quantity:target});
 await runner.drain();
 const record=await runner.dispatch('records',run);
 assert.equal(record.run.status,'finished');
 assert.equal(record.run.collectionQuota.success,target);
 assert.deepEqual(calls,['92',...['93','94','95'].slice(0,target)]);
 assert.equal(record.run.collectionQuota.existing,1);
 assert.equal(record.run.collectionQuota.failed,1);
});
test('full quota offers verification only, then a confirmed failure releases exactly one slot',async()=>{
 const {engine,exec,store,calls}=fixture(),normal=exec.collect;
 exec.collect=async(p,mark)=>{
  if(p.sid!=='97')return normal(p);
  calls.push(p.sid);await mark({collectIntent:true,pending:{kind:'collect'}});
  throw Object.assign(Error('source document changed after clicking'),{outcomeUnknown:true,scopeChanged:true});
 };
 const run=await engine.start({workflow:'collect',quantity:2,urls:['96','97','98','99'].map(sourceUrl)});
 await engine.drain();
 let records=await engine.dispatch('records',run);
 assert.deepEqual(records.run.collectionActions,{verify:1,claim:0,retry:0});
 assert.deepEqual(runSummary(records.run).collectionActions,records.run.collectionActions);
 assert.deepEqual(runSummary(records.run).collectionQuota,records.run.collectionQuota);
 assert.deepEqual([records.run.collectionQuota.success,records.run.collectionQuota.available],[1,0]);
 const pending=(await store.read()).products.find(row=>row.sid==='97').pending.id;
 exec.verifyCollection=async()=>({found:false,collectionCheck:'missing'});
 await engine.dispatch('verifyCollectionBatch',run);
 assert.deepEqual(calls,['96','97']);
 assert.equal((await store.read()).products.find(row=>row.sid==='97').pending.id,pending);
 exec.verifyCollection=async()=>({found:true,collectionCheck:'failed_current',failureKey:'fixture-97'});
 await engine.dispatch('verifyCollectionBatch',run);await engine.drain();
 records=await engine.dispatch('records',run);
 assert.deepEqual(calls,['96','97','98']);
 assert.deepEqual([records.run.status,records.run.collectionQuota.success,records.run.collectionQuota.unknown],['finished',2,0]);
});
test('stopping a blocked goal preserves intent and late receipts without starting replacements',async()=>{
 const {engine,exec,store,calls}=fixture();
 exec.collect=async(p,mark)=>{calls.push(p.sid);await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect'}});throw Object.assign(Error('lost'),{outcomeUnknown:true});};
 const run=await engine.start({workflow:'collect',quantity:2,urls:['71','72','73'].map(sourceUrl)});await engine.drain();
 await engine.control({...run,command:'stop'});
 await engine.dispatch('verifyCollectionBatch',run);await engine.drain();
 assert.deepEqual(calls,['71','72']);
 const record=await engine.dispatch('records',run);
 assert.equal(record.run.status,'stopped');
 assert.equal(record.run.collectionQuota.success,2);
 assert.equal((await store.read()).products[0].pending,null);
});
test('verified common-box receipt keeps its slot until the original item is claimed',async()=>{
 const {engine,exec,calls}=fixture(),normal=exec.collect;
 exec.collect=async(p,mark)=>{
  if(p.sid!=='61')return normal(p);
  if(p.collectorConfirmed){
   calls.push('claim:'+p.sid);
   return {sourceId:p.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'claimed',erpId:'610'};
  }
  calls.push('collect:'+p.sid);
  await mark({collectIntent:true,collectionAbsentBefore:true,pending:{kind:'collect'}});
  throw Object.assign(Error('lost'),{outcomeUnknown:true});
 };
 const run=await engine.start({workflow:'collect',quantity:1,urls:['61','62'].map(sourceUrl)});
 await engine.drain();
 exec.verifyCollection=async()=>({found:true,collectionCheck:'common_unclaimed'});
 await engine.dispatch('verifyCollectionBatch',run);
 let {run:current}=await engine.dispatch('records',run);
 assert.deepEqual(current.collectionActions,{verify:0,claim:1,retry:0});
 assert.equal(current.collectionQuota.available,0);
 await engine.dispatch('retryIssues',{...run,claim:true});await engine.drain();
 current=(await engine.dispatch('records',run)).run;
 assert.deepEqual(calls,['collect:61','claim:61']);
 assert.equal(current.collectionQuota.success,1);
 assert.equal(current.progress.collection.claimed,1);
});
for(const count of [1,2,3])test(`source discovery verification preserves checkpoint while ${count} selected products are edited`,async()=>{
 const {engine,exec,store}=fixture();
 exec.discover=async()=>{throw Object.assign(new Error('verify'),{verification:true,waiting:{tabId:1,kind:'shein'},requestNotSent:true});};
 const old=await engine.start({workflow:'collect',quantity:3});await engine.drain();
 const before=await store.readRun(old.runId);assert.equal(before.status,'waiting_verification');
 await engine.dispatch('settings',{settings:(await store.read()).settings});
 await engine.start({workflow:'edit',quantity:count,nativeItems:Array.from({length:count},(_,i)=>({sid:String(99+i),id:'erp-'+i,accountId:'A'}))});await engine.drain();
 assert.deepEqual(await store.readRun(old.runId),before);
 assert.equal((await store.read()).products.length,count);assert.ok((await store.read()).products.every(row=>row.status==='saved_verified'));
});
test('stopped verification loses continuation rights, concurrent controls own a single slot',async()=>{
 const {engine,exec,store,build}=fixture();let release,entered;
 const enteredPromise=new Promise(resolve=>entered=resolve),pause=new Promise(resolve=>release=resolve);
 exec.collect=async()=>{throw Object.assign(new Error('verify'),{verification:true,waiting:{tabId:1,kind:'shein'},requestNotSent:true});};
 const first=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('50')]});await engine.drain();
 exec.resumeVerification=async()=>{entered();await pause;};
 const resume=engine.dispatch('resumeVerification',first);await enteredPromise;await engine.control({...first,command:'stop'});release();await assert.rejects(resume,/变化/);
 assert.equal((await store.read()).runs[0].waiting,null);const restored=build();await restored.ready();
 let releaseSecond,started;const found=new Promise(r=>started=r);exec.discover=async()=>{started();await new Promise(r=>releaseSecond=r);return [];};
 const second=await restored.start({workflow:'collect',quantity:1});await found;
 await assert.rejects(restored.control({...first,command:'retry'}),/正在执行/);
 await assert.rejects(restored.dispatch('probe'),/对应批次/);await restored.recover();
 assert.equal((await store.readRun(second.runId)).status,'running');releaseSecond();await restored.drain();
});
test('JSON import preview and confirmation share complete validation and leave the store untouched on invalid data',async()=>{
 const {engine,store}=fixture();const data={format:'personal-tk-workbench',version:1,products:[1,1,2].map(sid=>({sid:String(sid),url:sourceUrl(sid)}))};
 const preview=await engine.dispatch('importPreview',{data});assert.equal(preview.importable,2);assert.equal(preview.duplicates,1);assert.equal((await store.read()).products.length,0);
 const invalid={...data,products:[...data.products,{sid:'3',url:sourceUrl(4)}]};for(const action of ['import','importPreview'])await assert.rejects(engine.dispatch(action,{data:invalid}));
 await assert.rejects(engine.dispatch('import',{data:{...data,accountId:'B'}}),/账号/);
 assert.equal((await engine.dispatch('import',{data,accountId:preview.accountId})).imported,2);
 assert.equal((await engine.dispatch('importPreview',{data})).importable,0);
});
test('five collected items are edited exactly once when a save response is lost and the worker restarts',async()=>{
 const {engine,exec,store,build,calls}=fixture(),sids=['901','902','903','904','905'];
 await engine.start({workflow:'collect',quantity:5,urls:sids.map(sourceUrl)});await engine.drain();
 const ids=(await store.read()).products.map(p=>p.id),normal=exec.erp,sends=[];
 exec.erp=async(action,args)=>{
  if(action==='save'){sends.push(args.sourceId);if(args.sourceId==='903')throw Object.assign(new Error('lost save response'),{outcomeUnknown:true});}
  return normal(action,args);
 };
 const {runId}=await engine.start({workflow:'edit',quantity:5,ids});await engine.drain();const restarted=build();await restarted.ready();
 assert.equal((await store.readRun(runId)).status,'blocked');
 await restarted.dispatch('checkSave',{id:ids[2]});
 assert.equal((await store.readRun(runId)).remaining,2);
 await restarted.control({runId,command:'resume'});await restarted.drain();
 const records=await restarted.dispatch('records',{runId});
 assert.deepEqual(sends,sids);assert.deepEqual(calls.filter(x=>typeof x==='string'&&sids.includes(x)),sids);
 assert.deepEqual(records.items.map(row=>row.outcome),sids.map(()=>'success'));assert.equal(records.run.succeeded,5);assert.equal(records.run.issues,0);assert.equal(records.run.remaining,0);
});
test('manual save with verified provenance requires zero AI configuration and blocks changed evidence',async()=>{
 const {engine,store,exec,model,calls}=fixture(),erp=exec.erp;let live=source;
 exec.erp=async(action,args)=>{
  if(action==='source')return live;
  const result=await erp(action,args);
  if(action==='save')live={...live,title:result.title,description:result.description};
  return result;
 };
 await engine.start({workflow:'collect_edit',quantity:1,urls:[sourceUrl('881')]});await engine.drain();
 const row=(await store.read()).products[0];await engine.dispatch('saveDraft',{id:row.id,title:proof.title,description:'Mi texto manual'});
 model.signature=async()=>{throw Error('removed key');};await store.change(s=>{s.capability=null;});
 const expectedPaid=calls.filter(x=>x==='analyze'||x==='copy').length;
 await engine.start({workflow:'edit',quantity:1,ids:[row.id]});await engine.drain();assert.equal((await store.readProduct(row.id)).verified.description,'Mi texto manual');
 await engine.dispatch('saveDraft',{id:row.id,title:proof.title,description:'Segunda revisión'});
 await store.change(s=>{s.settings.latestModels.push('iPhone 15');});
 await engine.start({workflow:'edit',quantity:1,ids:[row.id]});await engine.drain();
 assert.equal((await store.readProduct(row.id)).verified.description,'Segunda revisión');
 await engine.dispatch('saveDraft',{id:row.id,title:proof.title,description:'Tercera revisión'});
 const readSource=exec.editSource;
 exec.editSource=async row=>({...await readSource(row),features:'Ahora las especificaciones son distintas.'});
 await engine.start({workflow:'edit',quantity:1,ids:[row.id]});await engine.drain();
 const changed=await store.readProduct(row.id);assert.equal(changed.status,'needs_review');assert.equal(changed.manualDraft.description,'Tercera revisión');assert.match(changed.error,/已变化/);
 assert.equal(calls.filter(x=>x==='analyze'||x==='copy').length,expectedPaid);
});
test('legacy verified row binds only when current native lookup and local history are both unique',async()=>{
 const {engine,store}=fixture();await engine.ready();
 const base={id:'legacy',accountId:'A',sid:'77',url:sourceUrl('77'),status:'collected',collected:true,collectionVerified:true};
 await store.change(s=>{s.products.push({...base},{...base,id:'another'});});
 const command={workflow:'edit',quantity:1,nativeItems:[{id:'700',sid:'77',sourceUrl:base.url,accountId:'A'}]};
 await assert.rejects(engine.start(command),/唯一/);await store.change(s=>{s.products.pop();});
 await engine.start(command);await engine.drain();const raw=await store.read();assert.equal(raw.products.length,1);assert.equal(raw.products[0].erpId,'700');assert.deepEqual(raw.runs[0].productIds,['legacy']);
});
test('explicit manual-only intent cannot be downgraded into a paid edit when the draft is missing',async()=>{
 const {engine,store,model,calls}=fixture();await engine.ready();let signatures=0;
 await store.change(s=>s.products.push({id:'row',sid:'82',url:sourceUrl('82'),status:'collected',accountId:'A',collectionVerified:true}));
 model.signature=async()=>{signatures++;return 'sig';};
 await assert.rejects(engine.start({workflow:'edit',quantity:1,ids:['row'],manualOnly:true}),/手工文案/);
 assert.equal(signatures,0);assert.deepEqual(calls,[]);assert.equal((await store.read()).runs.length,0);
});
test('an old batch cannot claim a newer batch’s receipt before or after readback',async()=>{
 const {engine,store,exec}=fixture();let reads=0;
 exec.collect=async()=>{throw Object.assign(Error('not sent'),{requestNotSent:true});};
 const old=await engine.start({workflow:'collect',quantity:1,urls:[sourceUrl('86')]});await engine.drain();
 const id=(await store.read()).products[0].id;
 exec.collect=async()=>{throw Object.assign(Error('lost response'),{outcomeUnknown:true});};
 const current=await engine.start({workflow:'collect',quantity:1,ids:[id]});await engine.drain();
 const normal=exec.verifyCollection;exec.verifyCollection=p=>{reads++;return normal(p);};
 const raw=await store.read(),oldBefore=raw.runs.find(run=>run.id===old.runId);
 await assert.rejects(engine.control({...old,command:'retry'}),error=>error.code==='WORKBENCH_STALE');
 assert.equal(reads,0);assert.deepEqual((await store.readProduct(id)).pending,raw.products[0].pending);
 await engine.dispatch('verifyCollection',{id});
 await assert.rejects(engine.control({...old,command:'retry'}),error=>error.code==='WORKBENCH_STALE');
 const after=await store.read();assert.deepEqual(after.runs.find(run=>run.id===old.runId),oldBefore);
 assert.equal(after.runs.find(run=>run.id===current.runId).succeeded,1);assert.equal(reads,1);
});
test('AI acknowledgement clears only the unresolved count, retains call history and appends the audit event',async()=>{
 const {engine,store,model}=fixture();model.polish=async(_input,before)=>{await before({signature:'sig'});throw Object.assign(Error('lost'),{outcomeUnknown:true});};
 const {runId}=await engine.start({workflow:'collect_edit',quantity:1,urls:[sourceUrl('79')]});await engine.drain();
 let records=await engine.dispatch('records',{runId});assert.equal(records.run.unknownCallCount,1);
 const row=(await store.read()).products[0];await engine.dispatch('acknowledge',{id:row.id,pendingId:row.pending.id});
 records=await engine.dispatch('records',{runId});assert.equal(records.run.unknownCallCount,0);assert.equal(records.run.callCount,1);assert.equal(records.calls[0].wasUnknown,true);assert.ok(records.events.some(event=>event.stage==='人工核对'));
});
