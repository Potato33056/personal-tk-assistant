// Installed MV3 extension, a fresh profile and intercepted fixtures only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const reports=path.resolve('reports'), extension=path.resolve(process.argv[2]||'dist');
await fs.mkdir(reports,{recursive:true});
const profile=await fs.mkdtemp(path.join(reports,'appearance-profile-'));
const errors=[],unexpected=[];
const context=await chromium.launchPersistentContext(profile,{
  executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging'],
  viewport:{width:1366,height:800},colorScheme:'dark',reducedMotion:'reduce'
});
try{
  const fixture='https://www.shein.com.mx/pdsearch/offline-ui/';
  await context.route(/^https?:/,route=>{
    if(route.request().url()===fixture)return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{color:rgb(20, 32, 41);background:#fcfcfc}</style><main>Offline host</main>'});
    unexpected.push(route.request().url());return route.abort();
  });
  context.on('page',p=>p.on('pageerror',error=>errors.push(error.message)));
  let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2500}).catch(()=>null);
  if(!worker){
    const session=await context.newCDPSession(context.pages()[0]);
    await session.send('Extensions.loadUnpacked',{path:extension});
    worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  }
  const origin='chrome-extension://'+new URL(worker.url()).hostname;
  async function open(file,selector){
    const p=await context.newPage();
    await p.goto(origin+'/'+file);await p.locator(selector).first().waitFor();
    return p;
  }
  const settings=await open('app.html?view=settings','.xg-appearance');
  const choose=(key,value)=>settings.locator('input[name="xg-'+key+'"][value="'+value+'"]');
  const state=(p,theme,mode,density)=>p.locator('html[data-xg-theme="'+theme+'"][data-xg-theme-mode="'+mode+'"][data-xg-density="'+density+'"]').waitFor({state:'attached'});
  const color=locator=>locator.evaluate(node=>getComputedStyle(node).backgroundColor);
  const snap=async name=>settings.screenshot({path:path.join(reports,'ui-v1-'+name+'.png'),animations:'disabled'});
  const keys=['xinggui.ui.theme','xinggui.ui.density'];
  const data=()=>settings.evaluate(async keys=>{
    const store=await chrome.storage.local.get(null);
    for(const key of keys)delete store[key];
    return store;
  },keys);
  await state(settings,'light','light','standard');
  assert.equal(await choose('theme','light').isChecked(),true);
  assert.equal(await color(settings.locator('.xg-appearance')),'rgb(255, 255, 255)');
  await snap('light');
  const directory=await open('design-directory.html','button');
  const host=await context.newPage();
  await host.goto(fixture);
  const tool=host.locator('#tk-personal-page-root');
  const hostState=async (theme,density)=>host.waitForFunction(([theme,density])=>{
    const root=document.querySelector('#tk-personal-page-root');
    return root?.dataset.xgTheme===theme&&root.dataset.xgDensity===density&&
      getComputedStyle(root).getPropertyValue('--xg-surface').trim()=== (theme==='dark'?'#17243a':'#fff');
  },[theme,density]);
  await hostState('light','standard');
  const original=await tool.elementHandle();
  const before=await data();
  const input=settings.locator('#ai-settings input[name="textModel"]');
  await input.fill('offline-12');await input.evaluate(n=>n.setSelectionRange(2,6));
  const scroll=await settings.locator('.main').evaluate(n=>n.scrollTop);
  await settings.locator('[data-xg-toggle]').click();
  await state(settings,'dark','dark','standard');
  await state(directory,'dark','dark','standard');
  await hostState('dark','standard');
  assert.equal(await input.evaluate(n=>n===document.activeElement&&n.selectionStart===2&&n.selectionEnd===6),true);
  assert.equal(await settings.locator('.main').evaluate(n=>n.scrollTop),scroll);
  assert.equal(await input.inputValue(),'offline-12');
  await settings.locator('.main').evaluate(n=>n.scrollTop=0);
  assert.equal(await color(settings.locator('.xg-appearance')),'rgb(23, 36, 58)');
  assert.equal(await color(directory.locator('body')),'rgb(14, 23, 38)');
  await snap('dark');
  await choose('density','compact').check();
  await state(directory,'dark','dark','compact');
  await hostState('dark','compact');
  assert.equal(await input.evaluate(n=>n.offsetHeight),32);
  assert.equal(await input.inputValue(),'offline-12');
  await choose('theme','dark').focus();await settings.keyboard.press('ArrowRight');
  await state(settings,'dark','system','compact');
  await settings.emulateMedia({colorScheme:'light'});
  await state(settings,'light','system','compact');
  await state(directory,'dark','system','compact');
  assert.equal(await choose('theme','system').isChecked(),true);
  assert.equal(await host.evaluate(()=>document.documentElement.hasAttribute('data-xg-theme')),false);
  assert.equal(await color(host.locator('body')),'rgb(252, 252, 252)');
  assert.equal(await original.evaluate(n=>n.isConnected),true);
  assert.deepEqual(await data(),before,'appearance must not persist form values or mutate business data');
  await settings.reload();await settings.locator('.xg-appearance').waitFor();
  await state(settings,'light','system','compact');
  for(const width of [1366,1024,768,390,320]){
    await settings.setViewportSize({width,height:width<600?568:768});
    for(const theme of ['dark','light']){
      await choose('theme',theme).check();
      await state(settings,theme,theme,'compact');
      assert.ok(await settings.evaluate(()=>[document.documentElement,...document.querySelectorAll('.main,.settings-workspace,.xg-appearance')].every(n=>n.scrollWidth<=n.clientWidth+1)),'settings overflow at '+width);
      assert.ok(await settings.locator('[data-xg-toggle]').evaluate(n=>n.getBoundingClientRect().right<=innerWidth));
      if(width<600)assert.ok(await input.evaluate(n=>n.offsetHeight>=44));
    }
  }
  await settings.setViewportSize({width:1366,height:800});
  await choose('density','standard').check();
  const products=await open('app.html?view=products','.product-table');
  await products.getByRole('button',{name:'列',exact:true}).click();
  const dialog=products.locator('dialog[open]'), option=dialog.locator('[data-metric]:checked').first();
  await option.waitFor();
  const target=await option.elementHandle();
  await option.focus();
  await choose('theme','dark').check();await choose('density','compact').check();
  await state(products,'dark','dark','compact');
  assert.equal(await target.evaluate(n=>n.isConnected&&n.checked&&document.activeElement===n),true);
  assert.equal(await color(dialog),'rgb(23, 36, 58)');
  await products.keyboard.press('Escape');
  assert.equal(await dialog.count(),0);
  // The workbench normally refreshes stale device data on open. Seed its local fixture
  // so the no-network assertion remains strict through the task and dashboard checks.
  await settings.evaluate(async()=>{
    const seed=await (await fetch('./workbench-assets/phone-models.json')).json();
    await chrome.storage.local.set({'workbench-phone-models-v1':{...seed,version:1,attemptedAt:Date.now()}});
  });
  const tasks=await open('app.html?view=workbench-tasks','[data-nav="workbench-tasks"][aria-current="page"]');
  const taskRoot=await tasks.locator('.main').elementHandle();
  const dashboard=await open('app.html?view=operations','[data-operations-workspace]');
  const area=dashboard.locator('[data-operations-workspace]');
  await area.locator('input[name="username"]').waitFor();
  await area.locator('input[name="username"]').fill('test-user');
  // Exercise the existing dashboard renderer with locally owned data and no login.
  await dashboard.evaluate(async()=>{
    const {renderOperationsOverview}=await import('./operations-ui.js');
    const shops=Array.from({length:5},(_,i)=>({
      key:'fixture-'+i,name:'模拟店 '+(i+1),region:'MX',
      snapshot:i<4?{score:{value:i===3?0:90},violations:{observedAt:Date.now(),records:[]},reviews:{observedAt:Date.now(),records:[]}}:null
    }));
    const root=document.createElement('section');
    root.className='operations-workspace surface';
    root.id='sample-stores';
    root.innerHTML=renderOperationsOverview({healthEnabled:true,shops},{});
    document.querySelector('main').append(root);
  });
  const storeList=dashboard.locator('#sample-stores');
  const storeRows=storeList.locator('tbody tr');
  assert.match(await storeList.innerText(),/5 家已绑定 · 4 家有健康数据/);
  assert.equal(await storeRows.nth(3).locator('td').nth(1).innerText(),'0');
  assert.equal(await storeRows.nth(4).locator('td').nth(1).innerText(),'—');
  assert.equal(await color(storeList.locator('th').first()),'rgb(32, 48, 71)');
  assert.equal(await storeRows.first().evaluate(n=>n.offsetHeight),54);
  await choose('theme','light').check();
  for(const p of [tasks,products,dashboard,directory])await state(p,'light','light','compact');
  await choose('density','standard').check();
  await state(dashboard,'light','light','standard');
  assert.equal(await storeRows.first().evaluate(n=>n.offsetHeight),64);
  assert.equal(await color(storeList.locator('th').first()),'rgb(247, 249, 252)');
  assert.equal(await area.locator('input[name="username"]').inputValue(),'test-user');
  assert.equal(await taskRoot.evaluate(n=>n.isConnected),true);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log(JSON.stringify({passed:true,installed:true,views:['products','workbench-tasks','operations','settings','design-directory','shadow'],widths:[1366,1024,768,390,320],externalRequests:0}));
}finally{await context.close();}
