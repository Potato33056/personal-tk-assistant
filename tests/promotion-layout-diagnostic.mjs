// Isolated promotion layout diagnostic; --assert verifies source-backed contracts.
// test:browser runs --assert; all platform calls use local fixtures.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4394',dist=path.resolve('dist'),reports=path.resolve('reports');
const assertMode=process.argv.includes('--assert'),shotPrefix=assertMode?'promotion-aligned':'promotion-baseline';
const files=new Set(await fs.readdir(dist)),report={mode:assertMode?'source-alignment assertions':'ad92bcc baseline diagnostic',version:JSON.parse(await fs.readFile(path.join(dist,'manifest.json'),'utf8')).version,realNetworkRequests:0,realStore:false,realWrites:false,realAI:false,errors:[],layouts:[]};
const platform=`export const isExtension=false;export const download=async()=>{};export const loadSaved=async()=>({});export const saveLocal=async()=>{};
export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
const contextValue={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com',timeZone:'Asia/Bangkok'};
const prices=[372.93,318.03,141.9,798.63,519.16,283.47,596.88,413.42,2156.23];
const title='ของเล่นเสริมพัฒนาการเด็กต่อบล็อก ตัวต่อสีสันสดใสแบบ Morandi ขนาด 2x2 3x3 4x4 5x5 กำลังขายดี พร้อมชุดเรียนรู้และฝึกทักษะสำหรับเด็ก ';
const params=new URLSearchParams(location.search),excludedScenario=params.get('scenario')==='excluded';
const products=Array.from({length:excludedScenario?1200:972},(_,index)=>{const price=prices[index%prices.length],activities=['[W-TH] 折扣50%',...(index===0?['[TH] 秒杀活动','[TH] 另一项折扣']:[])];return {id:String(1737520807745127561n+BigInt(index)),name:title.repeat(3)+' '+index,image:'${origin}/fixture-image.gif',stock:[89991,269973,9999,19998,287912,369963][index%6],priceRange:{lowest_price:'฿'+price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),highest_price:'฿'+(price*1.47).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),...(params.get('numeric')==='1'?{lowest_price_value:String(price)}:{})},activities,activityTypes:index===0?[11,9]:[11],activityDetails:activities.map((name,i)=>({id:String(9007199254740993881n+BigInt(i)),name,promotionDetailType:i===1?9:11})),skus:Array.from({length:25},(_,sku)=>({sku_id:String(1737520807745129001n+BigInt(index*25+sku)),sku_name:'สีแดง รุ่นโมเดลมีข้อต่อ '+sku,inventory_quantity:1000,sale_price_range:{lowest_price:'฿'+price,lowest_price_value:String(price)}}))};});
const excluded=new Map(excludedScenario?products.slice(0,1101).map(row=>[row.id,{...row,excludedAt:Date.now()}]):[]);
self.promotionFixture={products,excluded,calls:[]};
export const readFlashSaleProducts=async(page,_expected,_epoch,category,options={})=>{self.promotionFixture.calls.push({kind:'read',page,category,countOnly:!!options.countOnly});return {products:options.countOnly?[]:products.slice((page-1)*1000,page*1000),total:products.length,local:true,pending:null,context:contextValue};};
export const readFlashExclusions=async()=>new Map(excluded);export const watchFlashExclusions=()=>()=>{};export const refreshFlashExclusions=async()=>{};export const saveFlashSnapshot=async()=>{};
export const readOpportunities=async()=>({categories:[{id:'77',parentId:'0',name:'玩具'},{id:'78',parentId:'77',name:'模型玩具'}]});
export const excludeFlashProduct=async(_scope,row)=>{excluded.set(row.id,row);self.promotionFixture.calls.push({kind:'exclude',id:row.id});};
export const restoreFlashProducts=async(_scope,ids)=>{ids.forEach(id=>excluded.delete(id));self.promotionFixture.calls.push({kind:'restore',ids});};
export const savePromotionPreferences=async(_kind,config)=>config;
export const createFlashSaleBatch=async()=>{self.promotionFixture.calls.push({kind:'mock-create'});return new Promise(resolve=>self.promotionFixture.releaseCreate=resolve);};`;
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext();await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    const file=url.pathname.slice(1);if(file==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});
    if(file==='fixture-image.gif')return route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAHSMuAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==','base64')});
    return files.has(file)?route.fulfill({path:path.join(dist,file)}):route.fulfill({status:404});
  });
  const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
  await page.setViewportSize({width:2081,height:878});await page.goto(origin+'/app.html?view=flashsales');await page.getByText('已读取 972/972 件候选商品',{exact:true}).waitFor({state:'attached'});
  const measure=()=>page.evaluate(()=>{
    const main=document.querySelector('.main'),wrap=document.querySelector('.flash-table-wrap'),table=wrap.querySelector('table'),rows=[...table.querySelectorAll('.flash-candidate-row')],headers=[...table.querySelectorAll('th')],cells=rows[0].cells,title=rows[0].querySelector('.product-title'),actions=rows[0].querySelector('.flash-row-actions'),stockIndex=headers.findIndex(node=>node.textContent.includes('库存')),priceIndex=headers.findIndex(node=>node.textContent.includes('原价'));
    const rectangle=node=>{const box=node.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom,right:box.right};};
    const font=node=>{const css=getComputedStyle(node);return {size:css.fontSize,weight:css.fontWeight,lineHeight:css.lineHeight};};
    const rowActions=[...actions.querySelectorAll('button')].map(rectangle),wrapBox=rectangle(wrap),mainBox=rectangle(main);
    return {viewport:[innerWidth,innerHeight],main:{...mainBox,scrollTop:main.scrollTop,scrollHeight:main.scrollHeight},wrap:{...wrapBox,clientHeight:wrap.clientHeight,scrollHeight:wrap.scrollHeight,scrollTop:wrap.scrollTop,visibleHeight:Math.max(0,Math.min(wrapBox.bottom,mainBox.bottom)-Math.max(wrapBox.y,mainBox.y))},table:rectangle(table),columns:headers.map(node=>({text:node.textContent.trim(),...rectangle(node)})),fonts:{title:font(title),id:font(rows[0].querySelector('.product-id')),stock:font(cells[stockIndex]),price:font(cells[priceIndex]),actions:font(actions.querySelector('button'))},image:rectangle(rows[0].querySelector('img')),rowHeights:[...new Set(rows.map(row=>row.getBoundingClientRect().height))],rowIndexes:rows.map(row=>row.getAttribute('aria-rowindex')),spacers:[...table.querySelectorAll('.flash-virtual-spacer td')].map(node=>({inlineHeight:parseFloat(node.style.height),height:node.getBoundingClientRect().height})),activities:cells[priceIndex+1].textContent,title:{clientHeight:title.clientHeight,scrollHeight:title.scrollHeight,columns:title.closest('td').getBoundingClientRect().width},actions:{columnWidth:cells[cells.length-1].getBoundingClientRect().width,usedWidth:Math.max(...rowActions.map(box=>box.right))-Math.min(...rowActions.map(box=>box.x))},documentWidth:document.documentElement.scrollWidth};
  });
  if(assertMode){
    const widePanel=()=>page.evaluate(()=>{
      const main=document.querySelector('.main'),results=document.querySelector('.flash-results');
      const table=results.querySelector('.flash-table-wrap'),footer=results.querySelector('.pagination');
      const config=document.querySelector('.flash-config').getBoundingClientRect(),list=results.getBoundingClientRect();
      const prices=['lowestSkuDiscount','otherSkuDiscount'].map(name=>document.querySelector(`#flash-activity [name="${name}"]`).getBoundingClientRect());
      const columns=Array.from(table.querySelectorAll('th'),node=>node.getBoundingClientRect().width);
      const availableBottom=main.getBoundingClientRect().bottom;
      return {width:innerWidth,height:innerHeight,tableHeight:table.clientHeight,configWidth:config.width,
        bottomSpace:availableBottom-list.bottom,panesAligned:Math.abs(config.top-list.top)<1&&Math.abs(config.bottom-list.bottom)<1,
        priceInputsAligned:prices[1].left>=prices[0].right&&Math.abs(prices[0].top-prices[1].top)<1,
        footerVisible:footer.getBoundingClientRect().bottom<=availableBottom,
        horizontalOverflow:table.scrollWidth>table.clientWidth||main.scrollWidth>main.clientWidth+1,
        columns};
    });
    // The embedded panel is 90% of the 2560px merchant window in the reported screenshot.
    await page.setViewportSize({width:2304,height:900});
    const short=await widePanel();
    await page.setViewportSize({width:2304,height:1305});
    const tall=await widePanel();
    report.widePanel={short,tall};
    assert.ok(tall.tableHeight-short.tableHeight>=360,JSON.stringify(report.widePanel));
    for(const panel of [short,tall]){
      assert.ok(panel.footerVisible&&panel.panesAligned&&panel.priceInputsAligned&&!panel.horizontalOverflow&&panel.bottomSpace<45,JSON.stringify(panel));
      assert.ok(panel.configWidth>=330&&panel.configWidth<=390&&panel.columns[4]<=321&&panel.columns[1]>500,JSON.stringify(panel));
    }
  }
  for(const viewport of [{width:2081,height:878},{width:2560,height:1305},{width:1440,height:900},{width:1024,height:768}]){
    await page.setViewportSize(viewport);await page.waitForTimeout(60);const layout=await measure();report.layouts.push(layout);
    await page.screenshot({path:path.join(reports,shotPrefix+'-'+viewport.width+'x'+viewport.height+'.png')});
    if(assertMode){
      const width=label=>layout.columns.find(column=>column.text.includes(label))?.width;
      if(viewport.width>=2081){
        assert.ok(width('商品信息')>400&&width('关联活动')<=321);
        assert.ok(Math.abs(width('操作')-170)<1);
      }else if(viewport.width===1440){
        assert.ok(width('商品信息')>=250);
        assert.ok(Math.abs(width('操作')-134)<1);
        const geometry=await page.locator('.flash-workspace').evaluate(node=>{
          const rect=selector=>node.querySelector(selector).getBoundingClientRect();
          return {
            headerAction:!!document.querySelector('.heading [data-action=open-flash-activities]'),
            tabsBeforeFilters:rect('.flash-list-toolbar').bottom<=rect('.flash-search').top,
            groupSaveAfterLimits:rect('[data-flash-fold=limits]').bottom<=rect('[data-flash-fold=advanced]').top,
            scheduleBeforeList:document.querySelector('[data-action=flash-schedule]').getBoundingClientRect().bottom<=rect('.flash-results').top,
            configFits:Math.abs(rect('.flash-config').width-rect('.flash-panes').width*.2925)<1,
            configAfterList:rect('.flash-config').left>rect('.flash-results').right,
          };
        });
        assert.deepEqual(geometry,{headerAction:true,tabsBeforeFilters:true,groupSaveAfterLimits:true,scheduleBeforeList:true,configFits:true,configAfterList:true});
      }
      assert.equal(layout.fonts.title.size,'14px');
      for(const field of ['stock','price'])assert.equal(layout.fonts[field].size,'13px');
      assert.equal(layout.image.width,42);assert.equal(layout.image.height,42);
      assert.ok(layout.rowHeights.every(height=>Math.abs(height-60)<.1));
      assert.equal(layout.documentWidth,viewport.width);
      if(viewport.width>=1440)assert.ok(layout.table.width<=layout.wrap.width,'desktop candidate columns fit the left pane');
    }
  }
  await page.setViewportSize({width:2081,height:878});
  await page.locator('.main').evaluate(node=>node.scrollTop=node.scrollHeight);report.afterMainScroll=await measure();
  await page.screenshot({path:path.join(reports,shotPrefix+'-list-scrolled.png')});
  if(assertMode){
    report.activityInline=await page.locator('.flash-candidate-row').first().evaluate(row=>{const tag=row.querySelector('.flash-promotion-name').getBoundingClientRect(),link=row.querySelector('.flash-activity-more').getBoundingClientRect();return {tagY:tag.y+tag.height/2,linkY:link.y+link.height/2,tagRight:tag.right,linkX:link.x};});assert.ok(Math.abs(report.activityInline.tagY-report.activityInline.linkY)<3);assert.ok(report.activityInline.linkX>=report.activityInline.tagRight);
    const calls=await page.evaluate(()=>self.promotionFixture.calls.length);await page.locator('[data-action=flash-activity-details]').first().click();
    for(const name of ['[W-TH] 折扣50%','[TH] 秒杀活动','[TH] 另一项折扣'])await page.getByRole('dialog').getByText(name,{exact:true}).waitFor();
    for(let index=0;index<3;index++)await page.getByRole('dialog').getByText('ID: '+String(9007199254740993881n+BigInt(index))+' · type: '+(index===1?9:11),{exact:true}).waitFor();
    await page.getByRole('button',{name:'知道了',exact:true}).click();assert.equal(await page.evaluate(()=>self.promotionFixture.calls.length),calls);
  }
  const firstIDs=()=>page.locator('[data-flash-select]').evaluateAll(nodes=>nodes.map(node=>node.dataset.flashSelect).slice(0,9));
  report.priceSort={before:await firstIDs()};
  await page.locator('[data-action=flash-sort]').click();report.priceSort.ascending={ids:await firstIDs(),aria:await page.locator('th[aria-sort]').getAttribute('aria-sort')};
  await page.locator('[data-action=flash-sort]').click();report.priceSort.descending={ids:await firstIDs(),aria:await page.locator('th[aria-sort]').getAttribute('aria-sort')};
  report.priceSort.fixturePrices=await page.evaluate(()=>self.promotionFixture.products.slice(0,9).map(row=>({id:row.id,display:row.priceRange.lowest_price,numeric:row.skus[0].sale_price_range.lowest_price_value,topLevelValue:row.priceRange.lowest_price_value??null})));
  await page.locator('[data-action=flash-sort]').click();
  const wrap=page.locator('.flash-table-wrap');report.scrollSamples=[];
  for(const offset of [500,5000,20000,59000]){await wrap.evaluate((node,offset)=>node.scrollTop=offset,offset);await page.waitForTimeout(50);const sample=await measure();report.scrollSamples.push(sample);if(assertMode){assert.ok(sample.rowHeights.every(height=>Math.abs(height-60)<.1));const start=Number(sample.rowIndexes[0])-2;if(start)assert.ok(Math.abs(sample.spacers[0].inlineHeight-start*60)<1);assert.equal(sample.main.scrollTop,report.afterMainScroll.main.scrollTop);}}
  await wrap.evaluate(node=>node.scrollTop=0);await page.waitForTimeout(50);
  if(assertMode){
    await page.setViewportSize({width:320,height:568});
    const mobileRows=await page.locator('.flash-candidate-row').evaluateAll(rows=>rows.map(row=>row.getBoundingClientRect().height));
    assert.ok(mobileRows.every(height=>Math.abs(height-60)<.1),'association details must fit the fixed row on mobile');
    await page.locator('[data-action=flash-more]').click();
    await page.getByRole('button',{name:'商品类目',exact:true}).click();
    const categorySearch=page.getByRole('searchbox',{name:'搜索商品类目',exact:true});
    await categorySearch.fill('模型');
    const categoryBounds=await categorySearch.boundingBox();
    assert.ok(categoryBounds.x>=0&&categoryBounds.x+categoryBounds.width<=320);
    await categorySearch.fill('');
    await categorySearch.press('Escape');
    const skuAction=page.locator('[data-action=preview-flash-skus]').first();
    await skuAction.scrollIntoViewIfNeeded();
    await wrap.evaluate(node=>node.scrollLeft=node.scrollWidth);
    await skuAction.click({trial:true});
    report.narrowActionReachable=true;
    await wrap.evaluate(node=>node.scrollLeft=0);
    await page.setViewportSize({width:2081,height:878});
    await page.getByRole('button',{name:'商品类目',exact:true}).click();await page.getByRole('treeitem',{name:'模型玩具',exact:true}).waitFor();await page.getByRole('searchbox',{name:'搜索商品类目',exact:true}).fill('模型');await page.locator('[data-promotion-category-id="77"]').click();
    report.controls={categoryText:await page.getByRole('button',{name:'商品类目',exact:true}).textContent(),categoryModalCount:await page.locator('dialog[open]').count()};assert.equal(report.controls.categoryModalCount,0);assert.ok(report.controls.categoryText.includes('玩具'));
    await page.getByRole('button',{name:'清空商品类目',exact:true}).click();await page.getByRole('button',{name:'排除活动',exact:true}).click();
    report.controls.promotionChoices=await page.locator('[data-promotion-exclusion-type]').evaluateAll(nodes=>nodes.map(node=>node.value));assert.deepEqual(report.controls.promotionChoices,['11','9']);await page.locator('[data-promotion-exclusion-type][value="9"]').check();report.controls.afterFirstChoiceOpen=await page.locator('[data-promotion-exclusions-dropdown][open]').count();
    assert.equal(report.controls.afterFirstChoiceOpen,1);await page.locator('[data-promotion-exclusion-type][value="11"]').check();report.controls.selectedChoices=await page.locator('[data-promotion-exclusion-type]:checked').evaluateAll(nodes=>nodes.map(node=>node.value));assert.deepEqual(report.controls.selectedChoices,['11','9']);await page.locator('[data-action=reset-flash-filters]').click();
  }
  const id=await page.locator('[data-flash-select]').first().getAttribute('data-flash-select');await page.locator('[data-flash-select]').first().check();await page.locator('[data-action=preview-flash-skus]').first().click();
  report.sku={visibleRows:await page.locator('[data-flash-sku]').count(),dialogText:(await page.locator('dialog[open]').textContent()).slice(0,450)};
  if(assertMode){
    const dialog=page.locator('dialog[open]');
    report.sku.layouts=[];
    for(const viewport of [{width:1440,height:900},{width:768,height:740},{width:640,height:360},{width:390,height:736},{width:320,height:568}]){
      await page.setViewportSize(viewport);
      const layout=await dialog.evaluate(node=>{
        const header=node.querySelector('.modal-head'),footer=node.querySelector('.modal-foot');
        const batch=node.querySelector('.flash-sku-sidebar'),list=node.querySelector('#flash-sku-settings');
        const bounds=node.getBoundingClientRect(),headerBox=header.getBoundingClientRect(),footerBox=footer.getBoundingClientRect();
        const listBox=list.getBoundingClientRect(),batchBox=batch.getBoundingClientRect(),before=footerBox.top;
        batch.scrollTop=batch.scrollHeight;
        const batchButtonsFit=batch.querySelector('.toolbar').getBoundingClientRect().bottom<=batchBox.bottom+1;
        batch.scrollTop=0;
        list.scrollTop=200;
        const layout={width:innerWidth,boundsFit:bounds.left>=0&&bounds.right<=innerWidth&&bounds.bottom<=innerHeight,
          headerFits:headerBox.top>=bounds.top&&headerBox.left>=bounds.left,footerFits:footerBox.bottom<=bounds.bottom,
          controlsAboveList:batchBox.bottom<=listBox.top+1,tableScrolled:list.scrollTop>0,batchButtonsFit,
          tableHasHorizontalOverflow:list.scrollWidth>list.clientWidth,footerFixed:footer.getBoundingClientRect().top===before};
        list.scrollTop=0;
        return layout;
      });
      report.sku.layouts.push(layout);
      assert.ok(layout.boundsFit&&layout.headerFits&&layout.footerFits&&layout.tableScrolled&&layout.footerFixed&&layout.batchButtonsFit,JSON.stringify(layout));
      assert.ok(layout.controlsAboveList,JSON.stringify(layout));
      assert.equal(layout.tableHasHorizontalOverflow,viewport.width<=800);
      await page.screenshot({path:path.join(reports,'0.2.41-sku-'+viewport.width+'x'+viewport.height+'.png')});
    }
    await page.setViewportSize({width:2081,height:878});
  }
  await page.locator('[data-flash-sku-price]').first().fill('15');report.sku.livePreview=await page.locator('[data-flash-sku-preview]').first().textContent();
  await page.getByRole('dialog').getByRole('button',{name:'下一页',exact:true}).click();report.sku.secondPageRows=await page.locator('[data-flash-sku]').count();await page.getByRole('dialog').getByRole('button',{name:'上一页',exact:true}).click();report.sku.returnedValue=await page.locator('[data-flash-sku-price]').first().inputValue();
  if(assertMode){assert.equal(report.sku.visibleRows,20);assert.equal(report.sku.secondPageRows,5);assert.equal(report.sku.returnedValue,'15');}
  await page.getByRole('dialog').getByRole('button',{name:'完成设置',exact:true}).click();
  if(assertMode){
    await page.setViewportSize({width:1440,height:900});
    const configured=page.getByRole('button',{name:'SKU 设置 · 已设置',exact:true});
    await configured.waitFor();
    const fits=await configured.evaluate(button=>
      button.parentElement.getBoundingClientRect().right>=button.nextElementSibling.getBoundingClientRect().right);
    assert.equal(fits,true,'configured SKU action and exclusion fit together');
    await page.setViewportSize({width:2081,height:878});
  }
  await page.locator('[data-action=flash-exclude][data-id="'+id+'"]').click();
  report.exclusion={removedFromAvailable:await page.locator('[data-flash-select="'+id+'"]').count()===0,selectedText:await page.locator('.flash-list-toolbar').textContent()};
  await page.locator('[data-action=flash-list][data-view=excluded]').click();await page.locator('[data-action=flash-restore][data-id="'+id+'"]').waitFor();await page.locator('[data-action=flash-restore][data-id="'+id+'"]').click();
  report.exclusion.restoredCount=await page.evaluate(()=>self.promotionFixture.excluded.size);
  if(assertMode){assert.equal(report.exclusion.removedFromAvailable,true);assert.equal(report.exclusion.restoredCount,0);}
  await page.goto(origin+'/app.html?view=flashsales&numeric=1');await page.getByText('已读取 972/972 件候选商品',{exact:true}).waitFor({state:'attached'});
  report.numericSort={};for(const direction of ['asc','desc']){await page.locator('[data-action=flash-sort]').click();report.numericSort[direction]={ids:await firstIDs(),expected:await page.evaluate(direction=>[...self.promotionFixture.products].sort((a,b)=>direction==='asc'?Number(a.priceRange.lowest_price_value)-Number(b.priceRange.lowest_price_value):Number(b.priceRange.lowest_price_value)-Number(a.priceRange.lowest_price_value)).slice(0,9).map(row=>row.id),direction)};if(assertMode)assert.deepEqual(report.numericSort[direction].ids,report.numericSort[direction].expected);}
  await page.goto(origin+'/app.html?view=flashsales&scenario=excluded');await page.getByText('已读取 1200/1200 件候选商品',{exact:true}).waitFor({state:'attached'});await page.locator('[data-action=flash-list][data-view=excluded]').click();
  report.excludedView={rowCount:await page.locator('.flash-table').getAttribute('aria-rowcount'),pagination:await page.locator('.flash-results .pagination').allTextContents(),badge:await page.locator('[data-action=flash-list][data-view=excluded]').textContent(),actionWidth:await page.locator('.flash-table th').last().evaluate(node=>node.getBoundingClientRect().width)};
  await page.locator('#flash-search [name=keyword]').fill('not-existing-title');await page.locator('#flash-search button[type=submit]').click();report.excludedView.afterQuery={availablePressed:await page.locator('[data-view=available]').getAttribute('aria-pressed'),excludedPressed:await page.locator('[data-view=excluded]').getAttribute('aria-pressed'),badge:await page.locator('[data-action=flash-list][data-view=excluded]').textContent()};
  report.excludedView.afterQuery.rowCount=await page.locator('.flash-table').getAttribute('aria-rowcount');await page.locator('[data-action=reset-flash-filters]').click();report.excludedView.afterReset={excludedPressed:await page.locator('[data-view=excluded]').getAttribute('aria-pressed'),rowCount:await page.locator('.flash-table').getAttribute('aria-rowcount')};
  if(assertMode){assert.equal(report.excludedView.afterQuery.rowCount,'1102');assert.equal(report.excludedView.afterReset.excludedPressed,'true');assert.equal(report.excludedView.afterReset.rowCount,'1102');}
  if(assertMode){assert.equal(report.excludedView.rowCount,'1102');assert.deepEqual(report.excludedView.pagination,[]);assert.equal(report.excludedView.afterQuery.availablePressed,'false');assert.equal(report.excludedView.afterQuery.excludedPressed,'true');assert.ok(report.excludedView.afterQuery.badge.includes('1101'));assert.deepEqual(report.priceSort.ascending.ids,report.priceSort.before);assert.deepEqual(report.priceSort.descending.ids,report.priceSort.before);}
  assert.deepEqual(report.errors,[]);assert.equal(report.realNetworkRequests,0);const file=assertMode?'promotion-layout-assert.json':'promotion-layout-diagnostic.json';await fs.writeFile(path.join(reports,file),JSON.stringify(report,null,2));console.log(JSON.stringify({report:'reports/'+file,layouts:report.layouts.map(item=>({viewport:item.viewport,fonts:item.fonts,rowHeights:item.rowHeights,columns:item.columns.map(column=>Math.round(column.width)),visibleTable:item.wrap.visibleHeight,configuredTable:item.wrap.height,actions:item.actions})),priceSort:report.priceSort,numericSort:report.numericSort,excludedView:report.excludedView,sku:report.sku,errors:report.errors}));
}catch(error){report.failure={message:error.message,stack:error.stack};await fs.writeFile(path.join(reports,assertMode?'promotion-layout-assert.json':'promotion-layout-diagnostic.json'),JSON.stringify(report,null,2));throw error;}
finally{await browser.close();}
