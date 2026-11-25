import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4398',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realStore:false,realDownloads:false,checks:[]};
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><div id="merchant"></div><div id="fast"></div><script type="module">
      import {mountVideoDownloadTools,SHOPPABLE_VIDEO_FEED_PATH} from '/video-download-tools.js';
      import {createVideoDownloadWorker} from '/video-download-adapter.js';
      import {mountFastMossVideoTools,createFastMossVideoWorker} from '/fastmoss-video-download.js';
      self.requests=[];self.downloads=[];self.cancelled=[];self.finished=[];self.pauseMerchant=false;self.pauseFast=false;
      const merchantScope={tabId:1,documentId:'merchant',epoch:1,origin:'https://seller-th.tiktok.com',sellerId:'123',pageUrl:'https://seller-th.tiktok.com/shoppable-videos/inspiration?oec_seller_id=123'};
      let merchantProgress,fastProgress;const total=3;
      const worker=createVideoDownloadWorker({now:()=>2000,assertCurrent:async()=>{},readCapture:async()=>({url:merchantScope.origin+SHOPPABLE_VIDEO_FEED_PATH,method:'POST',bodyText:JSON.stringify({nativeFilter:'keep',page:{cursor:0,count:15}}),capturedAt:1000,pageUrl:merchantScope.pageUrl,sellerId:'123'}),
        readPage:async(scope,request)=>{const cursor=JSON.parse(request.bodyText).page.cursor;return {ok:true,payload:{code:0,data:{page:{cursor,total},scene_type_contents:[{videos:cursor?[]:[0,1,2].map(index=>({item_id:'v'+index,play_url:'https://cdn.example.invalid/source.mp4',vv:String(index*10),like_cnt:String(index)}))}]}}};},
        download:async request=>{self.downloads.push(request);if(self.pauseMerchant)await new Promise(resolve=>self.releaseMerchant=resolve);return self.downloads.length;},cancelDownload:async id=>self.cancelled.push(id),onProgress:async(scope,data)=>merchantProgress?.(data)});
      self.merchant=mountVideoDownloadTools(document.querySelector('#merchant'),{request:options=>{self.requests.push(options);return worker.handle(options,merchantScope);},subscribeProgress:callback=>{merchantProgress=callback;return()=>merchantProgress=null;}});
      const fastScope={tabId:2,documentId:'fast',epoch:2,origin:'https://www.fastmoss.com',pageUrl:'https://www.fastmoss.com/zh/e-commerce/hotvideo'};
      const fast=createFastMossVideoWorker({now:()=>2000,assertCurrent:async()=>{},readCapture:async()=>({url:fastScope.origin+'/api/video/hotGoodsVideoGroupByProduct?page=2',method:'GET',headers:{'fm-sign':'fixture-sign'},capturedAt:1000,pageUrl:fastScope.pageUrl}),
        readList:async()=>({ok:true,payload:{code:200,data:{product_list:[{video_list:[1,2].map(id=>({video_id:String(id),author_unique_id:'author'}))}]}}}),
        fetch:async(url,options)=>url.includes('/@')?{ok:true,text:async()=>'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({item:{id:url.split('/').at(-1),video:{playAddr:'https://cdn.example.invalid/actual.mp4'}}})+'<'+ '/script>'}:{url,status:206,headers:new Headers({'content-range':'bytes 0-11/200000'}),body:new ReadableStream({start(controller){controller.enqueue(Uint8Array.from([0,0,0,32,102,116,121,112,105,115,111,109]));controller.close();}})},
        download:async request=>{self.downloads.push(request);return self.downloads.length;},waitDownload:async id=>{if(self.pauseFast)await new Promise(resolve=>self.releaseFast=resolve);self.finished.push(id);},cancelDownload:async id=>self.cancelled.push(id),onProgress:async(scope,data)=>fastProgress?.(data)});
      self.fast=mountFastMossVideoTools(document.querySelector('#fast'),{request:options=>{self.requests.push({...options,source:'fast'});return fast.handle(options,fastScope);},subscribeProgress:callback=>{fastProgress=callback;return()=>fastProgress=null;}});
      </script></html>`});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin);
  const merchant=page.locator('#merchant'),fast=page.locator('#fast');await merchant.getByRole('status').filter({hasText:'共 3 条'}).waitFor();await fast.getByRole('status').filter({hasText:'共 2 条'}).waitFor();
  assert.equal(await merchant.locator('[name="fastLimit"]').count(),0);await merchant.locator('[name="minViews"]').fill('10000');await merchant.locator('[name="minLikes"]').fill('10000');
  await merchant.getByRole('button',{name:'下载指定视频',exact:true}).click();const dialog=page.locator('[data-video-select]');await dialog.waitFor();
  await dialog.locator('[data-select-video="v0"]').check();await dialog.getByRole('button',{name:'勾选下载',exact:true}).click();await page.waitForFunction(()=>self.downloads.length===1&&!self.merchant.state.busy);
  const selected=await page.evaluate(()=>self.requests.find(request=>request.selectedItemIds));assert.deepEqual(selected.selectedItemIds,['v0']);assert.equal('minViews' in selected,false);assert.equal(await dialog.count(),0);
  report.checks.push('merchant detection, source-only filters, selection dialog and selected download bypass thresholds');
  await merchant.locator('[name="minViews"]').fill('10');await merchant.locator('[name="minLikes"]').fill('1');await merchant.getByRole('button',{name:'下载全部视频',exact:true}).click();await page.waitForFunction(()=>self.downloads.length===3&&!self.merchant.state.busy);
  const all=await page.evaluate(()=>self.requests.filter(request=>request.action==='downloadBatch'&&!request.source).at(-1));assert.equal(all.limit,300);assert.equal(all.minViews,10);assert.equal(all.minLikes,1);
  await page.evaluate(()=>self.pauseMerchant=true);await merchant.getByRole('button',{name:'下载全部视频',exact:true}).click();await page.waitForFunction(()=>!!self.releaseMerchant);await merchant.getByRole('button',{name:'中断下载',exact:true}).click();await page.evaluate(()=>self.releaseMerchant());await page.waitForFunction(()=>self.merchant.state.progress.phase==='cancelled'&&!self.merchant.state.busy);
  assert.ok((await page.evaluate(()=>self.cancelled)).length>0);report.checks.push('merchant fixed 300 limit, exact threshold request and stop cancels queued downloads');
  assert.equal(await fast.locator('[name="fastLimit"]').inputValue(),'30');await fast.locator('[name="fastLimit"]').fill('500');assert.equal(await fast.locator('[name="fastLimit"]').inputValue(),'300');await fast.locator('[name="fastLimit"]').fill('1');
  await page.evaluate(()=>self.pauseFast=true);await fast.getByRole('button',{name:'下载视频',exact:true}).click();await page.waitForFunction(()=>!!self.releaseFast);assert.equal(await fast.getByRole('button',{name:'中断下载',exact:true}).isVisible(),true);assert.equal(await page.evaluate(()=>self.finished.length),0);
  await page.evaluate(()=>self.releaseFast());await page.waitForFunction(()=>self.finished.length===1&&!self.fast.state.busy);assert.equal(await page.evaluate(()=>self.fast.state.progress.completed),1);
  assert.equal(await fast.locator('[name="minViews"]').count(),0);report.checks.push('FastMoss source count default and clamp; actual HTML/probe worker waits for file completion before success');
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await fs.writeFile('reports/video-download-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
