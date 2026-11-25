import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4401';
const studio=JSON.parse(await fs.readFile('src/original-ui.json','utf8')).pages.studio;
const pixels=['iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='];
const fixture=`<!doctype html><meta charset="utf-8"><style>body{margin:20px;font:14px sans-serif}label{display:block;margin:8px}img{width:48px;height:48px}textarea{width:280px}.actions{display:flex;flex-wrap:wrap}</style><main></main><script type="module">
import {createImageStudioDraft,renderImageStudioForm,mountImageStudioForm} from '/image-studio-form.js';
import {buildSourceStudioSetRequests} from '/studio-set-workflows.js';
const page=${JSON.stringify(studio)},pixels=${JSON.stringify(pixels)};self.calls=[];self.submits=0;self.supportsCount=false;
self.mount=(mode,supportsCount=false)=>{self.controller?.dispose();self.supportsCount=supportsCount;self.calls=[];self.submits=0;
self.draft=createImageStudioDraft(page,mode,{modelCode:'own-image-model',region:'TH'});
self.draft.images=pixels.slice(0,mode==='batch-set'?2:1).map((pixel,index)=>({url:'data:image/png;base64,'+pixel,label:'真实参考 '+index,productName:'',productDescription:index===0?'甲款真实信息':'乙款真实信息'}));
const host=document.querySelector('main');host.innerHTML=renderImageStudioForm(page,self.draft,{canSubmit:true});
self.controller=mountImageStudioForm(host,{page,draft:self.draft,canSubmit:true,onSubmit:async draft=>{self.submits++;self.calls.push(...buildSourceStudioSetRequests(page,draft,{supportsCount:self.supportsCount}));}});
};self.mount('product-set');self.ready=true;
</script>`;
const report={realNetworkRequests:0,realAI:false,realStore:false,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),files=new Set(await fs.readdir('src'));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready);
  await page.locator('[name="count"][value="7"]').check();await page.locator('[name="country"]').selectOption('TH');
  assert.equal(await page.locator('[name="language"]').inputValue(),'th');
  await page.locator('[name="aspectRatio"]').fill('3:4');await page.locator('[name="productCategory"]').fill('耳机');await page.locator('[name="description"]').fill('真实橙色耳机，保留商品原有结构');
  await page.locator('[data-image-studio-form] [type="submit"]').click();await page.waitForFunction(()=>self.calls.length===7);
  const product=await page.evaluate(()=>self.calls);
  assert.ok(product.every(request=>request.input.count===1&&request.input.size==='768x1024'&&request.input.images.length===1));
  assert.ok(product.every(request=>request.input.prompt.includes('泰语')&&request.input.prompt.includes('真实橙色耳机')));
  assert.equal(await page.locator('[name="count"]').count(),3);assert.equal(await page.locator('[name="count"][value="7"]').isChecked(),true);
  assert.equal(await page.locator('dialog').count(),0,'no invented planning confirmation or fake author quote');
  report.checks.push('source product-set 3/5/7 radio remains 7; real form fields map to seven count-one own-provider inputs');

  await page.evaluate(()=>self.mount('a-plus',true));
  assert.equal(await page.locator('[name="language"]').count(),0);
  await page.locator('[name="country"]').selectOption('DE');await page.locator('[name="creative:detailStyle"]').selectOption('editorial');await page.locator('[name="count"][value="3"]').check();
  await page.locator('[data-image-studio-form] [type="submit"]').click();await page.waitForFunction(()=>self.calls.length===1);
  const aplus=await page.evaluate(()=>self.calls[0]);assert.equal(aplus.input.count,3);assert.match(aplus.input.prompt,/生活编辑/);assert.match(aplus.input.prompt,/图片尽量无字/);assert.match(aplus.input.prompt,/德国/);assert.doesNotMatch(aplus.input.prompt,/图片语言：/);
  report.checks.push('A+ source country/style without hidden language field maps to count-three independent detail images');

  await page.evaluate(()=>self.mount('multi-angle',false));
  assert.equal(await page.locator('[name="country"],[name="language"]').count(),0);
  await page.locator('[name="creative:angleStyle"][value="on-model"]').check();await page.locator('[name="count"][value="9"]').check();await page.locator('[name="aspectRatio"]').fill('16:9');
  await page.locator('[data-image-studio-form] [type="submit"]').click();await page.waitForFunction(()=>self.calls.length===9);
  assert.ok((await page.evaluate(()=>self.calls)).every(request=>request.input.count===1&&request.input.size==='1024x576'&&request.input.prompt.includes('人物穿戴')));
  assert.equal(await page.locator('[name="count"]').count(),4);assert.equal(await page.locator('[name="count"][value="9"]').isChecked(),true);
  report.checks.push('multi-angle source on-model and 3/5/7/9 choices survive a count-one protocol without exposing hidden market controls');

  await page.evaluate(()=>self.mount('batch-set',false));
  assert.equal(await page.locator('[name^="productDescription:"]').count(),0);
  await page.locator('[data-image-studio-form] [type="submit"]').click();await page.getByText('请填写每款商品的名称，便于区分结果',{exact:true}).last().waitFor();assert.equal(await page.evaluate(()=>self.submits),0);
  await page.locator('[name="productName:0"]').fill('商品甲');await page.locator('[name="productName:1"]').fill('商品乙');
  await page.locator('[name="count"][value="5"]').check();await page.locator('[name="description"]').fill('所有款统一米色背景');
  await page.locator('[data-image-studio-form] [type="submit"]').click();await page.waitForFunction(()=>self.calls.length===10);
  const batch=await page.evaluate(()=>self.calls);assert.deepEqual(batch.map(request=>request.product.name),[...Array(5).fill('商品甲'),...Array(5).fill('商品乙')]);
  assert.ok(batch.slice(0,5).every(request=>request.input.images.length===1&&request.input.images[0]===product[0].input.images[0]&&!request.input.prompt.includes('商品乙')&&!request.input.prompt.includes('乙款真实信息')));
  assert.ok(batch.slice(5).every(request=>request.input.images.length===1&&request.input.images[0]!==product[0].input.images[0]&&!request.input.prompt.includes('商品甲')&&!request.input.prompt.includes('甲款真实信息')));
  assert.ok(batch.every(request=>request.input.prompt.includes('所有款统一米色背景')));
  report.checks.push('batch source names validate before submit; two products times five outputs preserve independent refs/name/actual description without adding description inputs');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await page.screenshot({path:'reports/studio-set-workflows-desktop.png'});
  await fs.writeFile('reports/studio-set-workflows-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
