import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4398';
const scope={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
const fixture=`<!doctype html><meta charset="utf-8"><main></main><dialog></dialog><script type="module">
import * as collection from '/collection-workspace.js';
self.api=collection;self.scope=${JSON.stringify(scope)};self.calls=JSON.parse(localStorage.getItem('calls')||'[]');self.nextResult=null;self.busy=false;
Object.defineProperty(self,'pending',{get:()=>JSON.parse(localStorage.getItem('pending')||'null'),set:value=>localStorage.setItem('pending',JSON.stringify(value))});
self.miaoshou={readPending:async()=>self.pending,sync:async options=>{self.calls.push(options);localStorage.setItem('calls',JSON.stringify(self.calls));const result=self.nextResult??{status:'synced',syncedCount:options.urls.length};if(result.status==='synced'){self.pending={operationId:'receipt-'+self.calls.length,status:'synced',recordIds:options.recordIds,syncedCount:options.urls.length};return {...result,pending:self.pending};}return result;},acknowledge:async marker=>{if(localStorage.getItem('ack-failure'))throw new Error('模拟ACK落盘失败');if(JSON.stringify(marker)!==JSON.stringify(self.pending))throw new Error('待确认记录已变化');self.pending=null;}};
self.mount=()=>collection.mountCollectionWorkspace(document.querySelector('main'),{scope:self.scope,modal:document.querySelector('dialog'),miaoshou:self.miaoshou,onBusy:value=>self.busy=value});
self.mount();self.ready=true;
</script>`;
const report={realNetworkRequests:0,realStore:false,realERP:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}}),files=new Set(await fs.readdir('src'));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    const filename=url.pathname.slice(1);
    if(filename==='fixture.html')return route.fulfill({contentType:'text/html',body:fixture});
    if(filename==='platform.js')return route.fulfill({contentType:'text/javascript',body:'export const isExtension=false;export function download(){}'});
    return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready);
  await page.evaluate(async()=>{
    const rows=Array.from({length:21},(_,index)=>({id:'item-'+index,platform:'1688',product_name:'测试商品 '+index,product_id:String(9007199254740993000n+BigInt(index)),product_link:'https://detail.1688.com/offer/'+index+'.html',collection_time:index,collection_status:'success'}));
    await self.api.addCollectionRecords(self.scope,[...rows,{id:'missing',platform:'1688',product_name:'缺链接',collection_time:22},
      {id:'synced',platform:'1688',product_link:'already',sync_to_miaoshou:true,collection_time:23},
      {id:'amazon',platform:'amazon',product_link:'https://www.amazon.com/dp/ASIN1',collection_time:24}]);
  });
  await page.locator('[data-collection-action="refresh"]').click();await page.getByText('共 23 条',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.calls.length),0,'opening or refreshing must not connect to ERP');
  await page.locator('[data-collection-action="sync-all"]').click();
  await page.getByRole('heading',{name:'同步完成',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.calls[0].urls.length),21,'all search-matching pages, excluding synced/missing/other source');
  assert.equal(await page.locator('dialog button').count(),2,'original post-success keep/delete, with no extra pre-confirmation');
  assert.equal(await page.locator('dialog a').getAttribute('href'),'https://erp.91miaoshou.com/common_collect_box/items?tabPaneName=all');
  await page.getByRole('button',{name:'保留数据',exact:true}).click();await page.waitForFunction(()=>!self.busy);
  const records=await page.evaluate(()=>self.api.readCollectionRecords(self.scope));
  assert.equal(records.filter(record=>record.sync_to_miaoshou).length,22);
  assert.equal(records.find(record=>record.id==='missing').sync_to_miaoshou,undefined);
  assert.equal(records.find(record=>record.id==='amazon').sync_to_miaoshou,undefined);
  assert.equal(await page.evaluate(()=>self.pending),null,'success receipt is acknowledged only after local tags commit');
  assert.equal(await page.evaluate(()=>self.calls[0].recordIds.length),21);
  report.checks.push('native IndexedDB, no mount ERP calls, original all-source/search scope across pages, success tags and keep dialog');

  await page.locator('[data-collection-action="platform"][data-source="amazon"]').click();
  await page.locator('[data-collection-id="amazon"]').check();
  assert.equal(await page.locator('[data-collection-action="sync-all"]').textContent(),'同步选中到妙手');
  await page.locator('[data-collection-action="sync-all"]').click();await page.getByRole('heading',{name:'同步完成',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>self.calls[1].urls),['https://www.amazon.com/dp/ASIN1']);
  await page.getByRole('button',{name:'删除已同步商品',exact:true}).click();await page.waitForFunction(()=>!self.busy);
  assert.equal(await page.evaluate(async()=>(await self.api.readCollectionRecords(self.scope)).some(record=>record.id==='amazon')),false);
  report.checks.push('selected scope and original post-success deletion affect only actually sent records');

  await page.evaluate(async()=>{await self.api.addCollectionRecords(self.scope,[{id:'unknown',platform:'1688',product_name:'未知结果商品',product_link:'https://detail.1688.com/offer/unknown.html',collection_time:30}]);self.pending={operationId:'pending-A'};self.nextResult={status:'unknown',stop:true,pending:self.pending};});
  await page.locator('[data-collection-action="platform"][data-source="1688"]').click();
  await page.locator('[data-collection-action="refresh"]').click();
  await page.getByRole('button',{name:'已在妙手采集箱核对',exact:true}).waitFor();
  assert.equal(await page.locator('[data-collection-action="sync-all"]').isDisabled(),true);
  await page.locator('[data-collection-action="ack-sync"]').click();await page.waitForFunction(()=>!self.busy);
  await page.locator('[data-collection-action="sync-one"][data-id="unknown"]').click();
  await page.getByRole('button',{name:'已在妙手采集箱核对',exact:true}).waitFor();
  assert.equal(await page.locator('[data-collection-action="sync-all"]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>self.calls.length),3);
  assert.equal(await page.evaluate(async()=>(await self.api.readCollectionRecords(self.scope)).find(record=>record.id==='unknown').sync_to_miaoshou),undefined);
  // A stale panel token cannot acknowledge a newer worker marker.
  await page.evaluate(()=>{self.pending={operationId:'pending-B'};});
  await page.locator('[data-collection-action="ack-sync"]').click();await page.getByText('待确认记录已变化',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-collection-action="sync-all"]').isDisabled(),true);
  await page.locator('[data-collection-action="refresh"]').click();
  await page.locator('[data-collection-action="ack-sync"]').click();await page.waitForFunction(()=>!self.busy);
  await page.evaluate(()=>{self.nextResult={status:'synced',syncedCount:1};});
  await page.locator('[data-collection-action="sync-one"][data-id="unknown"]').click();
  await page.getByRole('heading',{name:'同步完成',exact:true}).waitFor();
  await page.getByRole('button',{name:'删除商品',exact:true}).click();await page.waitForFunction(()=>!self.busy);
  report.checks.push('single-row sync, persisted pending gate, unknown no tag/retry, stale acknowledgement rejection and explicit recovery');

  const uploadCount=await page.evaluate(()=>self.calls.length);
  await page.evaluate(async()=>{
    await self.api.addCollectionRecords(self.scope,[{id:'receipt',platform:'1688',product_name:'恢复成功回执',product_link:'https://detail.1688.com/offer/receipt.html',collection_time:31}]);
    self.pending={operationId:'persisted-success',status:'synced',syncedCount:1,recordIds:['receipt']};
    localStorage.setItem('ack-failure','1');
  });
  await page.reload();await page.getByText(/妙手已同步，本地标记恢复未完成/).waitFor();
  assert.equal(await page.evaluate(()=>self.calls.length),uploadCount,'recovering a successful receipt never uploads again');
  assert.equal(await page.evaluate(async()=>(await self.api.readCollectionRecords(self.scope)).find(record=>record.id==='receipt').sync_to_miaoshou),true);
  assert.equal(await page.locator('[data-collection-action="sync-all"]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>self.pending.operationId),'persisted-success');
  await page.evaluate(()=>localStorage.removeItem('ack-failure'));
  await page.reload();await page.getByText('已恢复妙手同步标记。',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.calls.length),uploadCount);
  assert.equal(await page.evaluate(()=>self.pending),null);
  assert.equal(await page.locator('[data-collection-action="sync-all"]').isEnabled(),true);
  report.checks.push('reload recovers durable success receipt without ERP replay; failed acknowledgement holds the receipt until local tags commit and ACK succeeds');

  await page.evaluate(async()=>{
    await self.api.removeCollectionRecords(self.scope,'1688',['item-0']);
    await self.api.markCollectionRecordsSynced(self.scope,['item-0']);
    self.scope={...self.scope,sellerId:'7496314056348436618'};self.mount();
  });
  await page.getByText('暂无国内货源采集数据',{exact:true}).waitFor();
  assert.equal(await page.evaluate(async()=>(await self.api.readCollectionRecords({...self.scope,sellerId:'7496314056348436617'})).some(record=>record.id==='item-0')),false);
  report.checks.push('successful tagging cannot resurrect deleted records; changing shops clears the visible dataset');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await page.screenshot({path:'reports/miaoshou-workspace-desktop.png'});
  await fs.writeFile('reports/miaoshou-workspace-check.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}finally{await browser.close();}
