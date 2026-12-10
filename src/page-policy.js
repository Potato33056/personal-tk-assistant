// Source conditions: notes/page-integration.md. Classic content script; no page data is read here.
(() => {
  const defaults=Object.freeze({showTikTokSellerBtn:true,showAutoSubmitToolBar:true,showMiaoshouDrawerBtn:true,showPluginWindowLite:true,showQualification:true,showFlashSaleEndTools:true,showTikTokCreatorTools:true,showShoppableVideoTools:true,showProductRankingTools:true});
  const seller=/^seller(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
  const affiliate=/^affiliate(?:[.-][a-z0-9-]+)*\.(?:tiktokshopglobalselling\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktok\.com|tokopedia\.com)$/i;
  // Aurora v3.3.2 exportToolsRoute (1yiyw).
  function publicGatherLabel(host,path){
    if(/(^|\.)shein\.com(?:\.(?:mx|us))?$/i.test(host))return /\/pdsearch(?:\/|$)/i.test(path)?'采集数据':'';
    if(!/^(?:(?:shop|www)\.)?tiktok\.com$/i.test(host))return '';
    const home=host==='shop.tiktok.com'&&/^\/([a-z]{2})\/?$/i.exec(path);
    if(home)return `采集 ${home[1].toUpperCase()} 站首页商品`;
    return /^\/(?:shop\/)?[a-z]{2}\/(?:c|s|store|search)(?:\/|$)/i.test(path)||
      /^\/shop\/(?:store|s|search)(?:\/|$)/i.test(path)?'采集数据':'';
  }
  function resolve(address,settings={}){
    let url;try{url=new URL(address);}catch{return {supported:false,mainEntry:false,tools:[],contextKey:''};}
    const flags={...defaults,...settings},host=url.hostname,path=url.pathname;
    const safe=url.protocol==='https:'&&!url.username&&!url.password&&!url.port;
    const isSeller=safe&&seller.test(host),isAffiliate=safe&&(affiliate.test(host)||isSeller&&/^\/affiliate(?:\/|$)/i.test(path));
    const isMiaoshou=safe&&host==='erp.91miaoshou.com';
    const hashPath=url.hash.slice(1).split('?')[0];
    const miaoshouPath=isMiaoshou&&hashPath.startsWith('/')?hashPath:path;
    const isMiaoshouBox=isMiaoshou&&/^\/(?:tiktok\/collect_box|common_collect_box)(?:\/items)?\/?$/.test(miaoshouPath);
    const isDuohong=safe&&host==='fx.obrase.com'&&path==='/hpiApp/web-shell/home2.html'&&/^#\/orderV6(?:\?|$)/.test(url.hash);
    const tools=[];const add=(id,label,flag,buttons)=>{if(!flag||flags[flag]!==false)tools.push({id,label,buttons});};
    const gatherLabel=safe?publicGatherLabel(host,path):'';
    if(gatherLabel)tools.push({id:'public-export',label:'商品采集工具',gatherLabel,buttons:[]});
    const has=parts=>parts.some(part=>path.includes(part));
    const sellerPanel=isSeller&&!isAffiliate,canOpenMain=sellerPanel||isDuohong||isMiaoshouBox;
    const platform=isDuohong?'duohong':isMiaoshouBox?'miaoshou':sellerPanel?'seller':'';
    const opportunityToolPage=sellerPanel&&/(?:^|\/)(?:product\/opportunity|opportunity-center\/(?:clue|global-search)|product-supply\/business-opportunity\/list)(?:\/|$)/.test(path);
    if(isSeller&&!isAffiliate){
      if(has(['product/manage']))add('products','商品管理工具','showPluginWindowLite',[{label:'显示曝光',kind:'checkbox'},{label:'显示AI优化',kind:'checkbox'},{label:'下载商品原图'},{label:'清理无流量'},{label:'生成AI带货视频'},{label:'AI图片优化'}]);
      if(opportunityToolPage)add('opportunities','自动整页提报工具条','showAutoSubmitToolBar',[{label:'查看商品机会',view:'opportunities'},{label:'自动整页提报(AI智能)'},{label:'采集页面商品同款'}]);
      if(has(['product/edit','product/local/edit']))add('edit','商品信息',null,[]);
      if(has(['qualification']))add('qualification','商品合规优化','showQualification',[]);
      if(has(['promotion/marketing-tools/management'])&&url.searchParams.get('tab')==='3')add('flashsales','秒杀批量管理工具条','showFlashSaleEndTools',[{label:'批量结束秒杀活动'}]);
      if(has(['shoppable-videos/inspiration']))add('videos','带货视频下载工具条','showShoppableVideoTools',[{label:'重新检测'},{label:'下载指定视频'}]);
      if(has(['compass/marketing/product-rankings']))add('rankings','热卖榜采集导出工具条','showProductRankingTools',[]);
    }
    if(isAffiliate)add('affiliate','达人邀约工作台',null,[]);
    if(isMiaoshouBox||isMiaoshou&&has(['tiktok/item/item']))add('miaoshou','妙手AI工具箱浮窗','showMiaoshouDrawerBtn',[]);
    if(isMiaoshou&&has(['mercadolibre/collect_box/items']))add('mercado','妙手AI工具箱浮窗',null,[]);
    if(safe&&/(^|\.)tiktok\.com$/.test(host)&&/^\/@([^/?#]+)(?:\/video\/[^/?#]+\/?)?$/.test(path))add('creator','TikTok达人主页分析工具','showTikTokCreatorTools',[{label:'加载更多'},{label:'导出数据'}]);
    if(safe&&/(^|\.)fastmoss\.com$/.test(host)&&has(['e-commerce/hotvideo']))add('fastmoss','带货视频下载工具条','showShoppableVideoTools',[{label:'重新检测'},{label:'下载数量',kind:'number'}]);
    const query=new URLSearchParams(),hashQuery=new URLSearchParams(url.hash.split('?')[1]);
    for(const key of ['oec_seller_id','seller_id','shop_id','region','country','tab']){
      if(url.searchParams.has(key))query.set(key,url.searchParams.get(key));
      if((isDuohong||isMiaoshouBox)&&hashQuery.has(key))query.set('#'+key,hashQuery.get(key));
    }
    const mainEntry=isDuohong||isMiaoshouBox&&flags.showMiaoshouDrawerBtn!==false||sellerPanel&&flags.showTikTokSellerBtn!==false;
    const hashRoute=isDuohong||isMiaoshou&&hashPath.startsWith('/')?'#'+hashPath:'';
    return {supported:isSeller||canOpenMain||tools.length>0,mainEntry,canOpenMain,canReadProducts:sellerPanel,canReadOpportunities:sellerPanel,platform,tools,contextKey:safe?url.origin+path+hashRoute+'?'+query.toString():'',defaultView:isDuohong?'workbench-orders':isMiaoshouBox?'miaoshou-native':opportunityToolPage?'opportunities':'products',isSeller,isAffiliate};
  }
  globalThis.TKPagePolicy=Object.freeze({defaults,resolve});
})();
