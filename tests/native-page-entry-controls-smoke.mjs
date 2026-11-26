import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='https://www.tiktok.com',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realStore:false,realAI:false,checks:[]};
try{
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 await context.addInitScript(()=>{
  self.fixtureMessages=[];
  self.chrome??={};self.chrome.runtime={id:'native-entry-fixture',getURL:file=>location.origin+'/src/'+file,onMessage:{addListener(){}},
   sendMessage:async message=>{self.fixtureMessages.push(message);if(message.type==='GET_PAGE_TOOLS')return {flags:{},epoch:0};
    if(message.type==='CREATOR_STATE')return {ok:true,data:{creatorId:'creator',payloads:[{itemList:[{id:'9007199254740993001',desc:'Actual captured creator fixture',author:{uniqueId:'creator'},video:{},stats:{}}],hasMore:false}]}};
    if(message.type==='CREATOR_CANCEL')return {ok:true};throw Error('Unexpected fixture bridge '+message.type);}};
 });
 await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===origin&&url.pathname==='/@creator')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main>Isolated creator page.</main>'});const file=url.pathname.slice(5);if(url.origin===origin&&url.pathname.startsWith('/src/')&&files.has(file))return route.fulfill({path:path.resolve('src',file)});report.realNetworkRequests++;return route.abort();});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/@creator');
 await page.addScriptTag({path:path.resolve('src/page-policy.js')});await page.addScriptTag({path:path.resolve('src/page-entry.js')});
 const tool=page.locator('[data-page-tool="creator"]');await tool.getByText('已捕获视频 1/1',{exact:false}).waitFor();
 await tool.getByRole('button',{name:'关闭达人分析',exact:true}).click();assert.equal(await tool.evaluate(node=>node.classList.contains('collapsed')),true);assert.equal(await tool.locator('.tool-controls').isVisible(),false);
 await page.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{source:window,data:{__from:'tk-personal-creator-hook',creatorId:'creator',eventName:'userVideoList',detail:{itemList:[{id:'9007199254740993002',desc:'Actual capture while collapsed',author:{uniqueId:'creator'},video:{},stats:{}}],hasMore:false}}})));
 await tool.locator('.close-tool').click();await tool.getByText('已捕获视频 2/2',{exact:false}).waitFor();assert.equal(await tool.locator('.tool-controls').isVisible(),true);assert.equal(await tool.locator('.tk-creator-list article').count(),2);
 assert.equal(await page.evaluate(()=>fixtureMessages.filter(message=>message.type==='CREATOR_STATE').length),1);assert.equal(await page.evaluate(()=>fixtureMessages.filter(message=>message.type==='CREATOR_CANCEL').length),0);
 report.checks.push('real page-entry + page-policy + creator module: close collapses the original host, original toggle reopens it, captured data continues without remount or download');
 assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);await fs.writeFile('reports/native-page-entry-controls-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
