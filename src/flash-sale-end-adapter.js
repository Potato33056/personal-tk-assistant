import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';

const baseKeys=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];
const code=value=>typeof value==='number'||typeof value==='string'&&value.trim()?Number.isSafeInteger(Number(value))?Number(value):null:null;
const changed=()=>Object.assign(new Error('店铺或地区已切换，请在当前商家后台重新打开秒杀批量管理。'),{scopeChanged:true,outcomeUnknown:false});

export function buildFlashSaleEndRequest(context,kind,{index=0,promotionId,query={},status=3}={}){
  if(!['list','end'].includes(kind))throw new Error('秒杀批量管理操作无效。');
  if(kind==='list'&&(!Number.isSafeInteger(index)||index<0))throw new Error('活动列表页码无效。');
  if(kind==='end'&&(typeof promotionId!=='string'||!/^\d+$/.test(promotionId)))throw new Error('活动 ID 无效。');
  const url=new URL(kind==='list'?'/api/v1/promotion/list':'/api/v1/promotion/destroy',context.origin);
  const params=new URLSearchParams({locale:'zh-CN',language:'zh-CN',aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web'});
  for(const key of baseKeys)if(typeof query[key]==='string'&&query[key])params.set(key,query[key]);
  params.set('oec_seller_id',context.sellerId);url.search=params;
  return {url:url.href,method:'POST',region:context.region.replace(/^LOCAL-/,''),headers:{accept:'application/json, text/plain, */*','content-type':'application/json','agw-js-conv':'str','x-tt-oec-region':context.region.replace(/^LOCAL-/,'')},
    body:JSON.stringify(kind==='list'?{index,size:50,status,promotion_type:1}:{promotion_id:promotionId})};
}

async function boundContext(expected,pageUrl,pageContext,assertPage,readIdentity){
  await assertPage();
  const merchant=await readIdentity(pageUrl,parseSellerJson),origin=merchantApiOrigin(merchant),page=new URL(pageUrl);
  const context={sellerId:merchant.sellerId,region:merchant.region,origin};
  if(page.searchParams.get('oec_seller_id')&&page.searchParams.get('oec_seller_id')!==context.sellerId||expected&&(expected.sellerId!==context.sellerId||expected.region!==context.region||expected.origin!==origin))throw changed();
  await assertPage();
  const query=pageContext?.sellerId===context.sellerId&&[page.origin,origin].includes(pageContext.origin)?pageContext.query:{};
  return {context,query};
}
function responseBody(response){
  let payload=null;try{payload=parseSellerJson(response?.text||'');}catch{/* Preserve an uncertain write when the body is not JSON. */}
  const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  const sections=[payload,payload?.data,payload?.base_resp].filter(record);
  const declared=sections.filter(section=>Object.hasOwn(section,'code'));
  const codes=declared.map(section=>code(section.code));
  const invalidCode=!record(payload)||!Object.hasOwn(payload,'code')||codes.some(value=>value===null);
  const rejection=declared.find(section=>{const value=code(section.code);return value!==null&&value!==0;});
  const rejectedVerification=codes.includes(10000)&&codes.every(value=>value===null||value===0||value===10000);
  return {payload,code:code(payload?.code),invalidCode,success:!invalidCode&&codes.every(value=>value===0),rejection,
    challenge:response?.headerChallenge===true||response?.challenge===true||rejectedVerification,rejectedVerification};
}

// requestInPage is fetchTitleRequestInPage(pageUrl,url,region,bodyText), injected by the worker.
export async function listFlashSalesPage({index=0,expected,scheduleStatus}={},pageUrl,pageContext,assertPage,requestInPage,{readIdentity=readMerchantIdentity}={}){
  const {context,query}=await boundContext(expected,pageUrl,pageContext,assertPage,readIdentity);
  const request=buildFlashSaleEndRequest(context,'list',{index,query,status:scheduleStatus});
  const response=await requestInPage(pageUrl,request.url,request.region,request.body);await assertPage();
  if(response===null)throw changed();
  const parsed=responseBody(response);
  if(parsed.challenge)throw Object.assign(new Error('请在商家后台完成人工验证后重新读取活动列表。'),{manualVerification:true});
  if(!response?.ok||!parsed.success)throw new Error(parsed.rejection?.message||parsed.rejection?.msg||parsed.payload?.message||parsed.payload?.msg||'获取活动列表失败'+(response?.status?'（HTTP '+response.status+'）':''));
  if(!Array.isArray(parsed.payload?.data?.promotions))throw new Error('活动列表响应缺少活动数据，请重新读取。');
  const promotions=parsed.payload.data.promotions.map(row=>{
    const id=typeof row?.id==='string'?row.id:Number.isSafeInteger(row?.id)?String(row.id):'';
    if(!/^\d+$/.test(id))throw new Error('活动列表响应包含无效活动 ID。');
    return {id,name:typeof row.name==='string'?row.name:'',status:row.status,...(scheduleStatus===undefined?{}:{
      start:row.start_time,end:row.end_time,promotionDetailType:row.promotion_type_detail
    })};
  });
  await boundContext(context,pageUrl,pageContext,assertPage,readIdentity);
  const total=code(parsed.payload.data.total_count);
  return {context,promotions,total:total!==null&&total>=0?total:null};
}

export async function destroyFlashSale({promotionId,expected}={},pageUrl,pageContext,assertPage,requestInPage,{readIdentity=readMerchantIdentity}={}){
  if(!expected)throw Object.assign(new Error('请先在当前店铺读取待结束的活动。'),{outcomeUnknown:false});
  let context,request;
  try{const bound=await boundContext(expected,pageUrl,pageContext,assertPage,readIdentity);context=bound.context;request=buildFlashSaleEndRequest(context,'end',{promotionId,query:bound.query});}
  catch(error){throw Object.assign(error,{outcomeUnknown:false});}
  let response;
  try{
    response=await requestInPage(pageUrl,request.url,request.region,request.body);
    await assertPage();
    if(!response)throw new Error('商家页面未返回终止活动结果。');
    const parsed=responseBody(response);
    if(parsed.challenge){
      if(parsed.rejectedVerification&&!parsed.invalidCode&&parsed.code!==0)return {status:'failed',id:promotionId,message:'商家平台要求人工验证，当前活动未结束；完成验证后再重新操作。',manualVerification:true,stop:true};
      return {status:'unknown',id:promotionId,message:'终止秒杀活动结果未确认，请先到 Seller Center 核验；商家平台同时要求人工验证。',manualVerification:true,stop:true};
    }
    if(!response.ok||parsed.invalidCode)return {status:'unknown',id:promotionId,message:'终止秒杀活动结果未确认，请先到 Seller Center 核验，请勿直接重复操作。',stop:true};
    await boundContext(context,pageUrl,pageContext,assertPage,readIdentity);
    if(parsed.success)return {status:'ended',id:promotionId,message:'已结束'};
    return {status:'failed',id:promotionId,message:parsed.rejection?.message||parsed.rejection?.msg||parsed.payload?.message||parsed.payload?.msg||'终止秒杀活动失败'};
  }catch(error){
    return {status:'unknown',id:promotionId,message:error.scopeChanged?'终止请求发出后店铺页面已切换，请在原店铺核验本次活动结果。':'终止秒杀活动结果未确认，请先到 Seller Center 核验：'+error.message,scopeChanged:error.scopeChanged===true,stop:true};
  }
}
