import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const reports=path.resolve('reports'),fixture=path.join(reports,'page-entry-responsive-extension'),profile=path.join(reports,'page-entry-responsive-profile-'+Date.now());
await fs.mkdir(fixture,{recursive:true});
await Promise.all([
 fs.copyFile('src/page-entry.js',path.join(fixture,'page-entry.js')),
 fs.writeFile(path.join(fixture,'manifest.json'),JSON.stringify({manifest_version:3,name:'Isolated page entry responsive fixture',version:'1.0',background:{service_worker:'worker.js'},host_permissions:['https://seller.test/*'],content_scripts:[{matches:['https://seller.test/*'],js:['policy.js','page-entry.js']}],web_accessible_resources:[{resources:['app.html'],matches:['https://seller.test/*']}]})),
 fs.writeFile(path.join(fixture,'worker.js'),'chrome.runtime.onMessage.addListener((message,sender,respond)=>{if(message.type==="GET_PAGE_TOOLS")respond({flags:{},epoch:0});});'),
 fs.writeFile(path.join(fixture,'policy.js'),'globalThis.TKPagePolicy={resolve:()=>({supported:true,canOpenMain:true,mainEntry:true,contextKey:"fixture",tools:[]})};'),
 fs.writeFile(path.join(fixture,'app.html'),'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#edf2f8;color:#172e52;font:14px system-ui}main{padding:24px;min-height:2000px}</style><main>Isolated extension iframe fixture, no merchant data.</main>')
]);
let context;const report={realNetworkRequests:0,realStore:false,realAI:false,checks:[]};
try{
 context=await chromium.launchPersistentContext(profile,{executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+fixture,'--load-extension='+fixture,'--enable-unsafe-extension-debugging'],viewport:{width:1440,height:900}});
 let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
 if(!worker){const cdp=await context.newCDPSession(context.pages()[0]);await cdp.send('Extensions.loadUnpacked',{path:fixture});worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');}
 await context.route('https://**/*',route=>{if(route.request().url()==='https://seller.test/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html{overflow:auto}body{margin:0}main{height:2400px}</style><main>Offline host page.</main>'});report.realNetworkRequests++;return route.abort();});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto('https://seller.test/fixture');
 const host=page.locator('#tk-personal-page-root'),entry=host.locator('[data-open-main]');await entry.click();await host.locator('iframe').waitFor();
 const frameUrl=await host.locator('iframe').getAttribute('src');
 let previousWidth=0;
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:540,height:720},{width:600,height:800},{width:680,height:800},{width:681,height:800},{width:719,height:360},{width:720,height:900},{width:755,height:900},{width:756,height:900},{width:768,height:1024},{width:844,height:390},{width:1024,height:768},{width:1440,height:900},{width:1920,height:1080},{width:2560,height:1305}]){
  await page.setViewportSize(viewport);
  const geometry=await host.locator('.drawer').evaluate(drawer=>{const box=drawer.getBoundingClientRect(),close=drawer.querySelector('.close').getBoundingClientRect(),frame=drawer.querySelector('iframe').getBoundingClientRect();return {x:box.x,right:box.right,width:box.width,height:box.height,frameWidth:frame.width,close:{x:close.x,y:close.y,right:close.right,bottom:close.bottom,width:close.width,height:close.height},pageWidth:document.documentElement.scrollWidth,overflow:document.documentElement.style.overflow};});
  const expected=Math.max(viewport.width*.9,Math.min(680,viewport.width));
  assert.ok(geometry.width>=previousWidth,'increasing the viewport must never shrink the panel');previousWidth=geometry.width;
  assert.ok(Math.abs(geometry.width-expected)<1,JSON.stringify({viewport,geometry}));assert.ok(Math.abs(geometry.right-viewport.width)<1);assert.equal(geometry.height,viewport.height);assert.equal(geometry.frameWidth,geometry.width);
  assert.equal(geometry.close.width,44);assert.equal(geometry.close.height,44);assert.ok(geometry.close.x>=geometry.x&&geometry.close.y>=0&&geometry.close.right<=viewport.width&&geometry.close.bottom<=viewport.height);
  assert.equal(geometry.pageWidth,viewport.width);assert.equal(geometry.overflow,'hidden');assert.equal(await host.locator('iframe').getAttribute('src'),frameUrl);
  report.checks.push({viewport,overlayWidth:geometry.width,touchClose:44});
 }
 await host.locator('.close').click();assert.equal(await host.locator('iframe').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.style.overflow),'');
 await entry.click();await host.locator('iframe').waitFor();
 const panelId=new URL(await host.locator('iframe').getAttribute('src')).searchParams.get('panel');
 const send=message=>worker.evaluate(async message=>{const tab=(await chrome.tabs.query({})).find(tab=>tab.url==='https://seller.test/fixture');await chrome.tabs.sendMessage(tab.id,message);},message);
 await send({type:'PANEL_STATE',panelId,busy:true});page.once('dialog',dialog=>dialog.dismiss());await host.locator('.close').click();assert.equal(await host.locator('iframe').count(),1);
 page.once('dialog',dialog=>dialog.accept());await host.locator('.close').click();assert.equal(await host.locator('iframe').count(),0);
 await entry.click();await host.locator('iframe').waitFor();await page.mouse.click(4,200);assert.equal(await host.locator('iframe').count(),0);
 assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);report.checks.push('actual MV3 iframe survives resize; close restores host overflow; busy cancellation and confirmation preserve their original outcomes; desktop backdrop closes');
 await fs.writeFile(path.join(reports,'page-entry-responsive-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context?.close();}
