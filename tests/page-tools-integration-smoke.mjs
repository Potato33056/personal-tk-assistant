import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const dist=path.resolve(process.argv[2]||'dist'),reports=path.resolve('reports'),profile=path.join(reports,'native-tools-extension-'+Date.now());
const report={realNetworkRequests:0,realStore:false,realWrites:false,realAI:false,checks:[],errors:[]};
const seller='https://seller-th.tiktok.com',sellerId='7496314056348436617',id='1737519993283206281';
let context;
try{
  context=await chromium.launchPersistentContext(profile,{executablePath:testChromeExecutable(reports),headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+dist,'--load-extension='+dist,'--enable-unsafe-extension-debugging'],viewport:{width:1440,height:900}});
  let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){const cdp=await context.newCDPSession(context.pages()[0]);await cdp.send('Extensions.loadUnpacked',{path:dist});worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');}
  const extensionId=new URL(worker.url()).hostname;
  await worker.evaluate(({sellerId,id})=>{
    const nativeFetch=self.fetch.bind(self);self.nativeOpportunityActions=[];self.affiliateIdentityMessages=0;
    chrome.runtime.onMessage.addListener(message=>{if(message?.type==='NATIVE_OPPORTUNITY_REQUEST')self.nativeOpportunityActions.push(message.options?.action);if(message?.type==='AFFILIATE_WORKSPACE_IDENTITY')self.affiliateIdentityMessages++;});
    self.fixtureCalls=[];self.fetch=async(address,init={})=>{
      const url=new URL(address);self.fixtureCalls.push({url:url.href,method:init.method||'GET'});
      if(url.protocol==='chrome-extension:'&&url.hostname===chrome.runtime.id)return nativeFetch(address,init);
      if(url.pathname==='/api/v3/seller/common/get')return Response.json({code:0,data:{seller:{seller_id:sellerId,shop_region:'TH',seller_type:2}}});
      if(url.pathname==='/api/v1/product/local/products/list')return Response.json({code:0,data:{total_product_count:1,products:[{product_id:id,product_name:'原生工具模拟商品',total_available_stock:10,categories:[{id:'77',name:'模型玩具',level:3}]}]}});
      if(url.pathname==='/api/v2/insights/seller/ttp/product/list')return Response.json({code:0,data:{items:[{meta:{product_id:id},stats:{impression_cnt:12,order_cnt:0}}]}});
      if(url.pathname==='/api/v1/product/oc/seller_product_opportunity/seller/lead/list')return Response.json({code:0,data:[],total_product_count:'0'});
      if(url.pathname==='/api/v1/product/product_creation/preload_all_categories')return Response.json({code:0,categories:[]});
      throw new Error('Blocked unexpected worker network: '+url.href);
    };
  },{sellerId,id});
  await context.route('https://**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===seller&&url.pathname==='/api/v1/product/local/product/get')return route.fulfill({json:{code:0,data:{product:{product_id:id,product_name:'原生工具模拟商品',images:[],sale_properties:[],description:''}}}});
    if(url.href==='https://shop.tiktok.com/us'){
      const card=(id,title)=>`<article class="flex-grow-0 h-auto"><a href="/view/product/${id}" class="P2-Regular"><h3>${title}</h3></a><span class="H2-Semibold">10</span><span class="P3-Regular">1.2K sold</span></article>`;
      return route.fulfill({contentType:'text/html; charset=utf-8',body:`<main>${card(11,'商城商品 1')}<div class="flex w-full"><button class="Headline-Semibold">View more</button></div></main><script>document.querySelector('button').onclick=()=>{document.querySelector('main').insertAdjacentHTML('beforeend',${JSON.stringify(card(12,'商城商品 2'))});document.querySelector('button').remove();};</script>`});
    }
    if(url.href==='https://www.shein.com.mx/pdsearch/Phone%20Case/')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<article class="product-card product-list__item"><a href="/case-p-31.html" data-id="31" data-title="希音商品" data-price="20" data-sales-label="2K+">Case</a></article>'});
    const supported=[seller,'https://www.fastmoss.com','https://www.tiktok.com','https://affiliate.tiktokshopglobalselling.com','https://affiliate-th.tiktok.com','https://seller.tiktokglobalshop.com'].includes(url.origin);
    if(supported&&route.request().isNavigationRequest()){
      const table=`<div id="product-table-container"><table><thead><tr><th>商品</th><th>销量</th></tr></thead><tbody><tr><td><input type="checkbox"><span data-id="product.manage.table.columns.id">ID: ${id}</span></td><td>0</td></tr></tbody></table></div><script>
        const table=document.querySelector('table');const root={};root.stateNode={current:root};const parent={return:root,memoizedProps:{rowKey:'product_id',data:[{product_id:'${id}',product_name:'原生工具模拟商品'}],rowSelection:{selectedRowKeys:[]},pagination:{current:1,pageSize:50,total:1}}};const fiber={return:parent,stateNode:table};root.child=parent;parent.child=fiber;table.__reactFiber$fixture=fiber;
      </script>`;
      const opportunity=`<div id="GEC-main"><table><tbody><tr><td>Actual native opportunity title</td><td><button type="button" class="core-btn" id="fixture-op-entry">Match</button></td></tr></tbody></table></div><script>
        self.nativeOpportunitySubmits=0;self.nativeOpportunityOpens=0;
        document.querySelector('#fixture-op-entry').onclick=()=>{self.nativeOpportunityOpens++;const drawer=document.createElement('div');drawer.className='core-drawer';drawer.innerHTML='<button type="button" class="core-drawer-close-icon">Close</button><table><tbody><tr><td><label class="core-checkbox">Select</label></td><td class="gs-table-cell-describe"><span class="arco-typography">Actual native matched product</span></td></tr></tbody></table><div class="core-drawer-footer"><button type="button" class="core-btn core-btn-primary">Submit</button></div>';document.body.append(drawer);drawer.querySelector('.core-drawer-close-icon').onclick=()=>drawer.remove();drawer.querySelector('.core-checkbox').onclick=event=>event.currentTarget.classList.add('core-checkbox-checked');drawer.querySelector('.core-btn-primary').onclick=()=>{self.nativeOpportunitySubmits++;drawer.remove();};};
      </script>`;
      const affiliate=/^affiliate[.-]/.test(url.hostname)||url.pathname.startsWith('/affiliate')?'<script>localStorage.setItem("ecom_seller_base_account_info",\'{"value":{"data":{"shop":{"shop_id":9007199254740993456,"region":"local-th"}}}}\');</script>':'';
      return route.fulfill({contentType:'text/html; charset=utf-8',body:'<title>工具离线验收</title><main>离线夹具，无实店。</main>'+(url.pathname==='/product/manage'?table:url.pathname==='/product/opportunity'?opportunity:'')+affiliate});
    }
    report.realNetworkRequests++;report.unexpectedUrls??=[];report.unexpectedUrls.push(url.href);return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto(seller+'/product/manage');
  const scriptAbi=await worker.evaluate(async url=>{
    const tab=(await chrome.tabs.query({})).find(tab=>tab.url===url),results=[];
    for(const args of [[undefined],[{nested:undefined}]])try{const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:value=>({hasNested:Object.hasOwn(value,'nested')}),args});results.push({accepted:true,result:result.result});}catch(error){results.push({accepted:false,error:error.message});}
    return results;
  },page.url());
  assert.equal(scriptAbi[0].accepted,false);assert.equal(scriptAbi[1].accepted,true);assert.equal(scriptAbi[1].result.hasNested,false);
  report.checks.push('actual Chrome scripting ABI rejects undefined argument values and strips nested undefined object fields, matching the Mercado fakeChrome regression harness');
  const tool=key=>page.locator(`[data-page-tool="${key}"]`);
  await tool('products').getByText('已选 0 件',{exact:true}).waitFor();
  const productTool=tool('products'),collapse=productTool.locator('.close-tool');
  assert.equal(await productTool.locator('.tool-head .tk-native-selection').innerText(),'已选 0 件');
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'),'false');
  assert.equal(await productTool.getByText('已选 0 件',{exact:true}).isVisible(),true);
  assert.equal(await productTool.locator('[data-native-exposure]').isVisible(),false);
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  await page.setViewportSize({width:390,height:844});
  for(const control of await productTool.locator('.close-tool, [role="switch"], .tk-native-actions button').all()){
    const box=await control.boundingBox();
    assert.ok(box && box.x>=0 && box.x+box.width<=391);
  }
  await page.setViewportSize({width:1440,height:900});
  report.checks.push('商品计数随工具条折叠保留，390px 下原生按钮与开关完整可见');
  assert.equal(await tool('products').getByRole('button',{name:'AI图片优化',exact:true}).isEnabled(),true);
  await tool('products').getByRole('button',{name:'清理无流量',exact:true}).click();
  await tool('products').getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();
  assert.equal((await worker.evaluate(()=>self.fixtureCalls)).some(call=>/deactivate|delete|edit/.test(new URL(call.url).pathname)),false);
  await tool('products').getByRole('button',{name:'AI图片优化',exact:true}).click();
  const frame=page.frameLocator('#tk-personal-page-root iframe');
  // Native intent opens the actual extension app and validates merchant products before exposing a generate action.
  await frame.getByRole('dialog').getByRole('heading',{name:'AI图片优化',exact:true}).waitFor();
  assert.equal(await frame.getByRole('dialog').getByText('原生工具模拟商品',{exact:false}).count()>0,true);
  await frame.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
  report.checks.push('real MAIN committed React selection, native tool, typed worker claim and actual app image dialog connected; no generation or product write');
  for(const [url,key,label] of [
    [seller+'/compass/marketing/product-rankings','rankings','导出Excel'],
    [seller+'/shoppable-videos/inspiration','videos','重新检测'],
    ['https://www.fastmoss.com/e-commerce/hotvideo','fastmoss','重新检测'],
    ['https://www.tiktok.com/@fixture_author','creator','加载更多']]){
    await page.goto(url);await tool(key).getByRole('button',{name:label,exact:true}).waitFor();
    assert.equal(await tool(key).getByText('页面工具已识别；业务尚未接通',{exact:true}).count(),0);
    report.checks.push(key+' actual dynamic module mounted through extension resources and real worker listener');
  }
  await page.goto(seller+'/product/opportunity');
  const opportunities=tool('opportunities');await opportunities.locator('[data-native-op-action=start]').waitFor();
  assert.equal(await opportunities.locator('[data-native-op-number=startNum]').inputValue(),'1');
  for(const toggle of ['qps','precision','keyword','repeat'])assert.equal(await opportunities.locator('[data-native-op-toggle='+toggle+']').isChecked(),false);
  await page.locator('[data-native-op-row=single]').waitFor();assert.equal(await page.locator('[data-native-op-row=collect]').count(),0);
  await opportunities.locator('[data-native-op-action=settings]').click();
  assert.equal(await opportunities.locator('[data-native-op-setting=count]').inputValue(),'20');assert.equal(await opportunities.locator('[data-native-op-setting=time]').inputValue(),'0');
  assert.equal(await opportunities.locator('[data-native-op-setting=ai]').isChecked(),true);assert.equal(await opportunities.locator('[data-native-op-setting=singleTb]').isChecked(),true);assert.equal(await opportunities.locator('[data-native-op-setting=singleGather]').isChecked(),false);
  await opportunities.locator('[data-native-op-action=cancel-settings]').click();
  await page.locator('[data-native-op-row=single]').click();
  await opportunities.getByText('提报完成，成功自动提报1个商品',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>self.nativeOpportunitySubmits),1);
  const actions=await worker.evaluate(()=>self.nativeOpportunityActions);assert.ok(actions.includes('begin'));assert.ok(actions.includes('mark'));assert.ok(actions.includes('result'));assert.ok(actions.includes('finish'));assert.equal(actions.includes('brand'),false);assert.equal(actions.includes('collect'),false);
  const stored=await worker.evaluate(()=>chrome.storage.local.get(null));assert.equal(Object.keys(stored).some(key=>key.startsWith('native-opportunity-pending:')),false);
  report.checks.push('native opportunity actual WAR/MAIN snapshot and source defaults: row native Submit is authorized through durable typed begin/mark/result/finish once; default keyword=false causes zero brand/AI requests');
  await opportunities.locator('[data-native-op-action=open-collect]').click();
  const collectFrame=page.frameLocator('#tk-personal-page-root iframe');await collectFrame.locator('.opportunity-collect-menu[open]').waitFor();
  assert.ok(await collectFrame.locator('[data-nav=opportunities]').getAttribute('aria-current'));
  assert.equal((await worker.evaluate(()=>self.nativeOpportunityActions)).filter(action=>action==='collect').length,0);
  assert.equal((await worker.evaluate(()=>self.fixtureCalls)).some(call=>/91miaoshou|chat\/completions|generativelanguage|image[_/-]?generate/.test(call.url)),false);
  report.checks.push('native openCollect opens the actual opportunities app and highlights its collection menu without sending collection or own-AI requests');
  assert.equal(await collectFrame.getByLabel('极光平台公告横幅').count(),0);
  const [operationsPage]=await Promise.all([context.waitForEvent('page'),collectFrame.locator('#workspace-nav').getByRole('button',{name:'TK运营中心',exact:true}).click()]);
  operationsPage.on('pageerror',error=>report.errors.push(error.message));
  await operationsPage.waitForURL(`chrome-extension://${extensionId}/app.html?view=account`);
  await operationsPage.getByRole('heading',{name:'个人中心',exact:true}).waitFor();
  await operationsPage.locator('[data-ops-action=website]').waitFor();
  const operations=operationsPage.locator('[data-operations-workspace]');
  await operations.waitFor();
  assert.ok(await operations.evaluate(node=>node.ownerDocument.querySelector('link[href="operations-workspace.css"]').sheet));
  assert.ok(await collectFrame.locator('[data-nav=opportunities]').getAttribute('aria-current'));
  assert.notEqual((await worker.evaluate(()=>chrome.storage.local.get('preferences'))).preferences?.view,'operations');
  await operationsPage.close();
  await collectFrame.locator('[data-nav="updates"]').click();
  const version=await worker.evaluate(()=>chrome.runtime.getManifest().version);
  await collectFrame.getByText('星轨 v'+version,{exact:true}).waitFor();
  await collectFrame.locator('.version-card').getByText(/希音跳转后自动回填入箱/).waitFor();
  const authorAccess=await worker.evaluate(()=>({
    permissions:chrome.runtime.getManifest().host_permissions.filter(rule=>rule.includes('91jiguang')),
    requests:self.fixtureCalls.filter(call=>new URL(call.url).hostname.endsWith('.91jiguang.com'))
  }));
  assert.deepEqual(authorAccess,{permissions:[],requests:[]});
  report.checks.push('without an address the merchant drawer opens 个人中心 in a separate tab without changing the current view; bundled 星轨 updates need no author requests or permissions');
  await page.locator('#tk-personal-page-root .close').click();
  const beforeAffiliate=await worker.evaluate(()=>self.fixtureCalls.length);
  const affiliateIdentity=()=>worker.evaluate(async url=>{
    const tab=(await chrome.tabs.query({})).find(tab=>tab.url===url);
    const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:async()=>{
      const tools=await chrome.runtime.sendMessage({type:'GET_PAGE_TOOLS'});
      return chrome.runtime.sendMessage({type:'AFFILIATE_WORKSPACE_IDENTITY',contextEpoch:tools.epoch});
    }});return result.result;
  },page.url());
  const affiliateShop='9007199254740993555',affiliateGlobal='https://affiliate.tiktokshopglobalselling.com';
  await page.goto(affiliateGlobal+'/connection?shop_id='+affiliateShop+'&shop_region=local-uk&keep=fixture&jufeng_auto_open=1#anchor');
  const affiliate=tool('affiliate'),affiliateDialog=affiliate.locator('dialog');
  await affiliateDialog.waitFor();await affiliate.locator('[data-affiliate-region]').filter({hasText:'GB'}).waitFor();
  const explicit=await affiliateIdentity();assert.deepEqual(explicit,{ok:true,data:{shopId:affiliateShop,shopRegion:'GB',sellerKey:affiliateShop+'GB'}});
  assert.equal(new URL(page.url()).searchParams.has('jufeng_auto_open'),false);assert.equal(new URL(page.url()).searchParams.get('keep'),'fixture');assert.equal(new URL(page.url()).hash,'#anchor');
  assert.equal(await affiliate.locator('.tool-head').count(),0);assert.equal(await page.locator('#tk-personal-page-root [data-open-main]').count(),0);
  const drawerBox=await affiliateDialog.boundingBox();assert.ok(Math.abs(drawerBox.width-1440*.9)<2&&Math.abs(drawerBox.x+drawerBox.width-1440)<2&&Math.abs(drawerBox.height-900)<2);
  assert.equal(await page.evaluate(()=>document.documentElement.style.overflow),'hidden');
  await affiliate.locator('[data-affiliate-open]').evaluate(node=>node.dataset.fixtureStable='original-entry');
  const readsAfterIdentity=await worker.evaluate(()=>self.affiliateIdentityMessages);
  await page.waitForTimeout(1600);
  assert.equal(await affiliate.locator('[data-affiliate-open]').getAttribute('data-fixture-stable'),'original-entry');assert.equal(await affiliate.locator('dialog[open]').count(),1);assert.equal(await worker.evaluate(()=>self.affiliateIdentityMessages),readsAfterIdentity);
  await page.screenshot({path:path.join(reports,'affiliate-workspace-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  const mobileDrawer=await affiliateDialog.boundingBox();assert.ok(Math.abs(mobileDrawer.width-390*.9)<2&&Math.abs(mobileDrawer.x+mobileDrawer.width-390)<2&&Math.abs(mobileDrawer.height-844)<2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await page.screenshot({path:path.join(reports,'affiliate-workspace-mobile.png')});
  await page.setViewportSize({width:1440,height:900});
  report.checks.push('affiliate actual typed MAIN identity prioritizes explicit URL long shop ID/LOCAL-UK→GB; auto-open consumes only its parameter, preserves query/hash and keeps one stable 90% drawer without remount/poll loop or generic header');
  await affiliate.locator('[data-affiliate-collapse]').click();assert.equal(await affiliateDialog.isVisible(),false);assert.equal(await page.evaluate(()=>document.documentElement.style.overflow),'');
  const entryBox=await affiliate.locator('[data-affiliate-open]').boundingBox();await page.mouse.move(entryBox.x+20,entryBox.y+15);await page.mouse.down();await page.mouse.move(entryBox.x+115,entryBox.y-55,{steps:6});await page.mouse.up();
  const movedEntry=await affiliate.locator('[data-affiliate-open]').boundingBox();assert.ok(Math.abs(movedEntry.x-entryBox.x)>50);assert.equal(await affiliateDialog.isVisible(),false);
  await affiliate.locator('[data-affiliate-open]').click();await affiliateDialog.waitFor();await page.keyboard.press('Escape');assert.equal(await affiliateDialog.isVisible(),false);
  report.checks.push('affiliate floating entry really drags without opening on pointer release; click reopens, collapse/Escape restore scroll and keep the original shell');
  await page.goto('https://affiliate-th.tiktok.com/connection');await tool('affiliate').locator('[data-affiliate-open]').waitFor();
  const native=await affiliateIdentity();assert.deepEqual(native,{ok:true,data:{shopId:'9007199254740993456',shopRegion:'TH',sellerKey:'9007199254740993456TH'}});
  await tool('affiliate').locator('[data-affiliate-open]').click();await tool('affiliate').locator('[data-affiliate-region]').filter({hasText:'TH'}).waitFor();assert.equal(await tool('affiliate').getByRole('alert').count(),0);
  await page.goto(affiliateGlobal+'/connection');await tool('affiliate').locator('[data-affiliate-open]').waitFor();assert.deepEqual(await affiliateIdentity(),{ok:true,data:null});
  await tool('affiliate').locator('[data-affiliate-open]').click();await tool('affiliate').getByRole('heading',{name:'还没有读到当前 Affiliate 店铺信息',exact:true}).waitFor();
  await page.goto('https://seller.tiktokglobalshop.com/affiliate/dashboard?shop_id='+affiliateShop+'&shop_region=TH');await tool('affiliate').locator('[data-affiliate-open]').waitFor();assert.equal((await affiliateIdentity()).data.shopId,affiliateShop);assert.equal(await page.locator('#tk-personal-page-root [data-open-main]').count(),0);
  assert.equal(await worker.evaluate(()=>self.fixtureCalls.length),beforeAffiliate);
  report.checks.push('affiliate local native storage preserves a bare >2^53 shop ID, global missing identity stays unknown, seller /affiliate alias uses the special shell; identity and shell make zero author/ERP/provider HTTP requests');
  await page.goto('https://shop.tiktok.com/us');
  const exporter=tool('public-export');
  await exporter.getByLabel('采集上限').fill('2');
  await exporter.getByRole('button',{name:'采集 US 站首页商品',exact:true}).click();
  await exporter.getByText(/已采集并存储 2 条商品数据/).waitFor();
  assert.equal(await page.locator('#tk-personal-page-root [data-open-main]').count(),0);
  page.once('dialog',dialog=>dialog.dismiss());
  const [download]=await Promise.all([page.waitForEvent('download'),exporter.getByRole('button',{name:'导出数据',exact:true}).click()]);
  assert.match(download.suggestedFilename(),/^products-normal-.*\.csv$/);
  const csv=await fs.readFile(await download.path(),'utf8');
  assert.match(csv,/"商品ID","商品标题"/);assert.match(csv,/"12","商城商品 2".*"1200"/);
  await exporter.getByText(/已导出 2 件/).waitFor();
  await page.goto('https://www.shein.com.mx/pdsearch/Phone%20Case/');
  await exporter.getByRole('button',{name:'采集数据',exact:true}).click();
  await exporter.getByText(/已采集并存储 1 条商品数据/).waitFor();
  assert.match(await exporter.textContent(),/本地 1 件 · 已导出 0 件/);
  report.checks.push('actual MV3 routes mount public TikTok country-home and SHEIN search collection, load one more TikTok page and download the parsed CSV');
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(reports,'page-tools-mobile.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(report.errors,[]);assert.equal(report.realNetworkRequests,0,JSON.stringify(report.unexpectedUrls));
  await fs.writeFile(path.join(reports,'page-tools-integration-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context?.close();}
