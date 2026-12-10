const tasksStore='tasks';
const metadataStore='metadata';
const summariesStore='summaries';
const migrationKey='legacy-snapshot-imported';
const lockPrefix='tk-personal-ai-task:';
const interruptedMessage='页面已关闭或重载，生成结果未核对；请先检查服务商记录，避免重复提交。';
const activeTasks=new Map();
let opening,legacyImported=false;
// Aurora v3.3.2 86tlO. Shop membership comes from recorded bindings,
// including the original sources of a generated group.
export function aiHistoryShopKey(binding){
  const sellerId=String(binding?.sellerId??'').trim(),region=String(binding?.region??'').trim();
  return sellerId&&region?sellerId+'|'+region:'';
}
export function aiHistoryTaskShops(task){
  const source=task.erpProduct?.source;
  if(task.erpScope&&['public','tiktok'].includes(source))return ['miaoshou:'+task.erpScope+'|miaoshou-'+source];
  const images=Array.isArray(task.sourceImages)?task.sourceImages:[];
  return [...new Set([task,task.product,...images,...Object.values(task.productOverrides??{})].map(aiHistoryShopKey).filter(Boolean))];
}
export function matchesAiHistoryShop(shops,shop){
  if(!shop||shop==='all')return true;
  return shop==='untagged'?!shops.length:shops.includes(shop);
}
const taskSummary=task=>({id:task.id,createdAt:Number.isFinite(Number(task.createdAt))?Number(task.createdAt):0,kind:String(task.kind||''),status:String(task.status||''),search:[task.productId,task.prompt,task.workflow].map(value=>String(value??'').toLowerCase()).join('\n'),shops:aiHistoryTaskShops(task)});
function writeTask(tx,task){tx.objectStore(tasksStore).put(task);tx.objectStore(summariesStore).put(taskSummary(task));}

function database(){
  if(!opening){
    opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('tk-personal-ai-history',3);
      request.onupgradeneeded=event=>{
        if(!event.oldVersion){request.result.createObjectStore(tasksStore,{keyPath:'id'});request.result.createObjectStore(metadataStore);}
        const summaries=event.oldVersion<2?request.result.createObjectStore(summariesStore,{keyPath:'id'}):request.transaction.objectStore(summariesStore);
        if(event.oldVersion<2){
          summaries.createIndex('created',['createdAt','id']);summaries.createIndex('kind','kind');summaries.createIndex('kindCreated',['kind','createdAt','id']);
        }
        if(event.oldVersion){const cursor=request.transaction.objectStore(tasksStore).openCursor();cursor.onsuccess=()=>{const entry=cursor.result;if(entry){summaries.put(taskSummary(entry.value));entry.continue();}};}
      };
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();opening=null;legacyImported=false;};
        resolve(db);
      };
      request.onerror=()=>reject(request.error);
    }).catch(error=>{opening=null;throw error;});
  }
  return opening;
}

async function transaction(stores,mode,operation){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode);
    let result;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error??new Error('AI 记录存储操作已取消。'));
    try{operation(tx,value=>{result=value;});}
    catch(error){tx.abort();reject(error);}
  });
}

const validId=id=>typeof id==='string'&&id.trim().length>0;
function validateId(id){
  if(!validId(id))throw new Error('AI 任务 ID 无效。');
}

async function importLegacyTasks(legacyTasks){
  if(legacyImported)return;
  const byId=new Map();
  for(const task of legacyTasks){
    if(validId(task?.id)&&!byId.has(task.id))byId.set(task.id,task);
  }
  await transaction([tasksStore,metadataStore,summariesStore],'readwrite',tx=>{
    const metadata=tx.objectStore(metadataStore);
    const imported=metadata.get(migrationKey);
    imported.onsuccess=()=>{
      if(imported.result)return;
      const tasks=tx.objectStore(tasksStore);
      for(const [id,task] of byId){
        const existing=tasks.get(id);
        existing.onsuccess=()=>{if(existing.result===undefined){tasks.add(task);tx.objectStore(summariesStore).put(taskSummary(task));}};
      }
      metadata.put(true,migrationKey);
    };
  });
  legacyImported=true;
}

async function readTasks(ids){
  return transaction(tasksStore,'readonly',(tx,done)=>{
    const tasks=tx.objectStore(tasksStore);
    if(!ids){
      const request=tasks.getAll();
      request.onsuccess=()=>done(request.result);
      return;
    }
    const results=new Map();
    for(const id of ids){
      const request=tasks.get(id);
      request.onsuccess=()=>results.set(id,request.result);
    }
    done(results);
  });
}
// Background consumers need a readonly lookup, without treating another page's active request as interrupted.
export async function readAiHistoryTask(id){validateId(id);return (await readTasks([id])).get(id)??null;}

async function runningIds(){
  const ids=new Set(activeTasks.keys());
  const locks=globalThis.navigator?.locks;
  if(locks){
    const state=await locks.query().catch(()=>null);
    for(const lock of state?.held??[]){
      if(lock.name.startsWith(lockPrefix))ids.add(lock.name.slice(lockPrefix.length));
    }
  }
  // A task can start while the cross-document lock snapshot is pending.
  for(const id of activeTasks.keys())ids.add(id);
  return ids;
}

function holdTask(id){
  if(activeTasks.has(id))return activeTasks.get(id).ready;
  const locks=globalThis.navigator?.locks;
  if(!locks){
    const ready=Promise.resolve(true);
    activeTasks.set(id,{ready,release(){}});
    return ready;
  }
  let grant,deny,release;
  const ready=new Promise((resolve,reject)=>{grant=resolve;deny=reject;});
  const held=new Promise(resolve=>{release=resolve;});
  const done=locks.request(lockPrefix+id,{ifAvailable:true},async lock=>{
    grant(!!lock);
    if(lock)await held;
  }).catch(deny);
  activeTasks.set(id,{ready,release,done});
  return ready;
}

function releaseTask(id){
  const active=activeTasks.get(id);
  if(!active)return;
  activeTasks.delete(id);
  active.release();
  return active.done;
}

export async function loadAiHistory(legacyTasks){
  if(Array.isArray(legacyTasks))await importLegacyTasks(legacyTasks);
  const tasks=await readTasks();
  const unsettled=tasks.filter(task=>task.status==='生成中');
  if(!unsettled.length)return tasks.sort(newestFirst);
  const running=await runningIds();
  const abandoned=unsettled.filter(task=>!running.has(task.id)).map(task=>task.id);
  // A concurrent completion can commit between the first read and our lock check.
  const latest=abandoned.length?await readTasks(abandoned):new Map();
  return tasks.flatMap(task=>{
    if(!latest.has(task.id))return [task];
    const saved=latest.get(task.id);
    if(!saved)return [];
    return [saved.status==='生成中'?{...saved,status:'待核对',error:interruptedMessage}:saved];
  }).sort(newestFirst);
}

// Summary indexes are separate from bitmap/task payloads; ordinary history reads
// fetch full data only for explicitly requested visible cards.
export async function loadAiHistoryPage(legacyTasks,options={}){return readAiHistoryPage(legacyTasks,options,0);}
async function readAiHistoryPage(legacyTasks,{kind='image',query='',status='',limit=8,offset=0,shop='all',includeShops=false}={},attempt){
  if(Array.isArray(legacyTasks))await importLegacyTasks(legacyTasks);
  const size=Number.isSafeInteger(Number(limit))&&Number(limit)>0?Number(limit):8,start=Number.isSafeInteger(Number(offset))&&Number(offset)>=0?Number(offset):0;
  const needle=String(query).trim().toLowerCase(),wantedKind=String(kind),wantedStatus=String(status),simple=!needle&&!wantedStatus&&shop==='all'&&!includeShops;
  const snapshot=await transaction(summariesStore,'readonly',(tx,done)=>{
    const summaries=tx.objectStore(summariesStore),result={summaries:[],total:0,imageCount:0,shops:new Set()};done(result);
    const images=summaries.index('kind').count('image');images.onsuccess=()=>{result.imageCount=images.result;};
    const index=wantedKind?summaries.index('kindCreated'):summaries.index('created'),range=wantedKind?IDBKeyRange.bound([wantedKind,-Infinity],[wantedKind,Infinity,[]]):undefined;
    if(simple){
      const count=wantedKind?summaries.index('kind').count(wantedKind):summaries.count();
      count.onsuccess=()=>{result.total=count.result;if(start>=result.total)return;const request=index.openCursor(range,'prev');let advanced=false;request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;if(!advanced){advanced=true;if(start){cursor.advance(start);return;}}result.summaries.push(cursor.value);if(result.summaries.length<size)cursor.continue();};};
    }else{
      const request=index.openCursor(range,'prev');request.onsuccess=()=>{
        const cursor=request.result;if(!cursor)return;
        const summary=cursor.value;
        if(includeShops)for(const key of summary.shops)result.shops.add(key);
        if(matchesAiHistoryShop(summary.shops,shop)&&(!needle||summary.search.includes(needle)))result.summaries.push(summary);
        cursor.continue();
      };
    }
  });
  // Read the task snapshot before checking locks, then fetch only visible full
  // records afterwards. A newly committed running task cannot be mistaken for
  // an interrupted one using an older lock snapshot; concurrent completions
  // also return their latest saved status without writing recovery statuses.
  const running=await runningIds();
  const effective=task=>task.status==='生成中'&&!running.has(task.id)?'待核对':task.status;
  const matching=simple?snapshot.summaries:snapshot.summaries.filter(summary=>!wantedStatus||effective(summary)===wantedStatus);
  const selected=simple?matching:matching.slice(start,start+size),total=simple?snapshot.total:matching.length;
  const full=selected.length?await readTasks(selected.map(summary=>summary.id)):new Map();
  const changed=selected.some(summary=>{const task=full.get(summary.id);return !task||JSON.stringify(taskSummary(task))!==JSON.stringify(summary);});
  // One compact rescan keeps filtered totals/pages coherent when a completion
  // or deletion committed between the summary snapshot and visible-card read.
  if(changed&&attempt===0)return readAiHistoryPage(undefined,{kind,query,status,limit,offset,shop,includeShops},1);
  const tasks=selected.flatMap(summary=>{const task=full.get(summary.id);if(!task)return [];return [effective(task)==='待核对'&&task.status==='生成中'?{...task,status:'待核对',error:interruptedMessage}:task];});
  return {tasks,total,imageCount:snapshot.imageCount,hasMore:start+size<total,offset:start,limit:size,...(includeShops?{shops:[...snapshot.shops]}:{})};
}

function newestFirst(a,b){
  return (Number(b.createdAt)||0)-(Number(a.createdAt)||0);
}

export async function putAiTask(task){
  const id=task?.id;
  validateId(id);
  const running=task.status==='生成中';
  try{
    if(running&&!await holdTask(id))throw new Error('AI 任务正在其他页面运行。');
    await transaction([tasksStore,summariesStore],'readwrite',tx=>{writeTask(tx,task);});
  }catch(error){
    await releaseTask(id);
    throw error;
  }
  if(!running)await releaseTask(id);
}

export async function deleteAiTask(id){
  validateId(id);
  const remove=()=>transaction([tasksStore,summariesStore],'readwrite',tx=>{tx.objectStore(tasksStore).delete(id);tx.objectStore(summariesStore).delete(id);});
  if(activeTasks.has(id))throw new Error('生成中的任务不能删除。');
  const locks=globalThis.navigator?.locks;
  if(!locks)return remove();
  return locks.request(lockPrefix+id,{ifAvailable:true},lock=>{
    if(!lock)throw new Error('生成中的任务不能删除。');
    return remove();
  });
}
