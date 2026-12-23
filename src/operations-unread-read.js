import {merchantApiOrigin} from './product-adapter.js';
import {parseSellerJson} from './seller-json.js';
import {isRateLimited} from './shop-health-adapter.js';

const changed=()=>Object.assign(new Error('无法确认当前客服、店铺或地区。'),{scopeChanged:true});
const id=value=>(typeof value==='string'||Number.isSafeInteger(value))&&/^[1-9]\d{0,31}$/.test(value)?String(value):'';
const integer=value=>typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;

async function query(url,guard){
  await guard();
  const response=await fetch(url.href,{credentials:'include',cache:'no-store',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  let body;
  if(response.ok){
    const text=await response.text();
    try{body=parseSellerJson(text);}catch{/* A challenge can return HTML. */}
  }
  await guard();
  if(response.headers.has('bdturing-verify')||response.headers.has('x-vc-bdturing-parameters')||
      [10000,'10000'].includes(body?.code))
    throw Object.assign(new Error('请在商家后台完成人工验证。'),{manualVerification:true});
  if(isRateLimited({status:response.status,message:body?.message})||[429,'429'].includes(body?.code))
    throw Object.assign(new Error('客户消息统计请求过于频繁。'),{rateLimited:true});
  const status=response.ok?integer(body?.code):response.status;
  if(status===401||status===403)
    throw Object.assign(new Error('商家后台拒绝读取客户消息统计。'),{merchantStatus:status});
  if(!response.ok||![0,'0'].includes(body?.code)||!body.data)throw new Error('客户消息统计请求未成功。');
  return body;
}

// The merchant session is checked by the scheduler before and after this read.
// A seller can stay the same while the customer service account changes.
export async function readCustomerUnread(bound){
  const {shop,assertPage=bound.assertCurrent}=bound;
  const {sellerId,region,origin,bindingKey,sellerType}=shop;
  // Some cross-border regions use the local API host. Never try alternate hosts.
  if(!bindingKey||!sellerId||id(sellerId)!==sellerId||!region||
     (merchantApiOrigin({region,local:true})!==origin&&
      (sellerType===2||merchantApiOrigin({region,local:false})!==origin)))throw changed();
  const base=origin+'/api/v1/shop_im/shop/user/';
  async function identity(){
    const url=new URL(base+'get_shop_and_customer_service_info');
    url.search=new URLSearchParams({PIGEON_BIZ_TYPE:'1',cb_shop_region:region,aid:'6556'});
    const {data}=await query(url,assertPage);
    const agent=data.customer_service_info;
    const service=id(agent?.im_customer_service_id),store=id(data.im_shop_id);
    if(!service||!store||id(agent.im_shop_id)!==store||id(data.oec_shop_id)!==sellerId||data.shop_region!==region)
      throw changed();
    return {service,store,main:data.is_main_account===true,single:data.is_single_customer_service_shop===true};
  }
  const first=await identity();
  const url=new URL(base+'get_shop_live_metrics');
  url.search=new URLSearchParams({locale:'zh-CN',language:'zh-CN',oec_seller_id:sellerId,seller_id:sellerId,
    aid:'6556',app_name:'i18n_ecom_shop',need_unread_count:'true'});
  const result=await query(url,assertPage);
  const rows=result.data.shop_live_metrics;
  if(!Array.isArray(rows))throw new Error('未读统计缺少店铺列表。');
  const matches=rows.filter(row=>id(row?.oec_shop_id)===sellerId);
  if(matches.length!==1)throw new Error('未读统计没有唯一匹配的本店记录。');
  const count=integer(matches[0].unread_count);
  if(!Number.isSafeInteger(count)||count<0)throw new Error('客户消息未读数缺失或格式异常。');
  const last=await identity();
  if(first.service!==last.service||first.store!==last.store||first.main!==last.main||first.single!==last.single)
    throw changed();
  const delaySeconds=integer(result.data.delay_seconds??result.delay_seconds);
  return {count,scope:first.main&&first.single?'shop':'unknown',
    ...(Number.isSafeInteger(delaySeconds)&&delaySeconds>0&&Number.isSafeInteger(Date.now()+delaySeconds*3000)?{delaySeconds}:{})};
}
