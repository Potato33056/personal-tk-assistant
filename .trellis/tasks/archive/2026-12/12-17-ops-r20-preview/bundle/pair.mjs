import {spawn} from 'node:child_process';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {mkdtemp,cp,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';
const base=fileURLToPath(new URL('./check/',import.meta.url));
const origin='http://127.0.0.1:18443',cwd=path.join(base,'Xinggui-R20');
let ext=path.join(base,'manual','dist'),context;
if(process.argv.includes('--pregrant')) {
  const target=await mkdtemp(path.join(base,'loopback-test-'));
  await cp(ext,target,{recursive:true});
  const file=path.join(target,'manifest.json');
  const manifest=JSON.parse(await readFile(file,'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');
  await writeFile(file,JSON.stringify(manifest));
  ext=target;
}
const child=spawn('cmd.exe',['/d','/c','启动本机运营中心.cmd','--no-open'],{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']});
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
  await form.locator('[name=username]').fill('r20-demo');
  await form.locator('[name=password]').fill(pw);
  await form.locator('button[type=submit]').click();
  try { await account.locator('[data-ops-action=logout]').waitFor(); }
  catch(e){ console.log('Loopback host permission in disposable Chrome',await worker.evaluate(()=>chrome.permissions.contains({origins:['http://127.0.0.1/*']})));throw e; }
  const [site]=await Promise.all([context.waitForEvent('page'),account.locator('#workspace-nav [data-nav=operations]').click()]);
  await site.waitForURL(origin+'/**');
  console.log('Opened local site via addon',new URL(site.url()).pathname);
  await site.locator('#workspace:not([hidden]),#login:not([hidden])').first().waitFor();
  if(await site.locator('#guest-login').isVisible()) await site.locator('#guest-login').click();
  if(!await site.locator('#session').isVisible()){
    await site.locator('#login [name=username]').fill('r20-demo');
    await site.locator('#login [name=password]').fill(pw);
    await site.locator('#login button[type=submit]').click();
  }
  await site.locator('#session').waitFor();
  await site.goto(origin+'/tk/funds');
  await site.locator('.money-stores').waitFor();
  await account.locator('[data-ops-action=logout]').click();
  await account.locator('[data-ops-action=confirm-logout]').click();
  await form.waitFor();
  assert.equal(await form.locator('[name=password]').inputValue(),'');
  await site.reload();
  await site.locator('#session').waitFor();
  await site.locator('#session [data-action=logout]').click();
  await site.locator('#login').waitFor();
  const [direct]=await Promise.all([context.waitForEvent('page'),account.locator('[data-ops-action=website]').click()]);
  await direct.locator('#login [name=username]').fill('r20-demo');
  await direct.locator('#login [name=password]').fill(pw);
  await direct.locator('#login button[type=submit]').click();
  await direct.locator('#plugin-login-status[data-state=success]').waitFor();
  await account.locator('[data-ops-action=logout]').waitFor();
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
