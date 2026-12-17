import {operationsShopKey} from './operations-model.js';
import {matchesReceipt} from './operations-summary-sync.js';
import {checkProductPreflight,createProductPages,productUploadBlock,scheduleProductSync,uploadCatalog} from './operations-product-sync.js';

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

  function schedule({schedule,isSellerPage,mode,scope,cached,enabled,signal,readPage,pageSize,save,clear}) {
    let session;
    return scheduleProductSync({schedule,isSellerPage,mode,scope,cached,enabled,signal,now,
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
            if(cancelled()||!await isSellerPage()||await mode()!=='vip'||!await enabled(site))stopped();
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

async function readCatalog({site,pageSize,readPage,check,pause}) {
  if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)stopped();
  const pages=createProductPages({sender:{},epoch:0});
  let failed=false;
  async function read(page) {
    await check();
    if(failed)stopped();
    const response=await readPage({page,pageSize,expectedSellerId:site.sellerId,expectedOrigin:site.origin,
      expectedRegion:site.region,includeMetrics:false,storeList:true,reportShopCount:page===1,captureCatalog:true});
    await check();
    const data=response?.data;
    if(response?.ok!==true||data?.page!==page||!Array.isArray(data.products)||
      !Number.isSafeInteger(data.pageSize)||data.pageSize<1||data.pageSize>100)stopped();
    return data;
  }
  try {
    const first=await read(1);
    const {total,context,shopReceipt}=first;
    if(!shopReceipt||!matchesReceipt(shopReceipt,context,total,site))stopped();
    if(!total&&!first.products.length)return {total};
    if(!total||!first.products.length)stopped();
    if(total>9999)return {total};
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
    const error=results.find(x=>x.status==='rejected');
    if(error)throw error.reason;
    const items=pages.take();
    if(!items)stopped();
    return {total,items};
  } finally {pages.discard();}
}
