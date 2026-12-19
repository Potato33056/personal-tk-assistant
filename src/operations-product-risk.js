import {normalizeOperationsOrigin,operationsShopKey} from './operations-model.js';

const ttl=3600000, pending=900000;
const disabled=()=>({enabled:false,risks:[],summary:null});
const sessionMismatch=()=>Object.assign(new Error('星轨账号、店铺或商品页面已切换。'),{scopeChanged:true});
const siteScope=(connection,shop)=>JSON.stringify([connection.origin,connection.username,shop.bindingKey,
  shop.sellerId,shop.region.replace(/^LOCAL-/,''),shop.origin]);
const flagFields=['product_auto_sync_enabled','risk_badges_enabled'];

function detectionTime(value){
  if(typeof value==='string'){
    if(!value.trim())return null;
    if(!/^\d+$/.test(value.trim()))return Number.isFinite(Date.parse(value))?Date.parse(value):null;
    value=Number(value);
  }
  return Number.isFinite(value)?Math.round(value<1e12?value*1000:value):null;
}

// The badge service reports reasons, never authority to edit the original item.
export function normalizeProductRisks(input,at,{afterSync=false,started=at}={}){
  const detected_at=detectionTime(input?.detected_at);
  const products=[],seen=new Set();
  for(const item of Array.isArray(input?.products)?input.products:[]){
    const product_id=String(item?.product_id||'').trim();
    if(!product_id||seen.has(product_id)||typeof item.product_id==='number'&&!Number.isSafeInteger(item.product_id))continue;
    seen.add(product_id);
    products.push({product_id,level:String(item.level).toLowerCase()==='high'?'high':'medium',
      reasons:Array.isArray(item.reasons)?item.reasons.map(reason=>String(reason||'').trim()).filter(Boolean):[],
      ...(item.penalty_product_id?{penalty_product_id:String(item.penalty_product_id)}:{}),
      removed:[true,1,'1'].includes(item.removed)});
  }
  // The first result after a sync can still describe the previous scan.
  const waiting=afterSync&&(detected_at===null||detected_at<started-60000);
  return {fetched_at:waiting?Math.min(at,started-ttl+pending):at,detected_at,products};
}
export function productRiskStale(cache,at){
  const fetched=Number(cache?.fetched_at);
  return !Array.isArray(cache?.products)||!Number.isFinite(fetched)||fetched<=0||at-fetched>=ttl||fetched-at>ttl;
}

export function summarizeProductRisks({products,detected_at=null},at){
  return {detected_at,days_ago:detected_at===null?null:Math.max(0,Math.floor((at-detected_at)/86400000)),
    total:products.length,high:products.filter(p=>p.level==='high').length,medium:products.filter(p=>p.level!=='high').length,
    on_sale:products.filter(p=>!p.removed).length};
}

export function createProductRiskBridge({chrome,storedSession,request,bindSeller,isMerchant,now}){
  const local=chrome.storage.local;
  const viewers=new Map(),queues=new Map();
  // A full local store must not revive a superseded result in the next
  // document. Keep only unsaved, normalized replies for this worker session.
  const unsaved=new Map();
  const session=chrome.storage.session;
  const viewKey='operationsRiskViewer:';
  let revision=0,observedBadges;
  const verify=async connection=>{
    const active=await storedSession();
    if(!connection?.credential||active?.credential!==connection.credential||active.origin!==connection.origin||
        active.username!==connection.username)throw sessionMismatch();
  };
  function remember(id,viewer){
    if(session?.set)void session.set({[viewKey+id]:{...viewer}}).catch(()=>{});
  }
  function forget(id){
    viewers.delete(id);
    if(session?.remove)void session.remove(viewKey+id).catch(()=>{});
  }
  async function notify(clearOnly=false,site,bindingKey){
    // MV3 can suspend the worker while a seller tab remains open. Restore
    // only viewer registrations, never the cached answers or device tokens.
    if(session?.get){
      const all=session.getKeys?await session.getKeys().catch(()=>[]):null;
      const saved=await session.get(all?.filter(key=>key.startsWith(viewKey))??null).catch(()=>({}));
      for(const [key,viewer] of Object.entries(saved||{})){
        if(!key.startsWith(viewKey))continue;
        const id=Number(key.slice(viewKey.length));
        if(Number.isInteger(id)&&viewer?.documentId&&!viewers.has(id))viewers.set(id,viewer);
      }
    }
    for(const [id,view] of viewers){
      if(site && view.site!==site)continue;
      if(bindingKey && view.bindingKey!==bindingKey)continue;
      void chrome.tabs?.sendMessage?.(id,{type:'NATIVE_PRODUCT_RISKS_CHANGED',contextEpoch:view.epoch,clearOnly},
        {documentId:view.documentId}).catch(()=>{if(viewers.get(id)===view)forget(id);});
    }
  }
  chrome.tabs?.onRemoved?.addListener(forget);
  chrome.storage.onChanged?.addListener((changes,area)=>{
    if(area==='local'&&Object.hasOwn(changes,'operationsAccountSession')){
      revision++;
      unsaved.clear();
      observedBadges=undefined;
      void notify(!changes.operationsAccountSession?.newValue?.credential);
    }
  });

  // Keep product reads/writes ordered without delaying unrelated health settings.
  let settings=Promise.resolve();
  async function flags(connection,patch){
    const operation=settings.then(async()=>{
      if(patch && (!flagFields.includes(patch.name)||typeof patch.enabled!=='boolean'))throw new Error('商品设置无效。');
      await verify(connection);
      const raw=await request(connection,'product-flags',patch);
      await verify(connection);
      if(!flagFields.every(key=>typeof raw?.[key]==='boolean'))throw new Error('服务未返回商品设置。');
      const result=Object.fromEntries(flagFields.map(key=>[key,raw[key]]));
      // Another device can turn badges off. Clear all registered documents
      // once we observe that change, including after a worker restart. A
      // settings read never enables automatic scans or refreshes other tabs.
      const remoteOff=!result.risk_badges_enabled&&observedBadges!==false;
      observedBadges=result.risk_badges_enabled;
      if(patch?.name==='risk_badges_enabled'||remoteOff){
        revision++;
        if(!result.risk_badges_enabled)unsaved.clear();
        await notify(!result.risk_badges_enabled);
      }
      return result;
    });
    settings=operation.catch(()=>{});
    return operation;
  }

  async function read(connection,bound,assertPage,force,version){
    const {shop}=bound,site=siteScope(connection,shop);
    const key='operationsProductRisks:'+site;
    const check=async()=>{
      await assertPage();
      await verify(connection);
      if(version!==revision)throw sessionMismatch();
    };
    // Serialize native reads with post-upload refreshes for this account and site.
    const result=(queues.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>{
      await check();
      const lookupAt=now();
      let cached,received=false;
      if(!force){
        cached=unsaved.get(key)?.value??(await local.get(key).catch(()=>({})))[key];
        await check();
      }
      const discard=async()=>{
        unsaved.delete(key);
        await local.remove(key).catch(()=>{});
      };
      const clear=async()=>{
        await discard();
        await notify(true,site);
        return disabled();
      };
      const verifySite=async()=>{
        const status=await request(connection,'shops/status',{shop,productSite:true});
        await check();
        return status?.bound===true&&!status.revoked ? status.productSite : false;
      };
      if(!force&&!productRiskStale(cached,lookupAt)){
        const allowed=await verifySite();
        if(allowed===false)return clear();
        // Older services only confirm the grant. Re-read the exact site's
        // badges instead of trusting a cached answer for an ambiguous link.
        if(allowed!==true)cached=null;
      }
      if(force||productRiskStale(cached,lookupAt)){
        const started=lookupAt;
        let raw;
        try{raw=await request(connection,'products/risks',{key:operationsShopKey(shop),bindingKey:shop.bindingKey});}
        catch(error){
          // A pending read can use the original cached result only after
          // revalidating the grant. Never use it to mask a permission error.
          if(force || !Array.isArray(cached?.products) || error.scopeChanged || [401,403,404,409].includes(error.status))throw error;
        }
        await check();
        if(raw?.enabled===true&&Array.isArray(raw.products)){
          cached=normalizeProductRisks(raw,now(),{afterSync:force,started});
          received=true;
        }else if(raw!==undefined||!cached||await verifySite()!==true)return clear();
      }
      await bound.assertCurrent();
      await check();
      if(received){
        try{
          await local.set({[key]:cached});
          unsaved.delete(key);
        }catch{
          await discard();
          unsaved.set(key,{bindingKey:shop.bindingKey,value:cached});
        }
        // Writes are serialized per site. A delayed write that outlived its
        // viewer or permission can be removed before any later read sees it.
        try{await check();}catch(error){await discard();throw error;}
      }
      if(force)await notify(false,site);
      return {enabled:true,risks:cached.products,summary:summarizeProductRisks(cached,lookupAt),
        centerUrl:normalizeOperationsOrigin(connection.origin)+'/tk/products'};
    });
    queues.set(key,result);
    try{return await result;}finally{if(queues.get(key)===result)queues.delete(key);}
  }

  async function load(message,sender){
    const id=sender.tab?.id,epoch=message.contextEpoch;
    if(!Number.isInteger(id)||sender.frameId!==0||!sender.documentId||sender.id!==chrome.runtime.id||
      !isMerchant(sender.url)||!Number.isInteger(epoch))return disabled();
    const assertFrame=async()=>{
      const frame=await chrome.webNavigation.getFrame({tabId:id,frameId:0});
      if(frame?.documentId!==sender.documentId||frame.url!==sender.tab.url||!isMerchant(frame.url)||
        new URL(frame.url).origin!==new URL(sender.url).origin||
        !globalThis.TKPagePolicy?.resolve(frame.url).tools.some(tool=>tool.id==='products'))throw sessionMismatch();
    };
    await assertFrame();
    const viewer={documentId:sender.documentId,epoch};
    viewers.set(id,viewer);
    remember(id,viewer);
    const version=revision;
    const connection=await storedSession();
    if(!connection?.credential||!(await flags(connection)).risk_badges_enabled)return disabled();
    const bound=await bindSeller(sender,epoch);
    const {shop}=bound;
    if(!shop.bindingKey||!shop.region||!shop.sellerId||!shop.origin||
       !['sellerId','origin','region'].every(k=>shop[k]===message.options?.expected?.[k]))throw sessionMismatch();
    viewer.site=siteScope(connection,shop);
    viewer.bindingKey=shop.bindingKey;
    if(viewers.get(id)===viewer)remember(id,viewer);
    async function checkPage(){
      if(viewers.get(id)!==viewer)throw sessionMismatch();
      await assertFrame();
      await bound.assertPage();
    }
    return read(connection,bound,checkPage,false,version);
  }

  async function refresh(connection,bound,assertPage){
    const version=revision;
    if(!(await flags(connection)).risk_badges_enabled)return;
    return read(connection,bound,assertPage,true,version);
  }
  return {flags,load,refresh,invalidate(bindingKey){
    revision++;
    for(const [key,entry] of unsaved){
      if(!bindingKey||entry.bindingKey===bindingKey)unsaved.delete(key);
    }
    void notify(true,null,bindingKey);
  }};
}
