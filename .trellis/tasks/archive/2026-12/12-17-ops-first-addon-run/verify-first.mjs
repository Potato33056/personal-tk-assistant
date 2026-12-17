// Run from an isolated folder under reports, with the matching test build at check/manual/dist.
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {mkdtemp,readFile,writeFile,cp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

const base=fileURLToPath(new URL('./check/',import.meta.url));
let ext=path.join(base,'manual','dist');
const manifest=JSON.parse(await readFile(path.join(ext,'manifest.json'),'utf8'));
const loopback='http://127.0.0.1/*';
assert.ok(['0.2.118.19','0.2.118.20'].includes(manifest.version));
assert.ok(manifest.optional_host_permissions.includes(loopback));
assert.ok(!manifest.host_permissions.includes(loopback));
const tabs=process.argv.includes('--tabs');
const incoming=[],users=[];
let release;
const gate=new Promise(resolve=>{release=resolve;});
if(tabs) {
  const copy=await mkdtemp(path.join(base,'tabs-loopback-'));
  await cp(ext,copy,{recursive:true});
  manifest.host_permissions.push(loopback);
  await writeFile(path.join(copy,'manifest.json'),JSON.stringify(manifest));
  ext=copy;
}
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1').pathname;
  incoming.push([req.method,url]);
  if(tabs&&url.startsWith('/api/v1/device/')){
    let data={shops:[],bindings:[],healthEnabled:false};
    if(url.endsWith('/login')){
      let body='';
      for await(const part of req)body+=part;
      const {username}=JSON.parse(body);
      users.push(username);
      data={username,credential:randomBytes(16).toString('hex')};
      if(users.length===1)await gate;
    }else req.resume();
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(data));
    return;
  }
  req.resume();
  res.writeHead(401,{'Content-Type':'application/json'});
  res.end(JSON.stringify({error:'独立模拟服务没有开放登录。'}));
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let context;
try {
  const profile=await mkdtemp(path.join(base,'first-permission-'));
  context=await chromium.launchPersistentContext(profile,{
    executablePath:testChromeExecutable(path.resolve(base,'../..')),headless:true,locale:'zh-CN',viewport:{width:1366,height:850},
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+ext,'--load-extension='+ext,'--enable-unsafe-extension-debugging']
  });
  context.setDefaultTimeout(20000);
  const external=[];
  await context.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();external.push(u.origin);return r.abort();});
  const worker=context.serviceWorkers().find(w=>w.url().endsWith('/background.js'))||await context.waitForEvent('serviceworker',{predicate:w=>w.url().endsWith('/background.js')});
  const accountURL=new URL('app.html?view=account',worker.url()).href;
  const allowed=page=>page.evaluate(pattern=>chrome.permissions.contains({origins:[pattern]}),origin+'/*');
  const open=async()=>{
    const page=await context.newPage();
    await page.goto(accountURL);
    const form=page.locator('[data-ops-login]');
    await form.waitFor();
    assert.equal(await form.locator('[name=password]').inputValue(),'');
    return {page,form};
  };
  if(tabs)await checkTabs(context,open,allowed,users,origin,release);
  else {
  const {page,form}=await open();
  assert.equal(await allowed(page),false);
  assert.equal(await form.locator('[name=origin]').inputValue(),'');
  await form.locator('[name=origin]').fill(origin);
  await form.locator('[name=username]').fill('first-install-sample');
  await form.locator('[name=password]').fill(randomBytes(12).toString('hex'));
  await form.locator('button[type=submit]').click();
  await delay(1400);
  assert.equal(await form.locator('[name=password]').inputValue(),'');
  const info=async()=>({allowed:await allowed(page),ready:await form.locator('button[type=submit]').isEnabled(),notice:await page.locator('[data-ops-status]').allTextContents(),incoming});
  console.log('First request',await info());
  const pending=await info();
  assert.equal(pending.allowed,false);
  assert.equal(pending.ready,false);
  assert.match(pending.notice.join(''),/浏览器中确认访问权限/);
  assert.equal(await form.locator('button[type=submit]').innerText(),'等待授权…');
  await page.screenshot({path:path.join(base,'first-permission.png')});
  await page.keyboard.press('Escape');
  await delay(600);
  console.log('After escape',await info());
  await page.close();
  const again=await open();
  console.log('Reopened',await allowed(again.page),await again.form.locator('button[type=submit]').isEnabled());
  assert.ok(await again.form.locator('button[type=submit]').isEnabled());
  assert.equal(await allowed(again.page),false);
  assert.deepEqual(incoming,[]);
  }
  assert.deepEqual(external,[]);
} finally {
  release();
  await context?.close();
  server.closeAllConnections();
  server.close();
}

async function checkTabs(context,open,allowed,users,origin,release) {
  const signIn=async({form},name,website=false)=>{
    await form.locator('[name=origin]').fill(origin);
    await form.locator('[name=username]').fill(name);
    await form.locator('[name=password]').fill(randomBytes(12).toString('hex'));
    await form.locator(website?'[data-ops-action=website]':'button[type=submit]').click();
  };
  const defer=async(tab,website=false)=>{
    // The two test pages own distinct fake prompts. Login, storage events and
    // the background worker use the unmodified production code.
    await tab.page.evaluate(()=>{
      window.submitted=[];
      const send=chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage=(request,...rest)=>{
        if(['OPERATIONS_LOGIN','OPERATIONS_OPEN_LOGIN'].includes(request.type))window.submitted.push(request.type);
        return send(request,...rest);
      };
      chrome.permissions.request=()=>new Promise(resolve=>{window.reply=()=>resolve(true);});
    });
    await signIn(tab,'previous-account',website);
    await tab.form.getByText('等待授权…',{exact:true}).waitFor();
    assert.equal(await tab.form.locator('[name=password]').inputValue(),'');
  };
  const finish=async tab=>{
    await tab.page.evaluate(()=>window.reply());
    await tab.page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
    assert.deepEqual(await tab.page.evaluate(()=>window.submitted),[]);
  };
  const checkUser=async tab=>{
    await tab.page.locator('.ops-profile dd').filter({hasText:'fresh-account'}).waitFor();
  };
  const a=await open(),b=await open(),c=await open(),d=await open();
  assert.ok(await allowed(b.page));
  await defer(a);
  await defer(c,true);
  assert.deepEqual(users,[]);
  await signIn(b,'fresh-account');
  for(let i=0;i<100&&!users.length;i++)await delay(50);
  assert.deepEqual(users,['fresh-account']);
  // Hold the first reply while D submits a different account and joins the lock.
  await signIn(d,'queued-account');
  await d.form.getByText('登录中…',{exact:true}).waitFor();
  await d.page.waitForFunction(async()=>(await navigator.locks.query()).pending.some(lock=>lock.name==='operations-account-auth'));
  release();
  await Promise.all([a,b,c,d].map(checkUser));
  const count=context.pages().length;
  await finish(a);
  assert.deepEqual(users,['fresh-account']);
  await b.page.locator('[data-ops-action=logout]').click();
  await b.page.locator('[data-ops-action=confirm-logout]').click();
  await Promise.all([a,b,c,d].map(t=>t.form.waitFor()));
  await finish(c);
  assert.equal(context.pages().length,count);
  assert.deepEqual(users,['fresh-account']);
  assert.ok(await a.form.locator('button[type=submit]').isEnabled());
  assert.ok(await c.form.locator('[data-ops-action=website]').isEnabled());
  assert.equal(await b.page.evaluate(async()=>Boolean((await chrome.storage.local.get('operationsAccountSession')).operationsAccountSession)),false);
  console.log('Four account pages: queued sign-in, delayed direct and website responses, logout. Login requests:',users.length);
}
