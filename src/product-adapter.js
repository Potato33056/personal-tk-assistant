// A regional API route can be local even for a cross-border seller.
export function merchantSellerType(seller) {
  const type = seller.seller_type ?? seller.shop_type;
  return [1, 2, '1', '2'].includes(type) ? Number(type) : undefined;
}

// Aurora v3.2.2 resolves the current store once the seller identity endpoint is available.
export async function readMerchantIdentity(pageUrl, parseResponse, {includeShopName = false} = {}) {
  const fail = (message, flags) => Object.assign(new Error(message), {productReadMessage:message}, flags);
  const verification = () => fail('请先在 TikTok Shop 商家后台完成人工验证，再点击重试。', {manualVerification:true});
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(new URL('/api/v3/seller/common/get', pageUrl).href, {
      credentials:'include', redirect:'error', signal:controller.signal
    });
    if(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters')) {
      throw verification();
    }
    if (!response.ok) {
      const {status} = response;
      const flags = status === 401 || status === 403 ? {merchantDenied:true, merchantStatus:status} :
        status === 429 ? {rateLimited:true} : {};
      throw fail(`无法读取当前店铺身份（HTTP ${status}）。请确认商家后台已登录，再点击重试。`, flags);
    }
    const payload = parseResponse(await response.text());
    if (String(payload?.code)==='10000') throw verification();
    const seller = payload?.data?.seller;
    const sellerId = String(seller?.seller_id ?? '');
    const region = String(seller?.shop_region ?? '').trim().toUpperCase();
    if (String(payload?.code) !== '0' || !/^\d+$/.test(sellerId) || !region) {
      const limited = String(payload?.code) === '429' ||
        /\b429\b|rate.?limit|too many requests|请求(过于|太)频繁|访问频繁/i.test(String(payload?.message || ''));
      throw fail('未能从商家后台确认当前店铺和地区，请切到对应店铺后点击重试。', limited ? {rateLimited:true} : {});
    }
    const sellerType = Number(seller.seller_type);
    const local = region === 'ID' || sellerType === 2 || (!Number.isFinite(sellerType) && String(seller.region_code ?? '').trim().toUpperCase() === region);
    if (!includeShopName) return {sellerId, region, local};
    const global = payload.data.global_seller;
    const globalSellerId = String(global?.global_seller_id ?? '');
    const globalRegion = (Array.isArray(global?.seller_map) ? global.seller_map : []).find(item=>String(item?.seller_id)===globalSellerId)?.region || global?.base_region;
    const bindingKey = /^\d{1,32}$/.test(globalSellerId) ? globalSellerId+String(globalRegion||'-deft').trim().toUpperCase() : '';
    // Aurora v3.3.2 pluginShopSummary reads these two states from seller/common/get.
    const shopStatus = typeof seller.shop_status === 'string' ? Number(seller.shop_status) : seller.shop_status;
    return {sellerId, region, local, name:String(seller.shop_name||seller.global_shop_name||payload.data.company_name||'').trim(),bindingKey,
      sellerType:merchantSellerType(seller),
      ...([2,3].includes(shopStatus) ? {shopStatus} : {})};
  } catch (error) {
    if (error?.productReadMessage) throw error;
    throw fail('无法读取当前店铺身份。请确认商家后台已登录，再点击重试。',
      {disconnected:error instanceof TypeError||error?.name==='AbortError'});
  } finally {
    clearTimeout(timeout);
  }
}

export const OMNIA_REGIONS='GB UK IE NO AT BE CZ DE ES FR GR HU IT NL PL PT'.split(' ');

export function merchantApiOrigin({region, local}) {
  // Aurora v3.2.2 constantRegion routes UK/GB to the same local host.
  const europe = OMNIA_REGIONS;
  const other = 'US JP MY VN PH SG TH ID SA BR MX'.split(' ');
  if (!europe.includes(region) && !other.includes(region)) {
    const message='当前店铺地区尚不支持读取商品。';
    throw Object.assign(new Error(message), {productReadMessage:message});
  }
  if (region === 'ID') return 'https://seller-id.tokopedia.com';
  if (local) return `https://seller-${region === 'GB' ? 'uk' : region.toLowerCase()}.tiktok.com`;
  if (region === 'US') return 'https://seller.us.tiktokshopglobalselling.com';
  return `https://api16-normal-${europe.includes(region) ? 'no1a' : 'sg'}.tiktokshopglobalselling.com`;
}

// A local seller page can use a regional cross-border API. Match the page
// against the verified shop country, never infer an API from the page host.
export function matchesSellerPage(page, region) {
  const match = /^seller(?:[.-]([a-z]{2}))?\.(tiktokshopglobalselling|tiktokglobalshop|tiktokshop|tiktok|tokopedia)\.com$/.exec(page.hostname);
  if (!match || (match[2] === 'tokopedia' && region !== 'ID')) return false;
  const codes = ['GB','UK'].includes(region) ? ['GB','UK'] : [region];
  const sameRegion = code => codes.includes(code.toUpperCase());
  return (!match[1] || sameRegion(match[1])) && page.searchParams.getAll('shop_region').every(sameRegion);
}

export function isTablessSeller({tabless,tabId,documentId,url,shop}) {
  if(tabless!==true||tabId!=null||documentId!=null||!shop?.bindingKey||!/^\d+$/.test(shop.sellerId))return false;
  try {
    const page=new URL(url),{region,origin}=shop;
    return page.protocol==='https:'&&!page.port&&(url===page.origin||url===page.origin+'/')&&matchesSellerPage(page,region)&&
      (origin===merchantApiOrigin({region,local:true})||origin===merchantApiOrigin({region,local:false}));
  } catch {return false;}
}

/** With no merchantPage argument, suitable for chrome.scripting.executeScript in MAIN.
 * Endpoint/shape provenance: notes/product-adapter.md. No author backend or shop writes.
 */
export async function readProducts(options = {}, merchantPage = '', pageContext = null) {
  // Chrome can omit InjectionResult.result when the injected promise rejects.
  try {
    return {ok:true,data:await read()};
  } catch(error) {
    return {ok:false,error:error?.productReadMessage || '处理商品数据时出错，请重试。',
      ...(/人工验证|HTTP 401|HTTP 403|拒绝读取/.test(error?.productReadMessage||'')?{readBlocked:true}:{}),
      ...(error?.manualVerification?{manualVerification:true}:{}),
      ...(error?.merchantDenied?{merchantStatus:error.merchantStatus,merchantDenied:true}:{}),
      ...(error?.rateLimited?{rateLimited:true}:{}),
      ...(error?.missingListContext?{missingListContext:true}:{}),...(error?.scopeChanged?{scopeChanged:true}:{})};
  }

  function failure(message) {
    return Object.assign(new Error(message),{productReadMessage:message});
  }

  async function read() {
    const listPath = '/api/v1/product/local/products/list';
    const metricsPath = '/api/v2/insights/seller/ttp/product/list';
    const record = value => value!==null&&typeof value==='object'&&!Array.isArray(value);
    const numeric = value => typeof value==='number'||typeof value==='string'&&value.trim()?Number(value):NaN;
    const allowedHost = host => /(^|\.)(tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tokopedia\.com)$/.test(host);
    const warnings = [];
    const page = Math.max(1, Math.floor(Number(options.page) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(options.pageSize) || 50)));
    const pageUrl = new URL(merchantPage || location.href);
    // metricsRead is created and retained by the extension background, never supplied by the UI.
    const metricsRead=options.metricsRead;
    const useMerchantIdentity = Boolean(merchantPage);
    const sellerHost = /^seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
    if (pageUrl.protocol !== 'https:' || !sellerHost.test(pageUrl.hostname) || pageUrl.port || pageUrl.username || pageUrl.password || /^\/affiliate(?:\/|$)/i.test(pageUrl.pathname)) {
      throw failure('请在已登录的 TikTok Shop 商家后台打开。');
    }

    // Take context only from real requests issued by this document. Never infer a seller from arbitrary storage.
    function latestListRequest() {
      const entries=performance.getEntriesByType('resource');
      let latest;
      for(const entry of entries){
        if((latest&&entry.startTime<=latest.at)||!entry.name.includes(listPath))continue;
        try{
          const url=new URL(entry.name);
          if(url.protocol==='https:'&&allowedHost(url.hostname)&&url.pathname===listPath&&url.searchParams.get('oec_seller_id'))latest={url,at:entry.startTime};
        }catch{/* Ignore invalid resource URLs. */}
      }
      return latest;
    }
    const startingPage = pageUrl.href;
    if(metricsRead&&metricsRead.pageUrl!==startingPage)throw scopeFailure('商品页面已切换，请重新打开网页内的 星轨入口。');
    // Only scheduled background reads carry a binding. Check it on both
    // identity requests already made per page, without returning it to the UI.
    const binding=options.expectedBindingKey;
    const identityOptions=binding?{includeShopName:true}:undefined;
    if(binding&&(!useMerchantIdentity||metricsRead||pageContext||!options.expectedSellerId||
        !options.expectedOrigin||!options.expectedRegion))throw scopeFailure('商品任务缺少已核实的店铺来源。');
    const merchant = useMerchantIdentity ? metricsRead?.merchant??await readMerchantIdentity(pageUrl, parseKeepingIntegers,identityOptions) : null;
    const sellerType=options.expectedSellerType??merchant?.sellerType;
    function verifyBinding(current){
      if(binding&&(current.bindingKey!==binding||(sellerType&&current.sellerType&&sellerType!==current.sellerType)))
        throw scopeFailure('商品任务的店铺授权或店型已变化。');
    }
    verifyBinding(merchant);
    let captured = merchant ? null : latestListRequest();
    if (!merchant && options.waitForList === true) {
      for (let attempt=0; !captured && attempt<12; attempt++) {
        await new Promise(resolve=>setTimeout(resolve,200));
        if (location.href!==startingPage) throw failure('商品页面已切换，请重新打开网页内的 星轨入口。');
        captured = latestListRequest();
      }
    }
    if (!merchant && !captured) {
      throw Object.assign(failure('当前页面的商品列表请求上下文缺失。'),{missingListContext:true});
    }
    const sellerId = merchant?.sellerId ?? captured.url.searchParams.get('oec_seller_id');
    if (!/^\d+$/.test(sellerId)) throw failure('当前店铺 ID 缺失，请刷新商家页面后重试。');
    const explicitSeller = pageUrl.searchParams.get('oec_seller_id');
    if (explicitSeller && explicitSeller !== sellerId) throw scopeFailure('店铺正在切换，请刷新商家页面后重试。');
    if (options.expectedSellerId && String(options.expectedSellerId) !== sellerId) throw scopeFailure('店铺正在切换，请重新加载商品。');
    const queryKeys = ['locale','language','oec_seller_id','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'];
    const origin = merchant ? merchantApiOrigin(merchant) : captured.url.origin;
    if(options.expectedOrigin&&options.expectedOrigin!==origin)throw scopeFailure('店铺地区正在切换，请重新加载商品。');
    const params = new URLSearchParams(merchant ? {locale:'zh-CN',language:'zh-CN',oec_seller_id:sellerId,aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web'} : {});
    if (captured) for (const key of queryKeys) if(captured.url.searchParams.has(key)) params.set(key,captured.url.searchParams.get(key));
    if (merchant && pageContext?.sellerId===sellerId && [pageUrl.origin,origin].includes(pageContext.origin)) {
      for (const key of queryKeys) {
        const value=pageContext.query?.[key];
        if(key!=='oec_seller_id'&&typeof value==='string'&&value.trim())params.set(key,value.trim());
      }
    }
    const context = {sellerId,origin,pageUrl:pageUrl.origin+pageUrl.pathname};
    const headers = {'accept':'application/json, text/plain, */*','content-type':'application/json','agw-js-conv':'str'};
    const observed=merchant ? null : window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;
    const observedHeaders=kind=>{
      const entry=observed?.[kind];const result={};
      if(!entry||entry.origin!==context.origin||entry.sellerId!==sellerId)return result;
      for(const [key,value] of Object.entries(entry.headers||{})){
        if(key==='x-tt-oec-region'&&/^[a-zA-Z-]{2,12}$/.test(String(value)))result[key]=String(value);
        if(key==='agw-js-conv'&&value==='str')result[key]=value;
      }
      return result;
    };
    const listHeaders=merchant ? {'x-tt-oec-region':merchant.region} : observedHeaders('list');
    const metricsHeaders=merchant ? listHeaders : observedHeaders('metrics');
    context.region=merchant?.region ?? listHeaders['x-tt-oec-region'] ?? '';
    if(options.expectedRegion&&context.region&&String(options.expectedRegion).toUpperCase()!==context.region.toUpperCase())throw scopeFailure('店铺地区正在切换，请重新加载商品。');
    if(metricsRead&&(context.sellerId!==metricsRead.sellerId||context.origin!==metricsRead.origin||context.region!==metricsRead.region))throw scopeFailure('店铺或地区已切换，本次曝光数据已丢弃。');
    if(options.scopeOnly){assertScope();return {context};}
    if(!listHeaders['x-tt-oec-region'])warnings.push('尚未观察到原页面的地区请求头；跨境店铺接口兼容性待实店验证，可刷新商品列表后重试');
    // Preserve unsafe integers and monetary decimals before JSON.parse rounds them.
    // The scanner respects strings/escapes; numeric-looking product names are never rewritten.
    function parseKeepingIntegers(text) {
      let output='',inString=false,escaped=false;
      const numeric=/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
      for(let i=0;i<text.length;i++){
        const ch=text[i];
        if(inString){output+=ch;if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')inString=false;continue;}
        if(ch==='"'){inString=true;output+=ch;continue;}
        if(ch==='-'||/\d/.test(ch)){
          numeric.lastIndex=i;
          const token=numeric.exec(text)?.[0];
          if(token){
            const money=/"(?:amount|(?:min|max)_(?:sale|promotion)_price|(?:video_|product_card_)?gmv)"\s*:\s*$/.test(text.slice(Math.max(0,i-48),i));
            output+=money||(/^-?\d+$/.test(token)&&!Number.isSafeInteger(Number(token)))?JSON.stringify(token):token;
            i+=token.length-1;
            continue;
          }
        }
        output+=ch;
      }
      return JSON.parse(output);
    }
    function assertScope() {
      if (merchant) return;
      if(location.href!==startingPage)throw scopeFailure('商品页面已切换，请重新打开网页内的 星轨入口。');
      if(context.region&&observedHeaders('list')['x-tt-oec-region']?.toUpperCase()!==context.region.toUpperCase())throw scopeFailure('店铺地区正在切换，请重新加载商品。');
      const latest=latestListRequest()?.url;
      if(latest&&(latest.searchParams.get('oec_seller_id')!==sellerId||latest.origin!==context.origin))throw scopeFailure('店铺正在切换，请重新加载商品。');
    }

    async function confirmScope(){
      assertScope();
      if(!merchant)return;
      const current=await readMerchantIdentity(pageUrl, parseKeepingIntegers,identityOptions);
      verifyBinding(current);
      if(current.sellerId!==sellerId||current.region!==merchant.region||current.local!==merchant.local)throw scopeFailure('店铺正在切换，请重新加载商品。');
    }

    function id(value){if(typeof value==='number'&&!Number.isSafeInteger(value))throw failure('商品 ID 精度无效，请刷新商品列表后重试。');return value==null?'':String(value).trim();}

    function metricRange(){
      const today=new Date(),start=new Date();start.setDate(start.getDate()-7);
      const range=Array.isArray(options.dateRange)?options.dateRange:[start.toISOString().split('T')[0],today.toISOString().split('T')[0]];
      if(range.length!==2||range.some(value=>typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)||range[1]<range[0])throw failure('曝光数据时间范围无效。');
      return range;
    }

    async function loadMetrics(productIds,range){
      const endDate=new Date(range[1]+'T00:00:00');endDate.setDate(endDate.getDate()+1);
      const end=endDate.getFullYear()+'-'+String(endDate.getMonth()+1).padStart(2,'0')+'-'+String(endDate.getDate()).padStart(2,'0');
      const fetchPage=async page=>{
        const response=await request(metricsPath,{request:{time_descriptor:{start:range[0],end},search:{},
          filter:productIds.length?{product_ids:productIds}:{},list_control:{rules:[{direction:2,field:'gmv'}],pagination:{size:100,page}}}},{use_content_type_definition:1});
        const data=response?.data;
        if(!record(data))throw failure('曝光数据响应格式无效');
        const strict=options.performanceVersion===1;
        const items=strict?data.items:data.items??[];
        if(!Array.isArray(items)||items.some(item=>!record(item)||!record(item.meta)||!String(item.meta.product_id??'').trim()||!record(item.stats))){
          throw failure('曝光数据响应格式无效');
        }
        const {list_control:control}=data;
        const pagination=control?.next_pagination;
        const totalPages=numeric(pagination?.total_page??1);
        if(control!=null&&!record(control)||pagination!=null&&!record(pagination)||!Number.isSafeInteger(totalPages)||totalPages<0){
          throw failure('曝光数据分页格式无效');
        }
        const stats=items.map(item=>[id(item.meta.product_id),item.stats]);
        if(strict){
          const ids=new Set(productIds);
          if(items.length>100||page>=(totalPages||1)||(!totalPages&&items.length)||(!items.length&&totalPages>1)||
              (pagination?.total_page==null&&items.length===100&&(!ids.size||ids.size>100))||
              new Set(stats.map(([key])=>key)).size!==stats.length||
              stats.some(([key])=>!/^\d{1,32}$/.test(key)))throw failure('商品经营分页或商品编号不完整。');
          // A batch of at most 100 cannot have 100 unique rows AND more pages.
          // Discard that page. Only the catalog reader may start a new scan.
          if(options.detectIgnoredFilter&&page===0&&ids.size&&ids.size<=100&&stats.length===100&&totalPages>1)
            return {filterIgnored:true,stats:[],totalPages};
          if(ids.size&&stats.some(([key])=>!ids.has(key)))throw failure('商品经营分页或商品编号不完整。');
        }
        return {stats,totalPages:totalPages||1};
      };
      if(options.metricsPage!==undefined){const page=Number(options.metricsPage);if(!Number.isSafeInteger(page)||page<0)throw failure('曝光数据分页无效。');const data=await fetchPage(page);return {...data,page,complete:page+1>=data.totalPages,warnings:[]};}
      const {stats,totalPages}=await fetchPage(0);
      for(let page=1;page<totalPages;page+=2){
        const pages=page+1<totalPages?[page,page+1]:[page];
        const batches=await Promise.all(pages.map(fetchPage));
        for(const batch of batches)stats.push(...batch.stats);
      }
      return {stats,warnings:[]};
    }
    let listSource;
    async function request(path,body,extra={}) {
      assertScope();
      const u=new URL(path,context.origin);u.search=new URLSearchParams(params).toString();
      for(const [key,value] of Object.entries(extra))u.searchParams.set(key,String(value));
      if(options.reportShopCount && path===listPath && page===1)listSource=u.href;
      const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),25000);
      try {
        const response=await fetch(u.href,{method:body?'POST':'GET',headers:{...headers,...(body?metricsHeaders:listHeaders)},credentials:'include',...(merchant?{redirect:'error'}:{}),
          ...(binding?{cache:'no-store',referrerPolicy:'no-referrer'}:{}),...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal});
        const verification=()=>Object.assign(failure('请先在 TikTok Shop 商家后台完成人工验证，再点击重试。'),{manualVerification:true});
        if(response.headers.get('bdturing-verify')||response.headers.get('x-vc-bdturing-parameters'))throw verification();
        const raw=await response.text();
        let payload;
        try{payload=parseKeepingIntegers(raw);}catch{/* HTTP failures may return HTML. */}
        const codes=[payload?.code,payload?.data?.code,payload?.base_resp?.code].map(numeric).filter(Number.isSafeInteger);
        if(codes.includes(10000))throw verification();
        if(response.status===429||codes.includes(429)||/\b429\b|rate.?limit|too many requests|请求(过于|太)频繁|访问频繁/i.test(String(payload?.message||'')))
          throw Object.assign(failure('商品读取受到平台限流（429）。'),{rateLimited:true});
        const denied=[response.status,...codes].find(code=>code===401||code===403);
        if(denied)throw Object.assign(failure('TikTok Shop 拒绝读取商品（HTTP '+denied+'）。请确认商家后台已登录且有权限查看商品，再点击重试。'),{merchantStatus:denied,merchantDenied:true});
        if(!response.ok)throw failure('获取商品数据失败（HTTP '+response.status+'）。');
        if(!record(payload))throw failure('TikTok Shop 返回的商品数据格式异常。请确认商家后台没有跳到登录或验证页面，再点击重试。');
        const code=payload?.code;
        if(String(code)!=='0'||(options.performanceVersion===1&&codes.some(value=>value!==0))){
          const failedCode=codes.find(value=>value!==0)??code;
          const safeCode=/^-?\d{1,12}$/.test(String(failedCode))?String(failedCode):'未知';
          throw failure(safeCode==='10000'?'请先在 TikTok Shop 商家后台完成人工验证，再点击重试。':'获取商品数据失败（TikTok 错误码 '+safeCode+'）。');
        }
        assertScope();return payload;
      } catch(error) {
        if(error?.productReadMessage)throw error;
        if(controller.signal.aborted)throw failure('TikTok Shop 商品请求超时，请点击重试。');
        throw failure('无法连接 TikTok Shop 商品接口。请确认商家后台仍处于登录状态，再点击重试。');
      } finally {clearTimeout(timeout);}
    }
    const range=metricRange();
    if(metricsRead||options.metricsOnly){
      const supplied=options.metricsProductIds;
      if(supplied!==undefined&&(!Array.isArray(supplied)||supplied.some(value=>typeof value!=='string'||!/^\d+$/.test(value))))throw failure('曝光商品 ID 无效。');
      const result=await loadMetrics(supplied??metricsRead?.productIds??[],range);
      await confirmScope();
      return result;
    }
    const payload=await request(listPath,null,{page_number:page,page_size:pageSize,sku_number:'0',is_need_target_stock:'true',same_product_page_size:'3',product_sort_fields:3,product_sort_types:0,tab_id:2});
    const data=payload.data;
    if(!record(data))throw failure('TikTok Shop 返回的商品列表结构异常。');
    const rawProducts=data.products;
    const total=numeric(data.total_product_count);
    if(!Number.isSafeInteger(total)||total<0)throw failure('TikTok Shop 返回的商品总量或分页结构异常。');
    if(options.countOnly){await confirmScope();return {total,context};}
    if(binding&&page===1&&total>=10000&&options.captureCatalog&&options.storeList&&listSource){
      await confirmScope();
      return {products:[],total,page,pageSize,context,shopReceipt:{sourceUrl:listSource,rawCount:data.total_product_count}};
    }
    const reportedSize=numeric(data.page_size);
    const batchSize=Number.isSafeInteger(reportedSize)&&reportedSize>0&&reportedSize<=100?reportedSize:pageSize;
    const needsProducts=total>0&&(page-1)*batchSize<total;
    if(rawProducts==null?needsProducts:!Array.isArray(rawProducts))throw failure('TikTok Shop 返回的商品列表结构异常。');
    if(needsProducts&&!rawProducts.length&&(page===1||options.storeList))throw failure('TikTok Shop 返回的商品总量或分页结构异常。');
    const decimal=value=>typeof value==='string'&&/^\d+(\.\d+)?$/.test(value.trim())?value.trim():null;
    function priceLabel(range,kind,low,high){
      const display=(edge,amount)=>{
        const label=range[edge+'_'+kind+'_price_display'];
        return typeof label==='string'&&label.trim()?label.trim():amount;
      };
      const a=display('min',low),b=display('max',high);
      if(a==null&&b==null)return '';
      return a===b?a:(a??'—')+' ~ '+(b??'—');
    }
    const ratio=(sale,promo)=>{
      if(!(Number(sale)>0)||promo==null||!Number.isFinite(Number(sale))||Number(promo)>Number(sale))return;
      const percent=((1-Number(promo)/Number(sale))*100).toFixed(2);
      if(percent==='100.00'&&!/^0+(\.0+)?$/.test(promo))return;
      return percent.replace('.00','');
    };
    const products=(rawProducts||[]).map(product=>{
      if(!record(product)||!String(product.product_id??'').trim()||typeof product.product_name!=='string')throw failure('TikTok Shop 返回的商品数据格式无效。');
      const range=product.price_range||{};
      const category=product.categories?.find(item=>item.level===3)||product.categories?.find(item=>item.is_leaf)||product.categories?.at(-1);
      const minPrice=decimal(range.min_sale_price),maxPrice=decimal(range.max_sale_price);
      const minPromo=decimal(range.min_promotion_price),maxPromo=decimal(range.max_promotion_price);
      const price=priceLabel(range,'sale',minPrice,maxPrice),promotionPrice=priceLabel(range,'promotion',minPromo,maxPromo);
      const minRatio=ratio(minPrice,minPromo),maxRatio=ratio(maxPrice,maxPromo);
      const discountRatio=minRatio&&maxRatio&&(minRatio!=='0'||maxRatio!=='0')?'折扣比例: '+(minRatio===maxRatio?minRatio+'%':minRatio+'% ~ '+maxRatio+'%'):'';
      const rawStock=product.total_available_stock;
      const quantity=typeof rawStock==='string'&&/^\d+$/.test(rawStock.trim())?Number(rawStock):rawStock;
      const stock=Number.isSafeInteger(quantity)&&quantity>=0?quantity:null;
      const promotions=Array.isArray(product.effective_promotions)?product.effective_promotions.filter(record).map(row=>({
        ...(typeof row.promotion_id==='string'&&/^\d{1,32}$/.test(row.promotion_id)||Number.isSafeInteger(row.promotion_id)&&row.promotion_id>=0?{promotion_id:String(row.promotion_id)}:{}),
        ...(typeof row.promotion_name==='string'&&row.promotion_name.trim()?{promotion_name:row.promotion_name.trim()}:{})
      })).filter(row=>row.promotion_id||row.promotion_name):null;
      const displayPromotion=promotions?.length?'关联促销: '+(promotions[0].promotion_name||promotions[0].promotion_id)+(promotions.length>1?' ...+'+(promotions.length-1):''):'';
      const code=range.currency??range.currency_code??product.currency??product.currency_code;
      const offer={...(stock!=null?{stock}:{}),...(minPromo!=null?{min_promotion_price:minPromo}:{}),
        ...(maxPromo!=null?{max_promotion_price:maxPromo}:{}),
        ...(typeof code==='string'&&/^[a-z]{3}$/i.test(code)?{currency:code.toUpperCase()}:{}),
        ...(promotions&&(!product.effective_promotions.length||promotions.length)?{promotions}:{})};
      return {id:id(product.product_id),title:product.product_name,image:product.image?.thumb_url_list?.[0]||product.image?.url_list?.[0]||'',price,minPrice,maxPrice,promotionPrice,discount_ratio:discountRatio,display_promotion:displayPromotion,stock,categoryId:id(category?.id),categoryName:String(category?.name||''),create_time:product.edit_time?.create_time||0,update_time:product.edit_time?.update_time||0,product_status:product.product_status||0,gmvInfos:{stats:{}},
        ...(options.captureCatalog?{offer,sku_count:product.total_sku_count||0,seller_sku:product.skus?.[0]?.seller_sku||''}:{}),
        ...(options.opportunityCandidates?{leafLevel:category?.level,secondCategoryId:id(product.categories?.[1]?.id),secondCategoryName:String(product.categories?.[1]?.name||'')}:{})};
    });
    let metricsLoaded=false;
    const productIds=products.map(product=>product.id);
    if(options.includeMetrics!==false&&!options.deferMetrics&&products.length){
      try {
        const metrics=await loadMetrics(productIds,range);
        const stats=new Map(metrics.stats);
        for(const product of products){const entry=stats.get(product.id);if(entry&&typeof entry==='object')product.gmvInfos={stats:entry};}
        metricsLoaded=true;
        warnings.push(...metrics.warnings);
      } catch(error){warnings.push('加载曝光数据失败：'+(error.name==='AbortError'?'请求超时':error.message));}
    }
    await confirmScope();
    return {products,total,page,pageSize:batchSize,hasMore:page*batchSize<total,context,warnings,metricsLoaded,dateRange:range,
      ...(listSource?{shopReceipt:{sourceUrl:listSource,rawCount:data.total_product_count}}:{}),
      ...(options.deferMetrics&&products.length?{metricsRead:{...context,pageUrl:startingPage,merchant,productIds:options.storeMetrics?[]:productIds}}:{})};
  }

  function scopeFailure(message){return Object.assign(failure(message),{scopeChanged:true});}
}

// Optional base parameters from the current merchant tab. Identity still comes from common/get.
export function readSellerPageQuery(expectedPage, requiredKey) {
  if(location.href!==expectedPage)return null;
  const allowedHost=/^(?:seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)|api16-normal-(?:no1a|sg)\.tiktokshopglobalselling\.com)$/i;
  const keys=['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height',
    'browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','timezone_offset','fp'];
  const entries=performance.getEntriesByType('resource');
  for(let index=entries.length-1;index>=0;index--){
    let url;
    try{url=new URL(entries[index].name);}catch{continue;}
    if(url.protocol!=='https:'||url.port||url.username||url.password||!allowedHost.test(url.hostname)||!url.pathname.startsWith('/api/'))continue;
    const sellerId=url.searchParams.get('oec_seller_id');
    if(!/^\d+$/.test(sellerId||''))continue;
    const query=Object.fromEntries(keys.filter(key=>url.searchParams.has(key)).map(key=>[key,url.searchParams.get(key)]));
    if(requiredKey?query[requiredKey]:Object.keys(query).length)return {sellerId,origin:url.origin,query};
  }
  return null;
}
