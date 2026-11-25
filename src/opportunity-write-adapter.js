import {readMerchantIdentity,merchantApiOrigin} from './product-adapter.js';
import {parseSellerJson} from './product-actions.js';
import {opportunityTypesForRegion} from './opportunity-types.js';
import {buildOpportunityRelationRequest} from './opportunity-actions.js';
import {opportunityVerificationRequired} from './opportunity-model.js';

// Relate uses the source's non-agw header branch, unlike product-title edits.
export async function fetchOpportunityRelationInPage(pageUrl,url,region,bodyText){
  if(location.href!==pageUrl)return null;
  const response=await fetch(url,{method:'POST',mode:'cors',credentials:'include',redirect:'error',signal:AbortSignal.timeout(120000),
    headers:{accept:'application/json, text/plain, */*','content-type':'application/json','x-tt-oec-region':region},body:bodyText});
  const text=await response.text();if(location.href!==pageUrl)return null;
  return {ok:response.ok,status:response.status,text,
    headerChallenge:!!(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))};
}

// The recovered basic route submits through the current merchant document.
export async function submitOpportunityRelation(options,pageUrl,pageContext,assertCurrent,requestInPage,markPending){
  const expected=options.expected;
  const changed=()=>Object.assign(new Error('店铺或地区已切换，请核对刚才的提报结果。'),{scopeChanged:true});
  const verify=async()=>{
    await assertCurrent();
    const merchant=await readMerchantIdentity(pageUrl,parseSellerJson);
    const explicit=new URL(pageUrl).searchParams.get('oec_seller_id');
    if(merchant.sellerId!==expected?.sellerId||merchant.region!==expected.region||merchantApiOrigin(merchant)!==expected.origin||explicit&&explicit!==merchant.sellerId)throw changed();
    await assertCurrent();return merchant;
  };
  const merchant=await verify();
  const types=opportunityTypesForRegion(merchant.local?'LOCAL-'+merchant.region:merchant.region);
  if(typeof options.clueId!=='string'||!options.clueId.trim()||!Array.isArray(options.productItems)||!options.productItems.length||
    options.productItems.some(product=>typeof product?.product_id!=='string'||!product.product_id.trim()))throw new Error('商机或商品 ID 无效。');
  const request=buildOpportunityRelationRequest(options,{op:{list:types}});
  if(request.body.opportunity_type===2&&options.productItems.some(product=>typeof product.title!=='string'))throw new Error('提报所需原标题缺失，请重新读取店铺商品。');
  const query=new URLSearchParams({locale:'zh-CN',language:'zh-CN',oec_seller_id:merchant.sellerId,aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web'});
  if(pageContext?.sellerId===merchant.sellerId&&[new URL(pageUrl).origin,expected.origin].includes(pageContext.origin)){
    for(const key of ['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','timezone_offset','fp']){
      if(typeof pageContext.query?.[key]==='string'&&pageContext.query[key])query.set(key,pageContext.query[key]);
    }
  }
  const url=new URL('/api'+request.path,expected.origin);url.search=query;
  await markPending();
  const unknown=message=>({status:'unknown',stop:true,message:message||'本次提报结果待确认，请先在商家后台核对。'});
  try{
    await verify();
    const response=await requestInPage(pageUrl,url.href,merchant.region,JSON.stringify(request.body));
    await verify();
    if(!response)return unknown();
    let payload;try{payload=parseSellerJson(response.text);}catch{return unknown();}
    const readCode=value=>(typeof value==='number'||typeof value==='string'&&value.trim())&&Number.isSafeInteger(Number(value))?Number(value):null;
    const code=readCode(payload?.code);
    const challenge=response.headerChallenge||opportunityVerificationRequired(payload);
    if(challenge)return response.ok&&code===10000?{status:'failed',stop:true,message:'请在商家后台完成人工验证，再核对提报结果。'}:unknown('平台要求验证，请在商家后台完成验证并核对提报结果。');
    if(!response.ok||code===null)return unknown();
    const nested=[payload?.data?.code,payload?.base_resp?.code].filter(value=>value!==undefined&&value!==null).map(readCode);
    if(nested.includes(null))return unknown();
    if(code===0&&nested.every(value=>value===0))return payload.message==='success'?{status:'submitted'}:unknown();
    const rejected=code||nested.find(value=>value!==0);
    const detail=code===0?(payload.data?.failed_message||payload.data?.message||payload.data?.msg||payload.base_resp?.message):payload.message||payload.msg;
    return {status:'failed',message:String(detail||'平台拒绝提报（'+rejected+'）')};
  }catch(error){return unknown(error.scopeChanged?'页面或店铺已切换，刚才的提报结果待核对。':undefined);}
}
