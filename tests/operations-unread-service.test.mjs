import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {operationsShopKey} from '../src/operations-model.js';

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const lib of ['pg','@electric-sql/pglite'])requireService.resolve(lib);}
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='Requires operations-service dependencies';}

const shop={bindingKey:'789TH',sellerId:'9007199254740993234',region:'TH',origin:'https://seller-th.tiktok.com'};
const key=operationsShopKey(shop),bindingKey=shop.bindingKey;
const task={task:'customerUnread',unreadVersion:1};
const minute=60000,hour=60*minute;
async function setup(t){
  const {fixture,extension}=await import('../operations-service/acceptance-fixture.mjs');
  let stamp=Date.UTC(2026,11,15);
  const now=()=>stamp;
  const f=await fixture(t,{fixtureMode:false,now});
  const web={...await f.website(),'x-xinggui-unread':'1'};
  const browser=randomUUID(),a=await f.device(browser),b=await f.device();
  const send=async(route,input,headers=a,status=200)=>(await f.request('device/'+route,headers,input,status)).data;
  const view=async route=>(await f.request(route??'overview',web)).data;
  const light=async version=>view('overview?view=customerUnread'+(version?'&version='+version:''));
  const site=async()=> (await view()).shops[0]?.customerUnread;
  const start=(headers=a,extra={})=>send('auto/start',{...task,unreadShop:shop,...extra},headers);
  const ticket=({sequence,autoId})=>({...task,key,bindingKey,sequence,autoId});
  const finish=(lease,data,headers=a,status=200)=>send('auto/finish',{...ticket(lease),observedAt:now(),...data},headers,status);
  const check=(lease,headers=a)=>send('summary/status',ticket(lease),headers);
  await send('shops/bind',{shop});
  return {...f,a,b,web,browser,extension,send,start,finish,check,view,light,site,now,tick:ms=>stamp+=ms};
}

test('customer unread is negotiated, independent of ordinary sync, idempotent and scoped to a single active shop',{skip},async t=>{
  const {a,b,web,send,request,issue,extension,start,finish,check,view,light,site,now,tick,restart,website}=await setup(t);
  assert.equal((await send('health')).unreadVersion,undefined);
  assert.equal((await send('health?unreadVersion=1')).unreadVersion,1);
  const handoff=await issue(web);
  assert.equal((await send('handoff',{handoff,browserId:randomUUID(),unreadVersion:1},extension)).unreadVersion,1);
  await send('auto/start',{task:task.task,unreadShop:shop},a,400);
  assert.equal((await start(b,{unreadShop:{...shop,sellerId:'9007199254740993235'}})).skipped,'unbound');
  assert.equal((await start(b,{unreadShop:{...shop,bindingKey:'456TH'}})).skipped,'unbound');
  assert.deepEqual((await light()).shops,[{key}]);
  assert.equal((await view()).customerUnreadAt,now());
  assert.equal((await request('overview',{cookie:web.cookie,origin:web.origin})).data.customerUnreadAt,undefined);
  const before=await send('overview');
  const lease=await start();
  assert.equal(lease.unreadVersion,1);
  assert.equal(lease.expiresAt,now()+minute);
  assert.equal((await start(b)).skipped,'busy');
  assert.equal((await check(lease)).terminal,false);
  assert.equal((await check(lease,b)).terminal,true);
  assert.equal((await finish(lease,{scope:'shop',count:3},b)).saved,false);
  for(const count of [null,undefined,-1,1.5,'0',false,Number.MAX_SAFE_INTEGER+1])
    await finish(lease,{scope:'shop',count},a,400);
  await finish(lease,{scope:'shop',count:1,observedAt:now()+31000},a,400);
  await finish(lease,{scope:'shop',count:1,observedAt:now()-31000},a,400);
  const zero={scope:'shop',count:0,observedAt:now()};
  assert.equal((await finish(lease,zero)).saved,true);
  tick(5000);
  assert.equal((await finish(lease,zero)).saved,true);
  await finish(lease,{...zero,count:1},a,400);
  await restart();
  assert.equal((await check(lease)).saved,true);
  assert.equal((await start(b)).skipped,'interval');
  assert.equal((await site()).count,0);
  tick(55000);
  const five=await start(b);
  const observedAt=now();
  tick(10000);
  const saved=await finish(five,{count:5,scope:'shop',observedAt,delaySeconds:120},b);
  assert.equal(saved.nextSyncAt,now()+2*minute);
  const snapshot=await light();
  assert.equal((await view()).customerUnreadVersion,snapshot.version);
  const other=await request('overview?view=customerUnread&version='+snapshot.version,await website());
  assert.notEqual(other.data.version.split('.')[0],snapshot.version.split('.')[0]);
  assert.equal(snapshot.shops[0].customerUnread.count,5);
  assert.equal(snapshot.shops[0].customerUnread.expiresAt,observedAt+6*minute);
  assert.deepEqual(snapshot.shops[0].customerUnread,await site());
  assert.deepEqual(await light(snapshot.version),{version:snapshot.version,now:now(),unchanged:true});
  assert.doesNotMatch(JSON.stringify(snapshot),/deviceId|deviceDigest|autoId|bindingKey|receipt|signature|sequence/);
  assert.equal((await check(lease)).saved,false);
  assert.equal((await finish(lease,zero)).saved,false);
  tick(2*minute);
  const last=await start();
  await finish(last,{scope:'shop',count:0});
  assert.equal((await site()).count,0);
  assert.deepEqual(await send('overview'),before);
  await request('overview?view=customerUnread',{},undefined,401);
  await send('overview?view=customerUnread',undefined,b,403);
  const updated=await light();
  tick(3*minute);
  assert.equal((await light(updated.version)).shops[0].customerUnread.status,'stale');
});

test('restricted profiles cannot overwrite a full shop result or block an authorized profile, errors back off independently',{skip},async t=>{
  const {a,b,start,finish,site,now,tick}=await setup(t);
  const sample={scope:'shop',count:5};
  await finish(await start(),sample);
  const old=await site();
  tick(minute);
  await finish(await start(b),{scope:'unknown',count:0},b);
  assert.equal((await site()).count,5);
  assert.equal((await site()).observedAt,old.observedAt);
  assert.equal((await start(b)).skipped,'interval');
  await finish(await start(a),sample);
  tick(minute);
  await finish(await start(b),{error:'denied'},b);
  assert.equal((await site()).status,'ok');
  assert.equal((await start(b)).skipped,'denied');
  await finish(await start(a),sample);
  tick(minute);
  for(const minutes of [1,2,5,5]){
    const receipt=await finish(await start(),{error:'failed'});
    assert.equal(receipt.nextSyncAt,now()+minutes*minute);
    assert.equal((await site()).status,'failed');
    assert.equal((await site()).count,5);
    assert.equal((await start()).skipped,'interval');
    tick(minutes*minute);
  }
  await finish(await start(),{scope:'unknown',count:1});
  assert.equal((await site()).status,'unknown');
  assert.equal((await site()).count,5);
});

test('unread and ordinary leases can coexist and a site-wide pause prevents either from submitting',{skip},async t=>{
  const {a,b,send,start,finish,now,tick,site}=await setup(t);
  await send('health',{enabled:true});
  const ordinary=()=>send('auto/start',{shop});
  const grant=await ordinary();
  const first=await start(b);
  await finish(first,{scope:'shop',count:2},b);
  assert.equal((await ordinary()).skipped,'busy');
  tick(minute);
  await finish(await start(b),{error:'limited'},b);
  assert.equal((await send('sync/start',{shop,autoId:grant.autoId},a)).skipped,'unbound');
  assert.deepEqual(await ordinary(),{skipped:'limited',nextSyncAt:now()+hour});
  assert.equal((await start(b,{resumeMetrics:true})).skipped,'limited');
  tick(hour);
  for(const error of ['login','blocked']){
    const next=await start(b,{resumeMetrics:true});
    await finish(next,{error},b);
    assert.equal((await site()).status,error);
    assert.equal((await start(a)).skipped,'blocked');
    assert.equal((await ordinary()).skipped,'blocked');
  }
  const last=await start(a,{resumeMetrics:true});
  await finish(last,{scope:'shop',count:0});
  assert.equal((await site()).status,'ok');
});

test('late, expired, revoked and replaced device tickets never revive old counts after rebind',{skip},async t=>{
  const {a,b,web,device,browser,send,request,start,finish,check,view,light,tick}=await setup(t);
  const expired=await start();
  tick(minute);
  assert.equal((await check(expired)).terminal,true);
  const old=await start(b);
  assert.equal((await finish(expired,{count:4,scope:'shop'})).saved,false);
  await finish(old,{scope:'shop',count:8},b);
  tick(minute);
  const first=await start();
  const oldScope=(await light()).version.split('.')[0];
  const changed=await device(browser);
  await send('auto/start',{...task,unreadShop:shop},a,401);
  assert.equal((await check(first,changed)).saved,false);
  const second=await start(changed);
  const revision=async()=>(await view()).bindings[0].revision;
  const shelf=async shelved=>request('shops/shelve',web,{bindingKey,revision:await revision(),shelved});
  await shelf(true);
  assert.deepEqual((await light()).shops,[]);
  assert.equal((await start(b)).skipped,'shelved');
  await shelf(false);
  assert.equal((await finish(second,{count:5,scope:'shop'},changed)).saved,false);
  const third=await start(b);
  await send('shops/unbind',{bindingKey,revision:await revision()},b);
  assert.deepEqual((await light()).shops,[]);
  const {rebind}=await send('shops/status',{shop,reconnect:true},b);
  await send('shops/bind',{shop,rebindTicket:rebind.ticket},b);
  assert.notEqual((await light()).version.split('.')[0],oldScope);
  assert.equal((await finish(third,{count:5,scope:'shop'},b)).saved,false);
  assert.deepEqual((await light()).shops,[{key}]);
  assert.equal((await start(b)).unreadVersion,1);
});
