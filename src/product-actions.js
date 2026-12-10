import {merchantApiOrigin,readMerchantIdentity} from './product-adapter.js';
import {buildTitleEditRequest} from './product-title-edit.js';
import {parseSellerJson} from './seller-json.js';
export {parseSellerJson} from './seller-json.js';

const endpoints={deactivate:'/api/v1/product/products/deactivate',delete:'/api/v1/product/products/delete'};
const operationLabels={deactivate:'下架商品',delete:'删除商品'};
const deactivateBatchSize=100;
const verificationHeaders=['bdturing-verify','x-vc-bdturing-parameters'];
const readCode=value=>{
  if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return null;
  const code=Number(value);
  return Number.isSafeInteger(code)?code:null;
};
const verificationMessage='商家后台要求人工验证，请在平台完成验证并核验本次操作结果。';
const readKeys=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height',
  'browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];

// The detail, schema, edit and readback requests run in the merchant tab's MAIN world.
export async function fetchTitleRequestInPage(pageUrl,url,region,bodyText){
  if(location.href!==pageUrl)return null;
  const controller=new AbortController();
  let timer;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>{reject(new Error('商品编辑请求超时。'));controller.abort();},120000);
  });
  try{
    const response=await Promise.race([window.fetch(url,{method:bodyText===null?'GET':'POST',mode:'cors',
      credentials:'include',redirect:'error',headers:{accept:'application/json, text/plain, */*','content-type':'application/json',
        'agw-js-conv':'str','x-tt-oec-region':region},
      ...(bodyText===null?{}:{body:bodyText}),signal:controller.signal}),deadline]);
    const text=await Promise.race([response.text().catch(()=>''),deadline]);
    if(location.href!==pageUrl)return null;
    return {ok:response.ok,status:response.status,text,
      headerChallenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
  }finally{clearTimeout(timer);}
}

export async function performProductAction({action,productIds,expected,title,previousTitle},pageUrl,pageContext,assertPage,requestTitleInPage,onDeactivateBatch){
  if(action!=='title'&&!Object.hasOwn(endpoints,action))throw new Error('商品操作无效。');
  if(!Array.isArray(productIds)||!productIds.length||productIds.some(id=>typeof id!=='string'||!/^\d+$/.test(id)||!/[1-9]/.test(id)))throw new Error('商品 ID 无效。');
  const ids=[...new Set(productIds)];
  if(action==='title'){
    if(ids.length!==1)throw new Error('每次确认修改一个商品的标题。');
    if(typeof requestTitleInPage!=='function')throw new Error('请在当前商家页面打开商品管理后修改标题。');
  }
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
    let response,headerChallenge,text;
    if(action==='title'){
      response=await requestTitleInPage(pageUrl,url.href,region,body?JSON.stringify(body):null);
      if(!response||typeof response.ok!=='boolean'||!Number.isInteger(response.status)||typeof response.text!=='string'){
        throw new Error('商家页面未返回商品编辑响应，请重新打开商品管理。');
      }
      await assertPage();
      ({text,headerChallenge}=response);
    }else{
      response=await fetch(url.href,{method:body?'POST':'GET',credentials:'include',redirect:'error',
        headers:{accept:'application/json, text/plain, */*','content-type':'application/json','agw-js-conv':'str','x-tt-oec-region':region},
        ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});
      text=await response.text().catch(()=>'');
      headerChallenge=verificationHeaders.some(name=>response.headers.get(name));
    }
    let payload=null;
    try{payload=parseSellerJson(text);}catch{/* Check HTTP and verification signals first. */}
    const code=readCode(payload?.code);
    const codes=[code,readCode(payload?.data?.code),readCode(payload?.base_resp?.code)].filter(value=>value!==null);
    return {response,payload,code,codes,headerChallenge};
  }
  if(action==='title'){
    return editTitle({id:ids[0],title,previousTitle,sellerId,request,verifyMerchant});
  }
  const succeeded=[],failed=[];
  const batchSize=action==='deactivate'?deactivateBatchSize:1;
  const groups=Array.from({length:Math.ceil(ids.length/batchSize)},(_,index)=>ids.slice(index*batchSize,(index+1)*batchSize));
  for(const [index,group] of groups.entries()){
    if(action==='delete'&&index>0)await verifyMerchant();
    const unresolved=reason=>({succeeded,failed,unknown:action==='deactivate'?ids.slice(index*batchSize):group,reason});
    const body=action==='deactivate'?{product_ids:group,sale_platforms:region==='ID'?[0,1]:[0]}:
      {product_ids:group,is_delete_draft:false};
    let result;
    try{
      if(action==='deactivate'&&index>0)await verifyMerchant();
      if(action==='deactivate'&&groups.length>1)onDeactivateBatch?.(index+1,groups.length);
      result=await request(endpoints[action],body);
    }catch{
      return unresolved(`${operationLabels[action]}结果未确认，请在商家后台核验。`);
    }
    const {response,payload,code,codes,headerChallenge}=result;
    const confirmed=response.ok&&code===0&&codes.every(value=>value===0);
    const challenge=headerChallenge||codes.includes(10000)&&codes.every(value=>value===0||value===10000);
    if(!confirmed&&challenge)return unresolved(verificationMessage);
    if(!response.ok||code===null)return unresolved(`${operationLabels[action]}结果未确认（HTTP ${response.status}），请在商家后台核验。`);
    if(!confirmed){
      const failureCode=codes.find(value=>value!==0&&value!==10000)??code;
      const reason=typeof payload.message==='string'&&payload.message.trim()?payload.message:`TikTok Shop 错误码 ${failureCode}`;
      if(action==='deactivate')return unresolved(reason);
      for(const id of group)failed.push({id,reason});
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
    if(result.headerChallenge||result.codes.includes(10000))throw new Error('请在商家后台完成人工验证后重新读取商品。');
    if(!result.response.ok||result.code!==0)throw new Error('无法读取完整商品编辑数据。');
    return result.payload;
  };
  const {product}=(await read(detailPath,null,detailQuery)).data??{};
  if(product?.product_id!==id||product.product_name!==previousTitle)throw new Error('商品标题已变化，请重新读取商品后再修改。');
  const schema=await read('/api/v1/product/comp/get_schema_v2',{
    schema_context:{page:3,product_id:id,get_audit_version:false},components:[],scene_param:{product_type_add_list:['ProductType_Normal']}
  },{seller_id:sellerId});
  const body=buildTitleEditRequest(product,schema.data?.schema_context?schema.data:schema,title);
  await verifyMerchant();
  const unconfirmed=reason=>({succeeded:[],failed:[],unknown:[id],reason});
  let result;
  try{result=await request('/api/v1/product/local/product/edit',body,{seller_id:sellerId});}
  catch{return unconfirmed('标题修改结果未确认，请在商家后台核验。');}
  const data=result.payload?.data;
  const accepted=result.response.ok&&result.code===0&&data?.product_id===id&&typeof data.is_in_audit==='boolean'&&
    Array.isArray(data.sale_platform_statuses)&&data.sale_platform_statuses.length>0&&data.sale_platform_statuses.every(status=>readCode(status?.code)===0);
  if(!accepted){
    if(result.headerChallenge||result.codes.includes(10000))return unconfirmed(verificationMessage);
    if(result.response.ok&&result.code!==null&&result.code!==0){
      return {succeeded:[],failed:[{id,reason:`TikTok Shop 错误码 ${result.code}`}],unknown:[]};
    }
    return unconfirmed('标题修改返回结果未确认，请检查商家后台。');
  }
  const submitted={succeeded:[id],failed:[],unknown:[],status:data.is_in_audit?'pending_review':'updated'};
  const verifyLater=reason=>({...submitted,verification:'unconfirmed',reason});
  try{
    await verifyMerchant();
    const refreshed=(await read(data.is_in_audit?'/api/v1/product/audit/product/get':detailPath,null,detailQuery)).data;
    if(refreshed?.product?.product_id!==id||refreshed.product.product_name!==title)return verifyLater('待商家后台显示新标题，请稍后刷新核验。');
  }catch{return verifyLater('读回核验未完成，请稍后在商家后台查看。');}
  return submitted;
}
