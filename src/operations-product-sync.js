import {PRODUCT_FP_ALGO,productImageAddress,readFingerprint} from './operations-product-fingerprint.js';
import {operationsShopKey} from './operations-model.js';
import {normalizeProductOffer} from './operations-product-values.js';

const hour=3_600_000;
const duration=20*hour;
const limit=9999;
const validId=value=>typeof value==='string'&&/^\d{1,32}$/.test(value);
const number=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):0;
const region=value=>String(value||'').toUpperCase().replace(/^LOCAL-/,'');
const invalid=()=>{throw new Error('商品列表不完整，未提交。');};
const tasks=new Map();
const checking=new Set();
const catalogIdentity=(account,scope)=>JSON.stringify([...account,scope.bindingKey,scope.key]);
const syncClock=(account,scope)=>'operationsProductSync:'+catalogIdentity(account,scope);
const hasScope=shop=>validId(shop?.sellerId)&&shop.region&&shop.origin&&shop.bindingKey;

// A login grant can supersede only the success clock observed before
// preflight. A newer manual upload, a retry or an open ticket still wins.
const recent=(clock,at,refreshUntil)=>clock?.until>at&&(clock.retry||clock.until!==refreshUntil);
const published=(account,scope,until,silent)=>({
  [syncClock(account,scope)]:{until},
  ...(silent?{['operationsProductPreflight:'+catalogIdentity(account,scope)]:{until:0}}:{})
});

export async function productUploadBlock(account,scope,local,at,refreshUntil) {
  const key=syncClock(account,scope);
  const clock=(await local.get(key))[key];
  if(tasks.has(key))return 'syncing';
  if(clock?.pending)return 'unconfirmed';
  if(recent(clock,at,refreshUntil))return 'synced_recently';
}

// Reconcile before even consulting the preflight clock. A stopped worker
// may have lost a completion reply. Never send a batch from that run again.
export async function reconcileCatalog({account,scope,local,send,now,assertCurrent}) {
  const key=syncClock(account,scope);
  const clock=(await local.get(key))[key];
  if(tasks.has(key))return 'busy';
  if(!clock?.pending)return;
  tasks.set(key,true);
  try {
    let receipt;
    try{receipt=await send('products/status',{...scope,sync_key:clock.pending,includeNext:true});}
    catch(error){
      if(error.status!==409||error.scopeChanged||!Number.isSafeInteger(clock.until)||clock.until<=0||clock.until>now())throw error;
      // A new login cannot read the previous device's ticket. Archive it
      // under the same lock as manual uploads. Only a fresh grant can run.
      await assertCurrent();
      await local.set({[key+':unconfirmed:'+clock.pending]:clock,[key]:{until:0}});
      return;
    }
    if(receipt?.status==='completed') {
      const until=Number.isSafeInteger(receipt.next_sync_at)&&receipt.next_sync_at>0 ?
        receipt.next_sync_at : (clock.startedAt??now())+duration;
      await local.set(published(account,scope,until,clock.silent));
      if(until>now())return 'completed';
    } else if(receipt?.status==='incomplete') {
      if(clock.until>now())return 'unconfirmed';
      // The service confirmed that nothing was published. Only a fresh
      // read and a new summary sequence may occupy the next slot.
      await local.set({[key]:{until:0}});
    } else return 'unconfirmed';
  } finally {tasks.delete(key);}
}

function normalizeItem(p) {
  if(!validId(p?.id) || typeof p.title!=='string')invalid();
  return {product_id:p.id,title:p.title,image_url:productImageAddress(p.image)?p.image:null,
    category_id:String(p.categoryId??''),category_name:String(p.categoryName??''),
    min_price:p.minPrice??null,max_price:p.maxPrice??null,sku_count:number(p.sku_count),
    ...(p.offer?{offer:normalizeProductOffer(p.offer)}:{}),
    seller_sku:typeof p.seller_sku==='string'?p.seller_sku:'',product_status:number(p.product_status),
    create_time:number(p.create_time),update_time:number(p.update_time)};
}

// Only capture fresh READ_PRODUCTS responses in the service worker. The iframe gets
// a random continuation token. It cannot supply product rows or retrieve the source URL.
export function createProductPages({sender,epoch,token=crypto.randomUUID()}) {
  const pages=new Map();
  let first,ready,closed=false;
  const {documentId,frameId}=sender;
  const tabId=sender.tab?.id;
  const discard=()=>{closed=true;pages.clear();ready=null;};
  function take() {
    if(!first||closed||pages.size!==Math.ceil(first.total/first.pageSize))return;
    const items=[];
    for(let i=1;i<=pages.size;i++)items.push(...pages.get(i));
    discard();
    if(items.length!==first.total||new Set(items.map(i=>i.product_id)).size!==items.length)return;
    return items;
  }
  function flush() {
    const submit=ready;
    if(!submit)return;
    const items=take();
    if(items)void submit(items).catch(()=>{});
  }
  return {
    token,tabId,discard,take,get closed(){return closed;},
    matches(next,version,id) {
      return !closed && token===id && epoch===version && documentId===next.documentId &&
        frameId===next.frameId && tabId===next.tab?.id;
    },
    enable(callback){if(!closed){ready=callback;flush();}},
    accept({context,page,pageSize,total,products}) {
      if(closed)return;
      if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100 || !Number.isSafeInteger(page)||page<1||
          !Number.isSafeInteger(total)||total<1||total>limit||page>Math.ceil(total/pageSize)||
          !context?.sellerId||!context.origin||!Array.isArray(products)||
          products.length!==Math.min(pageSize,total-(page-1)*pageSize)||pages.has(page))return discard();
      if(page===1)first={context,pageSize,total};
      if(!first||first.pageSize!==pageSize||first.total!==total||first.context.sellerId!==context.sellerId||
        first.context.origin!==context.origin||region(first.context.region)!==region(context.region))return discard();
      try {pages.set(page,products.map(normalizeItem));} catch {return discard();}
      flush();
    }
  };
}

// Only a trusted caller's explicit authorization can permit a scheduled read.
export function scheduleProductSync({schedule=setTimeout,isSellerPage,authorized,scope,cached,enabled,preflight,load,signal,now=Date.now}) {
  const active=async()=>!signal?.aborted&&await isSellerPage()&&await authorized?.()===true;
  const fresh=async site=>{
    // A metadata miss is not an authorization. Still require the worker's check.
    let saved;
    try {saved=await cached(site);}catch{return false;}
    return saved?.complete&&saved.updatedAt>now()-duration;
  };
  return schedule(async()=>{
    try {
      if(!await active())return;
      const site={...await scope()};
      if(!hasScope(site)||await fresh(site)||!await enabled(site)||signal?.aborted)return;
      const answer=await preflight(site);
      if(answer?.run!==true||answer.shop_id!==site.sellerId||!await active())return;
      // A manual read, navigation or account switch can win during preflight.
      if(!await enabled(site)||await fresh(site))return;
      if(!await active())return;
      const current=await scope();
      if(signal?.aborted||current?.bindingKey!==site.bindingKey||
         operationsShopKey(current)!==operationsShopKey(site))return;
      return await load(site,{silent:true});
    }catch{/* Unsupported, logged out or switched shops. Leave the local cache alone. */}
  },60000);
}

export function preflightUntil(reply,at) {
  if(reply?.run===true)return at+6*hour;
  if(Number.isFinite(reply?.next_sync_at) && reply.next_sync_at>at)return reply.next_sync_at;
  // 3.3.2 distinguishes a failed request from a resolved, empty denial.
  const reason=reply?.skip||reply?.reason;
  if(['preflight_failed','recent'].includes(reason))return at+6*hour;
  return at+(reason==='owned_by_other'?7*24*hour:duration);
}

// Worker-side gate. The page supplies neither the account nor the sync clock.
// A preflight decision only reserves another check, never an upload or receipt.
export async function checkProductPreflight({shop,storedSession,local,request,now=Date.now,refreshUntil}) {
  if(!hasScope(shop))return {skip:'no_shop'};
  const {sellerId,bindingKey}=shop;
  const scope={key:operationsShopKey(shop),bindingKey};
  const {origin,username,credential}=(await storedSession())||{};
  if(!origin||!username||!credential)return {skip:'signed_out'};
  const identity=catalogIdentity([origin,username],scope);
  const checkKey='operationsProductPreflight:'+identity;
  if(checking.has(checkKey))return {skip:'checking'};
  checking.add(checkKey);
  const at=now();
  async function blocked() {
    // Reading the manual receipt can outlive the session or the seller tab.
    const block=await productUploadBlock([origin,username],scope,local,at,refreshUntil);
    const current=await storedSession();
    if(operationsShopKey(shop)!==scope.key||shop.bindingKey!==bindingKey)return 'scope_changed';
    if(current?.credential!==credential||current.origin!==origin||current.username!==username)return 'account_changed';
    return tasks.has(syncClock([origin,username],scope))?'syncing':block;
  }
  try {
    const prior=(await local.get(checkKey))[checkKey];
    // Older workers kept the preflight deadline even after publication.
    // New checks stay reserved until the catalog is actually acknowledged.
    if(prior?.until>at&&(!refreshUntil||prior.retry))return {skip:'local_recent'};
    const before=await blocked();
    if(before)return {skip:before};
    let reply;
    try {reply=await request({origin,username,credential},'products/preflight',scope);}
    catch (error) {
      if(error.scopeChanged||[401,403,409].includes(error.status))throw error;
      reply={skip:'preflight_failed'};
    }
    if(reply?.run===true&&reply.shop_id!==sellerId)return {skip:'scope_changed'};
    const after=await blocked();
    if(after)return {skip:after};
    const reservation={[checkKey]:{until:preflightUntil(reply,at),retry:true}};
    if(reply?.run!==true){
      // A refusal remains a refusal even if its retry time cannot be saved.
      try{await local.set(reservation);}catch{/* No load to release. */}
      return {skip:reply?.skip||reply?.reason||'disabled'};
    }
    await local.set(reservation);
    const changed=await blocked();
    if(changed)return {skip:changed};
    return {run:true,shop_id:reply.shop_id};
  }catch(error){
    if(error.scopeChanged||[401,403,409].includes(error.status))throw error;
    return {skip:'unavailable'};
  }
  finally{checking.delete(checkKey);}
}

// Match the complete fingerprint contract accepted by the service. A
// partially written cache entry should only affect its own photo.
const imageHash=value=>typeof value==='string'&&/^[a-f0-9]{16}$/.test(value);
const usableFingerprint=fp=>fp?.algo===PRODUCT_FP_ALGO&&imageHash(fp.hash)&&
  (fp.trimHash==null||imageHash(fp.trimHash))&&typeof fp.lowInformation==='boolean';

async function attachFingerprints(items,local,cacheKey,read,check) {
  const cache=(await local.get(cacheKey).catch(()=>({})))[cacheKey]||{};
  const used=Object.create(null),todo=new Map(),fresh=new Set();
  const uris=items.map(p=>productImageAddress(p.image_url)?.uri);
  items.forEach((p,i)=>{
    const id=uris[i];
    if(!id)return;
    if(usableFingerprint(cache[id]))used[id]=cache[id];
    else if(!todo.has(id))todo.set(id,p.image_url);
  });
  const jobs=[...todo.entries()];
  for(let offset=0;offset<jobs.length;offset+=200) {
    const part=jobs.slice(offset,offset+200);
    let next=0;
    await Promise.all(Array.from({length:Math.min(4,part.length)},async()=>{
      while(next<part.length){
        const [id,url]=part[next++];
        await check();
        const fp=await read(url).catch(()=>null);
        if(usableFingerprint(fp)){used[id]=fp;fresh.add(id);}
      }
    }));
    await check();
    await local.set({[cacheKey]:used}).catch(()=>{});
  }
  return items.map((item,i)=>{
    const uri=uris[i],fp=used[uri];
    return {item:fp?{...item,image_fp:fp.hash,image_fp_trim:fp.trimHash??null,image_low_info:fp.lowInformation,
      fp_algo:fp.algo}:item,computed:fresh.has(uri)};
  });
}

export async function uploadCatalog({items,total,scope,account,assertPage,request,now=Date.now,local,
    read=readFingerprint,refresh=async()=>{},silent=false,refreshUntil}) {
  const identity=catalogIdentity(account,scope);
  const clockKey=syncClock(account,scope);
  if(tasks.has(clockKey))return {skip:'running'};
  if(!Number.isSafeInteger(total)||total<0||!Array.isArray(items))invalid();
  if(!total||total>limit)return {skip:total?'too_many':'empty'};
  const ids=items.map(p=>p.product_id);
  if(ids.length!==total||!ids.every(validId)||new Set(ids).size!==total)invalid();
  tasks.set(clockKey,true);
  const write=state=>local.set({[clockKey]:state});
  let task,clock;
  const send=async (action,extra={})=>{
    await assertPage();
    return request('products/'+action,{...scope,...(silent?{silent:true}:{}),...extra});
  };
  try{
    await assertPage();
    clock=(await local.get(clockKey))[clockKey];
    if(clock?.pending) {
      // A manual receipt can appear after a silent preflight. Only a manual
      // read can reconcile it, even when its temporary retry delay has elapsed.
      if(silent)return {skip:'unconfirmed'};
      // A lost response is never an invitation to replay a write.
      let result;
      try{result=await send('status',{sync_key:clock.pending,includeNext:true});}
      catch(error) {
        if(error.status!==409||error.scopeChanged)throw error;
        // Login rotated. Preserve the old token for reconciliation. Never resend
        // that generation. Only a fresh verified source can open another run.
        await local.set({[clockKey+':unconfirmed:'+clock.pending]:clock});
        result={status:'incomplete'};
      }
      const newer=Number.isSafeInteger(clock.sequence)&&clock.sequence>0&&
        Number.isSafeInteger(scope.sequence)&&scope.sequence>clock.sequence;
      if(result?.status==='completed') {
        const confirmed=Number.isSafeInteger(result.next_sync_at)&&result.next_sync_at>0;
        const until=confirmed?result.next_sync_at:(clock.startedAt??now())+duration;
        await local.set(published(account,scope,until,clock.silent));
        clock={until};
        // Only the server can release the slot. A newer, independently verified
        // full read may now be due. Never replay the receipt's own generation.
        if(!newer||!confirmed||clock.until>now()) {
          await assertPage();
          await refresh().catch(()=>{});
          return result;
        }
      } else if(result?.status!=='incomplete'||(clock.sequence!=null&&!newer))return {skip:'unconfirmed'};
    }
    if(recent(clock,now(),refreshUntil))return {skip:'local_recent'};
    task=await send('begin',{total,supports_incremental:true});
    if(!task?.sync_key||task.skip) {
      await write({until:task?.skip==='recent'&&task.next_sync_at>now()?task.next_sync_at:now()+duration,retry:true});
      return {skip:task?.skip||'unconfirmed'};
    }
    const sync_key=task.sync_key;
    const startedAt=now();
    await write({startedAt,until:startedAt+hour,pending:sync_key,sequence:scope.sequence,...(silent?{silent:true}:{})});
    const prepared=await attachFingerprints(items,local,'operationsProductImages:'+PRODUCT_FP_ALGO+identity,read,assertPage);
    const since=Number(task.since_update_time);
    const incremental=task.mode==='incremental'&&Number.isFinite(since)&&since>0;
    // Stock and effective promotions change without a product edit.
    const rows=prepared.filter(({item,computed})=>!incremental||item.offer||computed||!(item.update_time>0)||
      !Number.isFinite(Number(item.update_time))||item.update_time>=since).map(row=>row.item);
    const size=Math.max(1,Math.min(200,Math.trunc(Number(task.batch_size))||200));
    for(let index=0,no=1;index<rows.length;index+=size,no++) {
      const batch=rows.slice(index,index+size);
      const response=await send('upload',{sync_key,batch_no:no,items:batch});
      if(response?.written!==batch.length)invalid();
    }
    const result=await send('complete',{sync_key,product_ids:ids});
    if(result?.status!=='completed')return {skip:'unconfirmed'};
    await local.set(published(account,scope,now()+duration,silent));
    await assertPage();
    await refresh().catch(()=>{});
    return result;
  }catch(error) {
    if(!task && !error.scopeChanged && ![401,403,409].includes(error.status))await write({...clock,until:now()+hour,retry:true}).catch(()=>{});
    throw error;
  }finally{tasks.delete(clockKey);}
}
