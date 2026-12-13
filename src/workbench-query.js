import {clone,fingerprint} from './workbench-model.js';

export const workbenchTerminal=new Set(['finished','completed','stopped','interrupted','blocked','failed','incomplete']);
// Discovery has not acquired any product or issued a write. Preserve its checkpoint
// while allowing independent editing; actual workers and unknown writes remain exclusive.
export function workbenchWaitingForSource(run){
  return ['collect','collect_edit'].includes(run.workflow)&&run.status==='waiting_verification'
    &&run.waiting?.kind==='shein'&&!run.waiting.productId&&!run.pending
    &&!(run.productIds?.length||run.progress?.selected||run.remaining||run.completed||run.unknownCallCount)
    &&!(run.calls||[]).some(call=>call.status==='unknown');
}
export function workbenchDisplayTitle(row){
  return [row.title,row.sourceTitle,row.source?.title].find(value=>value&&!/^(?:[-+−]?\s*\d[\d.,]*\s*%|(?:descuento|oferta|sale))$/i.test(value.trim()))||'尚未读取商品标题';
}
export function batchCollectionOrigins(run){
  const origins=run.collectionOrigins||{};
  if(run.hasBatchReceipts||run.workflow!=='collect')return origins;
  // Older collect-only runs also counted previously collected rows in their error handler.
  return Object.fromEntries(Object.entries(origins).filter(([id])=>run.results?.[id]==='success'));
}
export function collectionCounts(origins,items={}){
  const counts={existing:0,new:0,claimed:0,verified:0};
  for(const [id,origin] of Object.entries(origins)){
    if(Object.hasOwn(counts,origin))counts[origin]++;
    if(origin!=='verified'&&items[id]?.collectionMethod==='readback')counts.verified++;
  }
  return counts;
}
export function isPublishedPrecheckSlot(item){
 return ['active','unknown'].includes(item.collectionSlot)&&item.outcome==='skip'&&
  item.status==='published'&&item.collectionCheck==='tiktok_published'&&item.collectionPending===false;
}
export function workbenchRecordItemPending(item){
 return !isPublishedPrecheckSlot(item)&&(Boolean(item.collectionPending)||
  ['unknown','claim','active'].includes(item.collectionSlot)||['pending','review'].includes(item.outcome));
}
export function collectionQuota(run){
  if(!run.collectionGoal)return null;
  const quota={target:run.quantity,success:0,active:0,unknown:0,claim:0,allocating:0,existing:0,failed:0};
  for(const item of Object.values(run.items||{})){
    if(!isPublishedPrecheckSlot(item)&&Object.hasOwn(quota,item.collectionSlot)&&item.collectionSlot!=='target')quota[item.collectionSlot]++;
  }
  quota.shortfall=Math.max(0,quota.target-quota.success);
  quota.available=Math.max(0,quota.shortfall-quota.active-quota.unknown-quota.claim-quota.allocating);
  return quota;
}
export function collectionActions(run){
  const actions={verify:[],claim:[],retry:[]};
  let available=collectionQuota(run)?.available??Infinity;
  for(const item of Object.values(run.items||{})){
    if(isPublishedPrecheckSlot(item)||item.awaitingSubmissionResponse||item.awaitingAllocation||item.collectionSlot==='allocating')continue;
    if(item.collectionSlot==='unknown'||item.collectionPending)actions.verify.push(item.id);
    else if(item.collectionSlot==='claim')actions.claim.push(item.id);
    else if(item.retryable&&item.outcome==='review'){
      if(item.collectionSlot==='success')actions.retry.push(item.id);
      else if(available>0){actions.retry.push(item.id);available--;}
    }
  }
  return actions;
}
export function productBucket(row){
  if(row.removed)return 'removed';
  if(row.status==='candidate')return 'candidate';
  if(row.status==='saved_verified')return 'ready';
  if(row.status==='published')return 'published';
  if(['submitted','publish_unknown'].includes(row.status))return 'pending';
  if(['collecting','saving','processing','publishing','running'].includes(row.status))return 'running';
  if(['needs_review','publish_failed','failed','review'].includes(row.status)||row.pending)return 'review';
  return 'collected';
}
export function productSummary(row){
  const fields=['id','sid','url','erpId','shopId','shopName','site','collectionOrigin','collectionCheck','collectionCheckedAt','collectionRecordAt','collectionPresence','collectionMethod','collectionReceiptSourceId','collected','collectionVerified','title','sourceTitle','image','template','evidence','status','stage','error','updatedAt','createdAt','temporaryShop','accountId','removed','version','stageStartedAt','issue','reuse','verificationDifferences'];
  const result=Object.fromEntries(fields.filter(key=>row[key]!==undefined).map(key=>[key,clone(row[key])]));
  result.title=workbenchDisplayTitle(row);result.verified=Boolean(row.verified);result.hasDraft=row.hasDraft??Boolean(row.draft);result.hasHistoricalDraft=row.hasHistoricalDraft??Boolean(row.historicalDraft);
  result.hasManualDraft=row.hasManualDraft??Boolean(row.manualDraft);
  if(row.publishPreparation)result.publishPreparation=true;
  if(row.editModelEvidence?.latest?.length)result.latestVerifiedModels=row.editModelEvidence.latest;
  else if(row.latestVerifiedModels)result.latestVerifiedModels=row.latestVerifiedModels;
  result.hasPending=row.pending?1:0;
  if(row.pending)result.pending={id:row.pending.id,kind:row.pending.kind,startedAt:row.pending.startedAt,unknown:row.pending.unknown===true,...(row.pending.readbackExhausted?{readbackExhausted:true}:{})};
  if(row.pending?.awaitingSubmissionNotice)result.pending.awaitingSubmissionNotice=true;
  if(row.pending?.responseRequired&&row.pending.awaitingSubmissionNotice)result.pending.awaitingSubmissionResponse=true;
  if(row.pending?.allocation){
    result.pending.awaitingAllocation=true;
    if(row.pending.allocation.nextCheckAt)result.pending.nextAllocationCheckAt=row.pending.allocation.nextCheckAt;
  }
  if(row.permissions)result.permissions=clone(row.permissions);
  return result;
}
export function runSummary(run){
  const fields=['id','workflow','status','workerId','quantity','current','sourceId','stage','stageKey','stageStartedAt','attention','note','createdAt','updatedAt','waiting','progress','remaining','accountId','parentRunId','collectionBlock','selectionExhausted','collectionFixed','collectionHold','collectionClosed','collectionIssue','collectionReadback'];
  const result=Object.fromEntries(fields.filter(key=>run[key]!==undefined).map(key=>[key,clone(run[key])]));
  result.accountId=run.accountId||'';
  result.completed=run.done?.length??run.completed??0;result.succeeded=run.succeeded||0;result.issues=run.issues||0;result.callCount=run.calls?.length??run.callCount??0;
  result.unknownCallCount=run.calls?.filter(call=>call.status==='unknown').length??run.unknownCallCount??0;
  if(run.collectionOrigins)result.progress={...result.progress,collection:collectionCounts(batchCollectionOrigins(run),run.items)};
  const quota=collectionQuota(run);
  if(quota||run.collectionQuota)result.collectionQuota=clone(quota||run.collectionQuota);
  if(run.items){
    const actions=collectionActions(run);
    result.collectionActions={verify:actions.verify.length,claim:actions.claim.length,retry:actions.retry.length};
    // Use the whole batch, including items outside the open detail page. A
    // resolved item must no longer age the remaining background checks.
    if(quota?.allocating||quota?.failed){
      for(const item of Object.values(run.items)){
        if(item.collectionSlot==='allocating'&&Number.isFinite(item.collectionStartedAt)&&item.collectionStartedAt>0)
          result.collectionAwaitingSince=Math.min(result.collectionAwaitingSince??Infinity,item.collectionStartedAt);
        if(item.collectionSlot==='failed'&&item.collectionCheck==='failed_current')result.collectionFailureConfirmed=true;
      }
    }
  }else{
    if(run.collectionActions)result.collectionActions=clone(run.collectionActions);
    if(run.collectionAwaitingSince)result.collectionAwaitingSince=run.collectionAwaitingSince;
    if(run.collectionFailureConfirmed)result.collectionFailureConfirmed=true;
  }
  result.remaining=run.remaining??(run.productIds?Math.max(0,run.productIds.length-result.completed):null);
  if(run.pending)result.pending={id:run.pending.id,kind:run.pending.kind,startedAt:run.pending.startedAt,unknown:run.pending.unknown===true};
  return result;
}
export function normalizeWorkbenchQuery(input={}){
  const pageSize=[20,50,100].includes(Number(input.pageSize))?Number(input.pageSize):20;
  const filter=['all','candidate','collected','ready','review','published','pending','running','removed'].includes(input.filter)?input.filter:'all';
  return {view:['workbench','workbench-publish','workbench-tasks'].includes(input.view)?input.view:'workbench',filter,
    keyword:String(input.keyword||'').trim().toLocaleLowerCase().slice(0,500),
    model:String(input.model||'').trim().toLocaleLowerCase().slice(0,100),
    sort:input.sort==='oldest'?'oldest':'newest',page:Math.max(1,Math.floor(Number(input.page)||1)),pageSize,recycle:input.recycle===true,issueKind:String(input.issueKind||'all')};
}
export function matchesWorkbenchFields(row,{keyword,model,issueKind}){
  if(issueKind!=='all'&&row.issue?.kind!==issueKind&&!(issueKind==='failure'&&row.issue?.kind==='known_failure'))return false;
  if(keyword&&![row.title,row.sourceTitle,row.sid,row.erpId,row.template,row.error].some(value=>String(value??'').toLocaleLowerCase().includes(keyword)))return false;
  if(!model)return true;
  const models=row.latestVerifiedModels||row.editModelEvidence?.latest||[];
  return model==='未识别'?!models.length:models.some(name=>String(name).trim().toLocaleLowerCase()===model);
}
export const workbenchQueryKey=(query,selectedIds=[])=>fingerprint({query:normalizeWorkbenchQuery(query),selectedIds:[...new Set(selectedIds.map(String))].sort()});
export function nextCollectionAlarm(rows,since){
  let earliest=Infinity;
  for(const row of rows){
    const pending=row.pending;
    if(!pending||row.removed)continue;
    if(since===undefined)return 0;
    if(pending.awaitingAllocation||pending.allocation){
      earliest=Math.min(earliest,pending.nextAllocationCheckAt||pending.allocation?.nextCheckAt||0);
    }else if(['collect','claim'].includes(pending.kind)&&!pending.awaitingSubmissionNotice&&!pending.readbackExhausted&&pending.startedAt>=since)return 0;
  }
  return earliest===Infinity?null:earliest;
}
export function queryWorkbenchSummaries(products,runs,accountId,input={},selectedIds=[]){
  const query=normalizeWorkbenchQuery(input),counts={all:0,candidate:0,collected:0,ready:0,review:0,published:0,pending:0,running:0,removed:0},selected=new Set(selectedIds.map(String));
  const selection={ids:[],readyIds:[],pendingIds:[],issueIds:[]};let matches=[];
  for(const row of products){
    if(!accountId||row.accountId!==accountId)continue;
    const bucket=productBucket(row);counts[bucket]++;if(!row.removed)counts.all++;
    if(selected.has(row.id)){
      selection.ids.push(row.id);
      if(!row.removed&&bucket==='ready'&&row.verified&&!row.pending&&!row.publishPreparation)selection.readyIds.push(row.id);
      if(!row.removed&&bucket==='pending')selection.pendingIds.push(row.id);
      if(!row.removed&&row.issue?.retryable===true&&!row.pending)selection.issueIds.push(row.id);
    }
    if(Boolean(row.removed)!==query.recycle||query.filter!=='all'&&bucket!==query.filter||!matchesWorkbenchFields(row,query))continue;
    matches.push(row);
  }
  matches.sort((a,b)=>(query.sort==='oldest'?1:-1)*(Number(a.updatedAt||0)-Number(b.updatedAt||0))||a.id.localeCompare(b.id));
  const pages=Math.max(1,Math.ceil(matches.length/query.pageSize)),page=Math.min(query.page,pages);
  const allRuns=runs.filter(run=>run.workflow==='probe'||accountId&&run.accountId===accountId).sort((a,b)=>Number(b.updatedAt||b.createdAt||0)-Number(a.updatedAt||a.createdAt||0));
  const currentRun=allRuns.find(run=>!workbenchTerminal.has(run.status))||allRuns[0]||null;
  const runPages=Math.max(1,Math.ceil(allRuns.length/query.pageSize)),runPage=Math.min(query.page,runPages);
  return {products:matches.slice((page-1)*query.pageSize,page*query.pageSize),runs:query.view==='workbench-tasks'?allRuns.slice((runPage-1)*query.pageSize,runPage*query.pageSize):currentRun?[currentRun]:[],currentRun,counts,selection,pageInfo:{page,pageSize:query.pageSize,total:matches.length,pages},runPageInfo:{page:runPage,pageSize:query.pageSize,total:allRuns.length,pages:runPages}};
}
