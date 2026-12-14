import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';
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

// Inject this self-contained function into the same merchant tab, not an extension iframe.
export async function fetchShopHealthRequestInPage(pageUrl,request){
  if(location.href!==pageUrl)return null;
  const url=new URL(request.url);
  const allowed=/^(?:seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)|api16-normal-(?:no1a|sg)\.tiktokshopglobalselling\.com)$/i;
  const paths=['/api/v1/seller/growth_center/shop/violation/records/list','/api/v1/account/ahr/score','/api/v1/review/biz_backend/list','/api/v2/insights/seller/shop/negative/review/stats'];
  if(url.protocol!=='https:'||url.port||url.username||url.password||!allowed.test(url.hostname)||!paths.includes(url.pathname)||!['GET','POST'].includes(request.method))throw new Error('店铺健康只读请求地址无效。');
  const response=await fetch(url.href,{method:request.method,headers:request.headers,...(request.body!==undefined?{body:request.body}:{}),mode:'cors',credentials:'include',redirect:'error',signal:AbortSignal.timeout(25000)});
  const text=await response.text();
  if(location.href!==pageUrl)return null;
  return {ok:response.ok,status:response.status,text,challenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}

export function shopHealthPacer({now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  let last=0;
  return async()=>{const delay=last?last+1000-now():0;if(delay>0)await sleep(delay);last=now();};
}

export async function collectShopViolations(request,{assertCurrent=async()=>{}}={}){
  const records=[],ids=new Set();let total=0,complete=false,pages=0,error='';
  try{
    for(let page=0;page<20;page++){
      await assertCurrent();
      const data=await request({offset:page*20});
      await assertCurrent();pages++;
      if(page===0)total=data.total;
      let added=0;
      for(const record of data.records)if(!record.record_id||!ids.has(record.record_id)){if(record.record_id)ids.add(record.record_id);records.push(record);added++;}
      if(data.records.length<20||added===0){complete=records.length>=total;break;}
    }
  }catch(failure){if(failure.scopeChanged||failure.manualVerification||failure.rateLimited)throw failure;error=failure.message;}
  return {records:pages?records:null,total:pages?(total||records.length):null,complete,pages,error,
    ...(pages&&!complete&&!error?{error:'违规记录达到原版读取边界或接口重复返回，当前仅显示已读取记录。'}:{})};
}

export async function collectShopReviews(request,{assertCurrent=async()=>{},now=Date.now()}={}){
  const reviews=[],ids=new Set(),cutoffTime=now-30*86400000;let total=0,complete=false,pages=0,error='';
  try{
    for(let page=1;page<=20;page++){
      await assertCurrent();const data=await request({page});await assertCurrent();pages++;
      if(page===1)total=data.total;
      let older=false;
      for(const review of data.reviews){
        if(Number(review.review_time)>0&&Number(review.review_time)<cutoffTime){older=true;continue;}
        if(review.review_id&&ids.has(review.review_id))continue;
        if(review.review_id)ids.add(review.review_id);reviews.push(review);
      }
      if(data.reviews.length<50||older){complete=true;break;}
    }
  }catch(failure){if(failure.scopeChanged||failure.manualVerification||failure.rateLimited)throw failure;error=failure.message;}
  return {reviews:pages?reviews:null,total:pages?(total||reviews.length):null,cutoffTime,complete,pages,error:!complete&&!error?'评价记录达到原版20页读取边界，当前仅显示已读取的近30天记录。':error};
}

export async function readShopHealth(options={},pageUrl,pageContext,assertPage,readInPage,{readIdentity=readMerchantIdentity,now=Date.now,pace=shopHealthPacer()}={}){
  const merchant=await readIdentity(pageUrl,parseSellerJson),origin=merchantApiOrigin(merchant),source=new URL(pageUrl);
  const context={sellerId:merchant.sellerId,region:merchant.region,origin};
  const expected=options.expected;
  if(source.searchParams.get('oec_seller_id')&&source.searchParams.get('oec_seller_id')!==context.sellerId||expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==origin))throw scopeError();
  await assertPage();
  const query=pageContext?.sellerId===context.sellerId&&[origin,source.origin].includes(pageContext.origin)?pageContext.query:{};
  const startedAt=now(),warnings=[];
  const assertCurrent=async()=>{await assertPage();};
  async function request(kind,paging={}){
    await assertCurrent();await pace();await assertCurrent();
    const result=await readInPage(pageUrl,buildShopHealthRequest(context,kind,{...paging,now:startedAt,query}));
    await assertCurrent();
    if(result===null)throw scopeError();
    if(!result)throw new Error('商家页面未能完成'+labels[kind]+'请求，请重试。');
    let payload;try{payload=parseSellerJson(result.text);}catch{/* Verification headers also apply to HTML challenges. */}
    if(result.challenge||Number(payload?.code)===10000)throw Object.assign(new Error('请在商家后台完成人工验证，再重新读取店铺健康数据。'),{manualVerification:true});
    if(result.status===429)throw Object.assign(new Error('商家平台请求过于频繁，请稍后重试。'),{rateLimited:true});
    if(!result.ok)throw new Error('获取'+labels[kind]+'失败: HTTP '+result.status);
    if(payload?.code!==0&&!(kind==='score'&&Number(payload?.code)===0))throw new Error(payload?.message||'获取'+labels[kind]+'失败');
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
  const violations=await collectShopViolations(paging=>request('violations',paging),{assertCurrent});
  if(violations.error)warnings.push(violations.error);
  async function optional(kind){try{return await request(kind);}catch(error){if(error.scopeChanged||error.manualVerification||error.rateLimited)throw error;warnings.push(error.message);return null;}}
  const score=await optional('score');
  const reviews=await collectShopReviews(paging=>request('reviews',paging),{assertCurrent,now:startedAt});
  if(reviews.error)warnings.push(reviews.error);
  const stats=await optional('stats');
  await assertCurrent();
  const finalIdentity=await readIdentity(pageUrl,parseSellerJson,{includeShopName:true});await assertCurrent();
  if(finalIdentity.sellerId!==context.sellerId||finalIdentity.region!==context.region||merchantApiOrigin(finalIdentity)!==origin)throw scopeError();
  const finishedAt=now();
  const shopContext={...context,shopName:finalIdentity.name,shopStatus:finalIdentity.shopStatus};
  return {context,shop:currentHealthShop(shopContext,{violations,reviews,score,stats},finishedAt),warnings,
    readStatus:{violations:{complete:violations.complete,pages:violations.pages,total:violations.total,error:violations.error},
      reviews:{complete:reviews.complete,pages:reviews.pages,total:reviews.total,cutoffTime:reviews.cutoffTime,error:reviews.error},score:score!==null,stats:stats!==null},startedAt,finishedAt};
}
