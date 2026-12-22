// Isolated source UI test. Every request, including the loopback frame, is intercepted.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve('src'),reports=path.resolve('reports'),files=new Set(await fs.readdir(root));
const origin='https://selection.invalid',service='https://localhost:31991';
const ranking=service+'/embed/tiktok-selection?country=MX&scroll=inner';
const image=origin+'/case.svg?a=1&b=2',title='手机壳 "MX" <img src=x> · '.repeat(12);
const platform=`
export const isExtension=true;
const image=${JSON.stringify(image)},title=${JSON.stringify(title)};
const shop={sellerId:'fixture',origin:'https://seller-mx.tiktok.com',region:'LOCAL-MX'};
export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:0,url:shop.origin+'/homepage'});
export const loadSaved=async()=>({}),readLocal=async()=>({}),saveLocal=async()=>{},providerScope=()=>'';
export const readCurrencyRegion=async()=>shop.region;
export const download=()=>{throw new Error('Unexpected download')};
export const readProducts=async()=>({context:shop,products:[{title,image,id:'1234567890123456789'}],page:1,pageSize:50,total:1,warnings:[]});
export const readProductMetrics=async()=>({stats:[],warnings:[]});
const type={name:'热搜词',val:111,extraGet:{opportunity_type:2},extraPost:{opportunity_type:2}};
export const readOpportunities=async options=>options.categories?{categories:[],nativeCategories:[]}:
  {context:shop,page:1,pageSize:100,total:1,types:[type],typeConfig:type,opportunityType:type.val,
    opportunities:[{lead_id:'1234567890123456789',lead_name:title,pic_url:[image],clue_tag_info_list:[]}]};
`;
const unexpected=[],errors=[],matches=[],requests=[];
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(reports)});
try {
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url()),name=url.pathname.slice(1);
    if(url.href===ranking){
      requests.push(request.headers());
      return route.fulfill({contentType:'text/html',body:`<script>
        window.received=[];
        onmessage=e=>{
          received.push(e.data);
          window.port=e.ports[0];
          port.onmessage=event=>received.push(event.data);
        }
      </script><p>Mock ranking</p>`});
    }
    if(url.origin+url.pathname==='https://aibuy.1688.com/landingpage'){
      matches.push([...url.searchParams]);
      return route.fulfill({contentType:'text/html',body:'<p>Mock image search</p>'});
    }
    if(url.origin!==origin){unexpected.push(url.href);return route.abort();}
    if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    if(name==='case.svg')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14"/></svg>'});
    return files.has(name)?route.fulfill({path:path.join(root,name)}):route.fulfill({status:404});
  });
  await context.addInitScript(service=>{
    if(window!==top)return;
    const mode=new URL(location.href).searchParams.get('list'),listeners=new Set();
    window.chrome.storage={local:{get:async()=>({})},onChanged:{addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f)}};
    window.changeStorage=changes=>listeners.forEach(f=>f(changes,'local'));
    window.chrome.runtime={id:'test',getManifest:()=>({version:'0.2.118'}),onMessage:{addListener:()=>{}},
      async sendMessage({type,action,selectionId,input}){
        if(type==='OPERATIONS_CONNECTION')return {ok:true,data:{origin:'https://ops.invalid'}};
        if(type!=='OPERATIONS_SELECTION')throw new Error('Unexpected channel');
        if(action==='open'){
          if(mode==='error')return {ok:false};
          if(mode==='remote')return {ok:true,data:{origin:'https://untrusted.invalid',selectionId:'wrong'}};
          return {ok:true,data:mode?{origin:service,selectionId:'private-session',owner:mode==='owner'}:null};
        }
        if(action==='list'&&selectionId==='private-session')return {ok:true,data:{owner:true,site:input.site,items:[]}};
        throw new Error('Unexpected action');
      }};
    const timer=setTimeout.bind(window),cancel=clearTimeout.bind(window);
    let embedTimer;
    window.setTimeout=(fn,ms,...args)=>{
      if(ms!==15000)return timer(fn,ms,...args);
      window.expire=fn;
      embedTimer=timer(fn,ms,...args);
      return embedTimer;
    };
    window.clearTimeout=id=>{
      if(id===embedTimer)delete window.expire;
      cancel(id);
    };
  },service);
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,180));});
  page.on('pageerror',error=>errors.push(error.message));
  const open=async view=>page.goto(origin+'/app.html?view='+view);
  async function appearance(theme,density){
    await page.evaluate(({theme,density})=>changeStorage({
      'xinggui.ui.theme':{newValue:theme},'xinggui.ui.density':{newValue:density}
    }),{theme,density});
    await page.locator(`html[data-xg-theme="${theme}"][data-xg-density="${density}"]`).waitFor();
  }
  const panel=page.locator('[data-ranking-panel]'),drawer=page.locator('dialog.domestic-drawer');
  const checkDrawer=async(closeByKey)=>{
    await drawer.frameLocator('iframe').locator('p').waitFor();
    assert.equal(await drawer.locator('header span').textContent(),title.trim());
    assert.equal(await drawer.locator('img').count(),0);
    assert.deepEqual(matches.at(-1),[['bizType','cbu'],['customerId','cbu'],['outImageAddress',image]]);
    for(const [width,theme,density] of [[1440,'light','standard'],[390,'dark','compact']]){
      await appearance(theme,density);
      await page.setViewportSize({width,height:900});
      const box=await drawer.boundingBox();
      assert.equal(box.width,width);
      assert.equal(box.height,810);
      assert.equal(box.y,90);
      assert.ok(await drawer.evaluate(node=>node.scrollWidth<=node.clientWidth));
    }
    if(closeByKey)await page.keyboard.press('Escape');
    else await drawer.getByRole('button',{name:'关闭国内同款'}).click();
    await drawer.waitFor({state:'detached'});
    await page.setViewportSize({width:1440,height:900});
  };
  const rankingContent=panel.frameLocator('iframe').locator('p');
  const send=payload=>rankingContent.evaluate((node,data)=>parent.postMessage(data,'https://selection.invalid'),payload);
  await open('rankings');
  const empty=panel.getByText(/暂无可用的选品清单.*商家后台/);
  for(let visit=0;visit<2;visit++){
    if(visit)await page.reload();
    await empty.waitFor();
    assert.equal(await panel.locator('iframe').count(),0);
    assert.equal(await panel.locator('a').getAttribute('href'),'https://ops.invalid/tk/selection');
    assert.equal(requests.length,0);
  }
  for(const mode of ['remote','error']){
    await open('rankings&list='+mode);
    await panel.getByRole('alert').waitFor();
    assert.equal(await panel.locator('iframe,a').count(),0);
  }
  await open('rankings&list=owner');
  await rankingContent.waitFor().catch(async error=>{
    console.error((await page.locator('body').innerText()).slice(-360),page.frames().map(frame=>frame.url()));
    throw error;
  });
  assert.deepEqual(Object.keys(requests[0]).filter(key=>['cookie','authorization','referer'].includes(key)),[]);
  assert.equal(await panel.locator('a').getAttribute('href'),service+'/tk/selection');
  assert.equal(await panel.locator('a').getAttribute('rel'),'noopener noreferrer');
  for(const [width,theme,density] of [[1440,'dark','standard'],[390,'light','compact'],[320,'dark','compact']]){
    await appearance(theme,density);
    await page.setViewportSize({width,height:900});
    assert.ok(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth&&document.documentElement.scrollWidth===innerWidth));
    assert.ok((await panel.locator('iframe').boundingBox()).height>=480);
  }
  await page.setViewportSize({width:1440,height:900});
  const ready={type:'ready',source:'xinggui-selection',nonce:'12345678-abcd-abcd-abcd-123456789012'};
  await page.evaluate(data=>window.postMessage(data,location.origin),ready);
  await send({...ready,source:'other'});
  await send({...ready,nonce:''});
  await send({type:'openDomesticMatch',source:'other',imageUrl:image,title:title.trim()});
  await send({type:'resize',source:'other',height:800});
  assert.match(await panel.getByRole('status').textContent(),/正在加载/);
  assert.equal(await drawer.count(),0);
  assert.deepEqual(await rankingContent.evaluate(()=>window.received),[]);
  await send(ready);
  const frame=page.frame({url:ranking});
  await frame.waitForFunction(()=>window.port);
  await frame.evaluate(()=>{
    port.postMessage({type:'resize',height:800});
    port.postMessage({seq:1,path:'selection/list',input:{site:'MX'}});
  });
  await panel.getByText(/自备选品清单.*共用收藏/).waitFor();
  await frame.waitForFunction(()=>received.some(reply=>reply.seq===1));
  assert.deepEqual(await frame.evaluate(()=>received.find(reply=>reply.seq===1).data),{owner:true,site:'MX',items:[]});
  assert.doesNotMatch(await frame.evaluate(()=>JSON.stringify(received)),/private-session|selectionId|credential/);
  assert.ok(await page.evaluate(()=>!window.expire));
  await page.evaluate(()=>changeStorage({operationsAccountSession:{newValue:null}}));
  await panel.getByRole('alert').waitFor();
  assert.equal(await panel.locator('iframe,a').count(),0);
  await open('rankings&list=sample');
  await rankingContent.waitFor();
  await panel.getByText(/正在加载本机模拟榜单/).waitFor();
  await page.evaluate(()=>window.expire());
  await panel.getByRole('alert').waitFor();
  assert.equal(await panel.locator('iframe').count(),0);
  assert.equal(await panel.locator('a').getAttribute('href'),service+'/tk/selection');
  assert.equal(matches.length,0);
  for(const view of ['products','opportunities']){
    await open(view);
    const trigger=page.locator('.domestic-trigger').first(),checkbox=page.locator('[data-select]').first();
    await trigger.waitFor();
    if(view==='products')await checkbox.check();
    await trigger.click();
    await checkDrawer(view==='opportunities');
    assert.ok(await trigger.evaluate(button=>document.activeElement===button));
    if(view==='products')assert.ok(await checkbox.isChecked());
    else assert.ok(await page.locator('[data-opportunity-collection-action]').count()>0);
    await page.locator('.product-image-preview').first().click();
    await page.locator('#modal[open] img').waitFor();
    await page.keyboard.press('Escape');
  }
  assert.equal(matches.length,2);
  assert.equal(requests.length,2);
  assert.equal(context.pages().length,1);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log('销量榜单空态与恢复、自备清单、登录切换、15 秒超时和星轨入口，商品与商机的国内同款、预览、勾选与关闭通过（离线拦截）。');
} catch(error) {
  console.error({unexpected,errors});
  throw error;
} finally {await browser.close();}
