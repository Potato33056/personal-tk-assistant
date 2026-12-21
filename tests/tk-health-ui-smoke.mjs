// Real merchant panel and health adapter, isolated extension transport and synthetic responses.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {readShopHealth} from '../src/shop-health-adapter.js';

const origin='https://health.invalid',reports=path.resolve('reports');
const root=path.resolve(process.argv.includes('--source')?'src':'dist');
const now=Math.floor(Date.now()/1000)*1000,day=86400000,cutoff=now-30*day;
const sellerId='7496000000000000123',shopName='清迈生活馆 · 模拟店';
const photo=origin+'/cup.svg',buyerPhoto=origin+'/lid.svg';
const records=[
  {record_id:'7512300100000000001',create_time:(now-day)/1000,strategy_information:{enforcement_plan_id:'7600200100000000001'},
    static_expression:{type:'商品信息不一致',reason:'商品详情中的尺寸与规格选项不一致。',SuggestionWithoutSor:'请核对商品尺寸与规格，并更新详情页。',
      enforcement_expression:{enforcement_descriptions:['商品已下架']}},
    state:{appeal_state:{appeal_status:1,can_appeal:true,appeal_deadline:(now+6*day)/1000}}},
  {record_id:'7512300100000000002',create_time:(now-10*day)/1000,strategy_information:{enforcement_plan_id:'7600200100000000002'},
    static_expression:{type:'订单延迟发货',reason:'部分订单未在承诺时间内发出。',enforcement_expression:{enforcement_descriptions:['店铺警告']}},
    state:{appeal_state:{appeal_status:0,can_appeal:false,appeal_deadline:now-3*day}}}
];
const reviews=[
  {main_review_id:'7312200100000000001',order_id:'7510000000000000001',star_level:2,review_time:now-3600000,is_replied:false,can_reply:true,
    review_text:'收到的颜色比图片深，尺寸也偏小。',user_name:'Nina',product_info:{product_name:'轻量帆布托特包',sku_specification:'沙色 / M'}},
  {main_review_id:'7312200100000000002',order_id:'7510000000000000002',star_level:1,review_time:cutoff,
    review_text:'包装破损，杯盖有划痕。',reply_text:'已为您安排更换。',user_name:'Aom',review_image_list:[buyerPhoto,buyerPhoto],
    product_info:{product_name:'随行保温杯',sku_specification:'雾蓝 / 350 ml',img:{url:photo}}}
];
async function fixtureData(){
  const list=[...reviews,{review_id:'neutral',star_level:3,review_time:now},{review_id:'positive',star_level:5,review_time:now},
    {review_id:'expired',star_level:1,review_time:cutoff-1}];
  const stats={negative_review_core_total_cnt:2,negative_review_core_total_rate:.014,
    negative_review_core_service_cnt:1,negative_review_core_service_rate:.007,negative_review_core_product_cnt:1,
    negative_review_core_product_rate:.007,negative_review_core_other_cnt:0,negative_review_core_other_rate:0};
  const payloads={violations:{records,total:records.length},score:{score:188},reviews:{list,total:list.length},stats:{segments:[{timed_stats:[{stats}]}]}};
  const requests=[];
  const data=await readShopHealth({},'https://seller-th.tiktok.com/product/manage',null,async()=>{},async(_,request)=>{
    requests.push(request.kind);
    return {ok:true,status:200,text:JSON.stringify({code:0,data:payloads[request.kind]})};
  },{readIdentity:async(_url,_parse,options)=>({sellerId,region:'TH',local:false,
    ...(options?.includeShopName?{name:shopName,shopStatus:2}:{})}),pace:async()=>{},now:()=>now});
  assert.deepEqual(requests,['violations','score','reviews','stats']);
  assert.deepEqual(data.warnings,[]);
  assert.equal(data.readStatus.reviews.cutoffTime,cutoff);
  assert.deepEqual(data.shop.recent_negative_reviews.map(row=>row.review_id),reviews.map(row=>row.main_review_id));
  assert.deepEqual([data.shop.unreplied_negative_review_count,data.shop.neutral_review_count,data.shop.positive_review_count],[1,1,1]);
  assert.deepEqual([data.shop.shop_name,data.shop.shop_status],[shopName,2]);
  return data;
}

function installFixture(data){
  const state=self.healthFixture={data,reads:[],connectionReads:0,unexpected:[]};
  const values={},listeners=new Set(),messages=[];
  const local={get:async()=>structuredClone(values),set:async patch=>{
    const changes={};
    for(const [key,value] of Object.entries(patch)){
      if(!['xinggui.ui.theme','xinggui.ui.density','preferences','duohongNavCollapsed'].includes(key))state.unexpected.push(key);
      changes[key]={oldValue:values[key],newValue:value};values[key]=value;
    }
    for(const listener of listeners)listener(changes,'local');
  }};
  async function sendMessage({type,options,contextEpoch}){
    if(type==='CONTEXT')return {ok:true,data:{connected:true,platform:'tiktok',canReadProducts:true,epoch:7}};
    if(type==='PANEL_STATE')return {ok:true};
    // A local development build may also mount the sign-in panel above current-shop data.
    if(type==='OPERATIONS_CONNECTION'&&document.querySelector('[data-operations-health]')){
      state.connectionReads++;
      return {ok:true,data:{authenticated:false}};
    }
    if(type==='READ_SHOP_HEALTH'){
      state.reads.push({contextEpoch,expected:options.expected});
      const result=structuredClone(state.data);
      if(state.hold)await new Promise(resolve=>state.release=resolve);
      return {ok:true,data:result};
    }
    state.unexpected.push(type);return {ok:false,error:'Unexpected fixture message'};
  }
  self.chrome={
    runtime:{id:'health-fixture',getURL:file=>location.origin+'/'+file,getManifest:()=>({version:'0.2.118'}),onMessage:{addListener:fn=>messages.push(fn)},sendMessage},
    storage:{local,session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}
  };
  state.invalidate=()=>messages.forEach(fn=>fn({type:'PAGE_CONTEXT_INVALIDATED',epoch:8},{id:chrome.runtime.id}));
}

// Read the actual downloaded, uncompressed StoreZipWriter workbook independently of the exporter.
async function checkDownload(page,button,mode,dates){
  const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
  assert.match(download.suggestedFilename(),/^店铺健康_1店_\d{12}\.xlsx$/);
  const bytes=await fs.readFile(await download.path()),parts={};
  let offset=0;
  while(bytes.readUInt32LE(offset)===0x04034b50){
    assert.equal(bytes.readUInt16LE(offset+8),0);
    const nameEnd=offset+30+bytes.readUInt16LE(offset+26),start=nameEnd+bytes.readUInt16LE(offset+28);
    const end=start+bytes.readUInt32LE(offset+18);
    parts[bytes.toString('utf8',offset+30,nameEnd)]=bytes.toString('utf8',start,end);
    offset=end;
  }
  assert.equal(bytes.readUInt32LE(offset),0x02014b50);
  const workbook=await page.evaluate(files=>{
    function parse(file){
      const doc=new DOMParser().parseFromString(files[file],'application/xml');
      if(doc.querySelector('parsererror,f,c:not([t="inlineStr"])'))throw Error('Invalid XML or non-text cell in '+file);
      return doc;
    }
    const names=[...parse('xl/workbook.xml').querySelectorAll('sheet')].map(node=>node.getAttribute('name'));
    const rows=[1,2].map(index=>[...parse('xl/worksheets/sheet'+index+'.xml').querySelectorAll('row')].map(row=>
      [...row.querySelectorAll('c')].map(cell=>cell.textContent)));
    return {names,rows};
  },parts);
  const prefix=[shopName,'泰国'];
  const summary=[
    ['店铺名称','国家/地区','店铺状态','健康分','违规记录数','跟进中','近30天差评数','差评率','商责差评率','服务问题','商品问题','其他问题','绑定时间','最近违规时间','最近差评时间','最近同步时间'],
    [...prefix,'正常','188','2','-','2','—','1.4%','1','1','0','-',dates.firstViolation,dates.latestReview,dates.now]
  ];
  const violations=[
    ['店铺名称','国家/地区','违规类型','原因','处罚','建议','申诉状态','违规时间','执法ID','记录ID'],
    ...records.map(({record_id,static_expression:info,strategy_information:plan},i)=>[...prefix,info.type,info.reason,
      info.enforcement_expression.enforcement_descriptions[0],info.SuggestionWithoutSor||'-',i?'0':'未申诉',i?dates.secondViolation:dates.firstViolation,plan.enforcement_plan_id,record_id])
  ];
  const negative=[
    ['店铺名称','国家/地区','星级分类','评价内容','是否已回复','回复内容','评价时间','商品名称','商品图片','买家评论图片','SKU','买家','订单ID','评价ID'],
    ...reviews.map(({product_info:product,...row},i)=>[...prefix,i?'1星差评':'2星差评',row.review_text,i?'已回复':'未回复',row.reply_text||'-',
      i?dates.cutoff:dates.latestReview,product.product_name,i?photo:'-',i?buyerPhoto:'-',product.sku_specification,row.user_name,row.order_id,row.main_review_id])
  ];
  const isReview=mode==='reviews';
  assert.deepEqual(workbook,{names:['店铺汇总',isReview?'差评明细':'违规明细'],rows:[summary,isReview?negative:violations]});
}

const data=await fixtureData(),errors=[];
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const viewport={width:1440,height:900};
  const context=await browser.newContext({viewport,locale:'zh-CN',timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(installFixture,data);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET'){errors.push(url.href);return route.abort();}
    if([photo,buyerPhoto].includes(url.href)){
      const shape=url.href===photo?'<rect x="22" y="12" width="28" height="48" rx="6" fill="#7899ab"/><path d="M22 24h28" stroke="white"/>':
        '<circle cx="36" cy="36" r="24" fill="#7899ab"/><path d="M24 34l16 6 3 -12" fill="none" stroke="white"/>';
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">'+shape+'</svg>'});
    }
    if(!/^\/[a-z0-9-]+\.(js|css|html|json)$/.test(url.pathname))return route.fulfill({status:404});
    return route.fulfill({path:path.join(root,url.pathname.slice(1))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>errors.push(err.message));
  const action=key=>page.locator('[data-health-action="'+key+'"]');
  const filter=key=>page.locator('[data-health-filter="'+key+'"]');
  const selected=page.locator('[data-health-select]'),all=page.locator('[data-health-select-all]');
  const details=page.locator('.health-details'),keyword=filter('keyword');
  const reads=()=>page.evaluate(()=>healthFixture.reads);
  async function appearance(theme,density='standard'){
    await page.evaluate(([theme,density])=>chrome.storage.local.set({'xinggui.ui.theme':theme,'xinggui.ui.density':density}),[theme,density]);
    await page.locator('html[data-xg-theme="'+theme+'"][data-xg-density="'+density+'"]').waitFor({state:'attached'});
  }
  async function fits(){
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '.main,.health-workspace,.health-filters,.health-stat-grid,.health-master-detail,.health-shops,.health-details,.health-details article'
    )].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(overflow,[]);
  }
  async function screenshot(mode){
    await page.setViewportSize(viewport);
    await page.mouse.move(2,2);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      document.activeElement?.blur();
      for(let el=document.querySelector('.health-workspace');el;el=el.parentElement)el.scrollTop=0;
    });
    for(const theme of ['light','dark']){
      await appearance(theme);await fits();
      await page.locator('#toast.visible').waitFor({state:'detached',timeout:8000});
      await page.screenshot({path:path.join(reports,'tk-'+mode+'-'+theme+'.png'),animations:'disabled'});
    }
  }
  async function shopVisible(show){
    await selected.waitFor({state:show?'visible':'detached'});
    assert.equal((await details.innerText()).includes(sellerId),show);
    assert.equal(await action('export').isEnabled(),show);
  }
  async function filtersAndLayout(mode){
    const isReview=mode==='reviews',minimum=filter(isReview?'minNegativeReviewCount':'minHealthScore');
    assert.equal(await filter('ignoreStatus').isDisabled(),true);
    await filter('country').selectOption('TH');
    await filter('shopStatus').selectOption('banned');await shopVisible(false);
    await filter('shopStatus').selectOption('normal');await shopVisible(true);
    await minimum.fill(isReview?'3':'188');await shopVisible(false);
    await minimum.fill(isReview?'2':'187');await shopVisible(true);
    if(isReview){
      await filter('replyStatus').selectOption('replied');await shopVisible(false);
      await filter('replyStatus').selectOption('unreplied');await shopVisible(true);
      // Reply filters target the shop. Both reviews must still be visible.
      for(const review of reviews)assert.ok((await details.innerText()).includes(review.review_text));
      await filter('sortBy').selectOption('negative_review_count');
    }
    const sort=await action('sort').innerText();
    await action('sort').click();assert.notEqual(await action('sort').innerText(),sort);
    await keyword.fill('不匹配');await shopVisible(false);
    await keyword.fill('清迈');await shopVisible(true);
    await page.locator('[data-health-shop]').click();
    await all.check();assert.ok(await selected.isChecked());
    await selected.uncheck();assert.equal(await all.isChecked(),false);
    await selected.check();
    await page.locator('[data-xg-toggle=light]').click();
    await page.locator('html[data-xg-theme=light]').waitFor({state:'attached'});
    assert.ok(await selected.isChecked());
    assert.equal(await keyword.inputValue(),'清迈');
    await keyword.focus();await keyword.evaluate(node=>node.setSelectionRange(1,2));
    for(const [theme,density] of [['light','compact'],['dark','compact'],['light','standard']]){
      await appearance(theme,density);
      assert.deepEqual(await keyword.evaluate(node=>[node===document.activeElement,node.selectionStart,node.selectionEnd,node.value]),[true,1,2,'清迈']);
      assert.equal(await minimum.inputValue(),isReview?'2':'187');
      assert.equal(await filter('country').inputValue(),'TH');
      assert.equal(await filter('shopStatus').inputValue(),'normal');
      if(isReview)assert.equal(await filter('replyStatus').inputValue(),'unreplied');
      assert.ok(await selected.isChecked());
      for(const width of [1366,1024,768,390,320]){
        await page.setViewportSize({width,height:768});await fits();
      }
      await page.setViewportSize(viewport);
    }
    assert.equal((await reads()).length,1);
    return page.locator('.health-stat').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.firstElementChild.textContent,node.lastElementChild.textContent])));
  }

  await page.goto(origin+'/app.html?view=violations&panel=health-fixture');
  await action('read').first().waitFor();
  const hasAccountPanel=await page.locator('[data-operations-health]').count()>0;
  assert.deepEqual(await reads(),[]);
  await action('read').first().click();
  await shopVisible(true);
  const dates=await page.evaluate(times=>Object.fromEntries(Object.entries(times).map(([name,value])=>[name,new Date(value).toLocaleString()])),
    {now,cutoff,latestReview:now-3600000,firstViolation:now-day,secondViolation:now-10*day,deadline:now+6*day,past:now-3*day});
  await screenshot('violations');
  const violations=await details.locator('article').allInnerTexts();
  assert.equal(violations.length,records.length);
  for(const [index,row] of records.entries()){
    const info=row.static_expression;
    for(const value of [info.type,info.reason,info.enforcement_expression.enforcement_descriptions[0],row.strategy_information.enforcement_plan_id,
      index?dates.secondViolation:dates.firstViolation])assert.ok(violations[index].includes(value),value);
  }
  const suggestion=details.getByRole('button',{name:'查看官方建议'});
  assert.equal(await suggestion.count(),1);
  assert.equal(await details.locator('article').last().locator('[data-health-suggestion]').count(),0);
  await suggestion.click();
  const advice=page.getByRole('dialog',{name:records[0].static_expression.type});
  assert.ok((await advice.innerText()).includes(records[0].static_expression.SuggestionWithoutSor));
  await advice.getByRole('button',{name:'关闭'}).click();
  await advice.waitFor({state:'detached'});
  assert.equal(await suggestion.evaluate(node=>document.activeElement===node),true);
  assert.equal((await reads()).length,1);
  const violationStats=await filtersAndLayout('violations');
  await checkDownload(page,action('export'),'violations',dates);
  await all.uncheck();
  await page.locator('[data-nav=reviews]').click();
  await filter('replyStatus').waitFor();
  assert.equal(await keyword.inputValue(),'');
  await screenshot('reviews');
  const negative=await details.locator('article').allInnerTexts();
  assert.equal(negative.length,reviews.length);
  for(const [index,row] of reviews.entries()){
    for(const value of [index?'已回复':'未回复',index?dates.cutoff:dates.latestReview,row.user_name,row.review_text,row.order_id,
      row.main_review_id,row.product_info.product_name,row.product_info.sku_specification])assert.ok(negative[index].includes(value),value);
  }
  assert.ok(negative[1].includes(reviews[1].reply_text));
  assert.ok((await details.innerText()).includes('1.4%'));
  assert.match(await page.locator('.health-distribution-items').innerText(),/0\.70%/);
  const thumbnails=details.locator('[data-action=preview-product-image]');
  assert.deepEqual(await thumbnails.evaluateAll(nodes=>nodes.map(node=>node.dataset.image).sort()),[photo,buyerPhoto]);
  await details.locator('[data-image="'+buyerPhoto+'"]').click();
  const preview=page.locator('dialog[open] img');
  await preview.waitFor();assert.equal(await preview.getAttribute('src'),buyerPhoto);
  await page.keyboard.press('Escape');await preview.waitFor({state:'hidden'});
  const reviewStats=await filtersAndLayout('reviews');
  await all.uncheck();
  await checkDownload(page,action('export'),'reviews',dates);
  await selected.check();
  await page.locator('[data-nav=violations]').click();
  assert.equal(await filter('minHealthScore').inputValue(),'187');
  await action('read').last().click();
  await shopVisible(true);
  assert.equal(await selected.isChecked(),false);
  assert.equal(await keyword.inputValue(),'清迈');
  assert.deepEqual((await reads()).map(read=>[read.contextEpoch,read.expected]),[[7,undefined],[7,data.context]]);
  // Invalidate the merchant context while a refresh is in flight, then deliver its old result.
  await page.evaluate(()=>{healthFixture.hold=true;});
  await action('read').first().click();
  await page.waitForFunction(()=>typeof healthFixture.release==='function');
  assert.ok(await action('export').isDisabled());
  await page.evaluate(()=>{healthFixture.invalidate();healthFixture.release();});
  await page.locator('[data-health-action=read]:disabled').first().waitFor();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await selected.count(),0);
  assert.equal(await page.locator('[data-health-action=export]:enabled').count(),0);
  assert.ok(!(await page.locator('.health-workspace').innerText()).includes(sellerId));
  assert.deepEqual(await page.evaluate(()=>healthFixture.unexpected),[]);
  assert.equal(await page.evaluate(()=>healthFixture.connectionReads),hasAccountPanel?4:0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(violationStats,{'健康分':'188','违规记录':'2','有违规店铺':'1','跟进中':'—','关店':'0','已绑定店铺':'—'});
  assert.deepEqual(reviewStats,{'近30天差评':'2','商责差评率':'1.4%','商品问题':'1','有差评店铺':'1','差评率':'—','已绑定店铺':'—'});
  for(const [index,row] of records.entries()){
    for(const value of ['申诉期限',index?dates.past:dates.deadline,row.record_id,index?'申诉状态代码 0':'申诉状态 未申诉'])assert.ok(violations[index].includes(value),value);
    assert.equal(violations[index].includes('不可申诉'),index===1);
    assert.ok(violations[index].includes('可申诉'));
  }
  console.log('TK health OK: isolated current shop, date and reply filters, stale refresh, both XLSX exports, light/dark and compact layouts, 0 external requests.');
}finally{
  await browser.close();
}
