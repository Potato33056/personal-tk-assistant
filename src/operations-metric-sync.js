import {GROUP_RISK_LABEL,isLocalShop,operationsShopKey} from './operations-model.js';
import {readShopMetric} from './operations-summary-read.js';
import {groups,summaryReceipt,summaryWriter} from './operations-summary-sync.js';
import {readSellerPageQuery} from './product-adapter.js';
import {isRateLimited,shopHealthPacer} from './shop-health-adapter.js';

const financial={deposit:['deposit','deposit_flows','deposit_refunds'],funds:['statement','payouts']};
export const merchantPause=error=>error.manualVerification||error.merchantStatus===401?'blocked':
  isRateLimited(error)?'limited':error.merchantStatus===403?'denied':undefined;

// Reuse only complete data confirmed for this same shop and reservation.
function confirmedPart(snapshot,group) {
  if(group==='health'&&snapshot?.score.complete)return {health_score:snapshot.score.value};
  if(group!=='violations'||!snapshot?.violations.complete)return;
  const {records,total}=snapshot.violations;
  if(!Array.isArray(records)||total!==records.length||!records.every(row=>typeof row.group_risk_l2==='boolean'))return;
  return {review_cases:records.filter(row=>row.group_risk_l2).map(({record_id,order_limited,appeal_status})=>({
    record_id,label_code:GROUP_RISK_LABEL,...(order_limited===true?{order_limited}:{}),
    ...(Number.isInteger(appeal_status)?{appeal_status}:{})
  }))};
}

export function metricJob({chrome,request,connection,bound,now,read=readShopMetric}){
  const {tabId,documentId,url,shop}=bound;
  if(!Number.isInteger(tabId)||tabId<=0||!documentId)return;
  const scope={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
  const pendingKey='operationsMetricPending:'+JSON.stringify([connection.origin,connection.username,scope.bindingKey,scope.key]);
  const local=chrome.storage.local;
  const send=async(route,body)=>{
    await bound.assertPage();
    const answer=await request(connection,route,body);
    await bound.assertPage();
    return answer;
  };
  async function reconcile(){
    const prior=(await local.get(pendingKey))[pendingKey];
    if(!prior)return true;
    try{return !!await summaryReceipt(local,send,scope,pendingKey,prior);}
    catch(error){
      if(error.scopeChanged||[401,403].includes(error.status))throw error;
      return false;
    }
  }
  async function run(grant,snapshot,updates){
    const {metricDue,metricSequence,autoId,financeVersion,payoutRateChars}=grant;
    const save=summaryWriter(local,send,scope,pendingKey,metricSequence,autoId);
    const pace=shopHealthPacer();
    await bound.assertPage();
    const [page]=await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},
      world:'MAIN',func:readSellerPageQuery,args:[url]});
    if(page?.documentId!==documentId||page.frameId!==0)return 'changed';
    const source={...bound,independent:true,payoutRateChars,pageContext:page.result};
    let status='metrics';
    for(const group of groups){
      if(group==='deposit'&&isLocalShop(shop))continue;
      const parts=financial[group]?.filter(item=>metricDue.includes(item));
      if(parts ? !parts.length||financeVersion!==1 : !metricDue.includes(group))continue;
      if((group==='health'||group==='violations')&&grant.healthAllowed!==true)continue;
      await bound.assertPage();
      const cached=confirmedPart(snapshot,group);
      const observedAt=cached?snapshot.observedAt:now();
      let value,retry;
      try{
        if(cached)await bound.assertCurrent();
        value=cached||await read(source,group,{pace,accountScope:connection.credential,financeVersion,now,parts});
        if(group==='deposit'&&value===null)continue;
      }catch(error){
        if(error.scopeChanged)throw error;
        retry=merchantPause(error);
        if(!retry&&(error.productReadMessage||[401,403,409].includes(error.status)))throw error;
        value=error.partialValue;
      }
      const failed=!value||!Object.keys(value).length;
      const reply=await save({group,observedAt,...(failed?{failed:true}:{value}),...(retry?{retry}:{})});
      if(retry==='limited'||retry==='blocked')return retry;
      if(!reply?.saved)return reply?.saved===false?'changed':'unconfirmed';
      const detail=value?.funds??value?.deposit_account;
      const denied=retry==='denied'||(detail&&Object.values(detail).includes('denied'));
      // A status lookup confirms storage, but does not return the partial flag.
      const partial=failed||reply.partial||denied||parts?.some(part=>{
        if(part==='deposit')return !value.deposit_account;
        const field=part.replace('deposit_','');
        const data=group==='funds'?detail:value;
        return data?.[part]===undefined||detail?.[field+'_error']||data?.[field+'_capped'];
      });
      if(parts)updates.push(partial?group+'Partial':group);
      if(denied)status='denied';
      else if(status==='metrics'&&partial)status='partial';
    }
    return status;
  }
  return {reconcile,run};
}
