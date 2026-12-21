import {parseSellerJson} from './seller-json.js';
import {isRateLimited} from './shop-health-adapter.js';

// Aurora 3.3.2 pluginPenaltyDetails. Only a supplied missing-products list
// defines the targets. The caller owns the account/shop scope and recent IDs.
const id = value => typeof value === 'string' ? value : Number.isSafeInteger(value) ? String(value) : '';
const list = value => Array.isArray(value) ? value : [];

export function penaltyPair(row) {
  const recordId = id(row?.record_id || ''), productId = id(row?.product_id);
  return /^\d{1,32}$/.test(recordId) && /^\d{6,32}$/.test(productId) ? {recordId,productId} : null;
}

export function planPenaltyDetails(missing, {scope, recentProductIds = new Set()} = {}) {
  if (!scope || missing?.enabled === false || !Array.isArray(missing?.records)) return null;
  const limit = Number(missing.query_limit);
  const maxRecords = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 200) : 20;
  const gap = Number(missing.query_gap_ms);
  const gapMs = Number.isFinite(gap) && gap > 0 ? Math.min(60000, Math.max(1000, gap)) : 3000;
  const groups = new Map();
  for (const row of missing.records) {
    const pair = penaltyPair(row);
    if (!pair || recentProductIds.has(pair.productId)) continue;
    const {recordId, productId} = pair;
    if (!groups.has(recordId)) {
      if (groups.size >= maxRecords) continue;
      groups.set(recordId, new Set());
    }
    groups.get(recordId).add(productId);
  }
  if (!groups.size) return null;
  const queries = Array.from(groups, ([recordId, products]) => ({scope, recordId, productIds: [...products]}));
  const batches = [];
  for (let i = 0; i < queries.length; i += 10) batches.push(queries.slice(i, i + 10));
  return {gapMs, batches};
}

// Aurora 3.3.2 violationRecordDetail. Keep only the first usable HTTPS URL.
function imageUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      url.href.length <= 1016 && /^[\x21-\x7e]+$/.test(url.href) ? url.href : null;
  } catch {return null;}
}

export function parsePenaltyDetail(text, query, currentScope, {offlineImage} = {}) {
  if (!currentScope || query?.scope !== currentScope) throw new Error('违规详情所属账号或店铺已变化。');
  const response = parseSellerJson(text);
  if (![0, '0'].includes(response?.code)) {
    // Classify the original message without forwarding merchant data to the UI or journal.
    const error = new Error('违规详情读取失败。');
    if (isRateLimited(String(response?.message || response?.msg || ''))) error.rateLimited = true;
    throw error;
  }
  const detail = response.data?.detail;
  const recordId = id(detail?.record_id).trim();
  if (recordId && recordId !== query.recordId) throw new Error('违规详情记录号不一致。');
  const wanted = new Set(query.productIds), matches = new Map();
  for (const group of list(detail?.dynamic_expression?.product_modules)) {
    for (const row of list(group?.product_expressions)) {
      const productId = id(row?.product_id).trim();
      // The original live reader keeps the first expression. An offline
      // archive can contain separate title/image fragments for that pair.
      if (offlineImage ? !wanted.has(productId) : !wanted.delete(productId)) continue;
      const name = typeof row.product_name === 'string' ? row.product_name.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
      const image = list(row.product_image_urls).map(imageUrl).find(url=>url&&(!offlineImage||offlineImage(url))) || null;
      const first=matches.get(productId);
      if (name || image) matches.set(productId, {product_id: productId, title: first?.title || name || null, image_url: first?.image_url || image});
    }
  }
  return {record_id: query.recordId, products: query.productIds.filter(key => matches.has(key)).map(key => matches.get(key))};
}
