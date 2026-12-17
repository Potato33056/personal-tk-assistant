import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {selectionPage,selectionRows} from '../operations-service/web-selection-model.js';
import {supplyQuote,supplyStatus,sourceDetails,fenText,medianText,validQuote} from '../operations-service/web-selection-source-model.js';

const origin='http://127.0.0.1:18442',route='selection/sources',identity={id:'demo-04',site:'TH'};
const quote=(profit=2500,marginBps=2500)=>({profit,marginBps,count:3,medianTwice:2000});
const ranks=prices=>prices.map((buy,i)=>({name:'示例',match:true,id:'offer-'+String(i+1).padStart(2,'0'),buy,cost:null,profit:null}));
test('179: filter known mismatches within first ten only, keep original rank, do not mutate input',()=>{
  const hits=ranks([1700,1000,1200,1100,1400,1300,1500,1500,900,1800,1250]);
  hits[0].match=false;
  const snapshot=structuredClone(hits);
  const parsed=supplyQuote(hits,quote());
  assert.equal(parsed.quote.count,9);
  assert.equal(parsed.quote.medianTwice,2600);
  assert.equal(parsed.offers[0].id,'offer-02');
  assert.equal(parsed.offers.at(-1).id,'offer-10');
  assert.deepEqual(hits,snapshot);
  for(let i=0;i<8;i++)hits[i].match=false;
  assert.equal(supplyQuote(hits,quote()).supply,'unknown');
  const even=supplyQuote(ranks([501,502,100,890]),quote()).quote;
  assert.equal(even.medianTwice,1003);
  assert.equal(medianText(even.medianTwice),'¥5.015');
  assert.equal(fenText(0),'¥0.00');
  assert.equal(fenText(null),'—');
  assert.equal(fenText(-123),'¥-1.23');
});
test('179: at least three matching merchants, per-unit profit and margin each meet inclusive thresholds',()=>{
  for(const [profit,rate,expected] of [[2500,2500,'available'],[10400,5100,'available'],[2499,9000,'low'],
    [4000,2499,'low'],[0,0,'low'],[-100,-300,'low'],[null,4000,'unknown'],[3000,null,'unknown']]){
    assert.equal(supplyStatus(quote(profit,rate)),expected);
  }
  for(const count of [0,1,2,3,10]){
    const hits=ranks(Array(count).fill(3400));
    const value=supplyQuote(hits,quote());
    assert.equal(value.supply,count>=3?'available':'unknown');
  }
  for(const patch of [{count:11},{medianTwice:null},{count:1.2},{marginBps:NaN},{profit:'2500'}])
    assert.throws(()=>supplyStatus({...quote(),...patch}),/不完整/);
  for(const patch of [{match:null},{id:'offer-01'},{id:'../offer-03'},{buy:-100},{cost:-2},{name:' '},{profit:1.5}]){
    const offers=ranks([300,500,800]);
    Object.assign(offers[1],patch);
    assert.throws(()=>supplyQuote(offers,quote()),/不完整/);
  }
  assert.equal(validQuote({quote:quote(),supply:'low'}),false);
  assert.equal(validQuote({quote:null,supply:null}),true);
});
test('179: the offer panel requires the selected site, product, price, known summary, and unique offer identifiers',()=>{
  const data=supplyQuote(ranks([900,1100,1000]),quote());
  const row={...identity,shop:'模拟收纳屋',title:'模拟桌面收纳篮',illustration:5,price:593,yuan:146,quote:data.quote,supply:data.supply};
  const result={sample:true,...row,...data};
  assert.deepEqual(sourceDetails(result,row),data);
  for(const patch of [{sample:1},{site:'GB'},{yuan:148},{id:'demo-02'},{offers:[...data.offers,data.offers[0]]},
    {shop:'模拟居家馆'},{title:'修改标题'},{illustration:1},{price:592},{price:undefined},
    {quote:{...data.quote,profit:4100}},{quote:{...data.quote,count:10}},{supply:'low'},
    {offers:data.offers.map(o=>({...o,match:false}))},{offers:data.offers.map(o=>({...o,buy:0}))}]){
    assert.throws(()=>sourceDetails({...result,...patch},row),/不完整/);
  }
});
test('179: only web session can read local offers, no remote URLs or merchant payloads, no board mutation',async t=>{
  const f=await fixture(t,{origin,selectionSamples:true}),web=await f.website(),device=await f.device();
  await f.request(route,{origin},identity,401);
  await f.request(route,device,identity,403);
  await f.request('device/'+route,device,identity,404);
  await f.request(route,{...web,origin:'https://example.invalid'},identity,403);
  await f.request(route,web,undefined,404);
  for(const patch of [{image:'https://example.invalid/'},{site:['TH']},{site:'XY'},{price:105}])
    await f.request(route,web,{...identity,...patch},400);
  await f.request(route,web,{...identity,id:'demo-99'},404);
  const fetch=async id=>(await f.request(route,web,{...identity,id})).data;
  const board=async()=>selectionRows((await f.request('selection/list',web,{site:'TH'})).data,'TH');
  const rows=await board();
  for(const row of rows){
    const result=await fetch(row.id);
    const {quote:info,offers,supply}=sourceDetails(result,row);
    assert.doesNotMatch(JSON.stringify(result),/https?:|1688|cookie|token|authorization/i);
    assert.equal(offers.length,info.count);
    if(row.quote)assert.equal(supply,row.supply);
    for(const item of offers){
      if(row.yuan===null)assert.equal(item.profit,null);
      else assert.equal(item.cost+item.profit,row.yuan*100,row.id);
    }
  }
  assert.equal((await fetch('demo-04')).quote.medianTwice,3000);
  assert.equal((await fetch('demo-28')).supply,'unknown');
  assert.equal((await fetch('demo-09')).supply,'unknown');
  assert.equal((await fetch('demo-32')).supply,'low');
  assert.equal((await fetch('demo-03')).supply,'available');
  assert.deepEqual(rows,await board());
  assert.equal(selectionPage(rows,{}, {white:true,stock:true,size:10,page:1}).total,4);
  f.advance(86400000);
  await f.request(route,web,identity,401);
});
