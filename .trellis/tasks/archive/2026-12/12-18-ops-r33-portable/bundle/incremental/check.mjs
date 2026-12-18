// Verify all three historical archives, the download itself, failure, cancellation
// and a second selection. This page has no service or server.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium,testChromeExecutable} from '../../../tests/browser-runtime.mjs';
const here=dirname(fileURLToPath(import.meta.url)), reports=resolve(here,'../..');
const url=pathToFileURL(join(here,'星轨-R32或R31到R33-离线更新.html')).href;
const inputs=[join(reports,'ops-1218-r32/joint1/星轨-0.2.118.32-运营中心与新版商品工作台-离线体验包.zip'),
  join(reports,'ops-1218-r31/joint1/星轨-0.2.118.31-运营中心与新版商品工作台-离线体验包.zip'),
  join(reports,'ops-1218-nav/交付/星轨-R31-离线体验包-含工作台直达.zip')];
const plan=JSON.parse(await readFile(join(here,'plan.json'),'utf8'));
const sha=async file=>{
  const h=createHash('sha256');
  for await(const data of createReadStream(file))h.update(data);
  return h.digest('hex');
};
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
  args:['--no-proxy-server','--disable-sync','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const c=await browser.newContext({offline:true,acceptDownloads:true,serviceWorkers:'block',colorScheme:'dark'});
  const p=await c.newPage(),errors=[],network=[],downloads=[];
  p.setDefaultTimeout(20000);
  p.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))network.push(r.url())});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,120))});
  p.on('download',d=>downloads.push(d.suggestedFilename()));
  await c.route(/^https?:/,r=>{network.push(r.request().url());return r.abort()});
  const fit=async()=>{
    const over=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('section,details,aside,main,.row,.options,.actions,ol')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.tagName));
    assert.deepEqual(over,[]);assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  };
  const appearance=()=>p.evaluate(()=>[document.documentElement.dataset.xgTheme,document.documentElement.dataset.xgDensity]);
  const choose=async name=>{
    const selected=p.waitForEvent('filechooser');
    await p.locator('#choose').click();
    await (await selected).setFiles(name);
  };
  const idle=async()=>{
    assert.equal(await p.locator('#save').isVisible(),false);
    assert.equal(await p.locator('#save').getAttribute('href'),null);
    assert.equal(await p.locator('#choose').isEnabled(),true);
    assert.equal(downloads.length,0);
  };
  const shot=name=>p.screenshot({path:join(here,name+'.png'),fullPage:true});
  await p.goto(url);
  assert.deepEqual(await appearance(),['light','standard']);
  await p.locator('summary').click();
  for(const width of [1440,1080,720,390,320]){
    await p.setViewportSize({width,height:840});
    await fit();
  }
  await p.locator('summary').click();
  await choose({name:'不完整包.zip',mimeType:'application/zip',buffer:Buffer.from('PK')});
  await p.locator('#status[data-kind=error]').waitFor();
  await fit();await idle();
  await p.evaluate(size=>{
    const file=new File(['changed data'], 'changed.zip');
    Object.defineProperty(file,'size',{value:size});
    const input=document.getElementById('zip');
    Object.defineProperty(input,'files',{configurable:true,value:[file]});
    input.dispatchEvent(new Event('change'));
    delete input.files;
  },plan.sources[0].bytes);
  await p.locator('#status[data-kind=error]').waitFor();await idle();
  await choose(inputs[0]);
  await p.locator('#cancel').click();
  await p.getByText('已停止核对',{exact:true}).waitFor();await idle();
  console.log('Wrong length, incorrect content, cancellation and no write verified.');
  assert.equal(inputs.length,plan.sources.length);
  for (const i of inputs.keys()){
    const width=[1440,390,1024][i];
    await p.emulateMedia({colorScheme:'dark'});
    await p.setViewportSize({width,height:i===0?930:844});
    await choose(inputs[i]);
    await p.selectOption('#density',i===0?'standard':'compact');
    await p.selectOption('#theme',i===0?'light':'system');
    assert.deepEqual(await appearance(),i===0?['light','standard']:['dark','compact']);
    await p.locator('#save').waitFor({timeout:240000});
    assert.equal(await p.locator('#pct').innerText(),'100%');
    assert.ok(await p.locator('#pct').evaluate(e=>e.clientHeight<=Math.ceil(parseFloat(getComputedStyle(e).lineHeight))+1));
    await p.locator('summary').click();
    await p.locator('#digest').waitFor();
    assert.equal(await p.locator('#digest').innerText(),plan.output.sha);
    await fit();await shot('ready-'+width);
    await p.locator('summary').click();
    if(i){
      await p.setViewportSize({width:320,height:700});
      await p.emulateMedia({colorScheme:'light'});
      await p.locator('html[data-xg-theme=light]').waitFor();
      await fit();
    }
    const pending=p.waitForEvent('download',{timeout:120000});
    await p.locator('#save').click();
    const file=await pending;
    assert.equal(file.suggestedFilename(),plan.filename);
    const path=await file.path();
    assert.equal((await stat(path)).size,plan.output.bytes);
    assert.equal(await sha(path),plan.output.sha);
    assert.equal(await sha(inputs[i]),plan.sources[i].sha);
    console.log('PASS',i,plan.output.bytes,plan.output.sha);
  }
  assert.deepEqual(downloads,inputs.map(()=>plan.filename));
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  await fit();
  await c.close();
  console.log('All three independent ZIPs correct. External requests 0.');
}finally{await browser.close()}
