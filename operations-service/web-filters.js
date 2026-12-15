import {operationsTimestamp} from '../src/operations-model.js';
import {shopState} from '../src/operations-ui.js';
import {healthCountryName} from '../src/shop-health-model.js';
import {healthScore, operatingStatus, orderLimits, webMetrics} from './web-metrics.js';
import {financeScope} from './web-money.js';
import {demoRates} from './web-demo.js';

export const pages = {home:'数据大盘', intro:'功能介绍', shops:'店铺管理', health:'健康与评价',
  deposits:'保证金管理', funds:'在途资金', violations:'违规记录'};
export const pathFor = page => page === 'home' ? '/tk' : '/tk/' + page;
export const regionName = shop => healthCountryName(shop.region) || '—';
export const pageSize = 20;
const common = ['keyword', 'region', 'status'];
const finance = ['shop','currency','closed','shelf','sort','size'];
const fields = {home:[...common,'groupSort','groupDirection'], intro:[], shops:[...common,'shop','tag','shelved'], health:[...common,'shop','unreplied','kind','sort'],
  deposits:[...finance,'issue','withdraw','direction','groupSort','groupDirection'], funds:finance,
  violations:[...common,'shop','period','appeal','dueDays','kind','reason','punishment','sort','storeQuery','unreplied','storeKind']};
const day = 86400000;
const paramName = key => key === 'period' ? 'days' : key;
export const appealOptions = ['未申诉','申诉中','申诉成功','申诉失败（可再申诉）','申诉失败（不可再申诉）','已过期','无需申诉'];
export const isPending = record => ['未申诉','申诉中','申诉失败（可再申诉）','可再次申诉'].includes(record.appeal_status_label);
export const isSevere = record => record.type === '严重违规';
export const appealLabel = record => record.appeal_status_label || (record.appeal_status == null ? '—' : '代码 ' + record.appeal_status);
export const officialName = shop => shop.summary?.identity?.value?.shop_name || shop.name || shop.sellerId || '—';
export const shopName = shop => shop.remark || officialName(shop);
export const shopCode = shop => shop.summary?.identity?.value?.shop_code || shop.shopCode;
export const records = (shop,type) => shop.snapshot?.[type]?.records || [];
const number = value => Number.isFinite(value) ? value : -Infinity;
const time = (record,key) => operationsTimestamp(record[key]);
const contains = (term, values) => !term || values.some(v => v != null && String(v).toLowerCase().includes(term));

export function readView(url) {
  const page = Object.keys(pages).find(key => pathFor(key) === url.pathname) || 'home';
  const view = {page, index: Math.max(1, Math.trunc(Number(url.searchParams.get('page'))) || 1)};
  for (const key of fields[page]) view[key] = (url.searchParams.get(paramName(key)) || '').trim();
  if (page === 'shops' && view.shelved !== '1') view.shelved = '';
  if (page === 'violations') {
    if (!['3','30'].includes(view.dueDays)) view.dueDays = '';
    if (!['7','30','90'].includes(view.period)) view.period = '';
    if (view.dueDays) view.sort = 'deadline';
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
  const rows = due.filter(({record:r}) => {
    const created = time(r,'create_time');
    if (view.period && !(created > 0 && created >= now - Number(view.period) * day && created <= now)) return false;
    if (view.kind === 'severe' && !isSevere(r)) return false;
    if (view.appeal === 'pending' ? !isPending(r) : view.appeal && appealLabel(r) !== view.appeal) return false;
    if (view.punishment && r.punishment !== view.punishment || view.reason && r.reason !== view.reason) return false;
    return contains(term, [r.type, r.reason, r.product_id, r.record_id]);
  });
  return rows.sort(({record:a},{record:b}) => view.sort === 'deadline' || view.dueDays
    ? (time(a,'appeal_deadline') || Infinity) - (time(b,'appeal_deadline') || Infinity)
    : time(b,'create_time') - time(a,'create_time'));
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
  if (['deposits','funds'].includes(view.page)) return financeScope(shops,view,now,demo ? demoRates : undefined);
  const term = (view.page === 'violations' ? view.storeQuery : view.keyword)?.toLowerCase();
  const selected = shops.filter(shop => {
    if (view.shop && shop.key !== view.shop || view.region && shop.region !== view.region) return false;
    if (view.status && shopState(shop) !== view.status) return false;
    if (view.tag === 'banned' && operatingStatus(shop) !== 3) return false;
    if (view.tag === 'order_limited' && (shop.ignored || !orderLimits(shop).relevant)) return false;
    const storeKind = view.page === 'health' ? view.kind : view.storeKind;
    if (storeKind === 'severe' && !records(shop,'violations').some(isSevere)) return false;
    return contains(term, [shop.name, shop.remark, officialName(shop), shopCode(shop), shop.shopCode, shop.sellerId, shop.region, regionName(shop)]);
  });
  let metrics = webMetrics(selected, now);
  let stores = selected;
  const byStore = new Map(selected.map(shop => [shop.key, {reviews:[],unreplied:[]}]));
  for (const {shop,record} of metrics.negative) byStore.get(shop.key).reviews.push(record);
  for (const {shop,record} of metrics.unreplied) byStore.get(shop.key).unreplied.push(record);
  if (view.unreplied === '1') {
    stores = selected.filter(shop => metrics.reviewStores.has(shop.key));
    metrics = webMetrics(stores, now);
  }
  if (view.page === 'health') {
    const value = shop => {
      const score = healthScore(shop)?.value;
      if (view.sort === 'health_asc') return Number.isFinite(score) ? -score : -Infinity;
      return number(score);
    };
    stores.sort((a,b) => value(b) - value(a));
  }
  // The shelf tabs switch lists only. Keep the four metrics on the same site scope.
  const rows = view.page === 'violations' ? filterViolations(metrics, view, now) :
    view.page === 'shops' ? stores.filter(shop => (shop.shelved === true) === (view.shelved === '1')) : stores;
  const total = rows.length, pageCount = Math.max(1, Math.ceil(total/pageSize));
  view.index = Math.min(view.index || 1, pageCount);
  const visible = rows.slice((view.index-1)*pageSize, view.index*pageSize);
  return {view, shops, stores, rows, visible, total, pageCount, metrics, byStore, now};
}

export function latestViolation(shop) {
  return records(shop,'violations').reduce((latest,r) => Math.max(latest,time(r,'create_time')),0);
}
