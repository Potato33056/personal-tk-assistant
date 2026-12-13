// Mount the real ERP panel. Only the extension transport and its account data are simulated.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='https://task-history.invalid',reports=path.resolve('reports');
await fs.mkdir(reports,{recursive:true});
function fixture(){
  const updatedAt=Date.parse('2026-12-12T17:18:00+08:00');
  const account={accountId:'fixture-mx',accountName:'墨西哥模拟账号',identityKnown:true,connected:true};
  const rows=['collect','edit','publish','collect_edit','edit'].map((workflow,i)=>({
    id:'MX-1212-0'+(5-i),workflow,accountId:account.accountId,quantity:i===0?3:8,remaining:0,
    status:'finished',stageKey:workflow==='publish'?'publication':'save',updatedAt:updatedAt-600000*i,
    progress:{processed:8,succeeded:8,review:0,skipped:0}
  }));
  Object.assign(rows[0],{status:'incomplete',stageKey:'collect_wait',collectionClosed:true,
    collectionAwaitingSince:Date.now()-15000,progress:{selected:3,processed:3,succeeded:2,collection:{verified:2}},
    collectionQuota:{target:3,success:2,shortfall:1,allocating:1,active:0,claim:0,failed:0,available:0,unknown:0},
    collectionReadback:{at:updatedAt,sid:'81001207',message:'已核验 TikTok 入箱'}});
  Object.assign(rows[2],{status:'interrupted',progress:{processed:8,succeeded:7,review:1},note:'请先核对上架结果。'});
  Object.assign(rows[3],{status:'waiting_verification',waiting:{site:'SHEIN',sourceId:'81001208'},remaining:6,progress:{processed:2,succeeded:2}});
  Object.assign(rows[4],{status:'paused',remaining:3,progress:{processed:5,succeeded:5}});
  const next=[{...rows[1],id:'MX-1211-01',status:'blocked',pending:{kind:'ai',id:'call-1'}}];
  for(let i=0;i<15;i++)rows.push({...rows[0],id:'MX-1211-'+(16-i),updatedAt:updatedAt-86400000-600000*i,
    status:'finished',collectionQuota:{...rows[0].collectionQuota,success:3,shortfall:0,allocating:0}});
  const state=self.historyFixture={rows,reads:[],records:[],unexpected:[],controls:[]};
  const success=data=>({ok:true,data:structuredClone(data)});
  const values={},listeners=new Set();
  const area={get:async()=>structuredClone(values),set:async patch=>{
    const changes={};
    for(const [key,value] of Object.entries(patch)){
      if(!['xinggui.ui.theme','xinggui.ui.density','miaoshouNavCollapsed'].includes(key))state.unexpected.push(key);
      changes[key]={oldValue:values[key],newValue:value};values[key]=value;
    }
    for(const listener of listeners)listener(changes,'local');
  }};
  async function sendMessage({type,action,payload,options}){
    if(type==='CONTEXT')return success({connected:true,platform:'miaoshou',epoch:1,url:'https://erp.91miaoshou.com/tiktok/collect_box'});
    if(type==='PANEL_STATE')return success(null);
    if(type==='MIAOSHOU_PAGE_REQUEST'){
      if(options.action==='list')return success({products:[],total:0});
      if(options.action==='state')return success({account,groups:[],shops:[]});
    }
    if(type==='WORKBENCH'&&action==='state'){
      const {view,page}=payload.query;
      state.reads.push([view,page]);
      return success({connection:{erp:account,source:{connected:true}},products:[],settings:{},
        counts:{all:35,collected:7,ready:12,review:2,published:14},
        runs:page===2?next:rows,currentRun:rows[0],runPageInfo:{page,pages:2,total:21},
        pageInfo:{page:1,pages:1,total:0,pageSize:20}});
    }
    if(type==='WORKBENCH'&&action==='records'){
      state.records.push(payload);
      const run=rows.concat(next).find(row=>row.id===payload.runId);
      return success({run,events:[{at:updatedAt,message:'已核验模拟商品'}],calls:[],items:[
        {sid:'81001207',title:'波纹防摔手机壳',outcome:'success',collectionSlot:'success',erpId:'360810007'},
        {sid:'81001209',title:'透明星光手机壳',collectionSlot:'allocating',collectionPending:true,collectionStartedAt:run.collectionAwaitingSince}
      ]});
    }
    if(type==='WORKBENCH'&&action==='control'&&payload.command==='resume'){
      state.controls.push(payload);return success({});
    }
    state.unexpected.push([type,action||options?.action]);return {ok:false,error:'Unexpected fixture request'};
  }
  self.chrome={
    runtime:{id:'history-fixture',getURL:file=>location.origin+'/'+file,getManifest:()=>({version:'0.2.118'}),onMessage:{addListener(){}},sendMessage},
    storage:{local:area,session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}
  };
}
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const errors=[];
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(fixture);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET'){errors.push(url.href);return route.abort();}
    if(!/^\/[a-z0-9-]+\.(js|css|html|json)$/.test(url.pathname))return route.fulfill({status:404});
    return route.fulfill({path:path.resolve('src',url.pathname.slice(1))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/app.html?panel=history-fixture');
  await page.locator('[data-nav=workbench-tasks]').click();
  const list=page.locator('[data-wb=tasks]'),detail=page.locator('[data-wb=current-task]');
  const action=name=>page.locator('[data-wb-action="'+name+'"]');
  const select=id=>list.locator('[data-wb-action=inspect-run][data-id="'+id+'"]');
  const filter=page.locator('[data-wb=batch-filter]');
  async function theme(value,density='standard'){
    await page.evaluate(async ({value,density})=>{
      const before=historyFixture.reads.length;
      await chrome.storage.local.set({'xinggui.ui.theme':value,'xinggui.ui.density':density});
      if(historyFixture.reads.length!==before)throw Error('Theme switch caused a workbench read');
    },{value,density});
    await page.locator('html[data-xg-theme="'+value+'"][data-xg-density="'+density+'"]').waitFor({state:'attached'});
  }
  async function fits(){
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.wb-records,.wb-task-split,.wb-history,[data-wb=tasks],.wb-current-task')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(overflow,[]);
  }
  await select('MX-1212-05').waitFor();
  assert.equal(await select('MX-1212-05').getAttribute('aria-pressed'),'true');
  assert.equal(await detail.locator('.wb-state').innerText(),'等待入箱核验');
  assert.equal(await detail.locator('progress').getAttribute('value'),'2');
  assert.equal(await detail.locator('progress').getAttribute('max'),'3');
  assert.match(await detail.innerText(),/请勿重复采集/);
  for(const value of ['light','dark']){
    await theme(value);await fits();await page.mouse.move(2,2);
    await page.screenshot({path:path.join(reports,'workbench-tasks-'+value+'.png'),animations:'disabled'});
  }
  await select('MX-1212-03').focus();await page.keyboard.press('Enter');
  assert.match(await detail.innerText(),/MX-1212-03/);
  assert.ok(await select('MX-1212-03').evaluate(n=>n===document.activeElement));
  await filter.selectOption('edit');
  assert.equal(await list.locator('tr').count(),2);
  assert.match(await detail.innerText(),/MX-1212-04/);
  await select('MX-1212-01').click();await theme('light','compact');
  assert.equal(await filter.inputValue(),'edit');
  assert.match(await detail.innerText(),/MX-1212-01/);
  await detail.getByRole('button',{name:'继续',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>historyFixture.controls),[{runId:'MX-1212-01',command:'resume'}]);
  await filter.selectOption('collect_edit');
  assert.match(await detail.innerText(),/等待你完成安全验证/);
  for(const label of ['去验证','验证完成，继续','停止任务'])await list.getByRole('button',{name:label,exact:true}).waitFor();
  await action('task-next').click();await list.getByText('本页没有匹配的批次').waitFor();
  assert.equal(await detail.innerText(),'');
  await filter.selectOption('all');await list.getByText('核对 AI 请求').waitFor();
  assert.match(await detail.innerText(),/MX-1211-01/);
  await action('task-previous').click();await select('MX-1212-05').waitFor();
  await select('MX-1212-05').click();
  assert.deepEqual(await page.evaluate(()=>historyFixture.records),[]);
  await detail.getByRole('button',{name:'任务详情'}).click();
  await page.locator('.wb-task-pending').getByText('透明星光手机壳').waitFor();
  await page.locator('[data-wb-section=processed] summary').click();
  await page.getByText(/妙手 ID 360810007/).waitFor();
  await page.locator('[data-wb-section=logs] summary').click();
  await page.getByText('已核验模拟商品').waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>historyFixture.records.map(v=>v.runId)),['MX-1212-05']);
  for(const width of [1366,1024,768,390,320]){
    await page.setViewportSize({width,height:768});
    await theme(width===768?'light':'dark',width===1366?'compact':'standard');
    if(await action('back-to-batches').isVisible())await action('back-to-batches').click();
    await fits();
    await select('MX-1212-02').click();await detail.waitFor();await fits();
    if(width<=768){
      assert.equal(await list.isVisible(),false);
      await action('back-to-batches').click();await list.waitFor();
      assert.equal(await select('MX-1212-02').getAttribute('aria-pressed'),'true');
    }
  }
  assert.deepEqual(await page.evaluate(()=>historyFixture.unexpected),[]);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,views:['workbench-tasks'],themes:['light','dark'],widths:[1440,1366,1024,768,390,320],simulated:true,externalRequests:0}));
}finally{await browser.close();}
