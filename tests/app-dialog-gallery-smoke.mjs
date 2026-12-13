import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const dist=path.resolve('dist'),reports=path.resolve('reports'),origin='http://127.0.0.1:4394',files=new Set(await fs.readdir(dist));
const longUnsentError='平台读取失败，未发送修改：https://fixture.invalid/'+'UnbrokenPath'.repeat(22);
const platform=`
export const isExtension=false;
export const download=async()=>{};
export const loadSaved=async()=>({});
export const saveLocal=async()=>{};
export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
const scope={sellerId:'1234567890123456789',region:'TH',origin:'https://seller-th.tiktok.com',timeZone:'Asia/Bangkok'};
const name='ของเล่นเสริมพัฒนาการเด็กต่อบล็อก ตัวต่อสีสันสดใสแบบ Morandi ขนาด 2x2 3x3 4x4 5x5';
const priceRange={lowest_price:'฿372.93',highest_price:'฿549.40',lowest_price_value:'372.93'};
const products=Array.from({length:972},(_,index)=>({
  id:String(1737520807745127561n+BigInt(index)),name:name+' '+index,title:name+' '+index,
  image:'${origin}/fixture-image.gif',stock:89991,categoryId:'78',categoryName:'模型玩具',priceRange,
  activities:['[W-TH] 折扣50%'],gmvInfos:{stats:{}},
  skus:Array.from({length:index===0?25:index<=678?8:7},(_,sku)=>({
    sku_id:String(1737520807746129001n+BigInt(index*25+sku)),sku_name:'สีแดง รุ่นโมเดลมีข้อต่อ '+sku,
    inventory_quantity:sku===0?0:1000,sale_price_range:priceRange,
  })),
}));
export const readProducts=async options=>options.scopeOnly?{context:scope}:{
  products:products.slice(0,30),total:30,page:1,pageSize:50,hasMore:false,context:scope,warnings:[],
};
const lead={lead_id:'7702437620249171764',lead_name:'gantz figure',pic_url:[],clue_tag_info_list:[],level3_cate_name_key:'magellan_78'};
const type={name:'热搜词',val:111111};
export const readOpportunities=async options=>options.categories?{
  categories:[{id:'77',path:['77'],label:'玩具',name:'玩具',parentId:'0'},{id:'78',path:['77','78'],label:'玩具 / 模型玩具',name:'模型玩具',parentId:'77'},{id:'79',path:['77','79'],label:'玩具 / 拼图',name:'拼图',parentId:'77'},
    {id:'80',path:['80'],label:'อุปกรณ์งานอดิเรกและของสะสมสำหรับตกแต่งบ้าน'.repeat(3)},
    ...Array.from({length:15},(_,index)=>({id:String(100+index),path:[String(100+index)],label:'示例类目 '+(index+1)}))],
}:{
  opportunities:[lead],total:1,page:1,pageSize:100,hasMore:false,context:scope,keyword:options.keyword??'',
  categoryInfos:options.categoryInfos??[],types:[type],opportunityType:type.val,typeConfig:type,
};
export const readOpportunityProductCandidates=async()=>({
  matches:[{opportunityId:lead.lead_id,matchByCategory:true,products:products.slice(0,524)}],
});
export const readFlashSaleProducts=async(_page,_expected,_epoch,_category,options={})=>{
  const rows=new URLSearchParams(location.search).has('noSku')?[{...products[0],skus:[]}]:products;
  return {products:options.countOnly?[]:rows,total:rows.length,local:true,pending:null,context:scope};
};
export const readFlashExclusions=async()=>new Map();
export const watchFlashExclusions=()=>()=>{};
export const refreshFlashExclusions=async()=>{};
export const saveFlashSnapshot=async()=>{};
export const savePromotionPreferences=async(_kind,value)=>value;
self.mockRejectedOperations=0;
export const writeProducts=async()=>{self.mockRejectedOperations++;throw Object.assign(new Error(${JSON.stringify(longUnsentError)}),{requestNotSent:true});};
self.promotionFixture={calls:[]};
export const createFlashSaleBatch=async()=>{self.promotionFixture.calls.push({kind:'mock-create'});throw Error('Fixture does not permit creation');};
`;
const report={realNetworkRequests:0,realStore:false,realWrites:false,realAI:false,errors:[],checks:[],screenshots:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
let page;
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light'});
 await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}const file=url.pathname.slice(1);if(file==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});if(file==='fixture-image.gif')return route.fulfill({contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAHSMuAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==','base64')});return files.has(file)?route.fulfill({path:path.join(dist,file)}):route.fulfill({status:404});});
 page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
 const modal=page.locator('#modal');
 const capture=async (name,additionalSizes=[])=>{
  for(const [width,height] of [[1440,900],[1024,768],[768,740],[390,844],[320,568],[640,360],...additionalSizes]){
   await page.setViewportSize({width,height});
   const geometry=await modal.evaluate(node=>{const b=node.getBoundingClientRect(),layout=node.querySelector(':scope > .modal-layout'),body=layout.querySelector('.modal-body')||layout.querySelector('#flash-sku-settings'),foot=layout.querySelector(':scope > .modal-foot');return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,bodyHeight:body.clientHeight,bodyWidth:body.clientWidth,bodyScrollWidth:body.scrollWidth,documentWidth:document.documentElement.scrollWidth,footer:foot?{bottom:foot.getBoundingClientRect().bottom,top:foot.getBoundingClientRect().top}:null};});
   assert.ok(geometry.left>=0&&geometry.right<=width+.5&&geometry.top>=0&&geometry.bottom<=height+.5,name+JSON.stringify(geometry));assert.equal(geometry.documentWidth,width);assert.ok(geometry.bodyHeight>0,name);
   if(geometry.footer)assert.ok(geometry.footer.bottom<=geometry.bottom+.5,name);
   if(!name.includes('sku'))assert.ok(geometry.bodyScrollWidth<=geometry.bodyWidth+1,name+' horizontal body overflow: '+JSON.stringify(geometry));
   const file='gallery-actual-'+name+'-'+width+'x'+height+'.png';await page.screenshot({path:path.join(reports,file)});report.screenshots.push(file);
  }
  await page.setViewportSize({width:1440,height:900});
 };
 await page.goto(origin+'/app.html?view=flashsales');
 await page.locator('[data-action=flash-more]').click();
 await page.locator('[data-promotion-category] summary').click();
 await page.locator('[data-promotion-category-id="78"]').waitFor();
 await page.locator('[data-nav=products]').click();
 await page.locator('.product-table [data-select]').first().waitFor();
 await page.locator('[data-action=columns]').click();assert.equal(await modal.locator('[data-metric]').count(),23);await capture('product-columns');await modal.locator('[data-action=close-modal]').click();
 await page.getByRole('button',{name:'筛选商品',exact:true}).click();
 const categoryTrigger=page.locator('[data-action=choose-product-categories]'),category=page.getByRole('group',{name:'商品类目选项'});
 for(const [width,height] of [[2560,1305],[1920,1080],[1440,900],[1024,768],[768,740],[390,844],[320,568],[640,360]]){
  await page.setViewportSize({width,height});await categoryTrigger.click();
  const branch=category.locator('summary').first();await branch.waitFor({timeout:3500});
  if(!await branch.evaluate(node=>node.parentElement.open))await branch.getByText('玩具',{exact:true}).click();
  await category.getByRole('checkbox',{name:'模型玩具',exact:true}).setChecked(true);
  assert.equal(await categoryTrigger.textContent(),'玩具 / 模型玩具');
  const bounds=await category.boundingBox();
  assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=height+1,JSON.stringify(bounds));
  assert.ok(bounds.width<=360.5,'category popup must stay compact at '+width);
  const menuGeometry=await category.evaluate(menu=>{
   const first=menu.querySelector('summary'),input=first.querySelector('input').getBoundingClientRect();
   const text=first.querySelector('.product-category-name').getBoundingClientRect();
   const longName=menu.querySelector('[data-product-category="80"]').nextElementSibling;
   return {overflow:menu.scrollWidth-menu.clientWidth,offset:input.left-first.getBoundingClientRect().left,
    labelWidth:text.width,gap:text.left-input.right,wrap:longName.getBoundingClientRect().height>text.height};
  });
  assert.ok(menuGeometry.overflow<=1&&menuGeometry.offset<=36&&menuGeometry.labelWidth>100&&menuGeometry.gap>=6&&menuGeometry.wrap,JSON.stringify(menuGeometry));
  if(width>=1440){
   const layout=await page.locator('#product-filters').evaluate(form=>{
    const fields=[...form.querySelectorAll('.product-filter-fields > .field')].map(node=>node.getBoundingClientRect());
    const panel=form.closest('.product-panel').getBoundingClientRect(),card=form.getBoundingClientRect();
    const start=form.elements.dateStart.getBoundingClientRect(),dates=form.querySelector('.product-date-pair').getBoundingClientRect();
    const shortcuts=form.querySelector('.product-filter-shortcuts'),shortcut=shortcuts.firstElementChild.getBoundingClientRect();
    const search=form.querySelector('[type="submit"]').getBoundingClientRect(),reset=form.querySelector('[data-action="reset-filter"]').getBoundingClientRect();
    const duplicates=form.elements.duplicateTitleOnly.getBoundingClientRect();
    const center=box=>box.top+box.height/2;
    return {tops:fields.map(field=>field.top),fieldWidths:fields.map(field=>field.width),
     cardInsets:[card.left-panel.left,panel.right-card.right],resetAlignment:Math.abs(reset.right-fields.at(-1).right),
     fieldStart:fields[0].left-card.left-form.clientLeft-parseFloat(getComputedStyle(form).paddingLeft),
     dateStartAlignment:dates.left-fields[0].left,
     dateLine:Math.abs(center(start)-center(shortcut)),dateGap:shortcut.left-dates.right,
     actionOffsets:[duplicates,search,reset].map(action=>center(action)-center(start)),
     actionGaps:[duplicates.left-shortcuts.getBoundingClientRect().right,search.left-form.querySelector('[data-product-duplicate-count]').getBoundingClientRect().right],
     footer:search.left-duplicates.right};
   });
   assert.ok(Math.max(...layout.tops)-Math.min(...layout.tops)<=1&&layout.fieldWidths[0]>layout.fieldWidths[1]&&layout.fieldWidths[1]>layout.fieldWidths[2],JSON.stringify(layout));
   assert.ok(Math.abs(layout.cardInsets[0]-layout.cardInsets[1])<=1&&Math.abs(layout.fieldStart)<=1&&Math.abs(layout.dateStartAlignment)<=1&&layout.resetAlignment<=1,JSON.stringify(layout));
   assert.ok(layout.fieldWidths.every((value,index)=>value<=[520,380,220.5,220.5][index])&&layout.footer>100,JSON.stringify(layout));
   assert.ok(layout.dateLine<=1&&layout.dateGap>=12&&layout.dateGap<=24,JSON.stringify(layout));
   if(width>=1920){
    assert.ok(Math.abs(layout.fieldWidths[0]-502)<=1&&Math.abs(layout.fieldWidths[1]-358)<=1,JSON.stringify(layout));
    assert.ok(layout.actionOffsets.every(offset=>Math.abs(offset)<=1)&&layout.actionGaps.every(gap=>gap>=24)&&Math.abs(layout.actionGaps[0]-layout.actionGaps[1])<=1,JSON.stringify(layout));
   }else assert.ok(layout.actionOffsets.every(offset=>offset>=40),JSON.stringify(layout));
  }
  const file=`gallery-actual-product-category-${width}x${height}.png`;
  await page.screenshot({path:path.join(reports,file)});report.screenshots.push(file);
  await page.keyboard.press('Escape');await category.waitFor({state:'hidden'});
  const geometry=await page.getByRole('group',{name:'曝光数据时间'}).evaluate(group=>{
   const [start,separator,end]=group.querySelector('.product-date-pair').children;
   const a=start.getBoundingClientRect(),b=separator.getBoundingClientRect(),c=end.getBoundingClientRect();
   return {text:separator.textContent,gaps:[b.left-a.right,c.left-b.right],centers:[a,b,c].map(box=>box.top+box.height/2),widths:[a.width,c.width],fits:c.right<=group.getBoundingClientRect().right+1};
  });
  assert.equal(geometry.text,'至');assert.ok(geometry.fits&&geometry.widths.every(value=>value>=100),JSON.stringify(geometry));
  assert.ok(geometry.gaps.every(value=>value>=8)&&Math.max(...geometry.centers)-Math.min(...geometry.centers)<=1,JSON.stringify(geometry));
  if(width>=1440)await page.locator('#product-filters').screenshot({path:path.join(reports,`product-date-range-${width}.png`)});
 }
 await page.setViewportSize({width:2560,height:1305});
 await categoryTrigger.click();
 await category.getByRole('checkbox',{name:'拼图',exact:true}).click();
 assert.equal(await categoryTrigger.textContent(),'玩具 / 模型玩具+1');
 await page.getByRole('button',{name:'移除当前类目',exact:true}).click();
 assert.equal(await categoryTrigger.textContent(),'玩具 / 拼图');
 await page.locator('#product-filters [type="submit"]').click();
 assert.equal(await page.locator('.product-data-row').count(),0);
 await page.getByRole('button',{name:'清空商品类目',exact:true}).click();
 assert.equal(await categoryTrigger.textContent(),'选择类目');
 await page.locator('#product-filters [type="submit"]').click();
 assert.ok(await page.locator('.product-data-row').count()>0);
 report.checks.push('product filter fits eight viewports, with bounded fields and inline wide-screen actions; category selection and search work after the promotion cache is populated');
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/app.html?view=flashsales');await page.getByText('已读取 972/972 件候选商品',{exact:true}).waitFor({state:'attached'});await page.locator('[data-action=preview-flash-skus]').first().click();await modal.locator('[data-flash-sku]').first().waitFor();await modal.locator('[data-sku-batch-key]').first().check();await capture('single-sku');await modal.getByRole('button',{name:'下一页',exact:true}).click();assert.equal(await modal.locator('[data-flash-sku]').count(),5);await modal.getByRole('button',{name:'完成设置',exact:true}).click();
 await page.locator('[data-action=open-flash-sku-batch]').click();
 const skuTable=modal.locator('#flash-sku-settings');
 const skuPage=number=>modal.locator(`[data-action=flash-sku-batch-page][data-page="${number}"]`).filter({hasText:new RegExp('^'+number+'$')});
 const skuRows=modal.locator('[data-flash-sku]');
 await modal.getByText('共 7500 条',{exact:true}).waitFor();
 await modal.getByText('已选 0',{exact:true}).waitFor();
 assert.equal(await skuRows.count(),20);
 const firstSku=skuRows.first();
 assert.match(await firstSku.locator('td').nth(2).innerText(),/库存[：:]?\s*0/);
 assert.match(await firstSku.locator('td').nth(4).innerText(),/^฿/);
 assert.equal(await firstSku.getByRole('button',{name:'恢复默认'}).isDisabled(),true);
 await page.setViewportSize({width:2560,height:1305});
 await firstSku.locator('[data-flash-sku-unit]').click();
 assert.equal(await firstSku.locator('[data-flash-sku-price]').evaluate(node=>document.activeElement===node),true,'the visible discount suffix focuses its input');
 await firstSku.locator('.flash-sku-limit-control .number-unit').click();
 assert.equal(await firstSku.locator('[data-flash-sku-limit]').evaluate(node=>document.activeElement===node),true,'the visible purchase-limit suffix focuses its input');
 assert.equal(await firstSku.getByRole('button',{name:'恢复默认'}).isDisabled(),true,'moving focus does not create an override');
 await modal.locator('[data-batch-limit-unit]').click();
 assert.equal(await modal.locator('[data-batch-limit]').evaluate(node=>document.activeElement===node),true);
 assert.equal(await firstSku.getByRole('button',{name:'恢复默认'}).isDisabled(),true);
 const modeMenu=modal.getByRole('listbox',{name:'价格模式选项'});
 const rowMode=firstSku.getByRole('combobox');
 const batchMode=modal.getByRole('combobox',{name:'批量价格模式',exact:true});
 await rowMode.click();
 await modeMenu.waitFor();
 await page.screenshot({path:path.join(reports,'0.2.48-sku-price-mode-wide.png')});
 await modeMenu.getByRole('option',{name:'折扣 % OFF',exact:true}).click();
 assert.equal(await firstSku.getByRole('button',{name:'恢复默认'}).isDisabled(),true);
 await rowMode.click();
 await modeMenu.getByRole('option',{name:'指定秒杀价',exact:true}).click();
 assert.equal(await rowMode.getAttribute('value'),'fixed_price');
 await firstSku.getByRole('button',{name:'恢复默认'}).click();
 await capture('batch-sku-all',[[2560,1305]]);
 await page.setViewportSize({width:390,height:844});
 await batchMode.click();
 await modeMenu.getByRole('option',{name:'立减金额',exact:true}).click();
 assert.equal(await batchMode.getAttribute('value'),'price_cut');
 await batchMode.press('ArrowDown');
 await page.keyboard.press('Escape');
 await modeMenu.waitFor({state:'hidden'});
 assert.equal(await modal.evaluate(node=>node.open),true,'Escape dismisses only the mode menu');
 assert.equal(await batchMode.evaluate(node=>document.activeElement===node),true);
 await batchMode.press('ArrowDown');
 await page.keyboard.press('Home');
 await page.keyboard.press('Enter');
 assert.equal(await batchMode.getAttribute('value'),'discount');
 const pinned=await skuTable.evaluate(node=>{
  const action=node.querySelector('thead th:last-child');
  const start=action.getBoundingClientRect().right;
  node.scrollLeft=node.scrollWidth;
  const result={stable:Math.abs(action.getBoundingClientRect().right-start)<2,scrolled:node.scrollLeft>0};
  node.scrollLeft=0;
  return result;
 });
 assert.deepEqual(pinned,{stable:true,scrolled:true});
 await page.setViewportSize({width:1440,height:900});
 await skuPage(375).click();
 await modal.locator('[aria-current=page]').filter({hasText:'375'}).waitFor();
 assert.equal(await skuRows.count(),20);
 await modal.getByRole('button',{name:'下一页',exact:true}).waitFor();
 assert.equal(await modal.getByRole('button',{name:'下一页',exact:true}).isDisabled(),true);
 const lastSkuId=String(1737520807746129001n+BigInt(971*25+6));
 assert.equal(await skuRows.last().getAttribute('data-flash-sku'),lastSkuId);
 const skuToCheck=skuRows.nth(10).getByRole('checkbox');
 await skuToCheck.scrollIntoViewIfNeeded();
 const beforeSelection=await skuTable.evaluate(node=>node.scrollTop);
 assert.ok(beforeSelection>0);
 await skuToCheck.check();
 assert.ok(Math.abs(await skuTable.evaluate(node=>node.scrollTop)-beforeSelection)<2);
 await modal.getByText('已选 1',{exact:true}).waitFor();
 assert.equal(await modal.getByRole('button',{name:'应用',exact:true}).isDisabled(),true);
 await modal.locator('[data-batch-limit]').fill('7');
 await modal.getByRole('button',{name:'应用',exact:true}).click();
 assert.equal(await skuRows.nth(10).locator('[data-flash-sku-limit]').inputValue(),'7');
 assert.equal(await skuRows.nth(9).locator('[data-flash-sku-limit]').inputValue(),'');
 const batchLimit=modal.locator('[data-batch-limit]');
 await batchLimit.fill('0');
 await batchLimit.press('Tab');
 assert.equal(await batchLimit.inputValue(),'不限购');
 assert.equal(await modal.locator('[data-batch-limit-unit]').isHidden(),true);
 await modal.getByRole('button',{name:'应用',exact:true}).click();
 assert.equal(await skuRows.nth(10).locator('[data-flash-sku-limit]').inputValue(),'');
 assert.equal(await skuRows.nth(10).getByRole('button',{name:'恢复默认'}).isEnabled(),true);
 await modal.locator('[data-action=reset-flash-sku-batch]').click();
 assert.equal(await skuRows.nth(10).locator('[data-flash-sku-limit]').inputValue(),'');
 await modal.locator('[data-sku-all]').check();
 await modal.getByText('已选 7500',{exact:true}).waitFor();
 await modal.locator('[data-sku-all]').uncheck();
 await skuPage(1).click();
 await modal.getByText('已选 0',{exact:true}).waitFor();
 assert.equal(await skuRows.first().getAttribute('data-flash-sku'),'1737520807746129001');
 await modal.getByRole('button',{name:'完成设置',exact:true}).click();
 await page.locator('[data-flash-select]').first().check();await page.locator('[data-action=open-flash-sku-batch]').click();
 await modal.getByText('共 25 条',{exact:true}).waitFor();await capture('batch-sku');await modal.getByRole('button',{name:'完成设置',exact:true}).click();
 report.checks.push('unselected product scope opens 7,500 SKUs with none selected; direct last page, selection scroll, per-SKU limits, reset and cross-page selection match source');
 await page.locator('#flash-activity [type=submit]').click();await modal.locator('#flash-title-prefix').waitFor();assert.equal(await modal.locator('[data-action=confirm-flash]').count(),1);await capture('create-flash');await modal.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.evaluate(()=>promotionFixture.calls.some(call=>call.kind==='mock-create')),false);report.checks.push('single/batch SKU original selections and 20-page size; flash confirmation cancels with zero create calls');
 await page.goto(origin+'/app.html?view=discounts');await page.getByText('已读取 972/972 件候选商品',{exact:true}).waitFor({state:'attached'});for(const [name,offset] of [['start',3600000],['end',7200000]])await page.locator('#flash-activity [name='+name+']').fill(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(Date.now()+offset)).replace(' ','T'));await page.locator('[data-flash-select]').first().check();await page.locator('#flash-activity [type=submit]').click();await modal.locator('#flash-title-prefix').waitFor();await capture('create-discount');await modal.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.evaluate(()=>promotionFixture.calls.some(call=>call.kind==='mock-create')),false);report.checks.push('independent discount confirmation keeps original period/value summary and cancel sends nothing');
 await page.goto(origin+'/app.html?view=flashsales&noSku=1');
 await page.getByText('已读取 1/1 件候选商品',{exact:true}).waitFor({state:'attached'});
 await page.locator('[data-action=open-flash-sku-batch]').click();
 await modal.getByText('该范围暂无可设置的 SKU',{exact:true}).waitFor();
 assert.equal(await modal.locator('table').count(),0);
 await modal.getByRole('button',{name:'完成设置',exact:true}).click();
 report.checks.push('a nonempty product scope with no valid SKU opens the original empty state');
 await page.goto(origin+'/app.html?view=opportunities');await page.getByText('gantz figure',{exact:true}).waitFor();await page.locator('[data-action=opportunity-match]').first().click();await modal.getByText('同类目有库存商品 524 件',{exact:true}).waitFor();assert.equal(await modal.locator('tbody tr').count(),20);await capture('in-store-match');await modal.getByRole('button',{name:'下一页',exact:true}).click();assert.equal(await modal.locator('tbody tr').count(),20);await modal.locator('[data-action=close-modal]').click();report.checks.push('actual matching read fixture keeps 524 candidates and original 20-row pagination/table scroll');
 await page.goto(origin+'/app.html');await page.locator('[data-action=write-product][data-kind=deactivate]').first().click();await modal.locator('[data-action=confirm-product-write]').click();await modal.getByRole('heading',{name:'商品操作未完成',exact:true}).waitFor();assert.equal(await modal.locator('[role=alert]').textContent(),longUnsentError);await capture('long-operation-error');await modal.getByRole('button',{name:'关闭',exact:true}).click();assert.equal(await page.evaluate(()=>self.mockRejectedOperations),1);assert.equal(await page.locator('[data-select="1737520807745127561"]').count(),1);report.checks.push('unsent operation failure keeps its full long service error in the real modal at six sizes, with no request or product removal');
 assert.deepEqual(report.errors,[]);assert.equal(report.realNetworkRequests,0);report.passed=true;await fs.writeFile(path.join(reports,'app-dialog-gallery-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,checks:report.checks.length,screenshots:report.screenshots.length}));
}catch(error){report.failure={message:error.message,stack:error.stack,page:await page?.locator('body').innerText()};await fs.writeFile(path.join(reports,'app-dialog-gallery-check.json'),JSON.stringify(report,null,2));throw error;}finally{await browser.close();}
