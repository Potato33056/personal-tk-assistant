import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {cachedQuotes} from '../operations-service/fxapi.mjs';
import {updateRates} from '../operations-service/fx-worker.mjs';
import {websiteScope} from '../operations-service/web-filters.js';
import {quoteCurrencies,financePage} from '../operations-service/web-finance.js';
import {months,units} from '../operations-service/web-money.js';

const at=Date.UTC(2026,11,22),minute=60000;
const table=(time,rates)=>({base:'CNY',timestamp:new Date(time).toISOString(),rates});
const good=()=>Response.json(table(at,{MXN:2.979824,THB:5.08799,VND:3892.946033,USD:0.125,BTC:0.000001}));

async function sandbox(t) {
  const dir=await mkdtemp(join(tmpdir(),'xinggui-fx-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'rates.json');
  let clock=at;
  const now=()=>clock;
  return {file,dir,advance:ms=>{clock+=ms;},write:fetch=>updateRates(file,fetch,now),read:cachedQuotes(file,now)};
}

test('one fixed public request supplies independent readers, including a restarted service',async t=>{
  const {dir,file,write,read,advance}=await sandbox(t);
  const calls=[];
  const request=async (url,options)=>{calls.push([url,options]);return good();};
  assert.equal((await read(['MXN'])).issue,'missing_cache');
  await write(request);
  const first=await read(['MXN','MXN','BTC','CNY','XXX','../escape']);
  assert.deepEqual(first.rates,{MXN:'0.335590289896'});
  assert.equal(first.asOf,at);
  assert.equal(first.nextCheckMs,5*minute);
  assert.equal(first.issue,undefined);
  const second=cachedQuotes(file,()=>at+1);
  assert.deepEqual((await second(['THB','USD','VND'])).rates,{THB:'0.196541266787',USD:'8',VND:'0.000256874868'});
  assert.equal((await read(['GBP'])).issue,'missing_currency');
  advance(5*minute-1);
  await write(request);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'https://fxapi.app/api/cny.json');
  assert.deepEqual(Object.keys(calls[0][1]).sort(),['redirect','signal']);
  assert.equal(calls[0][1].redirect,'error');
  assert.deepEqual(await readdir(dir),['rates.json']);
  assert.doesNotMatch(await readFile(file,'utf8'),/seller|cookie|BTC|token|https:/i);
});

test('failed first request never imposes a five-minute wait, and concurrent reads never call the provider',async t=>{
  const {read,write,advance}=await sandbox(t);
  let calls=0;
  const request=async()=>++calls===1?new Response(null,{status:429}):good();
  await write(request);
  const result=await read(['MXN']);
  assert.equal(result.issue,'limited');
  assert.equal(result.nextCheckMs,32_000);
  assert.deepEqual(result.rates,{});
  advance(29_999);
  await write(request);
  await Promise.all(Array.from({length:10},()=>read(['MXN'])));
  assert.equal(calls,1);
  advance(1);
  await write(request);
  assert.equal(calls,2);
  assert.deepEqual((await read(['MXN'])).rates,{MXN:'0.335590289896'});
});

test('retries back off, honor both Retry-After formats across restarts, reset after success',async t=>{
  const {write,advance,file,read}=await sandbox(t);
  const network=async()=>{throw Error('do not expose this raw error');};
  let clock=at;
  for(const seconds of [30,60,120,240,300,300]){
    const state=await write(network);
    assert.equal(state.nextAt-clock,seconds*1000);
    assert.equal((await read(['MXN'])).issue,'network');
    assert.doesNotMatch(await readFile(file,'utf8'),/raw error/);
    advance(seconds*1000);
    clock=state.nextAt;
  }
  for(const value of ['600',new Date(clock+1200000).toUTCString()]){
    const waiting=await write(async()=>new Response(null,{status:503,headers:{'Retry-After':value}}));
    assert.equal(waiting.issue,'http');
    assert.equal(waiting.nextAt-clock,600000);
    advance(599999);
    assert.equal((await updateRates(file,good,()=>clock+599999)).issue,'http');
    advance(1);
    clock=waiting.nextAt;
  }
  assert.equal((await write(async()=>Response.json(table(clock,{MXN:2})))).attempt,0);
  advance(5*minute);
  assert.equal((await write(network)).attempt,1);
});

test('malformed, future and expired data are distinguished without leaking response bodies',async t=>{
  for(const [expected,fetch] of [
    ['timeout',async()=>{throw new DOMException('test','TimeoutError');}],
    ['invalid',async()=>new Response('<html>bad</html>')],
    ['invalid',async()=>Response.json({...table(at,{MXN:2}),base:'USD'})],
    ['invalid',async()=>Response.json(table(at,{MXN:-1,THB:0,USD:'0.15',VND:null}))],
    ['invalid',async()=>Response.json({base:'CNY',timestamp:'invalid',rates:{MXN:2}})],
    ['future',async()=>Response.json(table(at+1,{MXN:2}))],
    ['expired',async()=>Response.json(table(at-15*minute,{MXN:2}))]
  ]){
    const {write,read}=await sandbox(t);
    await write(fetch);
    const value=await read(['THB','MXN','USD','VND']);
    assert.deepEqual(value.rates,{});
    assert.equal(value.issue,expected);
  }
});

test('an invalid price in the first table does not block other currencies or wait five minutes',async t=>{
  const {write,read,advance}=await sandbox(t);
  await write(async()=>Response.json(table(at,{THB:5,MXN:0})));
  assert.deepEqual((await read(['THB'])).rates,{THB:'0.2'});
  const mx=await read(['MXN']);
  assert.equal(mx.issue,'missing_currency');
  assert.equal(mx.nextCheckMs,32_000);
  advance(30_000);
  await write(good);
  assert.deepEqual((await read(['MXN'])).rates,{MXN:'0.335590289896'});
});

test('a failed file replacement leaves the last complete cache available',async t=>{
  const {write,read,file,advance}=await sandbox(t);
  await write(good);
  await mkdir(file+'.'+process.pid+'.tmp');
  advance(5*minute);
  await assert.rejects(write(async()=>Response.json(table(at+5*minute,{MXN:2}))));
  assert.deepEqual((await read(['MXN'])).rates,{MXN:'0.335590289896'});
});

test('partial tables preserve valid original ticks and expiry is independent of download time',async t=>{
  const {write,read,advance}=await sandbox(t);
  const codes=['MXN','THB'];
  await write(async()=>Response.json(table(at,{MXN:2,THB:5})));
  advance(5*minute);
  await write(async()=>Response.json(table(at+5*minute,{THB:4,MXN:0})));
  const partial=await read(codes);
  assert.deepEqual(partial.rates,{MXN:'0.5',THB:'0.25'});
  assert.deepEqual(partial.stale,['MXN']);
  assert.equal(partial.issue,'missing_currency');
  assert.equal((await read(['THB'])).issue,undefined);
  assert.deepEqual(partial.fetchedAt,{MXN:at,THB:at+5*minute});
  advance(5*minute);
  await write(async()=>Response.json(table(at,{THB:9,MXN:2})));
  const older=await read(codes);
  assert.equal(older.issue,'not_updated');
  assert.deepEqual(older.rates,partial.rates);
  assert.deepEqual(older.fetchedAt,partial.fetchedAt);
  advance(5*minute);
  const expired=await read(codes);
  assert.deepEqual(expired.rates,{THB:'0.25'});
  await write(async()=>{throw Error('offline');});
  assert.deepEqual((await read(codes)).stale,['THB']);
  advance(5*minute);
  assert.deepEqual((await read(codes)).rates,{});
});

test('old initial quote is refreshed before expiry and cannot be extended by a repeated tick',async t=>{
  const {write,read,advance}=await sandbox(t);
  const old=async()=>Response.json(table(at-14*minute,{MXN:3}));
  await write(old);
  assert.deepEqual((await read(['MXN'])).stale,['MXN']);
  advance(30_000);
  assert.equal((await write(old)).issue,'not_updated');
  advance(30_000);
  assert.deepEqual((await read(['MXN'])).rates,{});
  await write(good);
  assert.equal((await read(['MXN'])).issue,undefined);
});

test('missing, unreadable and corrupted caches are isolated and repaired on the next run',async t=>{
  const {write,read,dir,file}=await sandbox(t);
  assert.equal((await cachedQuotes(dir)(['MXN'])).issue,'unreadable_cache');
  await write(good);
  const saved=JSON.parse(await readFile(file,'utf8'));
  for(const data of ['{',JSON.stringify({...saved,issue:'<script>'}),JSON.stringify({...saved,quotes:{MXN:{rate:'-4',at}}})]){
    await writeFile(file,data);
    const invalid=await read(['MXN']);
    assert.deepEqual(invalid.rates,{});
    assert.equal(invalid.issue,'invalid_cache');
  }
  await write(good);
  assert.equal((await read(['MXN'])).issue,undefined);
  assert.equal((await cachedQuotes(file,()=>at-1)(['MXN'])).issue,'future');
  const late=await cachedQuotes(file,()=>at+6*minute)(['MXN']);
  assert.equal(late.issue,'worker_late');
  assert.deepEqual(late.stale,['MXN']);
  const expired=await cachedQuotes(file,()=>at+15*minute)(['MXN']);
  assert.equal(expired.issue,'expired');
  assert.deepEqual(expired.rates,{});
});

test('finance preserves independent payout currencies and rounds the original currency subtotal once',async t=>{
  const funds={statement:{currency:'MXN',settled_amount:'400.12',adjustment_amount:'0',paid_amount:'0',unsettled_amount:'6000.13'},
    payouts_since:months(at).lastMonth,payouts:[{currency:'THB',amount:'100',paid_at:at,exchange_rate:'10000'},
      {currency:'CNY',amount:'32.45',paid_at:at-1}]};
  const shops=[{key:'mx',region:'MX',name:'模拟甲',summary:{funds:{observedAt:at,value:{funds}},
    deposit:{observedAt:at,value:{deposit_balance:'100',deposit_currency:'THB'}}}},{key:'missing',region:'TH',name:'模拟乙'}];
  const {write,read}=await sandbox(t);
  await write(async()=>Response.json(table(at-6*minute,{MXN:2.979824,THB:5.08799})));
  const quotes=await read(['MXN','THB']);
  const view=websiteScope(shops,{page:'funds'},at,{quotes});
  assert.deepEqual(quoteCurrencies(view),['MXN','THB']);
  assert.equal(view.summary.estimate,units('2147.86'));
  assert.equal(view.summary.current,units('52.10'));
  const html=financePage(view);
  assert.match(html,/fxapi\.app 参考汇率/);
  assert.match(html,/1 THB ≈ 0\.19654127 元（.*沿用上次报价/);
  assert.match(html,/1 家店铺缺少摘要/);
  assert.equal(websiteScope(shops,{page:'deposits'},at,{quotes}).summary.estimate,units('19.65'));
  assert.equal(websiteScope(shops,{page:'funds'},at,{demo:true,quotes}).quotes,undefined);
});
