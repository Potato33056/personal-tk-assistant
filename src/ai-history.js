const tasksStore='tasks';
const metadataStore='metadata';
const migrationKey='legacy-snapshot-imported';
const lockPrefix='tk-personal-ai-task:';
const interruptedMessage='页面已关闭或重载，生成结果未核对；请先检查服务商记录，避免重复提交。';
const activeTasks=new Map();
let opening;

function database(){
  if(!opening){
    opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('tk-personal-ai-history',1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore(tasksStore,{keyPath:'id'});
        request.result.createObjectStore(metadataStore);
      };
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();opening=null;};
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
  const byId=new Map();
  for(const task of legacyTasks){
    if(validId(task?.id)&&!byId.has(task.id))byId.set(task.id,task);
  }
  return transaction([tasksStore,metadataStore],'readwrite',tx=>{
    const metadata=tx.objectStore(metadataStore);
    const imported=metadata.get(migrationKey);
    imported.onsuccess=()=>{
      if(imported.result)return;
      const tasks=tx.objectStore(tasksStore);
      for(const [id,task] of byId){
        const existing=tasks.get(id);
        existing.onsuccess=()=>{if(existing.result===undefined)tasks.add(task);};
      }
      metadata.put(true,migrationKey);
    };
  });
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

function newestFirst(a,b){
  return (Number(b.createdAt)||0)-(Number(a.createdAt)||0);
}

export async function putAiTask(task){
  const id=task?.id;
  validateId(id);
  const running=task.status==='生成中';
  try{
    if(running&&!await holdTask(id))throw new Error('AI 任务正在其他页面运行。');
    await transaction(tasksStore,'readwrite',tx=>{tx.objectStore(tasksStore).put(task);});
  }catch(error){
    await releaseTask(id);
    throw error;
  }
  if(!running)await releaseTask(id);
}

export async function deleteAiTask(id){
  validateId(id);
  const remove=()=>transaction(tasksStore,'readwrite',tx=>{tx.objectStore(tasksStore).delete(id);});
  if(activeTasks.has(id))throw new Error('生成中的任务不能删除。');
  const locks=globalThis.navigator?.locks;
  if(!locks)return remove();
  return locks.request(lockPrefix+id,{ifAvailable:true},lock=>{
    if(!lock)throw new Error('生成中的任务不能删除。');
    return remove();
  });
}
