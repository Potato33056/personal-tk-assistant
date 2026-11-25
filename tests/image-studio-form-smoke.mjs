import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4396',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realAI:false,realStore:false,checks:[]};
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Y2sAAAAASUVORK5CYII=';
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><div id="fixture"></div><script type="module">
      import * as studio from '/image-studio-form.js';
      const page=(await (await fetch('/original-ui.json')).json()).pages.studio;
      const root=document.querySelector('#fixture');self.submitted=[];self.previews=[];self.changes=0;
      self.showMode=(mode,extra={})=>{self.controller?.dispose();self.draft=studio.createImageStudioDraft(page,mode,{modelCode:'own-model',region:'TH'});
        const options={canSubmit:true,canPickImages:true,...extra};root.innerHTML=studio.renderImageStudioForm(page,self.draft,options);
        self.controller=studio.mountImageStudioForm(root,{page,draft:self.draft,...options,onChange:()=>self.changes++,onSubmit:async draft=>self.submitted.push(draft),
          onPreview:(images,index)=>self.previews.push([images.length,index]),onPickImages:async()=>[1,2].map(index=>({url:'data:image/png;base64,${png}#'+index,label:'参考 '+index}))});};
      self.showMode('a-plus');</script></html>`});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);const form=page.locator('[data-image-studio-form]');await form.waitFor();
  assert.equal(await form.locator('[name="creative:detailStyle"]').inputValue(),'clean');
  assert.equal(await form.locator('[name="language"]').count(),0);
  await form.locator('[name="creative:detailStyle"]').selectOption('technical');
  assert.equal(await page.evaluate(()=>self.draft.creativeOptions.detailStyle),'technical');
  await page.evaluate(()=>self.showMode('multi-angle'));
  await form.getByRole('radio',{name:'人物穿戴',exact:true}).check();
  assert.equal(await page.evaluate(()=>self.draft.creativeOptions.angleStyle),'on-model');
  assert.equal(await form.locator('[name="country"]').count(),0);
  report.checks.push('A+ visual choices and hidden language; multi-angle product/on-model choices');
  await page.evaluate(()=>self.showMode('batch-set'));
  await form.getByRole('button',{name:'选择商品图片',exact:true}).click();
  await form.locator('[name="productName:1"]').waitFor();
  await form.getByRole('button',{name:'生成批量商品套图',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'请填写每款商品的名称'}).waitFor();
  await form.locator('[name="productName:0"]').fill('水杯');await form.locator('[name="productName:1"]').fill('耳机');
  await form.locator('[name="country"]').selectOption('JP');assert.equal(await form.locator('[name="language"]').inputValue(),'ja');
  await form.locator('[name="description"]').fill('统一浅色背景');
  await form.getByRole('button',{name:'生成批量商品套图',exact:true}).click();
  await page.waitForFunction(()=>self.submitted.length===1);
  assert.deepEqual(await page.evaluate(()=>self.submitted[0].images.map(image=>image.productName)),['水杯','耳机']);
  assert.equal(await form.locator('[data-studio-form-error]').textContent(),'');
  await form.getByRole('button',{name:'预览 参考 1',exact:true}).click();assert.deepEqual(await page.evaluate(()=>self.previews.at(-1)),[2,0]);
  await form.getByRole('button',{name:'移除 参考 1',exact:true}).click();assert.equal(await form.locator('[name="productName:1"]').count(),0);
  assert.equal(await form.locator('[name="productName:0"]').inputValue(),'耳机');
  report.checks.push('batch product picker, independent required names, country/language, local submit callback, preview and remove');
  await form.locator('[name="sourceImages"]').setInputFiles({name:'product.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await form.getByRole('button',{name:'移除 product.png',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.draft.images.length),2);
  await form.locator('[name="sourceImages"]').setInputFiles({name:'unsupported.gif',mimeType:'image/gif',buffer:Buffer.from('GIF89a')});
  await page.getByRole('alert').filter({hasText:'格式不支持'}).waitFor();
  assert.equal(await page.evaluate(()=>self.draft.images.length),2);
  report.checks.push('local image append preserves prior rows and upload errors survive repaint');
  await page.evaluate(()=>self.showMode('product-set',{canSubmit:false,pendingMessage:'套图规划协议待接入，尚未提交生成。'}));
  assert.equal(await form.getByRole('button',{name:'生成商品套图',exact:true}).isDisabled(),true);
  await form.getByText('套图规划协议待接入，尚未提交生成。',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.submitted.length),1);
  await page.evaluate(()=>{
    self.uploadStatus=[];self.uploadScopeCurrent=true;
    self.showMode('product-set',{readFile:()=>new Promise(resolve=>self.finishDisposedRead=resolve),isCurrent:()=>self.uploadScopeCurrent,
      onUploadStatus:(...status)=>self.uploadStatus.push(status)});
  });
  await form.locator('[name="sourceImages"]').setInputFiles({name:'scope.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(()=>self.uploadStatus.length===1);
  assert.equal(await form.locator('[name="description"]').isEnabled(),true);
  assert.equal(await form.locator('[type="submit"]').isDisabled(),true);
  await page.evaluate(()=>{self.uploadScopeCurrent=false;self.controller.dispose();self.finishDisposedRead('data:image/png;base64,AA==');});
  await page.waitForFunction(()=>self.uploadStatus.length===2);
  assert.deepEqual(await page.evaluate(()=>self.uploadStatus.map(([,phase,kind,count])=>[phase,kind,count])),[['start','images',1],['end','images',1]]);
  assert.equal(await page.evaluate(()=>self.uploadStatus[0][0]===self.uploadStatus[1][0]),true);
  assert.equal(await page.evaluate(()=>self.draft.images.length),0);
  report.checks.push('scoped upload start/end tokens balance after disposal; late results do not mutate an invalid scope');
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  report.checks.push('pending planning does not call a provider; form fits 390px');
  await fs.writeFile('reports/image-studio-form-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
