import {operationsShopKey} from './operations-model.js';
import {isTablessSeller,readProducts,readSellerPageQuery} from './product-adapter.js';
import {normalizeProductStats,recentProductDates} from './operations-product-values.js';
import {shopHealthPacer,isRateLimited} from './shop-health-adapter.js';
import {merchantPause} from './operations-metric-sync.js';

const changed=()=>Object.assign(new Error('商品经营数据所属店铺或页面已变化。'),{scopeChanged:true});
const incomplete=()=>new Error('商品经营数据分页不完整。');
const critical=error=>error.scopeChanged||[401,403,409].includes(error.status);

// Only publish IDs from the authorized catalog, including when the platform
// ignores the batch filter and returns a shop-wide ranking.
async function readWindow({bound,ids,dateRange,context,read,pace,stale}) {
  const {sellerId,origin,region}=bound.shop;
  const ownership=bound.tabless?{expectedBindingKey:bound.shop.bindingKey,expectedSellerType:bound.shop.sellerType}:{};
  const values=new Map(),allowed=new Set(ids);
  async function collect(batch,expectedPages){
    const ranking=!batch.length,seen=ranking?new Set():values;
    let pages=expectedPages??1;
    for(let page=0;page<pages;page++){
      await pace();
      await bound.assertPage();
      if(stale())throw incomplete();
      const reply=await read({metricsOnly:true,metricsPage:page,metricsProductIds:batch,performanceVersion:1,dateRange,
        detectIgnoredFilter:!ranking&&page===0,
        expectedSellerId:sellerId,expectedOrigin:origin,expectedRegion:region,...ownership},bound.url,context);
      await bound.assertPage();
      if(reply?.scopeChanged)throw changed();
      if(reply?.ok!==true){
        throw Object.assign(incomplete(),{rateLimited:reply?.rateLimited||isRateLimited(reply?.error),
          manualVerification:reply?.manualVerification||(reply?.readBlocked&&!reply.merchantStatus),merchantStatus:reply?.merchantStatus});
      }
      const data=reply.data;
      const limit=ranking?100:batch.length;
      if(!ranking&&page===0&&data?.filterIgnored){
        if(!Number.isSafeInteger(data.totalPages)||data.totalPages<2||data.totalPages>100)throw incomplete();
        return data.totalPages;
      }
      if(!Number.isSafeInteger(data?.totalPages)||data.totalPages<1||data.totalPages>limit||
        data.page!==page||((ranking||page)&&data.totalPages!==pages)||data.complete!==(page+1===data.totalPages)||
        !Array.isArray(data.stats)||data.stats.length>limit||(!data.stats.length&&data.totalPages>1)||
        (ranking&&!data.complete&&data.stats.length!==100))throw incomplete();
      pages=data.totalPages;
      for(const row of data.stats){
        if(!Array.isArray(row)||seen.has(row[0]))throw incomplete();
        if(ranking){
          seen.add(row[0]);
          if(!allowed.has(row[0]))continue;
        }else if(!batch.includes(row[0]))throw incomplete();
        values.set(row[0],normalizeProductStats(row[1]));
      }
    }
  }
  for(let start=0;start<ids.length;start+=100){
    const rankingPages=await collect(ids.slice(start,start+100));
    if(!rankingPages)continue;
    values.clear();
    await collect([],rankingPages);
    if(!values.size)throw incomplete();
    break;
  }
  return ids.map(product_id=>({product_id,stats:values.get(product_id)??{}}));
}

export function productPerformance({chrome,request,connection,bound,now,read=readProducts,pace=shopHealthPacer()}){
  const {tabId,documentId,url,shop}=bound;
  const tabless=isTablessSeller(bound);
  const scope={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
  const local=chrome.storage.local;
  const pending='operationsPerformancePending:'+JSON.stringify([connection.origin,connection.username,scope.bindingKey,scope.key]);
  const send=async(route,body)=>{
    await bound.assertPage();
    const result=await request(connection,'products/'+route,{...scope,...body});
    await bound.assertPage();
    return result;
  };
  async function reconcile(){
    const prior=(await local.get(pending))[pending];
    if(!prior)return;
    try{
      const reply=await send('performance-status',prior);
      if(typeof reply?.saved==='boolean'||reply?.skip==='unbound'){
        await local.remove(pending);
        return reply.skip?{status:'unbound'}:reply;
      }
    }catch(error){if(critical(error))throw error;}
    return {status:'unconfirmed',nextSyncAt:now()+300000};
  }

  async function run(autoId){
    const catalog=await send('performance-ids',{autoId});
    if(catalog?.skip)return {status:catalog.skip==='incomplete'?'partial':catalog.skip,nextSyncAt:catalog.nextSyncAt};
    const {sequence,product_ids:ids}=catalog??{};
    if(!Number.isSafeInteger(sequence)||sequence<1||!Array.isArray(ids)||!ids.length||ids.length>9999||
       new Set(ids).size!==ids.length||!ids.every(id=>typeof id==='string'&&/^\d{1,32}$/.test(id)))throw changed();
    const observedAt=now(),dateRange=recentProductDates(7,observedAt);
    const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Long worker reads can span a sleep or a change of calendar day. Keep
    // the last good period and let the service schedule a fresh read.
    const stale=()=>tabless&&(recentProductDates(7,now())[1]!==dateRange[1]||
      Intl.DateTimeFormat().resolvedOptions().timeZone!==timeZone);
    const ticket={autoId,sequence};
    let items,retry;
    try{
      await bound.assertCurrent();
      let context=null;
      if(!tabless){
        const [page]=await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},
          world:'MAIN',func:readSellerPageQuery,args:[url]});
        if(page?.documentId!==documentId||page.frameId!==0)throw changed();
        context=page.result;
      }
      items=await readWindow({bound,ids,dateRange,context,read,pace,stale});
      await bound.assertCurrent();
    }catch(error){
      if(critical(error))throw error;
      items=undefined;
      retry=merchantPause(error);
    }
    // Only receipt coordinates survive a worker restart. Never replay an
    // ambiguous write or cache the merchant's response in extension storage.
    await bound.assertPage();
    await local.set({[pending]:ticket});
    if(items&&stale())items=undefined;
    let reply;
    try{
      reply=await send('performance',{...ticket,observedAt,dateRange,timeZone,
        ...(items?{items}:{failed:true}),...(retry?{retry}:{})});
    }catch(error){
      if(critical(error))throw error;
      // A rejected request body was not accepted. Record a failed observation
      // so a permanent payload error cannot turn into a five-minute hot loop.
      if(items&&[400,413].includes(error.status)){
        items=undefined;
        try{reply=await send('performance',{...ticket,observedAt,failed:true});}
        catch(failure){if(critical(failure))throw failure;}
      }
    }
    if(typeof reply?.saved!=='boolean')reply=await reconcile();
    else await local.remove(pending);
    const status=retry||reply?.status||(!reply?.saved?reply?.saved===false?'changed':'unconfirmed':
      !items?'performanceFailed':reply.partial?'performancePartial':'performance');
    return {status,nextSyncAt:reply?.nextSyncAt};
  }
  return tabless||(!bound.tabless&&Number.isInteger(tabId)&&tabId>0&&documentId)?{reconcile,run}:{reconcile};
}
