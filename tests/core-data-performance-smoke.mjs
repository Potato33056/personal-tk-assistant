import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4379',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={simulated:true,realNetworkRequests:0,realWrites:false,benchmarks:[],checks:[]};
const fixture=`export const isExtension=false;export const download=async()=>{};
export const loadSaved=async()=>({});export const saveLocal=async()=>{};
export const context=async()=>({connected:true,canReadProducts:true,epoch:1,url:'https://seller-us.tiktok.com/homepage'});
const query=new URLSearchParams(location.search),count=Number(query.get('n')||1000),version=query.get('v')||'1';
const scope={sellerId:'fixture-shop',region:'US',origin:'https://seller-us.tiktok.com'};
self.perf={startedAt:performance.now(),requests:[],active:0,peak:0,pageWrites:0,pageBytes:0,metadataWrites:0,cacheReads:0,paints:0,release:[],hold:query.has('hold'),metricRelease:[],holdMetrics:query.has('holdMetric')};
const originalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,...args){if(this.name==='productPages'){self.perf.pageWrites++;self.perf.pageBytes+=new TextEncoder().encode(JSON.stringify(value)).byteLength;}if(this.name==='snapshots'&&args[0]?.[0]==='products')self.perf.metadataWrites++;return originalPut.call(this,value,...args);};
const originalGet=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...args){if(this.name==='productPages')self.perf.cacheReads++;return originalGet.apply(this,args);};
new MutationObserver(records=>{if(records.some(row=>row.target.matches?.('.product-table,.product-table tbody')))self.perf.paints++;if(!self.perf.firstRowsAt&&document.querySelector('tbody [data-select]')){self.perf.firstRowsAt=performance.now();self.perf.firstCacheReadPages=self.perf.cacheReads;}}).observe(document,{subtree:true,childList:true});
const id=i=>String(9007199254740993000n+BigInt(i));
const product=i=>({id:id(i),title:'PERF '+count+' row '+i+' v'+version,stock:20,price:'$10',categoryId:'7',categoryName:'Fixture',update_time:1750000000,create_time:1740000000,gmvInfos:{stats:{}}});const allowedIds=new Set();
async function run(type,details,read){self.perf.requests.push({type,...details});self.perf.active++;self.perf.peak=Math.max(self.perf.peak,self.perf.active);try{if(type==='list'&&details.page>1&&self.perf.hold)await new Promise(resolve=>self.perf.release.push(resolve));if(type==='metrics'&&self.perf.holdMetrics)await new Promise(resolve=>self.perf.metricRelease.push(resolve));await new Promise(resolve=>setTimeout(resolve,1));return read();}finally{self.perf.active--;}}
export async function readProducts(options={}){if(options.scopeOnly)return {context:scope};if(options.metricsOnly)return metrics(options.metricsPage||0,options.metricsProductIds,options.dateRange?.[0]==='2026-10-01'?99:8);return run('list',{page:options.page||1,size:options.pageSize||50,countOnly:!!options.countOnly},()=>{const size=options.pageSize||50,page=options.page||1,products=options.countOnly?[]:Array.from({length:Math.max(0,Math.min(size,count-(page-1)*size))},(_,i)=>product((page-1)*size+i));for(const row of products)allowedIds.add(row.id);return {products,total:count,page,pageSize:size,context:scope,warnings:[],dateRange:['2026-11-01','2026-11-07'],...(options.includeMetrics?{metricsToken:'fixture-token'}:{})};});}
function metrics(page,ids,impression=8){return run('metrics',{page,visible:!!ids,impression},()=>({stats:(ids||Array.from({length:Math.max(0,Math.min(100,count-page*100))},(_,i)=>id(page*100+i))).map(value=>[value,{impression_cnt:impression,pv:2}]),totalPages:ids?1:Math.ceil(count/100),page,warnings:[]}));}
export const readProductMetricsPage=async(_token,{page,productIds})=>{if(productIds?.some(id=>!allowedIds.has(id)))throw Error('Metric token does not authorize stale cached IDs');return metrics(page,productIds);};
export const readProductMetrics=async()=>({stats:[],warnings:[]});
export const readOpportunities=async()=>({categories:[]});
`;
async function routeContext(context){await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}const name=url.pathname.slice(1);if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:fixture});if(name==='empty.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture</title>'});if(files.has(name))return route.fulfill({path:path.resolve('src',name)});return route.fulfill({status:404});});}
try{
  for(const count of [1000,5000,10000]){
    const context=await browser.newContext({viewport:{width:1440,height:1000}});await routeContext(context);const page=await context.newPage(),errors=[];report.currentErrors=errors;page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/app.html?n='+count+'&hold=1');await page.locator('tbody [data-select]').first().waitFor();
    await page.getByRole('button',{name:'筛选商品',exact:true}).click();await page.locator('#product-filters [name="keyword"]').fill('row 0');await page.locator('#product-filters').getByRole('button',{name:'搜索',exact:true}).click();await page.getByText('已选 0 项 · 共 1 条',{exact:true}).waitFor();await page.locator('#product-filters').getByRole('button',{name:'重置',exact:true}).click();
    const last=Math.ceil(count/50);await page.locator('[data-action="jump-product-page"][data-page="'+last+'"]').click();
    await page.evaluate(()=>{self.perf.hold=false;self.perf.release.shift()?.();});
    await page.locator('tbody').getByText('PERF '+count+' row '+(count-50)+' v1',{exact:true}).waitFor();
    const order=await page.evaluate(()=>self.perf.requests.filter(row=>row.type==='list').map(row=>row.page));
    assert.ok(order.indexOf(last)<order.indexOf(4)||!order.includes(4),'visible source page must precede queued background pages');
    await page.evaluate(()=>{for(const release of self.perf.release.splice(0))release();});
    await page.getByText('商品数据',{exact:true}).waitFor();await page.getByText('曝光覆盖率 100%',{exact:true}).waitFor();
    assert.ok((await page.locator('.product-table tbody [data-select]').count())<=24);
    const value=await page.evaluate(()=>({...self.perf,release:undefined,finishedAt:performance.now(),heapBytes:performance.memory?.usedJSHeapSize}));
    assert.equal(value.peak,2);assert.equal(value.pageWrites,Math.ceil(count/50));assert.ok(value.pageBytes<count*1000,'each source page is persisted once, not the growing whole snapshot');assert.ok(value.paints>0&&value.paints<value.requests.length/2);
    assert.equal(value.requests.filter(x=>x.type==='metrics'&&!x.visible).length,Math.ceil(count/100));assert.ok(value.requests.some(x=>x.type==='metrics'&&x.visible));
    report.benchmarks.push({count,firstRowsMs:value.firstRowsAt-value.startedAt,totalMs:value.finishedAt-value.startedAt,listRequests:value.requests.filter(x=>x.type==='list').length,metricRequests:value.requests.filter(x=>x.type==='metrics').length,peak:value.peak,paints:value.paints,pageWrites:value.pageWrites,pageBytes:value.pageBytes,metadataWrites:value.metadataWrites,heapBytes:value.heapBytes});
    if(count===10000){
      await page.goto(origin+'/app.html?n='+count+'&v=2&hold=1');await page.getByText('本轮内容核对 50/'+count+' 条',{exact:true}).waitFor();
      await page.locator('tbody').getByText('PERF '+count+' row 0 v1',{exact:true}).waitFor();
      assert.ok((await page.evaluate(()=>self.perf.firstCacheReadPages))<=1,'first cached rows do not wait for hydration of every page');
      await page.locator('[data-action="jump-product-page"][data-page="'+last+'"]').click();await page.locator('tbody').getByText('PERF '+count+' row '+(count-50)+' v1',{exact:true}).waitFor();
      await page.evaluate(()=>{self.perf.hold=false;for(const release of self.perf.release.splice(0))release();});
      await page.locator('tbody').getByText('PERF '+count+' row '+(count-50)+' v2',{exact:true}).waitFor();await page.getByText('商品数据',{exact:true}).waitFor();
      const requests=await page.evaluate(()=>self.perf.requests.filter(x=>x.type==='list'));assert.ok(requests.some(row=>row.countOnly)&&requests.some(row=>row.size===50&&!row.countOnly),'same count still revalidates actual content');report.checks.push('bounded first cache page, lazy hydration, warm rows retained and navigable during same-count revalidation');
      await page.evaluate(async()=>{const cache=await import('./product-cache.js'),scope={sellerId:'fixture-shop',region:'US',origin:'https://seller-us.tiktok.com'},old=await cache.getCachedProducts(scope),partial=await cache.prepareProductCache({context:scope,total:old.total,pageSize:old.pageSize,products:old.pages.get(1)},true);await cache.saveProductPages(scope,partial.generation,[[200,old.pages.get(200)]]);});
      await page.goto(origin+'/app.html?n='+count+'&v=3&hold=1');await page.locator('tbody').getByText('PERF '+count+' row 0 v2',{exact:true}).waitFor();
      await page.locator('[data-action="jump-product-page"][data-page="'+last+'"]').click();await page.locator('tbody').getByText('PERF '+count+' row '+(count-50)+' v2',{exact:true}).waitFor();
      await page.evaluate(()=>{self.perf.hold=false;for(const release of self.perf.release.splice(0))release();});
      await page.locator('tbody').getByText('PERF '+count+' row '+(count-50)+' v3',{exact:true}).waitFor();await page.getByRole('button',{name:'重新加载 GMV 数据',exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-action="reload-product-metrics"]').disabled);await page.getByText('曝光覆盖率 100%',{exact:true}).waitFor();
      assert.equal(await page.getByText(/加载曝光数据失败/).count(),0);report.checks.push('partial cached target page remains usable; stale IDs never sent to fresh metric ticket; inherited pages revalidated');
    }
    assert.deepEqual(errors,[]);await context.close();
  }
  // A pending old date range must never fill unknown cells or overwrite a newer range.
  {
    const context=await browser.newContext();await routeContext(context);const page=await context.newPage();await page.goto(origin+'/app.html?n=1000&holdMetric=1');
    await page.getByText('已读 / 总数 1000/1000',{exact:true}).waitFor();assert.ok((await page.locator('tbody tr').first().locator('.metric-value').allTextContents()).every(value=>value==='-'));
    await page.evaluate(()=>{self.perf.holdMetrics=false;});await page.getByRole('button',{name:'筛选商品',exact:true}).click();const form=page.locator('#product-filters');await form.locator('[name=dateStart]').fill('2026-10-01');await form.locator('[name=dateEnd]').fill('2026-10-07');await form.getByRole('button',{name:'搜索',exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector('[data-action="reload-product-metrics"]').disabled);assert.ok((await page.locator('tbody tr').first().locator('.metric-value').allTextContents()).includes('99'));
    await page.evaluate(()=>{for(const release of self.perf.metricRelease.splice(0))release();});await page.waitForFunction(()=>self.perf.active===0);assert.ok((await page.locator('tbody tr').first().locator('.metric-value').allTextContents()).includes('99'));assert.equal(await page.locator('#product-filters [name=dateStart]').inputValue(),'2026-10-01');
    assert.equal(await page.evaluate(()=>self.perf.peak),2);report.checks.push('held old metrics stay unknown; date supersession discards late old values with two physical reads');await context.close();
  }
  // Atomic migration of the published v1 whole-snapshot layout, followed by late generation rejection.
  const context=await browser.newContext();await routeContext(context);const page=await context.newPage();await page.goto(origin+'/empty.html');
  const migration=await page.evaluate(async()=>{const scope={sellerId:'legacy',region:'US',origin:'https://seller-us.tiktok.com'},key=['products',scope.origin,scope.region,scope.sellerId];await new Promise((resolve,reject)=>{const request=indexedDB.open('tk-personal-product-data',1);request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');request.onsuccess=()=>{const db=request.result,tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').put({fingerprint:JSON.stringify([2,1,[['1',0]]]),generation:'legacy-generation',pages:new Map([[1,[{id:'1'}]],[2,[{id:'2'}]]])},key);tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);};});const cache=await import('./product-cache.js');const before=await cache.getCachedProducts(scope);const fresh=await cache.prepareProductCache({context:scope,total:2,pageSize:1,products:[{id:'3'}]},true);const accepted=await cache.saveProductPages(scope,'legacy-generation',[[2,[{id:'old'}]]]);await cache.saveProductPages(scope,fresh.generation,[[2,[{id:'4'}]]]);return {before:before.products.map(x=>x.id),complete:before.complete,accepted,after:(await cache.getCachedProducts(scope)).products.map(x=>x.id)};});
  assert.deepEqual(migration,{before:['1','2'],complete:true,accepted:false,after:['3','4']});report.checks.push('v1 atomic cache migration and stale generation rejection');await context.close();
  assert.equal(report.realNetworkRequests,0);report.passed=true;
}catch(error){report.failure=error.stack;throw error;}finally{await fs.mkdir('reports',{recursive:true});await fs.writeFile('reports/core-data-performance-smoke.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));
