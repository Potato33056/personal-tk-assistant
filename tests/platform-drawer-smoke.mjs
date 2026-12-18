import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';
import {duohongOrders, makeDuohongOrderPage} from './fixtures/duohong-orders-page.mjs';
import {clickOrderAction} from './fixtures/duohong-list-actions.mjs';
import {addDrawerOrders, addContinuousOrders, checkContinuousOrders, checkMaterialDrawer, checkOrderGroups, waitForOrderLines} from './fixtures/duohong-material-drawer.mjs';

const reports = path.resolve('reports');
const duohong = 'https://fx.obrase.com';
const miaoshou = 'https://erp.91miaoshou.com';
const orderUrl = duohong + '/hpiApp/web-shell/home2.html#/orderV6';
const collectionUrl = miaoshou + '/tiktok/collect_box/items';
const sample = {id:'9007199254740993459', shopId:'s-mx', title:'蓝色水波纹样品 · '+ '非常长的离线商品标题'.repeat(7), source:'离线货源', site:'MX', time:'2026-12-03 14:32'};
const report = {checks:[], pageErrors:[], unexpectedRequests:[], realStore:false, paidRequests:0};
const calls = [];
let context;

function miaoshouResponse(pathname) {
  if (pathname === '/api/auth/account/getAccountInfo') return {result:'success', accountId:'fixture-mx', accountName:'Offline Account'};
  if (pathname.endsWith('/getAccountShopList')) return {result:'success', shopList:[{shopId:sample.shopId, siteName:'墨西哥', platformShopName:'离线店铺'}]};
  if (pathname.endsWith('/searchItemList')) return {result:'success', total:0, itemList:[]};
  if (pathname.endsWith('/searchCollectBoxDetail')) return {result:'success', total:1, detailList:[{
    collectBoxDetailId:sample.id, authShopId:sample.shopId, title:sample.title, source:sample.source,
    price:20, currency:'CNY', stock:0, sourceItemId:'1234567', sourceItemUrl:'https://www.shein.com.mx/p-p-1234567.html', gmtCreate:sample.time, collectBoxDetailShopList:[{site:sample.site, shopId:sample.shopId, shopName:'离线店铺'}]
  }]};
  return null;
}

const host = page => page.locator('#tk-personal-page-root');
async function openDrawer(page, view, beforeCount) {
  const entry = host(page).locator('[data-open-main]');
  await entry.click();
  const iframe = host(page).locator('iframe');
  await iframe.waitFor();
  assert.equal(await host(page).locator('iframe').count(), 1);
  assert.equal(await entry.getAttribute('aria-expanded'), 'true');
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForURL(url => url.protocol === 'chrome-extension:' && url.pathname === '/app.html');
  assert.equal(new URL(frame.url()).searchParams.get('view'), view);
  assert.equal(context.pages().length, beforeCount, 'opening the embedded app stays in the host tab');
  if (view === 'workbench-orders') await frame.locator('[data-dh="legacy"]').click();
  return frame;
}
async function closeDrawer(page, originalUrl, beforeCount) {
  await host(page).locator('.close').click();
  await host(page).locator('iframe').waitFor({state:'detached'});
  assert.equal(await host(page).locator('[data-open-main]').evaluate(node => node === node.getRootNode().activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.style.overflow), '');
  assert.equal(page.url(), originalUrl);
  assert.equal(context.pages().length, beforeCount);
}
async function checkTaskDrawer(page, panel, choice, narrow) {
  // Keep the installed host, extension frame and ERP binding. Seed only the
  // read responses in this disposable frame and reject any workbench writes.
  await panel.evaluate(async dark=>{
    if(dark)await chrome.storage.local.set({'xinggui.ui.theme':'dark','xinggui.ui.density':'compact'});
    const send=chrome.runtime.sendMessage.bind(chrome.runtime);
    const run={id:'sample-2-of-3',workflow:'collect',status:'incomplete',quantity:3,collectionClosed:true,
      updatedAt:Date.now(),collectionAwaitingSince:Date.now(),progress:{selected:3,processed:3,succeeded:2},
      collectionQuota:{target:3,success:2,shortfall:1,allocating:1,active:0,failed:0}};
    window.taskWrites=[];
    chrome.runtime.sendMessage=async message=>{
      if(message.type!=='WORKBENCH')return send(message);
      if(message.action==='state'){
        const {knownRevision,knownQueryKey,...payload}=message.payload;
        const response=await send({...message,payload});
        if(response.ok)Object.assign(response.data,{currentRun:run,runs:[run]});
        return response;
      }
      if(message.action==='records'&&message.payload.runId===run.id){
        if(window.holdRecord)await new Promise(resolve=>{window.releaseRecord=resolve;});
        return {ok:true,data:{run,events:[],calls:[],items:[{sid:'81001207',title:'模拟商品',status:'needs_review',collectionSlot:'allocating',collectionPending:true}]}};
      }
      window.taskWrites.push(message.action);
      return {ok:false,error:'Unexpected workbench action'};
    };
  },narrow);
  const launch=panel.locator('[data-wb-action=run-detail][data-id=sample-2-of-3]');
  const detail=panel.locator('dialog[open].wb-modal-drawer');
  const outer=host(page).locator('.close');
  await panel.locator(narrow?'html[data-xg-theme=dark][data-xg-density=compact]':'html[data-xg-theme=light]').waitFor();
  for(const via of ['pointer','Escape']){
    await launch.click();
    await detail.locator('.wb-task-summary').waitFor();
    assert.match(await detail.innerText(),/2\s*\/\s*3[\s\S]*核验中\s*1/);
    if(via==='pointer'){
      const xButton=detail.locator('.modal-close');
      await page.screenshot({path:path.join(reports,narrow?'task-drawer-narrow.png':'task-drawer-desktop.png')});
      const box=await xButton.boundingBox();
      // A DOM click inside the frame misses overlapping controls in the host.
      await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      assert.equal(panel.isDetached(),false,'Task X must not close the whole workbench');
    }else{
      await outer.waitFor({state:'hidden'});
      if(!narrow)await page.mouse.click(20,240); // host backdrop must not discard the frame
      await page.keyboard.press('Escape');
    }
    await detail.waitFor({state:'hidden'});
    await outer.waitFor({state:'visible'});
    await launch.waitFor();
    assert.match(await panel.locator('[data-wb=current-task]').innerText(),/2\s*\/\s*3/);
    assert.equal(await choice.isChecked(),true);
    assert.deepEqual(await panel.evaluate(()=>window.taskWrites),[]);
  }
  await panel.evaluate(()=>{window.holdRecord=true;});
  await launch.click();
  await panel.waitForFunction(()=>!!window.releaseRecord);
  await panel.locator('dialog[open].wb-modal .modal-close').click();
  await outer.waitFor({state:'visible'});
  await panel.evaluate(async()=>{
    window.releaseRecord();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  assert.equal(await panel.locator('dialog[open]').count(),0,'Late records must not reopen the dismissed task');
  assert.equal(await choice.isChecked(),true);
  assert.deepEqual(await panel.evaluate(()=>window.taskWrites),[]);
}
async function checkBounds(page, frame) {
  const size = page.viewportSize();
  const rect = await host(page).locator('.drawer').boundingBox();
  assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= size.width + 1 && rect.width >= size.width * .89);
  assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
}

try {
  await fs.mkdir(reports, {recursive:true});
  const temp = await fs.mkdtemp(path.join(reports, 'platform-drawer-'));
  const dist = path.resolve('dist');
  const extension = path.join(temp, 'extension');
  await fs.cp(dist, extension, {recursive:true});
  const manifestFile = path.join(extension, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
  assert.ok(!manifest.host_permissions.includes(duohong + '/*'), 'production retains optional access');
  // Match an installation after the user has allowed the optional origin. Only this profile receives the grant.
  manifest.host_permissions.push(duohong + '/*');
  await fs.writeFile(manifestFile, JSON.stringify(manifest));
  context = await chromium.launchPersistentContext(path.join(temp, 'chrome'), {
    executablePath:testChromeExecutable(reports), headless:true, ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except=' + extension, '--load-extension=' + extension, '--enable-unsafe-extension-debugging'],
    viewport:{width:1380,height:920}
  });
  context.setDefaultTimeout(20000);
  context.setDefaultNavigationTimeout(20000);
  context.on('page', page => page.on('pageerror', error => report.pageErrors.push(error.message)));
  await context.route('https://**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === miaoshou) {
      if (url.pathname.startsWith('/api/')) {
        const json = miaoshouResponse(url.pathname);
        if (json) { calls.push(url.pathname); return route.fulfill({json}); }
      } else if (route.request().isNavigationRequest()) {
        return route.fulfill({contentType:'text/html; charset=utf-8', body:'<!doctype html><title>妙手采集箱</title><main>离线采集箱</main>'});
      }
    }
    if (url.origin === duohong && url.pathname.startsWith('/fixture-artwork-')) {
      const name = url.pathname.endsWith('0.jpeg') ? 'image13.jpeg' : 'image12.jpeg';
      return route.fulfill({contentType:'image/jpeg', path:path.join(dist, 'workbench-assets', 'images', name)});
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({status:204});
    report.unexpectedRequests.push(url.origin+url.pathname);
    return route.abort();
  });
  let worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:2000}).catch(() => null);
  if (!worker) {
    const cdp = await context.newCDPSession(context.pages()[0]);
    await cdp.send('Extensions.loadUnpacked', {path:extension});
    worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  }
  assert.ok(await worker.evaluate(async origin => chrome.permissions.contains({origins:[origin+'/*']}), duohong));
  // Keep this UI test offline. A new profile would otherwise attempt the
  // regular phone-model catalog refresh on the first workbench visit.
  const seed=JSON.parse(await fs.readFile(path.join(dist,'workbench-assets','phone-models.json'),'utf8'));
  await worker.evaluate(seed=>chrome.storage.local.set({'workbench-phone-models-v1':{...seed,version:1,attemptedAt:Date.now()}}),seed);
  let scripts;
  for (let i=0; i<40; i++) {
    scripts=await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
    if (scripts.some(script => script.id === 'duohong-workbench-entry')) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(scripts.some(script => script.id === 'duohong-workbench-entry' && script.matches.includes(duohong+'/hpiApp/web-shell/home2.html*')));

  const secondOrders = structuredClone(duohongOrders);
  secondOrders[0][0]='987654321098765499';
  secondOrders[0][2][0][0]='第二标签专属子单';
  const [first, second, erp] = await Promise.all([context.newPage(),context.newPage(),context.newPage()]);
  for (const [page, orders] of [[first,duohongOrders], [second,secondOrders]]) {
    await page.route(duohong+'/hpiApp/web-shell/home2.html', route => route.fulfill({contentType:'text/html; charset=utf-8', body:makeDuohongOrderPage(orders)}));
    await page.goto(orderUrl);
  }
  await erp.goto(collectionUrl);
  const count = context.pages().length;
  let openedTabs = 0;
  context.on('page', () => openedTabs++);
  const frame = await openDrawer(first, 'workbench-orders', count);
  await frame.locator('[data-duohong-action=gallery]').click();
  await frame.getByRole('button',{name:'选择图库目录'}).click();
  await frame.getByText('请在浏览器侧栏点「选择文件夹」。').waitFor();
  assert.equal(await frame.locator('input[webkitdirectory]').count(),0);
  await frame.waitForFunction(() => chrome.extension.getViews().some(view =>
    view.location.pathname === '/design-directory.html' && view.document.readyState === 'complete'));
  // Substitute only the OS picker. Save the directory through the side panel's own module.
  await frame.evaluate(async encoded => {
    const views = chrome.extension.getViews();
    const panel = views.find(view => view.location.pathname === '/design-directory.html');
    if (!panel) throw new Error('未打开图库侧栏');
    const root = await panel.navigator.storage.getDirectory();
    const handle = await root.getDirectoryHandle('测试图库',{create:true});
    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    for (let i=0; i<24; i++) {
      const file = await handle.getFileHandle('设计稿'+i+'.jpeg',{create:true});
      const stream = await file.createWritable();
      await stream.write(bytes);
      await stream.close();
    }
    panel.showDirectoryPicker = async () => handle;
    panel.document.querySelector('button').click();
    const decode = window.createImageBitmap.bind(window);
    const firstImage = new Promise(resolve => { window.decodeFirstImage = resolve; });
    const blocked = new Promise(resolve => { window.resumeDecoding = resolve; });
    let started = 0;
    window.createImageBitmap = async (...args) => { await (++started === 1 ? firstImage : blocked); return decode(...args); };
  },(await fs.readFile(path.join(dist,'workbench-assets/images/image12.jpeg'))).toString('base64'));
  await frame.getByText('已选择「测试图库」。',{exact:true}).waitFor();
  await frame.getByText('可读取',{exact:true}).waitFor();
  await frame.getByRole('button',{name:'同步图库'}).click();
  await frame.getByText('「测试图库」正在分析 0 / 24 张',{exact:true}).waitFor();
  await frame.evaluate(() => window.decodeFirstImage());
  await frame.getByText('「测试图库」正在分析 1 / 24 张',{exact:true}).waitFor();
  await frame.evaluate(() => window.resumeDecoding());
  await frame.getByText('已同步 24 张图片。',{exact:true}).waitFor();
  assert.equal(context.pages().length,count);
  await frame.getByRole('button',{name:'从范围移除'}).click();
  await frame.getByText('尚未添加图库目录。').waitFor();
  // Drop a real OS directory through Chromium, without manufacturing a FileList.
  const diskGallery = path.join(temp, '本地图库');
  await fs.mkdir(diskGallery);
  await fs.copyFile(path.join(dist,'workbench-assets/images/image12.jpeg'), path.join(diskGallery,'花纹.jpeg'));
  const drop = await frame.locator('[data-library-drop]').boundingBox();
  const drag = await context.newCDPSession(first);
  const payload = {x:drop.x+drop.width/2, y:drop.y+drop.height/2, data:{items:[], files:[diskGallery], dragOperationsMask:1}};
  for (const type of ['dragEnter','dragOver','drop']) await drag.send('Input.dispatchDragEvent',{type,...payload});
  await drag.detach();
  await frame.getByText(/已选择「本地图库」/).waitFor();
  await frame.getByRole('button',{name:'同步图库'}).click();
  await frame.getByText('已同步 1 张图片。',{exact:true}).waitFor();
  report.checks.push('侧栏登记目录后同页可用；从磁盘拖入真实目录后，手动同步读到图片');
  await first.keyboard.press('Escape');
  const firstOrder = duohongOrders[0], secondChild=firstOrder[2][1];
  await waitForOrderLines(frame,0);
  await frame.locator('[data-order-line][data-child="1"]').waitFor();
  assert.ok((await frame.locator('body').innerText()).includes(firstOrder[0]));
  await second.bringToFront();
  const linked = await frame.evaluate(() => chrome.runtime.sendMessage({type:'DUOHONG_ORDERS', action:'read', payload:{}}));
  assert.ok(linked.ok, linked.error || linked.code);
  assert.equal(linked.data.orders[0].id, firstOrder[0], 'a background panel keeps its own source among two identical URLs');
  const scope = await frame.evaluate(() => chrome.runtime.sendMessage({type:'CONTEXT'}));
  assert.equal(scope.data.canReadProducts,false);
  await first.bringToFront();
  await clickOrderAction(frame,'line-draft',{child:1});
  const detail = frame.locator('[data-duohong-panel=entry] .dh-entry-line');
  await detail.getByText('SKU '+secondChild[1], {exact:false}).waitFor();
  assert.equal(await detail.count(),1);
  assert.ok((await detail.innerText()).includes(secondChild[2]));
  assert.ok(!(await detail.innerText()).includes(firstOrder[2][0][1]));
  await frame.locator('[data-entry-field="design"]').fill('已核对稿名');
  await frame.locator('[data-duohong-panel=entry] .modal-close').click();
  await checkBounds(first,frame);
  report.checks.push('多鸿同址双标签绑定各自的订单和 SKU，子单 2 的规格和预览独立；ERP 面板没有 TK 商家数据权限');

  // The host can embed the public application URL twice. Only the drawer opened by the extension should initialize.
  await first.evaluate(url => {
    const secondFrame = document.createElement('iframe');
    secondFrame.id='fixture-unattached-frame'; secondFrame.src=url; document.body.append(secondFrame);
  },frame.url());
  const unattached = await (await first.locator('#fixture-unattached-frame').elementHandle()).contentFrame();
  await unattached.getByText(/入口已失效/).waitFor({timeout:12000});
  const unauthorized=await unattached.evaluate(() => chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',action:'read',payload:{}}));
  assert.equal(unauthorized.ok,false);
  assert.equal(unauthorized.data,undefined);
  await first.locator('#fixture-unattached-frame').evaluate(node => node.remove());
  await closeDrawer(first, orderUrl, count);
  await first.setViewportSize({width:390,height:844});
  const reopened=await openDrawer(first,'workbench-orders',count);
  await waitForOrderLines(reopened,0);
  await reopened.getByText(firstOrder[2][0][0],{exact:true}).waitFor();
  await clickOrderAction(reopened,'line-draft',{child:1});
  assert.equal(await reopened.locator('[data-entry-field="design"]').inputValue(),'已核对稿名');
  await reopened.locator('[data-duohong-panel=entry] .modal-close').click();
  await first.locator('.dropDiv .product input').nth(1).evaluate(input=>{input.value='520005----7';});
  await reopened.locator('[data-duohong-action=read]').click();
  await waitForOrderLines(reopened,0);
  await clickOrderAction(reopened,'order-draft');
  assert.equal(await reopened.locator('[data-entry-field="design"]').nth(1).inputValue(),'','changed source code invalidates the former draft');
  await reopened.locator('[data-duohong-panel=entry] .modal-close').click();
  await checkBounds(first,reopened);
  await closeDrawer(first,orderUrl,count);
  report.checks.push('未登记的同址面板未取得订单，正式面板可在 390px 复开并恢复同一子单草稿，关闭归还焦点与滚动');

  await addContinuousOrders(first);
  const continuous = await openDrawer(first,'workbench-orders',count);
  await checkContinuousOrders(first, continuous, reports);
  await closeDrawer(first,orderUrl,count);
  report.checks.push('48 单、72 个子单在小屏与大屏连续滚动；全选和取消选择覆盖当前页，表头保持固定');
  await first.reload();
  await addDrawerOrders(first);
  for (const size of [{width:1920,height:869}, {width:1536,height:695}, {width:1080,height:540}, {width:390,height:844}, {width:1366,height:768}]) {
    await first.setViewportSize(size);
    const panel = await openDrawer(first, 'workbench-orders', count);
    await checkOrderGroups(first, panel, reports);
    if (size.width > 390 && size.width !== 1366) await checkMaterialDrawer(first, panel, reports);
    await closeDrawer(first, orderUrl, count);
  }
  await first.setViewportSize({width:1920,height:869});
  const persisted = await openDrawer(first,'workbench-orders',count);
  await persisted.locator('[data-list-field="factory"]').first().waitFor();
  await closeDrawer(first,orderUrl,count);
  report.checks.push('各尺寸在同一列表录单，长标题单行省略，悬停可读原文。单号下的旗标和买家留言独立换行，子单六项录单字段可见。');

  const secondPanel=await openDrawer(second,'workbench-orders',count);
  await waitForOrderLines(secondPanel,0);
  await secondPanel.getByText(secondOrders[0][2][0][0],{exact:true}).waitFor();
  assert.ok(!(await secondPanel.locator('body').innerText()).includes(firstOrder[0]));
  await second.evaluate(() => {location.hash='/fixture-not-orders';});
  await host(second).locator('iframe').waitFor({state:'detached'});
  assert.equal(await second.evaluate(()=>document.documentElement.style.overflow),'');
  assert.equal(await first.evaluate(()=>window.fixtureWrites),0);
  assert.equal(await second.evaluate(()=>window.fixtureWrites),0);
  report.checks.push('第二个多鸿页展示自己的订单，SPA 离开订单路由会卸载面板');

  await erp.bringToFront();
  for (let i=0; i<2; i++) {
    if(i===1)await erp.setViewportSize({width:390,height:844});
    const panel=await openDrawer(erp,'miaoshou-native',count);
    const row=panel.locator('.ms-personal-row').filter({hasText:sample.title});
    await row.waitFor();
    assert.equal(await panel.locator('[data-nav=workbench]').count(),0);
    assert.equal(await panel.locator('[data-ms-source=public]').count(),0);
    await panel.getByRole('heading',{name:'商品管理',level:1,exact:true}).waitFor();
    const tabs=panel.locator('[data-wb-collection]'),create=panel.locator('dialog[data-wb=create]');
    assert.deepEqual(await tabs.evaluateAll(nodes=>nodes.map(n=>n.dataset.wbCollection)),['tiktok','records','store']);
    for(const [id,label] of [['tiktok','妙手采集箱'],['records','工作台商品'],['store','店铺商品']]){
      const tab=panel.locator('[data-wb-collection='+id+']');
      assert.equal(await tab.isVisible(),true);
      assert.ok((await tab.innerText()).includes(label));
    }
    assert.equal(await create.isVisible(),false);
    assert.equal(await panel.locator('[data-wb-action=new-collection]').isVisible(),true);
    assert.equal(await panel.locator('[data-ms-action=workbench]').isDisabled(),true);
    if(i===0){
      assert.ok(!calls.some(pathname=>/getGroupList|getGroupIdAndDetailCountMap/.test(pathname)));
      await panel.locator('[data-wb-action=settings]').click();
      await panel.getByRole('heading',{name:'工作台设置',exact:true}).waitFor();
      await panel.locator('dialog[open] [data-wb-action=close-dialog]').first().click();
      await panel.locator('[data-wb-action=new-collection]').click();
      await create.getByRole('heading',{name:'新建采集',exact:true}).waitFor();
      assert.equal(await create.locator('[data-wb=auto-edit]').isChecked(),false);
      assert.equal(await create.locator('[data-wb=shop]').isVisible(),false);
      await create.locator('[data-wb=auto-edit]').check();
      assert.equal(await create.locator('[data-wb=shop]').isVisible(),true);
      await panel.locator('[data-wb-action=links]').click();
      await panel.locator('[name=urls]').fill('https://www.shein.com.mx/p-p-1234567.html\nhttps://www.shein.com.mx/p-p-1234567.html?share=1');
      assert.match(await panel.locator('[data-wb=link-summary]').innerText(),/有效货源 1 件 · 重复 1 条/);
      await panel.locator('[data-wb-action=auto-source]').click();
      await panel.locator('[name=urls]').waitFor({state:'hidden'});
      await create.locator('[data-wb=auto-edit]').uncheck();
      assert.equal(await panel.locator('[data-wb=shop]').isDisabled(),true);
      assert.match(await create.locator('[data-wb=mode-help]').innerText(),/本次不调用 AI/);
      await create.locator('[data-wb-action=close-create]').first().click();
      await create.waitFor({state:'hidden'});
      assert.equal(await panel.locator('[data-ms-action=workbench]').isDisabled(),true);
      assert.ok(await row.isVisible());
      await row.locator('[data-ms-row]').check();
      await panel.locator('[data-ms-action=workbench]').click();
      const review=create.locator('[data-wb=edit-review]');
      await review.waitFor();
      assert.equal(await panel.locator('[name=quantity]').inputValue(),'1');
      assert.match(await review.innerText(),/已选 1 件[\s\S]*实际处理 1 件/);
      assert.ok((await review.innerText()).includes(sample.id));
      assert.equal(await create.locator('[data-wb=create-fields]').isVisible(),false);
      await create.locator('[data-wb-action=close-create]').first().click();
      await create.waitFor({state:'hidden'});
      await panel.locator('[data-wb-collection=records]').click();
      await panel.locator('#wb-records').waitFor();
      assert.equal(await panel.locator('[data-wb=selected]').textContent(),'已选 0 件');
      assert.ok(await panel.locator('[data-wb-action=edit-selected]').isDisabled());
      assert.equal(await panel.locator('[data-ms-source=tiktok]').getAttribute('aria-selected'),'false');
      assert.equal(await panel.locator('[data-wb-collection=records]').getAttribute('aria-selected'),'true');
      assert.equal(await panel.locator('[data-wb-filter=all]').getAttribute('aria-selected'),'true');
      await panel.locator('[data-wb=search]').waitFor();
      await panel.getByText(/点「新建采集」.*「更多」导入/).waitFor();
      assert.equal(await panel.locator('#wb-records .wb-note').isVisible(),false);
      await panel.locator('[data-wb-action=new-collection]').click();
      assert.equal(await create.locator('[data-wb=auto-edit]').isChecked(),false);
      await create.locator('[data-wb=auto-edit]').check();
      assert.equal(await create.locator('[data-wb=shop]').isEnabled(),true);
      await create.locator('[data-wb-action=close-create]').first().click();
      await create.waitFor({state:'hidden'});
      await panel.locator('[data-wb-in-box]').click();
      await row.waitFor();
      assert.equal(await row.locator('[data-ms-row]').isChecked(),false);
      assert.equal(await panel.locator('[data-ms-action=workbench]').isDisabled(),true);
      await panel.locator('#wb-records .wb-note').waitFor({state:'hidden'});
      await panel.locator('[data-wb-collection=records]').click();
      await panel.locator('[data-wb-filter=ready]').click();
      await panel.getByText('暂无待上架商品',{exact:true}).waitFor();
      await panel.locator('[data-wb-action=recycle]').click();
      await panel.getByText('回收站暂无商品',{exact:true}).waitFor();
      await panel.locator('[data-wb-action=recycle]').click();
      await panel.locator('[data-ms-source=store]').click();
      await panel.getByText('共 0 件',{exact:true}).waitFor();
      assert.deepEqual(await panel.locator('[data-ms-shops]').evaluate(select=>Array.from(select.selectedOptions,option=>option.value)),[sample.shopId]);
      await panel.locator('[data-wb=tk-filters]').waitFor({state:'hidden'});
      for(const [view,label] of [['workbench-publish','上架管理'],['workbench-tasks','任务记录'],['miaoshou-native','商品管理']]){
        await panel.locator('[data-nav="'+view+'"]').click();
        await panel.getByRole('heading',{name:label,exact:true,level:1}).waitFor();
        assert.equal(await panel.locator('[data-nav=workbench-publish]').count(),1);
      }
      await row.waitFor();
      report.checks.push('三个来源并列可达，切换后清空本页选择。新建采集、自动改品、勾选改品核对、任务状态、回收站及上架管理均可操作');
    }else{
      for(const name of ['上架管理','商品管理']){
        await panel.getByRole('button',{name:'主菜单',exact:true}).click();
        await panel.getByRole('button',{name,exact:true}).click();
        await panel.getByRole('heading',{name,exact:true,level:1}).waitFor();
      }
      await row.waitFor();
    }
    assert.equal(await panel.locator('[data-ms-source=tiktok]').getAttribute('aria-selected'),'true');
    assert.equal(await panel.locator('.ms-personal-row').count(),1);
    const title=row.locator('.ms-product-title');
    assert.equal(await title.getAttribute('title'),sample.title);
    assert.ok(await title.evaluate(node=>node.scrollWidth>node.clientWidth&&getComputedStyle(node).textOverflow==='ellipsis'));
    assert.ok(await panel.locator('.wb-unified').evaluate(node=>node.scrollWidth<=node.clientWidth+1),'wide table scroll stays inside the list');
    for(const value of ['CNY 20','0',sample.time,'离线店铺'])await row.getByText(value,{exact:true}).waitFor();
    if(i===0)await panel.locator('.wb-unified').screenshot({path:path.join(reports,'miaoshou-unified-workbench.png')});
    const choice=row.locator('[data-ms-row]');
    await choice.click();
    // Re-read the selected checkbox after any in-place toolbar update or list repaint.
    await row.locator('[data-ms-row]:checked').waitFor();
    assert.deepEqual(JSON.parse(await choice.getAttribute('data-ms-row')),[sample.id,sample.shopId]);
    const previousSize=erp.viewportSize();
    if(i===0)await erp.setViewportSize({width:2560,height:1305});
    await checkTaskDrawer(erp,panel,choice,i===1);
    if(i===0)await erp.setViewportSize(previousSize);
    await row.locator('[data-ms-single=detail]').click();
    const fields=panel.locator('dialog[open] .ms-detail-values');
    for(const value of [sample.title,sample.id,sample.shopId,sample.site,sample.source,sample.time,'离线店铺','CNY','20','0']) {
      await fields.getByText(value,{exact:true}).waitFor();
    }
    await checkBounds(erp,panel);
    await closeDrawer(erp,collectionUrl,count);
  }
  report.checks.push('妙手内嵌任务详情在桌面和窄屏均能用鼠标及 Esc 关闭，保留工作台、勾选和 2/3 核验进度，无任务写入');
  assert.ok(calls.some(pathname=>pathname.endsWith('/getAccountInfo')));
  assert.ok(calls.some(pathname=>pathname.endsWith('/searchCollectBoxDetail')));
  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.unexpectedRequests,[]);
  assert.equal(openedTabs,0);
  report.checks.push('妙手原 TikTok 采集箱选中商品与详情的 ID、店铺及站点相符，窄屏重复打开始终留在原标签');
  report.calls=[...new Set(calls)];
  await fs.writeFile(path.join(reports,'platform-drawer-check.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
} finally {
  await context?.close();
}
