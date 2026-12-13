import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='https://affiliate-us.tiktok.com';
const fixture=`<!doctype html><meta charset="utf-8"><main></main><span class="core-tooltip pulse-tr">商家引导</span><span class="core-tooltip pulse-left">另一处引导</span><span class="core-tooltip ordinary">普通提示</span><script type="module">
import {mountAffiliateWorkspace,resolveAffiliateWorkspaceIdentity} from '/affiliate-workspace.js';
self.valid=true;self.readSelf=null;self.calls=0;self.consumed=[];
self.mount=()=>{self.controller?.destroy();self.valid=true;self.controller=mountAffiliateWorkspace(document.querySelector('main'),{isCurrent:()=>self.valid,
 readIdentity:async()=>{self.calls++;return self.readSelf?self.readSelf():resolveAffiliateWorkspaceIdentity(location.href,null,true);},onAutoOpenConsumed:url=>self.consumed.push(url)});};
self.mount();self.ready=true;
</script>`;
const report={realNetworkRequests:0,privateServerRequests:0,realStore:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});await context.route('**/*',route=>{const url=new URL(route.request().url());
    if(url.origin!==origin){report.realNetworkRequests++;if(/jiguang|jufeng|affiliate-crm/.test(url.href))report.privateServerRequests++;return route.abort();}
    if(['/affiliate-workspace.js','/native-dialog-style.js'].includes(url.pathname))return route.fulfill({path:path.resolve('src',url.pathname.slice(1))});return route.fulfill({contentType:'text/html',body:fixture});});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/platform/homepage');await page.waitForFunction(()=>self.ready);
  const guideBubbles=()=>page.locator('.core-tooltip').evaluateAll(nodes=>nodes.map(node=>{const style=getComputedStyle(node);return [style.visibility,style.pointerEvents];}));
  const allVisible=[['visible','auto'],['visible','auto'],['visible','auto']];
  assert.deepEqual(await guideBubbles(),allVisible);
  assert.equal(await page.locator('dialog').isVisible(),false);assert.equal(await page.locator('[data-affiliate-open]').textContent(),'✦星轨 | 达人邀约');
  await page.locator('[data-affiliate-open]').click();await page.getByRole('heading',{name:'还没有读到当前 Affiliate 店铺信息',exact:true}).waitFor();
  assert.deepEqual(await guideBubbles(),[['hidden','none'],['hidden','none'],['visible','auto']]);
  assert.equal(await page.locator('dialog').evaluate(node=>Math.round(node.getBoundingClientRect().width)),1296);assert.equal(await page.locator('dialog iframe,dialog table,dialog form').count(),0);assert.match(await page.locator('[data-affiliate-dependency]').textContent(),/未加载远程达人、邀约或消息数据/);
  await page.evaluate(()=>localStorage.setItem('ecom_seller_base_account_info',JSON.stringify({value:{data:{shop:{shop_id:'9007199254740993123',region:'US'}}}})));
  await page.waitForFunction(()=>self.controller.state.identity?.sellerKey==='9007199254740993123US');assert.equal(await page.locator('[data-affiliate-region]').textContent(),'US');assert.equal(await page.locator('dialog [role="alert"]').count(),0);
  await page.locator('[data-affiliate-collapse]').click();assert.equal(await page.locator('dialog').isVisible(),false);assert.equal(await page.locator('[data-affiliate-open]').getAttribute('aria-expanded'),'false');assert.equal(await page.evaluate(()=>document.documentElement.style.overflow),'');
  assert.deepEqual(await guideBubbles(),allVisible);report.checks.push('native guide bubbles hide while the drawer is open and resume on close; ordinary tooltips stay visible');
  report.checks.push('default closed draggable entry, exact 90-percent right drawer, missing-native-identity Alert and source one-second account readiness refresh');

  const before=await page.locator('[data-affiliate-open]').boundingBox();await page.mouse.move(before.x+20,before.y+20);await page.mouse.down();await page.mouse.move(before.x+100,before.y+60);await page.mouse.up();assert.equal(await page.locator('dialog').isVisible(),false);const after=await page.locator('[data-affiliate-open]').boundingBox();assert.ok(after.x>before.x+70);assert.ok(after.y>before.y+30);
  await page.locator('[data-affiliate-open]').click();await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').isVisible(),false);
  await page.locator('[data-affiliate-open]').click();await page.mouse.click(10,100);assert.equal(await page.locator('dialog').isVisible(),false);report.checks.push('source drag-versus-click threshold, minimize/collapse, Escape/backdrop close and native page overflow restoration');

  await page.goto(origin+'/platform/homepage?shop_id=9007199254740993789&shop_region=TH&jufeng_auto_open=1&keep=value');await page.waitForFunction(()=>self.ready&&self.controller.state.open&&self.controller.state.identity);
  assert.equal(await page.locator('dialog').isVisible(),true);const actual=new URL(page.url());assert.equal(actual.searchParams.has('jufeng_auto_open'),false);assert.equal(actual.searchParams.get('keep'),'value');assert.equal(await page.locator('[data-affiliate-region]').textContent(),'TH');assert.equal(await page.evaluate(()=>self.consumed.length),1);assert.equal(await page.locator('iframe').count(),0);
  report.checks.push('original auto-open URL flag is consumed once while preserving shop and other query fields, without loading the private CRM iframe');
  await page.addStyleTag({path:path.resolve('src/ui-theme.css')});
  const reads=await page.evaluate(()=>self.calls);
  for(const width of [1440,1366,1024,768,390,320]){
    await page.setViewportSize({width,height:width>768?900:568});
    for(const theme of ['light','dark'])for(const density of ['standard','compact']){
      const metrics=await page.locator('dialog').evaluate((node,{theme,density})=>{
        Object.assign(document.documentElement.dataset,{xgTheme:theme,xgDensity:density});
        const box=node.getBoundingClientRect(),body=node.querySelector('[data-affiliate-body]');
        const close=node.querySelector('[data-affiliate-collapse]').getBoundingClientRect();
        return [getComputedStyle(node).backgroundColor,Math.round(box.width),Math.round(box.right),
          node.scrollWidth<=node.clientWidth+1,body.scrollWidth<=body.clientWidth+1,close.right<=innerWidth,
          close.height>=(innerWidth<=540?44:32),self.calls];
      },{theme,density});
      assert.deepEqual(metrics,[theme==='dark'?'rgb(23, 36, 58)':'rgb(255, 255, 255)',Math.round(width*.9),width,true,true,true,true,reads],theme+' '+density+' '+width);
    }
  }
  report.checks.push('drawer and collapse action fit 24 theme, density and width combinations without fetching the account again');

  const late=await page.evaluate(async()=>{let release;self.readSelf=()=>new Promise(resolve=>release=resolve);const pending=self.controller.refresh();self.valid=false;self.controller.destroy();release({shopId:'old',shopRegion:'US',sellerKey:'oldUS'});await pending;return {children:document.querySelector('main').children.length,overflow:document.documentElement.style.overflow};});assert.deepEqual(late,{children:0,overflow:''});
  assert.deepEqual(await guideBubbles(),allVisible);
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);assert.equal(report.privateServerRequests,0);report.checks.push('late retired-document identity cannot repopulate the shell, and destroying an open shell releases the scroll lock');
  await fs.writeFile('reports/affiliate-workspace-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
