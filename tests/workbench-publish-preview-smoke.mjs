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
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(path.resolve('reports'))});
try{
  const errors=[],external=[];
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin){external.push(url.origin);return route.abort();}
    if(url.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:fixture});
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
    await page.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Both themes passed: target conflict, recheck, expiry and single-use typed confirmation.');
}finally{await browser.close();}
