// No database, cookies, files or network. Each grant sees only its bound sample
// sites. Never serialize a raw shop, snapshot, row or diagnostic from the UI.
import {operationsTimestamp,canStartAppeal} from '../src/operations-model.js';
import {demoShops,demoRates} from './web-demo.js';
import {demoCatalog} from './web-product-demo.js';
import {websiteScope,byShopSync,sortBy,officialName,shopCode,appealFilterLabel,violationReasons} from './web-filters.js';
import {shopBoard,healthScore,linkCount,storeLabels,reviewRow,syncAge,lastSync} from './web-metrics.js';
import {reviewOverview} from './web-overview.js';
import {riskSeries} from './web-charts.js';
import {isSevere,violationCategory,punishments} from './web-violation-groups.js';
import {currencyGroups,depositRow,money,toCny} from './web-money.js';
import {penaltyProductsFor,catalogView} from './web-product-model.js';
import {ReadFailure,appealFilter,kinds,penalties} from './read-contract.mjs';

const day=86400000;
const stamp=value=>operationsTimestamp(value)||null;
const decimal=value=>value==null?null:money(value,4).replaceAll(',','').replace('−','-');
const pick=(record,fields)=>Object.fromEntries(fields.split(' ').map(k=>[k,record[k]??null]));
const contains=(keyword,...values)=>!keyword||values.some(v=>String(v??'').toLowerCase().includes(keyword.toLowerCase()));
const matches=(q,s)=>contains(q.keyword,s.sellerId,officialName(s),s.remark);
const identity=s=>({shop_id:s.sellerId,region_code:s.region,name:officialName(s),remark:s.remark??null});
const dir=sort=>sort?.endsWith('_asc')?'asc':'desc';
const column=sort=>sort?.split('_')[0];
const view=(ctx,options)=>websiteScope(ctx.shops,options,ctx.now,{demo:true});

function page(rows,q,project) {
  const start=(q.page-1)*q.page_size;
  return {page:q.page,page_size:q.page_size,total:rows.length,items:rows.slice(start,start+q.page_size).map(project)};
}

export function readSample(now) {
  const shops=demoShops(now),catalog=demoCatalog(shops,now);
  for(const s of shops)s.penaltyProducts=penaltyProductsFor(s,catalog.ticketProducts,{demo:true});
  return {shops,catalog};
}
function ticket({shop,record:r}) {
  const products=(shop.penaltyProducts||[]).filter(p=>p.record_id===r.record_id);
  return {...identity(shop),...pick(r,'record_id reason punishment suggestion'),type:r.violation_type||r.type||null,
    category:violationCategory(r),penalties:punishments(r),appeal:appealFilterLabel(r),
    appeal_deadline:stamp(r.appeal_deadline),create_time:stamp(r.create_time),
    products:products.length?products.map(p=>pick(p,'product_id title')):r.product_id?[{product_id:r.product_id}]:[]};
}
function overview(ctx) {
  const scope=view(ctx,{page:'home'});
  const {metrics:m,stores}=scope;
  const finance=stores.map(s=>depositRow(s));
  const deposits=currencyGroups(finance.filter(r=>r.currency)).map(g=>({
    currency:g.currency,count:g.count,balance:decimal(g.balance),locked:decimal(g.locked)}));
  const board=shopBoard(ctx.shops,true,ctx.now);
  const result={shops:{...board,bound:ctx.shops.length,closed:m.closed},deposits,
    pending:{deposit_due:finance.filter(r=>r.needsTopUp).length,stale:board.stale,never:board.never}};
  if(!ctx.health) {
    delete result.shops.low;
    delete result.shops.knownScores;
    return result;
  }
  const series=riskSeries(scope);
  result.reviews=reviewOverview(scope);
  result.violations={total:m.violations.length,severe:m.violations.filter(r=>isSevere(r.record)).length,
    week:series.week.length,month:series.month.length,trend:series.daily,recent:series.recent.map(ticket)};
  Object.assign(result.pending,{due_3:m.due3.length,due_30:m.due30.length,unreplied:result.reviews.unread});
  return result;
}
function listShops(ctx,q) {
  const rows=byShopSync(ctx.shops).filter(s=>(q.shelved==='all'||Boolean(s.shelved)===(q.shelved==='only'))&&
    (!q.region||s.region===q.region.toUpperCase())&&(!q.sync||q.sync===syncAge(s,ctx.now))&&
    (matches(q,s)||contains(q.keyword,shopCode(s)))).map(s=>{
    const d=depositRow(s,demoRates);
    const labels=storeLabels(s,true);
    const tags=['normal','banned','novice','accu','attention'].filter(k=>labels[k]===true);
    if(labels.novice===false)tags.push('graduated');
    if(labels.second)tags.push('second_review');
    if(labels.limited)tags.push('order_limited');
    return {...identity(s),shop_code:shopCode(s)??null,tags,shelved:!!s.shelved,
      count:linkCount(s),sps:s.summary?.sps?.value?.sps_score??null,health:ctx.health?healthScore(s)?.value??null:null,
      deposit:decimal(d.balance),currency:d.currency??null,estimate:d.estimate,synced_at:lastSync(s)||null};
  }).filter(row=>!q.tag||row.tags.includes(q.tag));
  const key=column(q.sort)||'synced_at';
  return page(sortBy(rows,r=>key==='deposit'?r.estimate:r[key],dir(q.sort)),q,({estimate,...row})=>row);
}
function listHealth(ctx,q) {
  const scope=view({...ctx,shops:ctx.shops.filter(s=>matches(q,s))},{page:'health',kind:q.severe?'severe':'',
    unreplied:q.unreplied?'1':'',sort:column(q.sort),direction:dir(q.sort)});
  return page(scope.stores,q,s=>{
    const records=scope.metrics.violations.filter(row=>row.shop===s);
    const rows=scope.byStore.get(s.key),reviews=reviewRow(s,rows.reviews.length,true);
    const known=!!s.snapshot?.violations?.records;
    return {...identity(s),health:healthScore(s)?.value??null,violations:known?records.length:null,
      severe:known?records.filter(r=>isSevere(r.record)).length:null,
      reviews:s.snapshot?.reviews?.records?rows.reviews.length:null,rate:reviews.rate,
      unreplied:s.snapshot?.reviews?.records?rows.unreplied.length:null,
      recent:sortBy(records,r=>stamp(r.record.create_time),'desc').slice(0,q.recent_limit).map(ticket)};
  });
}
function listTickets(ctx,q) {
  const deadline=q.sort?.startsWith('deadline');
  const scope=view(ctx,{page:'violations',region:q.country?.toUpperCase(),period:q.days,appeal:appealFilter(q.appeal),
    punishment:penalties[q.punishment],reason:q.reason,sort:deadline?'deadline':'time',
    direction:q.sort==='deadline'?'asc':dir(q.sort)});
  const filtered=scope.rows.filter(({shop,record:r})=>{
    if(q.kind&&violationCategory(r)!==kinds[q.kind])return false;
    if(q.due_days) {
      const end=stamp(r.appeal_deadline);
      if(shop.ignored||!canStartAppeal(r)||end<=ctx.now||end>ctx.now+day*q.due_days)return false;
    }
    return matches(q,shop)||contains(q.keyword,r.type,r.violation_type,r.reason,r.record_id,r.product_id)||
      shop.penaltyProducts?.some(p=>p.record_id===r.record_id&&contains(q.keyword,p.product_id));
  });
  return {...page(filtered,q,ticket),reasons:violationReasons(filtered).map(([value])=>value)};
}

function listCatalog(ctx,q,brands) {
  const opts={paginate:rows=>({rows}),allPenalties:q.penalized===undefined};
  if(brands) {
    const result=catalogView(ctx.catalog,{page:'penalty-library',keyword:q.keyword,status:q.status,
      region:q.country?.toUpperCase(),sort:q.sort?'occurrences':'',direction:dir(q.sort)},opts);
    return page(result.rows,q,b=>({country:b.region,keyword:b.keyword,hits:b.occurrences,status:b.ignored?'ignored':'active'}));
  }
  const sites=new Map(ctx.shops.filter(s=>!s.shelved&&(!q.shop_id||s.sellerId===q.shop_id)).map(s=>[s.key,s]));
  const data={sites:[...sites.values()],products:ctx.catalog.products.filter(p=>sites.has(p.key))};
  const result=catalogView(data,{page:'products',keyword:q.keyword,tab:q.view,removed:q.state==='removed'?'1':'',
    penalized:q.penalized?'1':'',include:q.include_resolved?'1':'',level:q.level,sort:column(q.sort),direction:dir(q.sort)},opts);
  return page(result.rows,q,p=>{
    const shop=sites.get(p.key);
    // A platform ticket is independent of a comparison sample. Several
    // tickets may point to the same product without duplicating its row.
    const tickets=shop.penaltyProducts.filter(link=>link.product_id===p.product_id).map(link=>link.record_id);
    return {...identity(shop),...pick(p,'product_id title removed min_price max_price level'),
      created_at:stamp(p.create_time),reasons:p.reasons??[],penalized:!!p.penalty,
      penalty:p.penalty?{...pick(p.penalty,'record_id category reason punishment'),tickets}:null,
      comparison_samples:(p.samples||[]).map(r=>pick(r,'title region category reason punishment brand'))};
  });
}

function flows(rows,q,deposit) {
  const match=rows.filter(r=>r.shop.sellerId===q.shop_id&&r.shop.region===q.region_code);
  if(match.length!==1)throw new ReadFailure(404,'sample_site_unavailable','未找到唯一的已授权模拟站点。');
  const {shop,entry}=match[0];
  const list=deposit?entry?.value?.deposit_flows:entry?.value?.funds?.payouts;
  const fields=deposit?'flow_id flow_type flow_sub_type status currency create_time quote_amount payment_amount fee exchange_rate':
    'payment_id payment_status paid_at currency amount settle_currency settle_amount exchange_rate';
  return {...identity(shop),total:list?.length??null,items:list?.slice(0,q.limit).map(r=>pick(r,fields))??[]};
}
function payments(group) {
  if(group.count==null)return null;
  return {count:group.count,partial:!!(group.partial||group.incomplete),
    amounts:Array.from(group.currencies||[],([currency,amount])=>({currency,amount:decimal(amount)}))};
}
function listFinance(ctx,q,deposit) {
  const sort=deposit?'balance':q.sort==='payout_desc'?'current':dir(q.sort);
  const scope=view(ctx,{page:deposit?'deposits':'funds',withdraw:'all',sort});
  if(q.shop_id)return flows(scope.rows,q,deposit);
  if(!deposit) {
    const rows=scope.rows.filter(r=>contains(q.keyword,r.shop.sellerId,officialName(r.shop),shopCode(r.shop)));
    return page(rows,q,r=>({...identity(r.shop),shop_code:shopCode(r.shop)??null,currency:r.currency??null,
      transit:decimal(r.transit),current:payments(r.current),previous:payments(r.previous),synced_at:r.synced??null}));
  }
  const rows=scope.rows.filter(r=>matches(q,r.shop)&&(!q.issue||
    (q.issue==='due'?r.needsTopUp:q.issue==='payable'?r.due!=null:r.shortage)));
  const key=column(q.sort)||'balance';
  const amount=r=>({withdrawable:r.available,withdraw:r.recent,balance:r.balance,frozen:r.frozen})[key];
  const ordered=sortBy(rows,r=>key==='synced'?r.synced:toCny(amount(r),r.currency,demoRates),dir(q.sort));
  return page(ordered,q,r=>({...identity(r.shop),currency:r.currency??null,balance:decimal(r.balance),
    withdrawable:decimal(r.available),frozen:decimal(r.frozen),payable:decimal(r.payable),
    not_enough:r.account?.opened===true&&typeof r.account.enough==='boolean'?r.shortage:null,
    last_withdrawal:decimal(r.recent),withdrawn_at:stamp(r.last?.create_time),synced_at:r.synced??null}));
}

const routes={overview,shops:listShops,'shop-health':listHealth,violations:listTickets,
  products:(c,q)=>listCatalog(c,q,false),'brand-words':(c,q)=>listCatalog(c,q,true),
  deposits:(c,q)=>listFinance(c,q,true),funds:(c,q)=>listFinance(c,q,false)};
export function sampleResult(route,ctx,query) {
  if(!ctx.health&&['shop-health','violations'].includes(route))
    throw new ReadFailure(409,'tk_shop_health_disabled','请到运营中心的健康与评价页开启店铺健康统计。');
  return {sample:true,...routes[route](ctx,query)};
}
