import {clone,fail,cleanText,cleanSettings,sourceId,sourceUrl,collectionSourceId,safeProductImage,productFingerprint,fingerprint,classifyWorkbenchIssue,verificationDifferences} from './workbench-model.js';
import {screenWorkbenchSource} from './workbench-executor.js';
import {effectiveModelSettings,usableModelSources} from './workbench-phone-models.js';
import {resolveWorkbenchShop,workbenchShopLabel} from './workbench-shops.js';
import {resolveShortcutRefs,shortcutImages} from './workbench-shortcuts.js';
import {cleanEditSupplier,editModelEvidence,editTitleModels,emptyEditDescription,validateEditCopy} from './workbench-edit-copy.js';
import {describeCollectionNavigation} from './workbench-collection-navigation.js';
import {runSummary,workbenchQueryKey,workbenchTerminal as terminal,batchCollectionOrigins,collectionCounts,collectionQuota,collectionActions,workbenchWaitingForSource,isPublishedPrecheckSlot} from './workbench-query.js';
const complete=new Set(['saved_verified','published','submitted','publish_unknown','publish_failed']);
const publicationKind=kind=>['publish','publication'].includes(kind);
const isPublishWorkflow=run=>['publish','publish_reverify'].includes(run.workflow);
const mutationStage={collect:'核验采集与认领',prepareShop:'核对改品店铺',fill:'填写文案和来源产品图',save:'保存并重新打开核验',publish:'提交上架'};
function distinctSources(candidates){
 const seen=new Set();
 return candidates.filter(row=>{const sid=String(row.sid||row.sourceId||sourceId(row.url));if(seen.has(sid))return false;seen.add(sid);return true;});
}
function recount(run){
 const results=Object.values(run.results||{}),done=run.done||[];
 if(run.results){run.succeeded=results.filter(value=>value==='success').length;run.issues=results.filter(value=>value==='review').length;}
 run.remaining=(run.productIds||[]).filter(pid=>!done.includes(pid)).length;
 run.progress={...run.progress,selected:(run.productIds||[]).length,processed:done.length,succeeded:run.succeeded||0,review:run.issues||0,skipped:results.filter(value=>value==='skip').length};
}
const safeError=error=>cleanText(error?.message||'操作未完成，请检查实际网页状态。',1200);
const interruption=(kind,message)=>Object.assign(new Error(message),{interrupted:kind});
const uuid=()=>crypto.randomUUID();
const isCollection=run=>['collect','collect_edit'].includes(run.workflow);
const automaticListing=run=>isCollection(run)&&!run.urls?.length&&!run.collectionFixed;
// Active operations still own their supplier ID. Finished history is not
// evidence of today's Miaoshou badge and must not be reused as a new receipt.
const unresolvedSource=row=>row.pending||row.publishPreparation||row.collectionCheck==='not_in_box'||
  row.status==='publish_unknown'||row.status==='submitted'||(!row.collected&&(row.collectIntent||row.claimIntent||row.collectorConfirmed));
const isCollectionReceipt=(receipt,sid)=>receipt?.collected===true&&receipt.sourceId===String(sid)&&receipt.collectionCheck==='tiktok_pending';
export const collectionReadbackWindow=5*60*1000;
export function createWorkbenchEngine({store,createExecutor,createModel,loadResources,loadShortcuts=async()=>[],loadModels=async()=>null,now=Date.now,id=uuid,onChange=()=>{},schedule=async()=>{}}){
 let resourcesPromise,readyPromise,collectionPolling;
 const workers=new Map(),shopViews=new Map(),collectionQueries=new Map(),armedCollections=new Set();

 const resources=()=>resourcesPromise??=Promise.resolve().then(loadResources).catch(e=>{resourcesPromise=null;throw e});
 const modelPreferences=()=>Promise.resolve().then(()=>loadModels()).catch(()=>null);
 const rowAt=(s,pid)=>{const p=s.products.find(p=>p.id===pid);if(!p)throw fail('商品记录不存在，请刷新列表。');return p};
 const runAt=(s,rid)=>{const r=s.runs.find(r=>r.id===rid);if(!r)throw fail('任务不存在。');return r};
 async function change(fn){const result=await store.change(fn);onChange();return result;}
 async function update(rid,pid,fn){const result=store.update?await store.update({runIds:rid?[rid]:[],productIds:pid?[pid]:[]},fn):await store.change(fn);onChange();return result;}
 const staleReceipt=()=>fail('原任务、商品或操作版本已变化，已丢弃迟到回执。','WORKBENCH_STALE');
 const sameFence=(a,b)=>a?.batchId===b.batchId&&a.itemId===b.itemId&&a.actionId===b.actionId&&a.version===b.version;
 const settlementState=(run,pid)=>fingerprint([run.done.includes(pid),run.results?.[pid],run.items?.[pid]?.collectionSlot]);
 async function beginItem(rid,row,workerId){
  const claim=s=>{
   const run=runAt(s,rid),current=rowAt(s,row.id),owner=current.pending?.runId||current.issue?.runId;
   if(run.workerId!==workerId||current.accountId!==run.accountId||!run.productIds.includes(row.id)||current.removed||
      current.pending&&owner&&owner!==rid||fingerprint(current)!==fingerprint(row))throw staleReceipt();
   if(current.pending&&!owner&&s.runs.some(other=>other.id!==rid&&other.accountId===run.accountId&&
      other.productIds?.includes(row.id)&&['blocked','interrupted','paused','waiting_verification'].includes(other.status)))throw staleReceipt();
   const next={batchId:rid,itemId:row.id,actionId:current.pending?.id||id(),version:(current.version||0)+1};
   current.version=next.version;current.receiptFence=next;run.receiptFence=next;
   return {...next,settlement: settlementState(run,row.id)};
  };
  const fence=row.pending&&!row.pending.runId&&!row.issue?.runId?await change(claim):await update(rid,row.id,claim);
  return {...fence,workerId};
 }
 async function settleItem(fence,apply,includeAllProducts=false){
  const expected={...fence};
  if(expected.closed)throw staleReceipt();
  const mutate=s=>{
   const run=runAt(s,expected.batchId),row=rowAt(s,expected.itemId);
   if(run.workerId!==expected.workerId||terminal.has(run.status)&&run.status!=='stopped'||
      settlementState(run,row.id)!==expected.settlement||!sameFence(run.receiptFence,expected)||!sameFence(row.receiptFence,expected)||row.version!==expected.version||
      row.accountId!==run.accountId||row.removed||!run.productIds.includes(row.id)||
      row.pending&&(row.pending.id!==expected.actionId||row.pending.runId&&row.pending.runId!==run.id))throw staleReceipt();
   const result=apply(s,run,row);
   const next={batchId:run.id,itemId:row.id,actionId:row.pending?.id||expected.actionId,version:expected.version+1};
   row.version=next.version;row.receiptFence=next;run.receiptFence=next;
   return {result,next:{...next,settlement:settlementState(run,row.id)}};
  };
  const result=includeAllProducts?await change(mutate):await update(expected.batchId,expected.itemId,mutate);
  Object.assign(fence,result.next);
  return result.result;
 }
 function publicationOwner(runs,row){
  const ownerId=row.pending?.runId||row.publicationReceipt?.runId||row.issue?.runId;
  const matches=runs.filter(run=>run.workflow==='publish'&&run.accountId===row.accountId&&run.productIds?.includes(row.id)&&
   (ownerId?run.id===ownerId:row.finalShopId?String(run.shopId)===String(row.finalShopId):row.finalShop&&run.shop===row.finalShop));
  return matches.length===1?matches[0]:null;
 }
 async function applyQuery(snapshot,row,mutator,exec,receipt,includeAllProducts=false,collectionWorker){
  const publication=receipt==='publication',preparation=receipt==='publishPreparation';
  const ownerId=preparation?publishPreparation(row,snapshot.runs)?.runId:row.pending?.runId||row.issue?.runId||row.collectionRunId;
  const owners=receipt&&!publication?snapshot.runs.filter(r=>r.accountId===row.accountId&&r.productIds?.includes(row.id)&&(
   preparation?isPublishWorkflow(r)&&r.id===ownerId:ownerId?r.id===ownerId:
    row.pending&&['blocked','interrupted','stopped'].includes(r.status)&&['collect','edit','collect_edit'].includes(r.workflow))):[];
  const owner=publication?publicationOwner(snapshot.runs,row):owners.length===1?owners[0]:null;
  const queryFence={batchId:owner?.id||row.pending?.runId||'',itemId:row.id,actionId:row.pending?.id||row.publicationReceipt?.actionId||'',version:row.version||0};
  const apply=s=>{
   const current=rowAt(s,row.id);
   const actualFence={batchId:owner?.id||current.pending?.runId||'',itemId:current.id,actionId:current.pending?.id||current.publicationReceipt?.actionId||'',version:current.version||0};
   const run=owner?runAt(s,owner.id):null;
   const permitted=collectionWorker
    ?run?.id===collectionWorker.runId&&run.workerId===collectionWorker.workerId&&run.status==='running'&&run.items?.[row.id]?.collectionSlot==='allocating'
    :!busy(s);
   if(!sameFence(queryFence,actualFence)||s.revision!==snapshot.revision||!permitted||fingerprint(current)!==fingerprint(row))throw staleReceipt();
   const previousVersion=current.version||0,confirmed=mutator(current,run,s);
   current.version=previousVersion+1;
   if(run&&(publication||preparation)){
    if(preparation||current.status==='published'||current.status==='publish_failed'){
     const outcome=preparation&&run.workflow==='publish'?'skip':current.status==='publish_failed'?'review':'success';
     if(run.results?.[row.id]===outcome&&run.items?.[row.id]?.status===current.status)rememberItem(run,current);
     else{
      recordOutcome(s,run,current,outcome,current.stage);
      if(run.status!=='stopped'){
       run.status=run.remaining?'interrupted':'finished';
       run.note=run.remaining?'还有 '+run.remaining+' 件待继续处理。':'';
      }
     }
    }else rememberItem(run,current);
   }else if(run){
    const failed=receipt==='collection'&&current.collectionCheck==='failed_current';
    if(receipt==='collection'&&isCollection(run)&&!run.collectionGoal&&['blocked','interrupted','stopped'].includes(run.status))restoreCollectionGoal(run,s);
    if(receipt==='collection'&&run.collectionGoal){
     const previous=run.items?.[row.id]?.collectionSlot;
     if(confirmed&&current.collectionCheck==='tiktok_pending')collectionSlot(run,row.id,previous==='existing'||current.collectionPresence==='existing'?'existing':'success');
     else if(failed||confirmed)collectionSlot(run,row.id,failed?'failed':'');
     else if(!current.pending&&!current.collected&&current.collectorConfirmed&&!current.claimIntent&&['common_unclaimed','common_claimed'].includes(current.collectionCheck))collectionSlot(run,row.id,'claim');
     else if(current.pending)collectionSlot(run,row.id,current.pending.allocation?'allocating':'unknown');
    }
    if(receipt==='collection')run.collectionReadback={sid:current.sid,at:current.collectionCheckedAt,check:current.collectionCheck,message:current.error||current.stage};
    const resolved=receipt==='save'||confirmed||failed;
    if(resolved){
     const more=receipt==='collection'&&!run.collectionClosed&&run.workflow==='collect_edit'&&current.status==='collected'&&run.items[row.id]?.collectionSlot!=='existing';
     if(receipt==='collection'&&current.collectionCheck==='tiktok_pending'){
      const origin=current.collectionPresence==='existing'?'existing':current.collectionPresence==='appeared'?'new':current.claimIntent&&current.collectorConfirmed?'claimed':'verified';
      recordCollection(run,current.id,origin);
     }
     run.results||={};delete run.results[row.id];run.done=run.done.filter(pid=>pid!==row.id);
     if(!more){run.results[row.id]=failed?'review':receipt==='collection'&&(current.status==='published'||run.items[row.id]?.collectionSlot==='existing')?'skip':'success';run.done.push(row.id);}
     recount(run);
     if(!collectionWorker&&!finishCollection(run)&&run.status!=='stopped'){
      run.status=run.remaining?'interrupted':'finished';
      run.note=run.remaining?'还有 '+run.remaining+' 件待继续处理。':run.issues?'没有未处理商品，仍有 '+run.issues+' 件待复核。':run.workflow==='collect'&&run.succeeded<run.quantity?'入箱目标未达成：已确认 '+run.succeeded+' / '+run.quantity+' 件。':'';
     }
    }else if(current.pending?.allocation&&['blocked','interrupted','stopped'].includes(run.status))finishCollection(run);
    rememberItem(run,current);event(s,run,row.id,receipt==='save'?'保存结果核验':'入箱结果核验',current.error||current.stage);
   }
   if(exec?.runtime)s.runtime=clone(exec.runtime);return (s.revision||0)+1;
  };
  snapshot.revision=store.update&&!includeAllProducts?await store.update({productIds:[row.id],runIds:owner?[owner.id]:[],requireIdle:!collectionWorker},apply):await store.change(apply);onChange();
 }
 const readMeta=()=>store.readMeta?store.readMeta():store.read();
 const readProduct=async pid=>{const row=store.readProduct?await store.readProduct(pid):rowAt(await store.read(),pid);if(!row)throw fail('商品记录不存在，请刷新列表。');return row;};
 const readRun=async rid=>{const run=store.readRun?await store.readRun(rid):runAt(await store.read(),rid);if(!run)throw fail('任务不存在。');return run;};
 function event(s,run,pid,stage,message){const item={id:id(),at:now(),runId:run?.id||'',accountId:run?.accountId||'',productId:pid||'',stage,message:cleanText(message,1200).replace(/(预期为希音货源 \d+，实际为希音货源 \d+。)(?:\s*\1)+/g,'$1')};const diagnostic=item.message.match(/预期为希音货源 (\d+)，实际为希音货源 (\d+)/);if(diagnostic){item.expectedSourceId=diagnostic[1];item.actualSourceId=diagnostic[2];}s.events.push(item);if(run){run.events.push(item);if(stage==='后台标签'||stage==='采集跳转诊断')return;run.updatedAt=now();if(run.stage!==stage)run.stageStartedAt=now();run.stage=stage;run.sourceId=run.current||'';recount(run);}}
 function busy(s){return s.runs.some(r=>!terminal.has(r.status));}
 function assertSlot(s,ownId,allowSourceWait=false){if(workers.size||s.runs.some(r=>r.id!==ownId&&!terminal.has(r.status)&&!(allowSourceWait&&workbenchWaitingForSource(r))))throw fail('已有任务正在执行，请先核对对应批次。','WORKBENCH_BUSY');}
 function recordCollection(run,id,origin){
  const origins=batchCollectionOrigins(run);
  run.collectionOrigins={...origins,[id]:origins[id]||origin};
  run.hasBatchReceipts=true;
  run.progress={...run.progress,collection:collectionCounts(run.collectionOrigins)};
 }
 function collectionSlot(run,pid,slot){
  run.items||={};
  run.items[pid]={...run.items[pid],id:pid,collectionSlot:slot};
 }
 function restoreCollectionGoal(run,s){
  if(!isCollection(run)||run.collectionGoal)return;
  run.collectionGoal=true;
  for(const pid of run.productIds||[]){
   const p=rowAt(s,pid),saved=run.items?.[pid],origin=batchCollectionOrigins(run)[pid];
   const ours=(p.pending?.runId||p.issue?.runId)===run.id;
   if(!saved)rememberItem(run,p);
   if((ours&&['collect','claim'].includes(p.pending?.kind))||saved?.collectionPending)collectionSlot(run,pid,'unknown');
   else if(origin==='existing')collectionSlot(run,pid,'existing');
   else if(saved?.erpId&&saved.collectionCheck==='tiktok_pending'&&(['new','claimed'].includes(origin)||saved.collectionPresence==='appeared'))collectionSlot(run,pid,'success');
  }
 }
 function finishCollection(run){
  const quota=collectionQuota(run);
  if(!quota)return false;
  if(['stopped','stopping'].includes(run.status)){run.status='stopped';return true;}
  const progress=quota.success+' / '+quota.target+' 件';
  if(run.collectionClosed||quota.allocating&&Object.values(run.items||{}).some(item=>item.awaitingAllocation&&(item.submissionVerified||item.clickReadback))||
     quota.unknown&&Object.values(run.items||{}).some(item=>item.awaitingSubmissionResponse)){
   run.collectionClosed=true;
   run.collectionHold=false;
   run.status=quota.shortfall?'incomplete':'finished';
   run.note='已结束，已确认入箱 '+progress+'。'+(quota.allocating?quota.allocating+' 件由后台继续核验。':'')+
    (quota.unknown?quota.unknown+' 件提交结果未确认，保留名额。':'');
  }else if(quota.unknown||quota.claim||quota.active||quota.allocating){
   run.status='blocked';
   run.collectionHold=true;
   const other=quota.unknown+quota.claim+quota.active;
   run.note='已确认入箱 '+progress+'。'+(quota.allocating?quota.allocating+' 件等待妙手分配。':'')+(other?'还有 '+other+' 件待核验或认领。':'');
  }else if(run.remaining||quota.available&&!run.selectionExhausted&&!run.collectionFixed){
   run.status='interrupted';
   run.note='已确认入箱 '+progress+'，可继续处理本批。';
  }else{
   run.status=quota.shortfall?'incomplete':'finished';
   run.note=quota.shortfall?'货源已处理完，已确认入箱 '+progress+'。':
    run.workflow==='collect_edit'&&run.issues?'采集已达标，部分改品结果待复核。':'采集已达标。';
  }
  return true;
 }
 function sourceTitle(...values){
  return values.map(value=>cleanText(value,400)).find(name=>name&&!/^(?:[-+−]?\s*\d[\d.,]*\s*%|(?:MXN|CNY|USD|[$¥€])?\s*\d[\d.,]*|(?:descuento|oferta|sale))$/i.test(name))||'';
 }
 function rememberItem(run,p,fresh=false){
  const origin=batchCollectionOrigins(run)[p.id]||'';
  run.items||={};run.items[p.id]={id:p.id,sid:p.sid,title:sourceTitle(p.title,p.sourceTitle),collectionSlot:run.items[p.id]?.collectionSlot||'',...(fresh?{status:'candidate',stage:'待处理',outcome:'pending'}:{erpId:p.erpId||'',status:p.status,stage:p.stage,error:p.error||'',updatedAt:p.updatedAt,collectionOrigin:origin,collectionCheck:p.collectionCheck||'',collectionPresence:p.collectionPresence||'',collectionMethod:p.collectionMethod||'',collectionCheckedAt:p.collectionCheckedAt||0,collectionRecordAt:p.collectionRecordAt||'',collectionPending:['collect','claim'].includes(p.pending?.kind),collectionStartedAt:p.pending?.startedAt||0,...(p.pending?.readbackExhausted?{collectionReadbackExhausted:true}:{}),collectionQueryCount:p.collectionQueryCount||0,retryable:p.issue?.runId===run.id&&p.issue.retryable===true,outcome:run.results?.[p.id]||'pending'})};
  if(!fresh&&p.collectionReceiptSourceId)run.items[p.id].collectionReceiptSourceId=p.collectionReceiptSourceId;
  if(!fresh&&p.pending?.awaitingSubmissionNotice)run.items[p.id].awaitingSubmissionNotice=true;
  if(!fresh&&p.pending?.responseRequired&&p.pending.awaitingSubmissionNotice)run.items[p.id].awaitingSubmissionResponse=true;
  if(!fresh&&p.pending?.allocation){
   run.items[p.id].awaitingAllocation=true;
   if(p.pending.submissionId)run.items[p.id].submissionVerified=true;
   if(p.pending.allocation.confirmedClickAt!==undefined)run.items[p.id].clickReadback=true;
  }
  if(p.publicationReceipt?.runId===run.id)run.items[p.id].publicationReceipt=clone(p.publicationReceipt);
 }
 function recordOutcome(s,run,p,outcome,message){
  if(!run.done.includes(p.id))run.done.push(p.id);
  run.results={...run.results,[p.id]:outcome};if(outcome==='success')p.issue=null;
  rememberItem(run,p);event(s,run,p.id,p.stage||'核对完成',message);
 }
 async function protectedTabs(){
  if(store.readProtectedTabs)return new Set(await store.readProtectedTabs());
  const s=await store.read();
  return new Set([...s.products.map(row=>row.pending?.tabId),...s.runs.map(run=>run.waiting?.tabId)].filter(Number.isInteger));
 }
 async function executor(checkpoint=async()=>{},runtime,onProgress=async()=>{},options={}){
  const s=runtime?null:await readMeta(),stored=runtime||s.runtime||{};
  const context=Number.isInteger(stored.windowId)&&!options.collectionTabs
   ?{accountId:stored.accountId,...(runtime?{windowId:stored.windowId}:{}),tabs:{},documents:{}}
   :stored;
  return createExecutor({checkpoint,context,onProgress,protectedTabs,...options,onAttention:async message=>{if(typeof message==='string')onChange({attention:message})}});
 }
 async function tabEvent(rid,{kind,action,tabId,sourceId},workerId){
  const role={listing:'希音选款',shein:'希音商品',erp:'妙手 TK 采集箱',common:'妙手认领页'}[kind];
  const verb={create:'新建',reuse:'复用',close:'回收',navigate:'切换'}[action];
  if(role&&verb)await update(rid,null,s=>{const run=runAt(s,rid);if(run.workerId===workerId)event(s,run,'','后台标签',verb+'星轨后台标签 '+tabId+' · '+role+(sourceId?' · 货源 '+sourceId:''));});
 }
 async function connection(exec,{light=false}={}){
  // An in-flight identity read can belong to another window or predate a sign-in change.
  // Cache only the shop list, after this request has identified its own account.
  let c=await exec.context({includeShops:!light});
  if(c?.erp?.connected&&c.erp.accountId){
   if(light&&shopViews.has(c.erp.accountId))return {...c,erp:{...c.erp,shops:clone(shopViews.get(c.erp.accountId))}};
   if(light)c=await exec.context();
   if(c?.erp?.connected&&c.erp.accountId)shopViews.set(c.erp.accountId,clone(c.erp.shops||[]));
  }
  return c||{erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:'尚未连接妙手。'};
 }
 function account(c){if(!c?.erp?.connected||!cleanText(c.erp.accountId))throw fail(c?.message||'请先在浏览器登录妙手，再刷新连接。','WORKBENCH_ACCOUNT');return String(c.erp.accountId)}
 function shop(c,value){const selected=resolveWorkbenchShop((c.erp.shops||[]).filter(x=>x.site==='MX'),value);if(!selected)throw fail('所选店铺无法唯一匹配当前妙手账号的墨西哥授权店铺。','WORKBENCH_SHOP');return selected;}
 function checkEditShop(row,shopId){
  if(row.shopId&&String(row.shopId)!==String(shopId))throw fail('货源 '+row.sid+' 已绑定其他店铺，请核对采集箱与改品店铺。','WORKBENCH_SHOP');
 }
 async function assertAccount(exec,expected){const c=await connection(exec);if(account(c)!==expected)throw fail('妙手账号已切换，任务已停止。','WORKBENCH_SCOPE');return c;}
 function accountRuntime(value,accountId){return String(value?.accountId||'')===accountId?clone(value):{accountId,tabs:{},documents:{}};}
 async function progress(rid,values,workerId,fence){
  const apply=(s,run)=>{
   if(run.workerId!==workerId)throw staleReceipt();
   const stage=values.label||run.stage;
   for(const message of values.selectionEvents||[])event(s,run,'','选款记录',message);
   for(const message of values.collectionEvents||[])event(s,run,fence?.itemId||'','采集准备诊断','货源 '+values.sourceId+' · '+message);
   if(values.selectionCheckpoint)run.selectionCheckpoint=clone(values.selectionCheckpoint);
   run.progress={...run.progress,...(values.discovery?{discovery:clone(values.discovery)}:{})};
   run.attention=cleanText(values.attention||'',500);
   if(values.sourceId)run.current=String(values.sourceId);
   if(run.stage!==stage)run.stageStartedAt=now();
   run.stage=stage;run.stageKey=values.stage||run.stageKey;run.sourceId=run.current||'';run.updatedAt=now();
  };
  if(fence)await settleItem(fence,apply);
  else await update(rid,null,s=>apply(s,runAt(s,rid)));
 }
 async function collectionCaptcha(rid,waiting,exec,fence,workerId){
  const apply=(s,run)=>{
   if(run.workerId!==workerId)throw staleReceipt();
   if(waiting){
    run.waiting={...clone(waiting),id:id(),productId:fence?.itemId||'',automatic:true};
    run.runtime=clone(exec.runtime);
    s.runtime=clone(run.runtime);
    event(s,run,fence?.itemId,'SUSPENDED_CAPTCHA','请在原页面完成登录或安全验证，任务将自动核对并继续。');
   }else if(run.waiting?.automatic)run.waiting=null;
  };
  if(fence)await settleItem(fence,apply);
  else await update(rid,null,s=>apply(s,runAt(s,rid)));
  if(waiting)onChange({type:'SUSPENDED_CAPTCHA'});
 }
 async function waitForVerification(rid,pid,error,exec,fence,workerId){
  if(!error.waiting?.tabId)throw error;
  const apply=(s,run,row)=>{if(['stopping','stopped'].includes(run.status)){run.status='stopped';run.waiting=null;return;}run.status='waiting_verification';run.waiting={...clone(error.waiting),id:id(),productId:pid||'',accountId:run.accountId,phase:run.stage,startedAt:now()};run.note='请完成页面验证，再核对并继续。';run.runtime=clone(exec.runtime||run.runtime);run.updatedAt=now();if(row){row.issue=classifyWorkbenchIssue(error,row,row.stage,rid);row.status='needs_review';row.error=safeError(error);row.updatedAt=now();rememberItem(run,row);}event(s,run,pid,'等待人工验证',run.note);};
  if(fence)await settleItem(fence,apply);
  else await update(rid,null,s=>{const run=runAt(s,rid);if(run.workerId!==workerId)throw staleReceipt();apply(s,run,null);});
 }
 async function runtime(exec,rid,workerId){if(exec.runtime)await update(rid,null,s=>{const run=runAt(s,rid);if(run.workerId!==workerId)throw staleReceipt();s.runtime=clone(exec.runtime);run.runtime=clone(exec.runtime);})}
 async function checkpoint(rid,workerId){const r=store.readRunStatus?await store.readRunStatus(rid):await readRun(rid);if(!r)throw fail('任务记录不存在。');if(workerId&&r.workerId!==workerId)throw staleReceipt();if(['paused','pausing'].includes(r.status))throw interruption('paused','任务已暂停。');if(r.status==='waiting_verification')throw interruption('waiting_verification','请先完成人工验证。');if(['stopped','stopping'].includes(r.status))throw interruption('stopped','任务已停止。');}
 async function mark(rid,pid,values,confirmedOrigin,{beginPublish=false,beforeSubmit=false,operationId,fence}={}){
  const apply=s=>{
   const r=runAt(s,rid),p=rowAt(s,pid);
   if(beginPublish||beforeSubmit){
    if(r.status!=='running'||p.accountId!==r.accountId||p.removed||p.status!=='saved_verified'||!p.verified||
       (p.publishBasis||'')!==(r.publishBasis?.[pid]||'')||
       (beginPublish?Boolean(p.pending||p.publishPreparation):p.pending?.runId!==rid||p.pending.id!==operationId||!['publish','save','prepareShop'].includes(p.pending?.kind)))
     throw fail('商品已上架或原上架资格已变化，请核对当前记录。','WORKBENCH_SCOPE');
   }
   if(values.pending&&typeof values.pending==='object'){
    values={...values,pending:{...values.pending,id:values.pending.id||p.pending?.id||id(),startedAt:values.pending.startedAt||now(),runId:rid}};
    if(r.collectionGoal&&['collect','claim'].includes(values.pending.kind)){
     const previous=r.items?.[pid]?.collectionSlot;
     if(!['active','claim'].includes(previous)&&!collectionQuota(r).available)throw interruption('interrupted','采集名额已占满，请先核验原商品。');
     collectionSlot(r,pid,'active');
    }
   }
   if(values.publishPreparation)values={...values,publishPreparation:{...values.publishPreparation,runId:rid,actionId:values.pending.id,accountId:p.accountId}};
   assertDistinctCollectionReceipt(s,p,values);
   if(values.collectionTrace){
    const trace=values.collectionTrace;
    const current=trace.sourceId?{sourceId:trace.sourceId,actionId:values.pending?.id,requestReceipt:null}:p.collectionTrace;
    if(current){
     if(trace.navigation&&!current.navigation){
      const {from,to,observer,stack}=trace.navigation;
      event(s,r,p.id,'采集页跳转',from+' → '+to+' · '+observer+(stack?.length?' · 观测堆栈 '+stack.join(' → '):' · 发起堆栈不可见'));
     }
     if(trace.dispatchAt!==undefined&&current.dispatchAt===undefined)
       event(s,r,p.id,'采集跳转诊断','发起按钮调用时间 '+new Date(trace.dispatchAt).toISOString());
     if(trace.clickedAt!==undefined&&current.clickedAt===undefined){
       if(trace.submittedAt===undefined)event(s,r,p.id,'妙手接单状态','按钮已触发，等待妙手提交响应。');
       event(s,r,p.id,'采集跳转诊断','页面记录的点击时间 '+new Date(trace.clickedAt).toISOString());
       if(values.collectionClick==='collect'&&p.pending?.kind==='collect'&&p.pending.responseRequired&&p.pending.autoAllocate&&
          (p.collectionAbsentBefore||p.pending.listingChecked)&&p.pending.sid===String(p.sid)&&p.pending.accountId===p.accountId&&Number.isFinite(trace.clickedAt)){
        p.pending.clickedAt=trace.clickedAt;
        p.pending.allocation={sourceId:String(p.sid),confirmedClickAt:trace.clickedAt,nextCheckAt:now()};
       }
     }
     if(trace.submittedAt!==undefined&&current.submittedAt===undefined&&p.pending?.kind==='collect'){
       delete p.pending.awaitingSubmissionNotice;
       if(trace.submissionId){
        p.pending.submissionId=trace.submissionId;
        p.pending.submittedAt=trace.submittedAt;
        p.pending.allocation={sourceId:String(p.sid),nextCheckAt:trace.submittedAt+60000};
       }
       event(s,r,p.id,'妙手接单状态','已收到本次提交成功响应，开始核验入箱。');
     }
     if(trace.navigationDiagnostics&&!current.navigationDiagnostics){
       for(const message of describeCollectionNavigation(trace.navigationDiagnostics))event(s,r,p.id,'采集跳转诊断',message);
     }
     if(trace.pluginStatus&&trace.pluginStatus!==current.pluginStatus)
      event(s,r,p.id,'采集插件状态',{loading:'插件显示处理中，未收到接单回执。',submissionLoading:'已收到本次提交提示，妙手仍在加载，继续等待。',collectionSucceeded:'插件提示采集成功，待核验妙手入箱。',collectionDuplicate:'插件提示已有采集，待核验妙手记录。',collectionFailed:'插件提示采集失败，待核对本次失败记录。',collectionQuiet:'加载已结束，待核验妙手记录。'}[trace.pluginStatus]||trace.pluginStatus);
     if(trace.readback&&trace.readback!==current.readback)
      event(s,r,p.id,'入箱结果',trace.readback==='tiktok_pending'?
       (values.collectionReceiptSourceId?'已核对关联货源 '+values.collectionReceiptSourceId+' 进入 TikTok 采集箱。':'已核对原货源进入 TikTok 采集箱。'):
       '已核对原货源进入公用采集箱，等待认领。');
     values={...values,collectionTrace:{...current,...trace}};
    }else delete values.collectionTrace;
   }
   if(p.pending&&(values.collectionClick||values.collectionFailureObserved||values.collectionReadbackExhausted)){
    if(values.collectionClick===p.pending.kind){p.pending.clicked=true;p.pending.clickedAt??=now();}
    if(values.collectionFailureObserved&&p.pending.clicked===true)p.pending.failureObserved=true;
    if(values.collectionReadbackExhausted)p.pending.readbackExhausted=true;
    delete values.collectionClick;
    delete values.collectionFailureObserved;
    delete values.collectionReadbackExhausted;
   }
   const stageChanged=values.stage&&values.stage!==p.stage;
   if(stageChanged)p.stageStartedAt=now();
   Object.assign(p,clone(values),{updatedAt:now(),version:(p.version||0)+1});r.current=p.sid;
   if(confirmedOrigin){
    recordCollection(r,pid,confirmedOrigin);
    if(r.collectionGoal)collectionSlot(r,pid,confirmedOrigin==='existing'?'existing':'success');
   }else if(r.collectionGoal&&values.collectionCheck==='common_unclaimed'&&!p.pending)collectionSlot(r,pid,'claim');
   rememberItem(r,p);
   if(stageChanged)event(s,r,p.id,p.stage,p.error||p.stage);
  };
  await settleItem(fence,apply,Boolean(values.collectionReceiptSourceId||values.collected&&values.erpId));
 }
 const markItem=(fence,values,confirmedOrigin,options)=>mark(fence.batchId,fence.itemId,values,confirmedOrigin,{...options,fence});
 async function mutation(fence,kind,fn,expected){
  const {batchId:rid,itemId:pid}=fence;
  await checkpoint(rid,fence.workerId);const operationId=id();await mark(rid,pid,{pending:{id:operationId,kind,startedAt:now(),...(expected?{expected:clone(expected)}:{})},stage:mutationStage[kind]},undefined,{fence,beginPublish:kind==='publish'});
  let accepting=true;
  const callback=(values,confirmedOrigin,options)=>{
   if(!accepting)throw staleReceipt();
   return mark(rid,pid,values,confirmedOrigin,{...options,fence,operationId});
  };
  try{
   const result=await fn(callback);accepting=false;
   await settleItem(fence,(s,run,p)=>{
    if(kind==='collect'&&result?.collectionCheck==='not_in_box'){
     Object.assign(p,{pending:null,status:'needs_review',collectionCheck:'not_in_box',collectionCheckedAt:now(),
      stage:'本轮未入箱',issue:null,error:'',updatedAt:now(),version:(p.version||0)+1});
     if(run.collectionGoal)collectionSlot(run,pid,'');
     recordOutcome(s,run,p,'skip','向妙手查询两次均无对应入箱记录，本轮跳过。');
    }else if(kind==='collect'&&result?.collectionCheck==='failed_current'&&p.pending?.submissionId){
     collectionResult(p,{...result,found:true},s);
     if(run.collectionGoal)collectionSlot(run,pid,'failed');
     recordOutcome(s,run,p,'review',p.error);
    }else if(kind==='collect'&&result?.collectionCheck==='common_allocating'){
     if(p.pending?.kind!=='collect'||p.pending.awaitingSubmissionNotice||
        ![String(p.sid),p.collectionTrace?.redirectReceiptCandidate?.sid].includes(result.allocation.sourceId))
      throw staleReceipt();
     p.pending.allocation=clone(result.allocation);
     const publicReceipt=Boolean(result.allocation.receivedAt);
     Object.assign(p,{collectorConfirmed:true,status:'needs_review',collectionCheck:publicReceipt?'common_allocating':'allocation_pending',stage:publicReceipt?'已采集，等待妙手分配':'已提交，等待入箱',
      issue:null,error:'',updatedAt:now()});
     if(run.collectionGoal)collectionSlot(run,pid,'allocating');
     recordOutcome(s,run,p,'allocating',publicReceipt?'已在妙手公用采集箱核实，后台继续核验 TikTok 入箱。':'尚未确认 TikTok 入箱，保留名额并继续后台核验。');
    }else if(p.pending){
     p.pending.received=true;p.pending.result=clone(result??null);
    }
   });
   return result;
  }
  catch(error){
   accepting=false;
   if(error.code==='WORKBENCH_STALE')throw error;
   if(kind==='collect'&&error.code==='WORKBENCH_ALREADY_PUBLISHED'&&error.requestNotSent&&!error.outcomeUnknown){
    await settleItem(fence,(s,run,row)=>{
     if(row.status==='published'&&run.results?.[pid]==='skip')return;
     if(row.pending?.id!==operationId||row.pending.runId!==rid||row.pending.kind!=='collect'||row.pending.clicked)
      throw fail('采集操作已变化，请先核对原结果。','WORKBENCH_STALE');
     if(run.collectionGoal&&run.items?.[pid]?.collectionSlot==='active')collectionSlot(run,pid,'');
     Object.assign(row,{pending:null,status:'published',collectionCheck:'tiktok_published',collectionCheckedAt:now(),stage:'已有发布记录',error:'',issue:null,updatedAt:now(),version:(row.version||0)+1});
     recordOutcome(s,run,row,'skip',safeError(error));
    });
    return {alreadyPublished:true};
   }
   if(!error.requestNotSent)error.outcomeUnknown=true;
   await settleItem(fence,(_s,_run,p)=>{
    if(!p.pending)return;
    if(error.requestNotSent&&!error.outcomeUnknown&&!p.publishPreparation)p.pending=null;
    else{p.pending.unknown=true;p.status=kind==='publish'&&publicationKind(p.pending.kind)?'publish_unknown':'needs_review';}
   });
   throw error;
  }
 }
 async function paid(rid,pid,kind,fn,fence){
  let token;
  const beforeSend=async metadata=>{
   await checkpoint(rid,fence?.workerId);
   if(token)throw staleReceipt();
   const reserve=(_s,run,row)=>{
    if(run.status!=='running')throw interruption(['pausing','paused'].includes(run.status)?'paused':'stopped','任务已暂停或停止。');
    if(row.pending)throw fail('已有操作待核对，不能发起 AI 请求。','WORKBENCH_AI_UNKNOWN');
    if(run.manualOnly)throw fail('手工保存仅核验已有依据。','WORKBENCH_SOURCE_CHANGED');
    if(run.signature&&metadata.signature!==run.signature)throw fail('AI 服务或模型配置已变化，请重新核对任务。','WORKBENCH_AI_SCOPE');
    if(run.calls.length>=run.settings.maxApiCalls||pid&&run.calls.filter(x=>x.productId===pid).length>=run.settings.maxCallsPerProduct)
     throw fail('已达到本次 AI 调用上限，请核对用量。','WORKBENCH_BUDGET');
    const next={batchId:rid,itemId:pid||'',actionId:id(),version:(row.version||0)+1};
    run.calls.push({...clone(metadata),...next,id:next.actionId,kind,productId:next.itemId,status:'sending',startedAt:now()});
    row.pending={id:next.actionId,runId:rid,kind:'ai',phase:kind,startedAt:now()};
    if(!pid){row.version=next.version;row.receiptFence=next;}
    return next;
   };
   token=fence?await settleItem(fence,reserve):await update(rid,null,s=>reserve(s,runAt(s,rid),runAt(s,rid)));
  };
  try{
   const result=await fn(beforeSend);
   if(!token)throw fail('AI 未登记发送意图，不能应用返回结果。','WORKBENCH_STALE');
   return {result,token};
  }catch(error){
   if(token&&error.code!=='WORKBENCH_STALE')await applyPaid(token,fence,(_s,_r,row,call)=>{
    call.status=error.outcomeUnknown?'unknown':'failed';call.finishedAt=now();
    if(error.receipt)call.receipt=clone(error.receipt);
    if(error.outcomeUnknown)row.pending.unknown=true;
    else row.pending=null;
   });
   throw error;
  }
 }
 async function applyPaid(token,fence,apply){
  const use=(s,run,row)=>{
   const call=run.calls.find(x=>x.id===token.actionId);
   if(!call||call.status!=='sending'||!sameFence(call,token)||!sameFence(row.receiptFence,token)||
      row.version!==token.version||row.pending?.id!==token.actionId||row.pending?.runId!==token.batchId)throw staleReceipt();
   apply(s,run,row,call);
  };
  if(fence)await settleItem(fence,use);
  else await update(token.batchId,null,s=>{const run=runAt(s,token.batchId);use(s,run,run);run.version++;});
 }
 async function finishPaid(token,fence,values,receipt){
  await applyPaid(token,fence,(s,_run,row,call)=>{
   call.status='completed';call.finishedAt=now();call.receipt=clone(receipt||null);
   const {capability,...productValues}=values;
   Object.assign(row,clone(productValues),{pending:null,updatedAt:now()});
   if(!token.itemId&&capability)s.capability=clone(capability);
  });
 }
 function assertDistinctCollectionReceipt(s,p,result){
  if(p.pending?.listingChecked&&result.erpId&&result.collectionCheck==='tiktok_pending'&&
     s.products.some(other=>other.id!==p.id&&other.accountId===p.accountId&&String(other.erpId||'')===String(result.erpId)))
   throw Object.assign(fail('该妙手入箱记录已归属其他商品，保留本次操作待核对。'),{outcomeUnknown:true});
  const actual=result.collectionReceiptSourceId;
  if(!actual)return;
  const expected=p.collectionReceiptSourceId||(p.collectionTrace?.sourceId===String(p.sid)&&p.collectionTrace.redirectReceiptCandidate?.sid);
  if(actual!==expected||actual===p.sid||result.sourceId!==String(p.sid)||!/^\d{1,20}$/.test(String(result.erpId||''))||
     s.products.some(other=>other.id!==p.id&&other.accountId===p.accountId&&
      (String(other.erpId||'')===String(result.erpId)||other.collected&&collectionSourceId(other)===actual))){
   throw Object.assign(fail('关联货源的妙手回执无法唯一归属，保留待核对。'),{outcomeUnknown:true});
  }
 }
 function collectionResult(p,result,s){
  assertDistinctCollectionReceipt(s,p,result);
  p.collectionCheck=result.collectionCheck||'missing';p.collectionCheckedAt=now();p.collectionMethod='readback';let confirmed=false;
  p.collectionQueryCount=(p.collectionQueryCount||0)+1;
   const wasPending=Boolean(p.pending),external=p.pending?.external===true;
  const pendingOwner=p.pending?.runId||p.issue?.runId;
  if(pendingOwner)p.collectionRunId=pendingOwner;
  if(result.found&&result.status==='published'&&p.collectionCheck==='tiktok_published'){
   confirmed=true;
   Object.assign(p,{collected:true,collectionVerified:true,pending:null,status:'published',issue:null,stage:'已核验发布记录',error:'该货源已有发布记录，请核对实际店铺与商品。'});
  }else if((result.collected===true||result.status==='collected')&&p.collectionCheck==='tiktok_pending'){
   confirmed=true;
   Object.assign(p,{collected:true,collectionVerified:true,pending:null,status:'collected',issue:null,stage:'已核验 TikTok 入箱',error:''});
  }else if(p.collectionCheck==='common_allocating'&&p.pending?.autoAllocate&&result.found&&result.allocation){
   p.pending.allocation=clone(result.allocation);
   delete p.pending.awaitingSubmissionNotice;
   Object.assign(p,{collectorConfirmed:true,status:'needs_review',stage:'已采集，等待妙手分配',issue:null,error:''});
  }else if(result.found&&['common_unclaimed','common_claimed'].includes(p.collectionCheck)&&p.pending?.kind==='collect'&&!p.claimIntent){
   p.collectorConfirmed=true;p.pending=null;p.status='needs_review';p.stage='认领待核验';p.error=p.collectionCheck==='common_unclaimed'?'已采集到公用箱，待认领到 TikTok。':'公用箱已有认领记录，尚未认领到 TikTok。';
   p.issue=classifyWorkbenchIssue(fail(p.error),p,p.stage,pendingOwner);
  }else if(p.collectionCheck==='failed_current'&&p.pending?.kind==='collect'){
   p.pending=null;p.collectIntent=false;p.collectorConfirmed=false;p.status='needs_review';p.stage='采集明确失败';
   p.collectionFailureKey=result.failureKey||'';
   p.error=cleanText(result.reason||'妙手已确认本次采集失败。',240);
   p.issue=classifyWorkbenchIssue(fail(p.error),p,p.stage,pendingOwner);
  }else if(p.collectionCheck==='common_claimed_tiktok'){
   p.error='公用箱已认领到 TikTok，待发布列表尚未出现。';
  }else if(p.collectionCheck==='common_failed'){
   p.error='公用箱有该货源的失败记录，尚未确认是否属于本次操作。'+(result.reason?' '+cleanText(result.reason,240):'');
  }else if(p.collectionCheck==='query_error'){
   p.error='入箱查询未完成：'+cleanText(result.reason,240);
  }else{
   const clicked=p.pending?.kind==='collect'&&p.pending.clicked===true&&p.collectionTrace?.submittedAt===undefined&&!p.collectionTrace?.requestReceipt;
   if(p.pending)p.stage='结果待核对';
   p.error=result.found?'已找到采集记录，尚未在 TikTok 未发布列表核实。':(clicked?'按钮已触发，未收到接单回执。':'')+'尚未在当前账号确认原货源入箱。';
  }
  if(confirmed&&p.collectionCheck==='tiktok_pending'){
   p.collectionPresence||=external||!wasPending&&!p.collectIntent&&!p.claimIntent?'existing':p.collectionAbsentBefore&&p.collectIntent?'appeared':'unknown';
   p.collectionOrigin||=result.collectionOrigin||'verified';
   if(result.erpId)p.erpId=String(result.erpId);
   if(result.collectionReceiptSourceId)p.collectionReceiptSourceId=result.collectionReceiptSourceId;
   if(result.collectionRecordAt)p.collectionRecordAt=result.collectionRecordAt;
  }
  p.updatedAt=now();p.version=(p.version||0)+1;
  return confirmed;
 }
 function erpTarget(p){return {sourceId:collectionSourceId(p),expectedAccountId:p.accountId,...(p.erpId?{expectedItemId:p.erpId}:{}),...(p.editShopId?{expectedShopId:p.editShopId}:{})};}
 function manualSaveReason(p){
  if(p.pending||p.publishPreparation)return '请先核对上次操作回执。';
  if(['submitted','published','publish_unknown','publishing','publish_failed'].includes(p.status)||p.removed)return '当前商品状态不支持手工保存。';
  if(!p.collected&&!p.collectionVerified&&!p.verified&&!['collected','saved_verified'].includes(p.status))return '请先核验商品已进入 TikTok 采集箱。';
  return '';
 }
 function publishPreparation(row,runs=[]){
  if(row.publishPreparation)return row.publishPreparation;
  const pending=row.pending;
  if(!pending||!['prepareShop','save'].includes(pending.kind))return null;
  const ownerId=pending.runId||row.issue?.runId;
  const run=runs.find(item=>item.id===ownerId&&item.workflow==='publish'&&item.accountId===row.accountId&&item.productIds.includes(row.id));
  if(!run?.shopId||pending.shop!==run.shop)return null;
  return {runId:run.id,actionId:pending.id,accountId:row.accountId,shop:run.shop,shopId:run.shopId,
   phase:pending.kind==='save'?'save':'prepare',expected:pending.expected||row.verified};
 }
 function requirePreparation(row,preparation){
  if(!preparation||preparation.accountId!==row.accountId||!preparation.shopId||
     row.pending&&(preparation.actionId!==row.pending.id||row.pending.runId&&row.pending.runId!==preparation.runId||
       row.pending.sid&&row.pending.sid!==row.sid||!['prepareShop','save'].includes(row.pending.kind)))
   throw fail('发布准备记录无法与原账号、店铺或操作对应，请先核对。','WORKBENCH_SCOPE');
  return preparation;
 }
 function canReverifyPublish(row){
  if(row.removed||row.pending||!row.verified||row.status==='published')return false;
  const preparation=row.publishPreparation;
  return preparation?preparation.phase==='prepare'&&Boolean(preparation.acknowledgedAt):row.status==='publish_failed';
 }
 function checkedPublicationValues(row,run,status){
  if(row.status==='published'&&status!=='published'||row.status==='publish_failed'&&status==='publish_unknown')return {};
  const receipt={status,runId:run?.id||row.publicationReceipt?.runId||row.pending?.runId||'',actionId:row.pending?.id||row.publicationReceipt?.actionId||id(),
   shopId:row.finalShopId||run?.shopId||'',shop:row.finalShop||run?.shop||'',checkedAt:now()};
  const stage={published:'上架成功',publish_failed:'上架失败',submitted:'等待上架结果',publish_unknown:'等待上架结果'}[status];
  return {status,publicationReceipt:receipt,stage,pending:status==='publish_unknown'?(row.pending||{id:receipt.actionId,runId:receipt.runId,kind:'publication',startedAt:now(),unknown:true}):null,
   error:status==='publish_unknown'?'尚未确认上架结果，请稍后查询。':'',issue:null,updatedAt:now(),version:(row.version||0)+1};
 }
 function readyAfterReverification(result,shopId){
  return {status:'saved_verified',publishBasis:id(),verifiedShopId:shopId,verified:result,title:result.title,
   publishPreparation:null,pending:null,issue:null,error:'',verificationDifferences:[],saveActual:null,stage:'发布店铺保存核验通过'};
 }
 async function verifyPublicationPreparation(exec,row,preparation){
  const {expected,shopId}=requirePreparation(row,preparation);
  if(typeof expected?.title!=='string'||typeof expected.description!=='string'||!Array.isArray(expected.images)||!Array.isArray(expected.sku))
   throw fail('缺少发布店铺的四项保存预期，请从原记录核对。');
  const actual=await exec.erp('verifySaved',{...erpTarget(row),shop:String(shopId),expectedShopId:String(shopId),expected});
  const differences=verificationDifferences(actual,expected);
  if(differences.length)throw Object.assign(fail('发布店铺保存回读不一致，请查看差异。'),{verificationDifferences:differences,saveActual:actual});
  return actual;
 }
 async function reconcile(exec,fence,p){
  const rid=fence.batchId;
  if(p.publishPreparation||p.pending&&['prepareShop','save'].includes(p.pending.kind)){
   const preparation=publishPreparation(p,[await readRun(rid)]);
   if(preparation){
    if(preparation.runId!==rid)throw fail('请从发布准备所属任务核对。','WORKBENCH_STALE');
    if(preparation.phase!=='save')throw fail('请先登记原发布准备核对，再从商品详情重整。','WORKBENCH_WRITE_UNKNOWN');
    const verified=await verifyPublicationPreparation(exec,p,preparation);
    await markItem(fence,readyAfterReverification(verified,preparation.shopId));
    return true;
   }
  }
  if(!p.pending)return false;
  const kind=p.pending.kind;
  if(kind==='ai')throw fail('上次 AI 请求结果待核对，请先查看服务商记录并登记核对。','WORKBENCH_AI_UNKNOWN');
  if(['save','fill'].includes(kind)&&p.saveExpected){const result=await exec.erp('verifySaved',{...erpTarget(p),shop:p.temporaryShop,expected:p.saveExpected});const differences=verificationDifferences(result,p.saveExpected);if(differences.length)throw Object.assign(fail('重新打开的商品内容仍不一致，请先检查妙手保存结果。'),{verificationDifferences:differences,saveActual:result});await markItem(fence,{pending:null,status:'saved_verified',publishBasis:id(),verified:result,verifiedShopId:p.editShopId,saveExpected:null,saveActual:null,verificationDifferences:[],manualDraft:null,manualBasis:null,issue:null,title:result.title,stage:'保存核验通过',error:''});return true;}
  if(publicationKind(kind)){const run=await readRun(rid),result=await exec.publication({...p,finalShopId:p.finalShopId||run.shopId,finalShop:p.finalShop||run.shop});await markItem(fence,checkedPublicationValues(p,run,normalizePublication(result)));return true;}
  if(['collect','claim'].includes(kind)&&exec.verifyCollection){
   if(p.pending.allocation)throw fail('该商品由后台继续核验入箱。','WORKBENCH_COLLECTION_UNKNOWN');
   if(p.pending.awaitingSubmissionNotice)throw fail(p.pending.responseRequired?'尚未收到本次提交成功响应。':'上次采集尚未确认提交完成，插件处理完后请手动核验入箱。','WORKBENCH_COLLECTION_UNKNOWN');
   const result=await exec.verifyCollection(p);
   const {published,collected,workflow,claim}=await settleItem(fence,s=>{
    const run=runAt(s,rid),row=rowAt(s,p.id),confirmed=collectionResult(row,result,s);
    const collected=confirmed&&row.collectionCheck==='tiktok_pending',claim=!row.pending&&row.collectorConfirmed&&!row.claimIntent&&!confirmed;
    if(collected)recordCollection(run,p.id,'verified');
    if(run.collectionGoal)collectionSlot(run,p.id,collected?(row.collectionPresence==='existing'?'existing':'success'):confirmed?'':claim?'claim':row.pending?'unknown':'failed');
    return {published:confirmed&&row.status==='published',collected,workflow:run.workflow,claim};
   },Boolean(result.collectionReceiptSourceId||result.erpId));
   if(published||collected&&workflow==='collect')return true;
   if(collected||claim)return false;
   throw fail('上次采集或认领尚未确认，请先核验入箱。','WORKBENCH_COLLECTION_UNKNOWN');
  }
  throw fail('上次网页修改结果待核对，请检查妙手后登记核对。','WORKBENCH_WRITE_UNKNOWN');
 }
 function normalizePublication(result){const status=typeof result==='string'?result:result?.status;return ['published','submitted','publish_failed','publish_unknown'].includes(status)?status:'publish_unknown';}
 function shortcutScope(row){
  return {accountId:row.accountId,erpId:String(row.erpId||row.id),site:row.site||'',shopId:String(row.shopId||'')};
 }
 async function shortcutChoicesFor(payload,windowId){
  const item=payload.nativeItem;
  if(!item?.id||!item.sid)throw fail('请选择一件 TikTok 待发布商品。');
  const exec=await executor(undefined,Number.isInteger(windowId)&&windowId>=0?{windowId}:undefined),live=await connection(exec);
  const accountId=account(live);
  if(item.accountId!==accountId||!exec.resolveNativeItems)throw fail('所选采集箱商品的账号无法核对。','WORKBENCH_SCOPE');
  try{
   const [row]=await exec.resolveNativeItems([item],accountId);
   const snapshot=await store.read(),existing=nativeHistory(snapshot,accountId,String(row.erpId||row.id),String(row.sid));
   if(existing)checkSelection(existing.collectionCheck==='not_in_box'?{...existing,collected:true}:existing,accountId,'edit');
   return {choices:await loadShortcuts(shortcutScope(row))};
  }finally{await exec.releaseTabs?.();}
 }
 async function promotionInput(exec,run,row,rules){
  if(!run.shortcutRefs)return null;
  const scope=run.shortcutScope;
  if(fingerprint(shortcutScope(row))!==fingerprint(scope)||!exec.verifyShortcutContent)
   throw fail('快捷结果的商品或店铺已变化，请重新选择。','WORKBENCH_SHORTCUT_REVIEW');
  const selected=resolveShortcutRefs(run.shortcutRefs,await loadShortcuts(scope),rules);
  await exec.verifyShortcutContent(scope,selected);
  return selected;
 }
 async function edit(exec,model,r,product,res,fence){
  const settings=r.settings;
  let p=await readProduct(product.id);
  await checkpoint(r.id);
  if(r.manualOnly&&(!p.manualDraft||manualSaveReason(p)))throw fail('手工草稿或商品状态已变化，请重新核对。','WORKBENCH_SOURCE_CHANGED');
  checkEditShop(p,r.editShopId);
  const promotion=await promotionInput(exec,r,p,res.rules);
  if(promotion&&p.manualDraft)throw fail('请先处理手工草稿，再复用快捷结果。','WORKBENCH_SHORTCUT_REVIEW');
  await markItem(fence,{status:'processing',stage:'核对货源和当前 SKU',editShopId:r.editShopId,error:''});
  const supplier=cleanEditSupplier(await exec.editSource(p));
  if(supplier.sourceId!==collectionSourceId(p)||!supplier.title)throw fail('缺少可独立核对的货源规格。','WORKBENCH_MODEL_REVIEW');
  const target={...erpTarget(p),shop:r.editShopId,expectedShopId:r.editShopId};
  await mutation(fence,'prepareShop',()=>exec.erp('prepareShop',target));
  await markItem(fence,{temporaryShop:settings.temporaryShop,collected:true,pending:null});
  const live=await exec.erp('source',target);
  const {sku,urls,detailImages=[]}=live;
  if(!Array.isArray(sku)||!sku.length||sku.some(value=>!cleanText(value)))throw fail('妙手当前商品缺少可核对的 SKU。','WORKBENCH_MODEL_REVIEW');
  if(!Array.isArray(urls)||!urls.length||urls.some(url=>!safeProductImage(url)))throw fail('妙手当前商品缺少可用的来源产品图。','WORKBENCH_REVIEW');
  const evidence=editModelEvidence(supplier,sku,settings);
  await markItem(fence,{editModelEvidence:evidence,sourceTitle:supplier.title,sourceImages:urls,appliedSku:sku,
   source:{text:[supplier.title,supplier.description,supplier.features,...supplier.specifications].filter(Boolean).join('\n'),urls,sku}});
  if(!evidence.latest.length)throw fail('货源规格与妙手 SKU 未能共同核实最新机型。','WORKBENCH_MODEL_REVIEW');
  p=await readProduct(p.id);
  const prior=p.manualBasis||p.verified;
  const shown={title:cleanText(live.title,22000),description:cleanText(live.description,22000)};
  const sameSaved=prior&&shown.title===prior.title&&shown.description.replace(/\s+/g,' ')===prior.description.replace(/\s+/g,' ')&&fingerprint(sku)===fingerprint(prior.sku);
  const original=sameSaved&&p.editOriginal?p.editOriginal:sameSaved?{title:supplier.title,description:supplier.description}:shown;
  if(promotion?.title&&shown.title!==promotion.title)throw fail('改品店铺的商品标题与快捷回执不一致。','WORKBENCH_SHORTCUT_REVIEW');
  if(p.manualDraft&&p.shortcutImageUrls?.length&&(!sameSaved||fingerprint(detailImages)!==fingerprint(prior.images)||String(p.verifiedShopId||p.editShopId)!==r.editShopId))
   throw fail('当前快捷图、SKU 或店铺与原保存依据不一致。','WORKBENCH_SHORTCUT_REVIEW');
  const appendUrls=promotion?shortcutImages(urls,promotion.images):sameSaved&&p.shortcutImageUrls?.length?shortcutImages(urls,p.shortcutImageUrls.map(url=>({url}))):[];
  const evidenceKey=fingerprint({supplier,sku,urls,appendUrls,shopId:r.editShopId});
  if(p.manualDraft&&(p.manualEvidenceKey&&p.manualEvidenceKey!==evidenceKey||prior&&!sameSaved))
   throw fail('手工草稿的货源、商品内容、图片或 SKU 已变化。','WORKBENCH_SOURCE_CHANGED');
  const baseTitle=promotion?.title||original.title||supplier.title;
  const copyKey=fingerprint({evidenceKey,original,baseTitle,latest:evidence.latest,forbiddenTerms:res.rules.forbidden_terms,titleLimit:res.rules.title_max_characters});
  await markItem(fence,{editOriginal:original});
  let draft=p.manualDraft||(p.editCopyKey===copyKey?p.draft:null);
  let copyStatus=p.manualDraft?'manual':draft?'reused':'local';
  if(!draft){
   const titleReady=(()=>{try{validateEditCopy({title:baseTitle,description:'.'},evidence,settings,res.rules);return true;}catch{return false;}})();
   const blank=!original.description;
   if(blank)emptyEditDescription(supplier,evidence.latest.slice(0,1));
   if(blank&&titleReady)draft={title:baseTitle,description:emptyEditDescription(supplier,editTitleModels(baseTitle,evidence))};
   else{
    const signature=await model.signature();
    await settleItem(fence,(_s,run)=>{
     if(run.signature&&run.signature!==signature)throw fail('AI 服务或模型配置已变化，请重新核对任务。','WORKBENCH_AI_SCOPE');
     run.signature=signature;
    });
    await markItem(fence,{stage:'整理标题并润色西语描述'});
    const task=await paid(r.id,p.id,'copy',before=>model.polish({supplier,originalDescription:original.description,baseTitle,evidence,titleReady},before),fence);
    const {_receipt,reviewReason,...copy}=task.result;
    try{
     if(cleanText(reviewReason))throw fail(cleanText(reviewReason,800),'WORKBENCH_DESCRIPTION_REVIEW');
     const title=titleReady?baseTitle:copy.title;
     draft=validateEditCopy({...copy,title,description:blank?emptyEditDescription(supplier,editTitleModels(title,evidence)):copy.description},evidence,settings,res.rules);
    }catch(error){await finishPaid(task.token,fence,{},_receipt);throw error;}
    await finishPaid(task.token,fence,{draft,editOriginal:original,editEvidenceKey:evidenceKey,editCopyKey:copyKey},_receipt);
    copyStatus='generated';
   }
  }
  draft=validateEditCopy(draft,evidence,settings,res.rules);
  if(promotion){
   const current=resolveShortcutRefs(r.shortcutRefs,await loadShortcuts(r.shortcutScope),res.rules);
   if(fingerprint(current)!==fingerprint(promotion))throw fail('快捷回执已变化，请重新选择。','WORKBENCH_SHORTCUT_REVIEW');
   await exec.verifyShortcutContent({...r.shortcutScope,site:'MX',shopId:r.editShopId},current);
  }
  await checkpoint(r.id);
  await markItem(fence,{draft,editOriginal:original,editEvidenceKey:evidenceKey,editCopyKey:p.manualDraft?'':copyKey,
   reuse:{copy:{status:copyStatus},nextCalls:0},stage:'填写文案和来源产品图'});
  const detailSlots=promotion?promotion.images.filter(item=>item.position==='detail').map(({index,url})=>({index,url})):
   appendUrls.length?detailImages.map((url,index)=>({index,url})):[];
  const expected=await mutation(fence,'fill',()=>exec.erp('fill',{...target,draft,expected:{sku,urls,appendUrls,detailSlots,shortcutTitle:promotion?.title}}));
  if(!expected?.title||!Array.isArray(expected.images)||!Array.isArray(expected.sku)||
     (promotion||appendUrls.length)&&verificationDifferences(expected,{title:draft.title,description:draft.description,images:[...urls,...appendUrls],sku}).length)
   throw fail('填写结果与文案、图片或 SKU 不一致。');
  await markItem(fence,{status:'saving',saveExpected:expected,sourceImages:urls,shortcutImageUrls:appendUrls});
  const verified=await mutation(fence,'save',()=>exec.erp('save',{...target,expected}),expected);
  const differences=verificationDifferences(verified,expected);
  if(differences.length)throw Object.assign(new Error('保存后重新打开的内容不一致，请核对妙手。'),{outcomeUnknown:true,verificationDifferences:differences,saveActual:verified});
  await markItem(fence,{status:'saved_verified',publishBasis:id(),title:verified.title,verified,verifiedShopId:r.editShopId,
   saveExpected:null,saveActual:null,manualDraft:null,manualBasis:null,manualEvidenceKey:null,pending:null,verificationDifferences:[],stage:'保存核验通过',error:''});
 }
 function publishTerminal(run,row){
  return row.status==='published'||run.workflow==='publish'&&!row.pending&&(
   ['submitted','publish_unknown','publish_failed'].includes(row.status)||(row.publishBasis||'')!==(run.publishBasis?.[row.id]||''));
 }
 function settlePublishTerminal(s,run,row){
  const outcome=row.status==='published'&&row.publicationReceipt?.runId===run.id?'success':'skip';
  recordOutcome(s,run,row,outcome,'保留已有发布结果或新核验资格，原批不再提交。');
 }
 async function execute(rid){
  let exec,receiptLost=false,activeFence,lastAllocationPoll=-Infinity;
  const workerId=id();
  const ownedRun=s=>{const run=runAt(s,rid);if(run.workerId!==workerId)throw staleReceipt();return run;};
  async function readBetweenCollections(run,snapshot){
   if(run.workflow!=='collect'||!collectionQuota(run)?.allocating||now()-lastAllocationPoll<15000)return false;
   const checked=await pollAllocations(snapshot||await store.read(),{runId:rid,workerId});
   if(checked)lastAllocationPoll=now();
   return checked;
  }
  try{
   const claimed=await update(rid,null,s=>{
    const run=runAt(s,rid);
    if(run.status==='pausing'||run.status==='stopping'){run.status=run.status==='pausing'?'paused':'stopped';return false;}
    if(run.status!=='queued')return false;
    run.status='running';run.workerId=workerId;run.updatedAt=now();
    if(isCollection(run))delete run.collectionBlock;
    return true;
   });
   if(!claimed)return;
   let s=await store.read(),r=ownedRun(s);
   const redirectHolds=new Set(s.products.filter(p=>p.accountId===r.accountId&&(!automaticListing(r)||unresolvedSource(p)||r.productIds.includes(p.id)))
    .map(p=>p.collectionReceiptSourceId||((p.collectionCheck==='not_in_box'||['collect','claim'].includes(p.pending?.kind))&&p.collectionTrace?.redirectReceiptCandidate?.sid)).filter(Boolean));
   if(r.workflow==='edit'&&!r.productIds?.length)throw fail('仅改品需要先勾选 TikTok 采集箱商品。','WORKBENCH_SELECTION');
   exec=await executor(()=>checkpoint(rid,workerId),accountRuntime(r.runtime||s.runtime,r.accountId),values=>progress(rid,values,workerId,activeFence),{
    collectionTabs:isCollection(r),onTabAction:details=>tabEvent(rid,details,workerId),
    onCaptcha:waiting=>collectionCaptcha(rid,waiting,exec,activeFence,workerId)
   });
   const c=await assertAccount(exec,r.accountId);
   if(r.workflow!=='collect'){
    const selected=shop(c,isPublishWorkflow(r)?(r.shopId||r.shop):(r.editShopId||r.settings.temporaryShop));
    if(isPublishWorkflow(r)&&String(selected.id)!==String(r.shopId))throw fail('确认的实际店铺已变化，请重新核对店铺。','WORKBENCH_SCOPE');
    if(r.editShopId&&String(selected.id)!==r.editShopId)throw fail('改品店铺的实际 ID 已变化，请重新核对。','WORKBENCH_SCOPE');
   }
   const needsEdit=r.workflow==='edit'||r.workflow==='collect_edit';
   const res=needsEdit?await resources():null,model=needsEdit?await createModel({resources:res,settings:r.settings,checkpoint:()=>checkpoint(rid,workerId)}):null;
   await checkpoint(rid,workerId);
   while(true){
   s=await store.read();r=ownedRun(s);
   if(await readBetweenCollections(r,s)){
    await checkpoint(rid,workerId);
    s=await store.read();r=ownedRun(s);
   }
   const quota=collectionQuota(r);
   const canSelect=quota&&quota.available&&!r.remaining&&!r.selectionExhausted&&!r.collectionFixed;
   if(canSelect||!quota&&!r.productIds.length){
    const prior=new Set(r.productIds),automatic=Boolean(quota&&!r.urls?.length);
    const limit=automatic?1:quota?.available??r.quantity;
    const skip=new Set(),known=new Set();
    for(const row of s.products){
     if(row.accountId!==r.accountId)continue;
     if(prior.has(row.id)||(automatic?unresolvedSource(row):
        known.has(row.sid)||row.removed||row.pending||row.publishPreparation||row.collectionCheck==='not_in_box'||complete.has(row.status)))skip.add(row.sid);
     known.add(row.sid);
    }
    if(quota)for(const sid of redirectHolds)skip.add(sid);
    const candidates=distinctSources(r.urls?.length?r.urls.map(url=>({sid:sourceId(url),url})).filter(row=>!skip.has(row.sid)):await exec.discover(r.workflow,limit,skip,r.selectionCheckpoint)).filter(row=>!skip.has(String(row.sid||row.sourceId||sourceId(row.url))));
    await checkpoint(rid,workerId);await change(s=>{
     const run=ownedRun(s);
     const previousCount=run.productIds.length;
     for(const candidate of candidates){
      if(run.productIds.length-previousCount>=limit)break;
      const sid=String(candidate.sid||candidate.sourceId||sourceId(candidate.url));if(!/^\d{1,20}$/.test(sid))continue;
      const same=s.products.filter(x=>x.sid===sid&&x.accountId===r.accountId);
      if(automatic?same.some(unresolvedSource):same.length>1||same.some(x=>x.removed||x.pending||x.publishPreparation||x.collectionCheck==='not_in_box'||complete.has(x.status)))continue;
      let p=automatic?same.find(x=>!x.removed&&!x.collected&&!x.erpId&&!x.manualDraft&&!complete.has(x.status)&&!x.collectionReceiptSourceId):same[0];
      if(!p){p={id:id(),sid,url:candidate.url||sourceUrl(sid),title:'',image:'',template:'',status:'candidate',stage:'待处理',error:'',updatedAt:now(),version:1,accountId:r.accountId,removed:false,pending:null};s.products.push(p);}
      if(automatic&&candidate.listingUrl){
       (run.listingSources??={})[p.id]=candidate.listingUrl;
       p.url=candidate.url;
      }
      p.sourceTitle=sourceTitle(candidate.sourceProof?.title,candidate.sourceTitle,p.sourceTitle,candidate.title);
      if(candidate.sourceProof){p.sourceProof=clone(candidate.sourceProof);p.image=candidate.image||p.image;}
      run.productIds.push(p.id);rememberItem(run,p,true);
     }
     if(quota){
      if(run.selectionCheckpoint)run.selectionCheckpoint={...run.selectionCheckpoint,result:[]};
      if(run.productIds.length===previousCount||automatic&&candidates.length<limit)run.selectionExhausted=true;
     }else delete run.selectionCheckpoint;
     const added=run.productIds.length-previousCount;
     if(added)event(s,run,'','选款','本次读取 '+added+' 件货源，开始核对。');
    });
   }
   r=await readRun(rid);
   if(!r.productIds.length&&!quota){
    await update(rid,null,s=>{const current=ownedRun(s);current.status='finished';current.note='候选不足：目标 '+current.quantity+' 件，实际找到 0 件。';});
    return;
   }
   const done=new Set(r.done);
   for(const pid of (r.retryIds||r.productIds).filter(id=>!done.has(id))){
    await checkpoint(rid,workerId);r=await readRun(rid);
    if(await readBetweenCollections(r)){
     await checkpoint(rid,workerId);
     r=await readRun(rid);
    }
    if(r.done.includes(pid))continue;let p=await readProduct(pid);if(p.accountId!==r.accountId||p.removed)throw fail('商品账号或回收站状态已变化。','WORKBENCH_SCOPE');const live=await assertAccount(exec,r.accountId);if(r.editShopId&&String(shop(live,r.editShopId||r.settings.temporaryShop).id)!==r.editShopId)throw fail('改品店铺的实际 ID 已变化，请重新核对。','WORKBENCH_SCOPE');
    const fence=await beginItem(rid,p,workerId);activeFence=fence;
    try{
     if(isCollection(r)&&!p.pending&&redirectHolds.has(p.sid)){
      await settleItem(fence,(s,run,row)=>{
       row.stage='已跳过';row.error='货源已关联本账号另一条采集记录，跳过重复点击。';
       recordOutcome(s,run,row,'skip',row.error);
      });
      continue;
     }
     if(isPublishWorkflow(r)&&publishTerminal(r,p)){
      await settleItem(fence,s=>settlePublishTerminal(s,runAt(s,rid),rowAt(s,pid)));
      continue;
     }
     if(!(r.workflow==='publish_reverify'&&canReverifyPublish(p))&&await reconcile(exec,fence,p)){
      await settleItem(fence,s=>{
       const row=rowAt(s,pid),run=runAt(s,rid);
       const skip=row.collectionCheck==='tiktok_published'||run.items?.[pid]?.collectionSlot==='existing'||run.workflow==='publish'&&row.status==='saved_verified';
       recordOutcome(s,run,row,skip?'skip':'success','已核对之前的操作结果');
      });
      continue;
     }
     p=await readProduct(pid);r=await readRun(rid);
     if(r.workflow==='publish'){
      const selected=shop(await assertAccount(exec,r.accountId),r.shopId||r.shop);if(String(selected.id)!==String(r.shopId))throw fail('确认的实际店铺已变化，请重新预览上架。','WORKBENCH_SCOPE');
      await mutation(fence,'publish',callback=>exec.publish({...p,approvedShopId:r.shopId},r.shop,(values,options)=>callback(values,undefined,options)));
      p=await readProduct(pid);await markItem(fence,{status:'submitted',finalShop:r.shop,finalShopId:r.shopId,stage:'已提交上架',pending:{id:p.pending?.id||id(),kind:'publication',startedAt:p.pending?.startedAt||now(),received:true},error:''});
      p=await readProduct(pid);
      const result=await exec.publication(p);
      await markItem(fence,checkedPublicationValues(p,r,normalizePublication(result)));
     }else if(r.workflow==='publish_reverify'){
      const selected=shop(live,r.shopId);
      if(String(selected.id)!==r.shopId||!canReverifyPublish(p))throw fail('商品或重整店铺已变化。','WORKBENCH_SCOPE');
      const prior=publishPreparation(p);
      const verified=await exec.preparePublication({...p,approvedShopId:r.shopId},r.shop,values=>markItem(fence,values),{reprepare:Boolean(prior)});
      const current=await readProduct(pid),expected=current.publishPreparation?.expected||p.verified;
      const differences=verificationDifferences(verified,expected);
      if(differences.length)throw Object.assign(fail('发布店铺保存回读不一致，请查看差异。'),{verificationDifferences:differences,saveActual:verified});
      await markItem(fence,readyAfterReverification(verified,r.shopId));
     }else{
      const slot=r.items?.[pid]?.collectionSlot;
      const canPrecheck=isCollection(r)&&!p.collected&&!p.pending&&!p.collectIntent&&!p.claimIntent;
      const listingUrl=automaticListing(r)?r.listingSources?.[pid]||r.selectionCheckpoint?.url:'';
      const preparation=canPrecheck&&slot!=='claim'?await exec.prepareCollection?.(p,{listingUrl}):null;
      const existing=preparation?preparation.box.existing:canPrecheck?await exec.findCollected?.(p):null;
      if(existing){
       await markItem(fence,{...existing,collectionPresence:'existing',collectionMethod:'precheck',collectionCheckedAt:now(),stage:'原已在箱',error:''},'existing');
       if(r.collectionGoal){await settleItem(fence,s=>recordOutcome(s,runAt(s,rid),rowAt(s,pid),'skip','原已在 TK 采集箱，继续补采。'));continue;}
      }else if(isCollection(r)&&p.collected&&!p.pending&&slot!=='success'){
       const receipt=await exec.verifyCollection(p);if(receipt.collectionCheck!=='tiktok_pending'||receipt.collected!==true&&receipt.status!=='collected')throw fail('当前账号的 TikTok 采集箱未找到这件商品，请核验入箱。');
       await markItem(fence,{collectionOrigin:'existing',collectionVerified:true,collectionCheck:receipt.collectionCheck,collectionCheckedAt:now(),...(receipt.erpId?{erpId:String(receipt.erpId)}:{}),status:p.status==='saved_verified'?'saved_verified':'collected',stage:'已核验 TikTok 入箱',error:''},'existing');
      }else if(r.workflow!=='edit'&&!p.collected){
       if(r.collectionGoal&&slot!=='claim'&&!collectionQuota(r).available)break;
       let proof=p.sourceProof;
       if(preparation?.proof)await markItem(fence,{status:'collecting',stage:'核对来源商品',error:'',issue:null});
       if(slot!=='claim'&&!preparation){
        await markItem(fence,{status:'collecting',stage:'核对来源商品',error:''});
        proof=screenWorkbenchSource(await exec.sourceDetails(p,{autoVerify:isCollection(r)}));
        await markItem(fence,{sourceProof:proof,sourceTitle:proof.title,image:proof.image});
        if(!proof.accepted)throw fail(proof.reason,'WORKBENCH_SOURCE_REVIEW');
       }
       const collected=await mutation(fence,'collect',async callback=>{
        const receipt=await exec.collect({...p,sourceProof:proof},async values=>{
         if(values.collected===true&&!isCollectionReceipt(values,p.sid))
          throw Object.assign(fail('入箱回执与本次采集或 TikTok 待发布采集箱不一致。'),{outcomeUnknown:true});
         const marked=await callback(values,isCollectionReceipt(values,p.sid)?values.collectionOrigin||'verified':'');
         const redirected=values.collectionReceiptSourceId||values.collectionTrace?.redirectReceiptCandidate?.sid;
         if(redirected)redirectHolds.add(redirected);
         return marked;
        },preparation,{claim:r.continueClaims===true});
        if(receipt?.sourceId===String(p.sid)&&receipt.accountId===p.accountId&&
           (['not_in_box','failed_current'].includes(receipt.collectionCheck)||receipt.collectionCheck==='common_allocating'&&receipt.allocation?.sourceId))return receipt;
        if(!isCollectionReceipt(receipt,p.sid))
         throw Object.assign(fail('本次货源尚未确认进入 TikTok 待发布采集箱，保留操作意图和名额。'),{outcomeUnknown:true});
        return receipt;
       });
       if(collected?.alreadyPublished||['not_in_box','failed_current','common_allocating'].includes(collected?.collectionCheck))continue;
       await markItem(fence,{status:'collected',collected:true,collectionVerified:true,collectionOrigin:collected.collectionOrigin||'verified',collectionPresence:collected.collectionOrigin==='existing'?'existing':collected.collectionOrigin==='new'?'appeared':'unknown',collectionMethod:collected.collectionOrigin==='existing'?'precheck':'direct',collectionRecordAt:collected.collectionRecordAt||'',collectionCheck:collected.collectionCheck,...(collected.erpId?{erpId:String(collected.erpId)}:{}),collectionCheckedAt:now(),pending:null,stage:collected.collectionOrigin==='existing'?'原已在箱':'已确认入箱',error:''},collected.collectionOrigin||'verified');
      }
      const current=await readRun(rid);
      if(current.collectionGoal&&current.items[pid]?.collectionSlot==='existing'){
       await settleItem(fence,s=>recordOutcome(s,runAt(s,rid),rowAt(s,pid),'skip','原已在 TK 采集箱，继续补采。'));continue;
      }
      if(r.workflow!=='collect')await edit(exec,model,r,await readProduct(pid),res,fence);
     }
     await settleItem(fence,s=>recordOutcome(s,runAt(s,rid),rowAt(s,pid),'success','本件处理完成'));
    }catch(error){
     if(error.code==='WORKBENCH_STALE')throw error;
     if(error.interrupted){
      await settleItem(fence,(_s,run,row)=>{
       if(run.collectionGoal){
        if(['collect','claim'].includes(row.pending?.kind))collectionSlot(run,pid,row.pending.allocation?'allocating':'unknown');
        else if(run.items?.[pid]?.collectionSlot==='active')collectionSlot(run,pid,row.collectorConfirmed&&!row.claimIntent?'claim':'');
       }
       rememberItem(run,row);
      });
      throw error;
     }
     if(error.verification&&error.waiting){await waitForVerification(rid,pid,error,exec,fence);return;}
     const heldCollection=await settleItem(fence,s=>{const x=runAt(s,rid),p=rowAt(s,pid);
      if(p.status==='published'&&isPublishWorkflow(x)){settlePublishTerminal(s,x,p);return;}
      if(!(x.workflow==='publish_reverify'&&p.status==='publish_failed'&&!p.publishPreparation))
       p.status=publicationKind(p.pending?.kind)||!p.publishPreparation&&['submitted','publish_unknown'].includes(p.status)?'publish_unknown':p.status==='published'?'published':'needs_review';
       p.issue=classifyWorkbenchIssue(error,p,p.stage,rid);p.error=safeError(error);p.stage=p.pending?'结果待核对':p.issue.kind==='skip'?'已跳过':'需要复核';p.permissions=Array.isArray(error.origins)?error.origins.filter(x=>typeof x==='string'):[];if(error.verificationDifferences){p.verificationDifferences=clone(error.verificationDifferences);p.saveActual=clone(error.saveActual||null);}p.updatedAt=now();
       if(p.pending?.allocation?.confirmedClickAt!==undefined){
        p.collectionCheck='allocation_pending';
        p.stage='等待后台核验入箱';
       }
      if(x.collectionGoal){
       const previous=x.items?.[pid]?.collectionSlot;
       if(['collect','claim'].includes(p.pending?.kind)||error.outcomeUnknown&&!p.collected){collectionSlot(x,pid,p.pending?.allocation?'allocating':'unknown');x.collectionIssue=p.error;}
       else if(!['success','existing'].includes(previous))collectionSlot(x,pid,p.collectorConfirmed&&!p.claimIntent?'claim':p.issue.kind==='skip'?'':'failed');
      }
      recordOutcome(s,x,p,p.issue.kind==='skip'?'skip':'review',p.error);
      if(x.collectionGoal&&['unknown','allocating'].includes(x.items[pid]?.collectionSlot)&&['collect','claim'].includes(p.pending?.kind)){
       event(s,x,pid,'采集待核对','货源 '+p.sid+' 待核对，已保留原操作意图和名额。');
       return true;
      }
      return false;
     });
     if(['WORKBENCH_SCOPE','WORKBENCH_LISTING_UNCHECKED','WORKBENCH_AI_SCOPE','WORKBENCH_AI_CONFIG','WORKBENCH_BUDGET','WORKBENCH_PERMISSION','WORKBENCH_THROTTLED','WORKBENCH_SERVICE'].includes(error.code)||error.scopeChanged)throw error;
     if(!heldCollection&&(error.outcomeUnknown||(await readProduct(pid)).pending))throw error;
    }finally{
     try{if(exec.runtime)await settleItem(fence,(s,run)=>{run.runtime=clone(exec.runtime);s.runtime=clone(exec.runtime);});}
     finally{fence.closed=true;activeFence=null;}
    }
   }
   const latest=await readRun(rid),nextQuota=collectionQuota(latest);
   if(nextQuota?.available&&!latest.remaining&&!latest.selectionExhausted&&!latest.collectionFixed&&(!latest.retryIds||latest.continueUntouched||latest.continueClaims)){
    if(latest.retryIds)await update(rid,null,s=>{const run=ownedRun(s);delete run.retryIds;delete run.continueUntouched;delete run.continueClaims;});
    continue;
   }
   await update(rid,null,s=>{const x=ownedRun(s);recount(x);delete x.retryIds;x.current='';if(!finishCollection(x)){x.status=['stopping','stopped'].includes(x.status)?'stopped':x.remaining?'interrupted':'finished';x.note=x.remaining?'还有 '+x.remaining+' 件待继续处理。':x.productIds.length<x.quantity?'符合条件的商品不足，已处理实际候选。':x.issues?'部分商品需要复核，请查看处理记录。':'';}x.updatedAt=now();});
   break;
   }
  }catch(error){
   if(error.code==='WORKBENCH_STALE'){
    receiptLost=true;
    await update(rid,null,s=>{
     const run=runAt(s,rid);
     if(run.workerId!==workerId||!['running','pausing','stopping'].includes(run.status))return;
     run.status=run.status==='stopping'?'stopped':run.status==='pausing'?'paused':'interrupted';
     run.note=safeError(error);run.current='';run.updatedAt=now();
    });
   }else if(error.verification&&error.waiting&&exec)await waitForVerification(rid,null,error,exec,undefined,workerId);
   else await update(rid,null,s=>{
    const run=runAt(s,rid);
    if(run.workerId!==workerId)return;
    run.status=error.interrupted||'blocked';run.note=safeError(error);run.collectionHold=Boolean(run.collectionGoal&&collectionQuota(run).unknown);
    if(!error.interrupted&&Object.values(run.items||{}).some(item=>item.awaitingSubmissionResponse||item.awaitingAllocation&&(item.submissionVerified||item.clickReadback)))finishCollection(run);
    run.current='';run.updatedAt=now();
   });
  }
  finally{if(exec){if(!receiptLost)await runtime(exec,rid,workerId).catch(()=>{});await exec.releaseTabs?.().catch(()=>{});}await schedule().catch(()=>{});}
 }
 function launch(rid){if(workers.has(rid))return;const work=Promise.resolve().then(()=>execute(rid)).finally(()=>workers.delete(rid));workers.set(rid,work);}
 async function recoverStartup(){
  const mutate=s=>{
   for(const r of s.runs){
    if(!r.runtime&&r.accountId&&s.runtime?.accountId===r.accountId)r.runtime=clone(s.runtime);
    if(['running','queued','pausing','stopping'].includes(r.status)){
     r.status=r.status==='stopping'?'stopped':r.status==='pausing'?'paused':'interrupted';r.waiting=null;
     delete r.workerId;
     r.note='扩展后台已恢复，请核对上次结果。';r.updatedAt=now();recount(r);
    }
    for(const call of r.calls||[])if(call.status==='sending')call.status='unknown';
    if(r.pending?.kind==='ai')r.pending.unknown=true;
    if(r.collectionGoal)for(const item of Object.values(r.items||{}))if(item.collectionSlot==='active')item.collectionSlot='unknown';
   }
  for(const p of s.products){
    if(p.pending?.allocation&&(p.pending.submissionId||p.pending.allocation.confirmedClickAt!==undefined)){
     const run=s.runs.find(x=>x.id===p.pending.runId);
     if(run&&run.items?.[p.id]?.collectionSlot==='unknown'){
      collectionSlot(run,p.id,'allocating');
      p.status='needs_review';
      p.collectionCheck=p.pending.allocation.receivedAt?'common_allocating':'allocation_pending';
      p.stage=p.pending.submissionId?'已提交，等待入箱':'等待后台核验入箱';
      recordOutcome(s,run,p,'allocating','后台恢复后继续核验入箱。');
      if(!['paused','stopped'].includes(run.status))finishCollection(run);
     }
    }else if(p.pending&&!p.pending.allocation&&p.status!=='published'){
     p.status=publicationKind(p.pending.kind)?'publish_unknown':'needs_review';p.pending.unknown=true;p.version=(p.version||0)+1;p.error=p.pending.kind==='ai'?'AI 请求结果待核对。':'上次操作结果待核对。';
    }
   }
  };
  if(store.recover){await store.recover(mutate);onChange();}else await change(mutate);
 }
 const ready=()=>readyPromise??=recoverStartup().catch(error=>{readyPromise=null;throw error;});
 function checkSelection(row,accountId,workflow){
  if(row.accountId!==accountId||row.removed)throw fail('所选商品不属于当前妙手账号或已移出。','WORKBENCH_SCOPE');
  if(row.pending||row.publishPreparation||['published','submitted','publish_unknown','publishing','publish_failed'].includes(row.status))throw fail('请先核对所选商品的远端操作结果。');
  if(workflow!=='edit'&&row.collectionCheck==='not_in_box')throw fail('该货源已有采集或认领记录，请选择其他货源。');
  if(workflow==='edit'&&!row.collected&&!row.collectionVerified&&!row.verified&&!['collected','saved_verified'].includes(row.status))throw fail('仅改品需要先核验所选商品已进入 TikTok 采集箱。');
 }
 function nativeHistory(s,accountId,erpId,sid){
  const exact=s.products.find(p=>p.accountId===accountId&&p.erpId===erpId);
  if(exact){if(collectionSourceId(exact)!==sid)throw fail('所选商品绑定的货源 ID 已变化。','WORKBENCH_SCOPE');return exact;}
  const same=s.products.filter(p=>p.accountId===accountId&&p.sid===sid),legacy=same.filter(p=>!p.erpId);
  if(!legacy.length)return null;
  const row=legacy[0];
  const usableHistory=row.collectionVerified||row.verified||row.collectionCheck==='not_in_box';
  if(same.length!==1||row.pending||row.removed||!usableHistory||row.url&&sourceId(row.url)!==sid)throw fail('历史记录未能与当前采集箱商品唯一对应，请先核验入箱。','WORKBENCH_SCOPE');
  return row;
 }
 function nativeSelection(s,input,verified,accountId){
  if(!Array.isArray(verified)||verified.length!==input.length)throw fail('未能逐件核对所选 TikTok 采集箱商品。','WORKBENCH_SCOPE');
  const byId=new Map(verified.map(row=>[String(row.erpId||row.id),row]));
  return input.map(selected=>{
   const erpId=String(selected.id),item=byId.get(erpId),sid=String(selected.sid);
   if(!item||String(item.sid)!==sid||String(item.accountId)!==accountId||sourceId(item.sourceUrl||item.url||sourceUrl(sid))!==sid)throw fail('所选商品的妙手 ID、货源或账号已变化。','WORKBENCH_SCOPE');
   let row=nativeHistory(s,accountId,erpId,sid);
   if(!row){row={id:id(),sid,accountId,url:item.sourceUrl||item.url||sourceUrl(sid),sourceTitle:cleanText(item.title||'',400),version:1,status:'collected',stage:'已核验 TikTok 入箱',updatedAt:now()};s.products.push(row);}
   if(row.pending||row.publishPreparation||row.removed||['published','submitted','publish_unknown','publishing','publish_failed'].includes(row.status))throw fail('所选采集箱记录的操作结果需要先核对。');
   Object.assign(row,{erpId,collectionCheck:'tiktok_pending',collected:true,collectionVerified:true,collectionOrigin:row.collectionOrigin||'existing',collectionCheckedAt:now(),shopId:item.shopId||'',shopName:item.shopName||'',site:item.site||''});
   return row.id;
  });
 }
 async function start(payload,windowId){
  await ready();const workflow=payload.workflow;if(!['collect_edit','collect','edit'].includes(workflow))throw fail('请选择有效的处理流程。');if(!Number.isSafeInteger(payload.quantity)||payload.quantity<1)throw fail('请输入正整数处理数量。');
  const urls=distinctSources((payload.urls||[]).map(url=>({url,sid:sourceId(url)}))).map(row=>row.url),ids=[...new Set(payload.ids||[])],native=payload.nativeItems||[];
  if(!Array.isArray(native)||native.some(row=>!row?.id||!row.sid)||new Set(native.map(row=>String(row.id))).size!==native.length)throw fail('请选择有效且不重复的采集箱商品。');
  if(workflow==='edit'&&(!ids.length&&!native.length||urls.length))throw fail('仅改品需要先勾选 TikTok 采集箱商品。','WORKBENCH_SELECTION');
  if(native.length&&(workflow!=='edit'||ids.length||native.length!==payload.quantity))throw fail('仅改品的勾选范围与件数不一致。','WORKBENCH_SELECTION');
  if(ids.length&&ids.length!==payload.quantity)throw fail('所选商品与处理件数不一致。','WORKBENCH_SELECTION');
  const shortcutRefs=payload.shortcutRefs;
  if(payload.regenerate===true)throw fail('请从「仅改品」启动商品处理。');
  if(shortcutRefs!==undefined&&(
   workflow!=='edit'||native.length!==1||payload.manualOnly===true||
   !Array.isArray(shortcutRefs)||!shortcutRefs.length||shortcutRefs.length>31||
   shortcutRefs.some(ref=>!ref||Array.isArray(ref)||!['title','image'].includes(ref.kind)||
    typeof ref.receipt!=='string'||!ref.receipt||ref.receipt.length>8192||
    (ref.kind==='title'?!['MX','TIKTOKGLOBAL'].includes(ref.site)||Object.keys(ref).length!==3:
     typeof ref.historyKey!=='string'||ref.historyKey.length>160||typeof ref.slotKey!=='string'||ref.slotKey.length>160||Object.keys(ref).length!==4))
  ))throw fail('请选择同一件在箱商品中可核对的快捷结果。','WORKBENCH_SELECTION');
  const s=await store.read();assertSlot(s,undefined,workflow==='edit');
  const windowScope=Number.isInteger(windowId)&&windowId>=0?{windowId}:{};
  const exec=await executor(undefined,windowScope),c=await connection(exec),accountId=account(c),baseSettings=cleanSettings(s.settings),settings=cleanSettings({...baseSettings,...(payload.temporaryShop!==undefined?{temporaryShop:payload.temporaryShop}:{})});
  for(const pid of ids)checkSelection(rowAt(s,pid),accountId,workflow);
  let verified;
  if(native.length){const reader=await executor(async()=>{},{accountId,tabs:{},documents:{}});if(!reader.resolveNativeItems||native.some(row=>row.accountId&&String(row.accountId)!==accountId))throw fail('所选采集箱商品的账号无法核对。','WORKBENCH_SCOPE');verified=await reader.resolveNativeItems(native,accountId);}
  const manualOnly=workflow==='edit'&&!shortcutRefs&&(native.length?native.map(row=>nativeHistory(s,accountId,String(row.id),String(row.sid))):ids.map(pid=>rowAt(s,pid))).every(row=>row?.manualDraft&&!manualSaveReason(row));
  if(payload.manualOnly===true&&!manualOnly)throw fail('仅手工保存需要每件商品都有可核验的手工文案，请刷新后重新核对。','WORKBENCH_SOURCE_CHANGED');
  let editShopId='',modelSources=[];
  if(workflow!=='collect'){
   if(settings.modelsMode==='auto'){
    const modelCatalog=await modelPreferences();
    Object.assign(settings,effectiveModelSettings(settings,modelCatalog,now()));
    modelSources=usableModelSources(modelCatalog,now()).map(source=>({id:source.id,name:source.name,url:source.url,checkedAt:source.checkedAt,models:[...source.models]}));
   }
   const selectedShop=shop(c,settings.temporaryShop);if(!selectedShop.id)throw fail('无法确认改品店铺的实际 ID。','WORKBENCH_SHOP');editShopId=String(selectedShop.id);
   for(const row of verified||ids.map(pid=>rowAt(s,pid)))checkEditShop(row,editShopId);
  }
  const commandRuntime={accountId,tabs:{},documents:{},...(workflow==='edit'?{}:windowScope)},rid=id(),run={id:rid,status:'queued',workflow,quantity:payload.quantity,urls,productIds:ids.slice(0,payload.quantity),done:[],current:'',stage:'等待开始',note:'',succeeded:0,issues:0,settings,accountId,editShopId,...(modelSources.length?{modelSources}:{}),runtime:commandRuntime,events:[],calls:[],createdAt:now(),updatedAt:now()};
  if(shortcutRefs){run.shortcutRefs=clone(shortcutRefs);run.shortcutScope=shortcutScope(verified[0]);}
  if(isCollection(run)){run.collectionGoal=true;run.collectionFixed=Boolean(ids.length);}
  await change(s=>{assertSlot(s,undefined,workflow==='edit');if(fingerprint(cleanSettings(s.settings))!==fingerprint(baseSettings))throw fail('启动条件已变化，请重新核对。');if(native.length)run.productIds=nativeSelection(s,native,verified,accountId);run.manualOnly=manualOnly;for(const pid of run.productIds){const row=rowAt(s,pid);checkSelection(row,accountId,workflow);if(editShopId)checkEditShop(row,editShopId);if(manualOnly&&(!row.manualDraft||manualSaveReason(row)))throw fail('手工文案已变化，请重新核对。');rememberItem(run,row);}s.runtime=clone(commandRuntime);s.runs.unshift(run);event(s,run,'','创建任务',isCollection(run)?'已创建采集任务，目标确认入箱 '+payload.quantity+' 件。':'已创建 '+payload.quantity+' 件商品处理任务。')});
  if(isCollection(run))armedCollections.add(rid);
  launch(rid);await schedule();return {runId:rid};
 }
 function publishable(row,accountId){return row.accountId===accountId&&!row.removed&&row.status==='saved_verified'&&row.verified&&!row.pending&&!row.publishPreparation;}
 async function previewPublish(payload){
  await ready();
  const s=await store.read(),ids=[...new Set(payload.ids||[])];
  if(!ids.length)throw fail('请先选择待上架商品。');
  if(busy(s))throw fail('请等待当前任务结束再预览上架。');
  const exec=await executor(),c=await connection(exec),accountId=account(c),selectedShop=shop(c,cleanText(payload.shop,160));
  const products=ids.map(pid=>rowAt(s,pid)),shopId=String(selectedShop.id),name=workbenchShopLabel(selectedShop);
  if(products.some(p=>!publishable(p,accountId)))throw fail('部分商品尚未通过保存核验或状态已变化。');
  const fp=productFingerprint(products,name,accountId);
  const itemIds=[...new Set(products.map(p=>String(p.erpId||'')).filter(id=>/^\d{1,20}$/.test(id)))];
  const titles=itemIds.length&&exec.readPublicationTitles?await exec.readPublicationTitles(itemIds,{accountId,shopId}):new Map();
  const rows=products.map(product=>{
   const title=titles.get(String(product.erpId)),expected=product.verified.title;
   const targetCheck=title===undefined||typeof expected!=='string'?'pending':title===expected.trim()?'matched':'different';
   return {...clone(product),targetCheck,...(targetCheck==='different'?{targetTitle:title}:{})};
  });
  const conflicts=new Set(rows.filter(row=>row.targetCheck==='different').map(row=>row.id));
  const token=conflicts.size?null:id(),expiresAt=now()+600000;
  await change(s=>{
   assertSlot(s);
   const current=ids.map(pid=>rowAt(s,pid));
   if(current.some(p=>!publishable(p,accountId))||productFingerprint(current,name,accountId)!==fp)throw fail('商品内容已变化，请重新预览。');
   if(conflicts.size){
    // An older preview must not authorize this known mismatch, even in a second open window.
    s.approvals=s.approvals.filter(a=>a.used||a.accountId!==accountId||String(a.shopId)!==shopId||!a.ids.some(id=>conflicts.has(id)));
    return;
   }
   s.approvals.push({token,ids,shop:name,shopId,site:'MX',accountId,fingerprint:fp,createdAt:now(),expiresAt,used:false});
  });
  return {shop:name,shopId,site:'MX',products:rows,...(token?{token,expiresAt}:{})};
 }
 async function confirmPublish(payload){await ready();const s=await store.read(),approval=s.approvals.find(a=>a.token===payload.token);if(!approval||approval.used||approval.expiresAt<=now()||payload.typed!=='发布到 '+approval.shop)throw fail('确认无效、过期或店铺名称不匹配。');const exec=await executor(),c=await assertAccount(exec,approval.accountId);const approvedShop=shop(c,approval.shopId||approval.shop);if(String(approvedShop.id)!==String(approval.shopId)||workbenchShopLabel(approvedShop)!==approval.shop)throw fail('确认的实际店铺已变化，请重新预览上架。','WORKBENCH_SCOPE');const commandRuntime=accountRuntime(exec.runtime||c.runtime||s.runtime,approval.accountId),rid=id();await change(s=>{assertSlot(s);const a=s.approvals.find(x=>x.token===payload.token);if(!a||a.used||a.expiresAt<=now())throw fail('确认无效或已过期，请重新预览。');const products=a.ids.map(pid=>rowAt(s,pid));if(products.some(p=>!publishable(p,a.accountId))||productFingerprint(products,a.shop,a.accountId)!==a.fingerprint)throw fail('商品或确认已变化，请重新预览。');a.used=true;const run={id:rid,status:'queued',workflow:'publish',quantity:products.length,productIds:a.ids,publishBasis:Object.fromEntries(products.map(p=>[p.id,p.publishBasis||''])),done:[],current:'',stage:'等待上架',note:'',succeeded:0,issues:0,settings:clone(s.settings),accountId:a.accountId,shop:a.shop,shopId:a.shopId,runtime:commandRuntime,events:[],calls:[],createdAt:now(),updatedAt:now()};s.runtime=clone(commandRuntime);s.runs.unshift(run);event(s,run,'','确认上架','已确认上架店铺与 '+products.length+' 件商品。')});launch(rid);return {runId:rid};}
 async function reverifyPublish(payload){
  const snapshot=await store.read(),row=rowAt(snapshot,payload.id);
  const exec=await executor(),live=await assertAccount(exec,row.accountId),selected=shop(live,cleanText(payload.shop,160));
  const shopId=String(selected.id),runtime=accountRuntime(exec.runtime||live.runtime||snapshot.runtime,row.accountId),rid=id();
  await change(s=>{
   assertSlot(s);
   const current=rowAt(s,row.id);
   if(!canReverifyPublish(current)||fingerprint(row)!==fingerprint(current)||payload.version!==undefined&&current.version!==payload.version)
    throw fail('商品或待核对操作已变化，无法开始失败重整。','WORKBENCH_STALE');
   if(current.publishPreparation&&requirePreparation(current,current.publishPreparation).shopId!==shopId)
    throw fail('必须使用本次发布准备所记录的店铺。','WORKBENCH_SCOPE');
   const run={id:rid,workflow:'publish_reverify',status:'queued',productIds:[row.id],quantity:1,done:[],events:[],calls:[],
    accountId:row.accountId,shop:workbenchShopLabel(selected),shopId,runtime,createdAt:now(),updatedAt:now(),succeeded:0,issues:0,current:'',note:''};
   s.runs.unshift(run);rememberItem(run,current);
   event(s,run,row.id,'发布失败重整','已创建发布店铺核验任务，核验后需重新预览并确认上架。');
  });
  launch(rid);return {runId:rid};
 }
 async function catalog(){const res=await resources();return {entries:res.catalog.entries.map(entry=>({name:entry.name,image:'workbench-assets/images/'+entry.image.split('/').pop(),sha256:entry.sha256}))};}
 async function state(payload={},windowId){
  await ready();const meta=await readMeta(),exec=await executor(undefined,Number.isInteger(windowId)&&windowId>=0?{windowId}:undefined);let c;
  try{c=await connection(exec,{light:payload.refreshConnection!==true});}catch(error){c={erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:safeError(error)};}
  const readiness={providerReady:false,capabilityReady:false,message:''};
  try{const model=await createModel({resources:await resources(),settings:meta.settings,checkpoint:async()=>{}}),signature=await model.signature();readiness.providerReady=true;readiness.capabilityReady=Boolean(meta.capability?.passed&&meta.capability.signature===signature);}catch(error){readiness.message=safeError(error);}
  const modelCatalog=await modelPreferences();
  const accountId=c.erp?.connected?c.erp.accountId:null,common={settings:cleanSettings(meta.settings),modelCatalog,connection:c,capability:meta.capability,readiness,revision:meta.revision};
  if(payload.query&&store.readPage){
   const queryKey=fingerprint({accountId,readiness,key:workbenchQueryKey(payload.query,payload.selectedIds||[])});
    const liveMeta=await readMeta();
    common.revision=liveMeta.revision;
    if(payload.knownRevision===liveMeta.revision&&payload.knownQueryKey===queryKey)return {...common,queryKey,unchanged:true};
    const page=await store.readPage(accountId,payload.query,payload.selectedIds||[]);
    if(!accountId&&liveMeta.runtime?.accountId&&store.readWaiting){const waiting=await store.readWaiting(liveMeta.runtime.accountId);if(waiting)page.verificationAttention={runId:waiting.id,site:waiting.waiting?.site||'对应网站',phase:waiting.waiting?.phase||'等待人工验证',canOpen:true,canContinue:!waiting.waiting?.automatic};}
    return {...common,...page,queryKey};
  }
  const s=await store.read();return {...common,products:s.products.filter(p=>accountId&&p.accountId===accountId),runs:s.runs.filter(r=>r.workflow==='probe'||accountId&&r.accountId===accountId),catalog:await catalog()};
 }
 async function scopedProduct(pid){const row=await readProduct(pid),exec=await executor(),a=account(await connection(exec,{light:true}));if(row.accountId!==a)throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');return row;}
 async function detail(pid){
  const row=await scopedProduct(pid);
  const ownerId=row.pending?.runId||row.issue?.runId;
  if(!row.publishPreparation&&ownerId&&['prepareShop','save'].includes(row.pending?.kind)){
   const owner=store.readRun?await store.readRun(ownerId):(await store.read()).runs.find(run=>run.id===ownerId);
   row.publishPreparation=publishPreparation(row,owner?[owner]:[]);
  }
  row.manualSaveReason=manualSaveReason(row);
  row.reuse={copy:{status:row.manualDraft?'manual':row.editCopyKey?'compatible':'pending',
   reason:row.manualDraft?'将核对商品和机型后保存手工文案。':row.editCopyKey?'本地有文案，改品时会重新核对货源和 SKU。':'核对机型后按需要整理文案。'},
   nextCalls:row.pending?null:row.manualDraft?0:null};
  return row;
 }
 async function verificationAction(action,payload){
  const run=await readRun(payload.runId),automatic=run.status==='running'&&run.waiting?.automatic;
  if((run.status!=='waiting_verification'&&!automatic)||!run.waiting)throw fail('此任务已不在等待验证，请刷新记录。');
  if(automatic&&action!=='openVerification')throw fail('完成网页验证后，采集任务会自动核对并继续。');
  if(workers.has(run.id)&&!automatic)throw fail('任务仍在结束，请稍候再核对。');
  const waiting=clone(run.waiting),exec=await executor(async()=>{},accountRuntime(run.runtime,run.accountId),undefined,{collectionTabs:isCollection(run)});
  if(action==='openVerification'){
   const live=await connection(exec,{light:true});
   if(live.erp?.connected&&live.erp.accountId!==run.accountId)throw fail('当前妙手账号与待验证任务不同。','WORKBENCH_SCOPE');
   if(!exec.openVerification)throw fail('当前执行器不能定位验证页面。');
   const opened=await exec.openVerification(waiting);
   if(opened.reopened)await change(s=>{
    const current=runAt(s,run.id);
    if(current.status!=='waiting_verification'||current.waiting?.id!==waiting.id||current.waiting.tabId!==waiting.tabId)throw fail('待验证操作已变化，请重新核对。','WORKBENCH_STALE');
    current.waiting={...current.waiting,id:id(),tabId:opened.tabId,url:current.waiting.expectedUrl};
    current.runtime=clone(exec.runtime);s.runtime=clone(exec.runtime);
    event(s,current,'','等待人工验证','已重新打开原验证页面。');
   });
   return opened;
  }
  if(!exec.resumeVerification)throw fail('当前执行器不能恢复验证页面。');
  const row=waiting.productId?await readProduct(waiting.productId):null;
  await exec.resumeVerification(waiting,row);
  await change(s=>{
   assertSlot(s,run.id);
   const current=runAt(s,run.id);
   if(current.status!=='waiting_verification'||current.waiting?.id!==waiting.id)throw staleReceipt();
   if(row){
    const p=rowAt(s,row.id);
    if(fingerprint(p)!==fingerprint(row)||p.accountId!==current.accountId||!current.productIds.includes(p.id))throw staleReceipt();
    p.issue=null;p.version=(p.version||0)+1;current.done=current.done.filter(pid=>pid!==p.id);
   }
   current.runtime=clone(exec.runtime);s.runtime=clone(exec.runtime);current.waiting=null;current.status='queued';
   current.note='验证已完成，正在核对未完成的步骤。';
   event(s,current,row?.id,'验证后核对',current.note);
  });
  launch(run.id);return {runId:run.id,resumed:true};
 }
 async function retryIssues(payload){
  const s=await store.read(),run=runAt(s,payload.runId),exec=await executor(undefined,run.runtime);await assertAccount(exec,run.accountId);
  if(busy(s)||workers.has(run.id))throw fail('请先结束当前运行中的任务。');
  if(run.collectionClosed)throw fail('本批采集已结束，后台继续回填已提交的商品。');
  if(isPublishWorkflow(run))throw fail('请在商品详情核对上架结果或执行失败重整。');
  const claims=payload.claim===true;
  if(claims&&(!isCollection(run)||!collectionActions(run).claim.length))throw fail('本批没有待认领商品。');
  const ids=claims?collectionActions(run).claim:payload.ids?.length?[...new Set(payload.ids)]:run.collectionGoal?collectionActions(run).retry:run.productIds.filter(pid=>{const row=rowAt(s,pid);return row.issue?.runId===run.id&&row.issue.retryable===true&&!row.pending;});
  const wanted=new Set(ids);
  if(!ids.length)throw fail('没有可以明确重试的问题商品。');
  await change(s=>{assertSlot(s);const current=runAt(s,run.id);
   if(payload.analysisReuseOnly===true)throw fail('请按当前机型规则重试问题商品。');
   const quota=collectionQuota(current);
   if(!claims&&quota&&ids.filter(pid=>current.items?.[pid]?.collectionSlot!=='success').length>quota.available)throw fail('本批可用采集名额不足，请先核验未决商品。');
   for(const pid of ids){const row=rowAt(s,pid);const eligible=claims?current.items?.[pid]?.collectionSlot==='claim'&&row.collectorConfirmed&&!row.claimIntent:row.issue?.runId===current.id&&row.issue.retryable===true;if(!current.productIds.includes(pid)||row.accountId!==current.accountId||row.removed||row.pending||complete.has(row.status)||!eligible)throw fail('部分商品需要先核对结果或不属于此任务。');if(current.results)delete current.results[pid];rememberItem(current,row);current.items[pid].outcome='pending';}
   if(isCollection(current)&&['blocked','interrupted'].includes(current.status)&&Number.isInteger(current.runtime?.windowId))resetSourceBinding(current);
   current.done=current.done.filter(pid=>!wanted.has(pid));current.status='queued';current.note=claims?'继续认领已采集商品。':'仅重试选定的问题商品，保留原调用记录与额度。';current.retryIds=ids;current.continueClaims=claims;event(s,current,'',claims?'继续认领':'定向重试',current.note);});
  launch(run.id);return {runId:run.id,ids};
 }
 async function control(payload){
  await ready();
  const rid=payload.runId,command=payload.command;
  if(!['pause','resume','stop','retry'].includes(command))throw fail('未知任务操作。');
  const selected=await readRun(rid);
  if(selected.workflow==='probe')throw fail('模型测试的请求正在单独核对，请查看测试记录。');
  const operator=account(await connection(await executor(undefined,selected.runtime),{light:true}));
  if(selected.accountId!==operator)throw fail('此任务不属于当前妙手账号，请刷新列表。','WORKBENCH_SCOPE');
  await change(s=>{
   const r=runAt(s,rid);
   if(r.accountId!==operator)throw fail('任务账号已变化，请刷新列表。','WORKBENCH_SCOPE');
   if(r.collectionClosed)throw fail('本批采集已结束，后台继续回填已提交的商品。');
   if(command==='pause'){
    if(!['running','queued'].includes(r.status))throw fail('当前任务不能暂停。');
    r.status='pausing';
   }else if(command==='stop'){
    if(terminal.has(r.status)&&!(isCollection(r)&&['blocked','interrupted'].includes(r.status)))throw fail('当前任务已结束。');
    r.status=workers.has(rid)?'stopping':'stopped';r.waiting=null;r.attention='';r.note='已请求停止任务。';
   }else{
    assertSlot(s,rid);
    if(!terminal.has(r.status)&&r.status!=='paused')throw fail('当前任务不能继续。');
    restoreCollectionGoal(r,s);
    if(r.collectionGoal)for(const [pid,item] of Object.entries(r.items||{}))if(isPublishedPrecheckSlot(item))collectionSlot(r,pid,'');
    r.collectionHold=false;
    if(command==='retry'){
     r.done=r.done.filter(pid=>{if(r.results?.[pid])return ['success','skip'].includes(r.results[pid]);const p=rowAt(s,pid);return complete.has(p.status)||r.workflow==='collect'&&p.collected;});
     if(r.results)for(const pid of Object.keys(r.results))if(!r.done.includes(pid))delete r.results[pid];
     // Candidate-free discovery only reads SHEIN. Keep ERP and any product execution bindings.
     if(['blocked','interrupted'].includes(r.status)&&['collect','collect_edit'].includes(r.workflow)&&!r.urls?.length&&!r.productIds.length&&!r.selectionCheckpoint){
      r.runtime=accountRuntime(r.runtime||s.runtime,r.accountId);
      resetSourceBinding(r,['listing','shein']);
     }
    }
    if(isPublishWorkflow(r))for(const pid of r.productIds){
     if(r.done.includes(pid))continue;
     const row=rowAt(s,pid);
     if(row.accountId===r.accountId&&publishTerminal(r,row))settlePublishTerminal(s,r,row);
    }
    const newer=s.runs.filter(other=>other.id!==rid&&other.accountId===r.accountId&&other.createdAt>r.createdAt);
    const done=new Set(r.done);
    for(const pid of r.productIds||[]){
     if(done.has(pid))continue;
     const p=rowAt(s,pid),pendingOwner=p.pending&&(p.pending.runId||p.issue?.runId);
     const newerReceipt=newer.some(other=>other.id===p.issue?.runId||(other.done||[]).includes(pid)||other.results?.[pid]||p.pending?.id&&other.calls?.some(call=>call.id===p.pending.id));
     const receiptOwner=s.runs.find(other=>other.id===p.collectionRunId&&other.accountId===r.accountId);
     if(pendingOwner&&pendingOwner!==rid||newerReceipt||receiptOwner&&receiptOwner.id!==rid&&receiptOwner.createdAt>=r.createdAt)throw fail('货源 '+p.sid+' 已有其他任务的操作记录，请到该任务核对。','WORKBENCH_STALE');
    }
    delete r.retryIds;
    r.continueUntouched=command==='resume'&&['collect','collect_edit'].includes(r.workflow)&&r.productIds.some(pid=>!done.has(pid));
    if(r.continueUntouched){
     const untouched=r.productIds.filter(pid=>!done.has(pid)&&!rowAt(s,pid).pending);
     if(!untouched.length)throw fail('没有尚未执行的商品，请先核验未完成操作。');
     r.retryIds=untouched;
    }
    if(isCollection(r)&&['blocked','interrupted'].includes(r.status)&&(command==='resume'||Number.isInteger(r.runtime?.windowId)))resetSourceBinding(r);
    r.status='queued';r.note='';
   }
   const message={pause:'暂停任务',resume:'继续处理剩余商品',stop:'停止任务，保留待核验结果',retry:'重新核对未完成的商品'};
   r.updatedAt=now();event(s,r,'','任务操作',message[command]);
  });
  if(['pause','stop'].includes(command))armedCollections.delete(rid);
  if(['resume','retry'].includes(command)){if(isCollection(selected))armedCollections.add(rid);launch(rid);}
  return {runId:rid};
 }
 async function continueAfterCollectionQuery(rid){
  if(!armedCollections.has(rid)||workers.size)return;
  const s=await store.read(),run=runAt(s,rid),quota=collectionQuota(run);
  if(!run.collectionHold||run.status!=='interrupted'||!quota||quota.unknown||quota.claim||quota.allocating||busy(s))return;
  const exec=await executor(undefined,run.runtime);
  await assertAccount(exec,run.accountId);
  await change(s=>{
   assertSlot(s);
   const current=runAt(s,rid);
   if(current.status!=='interrupted'||!current.collectionHold||!armedCollections.has(rid))throw fail('任务状态已变化，请刷新。','WORKBENCH_STALE');
   current.status='queued';current.collectionHold=false;resetSourceBinding(current);
   event(s,current,'','继续原批次','核验已完成，继续处理原批次。');
  });
  launch(rid);
 }
 function resetSourceBinding(run,roles=['shein']){
  if(Number.isInteger(run.runtime?.windowId)){
   run.runtime.rebind=[...new Set([...(run.runtime.rebind||[]),...roles])];
  }else for(const kind of roles){
   if(run.runtime?.tabs)delete run.runtime.tabs[kind];
   if(run.runtime?.documents)delete run.runtime.documents[kind];
  }
 }
 async function queryCollection(pid,expectedRunId,{deferContinue=false}={}){
  if(expectedRunId){
   const snapshot=await store.read(),row=rowAt(snapshot,pid),run=runAt(snapshot,expectedRunId);
   const owner=row.pending?.runId||row.issue?.runId||row.collectionRunId;
   const eligible=snapshot.runs.filter(other=>other.accountId===row.accountId&&other.productIds?.includes(pid));
   if(run.accountId!==row.accountId||!run.productIds.includes(pid)||(owner?owner!==run.id:eligible.length!==1))
    throw fail('该货源已有其他批次的处理记录，请从所属批次核验。','WORKBENCH_STALE');
  }
  if(collectionQueries.has(pid))return collectionQueries.get(pid);
  const work=(async()=>{
   const snapshot=await store.read();if(busy(snapshot))throw fail('请先等待当前任务结束。');
   const p=rowAt(snapshot,pid);
   if(p.pending?.allocation)throw fail('该商品等待妙手分配，由后台自动核验。');
   if(p.pending?.responseRequired&&p.pending.awaitingSubmissionNotice)throw fail('尚未收到本次提交成功响应。');
   if(expectedRunId&&(p.pending?.runId||p.issue?.runId||p.collectionRunId||expectedRunId)!==expectedRunId)
    throw fail('该货源已有其他批次的处理记录，请从所属批次核验。','WORKBENCH_STALE');
   const ownerRun=snapshot.runs.find(run=>run.id===(p.pending?.runId||p.issue?.runId||p.collectionRunId||expectedRunId));
   const observed=await executor(undefined,ownerRun?.runtime),c=await connection(observed),a=account(c);
   if(p.accountId!==a)throw fail('商品不属于当前账号。','WORKBENCH_SCOPE');
   if((p.pending&&!['collect','claim'].includes(p.pending.kind))||p.removed||complete.has(p.status)||p.manualDraft||p.issue?.stage&&!['collect','claim'].includes(p.pending?.kind)&&p.collected&&!snapshot.runs.some(run=>run.id===p.issue.runId&&run.workflow==='collect'))throw fail('该商品需通过对应步骤核对，无法用入箱结果覆盖当前记录。');
   const runtime=accountRuntime(ownerRun?.runtime||observed.runtime||c.runtime||snapshot.runtime,a);
   const exec=await executor(async()=>{},runtime,undefined,{collectionTabs:true});
   if(!exec.verifyCollection)throw fail('当前执行器无法核验入箱。');
   let result;
   try{
    try{result=await exec.verifyCollection(p);}catch(error){
     await applyQuery(snapshot,p,row=>collectionResult(row,{collectionCheck:'query_error',reason:safeError(error)}),null,'collection');
     throw error;
    }
    await applyQuery(snapshot,p,(row,_run,s)=>collectionResult(row,result,s),exec,'collection',Boolean(result.collectionReceiptSourceId||p.pending?.listingChecked&&result.erpId));
   }finally{await exec.releaseTabs?.().catch(()=>{});}
   const owner=p.pending?.runId||p.issue?.runId||p.collectionRunId;
   if(result.collectionCheck==='common_allocating')await schedule();
   if(owner&&!deferContinue)await continueAfterCollectionQuery(owner).catch(()=>{});
   return {checked:1,collectionCheck:result.collectionCheck};
  })().finally(()=>collectionQueries.delete(pid));
  collectionQueries.set(pid,work);
  return work;
 }
 async function pollAllocations(snapshot,collectionWorker){
  const byAccount=new Map(),owners=new Set(),checked=new Map();
  const observedAt=now();
  const activeRun=collectionWorker?runAt(snapshot,collectionWorker.runId):null;
  if(collectionWorker&&(activeRun.workerId!==collectionWorker.workerId||activeRun.status!=='running'))return false;
  for(const row of snapshot.products){
   if(row.removed||!row.pending?.allocation||!snapshot.runs.some(run=>run.id===row.pending.runId&&run.accountId===row.accountId&&run.productIds.includes(row.id)))continue;
   if(activeRun&&(activeRun.id!==row.pending.runId||activeRun.accountId!==row.accountId||activeRun.items?.[row.id]?.collectionSlot!=='allocating'))continue;
   if(!byAccount.has(row.accountId))byAccount.set(row.accountId,new Map());
   byAccount.get(row.accountId).set(row.id,row);
  }
  for(const [accountId,rows] of byAccount){
   if(!collectionWorker&&workers.size)break;
   const tracked=[...rows.values()].filter(row=>row.pending.submissionId||row.pending.allocation.confirmedClickAt!==undefined);
   if(![...rows.values()].some(row=>!(row.pending.allocation.nextCheckAt>observedAt)))continue;
   const recent=tracked.some(row=>now()-row.pending.allocation.confirmedClickAt<300000);
   const exec=await executor(async()=>{},{accountId,tabs:{},documents:{}});
   try{
    for(const row of tracked)checked.set(row.id,{id:row.pending.id,interval:recent?60000:600000});
    const receipts=await exec.verifyAllocations([...rows.values()]);
    for(const result of receipts){
     const row=rows.get(result.id);
     if(!row||result.accountId!==accountId||!isCollectionReceipt(result,row.sid)&&
       !((row.pending.submissionId||row.pending.allocation.confirmedClickAt!==undefined)&&result.found&&result.failureKey&&result.sourceId===String(row.sid)&&result.collectionCheck==='failed_current'))continue;
     const fromClick=row.pending.listingChecked||row.pending.allocation.confirmedClickAt!==undefined;
     if(fromClick&&result.erpId&&snapshot.products.some(other=>other.id!==row.id&&other.accountId===accountId&&String(other.erpId||'')===result.erpId))continue;
     await applyQuery(snapshot,row,(current,_run,s)=>collectionResult(current,result,s),null,'collection',Boolean(result.collectionReceiptSourceId||row.pending.listingChecked&&result.erpId),collectionWorker);
     owners.add(row.pending.runId);
    }
   }catch{}finally{await exec.releaseTabs?.().catch(()=>{});}
  }
  if(checked.size)await store.change(s=>{
   for(const p of s.products){
    const entry=checked.get(p.id);
    if(entry&&p.pending?.allocation&&entry.id===p.pending.id)p.pending.allocation.nextCheckAt=now()+entry.interval;
   }
  });
  if(!collectionWorker)for(const runId of owners)await continueAfterCollectionQuery(runId).catch(()=>{});
  return checked.size>0;
 }
 async function pollCollection(){
  if(collectionPolling)return collectionPolling;
  collectionPolling=(async()=>{
   const snapshot=await store.read();
   if(workers.size||busy(snapshot))return;
   await pollAllocations(snapshot);
   const due=snapshot.products.filter(row=>!row.removed&&['collect','claim'].includes(row.pending?.kind)&&!row.pending.allocation&&!row.pending.awaitingSubmissionNotice&&!row.pending.readbackExhausted&&row.pending.startedAt&&now()-row.pending.startedAt<=collectionReadbackWindow&&
     now()-Math.max(row.pending.startedAt,row.collectionCheckedAt||0)>=25000);
   for(const row of due){
    if(workers.size)break;
    await queryCollection(row.id).catch(()=>{});
   }
  })().finally(()=>{collectionPolling=null;});
  return collectionPolling;
 }
 async function dispatch(action,payload={},windowId){
  await ready();
  let commandAccount='',acknowledgement;
  if(action==='acknowledge'){
   const item=payload.runId?await readRun(payload.runId):await readProduct(payload.id);
   acknowledgement={version:item.version||0,actionId:item.pending?.id,batchId:item.pending?.runId||item.issue?.runId||payload.runId||'',itemId:payload.runId?'':item.id};
  }
  if(['saveDraft','acknowledge','remove','restore','purge'].includes(action)){const s=await store.read();const rowIds=['remove','restore','purge'].includes(action)?[...new Set(payload.ids||[])]:payload.id?[payload.id]:[];if(rowIds.length){commandAccount=account(await connection(await executor()));if(rowIds.some(pid=>rowAt(s,pid).accountId!==commandAccount))throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');}}
  if(action==='state')return state(payload,windowId);
  if(action==='catalog')return catalog();
  if(action==='detail')return detail(payload.id);
  if(action==='records'){if(!payload.id&&!payload.runId)throw fail('请选择商品或任务记录。');let a='';if(payload.runId&&(await readRun(payload.runId)).workflow==='probe'){}else a=account(await connection(await executor(),{light:true}));return store.readRecords({accountId:a,id:payload.id,runId:payload.runId,page:payload.page,pageSize:payload.pageSize,itemPage:payload.itemPage});}
  if(['openVerification','resumeVerification'].includes(action))return verificationAction(action,payload);
  if(action==='retryIssues')return retryIssues(payload);
  if(action==='verifyCollectionBatch'){
   const run=await readRun(payload.runId);
   await assertAccount(await executor(undefined,run.runtime),run.accountId);
   const ids=collectionActions(run).verify;
   if(!ids.length)throw fail('本批没有待核验的入箱操作。');
   const results=[];
   for(const id of ids){
    try{results.push({id,...await queryCollection(id,run.id,{deferContinue:true})});}
    catch(error){results.push({id,collectionCheck:'query_error',error:safeError(error)});}
   }
   await continueAfterCollectionQuery(run.id).catch(()=>{});
   return {results};
  }
  if(action==='checkSave'){
   const snapshot=await store.read();if(busy(snapshot))throw fail('请先等待当前任务结束。');
   const row=rowAt(snapshot,payload.id),preparation=publishPreparation(row,snapshot.runs);
   if(row.removed||row.status==='published'||(preparation?preparation.phase!=='save':!row.saveExpected||!['save','fill'].includes(row.pending?.kind)))throw fail('此商品没有待核验的保存结果。');
   const observed=await executor(),c=await connection(observed),exec=await executor(async()=>{},accountRuntime(observed.runtime||c.runtime,row.accountId));let result;
   if(account(c)!==row.accountId)throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');
   try{result=preparation?await verifyPublicationPreparation(exec,row,preparation):await exec.erp('verifySaved',{...erpTarget(row),shop:row.temporaryShop,expected:row.saveExpected});}
   catch(error){if(error.verificationDifferences)await applyQuery(snapshot,row,p=>{p.verificationDifferences=clone(error.verificationDifferences);p.saveActual=clone(error.saveActual||null);},exec);throw error;}
   if(preparation){
    await applyQuery(snapshot,row,p=>Object.assign(p,readyAfterReverification(result,preparation.shopId),{updatedAt:now(),version:(p.version||0)+1}),exec,'publishPreparation');
    return {verified:true};
   }
   const differences=verificationDifferences(result,row.saveExpected);if(differences.length){await applyQuery(snapshot,row,p=>{p.verificationDifferences=differences;p.saveActual=clone(result);},exec);throw fail('保存回读仍不一致，请查看差异。');}
   await applyQuery(snapshot,row,p=>{Object.assign(p,{status:'saved_verified',publishBasis:id(),stage:'保存核验通过',verified:result,verifiedShopId:p.editShopId,title:result.title,saveExpected:null,saveActual:null,manualDraft:null,manualBasis:null,pending:null,issue:null,error:'',verificationDifferences:[],updatedAt:now()});},exec,'save');return {verified:true};
  }
  if(action==='start')return start(payload,windowId);
  if(action==='shortcutChoices')return shortcutChoicesFor(payload,windowId);
  if(action==='control')return control(payload);
  if(action==='previewPublish')return previewPublish(payload);
  if(action==='confirmPublish')return confirmPublish(payload);
  if(action==='reverifyPublish')return reverifyPublish(payload);
  if(action==='settings')return change(s=>{assertSlot(s,undefined,true);s.settings=cleanSettings(payload.settings,s.settings);return s.settings});
  if(action==='refreshModels'){const catalog=await loadModels({force:true});onChange();return catalog;}
  if(action==='probe'){const s=await store.read();assertSlot(s,undefined,true);if(s.runs.some(r=>r.workflow==='probe'&&r.pending?.kind==='ai'))throw fail('上次模型测试结果待核对，请登记核对后再测试。','WORKBENCH_AI_UNKNOWN');const rid=id(),r={id:rid,status:'running',workflow:'probe',quantity:0,productIds:[],done:[],current:'',events:[],calls:[],settings:clone(s.settings),createdAt:now(),updatedAt:now()};await change(s=>{assertSlot(s,undefined,true);s.runs.unshift(r)});try{const model=await createModel({resources:await resources(),settings:r.settings,checkpoint:async()=>{}}),task=await paid(rid,null,'probe',before=>model.probe(r.settings,before));await finishPaid(task.token,null,{status:'finished',capability:task.result},task.result.receipt);return task.result}catch(error){if(error.code==='WORKBENCH_STALE')throw error;await change(s=>{const r=runAt(s,rid);r.status='blocked';r.note=safeError(error);s.capability={passed:false,testedAt:now(),error:safeError(error)}});throw error}}
  if(action==='verifyCollection')return queryCollection(payload.id,payload.runId);
  if(action==='checkPublish'){
   const snapshot=await store.read();if(busy(snapshot))throw fail('请先等待当前任务结束。');
   const observed=await executor(),c=await connection(observed),a=account(c),exec=await executor(async()=>{},accountRuntime(observed.runtime||c.runtime||snapshot.runtime,a)),ids=[...new Set(payload.ids||[])];
   for(const pid of ids){
    const p=rowAt(snapshot,pid);if(p.accountId!==a)throw fail('商品不属于当前账号。');
    if(p.removed||publishPreparation(p,snapshot.runs)||p.pending&&!publicationKind(p.pending.kind)||
       !['submitted','publish_unknown','publish_failed','published'].includes(p.status)&&!publicationKind(p.pending?.kind))
     throw fail('该商品没有待查询的正式上架请求，请从商品详情核对。');
    const owner=publicationOwner(snapshot.runs,p);
    const target={...p,finalShop:p.finalShop||owner?.shop,finalShopId:p.finalShopId||owner?.shopId};
    const result=await exec.publication(target),status=normalizePublication(result);
    await applyQuery(snapshot,p,(row,run)=>Object.assign(row,checkedPublicationValues(row,run,status)),exec,'publication');
   }
   return {checked:ids.length};
  }
  if(action==='saveDraft'){
   const res=await resources();return change(s=>{
    if(busy(s))throw fail('任务执行时不能修改商品。');const p=rowAt(s,payload.id);
    if(p.accountId!==commandAccount)throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');
    const reason=manualSaveReason(p);if(reason)throw fail(reason);
    const draft={title:typeof payload.title==='string'?payload.title.trim():'',description:typeof payload.description==='string'?payload.description.trim():''};
    if(!draft.title||!draft.description||draft.title.length>300||draft.description.length>6000)throw fail('请核对手工标题与描述的内容和长度。');
    const checkedDraft=p.editModelEvidence?.latest?.length?validateEditCopy(draft,p.editModelEvidence,cleanSettings(s.settings),res.rules):draft;
    p.manualBasis=clone(p.verified||p.manualBasis||null);p.manualEvidenceKey=p.editEvidenceKey||'';p.manualDraft=clone(checkedDraft);p.draft=checkedDraft;
    p.editCopyKey='';p.verified=null;p.status='collected';p.version=(p.version||0)+1;p.updatedAt=now();return {saved:true,localOnly:true};
   });
  }
  if(action==='acknowledge')return change(s=>{
   if(busy(s))throw fail('请先结束当前任务。');const p=payload.runId?runAt(s,payload.runId):rowAt(s,payload.id);
   if(payload.runId&&p.workflow!=='probe')throw fail('任务核对仅适用于模型测试。');
   if(!payload.runId&&p.accountId!==commandAccount)throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');
   const actual={version:p.version||0,actionId:p.pending?.id,batchId:p.pending?.runId||p.issue?.runId||payload.runId||'',itemId:payload.runId?'':p.id};
   if(!sameFence(actual,acknowledgement)||payload.version!==undefined&&payload.version!==actual.version)throw staleReceipt();
   const preparation=payload.runId?null:publishPreparation(p,s.runs);
   if(!p.pending||p.pending.id!==payload.pendingId||!['ai','prepareShop','template','fill'].includes(p.pending.kind)&&!(preparation&&p.pending.kind==='save'))throw fail('待核对操作已变化，或需要先查询远端结果。');
   const pending=p.pending;let owner=payload.runId?p:s.runs.find(r=>r.id===(pending.runId||p.issue?.runId)&&r.accountId===p.accountId&&r.productIds?.includes(p.id));
   if(preparation){
    requirePreparation(p,preparation);
    p.publishPreparation={...preparation,acknowledgedAt:now()};
    p.pending=null;p.updatedAt=now();p.version=(p.version||0)+1;
    if(owner)rememberItem(owner,p);
    event(s,owner,p.id,'人工核对','已登记发布准备操作 '+pending.id+'。保存或发布结果需另行核验。');
    return {acknowledged:true};
   }
   const allowedRuns=owner?[owner]:s.runs.filter(run=>run.accountId===p.accountId&&run.productIds?.includes(p.id));
   for(const r of allowedRuns)for(const call of r.calls||[])if(call.id===pending.id&&String(call.productId||'')===actual.itemId){call.wasUnknown=true;call.status='acknowledged';call.acknowledgedAt=now();owner=r;}
   p.pending=null;p.error='已登记人工核对，可明确重试。';p.updatedAt=now();p.version=actual.version+1;
   if(!payload.runId){p.stage='已登记人工核对';p.issue=classifyWorkbenchIssue(fail(p.error),p,p.stage,owner?.id);if(owner)rememberItem(owner,p);}
   event(s,owner,payload.runId?'':p.id,'人工核对','已登记操作 '+pending.id+' 的人工核对结果。');
   return {acknowledged:true};
  });
  if(['remove','restore','purge'].includes(action))return change(s=>{if(busy(s))throw fail('请先结束当前任务。');const ids=[...new Set(payload.ids||[])];const rows=ids.map(pid=>rowAt(s,pid));if(rows.some(p=>p.accountId!==commandAccount))throw fail('商品不属于当前妙手账号。','WORKBENCH_SCOPE');if(rows.some(p=>p.pending||p.publishPreparation||['submitted','publish_unknown','publishing'].includes(p.status)))throw fail('请先核对这些商品的远端结果。');if(action==='purge'&&rows.some(p=>!p.removed))throw fail('只能彻底删除回收站中的记录。');for(const p of rows){if(action==='purge')s.products=s.products.filter(x=>x.id!==p.id);else{p.removed=action==='remove';p.updatedAt=now()}}return {count:ids.length}});
  if(action==='export'){const s=await store.read(),a=account(await connection(await executor()));return {format:'personal-tk-workbench',version:1,accountId:a,exportedAt:now(),settings:s.settings,products:s.products.filter(p=>p.accountId===a).map(p=>({sid:p.sid,url:p.url,title:p.title,sourceTitle:p.sourceTitle,template:p.template,draft:p.draft||p.historicalDraft,removed:p.removed,status:p.status,updatedAt:p.updatedAt}))};}
  if(action==='import'||action==='importPreview'){
   const data=payload.data;if(!data||data.format!=='personal-tk-workbench'||data.version!==1||!Array.isArray(data.products)||Object.keys(data).some(k=>!['format','version','accountId','exportedAt','settings','products'].includes(k)))throw fail('不是受支持的工作台商品记录。');
   const accountId=account(await connection(await executor()));if(data.accountId!==undefined&&data.accountId!==accountId||payload.accountId&&payload.accountId!==accountId)throw fail('导入文件或预览所用账号与当前妙手账号不同。','WORKBENCH_SCOPE');
   const inputs=data.products.map(p=>{
    if(!p||typeof p!=='object'||Object.keys(p).some(k=>!['sid','url','title','sourceTitle','template','draft','removed','status','updatedAt'].includes(k))||sourceId(p.url)!==p.sid)throw fail('商品记录结构或来源 ID 无效。');
    let historicalDraft;
    if(p.draft!=null){const d=p.draft;if(typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!['title','description','models'].includes(k))||typeof d.title!=='string'||!d.title.trim()||d.title.length>300||typeof d.description!=='string'||!d.description.trim()||d.description.length>6000||d.models!==undefined&&(!Array.isArray(d.models)||d.models.length>30||d.models.some(m=>typeof m!=='string'||!m.trim()||m.length>160)))throw fail('历史文案结构无效。');historicalDraft={title:d.title,description:d.description,...(d.models?{models:[...new Set(d.models)]}:{})};}
    return {sid:p.sid,url:p.url,title:cleanText(p.title,400),sourceTitle:cleanText(p.sourceTitle,400),template:cleanText(p.template,300),...(historicalDraft?{historicalDraft}:{}),importedStatus:cleanText(p.status,80),removed:p.removed===true,status:'needs_review',stage:'导入待复核',error:'历史文案仅供参考，请重新核验店铺、机型及保存依据。',version:1,accountId,pending:null};
   });
   const inspect=s=>{const seen=new Set(s.products.filter(row=>row.accountId===accountId).map(row=>row.sid)),fresh=inputs.filter(row=>{if(seen.has(row.sid))return false;seen.add(row.sid);return true;});return {fresh,summary:{total:inputs.length,importable:fresh.length,duplicates:inputs.length-fresh.length,accountId,originAccountId:data.accountId||'',settingsApplied:false}};};
   if(action==='importPreview')return inspect(await store.read()).summary;
   return change(s=>{if(busy(s))throw fail('请先结束当前任务。');const {fresh,summary}=inspect(s);for(const row of fresh)s.products.push({...row,id:id(),updatedAt:now()});return {...summary,imported:fresh.length};});
  }
  throw fail('不支持的工作台操作。');
 }
 return {dispatch,state,start,previewPublish,confirmPublish,control,ready,recover:ready,pollCollection,async drain(){while(workers.size)await Promise.all([...workers.values()])},get active(){return workers.size>0}};
}
