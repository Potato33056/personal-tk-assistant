import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {WORKBENCH_DEFAULTS,sourceId,screenPhoneCase,hasModel,validateDraft,validateAnalysis,resolveCatalogEntry,analysisFingerprint,initialWorkbenchState,cleanSettings} from '../src/workbench-model.js';
import {buildWorkbenchRequest,parseWorkbenchResponse,COPY_SCHEMA,readWorkbenchProvider,createWorkbenchAi} from '../src/workbench-ai.js';
import {trustedWorkbenchSender,installWorkbenchBridge} from '../src/workbench-bridge.js';
import {collectionActions,collectionQuota} from '../src/workbench-query.js';

const NOW=Date.parse('2026-11-27T12:00:00Z');
const settings={...WORKBENCH_DEFAULTS,temporaryShop:'MX Test',modelsMode:'manual',latestModels:['iPhone 16 Pro'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-11-27'};
const resources={catalog:{entries:[{name:'大孔仿液态TPU',image:'references/images/image3.jpeg',sha256:'fixture-reference'}]},rules:{title_max_characters:300,forbidden_terms:['Marvel','Hello Kitty']},sheets:[]};
const source={text:'Funda de TPU para iPhone 16 Pro',title:'Funda de TPU para iPhone 16 Pro',description:'TPU flexible.',urls:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16 Pro']};
const analysis={template_name:'大孔仿液态TPU',confidence:.99,material_evidence:'TPU',case_type:'Funda TPU',image_issues:[],needs_review:false,supported_models:[{name:'iPhone 16 Pro',evidence:'iPhone 16 Pro'}]};
const draft={title:'Funda TPU para iPhone 16 Pro',description:'TPU flexible.',models:['iPhone 16 Pro']};
const proof={sourceId:'10001',title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda'};
const polishInput={supplier:proof,baseTitle:source.title,originalDescription:source.description,titleReady:true,evidence:{supported:source.sku,latest:source.sku}};
const connection={erp:{connected:true,accountId:'account-A',shops:[{id:'shop-A',name:'MX Test',site:'MX'}]},source:{connected:false},runtime:{accountId:'account-A'}};
async function fixture(overrides={}){
 const store=createMemoryWorkbenchStore();let account='account-A',signature='signature-A';let count=0;
 const calls=[];const exec={
  runtime:{accountId:account},context:async()=>({...structuredClone(connection),erp:{...connection.erp,accountId:account}}),
  discover:async(w,q)=>Array.from({length:q},(_,i)=>({sid:String(10001+i),url:'https://www.shein.com.mx/Case-p-'+(10001+i)+'.html'})),
  sourceDetails:async row=>({...proof,sourceId:row.sid}),
  editSource:async row=>({...proof,sourceId:row.collectionReceiptSourceId||row.sid,specifications:['iPhone 16 Pro']}),
  collect:async(row,mark)=>{calls.push('collect');const p=(await store.read()).products.find(p=>p.id===row.id);assert.equal(p.pending.kind,'collect');await mark({collectIntent:true});return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending',accountId:account}},
  erp:async(action,args)=>{calls.push(action);if(['prepareShop','fill','save'].includes(action)){const p=(await store.read()).products.find(p=>p.sid===args.sourceId);assert.equal(p.pending.kind,action)}if(action==='prepareShop')return {shop:args.shop};if(action==='source')return structuredClone(source);if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:source.urls,sku:source.sku};if(['save','verifySaved'].includes(action))return structuredClone(args.expected);return {}},
  publish:async(row,shop,mark)=>{calls.push('publish');assert.equal((await store.read()).products.find(p=>p.id===row.id).pending.kind,'publish');await mark({finalShop:shop,status:'publishing'});return {status:'submitted'}},
  publication:async()=>({status:'published'}),
  verifyCollection:async()=>({found:true,collected:true,status:'collected',collectionCheck:'tiktok_pending'}),
  ...overrides.executor
 };
 const model={
  signature:async()=>signature,
  analyze:async(s,c,before)=>{await before({signature});calls.push('analyze');return structuredClone(analysis)},
  copy:async(a,s,sku,c,before)=>{await before({signature});calls.push('copy');return structuredClone(draft)},
  polish:async(input,before)=>{await before({signature});calls.push('copy');return structuredClone(draft)},
  probe:async(c,before)=>{await before({signature});return {passed:true,signature,testedAt:NOW}},
  ...overrides.model
 };
 const engine=createWorkbenchEngine({store,createExecutor:options=>{overrides.onCreateExecutor?.(options);return exec;},createModel:()=>model,loadResources:async()=>resources,loadModels:overrides.loadModels,now:overrides.now??(()=>NOW),id:()=>String(++count)});
 await engine.ready();await engine.dispatch('settings',{settings});await store.change(s=>{s.capability={passed:true,signature}});
 return {engine,store,exec,model,calls,setAccount:a=>{account=a},setSignature:s=>{signature=s}};
}
test('rules keep source identity anchored, phone-case material evidence and model suffixes',()=>{
 assert.equal(sourceId('https://www.shein.com.mx/Case-p-123456.html'),'123456');
 for(const url of ['https://www.shein.com.mx/Case-p-123456.html/evil','https://www.shein.com.mx/Case-p-123456.htmlspoof','https://www.shein.com.mx:444/Case-p-123456.html','https://evil.test/Case-p-123456.html','https://user@www.shein.com.mx/Case-p-123456.html'])assert.throws(()=>sourceId(url));
 assert.equal(screenPhoneCase(proof,resources.catalog).accepted,true);
 assert.equal(screenPhoneCase({...proof,title:'Camiseta para mujer',category:'Ropa'},resources.catalog).accepted,false);
 assert.equal(screenPhoneCase({...proof,features:'Silicona',title:'Funda para iPhone 16 Pro'},resources.catalog).accepted,false);
 assert.equal(hasModel('iPhone 16 Pro Max','iPhone 16 Pro'),false);
 assert.throws(()=>validateDraft({...draft,title:'Funda Marvel iPhone 16 Pro'},['iPhone 16 Pro'],source.sku,settings,resources.rules));
 assert.throws(()=>validateDraft({...draft,description:'iPhone 18 Pro'},['iPhone 16 Pro'],source.sku,settings,resources.rules));
});
test('independent low-confidence review binds source, hashes and actual assessment, not metadata',()=>{
 const a={...analysis,confidence:.86},s={...source,imageHashes:['first']};
 assert.throws(()=>validateAnalysis(a,s,resources.catalog,settings));
 const review={confirmed:true,fingerprint:analysisFingerprint(a,s,resources.catalog)};
 assert.deepEqual(validateAnalysis({...a,_review:review,_receipt:{id:'receipt'}},s,resources.catalog,settings,review),['iPhone 16 Pro']);
 assert.throws(()=>validateAnalysis(a,{...s,imageHashes:['changed']},resources.catalog,settings,review));
 assert.throws(()=>validateAnalysis({...a,image_issues:['watermark']},s,resources.catalog,settings,review));
});
test('catalog names admit unique width and bracket variants without changing the material or case',()=>{
 const entry={name:'大视窗液态磁吸【新材质】'};
 for(const variant of ['　大视窗液态磁吸【新材质】  ','大视窗液态磁吸［新材质］','大视窗液态磁吸[新材质','大视窗液态磁吸【新材质'])
  assert.equal(resolveCatalogEntry([entry],variant),entry);
 const nested={name:'ＴＰＵ（液态［新材质'};
 assert.equal(resolveCatalogEntry([nested],'TPU(液态[新材质])'),nested);
 for(const other of ['大视窗液态磁吸','大视窗液态磁吸【新材质X】','大视窗液态磁吸【新材质）','大视窗磁吸【新材质】'])
  assert.equal(resolveCatalogEntry([entry],other),null);
 assert.equal(resolveCatalogEntry([{name:'细纹IV'}],'细纹Ⅳ'),null);
 const second={name:'大视窗液态磁吸［新材质］'};
 assert.equal(resolveCatalogEntry([entry,second],'大视窗液态磁吸[新材质'),null);
 assert.equal(resolveCatalogEntry([entry,second],entry.name),entry);
});
test('normalized catalog matches still stop at low confidence or explicit risk',()=>{
 const catalog={entries:[{name:'大视窗液态磁吸【新材质】',sha256:'fixture-reference'}]};
 const variant={...analysis,template_name:' 大视窗液态磁吸［新材质 '};
 assert.deepEqual(validateAnalysis({...variant,confidence:.90},source,catalog,settings),['iPhone 16 Pro']);
 assert.equal(cleanSettings({minimumConfidence:.80}).minimumConfidence,.90);
 assert.throws(()=>validateAnalysis({...variant,confidence:.80},source,catalog,{...settings,minimumConfidence:.80}),{code:'WORKBENCH_REVIEW'});
 assert.throws(()=>validateAnalysis({...variant,confidence:.94},source,catalog,{...settings,minimumConfidence:.95}),{code:'WORKBENCH_REVIEW'});
 for(const flagged of [{...variant,needs_review:true},{...variant,image_issues:['孔位未核实']}]){
  const review={confirmed:true,fingerprint:analysisFingerprint(flagged,source,catalog)};
  assert.throws(()=>validateAnalysis(flagged,source,catalog,settings,review),{code:'WORKBENCH_REVIEW'});
 }
});
test('text edit keeps the live SKU order and includes the latest supported model',async()=>{
 const currentSku=['iPhone 16 Plus','iPhone 16 Pro'];
 const f=await fixture(),erp=f.exec.erp;
 f.exec.editSource=async row=>({...proof,sourceId:row.sid,specifications:[...currentSku]});
 f.exec.erp=async(action,args)=>{
  if(action==='source')return {...await erp(action,args),title:'Funda para iPhone 16 Plus',sku:currentSku};
  if(action==='fill'){
   assert.deepEqual(args.expected.sku,currentSku);
   return {...await erp(action,args),sku:args.expected.sku};
  }
  return erp(action,args);
 };
 f.model.polish=async(input,before)=>{
  assert.deepEqual(new Set(input.evidence.supported),new Set(currentSku));
  assert.deepEqual(input.evidence.latest,['iPhone 16 Pro']);
  await before({signature:'signature-A'});
  return {...draft,title:'Funda para iPhone 16 Pro y iPhone 16 Plus'};
 };
 await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();
 const {products:[item],runs:[run]}=await f.store.read();
 assert.equal(item.status,'saved_verified',item.error);
 assert.deepEqual(item.verified.sku,currentSku);
 assert.deepEqual(run.calls.map(call=>call.kind),['copy']);
});
test('edit requires a readable current SKU list before spending AI calls',async()=>{
 const f=await fixture(),erp=f.exec.erp;
 f.exec.erp=async(action,args)=>action==='source'?{...await erp(action,args),sku:[]}:erp(action,args);
 await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});
 await f.engine.drain();
 const {products:[item],runs:[run]}=await f.store.read();
 assert.equal(item.status,'needs_review');
 assert.match(item.error,/缺少可核对的 SKU/);
 assert.deepEqual(run.calls,[]);
 assert.deepEqual(f.calls,['collect','prepareShop','source']);
});
test('SKU text never supplies its own supplier evidence and a missing latest model stops before paid work',async()=>{
 const f=await fixture({executor:{editSource:async row=>({...proof,sourceId:row.sid,title:'Funda de TPU para iPhone 15',specifications:['iPhone 15']})}});
 await f.engine.start({workflow:'collect_edit',quantity:1});await f.engine.drain();
 const {products:[item],runs:[run]}=await f.store.read();
 assert.equal(item.status,'needs_review');
 assert.equal(item.issue.code,'WORKBENCH_MODEL_REVIEW');
 assert.deepEqual(item.editModelEvidence.supported,[]);
 assert.deepEqual(run.calls,[]);
 assert.deepEqual(f.calls,['collect','prepareShop','source']);
});
test('a missing latest model and unresolved description are per-item reviews',async()=>{
 const f=await fixture();
 f.exec.editSource=async row=>({...proof,sourceId:row.sid,title:row.sid==='10001'?'Funda para iPhone 15':proof.title});
 let requests=0;
 f.model.polish=async(_input,before)=>{
  await before({signature:'signature-A'});
  return {...draft,reviewReason:++requests===1?'原描述的材质无法从货源核实。':''};
 };
 await f.store.change(state=>{
  for(const sid of ['10001','10002','10003'])state.products.push({id:sid,sid,url:'https://www.shein.com.mx/p-p-'+sid+'.html',
   accountId:'account-A',status:'collected',collected:true,collectionVerified:true,version:1});
 });
 const {runId}=await f.engine.start({workflow:'edit',quantity:3,ids:['10001','10002','10003']});await f.engine.drain();
 const state=await f.store.read(),run=await f.store.readRun(runId);
 assert.deepEqual(state.products.map(row=>row.issue?.code||row.status),['WORKBENCH_MODEL_REVIEW','WORKBENCH_DESCRIPTION_REVIEW','saved_verified']);
 assert.equal(run.status,'finished');assert.equal(run.calls.length,2);
 assert.equal(f.calls.filter(action=>action==='save').length,1);
});
test('collect-only uses no paid model, preserves intent before external trigger and stores only verified collection',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();
 const state=await f.engine.state();assert.equal(state.products[0].status,'collected');assert.equal(state.runs[0].status,'finished');assert.equal(state.runs[0].calls.length,0);assert.deepEqual(f.calls,['collect']);assert.equal(state.products[0].pending,null);
});
test('retry before discovery finishes drops only the run’s read-only source bindings',async()=>{
 const stale={accountId:'account-A',tabs:{listing:11,shein:12,erp:13},documents:{listing:{url:'old-listing'},shein:{url:'old-source'},erp:{url:'bound-erp'}}};
 const inputs=[];let attempts=0;
 const f=await fixture({onCreateExecutor:options=>inputs.push(structuredClone(options.context)),executor:{
  runtime:structuredClone(stale),
  discover:async()=>{
   if(++attempts===1)throw Error('执行标签已被手动切换，请核对任务后重试。');
   return [{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html'}];
  }
 }});
 const {runId}=await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let state=await f.store.read();assert.equal(state.runs[0].status,'blocked');assert.deepEqual(state.runs[0].productIds,[]);
 await f.engine.control({runId,command:'retry'});await f.engine.drain();
 state=await f.store.read();
 assert.deepEqual(inputs.at(-1),{accountId:'account-A',tabs:{erp:13},documents:{erp:{url:'bound-erp'}}});
 assert.equal(state.products[0].status,'collected');assert.deepEqual(f.calls,['collect']);
});
test('full edit saves and reopens actual expected content before allowing ten-minute one-use publishing',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let s=await f.engine.state();const p=s.products[0];assert.equal(p.status,'saved_verified');assert.equal(p.verified.title,source.title);assert.equal(s.runs[0].calls.length,1);assert.ok(s.runs[0].calls.every(x=>x.status==='completed'));assert.deepEqual(f.calls,['collect','prepareShop','source','copy','fill','save']);
 const preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});assert.equal(preview.expiresAt,NOW+600000);
 await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 Wrong'}));
 await f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'});await f.engine.drain();
 s=await f.engine.state();assert.equal(s.products[0].status,'published');await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'}));
});
test('save uncertainty survives reconstruction, recovery verifies instead of sending save again',async()=>{
 const f=await fixture({executor:{erp:undefined}});
 // Install a save failure around the fixture's normal ERP contract.
 f.exec.erp=async(action,args)=>{f.calls.push(action);if(action==='prepareShop')return {shop:args.shop};if(action==='source')return structuredClone(source);if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:source.urls,sku:source.sku};if(action==='save')throw Object.assign(new Error('lost save response'),{outcomeUnknown:true});if(action==='verifySaved')return structuredClone(args.expected);return {}};
 const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let raw=await f.store.read();assert.equal(raw.products[0].pending.kind,'save');assert.equal(raw.products[0].status,'needs_review');
 const restarted=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>resources,now:()=>NOW});await restarted.ready();
 await restarted.control({runId,command:'retry'});await restarted.drain();
 assert.equal((await restarted.state()).products[0].status,'saved_verified');assert.equal(f.calls.filter(x=>x==='save').length,1);assert.equal(f.calls.filter(x=>x==='verifySaved').length,1);
});
test('unknown AI never automatically retries, exact acknowledgement preserves paid call audit',async()=>{
 const f=await fixture({model:{polish:async(_input,before)=>{await before({signature:'signature-A'});throw Object.assign(new Error('network lost'),{outcomeUnknown:true})}}});
 const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();let s=await f.engine.state(),p=s.products[0];assert.equal(p.pending.kind,'ai');assert.equal(s.runs[0].calls[0].status,'unknown');assert.equal(s.runs[0].status,'blocked');
 await assert.rejects(()=>f.engine.dispatch('acknowledge',{id:p.id,pendingId:'stale'}));
 await f.engine.control({runId,command:'retry'});await f.engine.drain();s=await f.engine.state();assert.equal(s.runs[0].calls.length,1);
 await f.engine.dispatch('acknowledge',{id:p.id,pendingId:p.pending.id});s=await f.engine.state();assert.equal(s.products[0].pending,null);assert.equal(s.runs[0].calls[0].status,'acknowledged');
});
test('a worker restart keeps a pending Step B text request and rejects replay or its old worker response',async()=>{
 const started=Promise.withResolvers(),reply=Promise.withResolvers();
 let requests=0;
 const f=await fixture({model:{polish:async(_input,before)=>{
  await before({signature:'signature-A'});
  requests++;
  started.resolve();
  return reply.promise;
 }}});
 const productId='text-item';
 await f.store.change(s=>s.products.push({id:productId,sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html',accountId:'account-A',version:1,status:'collected',collected:true,collectionVerified:true}));
 const {runId}=await f.engine.start({workflow:'edit',quantity:1,ids:[productId]});
 await started.promise;
 const row=await f.store.readProduct(productId),operationId=row.pending.id;
 assert.equal(row.pending.phase,'copy');
 const restarted=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>resources,now:()=>NOW});
 try{
  await restarted.ready();
  await assert.rejects(restarted.dispatch('retryIssues',{runId,ids:[productId]}),/需要先核对结果/);
 }finally{
  reply.resolve({...draft,_receipt:{id:'late-old-worker'}});
  await f.engine.drain();
 }
 const after=await f.store.readProduct(productId),run=await f.store.readRun(runId);
 assert.equal(run.status,'interrupted');
 assert.deepEqual(after.pending,{...row.pending,unknown:true});
 assert.equal(after.draft,row.draft);
 assert.deepEqual(run.calls.map(call=>[call.id,call.status]),[[operationId,'unknown']]);
 assert.equal(requests,1);
 assert.deepEqual(f.calls,['prepareShop','source']);
});
test('legacy unknown vision calls survive upgrade and require their original acknowledgement',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 const original={id:'prior-vision',kind:'analyze',status:'unknown',productId:row.id,startedAt:NOW};
 const initial=await f.store.read();const runId=initial.runs[0].id;
 await f.store.change(s=>{
  const item=s.products[0],run=s.runs[0];
  item.pending={id:original.id,kind:'ai',phase:'analyze',runId,unknown:true};item.status='needs_review';
  run.status='interrupted';run.done=[];run.calls=[original];
 });
 const restarted=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>resources,now:()=>NOW});
 await restarted.ready();await restarted.control({runId,command:'retry'});await restarted.drain();
 assert.deepEqual((await f.store.readRun(runId)).calls,[original]);
 assert.equal((await f.store.readProduct(row.id)).pending.id,original.id);
 await restarted.dispatch('acknowledge',{id:row.id,pendingId:original.id});
 assert.equal((await f.store.readRun(runId)).calls[0].status,'acknowledged');
});
test('per-call signature change stops before a paid text send',async()=>{
 const f=await fixture({model:{polish:async(_input,before)=>{await before({signature:'different'});throw new Error('must not send')}}});await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const s=await f.engine.state();assert.equal(s.runs[0].calls.length,0);assert.match(s.products[0].error,/配置已变化/);assert.equal(s.products[0].pending,null);
});
test('published receipt is not inferred from a successful submission',async()=>{
 const f=await fixture({executor:{publication:async()=>({status:'submitted'})}});await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0],preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});await f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'});await f.engine.drain();assert.equal((await f.engine.state()).products[0].status,'submitted');
});
test('a pre-click published match releases its sole slot and selects the next link',async()=>{
 const f=await fixture(),send=f.exec.collect,attempted=[];
 f.exec.collect=async(row,mark)=>{
  attempted.push(row.sid);
  if(attempted.length===1){
   const run=(await f.store.read()).runs[0];
   assert.equal(run.items[row.id].collectionSlot,'active');
   throw Object.assign(Error('already published'),{code:'WORKBENCH_ALREADY_PUBLISHED',requestNotSent:true});
  }
  return send(row,mark);
 };
 const urls=['41001','41002'].map(sid=>'https://www.shein.com.mx/p-p-'+sid+'.html');
 const {runId}=await f.engine.start({workflow:'collect',quantity:1,urls,ids:[]});
 await f.engine.drain();
 let s=await f.store.read(),[first,second]=s.products,run=s.runs[0];
 assert.deepEqual(attempted,['41001','41002']);
 assert.equal(first.status,'published');assert.equal(first.pending,null);assert.equal(first.collectIntent,undefined);
 assert.equal(run.items[first.id].collectionSlot,'');assert.equal(run.results[first.id],'skip');
 assert.equal(run.items[second.id].collectionSlot,'success');assert.equal(run.status,'finished');
 assert.equal(f.calls.filter(x=>x==='collect').length,1);
 await f.engine.control({runId,command:'retry'});
 await f.engine.drain();
 s=await f.store.read();run=s.runs[0];
 assert.equal(attempted.length,2);assert.equal(run.succeeded,1);assert.equal(run.progress.skipped,1);
});
test('a legacy blocked run can resume past a proven published skip without reconciling a phantom lock',async()=>{
 const f=await fixture(),first='legacy-published',runId='legacy-blocked',sid='41003';
 const url=key=>'https://www.shein.com.mx/p-p-'+key+'.html';
 const item={id:first,sid,status:'published',collectionCheck:'tiktok_published',collectionSlot:'unknown',collectionPending:false,outcome:'skip'};
 await f.store.change(s=>{
  s.products.push({...item,accountId:'account-A',url:url(sid),pending:null,version:1});
  s.runs.push({id:runId,accountId:'account-A',workflow:'collect',collectionGoal:true,quantity:1,status:'blocked',collectionHold:true,
   urls:[url(sid),url('41004')],productIds:[first],done:[first],remaining:0,results:{[first]:'skip'},items:{[first]:item},events:[],calls:[]});
 });
 const legacy=await f.store.readRun(runId);
 assert.equal(collectionQuota(legacy).available,1);assert.deepEqual(collectionActions(legacy).verify,[]);
 await f.engine.control({runId,command:'resume'});await f.engine.drain();
 const run=await f.store.readRun(runId);
 assert.equal(run.status,'finished');assert.equal(run.items[first].collectionSlot,'');
 assert.deepEqual(f.calls,['collect']);
});
async function savedProduct(f){
 await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});
 await f.engine.drain();
 const row=(await f.store.read()).products[0];assert.equal(row.status,'saved_verified');return row;
}
test('publication approval expires ten minutes after preview and a valid approval can be consumed once',async()=>{
 let clock=NOW;
 const f=await fixture({now:()=>clock}),row=await savedProduct(f);
 const preview=()=>f.engine.previewPublish({ids:[row.id],shop:'MX Test'});
 const confirm=token=>f.engine.confirmPublish({token,typed:'发布到 MX Test'});
 const expired=await preview();
 assert.equal(expired.expiresAt-clock,600000);
 clock=expired.expiresAt;
 await assert.rejects(confirm(expired.token),/过期/);
 assert.equal(f.calls.filter(action=>action==='publish').length,0);
 assert.equal((await f.store.readProduct(row.id)).status,'saved_verified');
 const fresh=await preview();
 clock=fresh.expiresAt-1;
 await confirm(fresh.token);await f.engine.drain();
 await assert.rejects(confirm(fresh.token),/确认无效/);
 assert.equal(f.calls.filter(action=>action==='publish').length,1);
});
test('read-only preview blocks the whole batch on a target title conflict, revokes the old token and supports recheck',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 await f.store.change(s=>{
  s.products[0].erpId='880001';
  s.products.push({...structuredClone(s.products[0]),id:'other',sid:'10002',erpId:'880002'});
 });
 let title=row.verified.title;
 const before=(await f.store.read()).products;
 f.exec.readPublicationTitles=async(ids,scope)=>{
  assert.deepEqual(ids,['880001','880002']);
  assert.deepEqual(scope,{accountId:'account-A',shopId:'shop-A'});
  return new Map([['880001',row.verified.title],['880002',title]]);
 };
 const preview=()=>f.engine.previewPublish({ids:[row.id,'other'],shop:'shop-A'});
 const earlier=await preview();
 assert.ok(earlier.token);
 title='old title';
 const blocked=await preview();
 assert.equal(blocked.token,undefined);
 assert.deepEqual(blocked.products.map(p=>p.targetCheck),['matched','different']);
 assert.equal(blocked.products[1].targetTitle,title);
 await assert.rejects(f.engine.confirmPublish({token:earlier.token,typed:'发布到 MX Test'}),/确认无效/);
 title=row.verified.title;
 const checked=await preview();
 assert.ok(checked.token);assert.equal(checked.shopId,'shop-A');
 assert.equal(checked.products.every(row=>row.targetCheck==='matched'),true);
 assert.deepEqual((await f.store.read()).products,before);
 assert.equal(f.calls.includes('publish'),false);
});
test('unknown target is marked pending and a changed item ID or store name invalidates its approval',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 const preview=()=>f.engine.previewPublish({ids:[row.id],shop:'shop-A'});
 const confirm=token=>f.engine.confirmPublish({token,typed:'发布到 MX Test'});
 const legacy=await preview();
 assert.equal(legacy.products[0].targetCheck,'pending');
 await f.store.change(s=>{s.products[0].erpId='880001';});
 await assert.rejects(confirm(legacy.token),/变化/);
 f.exec.readPublicationTitles=async()=>new Map();
 const fresh=await preview();
 assert.equal(fresh.products[0].targetCheck,'pending');
 f.exec.context=async()=>({...connection,erp:{...connection.erp,shops:[{id:'shop-A',name:'Renamed',site:'MX'}]}});
 await assert.rejects(confirm(fresh.token),/变化/);
 assert.equal(f.calls.includes('publish'),false);
});
async function submitProduct(f,id,shop='MX Test'){
 const preview=await f.engine.previewPublish({ids:[id],shop});
 const run=await f.engine.confirmPublish({token:preview.token,typed:'发布到 '+preview.shop});
 await f.engine.drain();
 return {...run,preview};
}
test('publication readback settles the original batch and subsequent retry cannot submit again',async()=>{
 const f=await fixture();
 const row=await savedProduct(f);
 f.exec.publication=async()=>{throw Error('history unavailable after submitting');};
 const {runId}=await submitProduct(f,row.id);
 let run=await f.store.readRun(runId);
 assert.equal(run.status,'blocked');assert.equal(run.results[row.id],'review');
 f.exec.publication=async()=>({status:'published'});
 await f.engine.dispatch('checkPublish',{ids:[row.id]});
 run=await f.store.readRun(runId);
 assert.equal(run.status,'finished');assert.equal(run.results[row.id],'success');assert.equal(run.items[row.id].status,'published');
 assert.equal((await f.store.readProduct(row.id)).pending,null);
 await f.engine.control({runId,command:'retry'});await f.engine.drain();
 f.exec.publication=async()=>({status:'publish_unknown'});
 await f.engine.dispatch('checkPublish',{ids:[row.id]});
 assert.equal((await f.store.readProduct(row.id)).status,'published');
 assert.equal(f.calls.filter(x=>x==='publish').length,1);
});
test('publish commit guard rejects a terminal status that appears while preparing the dialog',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 let sends=0;
 f.exec.publish=async(product,shop,mark)=>{
  await f.store.change(s=>{Object.assign(s.products[0],{status:'published',pending:null});});
  await mark({status:'publish_unknown',pending:{kind:'publish'}},{beforeSubmit:true});
  sends++;
 };
 const {runId}=await submitProduct(f,row.id);
 assert.equal(sends,0);
 assert.equal((await f.store.readProduct(row.id)).status,'published');
 assert.ok((await f.store.readRun(runId)).done.includes(row.id));
});
test('explicit publication failure can be reverified while preserving the receipt and requiring a new approval',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 f.exec.publication=async()=>({status:'publish_failed'});
 const {runId,preview}=await submitProduct(f,row.id);
 let product=await f.store.readProduct(row.id);
 const failed=structuredClone(product.publicationReceipt);
 assert.equal(product.status,'publish_failed');assert.equal(failed.runId,runId);
 await assert.rejects(()=>f.engine.previewPublish({ids:[row.id],shop:'MX Test'}));
 let actual={...row.verified,description:'不同描述',images:[...row.verified.images,'https://example.test/other.png'],sku:['别的 SKU'],title:'不同标题'};
 f.exec.preparePublication=async(input,shop)=>{assert.equal(input.approvedShopId,'shop-A');return actual;};
 const rebuild=()=>f.engine.dispatch('reverifyPublish',{id:row.id,shop:'shop-A'});
 await rebuild();await f.engine.drain();
 product=await f.store.readProduct(row.id);
 assert.equal(product.status,'publish_failed');
 assert.deepEqual(product.verificationDifferences,['title','description','images','sku']);
 assert.equal(f.calls.filter(x=>x==='publish').length,1);
 actual=row.verified;
 await rebuild();await f.engine.drain();
 product=await f.store.readProduct(row.id);
 assert.equal(product.status,'saved_verified');
 assert.deepEqual(product.publicationReceipt,failed);
 assert.deepEqual((await f.store.readRun(runId)).items[row.id].publicationReceipt,failed);
 await f.engine.control({runId,command:'retry'});await f.engine.drain();
 assert.equal(f.calls.filter(x=>x==='publish').length,1);
 await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'}));
 const fresh=await f.engine.previewPublish({ids:[row.id],shop:'shop-A'});
 assert.notEqual(fresh.token,preview.token);assert.equal(fresh.expiresAt,NOW+600000);
});
test('cross-store lost save is verified only for the target store, including after manual ACK',async()=>{
 const f=await fixture(),row=await savedProduct(f),baseContext=f.exec.context;
 f.exec.context=async()=>{const c=await baseContext();return {...c,erp:{...c.erp,shops:[...c.erp.shops,{id:'shop-B',name:'MX Other',site:'MX'}]}};};
 let preparations=0,historyReads=0,checks=0;
 f.exec.publish=async(p,shop,mark)=>{
  assert.equal(p.approvedShopId,'shop-B');preparations++;
  await mark({publishPreparation:{shop,shopId:'shop-B',phase:'save',expected:p.verified},pending:{kind:'save',expected:p.verified}});
  throw Object.assign(Error('lost target save'),{outcomeUnknown:true});
 };
 f.exec.publication=async()=>{historyReads++;return {status:'published'};};
 const {runId}=await submitProduct(f,row.id,'shop-B');
 let product=await f.store.readProduct(row.id);
 assert.equal(product.status,'needs_review');assert.equal(product.publishPreparation.shopId,'shop-B');
 assert.equal(product.pending.id,product.publishPreparation.actionId);
 await assert.rejects(()=>f.engine.dispatch('checkPublish',{ids:[row.id]}),/正式上架/);
 assert.equal(historyReads,0);
 const saveExpected=structuredClone(product.publishPreparation.expected);
 await f.engine.dispatch('acknowledge',{id:row.id,pendingId:product.pending.id});
 product=await f.store.readProduct(row.id);
 assert.equal(product.pending,null);assert.equal(product.status,'needs_review');
 assert.deepEqual(product.publishPreparation.expected,saveExpected);
 await assert.rejects(()=>f.engine.previewPublish({ids:[row.id],shop:'shop-A'}));
 f.exec.erp=async(action,args)=>{
  assert.equal(action,'verifySaved');assert.equal(args.shop,'shop-B');assert.equal(args.expectedShopId,'shop-B');
  assert.equal(args.expectedAccountId,'account-A');assert.deepEqual(args.expected,saveExpected);
  return ++checks===1?{...args.expected,sku:['错误规格']}:args.expected;
 };
 await assert.rejects(()=>f.engine.dispatch('checkSave',{id:row.id}),/不一致/);
 product=await f.store.readProduct(row.id);
 assert.equal(product.status,'needs_review');assert.deepEqual(product.verificationDifferences,['sku']);
 await f.engine.dispatch('checkSave',{id:row.id});
 product=await f.store.readProduct(row.id);
 assert.equal(product.status,'saved_verified');assert.equal(product.verifiedShopId,'shop-B');
 assert.equal(product.publishPreparation,null);
 assert.equal((await f.store.readRun(runId)).results[row.id],'skip');
 await f.engine.control({runId,command:'retry'});await f.engine.drain();
 assert.equal(preparations,1);assert.equal(historyReads,0);
});
test('acknowledged pre-save preparation can be explicitly retried without submitting',async()=>{
 const f=await fixture(),row=await savedProduct(f);
 f.exec.publish=async(p,shop,mark)=>{
  await mark({pending:{kind:'prepareShop'},publishPreparation:{shop,shopId:'shop-A',phase:'prepare',expected:p.verified}});
  throw Object.assign(Error('lost prepare response'),{outcomeUnknown:true});
 };
 await submitProduct(f,row.id);
 let current=await f.store.readProduct(row.id);
 const recover=()=>f.engine.dispatch('reverifyPublish',{id:row.id,shop:'shop-A'});
 await assert.rejects(recover);
 await f.engine.dispatch('acknowledge',{id:row.id,pendingId:current.pending.id});
 current=await f.store.readProduct(row.id);assert.equal(current.status,'needs_review');assert.equal(current.pending,null);
 f.exec.preparePublication=async(p,shop,mark,{reprepare})=>{assert.equal(reprepare,true);return p.verified;};
 await recover();await f.engine.drain();
 assert.equal((await f.store.readProduct(row.id)).status,'saved_verified');
});
test('legacy pending cross-store save uses the original run shop and its nested expectation',async()=>{
 const f=await fixture(),row=await savedProduct(f),baseContext=f.exec.context;
 f.exec.context=async()=>{const c=await baseContext();return {...c,erp:{...c.erp,shops:[...c.erp.shops,{id:'shop-B',name:'MX Other',site:'MX'}]}};};
 f.exec.publish=async(p,shop,mark)=>{
  await mark({pending:{kind:'save',shop,sid:p.sid,expected:p.verified}});
  throw Object.assign(Error('legacy save response missing'),{outcomeUnknown:true});
 };
 const {runId}=await submitProduct(f,row.id,'shop-B');
 const pending=await f.store.readProduct(row.id);
 assert.equal(pending.publishPreparation,undefined);
 assert.equal(pending.saveExpected,null);
 assert.deepEqual((await f.engine.dispatch('detail',{id:row.id})).publishPreparation.expected,row.verified);
 f.exec.erp=async(action,args)=>{
  assert.equal(action,'verifySaved');assert.equal(args.shop,'shop-B');
  return args.expected;
 };
 await f.engine.dispatch('checkSave',{id:row.id});
 assert.equal((await f.store.readProduct(row.id)).verifiedShopId,'shop-B');
 assert.equal((await f.store.readRun(runId)).results[row.id],'skip');
});
test('unknown claim stays unresolved when only the common box is found',async()=>{
 const f=await fixture({executor:{collect:async(row,mark)=>{await mark({collectIntent:true,claimIntent:true,pending:{kind:'claim'}});throw Object.assign(new Error('unknown claim'),{outcomeUnknown:true})},verifyCollection:async()=>({found:true,collectionCheck:'common_unclaimed',status:'needs_review'})}});
 await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0];await f.engine.dispatch('verifyCollection',{id:p.id});const current=(await f.engine.state()).products[0];assert.equal(current.pending.kind,'claim');assert.notEqual(current.status,'collected');assert.notEqual(current.collectionVerified,true);
});
test('common-box proof resolves only collection and does not pretend TikTok claim succeeded',async()=>{
 const f=await fixture({executor:{collect:async(row,mark)=>{await mark({collectIntent:true,pending:{kind:'collect'}});throw Object.assign(new Error('unknown collection'),{outcomeUnknown:true})},verifyCollection:async()=>({found:true,collectionCheck:'common_unclaimed',status:'needs_review'})}});
 await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0];await f.engine.dispatch('verifyCollection',{id:p.id});const current=(await f.engine.state()).products[0];assert.equal(current.pending,null);assert.equal(current.collectorConfirmed,true);assert.equal(current.status,'needs_review');assert.notEqual(current.collected,true);
});
test('publish preview binds content version and current real account; imports never inherit saved verification',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0],preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});await f.store.change(s=>s.products[0].version++);await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'}),/变化/);
 f.setAccount('account-B');assert.equal((await f.engine.state()).products.length,0);await assert.rejects(()=>f.engine.dispatch('saveDraft',{id:p.id,title:draft.title,description:draft.description}),/当前妙手账号/);
 const imported=await f.engine.dispatch('import',{data:{format:'personal-tk-workbench',version:1,products:[{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html',title:'Imported',status:'saved_verified'}]}});assert.equal(imported.imported,1);const q=(await f.engine.state()).products[0];assert.equal(q.status,'needs_review');assert.equal(q.verified,undefined);
 await assert.rejects(()=>f.engine.previewPublish({ids:[q.id],shop:'MX Test'}),/保存核验/);
});
test('manual local draft is preserved through edit and must be saved/reopened before publish',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();let p=(await f.engine.state()).products[0];const title='Funda ligera TPU para iPhone 16 Pro';await f.engine.dispatch('saveDraft',{id:p.id,title,description:draft.description});p=(await f.engine.state()).products[0];assert.equal(p.status,'collected');assert.equal(p.verified,null);
 await f.engine.start({workflow:'edit',quantity:1,urls:[],ids:[p.id]});await f.engine.drain();p=(await f.engine.state()).products[0];assert.equal(p.status,'saved_verified');assert.equal(p.title,title);assert.equal(f.calls.filter(x=>x==='copy').length,1);
});
test('provider key is taken only from exact scoped session credential',async()=>{
 const settings={type:'compatible',baseUrl:'https://api.example.test/v1',textModel:'vision'};
 const chrome={storage:{local:{get:async()=>({settings})},session:{get:async()=>({aiCredential:{scope:JSON.stringify(['compatible','https://other.example/v1']),key:'not-for-this-provider'}})}}};
 await assert.rejects(()=>readWorkbenchProvider(chrome),/当前服务/);
 chrome.storage.session.get=async()=>({aiCredential:{scope:JSON.stringify(['compatible',settings.baseUrl]),key:'fixture-only'}});
 assert.equal((await readWorkbenchProvider(chrome)).apiKey,'fixture-only');
});
test('structured response parsing rejects truncation and malformed fields',()=>{
 const config={type:'openai',baseUrl:'https://api.example.test',textModel:'vision',apiKey:'fixture-only'},request=buildWorkbenchRequest(config,{system:'test',details:{},images:['data:image/png;base64,AA=='],spec:COPY_SCHEMA});
 assert.equal(request.path,'responses');assert.equal(request.body.text.format.strict,true);
 assert.throws(()=>parseWorkbenchResponse({status:'incomplete',output_text:JSON.stringify(draft)},'openai',COPY_SCHEMA));
 assert.deepEqual(parseWorkbenchResponse({status:'completed',output_text:JSON.stringify(draft)},'openai',COPY_SCHEMA),draft);
 assert.throws(()=>parseWorkbenchResponse({choices:[{finish_reason:'length',message:{content:JSON.stringify(draft)}}]},'compatible',COPY_SCHEMA));
 assert.throws(()=>parseWorkbenchResponse({status:'completed',output_text:JSON.stringify({...draft,extra:'untrusted'})},'openai',COPY_SCHEMA));
});
test('trusted bridge rejects content scripts and pathname-prefix impersonation',()=>{
 const chrome={runtime:{id:'extension-id',getURL:path=>'chrome-extension://extension-id/'+path}};
 assert.equal(trustedWorkbenchSender(chrome,{id:'extension-id',url:'chrome-extension://extension-id/app.html?panel=x'}),true);
 for(const url of ['https://erp.91miaoshou.com/app.html','chrome-extension://extension-id/app.html.evil','chrome-extension://other/app.html'])assert.equal(trustedWorkbenchSender(chrome,{id:'extension-id',url}),false);
});
test('memory transactions roll back a rejected batch instead of partially mutating',async()=>{
 const store=createMemoryWorkbenchStore();await assert.rejects(()=>store.change(s=>{s.products.push({id:'should-not-stay'});throw new Error('rejected')}));assert.equal((await store.read()).products.length,0);
});

test('Step B skips the item when latest model data is unavailable, with no AI call',async()=>{
 const f=await fixture({loadModels:async()=>{throw new Error('official catalogue unavailable');}});
 await f.engine.dispatch('settings',{settings:{...settings,modelsMode:'auto',latestModels:[],modelsReferenceUrl:'',modelsReviewedOn:''}});
 await f.engine.start({workflow:'collect_edit',quantity:1});await f.engine.drain();
 const {products:[item],runs:[run]}=await f.store.read();
 assert.equal(item.issue.code,'WORKBENCH_MODEL_REVIEW');
 assert.deepEqual(run.calls,[]);
 assert.equal(run.items[item.id].collectionSlot,'success');
});
test('blank description with a valid title uses a fixed supported sentence with no provider call',async()=>{
 const f=await fixture({model:{signature:async()=>{throw Error('provider was not configured');}}}),erp=f.exec.erp;
 f.exec.erp=async(action,args)=>action==='source'?{...source,description:''}:erp(action,args);
 const row=await savedProduct(f);
 assert.equal(row.verified.description,'Funda para celular compatible con iPhone 16 Pro.');
 assert.deepEqual(f.calls,['collect','prepareShop','fill','save']);
 assert.deepEqual((await f.store.read()).runs[0].calls,[]);
});
test('Step B keeps the worker awake while awaiting AI headers and JSON and clears the heartbeat on success or failure',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const config={type:'compatible',baseUrl:'https://ai.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 let claimed=0,posts=0,pings=0;
 let posted,headers,reading,body;
 const ai=createWorkbenchAi({resources,providerLoader:async()=>config,chromeApi:{runtime:{async getPlatformInfo(){pings++;}}},fetcher:async(_url,options)=>{
  if(options.method!=='POST')return new Response(new Blob(['fixture'],{type:'image/png'}));
  posts++;
  posted.resolve();
  return headers.promise;
 }});
 const polish=async()=>{
  posted=Promise.withResolvers();headers=Promise.withResolvers();reading=Promise.withResolvers();body=Promise.withResolvers();
  const operation=ai.polish(polishInput,async()=>{claimed++;});
  await posted.promise;
  return {operation};
 };
 const first=await polish();
 assert.deepEqual([claimed,posts,pings],[1,1,1]);
 t.mock.timers.tick(20000);
 assert.equal(pings,2);
 headers.resolve({ok:true,status:200,json(){reading.resolve();return body.promise;}});
 await reading.promise;
 t.mock.timers.tick(20000);
 assert.equal(pings,3);
 body.resolve({id:'text-receipt',choices:[{finish_reason:'stop',message:{content:JSON.stringify({...draft,reviewReason:''})}}]});
 assert.equal((await first.operation)._receipt.id,'text-receipt');
 t.mock.timers.tick(60000);
 assert.equal(pings,3);
 const second=await polish();
 t.mock.timers.tick(20000);
 assert.deepEqual([claimed,posts,pings],[2,2,5]);
 headers.reject(new DOMException('fixture timeout','TimeoutError'));
 await assert.rejects(second.operation,{code:'WORKBENCH_AI_UNKNOWN',outcomeUnknown:true});
 t.mock.timers.tick(60000);
 assert.deepEqual([claimed,posts,pings],[2,2,5]);
});
for(const status of [408,500,502,503,504,524]){
 test('Step B text HTTP '+status+' keeps the original intent and prevents a duplicate send',async()=>{
  const config={type:'compatible',baseUrl:'https://ai.fixture.test/v1',textModel:'text-model',apiKey:'fixture-key'};
  let posts=0;
  const ai=createWorkbenchAi({resources,providerLoader:async()=>config,fetcher:async(_url,options)=>{
   assert.equal(options.method,'POST');posts++;
   if(status===504)return new Response('<html>gateway timeout</html>',{status});
   return Response.json({id:'fixture-http-'+status,error:{message:'ambiguous response'}},{status});
  }});
  const f=await fixture({model:ai});
  const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1});await f.engine.drain();
  const state=await f.store.read(),row=state.products[0],run=state.runs[0],call=run.calls[0];
  assert.equal(row.status,'needs_review');assert.equal(row.issue.kind,'unknown');assert.equal(row.issue.retryable,false);
  assert.equal(run.items[row.id].collectionSlot,'success');
  assert.equal(run.status,'blocked');
  assert.deepEqual(row.pending,{id:call.id,runId,kind:'ai',phase:'copy',startedAt:NOW,unknown:true});
  assert.equal(call.status,'unknown');assert.equal(call.receipt.httpStatus,status);
  assert.equal(call.receipt.id,status===504?null:'fixture-http-'+status);
  await f.engine.control({runId,command:'retry'});await f.engine.drain();
  assert.deepEqual((await f.store.readRun(runId)).calls,run.calls);
  assert.equal(posts,1);
 });
}
test('definite AI rejections and rate limits remain known responses',async()=>{
 const config={type:'compatible',baseUrl:'https://ai.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 for(const [status,code] of [[400,'WORKBENCH_AI_REJECTED'],[429,'WORKBENCH_THROTTLED']]){
  const ai=createWorkbenchAi({resources,providerLoader:async()=>config,fetcher:async()=>Response.json({error:{message:'request rejected'}},{status})});
  await assert.rejects(ai.polish(polishInput),{code,outcomeUnknown:false,responseKnown:true});
 }
});
test('actual AI adapter rechecks provider signature immediately before claiming and sending',async()=>{
 let loaded=0,claimed=0,posted=0;const config={type:'compatible',baseUrl:'https://api.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 const ai=createWorkbenchAi({resources,providerLoader:async()=>({...config,textModel:++loaded===1?'vision':'changed'}),chromeApi:{permissions:{contains:async()=>true}},fetcher:async()=>{posted++;throw new Error('must not send')}});
 await assert.rejects(ai.polish(polishInput,async()=>claimed++),/已变化/);assert.equal(claimed,0);assert.equal(posted,0);
});
test('Anthropic and Gemini keep their text and structured-result contracts',()=>{
 const config={type:'anthropic',baseUrl:'https://api.fixture.test',textModel:'text',apiKey:'fixture-key'},args={system:'test',details:{},spec:COPY_SCHEMA};
 const anthropic=buildWorkbenchRequest(config,args);assert.equal(anthropic.headers['x-api-key'],'fixture-key');assert.deepEqual(anthropic.body.messages[0].content,[{type:'text',text:'{}'}]);assert.deepEqual(parseWorkbenchResponse({stop_reason:'tool_use',content:[{type:'tool_use',name:'workbench_result',input:draft}]},'anthropic',COPY_SCHEMA),draft);
 const gemini=buildWorkbenchRequest({...config,type:'gemini'},args);assert.equal(gemini.headers['x-goog-api-key'],'fixture-key');assert.deepEqual(gemini.body.contents[0].parts,[{text:'{}'}]);assert.deepEqual(parseWorkbenchResponse({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(draft)}]}}]},'gemini',COPY_SCHEMA),draft);
});
test('import preserves historical copy as reference without restoring verification or applying settings',async()=>{
 const f=await fixture(),result=await f.engine.dispatch('import',{data:{format:'personal-tk-workbench',version:1,settings:{temporaryShop:'untrusted'},products:[{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html',title:draft.title,draft,status:'saved_verified'}]}});
 const s=await f.engine.state();assert.deepEqual(s.products[0].historicalDraft,draft);assert.equal(s.products[0].draft,undefined);assert.equal(s.products[0].verified,undefined);assert.equal(s.settings.temporaryShop,'MX Test');assert.equal(result.settingsApplied,false);const exported=await f.engine.dispatch('export');assert.deepEqual(exported.products[0].draft,draft);
});
test('actual text polishing sends one text-only request and preserves a redacted receipt',async()=>{
 const config={type:'compatible',baseUrl:'https://ai.fixture.test/v1',apiKey:'fixture-key',textModel:'text-model'};
 let requests=0;
 const ai=createWorkbenchAi({resources,providerLoader:async()=>config,fetcher:async(_url,options)=>{
  requests++;
  const body=JSON.parse(options.body);
  assert.ok(body.messages[1].content.every(item=>item.type==='text'));
  assert.ok(body.messages[1].content[0].text.includes(source.description));
  return Response.json({id:'copy-receipt',usage:{total_tokens:17,ignored:'secret'},choices:[{finish_reason:'stop',message:{content:JSON.stringify({...draft,reviewReason:''})}}]});
 }});
 const result=await ai.polish(polishInput);
 assert.equal(requests,1);assert.equal(result._receipt.id,'copy-receipt');assert.deepEqual(result._receipt.usage,{total_tokens:17});
});
test('new account publication commands use fresh ownership while old run runtime stays bound',async()=>{
 const initial=initialWorkbenchState(),oldRuntime={accountId:'account-A',tabs:{erp:1},documents:{erp:{documentId:'owned-A'}}};initial.runtime=oldRuntime;
 initial.products=[{id:'old-A',sid:'90001',url:'https://www.shein.com.mx/p-p-90001.html',accountId:'account-A',pending:{id:'old-save',kind:'save'},status:'needs_review',version:1},{id:'new-B',sid:'90002',url:'https://www.shein.com.mx/p-p-90002.html',accountId:'account-B',status:'saved_verified',version:1,verified:{title:draft.title,description:draft.description,images:source.urls,sku:source.sku},draft}];
 initial.runs=[{id:'old-run',accountId:'account-A',workflow:'collect',status:'interrupted',productIds:['old-A'],done:[],quantity:1,urls:[],settings:initial.settings,events:[],calls:[]}];
 const store=createMemoryWorkbenchStore(initial);let count=0,writes=0,queries=0;
 const createExecutor=({context})=>{const runtime=structuredClone(context);return {runtime,context:async()=>({erp:{connected:true,accountId:'account-B',shops:[{id:'shop-B',name:'MX B',site:'MX'}]},runtime}),publish:async()=>{assert.deepEqual(runtime,{accountId:'account-B',tabs:{},documents:{}});writes++;return {status:'submitted'}},publication:async()=>{assert.equal(runtime.accountId,'account-B');assert.equal(runtime.tabs.erp,undefined);queries++;return {status:'published'}}};};
 const engine=createWorkbenchEngine({store,createExecutor,createModel:()=>({}),loadResources:async()=>resources,id:()=>String(++count),now:()=>NOW});
 const preview=await engine.previewPublish({ids:['new-B'],shop:'MX B'});await engine.confirmPublish({token:preview.token,typed:'发布到 MX B'});await engine.drain();assert.equal(writes,1);assert.equal(queries,1);
 let raw=await store.read();assert.deepEqual(raw.runs.find(r=>r.id==='old-run').runtime,oldRuntime);assert.equal(raw.products.find(p=>p.id==='old-A').pending.id,'old-save');assert.equal(raw.runs.find(r=>r.workflow==='publish').runtime.accountId,'account-B');
 await store.change(s=>{s.runtime=structuredClone(oldRuntime);s.products.find(p=>p.id==='new-B').status='submitted'});await engine.dispatch('checkPublish',{ids:['new-B']});raw=await store.read();assert.equal(queries,2);assert.equal(raw.runtime.accountId,'account-B');assert.deepEqual(raw.runs.find(r=>r.id==='old-run').runtime,oldRuntime);
});
