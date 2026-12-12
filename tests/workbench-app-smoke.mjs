import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

// Runs in the fixture page's MAIN world. The installed extension must observe
// the real cross-world message sequence and the later change to the badge.
function installListingFixture(){
  const pending=new Map();
  let timer;
  async function check(){
    clearTimeout(timer);
    const group=[...pending.values()];
    pending.clear();
    const sourceInfoList=group.map(({itemUrl,sid})=>({itemUrl,itemId:sid,site:'mx',source:'shein',postFee:''}));
    const message={uuid:crypto.randomUUID(),key:'plwFetch','__$$__MESSAGE__$$__':true,
      data:{params:[{method:'POST',url:'https://erp.91miaoshou.com/api/open/niu/batch_check_item_has_fetch',data:{sourceInfoList}}]}};
    window.postMessage({type:'__$$earth_browser_extension$$__service_request_key__',message},location.origin);
    const collected=await fetch('/__fixture_badges',{method:'POST',body:JSON.stringify(group.map(item=>item.sid))}).then(r=>r.json());
    const result={result:'success',sourceInfoList:sourceInfoList.map(item=>({...item,hasFetch:Number(collected.includes(item.itemId))}))};
    window.postMessage({type:'__$$earth_browser_extension$$__service_response_key__',message:{...message,response:{result,error:null}}},location.origin);
    setTimeout(()=>{
      for(const {sid,status} of group)status.classList.toggle('is-collected',collected.includes(sid));
    },35);
  }
  setTimeout(()=>{
    for(const card of document.querySelectorAll('.bs-product-card')){
      const token=crypto.randomUUID();
      card.classList.add('earth-wxt-collect-warp');
      card.dataset.earthWxtCollectUuid=token;
      const box=document.createElement('div');
      box.className='earth-wxt-collect-box';
      box.dataset.uuid=token;
      box.innerHTML='<div class="earth-wxt-collect-status">已采\u200e集</div><earth-wxt-button class="earth-wxt-button earth-wxt-collect-button">采\u200f集此产品</earth-wxt-button>';
      card.append(box);
      card.addEventListener('mouseenter',()=>{
        const sid=card.dataset.sid;
        pending.set(sid,{sid,itemUrl:card.querySelector('a').href,status:box.querySelector('.earth-wxt-collect-status')});
        clearTimeout(timer);
        if(pending.size===10)void check();
        else timer=setTimeout(check,45);
      });
    }
  },450);
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const reports=path.join(root,'reports'),dist=path.join(root,'dist');
await fs.mkdir(reports,{recursive:true});
const report={simulated:true,realShopLogin:false,paidRequests:0,tests:{},screenshots:[],errors:[]};
const profile=path.join(reports,'chrome-workbench-'+Date.now());
let context;
try{
  context=await chromium.launchPersistentContext(profile,{executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+dist,'--load-extension='+dist,'--enable-unsafe-extension-debugging','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost','--no-proxy-server'],viewport:{width:1600,height:1300}});
  await context.route('https://**/*',route=>route.abort());
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){const cdp=await context.newCDPSession(context.pages()[0]);await cdp.send('Extensions.loadUnpacked',{path:dist});worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:8000});}
  assert.ok(worker,'installed MV3 worker loaded');
  const extensionId=new URL(worker.url()).hostname,base='chrome-extension://'+extensionId+'/';
  await worker.evaluate(()=>{const originalFetch=self.fetch.bind(self);self.workbenchNetwork=[];self.fetch=(url,options)=>{const parsed=new URL(typeof url==='string'?url:url.url,self.location.href);if(parsed.protocol==='chrome-extension:')return originalFetch(url,options);self.workbenchNetwork.push(parsed.href);return Promise.resolve(new Response(null,{status:403}));};});
  let app=await context.newPage();app.on('pageerror',error=>report.errors.push(error.message));
  await app.goto(base+'app.html?view=workbench');
  await app.locator('[data-wb="rows"] .wb-empty').waitFor();
  const rpc=(action,payload={})=>app.evaluate(({action,payload})=>chrome.runtime.sendMessage({type:'WORKBENCH',action,payload}),{action,payload});
  const initial=await rpc('state');report.initialRpc=initial;assert.equal(initial.ok,true,initial.error);assert.deepEqual(initial.data.products,[]);assert.deepEqual(initial.data.runs,[]);
  await app.waitForFunction(()=>document.querySelector('[data-wb="rows"]')?.textContent.includes('暂无商品记录'));
  assert.equal(initial.data.connection.erp.connected,false);assert.equal(initial.data.connection.erp.accountId,'');
  const tabsBefore=await worker.evaluate(()=>chrome.tabs.query({}));
  await rpc('state');await rpc('state');
  const tabsAfter=await worker.evaluate(()=>chrome.tabs.query({}));
  assert.deepEqual(tabsAfter.map(x=>[x.id,x.url,x.active]),tabsBefore.map(x=>[x.id,x.url,x.active]),'state reads do not open, navigate or activate tabs');
  report.tests.emptyRealStore=true;
  for(const [view,label] of [['workbench-publish','上架管理'],['workbench-tasks','任务记录'],['workbench','采集改品']]){await app.locator('[data-nav="'+view+'"]').click();await app.locator('h1').filter({hasText:label}).waitFor();assert.equal(new URL(app.url()).protocol,'chrome-extension:');}
  assert.equal(await app.locator('iframe').count(),0,'workbench uses native extension UI');report.tests.internalNavigation=true;
  const updated=await rpc('settings',{settings:{...initial.data.settings,maxApiCalls:17}});assert.equal(updated.ok,true,updated.error);
  await app.reload();await app.locator('[data-wb-action="settings"]').click();
  await app.locator('dialog[open] summary').filter({hasText:'AI 调用额度'}).click();
  await app.locator('dialog[open] [name="maxApiCalls"]').waitFor();assert.equal(await app.locator('dialog[open] [name="maxApiCalls"]').inputValue(),'17');
  await app.keyboard.press('Escape');assert.equal(await app.locator('dialog[open]').count(),0);report.tests.settingsPersistAcrossReload=true;
  const assets=await app.evaluate(async()=>{const catalog=await fetch('./workbench-assets/catalog.json').then(x=>x.json());const first=catalog.entries[0];const response=await fetch('./workbench-assets/'+first.image.replace(/^references\//,''));const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');return {count:catalog.entries.length,match:hash===first.sha256};});
  assert.deepEqual(assets,{count:103,match:true});report.tests.installedReferenceAssetGraph=true;
  const rejected=await rpc('start',{workflow:'collect',quantity:1,urls:[]});assert.equal(rejected.ok,false,'missing real session blocks before external collection');
  const after=await rpc('state');assert.equal(after.data.products.length,0);report.tests.noSessionNoCollection=true;

  const serviceBase='https://isolated-ai.example.test/v1';
  const fixtureCopy={title:'Funda para iPhone 16 Pro',description:'Funda flexible.',models:['iPhone 16 Pro'],reviewReason:''};
  const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'authorization,content-type'};
  let simulatedAiPosts=0;
  await context.route(serviceBase+'/chat/completions',route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    simulatedAiPosts++;
    const body=route.request().postDataJSON();
    assert.ok(body.messages.flatMap(message=>Array.isArray(message.content)?message.content:[]).every(part=>part.type==='text'));
    return route.fulfill({headers:cors,json:{id:'simulated-text-receipt',choices:[{finish_reason:'stop',message:{content:JSON.stringify(fixtureCopy)}}]}});
  });
  const noGrant=await app.evaluate(async serviceBase=>{
    const {createWorkbenchAi}=await import('./workbench-ai.js');
    const allowed=await chrome.permissions.contains({origins:[new URL(serviceBase).origin+'/*']});
    const chromeApi={permissions:{contains:()=>{throw new Error('unexpected origin check');},request:()=>{throw new Error('unexpected permission prompt');}}};
    const ai=createWorkbenchAi({chromeApi,resources:{rules:{}},providerLoader:async()=>({type:'compatible',textModel:'fixture-text',baseUrl:serviceBase,apiKey:'local-fixture-key'})});
    const title='Funda para iPhone 16 Pro',supported=['iPhone 16 Pro'];
    let paid=0;
    const result=await ai.polish({supplier:{title},baseTitle:title,originalDescription:'Funda flexible.',titleReady:true,evidence:{supported,latest:supported}},async()=>{paid++;});
    return {allowed,paid,receipt:result._receipt.id};
  },serviceBase);
  assert.deepEqual(noGrant,{allowed:false,paid:1,receipt:'simulated-text-receipt'});
  assert.equal(simulatedAiPosts,1);
  report.tests.installedTextAiWithoutHostGrants=true;

  // Exercise actual serialized chrome.scripting functions against controlled HTTPS pages.
  let fixtureAccount='fixture-actual-account',fixtureMaskVisible=false,lookupsDuringMask=0;
  const endpointRequests=[],inboxReads=[],fixtureCollections=[],createdAt=new Map(),unrelatedReceipts=[];
  const hiddenReceipts=new Set(),redirectedReceipts=new Map(),publicReceipts=new Set();
  await context.route('https://erp.91miaoshou.com/**',async route=>{
    const url=new URL(route.request().url());endpointRequests.push({path:url.pathname,method:route.request().method()});
    if(url.pathname==='/api/auth/account/getAccountInfo')return route.fulfill({json:{result:'success',accountId:fixtureAccount}});
    if(url.pathname==='/api/platform/tiktok/move/collect_box/getAccountShopList')return route.fulfill({json:{data:{shopList:[{shopId:'fixture-shop-id',platformShopName:'模拟授权墨西哥店',shopNick:'SY-71',site:'MX'},{shopId:'other-site',platformShopName:'模拟美国店',site:'US'}]}}});
    if(url.pathname==='/api/platform/tiktok/move/collect_box/searchCollectBoxDetail'||url.pathname==='/api/move/common_collect_box/searchDetailList'){
      if(fixtureMaskVisible)lookupsDuringMask++;
      const body=new URLSearchParams(route.request().postData()||'');
      inboxReads.push({clicks:fixtureCollections.length,status:body.get('status')||body.get('filter[tabPaneName]')});
      const detailList=body.get('status')==='notPublished'?fixtureCollections.filter(sid=>!hiddenReceipts.has(sid)).map(sid=>{
        const receiptSid=redirectedReceipts.get(sid)||sid;
        return {collectBoxDetailId:receiptSid,sourceItemId:receiptSid,sourceItemUrl:'https://www.shein.com.mx/p-p-'+receiptSid+'.html',gmtCreate:createdAt.get(sid)};
      }):body.get('filter[tabPaneName]')==='noClaimed'?fixtureCollections.filter(sid=>publicReceipts.has(sid)).map(sid=>({
        commonCollectBoxDetailId:sid,sourceItemId:sid,sourceItemUrl:'https://www.shein.com.mx/p-p-'+sid+'.html',gmtCreate:createdAt.get(sid)
      })):[];
      if(body.get('status')==='notPublished')detailList.push(...unrelatedReceipts);
      return route.fulfill({json:{result:'success',data:{total:detailList.length,detailList}}});
    }
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh"><title>OFFLINE WORKBENCH ERP FIXTURE</title><body><main>离线妙手页面夹具</main></body></html>'});
  });
  const erp=await context.newPage();await erp.goto('https://erp.91miaoshou.com/tiktok/collect_box/items');await erp.waitForLoadState('load');
  const connected=await rpc('state');assert.equal(connected.ok,true,connected.error);
  assert.equal(connected.data.connection.erp.accountId,fixtureAccount);assert.deepEqual(connected.data.connection.erp.shops,[{id:'fixture-shop-id',name:'模拟授权墨西哥店',nick:'SY-71',label:'SY-71',site:'MX'}]);
  assert.ok(endpointRequests.some(x=>x.path==='/api/platform/tiktok/move/collect_box/getAccountShopList'&&x.method==='POST'));
  const unauthorized=await app.evaluate(async()=>{const tab=(await chrome.tabs.query({})).find(tab=>tab.url==='https://erp.91miaoshou.com/tiktok/collect_box/items');const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',func:async()=>chrome.runtime.sendMessage({type:'WORKBENCH',action:'settings',payload:{settings:{maxApiCalls:999}}})});return result.result;});
  assert.equal(unauthorized.ok,false);assert.equal(unauthorized.code,'WORKBENCH_SENDER');assert.equal((await rpc('state')).data.settings.maxApiCalls,17);report.tests.installedContentScriptSenderRejected=true;
  const importResult=await rpc('import',{data:{format:'personal-tk-workbench',version:1,products:[{sid:'900000009',url:'https://www.shein.com.mx/p-p-900000009.html',title:'OFFLINE IMPORT FIXTURE',status:'saved_verified'}]}});assert.equal(importResult.ok,true,importResult.error);
  const own=await rpc('state');assert.equal(own.data.products.length,1);assert.equal(own.data.products[0].status,'needs_review');assert.equal(Boolean(own.data.products[0].verified),false);
  fixtureAccount='fixture-switched-account';const switched=await rpc('state');assert.equal(switched.data.connection.erp.accountId,fixtureAccount);assert.equal(switched.data.products.length,0,'rows from previous real account are hidden');
  fixtureAccount='fixture-actual-account';report.tests.installedExecutorAccountShopIsolation=true;
  const sourceUrl='https://www.shein.com.mx/p-p-900000007.html';
  const fixtureSourceAttributes='<div class="product-intro__attr">Material: TPU transparente</div>';
  await context.route(sourceUrl,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>OFFLINE SOURCE FIXTURE</title><h1>Funda de TPU transparente para teléfono iPhone</h1>'+fixtureSourceAttributes+'<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'Funda de TPU transparente para teléfono iPhone',category:'Accesorios / Fundas para celular',image:'https://img.ltwebstatic.com/fixture-only-phonecase.jpg',material:'TPU transparente'})+'</script>'}));
  const sourceTab=await context.newPage();await sourceTab.goto(sourceUrl);await app.bringToFront();
  const sourceTabId=await app.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,sourceUrl);
  const foreground=await worker.evaluate(async()=> (await chrome.tabs.query({active:true})).map(tab=>tab.id));
  const source=await app.evaluate(async ({url,tabId})=>{const {createWorkbenchExecutor}=await import('./workbench-executor.js');window.offlineExecutor=createWorkbenchExecutor({chromeApi:chrome,context:{accountId:'fixture-actual-account',tabs:{shein:tabId}}});window.offlineSource=await window.offlineExecutor.sourceDetails({sid:'900000007',url});return window.offlineSource;},{url:sourceUrl,tabId:sourceTabId});
  assert.equal(source.error,undefined,JSON.stringify(source));
  assert.equal(source.accepted,true,source.reason);assert.equal(source.sourceId,'900000007');
  assert.deepEqual(await worker.evaluate(async()=> (await chrome.tabs.query({active:true})).map(tab=>tab.id)),foreground,'source reader keeps current foreground');
  await context.route('https://www.shein.com.mx/captcha-fixture',route=>route.fulfill({contentType:'text/html',body:'<title>OFFLINE CAPTCHA PLACEHOLDER</title>'}));
  await sourceTab.evaluate(()=>{const iframe=document.createElement('iframe');iframe.src='/captcha-fixture';iframe.style.cssText='width:200px;height:100px';document.body.append(iframe);});
  const challenge=await app.evaluate(async url=>{try{await window.offlineExecutor.sourceDetails({sid:'900000007',url});return {blocked:false};}catch(error){window.offlineWaiting=error.waiting;return {blocked:true,verification:error.verification,waiting:error.waiting};}},sourceUrl);
  assert.equal(challenge.verification,true);assert.equal(challenge.waiting.tabId,sourceTabId);assert.equal(challenge.waiting.accountId,'fixture-actual-account');assert.equal(challenge.waiting.sourceId,'900000007');
  const notYet=await app.evaluate(async()=>{try{await window.offlineExecutor.resumeVerification(window.offlineWaiting,window.offlineSource);return false;}catch(error){return error.verification===true;}});assert.equal(notYet,true);
  await app.evaluate(()=>window.offlineExecutor.openVerification(window.offlineWaiting));assert.deepEqual(await worker.evaluate(async()=> (await chrome.tabs.query({active:true})).map(tab=>tab.id)),[sourceTabId],'only explicit validation command activates source');await app.bringToFront();
  const wrongSource='https://www.shein.com.mx/p-p-900000008.html';await context.route(wrongSource,route=>route.fulfill({contentType:'text/html',body:'<h1>OFFLINE WRONG SOURCE</h1>'}));await sourceTab.goto(wrongSource);
  const wrong=await app.evaluate(async()=>{try{await window.offlineExecutor.resumeVerification(window.offlineWaiting,window.offlineSource);return false;}catch(error){return error.scopeChanged===true;}});assert.equal(wrong,true);
  await sourceTab.goto(sourceUrl);fixtureAccount='fixture-switched-account';
  const wrongAccount=await app.evaluate(async()=>{try{await window.offlineExecutor.resumeVerification(window.offlineWaiting,window.offlineSource);return false;}catch(error){return error.scopeChanged===true;}});assert.equal(wrongAccount,true);fixtureAccount='fixture-actual-account';
  const resumed=await app.evaluate(()=>window.offlineExecutor.resumeVerification(window.offlineWaiting,{sourceProof:window.offlineSource}));assert.equal(resumed.verified,true);
  assert.equal((await app.evaluate(url=>window.offlineExecutor.sourceDetails({sid:'900000007',url}),sourceUrl)).accepted,true);report.tests.installedManualVerificationRecovery=true;
  await sourceTab.reload();
  const drift=await app.evaluate(async url=>{try{await window.offlineExecutor.sourceDetails({sid:'900000007',url});return {blocked:false};}catch(error){return {blocked:true,scopeChanged:error.scopeChanged,requestNotSent:error.requestNotSent};}},sourceUrl);
  assert.deepEqual(drift,{blocked:true,scopeChanged:true,requestNotSent:true});await sourceTab.close();report.tests.installedSourceDocumentBinding=true;

  // Keep every platform response inside this browser fixture and count the actual Chrome tabs.
  const ids=Array.from({length:11},(_,i)=>String(910000001+i));
  const driftRedirect='910009999',finalRedirect='910009998';
  redirectedReceipts.set(ids[8],finalRedirect);
  const urlFor=sid=>'https://www.shein.com.mx/p-p-'+sid+'.html';
  const detailTimeoutSid='910000097';
  for(const sid of [detailTimeoutSid,...ids]){
    const fixturePage=route=>{
      const item={ '@type':'Product',name:'Funda de TPU transparente para teléfono iPhone',category:'Fundas para celular',image:'https://img.ltwebstatic.com/fixture-only-phonecase.jpg',material:'TPU transparente' };
      const structured=sid===ids[2];
      const productInfo=structured?{goods_id:sid,goods_name:item.name,cate_name:'Carcasas para Móvil',
        productDescriptionInfo:{productDetails:[{attr_name:'Material',attr_value:'TPU'},{attr_name:'Tipo de funda',attr_value:'Funda suave'}]}}:{goods_id:sid};
      const attributes=structured?'<button aria-expanded="false" id="description">Descripción</button>':sid===detailTimeoutSid?'':fixtureSourceAttributes;
      const body=`<!doctype html><meta charset="utf-8"><div id="notice"></div><h1>${item.name}</h1>${attributes}<script type="application/ld+json">${JSON.stringify(item)}</script><div class="earth-wxt-collect-panel"><div class="earth-wxt-collect-panel-button-group"><earth-wxt-button class="earth-wxt-button" id="collect">采集此商品</earth-wxt-button></div><div id="loading"></div></div><script>
window.gbRawData = ${JSON.stringify({modules:{productInfo},canonicalInfo:{goods_id:sid}})}
document.querySelector('#description')?.addEventListener('click',()=>document.querySelector('#collect').remove());
document.querySelector('#collect').onclick=async()=>{
  document.querySelector('#loading').textContent='正在采集';
  const message={uuid:crypto.randomUUID(),key:'plwFetch','__$$__MESSAGE__$$__':true,
    data:{params:[{method:'POST',url:'https://erp.91miaoshou.com/api/open/niu/push_collect_box',data:{
      isAutoPublish:0,itemSimpleDetails:JSON.stringify({'${sid}':{itemId:'${sid}',itemUrl:location.href}})}}]}};
  window.postMessage({type:'__$$earth_browser_extension$$__service_request_key__',message},location.origin);
  ${sid===ids[1]?`const mask=document.createElement('div');
  mask.style.cssText='position:fixed;inset:0;background:#0008;display:grid;place-items:center';
  mask.innerHTML='<span>加载中</span>';
  document.body.append(mask);`:""}
  await fetch('/__fixture_collect/${sid}',{method:'POST'});
  ${sid===ids[6]?`history.replaceState(null,'','/p-p-${driftRedirect}.html');return;`:""}
  ${sid===ids[0]?`const challenge=document.createElement('div');
  challenge.className='shein-captcha-container';challenge.textContent='Offline verification fixture';document.body.append(challenge);
  await new Promise(resolve=>setTimeout(resolve,2500));
  challenge.remove();`:""}
  await new Promise(resolve=>setTimeout(resolve,750));
  const notice=document.querySelector('#notice');
  notice.textContent='已提交采集任务，可前往采集箱查看或发布';
  document.querySelector('#loading').textContent='';
  setTimeout(()=>notice.remove(),100);
  ${sid===ids[1]?`await new Promise(resolve=>setTimeout(resolve,1400));
  await fetch('/__fixture_mask_release');
  mask.remove();`:""}
  window.postMessage({type:'__$$earth_browser_extension$$__service_response_key__',message:{...message,response:{result:{result:'success'},error:null}}},location.origin);
  ${sid===ids[8]?`setTimeout(()=>history.replaceState(null,'','/p-p-${finalRedirect}.html'),900);`:""}
};
</script>`;
      return route.fulfill({contentType:'text/html',body});
    };
    await context.route(urlFor(sid),fixturePage);
  }
  await context.route('https://www.shein.com.mx/__fixture_collect/**',route=>{
    const sid=new URL(route.request().url()).pathname.split('/').at(-1);
    fixtureCollections.push(sid);
    if(!createdAt.has(sid))createdAt.set(sid,new Date(Math.floor(Date.now()/1000)*1000).toISOString());
    // The automatic listing has no pre-click snapshot for a different ID.
    // Even an entry for the redirect target with a fresh timestamp cannot count.
    if(sid===ids[6])unrelatedReceipts.push({collectBoxDetailId:driftRedirect,sourceItemId:driftRedirect,
      sourceItemUrl:urlFor(driftRedirect),gmtCreate:createdAt.get(sid)});
    if(sid===ids[1])fixtureMaskVisible=true;
    return route.fulfill({json:{ok:true}});
  });
  await context.route('https://www.shein.com.mx/__fixture_mask_release',route=>{
    fixtureMaskVisible=false;
    return route.fulfill({status:204});
  });
  const skippedCards=Array.from({length:11},(_,i)=>String(910000100+i));
  const skippedVisits=[],feedsOpened=[],badgeChecks=[];
  for(const sid of skippedCards)await context.route(urlFor(sid),route=>{skippedVisits.push(sid);return route.fulfill({body:'This card should never be opened'});});
  await context.route('https://www.shein.com.mx/__fixture_badges',route=>{
    const sids=JSON.parse(route.request().postData());
    badgeChecks.push(sids);
    return route.fulfill({json:sids.filter(sid=>skippedCards.includes(sid)||fixtureCollections.includes(sid))});
  });
  const feeds=[['8',[...skippedCards,detailTimeoutSid,...ids.slice(0,6)]],['9',ids.slice(6)]];
  for(const [sort,cards] of feeds)await context.route('https://www.shein.com.mx/Cases-c-3340.html?sort='+sort,route=>{
    feedsOpened.push(sort);
    const html=cards.map(sid=>`<div class="bs-product-card" data-sid="${sid}"><a href="${urlFor(sid)}">Funda de TPU para iPhone</a></div>`).join('');
    return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
      <style>.earth-wxt-collect-status{display:none}.earth-wxt-collect-status.is-collected{display:block}</style>
      ${html}<script>(${installListingFixture})();</script>`});
  });
  // Attach Playwright routes before an extension-created target gets its first request.
  await worker.evaluate(()=>{
    const create=chrome.tabs.create.bind(chrome.tabs);
    chrome.tabs.create=async details=>{
      const tab=await create({...details,url:'about:blank'});
      await new Promise(resolve=>setTimeout(resolve,300));
      return chrome.tabs.update(tab.id,{url:details.url});
    };
  });
  const initialTabs=await worker.evaluate(async()=> (await chrome.tabs.query({})).map(tab=>tab.id));
  report.collectionRuns=[];
  async function runCollection(quantity,urls=[]){
    const began=Date.now(),beforeChecks=badgeChecks.length,beforeClicks=fixtureCollections.length;
    let started;
    for(let i=0;i<20;i++){
      started=await rpc('start',{workflow:'collect',quantity,urls});
      if(started.ok||started.code!=='WORKBENCH_BUSY')break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.equal(started.ok,true,started.error);
    let records;
    // Every deliberately delayed receipt can consume its full minute of readback.
    const deadline=Date.now()+(hiddenReceipts.size>1?quantity*60000+45000:145000);
    do{
      records=(await rpc('records',{runId:started.data.runId})).data?.run;
      if(['finished','blocked','incomplete','interrupted','waiting_verification'].includes(records?.status))break;
      await new Promise(resolve=>setTimeout(resolve,200));
    }while(Date.now()<deadline);
    const sample={quantity,mode:urls.length?'links':'listing',elapsedMs:Date.now()-began,
      checks:badgeChecks.length-beforeChecks,clicks:fixtureCollections.length-beforeClicks,status:records?.status};
    report.collectionRuns.push(sample);
    console.log('Offline workbench collection',sample);
    return {records,runId:started.data.runId};
  }
  let executionTabs;
  for(const quantity of [1,2,3]){
    const {records,runId}=await runCollection(quantity);
    if(records.status!=='finished'){
      const details=await rpc('records',{runId});
      const tabs=await worker.evaluate(async()=> (await chrome.tabs.query({})).map(({url,status})=>({url,status})));
      assert.fail(JSON.stringify({note:records.note,stage:records.stage,waiting:records.waiting,fixtureCollections,tabs,events:details.data?.events?.map(e=>e.message),latestApi:endpointRequests.slice(-6)}));
    }
    assert.equal(records.collectionQuota.success,quantity);
    if(quantity===1){
      const details=await rpc('records',{runId,pageSize:100});
      assert.ok(details.data.events.some(event=>event.stage==='SUSPENDED_CAPTCHA'));
      assert.ok(details.data.events.some(event=>event.message.includes('已收到本次提交成功响应')));
      const timedOut=details.data.items.find(item=>item.sid===detailTimeoutSid);
      assert.equal(timedOut?.outcome,'skip',JSON.stringify(details.data.items));
      assert.match(timedOut.error,/详情属性未加载完整/);
      assert.equal(fixtureCollections.includes(detailTimeoutSid),false);
      report.tests.installedDetailTimeoutSkipsCandidate=true;
      assert.equal(fixtureCollections.filter(sid=>sid===ids[0]).length,1);
      assert.deepEqual(skippedVisits,[]);
      const checked=new Set(badgeChecks.flat());
      assert.ok([...skippedCards,detailTimeoutSid,ids[0]].every(sid=>checked.has(sid)),JSON.stringify(badgeChecks));
      assert.ok(badgeChecks.length>=2,'listed candidates span more than one Miaoshou status check');
      assert.ok(badgeChecks.filter(group=>group.includes(ids[0])).length>=2,'the selected card is checked again before dispatch');
      report.tests.installedDelayedListingBadges=true;
      assert.deepEqual(feedsOpened,['8']);
      report.tests.installedMatchedSubmissionStartsReadback=true;
    }
    const allTabs=await worker.evaluate(async()=>await chrome.tabs.query({}));
    const created=allTabs.filter(tab=>!initialTabs.includes(tab.id));
    assert.equal(created.length,3,'automatic collection uses only the listing, source and TikTok receipt tabs');
    assert.ok(!created.some(tab=>tab.url?.includes('/common_collect_box/')));
    assert.ok(created.every(tab=>!tab.active));
    const tabIds=created.map(tab=>tab.id);
    if(executionTabs)assert.deepEqual(tabIds,executionTabs);
    else executionTabs=tabIds;
  }
  assert.deepEqual(fixtureCollections,ids.slice(0,6));
  report.tests.installedStructuredSourceWithoutDom=true;
  assert.equal(lookupsDuringMask,0);
  report.tests.installedLoadingMaskBlocksReadback=true;
  assert.deepEqual(inboxReads,ids.slice(0,6).map((_,i)=>({clicks:i+1,status:'notPublished'})),
    'automatic collection reads the TikTok inbox only after each acknowledged click');
  report.tests.installedCollectionTabReuse={quantities:[1,2,3],triggers:6,tabsPerBatch:[3,3,3]};
  report.tests.installedAutomaticCollectionWithoutInboxPrecheck=true;
  hiddenReceipts.add(ids[6]);
  const drifted=await runCollection(1);
  assert.equal(drifted.records.status,'incomplete',drifted.records.note);
  assert.equal(drifted.records.collectionQuota.allocating,1);
  assert.equal(drifted.records.collectionQuota.available,0);
  const sourceAfterDrift=await worker.evaluate(async url=> (await chrome.tabs.query({})).find(tab=>tab.url===url).id,urlFor(driftRedirect));
  assert.ok(executionTabs.includes(sourceAfterDrift));
  const missing=await rpc('verifyCollectionBatch',{runId:drifted.runId});
  assert.equal(missing.ok,false);
  assert.equal(fixtureCollections.filter(id=>id===ids[6]).length,1);
  assert.equal(unrelatedReceipts.length,1);
  assert.equal(drifted.records.collectionQuota.success,0);
  report.tests.installedListingDoesNotCreditRedirectTarget=true;
  const afterDrift=await runCollection(1);
  assert.equal(afterDrift.records.collectionQuota.success,1,afterDrift.records.note);
  const sourceAfterResume=await worker.evaluate(async url=> (await chrome.tabs.query({})).find(tab=>tab.url===url).id,urlFor(ids[7]));
  assert.notEqual(sourceAfterResume,sourceAfterDrift);
  await worker.evaluate(id=>chrome.tabs.remove(id),sourceAfterResume);
  // Explicit links retain the pre-click snapshot and may match a new redirect target.
  const replaced=await runCollection(1,[urlFor(ids[8])]);
  assert.equal(replaced.records.collectionQuota.success,1,replaced.records.note);
  const redirectedItem=(await rpc('records',{runId:replaced.runId})).data.items.find(item=>item.sid===ids[8]);
  assert.deepEqual([redirectedItem.sid,redirectedItem.collectionReceiptSourceId,redirectedItem.erpId],[ids[8],finalRedirect,finalRedirect]);
  report.tests.installedRedirectedInboxReceipt=true;
  const finalTabs=await worker.evaluate(async()=> (await chrome.tabs.query({})).map(({id,url})=>({id,url})));
  const ownedTabs=finalTabs.filter(tab=>!initialTabs.includes(tab.id));
  const commonTabs=ownedTabs.filter(tab=>tab.url==='https://erp.91miaoshou.com/common_collect_box/items');
  assert.equal(commonTabs.length,1,'the explicit link still uses the common inbox preflight');
  assert.equal(ownedTabs.length-commonTabs.length,4,'the redirected tab is retained alongside its replacement');
  assert.ok(executionTabs.every(id=>ownedTabs.some(tab=>tab.id===id)));
  assert.deepEqual(fixtureCollections,ids.slice(0,9));
  report.tests.installedCollectionTabRecovery=true;

  const delayed=ids.slice(9);
  publicReceipts.add(delayed[0]);
  for(const sid of delayed)hiddenReceipts.add(sid);
  const allocating=await runCollection(2);
  assert.equal(allocating.records.status,'incomplete');
  assert.equal(allocating.records.collectionQuota.allocating,2,allocating.records.note);
  assert.equal(allocating.records.collectionQuota.available,0);
  assert.equal(allocating.records.collectionActions.verify,0);
  await app.evaluate(async runId=>{
    const {createWorkbenchStore}=await import('./workbench-store.js'),store=createWorkbenchStore();
    await store.change(s=>{for(const row of s.products)if(row.pending?.runId===runId&&row.pending.allocation)row.pending.allocation.nextCheckAt=Date.now();});
    await store.close();
  },allocating.runId);
  await app.close();
  const beforeReadback=endpointRequests.length;
  hiddenReceipts.delete(ids[6]);
  for(const sid of delayed){publicReceipts.delete(sid);hiddenReceipts.delete(sid);}
  // Advance the late-readback alarm in this isolated profile without waiting ten minutes.
  await worker.evaluate(()=>chrome.alarms.create('personal-workbench-recovery',{delayInMinutes:.5}));
  const allocationDeadline=Date.now()+50000;
  let completed;
  do{
    completed=await worker.evaluate(runIds=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('personal-tk-product-workbench-v1');
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result,read=db.transaction('runs','readonly').objectStore('runs').getAll();
        read.onerror=()=>{db.close();reject(read.error);};
        read.onsuccess=()=>{db.close();resolve(runIds.map(id=>{
          const run=read.result.find(item=>item.id===id);
          return {status:run?.status,succeeded:run?.succeeded};
        }));};
      };
    }),[drifted.runId,allocating.runId]);
    if(completed.every(run=>run.status==='finished'))break;
    await new Promise(resolve=>setTimeout(resolve,350));
  }while(Date.now()<allocationDeadline);
  assert.deepEqual(completed,[{status:'finished',succeeded:1},{status:'finished',succeeded:2}]);
  assert.equal(endpointRequests.slice(beforeReadback).filter(request=>request.path==='/api/platform/tiktok/move/collect_box/searchCollectBoxDetail').length,1);
  assert.deepEqual(fixtureCollections,ids);
  assert.deepEqual(skippedVisits,[],'already collected cards were never opened on any run');
  report.tests.installedBackgroundAllocationWithWorkbenchClosed=true;
  app=await context.newPage();
  app.on('pageerror',error=>report.errors.push(error.message));
  await app.goto(base+'app.html?view=workbench');
  await app.locator('[data-wb="rows"]').waitFor();

  report.largeData=[];
  const fixtureProductCount=ids.length+2; // Imported reference and the skipped detail-timeout item.
  for(const count of [1000,5000,10000]){
    await app.evaluate(async count=>{const {createWorkbenchStore}=await import('./workbench-store.js');const store=createWorkbenchStore();await store.change(state=>{state.products=state.products.filter(row=>!row.id.startsWith('perf-'));for(let i=0;i<count;i++)state.products.push({id:'perf-'+i,sid:String(800000000+i),url:'https://www.shein.com.mx/p-p-'+(800000000+i)+'.html',title:'Offline performance product '+i,status:'collected',accountId:'fixture-actual-account',version:1,updatedAt:i,source:{text:'HEAVY_SOURCE_FIXTURE '+'.'.repeat(4096),urls:[]},draft:{title:'Fixture draft',description:'.'.repeat(2048)}});state.runs=state.runs.filter(run=>run.id!=='perf-run');state.runs.push({id:'perf-run',accountId:'fixture-actual-account',workflow:'collect',status:'finished',quantity:count,productIds:[],done:[],calls:[],events:Array.from({length:1000},(_,i)=>({id:'perf-event-'+i,at:i,productId:'perf-0',stage:'fixture',message:'Heavy event '+i})),createdAt:1,updatedAt:1});});await store.close();},count);
    const query={view:'workbench',filter:'all',keyword:'Offline performance',sort:'newest',page:1,pageSize:20,recycle:false};
    const began=performance.now(),response=await rpc('state',{query});const elapsedMs=performance.now()-began;
    assert.equal(response.ok,true,response.error);assert.equal(response.data.products.length,20);assert.equal(response.data.pageInfo.total,count);assert.equal(response.data.counts.all,count+fixtureProductCount);
    const bytes=Buffer.byteLength(JSON.stringify(response),'utf8');assert.ok(bytes<100000);assert.equal(JSON.stringify(response).includes('HEAVY_SOURCE_FIXTURE'),false);
    const unchanged=await rpc('state',{query,knownRevision:response.data.revision,knownQueryKey:response.data.queryKey});assert.equal(unchanged.data.unchanged,true);assert.equal(unchanged.data.products,undefined);
    const detail=await rpc('detail',{id:'perf-0'});assert.equal(detail.ok,true,detail.error);assert.ok(detail.data.source.text.includes('HEAVY_SOURCE_FIXTURE'));
    const records=await rpc('records',{runId:'perf-run',page:1,pageSize:20});assert.equal(records.ok,true,records.error);assert.equal(records.data.events.length,20);
    const defaultBegan=performance.now(),defaultResponse=await rpc('state',{query:{...query,keyword:''}}),defaultElapsedMs=performance.now()-defaultBegan;
    assert.equal(defaultResponse.ok,true,defaultResponse.error);assert.equal(defaultResponse.data.products.length,20);assert.equal(defaultResponse.data.pageInfo.total,count+fixtureProductCount);
    const defaultStateBytes=Buffer.byteLength(JSON.stringify(defaultResponse),'utf8');assert.ok(defaultStateBytes<100000);assert.equal(JSON.stringify(defaultResponse).includes('HEAVY_SOURCE_FIXTURE'),false);
    report.largeData.push({count,elapsedMs,stateBytes:bytes,rows:response.data.products.length,eventRows:records.data.events.length,defaultElapsedMs,defaultStateBytes,defaultRows:defaultResponse.data.products.length});
  }
  fixtureAccount='fixture-switched-account';const isolated=await rpc('state',{query:{view:'workbench',pageSize:20}});assert.equal(isolated.data.products.length,0);fixtureAccount='fixture-actual-account';
  report.tests.installedBoundedWorkbenchState=true;await erp.close();

  // Rich UI fixtures are confined to this test, never shipped with production state.
  const catalog=JSON.parse(await fs.readFile(path.join(dist,'workbench-assets/catalog.json'),'utf8'));
  const image=base+'workbench-assets/images/image7.jpeg',now=Date.now();
  const products=[
    {id:'fixture-ready',sid:'90000001',title:'Funda protectora transparente para teléfono',template:'彩银壳',status:'saved_verified',verified:{title:'Funda protectora transparente para teléfono'},evidence:'模拟：与参考图的材质及壳型一致',draft:{title:'Funda protectora transparente para teléfono',description:'Funda protectora de uso diario. Comprueba el modelo antes de comprar.'}},
    {id:'fixture-review',sid:'90000002',title:'Funda suave con diseño de textura para teléfono',template:'大孔仿液态TPU',status:'needs_review',error:'模拟：材质证据不足，请复核工艺匹配。'},
    {id:'fixture-collected',sid:'90000003',title:'Funda ligera de color sólido para teléfono',status:'collected'},
    {id:'fixture-unknown',sid:'90000004',title:'Funda con borde protector para teléfono',status:'publish_unknown',error:'模拟：提交后尚未取得明确结果，请查询上架状态。'},
    {id:'fixture-published',sid:'90000005',title:'Funda protectora de acabado mate para teléfono',template:'彩银壳',status:'published'}
  ].map((row,i)=>({...row,image,sourceImages:[image],sourceTitle:row.title,updatedAt:now-i*60000,temporaryShop:'模拟改品店铺',accountId:'fixture-account',version:1}));
  const fixture={settings:{...initial.data.settings,temporaryShop:'模拟改品店铺'},products,runs:[{id:'fixture-run',workflow:'collect_edit',status:'paused',quantity:8,completed:3,succeeded:1,issues:1,progress:{processed:3,succeeded:1,review:1,skipped:1,discovery:{scanned:30,eligible:8,duplicate:4,skipped:18}},stageKey:'collect_wait',stage:'等待采集插件返回',sourceId:'90000006',stageStartedAt:now-23000,createdAt:now-600000,updatedAt:now,events:[{at:now-10000,productId:'fixture-ready',stage:'verify',message:'模拟：保存后重开核验通过。'}]}],connection:{erp:{connected:true,accountId:'fixture-account',shops:[{id:'fixture-shop',name:'模拟改品店铺',site:'MX'}]},source:{connected:true}},catalog,capability:null};
  const preview=await context.newPage();preview.on('pageerror',error=>report.errors.push(error.message));
  await preview.addInitScript(({fixture})=>{const send=chrome.runtime.sendMessage.bind(chrome.runtime);window.fixtureRequests=[];chrome.runtime.sendMessage=async function(message,...rest){if(message?.type!=='WORKBENCH')return send(message,...rest);window.fixtureRequests.push(message);if(message.action==='state')return {ok:true,data:fixture};if(message.action==='previewPublish')return {ok:true,data:{token:'fixture-token',shop:'模拟改品店铺',site:'MX',products:fixture.products.filter(x=>message.payload.ids.includes(x.id)),expiresAt:Date.now()+600000}};return {ok:true,data:{}};};},{fixture});
  await preview.goto(base+'app.html?view=workbench');await preview.locator('[data-wb-row="fixture-ready"]').waitFor();
  async function shot(name){const file=path.join(reports,name);await preview.screenshot({path:file,fullPage:true,animations:'disabled'});report.screenshots.push(file);}
  async function noOverflow(){const dimensions=await preview.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth,main:document.querySelector('main')?.getBoundingClientRect().right}));assert.ok(dimensions.document<=dimensions.width+1,JSON.stringify(dimensions));}
  await noOverflow();await shot('0.2.61-workbench-full-1600x1300.png');
  await preview.locator('[data-wb-row="fixture-ready"] [data-wb-action="detail"]').click();await preview.locator('dialog[open] h2').filter({hasText:'改品详情'}).waitFor();
  await shot('0.2.61-workbench-detail-1600x1300.png');await preview.keyboard.press('Escape');
  await preview.locator('[data-nav="workbench-publish"]').click();await preview.locator('[data-wb-select="fixture-ready"]').check();await preview.locator('[data-wb-action="preview-publish"]').click();
  await preview.locator('dialog[open] [data-wb-publish-shop]').selectOption('模拟改品店铺');await preview.locator('dialog[open] [data-wb-action="load-publish"]').click();
  await preview.locator('dialog[open] [data-wb-confirm-text]').waitFor();await preview.locator('[data-wb-confirm-text]').fill('发布到 模拟改品店铺');assert.equal(await preview.locator('[data-wb-action="confirm-publish"]').isEnabled(),true);
  await shot('0.2.61-workbench-publish-1600x1300.png');await preview.keyboard.press('Escape');
  await preview.locator('[data-nav="workbench-tasks"]').click();await preview.locator('[data-wb="tasks"]').waitFor();assert.ok((await preview.locator('[data-wb="tasks"]').innerText()).includes('已暂停'));
  await shot('0.2.61-workbench-tasks-1600x1300.png');
  await preview.locator('[data-nav="workbench"]').click();
  for(const [width,height] of [[1100,900],[680,900],[390,844]]){await preview.setViewportSize({width,height});await noOverflow();await shot('0.2.61-workbench-'+width+'x'+height+'.png');}
  assert.equal((await preview.evaluate(()=>window.fixtureRequests)).filter(x=>['start','confirmPublish','probe'].includes(x.action)).length,0,'screenshots never execute paid/write actions');
  report.tests.fixtureLayoutsAndDialogs=true;
  report.network=await worker.evaluate(()=>self.workbenchNetwork);assert.deepEqual(report.network,[],'no outbound service requests during offline checks');
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=error.stack;throw error;}
finally{if(context)await context.close();await fs.writeFile(path.join(reports,'workbench-app-smoke.json'),JSON.stringify(report,null,2));}
console.log('Installed workbench UI/RPC/resources smoke passed; fixture screenshots only, no paid/real shop actions.');
