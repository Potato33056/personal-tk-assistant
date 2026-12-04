import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const reports=path.resolve('reports'),origin='http://127.0.0.1:4399';
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const report={externalRequests:0,checks:[]};
try{
  const context=await browser.newContext();await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.externalRequests++;return route.abort();}const file=url.pathname.slice(1);if(['workbench-store.js','workbench-model.js','workbench-query.js','workbench-engine.js','workbench-phone-models.js','workbench-shops.js','workbench-shortcuts.js','miaoshou-page-tools-history.js'].includes(file))return route.fulfill({contentType:'text/javascript',path:path.resolve('src',file)});return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline store fixture</title>'});});
  const page=await context.newPage();await page.goto(origin);
  report.result=await page.evaluate(async()=>{
    const {createWorkbenchStore}=await import('/workbench-store.js'),{initialWorkbenchState}=await import('/workbench-model.js');
    const state=initialWorkbenchState(),name='workbench-v1-migration-fixture',heavy='HEAVY_DETAIL_'.repeat(1000);
    state.products=Array.from({length:1000},(_,i)=>({id:'p'+i,sid:String(10000+i),accountId:'A',status:i%2?'saved_verified':'collected',verified:i%2?{title:'old verified'}:null,title:'Product '+i,source:{text:heavy},updatedAt:i,version:1,pending:i===0?{id:'call-0',kind:'ai',unknown:true}:null}));
    const events=Array.from({length:3000},(_,i)=>({id:'event-'+i,at:i,stage:'fixture',productId:'p0',message:'HISTORY_'+i+' '+heavy}));
    state.runs=[{id:'r',accountId:'A',workflow:'collect',status:'blocked',quantity:1000,done:[],productIds:['p0'],events,calls:Array.from({length:300},(_,i)=>({id:'call-'+i,productId:'p0',status:i===0?'sending':'completed',startedAt:i,receipt:{id:'receipt-'+i}})),updatedAt:100}];
    state.approvals=[{token:'preserved-token',used:false,expiresAt:9999999999999}];
    await new Promise((resolve,reject)=>{const request=indexedDB.open(name,1);request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('state','readwrite');tx.objectStore('state').put(state,'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});
    const store=createWorkbenchStore({name});
    const meta=await store.readMeta(),pending=await store.readProduct('p0'),activity=await store.readActivity(),run=await store.readRun('r');
    if(meta.approvals[0].token!=='preserved-token'||pending.pending.id!=='call-0'||run.calls.length!==300||!activity.pending)throw Error('Migration dropped durable authority/history');
    const objectGetAll=IDBObjectStore.prototype.getAll,indexGetAll=IDBIndex.prototype.getAll,indexCursor=IDBIndex.prototype.openCursor;
    let cursorReads=0;
    IDBObjectStore.prototype.getAll=function(...args){if(['products','events','calls'].includes(this.name))throw Error('Heavy getAll on '+this.name);return objectGetAll.apply(this,args);};
    IDBIndex.prototype.getAll=function(...args){if(this.objectStore.name==='productViews'&&this.name==='accountId'||this.objectStore.name==='runViews'&&this.name==='accountId')throw Error('Common page scanned full summaries');if(['events','calls'].includes(this.objectStore.name)&&['runOrder','productOrder'].includes(this.name))throw Error('History page used getAll');return indexGetAll.apply(this,args);};
    IDBIndex.prototype.openCursor=function(...args){const request=indexCursor.apply(this,args);request.addEventListener('success',()=>{if(request.result)cursorReads++;});return request;};
    let rows,records,recoveryIds;
    try{
      rows=await store.readPage('A',{view:'workbench',page:30,pageSize:20,filter:'all'},['p0','p1']);
      records=await store.readRecords({accountId:'A',runId:'r',page:70,pageSize:20});
      await store.recover(s=>{recoveryIds=s.products.map(row=>row.id);if(s.runs[0]?.id!=='r'||s.runs[0].calls[0]?.id!=='call-0')throw Error('Recovery omitted owning paid audit');for(const row of s.products)row.pending.unknown=true;for(const run of s.runs)for(const call of run.calls)if(call.status==='sending')call.status='unknown';});
      await store.update({productIds:['p1'],runIds:['r']},s=>{s.products[0].title='changed one';s.runs[0].events.push({id:'new-event',at:4000,productId:'p1',message:'one event'});});
    }finally{IDBObjectStore.prototype.getAll=objectGetAll;IDBIndex.prototype.getAll=indexGetAll;IDBIndex.prototype.openCursor=indexCursor;}
    await store.update({runIds:['r']},s=>{s.runs[0].status='running';});
    let idleGuard=false;try{await store.update({productIds:['p1'],requireIdle:true},s=>{s.products[0].title='stale query applied';});}catch(error){idleGuard=error.code==='WORKBENCH_STALE';}
    if(!idleGuard||(await store.readProduct('p1')).title!=='changed one')throw Error('Atomic query guard changed an active task product');
    await store.update({runIds:['r']},s=>{s.runs[0].status='blocked';});
    const final=await store.read(),finalEvents=await store.readRecords({accountId:'A',runId:'r',page:1,pageSize:20});
    await store.close();
    const previousName='workbench-normalized-v2-fixture';
    await new Promise((resolve,reject)=>{const request=indexedDB.open(previousName,2);request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('state');db.createObjectStore('meta');for(const name of ['products','productViews','runs','runViews','events']){const object=db.createObjectStore(name,{keyPath:'id'});object.createIndex('accountId','accountId');if(name==='events'){object.createIndex('runId','runId');object.createIndex('productId','productId');}}};request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['meta','products','productViews','runs','runViews','events'],'readwrite');const oldRow={id:'old-p',sid:'456',accountId:'A',status:'needs_review',pending:{id:'old-pending',kind:'collect'},updatedAt:1},oldRun={id:'old-r',workflow:'collect',accountId:'A',status:'waiting_verification',waiting:{tabId:7,site:'希音'},runtime:{accountId:'A'},calls:[{id:'old-call',productId:'old-p',status:'completed',startedAt:1}],events:[],done:[],updatedAt:1};tx.objectStore('meta').put({...initialWorkbenchState(),products:undefined,runs:undefined,events:undefined,revision:7,approvals:[{token:'v2-preserved',used:false}]},'current');tx.objectStore('products').put(oldRow);tx.objectStore('productViews').put({id:oldRow.id,accountId:'A',status:oldRow.status});tx.objectStore('runs').put(oldRun);tx.objectStore('runViews').put({id:oldRun.id,accountId:'A',status:oldRun.status});tx.objectStore('events').put({id:'old-event',accountId:'A',productId:oldRow.id,runId:oldRun.id,at:1,message:'preserved'});tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});
    const upgraded=createWorkbenchStore({name:previousName}),v2Meta=await upgraded.readMeta(),v2Run=await upgraded.readRun('old-r'),v2Page=await upgraded.readPage('A',{},[]),v2Activity=await upgraded.readActivity(),v2Events=await upgraded.readRecords({accountId:'A',runId:'old-r'});await upgraded.close();
    return {metaPreserved:meta.approvals[0].token,pendingPreserved:pending.pending.id,activity,callCount:run.calls.length,rowCount:rows.products.length,total:rows.pageInfo.total,first:rows.products[0].id,payloadBytes:new TextEncoder().encode(JSON.stringify(rows)).length,heavyInList:JSON.stringify(rows).includes('HEAVY_DETAIL_'),historyCount:records.events.length,historyTotal:records.pageInfo.total,historyFirst:records.events[0].id,cursorReads,recoveryIds,recoveredCallStatus:final.runs[0].calls.find(call=>call.id==='call-0').status,recoveredCallOwner:final.runs[0].calls.find(call=>call.id==='call-0').accountId,eventOwner:final.events[0].accountId,eventCount:final.events.length,eventTotal:finalEvents.pageInfo.total,newTitle:final.products.find(row=>row.id==='p1').title,preservedOther:final.products.find(row=>row.id==='p999').source.text===heavy,normalizedUpgrade:{revision:v2Meta.revision,token:v2Meta.approvals[0].token,calls:v2Run.calls.length,waiting:v2Run.waiting.site,total:v2Page.pageInfo.total,pending:v2Activity.pending,events:v2Events.pageInfo.total}};
  });
  const r=report.result;assert.equal(r.metaPreserved,'preserved-token');assert.equal(r.pendingPreserved,'call-0');assert.equal(r.activity.pending,true);assert.equal(r.callCount,300);assert.equal(r.rowCount,20);assert.equal(r.total,1000);assert.equal(r.first,'p419');assert.equal(r.heavyInList,false);assert.ok(r.payloadBytes<40000);assert.equal(r.historyCount,20);assert.equal(r.historyTotal,3000);assert.equal(r.historyFirst,'event-1619');assert.ok(r.cursorReads<100);assert.deepEqual(r.recoveryIds,['p0']);assert.equal(r.recoveredCallStatus,'unknown');assert.equal(r.recoveredCallOwner,'A');assert.equal(r.eventOwner,'A');assert.equal(r.eventCount,3001);assert.equal(r.eventTotal,3001);assert.equal(r.newTitle,'changed one');assert.equal(r.preservedOther,true);assert.equal(report.externalRequests,0);
  assert.deepEqual(r.normalizedUpgrade,{revision:7,token:'v2-preserved',calls:1,waiting:'希音',total:1,pending:true,events:1});
  const corrected=await page.evaluate(async()=>{
    const {createWorkbenchStore}=await import('/workbench-store.js'),name='workbench-v5-incorrect-collection-count';
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,5);
      open.onupgradeneeded=()=>{open.result.createObjectStore('runs',{keyPath:'id'});open.result.createObjectStore('runViews',{keyPath:'id'});};
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction(['runs','runViews'],'readwrite');
        const run={id:'batch',workflow:'collect',accountId:'A',status:'finished',productIds:['one','two'],results:{one:'success',two:'review'},collectionOrigins:{one:'existing',two:'verified'},items:{two:{id:'two',collectionOrigin:'verified',collectionCheck:'tiktok_pending'}},progress:{collection:{existing:1,verified:1}}};
        tx.objectStore('runs').put(run);tx.objectStore('runViews').put({id:run.id,progress:run.progress,callCount:4,issues:1});
        tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
      };
    });
    const store=createWorkbenchStore({name}),run=await store.readRun('batch'),summary=await store.readRunStatus('batch');await store.close();
    return {origins:run.collectionOrigins,item:run.items.two.collectionOrigin,counts:summary.progress.collection,callCount:summary.callCount,issues:summary.issues};
  });
  assert.deepEqual(corrected,{origins:{one:'existing'},item:'',counts:{existing:1,new:0,claimed:0,verified:0},callCount:4,issues:1});
  const stale=await page.evaluate(async()=>{
    const {createWorkbenchStore}=await import('/workbench-store.js'),{createWorkbenchEngine}=await import('/workbench-engine.js');
    const {collectionQuota}=await import('/workbench-query.js');
    const store=createWorkbenchStore({name:'workbench-v6-stale-receipt-fence'});
    const peer=createWorkbenchStore({name:'workbench-v6-stale-receipt-fence'});
    const sid='561234',itemId='case';
    await store.change(s=>{s.products.push({id:itemId,sid,url:'https://www.shein.com.mx/p-p-'+sid+'.html',accountId:'A',status:'candidate',version:1});});
    let enter,resume;
    const entered=new Promise(resolve=>{enter=resolve;});
    const release=new Promise(resolve=>{resume=resolve;});
    const executor={
      context:async()=>({erp:{accountId:'A',connected:true,shops:[]}}),
      sourceDetails:async()=>({sourceId:sid,title:'Funda de TPU para iPhone 16',category:'Fundas para móviles',features:'TPU',image:'https://images.test/case.png'}),
      collect:async(_row,mark)=>{
        enter();await release;
        await mark({status:'collected',collectionCheck:'tiktok_pending',collectionOrigin:'new',collected:true,pending:null});
        return {collected:true};
      }
    };
    const engine=createWorkbenchEngine({store,createExecutor:()=>executor,loadResources:async()=>({catalog:{entries:[{name:'Fixture TPU'}]},rules:{}})});
    const {runId}=await engine.start({workflow:'collect',quantity:1,ids:[itemId],urls:[]});
    await entered;
    const before=await peer.readProduct(itemId),runBefore=await peer.readRun(runId);
    await peer.update({productIds:[itemId]},s=>{
      const row=s.products[0];row.version++;row.pending={id:'newer-id',runId:'newer-batch',kind:'claim',unknown:true};row.status='needs_review';
    });
    const latest=await peer.readProduct(itemId);
    resume();await engine.drain();
    const after=await store.readProduct(itemId),run=await store.readRun(runId);
    await store.close();await peer.close();
    return {durable:before.receiptFence.actionId===before.pending.id&&before.receiptFence.version===before.version&&
      JSON.stringify(before.receiptFence)===JSON.stringify(runBefore.receiptFence),
      same:JSON.stringify(after)===JSON.stringify(latest),success:collectionQuota(run).success,done:run.done.length};
  });
  assert.deepEqual(stale,{durable:true,same:true,success:0,done:0});
  report.checks.push('two IndexedDB connections commit the four-field fence and reject a stale collection callback without changing the newer lock or settling the quota');
  report.checks.push('actual IndexedDB v5 upgrade corrects historical collect-only false receipts and preserves unrelated summary fields');
  report.checks.push('actual IndexedDB v1 migration preserves pending, approvals and all calls/events','default deep product page uses indexes and cursor.advance rather than full summary getAll','deep event/call history page uses owner-qualified bounded cursors','recovery loads pending products only; scoped update retains every other heavy detail and appends one event');
}finally{await browser.close();await fs.writeFile(path.join(reports,'workbench-store-smoke.json'),JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
