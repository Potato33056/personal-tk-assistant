import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='https://product-replacement.fixture.invalid',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realStore:false,realUpload:false,realProductWrites:false,checks:[]};
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Y2sAAAAASUVORK5CYII=';
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><div id="fixture"></div><script type="module">
      import {mountProductImageReplacementDialog} from '/product-image-replacement.js';
      import {createProductImageUploader,prepareProductReplacementImage} from '/product-image-replacement-upload.js';
      import {createProductImageReplacementAdapter,createProductImageReplacementRunner} from '/product-image-replacement-adapter.js';
      const id='9007199254740993001',sellerId='9007199254740993999',scope={sellerId,region:'TH'},root=document.querySelector('#fixture');
      const product={product_id:id,product_name:'测试商品',images:[{uri:'main0',url_list:[location.origin+'/main0.png'],width:800,height:800},{uri:'main1',url_list:[location.origin+'/main1.png'],width:800,height:800}],description:'<p>原描述</p>',sale_regions:['TH'],skus:[{id:'101',base_price:{region:'TH',currency:'THB',sale_price:'20'},quantities:[{available_quantity:3}]}]};
      const schema={schema_context:{product_id:id,product_type_list:['ProductType_Normal']},components:[{id:'title_comp',value:JSON.stringify(product.product_name),control:{is_disabled:true}}]};
      self.records=[];self.requested=[];self.uploaded=[];self.submitted=[];self.previews=[];self.chosen=[];self.closedCount=0;self.valid=true;self.lastBody=null;
      self.makeImage=(width,height,type='image/png')=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').fillRect(0,0,width,height);return canvas.toDataURL(type);};
      const output=self.makeImage(600,600),readImage=async candidate=>{const match=candidate.url.match(/^data:([^;,]+);base64,(.*)$/);return {mimeType:match[1],base64:match[2]};};
      self.prepare=(width,height,type)=>prepareProductReplacementImage({base64:self.makeImage(width,height,type).split(',')[1],mimeType:type});
      const assertScope=async expected=>{if(!self.valid||expected.sellerId!==sellerId||expected.region!=='TH')throw new Error('店铺已切换');};
      const requestMerchant=async(operation,query,body)=>{self.requested.push({operation,query,body});let payload;
        if(operation==='productDetail')payload={code:0,data:{product:self.lastBody?{...product,images:self.lastBody.images}:product}};
        if(operation==='productEditSchema')payload={code:0,data:schema};
        if(operation==='updateProductImages'){self.lastBody=body;payload={code:0,data:{product_id:id,is_in_audit:false,sale_platform_statuses:[{code:0}]}};}
        if(operation==='imageUploadToken')payload={code:0,data:{access_key_id:'fixture-access',secret_access_key:'fixture-secret',session_token:'fixture-session',service_id:'fixture-service',region:'ap',web_upload_domain:{normal:'imagex.fixture.invalid'},expired_time:'2099-01-01T00:00:00Z'}};
        if(operation==='imageGet')payload={code:0,data:{image:{uri:'uploaded-uri',url_list:[location.origin+'/uploaded.png'],width:600,height:600}}};return {ok:true,payload};};
      const uploader=createProductImageUploader({requestMerchant,assertScope,readImage,fetch:async(url,options)=>{self.uploaded.push({url,method:options.method});let payload;
        if(url.includes('Action=Apply'))payload={Result:{UploadAddress:{StoreInfos:[{StoreUri:'actual-store',Auth:'actual-auth'}],UploadHosts:['tos.fixture.invalid'],SessionKey:'actual-session'}}};
        else if(url.includes('Action=Commit'))payload={Result:{Results:[{Uri:'uploaded-uri',UriStatus:2000}]}};else payload={code:2000};return {ok:true,status:200,text:async()=>JSON.stringify(payload)};}});
      const adapter=createProductImageReplacementAdapter({requestMerchant,assertScope});const runner=createProductImageReplacementRunner({assertScope,upload:uploader.upload,update:adapter.update,saveRecords:async records=>self.records.push(...records)});
      const a={key:'a',groupId:'own-job',sourceId:'source0',resultIndex:0,resultUrl:output,productId:id,...scope,placement:{kind:'main',index:1,imageId:'main1'}},b={...a,key:'b',sourceId:'source1',resultIndex:1,placement:null,sourceImage:{url:location.origin+'/unknown.png'}};
      self.show=(kind='bound',options={})=>{self.controller?.dispose();self.lastBody=null;self.valid=true;self.controller=mountProductImageReplacementDialog(root,{candidates:kind==='unbound'?[{...a,productId:undefined,sellerId:undefined,region:undefined,placement:null}]:[a,b],readSnapshot:adapter.readSnapshot,readDetail:adapter.readDetail,assertScope,
        onPickProduct:async()=>({productId:id,productName:'测试商品',...scope}),onProductChosen:(refs,product)=>self.chosen.push({refs,product}),onPreview:(...args)=>self.previews.push(args),
        onSubmit:jobs=>{self.submitted.push(jobs);runner.enqueue(jobs);self.task=runner.whenIdle();},onClose:()=>self.closedCount++,onError:error=>self.error=error.message,...options});};self.show();
      </script></html>`});
    if(url.pathname.endsWith('.png'))return route.fulfill({contentType:'image/png',body:Buffer.from(png,'base64')});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin);
  const dialog=page.locator('[data-product-image-replacement]');await dialog.locator('[data-replacement-target="a"]:enabled').waitFor();
  assert.equal(await dialog.locator('[data-replacement-target="a"]').inputValue(),'main:replace:1');assert.equal(await dialog.locator('[data-replacement-target="b"]').inputValue(),'');
  await dialog.locator('[data-replacement-preview="current"][data-result-key="a"]').click();assert.ok((await page.evaluate(()=>self.previews[0][0])).endsWith('/main1.png'));
  const target=dialog.locator('[data-replacement-target="b"]');await target.focus();
  await page.keyboard.press('ArrowDown');assert.equal(await target.inputValue(),'main:replace:0');
  assert.equal(await target.evaluate(input=>input===document.activeElement),true);
  await page.keyboard.press('ArrowDown');assert.equal(await target.inputValue(),'main:replace:1');
  assert.equal(await dialog.locator('[data-replacement-target="a"]').inputValue(),'');
  await dialog.getByRole('button',{name:'确认替换 (1)',exact:true}).click();await page.waitForFunction(()=>self.closedCount===1);await page.evaluate(()=>self.task);
  assert.equal(await page.evaluate(()=>self.submitted[0][0].items[0].sourceId),'source1');assert.equal(await page.evaluate(()=>self.lastBody.images[1].uri),'uploaded-uri');assert.equal(await page.evaluate(()=>self.lastBody.images[0].uri),'main0');
  assert.equal(await page.evaluate(()=>self.records.at(-1).status),'updated');assert.equal(await page.evaluate(()=>self.records.at(-1).verification),'confirmed');assert.equal(await page.evaluate(()=>self.uploaded.length),3);
  report.checks.push('real slot default and unknown source stays empty; compare preview, reassignment, source confirmation and local full upload/edit/readback chain');
  const prepared=await page.evaluate(async()=>{const result=await self.prepare(600,600,'image/webp');return {width:result.width,height:result.height,mimeType:result.mimeType,first:[...result.bytes.slice(0,2)]};});assert.deepEqual(prepared,{width:600,height:600,mimeType:'image/jpeg',first:[255,216]});
  const small=await page.evaluate(async()=>{try{await self.prepare(599,600,'image/png');}catch(error){return error.message;}});assert.match(small,/599×600.*600×600/);
  report.checks.push('actual browser bitmap decoding converts WebP to JPEG; source 600px minimum uses decoded dimensions');
  await page.evaluate(()=>self.show('unbound'));await dialog.getByRole('button',{name:'选择商品',exact:true}).waitFor();assert.equal(await dialog.getByRole('button',{name:'确认替换',exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'选择商品',exact:true}).click();await dialog.locator('[data-replacement-target="a"]:enabled').waitFor();assert.equal(await dialog.locator('[data-replacement-target="a"]').inputValue(),'');assert.equal(await page.evaluate(()=>self.chosen.length),1);
  await dialog.locator('[data-replacement-target="a"]').selectOption('main:replace:0');await page.evaluate(()=>self.valid=false);await dialog.getByRole('button',{name:'确认替换 (1)',exact:true}).click();await dialog.getByRole('alert').filter({hasText:'店铺已切换'}).waitFor();assert.equal(await page.evaluate(()=>self.submitted.length),1);
  report.checks.push('unbound output requires explicit real product selection and explicit target; changed merchant scope blocks submission');
  await page.evaluate(()=>self.show('bound',{readSnapshot:async()=>{throw new Error('schema unavailable');}}));await dialog.getByRole('status').filter({hasText:'只能预览不能替换'}).waitFor();assert.equal(await dialog.locator('[data-replacement-target="a"]').isDisabled(),true);assert.equal(await dialog.getByRole('button',{name:'确认替换',exact:true}).isDisabled(),true);assert.equal(await dialog.locator('[data-replacement-preview="current"][data-result-key="a"]').isEnabled(),true);assert.equal(await dialog.getByRole('button',{name:'重试读取',exact:true}).count(),0);
  report.checks.push('missing edit schema preserves source preview-only detail fallback and blocks write without adding a ready-state refresh control');
  await page.evaluate(()=>self.show('bound',{readSnapshot:()=>new Promise(resolve=>self.finishRead=resolve)}));await page.waitForFunction(()=>!!self.finishRead);await page.evaluate(()=>{self.controller.dispose();self.finishRead({});});await page.waitForTimeout(30);assert.equal(await dialog.count(),0);
  await page.evaluate(()=>self.show('unbound'));await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  report.checks.push('disposed in-flight snapshot cannot recreate dialog; 390px layout fits');await fs.writeFile('reports/product-image-replacement-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
