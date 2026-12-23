import {operationsShopKey} from './operations-model.js';
import {matchesReceipt,summaryReceipt,summaryWriter,syncDueShopMetrics} from './operations-summary-sync.js';
import {checkProductPreflight,createProductPages,productUploadBlock,reconcileCatalog,scheduleProductSync,uploadCatalog} from './operations-product-sync.js';
import {isTablessSeller,readProducts,readSellerPageQuery} from './product-adapter.js';
import {isRateLimited} from './shop-health-adapter.js';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const stopped=()=>{throw Object.assign(new Error('商品读取已停止。'),{scopeChanged:true});};
const identity=(session,site)=>JSON.stringify([session.origin,session.username,site.bindingKey,operationsShopKey(site)]);
const sameSession=(a,b)=>a?.credential&&a.credential===b?.credential&&a.origin===b.origin&&a.username===b.username;

// Trusted caller only. The page cannot provide a receipt, an identity or a
// product array. No seller listener is installed without a verified provider.
export function createProductLoader({storedSession,local,request,now=Date.now,pause=delay,refresh}) {
  const jobs=new Map();
  function run(key,silent,work) {
    const old=jobs.get(key);
    if(old) {
      if(silent||!old.silent)return old.task;
      old.stop.abort();
      // Wait for both in-flight readers to drain. Reuse any intervening manual
      // request even when a late response from the original read failed.
      return old.task.catch(()=>{}).then(()=>run(key,false,work));
    }
    const stop=new AbortController();
    const task=Promise.resolve().then(()=>work(stop.signal)).finally(()=>{
      if(jobs.get(key)?.task===task)jobs.delete(key);
    });
    jobs.set(key,{task,stop,silent});
    return task;
  }

  async function manual(site,work) {
    const session={...await storedSession()};
    if(!session.credential)return work();
    return run(identity(session,site),false,async()=>{
      if(!sameSession(session,await storedSession()))stopped();
      return work();
    });
  }

  function schedule({schedule,isSellerPage,authorized,scope,cached,enabled,signal,readPage,pageSize,save,clear}) {
    let session;
    return scheduleProductSync({schedule,isSellerPage,authorized,scope,cached,enabled,signal,now,
      async preflight(shop) {
        session={...await storedSession()};
        if(!session.credential||signal?.aborted||jobs.has(identity(session,shop)))return;
        return checkProductPreflight({shop,local,request,now,storedSession:async()=>{
          const current=await storedSession();
          if(sameSession(session,current))return current;
        }});
      },
      load(site) {
        const key=identity(session,site);
        const account=[session.origin,session.username];
        const {bindingKey,origin,sellerId,region}=site;
        const target={bindingKey,key:operationsShopKey(site)};
        return run(key,true,async stop=>{
          const cancelled=()=>stop.aborted||signal?.aborted;
          const assertPage=async()=>{
            if(cancelled()||!await isSellerPage()||await authorized()!==true||!await enabled(site))stopped();
            const current=await scope();
            if(!sameSession(session,await storedSession())||!current||identity(session,current)!==key||cancelled())stopped();
          };
          const check=async()=>{
            if(await productUploadBlock(account,target,local,now()))stopped();
            await assertPage();
          };
          const send=(path,body)=>request(session,path,body);
          const observedAt=now();
          const result=await readCatalog({site,pageSize,readPage,check,pause});
          await check();
          const {total,items}=result;
          if(!total) {
            await clear(site);
            return {skip:'empty'};
          }
          const start=await send('summary/start',{shop:{bindingKey,origin,sellerId,region},observedAt,
            ...(items?{productVersion:1}:{})});
          if(!Number.isSafeInteger(start?.sequence)||start.sequence<1)return {skip:'no_sequence'};
          const {sequence}=start;
          await check();
          const count=await send('summary/finish',{key:target.key,sequence,group:'count',observedAt,value:{count:total}});
          if(count?.saved!==true)return {skip:'unconfirmed'};
          if(!items)return {skip:'too_many'};
          if(start.productVersion!==1)return {skip:'unsupported'};
          await check();
          const receipt=await uploadCatalog({items,total,scope:{...target,sequence},account,local,now,assertPage,
            request:send,silent:true,refresh:async()=>refresh?.(session,site,assertPage)});
          if(receipt?.status==='completed') {
            await assertPage();
            await save(site,{complete:true,updatedAt:now(),items});
          }
          return receipt;
        });
      }
    });
  }
  return {schedule,manual};
}

const critical=error=>error.scopeChanged||[401,403,409].includes(error.status);

// A successful publication can make the next auto/start return "interval".
// Check outstanding receipts before taking that shortcut, even after restart.
export async function checkAutomaticReceipts({chrome,request,connection,bound,now=Date.now}) {
  const {shop}=bound;
  const local=chrome.storage.local,id=identity(connection,shop);
  const pendingKey='operationsSummaryPending:'+id;
  const scope={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
  const send=async(route,body)=>{
    await bound.assertPage();
    const result=await request(connection,route,body);
    await bound.assertPage();
    return result;
  };
  try {
    const prior=(await local.get(pendingKey))[pendingKey];
    if(prior&&!await summaryReceipt(local,send,scope,pendingKey,prior))return {status:'unconfirmed'};
    const status=await reconcileCatalog({account:[connection.origin,connection.username],scope,local,send,now,
      assertCurrent:bound.assertCurrent});
    if(status)return {status};
  } catch(error) {
    // Keep unresolved tickets without blocking independent health work.
    // A changed session or page must still abort the entire job.
    if(error.status===409&&!error.scopeChanged){
      await bound.assertPage();
      return {status:'unconfirmed'};
    }
    if(critical(error))throw error;
    return {status:'unconfirmed'};
  }
}

// A scheduled run uses a pinned seller document or a verified background origin.
// No iframe, cached product list or caller-supplied row can supply the count.
export async function runAutomaticProducts({chrome,storedSession,request,connection,bound,autoId,healthEnabled,healthSynced,
    now=Date.now,refreshRisks,read,metricVersion,loginRefresh}) {
  const tabless=bound?.tabless===true;
  if(!connection?.credential||!autoId||!bound?.shop?.bindingKey||
    (tabless?!isTablessSeller(bound):!Number.isInteger(bound.tabId)))return {status:'disabled'};
  const {shop:site,tabId,url}=bound;
  const {bindingKey,sellerId,origin,region}=site;
  const scope={key:operationsShopKey(site),bindingKey};
  const id=identity(connection,site),local=chrome.storage.local;
  const account=[connection.origin,connection.username];
  const pendingKey='operationsSummaryPending:'+id;
  const frame=()=>tabless?undefined:chrome.webNavigation.getFrame({tabId,frameId:0});
  const documentId=bound.documentId||(await frame())?.documentId;
  const assertPage=async()=>{
    await bound.assertPage();
    const [page,current]=await Promise.all([frame(),storedSession()]);
    if(!tabless&&(!documentId||page?.documentId!==documentId||page.url!==url))stopped();
    if(!sameSession(connection,current)||identity(connection,site)!==id)stopped();
  };
  const send=async(route,body)=>{
    // Fingerprinting can outlive a merchant session. Recheck the binding at
    // upload boundaries, not once per image, and again before publication.
    if(tabless&&['summary/finish','products/upload','products/complete'].includes(route))await bound.assertCurrent();
    await assertPage();
    const result=await request(connection,route,body);
    await assertPage();
    return result;
  };
  let refreshUntil;
  const result=async status=>{
    const [catalog,preflight]=await Promise.all(['operationsProductSync:','operationsProductPreflight:'].map(async prefix=>{
      const key=prefix+id;
      return (await local.get(key))[key];
    }));
    // A count-only observation or failed check keeps its own retry window.
    const superseded=refreshUntil&&catalog?.until===refreshUntil&&!catalog.pending&&!catalog.retry&&preflight?.retry;
    const nextSyncAt=Math.max(superseded?0:catalog?.until||0,preflight?.until||0);
    return {status,...(nextSyncAt>now()?{nextSyncAt}:{})};
  };
  const reconcile=()=>checkAutomaticReceipts({chrome,request,connection,bound:{...bound,assertPage},now});
  try {
    await assertPage();
    const recovered=await reconcile();
    if(recovered)return result(recovered.status);
    const key='operationsProductSync:'+id;
    const clock=loginRefresh===true&&(await local.get(key))[key];
    if(clock?.until>now()&&!clock.pending&&!clock.retry)refreshUntil=clock.until;
    const gate=await checkProductPreflight({shop:site,local,now,refreshUntil,
      storedSession:async()=>{await assertPage();return connection;},
      request:(_,route,body)=>send(route,{...body,autoId})});
    if(!gate.run) {
      const status=['unbound','disabled','unconfirmed'].includes(gate.skip)?gate.skip:
        ['local_recent','synced_recently','recent','syncing','checking'].includes(gate.skip)?'interval':'failed';
      return result(status);
    }
    await bound.assertCurrent();
    const check=async()=>{
      await assertPage();
      if(await productUploadBlock(account,scope,local,now(),refreshUntil))stopped();
    };
    let context=null;
    if(!tabless){
      const [page]=await chrome.scripting.executeScript({target:{tabId,documentIds:[documentId]},
        world:'MAIN',func:readSellerPageQuery,args:[url]});
      if(page?.documentId!==documentId||page.frameId!==0)stopped();
      context=page.result;
    }
    const observedAt=now();
    const {items,total,sourceUrl}=await readCatalog({site,pageSize:50,check,pause:delay,tabless,
      readPage:options=>readProducts(options,url,context)});
    await bound.assertCurrent();
    await check();
    const start=await send('summary/start',{autoId,shop:{bindingKey,sellerId,region,origin},observedAt,
      financeVersion:1,...(metricVersion===1?{metricVersion}:{}),...(items?{productVersion:1}:{})});
    if(start?.skipped)return result(start.skipped==='stale'?'changed':start.skipped==='unbound'?'unbound':'disabled');
    if(!Number.isSafeInteger(start?.sequence)||start.sequence<1||start.autoId!==autoId)return result('unconfirmed');
    const {sequence}=start;
    const save=summaryWriter(local,send,scope,pendingKey,sequence);
    const count=await save({group:'count',observedAt,value:{count:total}});
    if(!count?.saved)return result('unconfirmed');
    const metrics=tabless||metricVersion===1||start.metricVersion===1?'completed':await syncDueShopMetrics({bound:{...bound,documentId,assertPage,sourceUrl,payoutRateChars:start.payoutRateChars},
      clockKey:'operationsShopMetrics:'+id,local,save,now,read,accountScope:connection.credential,
      financeVersion:start.financeVersion,healthEnabled:healthEnabled!==false&&start.healthEnabled===true,healthSynced});
    if(['blocked','unconfirmed'].includes(metrics))return result(metrics);
    if(!items)return result(metrics==='partial'?metrics:total?'too_many':'empty');
    if(start.productVersion!==1)return result('partial');
    await bound.assertCurrent();
    const uploaded=await uploadCatalog({items,total,scope:{...scope,sequence},account,local,now,assertPage,refreshUntil,
      request:send,silent:true,refresh:tabless?undefined:async()=>refreshRisks?.(connection,bound,assertPage)});
    if(uploaded?.status==='completed')return result(metrics);
    return result(uploaded?.skip==='unconfirmed'?'unconfirmed':'partial');
  } catch(error) {
    if(critical(error))throw error;
    if(error.merchantStatus===403)return result('denied');
    if(error.manualVerification||error.merchantStatus===401)return result('blocked');
    if(error.rateLimited)return result('limited');
    if((await local.get(pendingKey))[pendingKey])return result('unconfirmed');
    if(await productUploadBlock(account,scope,local,now())==='unconfirmed'){
      return result((await reconcile())?.status||'unconfirmed');
    }
    return result('failed');
  }
}

async function readCatalog({site,pageSize,readPage,check,pause,tabless}) {
  if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)stopped();
  const pages=createProductPages({sender:{},epoch:0});
  let failed=false;
  async function read(page) {
    await check();
    if(failed)stopped();
    const response=await readPage({page,pageSize,expectedSellerId:site.sellerId,expectedOrigin:site.origin,
      ...(tabless?{expectedBindingKey:site.bindingKey,expectedSellerType:site.sellerType}:{}),
      expectedRegion:site.region,includeMetrics:false,storeList:true,reportShopCount:page===1,captureCatalog:true});
    await check();
    if(response?.ok===false&&(response.rateLimited||isRateLimited(response.error)))throw Object.assign(new Error('商品读取限流。'),{rateLimited:true});
    if(response?.merchantStatus===403)throw Object.assign(new Error('无商品读取权限。'),{merchantStatus:403});
    if(response?.readBlocked)throw Object.assign(new Error('请核对商家后台登录及验证状态。'),{manualVerification:true});
    if(response?.ok===false&&!response.scopeChanged)throw new Error('商品列表读取失败。');
    const data=response?.data;
    if(response?.ok!==true||data?.page!==page||!Array.isArray(data.products)||
      !Number.isSafeInteger(data.pageSize)||data.pageSize<1||data.pageSize>100)stopped();
    return data;
  }
  try {
    const first=await read(1);
    const {total,context,shopReceipt}=first;
    if(!shopReceipt||!matchesReceipt(shopReceipt,context,total,site))stopped();
    const {sourceUrl}=shopReceipt;
    if((!total&&!first.products.length)||(tabless&&total>9999))return {total,sourceUrl};
    if(!total||!first.products.length)stopped();
    if(total>9999)return {total,sourceUrl};
    pageSize=first.pageSize;
    pages.accept(first);
    if(pages.closed)stopped();
    const last=Math.ceil(total/pageSize);
    let next=2;
    async function worker() {
      try {
        while(!failed&&next<=last) {
          const page=next++;
          await pause(Math.random()*500);
          if(failed)return;
          pages.accept(await read(page));
          if(pages.closed)stopped();
        }
      }catch(error){failed=true;throw error;}
    }
    const results=await Promise.allSettled(Array.from({length:Math.min(2,last-1)},worker));
    // A sibling page can fail with a generic error in the same batch as a
    // merchant challenge or throttle. Preserve the required shop-wide pause.
    const error=results.find(x=>x.reason?.manualVerification)||results.find(x=>x.reason?.rateLimited)||
      results.find(x=>x.status==='rejected');
    if(error)throw error.reason;
    const items=pages.take();
    if(!items)stopped();
    return {total,items,sourceUrl};
  } finally {pages.discard();}
}
