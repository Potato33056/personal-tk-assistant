import assert from 'node:assert/strict';
import { chromium, testChromeExecutable } from '../../tests/browser-runtime.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp} from 'node:fs/promises';
const base = fileURLToPath(new URL('./check/',import.meta.url));
const ext = path.join(base,'manual','dist');
const context = await chromium.launchPersistentContext(await mkdtemp(path.join(base,'chrome-check-')), {
  executablePath:testChromeExecutable(path.resolve(base,'../..')),
  headless:true, locale:'zh-CN', viewport:{width:1440,height:900},
  ignoreDefaultArgs:['--disable-extensions'],
  args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+ext,'--load-extension='+ext,'--enable-unsafe-extension-debugging']
});
try {
  await context.route(/^https?:/,route=>route.abort());
  const worker = context.serviceWorkers().find(w=>w.url().endsWith('/background.js')) || await context.waitForEvent('serviceworker',{predicate:w=>w.url().endsWith('/background.js'), timeout:15000});
  const manifest = await worker.evaluate(()=>chrome.runtime.getManifest());
  assert.equal(manifest.version,'0.2.118.16');
  assert.equal(manifest.name,'星轨 · 个人试用版');
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(new URL('app.html?view=account',worker.url()).href);
  const field = page.locator('[data-ops-login] [name=origin]');
  await field.waitFor({timeout:12000});
  assert.equal(await field.inputValue(),'');
  assert.equal(await field.isEditable(),true);
  await page.locator('[data-ops-action=website]').waitFor({timeout:7000});
  await page.screenshot({path:path.join(base,'account.png')});
  assert.deepEqual(errors,[]);
  console.log('Chrome extension loaded, service worker, account page and empty server address verified',manifest.version);
} finally { await context.close(); }
