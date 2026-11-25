import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4398',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realAI:false,realStore:false,checks:[]};
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Y2sAAAAASUVORK5CYII=';
const file=(name,byte)=>({name,mimeType:'image/png',buffer:Buffer.concat([Buffer.from(png,'base64'),Buffer.from([byte])])});
const platform=`export const isExtension=false;
  export const download=async()=>{};
  export const loadSaved=async()=>({settings:{preset:'openai',type:'openai',baseUrl:'https://own.example/v1',imageModel:'fixture-model'},apiKey:'fixture-key'});
  export const context=async()=>({connected:false,canReadProducts:false,epoch:0});
  export const saveLocal=async()=>{};export const allowProvider=async()=>{};export const providerScope=settings=>JSON.stringify([settings.type,settings.baseUrl]);
  export const callAI=async(kind,settings,input)=>{self.providerCalls.push({kind,input});return {images:[{url:'data:image/png;base64,${png}'}]};};`;
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
    const Original=FileReader;self.providerCalls=[];self.delayedImageReads=[];
    self.FileReader=class {readAsDataURL(file){self.delayedImageReads.push({reader:this,file});}};
    self.finishImageReads=async()=>Promise.all(self.delayedImageReads.splice(0).map(({reader,file})=>new Promise((resolve,reject)=>{
      const original=new Original();original.onload=()=>{reader.result=original.result;reader.onload?.({target:reader});resolve();};
      original.onerror=()=>{reader.onerror?.({target:reader});reject(original.error);};original.readAsDataURL(file);
    })));
  });
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    const filename=url.pathname.slice(1);
    if(filename==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});
    return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/app.html?view=studio');
  try{await page.locator('[data-studio-type="product-set"]').click();}catch(error){throw new Error((await page.locator('body').innerText())+'\n'+errors.join('\n'),{cause:error});}
  await page.locator('[data-image-studio-form] [name="sourceImages"]').setInputFiles([file('first.png',1),file('second.png',2)]);
  await page.waitForFunction(()=>self.delayedImageReads.length===2);
  await page.locator('[data-studio-type="retouch"]').click();
  const own=page.locator('[data-image-studio-form]'),submit=own.locator('[type="submit"]');
  assert.equal(await submit.isDisabled(),true,'new-form reads must block old-mode submission after changing modes');
  assert.equal(await own.locator('[name="description"]').isEnabled(),true,'reading references only blocks submission');
  await own.dispatchEvent('submit');
  assert.equal(await page.evaluate(()=>self.providerCalls.length),0,'programmatic submission must also reject an in-flight read');
  await page.evaluate(()=>self.finishImageReads());
  await page.waitForFunction(()=>document.querySelectorAll('[data-image-studio-form] .studio-references img').length===2);
  assert.equal(await submit.isDisabled(),false);
  await submit.click();assert.equal(await page.evaluate(()=>self.providerCalls.length),0,'retouch cannot submit two retained references');
  assert.equal(await own.locator('.studio-references img').count(),2,'mode changes never truncate already accepted uploads');
  await own.locator('[data-studio-remove="0"]').click();
  await own.locator('[type="submit"]').click();
  await page.waitForFunction(()=>self.providerCalls.length===1);
  assert.equal(await page.evaluate(()=>self.providerCalls[0].input.images.length),1);
  report.checks.push('new pending form to own-provider mode: pending blocks UI/handler; accepted uploads survive a smaller mode maximum; current validation prevents old-reference submit');
  await page.locator('[data-studio-type="six-grid"]').click();
  await own.locator('[name="sourceImages"]').setInputFiles(file('third.png',3));
  await page.waitForFunction(()=>self.delayedImageReads.length===1);
  await page.locator('[data-studio-type="a-plus"]').click();
  await page.evaluate(()=>self.finishImageReads());
  await page.waitForFunction(()=>document.querySelectorAll('[data-image-studio-form] .studio-references img').length===2);
  assert.equal(await page.locator('[data-image-studio-form] [type="submit"]').isDisabled(),false,'own-provider form is ready after local reads complete');
  assert.equal(await page.evaluate(()=>self.providerCalls.length),1);
  report.checks.push('cross-mode upload retains canonical images and never sends paid requests automatically');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await fs.writeFile('reports/image-studio-upload-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
