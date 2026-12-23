import assert from 'node:assert/strict';
import test from 'node:test';
import {readShopMetric} from '../src/operations-summary-read.js';
import {GROUP_RISK_LABEL} from '../src/operations-model.js';

const sellerId = '9007199254740993123';
const account = '9007199254740993597';
const url = 'https://seller.tiktokshopglobalselling.com';
const thai = {sellerId, sellerType:1, region:'TH', bindingKey:'210TH', origin:'https://api16-normal-sg.tiktokshopglobalselling.com'};
const local = {...thai, sellerType:2, region:'MX', bindingKey:'210MX', origin:'https://seller-mx.tiktok.com'};
const now = Date.UTC(2026,11,10);
const identity = shop => ({seller:{seller_id:sellerId, seller_type:shop.sellerType, shop_region:shop.region,
  shop_name:'A', shop_status:2, shop_code:'MC', phone:'private'}});
const ok = data => Response.json({code:0,data});
const money = (amount, currency='THB') => ({amount,currency});

// The worker reads a previously observed merchant origin. There is no window,
// document, scripting API or intercepted seller tab in this fixture.
function harness(t) {
  const calls = [];
  let queue = [], checks = 0;
  t.mock.method(globalThis, 'fetch', async (href, options) => {
    const endpoint = new URL(href);
    calls.push({endpoint,options,checks});
    const next = queue.shift();
    if (next == null) throw new Error('unexpected request');
    return next instanceof Response ? next : ok(next);
  });
  function read(group, responses, patch={}, parts) {
    queue = responses.slice();
    calls.length = checks = 0;
    const bound = {url, shop:thai, tabless:true, independent:true, assertPage:()=>{},
      assertCurrent:()=>{checks++;}, ...patch};
    return readShopMetric(bound,group,{parts, now:()=>now, financeVersion:1, pace:()=>{}});
  }
  return {calls,read,checks:()=>checks};
}

test('worker takes verified Thai profile, growth and active SPS without preview or captured page fields',async t=>{
  const {calls,read,checks} = harness(t);
  const growth = {ShopNoviceModel:{ShopId:sellerId,CountryCode:'TH',NoviceStatus:1},OrderLimit:0};
  const score = (score,switchStage) => ({overview:{score,version:{switchStage}}});
  for (const [group,data,want] of [
    ['identity',[identity(thai)],{shop_name:'A',shop_status:2,shop_code:'MC'}],
    ['growth',[growth],{novice_status:1,order_limit:0}],
    ['sps',[score(4),score(5,1)],{sps_score:4}],
    ['sps',[score(4),score(5,2)],{sps_score:5}],
    ['health',[{score:0}],{health_score:0}]
  ]) {
    assert.deepEqual(await read(group,data),want);
    assert.equal(checks(),2);
    assert.equal(calls.length,data.length);
    for (const {endpoint,options} of calls) {
      assert.equal(endpoint.origin,thai.origin);
      assert.equal(endpoint.searchParams.get('oec_seller_id'),sellerId);
      assert.equal(options.headers['x-tt-oec-region'],'TH');
      assert.equal(options.credentials,'include');
      assert.equal(options.redirect,'error');
      assert.equal(options.referrerPolicy,'no-referrer');
      assert.equal(options.cache,'no-store');
      assert.doesNotMatch(endpoint.href,/preview|fp=|cookie|product|passport/);
    }
    if (group==='sps') assert.deepEqual(calls.map(c=>c.endpoint.searchParams.get('ses_version')),['release','beta']);
  }
  await assert.rejects(read('growth',[{ShopNoviceModel:{...growth.ShopNoviceModel,CountryCode:'MX'}}]),{scopeChanged:true});
  await assert.rejects(read('growth',[{ShopNoviceModel:{...growth.ShopNoviceModel,ShopId:'2'}}]),{scopeChanged:true});
});

test('tabless mode never accepts page context, another site, untrusted origins or a partial document',async t=>{
  const {calls,read} = harness(t);
  for(const patch of [
    {tabId:1},{documentId:'d'},{pageContext:{}},{sourceUrl:thai.origin},{independent:false},{tabless:false},
    {url:url+'/home'},{url:url+'/?preview=1'},{url:thai.origin},{url:url+'.invalid'},
    {url:'https://seller-mx.tiktok.com'}, {url:'http://seller-th.tiktok.com'}, {shop:{...thai,bindingKey:''}},
    {shop:{...thai,origin:local.origin}}
  ]) {
    await assert.rejects(read('identity',[identity(thai)],patch),{scopeChanged:true});
    assert.equal(calls.length,0);
  }
  let checks=0;
  const changed=()=>{if(++checks===2)throw Object.assign(new Error(),{scopeChanged:true});};
  await assert.rejects(read('identity',[identity(thai)],{assertCurrent:changed}),{scopeChanged:true});
  assert.equal(calls.length,1);
});

test('worker validates the seller between violation pages and only projects confirmed secondary cases',async t=>{
  const {calls,read} = harness(t);
  const first = {total:21,records:Array.from({length:20},(_,i)=>({record_id:String(i+1),strategy_information:{label_code:'other'}}))};
  const second = {total:21,records:[{record_id:'21',strategy_information:{label_code:GROUP_RISK_LABEL},buyer:'private'}]};
  assert.deepEqual(await read('violations',[first,second]),{review_cases:[{record_id:'21',label_code:GROUP_RISK_LABEL}]});
  assert.deepEqual(calls.map(c=>[JSON.parse(c.options.body).offset,c.checks]),[[0,1],[20,2]]);
  await assert.rejects(read('violations',[{total:1,records:[{record_id:'123'}]}]),/违规记录/);
  let checks=0;
  await assert.rejects(read('violations',[first,second],{assertCurrent:()=>{
    if(++checks===2) throw Object.assign(new Error(),{scopeChanged:true});
  }}),{scopeChanged:true});
  assert.equal(calls.length,1);
});

test('Thai deposit uses the confirmed merchant account twice, preserves its digits and never returns the profile',async t=>{
  const {calls,read} = harness(t);
  const profile = () => new Response('{"code":0,"data":{"user_id":'+account+',"email":"private"}}');
  const deposit = {opened:true,currency:'THB',available_balance:'฿4,100.72',enough:true};
  const result=await read('deposit',[identity(thai),profile(),deposit,{list:[],count:0},profile()],{},['deposit_refunds']);
  assert.equal(result.deposit_balance,'4100.7200');
  assert.deepEqual(result.deposit_refunds,[]);
  assert.equal(result.deposit_flows,undefined);
  assert.doesNotMatch(JSON.stringify(result),new RegExp(account+'|private|user_id'));
  assert.deepEqual(calls.map(c=>c.endpoint.origin),[thai.origin,url,thai.origin,thai.origin,url]);
  assert.equal(calls[1].endpoint.pathname,'/passport/account/info/v2/');
  assert.equal(calls[1].endpoint.href,calls[4].endpoint.href);
  assert.equal(calls[2].endpoint.searchParams.get('shop_id'),account);
  assert.equal(calls[2].endpoint.searchParams.get('oec_seller_id'),sellerId);
  assert.equal(calls[3].options.method,'POST');
  assert.equal(JSON.parse(calls[3].options.body).pagination.page,1);
});

test('missing, conflicting or changed passport information cannot release a deposit snapshot',async t=>{
  const {calls,read} = harness(t);
  for (const profile of [{},{user_id:'0'},{user_id_str:'invalid'},{user_id:'22',user_id_str:'23'},
    Response.json({code:8,message:'success',data:{user_id:account}})]) {
    await assert.rejects(read('deposit',[identity(thai),profile]),{depositIssue:'subject'});
    assert.equal(calls.length,2);
  }
  const initial = [identity(thai),{user_id_str:account},{opened:false}];
  await assert.rejects(read('deposit',[...initial,{user_id:'101'}]),{scopeChanged:true});
  await assert.rejects(read('deposit',[...initial,{}]),{depositIssue:'subject'});
  await assert.rejects(read('deposit',[identity(thai),Response.json({code:403,data:{user_id:account}})]),
    {merchantStatus:403});
  assert.equal(calls.length,2);
});

test('Mexican local shop needs no passport, rechecks unknown type, and only reads release SPS',async t=>{
  const {calls,read}=harness(t);
  let seen;
  const site={url:local.origin,shop:local,onSellerType:type=>seen=type};
  assert.equal(await read('deposit',[],site),null);
  assert.equal(calls.length,0);
  const unknown={...site,shop:{...local,sellerType:undefined}};
  assert.equal(await read('deposit',[identity(local)],unknown),null);
  assert.equal(seen,2);
  assert.equal(calls.length,1);
  await assert.rejects(read('deposit',[identity(unknown.shop)],unknown),{depositIssue:'seller_type'});
  assert.equal(calls.length,1);
  assert.deepEqual(await read('sps',[{overview:{score:3.1}}],site),{sps_score:3.1});
  assert.equal(calls.length,1);
  assert.equal(calls[0].endpoint.searchParams.get('ses_version'),'release');
  const {funds}=await read('funds',[identity(local),{payment_records:[]}],site,['payouts']);
  assert.deepEqual(funds.payouts,[]);
  assert.equal(calls.length,2);
  assert.equal(calls[1].endpoint.origin,local.origin);
});

test('an absent adjustment or mismatched currency never becomes zero and does not block valid payouts',async t=>{
  const {read,calls}=harness(t);
  for (const [adjustment,issue] of [[undefined,'adjustment_missing'],[money('-1','USD'),'adjustment_currency_mismatch'],[money('0'),undefined]]) {
    const {funds}=await read('funds',[identity(thai),{sum_settlement_amount:money('51')},{sum_settlement_amount:adjustment},
      {sum_payable_amount:money('12')},{to_settle_amount_stat:{amount:money('10')}},
      {payment_records:[{payment_id:'P-1',payment_amount:money('3','CNY'),payment_start_time:now}]}]);
    assert.equal(calls.length,6);
    assert.equal(funds.payouts[0].currency,'CNY');
    assert.equal(funds.statement_issue,issue);
    if(issue)assert.equal(funds.statement,undefined);
    else assert.equal(funds.statement.adjustment_amount,'0.0000');
  }
});

test('a seller switch before the next payout page stops the batch without publishing partial records',async t=>{
  const {read,calls}=harness(t);
  let checks=0;
  const records=Array.from({length:50},(_,i)=>({payment_id:'P'+i,payment_start_time:now-i}));
  await assert.rejects(read('funds',[identity(thai),{payment_records:records,search_next_has_more:true}],{
    assertCurrent:()=>{
      if(++checks===3)throw Object.assign(new Error(),{scopeChanged:true});
    }
  },['payouts']),{scopeChanged:true});
  assert.equal(calls.length,2);
  assert.equal(calls[1].endpoint.searchParams.get('from'),'0');
});

test('a challenge or lost merchant session stops further reads and discards unverified partial amounts',async t=>{
  const {read,calls}=harness(t);
  for (const [response,expected] of [
    [new Response('',{status:401}),{merchantStatus:401}],
    [Response.json({code:10000}),{manualVerification:true}],
    [new Response('private',{status:429}),{rateLimited:true}]
  ]) {
    await assert.rejects(read('deposit',[identity(thai),{user_id_str:account},
      {opened:true,currency:'THB',available_balance:'100'},response]),error=>{
      assert.equal(error.partialValue,undefined);
      assert.doesNotMatch(error.message,/private/);
      assert.equal(error[Object.keys(expected)[0]],Object.values(expected)[0]);
      return true;
    });
    assert.equal(calls.length,4);
  }
});
