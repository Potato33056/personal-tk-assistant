import {operationsShopKey} from './operations-model.js';
import {merchantPause} from './operations-metric-sync.js';

export const unreadAlarm='operations-customer-unread';
export const unreadRecovery=unreadAlarm+'-recovery';
const task={task:'customerUnread',unreadVersion:1};
const minute=60000;
const uncertain=()=>new TypeError('客户未读数回执待核对。');

// A single receipt belongs to a site and a binding. Only its coordinates
// survive a worker restart, never the count, merchant response or credential.
export function createUnreadSync({chrome,request,read}){
  const local=chrome.storage.local;
  let negotiated;
  async function supported(connection,now){
    if(connection.unreadVersion===1)return true;
    if(negotiated?.credential!==connection.credential||negotiated.retryAt<=now()){
      const probe=request(connection,'health?unreadVersion=1').then(reply=>reply?.unreadVersion===1);
      const check={credential:connection.credential,probe};
      negotiated=check;
      probe.then(ok=>{if(!ok)check.retryAt=now()+5*minute;},()=>{if(negotiated===check)negotiated=undefined;});
    }
    return negotiated.probe;
  }
  return async function runShort({connection,bound,now,recover,resumeMetrics}){
    if(!await supported(connection,now))return;
    const {bindingKey,sellerId,origin,region}=bound.shop;
    const key=operationsShopKey(bound.shop);
    const scope={...task,bindingKey,key};
    const marker='operationsUnreadReceipt:'+JSON.stringify([connection.origin,connection.username,bindingKey,key]);
    const next=reply=>({nextSyncAt:reply.nextSyncAt});
    const send=async(route,body)=>{
      await bound.assertPage();
      const result=await request(connection,route,body);
      await bound.assertPage();
      return result;
    };
    const matches=(a,b)=>a?.autoId===b.autoId&&a?.sequence===b.sequence;
    async function confirm(ticket,reply){
      if(reply?.sequence!==ticket.sequence||typeof reply.saved!=='boolean')throw uncertain();
      if(!reply.saved&&reply.terminal!==true)return false;
      await bound.assertPage();
      if(!matches((await local.get(marker))[marker],ticket))throw uncertain();
      await local.remove(marker);
      return true;
    }
    await recover();
    const pending=(await local.get(marker))[marker];
    if(pending){
      const reply=await send('summary/status',{...scope,...pending});
      if(!await confirm(pending,reply)||reply.nextSyncAt>now())return next(reply);
    }
    // A legacy service expects "shop". It must not grant an ordinary lease
    // if the service was rolled back after this worker negotiated support.
    const grant=await send('auto/start',{...task,unreadShop:{bindingKey,sellerId,region,origin},
      ...(resumeMetrics?{resumeMetrics:true}:{})});
    if(grant?.skipped)return grant;
    const {autoId,sequence,expiresAt}=grant??{};
    if(grant?.unreadVersion!==1||typeof autoId!=='string'||!autoId||!Number.isSafeInteger(sequence)||
       sequence<1||!Number.isSafeInteger(expiresAt)||expiresAt<=now())throw uncertain();
    const ticket={autoId,sequence};
    const assertPage=async()=>{
      await bound.assertPage();
      if(now()>=expiresAt||!await chrome.permissions.contains({origins:[origin+'/*']}))
        throw Object.assign(new Error('客户未读数授权已失效。'),{scopeChanged:true});
    };
    // Time spent checking the final agent and merchant must not extend freshness.
    const observedAt=now();
    let value;
    try{
      await assertPage();
      const {count,scope:range,delaySeconds}=await read({...bound,assertPage});
      if(!Number.isSafeInteger(count)||count<0||!['shop','unknown'].includes(range))throw new Error('客户未读数无效。');
      value={count,scope:range,...(Number.isSafeInteger(delaySeconds)&&delaySeconds>0?{delaySeconds}:{})};
    }catch(error){
      if(error.scopeChanged)throw error;
      value={error:error.merchantStatus===401?'login':merchantPause(error)||'failed'};
    }
    await bound.assertCurrent();
    await assertPage();
    await local.set({[marker]:ticket});
    let reply;
    try{reply=await send('auto/finish',{...scope,...ticket,observedAt,...value});}
    catch(error){
      if(error.scopeChanged||[401,403,409].includes(error.status))throw error;
    }
    if(typeof reply?.saved!=='boolean'||reply.sequence!==sequence)
      reply=await send('summary/status',{...scope,...ticket});
    const pause=['blocked','login','limited'].includes(value.error)?value.error:undefined;
    if(!await confirm(ticket,reply)&&!reply.nextSyncAt)return {pause,nextSyncAt:now()+minute};
    return pause?{...next(reply),pause}:next(reply);
  };
}
