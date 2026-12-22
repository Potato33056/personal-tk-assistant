import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist');const reports=path.join(root,'reports');
await fs.mkdir(reports,{recursive:true});
const testingChrome=testChromeExecutable(reports);
const desktopAudit=process.argv.includes('--desktop-audit');
const desktopSweep=process.argv.includes('--desktop-sweep');
const ownCheckSmoke=process.argv.includes('--own-check');
const headed=desktopAudit||desktopSweep||process.argv.includes('--headed');
const report={startedAt:new Date().toISOString(),executable:testingChrome,dist,headed,realNetworkRequests:0,realShopLogin:false,tests:{},limitations:[]};
const manifest=JSON.parse(await fs.readFile(path.join(dist,'manifest.json'),'utf8'));
report.manifest={name:manifest.name,version:manifest.version,mv:manifest.manifest_version};
report.profile=path.join(reports,'chrome-extension-test-'+Date.now());
let context;
async function chooseSkuMode(frame,trigger,label){
  await trigger.click();
  const menu=frame.getByRole('listbox',{name:'价格模式选项',exact:true});
  await menu.getByRole('option',{name:label,exact:true}).click();
  await menu.waitFor({state:'hidden'});
  assert.equal((await trigger.innerText()).includes(label),true);
}
try {
  context=await chromium.launchPersistentContext(report.profile,{executablePath:report.executable,headless:!headed,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+dist,'--load-extension='+dist,'--enable-unsafe-extension-debugging',...(headed?['--start-maximized']:[])],viewport:desktopAudit?null:{width:1280,height:900}});
  const cdp=await context.newCDPSession(context.pages()[0]);report.browserVersion=await cdp.send('Browser.getVersion');
  const browserOwner=context.browser()||context._parent;
  report.browserOwnerType=browserOwner?.constructor?.name;
  const rootCdp=typeof browserOwner?.newBrowserCDPSession==='function'?await browserOwner.newBrowserCDPSession():null;
  report.browserRootSession=!!rootCdp;
  await context.route('https://**/*',route=>route.abort());
  let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  report.tests.cliFlagLoadedWorker=!!worker;
  if(!worker){try{report.cdpInstall=await cdp.send('Extensions.loadUnpacked',{path:dist});worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:8000}).catch(()=>null);}catch(error){report.cdpInstallError=error.message;}}
  report.tests.serviceWorkerLoaded=!!worker;
  if(!worker){
    const extensionsPage=await context.newPage();await extensionsPage.goto('chrome://extensions/');
    report.extensionsVisible=await extensionsPage.locator('extensions-item').count();
    report.extensionsText=await extensionsPage.locator('body').innerText();
    report.limitations.push('No extension service worker observed after launch flags; no claim that extension loaded.');
  } else {
    report.workerUrl=worker.url();const extensionId=new URL(worker.url()).hostname;report.extensionId=extensionId;
    report.installedManifest=await worker.evaluate(()=>chrome.runtime.getManifest());
    await worker.evaluate(()=>{
      self.fetch=async()=>new Response(null,{status:403});
    });
    const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('chrome-extension://'+extensionId+'/app.html');await page.waitForSelector('main');
    const result=await page.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}));
    report.tests.standaloneAppContext=result;report.tests.standaloneNotConnected=result?.ok===true&&result.data.connected===false;
    report.tests.appRendered=await page.locator('main').count()===1;report.tests.appErrors=errors;
    await page.screenshot({path:path.join(reports,'extension-standalone.png'),fullPage:true});
    if(rootCdp){
      report.rootExtensions=await rootCdp.send('Extensions.getExtensions');
      const fixtureId='9007199254740993124';const fixtureTitle='EXTENSION_SMOKE_FIXTURE_ONLY';
      const fixtureRows=Array.from({length:50},(_,i)=>{
        const name=i===1?'很长的商品标题用于验证窄屏时内容是否超出表格边界'.repeat(5):fixtureTitle+(i?' '+i:'');
        const promoPrice=i===2?'1.25':'1.00';
        const prices={min_sale_price:'1.25',max_sale_price:'1.25',min_sale_price_display:'USD 1.25',max_sale_price_display:'USD 1.25'};
        if(i!==1)Object.assign(prices,{min_promotion_price:promoPrice,max_promotion_price:promoPrice,min_promotion_price_display:'USD '+promoPrice,max_promotion_price_display:'USD '+promoPrice});
        const props={product_name:name,total_available_stock:0,price_range:prices,image:{thumb_url_list:['https://seller-us.tiktok.com/fixture-reference.gif']},
          categories:[{id:'77',name:'配件',level:3}],edit_time:{create_time:1750000000,update_time:1755000000},
          effective_promotions:[{promotion_name:'测试促销 A'},{promotion_name:'测试促销 B'}]};
        if(ownCheckSmoke)props.image.thumb_url_list=['https://p.tiktokcdn.com/fixture-reference.gif'];
        return '{"product_id":'+(BigInt(fixtureId)+BigInt(i))+','+JSON.stringify(props).slice(1);
      });
      const fixtureList='{"code":0,"data":{"total_product_count":50,"products":['+fixtureRows.join(',')+']}}';
      const fixtureMetrics=`{"code":0,"data":{"items":[{"meta":{"product_id":${fixtureId}},"stats":{"impression_cnt":0,"product_card_ctr":0,"pv":12,"unit_sold_cnt":7}}]}}`;
      const intercepted=[];
      let denyExtensionRead=false;
      let holdMetrics=null;
      const opportunityPath='/api/v1/product/oc/seller_product_opportunity/seller/lead/list';
      const opportunityCategoryPath='/api/v1/product/product_creation/preload_all_categories';
      const leads=()=>worker.evaluate(()=>self.opportunityCalls);
      const lastLead=async()=>(await leads()).at(-1);
      const installOpportunityFixture=()=>worker.evaluate(({opportunityPath,opportunityCategoryPath})=>{
        self.opportunityCalls=[];
        self.nativeOpportunitySenders=[];
        if(!self.nativeOpportunityAuditInstalled){self.nativeOpportunityAuditInstalled=true;chrome.runtime.onMessage.addListener((message,sender)=>{
          if(message?.type!=='NATIVE_OPPORTUNITY_REQUEST')return;
          const entry={action:message.options?.action,url:sender.url,tabUrl:sender.tab?.url,frameId:sender.frameId,epoch:message.contextEpoch};self.nativeOpportunitySenders.push(entry);
          void chrome.tabs.get(sender.tab.id).then(tab=>entry.actualTabUrl=tab.url);void chrome.storage.session.get('pageEpochs').then(value=>entry.storedEpoch=value.pageEpochs?.[sender.tab.id]);
        });}
        self.fetch=async(value,options)=>{
          const url=new URL(value);
          if(url.hostname!=='seller-us.tiktok.com')return new Response(null,{status:403});
          if(url.pathname==='/api/v3/seller/common/get')return new Response(`{"code":0,"data":{"global_seller":{"global_seller_id":"17"},"seller":{"seller_id":${self.changedOpportunitySeller?'1234567890123456790':'1234567890123456789'},"shop_region":"US","seller_type":2}}}`);
          const query=Object.fromEntries(url.searchParams);
          if(url.pathname===opportunityCategoryPath){
            if(options.method!=='GET'||query.require_image!=='true'||query.need_deactive_categories!=='false'||query.fp!=='verify_fixture')return Response.json({code:99});
            return Response.json({code:0,categories:[{id:'123',parent_id:'0',name:'服饰'},
              {id:'124',parent_id:'123',name:'衬衫'},{id:'125',parent_id:'124',name:'长袖'},
              {id:'126',parent_id:'124',name:'短袖'},{id:'127',parent_id:'123',name:'外套'},
              ...Array.from({length:105},(_,index)=>({id:String(1000+index),parent_id:'0',name:`附加类目 ${index+1}`}))]});
          }
          if(url.pathname!==opportunityPath)return new Response(null,{status:403});
          const body=JSON.parse(options.body);
          self.opportunityCalls.push({body,query,region:options.headers['x-tt-oec-region']});
          if(self.requireOpportunityVerification)return Response.json({code:0,data:{code:10000}},{status:403});
          if(self.partialExportFixture&&body.page_number===2)return Response.json({code:314159});
          if(query.fp!=='verify_fixture')return Response.json({code:314159});
          if(body.search_text==='无结果')return Response.json({code:'0',message:'success',data:null,total_product_count:'0'});
          if(body.search_text==='接口拒绝')return Response.json({code:314159,message:'test backend text'});
          const title='离线商机 '+(body.opportunity_type??'精选')+' / '+body.page_number;
          const lead='{"lead_id":'+(9007199254740993124n+BigInt(body.page_number-1))+',"lead_name":'+JSON.stringify(title)+',"pic_url":["https://seller-us.tiktok.com/fixture-reference.gif"],"level1_cate_name":"服饰","level2_cate_name":"衬衫","lead_tag":[{"desc":"测试标签"}],"search_volume":"1,234","search_volume_ring_ratio":"-0.25","online_products":"30","l30d_sales_volume":"12"}';
          const rows=self.exportFixture?[lead,...Array.from({length:body.page_number===3?0:98},(_,i)=>JSON.stringify({lead_id:`fixture-${body.page_number}-${i}`,lead_name:'测试导出'}))]:[lead,'{"lead_id":"example-second","lead_name":"较低搜索量","search_volume":"2","online_products":"10"}'];
          const total=self.exportFixture?199:201;
          return new Response(`{"code":"0","data":[${rows.join(',')}],"total_product_count":"${total}"}`);
        };
      },{opportunityPath,opportunityCategoryPath});
      await context.route('https://seller-us.tiktok.com/**',async route=>{
        const url=new URL(route.request().url());intercepted.push({path:url.pathname,method:route.request().method()});
        if([`/product/edit/${fixtureId}`,`/product/local/edit/${fixtureId}`].includes(url.pathname))return route.fulfill({contentType:'text/html; charset=utf-8',body:`
          <form onsubmit="document.querySelector('#saved').textContent='已提交';localStorage.setItem('native-editor-fixture-save',JSON.stringify({title:document.querySelector('#current-title').value,brand:document.querySelector('#product-brand button').textContent,submitted:true}));this.querySelector('button[type=submit]').remove();return false">
            <div contenteditable="true">原商品描述</div>
            <div id="product-title"><label>标题</label><input id="current-title" data-id="product.publish.product_name" value="原标题">
              <button type="button" class="core-btn-secondary core-btn-size-small" onclick="if(this.textContent==='AI 建议'){this.textContent='应用'}else{document.querySelector('#current-title').value='官方建议标题';this.remove()}">AI 建议</button></div>
            <div id="product-brand"><label>品牌</label><button type="button" class="core-btn-secondary core-btn-size-small" onclick="this.textContent='已误触'">AI 建议</button></div>
            <div id="unrelated"><label>其他设置</label><button type="button" class="core-btn-secondary core-btn-size-small" onclick="this.textContent='已误触'">应用</button></div>
            <button type="submit" class="core-btn-primary">更新</button><output id="saved">尚未提交</output>
          </form>`});
        if(url.pathname==='/product/manage')return route.fulfill({contentType:'text/html',body:'<main>Isolated extension test fixture. No real shop.</main>'});
        if(desktopSweep&&url.pathname==='/api/v3/seller/common/get')return route.fulfill({json:{code:0,data:{global_seller:{global_seller_id:'17'},seller:{seller_id:'1234567890123456789',shop_region:'US',seller_type:2}}}});
        if(desktopSweep&&url.pathname==='/api/v2/promotion/search_products')return route.fulfill({json:{code:0,data:{total_count:0,products:[]}}});
        if(url.pathname==='/homepage')return route.fulfill({contentType:'text/html',body:'<main>Isolated seller overview fixture</main>'});
        if(url.pathname==='/api/seller-test/overview')return route.fulfill({json:{code:0}});
        if(url.pathname==='/api/v1/product/local/product/get'&&url.searchParams.get('product_id')===fixtureId){
          return route.fulfill({json:{code:0,data:{product:{product_id:fixtureId,product_name:fixtureTitle,
            images:[{uri:'fixture-main',url_list:['https://seller-us.tiktok.com/fixture-reference.gif']}],
            sale_properties:[{values:[{name:'模拟规格',image:{uri:'fixture-sku',url_list:['https://seller-us.tiktok.com/fixture-sku.gif']}}]}],
            description:'<img src="https://seller-us.tiktok.com/fixture-description.gif">'}}}});
        }
        if(['/fixture-reference.gif','/fixture-sku.gif','/fixture-description.gif'].includes(url.pathname)){
          return route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAHSMuAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAw==','base64')});
        }
        if(url.pathname==='/api/v1/product/local/products/list'){
          if(denyExtensionRead&&url.searchParams.has('page_number'))return route.fulfill({status:403,contentType:'application/json',body:'{"code":403}'});
          return route.fulfill({contentType:'application/json',body:fixtureList});
        }
        if(url.pathname==='/api/v2/insights/seller/ttp/product/list'){
          if(holdMetrics)await holdMetrics;
          return route.fulfill({contentType:'application/json',body:fixtureMetrics});
        }
        return route.abort();
      });
      const assessments=[];
      if(ownCheckSmoke){
        await context.route('https://p.tiktokcdn.com/fixture-reference.gif',route=>route.fulfill({
          contentType:'image/gif',headers:{'Access-Control-Allow-Origin':'*'},
          body:Buffer.from('R0lGODlhAQABAIAAAHSMuAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAw==','base64')}));
        await context.route('https://ai.invalid/v1/chat/completions',route=>{
          const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST, OPTIONS'};
          if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204});
          assessments.push(route.request().postDataJSON());
          return route.fulfill({headers,json:{choices:[{message:{content:JSON.stringify({title_checked:true,image_checked:true,
            title_infringement:false,image_infringement:true,image_reason:'图案示例 <span>仅作核对</span>',infringement_probability:82})}}]}});
        });
        await worker.evaluate(async()=>{
          const settings={type:'compatible',preset:'compatible',textModel:'fixture-vision',baseUrl:'https://ai.invalid/v1'};
          await chrome.storage.local.set({settings});
          await chrome.storage.session.set({aiCredential:{scope:JSON.stringify([settings.type,settings.baseUrl]),key:'fixture-only'}});
        });
      }
      const seller=await context.newPage();const sellerErrors=[];seller.on('pageerror',error=>sellerErrors.push(error.message));await seller.goto('https://seller-us.tiktok.com/product/manage');
      if(desktopAudit||desktopSweep){
        await seller.evaluate(async()=>{
          document.title='TK Desktop Pointer Audit';
          await fetch('/api/v1/product/local/products/list?oec_seller_id=1234567890123456789&aid=6556&fp=fixture-only',{headers:{'x-tt-oec-region':'US','agw-js-conv':'str'}});
        });
        await seller.locator('#tk-personal-page-root [data-open-main]').waitFor();
        await seller.bringToFront();
        if(desktopSweep){
          await worker.evaluate(()=>{
            self.desktopCategoryReads=0;
            self.fetch=async url=>{
              const pathname=new URL(url).pathname;
              if(pathname==='/api/v3/seller/common/get')return Response.json({code:0,data:{global_seller:{global_seller_id:'17'},seller:{seller_id:'1234567890123456789',shop_region:'US',seller_type:2}}});
              if(pathname==='/api/v1/product/product_creation/preload_all_categories'){
                self.desktopCategoryReads++;
                return Response.json({code:0,categories:[{id:'1',parent_id:'0',name:'一级类目'},{id:'77',parent_id:'1',name:'配件'}]});
              }
              return new Response(null,{status:403});
            };
          });
          await seller.setViewportSize({width:1440,height:900});
          const pointerClick=async control=>{
            await control.scrollIntoViewIfNeeded();
            const box=await control.boundingBox();assert.ok(box,'missing pointer target');
            const doc=await control.evaluateHandle(node=>node.ownerDocument);
            const receive=await control.evaluate(node=>{
              const marker=String(performance.now());
              node.ownerDocument.__sweepClick='';
              node.addEventListener('click',event=>{if(event.isTrusted)node.ownerDocument.__sweepClick=marker;},{once:true});
              return marker;
            });
            try{
              await seller.mouse.click(box.x+box.width/2,box.y+box.height/2);
              const actual=await doc.evaluate(document=>document.__sweepClick);
              if(actual!==receive){
                const target=await control.evaluate(node=>{
                  const rect=node.getBoundingClientRect(),hit=node.ownerDocument.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
                  return {disabled:node.disabled,hit:hit?.outerHTML.slice(0,180),target:node.outerHTML.slice(0,180)};
                });
                assert.equal(actual,receive,JSON.stringify(target));
              }
            }finally{await doc.dispose();}
          };
          const mounted=seller.waitForEvent('framenavigated',{predicate:frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?')});
          await pointerClick(seller.locator('#tk-personal-page-root [data-open-main]'));
          const drawer=await mounted,nav=drawer.locator('.nav-items [data-nav]');
          await nav.first().waitFor();
          const entries=await nav.evaluateAll(nodes=>nodes.map(node=>[node.dataset.nav,node.getAttribute('aria-label')]));
          assert.equal(entries.length,14);
          const exercised=[];
          for(const [id,label] of entries){
            await pointerClick(drawer.locator(`[data-nav="${id}"]`));
            await drawer.getByRole('heading',{name:label,exact:true,level:1}).waitFor();
            assert.equal(await drawer.locator(`[data-nav="${id}"]`).getAttribute('aria-current'),'page');
            if(id==='products'){
              await pointerClick(drawer.locator('[data-action="toggle-exposure"]'));
              const operator=drawer.locator('#exposure-filters [data-exposure-key]').first();
              await pointerClick(operator);
              await pointerClick(drawer.getByRole('listbox',{name:'曝光筛选运算符'}).getByRole('option',{name:'大于',exact:true}));
              assert.equal(await operator.textContent(),'大于');
              await pointerClick(drawer.locator('[data-action="toggle-exposure"]'));
            }else if(id==='opportunities'||id==='flashsales'||id==='discounts'){
              const help=drawer.locator(`[data-action="${id==='opportunities'?'opportunity-help':'flash-help'}"]`);
              assert.equal(await help.count(),1,`${label}: ${(await drawer.locator('main').innerText()).slice(0,250)}`);
              await pointerClick(help);
              const close=drawer.getByRole('button',{name:'知道了',exact:true});
              await pointerClick(close);await close.waitFor({state:'hidden'});
              if(id==='flashsales'){
                await pointerClick(drawer.locator('[data-action=flash-more]'));
                const promotionCategory=drawer.locator('[data-promotion-category] summary');
                await pointerClick(promotionCategory);
                await pointerClick(drawer.locator('[data-promotion-category-id="77"]'));
                assert.equal(await promotionCategory.textContent(),'一级类目 / 配件');
                await pointerClick(drawer.locator('[data-nav="products"]'));
                await drawer.getByRole('heading',{name:'商品管理',exact:true,level:1}).waitFor();
                await pointerClick(drawer.locator('[data-action="toggle-filter"]'));
                const productCategory=drawer.locator('[data-action="choose-product-categories"]');
                await pointerClick(productCategory);
                const categoryOptions=drawer.getByRole('group',{name:'商品类目选项'});
                await pointerClick(categoryOptions.getByText('一级类目',{exact:true}));
                await pointerClick(categoryOptions.getByRole('checkbox',{name:'配件',exact:true}));
                assert.equal(await productCategory.textContent(),'一级类目 / 配件');
                assert.equal(await worker.evaluate(()=>self.desktopCategoryReads),1);
                await pointerClick(productCategory);
                report.tests.productCategoryAfterPromotion=true;
              }
            }else if(id==='collections'){
              const amazon=drawer.locator('[data-collection-action="platform"][data-source="amazon"]');
              await drawer.waitForFunction(()=>document.querySelector('[data-collection-action="platform"][data-source="amazon"]:enabled'));
              await pointerClick(amazon);assert.equal(await amazon.getAttribute('aria-pressed'),'true');
            }else if(id==='studio'){
              const mode=drawer.locator('[data-studio-type="retouch"]');
              await pointerClick(mode);assert.equal(await mode.getAttribute('aria-pressed'),'true');
            }else if(id==='violations'||id==='reviews'){
              const input=drawer.locator('[data-health-filter="keyword"]');
              await pointerClick(input);await seller.keyboard.insertText('TH');
              assert.equal(await input.inputValue(),'TH');
            }else if(id==='exchange'){
              const calculator=drawer.locator('[data-rate-mode="calculator"]');
              await pointerClick(calculator);assert.equal(await calculator.getAttribute('aria-pressed'),'true');
            }else if(id==='resources'){
              await pointerClick(drawer.locator('[data-action="open-resource-studio"][data-mode="retouch"]'));
              await drawer.locator('[data-studio-type="retouch"][aria-pressed="true"]').waitFor();
            }else if(id==='settings'){
              const tool=drawer.locator('[data-page-tool="showPluginWindowLite"]');
              const previous=await tool.isChecked();await pointerClick(tool);assert.equal(await tool.isChecked(),!previous);
            }else continue;
            exercised.push(label);
          }
          report.tests.singleDesktopClickMenus=entries.map(([,label])=>label);
          report.tests.desktopControlChecks=exercised;
          await fs.writeFile(path.join(reports,'desktop-pointer-check.json'),JSON.stringify({version:manifest.version,headed,menus:report.tests.singleDesktopClickMenus,controls:exercised,productCategoryAfterPromotion:report.tests.productCategoryAfterPromotion},null,2));
          console.log(JSON.stringify(report.tests));
          await context.close();process.exit(0);
        }
        console.log('Desktop audit ready. Close the isolated browser window to end.');
        await new Promise(resolve=>context.once('close',resolve));
        process.exit(0);
      }
      report.tests.documentStartMainObserver=await seller.evaluate(()=>window.__TK_PERSONAL_REQUEST_CONTEXT_V1__?.installed===true);
      await seller.bringToFront();const targets=await rootCdp.send('Target.getTargets',{filter:[{type:'tab',exclude:false}]});report.mockTabTargets=targets.targetInfos;
      const tabTarget=targets.targetInfos.find(target=>target.url==='https://seller-us.tiktok.com/product/manage');if(!tabTarget)throw Error('Mock seller tab target not found');
      const navigation=seller.waitForEvent('framenavigated',{predicate:frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?'),timeout:10000});
      await seller.locator('#tk-personal-page-root [data-open-main]').waitFor();report.tests.automaticPageEntry=true;await seller.locator('#tk-personal-page-root [data-open-main]').click();const frame=await navigation;await frame.waitForSelector('main');
      report.tests.toolbarMountedIframe=true;
      const frameContext=await frame.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}));report.tests.iframeContext=frameContext;
      if(frameContext?.data?.connected!==true)throw Error('Mock seller iframe failed to identify host tab');
      const alert=frame.getByRole('alert');
      await seller.setViewportSize({width:2560,height:1305});
      await frame.waitForFunction(()=>innerWidth>2000);
      const productTableBounds=()=>frame.locator('.product-table-wrap').evaluate(wrap=>{
        const bounds=wrap.getBoundingClientRect();
        const viewportRight=bounds.left+wrap.clientLeft+wrap.clientWidth;
        const header=wrap.querySelector('th:last-child').getBoundingClientRect();
        const body=wrap.querySelector('tbody tr').getBoundingClientRect();
        return {width:wrap.clientWidth,headerGap:viewportRight-header.right,bodyGap:viewportRight-body.right,
          productColumn:wrap.querySelector('th.cell-product').getBoundingClientRect().width,actionColumn:header.width};
      });
      await alert.getByText(/无法读取当前店铺身份（HTTP 403）/).waitFor({timeout:8000});
      const emptyLayout=await productTableBounds();
      if(emptyLayout.width<1800||Math.abs(emptyLayout.headerGap)>2||Math.abs(emptyLayout.bodyGap)>2)throw Error('Wide empty table does not reach its border: '+JSON.stringify(emptyLayout));
      assert.ok(emptyLayout.productColumn>emptyLayout.width*0.45&&emptyLayout.actionColumn>=190&&emptyLayout.actionColumn<=204);
      report.tests.wideEmptyProductLayout=emptyLayout;
      if(intercepted.filter(entry=>entry.path.endsWith('/products/list')).length!==0)throw Error('Unexpected read without seller page context');
      report.tests.missingContextShowsReason=true;
      await seller.evaluate(async()=>{await fetch('/api/v1/product/local/products/list?oec_seller_id=1234567890123456789&aid=6556&fp=fixture-only',{headers:{'x-tt-oec-region':'US','agw-js-conv':'str'}}).then(response=>response.text());});
      denyExtensionRead=true;
      await alert.getByRole('button',{name:'重试',exact:true}).click();
      await alert.getByText(/TikTok Shop 拒绝读取商品（HTTP 403）/).waitFor({timeout:8000});
      report.tests.permissionErrorShowsReason=true;
      denyExtensionRead=false;
      let resumeMetrics;
      holdMetrics=new Promise(resolve=>{resumeMetrics=resolve;});
      await alert.getByRole('button',{name:'重试',exact:true}).click();
      try{
        await frame.getByText(fixtureTitle,{exact:true}).waitFor({timeout:5000});
        await frame.locator('[data-product-summary]').getByText('GMV加载中',{exact:true}).waitFor();
        await frame.getByRole('button',{name:'筛选商品',exact:true}).click();
        await frame.locator('#product-filters input[name="keyword"]').fill('尚未提交的筛选');
      }finally{holdMetrics=null;resumeMetrics();}
      await frame.locator('[data-product-summary]').getByText('曝光覆盖率 0%',{exact:true}).waitFor();
      assert.equal(await frame.locator('#product-filters input[name="keyword"]').inputValue(),'尚未提交的筛选');
      await frame.getByRole('button',{name:'筛选商品',exact:true}).click();
      report.tests.productsVisibleWhileMetricsPending=true;
      if(await alert.count())throw Error('Error alert remained after successful retry');
      report.tests.retryRecoversWithoutReload=true;
      if(ownCheckSmoke){
        await worker.evaluate(()=>{
          self.fetch=async url=>new URL(url).pathname==='/api/v3/seller/common/get'
            ?Response.json({code:0,data:{global_seller:{global_seller_id:'17'},seller:{seller_id:'1234567890123456789',shop_region:'US',seller_type:2}}})
            :new Response(null,{status:403});
        });
        await frame.locator('tbody tr').filter({hasText:fixtureTitle}).first().locator('input[type=checkbox]').first().check();
      }
      const pendingTools=frame.locator('.tk-product-pending-tools');
      const pendingToggle=pendingTools.locator('summary');
      await pendingToggle.getByText(/侵权检测/).waitFor();
      assert.equal(await pendingTools.evaluate(el=>el.open),false);
      await pendingToggle.click();
      const infringement=frame.getByRole('group',{name:'侵权状态筛选'});
      assert.ok(await infringement.getByRole('button',{name:'侵权',exact:true}).isDisabled());
      assert.ok(await infringement.getByRole('combobox',{name:'比例≥'}).isDisabled());
      await frame.getByRole('button',{name:'侵权检测',exact:true}).click();
      await frame.getByRole('dialog').getByText(/可检测/).first().waitFor({timeout:5000});
      if(ownCheckSmoke){
        const dialog=frame.getByRole('dialog');
        const start=dialog.getByRole('button',{name:'开始检测 1 件',exact:true});
        await start.waitFor({timeout:3000});assert.equal(assessments.length,0);
        for(const [theme,width] of [['light',1366],['dark',420]]){
          await frame.evaluate(theme=>document.documentElement.dataset.xgTheme=theme,theme);
          await seller.setViewportSize({width,height:850});
          assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
          await seller.screenshot({path:path.join(reports,'own-check-'+theme+'.png')});
        }
        await start.click();
        await dialog.locator('[data-check-report]').getByText(/疑似风险 1/).waitFor({timeout:7000})
          .catch(async err=>{throw new Error(err.message+' '+await dialog.innerText()+' '+sellerErrors);});
        assert.equal(assessments.length,1);
        assert.equal(assessments[0].model,'fixture-vision');
        assert.match(assessments[0].messages.at(-1).content[1].image_url.url,/^data:image\/gif/);
        assert.doesNotMatch(JSON.stringify(assessments),/tiktokcdn|fixture-only|1234567890123456789/);
        await dialog.getByRole('button',{name:'关闭',exact:true}).click();
        const detail=frame.locator('[data-action=check-detail]').first();
        await detail.click({timeout:4000});
        assert.match(await dialog.innerText(),/初筛/);
        assert.match(await dialog.innerText(),/主图风险 · 图案示例/);
        assert.match(await dialog.innerText(),/<span>仅作核对<\/span>/);
        await dialog.getByRole('button',{name:'关闭',exact:true}).click();
        await frame.locator('[data-action=infringement-info]').click();
        await dialog.getByText('没有需要新检测的商品').waitFor({timeout:3000});
        await dialog.locator('[data-force-check]').check();
        await start.waitFor({timeout:3000});
        assert.equal(assessments.length,1);
        assert.deepEqual(sellerErrors,[]);assert.deepEqual(errors,[]);
        console.log('MV3 自有 AI 图文、勾选范围、双主题、检测详情与防重通过，仅一条拦截请求。');
        await context.close();process.exit(0);
      }
      await frame.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
      await pendingToggle.click();
      assert.equal(await pendingTools.evaluate(el=>el.open),false);
      report.tests.retainedInfringementControls=true;
      const row=frame.locator('tbody tr').filter({hasText:fixtureTitle}).first();const cells=await row.locator('td').allTextContents();
      const prices=frame.locator('tbody .product-price');
      const shown=(await prices.nth(0).locator(':scope > *').allTextContents()).map(value=>value.trim());
      const expected=['USD 1.25','促销价：USD 1.00','折扣比例: 20%','关联促销: 测试促销 A ...+1'];
      if(JSON.stringify(shown)!==JSON.stringify(expected))throw Error('Original promotional price rows are missing or reordered: '+JSON.stringify(shown));
      assert.deepEqual((await prices.nth(1).locator(':scope > *').allTextContents()).map(value=>value.trim()),
        ['USD 1.25','关联促销: 测试促销 A ...+1'],'Keep confirmed promotions without inferring a missing price or discount');
      if((await prices.nth(2).textContent()).includes('折扣比例')||!(await prices.nth(2).textContent()).includes('关联促销'))throw Error('Equal prices incorrectly show a discount');
      if(!/上架：\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}｜/.test(await row.locator('.product-dates').textContent()))throw Error('Original product date/time format missing');
      report.tests.originalPromotionPresentation=true;
      await row.getByRole('button',{name:'预览商品图片',exact:true}).click();
      assert.equal(await frame.locator('dialog img[alt="商品图片"]').getAttribute('src'),'https://seller-us.tiktok.com/fixture-reference.gif');
      await frame.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.originalProductImagePreview=true;
      const wideLayout=await productTableBounds();
      if(Math.abs(wideLayout.headerGap)>2||Math.abs(wideLayout.bodyGap)>2)throw Error('Wide populated table does not reach its border: '+JSON.stringify(wideLayout));
      report.tests.wideProductLayout=wideLayout;
      await seller.screenshot({path:path.join(reports,`product-list-${manifest.version}.png`)});
      report.tests.catalogLayouts=[];
      for(const width of [1440,1024,768,390]){
        await seller.setViewportSize({width,height:900});
        await frame.waitForFunction(expected=>Math.abs(innerWidth-expected)<2,width===390?width:width*.9);
        const layout=await frame.locator('.product-table-wrap').evaluate(wrap=>{
          const table=wrap.querySelector('table'),main=wrap.closest('.main');
          const command=table.querySelector('.row-actions'),header=main.querySelector('.heading'),exportButton=main.querySelector('[data-action=export]');
          const tableBounds=wrap.getBoundingClientRect(),mainBounds=main.getBoundingClientRect(),exportBounds=exportButton.getBoundingClientRect();
          return {width:innerWidth,rowHeight:parseInt(getComputedStyle(table).getPropertyValue('--product-row-height'),10),
            rows:[...table.querySelectorAll('.product-data-row')].map(row=>row.getBoundingClientRect().height),
            columnCount:getComputedStyle(command).gridTemplateColumns.split(' ').length,
            documentFits:document.documentElement.scrollWidth===innerWidth,
            tableFits:tableBounds.left>=mainBounds.left&&tableBounds.right<=mainBounds.right,
            exportFits:header.contains(exportButton)&&exportBounds.right<=mainBounds.right,
            horizontalScroll:wrap.scrollWidth>wrap.clientWidth};
        });
        report.tests.catalogLayouts.push(layout);
        assert.ok(layout.documentFits&&layout.tableFits&&layout.exportFits,JSON.stringify(layout));
        assert.equal(layout.rowHeight,width===390?168:80);
        assert.ok(layout.rows.length&&layout.rows.every(height=>Math.abs(height-layout.rowHeight)<1),JSON.stringify(layout));
        assert.equal(layout.columnCount,width===390?2:3);
        if(width===390)assert.equal(layout.horizontalScroll,true);
        if(width===1440||width===390)await seller.screenshot({path:path.join(reports,`product-list-${manifest.version}-${width}.png`)});
      }
      await seller.setViewportSize({width:1440,height:900});
      await frame.waitForFunction(()=>innerWidth===1296);
      await frame.locator('.product-table-wrap').evaluate(wrap=>wrap.scrollTop=2800);
      const readRenderWindow=()=>frame.locator('.product-data-row').first().getAttribute('aria-rowindex');
      await frame.waitForFunction(()=>document.querySelector('.product-data-row')?.ariaRowIndex==='28');
      const wideWindowStart=await readRenderWindow();
      await seller.setViewportSize({width:390,height:900});
      await frame.waitForFunction(()=>innerWidth===390&&document.querySelector('.product-data-row')?.ariaRowIndex==='13');
      report.tests.catalogWindowAfterResize={wide:wideWindowStart,narrow:await readRenderWindow()};
      await frame.locator('.product-table-wrap').evaluate(wrap=>wrap.scrollTop=0);
      await seller.setViewportSize({width:2560,height:1305});
      await frame.getByRole('button',{name:'列',exact:true}).click();
      await frame.locator('[data-action="metric-all"][data-group="video"]').click();
      await frame.locator('[data-action="metric-all"][data-group="card"]').click();
      await frame.locator('[data-action="metric-all"][data-group="basic"]').click();
      await frame.locator('#metric-count').getByText('已选 23 项').waitFor();
      await frame.getByRole('button',{name:'取消',exact:true}).click();
      await seller.setViewportSize({width:720,height:800});
      await frame.waitForFunction(()=>innerWidth<=720);
      if(await frame.locator('.product-table thead th').count()!==28)throw Error('Metric column headers missing');
      const narrow=await frame.locator('.product-table-wrap').evaluate(async wrap=>{
        wrap.scrollLeft=wrap.scrollWidth;
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const title=wrap.querySelectorAll('.product-title')[1];
        const action=wrap.querySelector('thead th:last-child').getBoundingClientRect();
        const bounds=wrap.getBoundingClientRect();
        return {tableScroll:wrap.scrollLeft,windowFits:document.documentElement.scrollWidth===innerWidth,
          titleClamped:title.scrollHeight>title.clientHeight,actionsReachable:action.right<=bounds.right+1&&action.left>=bounds.left};
      });
      if(!narrow.tableScroll||!narrow.windowFits||!narrow.titleClamped||!narrow.actionsReachable)throw Error('Long-title/metric layout overflow: '+JSON.stringify(narrow));
      report.tests.narrowProductLayout=narrow;
      await seller.setViewportSize({width:1280,height:900});
      await frame.evaluate(async()=>{
        const {preferences}=await chrome.storage.local.get('preferences');
        await chrome.storage.local.set({preferences:{...preferences,selectedMetrics:['impression_cnt','product_card_ctr','pv','unit_sold_cnt']}});
      });
      const reopenedFrame=seller.waitForEvent('framenavigated',{predicate:target=>target===frame});
      await frame.evaluate(()=>location.reload());
      await reopenedFrame;
      await frame.getByText(fixtureTitle,{exact:true}).waitFor();
      await frame.locator('[data-product-summary]').getByText('曝光覆盖率 0%',{exact:true}).waitFor();
      report.tests.mockProductCells=cells;report.tests.mockReadExactId=cells.join('|').includes(fixtureId);
      report.tests.mockZeroAndRate=cells[3]==='0'&&cells[4]==='0'&&cells[5]==='0.00%'&&cells[6]==='12'&&cells[7]==='7';
      await frame.locator('[data-select="'+fixtureId+'"]').check();
      const downloadPromise=seller.waitForEvent('download',{timeout:10000});await frame.getByRole('button',{name:'数据导出',exact:true}).click();const download=await downloadPromise;
      const exported=path.join(reports,'extension-fixture-export.csv');await download.saveAs(exported);const csv=await fs.readFile(exported,'utf8');
      report.tests.selectedCsv={file:path.basename(exported),headerCount:csv.split(/\r?\n/)[0].split(',').length,exactId:csv.includes(fixtureId),zeroPercent:csv.includes('0.00%')};
      await frame.locator('[data-action="optimize"][data-id="'+fixtureId+'"]').click();await frame.locator('[name="mode"][value="ai"]').check();await frame.getByRole('button',{name:'确认并继续',exact:true}).click();await frame.locator('#toast').filter({hasText:'填写 API Key'}).waitFor();
      report.tests.titleOwnAiRequiresConfiguredProvider=true;report.tests.sellerPageErrors=sellerErrors;report.mockRequests=intercepted;
      await rootCdp.send('Extensions.triggerAction',{id:extensionId,targetId:tabTarget.targetId});await seller.waitForFunction(()=>document.getElementById('tk-personal-page-root')?.shadowRoot.querySelector('.overlay')?.hidden===true);
      await rootCdp.send('Extensions.triggerAction',{id:extensionId,targetId:tabTarget.targetId});await seller.waitForFunction(()=>document.getElementById('tk-personal-page-root')?.shadowRoot.querySelector('.overlay')?.hidden===false);report.tests.toolbarToggle=true;
      await frame.getByRole('dialog').getByRole('button',{name:'取消',exact:true}).click();
      await frame.locator('.product-table-wrap').waitFor();
      const geometry=await frame.evaluate(()=>{
        const main=document.querySelector('.main'),side=document.querySelector('.sidebar'),head=document.querySelector('.chrome'),table=document.querySelector('.table-wrap');
        const before={sideTop:side.getBoundingClientRect().top,headTop:head.getBoundingClientRect().top};main.scrollTop=main.scrollHeight;table.scrollTop=500;
        return {mainScroll:main.scrollTop,tableScroll:table.scrollTop,sidebarStable:side.getBoundingClientRect().top===before.sideTop,headerStable:head.getBoundingClientRect().top===before.headTop,pageHeadingTop:document.querySelector('.heading').getBoundingClientRect().top,mainTop:main.getBoundingClientRect().top,documentHeight:document.documentElement.scrollHeight,viewport:innerHeight,sidebarOwnScroll:document.querySelector('.nav-items').scrollHeight>document.querySelector('.nav-items').clientHeight};
      });
      if(!geometry.sidebarStable||!geometry.headerStable||geometry.tableScroll===0||geometry.documentHeight!==geometry.viewport||Math.abs(geometry.pageHeadingTop-geometry.mainTop)>1)throw Error('Fixed application regions failed');report.tests.fixedRegions=geometry;
      await frame.evaluate(()=>{document.querySelector('.main').scrollTop=0;});
      const thTop=await frame.evaluate(()=>({head:document.querySelector('thead th').getBoundingClientRect().top,wrapper:document.querySelector('.table-wrap').getBoundingClientRect().top}));if(Math.abs(thTop.head-thTop.wrapper)>2)throw Error('Table header did not stay visible');report.tests.tableHeaderSticky=true;
      await frame.locator('[data-nav="settings"]').click();await frame.locator('[data-page-tool="showPluginWindowLite"]').uncheck();await seller.locator('#tk-personal-page-root [data-page-tool="products"]').waitFor({state:'detached'});
      await frame.locator('[data-page-tool="showPluginWindowLite"]').check();await seller.locator('#tk-personal-page-root [data-page-tool="products"]').waitFor();report.tests.livePageToolSwitch=true;
      await frame.locator('[data-page-tool="showTikTokSellerBtn"]').uncheck();await seller.locator('#tk-personal-page-root [data-open-main]').waitFor({state:'detached'});await frame.locator('[data-page-tool="showTikTokSellerBtn"]').check();await seller.locator('#tk-personal-page-root [data-open-main]').waitFor();report.tests.liveLogoSwitch=true;
      await frame.getByRole('button',{name:'折叠菜单',exact:true}).click();if(!await frame.locator('.shell').evaluate(node=>node.classList.contains('nav-collapsed')))throw Error('Navigation did not collapse');await frame.getByRole('button',{name:'折叠菜单',exact:true}).click();report.tests.navigationCollapse=true;
      await seller.evaluate(()=>fetch('/api/v1/product/local/products/list?oec_seller_id=1234567890123456789'));
      assert.equal(await seller.locator('#tk-personal-page-root .overlay').isVisible(),true);
      report.tests.sameShopHeaderlessRequestPreservesPanel=true;
      await seller.screenshot({path:path.join(reports,'page-integration-fixed-layout.png'),fullPage:true});
      await installOpportunityFixture();
      await seller.evaluate(()=>history.pushState({},'', '/product/opportunity?oec_seller_id=1234567890123456789'));
      await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'detached'});
      const opportunityToolbar=seller.locator('#tk-personal-page-root [data-page-tool="opportunities"]');
      await opportunityToolbar.waitFor();
      assert.equal(await seller.locator('#tk-personal-page-root [data-page-tool="products"]').count(),0);
      report.tests.spaRouteCleanup=true;
      const nativeCollectMenu=opportunityToolbar.locator('[data-native-op-action="open-collect"]');
      try{await nativeCollectMenu.waitFor();}catch(error){report.tests.nativeOpportunityMount={text:await opportunityToolbar.textContent(),pageErrors:sellerErrors,messages:await worker.evaluate(()=>self.nativeOpportunitySenders)};throw error;}
      assert.equal(await nativeCollectMenu.isEnabled(),true);
      const openOpportunities=async button=>{
        const navigation=seller.waitForEvent('framenavigated',{predicate:frame=>frame.url().includes('view=opportunities')});
        await button.click();
        const frame=await navigation;
        await frame.getByRole('heading',{name:'商品机会',exact:true}).waitFor();
        return frame;
      };
      await seller.evaluate(()=>fetch('/api/seller-test/overview?oec_seller_id=1234567890123456789&aid=6556&locale=en-US&fp=verify_fixture&msToken=do-not-copy'));
      const opportunityFrame=await openOpportunities(nativeCollectMenu);
      await opportunityFrame.locator('.opportunity-collect-menu[open]').waitFor();
      assert.equal((await worker.evaluate(()=>self.nativeOpportunitySenders)).some(message=>['collect','brand'].includes(message.action)),false);
      report.tests.nativeOpportunityCollectionNavigationOnly=true;
      await opportunityFrame.getByText('离线商机 精选 / 1',{exact:true}).waitFor();
      assert.deepEqual((await lastLead()).body.theme_code,['most_wanted','global_best_seller']);
      await opportunityFrame.locator('[data-nav="settings"]').click();
      await seller.evaluate(()=>document.getElementById('tk-personal-page-root').shadowRoot.querySelector('[data-open-main]').click());
      await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'hidden'});
      await nativeCollectMenu.click();
      await opportunityFrame.getByRole('heading',{name:'商品机会',exact:true}).waitFor();
      report.tests.existingPanelExplicitView=true;
      await opportunityFrame.getByRole('button',{name:'消费者热搜',exact:true}).click();
      await opportunityFrame.getByText('离线商机 2 / 1',{exact:true}).waitFor();
      const secondType=await lastLead();
      assert.deepEqual(secondType.body,{use_like:false,sort_field:1,page_number:1,page_size:100,traffic_source:'seller_organic',opportunity_type:2,
        lead_source:['SEARCH_OUT_STOCK','SEARCH_BLUE_OCEAN','SEARCH_HOT_SEARCH','SEARCH_HOT_TRENDING','SEARCH_BLUE_OCEAN_NEW','SEASONAL','FESTIVAL','PRODUCT_TO_WORD_SEARCH']});
      assert.equal(secondType.query.msToken,undefined);
      assert.equal(secondType.query.fp,'verify_fixture');
      assert.equal(secondType.query.locale,'en-US');
      assert.equal(secondType.region,'US');
      assert.equal(await opportunityFrame.locator('[data-lead-id]').first().getAttribute('data-lead-id'),'9007199254740993124');
      await opportunityFrame.getByRole('button',{name:'预览商品图片',exact:true}).click();
      assert.equal(await opportunityFrame.locator('dialog img[alt="商品图片"]').getAttribute('src'),'https://seller-us.tiktok.com/fixture-reference.gif');
      await opportunityFrame.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.originalOpportunityImagePreview=true;
      await opportunityFrame.getByRole('columnheader',{name:'搜索次数'}).waitFor();
      await opportunityFrame.getByText('▼ 25.00%',{exact:true}).waitFor();
      await opportunityFrame.getByRole('button',{name:'按搜索次数排序'}).click();
      assert.equal(await opportunityFrame.locator('[data-lead-id]').first().getAttribute('data-lead-id'),'example-second');
      await opportunityFrame.getByRole('button',{name:'按搜索次数排序'}).click();
      await opportunityFrame.getByRole('button',{name:'第 3 页'}).click();
      await opportunityFrame.getByText('离线商机 2 / 3',{exact:true}).waitFor();
      await opportunityFrame.getByRole('button',{name:'第 1 页'}).click();
      await opportunityFrame.getByText('离线商机 2 / 1',{exact:true}).waitFor();
      await opportunityFrame.getByRole('button',{name:/商机类目/}).click();
      await opportunityFrame.getByRole('button',{name:'清空类目'}).click();
      assert.ok(await opportunityFrame.getByRole('checkbox',{name:'附加类目 105',exact:true}).isVisible());
      await opportunityFrame.getByRole('checkbox',{name:'服饰 / 衬衫',exact:true}).check();
      const longSleeve=opportunityFrame.getByRole('checkbox',{name:'服饰 / 衬衫 / 长袖',exact:true});
      assert.ok(await longSleeve.isChecked());
      await longSleeve.uncheck();
      assert.ok(await opportunityFrame.getByRole('checkbox',{name:'服饰 / 衬衫 / 短袖',exact:true}).isChecked());
      await longSleeve.check();
      await opportunityFrame.getByRole('button',{name:'完成',exact:true}).click();
      await opportunityFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await opportunityFrame.getByRole('button',{name:'导出商机',exact:true}).waitFor();
      await opportunityFrame.getByText('离线商机 2 / 1',{exact:true}).waitFor();
      assert.ok((await lastLead()).body.category_infos.some(item=>item.cate_id===124&&item.level===2));
      await seller.setViewportSize({width:1440,height:900});
      await opportunityFrame.waitForFunction(()=>innerWidth===1296);
      const desktopOpportunity=await opportunityFrame.locator('.opportunity-table').evaluate(table=>{
        const columnWidths=Array.from(table.tHead.rows[0].cells,cell=>Math.round(cell.getBoundingClientRect().width));
        const sourceButtons=table.querySelectorAll('tbody tr:first-child [data-opportunity-collection-action]');
        return {columnWidths,collectionAligned:sourceButtons[0].offsetTop===sourceButtons[1].offsetTop};
      });
      assert.deepEqual(desktopOpportunity.columnWidths.slice(1,5),[105,90,120,105]);
      assert.equal(desktopOpportunity.collectionAligned,true);
      report.tests.desktopOpportunityLayout=desktopOpportunity;
      await seller.screenshot({path:path.join(reports,`opportunity-list-${manifest.version}.png`)});
      await seller.setViewportSize({width:390,height:844});
      await opportunityFrame.waitForFunction(()=>innerWidth===390);
      const narrowOpportunity=await opportunityFrame.locator('.opportunity-panel').evaluate(panel=>{
        const table=panel.querySelector('.table-wrap'),head=panel.querySelector('.opportunity-topline'),filters=panel.querySelector('.opportunity-query-fields');
        const before=table.scrollLeft;
        table.scrollLeft=table.scrollWidth;
        const filterBoxes=Array.from(filters.children,node=>node.getBoundingClientRect());
        const match=table.querySelector('[data-action=opportunity-match]').getBoundingClientRect(),viewport=table.getBoundingClientRect();
        const layout={documentFits:document.documentElement.scrollWidth===innerWidth,scrolls:table.scrollLeft>before,
          controlsFit:head.scrollWidth<=head.clientWidth+1&&filters.scrollWidth<=filters.clientWidth+1,
          pairedFilters:Math.abs(filterBoxes[0].top-filterBoxes[1].top)<1&&Math.abs(filterBoxes[2].top-filterBoxes[3].top)<1,
          matchReachable:match.left>=viewport.left&&match.right<=viewport.right&&match.height>=44,
          footerFits:panel.querySelector('footer').scrollWidth<=panel.clientWidth+1};
        table.scrollLeft=before;
        return layout;
      });
      assert.ok(Object.values(narrowOpportunity).every(Boolean),JSON.stringify(narrowOpportunity));
      report.tests.narrowOpportunityLayout=narrowOpportunity;
      await seller.screenshot({path:path.join(reports,`opportunity-list-${manifest.version}-390.png`)});
      await seller.setViewportSize({width:1280,height:900});
      const exportStart=(await leads()).length;
      await worker.evaluate(()=>{self.exportFixture=true;});
      const opportunityDownload=seller.waitForEvent('download',{timeout:10000});
      await opportunityFrame.getByRole('button',{name:'导出商机',exact:true}).click();
      const downloaded=await opportunityDownload;
      await worker.evaluate(()=>{self.exportFixture=false;});
      const opportunityCsv=await fs.readFile(await downloaded.path(),'utf8');
      const exportCalls=(await leads()).slice(exportStart);
      assert.deepEqual(exportCalls.map(entry=>entry.body.page_number),[1,2,3]);
      assert.ok(exportCalls.every(entry=>entry.body.page_size===100&&entry.body.category_infos.some(item=>item.cate_id===124)));
      assert.match(opportunityCsv,/商机ID.*搜索比例.*提报状态/);
      assert.match(opportunityCsv,/9007199254740993124/);
      assert.match(opportunityCsv,/"12","未提报"/);
      assert.equal(opportunityCsv.split('\r\n').length,200);
      await opportunityFrame.getByRole('dialog').waitFor({state:'hidden'});
      await worker.evaluate(()=>{self.exportFixture=true;self.partialExportFixture=true;});
      const partialDownload=seller.waitForEvent('download',{timeout:10000});
      await opportunityFrame.getByRole('button',{name:'导出商机',exact:true}).click();
      const partial=await partialDownload;
      assert.match(partial.suggestedFilename(),/商机数据_部分_/);
      assert.equal((await fs.readFile(await partial.path(),'utf8')).split('\r\n').length,101);
      await worker.evaluate(()=>{self.exportFixture=false;self.partialExportFixture=false;});
      await opportunityFrame.getByRole('dialog').waitFor({state:'hidden'});
      report.tests.opportunityPartialExport=true;
      await opportunityFrame.getByRole('button',{name:'下一页'}).click();
      await opportunityFrame.getByText('离线商机 2 / 2',{exact:true}).waitFor();
      await opportunityFrame.getByLabel('每页商机数量').selectOption('20');
      await opportunityFrame.getByText('离线商机 2 / 1',{exact:true}).waitFor();
      assert.equal((await lastLead()).body.page_size,20);
      await opportunityFrame.getByLabel('商机名称').fill('无结果');
      await opportunityFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await opportunityFrame.getByText('暂无商机数据',{exact:true}).waitFor();
      assert.equal((await lastLead()).body.search_text,'无结果');
      const beforeClear=(await leads()).length;
      await opportunityFrame.getByRole('button',{name:'清空',exact:true}).click();
      assert.equal(await opportunityFrame.getByLabel('商机名称').inputValue(),'');
      assert.equal((await leads()).length,beforeClear);
      await opportunityFrame.getByLabel('商机名称').fill('接口拒绝');
      await opportunityFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await opportunityFrame.getByRole('alert').getByText(/错误码 314159/).waitFor();
      await opportunityFrame.getByRole('button',{name:'清空',exact:true}).click();
      await worker.evaluate(()=>{self.requireOpportunityVerification=true;});
      await opportunityFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await opportunityFrame.getByRole('alert').getByText(/完成人工验证/).waitFor();
      await worker.evaluate(()=>{self.requireOpportunityVerification=false;});
      await opportunityFrame.getByRole('button',{name:'重试'}).click();
      await opportunityFrame.getByText('离线商机 2 / 1',{exact:true}).waitFor();
      assert.equal((await lastLead()).body.search_text,undefined);
      await opportunityFrame.getByRole('button',{name:'潜力机会',exact:true}).click();
      await opportunityFrame.getByText('离线商机 3 / 1',{exact:true}).waitFor();
      assert.equal(await opportunityFrame.getByRole('columnheader',{name:'搜索次数'}).count(),0);
      assert.deepEqual((await lastLead()).body.exclude_theme_code,['top_picks','holiday_trends','global_best_seller']);
      await opportunityFrame.getByText('搜索：1,234 次',{exact:true}).waitFor();
      await worker.evaluate(()=>{self.changedOpportunitySeller=true;});
      await opportunityFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await opportunityFrame.getByText('请在已登录的商家后台打开商品机会。',{exact:true}).waitFor();
      assert.equal(await opportunityFrame.getByText('离线商机 3 / 1',{exact:true}).count(),0);
      await worker.evaluate(()=>{self.changedOpportunitySeller=false;});
      report.tests.sameUrlOpportunitySellerChangeDropsRows=true;
      report.tests.opportunityReadOnly={sourcePath:opportunityPath,exactId:true,searchAndPagination:true,verificationAndRetry:true,regionTypeSwitch:true,nativeFp:true,explicitEmptySuccess:true,businessErrorCode:true,categoryFilters:true,numericSortAndPageJump:true,filteredExport:true};
      await seller.evaluate(()=>history.replaceState({},'', '/product/manage?oec_seller_id=1234567890123456789'));await seller.locator('#tk-personal-page-root [data-page-tool="products"]').waitFor();await seller.locator('#tk-personal-page-root [data-open-main]').click();
      const reopened=seller.frames().find(candidate=>candidate.url().includes('/app.html?'));if(reopened)await reopened.locator('main').waitFor();await seller.evaluate(()=>history.pushState({},'', '/product/manage?oec_seller_id=999999999999999999'));await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'detached'});report.tests.shopSwitchClosesOldFrame=true;await seller.evaluate(()=>history.replaceState({},'', '/product/manage'));await seller.locator('#tk-personal-page-root [data-page-tool="products"]').waitFor();await seller.locator('#tk-personal-page-root [data-open-main]').click();await seller.waitForFunction(()=>document.getElementById('tk-personal-page-root')?.shadowRoot.querySelector('iframe'));await seller.evaluate(async()=>{await fetch('/api/v1/product/local/products/list?oec_seller_id=1234567890123456789&aid=6556',{headers:{'x-tt-oec-region':'GB','agw-js-conv':'str'}});});await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'detached'});report.tests.sameUrlRegionChangeInvalidates=true;let closeNavigation=seller.waitForEvent('framenavigated',{predicate:f=>f.url().includes('/app.html?')});await seller.locator('#tk-personal-page-root [data-open-main]').click();const closingFrame=await closeNavigation;await closingFrame.locator('main').waitFor();await closingFrame.locator('[data-nav="products"]').click();report.tests.closePanelId=await closingFrame.evaluate(()=>({panel:new URLSearchParams(location.search).get('panel'),extension:chrome.runtime.id,modal:document.querySelector('dialog').open}));await closingFrame.evaluate(()=>{setTimeout(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',cancelable:true})),0);});await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'detached'});report.tests.escapeClosesPanel=true;closeNavigation=seller.waitForEvent('framenavigated',{predicate:f=>f.url().includes('/app.html?')});await seller.locator('#tk-personal-page-root [data-open-main]').click();await closeNavigation;if(await seller.locator('#tk-personal-page-root iframe').count()!==1)throw Error('Duplicate iframe');await seller.locator('#tk-personal-page-root .overlay').click({position:{x:10,y:120}});await seller.locator('#tk-personal-page-root .overlay').waitFor({state:'detached'});report.tests.maskClosesAndReopenSingleton=true;
      await context.route('https://www.tiktok.com/**',route=>route.fulfill({contentType:'text/html',body:'<main>Isolated public-page fixture</main>'}));await seller.goto('https://www.tiktok.com/');if(await seller.locator('#tk-personal-page-root').count())throw Error('Main entry leaked onto a public page');report.tests.unsupportedPublicPageClean=true;
      await seller.screenshot({path:path.join(reports,'extension-mock-title-workbench.png'),fullPage:true});
      const merchantOrigin='https://seller.tiktokshopglobalselling.com';
      await context.route(merchantOrigin+'/product/manage',route=>route.fulfill({contentType:'text/html',body:'<main>Cross-border fixture</main>'}));
      await worker.evaluate(({fixtureList,fixtureMetrics,opportunityPath})=>{
        self.fixtureRequests=[];
        self.germanFlashProducts=body=>{
          if(self.failFlashCount&&body.page_size===1)return Response.json({code:503},{status:503});
          if(self.badFlashSale)return Response.json({code:0,data:{total_count:1}});
          if(self.largeSkuFixture)return Response.json({code:0,data:{total_count:1,products:[{
            product_id:'9007199254740993111',product_name:'离线秒杀商品',inventory_quantity:0,
            skus:Array.from({length:21},(_,index)=>({sku_id:String(9007199254740993112n+BigInt(index)*10n),sku_name:'分页 SKU '+index,inventory_quantity:0,sale_price_range:{lowest_price_value:'50'}}))
          }]}});
          if(self.flashPartial){
            const offset=body.page_index;
            if(offset&&!self.flashPartialFinish)return Response.json({code:503},{status:503});
            return Response.json({code:0,data:{total_count:1001,products:Array.from({length:offset?1:1000},(_,localIndex)=>{const index=offset+localIndex;return {
              product_id:String(9007199254740993200n+BigInt(index)*10n),product_name:`部分加载商品 ${index}`,inventory_quantity:10,
              skus:[{sku_id:String(9007199254740993201n+BigInt(index)*10n),sale_price_range:{lowest_price_value:'50'},inventory_quantity:10}]
            };})}});
          }
          if(self.flashScenario)return Response.json({code:0,data:{total_count:3,products:Array.from({length:3},(_,index)=>({
            product_id:String(9007199254740993111n+BigInt(index)*10n),product_name:`离线恢复商品 ${index+1}`,inventory_quantity:10,
            skus:[{sku_id:String(9007199254740993112n+BigInt(index)*10n),sale_price_range:{lowest_price_value:'50'},inventory_quantity:10}]
          }))}});
          return new Response('{"code":0,"data":{"total_count":1,"products":[{"product_id":9007199254740993111,"product_name":"离线秒杀商品","inventory_quantity":0,"skus":[{"sku_id":9007199254740993112,"sku_name":"离线 SKU","inventory_quantity":0,"sale_price_range":{"lowest_price":"50.00","lowest_price_value":"50"}}]}]}}');
        };
        self.fetch=async(value,options)=>{
          const url=new URL(value);
          const region=options?.headers?.['x-tt-oec-region'];
          self.fixtureRequests.push({path:url.pathname,origin:url.origin,region,method:options?.method||'GET',fp:url.searchParams.get('fp'),hasToken:url.searchParams.has('msToken'),page:url.searchParams.get('page_number'),pageSize:url.searchParams.get('page_size'),body:options?.body});
          if(url.hostname==='seller.tiktokshopglobalselling.com'&&url.pathname==='/api/v3/seller/common/get'){
            return new Response('{"code":0,"data":{"seller":{"seller_id":9007199254740993123,"shop_region":"US","seller_type":1}}}');
          }
          if(url.hostname==='seller-us.tiktok.com'&&url.pathname==='/api/v3/seller/common/get'){
            return new Response('{"code":0,"data":{"global_seller":{"global_seller_id":"17"},"seller":{"seller_id":1234567890123456789,"shop_region":"US","seller_type":2}}}');
          }
          if(url.hostname==='seller-de.tiktok.com'&&url.pathname==='/api/v3/seller/common/get'){
            return new Response('{"code":0,"data":{"global_seller":{"global_seller_id":"17"},"seller":{"seller_id":1234567890123456799,"shop_region":"DE","seller_type":2}}}');
          }
          if(url.hostname==='seller-de.tiktok.com'&&url.pathname==='/api/v1/promotion/flash_sale/create'){
            if(self.flashCreateGate){self.flashCreateEntered=true;self.waitFlashCreateEntry?.();await self.flashCreateGate;}
            if(self.flashPermissionDenied)return Response.json({code:17003134,message:'无创建新活动的权限'});
            if(self.flashPartial)return new Response('{"code":0,"data":{"promotion_id":9007199254740993113}}');
            if(self.flashScenario){
              self.scenarioCreates=(self.scenarioCreates??0)+1;
              const products=JSON.parse(options.body).flash_sale_products;
              if(self.flashScenario==='priceUnknown'&&self.scenarioCreates===2)return new Response('Bad Gateway',{status:502});
              if(self.scenarioCreates===1||self.flashScenario==='custom'){
                const price=self.flashScenario==='price'||self.flashScenario==='priceUnknown';
                const failed=(price||self.flashScenario==='partial')?products.slice(0,1):products;
                return Response.json({code:price?17003000:17003212,data:{failed_message:price?'product abnormal':'已在所选时段内报名参加其他促销活动',
                  failed_products:failed.map(product=>({product:{product_id:product.product_id},failed_skus:[{failed_detail:price?'历史最低价校验失败':'已参加其他活动'}]}))}});
              }
              return new Response('{"code":0,"data":{"promotion_id":9007199254740993113}}');
            }
            self.flashCreates=(self.flashCreates??0)+1;
            if(self.flashCreates===2)return new Response('Bad Gateway',{status:502});
            return new Response('{"code":0,"data":{"promotion_id":9007199254740993113}}');
          }
          const expectedSellerId=url.hostname==='seller-us.tiktok.com'?'1234567890123456789':'9007199254740993123';
          if(!['seller-us.tiktok.com','seller.us.tiktokshopglobalselling.com'].includes(url.hostname)||region!=='US'||url.searchParams.get('oec_seller_id')!==expectedSellerId)throw Error('unexpected regional request');
          if(url.pathname==='/api/v1/product/local/products/list'){
            if(self.opportunityProductCandidatesFixture){
              if(url.searchParams.get('page_size')!=='50'||url.searchParams.get('tab_id')!=='2')throw Error('Unexpected opportunity candidate request');
              const product=(id,product_name,total_available_stock,categoryId)=>({
                product_id:id,product_name,total_available_stock,categories:[{id:categoryId,name:'候选类目',level:3}]
              });
              return Response.json({code:0,data:{total_product_count:3,page_size:50,products:[
                product('9007199254740993290','模拟同类目在售商品',8,'77'),
                product('9007199254740993291','模拟同类目缺货商品',0,'77'),
                product('9007199254740993292','模拟其他类目商品',12,'88')
              ]}});
            }
            if(url.searchParams.get('page_size')==='1'){
              if(self.holdProductCount)await self.holdProductCount;
              return Response.json({code:0,data:{total_product_count:self.resumeProducts?101:self.multiPageProducts&&!self.deactivatedFixtureSecond?51:50,page_size:1}});
            }
            if(!self.multiPageProducts||self.deactivatedFixtureSecond&&!self.resumeProducts)return new Response(fixtureList);
            if(url.searchParams.get('page_size')!=='50')throw Error('Unexpected transport page size');
            if(self.resumeProducts){
              const common={total_product_count:101,page_size:50};
              const page=url.searchParams.get('page_number');
              if(page==='1')return new Response(fixtureList.replace('"total_product_count":50','"total_product_count":101'));
              if(page==='2'&&self.failProductPage)return Response.json({code:503},{status:503});
              const count=page==='2'?50:1;
              const rows=Array.from({length:count},(_,i)=>({product_id:String((page==='2'?3000:4000)+i),product_name:`续读测试第 ${page} 页-${i}`}));
              return Response.json({code:0,data:{...common,products:rows}});
            }
            return url.searchParams.get('page_number')==='2'?
              Response.json({code:0,data:{products:[{product_id:'9007199254740993999',product_name:'第二页商品'}],total_product_count:51,page_size:50}}):
              new Response(fixtureList.replace('"total_product_count":50','"total_product_count":51'));
          }
          if(url.pathname==='/api/v2/insights/seller/ttp/product/list'){
            if(self.failProductMetricRange)return new Response(null,{status:503});
            if(!self.multiPageProducts)return new Response(fixtureMetrics);
            const request=JSON.parse(options.body).request;
            if('product_ids' in request.filter){
              if(request.list_control.pagination.page!==0||request.filter.product_ids.some(id=>typeof id!=='string'))throw Error('Visible metric priority changed the source protocol');
              // The filtered endpoint returns the same real subset as the full
              // endpoint; absent source rows must not gain synthetic zero stats.
              return Response.json({code:0,data:{items:request.filter.product_ids.filter(id=>id==='9007199254740993999').map(id=>({meta:{product_id:id},stats:{impression_cnt:8}}))}});
            }
            if(request.list_control.pagination.page===1)return Response.json({code:0,data:{items:[{meta:{product_id:'9007199254740993999'},stats:{impression_cnt:8}}]}});
            return Response.json({code:0,data:{items:[],list_control:{next_pagination:{total_page:2}}}});
          }
          if(url.pathname===opportunityPath){
            if(JSON.parse(options.body).theme_code?.[0]!=='most_wanted')throw Error('Missing default LOCAL-US source parameters');
            return Response.json({code:0,data:[{lead_id:'overview-opportunity',lead_name:'首页商机',opportunity_type:2,level3_cate_name_key:'magellan_77'}],total_product_count:1});
          }
          if(url.pathname==='/api/v1/product/product_creation/preload_all_categories')return Response.json({code:0,categories:[
            {id:'1',parent_id:'0',name:'一级类目'},{id:'2',parent_id:'1',name:'二级类目'},{id:'77',parent_id:'2',name:'配件'}]});
          if(url.pathname==='/api/v1/product/products/deactivate'||url.pathname==='/api/v1/product/products/delete'){
            if(self.batchDeactivateFixture){
              const ids=JSON.parse(options.body).product_ids;
              const batch=self.batchDeactivateFixture.length;
              await new Promise(resolve=>{
                self.batchDeactivateFixture.push({ids,resolve});
                self.batchDeactivateFixtureReady[batch].resolve();
              });
              return batch===0?Response.json({code:0,data:{failed_product_ids:[ids[0]]}}):Response.json({code:12,message:'模拟第二组未完成'});
            }
            self.deactivatedFixtureSecond=true;
            return Response.json({code:0,data:{failed_product_ids:[]}});
          }
          throw Error('unexpected fixture endpoint');
        };
      },{fixtureList,fixtureMetrics,opportunityPath});
      await seller.goto(merchantOrigin+'/product/manage');
      const merchantNavigation=seller.waitForEvent('framenavigated',{predicate:frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?')});
      await seller.locator('#tk-personal-page-root [data-open-main]').click();
      const merchantFrame=await merchantNavigation;
      try {
        await merchantFrame.locator('[data-nav="products"]').click();
        await merchantFrame.getByText(fixtureTitle,{exact:true}).waitFor({timeout:10000});
        await merchantFrame.locator('[data-product-summary]').getByText('曝光覆盖率 0%',{exact:true}).waitFor();
      } catch(error) {
        const visible=await merchantFrame.locator('main').innerText({timeout:1000}).catch(()=> 'frame unavailable');
        const requests=await worker.evaluate(()=>self.fixtureRequests).catch(()=>null);
        throw Error(`Cross-border fixture failed. Requests: ${JSON.stringify(requests)}. Panel: ${visible}`,{cause:error});
      }
      const merchantCalls=await worker.evaluate(()=>self.fixtureRequests);
      assert.deepEqual(merchantCalls.filter(call=>call.path!=='/api/v3/seller/common/get').map(call=>call.path),['/api/v1/product/local/products/list','/api/v2/insights/seller/ttp/product/list','/api/v2/insights/seller/ttp/product/list']);
      assert.ok(merchantCalls.some(call=>call.path.endsWith('/ttp/product/list')&&JSON.parse(call.body).request.filter.product_ids));
      assert.ok(merchantCalls.some(call=>call.path.endsWith('/ttp/product/list')&&!JSON.parse(call.body).request.filter.product_ids));
      assert.ok(merchantCalls.filter(call=>call.path==='/api/v3/seller/common/get').length>=4,'panel and native tool retain before/after merchant verification');
      report.tests.crossborderProductRead=merchantCalls;
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      const nativeRequestsBeforeOverview=intercepted.filter(entry=>entry.path.endsWith('/products/list')).length;
      await seller.goto('https://seller-us.tiktok.com/homepage');
      await seller.evaluate(()=>fetch('/api/seller-test/overview?oec_seller_id=1234567890123456789&fp=overview-stub&msToken=do-not-copy').then(response=>response.json()));
      const overviewNavigation=seller.waitForEvent('framenavigated',{predicate:frame=>frame.url().startsWith('chrome-extension://'+extensionId+'/app.html?')});
      await seller.locator('#tk-personal-page-root [data-open-main]').click();
      const overviewFrame=await overviewNavigation;
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.getByText(fixtureTitle,{exact:true}).waitFor();
      await overviewFrame.locator('[data-product-summary]').getByText('曝光覆盖率 0%',{exact:true}).waitFor();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      const overviewCalls=await worker.evaluate(()=>self.fixtureRequests);
      const overviewRead=overviewCalls.filter(call=>call.path.endsWith('/products/list'));
      assert.equal(overviewRead.length,2,'cached content is revalidated even when the store count is unchanged');
      assert.equal(overviewRead[0].fp,'overview-stub');
      assert.equal(overviewRead[0].hasToken,false);
      assert.equal(intercepted.filter(entry=>entry.path.endsWith('/products/list')).length,nativeRequestsBeforeOverview);
      report.tests.overviewProductRead=overviewCalls;
      await overviewFrame.evaluate(async()=>{
        const {addCollectionRecords}=await import(chrome.runtime.getURL('collection-workspace.js'));
        const current={sellerId:'1234567890123456789',region:'US',origin:'https://seller-us.tiktok.com'};
        const source_opportunity_id='overview-opportunity';
        await addCollectionRecords(current,[{id:'overview-1688',platform:'1688',source_opportunity_id}]);
        await addCollectionRecords({...current,sellerId:'1234567890123456790'},[{id:'overview-amazon',platform:'amazon',source_opportunity_id}]);
      });
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      await overviewFrame.locator('[data-nav="opportunities"]').click();
      await overviewFrame.getByText('首页商机',{exact:true}).waitFor();
      await overviewFrame.getByRole('columnheader',{name:'搜索次数'}).waitFor();
      const collected=overviewFrame.locator('[data-lead-id="overview-opportunity"] [data-opportunity-collections]');
      await collected.getByText('1688',{exact:true}).waitFor();
      assert.equal(await collected.locator('[data-opportunity-source="amazon"]').count(),0);
      assert.equal(await overviewFrame.getByRole('button',{name:'已采集（1688）',exact:true}).isEnabled(),true);
      const overviewOpportunityCalls=await worker.evaluate(()=>self.fixtureRequests);
      assert.deepEqual(overviewOpportunityCalls.map(call=>call.path),['/api/v3/seller/common/get',opportunityPath,'/api/v3/seller/common/get']);
      assert.equal(overviewOpportunityCalls[1].fp,'overview-stub');
      assert.equal(overviewOpportunityCalls[1].hasToken,false);
      report.tests.overviewOpportunityRead=overviewOpportunityCalls;
      await overviewFrame.evaluate(async()=>{
        const {removeCollectionRecords}=await import(chrome.runtime.getURL('collection-workspace.js'));
        await removeCollectionRecords({sellerId:'1234567890123456789',region:'US',origin:'https://seller-us.tiktok.com'},'1688',['overview-1688']);
      });
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.locator('[data-nav="opportunities"]').click();
      await collected.getByText('-',{exact:true}).waitFor();
      report.tests.opportunityCollectionBadgesFollowCurrentShopAndRemoval=true;
      await worker.evaluate(()=>{self.fixtureRequests=[];self.opportunityProductCandidatesFixture=true;});
      await overviewFrame.getByRole('button',{name:'店内匹配预览',exact:true}).click();
      const match=overviewFrame.getByRole('dialog');
      await match.getByText('同类目有库存商品 1 件',{exact:true}).waitFor();
      await match.getByText('模拟同类目在售商品',{exact:true}).waitFor();
      await match.getByText('ID: 9007199254740993290',{exact:true}).waitFor();
      assert.equal(await match.getByText('模拟同类目缺货商品',{exact:true}).count(),0);
      assert.equal(await match.getByText('模拟其他类目商品',{exact:true}).count(),0);
      const candidateCalls=await worker.evaluate(()=>self.fixtureRequests);
      assert.equal(candidateCalls.filter(call=>call.path.endsWith('/products/list')).length,1);
      assert.ok(candidateCalls.every(call=>call.method==='GET'));
      await match.getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.opportunityCurrentShopProductMatch={readOnly:true,category:true,positiveStock:true,exactLongId:true};
      await worker.evaluate(()=>{self.fixtureRequests=[];self.multiPageProducts=true;self.opportunityProductCandidatesFixture=false;});
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
      await overviewFrame.getByText('已读 / 总数 51/51',{exact:true}).waitFor();
      const listReload=await worker.evaluate(()=>self.fixtureRequests);
      assert.equal(listReload.filter(call=>call.path.endsWith('/products/list')).length,2);
      assert.equal(listReload.filter(call=>call.path.endsWith('/ttp/product/list')).length,0);
      await overviewFrame.getByRole('button',{name:'重新加载 GMV 数据',exact:true}).click();
      await overviewFrame.getByText('曝光覆盖率 2%',{exact:true}).waitFor();
      // Visible metrics arrive before the full unfiltered range is complete.
      await overviewFrame.getByRole('button',{name:'重新加载 GMV 数据',exact:true}).waitFor();
      await overviewFrame.waitForFunction(()=>!document.querySelector('[data-action="reload-product-metrics"]').disabled);
      assert.ok((await overviewFrame.locator('.product-table tbody tr').first().locator('.metric-value').allTextContents()).every(value=>value==='-'),'missing source metrics remain unknown after both priority and full reads');
      await overviewFrame.getByRole('button',{name:'批量优化激活',exact:true}).click();
      await overviewFrame.getByText('没有符合批量优化条件的商品。',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'第 2 页',exact:true}).click();
      await overviewFrame.locator('.product-table').getByText('第二页商品',{exact:true}).waitFor();
      await overviewFrame.getByRole('checkbox',{name:'选择商品 9007199254740993999',exact:true}).check();
      await overviewFrame.getByRole('button',{name:'批量优化激活',exact:true}).click();
      await overviewFrame.getByRole('heading',{name:'选择标题优化方式',exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'取消',exact:true}).click();
      await overviewFrame.getByRole('checkbox',{name:'选择商品 9007199254740993999',exact:true}).uncheck();
      report.tests.productTitleBatchRespectsExplicitSelection=true;
      await overviewFrame.getByRole('button',{name:'筛选商品',exact:true}).click();
      const basicFilters=overviewFrame.locator('#product-filters');
      const keyword=basicFilters.locator('[name=keyword]');
      await keyword.click();assert.equal(await keyword.evaluate(node=>document.activeElement===node),true);
      await seller.keyboard.insertText('第二页商品');assert.equal(await keyword.inputValue(),'第二页商品');
      for(const key of ['days','updateDays']){
        const input=basicFilters.locator(`[name=${key}]`);
        await input.click();await seller.keyboard.type('4.5');assert.equal(await input.inputValue(),'4.5');
        await seller.keyboard.press('ControlOrMeta+a');await seller.keyboard.press('Backspace');
      }
      const originalStart=await basicFilters.locator('[name="dateStart"]').inputValue();
      const originalEnd=await basicFilters.locator('[name="dateEnd"]').inputValue();
      for(const [field,label,date] of [['dateStart','选择曝光开始日期',originalStart],['dateEnd','选择曝光结束日期',originalEnd]]){
        await basicFilters.getByRole('button',{name:label,exact:true}).click();
        const calendar=basicFilters.getByRole('dialog',{name:'曝光数据日期'});
        await calendar.getByRole('button',{name:'上个月',exact:true}).click();
        await calendar.getByRole('button',{name:'下个月',exact:true}).click();
        await calendar.getByRole('button',{name:date,exact:true}).click();
        assert.equal(await basicFilters.locator(`[name=${field}]`).inputValue(),date);
      }
      await basicFilters.getByRole('button',{name:'近15天',exact:true}).click();
      await worker.evaluate(()=>{self.failProductMetricRange=true;});
      await basicFilters.getByRole('button',{name:'搜索',exact:true}).click();
      await overviewFrame.getByText(/加载曝光数据失败/).waitFor();
      await overviewFrame.getByText('已选 0 项 · 共 51 条',{exact:true}).waitFor();
      assert.equal(await basicFilters.locator('[name="keyword"]').inputValue(),'第二页商品');
      await worker.evaluate(()=>{self.failProductMetricRange=false;});
      await basicFilters.locator('[name="dateStart"]').fill(originalStart);
      report.tests.productDateFilterFailurePreservesAppliedList=true;
      await overviewFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await overviewFrame.getByText('已选 0 项 · 共 1 条',{exact:true}).waitFor();
      const completeDownload=seller.waitForEvent('download');
      await overviewFrame.getByRole('button',{name:'数据导出',exact:true}).click();
      const completeCsv=await fs.readFile(await (await completeDownload).path(),'utf8');
      assert.equal(completeCsv.split('\r\n').length,52);
      assert.match(completeCsv,/9007199254740993999/);
      await overviewFrame.getByRole('button',{name:'重置',exact:true}).click();
      await overviewFrame.getByRole('combobox',{name:'每页商品数量'}).selectOption('500');
      const productTable=overviewFrame.locator('.product-table-wrap');
      assert.equal(await productTable.locator('.product-data-row').count(),24);
      await overviewFrame.getByRole('checkbox',{name:'选择本页商品',exact:true}).check();
      await overviewFrame.getByText('已选 51 项 · 共 51 条',{exact:true}).waitFor();
      await overviewFrame.getByRole('checkbox',{name:'选择本页商品',exact:true}).uncheck();
      await productTable.evaluate(table=>{table.scrollTop=table.scrollHeight;});
      await overviewFrame.locator('.product-table').getByText('第二页商品',{exact:true}).waitFor();
      assert.equal(await productTable.locator('.product-data-row').count(),24);
      await productTable.evaluate(table=>{table.scrollTop=0;});
      await overviewFrame.getByText(fixtureTitle,{exact:true}).waitFor();
      report.tests.productVirtualRows={total:51,mounted:24,firstAndLastReachable:true};
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      await overviewFrame.getByRole('button',{name:'重新加载 GMV 数据',exact:true}).click();
      await overviewFrame.getByText('曝光覆盖率 2%',{exact:true}).waitFor();
      const metricsReload=await worker.evaluate(()=>self.fixtureRequests);
      assert.equal(metricsReload.filter(call=>call.path.endsWith('/products/list')).length,0);
      assert.equal(metricsReload.filter(call=>call.path.endsWith('/ttp/product/list')).length,3);
      assert.equal(metricsReload.filter(call=>call.path.endsWith('/ttp/product/list')&&!JSON.parse(call.body).request.filter.product_ids).length,2);
      report.tests.storeWideProducts={listCount:51,coverage:2,localPagination:true,crossPageFilter:true,fullExport:true,independentMetricsReload:true};
      const categoryTrigger=basicFilters.locator('[data-action=choose-product-categories]');
      await categoryTrigger.click();
      const categoryOptions=basicFilters.getByRole('group',{name:'商品类目选项'});
      await categoryOptions.getByText('一级类目',{exact:true}).click();
      await categoryOptions.getByText('二级类目',{exact:true}).click();
      await categoryOptions.getByRole('checkbox',{name:'配件',exact:true}).click();
      assert.equal(await categoryTrigger.textContent(),'一级类目 / 二级类目 / 配件');
      await seller.keyboard.press('Escape');await categoryOptions.waitFor({state:'hidden'});
      await overviewFrame.getByRole('button',{name:'搜索',exact:true}).click();
      await overviewFrame.getByText('已选 0 项 · 共 50 条',{exact:true}).waitFor();
      await categoryTrigger.click();assert.equal(await categoryOptions.getByRole('checkbox',{name:'一级类目',exact:true}).isChecked(),true);
      await basicFilters.getByRole('button',{name:'清空商品类目',exact:true}).click();
      assert.equal(await categoryTrigger.textContent(),'选择类目');
      await basicFilters.getByRole('button',{name:'搜索',exact:true}).click();
      await overviewFrame.getByText('已选 0 项 · 共 51 条',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'曝光筛选',exact:true}).click();
      const exposure=overviewFrame.locator('#exposure-filters');
      const comparison=exposure.getByRole('combobox').first();
      await comparison.click();
      await exposure.getByRole('listbox',{name:'曝光筛选运算符'}).getByRole('option',{name:'大于',exact:true}).click();
      assert.equal(await comparison.textContent(),'大于');
      const threshold=exposure.locator('input[type=number]').first();
      await threshold.click();await seller.keyboard.type('7.5');assert.equal(await threshold.inputValue(),'7.5');
      await exposure.getByRole('button',{name:'应用筛选',exact:true}).click();
      await overviewFrame.getByText('已选 0 项 · 共 1 条',{exact:true}).waitFor();
      await exposure.getByRole('button',{name:'重置',exact:true}).click();
      await overviewFrame.getByText('已选 0 项 · 共 51 条',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'曝光筛选',exact:true}).click();
      report.tests.productFilterControls={actualDrawer:true,keyboardTextAndNumbers:true,calendarPointer:true,categoryPathAndClear:true,exposureOptionPointerAndApply:true};
      await worker.evaluate(()=>{self.fixtureRequests=[];self.holdProductCount=new Promise(resolve=>{self.releaseProductCount=resolve;});});
      const reloaded=seller.waitForEvent('framenavigated',{predicate:candidate=>candidate===overviewFrame});
      await overviewFrame.evaluate(()=>location.reload());
      await reloaded;
      try{
        await overviewFrame.getByText('已显示缓存 · 正在核对数量',{exact:true}).waitFor();
        await overviewFrame.getByText('已读 / 总数 51/51',{exact:true}).waitFor();
        await productTable.evaluate(table=>{table.scrollTop=table.scrollHeight;});
        await overviewFrame.locator('.product-table').getByText('第二页商品',{exact:true}).waitFor();
      }finally{
        await worker.evaluate(()=>{self.releaseProductCount();self.holdProductCount=null;});
      }
      await overviewFrame.getByText('曝光覆盖率 2%',{exact:true}).waitFor();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      const fromCache=await worker.evaluate(()=>self.fixtureRequests);
      assert.deepEqual(fromCache.filter(call=>call.path.endsWith('/products/list')).map(call=>[call.page,call.pageSize]),[['1','1'],['1','50'],['2','50']]);
      assert.equal(fromCache.filter(call=>call.path.endsWith('/ttp/product/list')).length,0);
      report.tests.productSnapshotBeforeCount=true;
      await overviewFrame.getByRole('button',{name:'清理无流量',exact:true}).click();
      await overviewFrame.locator('dialog').getByText('符合条件 50 件',{exact:true}).waitFor();
      for(const [name,value] of [['days','1.5'],['updated','1.5'],['limit','0.5']]){
        const input=overviewFrame.locator(`#traffic-filters [name="${name}"]`);
        await input.fill(value);assert.equal(await input.evaluate(element=>element.checkValidity()),true);
      }
      await overviewFrame.locator('dialog').getByText('符合条件 50 件',{exact:true}).waitFor();
      report.tests.originalFractionalTrafficFilters=true;
      assert.equal((await worker.evaluate(()=>self.fixtureRequests)).filter(call=>call.path.endsWith('/ttp/product/list')).length,0);
      await overviewFrame.getByRole('button',{name:'一键下架',exact:true}).click();
      await overviewFrame.getByRole('heading',{name:'确认下架',exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'取消',exact:true}).click();
      assert.equal((await worker.evaluate(()=>self.fixtureRequests)).some(call=>call.path.endsWith('/deactivate')),false);
      const second=overviewFrame.locator('tbody tr').filter({hasText:'第二页商品'});
      await second.getByRole('button',{name:'下架商品',exact:true}).click();
      await overviewFrame.getByRole('button',{name:'确认下架',exact:true}).click();
      await overviewFrame.getByText('成功 1 件',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'关闭',exact:true}).click();
      await second.waitFor({state:'detached'});
      await overviewFrame.getByText('已读 / 总数 50/50',{exact:true}).waitFor();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      const deactivate=(await worker.evaluate(()=>self.fixtureRequests)).find(call=>call.path.endsWith('/deactivate'));
      assert.deepEqual(JSON.parse(deactivate.body),{product_ids:['9007199254740993999'],sale_platforms:[0]});
      await worker.evaluate(()=>{self.fixtureRequests=[];self.resumeProducts=true;self.failProductPage=true;});
      await overviewFrame.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
      await overviewFrame.getByRole('alert').getByText(/第 2 页加载失败/).waitFor();
      await overviewFrame.getByText('部分商品数据',{exact:true}).waitFor();
      const partialCount=await overviewFrame.locator('.product-status-values').first().innerText();
      assert.match(partialCount,/已读 \/ 总数\s+(?:50|51)\/101/,'failed page stops pending reads; only already settled source pages remain usable');
      await overviewFrame.getByRole('button',{name:'清理无流量',exact:true}).click();
      await overviewFrame.locator('dialog output').filter({hasText:/符合条件 \d+ 件/}).waitFor();
      await overviewFrame.getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.partialProductTrafficPreview=true;
      await worker.evaluate(()=>{self.fixtureRequests=[];self.failProductPage=false;});
      await overviewFrame.getByRole('button',{name:'重试',exact:true}).click();
      await overviewFrame.getByText('已读 / 总数 101/101',{exact:true}).waitFor();
      const resumed=await worker.evaluate(()=>self.fixtureRequests);
      assert.deepEqual(resumed.filter(call=>call.path.endsWith('/products/list')).map(call=>call.page).sort(),['1','2','3']);
      report.tests.productManagementCompletion={categoryAncestors:true,persistentCache:true,resumeFailedPage:true,zeroTrafficPreview:true,confirmedDeactivate:true};
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      await overviewFrame.locator('[data-nav="settings"]').click();
      await overviewFrame.locator('#cache-settings input[value="metrics"]').check();
      await overviewFrame.getByRole('button',{name:'清除选中缓存',exact:true}).click();
      await overviewFrame.getByText('已清除：GMV/曝光统计缓存',{exact:true}).waitFor();
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.getByText('曝光覆盖率 0%',{exact:true}).waitFor();
      const afterMetricsClear=await worker.evaluate(()=>self.fixtureRequests);
      assert.equal(afterMetricsClear.filter(call=>call.path.endsWith('/ttp/product/list')).length,3);
      assert.equal(afterMetricsClear.filter(call=>call.path.endsWith('/ttp/product/list')&&!('product_ids' in JSON.parse(call.body).request.filter)).length,2);
      assert.equal(afterMetricsClear.filter(call=>call.path.endsWith('/products/list')).length,0);
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      await overviewFrame.locator('[data-nav="settings"]').click();
      await overviewFrame.locator('#cache-settings input[value="productList"]').check();
      await overviewFrame.getByRole('button',{name:'清除选中缓存',exact:true}).click();
      await overviewFrame.getByText('已清除：商品列表缓存',{exact:true}).waitFor();
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.getByText('已读 / 总数 101/101',{exact:true}).waitFor();
      const afterProductClear=await worker.evaluate(()=>self.fixtureRequests);
      assert.deepEqual(afterProductClear.filter(call=>call.path.endsWith('/products/list')).map(call=>call.page).sort(),['1','2','3']);
      assert.equal(afterProductClear.filter(call=>call.path.endsWith('/ttp/product/list')).length,0);
      report.tests.selectiveProductCacheClear=true;
      await worker.evaluate(()=>{
        self.batchDeactivateFixture=[];
        self.batchDeactivateFixtureReady=Array.from({length:2},()=>Promise.withResolvers());
      });
      const pageSize=overviewFrame.getByRole('combobox',{name:'每页商品数量'}),previousPageSize=await pageSize.inputValue();
      await pageSize.selectOption('500');
      await overviewFrame.getByRole('checkbox',{name:'选择本页商品'}).check();
      await overviewFrame.getByText('已选 101 项 · 共 101 条',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'批量下架',exact:true}).click();
      await overviewFrame.getByRole('button',{name:'确认下架',exact:true}).click();
      await overviewFrame.getByText('正在下架 101 件商品（第 1/2 组）…',{exact:true}).waitFor();
      await worker.evaluate(async()=>{await self.batchDeactivateFixtureReady[0].promise;self.batchDeactivateFixture[0].resolve();});
      await overviewFrame.getByText('正在下架 101 件商品（第 2/2 组）…',{exact:true}).waitFor();
      await worker.evaluate(async()=>{await self.batchDeactivateFixtureReady[1].promise;self.batchDeactivateFixture[1].resolve();});
      await overviewFrame.getByText('成功 99 件，失败 1 件，待核验 1 件',{exact:true}).waitFor();
      await overviewFrame.getByText('本轮下架已停止，未确认下架的商品仍保留在列表中。',{exact:true}).waitFor();
      await overviewFrame.getByRole('button',{name:'关闭',exact:true}).click();
      await overviewFrame.getByText('已选 2 项 · 共 2 条',{exact:true}).waitFor();
      const deactivateGroups=await worker.evaluate(()=>self.batchDeactivateFixture.map(batch=>batch.ids.length));
      assert.deepEqual(deactivateGroups,[100,1]);
      await overviewFrame.getByRole('checkbox',{name:'选择本页商品'}).uncheck();
      await pageSize.selectOption(previousPageSize);
      await worker.evaluate(()=>{self.batchDeactivateFixture=null;});
      report.tests.productBatchDeactivateProgress={deactivateGroups,confirmedRemoved:99,failedAndUnresolvedSelected:2};
      await overviewFrame.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
      await overviewFrame.getByText('已读 / 总数 101/101',{exact:true}).waitFor();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      await worker.evaluate(()=>{self.fixtureRequests=[];self.resumeProducts=false;self.multiPageProducts=false;});
      const reloadedAfterCountChange=seller.waitForEvent('framenavigated',{predicate:candidate=>candidate===overviewFrame,timeout:10000});
      await overviewFrame.evaluate(()=>location.reload());
      await reloadedAfterCountChange;
      await overviewFrame.getByText('已读 / 总数 50/50',{exact:true}).waitFor();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      const changedCount=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/products/list')));
      assert.deepEqual(changedCount.map(call=>call.pageSize),['1','50']);
      report.tests.changedProductCountRefreshesSnapshot=true;
      await overviewFrame.evaluate(async()=>{
        const {addCollectionRecords}=await import(chrome.runtime.getURL('collection-workspace.js'));
        const scope={sellerId:'1234567890123456789',region:'US',origin:'https://seller-us.tiktok.com'};
        await addCollectionRecords(scope,[{id:'test-collect-1',platform:'1688',product_name:'模拟采集货源',product_id:'9007199254740993990',collection_status:'success'}]);
        await addCollectionRecords({...scope,sellerId:'1234567890123456790'},[{id:'test-collect-2',platform:'1688',product_name:'其他店货源',product_id:'9007199254740993991'}]);
      });
      await overviewFrame.locator('[data-nav="collections"]').click();
      await overviewFrame.getByText('模拟采集货源',{exact:true}).waitFor();
      assert.equal(await overviewFrame.getByText('其他店货源',{exact:true}).count(),0);
      await overviewFrame.getByRole('button',{name:'刷新',exact:true}).click();
      await overviewFrame.getByText('模拟采集货源',{exact:true}).waitFor();
      report.tests.collectionWorkspaceRoutesToCurrentShop=true;
      await overviewFrame.locator('[data-nav="products"]').click();
      await productTable.evaluate(table=>{table.scrollTop=0;});
      await overviewFrame.locator(`[data-action="row-image"][data-id="${fixtureId}"]`).click();
      const imageBatch=overviewFrame.getByRole('dialog');
      await imageBatch.getByRole('heading',{name:'AI图片优化',exact:true}).waitFor();
      await imageBatch.getByRole('checkbox',{name:'主图 1',exact:true}).waitFor();
      assert.equal(await imageBatch.getByRole('checkbox',{name:'主图 1',exact:true}).isChecked(),true);
      assert.equal(await imageBatch.getByRole('checkbox',{name:'详情图 1',exact:true}).isChecked(),false);
      await imageBatch.getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.imageBatchReadsCurrentProductMainWorld=true;
      await overviewFrame.locator(`[data-action="download-image"][data-id="${fixtureId}"]`).click();
      const originals=overviewFrame.getByRole('dialog');
      await originals.getByRole('heading',{name:'下载商品原图',exact:true}).waitFor();
      await originals.getByText('· 主图 1 张 · SKU 图 1 张',{exact:true}).waitFor();
      const originalsDownload=seller.waitForEvent('download',{timeout:10000});
      await originals.getByRole('button',{name:'下载 2 张原图（ZIP）',exact:true}).click();
      const packedOriginals=await fs.readFile(await (await originalsDownload).path());
      assert.ok(packedOriginals.includes(Buffer.from(`${fixtureId}/商品主图/主图_01.gif`)));
      assert.ok(packedOriginals.includes(Buffer.from(`${fixtureId}/SKU图/规格_01_模拟规格.gif`)));
      await originals.getByRole('button',{name:'关闭',exact:true}).click();
      report.tests.originalProductImagesDownloadMainAndSkuZip=true;
      await overviewFrame.locator('[data-nav="settings"]').click();
      await overviewFrame.getByRole('spinbutton',{name:'商品管理每页数量',exact:true}).fill('100');
      await overviewFrame.locator('button[form="product-fetch-settings"]').click();
      await overviewFrame.getByText('配置保存成功',{exact:true}).waitFor();
      await worker.evaluate(()=>{self.fixtureRequests=[];});
      await overviewFrame.locator('[data-nav="products"]').click();
      await overviewFrame.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
      await overviewFrame.getByText('商品数据',{exact:true}).waitFor();
      const configuredBatch=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/products/list')));
      assert.deepEqual(configuredBatch.map(call=>call.pageSize),['100']);
      report.tests.productFetchSizeUsesSavedSetting=true;
      await overviewFrame.locator(`[data-action="optimize"][data-id="${fixtureId}"]`).click();
      assert.ok(await overviewFrame.getByRole('radio',{name:'官方AI建议（免费）'}).isChecked());
      await worker.evaluate(()=>{
        self.originalTabsUpdate=chrome.tabs.update.bind(chrome.tabs);
        chrome.tabs.update=(tabId,options)=>{
          const url=options?.url;
          return self.originalTabsUpdate(tabId,{...options,...(url?.includes('/product/edit/')?{url:url.replace('/product/edit/','/product/local/edit/')+'?fixture=platform-redirect'}:{})});
        };
      });
      const editorOpened=context.waitForEvent('page');
      await seller.evaluate(()=>localStorage.removeItem('native-editor-fixture-save'));
      await overviewFrame.getByRole('button',{name:'确认并继续',exact:true}).click();
      const editor=await editorOpened;
      await editor.waitForURL(`https://seller-us.tiktok.com/product/local/edit/${fixtureId}?fixture=platform-redirect`);
      const editorStatus=editor.locator('.official-editor-status [role="status"]');
      try{await editor.waitForEvent('close',{timeout:30000});}
      catch(error){
        report.tests.officialEditor={status:await editorStatus.allTextContents(),requests:await worker.evaluate(()=>self.fixtureRequests.map(call=>call.path).slice(-6)),pendingIntents:await worker.evaluate(async()=>Object.keys(await chrome.storage.session.get(null)).filter(key=>key.startsWith('merchant-editor-intent:')).length)};
        throw error;
      }
      const actualSave=await seller.evaluate(()=>JSON.parse(localStorage.getItem('native-editor-fixture-save')||'null'));
      assert.deepEqual(actualSave,{title:'官方建议标题',brand:'AI 建议',submitted:true});
      await overviewFrame.getByText(/商品优化已处理：成功 1，失败 0，待确认 0/).waitFor();
      await worker.evaluate(()=>{chrome.tabs.update=self.originalTabsUpdate;});
      report.tests.officialEditor={recommendationApplied:true,brandSkipped:true,registeredNativeUpdate:true,localRouteRedirect:true,sourceBatchResult:true};
      report.tests.merchantWithoutGlobalSeller=true;
      const flashReadPath='/api/v2/promotion/search_products';
      const openNativePromotionPage=async(frame,expectedUrl,owner)=>{
        const matches=url=>url.href===expectedUrl;
        const fulfill=route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>隔离模拟店铺活动页</main>'});
        await context.route(matches,fulfill);
        let opened;
        try{
          const button=frame.getByRole('button',{name:'查看店铺活动',exact:true});
          assert.equal(await button.getAttribute('data-action'),'open-flash-activities');
          assert.ok((await button.getAttribute('class')).split(/\s+/).includes('primary'));
          const before=context.pages().length;
          [opened]=await Promise.all([context.waitForEvent('page'),button.click()]);
          await opened.waitForURL(expectedUrl);
          await opened.getByText('隔离模拟店铺活动页',{exact:true}).waitFor();
          assert.equal(opened.url(),expectedUrl);
          assert.equal(context.pages().length,before+1);
        }catch(error){
          if(opened){
            await opened.screenshot({path:path.join(reports,'flash-activity-popup-failure.png')});
            report.activityPopupFailure={url:opened.url(),html:(await opened.content()).slice(0,1800)};
          }
          throw error;
        }finally{
          if(opened)await opened.close();
          await owner.bringToFront();
          await context.unroute(matches,fulfill);
        }
      };
      const assertPageFlashRequest=(request,sellerId)=>{
        assert.equal(request.method(),'POST');
        assert.equal(request.headers()['content-type'],'application/json');
        assert.equal(request.headers()['x-tt-oec-region'],undefined);
        assert.equal(request.headers()['agw-js-conv'],undefined);
        assert.equal(new URL(request.url()).searchParams.get('oec_seller_id'),sellerId);
      };
      const chooseFlashCategory=async(frame,id)=>{
        const more=frame.locator('[data-action=flash-more][aria-expanded=false]');
        if(await more.count())await more.click();
        const picker=frame.locator('[data-promotion-category]');
        await picker.locator('summary[aria-label="商品类目"]').click();
        await picker.locator(`[data-promotion-category-id="${id}"]`).click();
        assert.equal(await picker.locator('[data-promotion-category-dropdown]').evaluate(element=>element.open),false);
        assert.equal(await frame.locator('dialog[open]').count(),0);
      };
      const observePromotionReplies=async frame=>frame.locator('body').evaluate(()=>{
        self.promotionSmokeReplies=[];
        self.promotionSmokeGroupReads=[];
        if(self.promotionSmokeObserver)return;
        self.promotionSmokeObserver=true;
        const original=chrome.runtime.sendMessage.bind(chrome.runtime);
        chrome.runtime.sendMessage=(message,...args)=>{
          const request=original(message,...args);
          return message?.type==='CREATE_FLASH_SALE_BATCH'&&request?.then?request.then(reply=>{self.promotionSmokeReplies.push(structuredClone(reply));return reply;}):request;
        };
        const originalGet=chrome.storage.local.get.bind(chrome.storage.local);
        chrome.storage.local.get=async keys=>{const result=await originalGet(keys);for(const key of ['flashGroupSize','discountGroupSize'])if(keys===key||Array.isArray(keys)&&keys.includes(key))self.promotionSmokeGroupReads.push({key,value:result[key]});return result;};
      });
      const waitFlashResult=async(frame,{created=0,failed=0,unknown=0,skipped=0,total=1,interrupted=false,id}={})=>{
        const title=`${interrupted?'秒杀创建已全部中断':unknown?'创建结果待核对':'批量创建完成'}：成功 ${created}${skipped?`，跳过 ${skipped}`:''}${failed?`，失败 ${failed}`:''}`;
        await frame.getByRole('heading',{name:title,exact:true}).waitFor();
        assert.equal(await frame.locator('[data-promotion-progress-success]').textContent(),String(created));
        assert.equal(await frame.locator('[data-promotion-progress-failed]').textContent(),String(failed));
        assert.equal(await frame.locator('[data-promotion-progress-current]').textContent(),String(created+failed+unknown+skipped));
        assert.match(await frame.locator('[data-promotion-progress]').textContent(),new RegExp(`进度：\\s*${created+failed+unknown+skipped}\\s*/\\s*${total}`));
        if(created)await frame.getByRole('dialog').getByRole('status').filter({hasText:`创建成功 ${created} 个秒杀活动，请在`}).waitFor();
        if(unknown){await frame.getByRole('heading',{name:`结果待确认活动（${unknown}）`,exact:true}).waitFor();await frame.getByText('部分请求结果待确认，请先查看店铺活动，再决定是否重新创建，避免重复提交。',{exact:true}).waitFor();}
        if(id){const replies=await frame.locator('body').evaluate(()=>self.promotionSmokeReplies);assert.ok(replies.some(reply=>reply?.ok&&reply.data?.status==='created'&&reply.data.id===id),'actual normalized creation reply retains exact promotion ID');}
      };
      await context.route('https://seller-us.tiktok.com'+flashReadPath+'?*',route=>{
        assertPageFlashRequest(route.request(),'1234567890123456789');
        return route.fulfill({json:{code:0,data:{total_count:2,products:[
          {product_id:fixtureId,product_name:'秒杀引流已选商品'},
          {product_id:'9007199254740993111',product_name:'其他秒杀候选'}
        ]}}});
      });
      await overviewFrame.locator(`[data-select="${fixtureId}"]`).check();
      await overviewFrame.getByRole('button',{name:'秒杀引流',exact:true}).click();
      await overviewFrame.getByText('秒杀引流已选商品',{exact:true}).waitFor();
      assert.equal(await overviewFrame.locator('#flash-search [name="productIds"]').inputValue(),fixtureId);
      assert.equal(await overviewFrame.getByText('其他秒杀候选',{exact:true}).count(),0);
      report.tests.flashLeadCarriesSelectedExactId=true;
      assert.ok(!(await worker.evaluate(()=>self.fixtureRequests)).some(call=>call.path===flashReadPath));
      await context.route('https://seller-de.tiktok.com/homepage',route=>route.fulfill({contentType:'text/html',body:'<main>Isolated German seller fixture</main>'}));
      await context.route('https://seller-de.tiktok.com/api/timezone-fixture?*',route=>route.fulfill({json:{code:0}}));
      const flashCalls=[];
      let heldFullRead=null,fullReadEntered=null;
      await context.route('https://seller-de.tiktok.com'+flashReadPath+'?*',async route=>{
        assertPageFlashRequest(route.request(),'1234567890123456799');
        const body=route.request().postDataJSON();
        flashCalls.push(body);
        if(heldFullRead&&body.page_size===1000){fullReadEntered?.();await heldFullRead;}
        const result=await worker.evaluate(async body=>{
          const response=self.germanFlashProducts(body);
          return {status:response.status,body:await response.text()};
        },body);
        return route.fulfill({...result,contentType:'application/json'});
      });
      await worker.evaluate(()=>{self.fixtureRequests=[];self.badFlashSale=true;});
      const flashSeller=await context.newPage();
      await flashSeller.goto('https://seller-de.tiktok.com/homepage');
      await flashSeller.evaluate(async()=>{await (await fetch('/api/timezone-fixture?oec_seller_id=1234567890123456799&timezone_name=Europe%2FBerlin')).text();});
      await flashSeller.locator('#tk-personal-page-root [data-open-main]').click();
      const flash=flashSeller.frameLocator('#tk-personal-page-root iframe');
      await flash.getByRole('alert').getByText(/响应不完整/).waitFor();
      await worker.evaluate(()=>{self.badFlashSale=false;});
      await flash.getByRole('button',{name:'同步商品'}).click();
      const flashRow=flash.getByRole('row').filter({hasText:'离线秒杀商品'});
      await flashRow.getByText('9007199254740993111',{exact:true}).waitFor();
      assert.equal(await flashRow.getByRole('cell',{name:'0',exact:true}).count(),1);
      assert.deepEqual((await flash.locator('.flash-table th').allTextContents()).map(value=>value.trim()),['','商品信息','库存','原价 ↕','关联活动','操作']);
      for(const label of ['预览活动','重新加载','重试读取','保存分组','预览 SKU'])assert.equal(await flash.getByRole('button',{name:label,exact:true}).count(),0);
      assert.equal(await flash.locator('.flash-workspace [data-flash-scope]').count(),0);
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).waitFor();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      await flash.locator('[data-flash-fold=advanced] summary').click();
      assert.equal(await flash.getByRole('button',{name:'保存秒杀分组配置',exact:true}).isEnabled(),false);
      await flash.locator('body').evaluate(()=>{
        const original=chrome.runtime.sendMessage.bind(chrome.runtime);
        self.failSnapshotSave=true;
        chrome.runtime.sendMessage=(message,...args)=>message.type==='SAVE_FLASH_SNAPSHOT'&&self.failSnapshotSave?Promise.resolve({ok:false,error:'模拟缓存空间不足'}):original(message,...args);
      });
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('alert').getByText(/模拟缓存空间不足/).waitFor();
      assert.equal(await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).isEnabled(),false);
      await flashRow.getByText('离线秒杀商品',{exact:true}).waitFor();
      await flash.locator('body').evaluate(()=>{self.failSnapshotSave=false;});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      await worker.evaluate(()=>{self.failFlashCount=true;});
      await flash.locator('body').evaluate(()=>location.reload());
      await flash.getByRole('alert').getByText(/继续使用上一份可创建商品快照/).waitFor();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      await worker.evaluate(()=>{self.failFlashCount=false;});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      const exclusionKey='flash-excluded:DE:1234567890123456799:9007199254740993111';
      await worker.evaluate(async key=>chrome.storage.local.set({[key]:{id:'9007199254740993111',name:'另一面板排除',excludedAt:123}}),exclusionKey);
      await flash.getByRole('button',{name:'已排除（1）',exact:true}).waitFor();
      assert.equal(await flashRow.count(),0);
      await worker.evaluate(async key=>chrome.storage.local.remove(key),exclusionKey);
      await flashRow.getByText('离线秒杀商品',{exact:true}).waitFor();
      await worker.evaluate(async key=>chrome.storage.local.set({[key]:{id:'9007199254740993111',name:'旧排除快照',excludedAt:123}}),exclusionKey);
      await flash.getByRole('button',{name:'已排除（1）',exact:true}).waitFor();
      await flash.locator('body').evaluate(()=>{
        const original=chrome.storage.local.get.bind(chrome.storage.local);self.originalExclusionGet=original;self.holdExclusionRead=true;
        chrome.storage.local.get=async keys=>{
          const value=await original(keys);
          if(self.holdExclusionRead&&Array.isArray(keys)&&keys.some(key=>key.startsWith('flash-excluded:DE:1234567890123456799:'))){
            self.holdExclusionRead=false;self.exclusionReadHeld=true;await new Promise(resolve=>{self.releaseExclusionRead=resolve;});
          }
          return value;
        };
      });
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      const exclusionFrame=flashSeller.frames().find(candidate=>candidate.url().startsWith('chrome-extension://'+extensionId+'/app.html'));
      await exclusionFrame.waitForFunction(()=>self.exclusionReadHeld===true);
      await worker.evaluate(async key=>chrome.storage.local.remove(key),exclusionKey);
      await flashRow.getByText('离线秒杀商品',{exact:true}).waitFor();
      await exclusionFrame.evaluate(()=>{self.releaseExclusionRead();chrome.storage.local.get=self.originalExclusionGet;});
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      await flashRow.getByText('离线秒杀商品',{exact:true}).waitFor();
      report.tests.promotionExclusionLateReadDoesNotResurrect=true;
      await flash.locator('#flash-search [name="keyword"]').fill('未应用草稿');
      let releaseFull;
      heldFullRead=new Promise(resolve=>{releaseFull=resolve;});
      const fullEntered=new Promise(resolve=>{fullReadEntered=resolve;});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await fullEntered;
      await flash.getByRole('button',{name:'重置',exact:true}).click();
      assert.equal(await flash.locator('#flash-search [name="keyword"]').inputValue(),'');
      releaseFull();heldFullRead=null;fullReadEntered=null;
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      report.tests.promotionSnapshotAndSync={failureVisible:true,rowsRemainReadable:true,retryRecovers:true,countFailureKeepsSavedSnapshot:true,exclusionsBroadcast:true,resetDuringFullReadContinues:true,unchangedGroupDisabled:true};
      await worker.evaluate(()=>{self.largeSkuFixture=true;});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      await flash.getByRole('button',{name:'SKU 设置',exact:true}).click();
      assert.equal(await flash.locator('[data-flash-sku]').count(),20);
      await flash.getByRole('dialog').getByRole('button',{name:'下一页',exact:true}).click();
      assert.equal(await flash.locator('[data-flash-sku]').count(),1);
      const pagedSku=flash.locator('[data-flash-sku]');
      await pagedSku.locator('[data-flash-sku-price]').fill('15');
      await flash.getByRole('dialog').getByRole('button',{name:'上一页',exact:true}).click();
      await flash.getByRole('dialog').getByRole('button',{name:'下一页',exact:true}).click();
      assert.equal(await pagedSku.locator('[data-flash-sku-price]').inputValue(),'15');
      await pagedSku.getByRole('button',{name:'恢复默认',exact:true}).click();
      await flashSeller.screenshot({path:path.join(reports,'promotion-sku-paging-desktop.png')});
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByRole('button',{name:'批量设置 SKU',exact:true}).click();
      assert.equal(await flash.locator('[data-flash-sku]').count(),20);
      for(const trigger of [flash.locator('[data-batch-mode]'),flash.locator('[data-flash-sku-mode]').first()]){
        await chooseSkuMode(flash,trigger,'指定秒杀价');
        await chooseSkuMode(flash,trigger,'折扣 % OFF');
        await chooseSkuMode(flash,trigger,'立减金额');
        assert.equal(await trigger.getAttribute('value'),'price_cut');
      }
      const batchValue=flash.locator('[data-batch-price]');
      const rowValue=flash.locator('[data-flash-sku-price]').first();
      for(const [value,unit] of [[batchValue,batchValue.locator('..').locator('.number-unit')],[rowValue,flash.locator('[data-flash-sku-unit]').first()]]){
        await unit.click();
        assert.equal(await value.evaluate(node=>document.activeElement===node),true);
        await flashSeller.keyboard.type('16');
        assert.equal(await value.inputValue(),'16');
      }
      assert.equal(await flash.getByRole('button',{name:'应用',exact:true}).isDisabled(),true,'batch entry is allowed without selection; applying still requires it');
      await flash.locator('[data-action="reset-flash-sku"]').first().click();
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await worker.evaluate(()=>{self.largeSkuFixture=false;});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click({trial:true});
      report.tests.promotionSkuEditor={singleAndBulkPageSize:20,secondPage:1,editPersistsAcrossPages:true,bulkRowsEditable:true,noInheritedMode:true,pointerSelectedAllThreeModes:true,pointerFocusedNumericFields:true};
      const completedSnapshotReads=flashCalls.length;
      await openNativePromotionPage(flash,'https://seller-de.tiktok.com/promotion/marketing-tools/management?tab=3',flashSeller);
      await flash.locator('#flash-search [name=keyword]').fill('离线秒杀');
      await flash.getByRole('button',{name:'查询',exact:true}).click();
      await flash.getByRole('button',{name:'筛选后全部创建秒杀活动',exact:true}).waitFor();
      await flash.getByRole('button',{name:'重置',exact:true}).click();
      await flash.locator('[data-flash-select="9007199254740993111"]').check();
      await flash.getByRole('button',{name:'(1)个创建秒杀活动',exact:true}).waitFor();
      await flash.locator('[data-flash-select="9007199254740993111"]').uncheck();
      await flash.locator('[data-flash-fold=limits] summary').click();
      await flash.getByLabel('客户限购',{exact:true}).fill('7');
      assert.equal(await flash.getByLabel('客户限购',{exact:true}).isEnabled(),true);
      await flash.getByRole('button',{name:/^SKU 设置(?: · 已设置)?$/}).click();
      await flash.getByRole('heading',{name:'SKU 设置',exact:true}).waitFor();
      await flash.getByRole('cell',{name:/^€\s*40\.00$/}).waitFor();
      await flash.getByText(/9007199254740993112/).waitFor();
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('20.56');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').press('Tab');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').press('ArrowUp');
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 价格数值').inputValue(),'21.56');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').press('ArrowDown');
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 价格数值').inputValue(),'20.56');
      assert.equal(await flash.locator('[data-flash-sku-unit]').textContent(),'% OFF');
      await chooseSkuMode(flash,flash.getByLabel('SKU 9007199254740993112 价格模式'),'指定秒杀价');
      assert.equal(await flash.locator('[data-flash-sku-unit]').textContent(),'€');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('35.125');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').press('Tab');
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 价格数值').inputValue(),'35.13');
      await flash.getByLabel('SKU 9007199254740993112 总限购量').fill('12.5');
      await flash.getByLabel('SKU 9007199254740993112 总限购量').press('Tab');
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 总限购量').inputValue(),'13');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('35');
      await flash.getByLabel('SKU 9007199254740993112 总限购量').fill('12');
      await flash.getByRole('cell',{name:/^€\s*35\.00$/}).waitFor();
      assert.equal(await flash.getByRole('button',{name:'保存 SKU 设置',exact:true}).count(),0);
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 总限购量').inputValue(),'12');
      await flash.getByRole('cell',{name:/^€\s*35\.00$/}).waitFor();
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flashSeller.screenshot({path:path.join(reports,'flash-sale-original-entries.png'),fullPage:true});
      const beforeIncompleteSku=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length);
      await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('');
      await flash.getByRole('cell',{name:'待填写',exact:true}).waitFor();
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click();
      await flash.getByText(/价格设置无效，请填写有效数值/).waitFor();
      assert.equal(await flash.getByRole('heading',{name:'创建秒杀活动',exact:true}).count(),0);
      await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('35');
      await chooseSkuMode(flash,flash.getByLabel('SKU 9007199254740993112 价格模式'),'折扣 % OFF');
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 价格数值').inputValue(),'');
      await flash.getByRole('cell',{name:'待填写',exact:true}).waitFor();
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click();
      await flash.getByText(/价格设置无效，请填写有效数值/).waitFor();
      assert.equal(await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length),beforeIncompleteSku);
      await flash.getByLabel('总限购量',{exact:true}).fill('3');
      await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
      await chooseSkuMode(flash,flash.getByLabel('SKU 9007199254740993112 价格模式'),'指定秒杀价');
      await flash.getByLabel('SKU 9007199254740993112 价格数值').fill('35');
      await flash.getByLabel('SKU 9007199254740993112 总限购量').fill('');
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
      assert.equal(await flash.getByLabel('SKU 9007199254740993112 总限购量').inputValue(),'');
      await flash.getByLabel('SKU 9007199254740993112 总限购量').fill('12');
      await flash.getByRole('button',{name:'完成设置',exact:true}).click();
      await flash.getByLabel('总限购量',{exact:true}).fill('');
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click();
      await flash.getByRole('heading',{name:'创建秒杀活动',exact:true}).waitFor();
      await flash.locator('.flash-confirm-details dd').filter({hasText:/^5 次$/}).waitFor();
      await flash.getByText('当前 1 个商品参与秒杀活动',{exact:true}).waitFor();
      await flash.getByText('1 个 SKU 优先使用单独设置，其余跟随统一配置',{exact:true}).waitFor();
      await flash.getByText('单用户限购',{exact:true}).waitFor();
      await flash.locator('.flash-confirm-details dd').filter({hasText:/^7 件$/}).waitFor();
      assert.equal(await flash.getByLabel('活动标题前缀').inputValue(),'星轨秒杀');
      const beforeConfirm=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length);
      await flash.getByRole('button',{name:'取消',exact:true}).click();
      assert.equal(await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length),beforeConfirm);
      assert.equal(await worker.evaluate(async()=>(await chrome.storage.local.get('flash_sale_form_data')).flash_sale_form_data),undefined);
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click();
      await flash.getByLabel('活动标题前缀').fill('');
      await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
      await flash.getByText('请输入活动标题前缀',{exact:true}).waitFor();
      assert.equal(await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length),beforeConfirm);
      assert.equal(flashCalls.length,completedSnapshotReads);
      const flashBody=flashCalls.at(-1);
      assert.deepEqual([flashBody.page_index,flashBody.page_size,flashBody.promotion_type,flashBody.promotion_type_detail],[0,1000,5,9]);
      await flash.getByLabel('活动标题前缀').fill('模拟秒杀');
      const confirmationNow=Date.now()+1800000;
      await flash.locator('body').evaluate((_,now)=>{self.originalDateNow=Date.now;Date.now=()=>now;},confirmationNow);
      await worker.evaluate(()=>{self.flashCreateEntered=false;self.flashCreateGate=new Promise(resolve=>self.releaseFlashCreate=resolve);});
      const firstCreateEntered=worker.evaluate(()=>new Promise(resolve=>{if(self.flashCreateEntered)resolve();else self.waitFlashCreateEntry=resolve;}));
      await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
      await firstCreateEntered;
      try{
        await flash.locator('[data-promotion-progress]').waitFor();
        assert.equal(await flash.locator('dialog[open]').count(),0);
        assert.equal(await flash.locator('#flash-activity [name="hours"]').isEnabled(),true);
        await flash.locator('#flash-activity [name="hours"]').fill('2');
        assert.equal(await flash.locator('#flash-activity [name="hours"]').inputValue(),'2');
        await flash.locator('#flash-activity [name="hours"]').fill('1');
        assert.equal(await flash.locator('#flash-search [name="keyword"]').isDisabled(),true);
        assert.equal(await flash.locator('[data-flash-select="9007199254740993111"]').isDisabled(),true);
        assert.equal(await flash.getByRole('button',{name:'同步商品',exact:true}).isDisabled(),true);
        assert.equal(await flash.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).isDisabled(),true);
        report.tests.promotionRunningInline={nonModal:true,configurationEditable:true,candidatesLocked:true};
      }finally{
        // The send-time assertion has already sampled this clock. Restore it before automatic
        // post-task synchronization so this fixture does not write a future-dated product snapshot.
        await flash.locator('body').evaluate(()=>{Date.now=self.originalDateNow;});
        await worker.evaluate(()=>{self.releaseFlashCreate();self.flashCreateGate=null;self.waitFlashCreateEntry=null;});
      }
      try{await waitFlashResult(flash,{created:1,unknown:1,total:6,id:'9007199254740993113'});}
      catch(error){throw new Error('First promotion result: '+await flash.locator('dialog').innerText()+'; toast: '+await flash.locator('#toast').textContent(),{cause:error});}
      const writes=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path==='/api/v1/promotion/flash_sale/create'));
      assert.equal(writes.length,2);
      const body=JSON.parse(writes[0].body);
      assert.equal(Number(body.period.start_time),Math.floor(confirmationNow/1000)+600);
      await flash.locator('body').evaluate(()=>{Date.now=self.originalDateNow;});
      const storedFlashForm=await worker.evaluate(async()=>(await chrome.storage.local.get('flash_sale_form_data')).flash_sale_form_data);
      assert.equal(storedFlashForm.titlePrefix,'模拟秒杀');assert.equal(storedFlashForm.limitUser,'7');
      assert.equal(storedFlashForm.skuOverrides,undefined);assert.equal(storedFlashForm.groupSize,undefined);
      report.tests.promotionConfirmationTime={hoursUsesConfirmedClock:true,preferencesSavedOnlyAfterConfirm:true,skuOverridesNotPersisted:true};
      assert.match(body.promotion_name,/^模拟秒杀/);
      assert.deepEqual([body.display_channels,body.type_detail,body.promotion_limit_dimension,body.effective_time_type,body.pre_launch_day],[[1],9,1,1,0]);
      assert.equal(Number(body.period.end_time)-Number(body.period.start_time),3540);
      const [promotionProduct]=body.flash_sale_products,[promotionSku]=promotionProduct.skus;
      assert.deepEqual([promotionProduct.product_id,promotionSku.sku_id,promotionSku.flash_sale_price,promotionSku.fixed_price_value],
        ['9007199254740993111','9007199254740993112','35.00','35.00']);
      assert.deepEqual(promotionSku.total_purchase_limit,{limit_dimension:100,purchase_max_quantity:12});
      assert.deepEqual(promotionSku.user_purchase_limit,{limit_dimension:1,purchase_max_quantity:7});
      assert.equal(promotionProduct.user_purchase_limit,undefined);
      assert.equal(body.user_purchase_limit,undefined);
      report.tests.flashOriginalEntrances={nativeActivityPopup:true,dynamicCreateNames:true,sourceTableColumns:true,noDuplicateReloadOrPreview:true,
        confirmationBeforeWrite:true,cancelDoesNotWrite:true,emptyPrefixDoesNotWrite:true,configurationAndOverrideSummary:true,
        customerLimitEditableWithoutInventedPayload:true,liveSingleSkuSettings:true,emptySkuPriceBlocksWrites:true,
        changingSkuModeClearsValue:true,clearingSkuLimitMeansUnlimited:true};
      await flash.getByRole('button',{name:'关闭',exact:true}).click();
      await flash.locator('body').evaluate(()=>location.reload());
      await flash.getByRole('alert').getByText(/活动操作结果待确认/).waitFor();
      assert.equal(await flash.getByLabel('客户限购',{exact:true}).inputValue(),'7');
      await flash.getByRole('button',{name:'SKU 设置',exact:true}).waitFor();
      report.tests.promotionPreferencesRestore=true;
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('alert').getByText(/活动操作结果待确认/).waitFor();
      await flash.getByRole('button',{name:'我已核对活动记录',exact:true}).click();
      await flash.getByRole('alert').getByText(/活动操作结果待确认/).waitFor({state:'hidden'});
      await worker.evaluate(()=>{self.flashPermissionDenied=true;});
      try{await flash.locator('button[form="flash-activity"]').click();}
      catch(error){
        report.tests.promotionAckReadinessFailure=await flash.locator('.flash-workspace').evaluate(element=>({
          text:element.innerText,create:element.querySelector('button[form="flash-activity"]')?.outerHTML,
          alerts:[...element.querySelectorAll('[role="alert"]')].map(node=>node.textContent),
          inputs:[...element.querySelectorAll('#flash-search input')].map(input=>({name:input.name,value:input.value,disabled:input.disabled})),
          candidates:element.querySelectorAll('.flash-candidate-row').length,
          buttonStates:[...element.querySelectorAll('button')].map(button=>({text:button.textContent,action:button.dataset.action,disabled:button.disabled}))
        }));
        await flashSeller.screenshot({path:path.join(reports,'promotion-ack-readiness-failure.png')});throw error;
      }
      await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
      await waitFlashResult(flash,{failed:1,total:6,interrupted:true});
      await flash.getByRole('cell',{name:'无创建新活动的权限',exact:true}).waitFor();
      await flash.getByRole('listitem').getByText('无创建新活动的权限',{exact:true}).waitFor();
      report.tests.flashSale={authorMenuNotRequired:true,malformedRetry:true,exactSkuId:true,defaultPriceAndSessions:true,
        skuOverrides:true,platformRequest:true,unknownStopsAndPersists:true,permissionDenial:true};
      await flash.getByRole('button',{name:'关闭',exact:true}).click();
      const recoveryReport={};
      await worker.evaluate(()=>{self.flashPermissionDenied=false;self.flashPartial=true;self.fixtureRequests=[];});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByRole('alert').getByText(/HTTP 503/).waitFor();
      await flash.getByText('部分加载商品 0',{exact:true}).waitFor();
      const partialReadCount=flashCalls.length;
      await flash.locator('body').evaluate(()=>location.reload());
      await flash.getByText('已读取 1000/1001 件候选商品',{exact:true}).waitFor({state:'attached'});
      assert.equal(flashCalls.length,partialReadCount);
      await flash.locator('button[form="flash-activity"]').click({trial:true});
      report.tests.partialPromotionSnapshotReopensWithoutCountRead=true;
      const flashSize=flash.getByRole('combobox',{name:'秒杀商品每页条数'});
      assert.equal(await flashSize.inputValue(),'100');
      await flashSize.selectOption('1000');
      const virtualTable=flash.locator('.flash-table-wrap');
      assert.equal(await virtualTable.locator('.flash-candidate-row').count(),24);
      await virtualTable.evaluate(table=>{table.scrollTop=table.scrollHeight;});
      await flash.getByText('部分加载商品 999',{exact:true}).waitFor();
      assert.equal(await virtualTable.locator('.flash-candidate-row').count(),24);
      await virtualTable.evaluate(table=>{table.scrollTop=0;});
      await flash.getByText('部分加载商品 0',{exact:true}).waitFor();
      report.tests.flashVirtualRows={total:1000,mounted:24,firstAndLastReachable:true};
      await flashSize.selectOption('100');
      await flash.getByLabel('勾选商品 9007199254740993200',{exact:true}).check();
      await flash.getByRole('radio',{name:'立减模式 (金额)',exact:true}).check();
      await flash.locator('[name="lowestSkuReduction"]').fill('0.25');
      await flash.locator('[name="otherSkuReduction"]').fill('1.25');
      assert.equal(await flash.locator('#flash-activity').evaluate(form=>form.checkValidity()),true);
      await flash.getByRole('radio',{name:'折扣模式 (% OFF)',exact:true}).check();
      await flash.locator('[name="lowestSkuDiscount"]').fill('20.5');
      await flash.locator('[name="otherSkuDiscount"]').fill('21.25');
      await flash.locator('[name="extensionCount"]').fill('0');
      assert.equal(await flash.locator('#flash-activity').evaluate(form=>form.checkValidity()),true);
      await flash.locator('button[form="flash-activity"]').click();
      await flash.getByText('1个商品参与秒杀活动',{exact:true}).waitFor();
      await worker.evaluate(()=>{self.flashPartialFinish=true;});
      await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
      await waitFlashResult(flash,{created:1,id:'9007199254740993113'});
      const partialWrites=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).map(call=>JSON.parse(call.body)));
      assert.equal(partialWrites.length,1);
      assert.equal(partialWrites[0].flash_sale_products.length,1);
      assert.equal(partialWrites[0].flash_sale_products[0].product_id,'9007199254740993200');
      assert.equal(partialWrites[0].flash_sale_products[0].skus[0].flash_sale_price,'39.75');
      report.tests.flashPartialAndFractional={loaded:1000,total:1001,selected:1,price:'39.75',singleWrite:true};
      await flash.getByText('已读取 1001/1001 件候选商品',{exact:true}).waitFor({state:'attached'});
      assert.equal(await flash.getByRole('dialog').getByRole('heading',{name:'批量创建完成：成功 1',exact:true}).isVisible(),true);
      await flash.locator('[data-promotion-progress]').getByText('创建完成',{exact:true}).waitFor();
      assert.equal(await flash.locator('[data-promotion-progress-current]').textContent(),'1');
      assert.equal(await flash.locator('[data-promotion-progress-success]').textContent(),'1');
      report.tests.flashRefreshAfterCreate={beforeResultModalClose:true,completeSnapshot:true,completedProgressSurvivesSync:true};
      await flash.getByRole('button',{name:'关闭',exact:true}).click();
      await worker.evaluate(()=>{self.flashPartial=false;});
      await worker.evaluate(()=>{self.flashScenario='entry';self.scenarioCreates=1;self.fixtureRequests=[];});
      await flash.getByRole('button',{name:'同步商品',exact:true}).click();
      await flash.getByText('离线恢复商品 3',{exact:true}).waitFor();
      await flash.getByRole('row').filter({hasText:'离线恢复商品 1'}).getByRole('button',{name:'排除',exact:true}).click();
      await flash.getByRole('button',{name:'已排除（1）',exact:true}).click();
      assert.equal(await flash.getByRole('button',{name:'同步商品',exact:true}).isEnabled(),false);
      assert.equal(await flash.getByRole('button',{name:'批量设置 SKU',exact:true}).count(),0);
      await flash.getByRole('button',{name:'全店创建秒杀活动',exact:true}).click();
      await flash.getByText('当前 2 个商品参与秒杀活动',{exact:true}).waitFor();
      await flash.getByText('排除 1 个商品',{exact:true}).waitFor();
      assert.equal(await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).length),0);
      await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
      await waitFlashResult(flash,{created:1,id:'9007199254740993113'});
      const excludedViewWrites=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path.endsWith('/flash_sale/create')).map(call=>JSON.parse(call.body)));
      assert.equal(excludedViewWrites.length,1);
      assert.deepEqual(excludedViewWrites[0].flash_sale_products.map(product=>product.product_id),['9007199254740993121','9007199254740993131']);
      await flash.getByRole('button',{name:'关闭',exact:true}).click();
      await flash.getByText('已读取 3/3 件候选商品',{exact:true}).waitFor({state:'attached'});
      await flash.getByRole('button',{name:'已排除（1）',exact:true}).click();
      await flash.getByRole('button',{name:'恢复',exact:true}).click();
      await flash.getByRole('button',{name:'商品（3）',exact:true}).click();
      report.tests.flashOriginalEntrances.excludedViewCreatesAvailableOnly=true;
      for(const scenario of ['price','partial','delay','custom','priceUnknown']){
        await worker.evaluate(scenario=>{self.flashPermissionDenied=false;self.flashScenario=scenario;self.scenarioCreates=0;self.fixtureRequests=[];},scenario);
        await flash.getByRole('button',{name:'同步商品',exact:true}).click();
        await flash.getByText('离线恢复商品 3',{exact:true}).waitFor();
        await flash.getByRole('radio',{name:scenario==='custom'?'自定义时间':'按小时顺延',exact:true}).check();
        if(scenario==='custom'){
          const format=seconds=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(seconds)).replace(' ','T');
          await flash.locator('[name="start"]').fill(format(Date.now()+86400000));
          await flash.locator('[name="end"]').fill(format(Date.now()+100800000));
        }else{
          await flash.locator('[name="hours"]').fill('2');
          await flash.locator('[name="extensionCount"]').fill('0');
        }
        await flash.locator('button[form="flash-activity"]').click();
        await flash.getByRole('heading',{name:'创建秒杀活动',exact:true}).waitFor();
        await observePromotionReplies(flash);await flash.getByRole('button',{name:'确定',exact:true}).click();
        const allConflict=['custom','delay'].includes(scenario);
        await waitFlashResult(flash,allConflict?{skipped:1}:scenario==='priceUnknown'?{unknown:1}:{created:1,id:'9007199254740993113'});
        if(['price','partial','priceUnknown'].includes(scenario))await flash.getByText(new RegExp('已排除 9007199254740993111.*'+(scenario==='partial'?'活动冲突':'价格异常'))).waitFor();
        if(allConflict)await flash.getByRole('cell').filter({hasText:'这组商品这个时段都已参加其他活动，已跳过'}).waitFor();
        const attempts=await worker.evaluate(()=>self.fixtureRequests.filter(call=>call.path==='/api/v1/promotion/flash_sale/create').map(call=>JSON.parse(call.body)));
        assert.equal(attempts.length,allConflict?1:2);
        if(['price','partial','priceUnknown'].includes(scenario)){
          assert.deepEqual(attempts[1].flash_sale_products,attempts[0].flash_sale_products.slice(1));
          assert.deepEqual(attempts[1].period,attempts[0].period);
        }
        recoveryReport[scenario]={attempts:attempts.length,productCounts:attempts.map(attempt=>attempt.flash_sale_products.length)};
        report.tests.flashSaleRecovery=recoveryReport;
        if(scenario==='price'||scenario==='delay')await flashSeller.screenshot({path:path.join(reports,`flash-sale-recovery-${scenario}.png`),fullPage:true});
        await flash.getByRole('button',{name:'关闭',exact:true}).click();
        if(['price','partial'].includes(scenario))await flash.getByText('已读取 3/3 件候选商品',{exact:true}).waitFor({state:'attached'});
        if(scenario==='priceUnknown'){
          await flash.getByRole('button',{name:'同步商品',exact:true}).click();
          await flash.getByRole('alert').getByText(/活动操作结果待确认/).waitFor();
          const pending=await worker.evaluate(async()=>Object.entries(await chrome.storage.local.get(null)).filter(([key])=>key.startsWith('flash-sale-pending:')));
          assert.equal(pending.length,1);
          assert.deepEqual([pending[0][1].start,pending[0][1].end],[Number(attempts[1].period.start_time),Number(attempts[1].period.end_time)]);
        }
      }
      report.tests.flashSaleRecovery=recoveryReport;
      const thaiSellerId='1234567890123456777',thaiProductId='9007199254740993771',thaiSkuId='9007199254740993772';
      report.tests.flashSaleThai={};
      for(const local of [true,false]){
        const label=local?'本地':'跨境',shopOrigin=local?'https://seller-th.tiktok.com':merchantOrigin;
        const apiOrigin=local?shopOrigin:'https://api16-normal-sg.tiktokshopglobalselling.com';
        const title=`泰国${label}模拟商品 · `+'ของเล่นเสริมพัฒนาการสำหรับเด็ก ตัวต่อสีสันสดใส พร้อมชุดเรียนรู้และฝึกทักษะ '.repeat(5).trim();
        const thumbnail=shopOrigin+'/flash-thumb.gif';
        await context.route(shopOrigin+'/homepage',route=>route.fulfill({contentType:'text/html',body:'<main>Isolated Thai merchant fixture</main>'}));
        await context.route(shopOrigin+'/api/timezone-fixture?*',route=>route.fulfill({json:{code:0}}));
        await context.route(thumbnail,route=>route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAHSMuAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==','base64')}));
        let thaiReadVerification=local,readCategory,heldCountProbe,heldCategoryRead,categoryReadEntered,categoryScenario='',fullSyncFailure=false;
        const thaiPageSizes=[];
        const thaiCandidateReads=[];
        await context.route(apiOrigin+flashReadPath+'?*',async route=>{
          const headers={'access-control-allow-origin':shopOrigin,'access-control-allow-credentials':'true',
            'access-control-allow-methods':'POST','access-control-allow-headers':'content-type'};
          if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
          assertPageFlashRequest(route.request(),thaiSellerId);
          const {category_id:categoryId,page_size:pageSize,page_index:pageIndex}=route.request().postDataJSON();
          readCategory=categoryId;thaiPageSizes.push(pageSize);
          thaiCandidateReads.push({categoryId,pageSize,pageIndex});
          if(pageSize===1&&heldCountProbe)await heldCountProbe;
          Object.assign(headers,{'x-tt-verify-id':'fixture-only','x-ware-csrf-token':'required','bdturing-verify':'',
            'access-control-expose-headers':'x-tt-verify-id,x-ware-csrf-token,bdturing-verify'});
          if(thaiReadVerification)return route.fulfill({headers,json:{code:0,data:{code:10000}}});
          if(!categoryId&&fullSyncFailure)return route.fulfill({headers,json:{code:17009998,message:'模拟全店同步失败'}});
          if(categoryId&&categoryScenario){
            if(heldCategoryRead){categoryReadEntered?.();await heldCategoryRead;}
            if(categoryScenario==='partial'&&pageIndex===1000)return route.fulfill({headers,json:{code:17009999,message:'模拟类目第二页失败'}});
            const products=Array.from({length:Math.min(pageSize,1001-pageIndex)},(_,offset)=>{
              const index=pageIndex+offset,variant=categoryScenario==='replace'&&index===1000?1001:index;
              return {product_id:String(BigInt(thaiProductId)+1000n+BigInt(variant)),product_name:`类目分页模拟商品 ${variant}`,
                image:{thumb_url_list:[thumbnail]},inventory_quantity:10,
                sale_price_range:{lowest_price:'฿50.00',highest_price:'฿50.00',lowest_price_value:'50'},
                skus:[{sku_id:String(BigInt(thaiSkuId)+10000n+BigInt(variant)),sku_name:`类目模拟 SKU ${variant}`,
                  inventory_quantity:10,sale_price_range:{lowest_price:'฿50.00',lowest_price_value:'50'}}]};
            });
            return route.fulfill({headers,json:{code:0,data:{total_count:1001,products}}});
          }
          return route.fulfill({headers,json:{code:0,data:{total_count:1,products:[{product_id:thaiProductId,product_name:title,
            image:{thumb_url_list:[thumbnail]},inventory_quantity:10,sale_price_range:{lowest_price:'฿50.00',highest_price:'฿50.00'},
            product_abnormal_info:{abnormal_infos:[{overlap_promotion_list:[{seller_promotion_infos:[{id:'9007199254740993881',name:'[TH] 店铺折扣活动',promotion_detail_type:11},{id:'9007199254740993882',name:'另一项活动',promotion_detail_type:11}]}]}]},
            skus:[{sku_id:thaiSkuId,sku_name:'模拟 SKU',inventory_quantity:10,sale_price_range:{lowest_price:'฿50.00',lowest_price_value:'50'}}]}]}}});
        });
        await worker.evaluate(({local,apiOrigin,thaiSellerId})=>{
          self.thaiRequests=[];self.thaiCreateDenied=false;
          self.fetch=async(value,options)=>{
            const url=new URL(value);
            if(url.pathname==='/api/v3/seller/common/get')return Response.json({code:0,data:{global_seller:{global_seller_id:'17'},seller:{
              seller_id:thaiSellerId,shop_region:'TH',seller_type:local?2:1}}});
            if(url.origin!==apiOrigin||options?.headers?.['x-tt-oec-region']!=='TH'||url.searchParams.get('oec_seller_id')!==thaiSellerId)
              throw Error('Unexpected Thai merchant request');
            if(url.pathname==='/api/v1/product/product_creation/preload_all_categories')
              return Response.json({code:0,categories:[{id:'77',parent_id:'0',name:'配件'},{id:'88',parent_id:'0',name:'另一类目'}]});
            self.thaiRequests.push({path:url.pathname,origin:url.origin,timezone:url.searchParams.get('timezone_name'),body:JSON.parse(options.body)});
            if(url.pathname==='/api/v1/promotion/flash_sale/create')return self.thaiCreateDenied?
              Response.json({code:17003134,message:'无创建新活动的权限'}):new Response('{"code":0,"data":{"promotion_id":9007199254740993773}}');
            if(url.pathname==='/api/v1/promotion/discount/create')
              return new Response('{"code":0,"data":{"promotion_id":9007199254740993774}}');
            throw Error('Unexpected Thai fixture endpoint');
          };
        },{local,apiOrigin,thaiSellerId});
        const thaiSeller=await context.newPage();
        await thaiSeller.goto(shopOrigin+'/homepage');
        await thaiSeller.evaluate(async sellerId=>{await (await fetch(`/api/timezone-fixture?oec_seller_id=${sellerId}&timezone_name=Asia%2FBangkok`)).text();},thaiSellerId);
        await thaiSeller.locator('#tk-personal-page-root [data-open-main]').click();
        const thai=thaiSeller.frameLocator('#tk-personal-page-root iframe');
        await thai.locator('[data-nav="flashsales"]').click();
        if(local){
          await thai.getByRole('alert').getByText(/完成人工验证/).waitFor();
          thaiReadVerification=false;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
        }
        await thai.getByText(title,{exact:true}).waitFor();
        assert.equal(await thai.locator('#flash-activity [name="lowestSkuReduction"]').locator('..').locator('.number-unit').textContent(),'฿');
        if(local){
          let release;
          heldCountProbe=new Promise(resolve=>{release=resolve;});
          const beforeWarm=thaiPageSizes.length;
          try{
            await thai.locator('[data-nav="discounts"]').click();
            await thai.getByText('已显示 1 件缓存商品 · 正在核对数量',{exact:true}).waitFor({state:'attached',timeout:10000});
            await thai.getByText(title,{exact:true}).waitFor();
            const defaultStart=await thai.locator('[name="start"]').inputValue(),defaultEnd=await thai.locator('[name="end"]').inputValue();
            const startSeconds=Date.parse(defaultStart+'Z')/1000-7*3600;
            assert.ok(startSeconds-Math.floor(Date.now()/1000)>270&&startSeconds-Math.floor(Date.now()/1000)<=300);
            assert.equal(Date.parse(defaultEnd+'Z')-Date.parse(defaultStart+'Z'),7603200*1000);
            assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),false);
          }finally{release();heldCountProbe=null;}
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.deepEqual(thaiPageSizes.slice(beforeWarm),[1]);
          await thai.locator('[data-nav="flashsales"]').click();
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          report.tests.flashWarmCache={rowsBeforeProbe:true,pageSizes:[1],verifiedBeforePreview:true};
          const panel=thai.locator('.flash-workspace');
          await thai.locator('.flash-table img').evaluate(img=>img.decode());
          assert.equal(await thai.getByText('[TH] 店铺折扣活动',{exact:true}).getAttribute('title'),'[TH] 店铺折扣活动、另一项活动');
          await thai.getByRole('button',{name:'（+2个活动）',exact:true}).click();
          await thai.getByRole('dialog').getByText('ID: 9007199254740993881 · type: 11',{exact:true}).waitFor();
          await thai.getByRole('dialog').getByText('ID: 9007199254740993882 · type: 11',{exact:true}).waitFor();
          assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/create')).length),0);
          await thai.getByRole('button',{name:'知道了',exact:true}).click();
          report.tests.flashActivityDetails={readOnly:true,exactLongIds:true,typeMapping:true};
        await openNativePromotionPage(thai,shopOrigin+'/promotion/marketing-tools/management?tab=3',thaiSeller);
          assert.equal(await thai.locator('.flash-workspace [data-flash-scope]').count(),0);
          const measure=()=>panel.evaluate(node=>{
            const table=node.querySelector('.flash-table-wrap'),product=node.querySelector('.product-title');
            const groups=[...node.querySelectorAll('.flash-config-group')].map(group=>group.getBoundingClientRect());
            const config=node.querySelector('.flash-config').getBoundingClientRect(),list=node.querySelector('.flash-results').getBoundingClientRect();
            return {sideBySide:config.left>=list.right&&Math.abs(config.top-list.top)<1,
              groupsStacked:groups.slice(1).every((group,index)=>group.top>=groups[index].bottom),
              titleClamped:product.scrollWidth>product.clientWidth&&getComputedStyle(product).textOverflow==='ellipsis',
              panelFits:node.scrollWidth===node.clientWidth,
              tableScrolls:table.scrollWidth>table.clientWidth};
          });
          const previousThaiViewport=thaiSeller.viewportSize();
          try{
            await thaiSeller.setViewportSize({width:1440,height:900});
            await thai.locator('.flash-workspace').evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await thaiSeller.screenshot({path:path.join(reports,'flash-sale-layout-desktop.png')});
            const wide=await measure();
            assert.deepEqual(wide,{sideBySide:true,groupsStacked:true,titleClamped:true,panelFits:true,tableScrolls:false});
            await thaiSeller.setViewportSize({width:390,height:844});
            await thai.locator('.flash-workspace').evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await thaiSeller.screenshot({path:path.join(reports,'flash-sale-layout-mobile.png')});
            const narrow=await measure();
            assert.deepEqual(narrow,{sideBySide:false,groupsStacked:true,titleClamped:true,panelFits:true,tableScrolls:true});
            report.tests.flashSaleLayout={wide,narrow,merchantImageAndPromotion:true};
            // This native Thai fixture intentionally remains one product. The 972-row
            // promotion diagnostic proves populated-table height growth; here verify
            // the actual extension drawer/iframe and short-list pagination geometry.
            const wideIframe=[];
            const createsBeforeGeometry=await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/create')).length);
            for(const height of [900,1305]){
              await thaiSeller.setViewportSize({width:2560,height});
              await thai.locator('.main').evaluate(node=>node.scrollTop=0);
              await panel.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
              const frameBox=await thaiSeller.locator('#tk-personal-page-root iframe').boundingBox();
              const geometry=await panel.evaluate(node=>{
                const box=element=>{const bounds=element.getBoundingClientRect();return {x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height,right:bounds.right,bottom:bounds.bottom};};
                const main=document.querySelector('.main'),wrap=node.querySelector('.flash-table-wrap'),table=wrap.querySelector('table'),pager=node.querySelector('.flash-results > .pagination');
                const columns=[...table.querySelectorAll('th')].map(element=>({label:element.textContent.trim(),...box(element)}));
                const mainBox=box(main),pagerBox=box(pager),buttons=[...pager.querySelectorAll('button')].map(button=>{const bounds=button.getBoundingClientRect();return document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)===button;});
                return {viewport:{width:innerWidth,height:innerHeight},documentWidth:document.documentElement.scrollWidth,
                  main:{...mainBox,clientWidth:main.clientWidth,scrollWidth:main.scrollWidth,scrollTop:main.scrollTop},
                  panel:box(node),list:box(node.querySelector('.flash-results')),config:box(node.querySelector('.flash-config')),table:box(table),tableWrap:{...box(wrap),clientWidth:wrap.clientWidth,scrollWidth:wrap.scrollWidth},
                  columns,rowCount:table.getAttribute('aria-rowcount'),pager:{...pagerBox,visible:pagerBox.y>=mainBox.y&&pagerBox.bottom<=mainBox.bottom,buttonsUncovered:buttons.every(Boolean)}};
              });
              wideIframe.push({hostViewport:{width:2560,height},frame:frameBox,...geometry});
              assert.ok(frameBox&&Math.abs(frameBox.width-2304)<2&&Math.abs(frameBox.x+frameBox.width-2560)<2,'2560px host keeps the real 90vw drawer at 2304px');
              assert.ok(Math.abs(geometry.viewport.width-2304)<2&&geometry.viewport.height===height,'extension iframe uses the drawer viewport');
              assert.equal(geometry.documentWidth,geometry.viewport.width);assert.equal(geometry.main.scrollWidth,geometry.main.clientWidth);
              assert.equal(geometry.main.scrollTop,0);assert.equal(geometry.rowCount,'2');
              assert.ok(geometry.table.width<=geometry.tableWrap.clientWidth+1,'wide Thai table fits its own region');
              assert.ok(geometry.pager.visible&&geometry.pager.buttonsUncovered,'short fixture pagination remains visible and uncovered at main scrollTop0');
              const activity=geometry.columns.find(column=>column.label==='关联活动'),productColumn=geometry.columns.find(column=>column.label==='商品信息');
              assert.ok(activity.width<=320&&productColumn.width>activity.width,'wide activity column stays bounded and narrower than product information');
              assert.ok(geometry.config.width>=330&&geometry.config.width<=390,'wide configuration pane uses the approved readable width');
              if(height===1305)await thaiSeller.screenshot({path:path.join(reports,'flash-sale-layout-wide-tall.png')});
            }
            assert.ok(wideIframe[1].main.height>wideIframe[0].main.height+300,'same-width real iframe exposes the extra tall-host workspace height');
            assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/create')).length),createsBeforeGeometry);
            report.tests.flashSaleWideIframe={fixtureRows:1,readOnly:true,populatedHeightGrowth:'promotion-layout-diagnostic.mjs --assert (972-row fixture)',samples:wideIframe};
          }finally{
            if(previousThaiViewport)await thaiSeller.setViewportSize(previousThaiViewport);
          }
          await thai.getByRole('button',{name:'注意事项',exact:true}).click();
          await thai.getByText('1. 秒杀价必须低于该商品过去 14 天内的最低价。',{exact:true}).waitFor();
          await thai.getByText('2. 若该时间段内无成交记录，则秒杀价仅需低于原价。',{exact:true}).waitFor();
          await thai.getByRole('dialog').getByRole('heading',{name:'秒杀功能优势',exact:true}).waitFor();
          await thai.getByRole('button',{name:'关闭秒杀功能优势提示',exact:true}).click();
          assert.equal(await thai.getByRole('heading',{name:'秒杀功能优势',exact:true}).count(),0);
          await thai.getByText('1. 秒杀价必须低于该商品过去 14 天内的最低价。',{exact:true}).waitFor();
          await thai.getByRole('button',{name:'知道了',exact:true}).click();
          await thai.getByRole('button',{name:'注意事项',exact:true}).click();
          assert.equal(await thai.getByRole('dialog').getByRole('heading',{name:'秒杀功能优势',exact:true}).count(),0);
          await thai.getByRole('button',{name:'知道了',exact:true}).click();
          await thai.locator(`[data-flash-select="${thaiProductId}"]`).check();
          await thai.getByRole('button',{name:'(1)个创建秒杀活动',exact:true}).waitFor();
          fullSyncFailure=true;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByRole('alert').filter({hasText:'17009998'}).waitFor();
          await thai.getByText(title,{exact:true}).waitFor();
          assert.equal(await thai.locator(`[data-flash-select="${thaiProductId}"]`).isChecked(),true);
          fullSyncFailure=false;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.equal(await thai.locator(`[data-flash-select="${thaiProductId}"]`).isChecked(),true);
          fullSyncFailure=true;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByRole('alert').filter({hasText:'17009998'}).waitFor();
          fullSyncFailure=false;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.equal(await thai.locator(`[data-flash-select="${thaiProductId}"]`).isChecked(),true);
          await chooseFlashCategory(thai,'77');
          categoryScenario='partial';
          let releaseCategoryRead;
          heldCategoryRead=new Promise(resolve=>{releaseCategoryRead=resolve;});
          try{
            await thai.getByRole('button',{name:'查询',exact:true}).click();
            await thai.getByText(title,{exact:true}).waitFor();
            assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),false);
            assert.equal(await thai.locator(`[data-flash-select="${thaiProductId}"]`).isChecked(),true);
          }finally{releaseCategoryRead();heldCategoryRead=null;}
          await thai.getByRole('alert').filter({hasText:'类目筛选未完成'}).waitFor();
          await thai.getByText(title,{exact:true}).waitFor();
          assert.equal(await thai.locator('.flash-table .product-title').count(),1);
          assert.equal(await thai.locator(`[data-flash-select="${thaiProductId}"]`).isChecked(),true);
          assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),false);
          assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/create')).length),0);
          const beforeFailureReset=thaiCandidateReads.length;
          await thai.getByRole('button',{name:'重置',exact:true}).click();
          await thai.getByText(title,{exact:true}).waitFor();
          assert.equal(thaiCandidateReads.length,beforeFailureReset);
          assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),true);
          assert.equal(await thai.getByRole('alert').filter({hasText:'类目筛选未完成'}).count(),0);
          await thai.locator(`[data-flash-select="${thaiProductId}"]`).check();
          await chooseFlashCategory(thai,'77');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          await thai.getByRole('alert').filter({hasText:'类目筛选未完成'}).waitFor();
          categoryScenario='complete';
          let releaseRetryCategory;
          heldCategoryRead=new Promise(resolve=>{releaseRetryCategory=resolve;});
          const retryCategoryRequest=thaiSeller.waitForRequest(request=>new URL(request.url()).pathname===flashReadPath&&request.method()==='POST');
          try{
            await thai.locator('[data-action="retry-flash-category"]').click();
            await retryCategoryRequest;
            await thai.locator('#flash-search [name=keyword]').fill('尚未查询的草稿');
          }finally{releaseRetryCategory();heldCategoryRead=null;}
          await thai.getByText('已读取 1001/1001 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.equal(await thai.locator('#flash-search [name=keyword]').inputValue(),'尚未查询的草稿');
          await thai.getByRole('button',{name:'筛选后全部创建秒杀活动',exact:true}).waitFor();
          assert.equal(await thai.locator('.flash-table input:checked').count(),0);
          const beforeSameCategorySearch=thaiCandidateReads.length;
          await thai.locator('#flash-search [name=keyword]').fill('类目分页模拟商品');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          await thai.getByText('已读取 1001/1001 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.equal(thaiCandidateReads.length,beforeSameCategorySearch);
          await thai.getByRole('combobox',{name:'秒杀商品每页条数'}).selectOption('1000');
          await thai.locator('[data-action="flash-page"][data-page="2"]').click();
          const categoryLastId=String(BigInt(thaiProductId)+2000n);
          await thai.getByText('类目分页模拟商品 1000',{exact:true}).waitFor();
          await thai.locator(`[data-flash-select="${categoryLastId}"]`).check();
          await chooseFlashCategory(thai,'88');
          const beforeSync=thaiCandidateReads.length;
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByText('已读取 1001/1001 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.deepEqual(thaiCandidateReads.slice(beforeSync).map(read=>[read.categoryId,read.pageIndex]),[['77',0],['77',1000]]);
          assert.equal(await thai.locator(`[data-flash-select="${categoryLastId}"]`).isChecked(),true);
          await thai.getByRole('button',{name:'(1)个创建秒杀活动',exact:true}).waitFor();
          await thai.locator('.flash-results .pagination').getByText('2 / 2',{exact:true}).waitFor();
          categoryScenario='replace';
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByText('类目分页模拟商品 1001',{exact:true}).waitFor();
          assert.equal(await thai.locator('.flash-table input:checked').count(),0);
          await thai.locator('.flash-results .pagination').getByText('2 / 2',{exact:true}).waitFor();
          const beforeReset=thaiCandidateReads.length;
          await thai.getByRole('button',{name:'重置',exact:true}).click();
          await thai.getByText(title,{exact:true}).waitFor();
          await thai.getByRole('button',{name:'全店创建秒杀活动',exact:true}).waitFor();
          assert.equal(thaiCandidateReads.length,beforeReset);
          assert.equal(await thai.getByRole('alert').filter({hasText:'类目筛选未完成'}).count(),0);
          assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),true);
          await chooseFlashCategory(thai,'77');
          let releaseCancelledCategory,cancelledRequest;
          heldCategoryRead=new Promise(resolve=>{releaseCancelledCategory=resolve;});
          const categoryEntered=new Promise(resolve=>{categoryReadEntered=resolve;});
          const cancelledCategoryRequest=thaiSeller.waitForRequest(request=>new URL(request.url()).pathname===flashReadPath&&request.method()==='POST');
          try{
            await thai.getByRole('button',{name:'查询',exact:true}).click();
            cancelledRequest=await cancelledCategoryRequest;
            await categoryEntered;
            const beforeInFlightReset=thaiCandidateReads.length;
            await thai.getByRole('button',{name:'重置',exact:true}).click();
            await thai.getByText(title,{exact:true}).waitFor();
            assert.equal(thaiCandidateReads.length,beforeInFlightReset);
            assert.equal(await thai.locator('button[form="flash-activity"]').isEnabled(),true);
          }finally{releaseCancelledCategory();heldCategoryRead=null;categoryReadEntered=null;}
          const cancelledResponse=await cancelledRequest.response();
          if(cancelledResponse)await cancelledResponse.finished();
          await thai.getByText(title,{exact:true}).waitFor();
          assert.equal(await thai.locator('.flash-table .product-title').count(),1);
          categoryScenario='';
          report.tests.flashCategoryQuery={atomicCompleteOnly:true,failedQueryKeepsRowsAndSelection:true,
            failedQueryBlocksCreate:true,resetAfterFailure:true,retry:true,reusesCompleteCategory:true,syncUsesAppliedCategory:true,
            syncPreservesPageAndValidSelection:true,syncPrunesMissingSelection:true,resetUsesFullSnapshotWithoutRequests:true,
            inFlightDraftPreserved:true,inFlightResetDropsOldResult:true};
          report.tests.flashFullShopSync={failedFirstPageKeepsRowsAndSelection:true,syncRetryAfterFailedRead:true};
          report.tests.flashSaleHelp={originalPriceRequirements:true,scopeSummary:true};
          const row=thai.getByText(title,{exact:true});
          await thai.locator('[name=productIds]').fill(`999,${thaiSkuId}`);
          await thai.locator('#flash-search [name=keyword]').fill('模拟 SKU');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          await row.waitFor();
          const more=thai.locator('[data-action=flash-more][aria-expanded=false]');
          if(await more.count())await more.click();
          const promotionExclusions=thai.locator('[data-promotion-exclusions]');
          await promotionExclusions.locator('summary[aria-label="排除活动"]').click();
          await promotionExclusions.locator('[data-promotion-exclusion-type][value="11"]').check();
          assert.equal(await promotionExclusions.locator('[data-promotion-exclusion-type]').count(),2);
          assert.equal(await promotionExclusions.locator('[data-promotion-exclusion-type][value="9"]').isChecked(),false);
          await promotionExclusions.locator('[data-promotion-exclusion-type][value="11"]').press('Escape');
          assert.equal(await promotionExclusions.locator('[data-promotion-exclusions-dropdown]').evaluate(element=>element.open),false);
          await row.waitFor({state:'detached'});
          await thai.getByRole('button',{name:'已排除（1）',exact:true}).click();
          await thai.getByText('存在活动已排除',{exact:true}).waitFor();
          await thai.getByRole('button',{name:'重置',exact:true}).click();
          assert.equal(await thai.getByRole('button',{name:'已排除（0）',exact:true}).getAttribute('aria-pressed'),'true');
          await thai.getByRole('button',{name:'商品（1）',exact:true}).click();
          await row.waitFor();
          await thai.getByRole('button',{name:'排除',exact:true}).click();
          await row.waitFor({state:'detached'});
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByRole('button',{name:'已排除（1）',exact:true}).click();
          await thai.getByRole('button',{name:'恢复',exact:true}).click();
          await thai.getByRole('button',{name:'商品（1）',exact:true}).click();
          await row.waitFor();
          await chooseFlashCategory(thai,'77');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          await row.waitFor();
          assert.equal(readCategory,'77');
          await thai.locator('[data-flash-fold=advanced] summary').click();
          await thai.locator('[name="groupSize"]').fill('71');
          await thai.getByRole('button',{name:'保存秒杀分组配置',exact:true}).click();
          await thai.getByText('秒杀分组配置已保存。',{exact:true}).waitFor();
          assert.equal(await worker.evaluate(async()=>(await chrome.storage.local.get('flashGroupSize')).flashGroupSize),71);
          await thai.getByRole('button',{name:'批量设置 SKU',exact:true}).click();
          await thai.locator('[data-sku-batch-key]').check();
          assert.equal(await thai.locator('[data-batch-price]').locator('..').locator('.number-unit').textContent(),'% OFF');
          await thai.locator('[data-batch-price]').fill('18.555');
          await thai.locator('[data-batch-price]').press('Tab');
          assert.equal(await thai.locator('[data-batch-price]').inputValue(),'18.56');
          await thai.locator('[data-batch-limit]').fill('1.5');
          await thai.locator('[data-batch-limit]').press('Tab');
          assert.equal(await thai.locator('[data-batch-limit]').inputValue(),'2');
          await thai.locator('[data-batch-price]').fill('18.5');
          await thai.locator('[data-batch-limit]').fill('0');
          await thai.getByRole('button',{name:'应用',exact:true}).click();
          assert.equal(await thai.getByLabel(`SKU ${thaiSkuId} 价格数值`,{exact:true}).inputValue(),'18.5');
          assert.equal(await thai.getByLabel(`SKU ${thaiSkuId} 总限购量，0 表示不限购`,{exact:true}).inputValue(),'');
          await thai.locator('[data-action="reset-flash-sku-batch"]').click();
          assert.equal(await thai.getByLabel(`SKU ${thaiSkuId} 价格数值`,{exact:true}).inputValue(),await thai.locator('#flash-activity [name="lowestSkuDiscount"]').inputValue());
          assert.equal(await thai.getByText('沿用活动设置',{exact:true}).count(),0);
          await thai.getByRole('button',{name:'关闭',exact:true}).click();
          report.tests.flashSaleBusinessFilters={skuIdAndName:true,promotionExclusion:true,persistentExclusionAndRestore:true,serverCategory:readCategory,savedGroupSize:71};
          report.tests.flashSaleBatchSku={applyAndRestore:true,discount:18.5,unlimited:0,rowAndBatchPricePrecision:2,rowAndBatchLimitPrecision:0,units:true};
        }
        await thai.getByRole('button',{name:/^SKU 设置(?: · 已设置)?$/}).click();
        await chooseSkuMode(thai,thai.getByLabel(`SKU ${thaiSkuId} 价格模式`),'指定秒杀价');
        await thai.getByLabel(`SKU ${thaiSkuId} 价格数值`).fill('35');
        await thai.getByLabel(`SKU ${thaiSkuId} 总限购量`).fill('1');
        await thai.getByRole('cell',{name:/^฿\s*35\.00$/}).waitFor();
        await thai.getByRole('button',{name:'完成设置',exact:true}).click();
        await thai.getByRole('button',{name:'SKU 设置 · 已设置',exact:true}).click();
        await thai.getByRole('cell',{name:/^฿\s*35\.00$/}).waitFor();
        assert.equal(await thai.getByLabel(`SKU ${thaiSkuId} 总限购量`).inputValue(),'1');
        await thai.getByRole('button',{name:'完成设置',exact:true}).click();
        await thai.getByRole('radio',{name:'自定义时间',exact:true}).check();
        const thaiTime=milliseconds=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
          .format(new Date(milliseconds)).replace(' ','T');
        const thaiStart=thaiTime(Date.now()+86400000),thaiEnd=thaiTime(Date.now()+90000000);
        await thai.locator('[name="start"]').fill(thaiStart);
        await thai.locator('[name="end"]').fill(thaiEnd);
        await thai.locator('button[form="flash-activity"]').click();
        await thai.getByRole('heading',{name:'创建秒杀活动',exact:true}).waitFor();
        await thai.locator('.flash-confirm-details').getByText(`${thaiStart.replace('T',' ')} ~ ${thaiEnd.replace('T',' ')}`,{exact:true}).waitFor();
        await thai.getByLabel('活动标题前缀').fill(`泰国${label}模拟验收`);
        if(local){
          assert.equal(await thai.locator('[name="groupSize"]').inputValue(),'71');
          await worker.evaluate(()=>chrome.storage.local.set({flashGroupSize:10}));
        }
        await observePromotionReplies(thai);await thai.getByRole('button',{name:'确定',exact:true}).click();
        await waitFlashResult(thai,{created:1,id:'9007199254740993773'});
        const thaiCalls=await worker.evaluate(()=>self.thaiRequests);
        assert.ok(thaiCalls.every(call=>call.origin===apiOrigin&&call.timezone==='Asia/Bangkok'));
        const thaiWrites=thaiCalls.filter(call=>call.path.endsWith('/flash_sale/create'));
        if(local){assert.ok(await thai.locator('body').evaluate(()=>self.promotionSmokeGroupReads.some(item=>item.key==='flashGroupSize'&&item.value===10)));report.tests.promotionGroupLatestOnConfirm={confirmationOpenedWith:71,otherPanelSaved:10,actualConfirmationRead:10};}
        assert.equal(thaiWrites.length,1);
        const sku=thaiWrites[0].body.flash_sale_products[0].skus[0];
        assert.deepEqual([sku.product_id,sku.sku_id,sku.flash_sale_price],[thaiProductId,thaiSkuId,'35.00']);
        assert.deepEqual(sku.total_purchase_limit,{limit_dimension:100,purchase_max_quantity:1});
        assert.equal(Number(thaiWrites[0].body.period.end_time)-Number(thaiWrites[0].body.period.start_time),3600);
        await thaiSeller.screenshot({path:path.join(reports,`flash-sale-thai-${local?'local':'crossborder'}.png`),fullPage:true});
        await thai.getByRole('button',{name:'关闭',exact:true}).click();
        await worker.evaluate(()=>{self.thaiCreateDenied=true;});
        await thai.locator('button[form="flash-activity"]').click();
        await observePromotionReplies(thai);await thai.getByRole('button',{name:'确定',exact:true}).click();
        await thai.getByRole('cell',{name:'无创建新活动的权限',exact:true}).waitFor();
        await thai.getByRole('listitem').getByText('无创建新活动的权限',{exact:true}).waitFor();
        await waitFlashResult(thai,{failed:1,interrupted:true});
        assert.equal(await worker.evaluate(async sellerId=>(await chrome.storage.local.get(`flash-sale-pending:TH:${sellerId}`))[`flash-sale-pending:TH:${sellerId}`]),undefined);
        report.tests.flashSaleThai[local?'local':'crossborder']={origin:apiOrigin,timezone:'Asia/Bangkok',pageContextRead:true,readWithUnrelatedHeaders:true,skuPriceAndLimit:true,create:true,permissionDenied:true,verificationRetry:local};
        if(local){
          await thai.getByRole('button',{name:'关闭',exact:true}).click();
          await thai.locator('[data-nav="discounts"]').click();
          await thai.getByText(title,{exact:true}).waitFor();
          await thai.locator('[name="start"]').fill('');
          await thai.getByRole('button',{name:'同步商品',exact:true}).click();
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.equal(await thai.locator('[name="start"]').inputValue(),'');
          report.tests.productDiscountDefaults={fiveMinuteStart:true,eightyEightDays:true,clearedDraftSurvivesSync:true};
          await openNativePromotionPage(thai,shopOrigin+'/promotion/marketing-tools/management',thaiSeller);
          await thai.getByRole('button',{name:'全店创建商品折扣活动',exact:true}).waitFor();
          await thai.locator('#flash-search [name=keyword]').fill('泰国本地模拟商品');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          await thai.getByRole('button',{name:'筛选后全部创建商品折扣活动',exact:true}).waitFor();
          await thai.locator(`[data-flash-select="${thaiProductId}"]`).check();
          await thai.getByRole('button',{name:'(1)个创建商品折扣活动',exact:true}).waitFor();
          await thai.getByRole('button',{name:'重置',exact:true}).click();
          await thai.getByRole('button',{name:'全店创建商品折扣活动',exact:true}).waitFor();
          await thai.getByRole('button',{name:'注意事项',exact:true}).click();
          await thai.getByText('促销期必须长于 10 分钟，少于 90 天。',{exact:true}).waitFor();
          await thai.getByText('输入 30 表示减免 30%，即按原价的 70% 销售。',{exact:true}).waitFor();
          await thai.getByRole('button',{name:'知道了',exact:true}).click();
          report.tests.flashSaleHelp.productDiscountRequirements=true;
          assert.equal(await thai.locator('[name="timeType"]').count(),0);
          assert.equal(await thai.locator('[name="mode"]').count(),0);
          await thai.getByRole('button',{name:'批量设置 SKU',exact:true}).click();
          assert.equal(await thai.locator('[data-batch-mode],[data-flash-sku-mode]').count(),0);
          const discountValue=thai.locator('[data-flash-sku-price]').first();
          await thai.locator('[data-flash-sku-unit]').first().click();
          assert.equal(await discountValue.evaluate(node=>document.activeElement===node),true);
          await thai.getByRole('button',{name:'完成设置',exact:true}).click();
          assert.equal(await thai.locator('[name="groupSize"]').inputValue(),'1000');
          await thai.locator('[name="start"]').fill(thaiTime(Date.now()+86400000));
          await thai.locator('[name="end"]').fill(thaiTime(Date.now()+90000000));
          await thai.locator('[data-flash-fold=limits] summary').click();
          await thai.getByLabel('总限购量',{exact:true}).fill('3');
          await thai.getByLabel('客户限购',{exact:true}).fill('2');
          await thai.locator('button[form="flash-activity"]').click();
          await thai.getByRole('heading',{name:'创建商品折扣活动',exact:true}).waitFor();
          await thai.getByText('当前 1 个商品参与商品折扣活动',{exact:true}).waitFor();
          await thai.getByRole('dialog').getByText('每个 SKU 总限购',{exact:true}).waitFor();
          await thai.getByRole('dialog').getByText('每人每个商品限购',{exact:true}).waitFor();
          assert.equal(await thai.getByLabel('活动标题前缀').inputValue(),'星轨折扣');
          assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/discount/create')).length),0);
          await thai.getByRole('button',{name:'取消',exact:true}).click();
          assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/discount/create')).length),0);
          await thai.getByRole('button',{name:'全店创建商品折扣活动',exact:true}).click();
          await thai.getByLabel('活动标题前缀').fill('');
          await observePromotionReplies(thai);await thai.getByRole('button',{name:'确定',exact:true}).click();
          await thai.getByText('请输入活动标题前缀',{exact:true}).waitFor();
          assert.equal(await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/discount/create')).length),0);
          await thai.getByLabel('活动标题前缀').fill('模拟折扣');
          const readsBeforeDiscountResult=thaiPageSizes.length;
          const discountRefresh=thaiSeller.waitForRequest(request=>new URL(request.url()).pathname===flashReadPath&&request.method()==='POST'&&request.postDataJSON().page_size===1000);
          await observePromotionReplies(thai);await thai.getByRole('button',{name:'确定',exact:true}).click();
          await thai.getByText('已创建 · 9007199254740993774',{exact:true}).waitFor();
          const writes=await worker.evaluate(()=>self.thaiRequests.filter(call=>call.path.endsWith('/discount/create')));
          assert.equal(writes.length,1);
          const body=writes[0].body;
          assert.equal(body.check_overlap,true);
          assert.equal(body.check_strikethrough_price,true);
          assert.equal(body.flash_sale_products,undefined);
          assert.deepEqual(body.products_single_discount,[{product_id:thaiProductId,discount_percentage:'0',
            user_purchase_limit:{limit_dimension:4,purchase_max_quantity:2},
            skus:[{sku_id:thaiSkuId,product_id:thaiProductId,discount_percentage:'20',total_purchase_limit:{limit_dimension:100,purchase_max_quantity:3},
              user_purchase_limit:{limit_dimension:-1,purchase_max_quantity:-1}}]}]);
          await discountRefresh;
          await thai.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
          assert.deepEqual(thaiPageSizes.slice(readsBeforeDiscountResult),[1000]);
          assert.equal(await thai.getByRole('dialog').getByRole('heading',{name:'商品折扣创建完成：成功 1，失败 0，待确认 0',exact:true}).isVisible(),true);
          await thai.getByRole('button',{name:'关闭',exact:true}).click();
          report.tests.productDiscount={endpoint:writes[0].path,separateFields:true,shopTimeZone:true,skuAndProductLimits:true,exactId:true,refreshAfterCreate:true,refreshBeforeResultModalClose:true};
          report.tests.flashOriginalEntrances.productDiscount={nativeActivityPopup:true,dynamicCreateNames:true,confirmationSummary:true,cancelAndEmptyPrefixDoNotWrite:true};
          await chooseFlashCategory(thai,'77');
          categoryScenario='complete';
          let releaseStaleCategory;
          heldCategoryRead=new Promise(resolve=>{releaseStaleCategory=resolve;});
          const categoryRequest=thaiSeller.waitForRequest(request=>new URL(request.url()).pathname===flashReadPath&&request.method()==='POST');
          await thai.getByRole('button',{name:'查询',exact:true}).click();
          const staleRequest=await categoryRequest;
          try{
            await thaiSeller.evaluate(()=>history.pushState({},'', '/product/manage'));
            await thaiSeller.locator('#tk-personal-page-root iframe').waitFor({state:'detached'});
          }finally{releaseStaleCategory();heldCategoryRead=null;}
          const staleResponse=await staleRequest.response();
          if(staleResponse)await staleResponse.finished();
          assert.equal(await thaiSeller.locator('#tk-personal-page-root iframe').count(),0);
          report.tests.flashCategoryQuery.inFlightPageChangeDropsOldPanel=true;
        }
        await thaiSeller.close();
      }
      if(!report.tests.documentStartMainObserver||!report.tests.mockReadExactId||!report.tests.mockZeroAndRate||report.tests.selectedCsv.headerCount!==27||!report.tests.selectedCsv.exactId||sellerErrors.length)throw Error('Mock extension integration check failed');
    }
    await page.locator('[data-nav="settings"]').click();
    const cache=page.locator('#cache-settings'),selectCaches=cache.getByRole('button',{name:'全选',exact:true});
    const clearCaches=cache.getByRole('button',{name:'清除选中缓存',exact:true});
    await selectCaches.click();
    assert.equal(await cache.locator('input:checked').count(),6);
    assert.equal(await cache.locator('[value="global"]').isDisabled(),true);
    await cache.getByRole('button',{name:'取消全选',exact:true}).click();
    assert.equal(await clearCaches.isDisabled(),true);
    const cacheScope='isolated-settings-clear-fixture',titleKey='jg_title_optimize_result_cache:'+cacheScope;
    const recordKey='jg_submit_records:settings-clear-fixture',pendingKey='opportunity-pending:TH:settings-clear-fixture';
    await page.evaluate(async ({cacheScope,titleKey,recordKey,pendingKey})=>{
      await chrome.storage.local.set({[titleKey]:{version:1,cacheScope,items:{complete:{optimizedTitle:'old result'},pending:{previewRequestId:'retained-request'}}},[recordKey]:{'clue':['old-result']},[pendingKey]:{operationId:'retained-submission'}});
      const send=chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage=(message,...args)=>message.type==='CLEAR_FLASH_SNAPSHOTS'?new Promise(resolve=>{
        self.releaseCacheClear=ok=>resolve({ok});
      }):send(message,...args);
    },{cacheScope,titleKey,recordKey,pendingKey});
    for(const key of ['flashSaleProducts','product','submit'])await cache.locator(`[value="${key}"]`).check();
    await clearCaches.click();
    await page.waitForFunction(()=>!!self.releaseCacheClear);
    assert.equal(await clearCaches.isDisabled(),true);
    assert.equal(await selectCaches.isDisabled(),true);
    assert.equal(await cache.locator('[value="product"]').isDisabled(),true);
    await page.evaluate(()=>self.releaseCacheClear(false));
    await page.getByText(/已清除.*AI 标题结果缓存.*提报记录缓存.*清除秒杀与商品折扣缓存失败/).waitFor();
    assert.deepEqual(await cache.locator('input:checked').evaluateAll(inputs=>inputs.map(input=>input.value)),['flashSaleProducts']);
    const afterClear=await page.evaluate(keys=>chrome.storage.local.get(keys),[titleKey,recordKey,pendingKey]);
    assert.deepEqual(afterClear[titleKey].items,{pending:{previewRequestId:'retained-request'}});
    assert.equal(afterClear[recordKey],undefined);
    assert.equal(afterClear[pendingKey].operationId,'retained-submission');
    await page.evaluate(()=>{self.releaseCacheClear=null;});
    await clearCaches.click();await page.waitForFunction(()=>!!self.releaseCacheClear);
    await page.evaluate(()=>self.releaseCacheClear(true));
    await page.waitForFunction(()=>!document.querySelector('#cache-settings input:checked'));
    assert.equal(await selectCaches.isEnabled(),true);
    assert.equal(await clearCaches.isDisabled(),true);
    report.tests.settingsCacheControls={supportedOptions:6,sourceSelectionAndBusyGate:true,partialFailureRetried:true,resultOnlyClearing:true,pendingPreserved:true};
    report.limitations.push('All seller responses are isolated route fixtures; no actual shop account, live API or AI generation was exercised.');
    if(!report.tests.standaloneNotConnected||!report.tests.appRendered||errors.length)throw Error('Loaded extension failed standalone app/context check');
  }
} catch(error){report.error={name:error.name,message:error.message,stack:error.stack};process.exitCode=1;}
finally{if(context)await context.close();report.finishedAt=new Date().toISOString();await fs.writeFile(path.join(reports,'page-integration-check.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));}
