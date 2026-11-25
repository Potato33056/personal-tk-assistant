import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4410';
const fixture=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><main style="padding:24px">
<div id="progress"></div><section class="surface"><label>活动配置<input id="configuration" value="20"></label><button id="background">背景列表操作</button></section>
</main><script type="module">
import {mountPromotionProgress} from '/promotion-progress.js';
self.stops=0;self.resets=0;self.backgroundClicks=0;self.currentScope=true;self.value={isRunning:false,total:0,current:0,success:0,failed:0,currentActivityName:''};
self.controller=mountPromotionProgress(document.querySelector('#progress'),{state:self.value,isCurrent:()=>self.currentScope,onStop:()=>self.stops++,onReset:()=>{self.resets++;self.value={isRunning:false,total:0,current:0,success:0,failed:0};self.controller.update(self.value);}});
self.update=value=>{self.value=value;self.controller.update(value);};document.querySelector('#background').onclick=()=>self.backgroundClicks++;self.ready=true;
</script>`;
const report={realNetworkRequests:0,realStore:false,realAI:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});
    if(['/promotion-progress.js','/app.css'].includes(url.pathname))return route.fulfill({path:path.resolve('src',url.pathname.slice(1))});
    return route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready);
  assert.equal(await page.locator('#progress').isHidden(),true);
  await page.evaluate(()=>self.update({isRunning:true,total:7,current:2,success:1,failed:1,currentActivityName:'极光秒杀-实际活动'}));
  assert.equal(await page.locator('[data-promotion-progress-percent]').textContent(),'29%');
  assert.equal(await page.getByRole('button',{name:'停止',exact:true}).count(),1);assert.equal(await page.getByRole('button',{name:'重置',exact:true}).count(),0);
  await page.locator('#configuration').fill('25.5');await page.locator('#background').click();
  assert.equal(await page.locator('#configuration').inputValue(),'25.5');assert.equal(await page.evaluate(()=>self.backgroundClicks),1);
  assert.equal(await page.locator('dialog,[role="dialog"],[aria-modal="true"]').count(),0);
  assert.equal(await page.getByText('当前: 极光秒杀-实际活动',{exact:true}).count(),1);
  await page.getByRole('button',{name:'停止',exact:true}).click();assert.equal(await page.evaluate(()=>self.stops),1);
  report.checks.push('inline running source counters and percentage, exact Stop callback, and background configuration/list remain operable without a modal');
  await page.evaluate(()=>self.update({isRunning:false,total:7,current:2,success:1,failed:1,currentActivityName:'do not show after finish'}));
  assert.equal(await page.getByText('创建完成',{exact:true}).count(),1);
  assert.equal(await page.locator('.promotion-progress-current').count(),0);
  assert.equal(await page.getByRole('button',{name:'停止',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'重置',exact:true}).count(),1);
  assert.equal(await page.getByRole('button',{name:/关闭|收起|展开/}).count(),0);
  await page.screenshot({path:'reports/promotion-progress-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'reports/promotion-progress-mobile.png'});
  await page.getByRole('button',{name:'重置',exact:true}).click();
  assert.equal(await page.evaluate(()=>self.resets),1);assert.equal(await page.locator('#progress').isHidden(),true);
  report.checks.push('done state hides current activity, provides only original Reset, and Reset hides zero-current status without confirmation');
  await page.evaluate(()=>{self.currentScope=false;self.update({isRunning:true,total:1,current:0});});
  assert.equal(await page.locator('#progress').isHidden(),true);
  await page.evaluate(()=>{self.currentScope=true;self.update({isRunning:true,total:1,current:0});self.controller.destroy();self.controller.update({isRunning:true,total:1,current:1});});
  assert.equal(await page.locator('#progress').isHidden(),true);assert.equal(await page.locator('[data-promotion-progress]').count(),0);
  assert.equal(await page.evaluate(()=>self.stops),1);assert.equal(await page.evaluate(()=>self.resets),1);
  report.checks.push('retired scope and destroy remove the status bar; no floating/drag/collapse controls or new merchant actions');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await fs.writeFile('reports/promotion-progress-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
