import {createHash} from 'node:crypto';
import {normalizeProductStats} from '../src/operations-product-values.js';
import {liveAuto,pauseMetrics,performanceWindow} from './auto-sync.mjs';

const hour=3600000;
const invalid=()=>{throw Object.assign(new Error('商品经营日期、指标或目录不完整。'),{status:400});};
const changed=()=>{throw Object.assign(new Error('商品目录或读取授权已变化。'),{status:409});};

// The automatic range is the browser's observation date and the previous
// seven calendar dates. Compute the day difference without DST arithmetic.
function period({dateRange,timeZone,observedAt}) {
  if(!Array.isArray(dateRange)||dateRange.length!==2||typeof timeZone!=='string'||!timeZone||
     dateRange.some(day=>typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)))invalid();
  let parts;
  try{
    parts=new Intl.DateTimeFormat('en',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(observedAt);
  }catch{invalid();}
  const {year,month,day}=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  const start=new Date(Date.UTC(+year,+month-1,+day-7)).toISOString().slice(0,10);
  if(dateRange[0]!==start||dateRange[1]!==[year,month,day].join('-'))invalid();
  return {dateRange,timeZone,observedAt};
}

function readings(items,expected) {
  if(!Array.isArray(items)||items.length!==expected)invalid();
  const ids=new Set();
  return items.map(row=>{
    const {product_id,stats}=row??{};
    if(typeof product_id!=='string'||!/^\d{1,32}$/.test(product_id)||ids.has(product_id)||
        !stats||typeof stats!=='object'||Array.isArray(stats))invalid();
    ids.add(product_id);
    return {product_id,stats:normalizeProductStats(stats)};
  });
}

// Called in productSync's session and site transaction. Insights do not
// participate in catalog replacement and never mark a product as removed.
export async function productPerformance(tx,action,input,site,run,deviceDigest,at) {
  const {key,bindingKey,autoId,sequence,observedAt,retry,failed=false}=input;
  const state=site.metric_sync??{},lease=site.auto_sync;
  const prior=state.performance?.bindingKey===bindingKey?state.performance:undefined;
  const same=prior&&prior.deviceDigest===deviceDigest&&prior.autoId===autoId;
  if(action==='performance-status')return same&&prior.sequence===sequence?prior.result:{saved:false};
  if(!liveAuto(lease,autoId,deviceDigest,at,'performanceEnabled',bindingKey))changed();
  const gate=performanceWindow(run,site.count,prior,bindingKey,at,lease.loginRefresh&&state.login?.performance,site.summary_request);
  if(action==='performance-ids'){
    if(state.blocked||state.limitedUntil>at)return {skip:'disabled'};
    if(gate.skip)return gate;
    const {rows}=await tx.query('SELECT product_id FROM operations_products WHERE shop_key=$1 AND NOT removed ORDER BY product_id',[key]);
    if(rows.length!==run.expected)return {skip:'incomplete'};
    lease.performanceSequence=Number(run.sequence);
    await tx.query('UPDATE operations_shops SET auto_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(lease)]);
    return {sequence:lease.performanceSequence,product_ids:rows.map(x=>x.product_id)};
  }

  if(!Number.isSafeInteger(sequence)||sequence!==lease.performanceSequence||sequence!==Number(run?.sequence)||
      typeof failed!=='boolean'||!Number.isSafeInteger(observedAt)||observedAt<=0||observedAt>at+60000||
      observedAt<lease.expiresAt-hour-60000||!['blocked','limited','denied',undefined].includes(retry)||
      (failed?input.items!==undefined:retry!==undefined))invalid();
  // A fresh device grant cannot roll a verified reporting period backwards.
  // Accept a failure receipt so the worker can still schedule its retry.
  if(!failed&&observedAt<prior?.observedAt)invalid();
  const range=failed?null:period(input);
  const rows=failed?null:readings(input.items,run.expected);
  const digest=createHash('sha256').update(JSON.stringify([observedAt,range,rows,retry])).digest('hex');
  if(same){
    if(prior.sequence!==sequence||prior.digest!==digest)changed();
    return prior.result;
  }
  if(gate.skip||state.blocked||state.limitedUntil>at)changed();

  let present=0;
  if(rows){
    const ids=rows.map(row=>row.product_id);
    const result=await tx.query('SELECT COUNT(*) AS n FROM operations_products WHERE shop_key=$1 AND NOT removed AND product_id=ANY($2::text[])',[key,ids]);
    if(Number(result.rows[0].n)!==rows.length)invalid();
    present=rows.filter(row=>Object.keys(row.stats).length>0).length;
    if(present){
      // Replace only after every ID has matched. Sparse rows keep their missing
      // fields. A completely empty analytics response retains the last period.
      await tx.query(`UPDATE operations_products p SET performance=$2::jsonb||jsonb_build_object('stats',entry->'stats')
        FROM jsonb_array_elements($3::jsonb) entry
        WHERE p.shop_key=$1 AND NOT p.removed AND p.product_id=entry->>'product_id'`,[key,JSON.stringify({...range,bindingKey}),JSON.stringify(rows)]);
    }
  }
  const partial=present<run.expected;
  const failures=failed&&retry!=='denied'?Math.min((prior?.failures??0)+1,4):0;
  const next=retry==='blocked'?at:retry==='limited'?at+hour:
    failures?at+[5,15,30,60][failures-1]*60000:at+20*hour;
  const result={saved:true,...(partial?{partial:true}:{}),...(retry==='blocked'?{}:{nextSyncAt:next})};
  pauseMetrics(state,retry,at);
  if(state.login)delete state.login.performance;
  state.performance={bindingKey,autoId,sequence,deviceDigest,digest,result,at:next,failures,partial,
    observedAt:present?observedAt:prior?.observedAt,...(failed?{failedAt:at}:present?{}:{emptyAt:at})};
  await tx.query('UPDATE operations_shops SET metric_sync=$2 WHERE shop_key=$1',[key,JSON.stringify(state)]);
  return result;
}
