import {createHash,randomBytes} from 'node:crypto';
import {automaticBinding,pauseMetrics} from './auto-sync.mjs';

const minute=60000;
const invalid=()=>{throw Object.assign(new Error('未读统计请求无效。'),{status:400});};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Only the approved site snapshot goes to the website. A later failure keeps
// the last confirmed observation for reference, never as a current total.
export function publicUnread(item,bindingKey,at){
  if(!item?.status||item.bindingKey!==bindingKey)return;
  const {value,attemptedAt,nextSyncAt}=item;
  const expired=item.status==='ok'&&!(value?.expiresAt>at);
  return {...value,status:expired?'stale':item.status,attemptedAt,...(nextSyncAt?{nextSyncAt}:{})};
}

// Include membership generations even if the same site was removed and restored
// between two polls. The digest is not a credential or a grant to read a shop.
export function unreadVersion(session,items){
  items.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
  return digest([session,items.map(({key,bindingKey,revision})=>[key,bindingKey,revision])])+'.'+
    digest(items.map(item=>item.customerUnread));
}

export async function unreadOverview(db,session,previous,now,sellerGrant){
  const {rows}=await db.query(`SELECT s.shop_key,g.binding_key,g.revision,s.metric_sync->'customerUnread' AS unread
    FROM operations_shops s JOIN (
      SELECT l.shop_key,min(b.binding_key) AS binding_key,min(b.revision) AS revision FROM operations_binding_sites l
      JOIN operations_bindings b USING(binding_key) WHERE NOT b.revoked
      GROUP BY l.shop_key HAVING count(*)=1 AND NOT bool_or(b.shelved)
    ) g USING(shop_key)`);
  const at=now();
  const items=rows.filter(row=>sellerGrant(row.binding_key)).map(row=>({
    bindingKey:row.binding_key,revision:row.revision,
    key:row.shop_key,customerUnread:publicUnread(row.unread,row.binding_key,at)
  }));
  const version=unreadVersion(session,items);
  if(version===previous)return {version,now:at,unchanged:true};
  return {version,now:at,shops:items.map(({key,customerUnread})=>({key,customerUnread}))};
}

// Ordinary leases may last an hour. Only the row lock used to validate the
// live grant and update its clocks is shared with these minute-long tickets.
async function lockSite(tx,key,bindingKey){
  const binding=await automaticBinding(tx,key,bindingKey);
  if(binding.skipped)return binding;
  const {rows:[site]}=await tx.query('SELECT metric_sync FROM operations_shops WHERE shop_key=$1 FOR UPDATE',[key]);
  if(!site)return {skipped:'unbound'};
  const state=site.metric_sync??{};
  if(state.customerUnread?.bindingKey!==bindingKey)state.customerUnread={bindingKey};
  return {revision:binding.revision,state};
}

export async function reserveUnread(tx,key,bindingKey,deviceId,deviceDigest,now,resume){
  const {revision,state,skipped}=await lockSite(tx,key,bindingKey);
  if(skipped)return {skipped};
  const item=state.customerUnread,at=now();
  if(state.limitedUntil>at)return {skipped:'limited',nextSyncAt:state.limitedUntil};
  if(state.blocked&&!resume)return {skipped:'blocked'};
  if(item.ticket?.expiresAt>at)return {skipped:'busy',nextSyncAt:item.ticket.expiresAt};
  const wait=item.waits?.[deviceId];
  if(wait?.until>at)return {skipped:wait.reason,nextSyncAt:wait.until};
  if(!item.restricted&&item.nextSyncAt>at)return {skipped:'interval',nextSyncAt:item.nextSyncAt};
  if(resume)delete state.blocked;
  const {rows:[row]}=await tx.query("SELECT nextval('operations_summary_sequence') AS sequence");
  const ticket={autoId:randomBytes(16).toString('base64url'),sequence:Number(row.sequence),expiresAt:at+minute};
  item.ticket={...ticket,deviceId,deviceDigest,revision};
  item.attemptedAt=at;
  await tx.query('UPDATE operations_shops SET metric_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(state)]);
  return {unreadVersion:1,...ticket};
}

function readSnapshot(input,item,at){
  const {observedAt,count,scope,error,delaySeconds=60}=input;
  const period=Math.max(minute,delaySeconds*1000);
  if(!Number.isSafeInteger(delaySeconds)||delaySeconds<=0||!Number.isSafeInteger(at+period*3))invalid();
  if(error!==undefined){
    if(!['denied','blocked','limited','login','failed'].includes(error)||count!==undefined||scope!==undefined)invalid();
    return {period,error};
  }
  if(!Number.isSafeInteger(count)||count<0||!['shop','unknown'].includes(scope)||
     !Number.isSafeInteger(observedAt)||observedAt<=0||observedAt<item.attemptedAt-30000||
     observedAt>at+30000||observedAt<item.value?.observedAt)invalid();
  const stamp=Math.min(observedAt,at);
  return {period,value:{count,scope,observedAt:stamp,confirmedAt:at,expiresAt:stamp+period*3}};
}

export async function finishUnread(tx,input,deviceDigest,now,statusOnly){
  const {key,bindingKey,autoId,sequence}=input;
  if(typeof key!=='string'||!key||typeof bindingKey!=='string'||!bindingKey||
     typeof autoId!=='string'||!autoId||!Number.isSafeInteger(sequence)||sequence<1)invalid();
  const {state,revision}=await lockSite(tx,key,bindingKey);
  const at=now(),item=state?.customerUnread;
  const matches=t=>t?.autoId===autoId&&t.sequence===sequence&&t.deviceDigest===deviceDigest&&t.revision===revision;
  const signature=digest([input.observedAt,input.count,input.scope,input.delaySeconds,input.error]);
  if(matches(item?.receipt)){
    if(!statusOnly&&item.receipt.signature!==signature)invalid();
    return {saved:true,sequence,nextSyncAt:item.receipt.nextSyncAt};
  }
  const ticket=item?.ticket;
  if(!matches(ticket)||ticket.expiresAt<=at||state.blocked||state.limitedUntil>at)
    return {saved:false,sequence,terminal:true,nextSyncAt:state?.limitedUntil>at?state.limitedUntil:at};
  if(statusOnly)return {saved:false,sequence,terminal:false,nextSyncAt:ticket.expiresAt};
  const {period,value,error}=readSnapshot(input,item,at);
  const paused=['limited','blocked','login'].includes(error);
  delete item.ticket;
  item.failures=error==='failed'?Math.min(3,(item.failures??0)+1):0;
  const retry=item.failures?[1,2,5][item.failures-1]*minute:0;
  item.nextSyncAt=at+Math.max(period,retry);
  const restricted=error==='denied'||value?.scope==='unknown';
  item.restricted=restricted;
  // A limited role must not evict a different profile's verified count or
  // prevent that profile from renewing it. Its own wait still applies.
  const keepShop=restricted&&item.value?.scope==='shop'&&item.sourceDevice!==ticket.deviceId;
  if(error&&!keepShop)item.status=error;
  if(paused){
    pauseMetrics(state,error==='login'?'blocked':error,at);
    if(state.blocked)delete item.nextSyncAt;
    else item.nextSyncAt=state.limitedUntil=Math.max(state.limitedUntil,item.nextSyncAt);
  }
  if(restricted){
    if(error==='denied')item.nextSyncAt=Math.max(item.nextSyncAt,at+15*3600000);
    item.waits??={};
    for(const [id,wait] of Object.entries(item.waits))if(wait.until<=at)delete item.waits[id];
    item.waits[ticket.deviceId]={until:item.nextSyncAt,reason:error??'interval'};
  }
  if(value&&!keepShop){
    if(value.scope==='shop'||item.value?.scope!=='shop'){
      item.value=value;
      item.sourceDevice=ticket.deviceId;
      item.status=value.scope==='shop'?'ok':'unknown';
    }else item.status='unknown';
  }
  const nextSyncAt=item.nextSyncAt;
  item.receipt={autoId,sequence,deviceDigest,revision,nextSyncAt,signature};
  await tx.query(`UPDATE operations_shops SET metric_sync=$2,
    auto_sync=CASE WHEN $3::boolean THEN NULL ELSE auto_sync END WHERE shop_key=$1`,[key,JSON.stringify(state),paused]);
  return {saved:true,sequence,nextSyncAt};
}
