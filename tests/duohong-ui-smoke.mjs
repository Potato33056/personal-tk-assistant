// Exercise the real order workspace and local catalogue. No merchant tab, credentials, directory grants or writes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve(process.argv.includes('--source')?'src':'dist');
const reports=path.resolve('reports'),origin='https://duohong.invalid';
await fs.mkdir(reports,{recursive:true});

function fixture(){
  const models=['苹果16PRO','苹果17PROMAX','三星GALAXYA55','苹果15','苹果16','苹果16PROMAX'];
  const colors=['雾蓝','奶白','浅粉','透明','黑色','墨绿'];
  const names=['云朵波纹防摔壳','奶油花朵透明壳','星星流沙保护壳','法式格纹手机壳','黑色磨砂磁吸壳','绿野花园软壳'];
  const designs=['云朵-04','奶油花','星河','方格-12','极简黑','绿野'];
  function line(i){
    const n=i%models.length;
    return {title:names[n],productId:'72680000000000000'+i,skuId:String(805000000+i),
      attributes:models[n]+' / '+colors[n],quantity:n===1?2:1,
      code:i===2?'520005----6':'520005-'+(n%2?'透明天使眼':'彩银壳')+'-'+models[n]+'-'+colors[n]+'-'+designs[n],
      image:'https://fx.obrase.com/fixture-case-'+(n+1)+'.jpeg'};
  }
  const orders=Array.from({length:16},(_,index)=>({
    id:String(5770000000000000000n+BigInt(index)),shop:'星河模拟店 '+(index%2?'B':'A'),status:index===4?'未付款':'已付款',
    lines:index===0?[line(0),line(1)]:[line(index+1)],
    notes:index===0?[{kind:'flag',text:'核对两个型号后一起发货'},{kind:'buyer',text:'请分开包装，谢谢'}]:
      index===2?[{kind:'buyer',text:'请选图中同款'}]:index===4?[{kind:'flag',text:'等待付款后再处理'}]:[]
  }));
  const state=self.duohongFixture={orders,calls:[],unexpected:[],page:1,status:'待审核'};
  const connection={tabId:101,documentId:'fixture',scope:'orders-mock'};
  const snapshot=()=>({connection,status:state.status,statusOptions:['待审核','待推送云仓'],page:state.page,pages:2,pageSize:15,
    total:orders.length,orders:state.page===1?orders.slice(0,15):orders.slice(15)});
  const ok=data=>({ok:true,data:structuredClone(data)});
  async function sendMessage({type,action,payload}){
    if(type==='CONTEXT')return ok({connected:true,platform:'duohong',epoch:1});
    if(type==='PANEL_STATE')return ok(null);
    if(type==='DUOHONG_ORDERS'){
      state.calls.push({action,payload});
      if(action==='pendingModels')return ok({pending:[]});
      if(action==='page')state.page+=payload.direction==='next'?1:-1;
      if(action==='status')state.status=payload.status;
      if(['read','page','status','recheck'].includes(action))return ok(snapshot());
      if(action==='prepareModel'){
        return ok({approvalId:'mock-approval',orderId:payload.orderId,skuId:payload.skuId,model:'三星GALAXYA55',afterCode:'520005--三星GALAXYA55--6',
          before:{model:'',code:'520005----6',factory:'520005',quantity:1,material:'',color:'',image:'6',attributes:orders[1].lines[0].attributes}});
      }
      if(action==='saveModel')return ok({outcome:'unknown',receiptId:'mock-receipt'});
      if(action==='verifyModel')return ok({outcome:'verified',observed:{model:'三星GALAXYA55',code:'520005--三星GALAXYA55--6'}});
    }
    state.unexpected.push([type,action]);return {ok:false};
  }
  const values={},listeners=new Set();
  const local={get:async()=>structuredClone(values),set:async patch=>{
    const changes={};
    for(const [key,value] of Object.entries(patch)){
      if(!['xinggui.ui.theme','xinggui.ui.density','duohongNavCollapsed'].includes(key))state.unexpected.push(key);
      changes[key]={oldValue:values[key],newValue:value};values[key]=value;
    }
    for(const listener of listeners)listener(changes,'local');
  }};
  self.chrome={runtime:{id:'orders-mock',getManifest:()=>({version:'0.2.118'}),getURL:key=>location.origin+'/'+key,onMessage:{addListener(){}},sendMessage},
    storage:{local,session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}};
}

const errors=[];
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const desktop={width:1440,height:900};
  const context=await browser.newContext({viewport:desktop,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(fixture);
  const photos=(await fs.readdir(path.join(root,'workbench-assets/images'))).filter(name=>/^image\d+\.(png|jpe?g)$/i.test(name));
  assert.ok(photos.length>=6);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    const image=/^https:\/\/fx\.obrase\.com\/fixture-case-([1-6])\.jpeg$/.exec(url.href);
    if(image)return route.fulfill({path:path.join(root,'workbench-assets/images',photos[Number(image[1])-1]),headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'}});
    if(url.origin!==origin||route.request().method()!=='GET'){errors.push(url.href);return route.abort();}
    if(!/^\/(?:workbench-assets\/(?:images\/)?)?[a-z0-9-]+\.(js|css|html|json|jpe?g|png)$/i.test(url.pathname))return route.fulfill({status:404});
    return route.fulfill({path:path.join(root,url.pathname.slice(1))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',error=>errors.push(error.message));
  const list=page.locator('.dh-scroll'),orders=list.locator('.dh-order'),first=orders.first(),second=orders.nth(1);
  const lines=first.locator('[data-order-line]'),all=page.locator('[data-order-select-all]');
  const action=(name,inNode=page)=>inNode.locator('[data-duohong-action="'+name+'"]');
  const model=action('line-model',second);
  const calls=()=>page.evaluate(()=>duohongFixture.calls);
  const dialog=page.locator('dialog.dh-modal[open]');
  const shot=async name=>{
    await page.mouse.move(1,1);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(reports,'duohong-'+name+'.png'),animations:'disabled'});
  };
  async function appearance(theme,density='standard'){
    const before=await calls();
    await page.evaluate(([value,mode])=>chrome.storage.local.set({'xinggui.ui.theme':value,'xinggui.ui.density':mode}),[theme,density]);
    await page.locator('html[data-xg-theme="'+theme+'"][data-xg-density="'+density+'"]').waitFor({state:'attached'});
    assert.deepEqual(await calls(),before);
  }
  async function fits(){
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '.main,.dh-workspace,.dh-orders,.dh-scroll,.dh-order-band,.dh-order-line,.dh-material-editor,.wb-pagination,dialog[open],dialog[open] .modal-body,dialog[open] .modal-foot'
    )].filter(el=>el.scrollWidth>el.clientWidth+1).slice(0,4).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(overflow,[],'Unexpected horizontal overflow at '+page.viewportSize().width+': '+JSON.stringify(overflow));
  }
  await page.goto(origin+'/app.html?view=workbench-orders&panel=orders-mock');
  await page.locator('[data-dh="legacy"]').click();
  await first.waitFor();
  assert.equal(await orders.count(),15);
  assert.equal(await lines.count(),2);
  assert.equal(await first.locator('[data-list-field]').count(),12);
  assert.equal(await lines.last().locator('[data-list-field=quantity]').inputValue(),'2');
  assert.ok(!await lines.last().locator('[data-list-field=quantity]').isEditable());
  assert.deepEqual(await first.locator('.dh-order-notes dd p').allTextContents(),['核对两个型号后一起发货','请分开包装，谢谢']);
  assert.equal(await action('line-model',first).count(),0);
  assert.equal(await model.count(),1);
  assert.ok(await action('batch-entry').isHidden());
  await first.locator('[data-order-select]').check();
  await second.locator('[data-order-select]').check();
  assert.ok(await all.evaluate(node=>node.indeterminate));
  assert.equal(await page.locator('.dh-selection').innerText(),'已选 2 单 · 3 条子单');
  assert.ok(await action('batch-entry').isEnabled());
  for(const theme of ['light','dark']){
    await appearance(theme);await shot('orders-'+theme);await fits();
  }
  const rowMetrics=()=>lines.first().evaluate(row=>[row.getBoundingClientRect().height,getComputedStyle(row.querySelector('[data-list-field]')).fontSize]);
  const [standardHeight,font]=await rowMetrics();
  const design=lines.last().locator('[data-list-field=design]');
  await design.fill('模拟设计稿12');
  await design.evaluate(node=>node.setSelectionRange(1,4));
  for(const [theme,density] of [['light','compact'],['dark','compact'],['light','standard']]){
    await appearance(theme,density);
    const [height,currentFont]=await rowMetrics();
    assert.equal(currentFont,font);
    assert.ok(density==='compact'?height<standardHeight:height===standardHeight);
    assert.equal(await page.locator('[data-order-select]:checked').count(),2);
    assert.deepEqual(await design.evaluate(node=>[node===document.activeElement,node.selectionStart,node.selectionEnd,node.value]),[true,1,4,'模拟设计稿12']);
    for(const [width,height] of [[1366,768],[1080,540],[1024,768],[768,690],[390,844],[320,640]]){
      await page.setViewportSize({width,height});await fits();
    }
    await page.setViewportSize(desktop);
  }
  await action('clear-selection').click();
  await all.check();
  assert.equal(await page.locator('[data-order-select]:checked').count(),15);
  assert.equal(await page.locator('.dh-selection').innerText(),'已选 15 单 · 16 条子单');
  await all.uncheck();
  assert.equal(await page.locator('[data-order-select]:checked').count(),0);
  await action('line-review',lines.first()).click();
  const search=page.locator('[data-review-search]');
  await search.fill('透明');
  await action('review-choice').first().waitFor();
  await fits();
  await appearance('dark','compact');
  assert.equal(await search.inputValue(),'透明');
  const material=lines.first().locator('[data-list-field=material]');
  const original=await material.inputValue();
  await action('review-choice').first().click();
  await action('review-undo',lines.first()).waitFor();
  assert.notEqual(await material.inputValue(),original);
  await action('review-undo',lines.first()).click();
  await action('review-undo',lines.first()).waitFor({state:'hidden'});
  assert.equal(await material.inputValue(),original);
  await first.locator('.dh-parent-extra summary').click();
  await action('order-draft',first).click();
  await dialog.locator('[data-duohong-panel=entry]').waitFor();
  assert.equal(await dialog.locator('.dh-entry-line').count(),2);
  assert.equal(await dialog.locator('[data-entry-field=design]').last().inputValue(),'模拟设计稿12');
  for(const theme of ['light','dark']){
    await appearance(theme);await fits();await shot('draft-'+theme);
  }
  await page.setViewportSize({width:390,height:680});await fits();
  await action('entry-photo-preview',dialog).first().click();
  await page.locator('dialog.dh-photo-modal[open]').waitFor();await fits();
  await page.keyboard.press('Escape');
  await page.locator('dialog.dh-photo-modal[open]').waitFor({state:'hidden'});
  assert.ok(await dialog.isVisible());
  await action('gallery',dialog).click();
  await dialog.locator('[data-duohong-panel=gallery]').waitFor();
  await appearance('light','compact');await fits();
  assert.ok(await action('library-add').isEnabled());
  assert.ok(await action('library-sync').isDisabled());
  await action('library-back').click();
  await dialog.locator('[data-duohong-panel=entry]').waitFor();
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await first.locator('.dh-parent-extra summary:focus').waitFor();
  await page.setViewportSize(desktop);
  await second.locator('.dh-row-actions summary').click();
  await model.click();
  await dialog.locator('[data-duohong-panel=model-confirm]').waitFor();
  assert.match(await dialog.innerText(),/520005--三星GALAXYA55--6/);
  assert.equal((await calls()).filter(call=>call.action==='saveModel').length,0);
  await appearance('dark');await shot('model-dark');
  await page.setViewportSize({width:320,height:520});await fits();
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await second.locator('.dh-row-actions summary:focus').waitFor();
  assert.equal((await calls()).filter(call=>call.action==='saveModel').length,0);
  await page.setViewportSize(desktop);
  await second.locator('.dh-row-actions summary').click();
  await model.click();
  await action('save-model').click();
  await action('verify-model').waitFor();
  assert.match(await dialog.innerText(),/保存结果待核对/);
  await appearance('light');await fits();
  await action('verify-model').click();
  await dialog.getByText('型号已保存并核验').waitFor();
  assert.match(await dialog.innerText(),/520005--三星GALAXYA55--6/);
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  assert.deepEqual((await calls()).filter(call=>['saveModel','verifyModel'].includes(call.action)),[
    {action:'saveModel',payload:{approvalId:'mock-approval'}},{action:'verifyModel',payload:{receiptId:'mock-receipt'}}
  ]);
  await first.locator('[data-order-select]').check();
  await action('next').click();await first.getByText('5770000000000000015').waitFor();
  assert.equal(await page.locator('[data-order-select]:checked').count(),0);
  await action('previous').click();await first.getByText('5770000000000000000').waitFor();
  await second.locator('[data-order-select]').check();
  await page.locator('[data-order-status]').selectOption('待推送云仓');
  await first.waitFor();assert.equal(await page.locator('[data-order-select]:checked').count(),0);
  assert.equal(await model.count(),0);
  assert.deepEqual(await page.evaluate(()=>duohongFixture.unexpected),[]);
  assert.deepEqual(errors,[]);
  console.log('Duohong UI OK: orders, child drafts, materials, gallery, model confirmation and receipt, pagination, status, light/dark, compact and narrow. No external requests.');
}finally{
  await browser.close();
}
