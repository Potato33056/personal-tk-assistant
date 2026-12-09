import {initialWorkbenchState,clone,fail,fingerprint} from './workbench-model.js';
import {productSummary,runSummary,productBucket,normalizeWorkbenchQuery,queryWorkbenchSummaries,workbenchTerminal,batchCollectionOrigins,collectionCounts,workbenchRecordItemPending} from './workbench-query.js';
const NAME='personal-tk-product-workbench-v1';
const stores=['meta','products','productViews','runs','runViews','events','calls'];
const metadata=state=>Object.fromEntries(Object.entries(state).filter(([key])=>!['products','runs','events'].includes(key)));
const uniqueEvents=state=>{
  const map=new Map();
  for(const run of state.runs||[])for(const event of run.events||[])map.set(event.id,{...event,runId:run.id,accountId:run.accountId||''});
  for(const event of state.events||[]){const previous=map.get(event.id);map.set(event.id,{...previous,...event,accountId:event.accountId||previous?.accountId||state.products?.find(row=>row.id===event.productId)?.accountId||''});}
  return [...map.values()];
};
const storedRun=run=>{const {events,calls,...rest}=run;return rest;};
const uniqueCalls=state=>(state.runs||[]).flatMap(run=>(run.calls||[]).map(call=>({...call,runId:run.id,accountId:run.accountId||''})));
const productView=row=>({...productSummary(row),bucket:productBucket(row),removedFlag:row.removed?1:0,updatedAt:Number(row.updatedAt||0),descendingUpdatedAt:-Number(row.updatedAt||0)});
const runView=run=>({...runSummary(run),visibility:run.workflow==='probe'?'probe':'account:'+run.accountId,hasRuntime:run.runtime?1:0,updatedAt:Number(run.updatedAt||run.createdAt||0),descendingUpdatedAt:-Number(run.updatedAt||run.createdAt||0)});
function itemPage(run,options){
 const needsReceipt=[],pending=[],processed=[],done=new Set(run?.done);
 for(const id of run?.productIds||[]){
  const item={...run.items?.[id],outcome:recordOutcome(run,id,done.has(id))};
  if(!workbenchRecordItemPending(item))processed.push(id);
  else if(item.collectionPending||['unknown','claim'].includes(item.collectionSlot))needsReceipt.push(id);
  else pending.push(id);
 }
 const ids=[...needsReceipt,...pending,...processed];
 const pageSize=[20,50,100].includes(Number(options.pageSize))?Number(options.pageSize):20,pages=Math.max(1,Math.ceil(ids.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(options.itemPage)||1)));
 return {ids:ids.slice((page-1)*pageSize,page*pageSize),itemPageInfo:{page,pageSize,pages,total:ids.length,pendingTotal:needsReceipt.length+pending.length}};
}
function recordOutcome(run,id,done){
 return run.results?.[id]||run.items?.[id]?.outcome||(done?'processed':'pending');
}
function recordItem(run,id,row){
 const saved=run.items?.[id],outcome=recordOutcome(run,id,run.done?.includes(id));
 return {...(saved||{id,sid:row?.sid||'',title:row?.title||row?.sourceTitle||'',status:'',stage:'',error:'',updatedAt:run.updatedAt}),outcome};
}
function recordsPage(state,{accountId,id,runId,page=1,pageSize=20,itemPage:pageNumber=1}={}){
  const run=runId?state.runs.find(item=>item.id===runId):null;
  if(runId&&(!run||run.workflow!=='probe'&&run.accountId!==accountId))throw fail('任务不属于当前账号。','WORKBENCH_SCOPE');
  if(id&&!state.products.some(row=>row.id===id&&row.accountId===accountId))throw fail('商品不属于当前账号。','WORKBENCH_SCOPE');
  const events=uniqueEvents(state).filter(event=>runId?event.runId===runId:event.productId===id).sort((a,b)=>b.at-a.at||String(a.id).localeCompare(String(b.id)));
  const calls=state.runs.filter(item=>item.workflow==='probe'||item.accountId===accountId).flatMap(item=>(item.calls||[]).filter(call=>runId?item.id===runId:call.productId===id).map(call=>({...call,runId:item.id}))).sort((a,b)=>(b.startedAt||0)-(a.startedAt||0));
  const size=[20,50,100].includes(Number(pageSize))?Number(pageSize):20,pages=Math.max(1,Math.ceil(Math.max(events.length,calls.length)/size)),current=Math.max(1,Math.min(Math.floor(Number(page)||1),pages));
  const rows=itemPage(run,{pageSize,itemPage:pageNumber});
  return {items:rows.ids.map(id=>recordItem(run,id,state.products.find(row=>row.id===id))),itemPageInfo:rows.itemPageInfo,events:events.slice((current-1)*size,current*size),calls:calls.slice((current-1)*size,current*size),run:run?runSummary(run):null,pageInfo:{page:current,pageSize:size,pages,total:events.length},callTotal:calls.length};
}

/** Normalized v2 keeps heavy details out of polling and single-product checkpoints. */
export function createWorkbenchStore({indexedDB=globalThis.indexedDB,name=NAME}={}){
  let opening;
  const requestValue=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const open=()=>opening??=new Promise((resolve,reject)=>{
    if(!indexedDB)return reject(fail('此浏览器无法使用商品工作台数据库。'));
    const request=indexedDB.open(name,6);
    request.onupgradeneeded=event=>{
      const db=request.result,tx=request.transaction;
      if(!db.objectStoreNames.contains('state'))db.createObjectStore('state');
      for(const store of stores)if(!db.objectStoreNames.contains(store)){
        const object=db.createObjectStore(store,store==='meta'?undefined:{keyPath:'id'});
        if(['products','productViews','runs','runViews','events','calls'].includes(store))object.createIndex('accountId','accountId',{unique:false});
        if(['events','calls'].includes(store)){object.createIndex('runId','runId',{unique:false});object.createIndex('productId','productId',{unique:false});}
        if(store==='productViews')object.createIndex('hasPending','hasPending',{unique:false});
        if(store==='runViews')object.createIndex('status','status',{unique:false});
      }
      for(const name of ['events','calls']){const object=tx.objectStore(name);for(const [index,key] of [['runOrder',['accountId','runId','at','id']],['productOrder',['accountId','productId','at','id']]])if(!object.indexNames.contains(index))object.createIndex(index,key,{unique:false});}
      const products=tx.objectStore('productViews');for(const [index,key] of [['accountRemoved',['accountId','removedFlag']],['accountBucket',['accountId','bucket']],['accountUpdated',['accountId','removedFlag','updatedAt','id']],['accountNewest',['accountId','removedFlag','descendingUpdatedAt','id']],['bucketUpdated',['accountId','bucket','updatedAt','id']],['bucketNewest',['accountId','bucket','descendingUpdatedAt','id']]])if(!products.indexNames.contains(index))products.createIndex(index,key,{unique:false});
      if(!products.indexNames.contains('hasPending'))products.createIndex('hasPending','hasPending',{unique:false});
      const runs=tx.objectStore('runViews');for(const [index,key] of [['visibility','visibility'],['visibilityNewest',['visibility','descendingUpdatedAt','id']],['accountStatus',['accountId','status']],['needsRuntime',['accountId','hasRuntime']]])if(!runs.indexNames.contains(index))runs.createIndex(index,key,{unique:false});
      if(!runs.indexNames.contains('status'))runs.createIndex('status','status',{unique:false});
      if(event.oldVersion===5){
        const cursor=tx.objectStore('runs').openCursor();
        cursor.onsuccess=()=>{
          const entry=cursor.result;if(!entry)return;
          const run=entry.value;
          if(run.workflow==='collect'&&!run.hasBatchReceipts&&run.collectionOrigins){
            run.collectionOrigins=batchCollectionOrigins(run);run.hasBatchReceipts=true;
            run.progress={...run.progress,collection:collectionCounts(run.collectionOrigins)};
            for(const item of Object.values(run.items||{}))if(!run.collectionOrigins[item.id]){item.collectionOrigin='';item.collectionCheck='';}
            entry.update(run);
            const view=runs.get(run.id);view.onsuccess=()=>{if(view.result)runs.put({...view.result,progress:run.progress});};
          }
          entry.continue();
        };
        return;
      }
      if(event.oldVersion>=2){
        const cursor=tx.objectStore('runs').openCursor();cursor.onsuccess=()=>{const entry=cursor.result;if(!entry)return;const run=entry.value;for(const call of run.calls||[])tx.objectStore('calls').put({...call,runId:run.id,accountId:run.accountId||'',at:call.startedAt||0});const calls=tx.objectStore('calls').index('runId').getAll(run.id);calls.onsuccess=()=>tx.objectStore('runViews').put(runView({...run,calls:calls.result}));entry.update(storedRun(run));entry.continue();};
        const rows=tx.objectStore('products').openCursor();rows.onsuccess=()=>{const entry=rows.result;if(!entry)return;tx.objectStore('productViews').put(productView(entry.value));entry.continue();};
        return;
      }
      const old=tx.objectStore('state').get('current');
      old.onsuccess=()=>{
        const state=old.result||initialWorkbenchState();
        tx.objectStore('meta').put(metadata(state),'current');
        for(const row of state.products||[]){tx.objectStore('products').put(row);tx.objectStore('productViews').put(productView(row));}
        for(const run of state.runs||[]){tx.objectStore('runs').put(storedRun(run));tx.objectStore('runViews').put(runView(run));}
        for(const event of uniqueEvents(state))tx.objectStore('events').put(event);
        for(const call of uniqueCalls(state))tx.objectStore('calls').put({...call,at:call.startedAt||0});
        // One upgrade transaction either preserves everything or leaves v1 intact.
        tx.objectStore('state').delete('current');
      };
    };
    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();opening=null;};resolve(request.result);};
    request.onerror=()=>{opening=null;reject(request.error);};
  });
  async function transaction(mode,body){
    const db=await open();return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode);let answer,error;
      tx.oncomplete=()=>resolve(clone(answer));tx.onabort=()=>reject(error||tx.error||new Error('工作台记录未能保存。'));tx.onerror=()=>{};
      Promise.resolve().then(()=>body(tx)).then(value=>{answer=value;},cause=>{error=cause;try{tx.abort();}catch{reject(cause);}});
    });
  }
  const getMeta=tx=>requestValue(tx.objectStore('meta').get('current')).then(value=>value||metadata(initialWorkbenchState()));
  const cursorPage=(index,range,offset,limit)=>new Promise((resolve,reject)=>{const values=[],request=index.openCursor(range,'next');let skipped=false;request.onerror=()=>reject(request.error);request.onsuccess=()=>{const cursor=request.result;if(!cursor)return resolve(values);if(!skipped&&offset){skipped=true;cursor.advance(offset);return;}values.push(cursor.value);if(values.length>=limit)resolve(values);else cursor.continue();};});
  const prefixRange=prefix=>globalThis.IDBKeyRange.bound([...prefix,Number.MIN_SAFE_INTEGER,''],[...prefix,Number.MAX_SAFE_INTEGER,'\uffff']);
  async function load(tx,scope){
    const [meta,products,runs,events,calls]=await Promise.all([getMeta(tx),scope?Promise.all((scope.productIds||[]).map(id=>requestValue(tx.objectStore('products').get(id)))):requestValue(tx.objectStore('products').getAll()),scope?Promise.all((scope.runIds||[]).map(id=>requestValue(tx.objectStore('runs').get(id)))):requestValue(tx.objectStore('runs').getAll()),scope?[]:requestValue(tx.objectStore('events').getAll()),scope?Promise.all((scope.runIds||[]).map(id=>requestValue(tx.objectStore('calls').index('runId').getAll(id)))).then(parts=>parts.flat()):requestValue(tx.objectStore('calls').getAll())]);
    return {...meta,products:products.filter(Boolean),runs:runs.filter(Boolean).map(run=>({...run,calls:calls.filter(call=>call.runId===run.id),events:scope?[]:events.filter(event=>event.runId===run.id)})),events};
  }
  async function mutate(mutator,requestedScope){return transaction('readwrite',async tx=>{
    const scope=typeof requestedScope==='function'?await requestedScope(tx):requestedScope;
    if(scope?.requireIdle){const active=await Promise.all(['queued','running','pausing','stopping','paused','waiting_verification'].map(status=>requestValue(tx.objectStore('runViews').index('status').count(status))));if(active.some(Boolean))throw fail('任务状态已变化，请等待任务结束后重新核对。','WORKBENCH_STALE');}
    const state=await load(tx,scope),before={products:new Map(state.products.map(row=>[row.id,fingerprint(row)])),runs:new Map(state.runs.map(run=>[run.id,fingerprint(storedRun(run))])),runViews:new Map(state.runs.map(run=>[run.id,fingerprint(runSummary(run))]))};
    const answer=mutator(state);if(answer?.then)throw new Error('Workbench transaction mutators must be synchronous');
    state.revision=(state.revision||0)+1;tx.objectStore('meta').put(metadata(state),'current');
    for(const [key,views,rows] of [['products','productViews',state.products],['runs','runViews',state.runs]]){
      const present=new Set(rows.map(row=>row.id));
      for(const id of before[key].keys())if(!present.has(id)){tx.objectStore(key).delete(id);tx.objectStore(views).delete(id);}
      for(const row of rows){const value=key==='runs'?storedRun(row):row,changed=before[key].get(row.id)!==fingerprint(value);if(changed)tx.objectStore(key).put(value);if(changed||key==='runs'&&before.runViews.get(row.id)!==fingerprint(runSummary(row)))tx.objectStore(views).put(key==='runs'?runView(row):productView(row));}
    }
    for(const event of uniqueEvents(state))tx.objectStore('events').put(event);
    for(const call of uniqueCalls(state))tx.objectStore('calls').put({...call,at:call.startedAt||0});
    return answer;
  });}
  return {
    read:()=>transaction('readonly',tx=>load(tx)),
    readMeta:()=>transaction('readonly',getMeta),
    readProduct:id=>transaction('readonly',tx=>requestValue(tx.objectStore('products').get(id))),
    readRun:id=>transaction('readonly',async tx=>{const [run,calls]=await Promise.all([requestValue(tx.objectStore('runs').get(id)),requestValue(tx.objectStore('calls').index('runId').getAll(id))]);return run?{...run,calls,events:[]}:undefined;}),
    readRunStatus:id=>transaction('readonly',tx=>requestValue(tx.objectStore('runViews').get(id))),
    readWaiting:accountId=>transaction('readonly',async tx=>{
      const index=tx.objectStore('runViews').index('accountStatus');
      const [manual,running]=await Promise.all(['waiting_verification','running'].map(status=>requestValue(index.getAll([accountId,status]))));
      return running.find(run=>run.waiting?.automatic)||manual[0]||null;
    }),
    readActivity:({collectionSince}={})=>transaction('readonly',async tx=>{
      const products=tx.objectStore('productViews'),runs=tx.objectStore('runViews'),statuses=['queued','running','pausing','stopping'];
      const index=products.indexNames.contains('hasPending')?products.index('hasPending'):null;
      const rows=index?await requestValue(index.getAll(1)):await requestValue(products.getAll());
      const pending=rows.some(row=>row.pending&&!row.removed&&(collectionSince===undefined||row.pending.awaitingAllocation||
        ['collect','claim'].includes(row.pending.kind)&&!row.pending.awaitingSubmissionNotice&&!row.pending.readbackExhausted&&row.pending.startedAt>=collectionSince));
      const active=runs.indexNames.contains('status')?(await Promise.all(statuses.map(status=>requestValue(runs.index('status').count(status))))).some(Boolean):
        (await requestValue(runs.getAll())).some(run=>statuses.includes(run.status));
      return {pending,active};
    }),
    readProtectedTabs:()=>transaction('readonly',async tx=>{
      const pending=await requestValue(tx.objectStore('productViews').index('hasPending').getAllKeys(1));
      const [rows,waiting]=await Promise.all([
        Promise.all(pending.map(id=>requestValue(tx.objectStore('products').get(id)))),
        requestValue(tx.objectStore('runViews').index('status').getAll('waiting_verification'))
      ]);
      return [...rows.map(row=>row?.pending?.tabId),...waiting.map(run=>run.waiting?.tabId)].filter(Number.isInteger);
    }),
    readPage:(accountId,input,selectedIds=[])=>transaction('readonly',async tx=>{
      const query=normalizeWorkbenchQuery(input),productObject=tx.objectStore('productViews'),runObject=tx.objectStore('runViews');
      if(query.keyword||query.issueKind!=='all'){
        const [products,runs,probeRuns]=await Promise.all([accountId?requestValue(productObject.index('accountId').getAll(accountId)):[],accountId?requestValue(runObject.index('accountId').getAll(accountId)):[],requestValue(runObject.index('visibility').getAll('probe'))]);
        const result=queryWorkbenchSummaries(products,[...runs,...probeRuns],accountId,query,selectedIds);return {...result,products:result.products.map(productSummary),runs:result.runs.map(runSummary),currentRun:result.currentRun?runSummary(result.currentRun):null};
      }
      const buckets=['candidate','collected','ready','review','published','pending','running','removed'],counts={all:accountId?await requestValue(productObject.index('accountRemoved').count([accountId,0])):0};
      const totals=await Promise.all(buckets.map(bucket=>accountId?requestValue(productObject.index('accountBucket').count([accountId,bucket])):0));buckets.forEach((bucket,index)=>counts[bucket]=totals[index]);
      const total=!accountId||query.recycle&&query.filter!=='all'&&query.filter!=='removed'||!query.recycle&&query.filter==='removed'?0:query.filter==='all'?(query.recycle?counts.removed:counts.all):counts[query.filter];
      const pages=Math.max(1,Math.ceil(total/query.pageSize)),page=Math.min(query.page,pages),isAll=query.filter==='all',indexName=(isAll?'account':'bucket')+(query.sort==='oldest'?'Updated':'Newest'),prefix=[accountId,isAll?(query.recycle?1:0):query.filter];
      const products=total&&query.view!=='workbench-tasks'?await cursorPage(productObject.index(indexName),prefixRange(prefix),(page-1)*query.pageSize,query.pageSize):[];
      const selection={ids:[],readyIds:[],pendingIds:[],issueIds:[]},selectedRows=accountId?await Promise.all([...new Set(selectedIds)].map(id=>requestValue(productObject.get(id)))):[];
      for(const row of selectedRows){if(!row||row.accountId!==accountId)continue;selection.ids.push(row.id);if(!row.removed&&row.status==='saved_verified'&&row.verified&&!row.pending)selection.readyIds.push(row.id);if(!row.removed&&['submitted','publish_unknown'].includes(row.status))selection.pendingIds.push(row.id);if(!row.removed&&row.issue?.retryable===true&&!row.pending)selection.issueIds.push(row.id);}
      const scopes=accountId?['account:'+accountId,'probe']:['probe'],runCounts=await Promise.all(scopes.map(scope=>requestValue(runObject.index('visibility').count(scope)))),runTotal=runCounts.reduce((a,b)=>a+b,0),runPages=Math.max(1,Math.ceil(runTotal/query.pageSize)),runPage=Math.min(query.page,runPages),nonempty=scopes.filter((scope,index)=>runCounts[index]);
      let runRows=[];
      if(query.view==='workbench-tasks'){
        if(nonempty.length===1)runRows=await cursorPage(runObject.index('visibilityNewest'),prefixRange([nonempty[0]]),(runPage-1)*query.pageSize,query.pageSize);
        else{const parts=await Promise.all(nonempty.map(scope=>cursorPage(runObject.index('visibilityNewest'),prefixRange([scope]),0,runPage*query.pageSize)));runRows=parts.flat().sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id)).slice((runPage-1)*query.pageSize,runPage*query.pageSize);}
      }
      const activeStatuses=['queued','running','pausing','paused','stopping','waiting_verification'],active=(await Promise.all((accountId?[accountId,'']:['']).flatMap(account=>activeStatuses.map(status=>requestValue(runObject.index('accountStatus').getAll([account,status],1)))))).flat().filter(run=>accountId&&run.accountId===accountId||run.workflow==='probe');
      const latest=(await Promise.all(nonempty.map(scope=>cursorPage(runObject.index('visibilityNewest'),prefixRange([scope]),0,1)))).flat();
      const currentRun=(active.length?active:latest).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id))[0]||null;
      if(query.view!=='workbench-tasks')runRows=currentRun?[currentRun]:[];
      return {products:products.map(productSummary),runs:runRows.map(runSummary),currentRun:currentRun?runSummary(currentRun):null,counts,selection,pageInfo:{page,pageSize:query.pageSize,total,pages},runPageInfo:{page:runPage,pageSize:query.pageSize,total:runTotal,pages:runPages}};
    }),
    readRecords:options=>transaction('readonly',async tx=>{
      const runId=options.runId,id=options.id,key=runId||id,owner=runId?await requestValue(tx.objectStore('runs').get(runId)):await requestValue(tx.objectStore('products').get(id));
      if(!owner||owner.accountId!==options.accountId&&!(runId&&owner.workflow==='probe'&&!owner.accountId))throw fail('记录不属于当前账号。','WORKBENCH_SCOPE');
      const account=owner.accountId||'',index=runId?'runOrder':'productOrder',range=globalThis.IDBKeyRange.bound([account,key,0,''],[account,key,Number.MAX_SAFE_INTEGER,'\uffff']);
      const [total,callTotal]=await Promise.all(['events','calls'].map(name=>requestValue(tx.objectStore(name).index(index).count(range))));
      const pageSize=[20,50,100].includes(Number(options.pageSize))?Number(options.pageSize):20,pages=Math.max(1,Math.ceil(Math.max(total,callTotal)/pageSize)),page=Math.max(1,Math.min(Math.floor(Number(options.page)||1),pages));
      const readPage=name=>new Promise((resolve,reject)=>{const values=[],request=tx.objectStore(name).index(index).openCursor(range,'prev');let skipped=false;request.onerror=()=>reject(request.error);request.onsuccess=()=>{const cursor=request.result;if(!cursor)return resolve(values);if(!skipped&&(page-1)*pageSize){skipped=true;cursor.advance((page-1)*pageSize);return;}values.push(cursor.value);if(values.length>=pageSize)resolve(values);else cursor.continue();};});
      const [events,calls,run]=await Promise.all([readPage('events'),readPage('calls'),runId?requestValue(tx.objectStore('runViews').get(runId)):null]);
      const rows=itemPage(runId?owner:null,options),items=await Promise.all(rows.ids.map(async id=>recordItem(owner,id,owner.items?.[id]?null:await requestValue(tx.objectStore('products').get(id)))));
      return {events,calls,run,items,itemPageInfo:rows.itemPageInfo,pageInfo:{page,pageSize,pages,total},callTotal};
    }),
    change:mutator=>mutate(mutator),update:(scope,mutator)=>mutate(mutator,scope),
    recover:mutator=>mutate(mutator,async tx=>{
      const products=tx.objectStore('productViews'),runs=tx.objectStore('runViews'),meta=await getMeta(tx);
      const pending=products.indexNames.contains('hasPending')?await requestValue(products.index('hasPending').getAll(1)):(await requestValue(products.getAll())).filter(row=>row.pending);
      const active=(await Promise.all(['queued','running','pausing','stopping','waiting_verification'].map(status=>requestValue(runs.index('status').getAllKeys(status))))).flat();
      const legacy=meta.runtime?.accountId?(runs.indexNames.contains('needsRuntime')?await requestValue(runs.index('needsRuntime').getAllKeys([meta.runtime.accountId,0])):(await requestValue(runs.index('accountId').getAll(meta.runtime.accountId))).filter(run=>!run.hasRuntime).map(run=>run.id)):[];
      const pendingCalls=await Promise.all(pending.filter(row=>row.pending?.kind==='ai'&&row.pending.id).map(row=>requestValue(tx.objectStore('calls').get(row.pending.id))));
      const probes=(await requestValue(runs.index('status').getAll('blocked'))).filter(run=>run.workflow==='probe'&&run.pending?.kind==='ai').map(run=>run.id);
      return {productIds:pending.map(row=>row.id),runIds:[...new Set([...active,...legacy,...pendingCalls.filter(Boolean).map(call=>call.runId),...probes])]};
    }),
    async close(){if(opening)(await opening).close();opening=null;}
  };
}

export function createMemoryWorkbenchStore(value=initialWorkbenchState()){
  let state=clone(value),queue=Promise.resolve();
  const ready=async()=>{await queue;};
  function change(mutator){const next=queue.then(()=>{const draft=clone(state),answer=mutator(draft);if(answer?.then)throw new Error('Synchronous transaction required');draft.revision++;state=draft;return clone(answer);});queue=next.catch(()=>{});return next;}
  return {read:async()=>{await ready();return clone(state);},readMeta:async()=>{await ready();return clone(metadata(state));},readProduct:async id=>{await ready();return clone(state.products.find(row=>row.id===id));},readRun:async id=>{await ready();const run=state.runs.find(row=>row.id===id);return run?{...clone(storedRun(run)),calls:clone(run.calls||[]),events:[]}:undefined;},readWaiting:async accountId=>{await ready();const run=state.runs.find(run=>run.accountId===accountId&&run.status==='running'&&run.waiting?.automatic)||state.runs.find(run=>run.accountId===accountId&&run.status==='waiting_verification');return run?clone(runSummary(run)):null;},readPage:async(accountId,query,selectedIds)=>{await ready();return clone(queryWorkbenchSummaries(state.products.map(productSummary),state.runs.map(runSummary),accountId,query,selectedIds));},readRecords:async options=>{await ready();return clone(recordsPage(state,options));},change,update:(scope,mutator)=>change(mutator),close:async()=>{}};
}
