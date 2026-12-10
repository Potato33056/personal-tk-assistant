import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';
import {FLASH_MAX_GROUP_SIZE,FLASH_PAGE_SIZE,validateDiscountPeriod} from './flash-sale-model.js';
import {readFlashSaleOccupancy} from './flash-sale-task.js';

const queryKeys=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height',
  'browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];
const changed=()=>Object.assign(new Error('店铺或地区已切换，本次秒杀商品结果已丢弃。'),{scopeChanged:true});
function boundQuery(sellerId,source,origin,pageContext){
  const query=new URLSearchParams({locale:'zh-CN',language:'zh-CN',oec_seller_id:sellerId,aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web'});
  if(pageContext?.sellerId===sellerId&&[source.origin,origin].includes(pageContext.origin)){
    for(const key of queryKeys){const value=pageContext.query?.[key];if(typeof value==='string'&&value)query.set(key,value);}
  }
  return query;
}
function fetchPromotion(path,origin,region,query,body){
  const url=new URL(path,origin);url.search=query;
  return fetch(url.href,{method:'POST',credentials:'include',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{accept:'application/json, text/plain, */*','content-type':'application/json','agw-js-conv':'str','x-tt-oec-region':region},
    body:JSON.stringify(body)});
}
async function readCreateResponse(response){
  let payload;
  try{payload=parseSellerJson(await response.text());}catch{/* Inspect verification headers on non-JSON responses as well. */}
  const codes=promotionCodes(payload);
  return {payload,codes,challenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}

// Runs in the current merchant tab's MAIN world, like Aurora's basic read.
export async function fetchFlashSaleProductsInPage(pageUrl,origin,query,body){
  if(location.href!==pageUrl)return null;
  const url=new URL('/api/v2/promotion/search_products',origin);
  url.search=query;
  const response=await fetch(url.href,{method:'POST',mode:'cors',credentials:'include',redirect:'error',
    signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const text=await response.text();
  if(location.href!==pageUrl)return null;
  return {ok:response.ok,status:response.status,text,
    challenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}

function readCode(value){
  if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return null;
  const code=Number(value);
  return Number.isSafeInteger(code)?code:null;
}
const promotionCodes=payload=>[payload?.code,payload?.data?.code,payload?.base_resp?.code].map(readCode);
const hasChallengeCode=codes=>codes.includes(10000)&&codes.every(code=>code===null||code===0||code===10000);

export async function readFlashSalePage({page,expected,categoryId,countOnly=false,abnormalCheckPeriod},pageUrl,pageContext,assertPage,readInPage,readSnapshot){
  if(!Number.isSafeInteger(page)||page<1||(page>1&&!expected))throw new Error('秒杀商品页码无效。');
  if(categoryId&&!(typeof categoryId==='string'&&/^\d+$/.test(categoryId)))throw new Error('秒杀商品类目无效。');
  const merchant=await readMerchantIdentity(pageUrl,parseSellerJson);
  const {sellerId,region}=merchant;
  const source=new URL(pageUrl);
  const explicitSeller=source.searchParams.get('oec_seller_id');
  if(explicitSeller&&explicitSeller!==sellerId)throw changed();
  await assertPage();
  const origin=merchantApiOrigin(merchant);
  if(expected&&(expected.sellerId!==sellerId||expected.region!==region||expected.origin!==origin))throw changed();
  const query=boundQuery(sellerId,source,origin,pageContext);
  const context={sellerId,region,origin,timeZone:query.get('timezone_name')};
  if(readSnapshot&&page===1&&!categoryId&&!countOnly&&!abnormalCheckPeriod){
    const cached=await readSnapshot(context).catch(()=>null);
    await assertPage();
    if(cached)return {availability:'available',context,total:cached.total,local:merchant.local,products:cached.products,cached:true,readError:cached.readError||''};
  }
  const now=Math.floor(Date.now()/1000);
  const body={page_index:(page-1)*FLASH_PAGE_SIZE,page_size:countOnly?1:FLASH_PAGE_SIZE,promotion_type:5,pagination_type:0,
    ...(categoryId?{category_id:categoryId}:{}),
    search_options:{with_abnormal_check:{seller_promotion_template:3,
      period:{start_time:String(abnormalCheckPeriod?.startTime??now),end_time:String(abnormalCheckPeriod?.endTime??now+172800)},need_warning_info:true}},
    promotion_type_detail:9,search_scenario:1};
  let response;
  try{response=await readInPage(pageUrl,origin,query.toString(),body);}
  catch{/* Check for navigation before reporting a transport error. */}
  await assertPage();
  if(response===null)throw changed();
  if(!response)throw new Error('商家页面未能完成秒杀商品请求，请在当前店铺重试读取。');
  let payload;
  try{payload=parseSellerJson(response.text);}catch{/* A challenge may return a non-JSON body. */}
  const codes=promotionCodes(payload);
  if(response.challenge||hasChallengeCode(codes))throw new Error('请在商家后台完成人工验证，再重新读取秒杀商品。');
  if(!response.ok)throw new Error(`读取秒杀商品失败（HTTP ${response.status}）。`);
  if(codes[0]===null)throw new Error('秒杀商品响应格式异常。');
  const businessCode=codes.find(code=>code!==null&&code!==0&&code!==10000);
  if(businessCode!==undefined)throw new Error(`读取秒杀商品失败（平台错误码 ${businessCode}）。`);
  const {products:rawProducts,total_count:rawTotal,product_abnormal_info:abnormal}=payload.data??{};
  const total=readCode(rawTotal);
  const products=total===0&&rawProducts==null?[]:rawProducts;
  if(!Number.isSafeInteger(total)||total<0||!countOnly&&(!Array.isArray(products)||products.length!==Math.min(FLASH_PAGE_SIZE,Math.max(0,total-body.page_index))))
    throw new Error('秒杀商品响应不完整，商品数量与平台总数不符。');
  const ids=new Set();
  for(const product of countOnly?[]:products){
    const id=String(product?.product_id??'');
    if(!/^\d+$/.test(id)||ids.has(id))throw new Error('秒杀商品响应中存在无效或重复的商品 ID。');
    ids.add(id);
  }
  const current=await readMerchantIdentity(pageUrl,parseSellerJson);
  if(current.sellerId!==sellerId||current.region!==region||current.local!==merchant.local)throw changed();
  await assertPage();
  if(abnormalCheckPeriod)return {context,total,occupancy:readFlashSaleOccupancy(abnormal)};
  return {availability:'available',context,total,local:merchant.local,products:(countOnly?[]:products).map(product=>{
    const info=abnormal?.[product.product_id]??product.product_abnormal_info;
    // The original owner reads the first abnormal-info record only (a551...:96–103).
    const overlaps=Array.isArray(info?.abnormal_infos?.[0]?.overlap_promotion_list)?info.abnormal_infos[0].overlap_promotion_list:[];
    const promotions=overlaps.flatMap(overlap=>Array.isArray(overlap?.seller_promotion_infos)?overlap.seller_promotion_infos:[]);
    const activityDetails=promotions.filter(activity=>activity&&typeof activity==='object').map(activity=>({
      id:typeof activity.id==='string'||typeof activity.id==='number'?String(activity.id):'',
      name:typeof activity.name==='string'?activity.name:'',promotionDetailType:activity.promotion_detail_type
    }));
    const activities=promotions
      .map(activity=>String(activity?.name||activity?.id||(activity?.promotion_detail_type!=null?`活动类型 ${activity.promotion_detail_type}`:'')))
      .filter(name=>name.trim());
    const skus=product.skus;
    const validSkus=Array.isArray(skus)&&skus.every(sku=>/^\d+$/.test(String(sku?.sku_id??'')));
    return {id:String(product.product_id),name:product.product_name,status:product.product_status,priceRange:product.sale_price_range,stock:product.inventory_quantity,
      image:product.image?.thumb_url_list?.[0],activities,activityDetails,
      activityTypes:[...new Set(promotions.map(activity=>activity?.promotion_detail_type).filter(Number.isInteger))],
      skus:validSkus?skus:null,overlapping:overlaps.length>0};
  })};
}

export async function verifyFlashSaleSeller(expected,pageUrl,assertPage){
  const source=new URL(pageUrl),merchant=await readMerchantIdentity(pageUrl,parseSellerJson);
  const explicit=source.searchParams.get('oec_seller_id');
  if(!expected||expected.sellerId!==merchant.sellerId||
    expected.region!==merchant.region||expected.origin!==merchantApiOrigin(merchant)||explicit&&explicit!==merchant.sellerId)throw changed();
  await assertPage();
  return source;
}

export async function createFlashSaleBatch({name,start,end,products,expected,kind},pageUrl,pageContext,assertPage,markPending){
  const discount=kind==='discounts';
  if(typeof name!=='string'||!name.trim()||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=end)
    throw new Error('秒杀活动名称或时段无效。');
  if(!Array.isArray(products)||!products.length||products.length>FLASH_MAX_GROUP_SIZE||products.some(product=>
    !/^\d+$/.test(product?.product_id)||!Array.isArray(product.skus)||!product.skus.length||product.skus.some(sku=>
      !/^\d+$/.test(sku?.sku_id)||sku.product_id!==product.product_id||
      (discount?!(Number(sku.discount_percentage)>=1&&Number(sku.discount_percentage)<=89):
        !(Number.isFinite(Number(sku.flash_sale_price))&&Number(sku.flash_sale_price)>0)))))
    throw new Error('秒杀商品或 SKU 参数无效。');
  const source=await verifyFlashSaleSeller(expected,pageUrl,assertPage);
  const {origin,region,sellerId}=expected;
  const query=boundQuery(sellerId,source,origin,pageContext);
  if(!expected.timeZone||query.get('timezone_name')!==expected.timeZone)throw new Error('店铺时区未就绪或已变化，请重新读取候选商品。');
  if(start<=Math.floor(Date.now()/1000))throw new Error('活动开始时间已过，请重新预览后提交。');
  if(discount)validateDiscountPeriod(start,end);
  const body={promotion_name:name,period:{start_time:String(start),end_time:String(end)},promotion_limit_dimension:1,
    ...(discount?{check_strikethrough_price:true,products_single_discount:products,check_overlap:true}:{
      display_channels:[1],type_detail:9,effective_time_type:1,pre_launch_day:0,flash_sale_products:products.map(product=>({
        product_id:product.product_id,flash_sale_price:'0',skus:product.skus.map(sku=>({
          sku_id:sku.sku_id,product_id:product.product_id,fixed_price_value:sku.fixed_price_value,
          flash_sale_price:sku.flash_sale_price,...(sku.total_purchase_limit?{total_purchase_limit:sku.total_purchase_limit}:{}),
          ...(sku.user_purchase_limit?{user_purchase_limit:sku.user_purchase_limit}:{})
        }))
      }))
    })};
  await markPending();
  const unknown=(message='创建结果待确认。请先到商家后台核对活动记录。')=>({status:'unknown',message,stop:true});
  try{
    const response=await fetchPromotion(discount?'/api/v1/promotion/discount/create':'/api/v1/promotion/flash_sale/create',origin,region,query,body);
    const {payload,codes,challenge}=await readCreateResponse(response);
    if(response.ok&&codes[0]===0&&codes.every(code=>code===0||code===null)){
      const id=String(payload.data?.promotion_id??'').trim();
      return discount&&!id?unknown('创建结果待确认，平台未返回活动 ID。请先到商家后台核对活动记录。'):{status:'created',id};
    }
    const verificationCode=hasChallengeCode(codes);
    if(challenge||verificationCode){
      const message='商家后台要求人工验证。请在平台完成验证并核对活动记录。';
      return response.ok&&verificationCode?{status:'failed',message,stop:true}:unknown(message);
    }
    if(!response.ok||codes[0]===null)return unknown();
    const rawCode=codes.find(value=>value!==null&&value!==0&&value!==10000);
    if(rawCode===undefined)return unknown();
    const message=payload.data?.failed_message||payload.data?.message||payload.data?.msg||payload.msg||payload.message||`平台错误码 ${rawCode}`;
    const failedProducts=payload.data?.failed_products??payload.failed_products;
    const details=Array.isArray(failedProducts)?failedProducts.map(product=>({
      id:String(product?.product?.product_id??product?.product_id??''),
      message:Array.isArray(product?.failed_skus)?product.failed_skus.map(sku=>sku?.failed_detail).filter(value=>typeof value==='string'&&value).join('；'):''
    })):[];
    return {status:'failed',code:Number(rawCode),message:String(message),details,
      stop:Number(rawCode)===17003134||String(message).includes('无创建新活动的权限')};
  }catch{return unknown();}
}
