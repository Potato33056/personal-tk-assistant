import {spawn} from 'node:child_process';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {mkdtemp,cp,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';
const base=fileURLToPath(new URL('./check/',import.meta.url));
const ver=process.argv[2];
assert.equal(ver,'29');
const origin='http://127.0.0.1:18450',cwd=path.join(base,'Xinggui-R'+ver),user='r'+ver+'-shops';
const previous=process.argv.includes('--previous');
let ext=path.join(base,previous?'old-28':'manual','dist'),context;
const initialVersion=JSON.parse(await readFile(path.join(ext,'manifest.json'),'utf8')).version;
assert.equal(initialVersion,previous?'0.2.118.28':'0.2.118.29');
console.log('Testing extension',initialVersion,'against R29 on loopback');
if(process.argv.includes('--pregrant')) {
  const target=await mkdtemp(path.join(base,'loopback-test-'));
  await cp(ext,target,{recursive:true});
  const file=path.join(target,'manifest.json');
  const manifest=JSON.parse(await readFile(file,'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');
  await writeFile(file,JSON.stringify(manifest));
  ext=target;
}
const child=spawn('cmd.exe',['/d','/c','启动本机店铺操作模拟.cmd','--no-open'],{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']});
const done=new Promise(resolve=>child.on('exit',resolve));
child.stdin.on('error',()=>{});
let out='',err='';
child.stdout.setEncoding('utf8').on('data',s=>out+=s);
child.stderr.setEncoding('utf8').on('data',s=>err+=s);
try {
  for(let i=0;i<160&&!out.includes('临时密码')&&child.exitCode===null&&!err;i++)await delay(250);
  const pw=out.match(/临时密码\s+([0-9a-f]{20})/u)?.[1];
  assert.ok(pw && out.includes(origin+'/tk'),'Cannot start isolated preview');
  const profile=await mkdtemp(path.join(base,'paired-'));
  context=await chromium.launchPersistentContext(profile,{
    executablePath:testChromeExecutable(path.resolve(base,'../..')),headless:true,locale:'zh-CN',viewport:{width:1440,height:900},
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+ext,'--load-extension='+ext,'--enable-unsafe-extension-debugging']
  });
  context.setDefaultTimeout(11000);
  const external=[];
  await context.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();external.push(u.origin);return r.abort();});
  const worker=context.serviceWorkers().find(w=>w.url().endsWith('/background.js'))||await context.waitForEvent('serviceworker',{predicate:w=>w.url().endsWith('/background.js')});
  const account=await context.newPage();
  await account.goto(new URL('app.html?view=account',worker.url()).href);
  const form=account.locator('[data-ops-login]');
  await form.locator('[name=origin]').fill(origin);
  await form.locator('[name=username]').fill(user);
  await form.locator('[name=password]').fill(pw);
  await form.locator('button[type=submit]').click();
  try { await account.locator('[data-ops-action=logout]').waitFor(); }
  catch(e){ console.log('Loopback host permission in disposable Chrome',await worker.evaluate(()=>chrome.permissions.contains({origins:['http://127.0.0.1/*']})));throw e; }
  const grants=account.locator('.ops-bindings');
  await grants.locator('li').first().waitFor();
  console.log('Account grants',await grants.locator('li').count());
  assert.match(await grants.innerText(),/在用 7 · 已搁置 1/);
  assert.equal(await grants.locator('li').count(),7);
  assert.equal(await grants.locator('[data-ops-action=unbind]:disabled').count(),7);
  const view=await context.newPage();
  view.on('pageerror',e=>console.log('review page error',e.message));
  await view.goto(new URL('app.html?view=reviews',worker.url()).href);
  const rows=view.locator('.health-shop-row');
  // The shop name belongs to both clients. 北美家居店 is a website-only remark.
  const row=rows.filter({hasText:'野径家居'}),pick=row.locator('[data-health-select]');
  await pick.waitFor();
  console.log('Plugin shops',await rows.count(),await row.innerText());
  assert.equal(await rows.count(),8);
  assert.ok(await view.locator('[data-ops-action=sync]').isDisabled());
  assert.match(await row.innerText(),/差评 101 · 中评 11 · 好评 41/);
  const shot=(page,name)=>page.screenshot({path:path.join(base,'R'+ver+'-pair-'+name+'.png')});
  await shot(view,'plugin');
  const [site]=await Promise.all([context.waitForEvent('page'),account.locator('#workspace-nav [data-nav=operations]').click()]);
  await site.waitForURL(origin+'/**');
  console.log('Opened local site via addon',new URL(site.url()).pathname);
  assert.equal(new URL(site.url()).pathname,'/tk');
  const readStatus=page=>page.evaluate(async()=>(await fetch('/api/v1/overview')).status);
  await site.locator('#workspace:not([hidden]),#login:not([hidden])').first().waitFor();
  assert.equal(await readStatus(site),401);
  if(await site.locator('#guest-login').isVisible()) await site.locator('#guest-login').click();
  if(!await site.locator('#session').isVisible()){
    await site.locator('#login [name=username]').fill(user);
    await site.locator('#login [name=password]').fill(pw);
    await site.locator('#login button[type=submit]').click();
  }
  await site.locator('#session').waitFor();
  const checkHome=async()=>{
    await site.goto(origin+'/tk');
    const pending=site.locator('[data-ops-pending=reviews] strong');
    await pending.waitFor();
    const shops=await site.evaluate(async()=>(await (await fetch('/api/v1/overview')).json()).shops);
    assert.equal(shops.length,8);
    assert.equal(shops.filter(s=>s.shelved).length,1);
    return {shops,unanswered:Number(await pending.innerText())};
  };
  const before=await checkHome();
  console.log('Home pending',before.unanswered);
  assert.equal(before.unanswered,68);
  await shot(site,'dashboard');
  const us=before.shops.find(s=>s.name.includes('野径家居'));
  assert.equal(us.remark,'北美家居店');
  assert.equal(us.region,'US');
  assert.ok((await pick.getAttribute('data-health-select')).includes(us.sellerId));
  assert.equal(us.ignored,false);
  await site.goto(origin+'/tk/health');
  await site.locator('[data-shop-reviews]').filter({hasText:'101 / 153'}).click();
  const drawer=site.locator('dialog.web-reviews');
  await drawer.locator('[data-review-next]').waitFor();
  await drawer.locator('[data-review-tab=unreplied]').click();
  assert.equal(await drawer.locator('footer [role=status]').innerText(),'共 51 条 · 1 / 3');
  await site.keyboard.press('Escape');
  const money=async()=>{
    await site.goto(origin+'/tk/deposits');
    await site.locator('[data-money-mark]').first().waitFor();
    assert.equal(await site.locator('[data-money-mark]').count(),7);
    await site.goto(origin+'/tk/funds');
    await site.locator('.money-stores').waitFor();
    const records=site.locator('.money-stores > table > tbody > tr:not(.money-inline)');
    assert.equal(await records.count(),8);
    return records.allInnerTexts();
  };
  const funds=await money();
  await pick.check();
  await view.locator('[data-health-action=ignore]').click();
  await pick.waitFor({state:'detached'});
  const ignored=await checkHome();
  console.log('After ignoring one shop',ignored.unanswered);
  assert.equal(ignored.unanswered,before.unanswered-51);
  assert.deepEqual(ignored.shops,before.shops.map(s=>s===us?{...s,ignored:true}:s));
  assert.deepEqual(await money(),funds);
  await view.locator('[data-health-filter=ignoreStatus]').selectOption('ignored');
  await pick.check();
  await shot(view,'ignored');
  await view.locator('[data-health-action=restore]').click();
  await pick.waitFor({state:'detached'});
  assert.deepEqual(await checkHome(),before);
  assert.deepEqual(await money(),funds);
  console.log('Review history, funding, restore and pending counts consistent');
  await account.locator('[data-ops-action=logout]').click();
  await account.locator('[data-ops-action=confirm-logout]').click();
  await form.waitFor();
  assert.equal(await form.locator('[name=password]').inputValue(),'');
  await view.reload();
  await view.locator('[data-ops-action=enable]').waitFor();
  assert.equal(await rows.count(),0);
  await site.reload();
  await site.locator('#session').waitFor();
  assert.equal(await readStatus(site),200);
  await site.locator('#session [data-action=logout]').click();
  await site.locator('#login').waitFor();
  assert.equal(await readStatus(site),401);
  const [direct]=await Promise.all([context.waitForEvent('page'),account.locator('[data-ops-action=website]').click()]);
  await direct.locator('#login [name=username]').fill(user);
  await direct.locator('#login [name=password]').fill(pw);
  await direct.locator('#login button[type=submit]').click();
  await direct.locator('#plugin-login-status[data-state=success]').waitFor();
  await account.locator('[data-ops-action=logout]').waitFor();
  await view.reload();
  await pick.waitFor();
  assert.equal(await rows.count(),8);
  assert.deepEqual(await checkHome(),before);
  console.log("Explicit website sign-in handed off to unsigned extension");
  assert.deepEqual(external,[]);
  console.log('Passed extension login, link to bundled site, independent logout, no outside requests.');
}finally{
  if(context)await context.close();
  child.stdin.end('stop\r\n');
  const code=await Promise.race([done,delay(8000,-2,{ref:false})]);
  if(code===-2)child.kill();
  if(code!==0)process.exitCode=1;
}
