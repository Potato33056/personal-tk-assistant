import {merchantApiOrigin, merchantSellerType} from './product-adapter.js';
import {parseSellerJson} from './seller-json.js';
import {GROUP_RISK_LABEL} from './operations-model.js';
import {readDeposit, readFunds} from './operations-finance-read.js';
import {
  buildShopHealthRequest, collectShopViolations, fetchShopHealthRequestInPage, isRateLimited,
  readSummaryHealthPart, shopHealthPacer
} from './shop-health-adapter.js';
import {normalizeHealthScore, normalizeViolationResponse} from './shop-health-model.js';

// Only these parameters may be reused inside the current seller tab.
const queryFields = [
  'locale', 'language', 'oec_seller_id', 'aid', 'app_name', 'fp', 'device_platform',
  'cookie_enabled', 'screen_width', 'screen_height', 'browser_language', 'browser_platform',
  'browser_name', 'browser_version', 'browser_online', 'timezone_name'
];
const paths = {
  identity: '/api/v3/seller/common/get',
  sps: '/api/v1/seller/experience-score/score-overview',
  growth: '/api/v1/seller/growth_center/novice/record/get'
};
const country = shop => shop.region.replace(/^LOCAL-/, '');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const changed = () => Object.assign(new Error('店铺、地区或商家页面已切换，本次指标已丢弃。'), {scopeChanged: true});

export function normalizeProductCount(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value.trim()))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

function number(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

function successfulData(payload) {
  if (![0, '0'].includes(payload?.code) || !object(payload.data)) throw new Error('店铺指标接口未返回成功数据。');
  return payload.data;
}

export function normalizeShopIdentity(payload, shop) {
  const {seller, base_region, ubo_region} = successfulData(payload);
  if (!seller || String(seller.seller_id) !== shop.sellerId ||
      String(seller.shop_region).toUpperCase() !== country(shop).toUpperCase()) throw changed();
  const value = {};
  for (const key of ['shop_name', 'shop_code']) {
    if (typeof seller[key] === 'string' && seller[key].trim()) value[key] = seller[key].trim();
  }
  const status = number(seller.shop_status);
  if ([2, 3].includes(status)) value.shop_status = status;
  if (typeof base_region === 'string' && typeof ubo_region === 'string') {
    value.base_region = base_region;
    value.ubo_region = ubo_region;
  }
  return value;
}

function normalizeGrowth(payload, shop) {
  const {ShopNoviceModel: model, OrderLimit} = successfulData(payload);
  if (typeof model?.ShopId !== 'string' || model.ShopId !== shop.sellerId || model.CountryCode !== country(shop)) throw changed();
  const status = number(model.NoviceStatus);
  const limit = number(OrderLimit);
  const value = {};
  if (Number.isInteger(status)) value.novice_status = status;
  if (Number.isInteger(limit) && limit >= -1) value.order_limit = limit;
  if (!Object.keys(value).length) throw new Error('成长状态和额度缺失。');
  return value;
}

function normalizeSps(release, beta, preview) {
  const current = successfulData(release);
  const next = beta ? successfulData(beta) : null;
  const stage = number(next?.overview?.version?.switchStage);
  const {overview} = stage === 2 || (stage === 1 && preview) ? next : current;
  if (!object(overview)) throw new Error('SPS 响应缺失。');
  const {score, rank, version} = overview;
  const value = number(score);
  if (value !== null && value >= 0 && value <= 5) return {sps_score: value};
  if (([null, '', '--'].includes(score) && rank == null) ||
      (score === undefined && rank === undefined && object(version))) return {sps_score: null};
  throw new Error('SPS 分数无效，保留上次结果。');
}

// A local seller page can use a regional cross-border API. Match the page
// against the verified shop country, never infer an API from the page host.
function matchesSellerPage(page, region) {
  const match = /^seller(?:[.-]([a-z]{2}))?\.(tiktokshopglobalselling|tiktokglobalshop|tiktokshop|tiktok|tokopedia)\.com$/.exec(page.hostname);
  if (!match || (match[2] === 'tokopedia' && region !== 'ID')) return false;
  const codes = ['GB','UK'].includes(region) ? ['GB','UK'] : [region];
  const sameRegion = code => codes.includes(code.toUpperCase());
  return (!match[1] || sameRegion(match[1])) && page.searchParams.getAll('shop_region').every(sameRegion);
}

function sourceContext({shop, tabId, documentId, url, sourceUrl, independent, pageContext, tabless}) {
  let page, source;
  try {
    page = new URL(url);
    if (independent !== true) source = new URL(sourceUrl);
  } catch { throw changed(); }
  const region = country(shop);
  const origins = [merchantApiOrigin({region, local: true}), merchantApiOrigin({region, local: false})];
  const sellerHosts = /^(?:seller[.-][a-z0-9-]+\.tiktok\.com|seller(?:[.-][a-z0-9-]+)?\.tiktokshopglobalselling\.com|seller-id\.tokopedia\.com)$/;
  // A missing or stale document must never fall back to a background read.
  if (tabless === true) {
    if (independent !== true || tabId != null || documentId != null || sourceUrl != null || pageContext != null ||
        (url !== page.origin && url !== page.origin + '/')) throw changed();
  } else if (!Number.isInteger(tabId)) throw changed();
  if (!shop.bindingKey || !/^\d+$/.test(shop.sellerId) ||
      page.protocol !== 'https:' || page.port || page.username || page.password ||
      page.searchParams.getAll('oec_seller_id').some(id => id !== shop.sellerId) ||
      !origins.includes(shop.origin)) throw changed();
  if (independent === true) {
    if ((tabless !== true && (tabId <= 0 || typeof documentId !== 'string' || !documentId.trim())) ||
        !matchesSellerPage(page, region) || /^\/affiliate(?:\/|$)/i.test(page.pathname) ||
        ['seller_id','shop_id'].some(key => page.searchParams.getAll(key).some(id => id !== shop.sellerId)) ||
        (pageContext != null && (pageContext.sellerId !== shop.sellerId ||
          ![page.origin, shop.origin].includes(pageContext.origin)))) throw changed();
    const query = new URLSearchParams({locale:'zh-CN', language:'zh-CN', aid:'6556',
      app_name:'i18n_ecom_shop', device_platform:'web', oec_seller_id:shop.sellerId});
    for (const key of queryFields) {
      const value = pageContext?.query?.[key];
      if (key !== 'oec_seller_id' && typeof value === 'string' && value.trim()) query.set(key, value.trim());
    }
    return {page, query};
  }
  if (!sellerHosts.test(page.hostname) || source.username || source.password || source.origin !== shop.origin ||
      source.pathname !== '/api/v1/product/local/products/list' ||
      source.searchParams.getAll('oec_seller_id').length !== 1 ||
      source.searchParams.get('oec_seller_id') !== shop.sellerId) throw changed();
  const query = new URLSearchParams();
  for (const key of queryFields) if (source.searchParams.has(key)) query.set(key, source.searchParams.get(key));
  return {page, query};
}

// Serialized for a pinned document, or called directly by the worker. Only
// the worker builds requests. Never return the account profile to the caller.
async function fetchMetric(pageUrl, request, parse = JSON.parse) {
  const inPage = pageUrl !== null;
  if (inPage && location.href !== pageUrl) return null;
  const passport = request.kind === 'passport';
  const subject = data => {
    if (!inPage && data?.user_id_str && data.user_id != null && data.user_id_str !== String(data.user_id)) return '';
    const id = data?.user_id_str || data?.user_id;
    return typeof id === 'string' || Number.isSafeInteger(id) ? String(id) : '';
  };
  if (inPage && passport && window.__SELLER_PASSPORT_ACCOUNT_INFO_RES__) {
    const profile = await window.__SELLER_PASSPORT_ACCOUNT_INFO_RES__;
    return location.href === pageUrl ? {ok:true, status:200, subject:subject(profile)} : null;
  }
  const response = await fetch(request.url, {
    method: request.method, credentials: 'include', redirect: 'error', headers: request.headers,
    ...(request.body ? {body:request.body} : {}),
    ...(!inPage ? {cache:'no-store', referrerPolicy:'no-referrer'} : {}),
    signal: AbortSignal.timeout(inPage ? request.timeout : Math.min(request.timeout ?? 25000, 25000))
  });
  const text = await response.text();
  if (inPage && location.href !== pageUrl) return null;
  const challenge = !!(response.headers.get('bdturing-verify') || response.headers.get('x-vc-bdturing-parameters'));
  const meta = {ok:response.ok, status:response.status, challenge};
  if (!passport) return {...meta, text};
  let payload;
  try { payload = parse(text); } catch { /* Never include raw page text in the error. */ }
  if (meta.ok && [401,403].includes(Number(payload?.code))) return {...meta, ok:false, status:Number(payload.code)};
  const success = [0,'0'].includes(payload?.code) || (payload?.code == null && payload?.message === 'success');
  const rateLimited = Number(payload?.code) === 429 ||
    /\b429\b|rate.?limit|too many requests|请求(过于|太)频繁|访问频繁/i.test(String(payload?.message || ''));
  return {...meta, challenge:challenge || Number(payload?.code) === 10000, rateLimited,
    subject:success && !rateLimited ? subject(payload.data) : ''};
}

function checkedPayload(response, independent) {
  if (response === null) throw changed();
  if (!response) throw new Error('商家页面未返回店铺指标。');
  let payload;
  try { payload = parseSellerJson(response.text); } catch { /* Verification can return HTML. */ }
  if (response.challenge || Number(payload?.code) === 10000) {
    throw Object.assign(new Error('请在商家后台完成人工验证。'), {manualVerification: true});
  }
  if (response.rateLimited || Number(payload?.code) === 429 || isRateLimited({status:response.status, message:payload?.message})) {
    throw Object.assign(new Error('商家平台请求过于频繁。'), {rateLimited: true});
  }
  const status = response.ok ? Number(payload?.code) : response.status;
  if (independent && [401, 403].includes(status)) {
    const message = '商家后台拒绝读取店铺指标（' + status + '）。';
    throw Object.assign(new Error(message), {merchantDenied:true, merchantStatus:status, productReadMessage:message});
  }
  if (!response.ok) throw new Error('店铺指标 HTTP ' + response.status);
  successfulData(payload);
  return payload;
}

export async function readShopMetric(bound, group, {pace = shopHealthPacer(), readInPage, accountScope, now, financeVersion, parts} = {}) {
  const financial = financeVersion === 1 && (group === 'deposit' || group === 'funds');
  if (!financial && !Object.hasOwn(paths, group) && !['health', 'violations'].includes(group)) throw new Error('不支持该店铺指标。');
  const {shop, tabId, url, assertCurrent, assertPage = assertCurrent} = bound;
  const {page, query} = sourceContext(bound);
  const independent = bound.independent === true;
  const tabless = bound.tabless === true;
  if (financial && independent) {
    const allowed = group === 'deposit' ? ['deposit','deposit_flows','deposit_refunds'] : ['statement','payouts'];
    if (parts === undefined) parts = allowed;
    if (!Array.isArray(parts) || !parts.length || new Set(parts).size !== parts.length ||
        parts.some(part => !allowed.includes(part))) throw new Error('资金读取分项无效。');
  }
  const started = Date.now();
  const deadline = started + 180000;
  const health = group === 'health' || group === 'violations';
  let documentId = bound.documentId;
  async function execute(pageUrl, request) {
    if (tabless) return fetchMetric(null, request, parseSellerJson);
    const [frame] = await chrome.scripting.executeScript({
      target: {tabId, ...(documentId ? {documentIds: [documentId]} : {frameIds: [0]})},
      world: 'MAIN', func: health ? fetchShopHealthRequestInPage : fetchMetric, args: [pageUrl, request]
    });
    if (!frame || frame.frameId !== 0 || (documentId && documentId !== frame.documentId)) throw changed();
    documentId = frame.documentId;
    return frame.result;
  }
  async function request(params = {}, path = paths[group], body) {
    await pace();
    // Recheck the live seller between batches, including the transition from
    // statement totals to the first payout page.
    if (tabless && (params.page || params.offset || path?.includes('/payout/') || body?.pagination)) await assertCurrent();
    await assertPage();
    let spec;
    if (health) {
      spec = buildShopHealthRequest(shop, group === 'health' ? 'score' : 'violations', {...params, query: Object.fromEntries(query)});
    } else {
      const passport = path === '/passport/account/info/v2/';
      const endpoint = new URL(path, passport ? page.origin : shop.origin);
      if (!passport) endpoint.search = query.toString();
      for (const [key, value] of Object.entries(params)) endpoint.searchParams.set(key, value);
      const timeout = deadline - Date.now();
      if (timeout <= 0) throw new Error('店铺指标请求超时（180 秒）。');
      spec = {kind: passport ? 'passport' : group, method: body ? 'POST' : 'GET', url: endpoint.href, timeout,
        ...(body ? {body:JSON.stringify(body)} : {}),
        headers: passport ? {} : {accept: 'application/json, text/plain, */*', 'agw-js-conv': 'str',
          'x-tt-oec-region': country(shop), ...(body ? {'content-type':'application/json'} : {})}};
    }
    const response = await (tabless ? execute : readInPage || execute)(url, spec);
    // A response from the pinned document can already prove a failure. Classify
    // it before a newer first page cancels delivery, so that the original site
    // still observes its retry time. No response is not evidence of a throttle.
    if (!response) {
      await assertPage();
      return checkedPayload(response);
    }
    const result = spec.kind === 'passport' && response.ok && !response.challenge && !response.rateLimited
      ? response.subject : checkedPayload(response, independent);
    await assertPage();
    return result;
  }

  // The product receipt pins this document and checks the binding before the
  // round. Recheck the live seller before releasing each result to any reader.
  if (bound.documentId && !independent) await assertPage();
  else await assertCurrent();
  if (independent && group === 'deposit' && shop.sellerType === 2) return null;
  const owner = {accountScope, now, verifyIdentity: assertCurrent};
  let observedType;
  function checkedType(seller) {
    observedType = merchantSellerType(seller);
    if (observedType && shop.sellerType && observedType !== shop.sellerType) throw changed();
    return observedType ?? shop.sellerType;
  }
  let value;
  if (financial) {
    const {seller} = (await request({}, paths.identity)).data;
    if (String(seller?.seller_id) !== shop.sellerId || seller.shop_region !== country(shop)) throw changed();
    let subject;
    async function passport() {
      const id = await request({aid:query.get('aid') || '6556', language:'en', get_info_type:'2'}, '/passport/account/info/v2/');
      if (tabless) {
        if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id))
          throw Object.assign(new Error('保证金账户主体未确认。'), {depositIssue:'subject'});
        if (subject && subject !== id) throw changed();
        subject = id;
      }
      return id;
    }
    const context = {saleType:checkedType(seller), sellerId:shop.sellerId, region:country(shop), now, payoutRateChars:bound.payoutRateChars,
      parts:independent ? parts : undefined,
      elapsed:() => Date.now() - started,
      request:async (path, params, body) => (await request(params, path, body)).data,
      passport};
    try {
      value = await (group === 'deposit' ? readDeposit(context) : readFunds(context));
      if (subject) await passport();
    } catch (error) {
      // A challenge prevents the final identity check. Without a pinned
      // document the interrupted group cannot be attributed to this seller.
      if (tabless && error.partialValue) delete error.partialValue;
      if (error.partialValue) await assertPage();
      throw error;
    }
  } else if (group === 'identity') {
    // The paired regions are validated in offline parity tests only. They are
    // not needed for the shop list and must never enter an upload.
    const payload = await request();
    if (payload.data.seller?.shop_region !== country(shop)) throw changed();
    const identity = normalizeShopIdentity(payload, shop);
    checkedType(payload.data.seller);
    delete identity.base_region;
    delete identity.ubo_region;
    value = identity;
  } else if (group === 'growth') {
    value = normalizeGrowth(await request({scene: '1'}), shop);
  } else if (group === 'sps') {
    const release = await request({shop_id: shop.sellerId, ses_version: 'release'});
    const sea = ['ID', 'MY', 'PH', 'SG', 'TH', 'VN'].includes(country(shop));
    const beta = sea ? await request({shop_id: shop.sellerId, ses_version: 'beta'}) : null;
    value = normalizeSps(release, beta, page.searchParams.get('preview') === '1');
  } else if (group === 'health') {
    const score = await readSummaryHealthPart(shop, 'score', async () => normalizeHealthScore(await request()), owner);
    if(!Number.isFinite(score?.score) || score.score<0)throw new Error('未取得有效健康分。');
    return {health_score: score.score};
  } else {
    const readPage = async paging => {
      const response = await request(paging);
      if (!Array.isArray(response.data.records)) throw new Error('违规记录响应缺少列表。');
      const normalized = normalizeViolationResponse(response);
      if (normalized.records.length !== response.data.records.length) throw new Error('违规记录缺少标识。');
      if (response.data.total != null && (normalizeProductCount(response.data.total) === null ||
          normalized.total < paging.offset + normalized.records.length)) throw new Error('违规记录总数和明细不一致。');
      return normalized;
    };
    const result = await readSummaryHealthPart(shop, 'violations',
      () => collectShopViolations(readPage, {assertCurrent: assertPage}), owner);
    if (!result.complete || !result.records || result.total !== result.records.length ||
        (tabless && result.records.some(item => !item.label_code))) {
      throw new Error(result.error || '违规记录未读全，保留上次结果。');
    }
    return {review_cases: result.records
      .filter(item => item.label_code === GROUP_RISK_LABEL && item.record_id)
      .map(({record_id, label_code, order_limited, appeal_status}) => ({
        record_id, label_code, ...(order_limited === true ? {order_limited} : {}),
        ...(Number.isInteger(appeal_status) ? {appeal_status} : {})
      }))};
  }
  await assertCurrent();
  if (independent && observedType) {
    if (shop.sellerType && observedType !== shop.sellerType) throw changed();
    bound.onSellerType?.(observedType);
  }
  return value;
}
