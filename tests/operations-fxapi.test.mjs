import test from 'node:test';
import assert from 'node:assert/strict';
import {fxQuotes} from '../operations-service/fxapi.mjs';
import {websiteScope} from '../operations-service/web-filters.js';
import {quoteCurrencies,financePage} from '../operations-service/web-finance.js';
import {months,units} from '../operations-service/web-money.js';

const at=Date.UTC(2026,11,22),minute=60000;
const table=(time,rates)=>({base:'CNY',timestamp:new Date(time).toISOString(),rates});
const empty={rates:{},fetchedAt:{},stale:[]};

test('fxapi shares the fixed CNY table across profiles, without transmitting requested codes or shop data',async()=>{
  const gate=Promise.withResolvers(),calls=[];
  const read=fxQuotes(async (url,options)=>{
    calls.push([url,options]);
    await gate.promise;
    return Response.json(table(at,{MXN:2.979824,THB:5.08799,VND:3892.946033,USD:0.125,BTC:0.000001}));
  },()=>at);
  assert.deepEqual(await read(['XXX','CNY','BTC','../escape']),empty);
  assert.equal(calls.length,0);
  const first=read(['MXN','MXN']),second=read(['THB']);
  gate.resolve();
  assert.deepEqual((await first).rates,{MXN:'0.335590289896'});
  assert.deepEqual((await second).rates,{THB:'0.196541266787'});
  assert.deepEqual((await read(['USD','VND','CNY','BTC'])).rates,{USD:'8',VND:'0.000256874868'});
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'https://fxapi.app/api/cny.json');
  assert.deepEqual(Object.keys(calls[0][1]).sort(),['redirect','signal']);
  assert.equal(calls[0][1].redirect,'error');
});

test('bad, future, expired, inverted and malformed responses do not create usable prices',async()=>{
  const good=table(at,{MXN:3});
  for(const value of [null,{}, {...good,base:'USD'}, {...good,timestamp:'invalid'},
    table(at+1,good.rates),table(at-15*minute,good.rates),table(at,{MXN:-1,THB:0,USD:'0.15',VND:null})]){
    assert.deepEqual(await fxQuotes(async()=>Response.json(value),()=>at)(['THB','MXN','USD','VND']),empty);
  }
  for(const value of [Response.json(good,{status:429}),new Response('not json')]){
    assert.deepEqual(await fxQuotes(async()=>value,()=>at)(['MXN']),empty);
  }
});

test('partial, repeated and offline tables keep the original clocks and expire each price independently',async()=>{
  let now=at,calls=0;
  const read=fxQuotes(async ()=>{
    calls++;
    if(calls===2)return Response.json(table(now,{THB:4,MXN:0}));
    if(calls===3)return Response.json(table(at,{THB:9,MXN:2}));
    if(calls===4)throw new Error('offline');
    return Response.json(table(now,{MXN:2,THB:5}));
  },()=>now);
  const codes=['MXN','THB'];
  assert.deepEqual((await read(codes)).rates,{MXN:'0.5',THB:'0.2'});
  now+=5*minute-1;
  await read(codes);
  assert.equal(calls,1);
  now++;
  const partial=await read(codes);
  assert.deepEqual(partial.stale,['MXN']);
  assert.deepEqual(partial.fetchedAt,{MXN:at,THB:now});
  now+=5*minute;
  assert.deepEqual((await read(codes)).rates,{MXN:'0.5',THB:'0.25'});
  now+=5*minute;
  assert.deepEqual(await read(codes),{rates:{THB:'0.25'},fetchedAt:{THB:at+5*minute},stale:['THB']});
  now+=5*minute;
  assert.deepEqual((await read(codes)).stale,[]);
  assert.equal(calls,5);
});

test('the upstream clock, not the fetch time, controls the 15 minute cutoff even during cache hits',async()=>{
  let now=at;
  const read=fxQuotes(async()=>Response.json(table(at-14*minute,{MXN:3})),()=>now);
  assert.deepEqual((await read(['MXN'])).stale,['MXN']);
  now+=minute;
  assert.deepEqual(await read(['MXN']),empty);
});

test('finance preserves independent payout currencies and rounds the original currency subtotal once',async()=>{
  const funds={statement:{currency:'MXN',settled_amount:'400.12',adjustment_amount:'0',paid_amount:'0',unsettled_amount:'6000.13'},
    payouts_since:months(at).lastMonth,payouts:[{currency:'THB',amount:'100',paid_at:at,exchange_rate:'10000'},
      {currency:'CNY',amount:'32.45',paid_at:at-1}]};
  const shops=[{key:'mx',region:'MX',name:'模拟甲',summary:{funds:{observedAt:at,value:{funds}},
    deposit:{observedAt:at,value:{deposit_balance:'100',deposit_currency:'THB'}}}},{key:'missing',region:'TH',name:'模拟乙'}];
  const quotes=await fxQuotes(async()=>Response.json(table(at-6*minute,{MXN:2.979824,THB:5.08799})),()=>at)(['MXN','THB']);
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
