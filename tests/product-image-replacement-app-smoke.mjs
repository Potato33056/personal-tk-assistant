import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4396',files=new Set(await fs.readdir('src'));
const expected={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'},id='1737519993283206281';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Y2sAAAAASUVORK5CYII=';
const platform=`export const isExtension=true;export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:7});
  export const loadSaved=async()=>({});export const saveLocal=async()=>{};export const readLocal=async()=>({});export const download=()=>{};
  export const readProducts=async options=>options.scopeOnly?{context:${JSON.stringify(expected)}}:{context:${JSON.stringify(expected)},products:[{id:'${id}',title:'真实范围模拟商品',stock:10,gmvInfos:{stats:{}}}],total:1,page:1,pageSize:50,metricsLoaded:false};`;
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realAI:false,realStore:false,realWrites:false,checks:[]};
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(({expected,id,png})=>{
    self.replacementCalls=[];self.permissionCalls=[];self.fixtureRecords=[];self.fixturePending=null;self.fixtureUnknown=false;self.fixtureListeners=[];
    const product={product_id:id,product_name:'真实范围模拟商品',images:[{uri:'main-original',url_list:['https://merchant-fixture.invalid/original.png'],width:800,height:800}],description:'',sale_regions:['TH'],skus:[{id:'100',base_price:{region:'TH',currency:'THB',sale_price:'29'},quantities:[{available_quantity:10}]}]};
    const schema={schema_context:{product_id:id,product_type_list:['ProductType_Normal']},components:[{id:'title_comp',value:JSON.stringify(product.product_name),control:{is_disabled:true}}]};
    self.chrome={runtime:{id:'fixture',getManifest:()=>({version:'0.2.37'}),onMessage:{addListener(listener){self.fixtureListeners.push(listener);}},sendMessage:async message=>{
      if(message.type==='READ_PRODUCT_MEDIA')return {ok:true,data:null};
      if(message.type!=='PRODUCT_IMAGE_REPLACEMENT')return {ok:true};
      self.replacementCalls.push(structuredClone(message));
      const state=()=>({records:self.fixtureRecords,pending:self.fixturePending});
      if(message.action==='state'){if(self.fixtureDeferState){self.fixtureDeferState=false;return new Promise(resolve=>self.fixtureResolveState=resolve);}return {ok:true,data:state()};}
      if(message.action==='snapshot'||message.action==='detail')return {ok:true,data:{product,schema,...expected}};
      if(message.action==='ack'){
        if(message.options.pendingToken?.operationId!==self.fixturePending?.operationId)throw new Error('wrong pending token');self.fixturePending=null;return {ok:true,data:state()};
      }
      if(message.action==='submit'){
        if(self.fixturePermissionStep<2){const domains=['https://actual-imagex.invalid/*','https://actual-tos.invalid/*'];return {ok:false,code:'PERMISSION_REQUIRED',origins:[domains[self.fixturePermissionStep]],requestNotSent:true,error:'actual origin needs grant'};}
        self.fixtureRecords=message.options.jobs.flatMap(job=>job.items.map(item=>({taskId:item.taskId,resultIndex:item.resultIndex,productId:job.productId,status:self.fixtureUnknown?'unknown':'updated'})));
        if(self.fixtureUnknown)self.fixturePending={operationId:'actual-operation',startedAt:17,status:'unknown'};
        return {ok:true,data:{...state(),submittedProducts:1,requestNotSent:false}};
      }
      throw new Error('Unexpected replacement action '+message.action);
    }},permissions:{request:async options=>{self.permissionCalls.push(options);self.fixturePermissionStep++;return true;}}};self.fixturePermissionStep=0;
  },{expected,id,png});
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.href==='https://merchant-fixture.invalid/original.png')return route.fulfill({contentType:'image/png',body:Buffer.from(png.split(',')[1],'base64')});if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    const file=url.pathname.slice(1);if(file==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/app.html');await page.getByText('真实范围模拟商品',{exact:true}).waitFor();
  await page.evaluate(async png=>{await(await import('/ai-history.js')).putAiTask({id:'actual-own-result',kind:'image',status:'已完成',createdAt:Date.now(),model:'fixture-model',prompt:'自由创作实际结果',images:[{url:png}]});},png);
  await page.locator('[data-nav="studio"]').click();await page.getByRole('button',{name:'刷新',exact:true}).click();
  await page.getByRole('button',{name:'替换商品图片',exact:true}).click();const replace=page.locator('[data-product-image-replacement]');
  await replace.getByRole('button',{name:'选择商品',exact:true}).click();
  const picker=page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'选择要替换的商品',exact:true})});
  await picker.getByRole('button',{name:'选择商品 真实范围模拟商品',exact:true}).click();await picker.getByRole('button',{name:'替换到这个商品',exact:true}).click();
  await replace.locator('[data-replacement-target]').selectOption('main:replace:0');
  await replace.getByRole('button',{name:'确认替换 (1)',exact:true}).click();await replace.waitFor({state:'detached'});
  await page.getByText('已替换',{exact:true}).waitFor();
  const submitted=await page.evaluate(()=>self.replacementCalls.filter(call=>call.action==='submit'));
  assert.equal(submitted.length,3,'two distinct actual upload origins are authorized before the original confirmed intent proceeds');
  assert.deepEqual(submitted[0].options.jobs,[{productId:id,items:[{taskId:'actual-own-result',resultIndex:0,target:{kind:'main',mode:'replace',index:0,imageId:'main-original',label:'主图 1'}}]}]);
  assert.ok(submitted.every(call=>call.contextEpoch===7&&call.options.expected.sellerId===expected.sellerId));assert.equal(JSON.stringify(submitted).includes('resultUrl'),false);
  const saved=await page.evaluate(async()=>(await import('/ai-history.js')).readAiHistoryTask('actual-own-result'));assert.equal(saved.productId,id);assert.equal(saved.sellerId,expected.sellerId);
  report.checks.push('actual app history → explicit source product picker → fresh slot → original confirm → typed ID-only RPC; actual successive origins authorize only pre-write retries; task association and compact receipt render');
  await page.evaluate(()=>self.fixtureUnknown=true);await page.getByRole('button',{name:'替换商品图片',exact:true}).click();
  await replace.locator('[data-replacement-target]').selectOption('main:replace:0');await replace.getByRole('button',{name:'确认替换 (1)',exact:true}).click();
  await page.getByRole('button',{name:'已在商家后台核对',exact:true}).waitFor();assert.equal(await page.evaluate(()=>self.replacementCalls.filter(call=>call.action==='submit').length),4);
  await page.getByRole('button',{name:'已在商家后台核对',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>self.replacementCalls.find(call=>call.action==='ack').options.pendingToken),{operationId:'actual-operation',startedAt:17,status:'unknown'});
  assert.equal(await page.getByRole('button',{name:'已在商家后台核对',exact:true}).count(),0);report.checks.push('unknown has no automatic retry, actual pending token is acknowledged, and the stored unknown receipt remains visible');
  await page.getByRole('button',{name:'替换商品图片',exact:true}).click();await replace.locator('[data-replacement-target]').selectOption('main:replace:0');await replace.getByRole('button',{name:'确认替换 (1)',exact:true}).click();
  await page.getByRole('button',{name:'已在商家后台核对',exact:true}).waitFor();await page.evaluate(()=>self.fixtureDeferState=true);
  await page.getByRole('button',{name:'已在商家后台核对',exact:true}).click();await page.waitForFunction(()=>typeof self.fixtureResolveState==='function');
  await page.evaluate(()=>{for(const listener of self.fixtureListeners)listener({type:'PAGE_CONTEXT_INVALIDATED',epoch:8},{id:'fixture'});self.fixtureResolveState({ok:true,data:{records:[],pending:{operationId:'stale-shop-pending'}}});});
  await page.waitForTimeout(100);assert.equal(await page.getByRole('button',{name:'已在商家后台核对',exact:true}).count(),0);
  report.checks.push('shop invalidation while ACK state refresh is in flight discards late previous-shop pending data');
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  await fs.writeFile('reports/product-image-replacement-app-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
