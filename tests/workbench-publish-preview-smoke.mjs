import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

// The context serves every asset from src. No shop, login, AI or publication request leaves the fixture.
const origin='http://127.0.0.1:4387';
const fixture=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<link rel="stylesheet" href="/ui-theme.css"><link rel="stylesheet" href="/app.css">
<link rel="stylesheet" href="/workbench-workspace.css">
<div id="app"><main><div id="host"></div></main></div><dialog id="modal"></dialog>
<script type="module">
import {mountProductWorkbench} from '/workbench-workspace.js';
const shops=[{id:'520047',name:'模拟改品店',site:'MX'},{id:'520083',name:'模拟上架店',site:'MX'}];
const product={id:'saved',sid:'81001205',erpId:'360810005',title:'原标题',status:'saved_verified',
  verified:{title:'Funda para iPhone 17 Pro'},editShopId:'520047',updatedAt:1};
const state={settings:{},products:[product],runs:[],connection:{erp:{connected:true,accountId:'fixture',shops}}};
self.calls=[];
let previews=0;
const request=async(action,payload)=>{
  self.calls.push({action,payload});
  if(action==='state')return structuredClone(state);
  if(action==='previewPublish'){
    previews++;
    const targetCheck=previews===1?'different':previews===2?'pending':'matched';
    return {shop:shops[1].name,shopId:shops[1].id,site:'MX',
      products:[{...product,targetCheck,targetTitle:'Funda <b>actual</b>'}],
      ...(previews>1?{token:'preview-'+previews,expiresAt:Date.now()+(previews===2?-1:600000)}:{})};
  }
  if(action==='confirmPublish')return new Promise(resolve=>{self.acknowledge=resolve;});
  throw new Error('Unexpected action '+action);
};
mountProductWorkbench(document.querySelector('#host'),{view:'workbench',request,modal:document.querySelector('#modal'),notify:()=>{}});
</script></html>`;
// Start a fresh document for the independent publication route. Use the same
// paged query as the extension, including server-side selection eligibility.
async function checkPublicationList(page,theme){
  await page.goto(origin+'/list');
  await page.evaluate(async theme=>{
    document.documentElement.dataset.xgTheme=theme;
    const {mountProductWorkbench}=await import('/workbench-workspace.js');
    const {queryWorkbenchSummaries}=await import('/workbench-query.js');
    const shops=[{id:'mx1',name:'模拟改品店',site:'MX'},{id:'mx2',name:'模拟目标店',site:'MX'},{id:'us',name:'其他站点',site:'US'}];
    const products=Array.from({length:32},(_,i)=>({
      accountId:'test',id:'p'+i,title:'测试手机壳 '+i,sid:String(81000100+i),erpId:String(36000100+i),
      status:['saved_verified','publish_unknown','published','saved_verified','submitted','candidate','saving',
        'collected','publish_failed'][i]||'saved_verified',
      verified:true,publishPreparation:i===3,removed:i===31,updatedAt:1_800_000_000_000-i*1000,
      ...(i===8?{issue:{kind:'failure',retryable:true}}:{}),latestVerifiedModels:i===0?['iPhone 17 Pro']:[]
    }));
    self.calls=[];
    const request=async(action,payload)=>{
      self.calls.push({action,payload});
      if(action==='state')return {settings:{temporaryShop:'mx1'},connection:{erp:{connected:true,accountId:'test',shops}},
        ...queryWorkbenchSummaries(products,[],'test',payload.query,payload.selectedIds)};
      if(action==='checkPublish')return {};
      if(action==='previewPublish')return {shop:shops[1].name,shopId:'mx2',site:'MX',token:'mock',expiresAt:Date.now()+600000,
        products:payload.ids.map(id=>({...products.find(row=>row.id===id),targetCheck:'matched'}))};
      throw Error('Unexpected action '+action);
    };
    mountProductWorkbench(document.querySelector('#host'),{view:'workbench-publish',request,modal:document.querySelector('#modal')});
  },theme);
  const control=name=>page.locator('[data-wb="'+name+'"]');
  const action=name=>page.locator('[data-wb-action="'+name+'"]');
  const select=i=>page.locator('[data-wb-select="p'+i+'"]');
  const filter=id=>page.locator('[data-wb-filter="'+id+'"]');
  const close=async()=>{await page.keyboard.press('Escape');await page.locator('#modal').waitFor({state:'hidden'});};
  await select(0).waitFor();
  assert.equal(await filter('ready').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-wb-filter]').count(),8);
  assert.equal(await page.locator('[data-wb-row=p3] [data-wb-action=preview-row]').count(),0);
  await action('refresh').click();
  assert.ok(await page.evaluate(()=>self.calls.some(c=>c.payload.refreshConnection)));
  await filter('all').click();
  for(const i of [0,1,2,3,4,8])await select(i).check();
  assert.ok(await control('select-all').evaluate(n=>n.indeterminate));
  assert.match(await control('bulk').innerText(),/可预览 1 件.*跳过 5 件.*待查结果 2.*上架准备待核对/);
  assert.ok(await action('retry-selected').isVisible());
  await action('next').click();await select(20).check();
  assert.equal(await control('selected').innerText(),'已选 7 件');
  for(const [trigger,ids] of [[page.locator('[data-wb-row=p21] [data-wb-action=preview-row]'),['p21']],
    [action('preview-publish'),['p0','p20']]]){
    await trigger.click();
    const picker=page.locator('[data-wb-publish-shop]');
    assert.equal(await picker.inputValue(),'');
    assert.equal(await picker.locator('[value=us]').count(),0);
    await picker.selectOption('mx2');
    await action('load-publish').click();await page.locator('[data-wb-confirm-text]').waitFor();
    assert.deepEqual(await page.evaluate(()=>self.calls.findLast(c=>c.action==='previewPublish').payload),{ids,shop:'mx2'});
    await close();
  }
  await action('check-publish').click();
  assert.deepEqual(await page.evaluate(()=>self.calls.find(c=>c.action==='checkPublish').payload.ids),['p1','p4']);
  await action('clear-selection').click();await filter('pending').click();
  await control('select-all').check();
  assert.equal(await action('preview-publish').isDisabled(),true);
  await action('clear-selection').click();await filter('all').click();
  await control('search').fill('36000100');await page.locator('[data-wb=range]').filter({hasText:'共 1 项'}).waitFor();
  await control('model').fill('iPhone 17 Pro');await select(0).waitFor();
  await control('issue-kind').selectOption('failure');
  await page.getByText('没有找到匹配的商品').waitFor();await action('reset-filters').click();
  await select(0).waitFor();assert.equal(await filter('ready').getAttribute('aria-pressed'),'true');
  await action('more-tools').click();
  for(const name of ['import','export'])assert.ok(await action(name).isVisible());
  await page.keyboard.press('Escape');await action('recycle').click();
  await select(31).check();
  for(const name of ['restore','purge']){
    await action(name).click();await page.locator('#modal').waitFor();await close();
  }
  assert.deepEqual(await page.evaluate(()=>self.calls.filter(c=>c.action!=='state').map(c=>c.action)),
    ['previewPublish','previewPublish','checkPublish']);
}
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(path.resolve('reports'))});
try{
  const errors=[],external=[];
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){external.push(url.origin);return route.abort();}
    if(url.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:fixture});
    if(url.pathname==='/list')return route.fulfill({contentType:'text/html',body:fixture.split('<script')[0]+'</html>'});
    const name=url.pathname.slice(1);
    if(!/^[a-z0-9-]+\.(?:js|css)$/.test(name))return route.fulfill({status:404});
    return route.fulfill({path:path.resolve('src',name)});
  });
  for(const theme of ['light','dark']){
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(5000);
    await page.goto(origin+'/fixture');
    await page.evaluate(value=>document.documentElement.dataset.xgTheme=value,theme);
    const action=name=>page.locator('[data-wb-action="'+name+'"]');
    await page.locator('[data-wb-select="saved"]').check();
    await action('preview-publish').click();
    assert.equal(await action('load-publish').isDisabled(),true);
    await page.locator('[data-wb-publish-shop]').selectOption(theme==='dark'?'520083':'模拟上架店');
    assert.match(await page.locator('[data-wb-publish-hint]').innerText(),/520083/);
    await action('load-publish').click();
    const differences=page.locator('.wb-publish-compare');
    assert.match(await differences.innerText(),/Funda <b>actual<\/b>/);
    assert.match(await differences.innerText(),/Funda para iPhone 17 Pro/);
    assert.equal(await action('confirm-publish').count(),0);
    await action('publish-again').click();
    await page.getByText(/上架预览已过期/).waitFor();
    assert.equal(await action('confirm-publish').isDisabled(),true);
    await action('publish-again').click();
    await page.getByText('目标店标题一致',{exact:true}).waitFor();
    const input=page.locator('[data-wb-confirm-text]');
    await input.fill('发布到 模拟改品店');
    assert.equal(await action('confirm-publish').isDisabled(),true);
    await input.fill('发布到 模拟上架店');
    await action('confirm-publish').click();
    await input.evaluate(node=>node.dispatchEvent(new Event('input')));
    assert.equal(await action('confirm-publish').isDisabled(),true);
    assert.deepEqual(await page.evaluate(()=>self.calls.filter(call=>call.action==='confirmPublish').map(call=>call.payload)),
      [{token:'preview-3',typed:'发布到 模拟上架店'}]);
    await page.evaluate(()=>self.acknowledge({runId:'mock'}));
    await page.locator('#modal').waitFor({state:'hidden'});
    await checkPublicationList(page,theme);
    await page.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Both themes passed: paged selection, independent row, pending readback, filters, recycle, target conflict, recheck, expiry and single-use typed confirmation.');
}finally{await browser.close();}
