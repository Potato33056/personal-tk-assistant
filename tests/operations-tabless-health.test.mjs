import test from 'node:test';
import assert from 'node:assert/strict';
import {readShopHealth} from '../src/shop-health-adapter.js';

const now = Date.UTC(2026,11,23);
const seller = {sellerId:'9007199254740993271',region:'TH',bindingKey:'872TH',sellerType:1,local:false};
const expected = {...seller,origin:'https://api16-normal-sg.tiktokshopglobalselling.com'};
const source = 'https://seller.tiktokshopglobalselling.com/';
const ok = data => ({ok:true,status:200,text:JSON.stringify({code:'0',data})});
const defaults = {
  violations:ok({records:[],total:0}),score:ok({score:0}),reviews:ok({list:[],total:0}),
  stats:ok({segments:[{timed_stats:[{stats:{negative_review_core_total_rate:0}}]}]})
};
const kinds = Object.keys(defaults);
let run = 0;
function fixture() {
  const calls = [], urls = [], accountScope = 'health-' + ++run;
  const read = (responses={},identity=()=>seller,shop=expected) =>
    readShopHealth({expected:shop},source,{...expected,query:{fp:'discard'}},async()=>{},
      async (_,request)=>{
        calls.push(request.kind);
        urls.push(new URL(request.url));
        const reply = responses[request.kind] ?? defaults[request.kind];
        return typeof reply==='function' ? reply(JSON.parse(request.body)) : reply;
      },{accountScope,tabless:true,pace:async()=>{},now:()=>now,readIdentity:identity});
  return {calls,read,urls};
}

test('a missing violations page does not suppress other health data, including real zeros',async()=>{
  const {read,calls,urls}=fixture();
  const result=await read({violations:{ok:false,status:503}});
  assert.deepEqual(calls,kinds);
  for(const url of urls){
    assert.equal(url.origin,expected.origin);
    assert.equal(url.searchParams.get('oec_seller_id'),seller.sellerId);
    assert.equal(url.searchParams.has('fp'),false);
  }
  assert.equal(result.shop.recent_records,null);
  assert.equal(result.readStatus.violations.requestFailed,true);
  assert.equal(result.shop.health_score,0);
  assert.equal(result.shop.review_count,0);
  assert.equal(result.shop.negative_review_rate,0);
  const retry=await read();
  assert.equal(retry.readStatus.violations.complete,true);
  assert.deepEqual(calls,[...kinds,'violations','reviews','stats']);
});

test('a denied second violation page preserves local rows but never reports a complete section',async()=>{
  const {read,calls}=fixture();
  const records=Array.from({length:20},(_,i)=>({record_id:String(i+1)}));
  const result=await read({violations:({offset})=>offset?{ok:false,status:403}:ok({records,total:21})});
  assert.deepEqual(calls,['violations',...kinds]);
  assert.equal(result.shop.recent_records.length,20);
  assert.equal(result.readStatus.violations.complete,false);
  assert.equal(result.readStatus.violations.requestFailed,true);
  assert.match(result.readStatus.violations.error,/403/);
  assert.deepEqual(result.readStatus.deniedParts,['violations']);
  assert.equal(result.readStatus.score,true);
  assert.equal(result.readStatus.stats,true);
  assert.equal(result.readStatus.reviews.complete,true);
});

test('only denied reads shared with the summary are flagged, without blocking the other reads',async()=>{
  const {read,calls}=fixture();
  const result=await read({score:{ok:true,status:200,text:'{"code":"403"}'},reviews:{ok:false,status:403}});
  assert.deepEqual(calls,kinds);
  assert.deepEqual(result.readStatus.deniedParts,['score']);
  assert.equal(result.readStatus.stats,true);
  assert.equal(result.shop.health_score,null);
  assert.equal(result.shop.review_count,null);
  assert.equal((await read()).readStatus.deniedParts,undefined);
});

test('invalid login, challenges and throttling stop subsequent requests even in a successful HTTP envelope',async()=>{
  for(const kind of kinds)for(const status of [401,429]){
    const {read,calls}=fixture();
    let checks=0;
    await assert.rejects(read({[kind]:{ok:false,status}},()=>{checks++;return seller;}),
      e=>status===401?e.merchantStatus===401&&!!e.productReadMessage:e.rateLimited);
    assert.equal(checks,1);
    assert.deepEqual(calls,kinds.slice(0,kinds.indexOf(kind)+1));
  }
  for(const [code,flag] of [[401,'merchantDenied'],[10000,'manualVerification'],[429,'rateLimited']]){
    const {read,calls}=fixture();
    await assert.rejects(read({violations:{ok:true,status:200,text:JSON.stringify({code})}}),e=>e[flag]===true);
    assert.deepEqual(calls,['violations']);
  }
});

test('without a merchant tab, each additional page requires the same seller, region, binding and type',async()=>{
  for(const kind of ['violations','reviews']){
    const first = kind==='violations'
      ? ok({records:Array.from({length:20},(_,i)=>({record_id:String(i+1)})),total:21})
      : ok({list:Array.from({length:50},(_,i)=>({review_id:String(i+1),review_time:now,star_level:3})),total:51});
    for(const change of [{sellerId:'9007199254740993272'},{region:'MY'},{bindingKey:'873TH'},{sellerType:2},{local:true}]){
      const {read,calls}=fixture();
      let checks=0;
      await assert.rejects(read({[kind]:first},()=>++checks===1?seller:{...seller,...change}),e=>e.scopeChanged);
      assert.deepEqual(calls,kinds.slice(0,kinds.indexOf(kind)+1));
    }
  }
});

test('a missing grant or initially conflicting type stops before any health request',async()=>{
  const {read,calls}=fixture();
  await assert.rejects(read({},()=>seller,{...expected,bindingKey:''}),e=>e.scopeChanged);
  await assert.rejects(read({},()=>({...seller,sellerType:2})),e=>e.scopeChanged);
  assert.deepEqual(calls,[]);
});
