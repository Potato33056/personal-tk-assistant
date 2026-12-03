import {clone,fail,cleanText,cleanSettings,sourceId,sourceUrl,screenPhoneCase,validateEditSettings,validateAnalysis,validateDraft,analysisFingerprint,productFingerprint,fingerprint,classifyWorkbenchIssue,verificationDifferences,workbenchAnalysisProvenance,workbenchCopyProvenance} from './workbench-model.js';
import {runSummary,workbenchQueryKey} from './workbench-query.js';
const terminal=new Set(['finished','stopped','interrupted','blocked']);
const complete=new Set(['saved_verified','published','submitted','publish_unknown','publish_failed']);
 const publicationKind=kind=>['publish','publication'].includes(kind);
const safeError=error=>cleanText(error?.message||'操作未完成，请检查实际网页状态。',1200);
const interruption=(kind,message)=>Object.assign(new Error(message),{interrupted:kind});
const uuid=()=>crypto.randomUUID();
export function createWorkbenchEngine({store,createExecutor,createModel,loadResources,now=Date.now,id=uuid,onChange=()=>{},schedule=async()=>{}}){
 let resourcesPromise,readyPromise,lightConnectionPromise;const workers=new Map(),shopViews=new Map();
 const resources=()=>resourcesPromise??=Promise.resolve().then(loadResources).catch(e=>{resourcesPromise=null;throw e});
 const rowAt=(s,pid)=>{const p=s.products.find(p=>p.id===pid);if(!p)throw fail('商品记录不存在，请刷新列表。');return p};
 const runAt=(s,rid)=>{const r=s.runs.find(r=>r.id===rid);if(!r)throw fail('任务不存在。');return r};
 async function change(fn){const result=await store.change(fn);onChange();return result;}
 async function update(rid,pid,fn){const result=store.update?await store.update({runIds:rid?[rid]:[],productIds:pid?[pid]:[]},fn):await store.change(fn);onChange();return result;}
 async function applyQuery(snapshot,row,mutator,exec){const apply=s=>{const current=rowAt(s,row.id);if(s.revision!==snapshot.revision||busy(s)||fingerprint(current)!==fingerprint(row))throw fail('商品或任务状态已变化，请重新核对结果。','WORKBENCH_STALE');mutator(current);if(exec?.runtime)s.runtime=clone(exec.runtime);return (s.revision||0)+1;};snapshot.revision=store.update?await store.update({productIds:[row.id],runIds:[],requireIdle:true},apply):await store.change(apply);onChange();}
 const readMeta=()=>store.readMeta?store.readMeta():store.read();
 const readProduct=async pid=>{const row=store.readProduct?await store.readProduct(pid):rowAt(await store.read(),pid);if(!row)throw fail('商品记录不存在，请刷新列表。');return row;};
 const readRun=async rid=>{const run=store.readRun?await store.readRun(rid):runAt(await store.read(),rid);if(!run)throw fail('任务不存在。');return run;};
 function event(s,run,pid,stage,message){const item={id:id(),at:now(),runId:run?.id||'',accountId:run?.accountId||'',productId:pid||'',stage,message:cleanText(message,1200)};s.events.push(item);if(run){run.events.push(item);run.updatedAt=now();if(run.stage!==stage)run.stageStartedAt=now();run.stage=stage;run.sourceId=run.current||'';const outcomes=Object.values(run.results||{});run.progress={...run.progress,processed:run.done?.length||0,succeeded:outcomes.filter(x=>x==='success').length||run.succeeded||0,review:outcomes.filter(x=>x==='review').length,skipped:outcomes.filter(x=>x==='skip').length};}}
 function busy(s){return s.runs.some(r=>!terminal.has(r.status));}
 async function executor(checkpoint=async()=>{},runtime,onProgress=async()=>{}){const s=runtime?null:await readMeta();return createExecutor({checkpoint,context:runtime||s.runtime||{},onProgress,onAttention:async message=>{if(typeof message==='string')onChange({attention:message})}})}
 async function connection(exec,{light=false}={}){if(light&&lightConnectionPromise)return lightConnectionPromise;const read=async()=>{let c=await exec.context({includeShops:!light});if(c?.erp?.connected&&c.erp.accountId){if(light&&shopViews.has(c.erp.accountId))c={...c,erp:{...c.erp,shops:clone(shopViews.get(c.erp.accountId))}};else if(light)c=await exec.context();if(c?.erp?.connected&&c.erp.accountId)shopViews.set(c.erp.accountId,clone(c.erp.shops||[]));}return c||{erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:'尚未连接妙手。'};};if(!light)return read();lightConnectionPromise=read().finally(()=>{lightConnectionPromise=null;});return lightConnectionPromise;}
 function account(c){if(!c?.erp?.connected||!cleanText(c.erp.accountId))throw fail(c?.message||'请先在浏览器登录妙手，再刷新连接。','WORKBENCH_ACCOUNT');return String(c.erp.accountId)}
 function shop(c,name){const matches=(c.erp.shops||[]).filter(x=>x.name===name&&x.site==='MX');if(matches.length!==1)throw fail('所选店铺不在当前妙手账号的墨西哥授权店铺中。','WORKBENCH_SHOP');return matches[0]}
 async function assertAccount(exec,expected){const c=await connection(exec);if(account(c)!==expected)throw fail('妙手账号已切换，任务已停止。','WORKBENCH_SCOPE');return c;}
 function accountRuntime(value,accountId){return String(value?.accountId||'')===accountId?clone(value):{accountId,tabs:{},documents:{}};}
 async function progress(rid,values){await update(rid,null,s=>{const run=runAt(s,rid),stage=values.label||run.stage;run.progress={...run.progress,...(values.discovery?{discovery:clone(values.discovery)}:{})};run.attention=cleanText(values.attention||'',500);if(values.sourceId)run.current=String(values.sourceId);if(run.stage!==stage)run.stageStartedAt=now();run.stage=stage;run.stageKey=values.stage||run.stageKey;run.sourceId=run.current||'';run.updatedAt=now();});}
 async function waitForVerification(rid,pid,error,exec){
  if(!error.waiting?.tabId)throw error;
  await update(rid,pid,s=>{const run=runAt(s,rid),row=pid?rowAt(s,pid):null;run.status='waiting_verification';run.waiting={...clone(error.waiting),id:id(),productId:pid||'',accountId:run.accountId,phase:run.stage,startedAt:now()};run.note='请完成页面验证，再核对并继续；已发送的请求不会重复提交。';run.runtime=clone(exec.runtime||run.runtime);run.updatedAt=now();if(row){row.issue=classifyWorkbenchIssue(error,row,row.stage,rid);row.status='needs_review';row.error=safeError(error);row.updatedAt=now();}event(s,run,pid,'等待人工验证',run.note);});
 }
 async function runtime(exec,rid){if(exec.runtime)await update(rid,null,s=>{s.runtime=clone(exec.runtime);if(rid)runAt(s,rid).runtime=clone(exec.runtime)})}
 async function checkpoint(rid){const r=store.readRunStatus?await store.readRunStatus(rid):await readRun(rid);if(!r)throw fail('任务记录不存在。');if(['paused','pausing'].includes(r.status))throw interruption('paused','任务已暂停。');if(r.status==='waiting_verification')throw interruption('waiting_verification','请先完成人工验证。');if(['stopped','stopping'].includes(r.status))throw interruption('stopped','任务已停止。');}
 async function mark(rid,pid,values){await update(rid,pid,s=>{const r=runAt(s,rid),p=rowAt(s,pid);if(values.pending&&typeof values.pending==='object')values={...values,pending:{...values.pending,id:values.pending.id||p.pending?.id||id(),startedAt:values.pending.startedAt||now()}};if(values.stage&&values.stage!==p.stage)p.stageStartedAt=now();Object.assign(p,clone(values),{updatedAt:now(),version:(p.version||0)+1});r.current=p.sid;event(s,r,p.id,p.stage||'处理',p.error||p.stage||'更新商品记录');})}
 async function mutation(rid,pid,kind,fn,expected){
  const operationId=id();await mark(rid,pid,{pending:{id:operationId,kind,startedAt:now(),...(expected?{expected:clone(expected)}:{})},stage:kind==='save'?'保存并重新打开核验':kind==='publish'?'提交上架':'执行 '+kind});
  try{const result=await fn();await update(rid,pid,s=>{const p=rowAt(s,pid);if(p.pending?.id===operationId){p.pending.received=true;p.pending.result=clone(result??null)}});return result}
  catch(error){if(error.requestNotSent)await update(rid,pid,s=>{const p=rowAt(s,pid);if(p.pending?.id===operationId)p.pending=null});else{error.outcomeUnknown=true;await update(rid,pid,s=>{const p=rowAt(s,pid);if(p.pending){p.pending.unknown=true;p.status=kind==='publish'?'publish_unknown':'needs_review';}})}throw error}
 }
 async function paid(rid,pid,kind,fn){
  let operationId='';const beforeSend=async metadata=>{await checkpoint(rid);operationId=id();await update(rid,pid,s=>{const r=runAt(s,rid),p=pid?rowAt(s,pid):null;if(r.signature&&metadata.signature!==r.signature)throw fail('AI 服务或模型配置已变化，请重新核对任务。','WORKBENCH_AI_SCOPE');if(r.calls.length>=r.settings.maxApiCalls||p&&r.calls.filter(x=>x.productId===pid).length>=r.settings.maxCallsPerProduct)throw fail('已达到本次 AI 调用上限，请核对用量。','WORKBENCH_BUDGET');r.calls.push({id:operationId,kind,productId:pid||'',status:'sending',startedAt:now(),...clone(metadata)});if(p)p.pending={id:operationId,kind:'ai',phase:kind,startedAt:now()};else r.pending={id:operationId,kind:'ai',phase:kind,startedAt:now()};})};
  try{const result=await fn(beforeSend);return {result,operationId}}
  catch(error){if(operationId)await update(rid,pid,s=>{const r=runAt(s,rid),call=r.calls.find(x=>x.id===operationId);if(!call)return;call.status=error.outcomeUnknown?'unknown':'failed';call.finishedAt=now();if(error.receipt)call.receipt=clone(error.receipt);const p=pid?rowAt(s,pid):r;if(p.pending?.id===operationId){if(error.outcomeUnknown)p.pending.unknown=true;else p.pending=null}});throw error}
 }
 async function finishPaid(rid,pid,operationId,values,receipt){await update(rid,pid,s=>{const r=runAt(s,rid),p=pid?rowAt(s,pid):r,call=r.calls.find(x=>x.id===operationId);if(call){call.status='completed';call.finishedAt=now();call.receipt=clone(receipt||null)}if(p.pending?.id===operationId)p.pending=null;Object.assign(p,clone(values));p.updatedAt=now();if(pid)p.version=(p.version||0)+1;})}
 function collectionResult(p,result){p.collectionCheck=result.collectionCheck||'missing';if(result.found&&result.status==='published'&&result.collectionCheck==='tiktok_published'){p.collected=true;p.collectionVerified=true;p.pending=null;p.status='published';p.error='该货源已有发布记录，请核对实际店铺与商品。';}else if(result.collected===true||result.status==='collected'){p.collected=true;p.collectionVerified=true;p.pending=null;p.status='collected';p.error='';}else if(result.found&&p.pending?.kind==='collect'&&['common_unclaimed','common_claimed','common_claimed_tiktok'].includes(result.collectionCheck)){p.collectorConfirmed=true;p.pending=null;p.status='needs_review';p.error='已确认公用采集箱入箱，尚未确认认领到 TikTok。';}else{p.error=result.found?'已找到采集记录，尚未在 TikTok 未发布列表核实。':'尚未在当前账号确认入箱。';}p.updatedAt=now();p.version=(p.version||0)+1;}
 async function reconcile(exec,rid,p){
  if(!p.pending)return false;
  const kind=p.pending.kind;
  if(kind==='ai')throw fail('上次 AI 请求结果待核对，请先查看服务商记录并登记核对。','WORKBENCH_AI_UNKNOWN');
  if(['save','fill'].includes(kind)&&p.saveExpected){const result=await exec.erp('verifySaved',{sourceId:p.sid,shop:p.temporaryShop,expected:p.saveExpected,expectedAccountId:p.accountId});if(fingerprint({title:result?.title,description:result?.description,images:result?.images,sku:result?.sku})!==fingerprint({title:p.saveExpected.title,description:p.saveExpected.description,images:p.saveExpected.images,sku:p.saveExpected.sku}))throw fail('重新打开的商品内容仍不一致，请先检查妙手保存结果。');await mark(rid,p.id,{pending:null,status:'saved_verified',verified:result,saveExpected:null,title:result.title,stage:'保存核验通过',error:''});return true;}
  if(publicationKind(kind)){const result=await exec.publication(p);const status=normalizePublication(result);await mark(rid,p.id,{status,pending:status==='publish_unknown'?p.pending:null,stage:'上架结果核对',error:status==='publish_unknown'?'尚未确认上架结果，请稍后查询。':''});return true;}
  if(['collect','claim'].includes(kind)&&exec.verifyCollection){const result=await exec.verifyCollection(p);await update(rid,p.id,s=>collectionResult(rowAt(s,p.id),result));const current=await readProduct(p.id);if(current.status==='published')return true;if(current.collected||!current.pending)return false;throw fail('上次采集或认领尚未确认，请先核验入箱。','WORKBENCH_COLLECTION_UNKNOWN');}
  throw fail('上次网页修改结果待核对，请检查妙手后登记核对。','WORKBENCH_WRITE_UNKNOWN');
 }
 function normalizePublication(result){const status=typeof result==='string'?result:result?.status;return ['published','submitted','publish_failed','publish_unknown'].includes(status)?status:'publish_unknown';}
 async function edit(exec,model,r,product,res){
  const pid=product.id,settings=r.settings;let p=await readProduct(pid);await checkpoint(r.id);
  await mark(r.id,pid,{status:'processing',stage:'核对改品店铺',error:''});
  await mutation(r.id,pid,'prepareShop',()=>exec.erp('prepareShop',{sourceId:p.sid,shop:settings.temporaryShop,expectedAccountId:r.accountId}));
  await mark(r.id,pid,{temporaryShop:settings.temporaryShop,collected:true,pending:null});
  let source=await exec.erp('source',{sourceId:p.sid,shop:settings.temporaryShop,expectedAccountId:r.accountId});
  if(typeof source.text!=='string'||!Array.isArray(source.urls)||!source.urls.length||!Array.isArray(source.sku))throw fail('来源商品、图片或 SKU 无法核对。');
  p=await readProduct(pid);const sourceShape=s=>({text:s?.text,urls:s?.urls,sku:s?.sku}),plain=text=>String(text||'').replace(/\s+/g,' ').trim(),basis=p.manualBasis||p.verified;
  // ERP now exposes our saved copy. Retain the original source evidence only when
  // current text/SKU exactly match our own verified receipt and images still match.
  if(p.source&&basis&&fingerprint(source.urls)===fingerprint(p.source.urls)&&fingerprint(source.sku)===fingerprint(basis.sku)&&plain(source.text)===plain([basis.title,basis.description,...basis.sku].join('\n').slice(0,22000)))source={...clone(p.source),urls:source.urls};
  const sameSource=fingerprint(sourceShape(p.source))===fingerprint(sourceShape(source));
  if(p.manualDraft&&!r.regenerate&&!sameSource)throw fail('当前妙手内容与手工文案依据已变化，请先核对来源与 SKU；未重新生成或覆盖手工文案。','WORKBENCH_SOURCE_CHANGED');
  if(sameSource&&p.analysis&&!r.regenerate&&model.verifySource)source.imageHashes=await model.verifySource(source,p.source?.imageHashes);else if(sameSource&&p.source?.imageHashes)source.imageHashes=p.source.imageHashes;
  await mark(r.id,pid,{source:clone(source),...(!sameSource?{manualDraft:null}:{}),sourceTitle:p.sourceTitle||source.text.split('\n')[0],sourceImages:source.urls,image:p.image||source.urls[0]});
  let analysis=p.analysis,review=p.review;const signature=r.signature||'',analysisKey=workbenchAnalysisProvenance(source,signature,settings,res),manualBasis=Boolean(p.manualDraft&&basis&&sameSource&&analysis);
  const reusable=Boolean(sameSource&&analysis&&!r.regenerate&&(p.analysisProvenance===analysisKey||manualBasis));
  let reuse={analysis:{status:reusable?(manualBasis&&!p.analysisProvenance?'manual_basis':'reused'):analysis?'invalidated':'missing',reason:reusable?'来源、图片与当前规则已核对；保留已有分析。':r.regenerate?'已明确选择重新生成。':'来源、模型、规则或工艺版本尚未确认一致。'},copy:{status:p.manualDraft?'manual':'pending',reason:p.manualDraft?'保留本人手工文案，保存核验不自动生成。':'待核对分析与实际 SKU。'},nextCalls:(reusable?0:1)+(p.manualDraft?0:1)};
  await mark(r.id,pid,{reuse});
  if(!reusable){await mark(r.id,pid,{stage:'检查来源图并匹配工艺',analysis:null,review:null});const task=await paid(r.id,pid,'analyze',before=>model.analyze(source,settings,before));analysis=task.result;const {_receipt,_imageHashes,...assessment}=analysis;analysis=assessment;if(_imageHashes)source.imageHashes=_imageHashes;reuse={...reuse,analysis:{status:'generated',reason:'本次已取得新的分析回执。'}};await finishPaid(r.id,pid,task.operationId,{analysis,source:clone(source),analysisProvenance:workbenchAnalysisProvenance(source,signature,settings,res),reuse},_receipt);review=null;}
  const supported=validateAnalysis(analysis,source,res.catalog,settings,review);
  await checkpoint(r.id);await mark(r.id,pid,{template:analysis.template_name,evidence:analysis.material_evidence,stage:'引用同名 SKU 模板'});
  const applied=await mutation(r.id,pid,'template',()=>exec.erp('template',{sourceId:p.sid,shop:settings.temporaryShop,template:analysis.template_name,expectedAccountId:r.accountId}));
  const sku=applied?.sku;if(!Array.isArray(sku)||!sku.length)throw fail('引用模板后的 SKU 无法核对。');await mark(r.id,pid,{pending:null,appliedSku:sku});
  p=await readProduct(pid);const copyKey=workbenchCopyProvenance(analysis,source,sku,signature,settings,res);let draft=p.manualDraft||(!r.regenerate&&p.copyProvenance===copyKey?p.draft:null);
  if(!draft||r.regenerate){await mark(r.id,pid,{stage:'生成西语标题与描述'});const task=await paid(r.id,pid,'copy',before=>model.copy({...analysis,_review:review},source,sku,settings,before));const {_receipt,...copy}=task.result;draft=copy;reuse={...reuse,copy:{status:'generated',reason:'本次已取得新的文案回执。'},nextCalls:0};await finishPaid(r.id,pid,task.operationId,{draft,copyProvenance:copyKey,reuse},_receipt);}
  else{reuse={...reuse,copy:{status:p.manualDraft?'manual':'reused',reason:p.manualDraft?'保留手工修改，未调用文案生成。':'来源、分析、SKU、模型与规则一致，复用已有文案。'},nextCalls:0};await mark(r.id,pid,{reuse});}
  validateDraft(draft,supported,sku,settings,res.rules);
  await checkpoint(r.id);await mark(r.id,pid,{draft:clone(draft),stage:'填写文案和来源产品图'});
  const expected=await mutation(r.id,pid,'fill',()=>exec.erp('fill',{sourceId:p.sid,shop:settings.temporaryShop,draft,expected:{sku,urls:source.urls},expectedAccountId:r.accountId}));
  if(!expected?.title||!Array.isArray(expected.images)||!Array.isArray(expected.sku))throw fail('填写后的商品内容无法核对。');
  await mark(r.id,pid,{status:'saving',saveExpected:expected,sourceImages:source.urls});
  const verified=await mutation(r.id,pid,'save',()=>exec.erp('save',{sourceId:p.sid,shop:settings.temporaryShop,expected,expectedAccountId:r.accountId}),expected);
  const differences=verificationDifferences(verified,expected);if(differences.length)throw Object.assign(new Error('保存后重新打开的内容不一致，请核对妙手。'),{outcomeUnknown:true,verificationDifferences:differences});
  await mark(r.id,pid,{status:'saved_verified',title:verified.title,verified,saveExpected:null,manualDraft:null,manualBasis:null,pending:null,verificationDifferences:[],stage:'保存核验通过',error:''});
 }
 async function execute(rid){
  let exec;
  try{
   let s=await store.read(),r=runAt(s,rid);if(!['queued','running'].includes(r.status))return;
   exec=await executor(()=>checkpoint(rid),accountRuntime(r.runtime||s.runtime,r.accountId),values=>progress(rid,values));const c=await assertAccount(exec,r.accountId);if(r.workflow!=='collect'){const selected=shop(c,r.workflow==='publish'?r.shop:r.settings.temporaryShop);if(r.workflow==='publish'&&String(selected.id)!==String(r.shopId))throw fail('确认的实际店铺已变化，请重新预览上架。','WORKBENCH_SCOPE');}const res=await resources(),model=await createModel({resources:res,settings:r.settings,checkpoint:()=>checkpoint(rid)});
   await update(rid,null,s=>{const r=runAt(s,rid);r.status='running';r.updatedAt=now()});
   if(!r.productIds.length){
    const skip=new Set(s.products.filter(p=>p.accountId===r.accountId&&(p.removed||complete.has(p.status)||(r.workflow==='collect'&&p.collected))).map(p=>p.sid));
    const candidates=r.urls.length?r.urls.map(url=>({sid:sourceId(url),url})):await exec.discover(r.workflow,r.quantity,skip);
    await checkpoint(rid);await change(s=>{const run=runAt(s,rid);for(const candidate of candidates.slice(0,r.quantity)){const sid=String(candidate.sid||candidate.sourceId||sourceId(candidate.url));if(!/^\d{1,20}$/.test(sid))continue;let p=s.products.find(x=>x.sid===sid&&x.accountId===r.accountId&&!x.removed);if(!p){p={id:id(),sid,url:candidate.url||sourceUrl(sid),sourceTitle:cleanText(candidate.title||candidate.sourceTitle,400),title:'',image:'',template:'',status:'candidate',stage:'待处理',error:'',updatedAt:now(),version:1,accountId:r.accountId,removed:false,pending:null};s.products.push(p)}if(!run.productIds.includes(p.id))run.productIds.push(p.id)}event(s,run,'','选款','已读取 '+run.productIds.length+' 件候选商品。')});
   }
   r=await readRun(rid);if(!r.productIds.length)throw fail('未找到符合条件的候选商品。');
   for(const pid of r.retryIds||r.productIds){
    await checkpoint(rid);r=await readRun(rid);if(r.done.includes(pid))continue;let p=await readProduct(pid);if(p.accountId!==r.accountId||p.removed)throw fail('商品账号或回收站状态已变化。','WORKBENCH_SCOPE');await assertAccount(exec,r.accountId);
    try{
     if(await reconcile(exec,rid,p)){await update(rid,null,s=>{const x=runAt(s,rid);if(!x.done.includes(pid))x.done.push(pid);x.results={...x.results,[pid]:'success'};x.succeeded=Object.values(x.results).filter(value=>value==='success').length;event(s,x,pid,x.stage,'已核对之前的操作结果');});continue;}
     p=await readProduct(pid);
     if(r.workflow==='publish'){
      const selected=shop(await assertAccount(exec,r.accountId),r.shop);if(String(selected.id)!==String(r.shopId))throw fail('确认的实际店铺已变化，请重新预览上架。','WORKBENCH_SCOPE');
      await mutation(rid,pid,'publish',()=>exec.publish({...p,approvedShopId:r.shopId},r.shop,values=>mark(rid,pid,values)));
      p=await readProduct(pid);await mark(rid,pid,{status:'submitted',finalShop:r.shop,finalShopId:r.shopId,stage:'已提交上架',pending:{id:p.pending?.id||id(),kind:'publication',startedAt:p.pending?.startedAt||now(),received:true},error:''});
      const result=await exec.publication({...p,finalShop:r.shop});const status=normalizePublication(result);await mark(rid,pid,{status,stage:status==='published'?'上架成功':status==='publish_failed'?'上架失败':'等待上架结果',pending:status==='publish_unknown'?{id:id(),kind:'publish',unknown:true,startedAt:now()}:null});
     }else{
      if(r.workflow!=='edit'&&!p.collected){
       await mark(rid,pid,{status:'collecting',stage:'核对来源商品',error:''});
       const proof=await exec.sourceDetails(p),screen=screenPhoneCase(proof,res.catalog);
       await mark(rid,pid,{sourceProof:proof,sourceTitle:screen.title,image:screen.image});
       if(!screen.accepted)throw fail(screen.reason,'WORKBENCH_SOURCE_REVIEW');
       const collected=await mutation(rid,pid,'collect',()=>exec.collect({...p,sourceProof:proof},values=>mark(rid,pid,values)));
       if(collected?.collected===false)throw fail('来源商品尚未确认入箱。');await mark(rid,pid,{status:'collected',collected:true,collectionVerified:true,pending:null,stage:'已确认入箱',error:''});
      }
      if(r.workflow!=='collect')await edit(exec,model,r,await readProduct(pid),res);
     }
     await update(rid,pid,s=>{const x=runAt(s,rid),p=rowAt(s,pid);if(!x.done.includes(pid))x.done.push(pid);x.results={...x.results,[pid]:'success'};x.succeeded=Object.values(x.results).filter(value=>value==='success').length;p.issue=null;event(s,x,pid,p.stage,'本件处理完成');});
    }catch(error){
     if(error.interrupted)throw error;
     if(error.verification&&error.waiting){await waitForVerification(rid,pid,error,exec);return;}
     await update(rid,pid,s=>{const x=runAt(s,rid),p=rowAt(s,pid);p.status=publicationKind(p.pending?.kind)||['submitted','publish_unknown'].includes(p.status)?'publish_unknown':p.status==='published'?'published':'needs_review';p.issue=classifyWorkbenchIssue(error,p,p.stage,rid);p.error=safeError(error);p.stage=p.pending?'结果待核对':p.issue.kind==='skip'?'已跳过':'需要复核';p.permissions=Array.isArray(error.origins)?error.origins.filter(x=>typeof x==='string'):[];if(error.verificationDifferences)p.verificationDifferences=clone(error.verificationDifferences);p.updatedAt=now();x.results={...x.results,[pid]:p.issue.kind==='skip'?'skip':'review'};x.issues=Object.values(x.results).filter(value=>value==='review').length;if(!x.done.includes(pid))x.done.push(pid);event(s,x,pid,p.stage,p.error)});
     if(['WORKBENCH_SCOPE','WORKBENCH_AI_SCOPE','WORKBENCH_AI_CONFIG','WORKBENCH_CAPABILITY','WORKBENCH_BUDGET','WORKBENCH_PERMISSION','WORKBENCH_THROTTLED','WORKBENCH_SERVICE'].includes(error.code)||error.outcomeUnknown||(await readProduct(pid)).pending)throw error;
    }finally{await runtime(exec,rid)}
   }
   await update(rid,null,s=>{const x=runAt(s,rid);x.status='finished';x.current='';x.note=x.productIds.length<x.quantity?'符合条件的商品不足，已处理实际候选。':x.issues?'部分商品需要复核，请查看处理记录。':'';x.updatedAt=now()});
  }catch(error){if(error.verification&&error.waiting&&exec)await waitForVerification(rid,null,error,exec);else await update(rid,null,s=>{const r=runAt(s,rid);r.status=error.interrupted||'blocked';r.note=safeError(error);r.current='';r.updatedAt=now()});}
  finally{if(exec)await runtime(exec,rid).catch(()=>{});await schedule().catch(()=>{});}
 }
 function launch(rid){if(workers.has(rid))return;const work=Promise.resolve().then(()=>execute(rid)).finally(()=>workers.delete(rid));workers.set(rid,work);}
 async function recover(){if(workers.size)return;const mutate=s=>{for(const r of s.runs){if(!r.runtime&&r.accountId&&s.runtime?.accountId===r.accountId)r.runtime=clone(s.runtime);if(['running','queued','pausing','stopping'].includes(r.status)){r.status='interrupted';r.note='扩展后台已恢复，请核对上次结果后继续。';r.updatedAt=now()}}for(const p of s.products)if(p.pending){p.status=publicationKind(p.pending.kind)?'publish_unknown':'needs_review';p.pending.unknown=true;p.error=p.pending.kind==='ai'?'AI 请求结果待核对。':'上次操作结果待核对，不会自动重发。';}for(const r of s.runs)for(const call of r.calls||[])if(call.status==='sending')call.status='unknown';};if(store.recover){await store.recover(mutate);onChange();}else await change(mutate);}
 const ready=()=>readyPromise??=recover();
 async function start(payload){
  await ready();const workflow=payload.workflow;if(!['collect_edit','collect','edit'].includes(workflow))throw fail('请选择有效的处理流程。');if(!Number.isSafeInteger(payload.quantity)||payload.quantity<1)throw fail('请输入正整数处理数量。');
  const urls=[...new Set(Array.isArray(payload.urls)?payload.urls.map(x=>{sourceId(x);return String(x)}):[])],ids=[...new Set(Array.isArray(payload.ids)?payload.ids:[])];const s=await store.read();if(busy(s))throw fail('已有任务尚未结束，请先暂停后停止或继续原任务。','WORKBENCH_BUSY');
  const exec=await executor(),c=await connection(exec),accountId=account(c),settings=cleanSettings(s.settings);let signature;
  if(workflow!=='collect'){validateEditSettings(settings,now());shop(c,settings.temporaryShop);const model=await createModel({resources:await resources(),settings,checkpoint:async()=>{}});signature=await model.signature();if(!s.capability?.passed||s.capability.signature!==signature)throw fail('当前模型尚未通过图片与结构化输出测试。','WORKBENCH_CAPABILITY')}
  for(const pid of ids){const p=rowAt(s,pid);if(p.accountId!==accountId||p.removed)throw fail('所选商品不属于当前妙手账号。');if(['published','submitted','publish_unknown'].includes(p.status))throw fail('请先核对已提交或已上架商品。');}
  const commandRuntime=accountRuntime(exec.runtime||c.runtime||s.runtime,accountId),rid=id(),run={id:rid,status:'queued',workflow,quantity:payload.quantity,urls,productIds:ids.slice(0,payload.quantity),done:[],current:'',stage:'等待开始',note:'',succeeded:0,issues:0,settings,signature,accountId,runtime:commandRuntime,regenerate:payload.regenerate===true,events:[],calls:[],createdAt:now(),updatedAt:now()};
  await change(s=>{if(busy(s))throw fail('已有任务正在执行。');s.runtime=clone(commandRuntime);s.runs.unshift(run);event(s,run,'','创建任务','已创建 '+payload.quantity+' 件商品处理任务。')});launch(rid);await schedule();return {runId:rid};
 }
 async function previewPublish(payload){await ready();const s=await store.read(),ids=[...new Set(payload.ids||[])];if(!ids.length)throw fail('请先选择待上架商品。');if(busy(s))throw fail('请等待当前任务结束再预览上架。');const exec=await executor(),c=await connection(exec),accountId=account(c),selectedShop=shop(c,cleanText(payload.shop,160));const products=ids.map(pid=>rowAt(s,pid));if(products.some(p=>p.accountId!==accountId||p.removed||p.status!=='saved_verified'||!p.verified||p.pending))throw fail('部分商品尚未通过保存核验或状态已变化。');const token=id(),expiresAt=now()+600000,fp=productFingerprint(products,selectedShop.name,accountId);await change(s=>{const current=ids.map(pid=>rowAt(s,pid));if(productFingerprint(current,selectedShop.name,accountId)!==fp)throw fail('商品内容已变化，请重新预览。');s.approvals.push({token,ids,shop:selectedShop.name,shopId:selectedShop.id,site:'MX',accountId,fingerprint:fp,createdAt:now(),expiresAt,used:false})});return {token,shop:selectedShop.name,site:'MX',products:clone(products),expiresAt};}
 async function confirmPublish(payload){await ready();const s=await store.read(),approval=s.approvals.find(a=>a.token===payload.token);if(!approval||approval.used||approval.expiresAt<now()||payload.typed!=='发布到 '+approval.shop)throw fail('确认无效、过期或店铺名称不匹配。');const exec=await executor(),c=await assertAccount(exec,approval.accountId);const approvedShop=shop(c,approval.shop);if(String(approvedShop.id)!==String(approval.shopId))throw fail('确认的实际店铺已变化，请重新预览上架。','WORKBENCH_SCOPE');const commandRuntime=accountRuntime(exec.runtime||c.runtime||s.runtime,approval.accountId),rid=id();await change(s=>{if(busy(s))throw fail('已有任务正在执行。');const a=s.approvals.find(x=>x.token===payload.token),products=a.ids.map(pid=>rowAt(s,pid));if(a.used||a.expiresAt<now()||products.some(p=>p.status!=='saved_verified'||p.pending||p.removed)||productFingerprint(products,a.shop,a.accountId)!==a.fingerprint)throw fail('商品或确认已变化，请重新预览。');a.used=true;const run={id:rid,status:'queued',workflow:'publish',quantity:products.length,productIds:a.ids,done:[],current:'',stage:'等待上架',note:'',succeeded:0,issues:0,settings:clone(s.settings),accountId:a.accountId,shop:a.shop,shopId:a.shopId,runtime:commandRuntime,events:[],calls:[],createdAt:now(),updatedAt:now()};s.runtime=clone(commandRuntime);s.runs.unshift(run);event(s,run,'','确认上架','已确认上架店铺与 '+products.length+' 件商品。')});launch(rid);return {runId:rid};}
 async function catalog(){const res=await resources();return {entries:res.catalog.entries.map(entry=>({name:entry.name,image:'workbench-assets/images/'+entry.image.split('/').pop(),sha256:entry.sha256}))};}
 async function state(payload={}){
  await ready();const meta=await readMeta(),exec=await executor();let c;
  try{c=await connection(exec,{light:payload.refreshConnection!==true});}catch(error){c={erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:safeError(error)};}
  const accountId=c.erp?.connected?c.erp.accountId:null,common={settings:meta.settings,connection:c,capability:meta.capability,revision:meta.revision};
  if(payload.query&&store.readPage){
    const queryKey=fingerprint({accountId,key:workbenchQueryKey(payload.query,payload.selectedIds||[])});
    if(payload.knownRevision===meta.revision&&payload.knownQueryKey===queryKey)return {...common,queryKey,unchanged:true};
    const page=await store.readPage(accountId,payload.query,payload.selectedIds||[]);
    if(!accountId&&meta.runtime?.accountId&&store.readWaiting){const waiting=await store.readWaiting(meta.runtime.accountId);if(waiting)page.verificationAttention={runId:waiting.id,site:waiting.waiting?.site||'对应网站',phase:waiting.waiting?.phase||'等待人工验证',canOpen:true,canContinue:true};}
    return {...common,...page,queryKey};
  }
  const s=await store.read();return {...common,products:s.products.filter(p=>accountId&&p.accountId===accountId),runs:s.runs.filter(r=>r.workflow==='probe'||accountId&&r.accountId===accountId),catalog:await catalog()};
 }
 async function scopedProduct(pid){const row=await readProduct(pid),exec=await executor(),a=account(await connection(exec,{light:true}));if(row.accountId!==a)throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');return row;}
 async function detail(pid){
  const row=await scopedProduct(pid),meta=await readMeta(),res=await resources();
  try{
    const model=await createModel({resources:res,settings:meta.settings,checkpoint:async()=>{}}),signature=await model.signature();
    const analysisCompatible=Boolean(row.analysis&&row.source&&row.analysisProvenance===workbenchAnalysisProvenance(row.source,signature,meta.settings,res));
    const sku=row.appliedSku||row.verified?.sku||row.source?.sku||[],copyCompatible=Boolean(analysisCompatible&&row.draft&&row.copyProvenance===workbenchCopyProvenance(row.analysis,row.source,sku,signature,meta.settings,res));
    row.reuse={analysis:{status:analysisCompatible?'compatible':row.analysis?'invalidated':'missing',reason:analysisCompatible?'当前记录的来源、模型与规则标记一致；执行前仍需核对实际图片。':'当前配置与历史分析依据不一致或缺少完整标记。'},copy:{status:row.manualDraft?'manual':copyCompatible?'compatible':row.draft?'invalidated':'missing',reason:row.manualDraft?'保存手工文案不计划调用 AI，来源不符会暂停。':copyCompatible?'当前分析、模板 SKU 与模型规则标记一致。':'重新处理可能需要生成文案；明确重新生成会使用本人 AI。'},nextCalls:row.pending?null:row.manualDraft?0:(analysisCompatible?0:1)+(copyCompatible?0:1),estimatedFor:'processing',requiresSourceCheck:true,checkedAt:now()};
  }catch(error){row.reuse={analysis:{status:'unknown',reason:safeError(error)},copy:{status:row.manualDraft?'manual':'unknown',reason:'尚未确认当前服务配置，未发起生成。'},nextCalls:null,estimatedFor:'processing',requiresSourceCheck:true,checkedAt:now()};}
  return row;
 }
 async function verificationAction(action,payload){
  const run=await readRun(payload.runId);if(run.status!=='waiting_verification'||!run.waiting)throw fail('此任务已不在等待验证，请刷新记录。');
  if(workers.has(run.id))throw fail('任务仍在结束，请稍候再核对。');
  const waiting=clone(run.waiting),exec=await executor(async()=>{},accountRuntime(run.runtime,run.accountId));
  if(action==='openVerification'){const live=await connection(exec,{light:true});if(live.erp?.connected&&live.erp.accountId!==run.accountId)throw fail('当前妙手账号与待验证任务不同。','WORKBENCH_SCOPE');if(!exec.openVerification)throw fail('当前执行器不能定位验证页面。');return exec.openVerification(waiting);}
  if(!exec.resumeVerification)throw fail('当前执行器不能恢复验证页面。');
  const row=waiting.productId?await readProduct(waiting.productId):null;
  await exec.resumeVerification(waiting,row);
  await update(run.id,row?.id,s=>{const current=runAt(s,run.id);if(current.status!=='waiting_verification'||current.waiting?.id!==waiting.id)throw fail('待验证操作已变化，请重新核对。');current.runtime=clone(exec.runtime);s.runtime=clone(exec.runtime);current.waiting=null;current.status='queued';current.note='验证已完成，正在核对未完成的步骤。';if(row){const p=rowAt(s,row.id);p.issue=null;current.done=current.done.filter(pid=>pid!==p.id);}event(s,current,row?.id,'验证后核对',current.note);});
  launch(run.id);return {runId:run.id,resumed:true};
 }
 async function retryIssues(payload){
  const s=await store.read(),run=runAt(s,payload.runId),exec=await executor();await assertAccount(exec,run.accountId);
  if(busy(s)||workers.has(run.id))throw fail('请先结束当前运行中的任务。');
  if(run.workflow==='publish')throw fail('上架问题请先查询结果，明确失败后重新预览确认。');
  const ids=payload.ids?.length?[...new Set(payload.ids)]:run.productIds.filter(pid=>rowAt(s,pid).issue?.retryable===true),wanted=new Set(ids);
  if(!ids.length)throw fail('没有可以明确重试的问题商品。');
  for(const pid of ids){const row=rowAt(s,pid);if(!run.productIds.includes(pid)||row.accountId!==run.accountId||row.removed||row.pending||complete.has(row.status)||row.issue?.runId!==run.id||row.issue?.retryable!==true)throw fail('部分商品需要先核对结果或不属于此任务。');}
  await change(s=>{if(busy(s))throw fail('已有任务正在执行。');const current=runAt(s,run.id);current.done=current.done.filter(pid=>!wanted.has(pid));current.status='queued';current.note='仅重试选定的问题商品，保留原调用记录与额度。';current.retryIds=ids;event(s,current,'','定向重试',current.note);});
  launch(run.id);return {runId:run.id,ids};
 }
 async function control(payload){
  await ready();
  const rid=payload.runId,command=payload.command;
  if(!['pause','resume','stop','retry'].includes(command))throw fail('未知任务操作。');
  await change(s=>{
   const r=runAt(s,rid);
   if(command==='pause'){
    if(!['running','queued'].includes(r.status))throw fail('当前任务不能暂停。');
    r.status='pausing';
   }else if(command==='stop'){
    r.status=workers.has(rid)?'stopping':'stopped';
   }else{
    if(workers.has(rid))throw fail('上一步仍在结束，请稍后继续。');
    if(!terminal.has(r.status)&&r.status!=='paused')throw fail('当前任务不能继续。');
    if(command==='retry'){
     r.done=r.done.filter(pid=>{const p=rowAt(s,pid);return complete.has(p.status)||r.workflow==='collect'&&p.collected});
     r.issues=0;
     // Candidate-free discovery only reads SHEIN. Keep ERP and any product execution bindings.
     if(['blocked','interrupted'].includes(r.status)&&['collect','collect_edit'].includes(r.workflow)&&!r.urls?.length&&!r.productIds.length){
      r.runtime=accountRuntime(r.runtime||s.runtime,r.accountId);
      for(const kind of ['listing','shein']){
       delete r.runtime?.tabs?.[kind];
       delete r.runtime?.documents?.[kind];
      }
     }
    }
    r.status='queued';r.note='';
   }
   r.updatedAt=now();event(s,r,'','任务操作',command);
  });
  if(['resume','retry'].includes(command))launch(rid);
  return {runId:rid};
 }
 async function dispatch(action,payload={}){
  await ready();
  if(['saveDraft','review','acknowledge','remove','restore','purge'].includes(action)){const s=await store.read();const rowIds=['remove','restore','purge'].includes(action)?[...new Set(payload.ids||[])]:payload.id?[payload.id]:[];if(rowIds.length){const a=account(await connection(await executor()));if(rowIds.some(pid=>rowAt(s,pid).accountId!==a))throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');}}
  if(action==='state')return state(payload);
  if(action==='catalog')return catalog();
  if(action==='detail')return detail(payload.id);
  if(action==='records'){if(!payload.id&&!payload.runId)throw fail('请选择商品或任务记录。');let a='';if(payload.runId&&(await readRun(payload.runId)).workflow==='probe'){}else a=account(await connection(await executor(),{light:true}));return store.readRecords({accountId:a,id:payload.id,runId:payload.runId,page:payload.page,pageSize:payload.pageSize});}
  if(['openVerification','resumeVerification'].includes(action))return verificationAction(action,payload);
  if(action==='retryIssues')return retryIssues(payload);
  if(action==='checkSave'){
   const snapshot=await store.read();if(busy(snapshot))throw fail('请先等待当前任务结束。');const row=await scopedProduct(payload.id);if(!row.saveExpected||!['save','fill'].includes(row.pending?.kind))throw fail('此商品没有待核验的保存结果。');
   const observed=await executor(),c=await connection(observed),exec=await executor(async()=>{},accountRuntime(observed.runtime||c.runtime,row.accountId));let result;
   try{result=await exec.erp('verifySaved',{sourceId:row.sid,shop:row.temporaryShop,expected:row.saveExpected,expectedAccountId:row.accountId});}
   catch(error){if(error.verificationDifferences)await applyQuery(snapshot,row,p=>{p.verificationDifferences=clone(error.verificationDifferences);},exec);throw error;}
   const differences=verificationDifferences(result,row.saveExpected);if(differences.length){await applyQuery(snapshot,row,p=>{p.verificationDifferences=differences;},exec);throw fail('保存回读仍不一致，请查看差异。');}
   await applyQuery(snapshot,row,p=>{Object.assign(p,{status:'saved_verified',verified:result,title:result.title,saveExpected:null,pending:null,issue:null,error:'',verificationDifferences:[],updatedAt:now()});},exec);return {verified:true};
  }
  if(action==='start')return start(payload);
  if(action==='control')return control(payload);
  if(action==='previewPublish')return previewPublish(payload);
  if(action==='confirmPublish')return confirmPublish(payload);
  if(action==='settings')return change(s=>{if(busy(s))throw fail('任务运行时不能修改工作台设置。');s.settings=cleanSettings(payload.settings,s.settings);return s.settings});
  if(action==='probe'){const s=await store.read();if(busy(s))throw fail('请先结束当前任务。');if(s.runs.some(r=>r.workflow==='probe'&&r.pending?.kind==='ai'))throw fail('上次模型测试结果待核对，请登记核对后再测试。','WORKBENCH_AI_UNKNOWN');const rid=id(),r={id:rid,status:'running',workflow:'probe',quantity:0,productIds:[],done:[],current:'',events:[],calls:[],settings:clone(s.settings),createdAt:now(),updatedAt:now()};await change(s=>{if(busy(s))throw fail('已有任务正在执行。');s.runs.unshift(r)});try{const model=await createModel({resources:await resources(),settings:r.settings,checkpoint:async()=>{}}),task=await paid(rid,null,'probe',before=>model.probe(r.settings,before));await finishPaid(rid,null,task.operationId,{pending:null,status:'finished'},task.result.receipt);await change(s=>{s.capability=clone(task.result)});return task.result}catch(error){await change(s=>{const r=runAt(s,rid);r.status='blocked';r.note=safeError(error);s.capability={passed:false,testedAt:now(),error:safeError(error)}});throw error}}
  if(action==='checkPublish'||action==='verifyCollection'){
   const snapshot=await store.read();if(busy(snapshot))throw fail('请先等待当前任务结束。');const observed=await executor(),c=await connection(observed),a=account(c),exec=await executor(async()=>{},accountRuntime(observed.runtime||c.runtime||snapshot.runtime,a)),ids=action==='verifyCollection'?[payload.id]:[...new Set(payload.ids||[])];
   for(const pid of ids){const p=rowAt(snapshot,pid);if(p.accountId!==a)throw fail('商品不属于当前账号。');
    if(action==='checkPublish'){if(!['submitted','publish_unknown','publish_failed','published'].includes(p.status)&&!publicationKind(p.pending?.kind))throw fail('该商品没有待核对的上架请求。');const result=await exec.publication(p),status=normalizePublication(result);await applyQuery(snapshot,p,row=>{row.status=status;if(status!=='publish_unknown')row.pending=null;row.error=status==='publish_unknown'?'尚未确认上架结果。':'';row.updatedAt=now();},exec);}
    else{if(!exec.verifyCollection)throw fail('当前执行器无法核验入箱。');const result=await exec.verifyCollection(p);await applyQuery(snapshot,p,row=>collectionResult(row,result),exec);}
   }return {checked:ids.length};
  }
  if(action==='saveDraft')return change(s=>{if(busy(s))throw fail('任务执行时不能修改商品。');const p=rowAt(s,payload.id);if(p.pending||['submitted','published','publish_unknown'].includes(p.status))throw fail('请先核对当前商品的操作结果。');const title=typeof payload.title==='string'?payload.title.trim():'',description=typeof payload.description==='string'?payload.description.trim():'';if(!title||title.length>300||!description||description.length>6000)throw fail('标题需在 300 字符内，描述需在原 Chrome 工作台的 6000 字符范围内。');if(!p.analysis||!p.source||!p.draft)throw fail('当前商品尚无可核对的改品依据。');p.manualBasis=clone(p.verified||p.manualBasis||null);p.manualDraft={...p.draft,title,description};p.draft=clone(p.manualDraft);p.verified=null;p.status='collected';p.version++;p.updatedAt=now();return {saved:true,localOnly:true};});
  if(action==='review'){const res=await resources();return change(s=>{if(busy(s))throw fail('请先结束当前任务。');const p=rowAt(s,payload.id),a=p.analysis;if(!a||!p.source||a.image_issues?.length||a.needs_review||payload.template!==a.template_name||!cleanText(payload.reviewer)||!cleanText(payload.evidence))throw fail('该结果不能通过此入口清除风险，请核对工艺和图片。');p.review={confirmed:true,reviewer:cleanText(payload.reviewer,160),evidence:cleanText(payload.evidence),fingerprint:analysisFingerprint(a,p.source,res.catalog),at:now()};return {reviewed:true}});}
  if(action==='acknowledge')return change(s=>{if(busy(s))throw fail('请先结束当前任务。');const p=payload.runId?runAt(s,payload.runId):rowAt(s,payload.id);if(payload.runId&&p.workflow!=='probe')throw fail('任务核对仅适用于模型测试。');if(!p.pending||p.pending.id!==payload.pendingId||!['ai','prepareShop','template','fill'].includes(p.pending.kind))throw fail('待核对操作已变化，或需要先查询远端结果。');const pending=p.pending;for(const r of s.runs)for(const call of r.calls||[])if(call.id===pending.id)call.status='acknowledged';p.pending=null;if(!payload.runId)p.status='needs_review';p.error='已登记人工核对，可明确重试。';p.updatedAt=now();s.events.push({id:id(),at:now(),productId:p.id,stage:'人工核对',message:'已核对操作 '+pending.id});return {acknowledged:true}});
  if(['remove','restore','purge'].includes(action))return change(s=>{if(busy(s))throw fail('请先结束当前任务。');const ids=[...new Set(payload.ids||[])];const rows=ids.map(pid=>rowAt(s,pid));if(rows.some(p=>p.pending||['submitted','publish_unknown','publishing'].includes(p.status)))throw fail('请先核对这些商品的远端结果。');if(action==='purge'&&rows.some(p=>!p.removed))throw fail('只能彻底删除回收站中的记录。');for(const p of rows){if(action==='purge')s.products=s.products.filter(x=>x.id!==p.id);else{p.removed=action==='remove';p.updatedAt=now()}}return {count:ids.length}});
  if(action==='export'){const s=await store.read(),a=account(await connection(await executor()));return {format:'personal-tk-workbench',version:1,exportedAt:now(),settings:s.settings,products:s.products.filter(p=>p.accountId===a).map(p=>({sid:p.sid,url:p.url,title:p.title,sourceTitle:p.sourceTitle,template:p.template,draft:p.draft||p.historicalDraft,removed:p.removed,status:p.status,updatedAt:p.updatedAt}))};}
  if(action==='import'){const data=payload.data;if(!data||data.format!=='personal-tk-workbench'||data.version!==1||!Array.isArray(data.products)||Object.keys(data).some(k=>!['format','version','exportedAt','settings','products'].includes(k)))throw fail('不是受支持的工作台商品记录。');const exec=await executor(),a=account(await connection(exec));const inputs=data.products.map(p=>{if(!p||typeof p!=='object'||Object.keys(p).some(k=>!['sid','url','title','sourceTitle','template','draft','removed','status','updatedAt'].includes(k))||sourceId(p.url)!==p.sid)throw fail('商品记录结构或来源 ID 无效。');let historicalDraft;if(p.draft!==undefined&&p.draft!==null){const d=p.draft;if(typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['title','description','models'].includes(k))||typeof d.title!=='string'||!d.title.trim()||d.title.length>300||typeof d.description!=='string'||!d.description.trim()||d.description.length>6000||d.models!==undefined&&(!Array.isArray(d.models)||d.models.length>30||d.models.some(m=>typeof m!=='string'||!m.trim()||m.length>160)))throw fail('历史文案结构无效。');historicalDraft={title:d.title,description:d.description,...(d.models?{models:[...new Set(d.models)]}:{})};}return {sid:p.sid,url:p.url,title:cleanText(p.title,400),sourceTitle:cleanText(p.sourceTitle,400),template:cleanText(p.template,300),...(historicalDraft?{historicalDraft}:{}),importedStatus:cleanText(p.status,80),removed:p.removed===true,status:'needs_review',stage:'导入待复核',error:'历史商品记录已导入；文案仅供参考，店铺、机型设置及保存依据需重新核验。',version:1,updatedAt:now(),accountId:a,id:id(),pending:null};});return change(s=>{if(busy(s))throw fail('请先结束当前任务。');let count=0;for(const p of inputs)if(!s.products.some(x=>x.sid===p.sid&&x.accountId===a)){s.products.push(p);count++}return {imported:count,settingsApplied:false}});}
  throw fail('不支持的工作台操作。');
 }
 return {dispatch,state,start,previewPublish,confirmPublish,control,ready,recover,async drain(){while(workers.size)await Promise.all([...workers.values()])},get active(){return workers.size>0}};
}
