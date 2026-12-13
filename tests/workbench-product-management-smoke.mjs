// Render the actual ERP panel and both product controllers. Only the Chrome
// transport is a fixture. No browser profile, seller, AI or ERP is contacted.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='https://xinggui-workbench.invalid';
const reports=path.resolve('reports');
await fs.mkdir(reports,{recursive:true});
const report={passed:false,simulated:true,realWrites:false,externalRequests:[],errors:[],screenshots:[],checks:[]};

function caseThumbnail(i){
  const [paper,paint,accent]=[
    ['#f9e8e9','#f6bbd1','#94385d'],['#eee6f8','#a99bd8','#faf9ff'],
    ['#e0f0ea','#518b7a','#bcdfcf'],['#f5ecdf','#d29462','#f7dcaa'],
    ['#e3ebf8','#3d5f8e','#b4d5ff'],['#fae5e0','#ffdfd5','#ce4155']
  ][i];
  const pattern=[
    '<path d="M-5 56Q44 80 102 12M2 78Q59 97 109 29M3 99Q66 120 116 50" stroke-width="10" fill="none"/>',
    '<path d="M50 41l3 11 10 3-10 3-3 11-3-11-10-3 10-3zM63 73l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    '<circle cx="50" cy="68" r="16" stroke-width="2.5" fill="none"/><path d="M50 88v6" fill="none" stroke-width="3"/>',
    '<path d="M10-26l86 86M10-12l86 86M10 2l86 86M10 16l86 86M10 30l86 86M10 44l86 86M10 58l86 86M10 72l86 86" stroke-width="6"/>',
    '<path d="M20 0h60v40L20 70z"/><circle cx="51" cy="72" r="11" stroke-width="2" fill="none"/>',
    '<path d="M40 71l10-21 11 17" stroke="#458d65" fill="none" stroke-width="2"/><circle cx="40" cy="72" r="8"/><circle cx="60" cy="67" r="8"/>'
  ][i];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 120">
    <defs><clipPath id="case"><rect x="22" y="10" width="56" height="100" rx="12"/></clipPath>
      <linearGradient id="shine" x2=".85" y2="1"><stop stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect width="100" height="120" fill="`+paper+`"/>
    <g transform="rotate(14 50 60)">
      <rect x="25" y="14" width="56" height="100" rx="12" fill="#182335" opacity=".15"/>
      <g clip-path="url(#case)"><rect width="100" height="120" fill="`+paint+`"/>
        <g fill="`+accent+`" stroke="`+accent+`">`+pattern+`</g>
        <rect width="100" height="120" fill="url(#shine)"/>
      </g>
      <rect x="22" y="10" width="56" height="100" rx="12" fill="none" stroke="#233551" stroke-opacity=".3" stroke-width="2"/>
      <rect x="26" y="14" width="27" height="27" rx="8" fill="#f0f3f8" opacity=".85"/>
      <g fill="#192840" stroke="#f5f7fa"><circle cx="34" cy="22" r="6"/><circle cx="45" cy="27" r="6"/><circle cx="34" cy="33" r="6"/></g>
    </g></svg>`;
}

function installFixture(){
  const firstVisit=new URL(location.href).searchParams.has('firstVisit');
  const account={accountId:'fixture-mx',accountName:'墨西哥站 · 模拟账号',identityKnown:true};
  const shop={id:'shop-mx',name:'墨西哥模拟店',site:'MX'};
  const inbox=['波纹防摔手机壳','星光透明手机壳','磨砂硅胶手机壳','编织腕带手机壳','拼色磁吸手机壳','樱桃印花手机壳'].map((title,i)=>{
    const sourceId=String(81001206-i);
    return {
      id:String(360810006-i),title,sourceId,source:'SHEIN',site:'MX',currency:'MXN',
      itemUrl:'https://www.shein.com.mx/p-p-'+sourceId+'.html',image:location.origin+'/product-'+i+'.svg',
      price:['53.81','79.00','59.90','64.80','89.90','56.80'][i],stock:[1280,936,2016,574,1690,806][i],
      listingTime:'2026-12-12 17:'+String(18-2*i).padStart(2,'0')+':00',
      titleSites:['MX'],imageTargets:[{site:'MX',shopId:shop.id,shopName:shop.name}],shopId:shop.id,shopName:shop.name
    };
  });
  if(firstVisit)inbox.length=0;
  const store=inbox.slice(0,3).map((item,i)=>({...item,id:'173751999328320628'+i,platformItemId:'173751999328320628'+i,sales:30-i}));
  const products=inbox.map(({id,sourceId,title,image,itemUrl},i)=>({
    id:'task-'+i,sid:sourceId,erpId:id,title,image,sourceUrl:itemUrl,accountId:account.accountId,
    status:['collected','saved_verified','collected','saved_verified','needs_review','published'][i],
    verified:i===1||i===3,collected:true,template:['TPU','透明','硅胶','编织','磁吸','印花'][i],
    latestVerifiedModels:i===1?['iPhone 17 Pro']:i===3?['iPhone 17']:[],
    updatedAt:Date.parse('2026-12-12T17:18:00+08:00')-120000*i
  }));
  const run={
    id:'MX-1212-03',workflow:'collect',status:'incomplete',quantity:3,remaining:0,
    updatedAt:Date.now(),collectionClosed:true,collectionAwaitingSince:Date.now()-10000,
    progress:{selected:3,processed:3,succeeded:2,review:0,skipped:0,collection:{verified:2}},
    collectionQuota:{target:3,success:2,shortfall:1,allocating:1,active:0,claim:0,failed:0,available:0,unknown:0,existing:0}
  };
  const local={},listeners=new Set();
  const fixture=self.productFixture={starts:[],unexpected:[],reads:[],previews:[],navChanges:[]};
  const area={
    get:async keys=>keys==null?structuredClone(local):Object.fromEntries([keys].flat().filter(k=>k in local).map(k=>[k,local[k]])),
    set:async patch=>{
      const changes={};
      for(const [key,value] of Object.entries(patch)){
        if(key==='miaoshouNavCollapsed')fixture.navChanges.push(value);
        else if(!['xinggui.ui.theme','xinggui.ui.density'].includes(key))fixture.unexpected.push('save '+key);
        changes[key]={oldValue:local[key],newValue:value};local[key]=value;
      }
      for(const receive of listeners)receive(changes,'local');
    }
  };
  const success=data=>({ok:true,data:structuredClone(data)});
  async function sendMessage(message){
    const {type,action,payload,options}=message;
    if(type==='CONTEXT')return success({connected:true,platform:'miaoshou',epoch:3,url:'https://erp.91miaoshou.com/tiktok/collect_box'});
    if(type==='PANEL_STATE')return success(null);
    if(type==='MIAOSHOU_PAGE_REQUEST'&&['tiktok','store'].includes(options.source)){
      const rows=options.source==='store'?store:inbox;
      fixture.reads.push(options.source+'/'+options.action);
      if(options.action==='state')return success({account,groups:[],shops:[{shopId:shop.id,siteName:'墨西哥站',site:'MX',platformShopName:shop.name}]});
      if(options.action==='list')return success({products:rows,total:rows.length});
    }
    if(type==='WORKBENCH'){
      if(action==='state'){
        const {workbenchProductPage}=await import(location.origin+'/workbench-workspace.js');
        const page=workbenchProductPage(products,payload.query);
        const ids=(payload.selectedIds||[]).filter(id=>products.some(row=>row.id===id));
        return success({
          revision:1,queryKey:JSON.stringify([payload.query,ids]),connection:{erp:{...account,connected:true,shops:[shop]},source:{connected:true}},
          settings:{temporaryShop:shop.id,latestModels:['iPhone 16'],maxApiCalls:28,maxCallsPerProduct:3},
          catalog:[{name:'模拟工艺模板'}],
          products:page.rows,counts:page.counts,pageInfo:{page:page.page,pages:page.pages,total:page.matches.length,pageSize:page.pageSize},
          runs:firstVisit?[]:[run],currentRun:firstVisit?null:run,selection:{ids,readyIds:ids.filter(id=>products.find(row=>row.id===id)?.verified),pendingIds:[],issueIds:[]}
        });
      }
      if(action==='records'&&payload.runId===run.id&&fixture.detail){
        const collectionQuota={...run.collectionQuota,allocating:0,...fixture.detail.collectionQuota};
        return success({run:{...run,...fixture.detail,collectionQuota},events:[],calls:[],items:[]});
      }
      if(action==='records'&&payload.runId===run.id)return success({run,events:[],calls:[],items:[
        {sid:'81001207',title:'柔雾半透明手机壳',status:'needs_review',collectionSlot:'allocating',collectionCheck:'common_allocating',collectionPending:true,collectionStartedAt:run.collectionAwaitingSince},
        ...products.slice(0,2).map(item=>({sid:item.sid,title:item.title,status:'collected',collectionSlot:'success'}))
      ]});
      if(action==='previewPublish'&&payload.shop===shop.id){
        fixture.previews.push(structuredClone(payload));
        return success({shop:shop.name,shopId:shop.id,site:shop.site,token:'mock-preview',expiresAt:Date.now()+60000,
          products:products.filter(item=>payload.ids.includes(item.id)).map(item=>({...item,verifiedShopId:shop.id,targetCheck:'matched'}))});
      }
      if(action==='start'&&fixture.allowStart){
        fixture.allowStart=false;
        fixture.starts.push(structuredClone(payload));
        return success({accepted:true});
      }
    }
    fixture.unexpected.push([type,action||options?.action].join('/'));
    return {ok:false,error:'Unexpected request during product management fixture'};
  }
  self.chrome={
    runtime:{id:'workbench-fixture',getURL:file=>location.origin+'/'+file,getManifest:()=>({version:'0.2.118'}),onMessage:{addListener(){}},sendMessage},
    storage:{local:area,session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}
  };
}

const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(installFixture);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET'){
      report.externalRequests.push(url.href);return route.abort();
    }
    const thumb=url.pathname.match(/^\/product-([0-5])\.svg$/);
    if(thumb)return route.fulfill({contentType:'image/svg+xml',body:caseThumbnail(Number(thumb[1]))});
    const file=url.pathname.slice(1);
    if(!/^[a-z0-9-]+\.(?:js|css|json|html)$/.test(file))return route.fulfill({status:404});
    return route.fulfill({path:path.resolve('src',file)});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto(origin+'/app.html?panel=product-fixture&firstVisit');
  const scopeHint=page.locator('[data-wb=source-hint]');
  await scopeHint.filter({hasText:'新建采集'}).waitFor();
  assert.doesNotMatch(await scopeHint.innerText(),/改品/);
  await page.locator('[data-wb-collection=records]').click();
  await page.getByText(/点「新建采集」.*「更多」导入/).waitFor();
  assert.equal(await page.locator('[data-wb=records-panel] .wb-note').isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>[...productFixture.starts,...productFixture.unexpected]),[]);
  report.checks.push('First visit offers collection or record import without suggesting an unavailable row action');
  await page.goto(origin+'/app.html?panel=product-fixture');
  const tab=name=>page.locator('[data-wb-collection="'+name+'"]');
  const wb=action=>page.locator('[data-wb-action="'+action+'"]');
  const ms=action=>page.locator('[data-ms-action="'+action+'"]');
  const boxes=page.locator('[data-ms-row]:visible');
  const form=page.locator('[data-wb=start-form]');
  const start=page.locator('[data-wb=start]');
  const auto=page.locator('[data-wb=auto-edit]');
  const quantity=page.locator('[name=quantity]');
  const shop=page.locator('[data-wb=shop]');
  const task=id=>page.locator('[data-wb-row="task-'+id+'"]');
  const shot=async name=>{
    await page.mouse.move(1,1);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].filter(n=>n.getBoundingClientRect().height>0).map(n=>n.decode()));
    });
    const file='workbench-goods-'+name+'.png';
    await page.screenshot({path:path.join(reports,file),animations:'disabled'});report.screenshots.push(file);
  };
  async function theme(value,density='standard'){
    // A preference event from a second extension view. Avoid a toast over the captured rows.
    await page.evaluate(async ({value,density})=>{
      const count=productFixture.reads.length;
      await chrome.storage.local.set({'xinggui.ui.theme':value,'xinggui.ui.density':density});
      if(productFixture.reads.length!==count)throw new Error('Appearance change restarted a product read');
    },{value,density});
    await page.locator('html[data-xg-theme="'+value+'"][data-xg-density="'+density+'"]').waitFor({state:'attached'});
  }
  async function selectSource(name){
    await tab(name).click();
    await page.locator('[data-wb-collection="'+name+'"][aria-selected=true]').waitFor();
    if(name==='records')await task(0).waitFor();
    else await boxes.nth(name==='store'?2:5).waitFor();
    assert.equal(await page.locator('[data-wb-collection][aria-selected=true]').count(),1);
    assert.equal(await page.locator('[data-ms-row]:checked:visible,[data-wb-select]:checked:visible').count(),0);
  }
  async function checkLayout(label){
    const stats=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.main,[data-miaoshou-native],.wb-unified-products,dialog[open]')]
      .filter(n=>n.clientWidth>0).map(n=>({name:n.className||n.tagName,client:n.clientWidth,width:n.scrollWidth})));
    assert.ok(stats.every(n=>n.width<=n.client+1),label+': '+JSON.stringify(stats));
  }
  async function dispatch(mode,count){
    await start.waitFor();
    assert.equal(await start.isEnabled(),true,await start.getAttribute('title')||'Ready to submit fixture');
    if(mode!=='collect')assert.equal(await shop.inputValue(),'shop-mx');
    const prior=await page.evaluate(()=>{productFixture.allowStart=true;return productFixture.starts.length;});
    await start.click();
    await page.waitForFunction(prior=>productFixture.starts.length>prior,prior);
    await form.waitFor({state:'hidden'});
    const starts=await page.evaluate(()=>productFixture.starts);
    assert.equal(starts.length,prior+1);
    const payload=starts.at(-1);
    assert.equal(payload.workflow,mode);assert.equal(payload.quantity,count);
    assert.equal(payload.temporaryShop,mode==='collect'?undefined:'shop-mx');
    return payload;
  }

  await boxes.nth(5).waitFor();
  await page.waitForFunction(()=>/2\s*\/\s*3/.test(document.querySelector('[data-wb=current-task]')?.innerText));
  assert.equal(await page.locator('[data-nav=miaoshou-native]').innerText(),'商品管理');
  assert.equal(await page.locator('[data-wb-collection]:visible').count(),3);
  for(const [key,label] of [['tiktok','妙手采集箱'],['records','工作台商品'],['store','店铺商品']]){
    assert.ok((await tab(key).innerText()).includes(label));
  }
  assert.equal(await tab('tiktok').getAttribute('aria-selected'),'true');
  assert.match(await scopeHint.innerText(),/妙手 TikTok 未发布箱.*「改品」/);
  assert.equal(await form.isVisible(),false);
  assert.ok(!await ms('workbench').isVisible()||await ms('workbench').isDisabled(),'No implicit batch on empty selection');
  await checkLayout('inbox');await shot('light');
  await theme('dark');await shot('dark');await theme('light');
  report.checks.push('ERP app, three persistent sources, two confirmed out of three, light and dark');
  await wb('run-detail').click();
  const drawer=page.locator('dialog[open].wb-modal-drawer');
  await drawer.locator('.wb-task-summary').waitFor();
  const bounds=await drawer.boundingBox();
  assert.ok(bounds.width<=431&&Math.abs(bounds.x+bounds.width-1440)<=1,'Task details must stay docked to the right');
  assert.match(await drawer.locator('[aria-current=step]').innerText(),/入箱核验/);
  await drawer.locator('.wb-task-pending').getByText(/柔雾半透明手机壳/).waitFor();
  assert.match(await drawer.innerText(),/2\s*\/\s*3[\s\S]*核验中\s*1/);
  assert.doesNotMatch(await drawer.locator('.wb-task-summary').innerText(),/还差/);
  await drawer.locator('[data-wb-section=logs] summary').click();
  await checkLayout('task drawer');await shot('task');
  await page.setViewportSize({width:390,height:844});await checkLayout('narrow task drawer');
  await page.setViewportSize({width:1440,height:900});
  await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
  report.checks.push('Task details retain pending count and expandable log without leaving the list');

  // A fresh detail read can report a new outcome without stage text or a note.
  for(const [detail,expected] of [
    [{status:'running',collectionClosed:false,collectionQuota:{active:1}},/2\s*\/\s*3/],
    [{status:'incomplete',collectionQuota:{failed:1}},/2\s*\/\s*3[\s\S]*还差 1 件/],
    [{status:'finished',collectionQuota:{success:3,shortfall:0}},/3\s*\/\s*3[\s\S]*「工作台商品」.*「改品」/]
  ]){
    await page.evaluate(detail=>{productFixture.detail=detail;},detail);
    await wb('run-detail').click();
    await drawer.locator('.wb-task-summary').waitFor();
    assert.match(await drawer.locator('.wb-task-summary').innerText(),expected);
    assert.doesNotMatch(await drawer.innerText(),/后台继续查询|打开任务详情/);
    await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
  }
  await page.evaluate(()=>{productFixture.detail=null;});
  report.checks.push('Details without stage text distinguish active, closed shortfall and successful collection');

  const search=page.locator('[data-ms-search]');
  await search.fill('81001206');await search.press('Enter');
  assert.equal(await boxes.count(),1);
  await ms('reset').click();await boxes.nth(5).waitFor();
  await boxes.first().check();await boxes.nth(2).check();
  assert.doesNotMatch(await scopeHint.innerText(),/直接点「改品」/);
  await shot('selected');
  await ms('workbench').click();await start.waitFor();
  assert.match(await start.innerText(),/2/);
  await shot('confirm');
  await theme('dark','compact');
  assert.equal(await page.locator('[data-ms-row]:checked').count(),2);
  await shot('confirm-dark');
  await theme('light');
  await wb('close-create').click();await form.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>productFixture.starts.length),0);
  await ms('clear-selection').click();
  assert.equal(await page.locator('[data-ms-row]:checked').count(),0);
  report.checks.push('Inbox search and reset, two-item review, theme retention and cancellation without writing');

  await boxes.first().check();
  await selectSource('records');
  assert.match(await task(1).locator('[data-wb-action=edit-row]').innerText(),/再次改品/);
  assert.equal(await task(1).locator('[data-wb-action=preview-row]').isVisible(),true);
  assert.equal(await task(5).locator('[data-wb-action=edit-row]:enabled').count(),0);
  await checkLayout('records');await shot('records');
  await theme('dark');await shot('records-dark');await theme('light');
  const note=page.locator('[data-wb=records-panel] .wb-note');
  assert.deepEqual(await note.evaluate(el=>[getComputedStyle(el).fontSize,getComputedStyle(el).lineHeight]),['12px','18px']);
  for(const [filter,index,tip] of [['collected',0,/「改品」.*「批量改品」/],['ready',1,/「再次改品」.*「预览上架」/],
    ['review',4,/「处理问题」.*请勿重复采集/],['published',5,/「查看上架结果」/],['all',0,/「待改品」.*「待上架」/]]){
    await page.locator('[data-wb-filter="'+filter+'"]').click();
    await task(index).waitFor();
    assert.match(await note.innerText(),tip);
  }
  report.checks.push('Each workbench state suggests its own row action without changing eligibility');
  assert.equal(await page.locator('.wb-selection').isVisible(),false);
  await wb('more-tools').click();
  for(const id of ['templates','import','export'])assert.equal(await wb(id).isVisible(),true);
  await page.keyboard.press('Escape');
  const rowMenu=task(5).locator('[data-wb-action=more-row]');
  await rowMenu.click();
  await task(5).locator('[data-wb-action=remove-one]').click();
  const warning=page.locator('dialog[open]');
  assert.match(await warning.innerText(),/本机商品记录[\s\S]*不会删除妙手或店铺中的商品/);
  await page.keyboard.press('Escape');await warning.waitFor({state:'hidden'});
  await page.locator('[data-wb=model]').fill('iPhone 17 Pro');
  await task(1).waitFor();await task(3).waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-wb-row]').count(),1);
  await wb('reset-filters').click();await task(3).waitFor();
  await page.locator('[data-wb=search]').fill('360810003');
  await task(3).waitFor();await task(1).waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-wb-row]').count(),1);
  await wb('reset-filters').click();await task(1).waitFor();
  report.checks.push('Workbench model and ERP ID filters, overflow menus and local removal cancellation');
  const otherReady=page.locator('[data-wb-select="task-3"]');
  await otherReady.check();
  await task(1).locator('[data-wb-action=preview-row]').click();
  await page.locator('[data-wb-publish-shop]').selectOption('shop-mx');
  await wb('load-publish').click();await page.locator('[data-wb-confirm-text]').waitFor();
  assert.deepEqual(await page.evaluate(()=>productFixture.previews),[{ids:['task-1'],shop:'shop-mx'}]);
  await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal(await otherReady.isChecked(),true);await otherReady.uncheck();
  report.checks.push('Row preview excludes the separately checked item and cancellation preserves that selection');
  await page.locator('[data-wb-select="task-0"]').check();
  await page.locator('[data-wb-select="task-1"]').check();
  await page.locator('[data-wb-select="task-5"]').check();
  assert.match(await wb('edit-selected').innerText(),/批量改品 · 2 件/);
  assert.match(await page.locator('.wb-selection').innerText(),/已选 3 件[\s\S]*跳过 1 件/);
  await wb('edit-selected').click();
  const review=page.locator('[data-wb=edit-review]');
  await review.waitFor();
  assert.match(await review.innerText(),/已选\s*3\s*件/);
  assert.match(await review.innerText(),/实际处理\s*2\s*件/);
  assert.match(await review.innerText(),/跳过\s*1\s*件/);
  assert.match(await review.innerText(),/跳过\s*·\s*已上架/);
  assert.match(await review.innerText(),/妙手 ID 360810005/);
  assert.match(await review.innerText(),/再次改品/);
  assert.ok(await form.locator('[data-wb=repeat-note]').isVisible());
  await page.setViewportSize({width:390,height:844});await checkLayout('narrow mixed edit');
  await page.setViewportSize({width:1440,height:900});
  await shot('mixed');await wb('close-create').click();await form.waitFor({state:'hidden'});
  report.checks.push('Three task items, two eligible edits, one skipped with reason, no request on cancel');
  await selectSource('store');
  assert.doesNotMatch(await scopeHint.innerText(),/改品|新建采集/);
  assert.equal(await page.locator('[data-ms-single=workbench]:visible').count(),0);
  await checkLayout('store');await shot('store');
  await selectSource('tiktok');

  await page.setViewportSize({width:390,height:844});
  await checkLayout('narrow inbox');await shot('390');
  await selectSource('records');await checkLayout('narrow records');
  await selectSource('store');await checkLayout('narrow store');
  await selectSource('tiktok');
  await page.setViewportSize({width:1440,height:900});
  report.checks.push('Switching sources clears selection, published items are protected, store actions are separate, 390 px fits');

  await wb('new-collection').click();await form.waitFor();
  assert.equal(await quantity.evaluate(node=>node===document.activeElement),true);
  assert.equal(await auto.isChecked(),false);
  assert.equal(await shop.isVisible(),false);
  assert.equal(await form.locator('[data-wb=cost]').isVisible(),false);
  assert.match(await form.locator('[data-wb=mode-help]').innerText(),/本次不调用 AI/);
  assert.match(await form.locator('[data-wb=mode-help]').innerText(),/「工作台商品」.*「改品」/);
  assert.equal(await auto.getAttribute('aria-describedby'),'wb-mode-help');
  assert.equal(await quantity.getAttribute('aria-describedby'),'wb-quantity-help');
  await quantity.fill('3');await shot('collect');
  await auto.check();
  assert.equal(await shop.isVisible(),true);
  assert.match(await form.locator('[data-wb=ai-limits]').innerText(),/每批 28 次，每件 3 次/);
  assert.match(await form.locator('[data-wb=cost]').innerText(),/服务商账单/);
  await theme('dark');await shot('collect-edit-dark');
  await wb('create-templates').click();await page.locator('[data-wb-template-grid]').getByText('模拟工艺模板').waitFor();
  await page.keyboard.press('Escape');await page.locator('[data-wb-template-grid]').waitFor({state:'hidden'});
  await wb('prepare-settings').click();await page.locator('[data-wb-settings]').waitFor();
  await page.keyboard.press('Escape');await page.locator('[data-wb-settings]').waitFor({state:'hidden'});
  assert.equal(await auto.isChecked(),true);assert.equal(await quantity.inputValue(),'3');
  await theme('light');
  report.checks.push('Collect-only default, optional AI cost and limits, templates and settings preserve the draft');
  await wb('links').click();
  const link='https://www.shein.com.mx/p-p-1234567.html';
  const urls=form.locator('[name=urls]'),help=form.locator('[data-wb=link-summary]');
  assert.equal(await urls.evaluate(node=>node===document.activeElement),true);
  await urls.fill(link+'\n'+link+'?share=1\nhttps://example.invalid/not-shein');
  assert.match(await help.innerText(),/有效货源 1 件 · 重复 1 条 · 无效 1 条/);
  assert.match(await help.innerText(),/第 3 行/);
  await page.setViewportSize({width:390,height:844});await checkLayout('narrow links and auto edit');
  await page.setViewportSize({width:1440,height:900});await shot('links');
  await urls.fill(link+'\n'+link+'?share=1');
  assert.match(await help.innerText(),/有效货源 1 件 · 重复 1 条 · 无效 0 条/);
  const secondLink=link.replace('1234567','1234568');
  await urls.fill(link+'\n'+link+'?share=1\n'+secondLink);
  assert.match(await start.innerText(),/2 件/);
  await quantity.fill('1');assert.match(await start.innerText(),/1 件/);
  await quantity.clear();assert.match(await start.innerText(),/2 件/);
  await auto.uncheck();
  const specified=await dispatch('collect',2);
  assert.deepEqual(specified.urls,[link,secondLink]);
  await wb('new-collection').click();await wb('auto-source').click();
  assert.equal(await quantity.inputValue(),'3');
  assert.equal(await wb('auto-source').getAttribute('aria-pressed'),'true');
  report.checks.push('Specified links merge duplicates, flag invalid lines, support count overrides and preserve the separate auto-selection target');
  assert.equal(await shop.isDisabled(),true);
  await theme('dark','compact');assert.equal(await quantity.inputValue(),'3');await theme('light');
  const collect=await dispatch('collect',3);
  assert.deepEqual(collect.urls,[]);
  await wb('new-collection').click();await auto.check();await quantity.fill('8');
  const together=await dispatch('collect_edit',8);
  assert.deepEqual(together.urls,[]);
  report.checks.push('Both original collection workflows, one mock start each, no store passed for collect only');

  await boxes.first().check();await boxes.nth(2).check();
  await ms('workbench').click();
  const batch=await dispatch('edit',2);
  assert.deepEqual(batch.nativeItems.map(row=>row.id),['360810006','360810004']);
  await page.locator('[data-ms-single=workbench]').nth(1).click();
  const single=await dispatch('edit',1);
  assert.deepEqual(single.nativeItems.map(row=>row.id),['360810005']);
  assert.ok([...batch.nativeItems,...single.nativeItems].every(row=>row.accountId==='fixture-mx'&&!row.reason));
  await selectSource('records');
  await task(1).locator('[data-wb-action=edit-row]').click();
  assert.match(await review.innerText(),/妙手 ID 360810005/);
  assert.match(await form.locator('[data-wb=repeat-note]').innerText(),/旧的保存核验和上架确认失效/);
  assert.match(await start.innerText(),/再次改品/);
  await shot('repeat');
  const again=await dispatch('edit',1);
  assert.deepEqual(again.ids,['task-1']);
  assert.equal(again.nativeItems,undefined);
  report.checks.push('Batch, single inbox and repeat task edits bind exactly the intended IDs');

  await page.setViewportSize({width:1440,height:900});
  await page.locator('[data-nav=workbench-publish]').click();
  await task(1).waitFor();
  assert.equal(await page.locator('[data-wb-filter=ready]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-wb-select]').count(),2);
  await page.locator('[data-wb-filter=all]').click();
  await task(0).waitFor();
  await task(1).locator('[data-wb-select]').check();
  await task(3).locator('[data-wb-select]').check();
  await page.locator('#toast.visible').waitFor({state:'hidden',timeout:7500});
  for(const value of ['light','dark']){
    await theme(value);await checkLayout('publication '+value);
    assert.equal(await page.locator('[data-wb-select]:checked').count(),2);
    await shot('publish-'+value);
  }
  await wb('run-detail').click();await drawer.waitFor();
  await drawer.locator('.wb-stage-timeline').waitFor();
  await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
  await theme('light','compact');
  for(const width of [1366,1024,768,390,320]){
    await page.setViewportSize({width,height:720});await checkLayout('publication '+width);
  }
  await wb('preview-publish').click();
  assert.equal(await wb('load-publish').isDisabled(),true);
  await checkLayout('publication picker');await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-wb-select]:checked').count(),2);
  report.checks.push('ERP publication page retains two IDs across themes, task drawer, responsive resizing and picker cancellation');

  const result=await page.evaluate(()=>productFixture);
  assert.equal(result.starts.length,6);
  assert.deepEqual(result.navChanges,[false],'The single ERP route switch only saves the current navigation preference');
  assert.deepEqual(result.unexpected,[]);
  assert.deepEqual(report.externalRequests,[]);assert.deepEqual(report.errors,[]);
  report.passed=true;
}catch(error){
  report.failure=error.message;throw error;
}finally{
  await browser.close();
  await fs.writeFile(path.join(reports,'workbench-product-management-check.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}
