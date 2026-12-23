import {operationsTimestamp, appealStatusText} from '../src/operations-model.js';
import {appealCodes,penaltyCodes} from './web-csv.js';
import {shopState} from '../src/operations-ui.js';
import {healthCountryName} from '../src/shop-health-model.js';
import {completeViolations, hasOperatingLabels, healthScore, lastSync, linkCount, lowScore, orderLimits, storeLabels, syncAge, webMetrics, violationRead} from './web-metrics.js';
import {depositRow, financeScope} from './web-money.js';
import {demoFinanceScope,demoRates} from './web-demo-finance.js';
import {catalogPageSizes,penaltyLookup} from './web-product-model.js';
import {isSevere,matchesPenalty,violationCategory} from './web-violation-groups.js';
export {isSevere,matchesPenalty,punishments} from './web-violation-groups.js';

export const pages = {home:'数据大盘', intro:'功能介绍', shops:'店铺管理', health:'健康与评价',
  deposits:'保证金管理', funds:'在途资金', violations:'违规记录',products:'侵权商品',keywords:'侵权词库','penalty-library':'判罚库与品牌词',
  selection:'星轨选品',ads:'TikTok 广告','ads/rules':'自动规则','ads/publish':'发布到 TikTok','ads/bc':'商务中心'};
export const restrictedPages = new Set(['selection','ads','ads/rules','ads/publish','ads/bc']);
export const pathFor = page => page === 'home' ? '/tk' : '/tk/' + page;
export const regionName = shop => healthCountryName(shop.region) || '—';
export const pageSize = 20;
export const listSizes = [pageSize,50,100];
const common = ['keyword', 'region', 'status'];
const finance = ['shop','currency','closed','shelf','sort','size'];
const sortable = ['sort','direction','size'];
const healthScope=['unreplied','storeKind'];
const fields = {home:[...common,'groupSort','groupDirection'], intro:[], shops:[...common,'shop','tag','shelved','sync',...sortable,...healthScope], health:[...common,'shop','unreplied','kind',...sortable],
  deposits:[...finance,...common,'issue','withdraw','direction','groupSort','groupDirection'], funds:finance,
  products:['keyword','shop','tab','penalized','include','removed','level',...sortable],
  keywords:['keyword','audience','audit','size'],'penalty-library':['keyword','region','status',...sortable],
  selection:[],ads:['advertiser','hang'],'ads/rules':[],'ads/publish':['tab'],'ads/bc':[],
  violations:[...common,'shop','period','appeal','dueDays','dueSoon','kind','reason','punishment',...sortable,'storeQuery',...healthScope]};
const day = 86400000;
const paramName = key => key === 'period' ? 'days' : key;
export const appealOptions = ['未申诉','申诉中','申诉成功','申诉失败（可再申诉）','申诉失败（不可再申诉）','已过期','无需申诉'];
// Filters use short labels. The drawer and the extension show the full text.
const shortLabels=new Map([['申诉失败（可以再次申诉）','申诉失败（可再申诉）'],
  ['申诉失败（无法再次申诉）','申诉失败（不可再申诉）']]);
const shortLabel = label => shortLabels.get(label) || label;
export const appealLabel = record => appealStatusText(record) || (record.appeal_status == null ? '—' : '代码 ' + record.appeal_status);
export const appealFilterLabel = record => shortLabel(appealLabel(record));
export const isPending = record => ['未申诉','申诉中','申诉失败（可再申诉）','可再次申诉'].includes(appealFilterLabel(record));
export const officialName = shop => shop.summary?.identity?.value?.shop_name || shop.name || shop.sellerId || '—';
export const shopName = shop => shop.remark || officialName(shop);
export const shopCode = shop => shop.summary?.identity?.value?.shop_code || shop.shopCode;
export const records = (shop,type) => shop.snapshot?.[type]?.records || [];
export const severityKnown = (shop,now) => completeViolations(shop,now) &&
  shop.snapshot.violations.records.every(row=>violationCategory(row)!=='类别待核对');

export function violationReasons(violations) {
  const counts=new Map();
  for(const {record} of violations) {
    const reason=String(record.reason??'');
    if(reason)counts.set(reason,(counts.get(reason)||0)+1);
  }
  return [...counts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b,'zh-CN'))
    .map(([reason,count])=>[reason,reason+'（'+count+'）']);
}
export const knownAppeal = record => appealOptions.includes(appealFilterLabel(record)) || isPending(record);
const time = (record,key) => operationsTimestamp(record[key]);
const contains = (term, values) => !term || values.some(v => v != null && String(v).toLowerCase().includes(term));

export function readView(url) {
  const page = Object.keys(pages).find(key => pathFor(key) === url.pathname) || 'home';
  const view = {page, index: Math.max(1, Math.trunc(Number(url.searchParams.get('page'))) || 1)};
  for (const key of fields[page]) view[key] = (url.searchParams.get(paramName(key)) || '').trim();
  if (['shops','health','violations'].includes(page) && !listSizes.some(n=>String(n)===view.size)) view.size='';
  if (page === 'shops' && view.shelved !== '1') view.shelved = '';
  if (page === 'shops' && !['stale','never'].includes(view.sync)) view.sync = '';
  if (['funds','deposits'].includes(page) && url.searchParams.getAll('shop').length>1) view.shop='invalid';
  if (page === 'health') {
    // Keep the original low-score shortcut selected in the dropdown.
    const pair=/^(health|violations|reviews|latest)_(asc|desc)$/.exec(view.sort);
    if(pair&&view.sort!=='health_asc') {
      view.sort=pair[1];
      view.direction=pair[2];
    }
  }
  if (page === 'penalty-library') {
    const country=(view.region||url.searchParams.get('country')||'').trim().toUpperCase();
    view.region=country==='*'||country==='GLOBAL'?'global':/^[A-Z]{2}$/.test(country)?country:'';
    view.keyword=view.keyword.slice(0,80);
    if(!['active','ignored'].includes(view.status))view.status='';
    const hits=/^hits_(asc|desc)$/.exec(view.sort);
    if(hits){view.sort='occurrences';view.direction=hits[1];}
    if(view.sort!=='occurrences')view.sort=view.direction='';
    if(!view.size)view.size=url.searchParams.get('pageSize')||'';
    if(!catalogPageSizes(page,view.size).some(n=>String(n)===view.size))view.size='';
  }
  if (page === 'shops') {
    const pair=/^(count|sps|health|deposit)_(asc|desc)$/.exec(view.sort);
    if (pair) {
      view.sort=pair[1]==='count'?'links':pair[1];
      view.direction=pair[2];
    }
  }
  if (page === 'ads/publish' && !['data','accounts'].includes(view.tab)) view.tab='';
  if (page === 'ads'&&view.advertiser&&(!/^\d+$/.test(view.advertiser)||url.searchParams.getAll('advertiser').length!==1))view.advertiser='invalid';
  if(page==='ads'&&url.searchParams.has('hang')&&(!/^\d{15,20}$/.test(view.hang)||
     url.searchParams.getAll('hang').length!==1||url.searchParams.has('advertiser')))view.hang='invalid';
  if (page === 'violations') {
    const label=(codes,value)=>[...codes].find(([,code])=>code===value)?.[0]||value;
    view.appeal = view.appeal==='actionable'?'pending':shortLabel(label(appealCodes,view.appeal));
    view.punishment=label(penaltyCodes,view.punishment);
    const days=Number(view.dueDays);
    view.dueDays=Number.isInteger(days)&&days>=1&&days<=90?String(days):'';
    if(view.dueDays||view.dueSoon!=='1')view.dueSoon='';
    if (!['7','30','90'].includes(view.period)) view.period = '';
    if(view.sort==='time_asc'){view.sort='created';view.direction='asc';}
    if(view.sort==='deadline_desc'){view.sort='deadline';view.direction='desc';}
  }
  return view;
}

export function pageUrl(page, input = {}) {
  const params = new URLSearchParams();
  for (const key of fields[page]) if (input[key]) params.set(paramName(key), input[key]);
  if (input.index > 1) params.set('page', input.index);
  return pathFor(page) + (params.size ? '?' + params : '');
}

// Never resolve an ambiguous seller ID to a different site. Internal links carry
// the full key. A plain seller ID from a direct link must identify just one shop.
function shopKey(shops, value) {
  if (!value || shops.some(shop => shop.key === value)) return value;
  const matches = shops.filter(shop => shop.sellerId === value);
  return matches.length === 1 ? matches[0].key : value;
}

// Only the public seven-day example was confirmed at minute precision.
// Real shop snapshots and other time ranges keep their original precision.
export function violationStart(now,days,demo) {
  const end=demo&&days===7?Math.floor(now/60000)*60000:now;
  return end-days*day;
}

function filterViolations(metrics, view, now, demo) {
  const start=violationStart(now,Number(view.period),demo);
  const term = view.keyword?.toLowerCase();
  const days=view.dueSoon==='1'?3:Number(view.dueDays);
  const due=days===3?metrics.due3:days===30?metrics.due30:days>=1&&days<=90?
    metrics.pending.filter(({record})=>time(record,'appeal_deadline')<=now+days*day):
    view.appeal==='pending'?metrics.pending:metrics.violations;
  // The seller snapshot can omit the product number. Only the verified
  // links on this same site may supply it. Never join sites by ticket ID.
  const matches=new Map();
  // The public record search also matches the store's original name,
  // remark and number. The country and ShopCode stay in their own filters.
  const shopMatches=new Map();
  const rows = due.filter(({record:r,shop}) => {
    const created = time(r,'create_time');
    if (view.period && !(created > 0 && created >= start && created <= now)) return false;
    if (view.kind === 'severe' && !isSevere(r)) return false;
    if (view.appeal && view.appeal!=='pending' && appealFilterLabel(r) !== shortLabel(view.appeal)) return false;
    if (view.punishment && !matchesPenalty(r,view.punishment))return false;
    if (view.reason && r.reason !== view.reason) return false;
    if(!term)return true;
    if(!shopMatches.has(shop))shopMatches.set(shop,contains(term,[officialName(shop),shop.remark,shop.sellerId]));
    if(shopMatches.get(shop))return true;
    if(contains(term, [r.type, r.violation_type, r.reason, r.product_id, r.record_id]) ||
        contains(term,[violationCategory(r)]))return true;
    if(r.product_id || !(shop.penaltyProducts?.length||shop.penaltyReferences?.length))return false;
    if(!matches.has(shop))matches.set(shop,penaltyLookup(shop).byRecord);
    return matches.get(shop).get(r.record_id)?.some(p=>contains(term,[p.product_id]));
  });
  const byDeadline = view.sort === 'deadline';
  const byCreation=sortBy(rows,row=>time(row.record,'create_time') || null,byDeadline?'desc':view.direction);
  if(!byDeadline)return byCreation;
  // Only future dates switch direction. Past dates run newest first, then
  // rows without a date. Eligibility belongs to the due filter, not sorting.
  const future=[],past=[],missing=[];
  const until=row=>time(row.record,'appeal_deadline');
  for(const row of byCreation) {
    const stamp=until(row);
    if(!stamp || !Number.isFinite(new Date(stamp).getTime()))missing.push(row);
    else if(stamp>now)future.push(row);
    else past.push(row);
  }
  return sortBy(future,until,view.direction||'asc').concat(sortBy(past,until,'desc'),missing);
}

// Keep ties in source order and unavailable values last in either direction.
export function sortBy(rows,read,direction) {
  const sign = direction==='asc'?1:-1;
  const pairs = rows.map(row=>({row,value:read(row)}));
  pairs.sort(({value:a},{value:b})=>a==null ? Number(b!=null) : b==null ? -1 : a===b ? 0 : (a<b?-1:1)*sign);
  return pairs.map(pair=>pair.row);
}
// Establish the public shop order before the stable sort for a chosen
// column. Nulls stay last, and ties use the same order even across pages.
export function byShopSync(rows) {
  const id = s => [s.sellerId ?? s.key,s.region].join('::');
  return [...rows].sort((a,b)=>lastSync(b)-lastSync(a)||id(a).localeCompare(id(b)));
}
function shopDeposits(rows,demo) {
  const entries = rows.map(s=>depositRow(s,demo ? demoRates : undefined));
  const currencies = new Set(entries.filter(r=>r.synced && r.balance!=null).map(r=>r.currency));
  const amounts = new Map(entries.map(r=>[r.shop,!r.synced || !r.currency ? null :
    currencies.size===1 ? r.balance : r.estimate]));
  return s=>amounts.get(s);
}
function sortStores(rows,view,byStore,demo) {
  const health = view.page==='health';
  if (!health && view.page!=='shops') return rows;
  if (!health) rows=byShopSync(rows);
  const score = shop=>healthScore(shop)?.value;
  // The public health sort uses the ordinary negative rate only to break
  // count ties. Zero fallbacks here do not change the displayed values.
  if(health&&view.sort==='reviews') {
    const byRate=sortBy(rows,s=>Number.isFinite(Number(s.basic_negative_review_rate))?
      Number(s.basic_negative_review_rate):0,view.direction);
    return sortBy(byRate,s=>byStore.get(s.key)?.reviews.length??0,view.direction);
  }
  const available = health ? {health:score, violations:s=>violationRead(s)?.records?.length??0,
    latest:s=>latestViolation(s) || null} :
    {health:score,links:linkCount,sync:s=>lastSync(s)||null,sps:s=>s.summary?.sps?.value?.sps_score,
      deposit:view.sort==='deposit' ? shopDeposits(rows,demo) : null};
  const read = Object.hasOwn(available,view.sort) ? available[view.sort] : health ? score : null;
  return read ? sortBy(rows,read,view.sort==='health_asc'?'asc':view.direction) : rows;
}

// Resolve the whole authorization before applying any site filters or pagination.
// Even an unmanageable second claim makes all sites on that binding read-only.
export function shelfTargets(shops, bindings) {
  const targets = new Map();
  if (!Array.isArray(bindings)) return targets;
  const sites = new Map(), grants = new Map(), owners = new Map();
  const add = (map, key, value) => map.set(key, map.has(key) ? null : value);
  for (const shop of shops) add(sites, shop.key, shop);
  for (const binding of bindings) {
    add(grants, binding?.bindingKey, binding);
    if (Array.isArray(binding?.siteKeys)) {
      for (const key of binding.siteKeys) add(owners, key, binding);
    }
  }
  for (const binding of grants.values()) {
    if (binding?.manageable !== true || typeof binding.bindingKey !== 'string' || !binding.bindingKey.trim() ||
        !Number.isSafeInteger(binding.revision) || binding.revision < 0 || typeof binding.shelved !== 'boolean' ||
        !Array.isArray(binding.siteKeys) || !binding.siteKeys.length) continue;
    if (!binding.siteKeys.every(key => typeof key === 'string' && key && owners.get(key) === binding &&
        sites.get(key)?.shelved === binding.shelved)) continue;
    const target = {binding, sites:binding.siteKeys.map(key => sites.get(key))};
    for (const key of binding.siteKeys) targets.set(key, target);
  }
  return targets;
}

export function shelfConfirmed(target, overview) {
  const {binding} = target;
  const fresh = shelfTargets(overview.shops, overview.bindings).get(binding.siteKeys[0])?.binding;
  // A second window may have restored and re-shelved the same sites.
  return fresh?.bindingKey === binding.bindingKey && fresh.revision === binding.revision + 1 &&
    fresh.shelved !== binding.shelved && fresh.siteKeys.length === binding.siteKeys.length &&
    binding.siteKeys.every(key => fresh.siteKeys.includes(key));
}

// Customer messages have their own scope and clock, independent of health and reviews.
export function customerUnreadCount(shop,customer){
  const value=shop.customerUnread;
  if(!Number.isFinite(customer?.now)||customer.offline||shop.shelved||value?.status!=='ok'||value.scope!=='shop'||
    !Number.isSafeInteger(value.count)||value.count<0||!Number.isSafeInteger(value.observedAt)||
    value.observedAt<=0||value.observedAt>customer.now||!Number.isSafeInteger(value.expiresAt)||
    value.expiresAt<=customer.now)return null;
  return value.count;
}

export function websiteScope(shops, input, now = Date.now(), {demo=false,quotes,customer}={}) {
  const view = {...input, shop:shopKey(shops,input.shop)};
  if(demo)customer=undefined;
  if(!customer&& !demo && shops.some(s=>s.customerUnread))customer={now};
  if(view.tag==='customer_unread'&&(view.shelved||!customer))view.tag='';
  // Public store links carry a seller ID. Only a unique match is a shortcut.
  // The picker uses a site key and must keep the user's current filters.
  if (view.page==='deposits' && view.shop!==input.shop && !view.withdraw) {
    if (['due','not_enough','payable'].includes(view.issue)) view.shop='';
    view.withdraw='all';
  }
  if (restrictedPages.has(view.page))return {view,now};
  if (['products','keywords','penalty-library'].includes(view.page)) return {shops,stores:shops,view,now,demo};
  const term = (view.page === 'violations' ? view.storeQuery : view.keyword)?.toLowerCase();
  const matchesStore=shop=>(!view.region||shop.region===view.region) && (!view.status||shopState(shop)===view.status) &&
    contains(term,[shop.name,shop.remark,officialName(shop),shopCode(shop),shop.shopCode,shop.sellerId,shop.region,regionName(shop)]);
  if (['deposits','funds'].includes(view.page)) {
    const sites=view.page==='deposits' && (view.region||term||view.status)?shops.filter(matchesStore):shops;
    if(demo)return demoFinanceScope(sites,view,now);
    const scope=financeScope(sites,view,now,quotes?.rates);
    if(quotes)scope.quotes=quotes;
    return scope;
  }
  const active=shops.filter(shop=>!shop.shelved);
  const byHistory=view.tag==='limit_records' || (view.tag==='order_limited' && !hasOperatingLabels(view.shelved?shops:active));
  const matched = shops.filter(shop => {
    if (view.shop && shop.key !== view.shop || !matchesStore(shop)) return false;
    if ((view.kind==='low' || view.storeKind==='low') && lowScore(shop,now)!==true) return false;
    if (view.page==='shops' && view.sync && syncAge(shop,now)!==view.sync) return false;
    if (view.tag) {
      if(view.tag==='customer_unread')return customerUnreadCount(shop,customer)>0;
      const tags = storeLabels(shop,demo,now);
      if (byHistory && (shop.ignored || !orderLimits(shop).relevant)) return false;
      if (view.tag === 'order_limited' && !byHistory && (shop.ignored || !tags.limited)) return false;
      if (view.tag === 'second_review' && !tags.second || view.tag === 'normal' && !tags.normal ||
          view.tag === 'banned' && !tags.banned || view.tag==='novice' && !tags.novice ||
          view.tag==='graduated' && tags.novice!==false ||
          view.tag==='accu' && !tags.accu || view.tag==='attention' && !tags.attention) return false;
    }
    return true;
  });
  // Management needs both tabs. Other pages count active sites, but a
  // deliberate drill-down to a bound site can still read its saved history.
  const history = !demo && ['health','violations'].includes(view.page) &&
    !!view.shop && matched.some(shop=>shop.shelved);
  const selected = view.page==='shops' || history ? matched : matched.filter(shop=>!shop.shelved);
  let metrics = webMetrics(selected, now);
  let stores = selected;
  const byStore = new Map(selected.map(shop => [shop.key, {reviews:[],unreplied:[]}]));
  for (const {shop,record} of metrics.negative) byStore.get(shop.key).reviews.push(record);
  for (const {shop,record} of metrics.unreplied) byStore.get(shop.key).unreplied.push(record);
  if (view.unreplied === '1') stores = selected.filter(shop => metrics.reviewStores.has(shop.key));
  // Health groups count sites after the shop/reply filters, before severity.
  // Work from the same deduplicated tickets as the cards and detail rows.
  let healthGroups;
  if (view.page === 'health' || view.storeKind === 'severe') {
    const severe = new Set(metrics.violations.filter(row=>isSevere(row.record)).map(row=>row.shop));
    const restricted = stores.filter(shop=>severe.has(shop));
    if (view.page === 'health') {
      const known = stores.length && stores.every(s=>severityKnown(s,now));
      healthGroups = {all:stores.length,severe:restricted.length || (known || demo ? 0 : null)};
    }
    if ((view.page === 'health' ? view.kind : view.storeKind) === 'severe') stores = restricted;
  }
  if (stores.length !== selected.length) metrics = webMetrics(stores, now);
  stores = sortStores(stores,view,byStore,demo);
  // Management and violations keep their account totals while filtering the
  // list. All drill-downs, direct links and write targets retain their scope.
  const allMetrics = ['shops','violations'].includes(view.page) &&
    (active.length!==stores.length || metrics.active!==stores.length) ? webMetrics(active,now) : metrics;
  const rows = view.page === 'violations' ? filterViolations(metrics, view, now, demo) :
    view.page === 'shops' ? stores.filter(shop => (shop.shelved === true) === (view.shelved === '1')) : stores;
  const size = listSizes.find(n=>String(n)===view.size) || pageSize;
  const total = rows.length, pageCount = Math.max(1, Math.ceil(total/size));
  view.index = Math.min(view.index || 1, pageCount);
  const visible = rows.slice((view.index-1)*size, view.index*size);
  return {view, shops, active, matched, stores, rows, visible, size, total, pageCount, metrics, allMetrics, healthGroups, byStore, now, demo, history,customer};
}

export function latestViolation(shop) {
  return (violationRead(shop)?.records||[]).reduce((latest,r) => Math.max(latest,time(r,'create_time')),0);
}
