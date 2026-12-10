import {merchantApiOrigin,readMerchantIdentity,readProducts} from './product-adapter.js';
import {buildOpportunityListRequest,OPPORTUNITY_LIST_PATH,opportunityVerificationRequired} from './opportunity-model.js';
import {opportunityTypesForRegion} from './opportunity-types.js';

const browserKeys=['cookie_enabled','screen_width','screen_height','browser_language','browser_platform',
  'browser_name','browser_version','browser_online','timezone_name'];
const southeastAsia=['MY','VN','PH','SG','TH'];
const inventoryConcurrency=2;

export async function readOpportunityProductCandidates(options, pageUrl, pageContext, assertCurrent) {
  const {opportunities,context,productFetchSize,submissionInventory=false,selectionMetrics=false}=options;
  const page=new URL(pageUrl);
  if(!/^\d+$/.test(context?.sellerId??'')||typeof context.region!=='string'||!context.region||
    typeof context.origin!=='string'||!context.origin||context.pageUrl!==page.origin+page.pathname){
    throw Object.assign(new Error('店铺或地区已切换，请重新读取商品机会。'),{scopeChanged:true});
  }
  if(!submissionInventory&&(!Array.isArray(opportunities)||!opportunities.length)){
    throw new Error('请先选择要查看匹配商品的商机。');
  }
  const leads=(submissionInventory?[]:opportunities).map(row=>{
    const id=row?.lead_id;
    const key=row?.level3_cate_name_key??'';
    if(!(typeof id==='string'&&id.trim()||typeof id==='number'&&Number.isSafeInteger(id))||typeof key!=='string'){
      throw new Error('所选商机的 ID 或类目无效，请重新读取商品机会。');
    }
    return {id:String(id),categoryId:key.replace(/^magellan_/, '')};
  });

  // The original fresh path uses the shop inventory, without category request parameters.
  const {sellerId,region,origin}=context;
  const load=async(page,pageSize)=>{
    const result=await readProducts({page,pageSize,expectedSellerId:sellerId,expectedRegion:region,
      expectedOrigin:origin,includeMetrics:selectionMetrics,storeList:true,opportunityCandidates:true},pageUrl,pageContext);
    if(!result.ok)throw Object.assign(new Error(result.error),{scopeChanged:result.scopeChanged===true});
    return result.data;
  };
  const first=await load(1,productFetchSize===100?100:50);
  await assertCurrent();
  const {total,pageSize}=first;
  const products=new Map();
  const add=batch=>{
    if(batch.total!==total||batch.pageSize!==pageSize){
      throw new Error('读取期间商品总数或分页发生变化，请重新查看匹配。');
    }
    for(const product of batch.products)products.set(product.id,product);
  };
  add(first);
  const lastPage=Math.ceil(total/pageSize);
  for(let page=2;page<=lastPage;page+=inventoryConcurrency){
    const numbers=Array.from({length:Math.min(inventoryConcurrency,lastPage-page+1)},(_,offset)=>page+offset);
    const batches=await Promise.all(numbers.map(number=>load(number,pageSize)));
    await assertCurrent();
    for(const batch of batches)add(batch);
  }
  if(products.size!==total)throw new Error(`店铺商品读取不完整（${products.size}/${total}），请重新查看匹配。`);
  if(submissionInventory)return {total,products:[...products.values()].map(product=>({
    product_id:product.id,product_name:product.title,category_id:product.categoryId,category_name:product.categoryName,
    second_category_id:product.secondCategoryId,second_category_name:product.secondCategoryName,
    leaf_level:product.leafLevel,total_stock:product.stock,image:product.image,
    create_time:product.create_time,update_time:product.update_time,min_price:product.minPrice,
    ...(selectionMetrics?{stats:product.gmvInfos.stats}:{})
  }))};

  // Aurora v3.2.2 filters stock before matching on the fresh inventory path.
  const available=[...products.values()].filter(product=>product.stock>0);
  return {total,matches:leads.map(({id,categoryId})=>{
    const narrowed=categoryId?available.filter(product=>(product.categoryId||product.secondCategoryId)===categoryId):[];
    return {opportunityId:id,matchByCategory:narrowed.length>0,
      products:(narrowed.length?narrowed:available).map(({id,title,image,categoryId,stock})=>({id,title,image,categoryId,stock}))};
  })};
}

export async function readOpportunities(options, pageUrl, pageContext) {
  const fail = text => Object.assign(new Error(text), {opportunityReadMessage:text});
  const changed=text=>Object.assign(fail(text),{scopeChanged:true});
  let listControls;
  try {
    const categories=options.categories===true;
    const path=categories?'/api/v1/product/product_creation/preload_all_categories':'/api'+OPPORTUNITY_LIST_PATH;
    const sellerHost=/^seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
    const page=new URL(pageUrl);
    if(page.protocol!=='https:'||!sellerHost.test(page.hostname)||page.port||page.username||page.password||/^\/affiliate(?:\/|$)/i.test(page.pathname))throw fail('请在已登录的商家后台打开商品机会。');
    const merchant=await readMerchantIdentity(page,parseKeepingIntegers);
    const {sellerId,region,local}=merchant;
    const origin=merchantApiOrigin(merchant);
    const explicitSeller=page.searchParams.get('oec_seller_id');
    if(explicitSeller&&explicitSeller!==sellerId||options.expectedSellerId&&options.expectedSellerId!==sellerId||options.expectedRegion&&options.expectedRegion!==region||options.expectedOrigin&&options.expectedOrigin!==origin)throw changed('店铺或地区正在切换，请重新打开商机页面。');
    const pageNumber=options.page??1,pageSize=options.pageSize??100;
    const categoryInfos=options.categoryInfos??[];
    if(!Array.isArray(categoryInfos)||!categoryInfos.every(item=>Number.isSafeInteger(item?.cate_id)&&item.cate_id>0&&[1,2,3].includes(item.level)))throw fail('商机类目参数无效。');
    const keyword=options.keyword??'';
    const types=opportunityTypesForRegion(local?'LOCAL-'+region:region);
    const opportunityType=options.opportunityType??types[0]?.val;
    let body;
    if(!categories){
      listControls={opportunityType,types:types.map(({name,val})=>({name,val})),
        typeConfig:types.find(type=>type.val===opportunityType)};
      try{
        body=buildOpportunityListRequest({page:pageNumber,pageSize,keyword,opportunityType,
          categoryInfos:categoryInfos.map(({cate_id,level})=>({cate_id,level}))},{op:{list:types}}).body;
      }catch(error){throw fail(error.message);}
    }
    const url=new URL(path,origin);
    // Original API's non-dynamic query defaults; no copied signatures or tokens.
    const query=pageContext?.sellerId===sellerId&&[page.origin,origin].includes(pageContext.origin)?pageContext.query:null;
    const params=new URLSearchParams({locale:'zh-CN',language:'zh-CN',oec_seller_id:sellerId,aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web'});
    const queryKeys=['locale','language','aid','fp'];
    if(region!=='US'||local)queryKeys.push('timezone_offset');
    if(local||region==='US'||southeastAsia.includes(region))queryKeys.push(...browserKeys);
    for(const key of queryKeys){
      if(typeof query?.[key]==='string'&&query[key])params.set(key,query[key]);
    }
    if(categories){
      const categoryKeys=['aid','oec_seller_id','fp','locale','language','app_name','timezone_name'];
      for(const key of [...params.keys()])if(!categoryKeys.includes(key))params.delete(key);
      params.set('require_image','true');
      params.set('need_deactive_categories','false');
    }
    url.search=params;
    const headers={accept:'application/json, text/plain, */*','accept-language':'zh-CN,zh;q=0.9',
      'content-type':'application/json',priority:'u=1, i','agw-js-conv':'str'};
    if(region&&/^[a-zA-Z-]{2,12}$/.test(region))headers['x-tt-oec-region']=region;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
    let payload;
    try{
      const response=await fetch(url.href,{method:categories?'GET':'POST',headers,credentials:'include',redirect:'error',
        ...(categories?{}:{body:JSON.stringify(body)}),signal:controller.signal});
      let parseError=false;
      try{payload=parseKeepingIntegers(await response.text());}catch{parseError=true;}
      if(opportunityVerificationRequired(payload,response.headers))throw fail('请先在商家后台完成人工验证，再重试读取商机。');
      if(!response.ok)throw fail('商机读取失败（HTTP '+response.status+'）。请检查店铺登录和查看权限后重试。');
      if(parseError)throw fail('商机响应不是有效数据，请检查商家页面是否跳到了登录或验证页。');
    }finally{clearTimeout(timer);}
    const current=await readMerchantIdentity(page,parseKeepingIntegers);
    if(current.sellerId!==sellerId||current.region!==region||current.local!==local)throw changed('店铺或地区正在切换，本次旧商机结果已丢弃。');
    if(categories)return {ok:true,data:{payload}};
    return {ok:true,data:{payload,page:pageNumber,pageSize,
      categoryInfos,
      keyword:typeof body.search_text==='string'?body.search_text:'',
      ...listControls,
      context:{sellerId,origin,region,pageUrl:page.origin+page.pathname}}};
  }catch(error){return {ok:false,listControls,scopeChanged:error?.scopeChanged===true,error:error?.opportunityReadMessage||error?.productReadMessage||'商机读取未完成，请检查网络及商家后台登录状态后重试。'};}

  function parseKeepingIntegers(text){
    let output='',inString=false,escaped=false;
    const numeric=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(inString){output+=ch;if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')inString=false;continue;}
      if(ch==='"'){inString=true;output+=ch;continue;}
      if(ch==='-'||/\d/.test(ch)){
        numeric.lastIndex=i;
        const token=numeric.exec(text)?.[0];
        if(token){output+=/^-?\d+$/.test(token)&&!Number.isSafeInteger(Number(token))?JSON.stringify(token):token;i+=token.length-1;continue;}
      }
      output+=ch;
    }
    return JSON.parse(output);
  }
}
