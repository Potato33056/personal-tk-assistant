import assert from 'node:assert/strict';
import path from 'node:path';
import {cp,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium,testChromeExecutable} from '../../../tests/browser-runtime.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
const {origin,username,password}=JSON.parse(await readFile(path.join(here,'private-host.json'),'utf8'));
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d{4,5}$/);
assert.equal(username,'r29-lan-test');
const log=await readFile(path.join(here,'pair','observations.jsonl'),'utf8');
const passed=log.trim().split('\n').map(s=>JSON.parse(s)).find(r=>r.event==='short_pass');
assert.ok(passed);
const output=await mkdtemp(path.join(here,'ui-'));
const ext=path.join(output,'addon');
const joined=process.argv[2];
if(joined)assert.match(joined,/^joint[0-9]+$/);
await cp(joined?path.resolve(here,'../../ops-1218-integrated',joined,'check/Xinggui/星轨插件'):path.resolve(here,'../check/manual/dist'),ext,{recursive:true});
const file=path.join(ext,'manifest.json');
const manifest=JSON.parse(await readFile(file,'utf8'));
assert.equal(manifest.version,joined?'0.2.118.30':'0.2.118.29');
manifest.host_permissions.push('http://127.0.0.1/*');
await writeFile(file,JSON.stringify(manifest));
const ctx=await chromium.launchPersistentContext('',{headless:true,locale:'zh-CN',
  viewport:{width:1536,height:960},executablePath:testChromeExecutable(path.resolve(here,'../..')),
  ignoreDefaultArgs:['--disable-extensions'],args:['--disable-background-networking','--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-extensions-except='+ext,'--load-extension='+ext,'--enable-unsafe-extension-debugging']});
const history=[],external=[],failures=[];
ctx.setDefaultTimeout(40000);
let reset;
try{
  await ctx.route(/^https?:/,r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    external.push(new URL(r.request().url()).origin);return r.abort();
  });
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const app=async view=>{
    const p=await ctx.newPage();p.on('pageerror',e=>failures.push(e.message));
    await p.goto(new URL('app.html?view='+view,worker.url()).href);return p;
  };
  const account=await app('account');
  const login=async(form,extension)=>{
    if(extension)await form.locator('[name=origin]').fill(origin);
    await form.locator('[name=username]').fill(username);await form.locator('[name=password]').fill(password);
    await form.locator('button[type=submit]').click();
  };
  await login(account.locator('[data-ops-login]'),true);
  await account.locator('[data-ops-action=logout]').waitFor();
  await account.locator('.ops-bindings li').first().waitFor();
  assert.equal(await account.locator('.ops-bindings li').count(),4);
  console.log('Actual account page: 4 bindings');
  if(joined){
    await account.locator('[data-nav="workbench-orders"]').click();
    await account.locator('.dh-desk h1').filter({hasText:'订单匹配与推单'}).waitFor();
    await account.screenshot({path:path.join(output,'workbench.png')});
    console.log('Order workbench in the same extension');
  }
  const view=await app('reviews');
  const web=await ctx.newPage();
  await web.goto(origin+'/tk');
  await web.locator('#guest-login').click();
  await login(web.locator('#login'),false);
  await web.locator('#session').waitFor();
  const data=()=>web.evaluate(async()=>{const r=await fetch('/api/v1/overview');if(!r.ok)throw new Error('web expired');return await r.json();});
  const base=await data();
  const values=v=>[v.bindings.length,v.shops.length,...v.shops.map(s=>[s.region,s.snapshot.score.value,s.snapshot.score.observedAt]).sort().flatMap(r=>r.slice(1))];
  assert.deepEqual(values(base),passed.values);
  assert.ok(base.shops.every(s=>!s.ignored));
  const check=async(action,expected)=>{
    const current=await data();
    assert.deepEqual(values(current),passed.values);
    assert.deepEqual(current.shops.filter(s=>s.ignored).map(s=>s.region).sort(),expected);
    history.push({at:Date.now(),action,ignored:expected,values:values(current)});
    console.log(action,expected,values(current).slice(0,2));
  };
  const selected=async regions=>{
    for(const region of regions){
      const item=view.locator('.health-shop-row').filter({hasText:'计时模拟店 '+region});
      const box=item.locator('[data-health-select]');await box.check();
    }
  };
  const selection=view.locator('[data-health-filter=ignoreStatus]');
  const rows=view.locator('.health-shop-row');
  const shot=async(name)=>view.screenshot({path:path.join(output,name+'.png')});
  const action=async(k,n)=>{
    const button=view.locator('[data-health-action='+k+']');
    assert.equal(await button.innerText(),(k==='ignore'?'忽略':'移除忽略')+' ('+n+')');
    await shot(k+'-'+n);await button.click();
    await button.waitFor({state:'detached'});
    await view.waitForFunction(()=>document.querySelectorAll('[data-health-select]:checked').length===0);
  };
  await rows.first().waitFor();assert.equal(await rows.count(),5);
  await check('start',[]);
  await web.goto(origin+'/tk/health');
  await web.locator('[data-ops-health]').first().waitFor();
  assert.equal(await web.locator('[data-ops-health]').count(),5);
  await web.screenshot({path:path.join(output,'health.png')});
  await selection.selectOption('all');
  const targets=base.shops.filter(s=>['TH','MY'].includes(s.region)).map(s=>s.key);
  assert.equal(targets.length,2);
  reset=async()=>{
    const current=await data();
    const keys=current.shops.filter(s=>targets.includes(s.key)&&s.ignored).map(s=>s.key);
    if(!keys.length)return;
    const result=await view.evaluate(input=>chrome.runtime.sendMessage(input),
      {type:'OPERATIONS_IGNORE',keys,ignored:false,accountOrigin:origin,accountUsername:username});
    assert.equal(result.ok,true);await check('recovery',[]);
  };
  await selected(['TH']);await action('ignore',1);
  await check('onlyTH',['TH']);
  await selected(['TH','MY']);
  await action('ignore',2);
  await check('mixedTH-MY',['MY','TH']);
  await selection.selectOption('ignored');
  assert.equal(await rows.count(),2);
  await selected(['MY','TH']);await action('restore',2);
  await check('restored',[]);reset=null;
  await selection.selectOption('active');assert.equal(await rows.count(),5);
  await web.reload();await web.locator('[data-ops-health]').first().waitFor();
  assert.equal(await web.locator('[data-ops-health]').count(),5);
  await check('refreshed',[]);
  assert.deepEqual(external,[]);assert.deepEqual(failures,[]);
  await writeFile(path.join(output,'verified.json'),JSON.stringify({version:manifest.version,history,external},null,2));
  console.log('PASS',path.basename(output),manifest.version);
}finally{
  try{if(reset)await reset();}finally{await ctx.close();}
}
