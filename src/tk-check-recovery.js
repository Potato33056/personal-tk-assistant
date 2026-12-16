import {checkPendingInfringement,confirmedInfringementEntry,infringementKey} from './operations-infringement-result.js';
import {matchesTkCheckShop} from './tk-infringement.js';

// The trusted adapter owns the snapshot. Never take request IDs from the seller
// page. A local receipt index avoids deleting or rewriting the original tasks.
const running=new WeakSet(),settled=new WeakMap();
const fatal=new Set(['auth_expired','auth_forbidden','detection_disabled','quota_exceeded']);
const keyFor=(product,region,account)=>product?.image&&infringementKey({
  title:product.title,imageUrl:product.image,country:region
},account);
const taskIdentity=task=>JSON.stringify([task.requestId,task.createdAt,task.key,task.userScope]);

function pendingGroups(snapshot,targets,confirmed){
  const groups=new Map(),ids=new Set(),conflicts=new Set(),identities=new Map();
  // Detect incompatible uses of the same ID even outside this page's selection.
  for(const task of snapshot.pending.values()){
    if(typeof task?.requestId!=='string'||typeof task.key!=='string'||!Number.isFinite(task.createdAt)||task.userScope!==snapshot.account)continue;
    const identity=taskIdentity(task);
    if(identities.has(task.requestId)&&identities.get(task.requestId)!==identity)conflicts.add(task.requestId);
    identities.set(task.requestId,identity);
  }
  for(const product of targets){
    const id=product?.id,task=snapshot.pending.get(id);
    if(!id||ids.has(id)||!task?.key||!matchesTkCheckShop(task,snapshot)||task.userScope!==snapshot.account||!Number.isFinite(task.createdAt)||
        typeof task.requestId!=='string'||(task.productId!=null&&task.productId!==id)||
        task.key!==keyFor(product,snapshot.region,snapshot.account))continue;
    const identity=taskIdentity(task);
    if(confirmed.get(id)===identity)continue;
    ids.add(id);
    const group=groups.get(task.requestId)||[];
    group.push({id,task,identity});
    groups.set(task.requestId,group);
  }
  for(const id of conflicts)groups.delete(id);
  return {jobs:[...groups.values()],total:ids.size};
}

// One lookup per known request ID. There is deliberately no submit, retry,
// cancel-at-provider or forget operation in this read-only adapter.
export async function recoverTkChecks({snapshot,context,targets,getProduct,live,signal,onProgress,now=Date.now}){
  if(!snapshot?.account||!snapshot.pending?.size||!snapshot.current||running.has(snapshot)||
      typeof snapshot.queryReceipt!=='function'||!targets?.length||!context)return null;
  const {account,region,sellerId,origin,pending,current,queryReceipt}=snapshot;
  const active=()=>live()&&sellerId&&region&&origin&&snapshot.account===account&&
    context.sellerId===sellerId&&context.region===region&&context.origin===origin&&
    snapshot.sellerId===sellerId&&snapshot.region===region&&snapshot.origin===origin&&
    snapshot.pending===pending&&snapshot.current===current&&snapshot.queryReceipt===queryReceipt;
  if(!active()||signal?.aborted)return null;
  const confirmed=settled.get(snapshot)||new Map();
  const {jobs,total}=pendingGroups(snapshot,targets,confirmed);
  if(!total)return null;
  const valid=({id,task,identity})=>{
    const product=getProduct(id);
    return product?.id===id&&pending.get(id)===task&&matchesTkCheckShop(task,snapshot)&&
      (task.productId==null||task.productId===id)&&identity===taskIdentity(task)&&
      keyFor(product,region,account)===task.key;
  };
  const state={total,current:0,hit:0,safe:0,failed:0,pending:0,stopReason:''};
  let next=0;
  const worker=async()=>{
    while(!state.stopReason&&!signal?.aborted&&active()&&next<jobs.length){
      const group=jobs[next++],sample=group.find(valid);
      if(!sample)continue;
      const receipt=await checkPendingInfringement(sample.task,{
        currentAccount:()=>active()&&valid(sample)?account:null,query:queryReceipt,signal
      });
      if(!active()||signal?.aborted)return;
      const entry=confirmedInfringementEntry(sample.task,receipt,now());
      if(fatal.has(receipt.errorType)&&!state.stopReason)state.stopReason=receipt.errorType;
      for(const item of group){
        if(!valid(item))continue;
        if(entry){
          current.set(item.id,{...entry,region,sellerId,origin});
          confirmed.set(item.id,item.identity);
          if(entry.info.titleInfringement||entry.info.imageInfringement)state.hit++;
          else state.safe++;
        }else if(receipt.status==='FAILED'){
          if(receipt.taskKnown)confirmed.set(item.id,item.identity);
          state.failed++;
        }else state.pending++;
        state.current++;
      }
      onProgress?.({...state});
    }
  };
  settled.set(snapshot,confirmed);
  running.add(snapshot);
  try{
    onProgress?.({...state});
    await Promise.all(Array.from({length:Math.min(3,jobs.length)},worker));
    if(!active())return null;
    state.pending+=total-state.current;
    if(signal?.aborted)state.stopReason='aborted';
    return state;
  }finally{running.delete(snapshot);}
}
