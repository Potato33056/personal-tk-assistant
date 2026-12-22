import {readMerchantIdentity,merchantApiOrigin} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';
import {isProductRankingUrl,productRankingKind,rankingTimeRange,collectRankingRange,rankingPageBody,rankingRegion} from './product-ranking-tools.js';
export const PRODUCT_RANKING_CAPTURE_TTL=43200000;
const dynamic=['msToken','X-Bogus','X-Gnarly','X-Tts-Oec-Bsid'];
const changed=()=>Object.assign(new Error('店铺或榜单页面已切换，本次读取结果已丢弃。'),{scopeChanged:true});
export function normalizeRankingCapture(capture,pageUrl,now=Date.now()){
  if(!capture||capture.method!=='POST'||!isProductRankingUrl(capture.url)||typeof capture.bodyText!=='string'||!capture.bodyText||capture.pageUrl!==pageUrl)throw new Error('暂未识别到榜单数据，请切换一次榜单或翻页后重试');
  if(!Number.isFinite(capture.capturedAt)||now-capture.capturedAt>PRODUCT_RANKING_CAPTURE_TTL)throw new Error('榜单数据已过期，请刷新页面后重试');
  let body;try{body=parseSellerJson(capture.bodyText);}catch{throw new Error('榜单原生请求正文无效，请切换榜单后重试');}
  if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('榜单原生请求正文无效，请切换榜单后重试');
  const url=new URL(capture.url);for(const key of dynamic)url.searchParams.delete(key);
  return {...capture,url:url.href,body,kind:productRankingKind(url.href),timeRange:rankingTimeRange(body)};
}
export function readProductRankingCaptureInPage(pageUrl){
  if(location.href!==pageUrl)return null;
  const value=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__?.rankings;
  return value?{url:value.url,method:value.method,bodyText:value.bodyText,capturedAt:value.capturedAt,pageUrl:value.pageUrl,origin:value.origin,sellerId:value.sellerId,region:value.region}:null;
}
// MAIN world: only this captured readonly prefix may be replayed. Do not recapture our own replay.
export async function fetchProductRankingPageInPage(pageUrl,address,bodyText){
  if(location.href!==pageUrl)return null;
  const url=new URL(address),prefix='/api/v1/pop/product_growth/top_selling/product/';
  const kind=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length).replace(/\/+$/,''):'';
  if(url.protocol!=='https:'||url.port||url.username||url.password||!(url.hostname.endsWith('.tiktok.com')||url.hostname.endsWith('.tiktokshopglobalselling.com'))||!/^[a-z0-9_]+$/i.test(kind)||typeof bodyText!=='string')throw new Error('榜单只读请求无效。');
  const cache=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;
  let pending;
  try{if(cache)cache.suppressRankingCapture=(cache.suppressRankingCapture||0)+1;pending=window.fetch(url.href,{method:'POST',mode:'cors',credentials:'include',redirect:'error',headers:{accept:'application/json, text/plain, */*','content-type':'application/json'},body:bodyText,signal:AbortSignal.timeout(25000)});}
  finally{if(cache)cache.suppressRankingCapture--;}
  const response=await pending,text=await response.text();if(location.href!==pageUrl)return null;
  return {ok:response.ok,status:response.status,text,headerChallenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}
export async function readProductRankings({start=1,end=50,expected}={},pageUrl,rawCapture,assertPage,readInPage,{readIdentity=readMerchantIdentity,now=Date.now}={}){
  if(!new URL(pageUrl).pathname.includes('compass/marketing/product-rankings'))throw new Error('请在商家后台热卖榜页面使用此工具。');
  const capture=normalizeRankingCapture(rawCapture,pageUrl,now()),merchant=await readIdentity(pageUrl,parseSellerJson),origin=merchantApiOrigin(merchant);
  const context={sellerId:merchant.sellerId,region:merchant.region,origin};
  const verify=async()=>{await assertPage();const identity=await readIdentity(pageUrl,parseSellerJson);if(identity.sellerId!==context.sellerId||identity.region!==context.region||merchantApiOrigin(identity)!==origin)throw changed();await assertPage();};
  const seller=new URL(capture.url).searchParams.get('oec_seller_id'),pageSeller=new URL(pageUrl).searchParams.get('oec_seller_id');
  const headerRegion=String(capture.region||'').replace(/^LOCAL-/,'').toUpperCase();
  if(expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==origin)||seller&&seller!==context.sellerId||capture.sellerId&&capture.sellerId!==context.sellerId||pageSeller&&pageSeller!==context.sellerId||headerRegion&&headerRegion!==context.region)throw changed();
  await assertPage();
  const linkRegion=rankingRegion(context.region);
  const countries=['GB','UK'].includes(linkRegion)?['GB','UK']:[linkRegion];
  if(new URL(pageUrl).searchParams.getAll('shop_region').some(value=>value&&!countries.includes(rankingRegion(value))))throw changed();
  const data=await collectRankingRange({start,end,region:linkRegion,capture,readPage:async page=>{
    await assertPage();const response=await readInPage(pageUrl,capture.url,JSON.stringify(rankingPageBody(capture.body,page,50)));await assertPage();
    if(response===null)throw changed();let payload;try{payload=parseSellerJson(response?.text||'');}catch{}
    if(response?.headerChallenge||Number(payload?.code)===10000)throw Object.assign(new Error('请在商家后台完成人工验证后重试榜单读取。'),{manualVerification:true});
    if(!response?.ok||payload?.code!==0)throw new Error(payload?.message||payload?.msg||'获取榜单失败'+(response?.status?'：'+response.status:''));
    if(!Array.isArray(payload?.data?.rows))throw new Error('榜单响应缺少商品行，不能作为真实空榜。');
    const total=Number(payload.data.pagination?.total_count);
    return {rows:payload.data.rows,total:Number.isFinite(total)?total:undefined,hasMore:payload.data.pagination?.has_more!==false};
  }});
  await verify();return {...data,context};
}
