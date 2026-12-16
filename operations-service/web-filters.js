import {operationsTimestamp, appealStatusText} from '../src/operations-model.js';
import {shopState} from '../src/operations-ui.js';
import {healthCountryName} from '../src/shop-health-model.js';
import {hasOperatingLabels, healthScore, linkCount, orderLimits, storeLabels, webMetrics} from './web-metrics.js';
import {depositRow, financeScope} from './web-money.js';
import {demoFinanceScope} from './web-demo-finance.js';

export const pages = {home:'数据大盘', intro:'功能介绍', shops:'店铺管理', health:'健康与评价',
  deposits:'保证金管理', funds:'在途资金', violations:'违规记录',products:'侵权商品',keywords:'侵权词库','penalty-library':'判罚库与品牌词',
  selection:'TK截流选品',ads:'TikTok 广告','ads/rules':'自动规则','ads/publish':'发布到 TikTok','ads/bc':'商务中心'};
export const restrictedPages = new Set(['selection','ads','ads/rules','ads/publish','ads/bc']);
export const pathFor = page => page === 'home' ? '/tk' : '/tk/' + page;
export const regionName = shop => healthCountryName(shop.region) || '—';
export const pageSize = 20;
export const listSizes = [pageSize,50,100];
const common = ['keyword', 'region', 'status'];
const finance = ['shop','currency','closed','shelf','sort','size'];
const sortable = ['sort','direction','size'];
const fields = {home:[...common,'groupSort','groupDirection'], intro:[], shops:[...common,'shop','tag','shelved',...sortable], health:[...common,'shop','unreplied','kind',...sortable],
  deposits:[...finance,'issue','withdraw','direction','groupSort','groupDirection'], funds:finance,
  products:['keyword','shop','tab','penalized','include','removed','level',...sortable],
  keywords:['keyword','audience','audit','size'],'penalty-library':['keyword','region','status',...sortable],
  selection:[],ads:[],'ads/rules':[],'ads/publish':['tab'],'ads/bc':[],
  violations:[...common,'shop','period','appeal','dueDays','kind','reason','punishment',...sortable,'storeQuery','unreplied','storeKind']};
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
export const isSevere = record => record.type === '严重违规';
export const officialName = shop => shop.summary?.identity?.value?.shop_name || shop.name || shop.sellerId || '—';
export const shopName = shop => shop.remark || officialName(shop);
export const shopCode = shop => shop.summary?.identity?.value?.shop_code || shop.shopCode;
export const records = (shop,type) => shop.snapshot?.[type]?.records || [];
// Exact examples visible together on the original site. Keep other text
// verbatim, including unseen point values. Numeric codes have no dictionary.
const penaltyNames = new Map([
  ['商品曝光度降低','降曝光'],['店铺曝光度降低','降曝光'],
  ['店铺联盟计划已取消','联盟取消'],['每日订单创建数量已受限','限单'],
  ['暂停资金提现功能','资金提现冻结'],['通知：未产生违规处罚。','仅通知'],
  ...[2,3,4,6,15,50].map(n=>['AHR 违规分：'+n+' 分','违规扣分'])
]);
const combinedPenalties = new Map([
  ['每日订单创建数量已受限；店铺曝光度降低；暂停资金提现功能；活动权限已暂停',['降曝光','限单','资金提现冻结','其他处罚']],
  ['店铺订单已取消；关店；暂停资金提现功能',['关店/店铺暂停','资金提现冻结','其他处罚']],
  ['店铺联盟计划已取消；商品冻结；AHR 违规分：50 分',['商品冻结','联盟取消','违规扣分']]
]);
const penaltyParts = record=>String(record.punishment||'').split(/[；;\n]+/).map(t=>t.trim()).filter(Boolean);
export function punishments(record) {
  const parts=penaltyParts(record);
  const combined=combinedPenalties.get(parts.join('；'));
  return combined ? [...combined] : [...new Set(parts.map(part=>penaltyNames.get(part)||part))];
}
export function matchesPenalty(record,value) {
  return record.punishment===value || punishments(record).includes(value) || penaltyParts(record).includes(value);
}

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
export const completeSection = section => Array.isArray(section?.records) && section.complete !== false && !(section.total > section.records.length);
export const completeAppeals = section => completeSection(section) && section.records.every(knownAppeal);
const time = (record,key) => operationsTimestamp(record[key]);
const contains = (term, values) => !term || values.some(v => v != null && String(v).toLowerCase().includes(term));

export function readView(url) {
  const page = Object.keys(pages).find(key => pathFor(key) === url.pathname) || 'home';
  const view = {page, index: Math.max(1, Math.trunc(Number(url.searchParams.get('page'))) || 1)};
  for (const key of fields[page]) view[key] = (url.searchParams.get(paramName(key)) || '').trim();
  if (['shops','health','violations'].includes(page) && !listSizes.some(n=>String(n)===view.size)) view.size='';
  if (page === 'shops' && view.shelved !== '1') view.shelved = '';
  if (page === 'ads/publish' && !['data','accounts'].includes(view.tab)) view.tab='';
  if (page === 'violations') {
    view.appeal = shortLabel(view.appeal);
    if (!['3','30'].includes(view.dueDays)) view.dueDays = '';
    if (!['7','30','90'].includes(view.period)) view.period = '';
    if (view.dueDays && !view.direction && view.sort!=='created') view.sort = 'deadline';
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

function filterViolations(metrics, view, now) {
  const term = view.keyword?.toLowerCase();
  const due = view.dueDays === '3' ? metrics.due3 : view.dueDays === '30' ? metrics.due30 : metrics.violations;
  // The seller snapshot can omit the product number. Only the verified
  // links on this same site may supply it. Never join sites by ticket ID.
  const matches=new Map();
  const rows = due.filter(({record:r,shop}) => {
    const created = time(r,'create_time');
    if (view.period && !(created > 0 && created >= now - Number(view.period) * day && created <= now)) return false;
    if (view.kind === 'severe' && !isSevere(r)) return false;
    if (view.appeal === 'pending' ? !isPending(r) : view.appeal && appealFilterLabel(r) !== shortLabel(view.appeal)) return false;
    if (view.punishment && !matchesPenalty(r,view.punishment))return false;
    if (view.reason && r.reason !== view.reason) return false;
    if(contains(term, [r.type, r.violation_type, r.reason, r.product_id, r.record_id]))return true;
    if(r.product_id || !shop.penaltyProducts?.length)return false;
    if(!matches.has(shop))matches.set(shop,new Set(shop.penaltyProducts
      .filter(p=>contains(term,[p.product_id])).map(p=>p.record_id)));
    return matches.get(shop).has(r.record_id);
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
function sortStores(rows,view,byStore) {
  const health = view.page==='health';
  if (!health && view.page!=='shops') return rows;
  const score = shop=>healthScore(shop)?.value;
  const available = health ? {health:score, violations:s=>s.snapshot?.violations?.records?.length,
    reviews:s=>s.snapshot?.reviews?.records ? byStore.get(s.key)?.reviews.length : null, latest:s=>latestViolation(s) || null} :
    {health:score,links:linkCount,sps:s=>s.summary?.sps?.value?.sps_score,deposit:s=>depositRow(s).balance};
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
  return fresh?.bindingKey === binding.bindingKey && fresh.revision > binding.revision &&
    fresh.shelved !== binding.shelved && fresh.siteKeys.length === binding.siteKeys.length &&
    binding.siteKeys.every(key => fresh.siteKeys.includes(key));
}

export function websiteScope(shops, input, now = Date.now(), {demo=false}={}) {
  const view = {...input, shop:shopKey(shops,input.shop)};
  if (restrictedPages.has(view.page))return {view,now};
  if (['products','keywords','penalty-library'].includes(view.page)) return {shops,stores:shops,view,now,demo};
  if (['deposits','funds'].includes(view.page)) return demo ?
    demoFinanceScope(shops,view,now) : financeScope(shops,view,now);
  const term = (view.page === 'violations' ? view.storeQuery : view.keyword)?.toLowerCase();
  const byHistory=view.tag==='limit_records' || (view.tag==='order_limited' && !hasOperatingLabels(shops));
  const selected = shops.filter(shop => {
    // The public sample lists the shelved shop in the chooser only. Retain
    // account history until the behavior for populated shelved sites is known.
    if (demo && view.page === 'health' && shop.shelved) return false;
    if (view.shop && shop.key !== view.shop || view.region && shop.region !== view.region) return false;
    if (view.status && shopState(shop) !== view.status) return false;
    if (view.tag) {
      const tags = storeLabels(shop,demo);
      if (byHistory && (shop.ignored || !orderLimits(shop).relevant)) return false;
      if (view.tag === 'order_limited' && !byHistory && (shop.ignored || !tags.limited)) return false;
      if (view.tag === 'second_review' && !tags.second || view.tag === 'normal' && !tags.normal ||
          view.tag === 'banned' && !tags.banned || view.tag==='novice' && !tags.novice ||
          view.tag==='graduated' && tags.novice!==false ||
          view.tag==='accu' && !tags.accu || view.tag==='attention' && !tags.attention) return false;
    }
    return contains(term, [shop.name, shop.remark, officialName(shop), shopCode(shop), shop.shopCode, shop.sellerId, shop.region, regionName(shop)]);
  });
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
      const known = stores.some(s=>Array.isArray(s.snapshot?.violations?.records));
      healthGroups = {all:stores.length,severe:known || demo ? restricted.length : null};
    }
    if ((view.page === 'health' ? view.kind : view.storeKind) === 'severe') stores = restricted;
  }
  if (stores.length !== selected.length) metrics = webMetrics(stores, now);
  stores = sortStores(stores,view,byStore);
  // Management and violations keep their account totals while filtering the
  // list. All drill-downs, direct links and write targets retain their scope.
  const allMetrics = ['shops','violations'].includes(view.page) && stores.length !== shops.length ?
    webMetrics(shops,now) : metrics;
  const rows = view.page === 'violations' ? filterViolations(metrics, view, now) :
    view.page === 'shops' ? stores.filter(shop => (shop.shelved === true) === (view.shelved === '1')) : stores;
  const size = listSizes.find(n=>String(n)===view.size) || pageSize;
  const total = rows.length, pageCount = Math.max(1, Math.ceil(total/size));
  view.index = Math.min(view.index || 1, pageCount);
  const visible = rows.slice((view.index-1)*size, view.index*size);
  return {view, shops, stores, rows, visible, size, total, pageCount, metrics, allMetrics, healthGroups, byStore, now, demo};
}

export function latestViolation(shop) {
  return records(shop,'violations').reduce((latest,r) => Math.max(latest,time(r,'create_time')),0);
}
