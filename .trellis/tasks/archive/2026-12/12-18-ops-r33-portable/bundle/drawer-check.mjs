// Reproduce the legacy tool entry with eight simulated orders. Only the
// disposable profile grants the optional origin. All responses are fixtures.
import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {makeDuohongOrderPage} from './combined/tests/fixtures/duohong-orders-page.mjs';
import {addDrawerOrders} from './combined/tests/fixtures/duohong-material-drawer.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
const origin='https://fx.obrase.com',entry=origin+'/hpiApp/web-shell/home2.html';
const reports=resolve(here,'..'),dist=join(here,'combined','dist');
const temp=await mkdtemp(join(here,'drawer-temp-'));
const extension=join(temp,'addon');
await cp(dist,extension,{recursive:true});
const file=join(extension,'manifest.json'),manifest=JSON.parse(await readFile(file));
assert.equal(manifest.version,'0.2.118.33');
assert.ok(!manifest.host_permissions.includes(origin+'/*'));
manifest.host_permissions.push(origin+'/*');
await writeFile(file,JSON.stringify(manifest));
const context=await chromium.launchPersistentContext(join(temp,'profile'),{
  executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging',
    '--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'],
  viewport:{width:1366,height:768}
});
try{
  const errors=[];
  await context.route(/^https?:/,route=>{
    const uri=new URL(route.request().url());
    if(uri.origin+uri.pathname===entry)return route.fulfill({contentType:'text/html; charset=utf-8',body:makeDuohongOrderPage()});
    if(uri.origin===origin && uri.pathname.startsWith('/fixture-artwork-')){
      return route.fulfill({contentType:'image/jpeg',path:join(dist,'workbench-assets/images',uri.pathname.endsWith('0.jpeg')?'image13.jpeg':'image12.jpeg')});
    }
    if(uri.pathname==='/favicon.ico')return route.fulfill({status:204});
    errors.push(uri.pathname);
    return route.abort();
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const seed=JSON.parse(await readFile(join(dist,'workbench-assets/phone-models.json')));
  await worker.evaluate(seed=>chrome.storage.local.set({'workbench-phone-models-v1':{...seed,version:1,attemptedAt:Date.now()}}),seed);
  for(let n=0;n<50;n++){
    if(await worker.evaluate(async()=>(await chrome.scripting.getRegisteredContentScripts()).some(s=>s.id==='duohong-workbench-entry')))break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(entry+'#/orderV6');
  await addDrawerOrders(page);
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  const frame=page.frameLocator('#tk-personal-page-root iframe');
  const tools=frame.locator('[data-dh=legacy]'),pause=frame.locator('[data-dh=run-match]').filter({hasText:'暂停'});
  await pause.waitFor();
  assert.ok(await tools.isDisabled());
  const progress=frame.locator('.desk-match [role=progressbar]');
  assert.equal(await progress.getAttribute('aria-valuemax'),'8');
  const at=Date.now();
  await pause.click();
  await frame.locator('[data-dh=run-match]').filter({hasText:'继续匹配'}).waitFor();
  const done=Number(await progress.getAttribute('aria-valuenow'));
  assert.ok(done>0&&done<8);
  assert.ok(await tools.isEnabled());
  for(const action of ['auto-save','auto-push'])assert.ok(!await frame.locator('[data-dh='+action+']').isChecked());
  await page.screenshot({path:join(here,'pause-at-order.png'),animations:'disabled'});
  await tools.click();
  await frame.locator('[data-duohong-action=gallery]').waitFor();
  assert.equal(await page.evaluate(()=>window.fixtureWrites),0);
  assert.deepEqual(errors,[]);
  console.log('PASS pause unlocked gallery after',done,'of 8 orders in',Date.now()-at,'ms. Zero writes.');
} finally {
  await context.close();
}
