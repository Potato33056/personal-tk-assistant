// Portable R33 preview. No installation into a user's browser.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,realpath,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from './node_modules/playwright-core/index.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const preview=resolve(here,'..');
const addon=join(preview,'星轨插件');
const exe=join(here,'chrome-win64','chrome.exe');
const verify=process.argv[2]==='--verify';
const base=join(here,'preview');
const exported=join(preview,'模拟导出');
const origin='http://127.0.0.1:18455';
const jobs=new Set(),errors=[],blocked=[];
let kit,ctx,step='核对本机运行环境';
let finish;
const quitting=new Promise(done=>finish=done);

async function folder(path){
  await mkdir(path,{recursive:true});
  const info=await lstat(path);
  assert.ok(info.isDirectory()&&!info.isSymbolicLink()&&await realpath(path)===path);
}
async function save(download){
  const filename=download.suggestedFilename();
  if(!/^[^<>:"/\\|?*\x00-\x1F]{1,148}\.(?:csv|xlsx|xls|json|txt|png|jpg|jpeg|webp|mp4|webm|zip)$/iu.test(filename)){
    console.error('此文件类型不在模拟导出清单中，未保存。');
    return;
  }
  await folder(exported);
  const local=join(exported,Date.now()+'-'+randomUUID().slice(0,8)+'-'+filename);
  await download.saveAs(local);
  console.log('导出文件已保存在 '+local);
  return local;
}
const saved=[];
const watched=new WeakSet();
function watch(page){
  if(watched.has(page))return;
  watched.add(page);
  page.on('download',d=>{
    const job=save(d).then(v=>saved.push(v)).catch(()=>{
      errors.push('模拟导出未完成');console.error('导出失败，请检查本机体验目录是否可写。');
    }).finally(()=>jobs.delete(job));
    jobs.add(job);
  });
  if(verify)page.on('pageerror',e=>errors.push(e.message.slice(0,140)));
}
async function run(){
  console.log('星轨 0.2.118.33 · 本机模拟。请保留此窗口，使用结束后按回车退出。');
  assert.equal(JSON.parse(await readFile(join(addon,'manifest.json'),'utf8')).version,'0.2.118.33');
  const {launchSuite}=await import(pathToFileURL(join(preview,'程序/preview/operations-service/preview-integrated.mjs')));
  await folder(base);
  step='打开本机模拟库';
  console.log('1/3　正在准备本机模拟数据。首次启动需要一些时间…');
  kit=await launchSuite(base);
  assert.equal(kit.webOrigin,origin);
  step='打开独立测试浏览器';
  console.log('2/3　正在打开独立测试浏览器…');
  // An empty profile path makes Playwright create a disposable profile. Use
  // only the shipped, unchanged extension. No real page permission is granted.
  ctx=await chromium.launchPersistentContext('',{
    executablePath:exe,headless:verify,locale:'zh-CN',viewport:verify?{width:1536,height:960}:null,
    ignoreDefaultArgs:['--disable-extensions'],acceptDownloads:true,
    args:['--disable-background-networking','--disable-sync','--no-proxy-server','--disable-component-update',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+addon,'--load-extension='+addon,...(verify?[]:['--start-maximized'])]
  });
  ctx.setDefaultTimeout(35000);
  ctx.once('close',finish);
  ctx.on('page',watch);
  for(const p of ctx.pages())watch(p);
  await ctx.route(/^https?:/i,r=>{
    const target=new URL(r.request().url());
    if(target.origin===origin)return r.continue();
    blocked.push(target.origin);
    return r.abort();
  });
  if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,ws=>ws.close());
  const service=ctx.serviceWorkers().find(w=>w.url().endsWith('/background.js'))||
    await ctx.waitForEvent('serviceworker',{predicate:w=>w.url().endsWith('/background.js')});
  const deskUrl=new URL('app.html?view=workbench-orders',service.url());
  assert.equal(deskUrl.protocol,'chrome-extension:');
  const web=ctx.pages()[0]||await ctx.newPage();
  step='登录本机模拟店';
  console.log('3/3　正在登录本机模拟店并打开样例订单…');
  await web.goto(origin+'/tk');
  await web.locator('#guest-login').click();
  assert.equal(await web.locator('#login [name=username]').inputValue(),kit.username);
  assert.equal(new URL(web.url()).origin,origin);
  await web.locator('#login [name=password]').fill(kit.password);
  await web.locator('#login button[type=submit]').click();
  await web.locator('#session').waitFor();
  assert.match(await web.locator('#session').innerText(),/本机模拟/);
  await web.locator('.overview-tasks').waitFor();
  step='打开本机模拟订单';
  const desk=await ctx.newPage();
  await desk.goto(deskUrl.href);
  await desk.locator('.dh-desk[aria-busy=false]').waitFor();
  await desk.locator('[data-dh="demo"]').first().click();
  await desk.locator('.dh-desk[aria-busy=false] article').first().waitFor();
  assert.equal(await desk.locator('.dh-desk article').count(),7);
  for(const action of ['auto-save','auto-push'])assert.equal(await desk.locator('[data-dh="'+action+'"]').isChecked(),false);
  // This boot always uses an empty, temporary browser profile. Give only
  // that profile the already signed-in mock website address for the shortcut.
  // No credential, permission or plugin session is transferred.
  assert.equal(kit.username,'xinggui-local');
  assert.equal(new URL(web.url()).origin,origin);
  const ready=await desk.evaluate(async ({origin,username})=>{
    const local=chrome.storage.local;
    const names=await local.getKeys();
    if(names.includes('operationsAccountSession')||names.includes('operationsLoginPreferences'))return false;
    await local.set({operationsLoginPreferences:{origin,username}});
    return true;
  },{origin,username:kit.username});
  assert.equal(ready,true);
  await desk.bringToFront();
  console.log('已打开同一窗口的两个标签页。');
  console.log('第一个是运营中心，已登录本机模拟店。第二个是商品工作台，有 7 张示例订单，两个自动开关均关闭。');
  console.log('工作台左侧「TK运营中心」可直接打开同一模拟网页。网页和插件账号独立，未授予插件额外权限。');
  console.log('双行旧单和尾号 -07 的订单可在「旧订单匹配练习.html」单独练习，也可以先看「旧订单三步图解.html」。');
  console.log('请在本机模拟中试用，无需授权、连接多鸿或输入任何真实资料。');
  console.log('运营中心保留本机模拟数据，订单演练和浏览器配置仅本次有效。导出在启动脚本旁边的「模拟导出」文件夹。');
  if(verify){
    const init=async()=>desk.evaluate(async()=>{
      const local=chrome.storage.local;
      return {login:(await local.get('operationsLoginPreferences')).operationsLoginPreferences,
        session:(await local.getKeys()).includes('operationsAccountSession'),
        grant:await chrome.permissions.contains({origins:['http://127.0.0.1/*']})};
    });
    const expected={login:{origin,username:kit.username},session:false,grant:false};
    assert.deepEqual(await init(),expected);
    const openTab=async (callback,path)=>{
      const event=ctx.waitForEvent('page');
      await callback();
      const p=await event;
      await p.waitForURL(origin+path);
      return p;
    };
    const visit=()=>desk.locator('[data-nav=operations]').first().click();
    const home=await openTab(visit,'/tk');
    await home.locator('.overview-tasks').waitFor();
    assert.match(await home.locator('#session').innerText(),/本机模拟/);
    await home.close();
    const products=await openTab(()=>desk.evaluate(async()=>{
      const workspace=await import(chrome.runtime.getURL('operations-workspace.js'));
      await workspace.openOperationsWebsite('products');
    }),'/tk/products');
    await products.locator('.catalog-table tbody tr').first().waitFor();
    assert.match(await products.locator('#session').innerText(),/本机模拟/);
    await products.close();
    assert.equal(await desk.locator('.dh-desk article').count(),7);
    const account=await ctx.newPage();
    await account.goto(new URL('app.html?view=account',desk.url()).href);
    await account.locator('[data-ops-login]').waitFor();
    for(const [field,value] of Object.entries({...expected.login,password:''})){
      assert.equal(await account.locator('[data-ops-login] [name="'+field+'"]').inputValue(),value);
    }
    assert.ok(await account.locator('[data-ops-action=website]').isVisible());
    await account.close();
    assert.deepEqual(await init(),expected);
    console.log('Verified desk link, website and product view, optional login, no device session or new host grant.');
    await desk.screenshot({path:join(base,'商品工作台.png'),animations:'disabled'});
    await web.screenshot({path:join(base,'运营中心.png'),animations:'disabled'});
    await web.goto(origin+'/tk/funds');
    await web.locator('.money-stores').first().waitFor();
    await Promise.all([web.waitForEvent('download'),web.locator('[data-read-csv]').press('Enter')]);
    await Promise.all([...jobs]);
    assert.equal(saved.length,1);
    assert.ok(saved[0].endsWith('星轨样表-在途资金.csv'));
    assert.ok((await readFile(saved[0])).length>100);
    await web.locator('#session [data-action=logout]').click();
    await web.locator('#login').waitFor();
    const guest=await openTab(visit,'/tk');
    await guest.locator('#guest-login').waitFor();
    assert.equal(await guest.locator('#session').isVisible(),false);
    assert.deepEqual(await init(),expected);
    await guest.close();
    console.log('Verified public view after logout.');
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    console.log('Verified R33 web, 7 local orders, two disabled switches, exported file, outside 0.',{first:kit.first});
    await ctx.close();
    await quitting;
  }else{
    console.log('如在网页退出过登录，请关掉本次体验后重新双击启动。');
    console.log('关闭整个测试浏览器或在此按回车即可结束。');
    process.stdin.once('data',finish);
    await quitting;
  }
}
for(const s of ['SIGINT','SIGTERM','SIGBREAK'])process.once(s,finish);
try{
  await run();
}catch(e){
  if(verify)console.error(e.name,e.code||'',e.message.slice(0,400));
  if(e.code==='EADDRINUSE')console.error('已有本机运营中心占用 18455，请切回原窗口，或先在原启动窗口按回车退出。');
  else console.error(step+'未完成。请保留当前目录，确认整包已解压到有写入权限的新目录。也可进入「程序」单独启动运营中心。');
  process.exitCode=1;
}finally{
  process.stdin.pause();
  await Promise.allSettled([...jobs]);
  try{await ctx?.close();}finally{await kit?.close();}
  console.log('已退出本机体验。');
}
