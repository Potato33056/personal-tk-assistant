import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const dist=path.resolve('dist'),reports=path.resolve('reports'),origin='http://127.0.0.1:4394',files=new Set(await fs.readdir(dist));
const platform=`export const isExtension=false;export const download=async()=>{};export const loadSaved=async()=>({});export const saveLocal=async()=>{};
export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
const shop={sellerId:'1234567890123456789',region:'TH',origin:'https://seller-th.tiktok.com',timeZone:'Asia/Bangkok'};
const priceRange={lowest_price:'฿372.93',highest_price:'฿549.40',lowest_price_value:'372.93'};
const products=Array.from({length:972},(_,index)=>({id:String(1737520807745127561n+BigInt(index)),name:'ของเล่นเสริมพัฒนาการเด็ก Morandi '+index,stock:89991,priceRange,activities:['[W-TH] 折扣50%'],skus:[{sku_id:String(1737520807746129001n+BigInt(index)),sku_name:'สีแดง',inventory_quantity:1000,sale_price_range:priceRange}]}));
self.promotionFixture={calls:[]};
export const createFlashSaleBatch=async()=>{self.promotionFixture.calls.push({kind:'mock-create'});throw Error('Fixture does not permit creation');};
export const readFlashSaleProducts=async(page,_expected,_epoch,_category,options={})=>({products:options.countOnly?[]:products.slice((page-1)*1000,page*1000),total:products.length,local:true,pending:null,context:shop});
export const readFlashExclusions=async()=>new Map();export const watchFlashExclusions=()=>()=>{};export const refreshFlashExclusions=async()=>{};export const saveFlashSnapshot=async()=>{};
export const readOpportunities=async()=>({categories:[{id:'77',parentId:'0',name:'玩具'},{id:'78',parentId:'77',name:'模型玩具'}]});`;
const report={realNetworkRequests:0,realStore:false,realWrites:false,realAI:false,errors:[],checks:[],layouts:[],screenshots:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'light'});
 await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}const file=url.pathname.slice(1);if(file==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});return files.has(file)?route.fulfill({path:path.join(dist,file)}):route.fulfill({status:404});});
 const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
 const measure=()=>page.locator('#flash-search').evaluate(form=>{const rect=selector=>{const b=form.querySelector(selector).getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height};};return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,formWidth:form.clientWidth,scrollWidth:form.scrollWidth,ids:rect('[name=productIds]'),keyword:rect('[name=keyword]'),category:rect('[data-promotion-category]'),exclusion:form.querySelector('[data-promotion-exclusions]')?rect('[data-promotion-exclusions]'):null,reset:rect('[data-action=reset-flash-filters]'),query:rect('[type=submit]')};});
 for(const kind of ['flashsales','discounts']){
  await page.goto(origin+'/app.html?view='+kind);await page.getByText('已读取 972/972 件候选商品',{exact:true}).waitFor({state:'attached'});
  if(kind==='flashsales')await page.locator('[data-action=flash-more]').click();
  for(const width of [390,320,600]){
   await page.setViewportSize({width,height:844});const layout=await measure();report.layouts.push({kind,...layout});
   assert.equal(layout.documentWidth,width);assert.ok(layout.scrollWidth<=layout.formWidth+1);assert.equal(layout.ids.y,layout.keyword.y);assert.equal(layout.category.y,layout.exclusion.y);assert.equal(layout.reset.y,layout.query.y);assert.ok(layout.reset.width>80&&Math.abs(layout.reset.width-layout.query.width)<1);assert.ok(layout.query.y>=layout.category.bottom&&layout.query.height>=44);
   const file='promotion-narrow-'+kind+'-'+width+'.png';await page.screenshot({path:path.join(reports,file)});report.screenshots.push(file);
  }
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'商品类目',exact:true}).click();const search=page.getByRole('searchbox',{name:'搜索商品类目',exact:true});await search.fill('模型');const box=await search.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390);await search.press('Escape');
  await page.locator('#flash-search [name=keyword]').fill('no-matching-product');await page.locator('#flash-search [type=submit]').click();await page.getByText('没有符合搜索条件的商品',{exact:true}).waitFor();await page.locator('[data-action=reset-flash-filters]').click();await page.locator('[data-flash-select]').first().waitFor();
  await page.locator('[data-view=excluded]').click();const excluded=await measure();assert.equal(excluded.exclusion,null);assert.equal(excluded.reset.y,excluded.query.y);assert.ok(excluded.category.width>excluded.ids.width*1.8);const file='promotion-narrow-'+kind+'-excluded-390.png';await page.screenshot({path:path.join(reports,file)});report.screenshots.push(file);
  assert.equal(await page.evaluate(()=>promotionFixture.calls.some(call=>call.kind==='mock-create')),false);report.checks.push(kind+': original query/reset and category popup work; available/excluded controls fit 320/390/600 without a lone query row');
 }
 assert.deepEqual(report.errors,[]);assert.equal(report.realNetworkRequests,0);report.passed=true;await fs.writeFile(path.join(reports,'promotion-narrow-filters-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,checks:report.checks.length,screenshots:report.screenshots.length}));
}catch(error){report.failure=error.message;await fs.writeFile(path.join(reports,'promotion-narrow-filters-check.json'),JSON.stringify(report,null,2));throw error;}finally{await browser.close();}
