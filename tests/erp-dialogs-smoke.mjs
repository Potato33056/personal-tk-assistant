// Approved ERP dialog formats, mounted in a hostile dark-variable ShadowRoot.
// Every source/image request is intercepted locally; no ERP or provider request is sent.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve('.'),reports=path.join(root,'reports'),origin='https://erp.91miaoshou.com';
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const result={passed:false,realERP:false,realAI:false,realWrites:false,unexpectedRequests:[],pageErrors:[],dialogs:[]};
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin&&url.pathname.startsWith('/src/')){const file=path.resolve(root,'.'+url.pathname);if(file.startsWith(path.join(root,'src')+path.sep))return route.fulfill({path:file,contentType:file.endsWith('.json')?'application/json':'text/javascript'});}
    if(url.origin===origin&&url.pathname==='/fixture-image.svg')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="#edf2f8"/><rect x="45" y="45" width="90" height="90" rx="8" fill="#7598d4"/></svg>'});
    if(url.origin===origin&&url.pathname==='/common_collect_box')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>body{margin:0;background:#edf2f8;font:14px system-ui}#stage{display:block;padding:24px}</style><div id="stage"></div></html>'});
    result.unexpectedRequests.push(route.request().url());return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>result.pageErrors.push(error.message));await page.goto(origin+'/common_collect_box');
  await page.evaluate(async()=>{
    const {mountMiaoshouPageTools}=await import('/src/miaoshou-page-tools.js'),{mountMercadoTools}=await import('/src/mercado-tools.js'),schema=await(await fetch('/src/original-ui.json')).json();
    const shadow=document.querySelector('#stage').attachShadow({mode:'open'});shadow.innerHTML='<style>:host{--surface:#091220;--ink:#fff;--line:#ff00ff;color:#fff}#miaoshou,#mercado{background:#fff;color:#172e52;padding:20px;margin:12px;border:1px solid #dce5f0}button,input,select,textarea{font:14px system-ui}</style><div id="miaoshou"></div><div id="mercado"></div>';
    const f=window.erpDialogFixture={calls:[],prefs:{},config:{},shadow,source:'public',account:{accountId:'actual-fixture-account',accountName:'模拟账号',accountScope:'fixture-scope'},image:location.origin+'/fixture-image.svg'};
    f.products=Array.from({length:30},(_,index)=>({id:String(9007199254740993001n+BigInt(index)),shopId:'shop-fixture',title:'Actual ERP product '+index+' '+('ของเล่นเสริมพัฒนาการสำหรับเด็ก ตัวต่อสีสันสดใส ').repeat(2),price:29.9,stock:0,image:f.image,source:'实际模拟来源',titleSites:['TIKTOKGLOBAL']}));
    f.history=Array.from({length:8},(_,index)=>({key:'history-'+index,accountScope:f.account.accountScope,accountId:f.account.accountId,accountName:f.account.accountName,source:'public',productId:f.products[index].id,title:f.products[index].title,createdAt:Date.now()-index*1000,active:false,blocked:false,slots:[{key:'main:0',kind:'main',index:0,mode:'replace',available:true,selected:true,written:false,pending:true,pick:0,candidates:[{ref:'actual-task-'+index+':0',url:f.image,available:true}]}]}));
    f.request=async options=>{f.calls.push(structuredClone(options));if(options.action==='state')return {account:f.account,groups:[],shops:[{shopId:'shop-fixture',siteName:'泰国',platformShopName:'实际模拟店铺'}],aiDefaults:{imageModel:'configured-model',studioPage:schema.pages.studio}};if(options.action==='list'){f.source=options.source;return {total:f.products.length,products:f.products};}if(options.action==='aiPrefs')return f.prefs[options.kind]||{};if(options.action==='saveAiPrefs'){f.prefs[options.kind]=options.value;return options.value;}if(options.action==='images')return {items:options.items.map(item=>({id:item.id,title:f.products.find(row=>row.id===item.id).title,main:Array(8).fill(f.image),sku:[{url:f.image}],detail:Array(4).fill(f.image)}))};if(options.action==='history')return {entries:f.history,pending:null};if(options.action==='historyImage')return {url:f.image};throw new Error('Unexpected ERP fixture action '+options.action);};
    f.ms=mountMiaoshouPageTools(shadow.querySelector('#miaoshou'),{request:f.request});
    f.errors=Array.from({length:25},(_,index)=>({sourceItemId:String(9007199254740995001n+BigInt(index)),reason:index%2?'实际模拟保存失败：商品状态已变化':'实际模拟保存失败：页面返回拒绝更新'}));
    f.ml=mountMercadoTools(shadow.querySelector('#mercado'),{request:async options=>{f.calls.push(structuredClone(options));if(options.action==='state')return {captured:true,total:25,config:f.config,errors:f.errors,progress:{running:false,total:25,processed:25,success:0,failed:25}};if(options.action==='saveConfig'){f.config=options.config;return options.config;}throw new Error('Unexpected Mercado fixture action '+options.action);}});
  });
  await page.getByText('共 30 件',{exact:true}).waitFor();
  const dialog=()=>page.locator('dialog[open]');
  const close=async selector=>{await dialog().locator(selector).click();await dialog().waitFor({state:'detached'}).catch(async()=>{await dialog().waitFor({state:'hidden'});});};
  async function check(name,{long=false}={}){
    const initialFocus={
      'miaoshou-delete':'[data-ms-action=cancel]','miaoshou-offsale':'[data-ms-action=cancel]',
      'miaoshou-duplicates':'[data-ms-strategy]','miaoshou-export':'[data-ms-action=export-current]',
      'miaoshou-ai-title':'[data-ms-ai-region]','mercado-prompt':'[aria-label="关闭并保存"]','mercado-errors':'[data-copy]'
    }[name];
    if(initialFocus)assert.equal(await dialog().locator(initialFocus).evaluate(node=>node.matches(':focus')),true,name+' preserves original initial focus');
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:width===390?844:1000});
      await dialog().evaluate(node=>{node.querySelector('.native-dialog-body').scrollTop=0;});
      const before=await dialog().evaluate(node=>{
        const box=element=>{const rect=element.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,bottom:rect.bottom};},body=node.querySelector('.native-dialog-body');
        return {dialog:box(node),head:box(node.querySelector('.native-dialog-head')),foot:box(node.querySelector('.native-dialog-foot')),body:box(body),bodyScrollHeight:body.scrollHeight,bodyClientHeight:body.clientHeight,background:getComputedStyle(node).backgroundColor,titleColor:getComputedStyle(node.querySelector('h3')).color,textareaHeights:[...node.querySelectorAll('textarea')].map(input=>input.getBoundingClientRect().height),documentWidth:document.documentElement.scrollWidth};
      });
      assert.equal(before.background,'rgb(255, 255, 255)');assert.equal(before.titleColor,'rgb(23, 46, 82)');assert.equal(before.documentWidth,width);assert.ok(before.dialog.x>=0&&before.dialog.x+before.dialog.width<=width+1);assert.ok(before.foot.bottom<= (width===390?844:1000));
      const preview=dialog().locator('.ms-preview-wrap');
      if(await preview.count()){
        before.preview=await preview.evaluate(wrap=>{
          const body=wrap.closest('.native-dialog-body'),last=wrap.querySelector('tr th:last-child');
          wrap.scrollLeft=wrap.scrollWidth;
          const rect=last.getBoundingClientRect(),x=wrap.getBoundingClientRect().left;
          const metrics={bodyOverflow:body.scrollWidth-body.clientWidth,maxScroll:wrap.scrollLeft,
            lastVisible:rect.left>=x-1&&rect.right<=x+wrap.clientWidth+1,keyboard:wrap.tabIndex===0};
          wrap.scrollLeft=0;
          return metrics;
        });
        assert.ok(before.preview.bodyOverflow<=1,name+' scrolls only its table horizontally');
        assert.ok(before.preview.lastVisible&&before.preview.keyboard,name+' has a reachable last column');
        if(width===390)assert.ok(before.preview.maxScroll>0,name+' preserves column widths');
      }
      if(long)assert.ok(before.bodyScrollHeight>before.bodyClientHeight,name+' must scroll its body');
      if(name==='mercado-prompt')assert.ok(before.textareaHeights.every(height=>height>=140));
      if(name==='miaoshou-ai-title')assert.ok(before.textareaHeights.every(height=>height>=88));
      if(name==='miaoshou-ai-image')assert.ok(before.textareaHeights.every(height=>height>=110));
      await page.screenshot({path:path.join(reports,`erp-dialog-${name}-${width}.png`)});
      await dialog().evaluate(node=>node.querySelector('.native-dialog-body').scrollTop=1e8);
      const after=await dialog().evaluate(node=>({head:node.querySelector('.native-dialog-head').getBoundingClientRect().y,foot:node.querySelector('.native-dialog-foot').getBoundingClientRect().y,scrollTop:node.scrollTop}));
      assert.ok(Math.abs(after.head-before.head.y)<.1);assert.ok(Math.abs(after.foot-before.foot.y)<.1);assert.equal(after.scrollTop,0);
      result.dialogs.push({name,width,...before});
    }
    await page.setViewportSize({width:1440,height:1000});
  }
  await page.locator('[data-ms-row]').first().check();await page.locator('[data-ms-action=delete]').click();await check('miaoshou-delete');await close('[data-ms-action=cancel]');
  await page.locator('[data-ms-source=store]').click();await page.locator('[data-ms-row]').first().check();await page.locator('[data-ms-action=offsale]').click();await check('miaoshou-offsale');await close('[data-ms-action=cancel]');
  await page.evaluate(()=>{erpDialogFixture.products[1].title=erpDialogFixture.products[0].title;return erpDialogFixture.ms.refresh();});await page.locator('[data-ms-action=duplicate-mutation]').click();await check('miaoshou-duplicates');assert.equal(await dialog().locator('[data-ms-strategy]').inputValue(),'keep-one-per-shop');await close('[data-ms-action=cancel]');
  await page.locator('[data-ms-action=export]').click();await check('miaoshou-export');await close('[data-ms-action=cancel]');
  await page.locator('[data-ms-source=public]').click();await page.locator('[data-ms-action=ai-title]').click();await check('miaoshou-ai-title',{long:true});
  // Check the market after recording every layout. A business default mismatch
  // must still fail this script without hiding later narrow-screen regressions.
  result.titleRegion=await dialog().locator('[data-ms-ai-region]').inputValue();
  await close('[data-ms-ai-action=close]');
  await page.locator('[data-ms-single=ai-image]').first().click();await dialog().locator('[data-ms-ai-original]').first().waitFor();await check('miaoshou-ai-image',{long:true});
  await dialog().locator('[data-ms-ai-view=history]').click();await dialog().locator('.ms-ai-history-entry').nth(7).waitFor();await check('miaoshou-ai-history',{long:true});await dialog().locator('[data-ms-history-search]').fill('Actual');assert.equal(await dialog().locator('[data-ms-history-search]').evaluate(input=>input.matches(':focus')&&input.selectionStart===6),true);await close('[data-ms-ai-action=close]');
  await page.locator('[data-mercado-action=config]').click();await check('mercado-prompt');await dialog().locator('[name=mercadoBrandName]').fill('Chosen brand');await dialog().locator('[name=customPrompt]').fill('Actual edited instructions');await dialog().locator('[aria-label="关闭并保存"]').click();await dialog().waitFor({state:'detached'});assert.equal(await page.evaluate(()=>erpDialogFixture.config.mercadoBrandName),'Chosen brand');assert.equal(await page.evaluate(()=>erpDialogFixture.config.customPrompt),'Actual edited instructions');
  await page.locator('[data-mercado-action=errors]').click();await check('mercado-errors',{long:true});assert.equal(await dialog().locator('tbody tr').count(),20);await dialog().locator('[data-expand]').click();assert.equal(await dialog().locator('tbody tr').count(),25);assert.equal(await dialog().locator('.native-dialog-body').count(),1);await close('[data-close]');
  assert.equal(await page.evaluate(()=>erpDialogFixture.calls.some(call=>['generateTitle','generateImage','generateStudio','delete','offsale','saveTitles','replaceImages','writeHistory'].includes(call.action))),false);
  assert.deepEqual(result.unexpectedRequests,[]);assert.deepEqual(result.pageErrors,[]);
  assert.equal(result.titleRegion,'US','original default region for this fixture');
  result.passed=true;
  await fs.writeFile(path.join(reports,'erp-dialogs-check.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,dialogs:result.dialogs.length,report:'reports/erp-dialogs-check.json'}));
}catch(error){result.failure={message:error.message,stack:error.stack};await fs.writeFile(path.join(reports,'erp-dialogs-check.json'),JSON.stringify(result,null,2));throw error;}
finally{await browser.close();}
