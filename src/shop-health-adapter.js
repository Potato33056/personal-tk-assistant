import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';
import {operationsTimestamp} from './operations-model.js';
import {normalizeViolationResponse,normalizeReviewResponse,normalizeNegativeReviewStats,normalizeHealthScore,currentHealthShop} from './shop-health-model.js';

const queryKeys=['aid','fp','locale','language','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name'];
const paths={violations:'/api/v1/seller/growth_center/shop/violation/records/list',score:'/api/v1/account/ahr/score',reviews:'/api/v1/review/biz_backend/list',stats:'/api/v2/insights/seller/shop/negative/review/stats'};
const labels={violations:'店铺违规记录',score:'店铺健康分数',reviews:'店铺评价记录',stats:'差评率表现'};
const scopeError=()=>Object.assign(new Error('店铺或地区已切换，本次健康数据结果已丢弃。'),{scopeChanged:true});

export function buildShopHealthRequest(context,kind,{page=1,offset=0,now=Date.now(),query={}}={}){
  if(!Object.hasOwn(paths,kind))throw new Error('店铺健康读取类型无效。');
  const params=new URLSearchParams({aid:'6556',locale:'zh-CN',language:'zh-CN',app_name:'i18n_ecom_shop',device_platform:'web'});
  for(const key of queryKeys)if(typeof query[key]==='string'&&query[key])params.set(key,query[key]);
  params.set('oec_seller_id',context.sellerId);
  if(kind==='score')for(const [key,value] of Object.entries({account_type:'2',account_level:'1',country_code:context.region.replace(/^LOCAL-/,'')}))params.set(key,value);
  if(kind==='stats')params.set('use_content_type_definition','1');
  const url=new URL(paths[kind],context.origin);url.search=params;
  const body=kind==='violations'?{limit:20,offset,view_source:0}:kind==='reviews'?{page,size:50}:kind==='stats'?{request:{params:[{time_selector:{period:40,granularity:40,base_timestamp:Math.floor(now/1000)},stats_types:[10,11,12,13,14,15,16,17,50]}]}}:undefined;
  return {kind,url:url.href,method:kind==='score'?'GET':'POST',headers:{accept:'application/json, text/plain, */*','accept-language':'zh-CN,zh;q=0.9','content-type':'application/json','x-tt-oec-region':context.region.replace(/^LOCAL-/,'')},...(body?{body:JSON.stringify(body)}:{})};
}

// MAIN-world capture of observed request parameters. No tokens or fingerprints are fabricated.
export function readShopHealthPageQuery(expectedPage){
  if(location.href!==expectedPage)return null;
  const allowed=/^(?:seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)|api16-normal-(?:no1a|sg)\.tiktokshopglobalselling\.com)$/i;
  const keys=['aid','fp','locale','language','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name'];
  const entries=performance.getEntriesByType('resource');
  for(let index=entries.length-1;index>=0;index--){
    let url;try{url=new URL(entries[index].name);}catch{continue;}
    if(url.protocol!=='https:'||url.port||url.username||url.password||!allowed.test(url.hostname)||!url.pathname.startsWith('/api/'))continue;
    const sellerId=url.searchParams.get('oec_seller_id');
    if(!/^\d+$/.test(sellerId||''))continue;
    return {sellerId,origin:url.origin,query:Object.fromEntries(keys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]))};
  }
  return null;
}

// Live tabs pin their document. A background alarm may have only a verified seller identity.
export async function fetchShopHealthRequestInPage(pageUrl,request){
  const background=!pageUrl&&typeof ServiceWorkerGlobalScope!=='undefined'&&globalThis instanceof ServiceWorkerGlobalScope;
  if(!background&&location.href!==pageUrl)return null;
  const url=new URL(request.url);
  const allowed=/^(?:seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)|api16-normal-(?:no1a|sg)\.tiktokshopglobalselling\.com)$/i;
  const paths=['/api/v1/seller/growth_center/shop/violation/records/list','/api/v1/account/ahr/score','/api/v1/review/biz_backend/list','/api/v2/insights/seller/shop/negative/review/stats'];
  if(url.protocol!=='https:'||url.port||url.username||url.password||!allowed.test(url.hostname)||!paths.includes(url.pathname)||!['GET','POST'].includes(request.method))throw new Error('店铺健康只读请求地址无效。');
  const response=await fetch(url.href,{method:request.method,headers:request.headers,...(request.body!==undefined?{body:request.body}:{}),mode:'cors',credentials:'include',redirect:'error',signal:AbortSignal.timeout(25000)});
  const text=await response.text();
  if(!background&&location.href!==pageUrl)return null;
  return {ok:response.ok,status:response.status,text,challenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}

export function shopHealthPacer({now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  let last=0;
  return async()=>{const delay=last?last+1000-now():0;if(delay>0)await sleep(delay);last=now();};
}

// Aurora v3.3.2 tiktokRequestPacing also recognizes throttling in API messages.
export function isRateLimited(error) {
  return error?.rateLimited === true || Number(error?.status) === 429 ||
    /\b429\b|rate.?limit|too many requests|请求(过于|太)频繁|访问频繁/i.test(String(error?.message ?? error ?? ''));
}

function rateLimitError() {
  return Object.assign(new Error('商家平台请求过于频繁，请稍后重试。'), {rateLimited:true});
}

function pageFailure(error) {
  if (error?.scopeChanged || error?.manualVerification || error?.productReadMessage) throw error;
  if (isRateLimited(error)) throw rateLimitError();
  return error?.message || String(error || '商家页面请求未完成。');
}

function pageStatus({complete, pages, total, error, requestFailed}) {
  return {complete, pages, total, error, ...(requestFailed ? {requestFailed} : {})};
}

export async function collectShopViolations(request,{assertCurrent=async()=>{}}={}){
  const records=[],ids=new Set();let total=null,complete=false,pages=0,error='',inconsistent=false;
  try{
    for(let page=0;page<20;page++){
      await assertCurrent();
      const data=await request({offset:page*20});
      await assertCurrent();pages++;
      if(page===0)total=data.total;
      const size=data.rawCount??data.records.length,previous=records.length;
      if(data.total!==total||size!==data.records.length||size>20)inconsistent=true;
      for(const record of data.records){
        const id=record.record_id?.trim();
        if(!id||ids.has(id)){inconsistent=true;continue;}
        ids.add(id);records.push(record);
      }
      if(size<20||records.length>=total&&total!=null||records.length===previous&&data.records.length){
        complete=!inconsistent&&records.length===total;
        break;
      }
    }
  }catch(failure){error=pageFailure(failure);}
  return {records:pages?records:null,total,complete,pages,error,
    ...(error ? {requestFailed:true} : {}),
    ...(pages&&!complete&&!error?{error:'违规记录不完整或已达读取上限，仅展示已读取的记录。'}:{})};
}

export async function collectShopReviews(request,{assertCurrent=async()=>{},now=Date.now()}={}){
  const reviews=[],ids=new Set(),cutoffTime=now-30*86400000;
  let total=null,complete=false,pages=0,error='',inconsistent=false,read=0;
  try{
    for(let page=1;page<=20;page++){
      await assertCurrent();const data=await request({page});await assertCurrent();pages++;
      if(page===1)total=data.total;
      // Determine the page boundary before dropping invalid IDs or older rows.
      const size=data.rawCount??data.reviews.length,previous=ids.size;
      read+=size;
      if(data.total!==total||size!==data.reviews.length||size>50||total==null||read>total)inconsistent=true;
      let older=false;
      for(const review of data.reviews){
        const time=operationsTimestamp(review.review_time);
        if(time>0&&time<cutoffTime){older=true;continue;}
        const id=review.review_id?.trim();
        if(!id||ids.has(id)){inconsistent=true;continue;}
        if(older||!time||time>now||review.rating_level==='unknown')inconsistent=true;
        ids.add(id);reviews.push(review);
      }
      if(size<50||older||read>=total&&total!=null||ids.size===previous&&data.reviews.length){
        complete=!inconsistent&&(older||read===total);
        break;
      }
    }
  }catch(failure){error=pageFailure(failure);}
  return {reviews:pages?reviews:null,total,cutoffTime,complete,pages,
    ...(error ? {requestFailed:true} : {}),
    error:!complete&&!error?'评价记录不完整或已达20页上限，仅展示已读取的记录。':error};
}

// Aurora v3.3.2 caches the entire violation list and score independently, from
// completion. Keep pending reads private to the worker and validate their owner
// before another tab can use the data, even if the HTTP responses were successful.
const recentHealthReads = new Map();
const healthReadLifetime = 30_000;

function healthReadScope(accountScope, {bindingKey, sellerId, region, origin, sellerType}) {
  return JSON.stringify([accountScope, bindingKey, sellerId, region, origin, sellerType]);
}

async function reuseHealthRead(key, load, {completion, verifyIdentity, now, accepts}) {
  const cached = recentHealthReads.get(key);
  if (cached && cached.expiresAt > now()) {
    // Every reader acquires the list before the score. Wait for the source's
    // identity check in that order, never for a later reader of this same key.
    const {failure, throttle} = await cached.completion || {};
    if (throttle) throw throttle;
    if (!failure && cached.value !== undefined) {
      // A list usable in health history may lack labels needed for review cases.
      if (accepts && !accepts(cached.value)) return load();
      return cached.value;
    }
    if (failure?.manualVerification || failure?.rateLimited || failure?.productReadMessage) throw failure;
    // An incomplete result or stale source tab says nothing about this tab.
    // Recheck and read it once, without displacing or waiting on a newer read.
    await verifyIdentity();
    if (recentHealthReads.has(key)) return load();
  }
  const entry = {expiresAt: Infinity, completion};
  recentHealthReads.set(key, entry);
  const discard = () => {
    if (recentHealthReads.get(key) === entry) recentHealthReads.delete(key);
  };
  try {
    const value = await load();
    if (value.complete === false || (accepts && !accepts(value))) {
      discard();
    } else {
      entry.value = value;
      entry.expiresAt = now() + healthReadLifetime;
      setTimeout(discard, healthReadLifetime).unref?.();
      completion.then(({failure}) => {
        if (failure) discard();
        // Only callers already waiting on this read must stop with its limit.
        // A fresh operation can still reuse a verified list or score.
        else entry.completion = null;
      });
    }
    return value;
  } catch (error) {
    discard();
    throw error;
  }
}

// Share only verified, full merchant reads. A summary acquires one part at a
// time, resolving its owner before the next part can wait on another reader.
export async function readSummaryHealthPart(shop, kind, load, {accountScope, verifyIdentity, now = Date.now}) {
  if (!accountScope) {
    const value = await load();
    await verifyIdentity();
    return value;
  }
  const key = kind + healthReadScope(accountScope, shop);
  const accepts = kind === 'violations' ? value => value.complete && value.total === value.records?.length &&
    value.records.every(record => record.label_code) : undefined;
  let finish;
  const completion = new Promise(resolve => { finish = resolve; });
  try {
    const value = await reuseHealthRead(key, load, {completion, verifyIdentity, now, accepts});
    await verifyIdentity();
    finish({});
    return value;
  } catch (error) {
    finish({failure:error});
    throw error;
  }
}

export async function readShopHealth(options={},pageUrl,pageContext,assertPage,readInPage,{readIdentity=readMerchantIdentity,now=Date.now,pace=shopHealthPacer(),accountScope='',tabless=false}={}){
  const expected=options.expected;
  if(tabless&&!expected?.bindingKey)throw scopeError();
  await assertPage();
  const merchant=await readIdentity(pageUrl,parseSellerJson,{includeShopName:true}),origin=merchantApiOrigin(merchant),source=new URL(pageUrl);
  const context={sellerId:merchant.sellerId,region:merchant.region,origin};
  if(source.searchParams.get('oec_seller_id')&&source.searchParams.get('oec_seller_id')!==context.sellerId||expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==origin))throw scopeError();
  if (expected?.bindingKey && merchant.bindingKey !== expected.bindingKey) throw scopeError();
  if (expected?.sellerType && merchant.sellerType && expected.sellerType !== merchant.sellerType) throw scopeError();
  let sellerType=merchant.sellerType??expected?.sellerType;
  await assertPage();
  const query=!tabless&&pageContext?.sellerId===context.sellerId&&[origin,source.origin].includes(pageContext.origin)?pageContext.query:{};
  const startedAt=now(),warnings=[],deniedParts=[];
  const assertCurrent=async()=>{await assertPage();};
  async function request(kind,paging={}){
    await assertCurrent();await pace();await assertCurrent();
    // Without a pinned document a seller can change between two list pages.
    if(tabless&&(paging.offset>0||paging.page>1))await verifyIdentity();
    const result=await readInPage(pageUrl,buildShopHealthRequest(context,kind,{...paging,now:startedAt,query}));
    await assertCurrent();
    if(result===null)throw scopeError();
    if(!result)throw new Error('商家页面未能完成'+labels[kind]+'请求，请重试。');
    let payload;try{payload=parseSellerJson(result.text);}catch{/* Verification headers also apply to HTML challenges. */}
    if(result.challenge||Number(payload?.code)===10000)throw Object.assign(new Error('请在商家后台完成人工验证，再重新读取店铺健康数据。'),{manualVerification:true});
    if(Number(payload?.code)===429||isRateLimited({status:result.status,message:payload?.message}))throw rateLimitError();
    if(Number(result.status)===401||Number(payload?.code)===401){
      const message='商家登录已失效，请重新登录商家后台。';
      throw Object.assign(new Error(message),{merchantDenied:true,merchantStatus:401,productReadMessage:message});
    }
    if(Number(result.status)===403||Number(payload?.code)===403){
      if(kind==='violations'||kind==='score')deniedParts.push(kind);
      throw new Error('无权读取'+labels[kind]+'（403）。');
    }
    if(!result.ok)throw new Error('获取'+labels[kind]+'失败: HTTP '+result.status);
    if(![0,'0'].includes(payload?.code))throw new Error(payload?.message||'获取'+labels[kind]+'失败');
    if(kind==='violations'){
      if(!Array.isArray(payload?.data?.records))throw new Error('店铺违规记录响应缺少记录列表。');
      return normalizeViolationResponse(payload);
    }
    if(kind==='reviews'){
      if(!Array.isArray(payload?.data?.list))throw new Error('店铺评价响应缺少评价列表。');
      return normalizeReviewResponse(payload);
    }
    return kind==='score'?normalizeHealthScore(payload):normalizeNegativeReviewStats(payload);
  }
  const scope = healthReadScope(accountScope, {...context, bindingKey:merchant.bindingKey, sellerType});
  async function verifyIdentity() {
    await assertCurrent();
    const current = await readIdentity(pageUrl, parseSellerJson, {includeShopName:true});
    await assertCurrent();
    if (current.sellerId !== context.sellerId || current.region !== context.region ||
        merchantApiOrigin(current) !== origin || current.bindingKey !== merchant.bindingKey ||
        (sellerType && current.sellerType && sellerType !== current.sellerType)) {
      throw scopeError();
    }
    sellerType??=current.sellerType;
    return current;
  }
  let finishRead;
  const completion = new Promise(resolve => { finishRead = resolve; });
  const owner = {completion, verifyIdentity, now};
  const errors = {};
  let throttle;
  let skipReason = '';
  async function optional(kind, load) {
    if (skipReason) {
      errors[kind] = skipReason + '，本次未读取' + labels[kind] + '。';
      return null;
    }
    try { return await load(); }
    catch (error) {
      if (error?.scopeChanged || error?.manualVerification || error?.productReadMessage) throw error;
      if (isRateLimited(error)) {
        // A bound sync must verify the seller before publishing anything.
        // The verification itself would be another request after throttling.
        if (expected?.bindingKey) throw rateLimitError();
        throttle = rateLimitError();
        skipReason = '商家平台限流';
      }
      errors[kind] = throttle?.message || error?.message || String(error || '商家页面请求未完成。');
      warnings.push(errors[kind]);
      return null;
    }
  }
  try {
    const violations = await reuseHealthRead('violations' + scope,
      () => collectShopViolations(paging => request('violations', paging), {assertCurrent}), owner);
    if (violations.error) warnings.push(violations.error);
    // The standalone local inspector keeps its original primary-list behavior.
    // A bound operations sync can preserve successful sections independently.
    if (violations.requestFailed && !expected?.bindingKey) skipReason = '违规记录读取失败';
    await assertCurrent();
    const score = await optional('score', () => reuseHealthRead('score' + scope, () => request('score'), owner));
    await assertCurrent();
    const reviews = await optional('reviews', () =>
      collectShopReviews(paging => request('reviews', paging), {assertCurrent, now: startedAt}));
    if (reviews?.error) warnings.push(reviews.error);
    const stats = await optional('stats', () => request('stats'));
    const finalIdentity = await verifyIdentity();
    const finishedAt = now();
    const shopContext = {...context, shopName:finalIdentity.name, shopStatus:finalIdentity.shopStatus};
    const shop = currentHealthShop(shopContext, {violations,reviews,score,stats}, finishedAt);
    const reviewStatus = reviews ? {...pageStatus(reviews), cutoffTime:reviews.cutoffTime} : {
      complete:false, pages:0, total:null, cutoffTime:startedAt - 30 * 86400000, error:errors.reviews
    };
    finishRead({throttle});
    return {
      context, shop, warnings,
      readStatus:{
        ...(deniedParts.length?{deniedParts}:{}),
        violations:pageStatus(violations), reviews:reviewStatus,
        score:Number.isFinite(score?.score), stats:stats !== null,
        scoreError:errors.score || '', statsError:errors.stats || '', rateLimited:Boolean(throttle)
      },
      startedAt, finishedAt
    };
  } catch (error) {
    finishRead({failure:error});
    throw error;
  }
}
