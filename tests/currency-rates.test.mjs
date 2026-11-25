import test from 'node:test';
import assert from 'node:assert/strict';
import {createCurrencyRateClient,currencyDefaults,currenciesForRegion,currencyInfoForRegion,evaluateCurrencyExpression,currencyTrendSummary} from '../src/currency-rates.js';

const response=rates=>({ok:true,json:async()=>({cny:rates})});
function testStorage(){
  const values=new Map();
  return {get length(){return values.size;},key:index=>[...values.keys()][index],
    getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}

test('currency choices and defaults follow the original SEA and local-region rules',()=>{
  assert.deepEqual(currencyDefaults('LOCAL-TH'),{chart:'THB',calculator:'THB'});
  assert.deepEqual(currencyDefaults('CN'),{chart:'USD',calculator:'CNY'});
  assert.deepEqual(currencyDefaults(''),{chart:'USD',calculator:'CNY'});
  assert.deepEqual(currenciesForRegion('TH').map(({code})=>code).slice(0,8),['CNY','THB','SGD','MYR','VND','PHP','IDR','USD']);
  assert.deepEqual(currenciesForRegion('LOCAL-NO').map(({code})=>code).slice(0,3),['CNY','NOK','USD']);
  assert.equal(currenciesForRegion('US').length,23);
  assert.equal(currencyInfoForRegion('TH').code,'THB');
  assert.equal(currencyInfoForRegion('LOCAL-DE').symbol,'€');
  assert.equal(currencyInfoForRegion('unknown'),undefined);
});

test('chart history uses original dated CDN files, omits missing days and appends the current rate',async()=>{
  const calls=[];
  const client=createCurrencyRateClient({now:()=>new Date('2025-05-20T12:00:00Z'),request:async(url,options)=>{
    calls.push(url);
    assert.equal(options.credentials,'omit');
    assert.equal(options.headers.Accept,'application/json');
    if(url.includes('@2025-05-15'))return {ok:false};
    return response({thb:url.includes('@latest')?4.55:4.50});
  }});
  const [current,history]=await Promise.all([client.current('CNY'),client.history('CNY','THB',7)]);
  assert.equal(current.thb,4.55);
  assert.equal(calls.filter(url=>url.includes('@latest')).length,1);
  assert.ok(calls.every(url=>url.startsWith('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@')&&url.endsWith('/v1/currencies/cny.json')));
  assert.deepEqual(history,[
    {date:'2025-05-14',rate:4.50},{date:'2025-05-16',rate:4.50},{date:'2025-05-17',rate:4.50},
    {date:'2025-05-18',rate:4.50},{date:'2025-05-19',rate:4.50},{date:'2025-05-20',rate:4.55}
  ]);
});

test('current rate uses the UTC day, history lasts one hour, and clearing preserves unrelated storage',async()=>{
  const storage=testStorage();
  storage.setItem('another-setting','keep');
  let clock=new Date('2025-05-20T12:00:00Z'),calls=0;
  const options={storage,now:()=>clock,request:async()=>{calls++;return response({thb:4.5});}};
  const first=createCurrencyRateClient(options);
  await first.history('CNY','THB',7);
  const next=createCurrencyRateClient(options);
  await next.history('CNY','THB',7);
  assert.equal(calls,7);
  clock=new Date('2025-05-20T13:00:00Z');
  await next.history('CNY','THB',7);
  assert.equal(calls,13);
  clock=new Date('2025-05-21T12:00:00Z');
  await next.current('CNY');
  assert.equal(calls,14);
  next.clear();
  assert.equal(storage.getItem('another-setting'),'keep');
  await next.current('CNY');
  assert.equal(calls,15);
});

test('calculator preserves original operator order and percentage semantics',()=>{
  assert.equal(evaluateCurrencyExpression('100+50%*10'),105);
  assert.equal(evaluateCurrencyExpression('10-6/3'),8);
  assert.equal(evaluateCurrencyExpression(' - 2 + 3 '),1);
  assert.throws(()=>evaluateCurrencyExpression('10/0'),/除数不能为0/);
});

test('trend reports the original last-minus-first change and percentage, including one-point histories',()=>{
  assert.equal(currencyTrendSummary([{rate:2},{rate:3}]),'+1.000000 (+50.00%)');
  assert.equal(currencyTrendSummary([{rate:4},{rate:3}]),'-1.000000 (-25.00%)');
  assert.equal(currencyTrendSummary([{rate:3}]),'+0.000000 (+0.00%)');
  assert.equal(currencyTrendSummary([]),'');
});
