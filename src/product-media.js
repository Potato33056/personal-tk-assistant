import {sendBackgroundMessage} from './background-message-retry.js';

const batchLimit=100;
const productDetailPath='/api/v1/product/local/product/get';
const productQueryFields=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height',
  'browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];

export function resolveProductMediaTargets(products,selectedIds,page){
  const selected=[...new Set(selectedIds)];
  const candidates=new Map((selected.length?products:page).map(product=>[product.id,product]));
  const ids=selected.length?selected:[...candidates.keys()];
  if(ids.some(id=>!candidates.has(id)))throw new Error('部分勾选商品已不在当前列表，请重新勾选。');
  if(!ids.length)throw new Error('当前页没有可处理的商品。');
  return {targets:ids.slice(0,batchLimit).map(id=>candidates.get(id)),total:ids.length};
}

export function productMediaUrl(value){
  if(typeof value!=='string')return '';
  try{
    const url=new URL(value.trim());
    const host=url.hostname;
    if(url.protocol!=='https:'||url.username||url.password||url.port||!host.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(host)||
      /(?:^|\.)(?:localhost|local|internal|home\.arpa)\.?$/i.test(host))return '';
    return url.href;
  }catch{return '';}
}

export function clearProductImage(value){
  if(typeof value!=='string'||!/^https:\/\//i.test(value))return value;
  try{
    const url=new URL(value);
    if(url.username||url.password||!/(^|\.)(ibyteimg\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com)$/i.test(url.hostname)||
      !/\/tos-[^/]+\/[^/]+~tplv-[^/]+/i.test(url.pathname))return value;
    const suffix=value.search(/[?#]/),base=suffix<0?value:value.slice(0,suffix);
    return base.replace(/:(\d+):(\d+)(?=\.[a-z0-9]+$|$)/i,(size,width,height)=>
      Number(width)>0&&Number(height)>0&&Number(width)<=800&&Number(height)<=800?':800:800':size)+(suffix<0?'':value.slice(suffix));
  }catch{return value;}
}

export function normalizeProductMedia(payload,productId){
  const product=payload?.data?.product;
  if(String(payload?.code)!=='0')throw new Error(String(payload?.message||payload?.msg||'获取商品详情失败。'));
  if(!product||typeof product!=='object'||Array.isArray(product))throw new Error('获取商品详情失败：商品数据格式无效。');
  if(String(product.product_id??'')!==productId)throw new Error('获取商品详情失败：商品 ID 不匹配。');
  const images=[],seenIds=new Set(),seenUrls=new Set();
  const add=(image,source,label)=>{
    const url=productMediaUrl(image?.url_list?.[0]);
    const id=typeof image?.uri==='string'?image.uri.trim():'';
    if(!url||seenUrls.has(url)||id&&seenIds.has(id))return;
    seenUrls.add(url);
    if(id)seenIds.add(id);
    images.push({url,source,label});
  };
  if(Array.isArray(product.images))product.images.forEach((image,index)=>add(image,'main',`主图 ${index+1}`));
  if(Array.isArray(product.sale_properties)){
    for(const property of product.sale_properties){
      if(Array.isArray(property?.values)){
        for(const value of property.values)add(value?.image,'sale',String(value?.name||property.name||'规格图片'));
      }
    }
  }
  if(typeof product.description==='string'){
    const regex=/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
    const descriptionUrls=new Set();
    for(const match of product.description.matchAll(regex)){
      const url=productMediaUrl((match[1]??match[2]??match[3]).replaceAll('&amp;','&'));
      if(url)descriptionUrls.add(url);
    }
    [...descriptionUrls].forEach((url,index)=>add({url_list:[url]},'detail',`详情图 ${index+1}`));
  }
  const clearUrls=new Set();
  return {productId,productName:typeof product.product_name==='string'?product.product_name.trim():'',
    images:images.map(image=>({...image,url:clearProductImage(image.url)})).filter(image=>!clearUrls.has(image.url)&&clearUrls.add(image.url))};
}

export function productMediaRequestUrl(expected,pageUrl,pageContext,productId){
  const {sellerId,origin}=expected;
  const url=new URL(productDetailPath,origin);
  const params=new URLSearchParams({locale:'zh-CN',language:'zh-CN',aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web',
    oec_seller_id:sellerId,product_id:productId,seller_id:sellerId});
  if(pageContext?.sellerId===sellerId&&[new URL(pageUrl).origin,origin].includes(pageContext.origin)){
    for(const key of productQueryFields){
      const value=pageContext.query?.[key];
      if(typeof value==='string'&&value)params.set(key,value);
    }
  }
  url.search=params;
  return url.href;
}

export async function readMerchantProductMedia(productId,expected,contextEpoch){
  const result=await sendBackgroundMessage({type:'READ_PRODUCT_MEDIA',productId,expected,contextEpoch});
  if(!result?.ok)throw Object.assign(new Error(result?.error||'商品详情读取失败。'),{scopeChanged:result?.scopeChanged===true});
  return result.data;
}

export async function assertMerchantProductMediaScope(expected,contextEpoch){
  const result=await sendBackgroundMessage({type:'READ_PRODUCT_MEDIA',verifyOnly:true,expected,contextEpoch});
  if(!result?.ok)throw Object.assign(new Error(result?.error||'无法核对当前商品所属店铺。'),{scopeChanged:result?.scopeChanged===true});
}
