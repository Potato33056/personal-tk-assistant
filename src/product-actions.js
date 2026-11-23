import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {buildTitleEditRequest} from './product-title-edit.js';

export function parseSellerJson(text){
  return JSON.parse(text.replace(/"(?:[^"\\]|\\[\s\S])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g,token=>
    /^-?\d+$/.test(token)&&!Number.isSafeInteger(Number(token))?JSON.stringify(token):token));
}

const endpoints={deactivate:'/api/v1/product/products/deactivate',delete:'/api/v1/product/products/delete'};
const operationLabels={deactivate:'下架商品',delete:'删除商品'};
const verificationHeaders=['x-tt-verify-id','bdturing-verify','x-vc-bdturing-parameters'];
const verificationMessage='商家后台要求人工验证，请在平台完成验证并核验本次操作结果。';
const readKeys=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height',
  'browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];

export async function performProductAction({action,productIds,expected,title,previousTitle},pageUrl,pageContext,assertPage){
  if(action!=='title'&&!Object.hasOwn(endpoints,action))throw new Error('商品操作无效。');
  if(!Array.isArray(productIds)||!productIds.length||productIds.some(id=>typeof id!=='string'||!/^\d+$/.test(id)||!/[1-9]/.test(id)))throw new Error('商品 ID 无效。');
  const ids=[...new Set(productIds)];
  const page=new URL(pageUrl);
  const explicitSeller=page.searchParams.get('oec_seller_id');
  const verifyMerchant=async()=>{
    await assertPage();
    const merchant=await readMerchantIdentity(page,parseSellerJson);
    const origin=merchantApiOrigin(merchant),{sellerId,region}=merchant;
    if(!expected||expected.sellerId!==sellerId||expected.region!==region||expected.origin!==origin||explicitSeller&&explicitSeller!==sellerId){
      throw new Error('店铺或地区已切换，请重新打开商品管理后操作。');
    }
    await assertPage();
  };
  await verifyMerchant();
  const {origin,sellerId,region}=expected;
  const params=new URLSearchParams({locale:'zh-CN',oec_seller_id:sellerId,aid:'6556',
    ...(action==='title'?{language:'zh-CN',app_name:'i18n_ecom_shop',device_platform:'web'}:{})});
  if(pageContext?.sellerId===sellerId&&[page.origin,origin].includes(pageContext.origin)){
    for(const key of action==='title'?readKeys:['locale','aid','fp']){
      const value=pageContext.query?.[key];
      if(typeof value==='string'&&value)params.set(key,value);
    }
  }
  async function request(path,body,query={}){
    await assertPage();
    const url=new URL(path,origin),search=new URLSearchParams(params);
    for(const [key,value] of Object.entries(query))search.set(key,value);
    url.search=search;
    const response=await fetch(url.href,{method:body?'POST':'GET',credentials:'include',redirect:'error',
      headers:{accept:'application/json, text/plain, */*','content-type':'application/json','agw-js-conv':'str','x-tt-oec-region':region},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(action==='title'?120000:25000)});
    let payload=null;
    try{payload=parseSellerJson(await response.text());}catch{/* Check HTTP and verification signals first. */}
    const code=/^-?\d+$/.test(String(payload?.code))?Number(payload.code):null;
    const challenge=code===10000||verificationHeaders.some(name=>response.headers.get(name))||response.headers.get('x-ware-csrf-token')==='required';
    return {response,payload,code,challenge};
  }
  if(action==='title'){
    if(ids.length!==1)throw new Error('每次确认修改一个商品的标题。');
    return editTitle({id:ids[0],title,previousTitle,sellerId,request,verifyMerchant});
  }
  const succeeded=[],failed=[];
  const groups=action==='delete'?ids.map(id=>[id]):[ids];
  for(const [index,group] of groups.entries()){
    if(index>0)await verifyMerchant();
    const body=action==='deactivate'?{product_ids:group,sale_platforms:region==='ID'?[0,1]:[0]}:
      {product_ids:group,is_delete_draft:false};
    let result;
    try{
      result=await request(endpoints[action],body);
    }catch{
      return {succeeded,failed,unknown:group,reason:`${operationLabels[action]}结果未确认，请在商家后台核验。`};
    }
    const {response,payload,code,challenge}=result;
    if(challenge)return {succeeded,failed,unknown:group,reason:verificationMessage};
    if(!response.ok||code===null)return {succeeded,failed,unknown:group,reason:`${operationLabels[action]}结果未确认（HTTP ${response.status}），请在商家后台核验。`};
    if(code!==0){
      for(const id of group)failed.push({id,reason:`TikTok Shop 错误码 ${code}`});
      continue;
    }
    const denied=new Set(Array.isArray(payload.data?.failed_product_ids)?payload.data.failed_product_ids.map(String):[]);
    for(const id of group){
      if(denied.has(id))failed.push({id,reason:`平台返回${operationLabels[action]}失败`});
      else succeeded.push(id);
    }
  }
  return {succeeded,failed,unknown:[]};
}

async function editTitle({id,title,previousTitle,sellerId,request,verifyMerchant}){
  const detailPath='/api/v1/product/local/product/get';
  const detailQuery={product_id:id,seller_id:sellerId};
  const read=async(path,body,query)=>{
    const result=await request(path,body,query);
    if(result.challenge)throw new Error('请在商家后台完成人工验证后重新读取商品。');
    if(!result.response.ok||result.code!==0)throw new Error('无法读取完整商品编辑数据。');
    return result.payload.data;
  };
  const {product}=await read(detailPath,null,detailQuery)??{};
  if(product?.product_id!==id||product.product_name!==previousTitle)throw new Error('商品标题已变化，请重新读取商品后再修改。');
  const schema=await read('/api/v1/product/comp/get_schema_v2',{
    schema_context:{page:3,product_id:id,get_audit_version:false},components:[],scene_param:{product_type_add_list:['ProductType_Normal']}
  },{seller_id:sellerId});
  const body=buildTitleEditRequest(product,schema,title);
  await verifyMerchant();
  const unconfirmed=reason=>({succeeded:[],failed:[],unknown:[id],reason});
  let result;
  try{result=await request('/api/v1/product/local/product/edit',body,{seller_id:sellerId});}
  catch{return unconfirmed('标题修改结果未确认，请在商家后台核验。');}
  if(result.challenge)return unconfirmed(verificationMessage);
  if(result.response.ok&&result.code!==null&&result.code!==0){
    return {succeeded:[],failed:[{id,reason:`TikTok Shop 错误码 ${result.code}`}],unknown:[]};
  }
  const data=result.payload?.data;
  if(!result.response.ok||result.code!==0||data?.product_id!==id||typeof data.is_in_audit!=='boolean'||
    !Array.isArray(data.sale_platform_statuses)||!data.sale_platform_statuses.length||!data.sale_platform_statuses.every(status=>String(status?.code)==='0')){
    return unconfirmed('标题修改返回结果未确认，请检查商家后台。');
  }
  try{
    await verifyMerchant();
    const refreshed=await read(data.is_in_audit?'/api/v1/product/audit/product/get':detailPath,null,detailQuery);
    if(refreshed?.product?.product_id!==id||refreshed.product.product_name!==title)return unconfirmed('已提交修改，待商家后台显示新标题。');
  }catch{return unconfirmed('已提交修改，读回核验未完成。');}
  return {succeeded:[id],failed:[],unknown:[],status:data.is_in_audit?'pending_review':'updated'};
}
