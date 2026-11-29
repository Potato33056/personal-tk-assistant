import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve('.'),origin='http://127.0.0.1:4398',report={simulated:true,realAI:false,realERP:false,externalRequests:0,datasets:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.join(root,'reports')),headless:true});
try{
  for(const count of [1000,5000,10000]){
    const context=await browser.newContext();
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());if(url.origin!==origin){report.externalRequests++;return route.abort();}
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>LOCAL DATA FIXTURES ONLY</title>'});
      const name=url.pathname.slice(1);if(!/^[a-zA-Z0-9_.-]+\.(js|json)$/.test(name))return route.fulfill({status:404});
      return route.fulfill({path:path.join(root,'src',name),contentType:name.endsWith('.js')?'text/javascript':'application/json'});
    });
    const page=await context.newPage();await page.goto(origin);
    const result=await page.evaluate(async count=>{
      const byteSize=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
      const scope={origin:'https://seller-us.tiktok.com',region:'US',sellerId:'9007199254740993123'},other={...scope,sellerId:'9007199254740993999'},scopeKey=JSON.stringify([scope.origin,scope.region,scope.sellerId]);
      const open=(name,version,upgrade)=>new Promise((resolve,reject)=>{const request=indexedDB.open(name,version);request.onupgradeneeded=()=>upgrade(request.result);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
      const write=(db,stores,callback)=>new Promise((resolve,reject)=>{const tx=db.transaction(stores,'readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);callback(tx);});
      // Seed the actual old schemas so both migrations are exercised.
      const collectionDb=await open('tk-personal-collections',1,db=>db.createObjectStore('records',{keyPath:['scope','id']}).createIndex('scope','scope'));
      const records=Array.from({length:count},(_,i)=>({id:'record-'+String(i).padStart(6,'0'),product_id:String(9007199254740993123n+BigInt(i)),platform:i%2?'amazon':'1688',product_name:'Fixture product '+i,shop_name:'Fixture shop',product_link:'https://example.invalid/'+i,collection_time:i,collection_status:['success','failed','pending'][i%3],sync_to_miaoshou:i%7===0,source_opportunity_id:String(i%100),product_images:['data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7']}));
      await write(collectionDb,'records',tx=>{for(const record of records)tx.objectStore('records').put({scope:scopeKey,id:record.id,record});tx.objectStore('records').put({scope:JSON.stringify([other.origin,other.region,other.sellerId]),id:'other-shop',record:{...records[0],id:'other-shop'}});});collectionDb.close();
      const aiDb=await open('tk-personal-ai-history',1,db=>{db.createObjectStore('tasks',{keyPath:'id'});db.createObjectStore('metadata');});
      await write(aiDb,'tasks',tx=>{for(let i=0;i<count;i++)tx.objectStore('tasks').put({id:'ai-'+String(i).padStart(6,'0'),kind:i%10?'image':'title',status:i%17?'已完成':'生成中',createdAt:i,prompt:'Fixture image prompt '+i,model:'fixture-only',images:[{url:'data:image/png;base64,'+'A'.repeat(4096)}]});});aiDb.close();
      const collections=await import('/collection-workspace.js'),history=await import('/ai-history.js');
      const began=performance.now();await collections.readCollectionPage(scope);const collectionMigrationMs=performance.now()-began;
      const aiBegan=performance.now();await history.loadAiHistoryPage();const aiMigrationMs=performance.now()-aiBegan;
      const counters={collectionGetAll:0,collectionCursorRows:0,aiGetAll:0,aiFullGets:0};
      const originalGet=IDBObjectStore.prototype.get,originalAll=IDBObjectStore.prototype.getAll,originalCursor=IDBIndex.prototype.openCursor;
      IDBObjectStore.prototype.get=function(...args){if(this.name==='tasks')counters.aiFullGets++;return originalGet.apply(this,args);};
      IDBObjectStore.prototype.getAll=function(...args){if(this.name==='tasks')counters.aiGetAll++;if(this.name==='records')counters.collectionGetAll++;return originalAll.apply(this,args);};
      IDBIndex.prototype.openCursor=function(...args){const request=originalCursor.apply(this,args);if(this.name==='scopePlatformTime')request.addEventListener('success',()=>{if(request.result)counters.collectionCursorRows++;});return request;};
      let start=performance.now();const first=await collections.readCollectionPage(scope,{platform:'1688',page:1,pageSize:20});const collectionFirstPageMs=performance.now()-start;
      const collectionCounts={...counters};
      start=performance.now();const ai=await history.loadAiHistoryPage(undefined,{kind:'image',limit:8});const aiFirstPageMs=performance.now()-start;
      const aiCounts={...counters};
      const next=await collections.readCollectionPage(scope,{platform:'1688',page:2,pageSize:20});
      const filtered=await collections.readCollectionPage(scope,{platform:'1688',keyword:'Fixture product '+(count-2),page:1});
      const badges=await collections.readCollectedOpportunityPlatforms(scope,['1','2']);
      const imageFiltered=await history.loadAiHistoryPage(undefined,{query:'prompt '+(count-1),limit:8});
      const unknown=await history.loadAiHistoryPage(undefined,{status:'待核对',limit:8});
      const full=await collections.readCollectionRecords(scope),legacyPage=collections.collectionPage(full,{platform:'1688',page:1,pageSize:20});
      const fullAi=await history.loadAiHistory();
      const expectedStats={total:count,success:records.filter(x=>x.collection_status==='success').length,failed:records.filter(x=>x.collection_status==='failed').length,synced:records.filter(x=>x.sync_to_miaoshou).length,1688:count/2,amazon:count/2};
      await collections.markCollectionRecordsSynced(scope,[records[2].id]);const afterSync=await collections.readCollectionPage(scope);
      await collections.removeCollectionRecords(scope,'1688',[records[2].id]);const afterDelete=await collections.readCollectionPage(scope);
      await history.putAiTask({id:'live-latest',kind:'image',status:'生成中',createdAt:count+1,prompt:'new active fixture'});
      const active=await history.loadAiHistoryPage(undefined,{status:'生成中'});
      const notUnknown=await history.loadAiHistoryPage(undefined,{status:'待核对'});
      await history.putAiTask({id:'live-latest',kind:'image',status:'已完成',createdAt:count+1,prompt:'new active fixture',images:[]});await history.deleteAiTask('live-latest');
      const newer=await history.loadAiHistoryPage(undefined,{limit:8,offset:8});
      const host=document.createElement('div'),modal=document.createElement('dialog');document.body.append(host,modal);
      let invalidations=0,rejectOld,started;const pendingStarted=new Promise(resolve=>{started=resolve;});
      collections.mountCollectionWorkspace(host,{scope,modal,onScopeChanged:()=>invalidations++,miaoshou:{readPending:()=>{started();return new Promise((_,reject)=>{rejectOld=reject;});}}});
      await pendingStarted;
      collections.mountCollectionWorkspace(host,{scope:other,modal,onScopeChanged:()=>invalidations++,miaoshou:{readPending:async()=>null}});
      rejectOld(Object.assign(new Error('Old scope response fixture'),{scopeChanged:true}));
      for(let attempt=0;attempt<100&&!host.querySelector('[data-collection-id="other-shop"]');attempt++)await new Promise(resolve=>setTimeout(resolve,10));
      const staleScopeGuard=invalidations===0&&Boolean(host.querySelector('[data-collection-id="other-shop"]'));host.remove();modal.remove();
      return {count,staleScopeGuard,collectionMigrationMs,aiMigrationMs,collectionFirstPageMs,aiFirstPageMs,collectionCounts,aiCounts,firstIds:first.rows.map(x=>x.id),legacyIds:legacyPage.rows.map(x=>x.id),nextIds:next.rows.map(x=>x.id),stats:first.stats,expectedStats,total:first.total,aiTotal:ai.total,aiRows:ai.tasks.length,aiHasMore:ai.hasMore,collectionPayloadBytes:byteSize(first),aiPayloadBytes:byteSize(ai),fullCollectionBytes:byteSize(full),fullAiBytes:byteSize(fullAi),filteredIds:filtered.rows.map(x=>x.id),badgeSources:[...badges].map(([id,sources])=>[id,[...sources]]),imageFiltered:imageFiltered.tasks.map(x=>x.id),unknownStatuses:unknown.tasks.map(x=>x.status),syncDelta:afterSync.stats.synced-first.stats.synced,deletedTotal:afterDelete.stats.total,deletedSourceTotal:afterDelete.total,activeIds:active.tasks.map(x=>x.id),unknownIds:notUnknown.tasks.map(x=>x.id),nextAiIds:newer.tasks.map(x=>x.id)};
    },count);
    assert.deepEqual(result.stats,result.expectedStats);assert.equal(result.total,count/2);assert.deepEqual(result.firstIds,result.legacyIds);assert.equal(result.nextIds.some(id=>result.firstIds.includes(id)),false);
    assert.equal(result.collectionCounts.collectionGetAll,0);assert.ok(result.collectionCounts.collectionCursorRows<=21);assert.equal(result.aiCounts.aiGetAll,0);assert.equal(result.aiCounts.aiFullGets,8);
    assert.equal(result.aiTotal,count*.9);assert.equal(result.aiRows,8);assert.equal(result.aiHasMore,true);assert.ok(result.aiPayloadBytes<40000);assert.ok(result.collectionPayloadBytes<20000);
    assert.deepEqual(result.filteredIds,['record-'+String(count-2).padStart(6,'0')]);assert.deepEqual(result.badgeSources,[['1',['amazon']],['2',['1688']]]);assert.deepEqual(result.imageFiltered,['ai-'+String(count-1).padStart(6,'0')]);
    assert.ok(result.unknownStatuses.every(status=>status==='待核对'));assert.equal(result.syncDelta,1);assert.equal(result.deletedTotal,count-1);assert.equal(result.deletedSourceTotal,count/2-1);
    assert.deepEqual(result.activeIds,['live-latest']);assert.equal(result.unknownIds.includes('live-latest'),false);assert.equal(result.nextAiIds.length,8);
    assert.equal(result.staleScopeGuard,true,'an old rejected scope read must not invalidate the newly mounted shop');
    report.datasets.push(result);await context.close();
  }
  assert.equal(report.externalRequests,0);report.passed=true;
}catch(error){report.failure=error.stack;throw error;}
finally{await browser.close();await fs.writeFile(path.join(root,'reports/0.2.61-local-data-performance.json'),JSON.stringify(report,null,2));}
console.log('Local collection/AI history 1k/5k/10k indexed migration and bounded-page checks passed.');
