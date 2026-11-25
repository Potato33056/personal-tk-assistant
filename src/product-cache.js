let opening;

function database(){
  if(!opening){
    opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('tk-personal-product-data',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    }).catch(error=>{opening=null;throw error;});
  }
  return opening;
}

async function access(key,update){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('snapshots',update?'readwrite':'readonly');
    const store=transaction.objectStore('snapshots');
    let value;
    const read=store.get(key);
    read.onsuccess=()=>{
      value=update?update(read.result):read.result;
      if(update){
        if(value===null)store.delete(key);
        else if(value!==undefined)store.put(value,key);
      }
    };
    transaction.oncomplete=()=>resolve(value);
    transaction.onabort=()=>reject(transaction.error??new Error('商品缓存事务已取消。'));
  });
}

const scopeKey=({sellerId,region,origin})=>[origin,region,sellerId];
const productKey=context=>['products',...scopeKey(context)];
const metricsKey=(context,range)=>['metrics',...scopeKey(context),...range];
const promotionKey=context=>['promotion',...scopeKey(context)];
const optimizedTitlesKey=context=>['titleOptimized',...scopeKey(context)];

export async function getOptimizedTitleIds(context){
  return (await access(optimizedTitlesKey(context)))??new Set();
}

export function saveOptimizedTitleIds(context,ids){
  return access(optimizedTitlesKey(context),current=>new Set([...(current??[]),...ids]));
}

export async function hasProductCache(){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('snapshots','readonly');
    const request=transaction.objectStore('snapshots').openKeyCursor(IDBKeyRange.lowerBound(['products']));
    request.onsuccess=()=>resolve(request.result?.key[0]==='products');
    request.onerror=()=>reject(request.error);
  });
}

export async function getCachedProducts(context){
  if(!context?.region)return null;
  const cached=await access(productKey(context));
  if(!(cached?.pages instanceof Map)||!cached.pages.has(1))return null;
  // Older releases stored the list size and page size in the first-page fingerprint.
  const [total,pageSize]=JSON.parse(cached.fingerprint);
  if(!Number.isSafeInteger(total)||total<0||!Number.isInteger(pageSize)||pageSize<1)return null;
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  const pages=[...cached.pages].sort(([a],[b])=>a-b);
  if(pages.some(([page,products])=>page<1||page>pageCount||!Array.isArray(products)))return null;
  const products=pages.flatMap(([,items])=>items);
  if(products.length>total||new Set(products.map(product=>product.id)).size!==products.length)return null;
  return {products,total,complete:pages.length===pageCount&&products.length===total};
}

export async function prepareProductCache(data,force){
  const fingerprint=JSON.stringify([data.total,data.pageSize,data.products.map(({id,update_time})=>[id,update_time])]);
  return access(productKey(data.context),cached=>{
    if(!force&&cached?.fingerprint===fingerprint){
      cached.pages.set(1,data.products);
      return cached;
    }
    return {fingerprint,generation:crypto.randomUUID(),pages:new Map([[1,data.products]])};
  });
}

export function saveProductPages(context,generation,pages){
  return access(productKey(context),cached=>{
    if(cached?.generation!==generation)return undefined;
    for(const [page,products] of pages)cached.pages.set(page,products);
    return cached;
  });
}

export function discardProductCache(context,generation){
  return access(productKey(context),cached=>generation===undefined||cached?.generation===generation?null:undefined);
}
export function getMetricCache(context,range){return access(metricsKey(context,range));}
export function saveMetricCache(context,range,stats){return access(metricsKey(context,range),()=>stats);}
export async function getPromotionSnapshot(context){return (await access(promotionKey(context)))?.snapshot;}
export function savePromotionSnapshot(context,snapshot){
  return access(promotionKey(context),current=>
    (current?.invalidatedAt??0)>=snapshot.startedAt||(current?.snapshot?.startedAt??0)>snapshot.startedAt?
      undefined:{snapshot});
}
export function invalidatePromotionSnapshot(context){
  return access(promotionKey(context),()=>({invalidatedAt:Date.now()}));
}

export async function clearProductSnapshots(kinds){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('snapshots','readwrite');
    const cursor=transaction.objectStore('snapshots').openCursor();
    cursor.onsuccess=()=>{
      const row=cursor.result;
      if(!row)return;
      if(kinds.has(row.key[0]))row.delete();
      row.continue();
    };
    transaction.oncomplete=resolve;
    transaction.onabort=()=>reject(transaction.error??new Error('清除缓存失败。'));
  });
}
