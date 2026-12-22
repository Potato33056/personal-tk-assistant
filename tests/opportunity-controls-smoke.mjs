// Source app controls with local adapter responses; no author, merchant or paid AI calls.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4494',reports=path.resolve('reports');
const root=path.resolve(process.argv.includes('--dist')?'dist':'src'),files=new Set(await fs.readdir(root));
const platform=`export const isExtension=false;
export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
export const loadSaved=async()=>({});export const providerScope=()=>'';
self.opControls={reads:[],saved:{},downloads:[],writes:0,holdList:false,holdCategories:false};
export const readLocal=async()=>self.opControls.saved;export const saveLocal=async data=>Object.assign(self.opControls.saved,data);
export const download=async(...args)=>self.opControls.downloads.push(args);
const scope={sellerId:'1234567890123456789',region:'TH',origin:'https://seller-th.tiktok.com'};
const categories=[{id:'77',path:['77'],level:1,label:'玩具',name:'玩具',parentId:'0'},{id:'78',path:['77','78'],level:2,label:'玩具 / 模型',name:'模型',parentId:'77'}];
const types=[{name:'热搜词',val:111,extraGet:{opportunity_type:2}},{name:'热门商品',val:222}];
export const readOpportunities=async options=>{
 self.opControls.reads.push(structuredClone(options));
 if(options.categories){if(self.opControls.holdCategories)await new Promise(resolve=>self.opControls.releaseCategories=resolve);return {categories,nativeCategories:[]};}
 const type=types.find(type=>type.val===options.opportunityType)||types[0],size=options.pageSize||100,page=options.page||1;
 const total=self.opControls.allowSubmit?1:171;
 const result={opportunities:Array.from({length:Math.min(size,total-(page-1)*size)},(_,index)=>({lead_id:String(7702437620249171764n+BigInt(index+(page-1)*size)),lead_name:'Actual lead '+index,clue_tag_info_list:[],pic_url:[],category_path:'玩具 / 模型',level3_cate_name_key:'magellan_78',search_volume:String(index+1),online_products:String(index+2)})),types,typeConfig:type,opportunityType:type.val,page,pageSize:size,total,hasMore:page*size<total,context:scope,categoryInfos:options.categoryInfos||[]};
 if(self.opControls.holdList)await new Promise(resolve=>self.opControls.releaseList=resolve);
 return result;
};
export const readOpportunityProductCandidates=async options=>{
 if(self.opControls.holdMatch)await new Promise(resolve=>self.opControls.releaseMatch=resolve);
 self.opControls.matchDelivered=true;
 return {matches:options.opportunities.map(lead=>({opportunityId:lead.lead_id,matchByCategory:true,products:Array.from({length:25},(_,index)=>({id:String(9007199254740993001n+BigInt(index)),title:'Actual product '+index,stock:10}))}))};
};
export const readOpportunitySubmissionProducts=async()=>({products:[
 {product_id:'100001',product_name:'Actual product A',total_stock:1,category_id:'78',stats:{impression_cnt:0}},
 {product_id:'100002',product_name:'Actual product B',total_stock:1,category_id:'78',stats:{impression_cnt:1}},
 {product_id:'100003',product_name:'Actual product C',total_stock:2,category_id:'78',stats:{}},
 ...Array.from({length:self.opControls.holdSubmission?4:0},(_,index)=>({product_id:String(100004+index),total_stock:1,category_id:'78'}))
]});
export const saveOpportunitySubmissionRecord=async(_scope,record)=>self.opControls.lastReceipt=record;
export const submitOpportunityRelation=async options=>{
 self.opControls.writes++;
 if(!self.opControls.allowSubmit)throw Error('Unexpected simulated submission');
 self.opControls.sent=options.productItems.map(item=>item.product_id);
 if(self.opControls.holdSubmission)await new Promise(resolve=>self.opControls.releaseSubmission=resolve);
 return {status:'submitted'};
};`;
const report={passed:false,realStore:false,realAI:false,realWrites:false,unexpected:[],errors:[],checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
 const context=await browser.newContext();await context.route('**/*',route=>{const url=new URL(route.request().url()),name=url.pathname.slice(1);if(url.origin!==origin){report.unexpected.push(url.href);return route.abort();}if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});return files.has(name)?route.fulfill({path:path.join(root,name)}):route.fulfill({status:404});});
 const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});await page.goto(origin+'/app.html?view=opportunities');
  await page.locator('[data-lead-id]').first().waitFor().catch(async error=>{
    throw new Error(await page.locator('body').innerText(),{cause:error});
  });
  const nav=page.locator('#workspace-nav');
  if(await nav.getAttribute('popover')!==null)await page.getByRole('button',{name:'主菜单',exact:true}).click();
  const operationsEntry=nav.getByRole('button',{name:'TK运营中心',exact:true});
  assert.equal(await operationsEntry.evaluate(button=>{
    let group=button.previousElementSibling;
    while(group&&!group.matches('.caption'))group=group.previousElementSibling;
    return group?.textContent;
  }),'店铺管理');
  const [operationsTab]=await Promise.all([context.waitForEvent('page'),operationsEntry.click()]);
  operationsTab.on('pageerror',error=>report.errors.push(error.message));
  await operationsTab.waitForURL(origin+'/app.html?view=operations');
  await operationsTab.getByRole('heading',{name:'TK运营中心',exact:true}).waitFor();
  await operationsTab.getByText('请在星轨扩展中登录运营中心。',{exact:true}).waitFor();
  assert.equal(await operationsTab.locator('[data-ops-login]').count(),0);
  await operationsTab.close();
  await page.bringToFront();
  report.checks.push(`TK运营中心 under 店铺管理 is visible at ${width}px and opens the extension guidance in a new tab`);
  const sorter=page.locator('[data-action=sort-opportunities][data-key=search_volume]');
  await sorter.click();assert.equal(await sorter.locator('..').getAttribute('aria-sort'),'ascending');
  await sorter.press('Enter');assert.equal(await sorter.locator('..').getAttribute('aria-sort'),'descending');
  await sorter.press('Enter');assert.equal(await sorter.locator('..').getAttribute('aria-sort'),'none');
  assert.equal(await sorter.evaluate(node=>document.activeElement===node),true);
  const keyword=page.getByRole('textbox',{name:'商机名称',exact:true});
  await keyword.click();await keyword.pressSequentially('requested keyword');
  await page.evaluate(()=>self.opControls.holdList=true);
  await page.locator('#opportunity-search [type=submit]').click();
  await page.waitForFunction(()=>typeof self.opControls.releaseList==='function');
  assert.equal(await keyword.isEnabled(),true);
  await keyword.click();await keyword.press('End');await keyword.pressSequentially(' newer draft');
  await keyword.evaluate(input=>input.setSelectionRange(2,7));
  await page.locator('[data-action=choose-opportunity-categories]').click();await page.locator('[data-opportunity-category="78"]').click();
  await page.getByRole('button',{name:'完成',exact:true}).click();
  await keyword.focus();await keyword.evaluate(input=>input.setSelectionRange(2,7));
  await page.evaluate(()=>{self.opControls.holdList=false;self.opControls.releaseList();});
  await page.locator('#opportunity-search [type=submit]').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('#opportunity-search [type=submit]').disabled);
  assert.equal(await keyword.inputValue(),'requested keyword newer draft');
  assert.deepEqual(await keyword.evaluate(input=>({focus:document.activeElement===input,start:input.selectionStart,end:input.selectionEnd})),{focus:true,start:2,end:7});
  assert.match(await page.locator('[data-action=choose-opportunity-categories]').textContent(),/（1）/);
  await page.locator('#opportunity-search [type=submit]').click();
  await page.waitForFunction(()=>!document.querySelector('#opportunity-search [type=submit]').disabled);
  assert.equal(await page.evaluate(()=>self.opControls.reads.filter(item=>!item.categories).at(-1).keyword),'requested keyword newer draft');
  assert.deepEqual(await page.evaluate(()=>self.opControls.reads.filter(item=>!item.categories).at(-1).categoryInfos),[{cate_id:77,level:1}]);
  const reads=await page.evaluate(()=>self.opControls.reads.length);
  await page.getByRole('button',{name:'清空',exact:true}).click();assert.equal(await keyword.inputValue(),'');assert.equal(await page.evaluate(()=>self.opControls.reads.length),reads);
  await page.getByRole('button',{name:'热门商品',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#opportunity-search [type=submit]').disabled);
  assert.equal(await page.evaluate(()=>self.opControls.reads.filter(item=>!item.categories).at(-1).opportunityType),222);
  await page.locator('[data-opportunity-size]').selectOption('20');await page.waitForFunction(()=>!document.querySelector('[data-opportunity-size]').disabled);
  await page.getByRole('button',{name:'下一页',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-opportunity-size]').disabled);
  assert.equal(await page.evaluate(()=>self.opControls.reads.filter(item=>!item.categories).at(-1).page),2);
  await page.evaluate(()=>self.opControls.holdMatch=true);
  await page.locator('[data-action=opportunity-match]').first().click();
  await page.waitForFunction(()=>typeof self.opControls.releaseMatch==='function');
  const closeMatch=page.locator('[data-opportunity-match-view]').getByRole('button',{name:'关闭',exact:true});
  await closeMatch.hover();await page.mouse.down();
  await closeMatch.evaluate(button=>{self.pressedMatchClose=button;self.opControls.holdMatch=false;self.opControls.releaseMatch();});
  await page.waitForFunction(()=>self.opControls.matchDelivered);
  const retainedMatchClose=await closeMatch.evaluate(button=>button===self.pressedMatchClose);
  await page.mouse.up();
  assert.ok(retainedMatchClose,'arrival of the match list removed a pressed Close button');
  await closeMatch.waitFor({state:'hidden',timeout:2500});
  await page.locator('[data-action=opportunity-match]').first().click();await page.getByText('同类目有库存商品 25 件',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-opportunity-match-view] tbody tr').count(),20);
  await page.locator('[data-opportunity-match-view]').getByRole('button',{name:'下一页',exact:true}).click();assert.equal(await page.locator('[data-opportunity-match-view] tbody tr').count(),5);
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.evaluate(()=>{self.opControls.holdList=true;self.opControls.releaseList=null;});
  await page.locator('#opportunity-search [type=submit]').click();
  await page.waitForFunction(()=>typeof self.opControls.releaseList==='function');
  const categoryButton=page.locator('[data-action=choose-opportunity-categories]');
  await categoryButton.hover();await page.mouse.down();
  await categoryButton.evaluate(button=>{self.pressedCategory=button;self.opControls.holdList=false;self.opControls.releaseList();});
  await page.waitForFunction(()=>!document.querySelector('#opportunity-search [type=submit]').disabled);
  const retainedCategory=await categoryButton.evaluate(button=>button===self.pressedCategory);
  await page.mouse.up();
  assert.ok(retainedCategory,'arrival of the opportunity list removed a pressed category button');
  await page.getByRole('heading',{name:'选择商机类目'}).waitFor({timeout:2500});
  await page.getByRole('button',{name:'完成',exact:true}).click();
  await page.locator('[data-op-skip-repeat]').uncheck();assert.equal(await page.evaluate(()=>self.opControls.saved.xg_skip_submit_repeat),false);
  await page.locator('[data-action=opportunity-help]').click();await page.getByRole('button',{name:'知道了',exact:true}).click();
  assert.equal(await page.locator('[data-op-action=records]').isDisabled(),true);
  await page.evaluate(()=>self.opControls.holdCategories=true);
  await page.locator('[data-op-action=submit]').click();await page.locator('[data-op-action=stop-submit]').waitFor();
  await page.waitForFunction(()=>typeof self.opControls.releaseCategories==='function');
  assert.equal(await keyword.isDisabled(),true);assert.equal(await page.locator('[data-action=choose-opportunity-categories]').isDisabled(),true);
  assert.equal(await page.locator('#opportunity-search [type=submit]').isDisabled(),true);assert.equal(await page.locator('[data-action=switch-opportunity-type]').first().isDisabled(),true);
  assert.equal(await page.locator('[data-op-action=stop-submit]').isEnabled(),true);await page.locator('[data-op-action=stop-submit]').click();
  await page.evaluate(()=>{self.opControls.holdCategories=false;self.opControls.releaseCategories();});
  await page.locator('[data-op-action=submit]').waitFor();assert.equal(await page.evaluate(()=>self.opControls.writes),0);
  await page.locator('[data-op-action=choose-products]').click();
  const picker=page.locator('[data-opportunity-product-picker]');
  await picker.getByRole('button',{name:'加载全店商品',exact:true}).click();
  await picker.getByText('共 3 件，已选 0 件',{exact:true}).waitFor();
  await picker.getByRole('button',{name:'无曝光',exact:true}).click();
  assert.deepEqual(await picker.locator('[data-picker-product]').evaluateAll(nodes=>nodes.map(node=>node.value)),['100001','100003']);
  await picker.getByRole('button',{name:'全选筛选结果',exact:true}).click();
  await picker.getByRole('button',{name:'确定（2 个商品）',exact:true}).click();
  assert.match(await page.locator('[data-op-action=submit]').textContent(),/提报已选商品 \(2\)/);
  await page.evaluate(()=>self.opControls.allowSubmit=true);
  await page.locator('[data-op-action=submit]').click();
  await page.waitForFunction(()=>Array.isArray(self.opControls.sent));
  assert.deepEqual(await page.evaluate(()=>self.opControls.sent),['100001','100003']);
  await page.locator('[data-op-action=submit]').waitFor();
  await page.locator('[data-op-action=clear-products]').click();
  assert.equal(await page.locator('[data-op-action=submit]').textContent(),'一键提报全店商品');
  await page.evaluate(()=>{self.opControls.holdSubmission=true;self.opControls.lastReceipt=null;});
  await page.locator('[data-op-action=submit]').click();
  await page.waitForFunction(()=>typeof self.opControls.releaseSubmission==='function');
  await page.locator('[data-op-action=stop-submit]').click();
  await page.evaluate(()=>{self.opControls.holdSubmission=false;self.opControls.releaseSubmission();});
  await page.locator('[data-op-action=submit]').waitFor();
  assert.deepEqual(await page.evaluate(()=>({writes:self.opControls.writes,receipt:self.opControls.lastReceipt?.product_count})),{writes:2,receipt:5});
  await page.getByText(/提报成功 1 · 失败 0 · 已确认商品 5/).waitFor();
  report.checks.push(width+': first search, in-flight keyword/category/focus retention, clear without read, type/page size/page, match paging, help/skip repeat, submission lock, selected product IDs, confirmed receipt retained after stop');
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.unexpected,[]);report.passed=true;
 console.log(JSON.stringify(report));
}catch(error){report.failure={message:error.message,stack:error.stack};throw error;}
finally{await fs.writeFile(path.join(reports,'opportunity-controls-check.json'),JSON.stringify(report,null,2));await browser.close();}
