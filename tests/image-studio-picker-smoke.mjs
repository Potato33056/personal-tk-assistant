import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4397',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realAI:false,realStore:false,checks:[]};
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Y2sAAAAASUVORK5CYII=';
try{
  const context=await browser.newContext({viewport:{width:1000,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><div id="fixture"></div><script type="module">
      import {mountImageStudioPicker} from '/image-studio-picker.js';
      const root=document.querySelector('#fixture'),expected={sellerId:'1234567890123456789',region:'TH'};
      const products=Array.from({length:25},(_,index)=>({id:String(100+index),title:'商品 '+(index+1),categoryId:index%2?'child':'other'}));
      self.confirmed=[];self.previews=[];self.activeReads=0;self.maxActiveReads=0;self.reads=[];self.scopeValid=true;self.existing=[];
      self.openPicker=(extra={})=>{self.picker?.dispose();self.picker=mountImageStudioPicker(root,{products,categories:[{id:'child',name:'玩具'},{id:'other',name:'日用'}],expected,
        maxCount:3,existingUrls:()=>self.existing,isCurrent:()=>self.scopeValid,readMedia:async productId=>{
          self.reads.push(productId);self.activeReads++;self.maxActiveReads=Math.max(self.maxActiveReads,self.activeReads);
          if(self.deferReads)await new Promise(resolve=>(self.readResolvers??=[]).push(resolve));
          self.activeReads--;return {productId,productName:'真实商品 '+productId,images:['main','sale','detail'].map((source,index)=>({id:productId+'-'+index,url:'${png}#'+productId+'-'+source,source,label:source+' '+productId}))};},
        assertScope:async()=>{self.assertions=(self.assertions??0)+1;if(self.deferAssertion)await new Promise(resolve=>self.finishAssertion=resolve);},
        onConfirm:images=>self.confirmed.push(images),onClose:()=>{},onPreview:image=>self.previews.push(image),...extra});};
      self.openPicker({expected:null});</script></html>`});
    const filename=url.pathname.slice(1);return files.has(filename)?route.fulfill({path:path.resolve('src',filename)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);await page.getByText('请先在商品管理加载当前店铺的商品',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.reads.length),0);
  await page.evaluate(()=>{self.existing=['already-added'];self.openPicker();});
  await page.getByRole('button',{name:'选择商品 商品 1',exact:true}).waitFor();
  assert.equal(await page.locator('[data-picker-product]').count(),12);
  const pickerSearch=page.getByRole('searchbox',{name:'搜索商品名称或 ID',exact:true});
  await pickerSearch.click();await pickerSearch.evaluate(input=>{self.composingPickerInput=input;});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Input.imeSetComposition',{text:'shangpin',selectionStart:8,selectionEnd:8});
  assert.equal(await pickerSearch.evaluate(input=>input===self.composingPickerInput),true,'Chinese IME composition keeps the original search input mounted');
  await cdp.send('Input.insertText',{text:'商品 25'});
  assert.equal(await page.locator('[data-picker-product]').count(),1);
  await page.getByRole('searchbox',{name:'搜索商品名称或 ID',exact:true}).fill('');
  const category=page.getByRole('combobox',{name:'筛选商品类目',exact:true});
  await category.click();
  await page.getByRole('searchbox',{name:'搜索商品类目',exact:true}).fill('玩');
  assert.equal(await page.getByRole('option').count(),1);
  await page.getByRole('option',{name:'玩具',exact:true}).click();
  assert.equal(await page.locator('[data-picker-product]').count(),12);
  assert.equal(await category.getAttribute('aria-expanded'),'false');
  await category.click();await page.getByRole('option',{name:'全部类目',exact:true}).click();
  for(const label of ['商品 1','商品 2','商品 3','商品 4'])await page.getByRole('button',{name:'选择商品 '+label,exact:true}).click();
  await page.evaluate(()=>self.deferReads=true);
  await page.getByRole('button',{name:'下一步：选择图片',exact:true}).click();
  await page.waitForFunction(()=>self.reads.length===3);
  await page.evaluate(()=>{for(const resolve of self.readResolvers.splice(0))resolve();});
  const firstImage=page.getByRole('button',{name:'选择图片 真实商品 100 main 100',exact:true});
  await firstImage.hover();await page.mouse.down();
  await firstImage.evaluate(button=>{self.pressedImage=button;self.deferReads=false;self.readResolvers.shift()();});
  await page.waitForFunction(()=>self.activeReads===0);
  const retainedImage=await firstImage.evaluate(button=>button===self.pressedImage);
  await page.mouse.up();
  assert.ok(retainedImage,'arrival of the next image group removed the pressed image');
  await page.getByText('真实商品 103',{exact:false}).waitFor();
  assert.equal(await firstImage.getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>self.reads.length),4);assert.equal(await page.evaluate(()=>self.maxActiveReads),3);
  await page.getByRole('button',{name:'选择图片 真实商品 100 sale 100',exact:true}).click();
  // Existing URL is unrelated to the fixture images, so the three-slot task has two remaining places.
  assert.equal(await page.getByRole('button',{name:'选择图片 真实商品 100 detail 100',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'预览图片 detail 100',exact:true}).click();
  assert.equal(await page.evaluate(()=>self.previews[0].source),'detail');
  await page.getByRole('button',{name:'添加图片',exact:true}).click();
  await page.waitForFunction(()=>self.confirmed.length===1);
  assert.deepEqual(await page.evaluate(()=>self.confirmed[0].map(image=>[image.productId,image.source,image.index,image.sellerId,image.region])),[
    ['100','main',0,'1234567890123456789','TH'],['100','sale',0,'1234567890123456789','TH']]);
  report.checks.push('no-detail empty context; cache search/category/twelve paging; three parallel media reads; image groups/capacity/preview and asserted local confirmation');
  await page.evaluate(()=>{self.existing=[];self.openPicker({maxCount:2});});
  await page.getByRole('button',{name:'选择商品 商品 1',exact:true}).click();
  await page.getByRole('button',{name:'下一步：选择图片',exact:true}).click();
  await page.getByRole('button',{name:'选择图片 真实商品 100 main 100',exact:true}).click();
  await page.evaluate(()=>self.deferAssertion=true);
  await page.getByRole('button',{name:'添加图片',exact:true}).click();
  await page.waitForFunction(()=>typeof self.finishAssertion==='function');
  assert.equal(await page.evaluate(()=>document.querySelector('#fixture').dispatchEvent(new Event('cancel',{cancelable:true}))),false);
  await page.evaluate(()=>{self.existing=['other','more'];self.finishAssertion();});
  await page.getByText('图片数量已变化，请重新选择',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.confirmed.length),1);
  const beforeProduct=await page.evaluate(()=>self.reads.length);
  await page.evaluate(()=>{self.deferAssertion=false;self.existing=[];self.openPicker({mode:'product',maxCount:1});});
  const first=page.getByRole('button',{name:'选择商品 商品 1',exact:true});
  await first.click();assert.equal(await first.getAttribute('aria-pressed'),'true');
  assert.equal(await first.evaluate(button=>button===document.activeElement),true);
  await page.keyboard.press('Space');
  assert.equal(await first.getAttribute('aria-pressed'),'false');
  assert.equal(await page.getByRole('button',{name:'替换到这个商品',exact:true}).isDisabled(),true);
  await first.click();await page.getByRole('button',{name:'选择商品 商品 2',exact:true}).click();
  assert.equal(await page.locator('[data-picker-product][aria-pressed="true"]').count(),1);
  assert.equal(await page.getByRole('button',{name:'下一步：选择图片',exact:true}).count(),0);
  await page.getByRole('button',{name:'替换到这个商品',exact:true}).click();await page.waitForFunction(()=>self.confirmed.length===2);
  assert.deepEqual(await page.evaluate(()=>self.confirmed[1]),{productId:'101',productName:'商品 2',sellerId:'1234567890123456789',region:'TH'});
  assert.equal(await page.evaluate(()=>self.reads.length),beforeProduct);
  const suppliedId='9007199254740993125';
  await page.getByRole('searchbox',{name:'搜索商品名称或 ID',exact:true}).click();await page.keyboard.type(suppliedId);
  await page.getByRole('button',{name:'使用这个 ID',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>self.confirmed[2]),{productId:suppliedId,productName:'',sellerId:'1234567890123456789',region:'TH'});
  report.checks.push('original product-only selection can deselect and accepts a full uncached ID after the same shop scope check, without losing keyboard focus');
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  report.checks.push('capacity rechecked after asynchronous scope assertion; 390px no overflow');
  await fs.writeFile('reports/image-studio-picker-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
