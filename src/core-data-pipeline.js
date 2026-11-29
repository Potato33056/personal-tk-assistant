// Read-only scheduling and source-page indexing; merchant mutations never enter this queue.
const cancelled=reason=>reason instanceof Error?Object.assign(new Error(reason.message),{...reason,readCancelled:true}):Object.assign(new Error(reason||'旧读取任务已取消。'),{scopeChanged:true,readCancelled:true});
export function createReadScheduler({concurrency=2}={}){
  if(concurrency!==2)throw new TypeError('商品读取沿用两路并发。');
  const entries=new Map(),queue=[];let running=0,order=0,lastGroup;
  const stats={started:0,deduplicated:0,peak:0,cancelled:0};
  function drain(){
    queue.sort((a,b)=>b.priority-a.priority||a.order-b.order);
    while(running<concurrency&&queue.length){
      const group=job=>Array.isArray(job.key)?job.key[0]:'';
      const alternate=queue.findIndex(job=>job.priority===queue[0].priority&&group(job)!==lastGroup);
      const [job]=queue.splice(alternate<0?0:alternate,1);if(job.controller.signal.aborted)continue;lastGroup=group(job);
      job.started=true;running++;stats.started++;stats.peak=Math.max(stats.peak,running);
      Promise.resolve().then(()=>job.read(job.controller.signal)).then(value=>{
        if(job.controller.signal.aborted)throw cancelled(job.controller.signal.reason);
        job.resolve(value);
      }).catch(job.reject).finally(()=>{running--;if(entries.get(job.id)===job)entries.delete(job.id);drain();});
    }
  }
  function run(key,read,{scope='',priority=0}={}){
    const id=JSON.stringify([scope,key]),existing=entries.get(id);
    if(existing){existing.priority=Math.max(existing.priority,priority);stats.deduplicated++;drain();return existing.promise;}
    const controller=new AbortController();let resolve,reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    const job={id,key,scope,priority,order:order++,read,controller,resolve,reject,promise,started:false};
    entries.set(id,job);queue.push(job);queueMicrotask(drain);return promise;
  }
  function cancelScope(scope,reason,predicate=()=>true){const cause=reason??cancelled();for(const job of entries.values())if(job.scope===scope&&predicate(job.key)){job.controller.abort(cause);entries.delete(job.id);stats.cancelled++;if(!job.started)job.reject(cancelled(cause));}for(let n=queue.length-1;n>=0;n--)if(queue[n].controller.signal.aborted)queue.splice(n,1);}
  return {run,cancelScope,stats,promote(key,scope='',priority=100){const job=entries.get(JSON.stringify([scope,key]));if(job){job.priority=Math.max(job.priority,priority);drain();}},get active(){return running},get pending(){return queue.length}};
}

export function createPagedProductDataset({total,pageSize,pages=new Map()}={}){
  if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(pageSize)||pageSize<1)throw new TypeError('商品分页数据无效。');
  const records=new Map(),ids=new Map();let revision=0,memo=null,memoRevision=-1;
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  function set(page,products){
    if(!Number.isSafeInteger(page)||page<1||page>pageCount||!Array.isArray(products))throw new TypeError('商品分页数据无效。');
    const seen=new Set();for(const product of products){const id=String(product?.id||'');if(!id||seen.has(id)||ids.has(id)&&ids.get(id)!==page)throw new Error('平台返回跨页重复商品，请重新加载。');seen.add(id);}
    for(const row of records.get(page)||[])ids.delete(String(row.id));
    records.set(page,products);for(const row of products)ids.set(String(row.id),page);revision++;return products;
  }
  for(const [page,products] of pages)set(Number(page),products);
  const all=()=>{if(memoRevision!==revision){memo=[...records].sort(([a],[b])=>a-b).flatMap(([,products])=>products);memoRevision=revision;}return memo;};
  function window(page,size){const start=(page-1)*size,end=Math.min(total,start+size),first=Math.floor(start/pageSize)+1,last=Math.ceil(end/pageSize),items=[],missing=[];for(let source=first;source<=last;source++){const values=records.get(source);if(!values){missing.push(source);continue;}const offset=(source-1)*pageSize;items.push(...values.slice(Math.max(0,start-offset),Math.max(0,end-offset)));}return {items,missing};}
  return {total,pageSize,pageCount,pages:records,set,all,window,get revision(){return revision},get count(){return ids.size},get complete(){return records.size===pageCount&&ids.size===total}};
}

export function createMemoizedProductRows(filter,sort){let previous;return (products,filters,sorting)=>{const key=JSON.stringify([filters,sorting]);if(previous?.products===products&&previous.key===key)return previous.rows;const rows=sort(filter(products,filters),sorting);previous={products,key,rows};return rows;};}

export function createBatchedRefresh(paint,{delay=80,setTimer=setTimeout,clearTimer=clearTimeout}={}){
  let timer=null,dirty=false,blocked=false;
  const flush=()=>{if(timer!==null)clearTimer(timer);timer=null;if(blocked)return;if(dirty){dirty=false;paint();}};
  return {request(){dirty=true;if(timer===null)timer=setTimer(flush,delay);},flush,setBlocked(value){blocked=value;if(!value&&dirty)this.request();},cancel(){if(timer!==null)clearTimer(timer);timer=null;dirty=false;}};
}
