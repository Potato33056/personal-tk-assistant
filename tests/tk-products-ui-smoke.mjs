// TK 商品管理主列表，仅读取测试数据，下载和确认操作不出浏览器。
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4596',images='https://images.example.invalid';
const dist=path.resolve(process.argv.includes('--source')?'src':'dist'),reports=path.resolve('reports');
const files=new Set(await fs.readdir(dist));
const source=process.argv.includes('--source');
const titles=['Funda de silicona para teléfono con protección de cámara','Carcasa translúcida con bordes suaves y acabado mate',
  'Protector de celular con diseño minimalista y anillo magnético','Funda de TPU resistente a caídas para smartphone'];
const products=Array.from({length:64},(_,i)=>({
  id:String(9007199254740993011n+BigInt(i)),title:titles[i%titles.length],image:images+'/'+i+'.svg',
  price:'MX$'+(89+13*i%70)+'.90',stock:i===0?null:i===3?0:125+i*77%212,categoryName:'手机壳',
  display_promotion:i===0?'关联促销  试销活动':'',
  promotionPrice:i%3===1?'MX$78.90':'',create_time:1782000000-i*17000,update_time:1791000000-i*12000,
}));
const platform=`export const isExtension=false;
const products=${JSON.stringify(products)};
const shop={sellerId:'fixture',region:'MX',origin:'https://seller-mx.tiktok.com'};
export const context=async()=>({connected:true,canReadProducts:true,epoch:1,url:shop.origin+'/homepage'});
export const loadSaved=async()=>({preferences:{pageSize:50}});
export const saveLocal=async()=>{},readLocal=async()=>({}),providerScope=()=>'';
self.downloads=[];export const download=(csv,name)=>self.downloads.push({csv,name});
const metrics=()=>({stats:products.map(({id},i)=>[id,{
  impression_cnt:i%6?1732+i*551:0,product_card_ctr:i%6?(i*3+7)/1000:0,
  pv:i%6?328+i*9:0,unit_sold_cnt:i%6?i+3:0,
}]),warnings:[]});
export const readProductMetrics=async()=>metrics();
export async function readProducts({scopeOnly,metricsOnly,countOnly,page=1,pageSize=50}={}){
  if(scopeOnly)return {context:shop};
  if(metricsOnly)return metrics();
  return {products:countOnly?[]:products.slice((page-1)*pageSize,page*pageSize),page,pageSize,
    total:products.length,context:shop,metricsToken:'fixture',warnings:[]};
}`;
// Only the isolated source fixture supplies single-check receipts. The
// seller data and the installed extension have no such authority.
const checkFixture=`
import {infringementKey} from './operations-infringement-result.js';
const receipts={...shop,account:'sample',cache:new Map(),current:new Map()};
export const infringementSnapshot=()=>receipts;
const setCheck=(index,percent,extra={},cached=false)=>{
  const {id,title,image}=products[index];
  const input={title,imageUrl:image,country:shop.region};
  receipts[cached?'cache':'current'].set(id,{
    key:infringementKey(input,receipts.account),version:'2026-10-09-v2',
    checkedAt:Date.now()-(cached?86400000:0),
    info:{titleInfringement:false,imageInfringement:percent>0,infringementProbability:percent,
      infringementProbabilityText:percent+'%',imageReason:'模拟 <img src=x> 原因',...extra}
  });
};
if(new URLSearchParams(location.search).has('receipts')){
  products[12].image='';
  setCheck(0,80);setCheck(1,0,{imageChecked:false});setCheck(2,50,{},true);
  setCheck(3,90,{titleInfringement:true,titleReason:'标题含判罚库品牌词 X'});
  setCheck(4,40,{imageInfringement:false,titleInfringement:true,titleReason:'模拟标题'});
  setCheck(5,97);products[5].title='标题已变化';
  setCheck(60,79);setCheck(61,80,{},true);
  self.switchAccount=()=>receipts.account='other';
}
const recovery=new URLSearchParams(location.search).get('recovery');
if(recovery){
  receipts.pending=new Map();
  self.reads=[];
  for(const [i,p] of products.slice(0,6).entries()){
    const key=infringementKey({title:p.title,imageUrl:p.image,country:shop.region},receipts.account);
    receipts.pending.set(p.id,{key,requestId:'mock_read_'+i,userScope:receipts.account,createdAt:Date.now()-1800000});
  }
  receipts.queryReceipt=async({requestId,queryOnly,signal})=>{
    self.reads.push(queryOnly?requestId:'unexpected write');
    if(recovery==='stop')await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    const id=Number(requestId.slice(-1));
    if(id===2)return {status:400,body:{requestId,status:'FAILED',code:'data_inspection_failed'}};
    if(id===3)return {status:202,body:{requestId,status:'PROCESSING'}};
    if(id===4)return {status:404,body:{requestId,code:'REQUEST_NOT_FOUND'}};
    if(id===5)throw new Error('模拟断线');
    return {status:200,body:{requestId,status:'SUCCESS',result:{title_infringement:false,image_infringement:!id,
      infringement_probability:id?0:82,infringement_probability_text:id?'0%':'82%',image_reason:'模拟回执'}}};
  };
}
`;

function thumbnail(i){
  const color=['#91b4dc','#cb9e9a','#87948a','#a295ce','#c69b78','#497782'][i%6];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
    <rect height="56" width="56" fill="#eaeef3"/>
    <g transform="rotate(${i%2?12:-12} 28 28)">
      <rect x="16" y="6" width="26" height="46" rx="6" fill="#28394e" opacity=".3"/>
      <rect x="15" y="4" width="26" height="46" rx="6" fill="${color}"/>
      <rect x="18" y="7" width="12" height="13" rx="3" fill="#fafafa" opacity=".7"/>
      <circle cx="22" cy="11" r="2.5" fill="#28394e"/><circle cx="26" cy="16" r="2.5" fill="#28394e"/>
      <circle cx="28" cy="31" r="8" fill="none" stroke="#ffffff" stroke-width="1.5" opacity=".7"/>
    </g></svg>`;
}
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const errors=[];
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin===images)return route.fulfill({contentType:'image/svg+xml',body:thumbnail(Number.parseInt(name))});
    if(url.origin!==origin){errors.push(url.href);return route.abort();}
    if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform+(source?checkFixture:'')});
    return files.has(name)?route.fulfill({path:path.join(dist,name)}):route.fulfill({status:404});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror',error=>errors.push(error.message));
  const find=selector=>page.locator(selector),action=name=>find('[data-action="'+name+'"]');
  await page.goto(origin+'/app.html?view=products');
  await find('.product-status-values').filter({hasText:'64/64'}).waitFor();
  await find('.product-status-values').filter({hasText:'83%'}).waitFor();
  const table=find('.product-table'),mounted=find('.product-data-row'),master=find('[data-select-all]');
  const keyword=find('#product-filters input[name=keyword]');
  const basicCount=find('[data-filter-count=basic]'),exposureCount=find('[data-filter-count=exposure]');
  const batchHint=find('.tk-product-select-hint'),writeScope=find('#tk-product-write-scope');
  async function checkRange(pattern){
    if(!source)return;
    const tools=find('.tk-product-pending-tools');
    if(!await tools.evaluate(node=>node.open))await tools.locator('summary').click();
    await action('infringement-info').click();
    const content=find('[data-tk-check-range]');
    assert.match(await content.innerText(),pattern);
    assert.match(await content.innerText(),/没有提交检测.*星轨运营中心.*侵权商品.*已同步的结果/);
    assert.equal(await content.locator('button:enabled').count(),0);
    await action('close-modal').click();
    await tools.locator('summary').click();
  }
  assert.ok(await batchHint.isVisible());
  assert.equal(await table.getAttribute('aria-rowcount'),'51');
  assert.ok(await mounted.count()<50);
  assert.equal(await mounted.first().locator('.row-actions button').count(),6);
  assert.equal(await mounted.first().locator('.stock-value').innerText(),'—');
  assert.equal(await mounted.nth(3).locator('.stock-value').innerText(),'0');
  assert.match(await mounted.first().locator('.product-price').innerText(),/试销活动/);
  assert.equal(await find('.metric-data').count(),4);
  assert.match(await find('[data-product-date]').first().getAttribute('title'),/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}｜/);
  async function checkLayout(width,height,viewportHeight=900){
    await page.setViewportSize({width,height:viewportHeight});
    await page.waitForFunction(h=>document.querySelector('.product-data-row')?.offsetHeight===h,height);
    const geometry=await page.evaluate(()=>{
      const main=document.querySelector('main'),table=document.querySelector('.product-table-wrap');
      const id=table.querySelector('.product-id');
      const receipt=[...table.querySelectorAll('.tk-check-result')].every(node=>node.scrollWidth<=node.clientWidth+1);
      const dates=[...table.querySelectorAll('[data-product-date]')].map(node=>({
        fits:node.scrollWidth<=node.clientWidth+1,
        full:node.textContent.endsWith(node.title)
      }));
      return {receipt,overflow:document.documentElement.scrollWidth-innerWidth,main:main.scrollWidth-main.clientWidth,id:id.scrollWidth-id.clientWidth,
        dates,table:table.scrollWidth-table.clientWidth,heights:[...document.querySelectorAll('.product-data-row')].map(row=>row.offsetHeight)};
    });
    assert.ok(geometry.dates.length&&geometry.dates.every(date=>date.full&&date.fits),'Date label clipped at '+width);
    assert.ok(geometry.receipt,'Receipt label clipped at '+width);
    assert.ok(geometry.overflow<=1&&geometry.main<=1&&geometry.id<=1,JSON.stringify({width,...geometry}));
    assert.ok(geometry.heights.every(h=>h===height),JSON.stringify({width,...geometry}));
    if(width<=600)assert.ok(geometry.table>0);
  }
  async function checkScroll(){
    const wrap=find('.product-table-wrap');
    await wrap.evaluate(node=>node.scrollTo(node.scrollWidth,node.scrollHeight));
    const last=find('[data-select="'+products[49].id+'"]');
    await last.waitFor();
    assert.ok(await wrap.evaluate(node=>{
      const row=node.querySelector('.product-data-row:last-child'),bounds=node.getBoundingClientRect();
      const actions=row.querySelector('.row-actions').getBoundingClientRect();
      return actions.left>=bounds.left&&actions.right<=bounds.right+1&&actions.bottom<=bounds.bottom+1;
    }));
    await last.check();
    assert.ok(await last.isChecked());
    await last.uncheck();
    await wrap.evaluate(node=>node.scrollTo(0,0));
    await find('[data-select="'+products[0].id+'"]').waitFor();
  }
  const appearance=async theme=>{
    if(await find('html').getAttribute('data-xg-theme')!==theme)await find('[data-xg-toggle]').click();
    await find('html[data-xg-theme="'+theme+'"]').waitFor();
  };
  const colors=[];
  for(const theme of ['light','dark']){
    await appearance(theme);
    await checkLayout(1440,80);
    colors.push(await mounted.first().locator('td').first().evaluate(el=>getComputedStyle(el).backgroundColor));
    await page.mouse.move(0,0);
    await find('#toast.visible').waitFor({state:'detached',timeout:8000});
    await page.screenshot({path:path.join(reports,'tk-products-'+theme+'.png'),animations:'disabled'});
  }
  assert.notEqual(colors[0],colors[1]);
  await checkLayout(1366,80,768);
  await checkScroll();
  await find('.tk-product-pending-tools summary').click();
  assert.ok(await find('#infringement-status').isVisible());
  assert.ok(await page.getByRole('button',{name:'AI带货视频'}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'侵权',exact:true}).isDisabled());
  await find('.tk-product-pending-tools summary').click();
  await checkRange(/共 64 件.*未勾选商品.*所有页/s);
  await master.check();
  await page.getByText('已选 50 件',{exact:true}).waitFor();
  assert.ok(await batchHint.isHidden());
  assert.equal(await writeScope.textContent(),'');
  await action('export').click();
  const csv=()=>page.evaluate(()=>self.downloads.at(-1).csv);
  assert.equal((await csv()).split('\r\n').length,51);
  assert.ok((await csv()).includes(products[49].id));
  assert.ok(!(await csv()).includes(products[50].id));
  await find('[data-action=write-selected][data-kind=delete]').click();
  assert.equal(await find('.product-action-list li').count(),50);
  await action('close-modal').click();
  await action('next').click();
  assert.equal(await action('write-selected').count(),0);
  assert.match(await find('.select-count').innerText(),/已选 0 项/);
  await mounted.first().locator('[data-select]').check();
  await action('toggle-filter').click();
  await keyword.fill(products[50].id);
  assert.equal(await basicCount.textContent(),'');
  await appearance('light');
  assert.equal(await keyword.inputValue(),products[50].id);
  assert.ok(await mounted.first().locator('[data-select]').isChecked());
  assert.equal(await keyword.evaluate(el=>el.offsetHeight),36);
  await page.evaluate(()=>document.documentElement.dataset.xgDensity='compact');
  assert.equal(await keyword.evaluate(el=>el.offsetHeight),32);
  await find('#product-filters [type=submit]').click();
  await page.getByText('已选 1 项 · 共 1 条',{exact:true}).waitFor();
  assert.equal(await basicCount.textContent(),'已用 1 项');
  // Filtered-out selections still take part in CSV export. Check both the scope hint and actual IDs.
  const exportScope=find('#tk-product-export-scope'),batch=find('.tk-product-selection');
  const searchById=async id=>{
    await keyword.fill(id);
    await find('#product-filters [type=submit]').click();
    await find('[data-select="'+id+'"]').waitFor();
  };
  const exportIds=async()=>{
    const count=await page.evaluate(()=>self.downloads.length);
    await action('export').click();
    await page.waitForFunction(n=>self.downloads.length===n+1,count);
    return (await csv()).split('\r\n').slice(1).map(line=>line.split(',')[0].replaceAll('"','')).sort();
  };
  assert.doesNotMatch(await exportScope.innerText(),/含筛选隐藏/);
  await searchById(products[51].id);
  assert.ok(!await master.isChecked());
  assert.match(await exportScope.innerText(),/仅导出已选 1 件.*含筛选隐藏的 1 件/s);
  assert.match(await batch.innerText(),/筛选保留勾选，翻页会清空选择/);
  assert.match(await writeScope.innerText(),/全部被筛选隐藏/);
  await checkRange(/共 0 件.*勾选 1 件，筛选后保留 0 件/s);
  assert.deepEqual(await exportIds(),[products[50].id]);
  await master.check();
  assert.match(await exportScope.innerText(),/仅导出已选 2 件.*含筛选隐藏的 1 件/s);
  assert.deepEqual(await exportIds(),[products[50].id,products[51].id]);
  await checkRange(/共 1 件.*勾选 2 件，筛选后保留 1 件/s);
  await action('toggle-filter').click();
  for(const theme of ['dark','light']){
    await appearance(theme);
    assert.ok(await basicCount.isVisible());
    assert.equal(await find('.select-count').innerText(),'筛选结果 1 条 · 已选 2 项（含隐藏 1 项）');
    assert.match(await writeScope.innerText(),/1 件被筛选隐藏，批量下架只处理 1 件.*批量删除前请重置筛选/);
    await page.mouse.move(0,0);
    await find('#toast.visible').waitFor({state:'detached',timeout:8000});
    await page.screenshot({path:path.join(reports,'tk-products-selection-'+theme+'.png'),animations:'disabled'});
  }
  await find('[data-action=write-selected][data-kind=deactivate]').click();
  assert.equal(await find('.product-action-list li').count(),1);
  assert.ok((await find('.product-action-list li').innerText()).includes(products[51].id));
  await action('close-modal').click();
  await find('[data-action=write-selected][data-kind=delete]').click();
  await page.getByText('部分勾选商品已不在当前筛选结果中，请重新勾选。',{exact:true}).waitFor();
  assert.equal(await find('dialog[open]').count(),0);
  await action('open-traffic-filter').click();
  assert.match(await find('#tk-traffic-scope').innerText(),/全部已读取商品.*缺少曝光数据.*0 次曝光/);
  await action('close-modal').click();
  await action('toggle-filter').click();
  await master.uncheck();
  await searchById(products[50].id);
  assert.ok(await master.isChecked());
  assert.doesNotMatch(await exportScope.innerText(),/含筛选隐藏/);
  assert.equal(await writeScope.textContent(),'');
  await master.uncheck();
  await page.getByText('已选 0 项 · 共 1 条',{exact:true}).waitFor();
  assert.match(await exportScope.innerText(),/未勾选.*全部已读取商品.*64 件/);
  await action('export').click();
  assert.equal((await csv()).split('\r\n').length,65);
  await keyword.fill('fixture-no-match');
  await find('#product-filters [type=submit]').click();
  await page.getByText('没有符合条件的商品，请调整或重置筛选。',{exact:true}).waitFor();
  await action('reset-filter').click();
  await find('.product-status-values').filter({hasText:'64/64'}).waitFor();
  assert.equal(await basicCount.textContent(),'');
  // A manual reload clears the selection by incremental refresh rather than a full render.
  await find('[data-select="'+products[0].id+'"]').check();
  assert.deepEqual(await exportIds(),[products[0].id]);
  await action('load-products').click();
  await find('[data-action=load-products]:enabled').waitFor();
  await page.getByText('已选 0 项 · 共 64 条',{exact:true}).waitFor();
  assert.deepEqual(await exportIds(),products.map(item=>item.id).sort());
  assert.equal(await exportScope.innerText(),'导出全部已读取商品');
  assert.equal(await batch.count(),0);
  assert.equal(await action('write-selected').count(),0);
  assert.ok(await batchHint.isVisible());
  await action('toggle-exposure').click();
  await find('#exposure-filters input[type=number]').first().fill('0');
  assert.equal(await exposureCount.textContent(),'');
  await find('#exposure-filters [type=submit]').click();
  assert.equal(await exposureCount.textContent(),'已用 1 项');
  await action('reset-exposure').click();
  assert.equal(await exposureCount.textContent(),'');
  await action('toggle-exposure').click();
  await checkLayout(1366,80,768);
  await checkScroll();
  await checkLayout(1024,80);
  await checkLayout(768,80);
  await checkLayout(390,168);
  await action('toggle-exposure').click();
  assert.equal(await find('.exposure-row').count(),20);
  await checkLayout(390,168);
  await checkLayout(320,168,640);
  await checkScroll();
  if(source){
    await page.setViewportSize({width:1440,height:900});
    await page.goto(origin+'/app.html?view=products&receipts');
    await page.getByText('已选 0 项 · 共 64 条',{exact:true}).waitFor();
    await find('[data-action=load-products]:enabled').waitFor();
    const detail=action('check-detail'),status=value=>find('[data-action=check-filter][value="'+value+'"]');
    const minimum=find('[data-tk-minimum]');
    assert.equal(await detail.count(),5);
    assert.match(await detail.first().innerText(),/高风险 80%/);
    assert.match(await detail.nth(1).getAttribute('title'),/未发现侵权.*只检测了标题/);
    assert.match(await detail.nth(2).getAttribute('title'),/中风险 50%.*检测时间/s);
    assert.match(await detail.nth(1).innerText(),/标题未发现侵权/);
    assert.match(await detail.nth(3).innerText(),/主图高风险/);
    assert.doesNotMatch(await detail.nth(3).innerText(),/%/);
    await detail.nth(3).click();
    assert.match(await find('dialog[open]').innerText(),/主图侵权.*<img src=x>.*标题需重新检测/s);
    assert.equal(await find('dialog[open] img').count(),0);
    await action('close-modal').click();
    for(const theme of ['light','dark']){
      await appearance(theme);
      for(const [width,height] of [[1440,80],[1024,80],[768,80],[390,168],[320,168]])await checkLayout(width,height);
      await checkLayout(1366,80,768);
      await page.mouse.move(0,0);
      await find('#toast.visible').waitFor({state:'detached',timeout:8000});
      await page.screenshot({path:path.join(reports,'tk-checks-'+theme+'.png'),animations:'disabled'});
    }
    await checkRange(/共 63 件.*缺主图的 1 件.*2 件有历史结果.*本轮已检测 5 件.*本轮未检测的 58 件/s);
    const missing=find('[data-select="'+products[12].id+'"]');
    await missing.check();
    await checkRange(/共 0 件.*没有主图/s);
    await missing.uncheck();
    await action('next').click();
    await find('.tk-product-pending-tools summary').click();
    await minimum.selectOption('80');
    assert.equal(await mounted.count(),3);
    assert.equal(await mounted.first().locator('[data-select]').getAttribute('data-select'),products[0].id);
    assert.equal(await mounted.last().locator('[data-select]').getAttribute('data-select'),products[61].id);
    assert.match(await exportScope.innerText(),/将导出全部已读取商品.*64 件/);
    await status('safe').click();
    assert.equal(await mounted.count(),1);
    assert.match(await mounted.first().innerText(),/未发现侵权/);
    await checkRange(/本轮商品已全部检测/);
    await find('.tk-product-pending-tools summary').click();
    await status('infringed').click();
    assert.equal(await mounted.count(),3);
    await minimum.selectOption('50');
    assert.equal(await mounted.count(),5);
    await minimum.selectOption('0');
    assert.equal(await mounted.count(),6);
    await page.evaluate(()=>document.documentElement.dataset.xgDensity='compact');
    await checkLayout(1366,80,768);
    await checkLayout(390,168);
    await checkLayout(320,168,640);
    await page.setViewportSize({width:1366,height:768});
    await status('all').click();
    assert.equal(await table.getAttribute('aria-rowcount'),'51');
    await status('infringed').click();
    await page.evaluate(()=>self.switchAccount());
    await detail.first().click();
    assert.equal(await find('dialog[open]').count(),0);
    assert.equal(await mounted.count(),0);
    await status('all').click();
    assert.equal(await detail.count(),0);
    assert.ok(await status('infringed').isDisabled());
    console.log('单次检测跨页、有效回执、时间、缺图、隐藏选中、比例边界、换账号、图文与旧回执隔离通过。');
    const progress=find('dialog[open] [data-tk-check-progress]');
    const openReads=async mode=>{
      await page.goto(origin+'/app.html?view=products&recovery='+mode);
      await find('[data-action=load-products]:enabled').waitFor();
      await page.getByText('已选 0 项 · 共 64 条',{exact:true}).waitFor();
      assert.deepEqual(await page.evaluate(()=>self.reads),[]);
      await find('.tk-product-pending-tools summary').click();
      await action('infringement-info').click();
    };
    await openReads('normal');
    await progress.getByText('检测结果待确认').waitFor();
    const stats=()=>progress.locator('[role=status] span').allTextContents();
    assert.deepEqual(await stats(),['已核对 6 / 6 件','安全 1','疑似违规 1','失败 1','待确认 3']);
    assert.equal(await progress.locator('button:visible').count(),0);
    assert.equal(await detail.count(),2);
    assert.match(await find('[data-tk-check-range]').innerText(),/本轮已检测 2 件/);
    assert.deepEqual(await page.evaluate(()=>self.reads),Array.from({length:6},(_,i)=>'mock_read_'+i));
    for(const [theme,width] of [['light',1366],['dark',320]]){
      await page.evaluate(value=>document.documentElement.dataset.xgTheme=value,theme);
      await page.setViewportSize({width,height:768});
      assert.ok(await progress.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.screenshot({path:path.join(reports,'tk-check-recovery-'+theme+'.png'),animations:'disabled'});
    }
    await action('close-modal').click();
    await action('infringement-info').click();
    await progress.getByText('检测结果待确认').waitFor();
    assert.deepEqual(await page.evaluate(()=>self.reads.slice(6)),['mock_read_3','mock_read_4','mock_read_5']);
    await action('close-modal').click();
    await page.setViewportSize({width:1366,height:768});
    await openReads('stop');
    await page.waitForFunction(()=>self.reads.length===3);
    await progress.getByRole('button',{name:'停止'}).click();
    await progress.getByText('已停止核对').waitFor();
    assert.deepEqual(await stats(),['已核对 0 / 6 件','安全 0','疑似违规 0','失败 0','待确认 6']);
    assert.equal(await progress.locator('button:visible').count(),0);
    assert.equal(await detail.count(),0);
    assert.equal(await page.evaluate(()=>self.reads.length),3);
    await action('close-modal').click();
    console.log('第 166 项已有任务回读六件，待确认三件。再次核对跳过已终结的三件，中途停止不接收迟到结果。');
  }
  assert.deepEqual(errors,[]);
  console.log('TK 商品管理双主题、筛选草稿与生效条件、隐藏勾选的下架和删除范围、无流量提示、虚拟列表、分页及导出范围通过（隔离模拟）。');
}finally{await browser.close();}
