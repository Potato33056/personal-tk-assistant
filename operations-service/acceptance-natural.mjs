// Short preflight by default. --natural also waits for the unmodified 900-minute
// Chrome alarms. No time travel, remote device option or real merchant traffic.
// --five runs the separate shared-account concurrency test on this computer.
// --account-ui exercises the personal-center forms in each temporary profile.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {HEALTH_SYNC_INTERVAL} from '../src/operations-model.js';
import {createOperationsService} from './server.mjs';
import {checkFiveProfiles} from '../tests/operations-five-profiles.mjs';

const natural=process.argv.includes('--natural');
const five=process.argv.includes('--five');
const accountUI=process.argv.includes('--account-ui');
assert.ok(process.argv.slice(2).every(s=>s==='--natural'||s==='--five'||s==='--account-ui')&&!(natural&&five),
  'Run the two-profile alarm and the five-profile concurrency scenarios separately');
const minute=60_000;
assert.equal(HEALTH_SYNC_INTERVAL,900*minute);
const root=fileURLToPath(new URL('../',import.meta.url));
const reports=path.join(root,'reports');
const executablePath=testChromeExecutable(reports);
await fs.mkdir(reports,{recursive:true});
const directory=await fs.mkdtemp(path.join(reports,'operations-clock-'));
const output=path.join(directory,'result.json');
const account={username:'local-clock',password:randomUUID()};
const devices=[
  {region:'US',id:'9007199254740993001',score:204},
  {region:'TH',id:'9007199254740993002',score:205},
  ...(five?[
    {region:'MY',id:'9007199254740993002',score:206},
    {region:'PH',id:'9007199254740993003',score:207},
    {region:'VN',id:'9007199254740993004',score:208}
  ]:[])
].map(device=>({...device,origin:'https://seller-'+device.region.toLowerCase()+'.tiktok.com'}));
const report={mode:five?'five-profiles':natural?'natural':'preflight',profiles:devices.length,accountUI,
  physicalComputers:1,started:Date.now(),checks:[],events:[]};
const alarm='operations-health-sync';
const record=(type,region='',details={})=>report.events.push({at:Date.now(),type,region,...details});
const count=(type,region)=>report.events.filter(row=>row.type===type && (!region || row.region===region)).length;
async function checkpoint(message) {
  report.checks.push({at:Date.now(),message});
  console.log(new Date().toISOString(),message);
  await fs.writeFile(output,JSON.stringify(report,null,2));
}
async function until(fn,deadline=Date.now()+30_000) {
  do {
    const result=await fn();
    if(result)return result;
    await wait(250);
  }while(Date.now()<deadline);
  throw new Error('Local fixture timeout: '+report.events.slice(-5).map(x=>x.type+':'+x.region).join(', '));
}
const identity='/api/v3/seller/common/get';
const health=['/api/v1/seller/growth_center/shop/violation/records/list','/api/v1/account/ahr/score',
  '/api/v1/review/biz_backend/list','/api/v2/insights/seller/shop/negative/review/stats'];
function reply(d,url,source) {
  const {region,score}=d;
  const id=d.switched?'9007199254740993999':d.id;
  if(url.pathname===identity){
    record('identity',region,{source,switched:!!d.switched});
    return {global_seller:{global_seller_id:String(BigInt(id)+100n),base_region:region},
      seller:{seller_id:id,shop_name:'计时模拟店 '+region,shop_region:region,shop_status:2,seller_type:2}};
  }
  const index=health.indexOf(url.pathname);
  if(index===-1 || url.searchParams.get('oec_seller_id')!==id || d.switched){
    record('unexpected',region,{path:url.pathname});
    return null;
  }
  record('read-'+index,region,{source});
  return [
    {total:1,records:[{record_id:'77112233445566770',create_time:Math.floor(Date.now()/1000),
      static_expression:{type:'模拟违规',reason:region+' 计时复验'}}]},
    {score},
    {total:1,list:[{main_review_id:'7755443322110099',star_level:2,is_replied:false,can_reply:true,review_time:Date.now()-minute,review_text:region+' 模拟差评'}]},
    {segments:[{timed_stats:[{stats:{negative_review_core_total_cnt:1,negative_review_core_total_rate:0.01,
      negative_review_core_product_cnt:1,negative_review_core_service_cnt:0,negative_review_core_other_cnt:0}}]}]}
  ][index];
}

// The test transport lives only in the copy. It is installed on every worker
// startup, so suspending the MV3 background worker cannot drop the isolation.
function installTransport({origin,region,merchant,name}) {
  const local=globalThis.fetch.bind(globalThis);
  const fixture=origin+'/__clock/'+region;
  const send=path=>local(fixture+path,{credentials:'omit',redirect:'error'});
  chrome.alarms.onAlarm.addListener(event=>{
    if(event.name===name)void send('/alarm');
  });
  globalThis.fetch=(input,options)=>{
    const url=new URL(typeof input==='string'?input:input.url || input);
    if(url.origin===origin || url.protocol==='chrome-extension:')return local(input,options);
    if(url.origin===merchant) {
      const seller=url.searchParams.get('oec_seller_id') || '';
      return send(url.pathname+'?oec_seller_id='+encodeURIComponent(seller));
    }
    throw new Error('Only isolated fixture requests are allowed.');
  };
}

const db=new PGlite();
let service,origin;
const listener=createServer((req,res)=>{
  if(!service){res.writeHead(503);res.end();return;}
  const url=new URL(req.url,origin);
  const match=/^\/__clock\/([A-Z]{2})(\/.*)$/.exec(url.pathname);
  if(match){
    const d=devices.find(x=>x.region===match[1]);
    if(!d){res.writeHead(404);return res.end();}
    if(match[2]==='/alarm'){
      record('alarm',d.region);
      res.writeHead(204);
      return res.end();
    }
    url.pathname=match[2];
    const data=reply(d,url,'worker');
    res.writeHead(data?200:400,{'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify({code:data?0:400,data}));
  }
  if(url.pathname.startsWith('/api/v1/device/')){
    res.once('finish',()=>record(req.method+' '+url.pathname.slice(15),'',{status:res.statusCode}));
  }
  service.emit('request',req,res);
});
const contexts=[];
async function setup(d) {
  const dir=path.join(directory,'extension-'+d.region);
  await fs.cp(path.join(root,'src'),dir,{recursive:true});
  await fs.copyFile(path.join(root,'CHANGELOG.md'),path.join(dir,'CHANGELOG.md'));
  const file=path.join(dir,'manifest.json');
  const manifest=JSON.parse(await fs.readFile(file,'utf8'));
  manifest.name='星轨 · 本机计时模拟 '+d.region;
  manifest.host_permissions.push('http://127.0.0.1/*');
  // Only replace the network for simulated merchant requests. Production
  // login, storage, binding, timer, API, and save implementations run as-is.
  const options={origin,region:d.region,merchant:d.origin,name:alarm};
  await fs.writeFile(path.join(dir,'fixture-transport.js'),'('+installTransport.toString()+')('+JSON.stringify(options)+');\n');
  await fs.writeFile(path.join(dir,'fixture-worker.js'),"import './fixture-transport.js';\nimport './background.js';\n");
  manifest.background.service_worker='fixture-worker.js';
  await fs.writeFile(file,JSON.stringify(manifest));
  const context=await chromium.launchPersistentContext('',{executablePath,headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--no-proxy-server','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-extensions-except='+dir,'--load-extension='+dir,'--enable-unsafe-extension-debugging']});
  contexts.push(context);
  context.setDefaultTimeout(20_000);
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin || url.protocol==='chrome-extension:')return route.continue();
    if(url.origin!==d.origin)return route.abort();
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    if(url.pathname==='/product/manage')return route.fulfill({contentType:'text/html',body:'<main>星轨隔离模拟商家</main>'});
    const data=reply(d,url,'page');
    return data?route.fulfill({json:{code:0,data}}):route.abort();
  });
  const worker=context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const control=await context.newPage();
  await control.goto(new URL('app.html?view=account',worker.url()).href);
  await control.evaluate(()=>chrome.storage.local.set({preferences:{view:'violations'}}));
  const send=async(type,details={})=>{
    const result=await control.evaluate(input=>chrome.runtime.sendMessage(input),
      {type:'OPERATIONS_'+type,accountOrigin:origin,accountUsername:account.username,...details});
    assert.equal(result?.ok,true,result?.error || type);
    return result.data;
  };
  const form=control.locator('[data-ops-login]');
  const logout=control.locator('[data-ops-action=logout]');
  const login=async()=>{
    if(!accountUI)return send('LOGIN',{origin,...account});
    await form.waitFor();
    assert.equal(await form.locator('[name=password]').inputValue(),'');
    await form.locator('[name=origin]').fill(origin);
    await form.locator('[name=username]').fill(account.username);
    await form.locator('[name=password]').fill(account.password);
    await form.locator('button[type=submit]').click();
    await logout.waitFor();
    await control.locator('.ops-profile dd').filter({hasText:account.username}).waitFor();
    const session=await send('CONNECTION');
    assert.equal(session.authenticated,true);
    assert.equal(session.origin,origin);
    assert.equal(session.username,account.username);
  };
  const times=()=>control.evaluate(async name=>{
    const data=await chrome.storage.local.get(null);
    const setting=Object.entries(data).find(([key])=>key.startsWith('operationsHealth:'))?.[1];
    const clock=Object.entries(data).find(([key])=>key.startsWith('operationsSync:'))?.[1];
    const scheduled=await chrome.alarms.get(name);
    return {checkedAt:setting?.checkedAt,nextSyncAt:clock?.nextSyncAt,lastSentAt:clock?.lastSentAt,
      alarmAt:scheduled?.scheduledTime,period:scheduled?.periodInMinutes};
  },alarm);
  const visit=async()=>{
    const before=count('identity',d.region);
    const page=await context.newPage();
    await page.goto(d.origin+'/product/manage');
    await page.locator('#tk-personal-page-root [data-open-main]').waitFor();
    await until(()=>count('identity',d.region)>before);
    return page;
  };
  await login();
  if(d===devices[0])await send('HEALTH',{enabled:true});
  const page=await visit();
  await page.locator('#tk-personal-page-root [data-open-main]').click();
  const frame=page.frameLocator('iframe[src*="app.html"]');
  await frame.locator('#workspace-nav [data-nav=violations]').click();
  await frame.locator('[data-ops-action=sync]').click();
  await frame.getByRole('dialog').getByRole('button',{name:'确认绑定',exact:true}).click();
  await frame.getByRole('status').filter({hasText:'当前店铺已同步，违规记录 1 条'}).waitFor();
  await page.close();
  const initial=await times();
  assert.equal(initial.period,900);
  assert.ok(initial.nextSyncAt>Date.now() && initial.lastSentAt && initial.checkedAt);
  // A new login schedules its own regular alarm. Give it a margin after
  // binding, so the first periodic check occurs beyond this site's due time.
  if(accountUI){
    await logout.click();
    await control.locator('[data-ops-action=confirm-logout]').click();
    await form.waitFor();
    assert.equal((await send('CONNECTION')).authenticated,false);
    assert.equal(await form.locator('[name=password]').inputValue(),'');
  }else await send('LOGOUT');
  return {visit,times,send,login,d,initial};
}

async function resume(station) {
  const {login,times,initial,visit,d}=station;
  await login();
  const resumed=await times();
  assert.equal(resumed.nextSyncAt,initial.nextSyncAt);
  assert.equal(resumed.lastSentAt,initial.lastSentAt);
  assert.ok(resumed.alarmAt>initial.nextSyncAt);
  assert.equal(resumed.period,900);
  const seen=await visit();
  await wait(1200);
  await seen.close();
  assert.equal(count('read-0',d.region),1);
  station.initial=await times();
}

async function saved() {
  const {rows}=await db.query('SELECT region,sync_sequence,started_at,finished_at,snapshot FROM operations_shops ORDER BY region');
  return Object.fromEntries(rows.map(({region,sync_sequence,started_at,finished_at,snapshot})=>
    [region,{sequence:Number(sync_sequence),startedAt:Number(started_at),finishedAt:Number(finished_at),score:snapshot.score?.value,
      times:['violations','reviews','stats','score'].map(k=>snapshot[k]?.observedAt)}]));
}
function checkReads(d,n) {
  for(let i=0;i<health.length;i++)assert.equal(count('read-'+i,d.region),n,d.region+' section '+i);
  assert.deepEqual(report.events.filter(e=>e.type==='unexpected'),[]);
}
async function naturalChecks(stations,before) {
  const [a,b]=stations;
  const pauseUntil=async at=>{while(Date.now()<at)await wait(Math.min(at-Date.now(),15*minute));};
  const lastRead=Math.max(...stations.map(s=>s.initial.checkedAt));
  const alarmDue=Math.max(...stations.map(s=>s.initial.alarmAt));
  await pauseUntil(lastRead+360*minute+5000);
  assert.ok(Date.now()<a.initial.nextSyncAt,'Machine suspended beyond the 6-hour checkpoint');
  for(const {visit,times,d,initial} of stations){
    const page=await visit();
    await until(async()=> (await times()).checkedAt>=initial.checkedAt+360*minute);
    await page.close();
    checkReads(d,1);
  }
  assert.deepEqual(await saved(),before);
  b.d.switched=true;
  await checkpoint('6h: enabled setting rechecked in both profiles, no early health read or clock reset');
  await pauseUntil(Math.min(...stations.map(s=>s.initial.nextSyncAt))-minute);
  if(Date.now()<a.initial.nextSyncAt){
    assert.deepEqual(await saved(),before);
    for(const {d} of stations)checkReads(d,1);
    await checkpoint('Before 15h: neither site was read again');
  }
  await pauseUntil(alarmDue);
  const deadline=alarmDue+10*minute;
  await until(()=>count('alarm','US') && count('alarm','TH'),deadline);
  await until(async()=> (await saved()).US.sequence===2 && (await saved()).US.finishedAt>0,deadline);
  await until(()=>report.events.some(e=>e.type==='identity' && e.region==='TH' && e.switched),deadline);
  const after=await saved();
  assert.deepEqual(after.TH,before.TH);
  assert.equal(after.US.score,a.d.score);
  assert.ok(after.US.times.every(t=>t===after.US.finishedAt));
  assert.ok(after.US.startedAt-before.US.startedAt>=HEALTH_SYNC_INTERVAL);
  checkReads(a.d,2);
  checkReads(b.d,1);
  for(const {d,initial} of stations){
    const observed=report.events.filter(e=>e.type==='alarm' && e.region===d.region);
    assert.equal(observed.length,1);
    assert.ok(observed[0].at>=initial.nextSyncAt);
  }
  assert.ok(report.events.some(e=>e.type==='read-0' && e.region==='US' && e.source==='worker'));
  report.afterAlarms=after;
  await checkpoint('15h: closed-tab US alarm saved four sections once, TH identity change preserved all previous values');
  b.d.switched=false;
  const reopened=await b.visit();
  await until(async()=>{const {TH}=await saved();return TH.sequence===2 && TH.finishedAt>0;});
  await reopened.close();
  for(const {visit,d} of stations){
    const repeat=await visit();
    await wait(1500);
    await repeat.close();
    checkReads(d,2);
  }
  const final=await saved();
  assert.deepEqual(final.US,after.US);
  assert.equal(final.TH.sequence,2);
  assert.equal(final.TH.score,b.d.score);
  assert.ok(final.TH.times.every(t=>t===final.TH.finishedAt));
  assert.ok(final.TH.startedAt-before.TH.startedAt>=HEALTH_SYNC_INTERVAL);
  report.final=final;
  await checkpoint('TH reopening with the original seller saved once, immediate reopens did not duplicate either read');
}

try{
  console.log(output);
  await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+listener.address().port;
  service=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true});
  const stations=[];
  for(const d of devices){
    const station=await setup(d);
    stations.push(station);
    if(!five){
      await wait(3000);
      await resume(station);
    }
    checkReads(d,1);
    await checkpoint(d.region+' initial bind, single sync, sign-out'+(five?'':' and sign-in with original interval'));
  }
  if(five){
    await wait(3000);
    await Promise.all(stations.map(resume));
    await checkpoint('Five independent Chrome profiles signed in concurrently and retained their original intervals.');
  }
  const before=await saved();
  assert.deepEqual(Object.keys(before),devices.map(d=>d.region).sort());
  for(const {d,send} of stations){
    assert.equal(before[d.region].sequence,1);
    assert.equal(before[d.region].score,d.score);
    assert.ok(before[d.region].times.every(t=>t===before[d.region].finishedAt));
    assert.equal((await send('OVERVIEW')).shops.length,devices.length);
  }
  for(const station of stations)station.initial=await station.times();
  report.clocks=stations.map(s=>({region:s.d.region,...s.initial}));
  report.before=before;
  if(five)await checkFiveProfiles({stations,before,saved,checkReads,checkpoint,db});
  else await checkpoint('Both profiles share two snapshots. Merchant tabs closed, periodic alarms scheduled at 900 minutes');
  if(natural)await naturalChecks(stations,before);
  if(accountUI){
    const attempts=report.events.filter(e=>e.type==='POST login');
    assert.equal(attempts.length,2*devices.length+(five?1:0));
    assert.ok(attempts.every(e=>e.status===200));
    await checkpoint('Account UI: '+attempts.length+' expected sign-ins, no extra sign-ins or failed submissions');
  }
  report.passed=true;
}catch(error){
  report.error=error.stack;
  throw error;
}finally{
  report.finished=Date.now();
  await fs.writeFile(output,JSON.stringify(report,null,2));
  await Promise.allSettled(contexts.map(c=>c.close()));
  listener.closeAllConnections();
  await new Promise(resolve=>listener.close(resolve));
  await db.close();
}
