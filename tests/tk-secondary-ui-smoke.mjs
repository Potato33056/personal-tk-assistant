// The app, local collection store, converter and changelog are real. No seller, ERP or external site is contacted.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const source=process.argv.includes('--source'),root=path.resolve(source?'src':'dist');
const origin='https://secondary.invalid',reports=path.resolve('reports'),files=new Set(await fs.readdir(root));
const changelog=path.resolve(source?'.':root,'CHANGELOG.md');
const versions=[...(await fs.readFile(changelog,'utf8')).matchAll(/^## (\d+\.\d+\.\d+)\b/gm)].map(match=>match[1]);
const {version}=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
const scope={sellerId:'7890123456789123456',region:'MX',origin:'https://seller-mx.tiktok.com'};
const inventory='https://aibuy.1688.com/landingpage/home/inventory/products.html?bizType=cbu&customerId=cbu';
const platform=`
export const isExtension=false;
export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:'https://seller-mx.tiktok.com/homepage'});
export const loadSaved=async()=>({});
export const saveLocal=async()=>{};
export const providerScope=()=>'';
export const readLocal=async()=>({});
export const readProducts=async()=>({context:${JSON.stringify(scope)}});
export const readCurrencyRegion=async()=>'MX';
self.exports=[];
export const download=(csv)=>self.exports.push(csv);
`;
const report={source,passed:false,realStore:false,realERP:false,realNetwork:false,unexpected:[],errors:[],layouts:[],checks:[]};
const desktop={width:1440,height:900};
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(reports)});
try{
  const context=await browser.newContext({viewport:desktop,reducedMotion:'reduce'});
  let rates=0;
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.href===inventory)return route.fulfill({contentType:'text/html',body:'<p>Local inventory fixture</p>'});
    if(url.hostname==='cdn.jsdelivr.net'&&name.startsWith('npm/@fawazahmed0/currency-api@')){
      rates++;
      const base=path.basename(name,'.json'),day=name.split('@').at(-1).split('/')[0];
      const mxn=day==='latest'?2.8:2.75+Number(day.slice(-2))%5*.014;
      return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{[base]:{cny:1/mxn,mxn,usd:.14,eur:.13,[base]:1}}});
    }
    if(url.origin!==origin){report.unexpected.push(url.href);return route.abort();}
    if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    if(name==='CHANGELOG.md')return route.fulfill({path:changelog});
    if(name==='case.svg'){
      const tone=['#357ca0','#b07174','#b57d50','#657668','#8b7cb8'][Number(url.searchParams.get('tone'))];
      return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56">
        <rect width="56" height="56" fill="${tone}" opacity=".15"/>
        <g transform="rotate(12 28 28)"><rect x="15" y="4" width="26" height="48" rx="6" fill="${tone}"/>
        <rect x="18" y="7" width="11" height="12" rx="3" fill="#243446"/><circle cx="22" cy="11" r="2" fill="#8998ad"/>
        <circle cx="25" cy="15" r="2" fill="#8998ad"/><circle cx="28" cy="31" r="8" fill="none" stroke="white" opacity=".65" stroke-width="2"/></g></svg>`});
    }
    return files.has(name)?route.fulfill({path:path.join(root,name)}):route.fulfill({status:404});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror',error=>report.errors.push(error.message));
  const open=async view=>{
    await page.setViewportSize(desktop);
    await page.goto(origin+'/app.html?view='+view);
    await page.locator('.main h1').waitFor();
  };
  const preference=async(key,value)=>{
    await page.evaluate(({key,value})=>{
      const name='xinggui.ui.'+key;
      localStorage.setItem(name,value);
      dispatchEvent(new StorageEvent('storage',{storageArea:localStorage,key:name,newValue:value}));
    },{key,value});
    await page.locator(`html[data-xg-${key}="${value}"]`).waitFor();
  };
  async function layouts(name,selector){
    const root=page.locator(selector);
    await root.waitFor();
    for(const theme of ['light','dark'])for(const density of ['standard','compact']){
      await preference('theme',theme);
      await preference('density',density);
      for(const width of [1440,1280,768,390,320]){
        await page.setViewportSize({width,height:900});
        const checks=await root.evaluate(node=>{
          const bounds=node.getBoundingClientRect();
          const controls=[...node.querySelectorAll('button,input:not([type=checkbox]),select,a')].filter(item=>!item.closest('.table-wrap'));
          const bad=controls.filter(item=>{
            const box=item.getBoundingClientRect();
            return box.width&&(box.left<bounds.left-1||box.right>bounds.right+1||(bounds.width<=540&&box.height<43.5));
          });
          return {fits:node.scrollWidth<=node.clientWidth+1&&document.documentElement.scrollWidth===innerWidth,
            bad:bad.map(item=>item.textContent.slice(0,40))};
        });
        report.layouts.push({name,theme,density,width,...checks});
        assert.ok(checks.fits&&!checks.bad.length,JSON.stringify(report.layouts.at(-1)));
        if(width===1440&&density==='standard'){
          await page.evaluate(async()=>{
            await document.fonts.ready;
            document.querySelector('main').scrollTop=0;
            document.querySelector('.nav[aria-current=page]')?.scrollIntoView({block:'nearest'});
            await Promise.all([...document.querySelectorAll('main img')].slice(0,6).map(image=>image.decode()));
          });
          await page.screenshot({path:path.join(reports,'tk-'+name+'-'+theme+'.png')});
        }
      }
    }
  }
  await open('collections');
  await page.locator('[data-collection-action=refresh]:enabled').waitFor();
  await page.evaluate(async scope=>{
    const collection=await import('/collection-workspace.js');
    const names=['透蓝磨砂磁吸手机壳','复古玫瑰波纹防摔保护套','琥珀色轻薄手机壳','松绿硅胶镜头保护套','紫色半透明磁吸手机壳'];
    const rows=Array.from({length:27},(_,i)=>({
      id:'local-'+i,platform:i<24?'1688':'amazon',product_id:String(876543210901n+BigInt(i)),
      product_name:names[i%5],product_images:[location.origin+'/case.svg?tone='+i%5],
      product_link:i===2?'':location.origin+'/product/'+i,collection_time:Date.UTC(2026,11,12,8,42)-i*180000,
      collection_status:i===2?'failed':i===4?'collecting':'success',sync_to_miaoshou:i===1,
      min_price:(i%5+3.5),max_price:(i%5+6.2),sales_count:1280-i*17,shop_name:i%2?'云杉数码':'青禾配件',
      source_opportunity_id:String(7890154763000000012n+BigInt(i))
    }));
    await collection.addCollectionRecords(scope,rows);
    self.calls=[];
    collection.mountCollectionWorkspace(document.querySelector('[data-collection-workspace]'),{
      scope,modal:document.querySelector('#modal'),miaoshou:{
        readPending:async()=>self.pending,
        sync:async data=>{self.calls.push(data.recordIds);return {status:'synced'};}
      }
    });
  },scope);
  const action=key=>page.locator('[data-collection-action="'+key+'"]').first();
  const ids=page.locator('[data-collection-id]');
  await ids.first().waitFor();
  assert.equal(await ids.count(),20);
  await layouts('collection','.collection-workspace');
  assert.deepEqual(await page.evaluate(()=>self.calls),[]);
  await page.locator('[data-collection-all]').check();
  assert.match(await page.locator('[data-collection-count]').innerText(),/已选 20 项 · 可同步 18 项/);
  assert.match(await page.locator('[data-collection-count]').innerText(),/翻页或重新搜索会清空勾选/);
  await preference('theme','light');
  assert.equal(await page.locator('[data-collection-id]:checked').count(),20);
  await action('export').click();
  await page.locator('dialog button[value=selected]').click();
  await page.waitForFunction(()=>self.exports.length===1);
  assert.equal(await page.evaluate(()=>self.exports[0].split('\r\n').length),21);
  await action('delete-selected').click();
  await page.getByRole('button',{name:'取消'}).click();
  await action('next').click();
  await page.locator('[data-collection-id="local-20"]').waitFor();
  assert.equal(await ids.count(),4);
  assert.equal(await page.locator('[data-collection-id]:checked').count(),0);
  assert.match(await page.locator('[data-collection-count]').innerText(),/当前货源共 24 项 · 未勾选时同步所有页的匹配项/);
  assert.equal(await action('sync-all').innerText(),'同步全部到妙手');
  await action('sync-all').click();
  await page.getByRole('button',{name:'保留数据'}).click();
  assert.equal(await page.evaluate(()=>self.calls[0].length),22);
  await page.locator('[data-source=amazon]').click();
  await page.locator('[data-collection-id=local-24]').check();
  await action('sync-all').click();
  await page.getByRole('button',{name:'保留数据'}).click();
  assert.deepEqual(await page.evaluate(()=>self.calls[1]),['local-24']);
  await ids.last().check();
  await page.locator('[data-collection-search] input').fill('不会匹配的货源');
  await page.getByText(/没有匹配的商品，清空搜索词/).waitFor();
  assert.equal(await action('sync-all').isDisabled(),true);
  assert.equal(await page.getByText('暂无亚马逊货源采集数据',{exact:true}).count(),0);
  await page.locator('[data-collection-search] input').fill('云杉');
  await page.getByText('共 1 条',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-collection-id]:checked').count(),0);
  await page.evaluate(()=>self.pending={operationId:'pending'});
  await action('refresh').click();
  await action('ack-sync').waitFor();
  assert.ok(await action('sync-all').isDisabled());
  assert.ok(await action('sync-one').isDisabled());
  await action('clear').click();
  await page.getByText('确定清空亚马逊货源的 3 条采集数据吗？',{exact:true}).waitFor();
  await page.locator('dialog button[value=confirm]').click();
  await page.getByText('暂无亚马逊货源采集数据',{exact:true}).waitFor();
  assert.match(await page.locator('.collection-table .empty-message').innerText(),/可到「商品机会」采集同款/);
  assert.equal(await page.evaluate(()=>self.calls.length),2);
  report.checks.push('page selection, syncable count, selected export, cancel delete, all-page and Amazon selected sync, pending lock');

  await open('exchange');
  const chart=page.getByRole('img',{name:'历史汇率走势'});
  await chart.waitFor();
  const initial=rates;
  await layouts('currency','.currency-workspace');
  assert.equal(rates,initial);
  const from=page.locator('[data-rate-amount=from]'),to=page.locator('[data-rate-amount=to]');
  await from.fill('12.5');
  assert.equal(await to.inputValue(),'35.00');
  await to.fill('28');
  assert.equal(await from.inputValue(),'10.00');
  await preference('theme','light');
  assert.equal(await to.inputValue(),'28');
  await page.locator('[data-rate-swap]').click();
  assert.equal(await page.locator('[data-rate-base]').inputValue(),'MXN');
  await page.locator('[data-rate-days="30"]').click();
  await chart.waitFor();
  assert.equal(await chart.locator('polyline').evaluate(node=>node.points.length),30);
  const latest=await page.locator('.rate-detail').innerText();
  await chart.hover({position:{x:4,y:8}});
  assert.notEqual(await page.locator('.rate-detail').innerText(),latest);
  await page.locator('[data-rate-mode=calculator]').click();
  for(const key of ['清空','2','+','3','='])await page.locator(`[data-rate-key="${key}"]`).click();
  await page.locator('[data-rate-calculation]').first().waitFor();
  await layouts('calculator','.currency-workspace');
  await page.locator('[data-rate-currency=USD] td').nth(1).click();
  assert.equal(await page.locator('[data-rate-calc-base]').inputValue(),'USD');
  await page.locator('[data-rate-clear]').click();
  assert.equal(await page.locator('[data-rate-calculation]').count(),0);
  report.checks.push('conversion in both directions, no fetch on appearance changes, swap, 30-day trend, calculator, row switch and history');

  await open('resources');
  await layouts('resources','.resources-workspace');
  assert.equal(await page.locator('.resources-workspace :is(a,iframe)').count(),0);
  await page.getByText(/星轨尚未接入视频生成/).waitFor();
  const modes=['product-set','a-plus','style-copy','batch-set','six-grid','retouch'];
  assert.deepEqual(await page.locator('[data-action=open-resource-studio]').evaluateAll(nodes=>nodes.map(button=>button.dataset.mode)),modes);
  await page.getByRole('button',{name:'进入工作台',exact:true}).click();
  await page.locator('[data-studio-type][aria-pressed=true]').waitFor();
  await page.setViewportSize(desktop);
  for(const mode of modes){
    await page.locator('[data-nav=resources]').click();
    await page.locator(`[data-action=open-resource-studio][data-mode="${mode}"]`).click();
    await page.locator(`[data-studio-type="${mode}"][aria-pressed=true]`).waitFor();
  }
  assert.equal(context.pages().length,1);
  await open('rankings');
  await layouts('rankings','.pending-workspace');
  assert.equal(await page.locator('.pending-workspace :is(iframe,a)').count(),0);
  await page.getByText('暂无可用的选品清单',{exact:true}).waitFor();
  await open('hotsale');
  await page.frameLocator('.hotsale-frame').getByText('Local inventory fixture').waitFor();
  assert.equal(await page.locator('.hotsale-frame').getAttribute('src'),inventory);
  report.checks.push('all six 星轨 modes and studio open without generation or popup, ranking fallback is local, 1688 inventory stays independent');

  await open('updates');
  await page.locator('.version-card').first().waitFor();
  await layouts('versions','.versions-workspace');
  assert.equal(await page.locator('.versions-context p').innerText(),'星轨 v'+version);
  assert.deepEqual(await page.locator('.version-card h2').evaluateAll(nodes=>nodes.map(node=>node.textContent.match(/^v([\d.]+)/)[1])),versions);
  assert.equal(await page.locator('.versions-workspace :is(a,iframe)').count(),0);
  report.checks.push('all bundled changelog entries in order and no external update source');
  assert.deepEqual(report.unexpected,[]);
  assert.deepEqual(report.errors,[]);
  report.passed=true;
  console.log(JSON.stringify({passed:true,layouts:report.layouts.length,checks:report.checks}));
}finally{
  await fs.writeFile(path.join(reports,'tk-secondary-ui-check.json'),JSON.stringify(report,null,2));
  await browser.close();
}
