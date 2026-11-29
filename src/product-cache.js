let opening;

function database(){
  if(!opening){
    opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('tk-personal-product-data',2);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('snapshots'))db.createObjectStore('snapshots');
        if(!db.objectStoreNames.contains('productPages'))db.createObjectStore('productPages');
        const snapshots=request.transaction.objectStore('snapshots'),pages=request.transaction.objectStore('productPages');
        const cursor=snapshots.openCursor();
        cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;const value=row.value;if(row.key[0]==='products'&&value?.pages instanceof Map){let total,pageSize;try{[total,pageSize]=JSON.parse(value.fingerprint);}catch{}if(Number.isSafeInteger(total)&&total>=0&&Number.isSafeInteger(pageSize)&&pageSize>0){const generation=value.generation||crypto.randomUUID(),loaded=[];for(const [page,products] of value.pages)if(Number.isSafeInteger(page)&&page>0&&Array.isArray(products)){pages.put(products,[...row.key,generation,page]);loaded.push(page);}row.update({fingerprint:value.fingerprint,generation,total,pageSize,loadedPages:loaded,snapshotAt:value.snapshotAt||0});}}row.continue();};
      };
      request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();opening=null;};resolve(request.result);};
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

export async function getCachedProducts(context,{pages:requestedPages,generation}={}){
  if(!context?.region)return null;
  const cached=await access(productKey(context));
  if(!cached?.generation||!Array.isArray(cached.loadedPages)||!cached.loadedPages.includes(1))return null;
  if(generation&&cached.generation!==generation)return null;
  // Older releases stored the list size and page size in the first-page fingerprint.
  const [total,pageSize]=JSON.parse(cached.fingerprint);
  if(!Number.isSafeInteger(total)||total<0||!Number.isInteger(pageSize)||pageSize<1)return null;
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  const db=await database();
  const selectedPages=requestedPages?cached.loadedPages.filter(page=>requestedPages.includes(page)):cached.loadedPages;
  const pages=await new Promise((resolve,reject)=>{const transaction=db.transaction('productPages','readonly'),store=transaction.objectStore('productPages'),values=[];for(const page of selectedPages){const request=store.get([...productKey(context),cached.generation,page]);request.onsuccess=()=>{if(Array.isArray(request.result))values.push([page,request.result]);};}transaction.oncomplete=()=>resolve(values.sort(([a],[b])=>a-b));transaction.onabort=()=>reject(transaction.error);});
  if((!requestedPages||requestedPages.includes(1))&&!pages.some(([page])=>page===1))return null;
  if(pages.some(([page,products])=>page<1||page>pageCount||!Array.isArray(products)))return null;
  const products=pages.flatMap(([,items])=>items);
  if(products.length>total||new Set(products.map(product=>product.id)).size!==products.length)return null;
  return {products,total,pageSize,generation:cached.generation,pages:new Map(pages),knownPages:cached.loadedPages,snapshotAt:cached.snapshotAt||0,inheritedPages:cached.inheritedPages||[],recordedComplete:cached.loadedPages.length===pageCount,complete:pages.length===pageCount&&products.length===total};
}

export async function prepareProductCache(data,force,prepared){
  const fingerprint=JSON.stringify([data.total,data.pageSize,data.products.map(({id,update_time})=>[id,update_time])]);
  const previous=!force?(prepared||await getCachedProducts(data.context)):null;
  const db=await database(),key=productKey(data.context);
  return new Promise((resolve,reject)=>{const transaction=db.transaction(['snapshots','productPages'],'readwrite'),store=transaction.objectStore('snapshots'),pageStore=transaction.objectStore('productPages');let result;
    const request=store.get(key);request.onsuccess=()=>{const cached=request.result,reuse=!force&&cached?.fingerprint===fingerprint&&previous?.generation===cached.generation;const generation=reuse?cached.generation:crypto.randomUUID();const pages=reuse?new Map(previous.pages):new Map();pages.set(1,data.products);const inheritedPages=reuse?[...pages.keys()].filter(page=>page!==1):[],snapshotAt=inheritedPages.length?cached.snapshotAt||0:Date.now();result={fingerprint,generation,pages,inheritedPages,snapshotAt};store.put({fingerprint,generation,total:data.total,pageSize:data.pageSize,loadedPages:[...pages.keys()],inheritedPages,snapshotAt},key);pageStore.put(data.products,[...key,generation,1]);if(!reuse){const cursor=pageStore.openCursor(IDBKeyRange.bound(key,[...key,[]]));cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;if(row.key[key.length]!==generation)row.delete();row.continue();};}};
    transaction.oncomplete=()=>resolve(result);transaction.onabort=()=>reject(transaction.error??new Error('商品缓存未能保存。'));
  });
}

export async function saveProductPages(context,generation,pages){
  const db=await database(),key=productKey(context);
  return new Promise((resolve,reject)=>{const transaction=db.transaction(['snapshots','productPages'],'readwrite'),store=transaction.objectStore('snapshots'),pageStore=transaction.objectStore('productPages');let accepted=false;const request=store.get(key);request.onsuccess=()=>{const cached=request.result;if(cached?.generation!==generation)return;const loaded=new Set(cached.loadedPages),inherited=new Set(cached.inheritedPages||[]);for(const [page,products] of pages){pageStore.put(products,[...key,generation,page]);loaded.add(page);inherited.delete(page);}store.put({...cached,loadedPages:[...loaded],inheritedPages:[...inherited],snapshotAt:inherited.size?cached.snapshotAt:Date.now()},key);accepted=true;};transaction.oncomplete=()=>resolve(accepted);transaction.onabort=()=>reject(transaction.error??new Error('商品分页缓存未能保存。'));});
}

export async function discardProductCache(context,generation){
  const db=await database(),key=productKey(context);
  return new Promise((resolve,reject)=>{const transaction=db.transaction(['snapshots','productPages'],'readwrite'),store=transaction.objectStore('snapshots'),pageStore=transaction.objectStore('productPages');const request=store.get(key);request.onsuccess=()=>{if(generation!==undefined&&request.result?.generation!==generation)return;store.delete(key);const cursor=pageStore.openCursor(IDBKeyRange.bound(key,[...key,[]]));cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;row.delete();row.continue();};};transaction.oncomplete=resolve;transaction.onabort=()=>reject(transaction.error);});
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
    const transaction=db.transaction(kinds.has('products')?['snapshots','productPages']:['snapshots'],'readwrite');
    if(kinds.has('products'))transaction.objectStore('productPages').clear();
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
