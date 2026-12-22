import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),reports=path.join(root,'reports');
fs.mkdirSync(reports,{recursive:true});
const origin='https://seller-th.tiktok.com',pageUrl=origin+'/compass/marketing/product-rankings?shop_region=TH';
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const page=await browser.newPage({viewport:{width:1280,height:860}}),errors=[],unexpected=[],checks=[];
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin&&url.pathname.startsWith('/src/')){const file=path.join(root,url.pathname.slice(1));if(file.startsWith(path.join(root,'src')+path.sep)&&fs.existsSync(file))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')});}
  if(url.origin===origin&&url.pathname==='/compass/marketing/product-rankings')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>body{font:14px system-ui;background:#f5f7fa;color:#142236;padding:20px}main{padding:20px;background:white;border:1px solid #dce3ed;border-radius:12px}button,input{font:inherit;border:1px solid #dce3ed;border-radius:6px;padding:7px 10px;background:white;color:inherit}button{cursor:pointer}button:disabled{opacity:.5}button:hover{border-color:#1954c9}h2{margin:0 0 20px}</style><main><h2>热卖榜工具</h2><div id="host"></div></main></html>'});
  if(url.origin===origin&&url.pathname.startsWith('/api/v1/pop/product_growth/top_selling/product/'))return route.fulfill({json:{code:0,data:{rows:[],pagination:{has_more:false,total_count:0}}}});
  if(url.origin===origin&&url.pathname==='/img.png')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j63sAAAAASUVORK5CYII=','base64')});
  unexpected.push(route.request().url());await route.abort();
});
try{
  await page.goto(pageUrl);await page.addScriptTag({path:path.join(root,'src/request-observer.js')});
  await page.evaluate(async()=>{
    const module=await import('/src/product-ranking-tools.js');
    const context={sellerId:'7496314056348436617',region:'TH',origin:location.origin};
    window.fixture={module,context,prefs:{},collectCalls:[],fetchCalls:[],downloads:[],pending:null,collectMode:'success',hold:false,saveError:false,rowCount:25};
    const f=window.fixture;
    f.bridge={
      async getState(){const capture=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__.rankings;return {context,capture:capture?{...capture,kind:'overall',timeRange:'2026-11-01 ~ 2026-11-25'}:null,...f.prefs,pending:f.pending};},
      async savePreferences(value){if(f.saveError)throw new Error('fixture storage failure');Object.assign(f.prefs,value);},
      async fetch(options){f.fetchCalls.push(options);return {context,kind:'overall',kindLabel:'总榜',timeRange:'2026-11-01 ~ 2026-11-25',items:Array.from({length:f.rowCount},(_,i)=>module.normalizeRankingRow({product_meta:{product_id:String(1737520807745000000n+BigInt(i)),product_name:'模拟榜单商品 '+(i+1),product_image:{url_list:[location.origin+'/img.png']}},product_rank:{rank_number:i+1}},i+1,'TH'))};},
      async collect(options){f.collectCalls.push(options);if(f.hold)await new Promise(resolve=>f.release=resolve);if(f.collectMode==='unknown'){f.pending={runId:options.runId,kind:'ranking',operation:'fixture'};return {status:'unknown',stop:true,message:'模拟连接中断，结果待确认',pending:f.pending};}if(f.collectMode==='login')return {status:'failed',code:'miaoshou-login',message:'未登录'};return {status:'synced'};},
      async ackPending(options){f.ack=options;if(options.pendingToken!==JSON.stringify(f.pending))throw new Error('活动核对记录已更新');f.pending=null;},
      async download(blob,filename){f.downloads.push({filename,size:blob.size,signature:[...new Uint8Array(await blob.slice(0,4).arrayBuffer())]});}
    };
    f.mount=()=>{f.ui?.destroy();f.ui=module.mountProductRankingTools(document.querySelector('#host'),{bridge:f.bridge,onBusy:value=>f.busy=value});};f.mount();
  });
  await page.getByText('等待识别榜单：切换一次榜单或翻页即可').waitFor();
  assert.equal(await page.locator('[data-ranking-action=export]').isDisabled(),true);checks.push('无真实捕获时等待并禁用动作');
  await page.evaluate(()=>fetch(location.origin+'/api/v1/pop/product_growth/top_selling/product/overall?oec_seller_id=7496314056348436617',{method:'POST',headers:{'x-tt-oec-region':'TH'},body:JSON.stringify({opaque:{category:'native'},pagination:{page_no:1,page_size:20}})}));
  await page.waitForFunction(()=>!document.querySelector('[data-ranking-action=export]').disabled);
  assert.equal(await page.locator('[data-ranking-start]').inputValue(),'1');assert.equal(await page.locator('[data-ranking-end]').inputValue(),'50');
  await page.locator('[data-ranking-action=collect]').click();await page.getByRole('dialog',{name:'选择采集方式'}).waitFor();
  assert.equal(await page.locator('[data-ranking-count]').inputValue(),'3');assert.equal(await page.locator('[data-ranking-speed="2"]').getAttribute('aria-pressed'),'true');
  assert.match(await page.getByRole('dialog').innerText(),/商品主图.*第三方 www\.temaishuju\.com.*1688 同款.*妙手采集箱/);
  await page.getByRole('button',{name:'确认上传并采集'}).waitFor();
  assert.equal(await page.evaluate(()=>fixture.fetchCalls.length),0);
  await page.locator('[data-ranking-action=cancel]').click();assert.equal(await page.evaluate(()=>fixture.collectCalls.length),0);checks.push('原默认名次/模式/同款数/速度，取消无采集');
  await page.locator('[data-ranking-end]').fill('25');
  const exportBox=await page.locator('[data-ranking-action=export]').boundingBox();await page.mouse.click(exportBox.x+exportBox.width/2,exportBox.y+exportBox.height/2);
  await page.waitForFunction(()=>fixture.downloads.length===1,{},{timeout:1000});
  const download=await page.evaluate(()=>fixture.downloads[0]);assert.ok(download.filename.endsWith('第1-25名.xlsx'));assert.deepEqual(download.signature,[80,75,3,4]);checks.push('原Excel文件名与真实OOXML ZIP下载；编辑名次后首次真实指针点击即导出最新范围');
  await page.evaluate(()=>{const start=document.querySelector('[data-ranking-start]'),end=document.querySelector('[data-ranking-end]');start.value='250';end.value='-2';start.dispatchEvent(new Event('change',{bubbles:true}));});
  assert.equal(await page.locator('[data-ranking-start]').inputValue(),'1');assert.equal(await page.locator('[data-ranking-end]').inputValue(),'200');
  await page.locator('[data-ranking-action=collect]').click();await page.locator('[data-ranking-mode=miaoshou_link]').click();
  assert.doesNotMatch(await page.getByRole('dialog').innerText(),/temaishuju|上传/);
  assert.equal(await page.locator('[data-ranking-action=start]').innerText(),'开始采集');
  await page.evaluate(()=>fixture.hold=true);await page.locator('[data-ranking-action=start]').click();await page.waitForFunction(()=>fixture.collectCalls.length===1);
  await page.locator('[data-ranking-action=stop]').click();await page.evaluate(()=>{fixture.hold=false;fixture.release();});await page.waitForFunction(()=>!fixture.busy);
  assert.equal(await page.evaluate(()=>fixture.collectCalls.length),1);assert.equal(await page.evaluate(()=>fixture.collectCalls[0].urls.length),10);assert.match(await page.locator('#host').innerText(),/已停止 15/);checks.push('链接原10个分组，停止后在途完成不发后组');
  await page.screenshot({path:path.join(reports,'product-ranking-tools-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'预览商品图片'}).first().click();
  await page.getByRole('dialog',{name:'商品图片'}).locator('img').waitFor();
  await page.getByRole('button',{name:'关闭图片预览'}).click();
  assert.equal(page.context().pages().length,1);
  await page.locator('[data-ranking-action=close-progress]').click();await page.evaluate(()=>{fixture.collectMode='unknown';fixture.collectCalls=[];});
  await page.locator('[data-ranking-action=collect]').click();await page.locator('[data-ranking-action=start]').click();await page.waitForFunction(()=>!!fixture.pending&&!fixture.busy);
  await page.evaluate(()=>fixture.mount());await page.locator('[data-ranking-action=ack]').waitFor();assert.equal(await page.locator('[data-ranking-action=export]').isDisabled(),true);
  const token=await page.evaluate(()=>JSON.stringify(fixture.pending));await page.locator('[data-ranking-action=ack]').click();await page.waitForFunction(()=>fixture.pending===null);assert.equal(await page.evaluate(()=>fixture.ack.pendingToken),token);checks.push('未知mock持久记录重挂载阻断及实际marker ACK token');
  await page.locator('[data-ranking-action=close-progress]').click();await page.evaluate(()=>{fixture.collectMode='login';fixture.rowCount=1;});
  await page.locator('[data-ranking-action=collect]').click();await page.locator('[data-ranking-action=start]').click();await page.getByRole('dialog',{name:'请先登录妙手ERP'}).waitFor();assert.match(await page.getByRole('dialog').innerText(),/采集需要在当前浏览器登录妙手ERP/);await page.locator('[data-ranking-action=cancel]').click();checks.push('原妙手未登录停止与去登录提示');
  await page.locator('[data-ranking-action=close-progress]').click();await page.setViewportSize({width:390,height:844});await page.locator('[data-ranking-action=collect]').click();await page.locator('[data-ranking-mode=image_1688]').click();
  await page.screenshot({path:path.join(reports,'product-ranking-tools-mobile.png'),fullPage:true});
  const bounds=await page.getByRole('dialog').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391);checks.push('390px原采集表单完整显示');await page.locator('[data-ranking-action=cancel]').click();
  await page.evaluate(()=>{fixture.collectMode='success';fixture.collectCalls=[];fixture.mount();});
  await page.locator('[data-ranking-action=collect]').click();
  await page.getByText(/商品主图.*www\.temaishuju\.com/).waitFor();
  assert.equal(await page.evaluate(()=>fixture.collectCalls.length),0);
  await page.getByRole('button',{name:'确认上传并采集'}).click();
  await page.waitForFunction(()=>!fixture.busy&&fixture.collectCalls.length===1);
  assert.equal(await page.evaluate(()=>fixture.collectCalls[0].uploadConfirmed),true);
  assert.equal(await page.evaluate(()=>Object.hasOwn(fixture.prefs,'uploadConfirmed')),false);
  checks.push('图搜偏好恢复后重新提示上传去向，仅本批确认有效，直链不提示');
  await page.locator('[data-ranking-action=close-progress]').click();
  await page.evaluate(()=>fixture.saveError=true);await page.locator('[data-ranking-start]').fill('2');await page.locator('[data-ranking-start]').press('Enter');await page.getByText('设置保存失败：fixture storage failure').waitFor();checks.push('本地设置保存失败可见且无未捕获异常');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  fs.writeFileSync(path.join(reports,'product-ranking-tools-check.json'),JSON.stringify({passed:true,checks,unexpectedRequests:unexpected,pageErrors:errors,screenshots:['product-ranking-tools-desktop.png','product-ranking-tools-mobile.png'],scope:'真实observer+renderer模块的离线浏览器模拟；bridge fixture，非真实店铺、非ERP验收'},null,2));
  console.log(JSON.stringify({passed:true,checks:checks.length,networkRequestsOutsideFixture:unexpected.length,report:'reports/product-ranking-tools-check.json'}));
}finally{await browser.close();}
