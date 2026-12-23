import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {readShopMetric} from '../src/operations-summary-read.js';
import {balanceAmount, depositAccount, depositRefund, displayAmount, statementAmounts} from '../src/operations-finance-values.js';
import {payoutCutoff} from '../src/operations-finance-read.js';
import {cleanFinance, mergeFinance, publicShopSummary} from '../operations-service/finance-summary.mjs';

const now = Date.UTC(2026, 11, 15);
const sellerId = '9007199254740993222', subject = '9007199254740996999';
const origin = 'https://seller-th.tiktok.com';
const url = origin + '/product/manage?oec_seller_id=' + sellerId;
const sourceUrl = origin + '/api/v1/product/local/products/list?oec_seller_id=' + sellerId + '&aid=6556&fp=private&junk=skip';
const shop = {sellerId,bindingKey:'900TH',region:'LOCAL-TH',origin};
const noop = () => {};
const bound = {shop, tabId:1, documentId:'doc', url, sourceUrl, assertCurrent:noop, assertPage:noop};
const identity = {seller_id:sellerId, shop_region:'TH', seller_type:1};
const profile = {user_id_str:subject, email:'private'};
const account = {opened:true, currency:'USD', available_balance:'US$1,200.09', margin_payable_amount:'1,500.00',
  margin_freeze_amount:'$300', margin_debt_freeze_amount:'20', margin_withdrawable_amount:'100',
  enough:false, private:'private'};
const money = (amount,currency='USD') => ({amount,currency});
const flow = i => ({flow_id:String(9007199254740994001n+BigInt(i)), flow_type:4, status:99,
  quote_display:'-US$90.50', payment_display:'-606.35', quote_fee_display:'$1', exchange_rate:'6.7',
  create_time:now-5000, statement_id:'s'+i, customer:'private'});
const refund = i => ({refund_order_id:'RF'+i, amount:money('1.93546'), create_time:now/1000, update_time:now,
  bank:'private', nested:{private:true}});
const payout = i => ({payment_id:String(9007199254740993128n+BigInt(i)), payment_status:99,
  payment_start_time:now - 10000 - i, payment_success_time:now/1000, payment_amount:money('123.45','CNY'),
  settle_amount:money('99.56789'), payment_exchange_rate:'1.239873', destination:'private'});
const rows = (n,fn,start=0) => Array.from({length:n},(_,i)=>fn(start+i));
function fake(endpoint) {
  const {pathname:path,searchParams:q} = new URL(endpoint);
  if (path.endsWith('common/get')) return {seller:identity};
  if (path.endsWith('info/v2/')) return profile;
  if (path.endsWith('account/get')) return account;
  if (path.endsWith('flow/list')) return {records:[flow(q.get('flow_type'))],count:1};
  if (path.endsWith('refund/order/list')) return {order_list:[refund(1)],total:1};
  if (path.endsWith('statement/order/list')) return {sum_settlement_amount:money(q.get('tradeType') === '1' ? '100' : '-5')};
  if (path.endsWith('list/detail')) return {sum_payable_amount:money('70')};
  if (path.endsWith('stat/info')) return {to_settle_amount_stat:{amount:money('20')}};
  if (path.endsWith('payment/list')) return {payment_records:[payout(0)]};
  throw new Error('Unexpected endpoint ' + path);
}
const ok = data => ({code:0,data});
function run(group, fixture = () => undefined, overrides = {}, parts) {
  const calls = [];
  let ticks = 0;
  const result = readShopMetric({...bound,...overrides},group,{now:()=>now,financeVersion:1,parts,
    pace:async()=>ticks++,readInPage:async (page,spec)=>{
      assert.equal(page,overrides.url ?? url);
      const {pathname:path,searchParams:q} = new URL(spec.url);
      assert.equal(new URL(spec.url).origin,origin);
      calls.push(spec);
      assert.equal(calls.length,ticks);
      assert.equal(q.has('junk'),false);
      const value = fixture(path,q,spec);
      if (value instanceof Error) throw value;
      if (value?.statusCode) return {ok:false,status:value.statusCode,text:''};
      if (spec.kind === 'passport') return {ok:true,status:200,subject:value??subject};
      return {ok:true,status:200,text:JSON.stringify(ok(value ?? fake(spec.url)))};
    }});
  return {calls,result};
}

const independent = {independent:true,url:origin+'/home',sourceUrl:undefined};
const paths = calls => calls.map(call => new URL(call.url).pathname.split('/').slice(-2).join('/'));

test('independent deposit retries revalidate the passport and account, reading only requested lists', async()=>{
  for (const [part, sequence] of [
    ['deposit', []], ['deposit_flows',['flow/list','flow/list']], ['deposit_refunds',['order/list']]
  ]) {
    const {calls,result} = run('deposit',undefined,independent,[part]);
    const value = await result;
    assert.deepEqual(paths(calls),['common/get','v2/','account/get',...sequence]);
    assert.equal(value.deposit_balance,'1200.0900');
    assert.equal('deposit_flows' in value, part==='deposit_flows');
    assert.equal('deposit_refunds' in value, part==='deposit_refunds');
    assert.equal('flows_error' in value.deposit_account,false);
    assert.equal('refunds_error' in value.deposit_account,false);
  }
  const retry = run('deposit', path => path.endsWith('account/get') ? {opened:false} : undefined,
    independent,['deposit_refunds']);
  const value = await retry.result;
  assert.deepEqual(paths(retry.calls),['common/get','v2/','account/get']);
  assert.deepEqual([value.deposit_flows,value.deposit_refunds],[[],[]]);
});

test('independent statement and payout retries make disjoint queries and omit untouched fields', async()=>{
  const statement = run('funds',undefined,independent,['statement']);
  assert.deepEqual(Object.keys((await statement.result).funds),['statement']);
  assert.deepEqual(paths(statement.calls),['common/get','order/list','order/list','list/detail','stat/info']);
  const payments = run('funds',undefined,independent,['payouts']);
  assert.deepEqual(Object.keys((await payments.result).funds),['payouts','payouts_since']);
  assert.deepEqual(paths(payments.calls),['common/get','payment/list']);
  for (const part of ['statement','payouts']) {
    const retry = run('funds', path => path.includes('/pay/') ? new Error('offline') : undefined, independent,[part]);
    if (part === 'statement') assert.deepEqual((await retry.result).funds,
      {statement_error:'failed',statement_issue:'settled_request'});
    else await assert.rejects(retry.result,/offline/);
    assert.equal(retry.calls.length,2);
  }
  for (const parts of [[],['deposit'],['payouts','payouts'],'statement',null]) {
    const bad = run('funds',undefined,independent,parts);
    await assert.rejects(bad.result,/分项/);
    assert.equal(bad.calls.length,0);
  }
});

test('independent interruptions preserve verified partial values, stop requests and never leak the previous document', async()=>{
  for (const [issue,flag,reason] of [
    [{statusCode:429},'rateLimited','limited'],
    [{statusCode:401},'merchantDenied','failed'],
    [Object.assign(new Error('verify'),{manualVerification:true}),'manualVerification','failed']
  ]) {
    const deposit = run('deposit', path => path.endsWith('flow/list') ? issue : undefined, independent);
    await assert.rejects(deposit.result,error=>{
      assert.equal(error[flag],true);
      assert.equal(error.partialValue.deposit_balance,'1200.0900');
      assert.equal(error.partialValue.deposit_account.flows_error,reason);
      assert.equal(error.partialValue.deposit_account.refunds_error,'skipped');
      return true;
    });
    assert.deepEqual(paths(deposit.calls),['common/get','v2/','account/get','flow/list']);
    const payment = run('funds', path => path.endsWith('payment/list') ? issue : undefined, independent);
    await assert.rejects(payment.result,error=>{
      assert.equal(error[flag],true);
      assert.ok(error.partialValue.funds.statement);
      assert.equal(error.partialValue.funds.payouts_error,reason);
      return true;
    });
  }
  let switched = false;
  const stale = run('deposit',path=>{
    if (path.endsWith('refund/order/list')) { switched=true; return {statusCode:429}; }
  },{...independent,assertPage:()=>{if(switched)throw Object.assign(new Error('stale'),{scopeChanged:true});}});
  await assert.rejects(stale.result,error=>error.scopeChanged && !error.partialValue);
});

test('merchant 403 belongs to its own finance item, including two failed items with different causes', async()=>{
  const denied = {statusCode:403};
  const flow = await run('deposit',path=>path.endsWith('flow/list') ? denied : undefined,independent).result;
  assert.equal(flow.deposit_account.flows_error,'denied');
  assert.equal(flow.deposit_refunds.length,1);
  const refund = await run('deposit',path=>path.endsWith('refund/order/list') ? denied : undefined,independent).result;
  assert.equal(refund.deposit_account.refunds_error,'denied');
  assert.equal(refund.deposit_flows.length,2);
  const statement = await run('funds',path=>path.includes('/statement/') ? denied : undefined,independent).result;
  assert.equal(statement.funds.statement_error,'denied');
  assert.equal(statement.funds.payouts.length,1);
  for (const part of ['payouts','statement']) {
    const value = await run('funds',path=>path.includes('/pay/') ? denied : undefined,independent,[part]).result;
    assert.deepEqual(value.funds,part==='statement' ? {statement_error:'denied',statement_issue:'settled_denied'} :
      {payouts_error:'denied'});
  }
  for (const [a,b] of [['denied','failed'],['failed','denied'],['denied','denied'],['failed','failed']]) {
    const value = await run('funds',path=>{
      if (path.includes('/pay/')) return (path.includes('/statement/') ? a : b)==='denied' ? denied : new Error('offline');
    },independent).result;
    assert.deepEqual(value.funds,{statement_error:a,statement_issue:a==='denied'?'settled_denied':'settled_request',payouts_error:b});
  }
  await assert.rejects(run('funds',path=>{
    if (path.includes('/statement/')) return denied;
    if (path.endsWith('payment/list')) return {statusCode:429};
  },independent).result,{rateLimited:true,partialValue:{funds:{
    statement_error:'denied',statement_issue:'settled_denied',payouts_error:'limited'}}});
  await assert.rejects(run('deposit',path=>path.endsWith('account/get') ? denied : undefined,independent).result,
    {merchantDenied:true,merchantStatus:403});
});

test('TH statements accept flat and nested unsettled money without inferring the payout currency',async()=>{
  for (const stat of [money('0','THB'),{amount:money('0','THB')},{amount:money('0','THB'),currency:'THB'}]) {
    const {funds}=await run('funds',(path,q)=>{
      if (path.endsWith('statement/order/list')) return {sum_settlement_amount:money(q.get('tradeType')==='1'?'18':'-1','THB')};
      if (path.endsWith('list/detail')) return {sum_payable_amount:money('10','THB')};
      if (path.endsWith('stat/info')) return {to_settle_amount_stat:stat};
    },independent).result;
    assert.deepEqual(funds.statement,{currency:'THB',settled_amount:'18.0000',adjustment_amount:'-1.0000',
      paid_amount:'10.0000',unsettled_amount:'0.0000'});
    assert.equal(funds.statement_issue,undefined);
    assert.equal(funds.payouts[0].currency,'CNY');
  }
});

test('only a confirmed empty first adjustment page contributes zero in the verified statement currency',async()=>{
  const read=(page,parts)=>run('funds',(_,q)=>q.get('tradeType')==='2'?page:undefined,independent,parts);
  for(const page of [{order_records:[],search_next_has_more:false},{total_record:0,search_next_has_more:false},
    {total_record:'0',order_records:[]}]){
    const {calls,result}=read(page,['statement']);
    const {funds}=await result;
    assert.deepEqual(funds.statement,{currency:'USD',settled_amount:'100.0000',adjustment_amount:'0.0000',
      paid_amount:'70.0000',unsettled_amount:'20.0000'});
    assert.deepEqual(paths(calls),['common/get','order/list','order/list','list/detail','stat/info']);
    assert.deepEqual(cleanFinance('funds',{funds}),{funds});
  }
  for(const page of [{},{search_next_has_more:false},{order_records:[]},{total_record:false},{total_record:' '},
    {total:0},{total_record:0,order_records:[{}]},{total_record:0,order_records:null},
    {total_record:0,search_next_has_more:true},{order_records:[],search_next_has_more:'false'},
    {order_records:[],search_next_has_more:false,total_record:1},
    {total_record:0,sum_settlement_amount:{}},{total_record:0,sum_settlement_amount:null}]){
    const {funds}=await read(page).result;
    assert.equal(funds.statement,undefined,JSON.stringify(page));
    assert.equal(funds.statement_issue,'adjustment_missing');
    assert.equal(funds.payouts.length,1);
  }
});

test('empty adjustments do not repair a missing, malformed or conflicting statement part',async()=>{
  for(const [paid,issue] of [[{},'paid_missing'],[money('1','THB'),'paid_currency_mismatch'],[money('0.00001'),'paid_format']]){
    const {funds}=await run('funds',(path,q)=>{
      if(q.get('tradeType')==='2')return {order_records:[],search_next_has_more:false};
      if(path.endsWith('list/detail'))return {sum_payable_amount:paid};
    },independent,['statement']).result;
    assert.equal(funds.statement,undefined);
    assert.equal(funds.statement_issue,issue);
  }
});

test('each statement source has a redacted failure code on initial read and statement-only retry',async()=>{
  for (const [part,match] of [
    ['settled',(_,q)=>q.get('tradeType')==='1'],['adjustment',(_,q)=>q.get('tradeType')==='2'],
    ['paid',path=>path.endsWith('list/detail')],['unsettled',path=>path.endsWith('stat/info')]
  ]) {
    for (const [result,reason,code] of [[{},'missing','incomplete'],[new Error('private'),'request','failed']]) {
      const fixture=(path,q)=>match(path,q)?result:undefined;
      const read=await run('funds',fixture,independent).result;
      const retry=await run('funds',fixture,independent,['statement']).result;
      assert.deepEqual(retry.funds,{statement_issue:part+'_'+reason,statement_error:code});
      assert.equal(read.funds.statement,undefined);
      assert.equal(read.funds.statement_issue,retry.funds.statement_issue);
      assert.equal(read.funds.payouts.length,1);
      assert.doesNotMatch(JSON.stringify(read),/private/);
    }
  }
});

test('ambiguous or malformed stat money cannot replace the four-part snapshot',async()=>{
  for (const [stat,reason] of [
    ['123','format'],[money('1,2'),'format'],[money('0.00001'),'format'],[money('0','THB'),'currency_mismatch'],
    [{amount:'0'},'currency_missing'],[money('0','usd'),'currency_invalid'],
    [{amount:money('1'),currency:'THB'},'currency_mismatch'],[{amount:{amount:'0'},currency:'USD'},'currency_missing']
  ]) {
    const {funds}=await run('funds',path=>path.endsWith('stat/info')?{to_settle_amount_stat:stat}:undefined,
      independent,['statement']).result;
    assert.deepEqual(funds,{statement_error:'failed',statement_issue:'unsettled_'+reason});
  }
});

test('a statement throttle stops traffic and only reports the failed part while the document still matches',async()=>{
  const fixture=(_,q)=>q.get('tradeType')==='2'?{statusCode:429}:undefined;
  for (const parts of [['statement'],['statement','payouts']]) {
    const attempt=run('funds',fixture,independent,parts);
    await assert.rejects(attempt.result,{rateLimited:true,partialValue:{funds:{
      statement_error:'limited',statement_issue:'adjustment_limited',...(parts.length===2?{payouts_error:'skipped'}:{})
    }}});
    assert.deepEqual(paths(attempt.calls),['common/get','order/list','order/list']);
  }
  let switched=false;
  const attempt=run('funds',(path,q)=>{
    const result=fixture(path,q);
    if(result) switched=true;
    return result;
  },{...independent,assertPage:()=>{if(switched)throw Object.assign(new Error('changed'),{scopeChanged:true});}});
  await assert.rejects(attempt.result,error=>error.scopeChanged && !error.partialValue);
  for (const stop of [{statusCode:401},Object.assign(new Error('verify'),{manualVerification:true})]) {
    const blocked=run('funds',path=>path.endsWith('list/detail')?stop:undefined,independent);
    await assert.rejects(blocked.result,error=>(error.merchantStatus===401 || error.manualVerification) && !error.partialValue);
    assert.deepEqual(paths(blocked.calls),['common/get','order/list','order/list','list/detail']);
  }
});

test('the serialized passport reader flags business throttling without returning page text or subject', async t=>{
  const previous = globalThis.chrome;
  t.after(()=>{if(previous===undefined)delete globalThis.chrome;else globalThis.chrome=previous;});
  let passport;
  globalThis.chrome = {scripting:{executeScript:async({func,args})=>{
    const fetch = async url => Response.json(args[1].kind==='passport'
      ? {code:429,message:'private',data:profile} : ok(fake(url)));
    const injected = vm.runInNewContext('('+func.toString()+')',{AbortSignal,fetch,window:{},location:{href:independent.url}});
    const result = await injected(...args);
    if (args[1].kind==='passport') passport = result;
    return [{frameId:0,documentId:'doc',result}];
  }}};
  await assert.rejects(readShopMetric({...bound,...independent},'deposit',{financeVersion:1,pace:noop}),{rateLimited:true});
  assert.equal(passport.rateLimited,true);
  assert.doesNotMatch(JSON.stringify(passport),new RegExp(subject+'|private|text'));
});

test('130–133: identity, passport and region are distinct, only the refund list uses POST', async()=>{
  const {calls,result} = run('deposit');
  const value = await result;
  assert.equal(value.deposit_balance,'1200.0900');
  assert.equal(value.deposit_account.enough,false);
  assert.equal(value.deposit_account.margin_payable_amount,'1500.0000');
  assert.equal(value.deposit_account.margin_debt_freeze_amount,'20.0000');
  assert.equal(value.deposit_account.margin_normal_amount,null);
  assert.equal(value.deposit_flows[0].quote_amount,'-90.5000');
  assert.equal(value.deposit_flows[0].flow_id,flow(5).flow_id);
  assert.equal(value.deposit_flows[0].fee,'1.0000');
  assert.deepEqual(value.deposit_refunds,[{refund_id:'RF1',amount:'1.9354',currency:'USD',create_time:now,update_time:now}]);
  assert.doesNotMatch(JSON.stringify(value),new RegExp(subject+'|private|"raw"|user_id_str'));
  assert.deepEqual(calls.map(s=>s.method),['GET','GET','GET','GET','GET','POST']);
  assert.equal(calls[1].url,origin+'/passport/account/info/v2/?aid=6556&language=en&get_info_type=2');
  assert.equal(new URL(calls[2].url).searchParams.get('shop_id'),subject);
  assert.equal(new URL(calls[2].url).searchParams.get('sale_type'),'1');
  assert.deepEqual(calls.slice(3,5).map(x=>new URL(x.url).searchParams.get('flow_type')),['5','2']);
  assert.deepEqual(JSON.parse(calls[5].body),{biz_scenario:2,statuses:[0],pagination:{page:1,size:20}});
  assert.equal(calls[5].headers['content-type'],'application/json');
});

test('133/140: one-level refund fields survive normalization without copying unrelated charge or bank data',async()=>{
  const keyNames=['refund_order_id','refund_id','order_id','order_no','id','biz_order_id','trade_order_id','apply_id','statement_id'];
  const records=keyNames.map((key,i)=>({
    [key]:'RF'+i, ...(i+1<keyNames.length ? {[keyNames[i+1]]:'other'} : {}),
    refund_order_no:'not-the-record-key',bank:'private',buyer:{id:'private'},amount:'900',currency:'USD',
    create_time:now/1000,update_time:now+1000,status:123,
    ...(i%2 ? {'refund_amount.amount':'400.05','refund_amount.currency':'GBP'} :
      {refund_amount:{amount:'400.05',currency:'GBP',id:'private'}})
  }));
  const expected=records.map((_,i)=>({refund_id:'RF'+i,amount:'400.0500',currency:'GBP',create_time:now,update_time:now+1000}));
  for(const name of ['list','records','orders','order_list','refund_orders','items','data']) {
    const value=await run('deposit',(_,q,spec)=>spec.method==='POST'?{[name]:records,total:records.length}:undefined).result;
    assert.deepEqual(value.deposit_refunds,expected,name);
    const stored=cleanFinance('deposit',value);
    assert.deepEqual(stored.deposit_refunds,expected);
    assert.doesNotMatch(JSON.stringify(stored),/private|not-the-record-key|buyer|refund_order_no/);
    const projected=publicShopSummary({deposit:{observedAt:now,value:stored}},true);
    assert.doesNotMatch(JSON.stringify(projected),/RF\d|refund_id|deposit_refunds/);
  }
});

test('133: a missing currency, conflicting representations or unrelated identifiers cannot make up a refund',async()=>{
  const read=list=>run('deposit',(_,q,spec)=>spec.method==='POST'?{list,total:list.length}:undefined).result;
  const old=await read([refund(1)]);
  const prev={observedAt:now-5000,value:cleanFinance('deposit',old)};
  const base={refund_order_id:'R',amount:'800',currency:'CNY',refund_amount:{amount:'3.017'}};
  const missing=await read([base]);
  assert.deepEqual(missing.deposit_refunds,[{refund_id:'R',amount:'3.0170',currency:null,create_time:null,update_time:null}]);
  const row={...base,'refund_amount.amount':'3.01700'};
  assert.deepEqual((await read([row])).deposit_refunds,missing.deposit_refunds);
  for(const records of [
    [{refund_order_no:'display',buyer_id:'private'}],[{payer:{id:'private'}}],
    [{refund_id:'\r\n'}],[{refund_order_id:'a\nb'}],[{id:'1'.repeat(97)}],
    [{...row,'refund_amount.amount':'700'}],[{...row,'refund_amount.currency':'USD'}],
    [base,{...base,refund_amount:{amount:'8.55'}}]
  ]) {
    const value=await read(records);
    assert.equal(value.deposit_account.refunds_error,'incomplete');
    assert.equal(value.deposit_refunds,undefined);
    const merged=mergeFinance(prev,'deposit',now,cleanFinance('deposit',value));
    assert.deepEqual(merged.value.deposit_refunds,old.deposit_refunds);
    assert.equal(merged.fieldObservedAt.deposit_refunds,prev.observedAt);
  }
});

test('133: named containers win, then the first object list and the first in-scope flattened key',async()=>{
  const read=page=>run('deposit',(_,q,spec)=>spec.method==='POST'?page:undefined).result;
  const fields={refund_amount:{amount:'72.90',currency:'THB'},refund_order_no:'display-only',status:3};
  const cases=[
    [{refund:{id:' R1 '},buyer_id:'private'},'R1'],
    [{'refund_order.id':'R2'},'R2'],
    [{REFUND_ID:' R3 ',order:{id:'other'}},'R3'],
    [{refund_order:{id:0}},'0'],
    [{refund:{id:4},refund_id:5,refund_order_id:'R6'},'R6'],
    [{payer:{id:'private'},order_no:'R7'},'R7'],
    [{order:{id:'R8'},'order.id':'R8'},'R8'],
    [{refund_order_id:' ',trade_order:{id:'R9'}},'R9'],
    [{ignored:[{id:'private'}],statement:{id:'R10'}},'R10']
  ];
  const sample=cases.map(([key])=>({...key,...fields}));
  const value=await read({tags:['ignored'],unfamiliar:sample,other:[refund(20)],total:sample.length});
  const expected=cases.map(([,refund_id])=>({refund_id,amount:'72.9000',currency:'THB',create_time:null,update_time:null}));
  assert.deepEqual(value.deposit_refunds,expected);
  const saved=cleanFinance('deposit',value);
  assert.deepEqual(saved.deposit_refunds,expected);
  assert.doesNotMatch(JSON.stringify(saved),/private|buyer|payer|display-only|REFUND_ID|refund_order_no|unfamiliar/);
  assert.doesNotMatch(JSON.stringify(publicShopSummary({deposit:{observedAt:now,value:saved}},true)),/refund_id|R10/);
  const named=await read({unfamiliar:sample,data:[refund(4)],list:[refund(5)],total:1});
  assert.equal(named.deposit_refunds[0].refund_id,'RF5');
  assert.deepEqual((await read({unfamiliar:[],total:0})).deposit_refunds,[]);
});

test('133: unverified fallbacks and collisions cannot overwrite the last refund summary',async()=>{
  const read=page=>run('deposit',(_,q,spec)=>spec.method==='POST'?page:undefined).result;
  const previous=cleanFinance('deposit',await read({list:[refund(1)],total:1}));
  const previousAt=now-100000;
  for(const page of [
    {unfamiliar:[{id:'private',amount:'1'}]},
    {options:[],unfamiliar:[refund(2)]},
    {first:[{user_id:8}],second:[refund(1)]},
    {unfamiliar:[refund(2),{id:'private'}]},
    {list:[{buyer_id:123,refund:{id:456}}]},
    {list:[{bank:{id:123},'refund_order.id':456}]},
    {list:[{refund:{id:123},'refund.id':456}]},
    {list:[{refund:{nested:{id:'R'}}}]},
    {list:[{refund:{id:4.5}}]},
    {list:[{refund_order:{id:'x'.repeat(97)}}]},
    {list:[{refund_order:{id:' '.repeat(298)+'1234'}}]},
    {list:[{refund_order_no:'not-id',status:3}]},
    {list:[{REFUND_ID:'first\nsecond'}]}
  ]) {
    const value=await read(page);
    assert.equal(value.deposit_account.refunds_error,'incomplete',JSON.stringify(page));
    assert.equal(value.deposit_refunds,undefined);
    const merged=mergeFinance({observedAt:previousAt,value:previous},'deposit',now,cleanFinance('deposit',value));
    assert.deepEqual(merged.value.deposit_refunds,previous.deposit_refunds);
    assert.equal(merged.fieldObservedAt.deposit_refunds,previousAt);
  }
});

test('133: the first 60 scalar values include child keys but exclude arrays and deeper objects',async()=>{
  const read=record=>run('deposit',(_,q,spec)=>spec.method==='POST'?{list:[record],count:1}:undefined).result;
  // The transport preserves long integer tokens as strings. A rounded number
  // reaching the normalizer without that protection is not a usable key.
  assert.equal(depositRefund({refund:{id:2**53}}),null);
  assert.equal((await read({refund:{id:2**53}})).deposit_refunds[0].refund_id,'9007199254740992');
  const extra=Object.fromEntries(rows(56,i=>['key'+i,'x']));
  const before={meta:{...extra,skip:{x:1},null:null,yes:true},irrelevant:[],one:0};
  assert.equal((await read({...before,refund:{id:'last'}})).deposit_refunds[0].refund_id,'last');
  assert.equal((await read({...before,empty:'',refund:{id:'past-limit'}})).deposit_account.refunds_error,'incomplete');
  const limit=await read({...before,REFUND_ID:'last',refund_order_id:'past-limit'});
  assert.equal(limit.deposit_refunds[0].refund_id,'last');
});

test('133: a second page can change list labels without losing order or duplicating records',async()=>{
  const ids=rows(21,i=>String(9007199254740993100n+BigInt(i)));
  const records=ids.map(id=>({refund_order:{id},refund_amount:money('123')}));
  const {result,calls}=run('deposit',(_,q,spec)=>{
    if(spec.method!=='POST')return;
    const page=JSON.parse(spec.body).pagination.page;
    return page===1?{items:records.slice(0,20),total:21}:{unfamiliar:records.slice(20),total:21};
  });
  assert.deepEqual((await result).deposit_refunds.map(row=>row.refund_id),ids);
  assert.deepEqual(calls.filter(c=>c.method==='POST').map(c=>JSON.parse(c.body).pagination),[{page:1,size:20},{page:2,size:20}]);
});

function repeatedRefundPages(pages) {
  return page=>{
    const list=rows(20,refund,(page-1)*20);
    if(page>=pages)list[19]=refund(pages===1?0:19);
    return {list,total:20*pages};
  };
}

test('133/140/94: repeated refund IDs cannot replace history or turn a short result into a capped success',async()=>{
  const good=cleanFinance('deposit',await run('deposit').result);
  let previous={value:good,observedAt:now};
  for(const pages of [1,2,10]){
    const get=repeatedRefundPages(pages);
    const {calls,result}=run('deposit',(path,q,spec)=>spec.body?get(JSON.parse(spec.body).pagination.page):undefined);
    const value=await result;
    assert.equal(calls.filter(r=>r.body).length,pages);
    assert.equal(value.deposit_account.refunds_error,'incomplete');
    assert.equal(value.deposit_refunds,undefined);
    assert.equal(value.refunds_capped,undefined);
    assert.equal(value.deposit_flows.length,2);
    previous=mergeFinance(previous,'deposit',now+pages,cleanFinance('deposit',value));
    assert.deepEqual(previous.value.deposit_refunds,good.deposit_refunds);
    assert.equal(previous.fieldObservedAt.deposit_refunds,now);
    assert.equal(previous.observedAt,now+pages);
    assert.doesNotMatch(JSON.stringify(publicShopSummary({deposit:previous},true)),/RF1|bank|private/);
  }
  const empty=await run('deposit',(path,q,spec)=>spec.body?{orders:[],total:0}:undefined).result;
  const cleared=mergeFinance(previous,'deposit',now+11,cleanFinance('deposit',empty));
  assert.deepEqual(cleared.value.deposit_refunds,[]);
  assert.equal(cleared.fieldObservedAt,undefined);
  const repeating=repeatedRefundPages(1)(1).list;
  const stuck=await run('deposit',(_,q,spec)=>spec.body?{orders:repeating,total:340}:undefined).result;
  assert.equal(stuck.deposit_account.refunds_error,'incomplete');
  assert.equal(stuck.refunds_capped,undefined);
});

test('94/133/140: a repeated refund without a total cannot silently replace history on the last short page',async()=>{
  const old=cleanFinance('deposit',await run('deposit').result);
  const read=pages=>run('deposit',(_,q,spec)=>spec.body?pages[JSON.parse(spec.body).pagination.page-1]:undefined);
  for(const pages of [
    [{records:[refund(2),refund(2)]}],
    [{orders:rows(20,refund)},{items:[refund(19),refund(20)]}],
    [{orders:rows(20,refund),total:21},{items:[refund(19),refund(20)],total:21}]
  ]){
    const {calls,result}=read(pages);
    const value=await result;
    assert.equal(calls.filter(c=>c.body).length,pages.length);
    assert.equal(value.deposit_account.refunds_error,'incomplete');
    const kept=mergeFinance({observedAt:now-1,value:old},'deposit',now,cleanFinance('deposit',value));
    assert.deepEqual(kept.value.deposit_refunds,old.deposit_refunds);
    assert.equal(kept.fieldObservedAt.deposit_refunds,now-1);
    assert.equal(kept.value.deposit_flows.length,2);
  }
  assert.deepEqual((await read([{records:[]}]).result).deposit_refunds,[]);
  const verified=await read([{orders:rows(20,refund)},{orders:[refund(20)]}]).result;
  assert.equal(verified.deposit_refunds.length,21);
});

test('local sellers skip even detail retries before passport while funds still load on the same site',async()=>{
  for(const seller of [{seller_type:2},{seller_type:'2',shop_type:1},{seller_type:null,shop_type:2}]){
    const fixture=path=>path.endsWith('common/get')?{seller:{...identity,...seller}}:undefined;
    for(const part of ['deposit','deposit_flows','deposit_refunds']){
      const attempt=run('deposit',fixture,independent,[part]);
      assert.equal(await attempt.result,null);
      assert.deepEqual(paths(attempt.calls),['common/get']);
    }
    assert.equal((await run('funds',fixture,independent).result).funds.payouts.length,1);
  }
  const unknown=run('deposit',path=>path.endsWith('common/get')?
    {seller:{...identity,seller_type:null,shop_biz_type:5}}:undefined);
  await assert.rejects(unknown.result,/账户类型/);
  assert.deepEqual(paths(unknown.calls),['common/get']);
});

test('only a matching seller can supply a missing type, and an omitted field cannot erase a confirmed type',async()=>{
  const types=[];
  const source={...independent,onSellerType:type=>types.push(type)};
  const fixture=fields=>path=>path.endsWith('common/get')?{seller:{...identity,...fields}}:undefined;
  for(const group of ['identity','deposit','funds']){
    await run(group,fixture({shop_type:'2',seller_type:null}),source).result;
    await assert.rejects(run(group,fixture({seller_id:'999'}),source).result,{scopeChanged:true});
    const conflict=run(group,fixture({seller_type:2}),{...source,shop:{...shop,sellerType:1}});
    await assert.rejects(conflict.result,{scopeChanged:true});
    assert.equal(conflict.calls.length,1);
  }
  assert.deepEqual(types,[2,2,2]);
  const missing=fixture({seller_type:undefined,shop_biz_type:5});
  await assert.rejects(run('deposit',missing,source).result,{depositIssue:'seller_type'});
  const local=run('deposit',missing,{...source,shop:{...shop,sellerType:2}});
  assert.equal(await local.result,null);
  assert.equal(local.calls.length,0);
  const cross=await run('deposit',missing,{...source,shop:{...shop,sellerType:1}},['deposit']).result;
  assert.equal(cross.deposit_account.sale_type,1);
});

test('a local type seen in a stale document cannot be reported after the final seller check fails',async()=>{
  const types=[];
  let checks=0;
  const source={...independent,onSellerType:type=>types.push(type),assertCurrent:async()=>{
    if(++checks===2)throw Object.assign(Error(),{scopeChanged:true});
  }};
  const attempt=run('deposit',()=>({seller:{...identity,seller_type:2}}),source);
  await assert.rejects(attempt.result,{scopeChanged:true});
  assert.deepEqual(types,[]);
  assert.deepEqual(paths(attempt.calls),['common/get']);
});

test('130–131: unknown subject or sale type stops, unopened is zero, opened needs a real balance',async()=>{
  for (const [seller,expected] of [[{seller_type:1,shop_biz_type:5},1],[{shop_type:'1'},1]]) {
    const {calls,result} = run('deposit',path=>path.endsWith('common/get') ?
      {seller:{...identity,seller_type:null,...seller}} : path.endsWith('account/get') ? {opened:false} : undefined);
    const value = await result;
    assert.equal(value.deposit_balance,'0');
    assert.equal(value.deposit_account.sale_type,expected);
    assert.equal(value.deposit_currency,undefined);
    assert.deepEqual(value.deposit_flows,[]);
    assert.equal(calls.length,3);
  }
  for (const [path,value,count] of [['common/get',{seller:{...identity,seller_type:8}},1],
    ['info/v2/',9007199254740994,2],['info/v2/','a',2],['account/get',{opened:true,currency:'USD'},3],
    ['account/get',{opened:true,available_balance:'0'},3],['account/get',{currency:'USD'},3]]) {
    const attempt=run('deposit',name=>name.endsWith(path)?value:undefined);
    await assert.rejects(attempt.result);
    assert.equal(attempt.calls.length,count);
  }
  for(const group of ['funds','deposit']) {
    const attempt=run(group,()=>({seller:{...identity,shop_region:'SG'}}));
    await assert.rejects(attempt.result,{scopeChanged:true});
    assert.equal(attempt.calls.length,1);
  }
});

test('132–133: combined 50-page limit, independent 10-page refund limit, no cross-page duplicate amounts',async()=>{
  const {calls,result} = run('deposit',(path,q,spec)=>{
    if(path.endsWith('flow/list'))return {records:rows(20,flow,(Number(q.get('page'))-1)*20),count:1070};
    if(spec.method==='POST')return {orders:rows(20,refund,(JSON.parse(spec.body).pagination.page-1)*20),count:300};
  });
  const value=await result;
  assert.equal(calls.length,63);
  assert.equal(value.deposit_flows.length,1000);
  assert.equal(value.deposit_refunds.length,200);
  assert.ok(value.flows_capped && value.refunds_capped);
  const dup=await run('deposit',path=>path.endsWith('flow/list')?{records:[flow(1)],count:1}:undefined).result;
  assert.equal(dup.deposit_account.flows_error,'incomplete');
  assert.equal(dup.deposit_flows,undefined);
  assert.equal(dup.deposit_refunds.length,1);
});

test('132–134: failing one tab drops both, 429 skips refunds, verification or document changes stop the read',async()=>{
  for(const statusCode of [429,503]){
    const {calls,result}=run('deposit',(_,q)=>q.get('flow_type')==='2'?{statusCode}:undefined);
    const v=await result;
    assert.equal(v.deposit_balance,'1200.0900');
    assert.equal(v.deposit_flows,undefined);
    assert.equal(v.deposit_account.flows_error,statusCode===429?'limited':'failed');
    assert.equal(v.deposit_refunds?.length,statusCode===429?undefined:1);
    assert.equal(calls.length,statusCode===429?5:6);
  }
  const v=await run('deposit',(_,q,spec)=>spec.body?{records:[{user_id:subject}]}:undefined).result;
  assert.equal(v.deposit_account.refunds_error,'incomplete');
  assert.equal(v.deposit_flows.length,2);
  for(const flag of ['manualVerification','scopeChanged']){
    const attempt=run('deposit',(_,q)=>q.get('flow_type')==='5'?Object.assign(new Error('stop'),{[flag]:true}):undefined);
    await assert.rejects(attempt.result,{[flag]:true});
    assert.equal(attempt.calls.length,4);
  }
});

test('143–146: four statements, nonzero transfers and independent errors',async()=>{
  const {calls,result}=run('funds');
  const {funds}=await result;
  assert.deepEqual(funds.statement,{currency:'USD',settled_amount:'100.0000',adjustment_amount:'-5.0000',
    paid_amount:'70.0000',unsettled_amount:'20.0000'});
  assert.equal(calls.length,6);
  assert.equal(funds.payouts[0].payment_id,payout(0).payment_id);
  assert.equal(funds.payouts[0].settle_amount,'99.5678');
  assert.equal(funds.payouts[0].paid_at,now);
  assert.equal(funds.payouts[0].currency,'CNY');
  assert.doesNotMatch(JSON.stringify(funds),/private/);
  for (const field of ['list/detail','payment/list']){
    const v=await run('funds',path=>path.endsWith(field)?{statusCode:502}:undefined).result;
    assert.equal(!!v.funds.payouts,field!=='payment/list');
    assert.equal(!!v.funds.statement,field!=='list/detail');
    await assert.rejects(run('funds',path=>path.endsWith(field)?{statusCode:429}:undefined).result,{rateLimited:true});
  }
  await assert.rejects(run('funds',path=>path.includes('/pay/')?{statusCode:503}:undefined).result);
  const mixed=await run('funds',path=>path.endsWith('list/detail')?{sum_payable_amount:money('12','EUR')}:undefined).result;
  assert.ok(mixed.funds.payouts && mixed.funds.statement_error);
  assert.equal(mixed.funds.statement,undefined);
  assert.throws(()=>statementAmounts({paid:{amount:'-5'}}),/币种/);
  assert.throws(()=>statementAmounts({paid:{amount:'1e4'}}),/金额/);
  assert.equal(statementAmounts({}).currency,null);
});

test('T09: one strict balance, ambiguous seller text withheld and conflicting legacy values left unknown',()=>{
  for (const [input,expected] of [['12.34','12.3400'],['1,234.56','1234.5600'],['1.234,56','1234.5600'],
    ['12.3456','12.3456'],['0','0.0000'],['1234567890123456.90','1234567890123456.9000']]) {
    const data = depositAccount({...account,available_balance:input},2);
    assert.equal(data.deposit_balance,expected);
    assert.equal(data.deposit_account.available_balance,expected);
    assert.deepEqual(cleanFinance('deposit',data),data);
  }
  for (const input of ['12.345','12,345','-US$1.234','1,23,456']) {
    assert.throws(()=>depositAccount({...account,available_balance:input},2));
    assert.equal(displayAmount(input),null);
    const data=depositAccount({...account,margin_payable_amount:input},2);
    assert.equal(data.deposit_account.margin_payable_amount,null);
    assert.equal(data.deposit_balance,'1200.0900');
  }
  const value=depositAccount({...account,available_balance:'12.3450'},2);
  value.deposit_account.available_balance='12345.0000';
  assert.throws(()=>cleanFinance('deposit',value),{status:400});
  const view=publicShopSummary({deposit:{value,observedAt:now}},true).deposit.value;
  assert.equal(view.deposit_balance,null);
  assert.equal(view.deposit_account.available_balance,null);
  assert.equal(value.deposit_balance,'12.3450');
  const different=depositAccount({...account,margin_payable_amount:'EUR 12.50'},2);
  assert.equal(different.deposit_account.margin_payable_amount,null);
  assert.equal(different.deposit_account.margin_debt_freeze_amount,'20.0000');
  different.deposit_account.currency='EUR';
  assert.throws(()=>cleanFinance('deposit',different),{status:400});
  const old=publicShopSummary({deposit:{value:different,observedAt:now}},true).deposit.value;
  assert.equal(old.deposit_currency,null);
  assert.equal(old.deposit_balance,null);
  assert.equal(old.deposit_account.margin_debt_freeze_amount,null);
  assert.equal(different.deposit_currency,'USD');
});

test('T09/T10: values below precision and malformed statuses do not become zero',async()=>{
  for (const amount of ['0.00001','-0.00001',0.00001,-0.00001]) assert.equal(displayAmount(amount),null);
  assert.equal(displayAmount('0.00000'),'0.0000');
  const list=[true,[],null,'   ','20',0].map((payment_status,i)=>({
    ...payout(i),payment_status,payment_success_time:true,payment_amount:money('0.00001')
  }));
  const data=await run('funds',path=>path.endsWith('payment/list')?{payment_records:list}:undefined).result;
  assert.deepEqual(data.funds.payouts.map(r=>r.payment_status),[null,null,null,null,20,0]);
  assert.ok(data.funds.payouts.every(r=>r.amount===null&&r.paid_at===null));
});

test('T10: absent amount cannot act as a zero payment or refresh a retained statement',async()=>{
  const parts={settled:money('80'),adjustment:money('5'),unsettled:money('20')};
  assert.equal(statementAmounts(parts).paid_amount,null);
  assert.equal(statementAmounts({...parts,paid:money('0')}).paid_amount,'0.0000');
  assert.equal(statementAmounts({...parts,paid:money('12.345')}).paid_amount,'12.3450');
  assert.throws(()=>statementAmounts({...parts,paid:{amount:'0'}}),/币种/);
  const previous={value:await run('funds').result,observedAt:now-100};
  for (const missing of ['statement/order/list','list/detail','stat/info']) {
    const data=await run('funds',path=>path.endsWith(missing)?{}:undefined).result;
    assert.equal(data.funds.statement_error,'incomplete');
    assert.equal(data.funds.statement,undefined);
    const next=mergeFinance(previous,'funds',now,cleanFinance('funds',data));
    assert.deepEqual(next.fieldObservedAt,{statement:now-100});
    assert.deepEqual(next.value.funds.statement,previous.value.funds.statement);
    assert.equal(next.value.funds.payouts.length,1);
  }
  const zero=statementAmounts({...parts,paid:money('0')});
  assert.throws(()=>cleanFinance('funds',{funds:{statement:{...zero,paid_amount:null}}}),{status:400});
  const unknown={currency:null,paid_amount:'0.0000',settled_amount:'0.0000',unsettled_amount:'0.0000',adjustment_amount:'0.0000'};
  assert.throws(()=>cleanFinance('funds',{funds:{statement:unknown}}),{status:400});
});

test('T11/145: Beijing calendar boundary, empty vs invalid list, page cutoff and partial window',async()=>{
  assert.equal(payoutCutoff(Date.UTC(2026,11,31,16)),Date.UTC(2026,10,23,16));
  assert.equal(payoutCutoff(now),Date.UTC(2026,9,24,16));
  const payments=async reply=>(await run('funds',(p,q)=>p.endsWith('payment/list')?reply(Number(q.get('from'))):undefined).result).funds;
  assert.deepEqual((await payments(()=>({payment_records:[]}))).payouts,[]);
  for(const data of [{},{payment_records:null},{payment_records:'broken'},
    {payment_records:[],search_next_has_more:true},{payment_records:[payout(1)],search_next_has_more:true},
    {payment_records:[payout(1),payout(1)]},{payment_records:[],search_next_has_more:'true'}]){
    const bad=await payments(()=>data);
    assert.ok(bad.statement);
    assert.equal(bad.payouts_error,'incomplete');
    assert.equal(bad.payouts,undefined);
  }
  const repeated=await payments(from=>({payment_records:from?[payout(49)]:rows(50,payout)}));
  assert.equal(repeated.payouts_error,'incomplete');
  const complete=await payments(from=>({payment_records:from?[payout(50)]:rows(50,payout),search_next_has_more:!from}));
  assert.equal(complete.payouts.length,51);
  const cap=await payments(from=>({payment_records:rows(50,payout,from)}));
  assert.equal(cap.payouts_since,payout(499).payment_start_time);
  assert.equal(cap.payouts.length,500);
  assert.equal(cap.payouts_capped,true);
  for (const last of [false,true]){
    const before=await payments(from=>{
      const list=rows(50,payout,from);
      if(last)list.at(-1).payment_start_time=(payoutCutoff(now)-1000)/1000;
      return {payment_records:list,search_next_has_more:last};
    });
    assert.equal(before.payouts_since,payoutCutoff(now));
    assert.equal(before.payouts.length,50);
  }
});

test('T11: a missing success date or ambiguous status cannot imply a verified zero month',()=>{
  const project=row=>publicShopSummary({funds:{observedAt:now,value:{funds:{payouts:[row]}}}},true,now).funds.value.funds;
  for (const row of [{payment_status:20,paid_at:null},{payment_status:null,paid_at:now},{}]) {
    assert.equal(project(row).payout_dates_incomplete,true);
    assert.deepEqual(project(row).payouts,[]);
  }
  for (const row of [{payment_status:10},{paid_at:now},{payment_status:20,paid_at:now}]) {
    assert.equal(project(row).payout_dates_incomplete,undefined);
  }
});

test('T12: a capped or missing list retains old payouts and date until a verified empty window',async()=>{
  const first=await run('funds').result;
  const {statement,payouts,payouts_since}=first.funds;
  const partial={statement,payouts:[],payouts_since:now-1,payouts_capped:true};
  let previous={observedAt:now-100,value:first};
  for (const funds of [{statement,payouts_error:'incomplete'},partial,partial]){
    previous=mergeFinance(previous,'funds',now,cleanFinance('funds',{funds}));
    assert.deepEqual(previous.fieldObservedAt,{payouts:now-100});
    assert.equal(previous.value.funds.payouts_since,payouts_since);
    assert.deepEqual(previous.value.funds.payouts,payouts);
    assert.equal(previous.value.funds.payouts_error,'incomplete');
    assert.equal(previous.value.funds.payouts_capped,undefined);
  }
  const initial=mergeFinance(null,'funds',now,{funds:partial});
  assert.deepEqual(initial.value.funds,{statement,payouts_error:'incomplete'});
  const confirmed=mergeFinance(previous,'funds',now+1,{funds:{statement,payouts:[],payouts_since}});
  assert.deepEqual(confirmed.value.funds.payouts,[]);
  assert.equal(confirmed.value.funds.payouts_error,undefined);
  assert.equal(confirmed.fieldObservedAt,undefined);
});

const base = new URL('../../tk-aurora-3.3.2-audit/recovered/',import.meta.url);
const factoryPath = new URL('project/common/pluginShopSummary__background__bK9pW.js',base);
const background = new URL('readable/static/background/index.js',base);
const parity = {skip:existsSync(factoryPath) && existsSync(background) ? false : '未配置极光 v3.3.2 原包'};

test('133: a full page stops at the raw total exactly as in the 3.3.2 POST reader',parity,async()=>{
  for(const pages of [1,2,10]){
    let page=0;
    const get=repeatedRefundPages(pages);
    const {response,expected}=await originalMetric('deposit',url=>url.includes('refund/order/list')?get(++page):fake(url));
    const {calls,result}=run('deposit',(_,q,spec)=>spec.body?get(JSON.parse(spec.body).pagination.page):undefined);
    await result;
    const bodies=calls=>calls.filter(r=>r.method==='POST').map(r=>r.body);
    assert.equal(model().normalizeShopDeposit(response).deposit_refunds.length,20*pages);
    assert.equal(bodies(expected).length,pages);
    assert.deepEqual(bodies(calls),bodies(expected));
  }
});

function model() {
  const factory=vm.runInNewContext(readFileSync(factoryPath,'utf8'),{
    _0x503239:noop,_0x3814db:noop,a0_0x3997:noop
  },{timeout:1000});
  const ref={};
  factory(()=>({defineInteropFlag:noop,export(obj,key,get){Object.defineProperty(obj,key,{get});}}),{},ref);
  return ref;
}
test('131/144: offline comparison with the v3.3.2 balance and formatted money parsers',parity,()=>{
  const ref=model();
  for(const [text,currency] of [['1,509.9321 USD','USD'],['-US$19.45','USD'],['−¥1 230.02','CNY'],['12.456,01 €','EUR'],
    ['19,2','SGD'],['￥1\u00a0000','JPY'],['0','GBP'],['Rp 400.00','IDR'],['₫9999999999999999.99','VND']]){
    assert.equal(balanceAmount(text,currency),ref.parseShopDepositMoney(text,currency));
  }
  for(const v of ['','1.11111','--5','$X','12345678901234567',null,4]){
    assert.throws(()=>balanceAmount(v,'USD'));
    assert.throws(()=>ref.parseShopDepositMoney(v,'USD'));
  }
  // Single separators followed by three digits intentionally diverge from
  // the legacy thousands guess. The T09 test covers them separately.
  for(const value of ['(+10.94)','-90.5','−0.0','1.500,41','₱123,45','20-','S$999.23456',0,1.23994,
    '1,222,334.9501','555555555555555','',null,undefined,'-','1-2',NaN]){
    assert.equal(displayAmount(value),ref.parseShopMoneyText(value),String(value));
  }
});

// Only evaluate the standalone metric reader with a mock location, clock
// and functions. The extension, credentials and network are never loaded.
async function originalMetric(group,fixture=fake) {
  const text=readFileSync(background,'utf8');
  const source=JSON.parse(text.match(/let _0x2f6437 = (".*");\r?$/m)[1]);
  const expected=[];
  const window={location:new URL(url),fetch:async(address,init)=>{
    expected.push({url:address,method:init.method,body:init.body,headers:init.headers??{}});
    return Response.json(ok(fixture(address)));
  }};
  const read=vm.runInNewContext(source,{window,URL,URLSearchParams,AbortController,
    Date:class extends Date{static now(){return now;}},
    setTimeout:(cb,ms)=>{if(ms<=1000)cb();},clearTimeout:noop},{timeout:1000});
  const response=await read({shop_id:sellerId,region_code:shop.region,source_url:sourceUrl,operation:group});
  assert.equal(response.error,undefined);
  return {response,expected};
}

test('133: a valid 3.3.2 refund key takes precedence over an unrelated truncated identifier',parity,async()=>{
  const privateId='private'.repeat(50);
  const list=[
    {payer_id:privateId,refund_id:'RF1'},
    {refund_order_id:'RF2',order_id:privateId},
    {refund:{id:'RF3'},buyer:{id:privateId}}
  ].map(ids=>({...ids,refund_amount:money('7')}));
  const page={list,total:list.length};
  const {response}=await originalMetric('deposit',url=>url.includes('refund/order/list')?page:fake(url));
  const expected=Array.from(model().normalizeShopDeposit(response).deposit_refunds,r=>r.refund_id);
  const read=data=>run('deposit',(_,q,spec)=>spec.method==='POST'?data:undefined).result;
  const saved=cleanFinance('deposit',await read(page));
  assert.deepEqual(expected,['RF1','RF2','RF3']);
  assert.deepEqual(saved.deposit_refunds?.map(r=>r.refund_id),expected);
  assert.doesNotMatch(JSON.stringify(saved),/private|payer|buyer/);
  for(const entry of [{payer_id:privateId,refund:{id:'RF4'}},{refund_order_id:' '.repeat(298)+'1234',refund_id:'RF5'}]){
    const rejected=await read({list:[entry],total:1});
    assert.equal(rejected.deposit_account.refunds_error,'incomplete');
    assert.equal(rejected.deposit_refunds,undefined);
  }
});

test('94/145/154: capped window keeps the last known page boundary as in 3.3.2 when later timestamps are missing',parity,async()=>{
  for(const lastKnown of [8,7,-1]){
    const page=from=>{
      const list=rows(50,payout,from);
      if(from/50>lastKnown)delete list.at(-1).payment_start_time;
      return {payment_records:list,search_next_has_more:true};
    };
    const original=await originalMetric('funds',endpoint=>{
      const target=new URL(endpoint);
      return target.pathname.endsWith('/payment/list')?page(+target.searchParams.get('from')):fake(endpoint);
    });
    const expected=model().normalizeShopFunds(original.response).funds;
    const {result,calls}=run('funds',(path,q)=>path.endsWith('/payment/list')?page(+q.get('from')):undefined);
    const {funds}=await result;
    assert.equal(calls.filter(c=>c.url.includes('/payment/list')).length,10);
    assert.equal(funds.payouts_since,expected.payouts_since);
    if(lastKnown<0){
      assert.equal(funds.payouts_error,'incomplete');
      assert.equal(funds.payouts,undefined);
      assert.ok(funds.statement);
    }else{
      assert.equal(funds.payouts_since,payout((lastKnown+1)*50-1).payment_start_time);
      assert.equal(funds.payouts_capped,true);
      assert.equal(funds.payouts.length,500);
      assert.equal(funds.payouts.at(-1).started_at,null);
      assert.deepEqual(funds.payouts,JSON.parse(JSON.stringify(expected.payouts)));
      assert.deepEqual(cleanFinance('funds',{funds}).funds,funds);
    }
  }
});

const payoutList=rates=>({payment_records:rates.map((payment_exchange_rate,i)=>({
  ...payout(i),payment_exchange_rate,payment_status:20
}))});
const payoutFixture=data=>path=>path.endsWith('/payment/list')?data:undefined;

test('145/152/154: compare 3.3.2 receipt precision including long decimals, numeric exponents and whitespace',parity,async()=>{
  const data=payoutList(['  0.12345678901234567890  ','1.'+'23456789'.repeat(5),1e-7,'1.44E-6',null,'',4.01,'0']);
  const {response}=await originalMetric('funds',url=>payoutFixture(data)(new URL(url).pathname)??fake(url));
  const result=await run('funds',payoutFixture(data),{payoutRateChars:32}).result;
  const actual=cleanFinance('funds',result);
  const expected=JSON.parse(JSON.stringify(model().normalizeShopFunds(response)));
  assert.deepEqual(actual,expected);
  assert.equal(actual.funds.payouts[1].exchange_rate.length,32);
  const projected=publicShopSummary({funds:{value:actual,observedAt:now}},true,now);
  assert.equal(projected.funds.value.funds.payouts.length,data.payment_records.length);
  assert.doesNotMatch(JSON.stringify(projected),/exchange_rate|payment_id|23456789/);
});

test('145/152/154: keep v1 validators for older services and never upload free text when a receipt format changes',async()=>{
  const data=payoutList(['1.45','0.123456789012345678',[1.2],{},'private','1234 private',Infinity,'1e309',true,'1.2e-7']);
  for(const payoutRateChars of [undefined,0,'32',999,32]) {
    const current=await run('funds',payoutFixture(data),{payoutRateChars}).result;
    const {payouts}=cleanFinance('funds',current).funds;
    const expanded=payoutRateChars===32;
    assert.deepEqual(payouts.map(row=>row.exchange_rate),['1.45',expanded?'0.123456789012345678':null,
      null,null,null,null,null,null,null,expanded?'1.2e-7':null]);
    assert.equal(current.funds.statement.adjustment_amount,'-5.0000');
  }
  for(const exchange_rate of ['1'.repeat(33),'1 e-7','1.2 '.repeat(3),'private','+2%',1.45,['3.14'],'4e5000']) {
    assert.throws(()=>cleanFinance('funds',{funds:{payouts_since:now,payouts:[{payment_id:'a',exchange_rate}]}}),/资金指标/);
  }
});

test('133: compare one-level refund keys and fallback array order with the v3.3.2 reader and normalizer',parity,async()=>{
  const extra=Object.fromEntries(rows(58,i=>['k'+i,i]));
  const records=[
    {refund_order:{id:100},order_no:'explicit',refund:{id:200}},
    {'refund_order.id':'DE-2',id:' '},
    {refund:{id:301},REFUND_ID:'second'},
    {REFUND_ID:' DE-4 ',refund:{id:40}},
    {refund_order:{id:0}},
    {meta:extra,noop:[],flag:true,refund:{id:'60th'},refund_id:'outside'}
  ];
  const page={tags:['abc'],another:records,unrelated:[refund(91)],total:records.length};
  const {response}=await originalMetric('deposit',address=>new URL(address).pathname.endsWith('refund/order/list')?page:fake(address));
  const expected=Array.from(model().normalizeShopDeposit(response).deposit_refunds,r=>r.refund_id);
  assert.deepEqual(expected,['explicit','DE-2','301','DE-4','0','60th']);
  const value=await run('deposit',(_,q,spec)=>spec.method==='POST'?page:undefined).result;
  assert.deepEqual(value.deposit_refunds.map(r=>r.refund_id),expected);
});

const plainRefundAmounts=()=>[
  {refund_id:'nested',amount:money('4.12','THB'),currency:'USD'},
  {refund_id:'flat','amount.amount':'4.12','amount.currency':'THB',currency:'USD'},
  {refund_id:'no-code','amount.amount':'0',currency:'USD'},
  {refund_id:'no-value','amount.currency':'GBP'},
  {refund_id:'both',amount:money('4.1200','THB'),'amount.amount':'4.12','amount.currency':'THB'},
  {refund_id:'specific','amount.amount':'4.12','amount.currency':'THB',refund_amount:money('3.12','SGD')},
  {refund_id:'sixty',meta:Object.fromEntries(rows(58,i=>['key'+i,'private'])),'amount.amount':'5','amount.currency':'MYR'}
];

test('133/140: original 3.3.2 records have identical plain money keys for nested and dotted input',parity,async()=>{
  const records=plainRefundAmounts();
  const {response}=await originalMetric('deposit',address=>new URL(address).pathname.endsWith('refund/order/list')?
    {records,total:records.length}:fake(address));
  const data=model().normalizeShopDeposit(response).deposit_refunds;
  assert.deepEqual(Array.from(data,r=>[r.refund_id,r.raw['amount.amount'],r.raw['amount.currency']]),[
    ['nested','4.12','THB'],['flat','4.12','THB'],['no-code','0',undefined],['no-value',undefined,'GBP'],
    ['both','4.12','THB'],['specific','4.12','THB'],['sixty','5',undefined]
  ]);
});

test('133/140: normalize already flattened plain money without borrowing any outer currency or overwriting a conflict',async()=>{
  const read=list=>run('deposit',(_,q,spec)=>spec.method==='POST'?{list,total:list.length}:undefined).result;
  const current=cleanFinance('deposit',await read(plainRefundAmounts()));
  assert.deepEqual(current.deposit_refunds.map(r=>[r.refund_id,r.amount,r.currency]),[
    ['nested','4.1200','THB'],['flat','4.1200','THB'],['no-code','0.0000',null],['no-value',null,'GBP'],
    ['both','4.1200','THB'],['specific','3.1200','SGD'],['sixty','5.0000',null]
  ]);
  assert.doesNotMatch(JSON.stringify(current),/private|amount\.amount|amount\.currency/);
  for(const delta of [{'amount.amount':'9'},{'amount.currency':'GBP'}, {amount:'5',currency:'USD'}]){
    const bad=cleanFinance('deposit',await read([{...plainRefundAmounts()[4],...delta}]));
    assert.equal(bad.deposit_account.refunds_error,'incomplete');
    const next=mergeFinance({value:current,observedAt:now-3000},'deposit',now,bad);
    assert.deepEqual(next.value.deposit_refunds,current.deposit_refunds);
    assert.equal(next.fieldObservedAt.deposit_refunds,now-3000);
  }
});

const refundBoundaryRecords=()=>{
  const extras=count=>({meta:Object.fromEntries(rows(count,i=>['extra'+i,'private']))});
  return [
    {refund_id:'last-pair',...extras(57),refund_amount:money('100.56'),create_time:now/1000,update_time:now},
    {refund_id:'last-amount',...extras(58),refund_amount:money('101.45'),currency:'THB'},
    {refund_id:'no-money',...extras(59),refund_amount:money('3.50'),amount:money('900'),create_time:now/1000},
    {order_id:'last-created',...extras(58),create_time:now/1000,update_time:now},
    {order_id:'last-updated',...extras(58),update_time:now,create_time:now/1000},
    {refund:{id:'ignore-conflict'},refund_amount:money('35.20'),...extras(57),'refund_amount.amount':'99.50'},
    {refund:{id:'split'},...extras(58),'refund_amount.currency':'GBP','refund_amount.amount':'8.90'},
    {refund_id:'item',...extras(57),amount:money('5.91','THB'),bank_account:'private'}
  ];
};

test('133/140: order amount, currency and both times use the same 60 scalar window as the refund ID',async()=>{
  const list=refundBoundaryRecords();
  const result=await run('deposit',(_,q,spec)=>spec.method==='POST'?{list,total:list.length}:undefined).result;
  const record=(refund_id,amount=null,currency=null,create_time=null,update_time=null)=>({refund_id,amount,currency,create_time,update_time});
  const expected=[record('last-pair','100.5600','USD'),record('last-amount','101.4500'),record('no-money'),
    record('last-created',null,null,now),record('last-updated',null,null,null,now),record('ignore-conflict','35.2000','USD'),
    record('split',null,'GBP'),record('item','5.9100','THB')];
  assert.deepEqual(list.map(r=>depositRefund(r)),expected);
  assert.deepEqual(result.deposit_refunds,expected);
  assert.deepEqual(cleanFinance('deposit',result).deposit_refunds,expected);
  assert.doesNotMatch(JSON.stringify(result),/private|bank_account|extra1/);
});

test('133/140: Aurora v3.3.2 only flattens the first 60 scalars, even when this splits a money object',parity,async()=>{
  const records=refundBoundaryRecords();
  const {response}=await originalMetric('deposit',address=>new URL(address).pathname.endsWith('refund/order/list')?
    {records,total:records.length}:fake(address));
  const data=model().normalizeShopDeposit(response).deposit_refunds;
  assert.equal(data.length,records.length);
  const columns=Array.from(data,r=>Object.keys(r.raw).filter(k=>!k.startsWith('meta.')));
  assert.deepEqual(columns,[
    ['refund_id','refund_amount.amount','refund_amount.currency'],['refund_id','refund_amount.amount'],['refund_id'],
    ['order_id','create_time'],['order_id','update_time'],['refund.id','refund_amount.amount','refund_amount.currency'],
    ['refund.id','refund_amount.currency'],['refund_id','amount.amount','amount.currency']
  ]);
  assert.equal(data[5].raw['refund_amount.amount'],'35.20');
});

test('133: unrelated fallback arrays cannot claim a refund using fields outside the original limits',async()=>{
  const read=record=>run('deposit',(_,q,spec)=>spec.method==='POST'?{unknown:[record],total:1}:undefined).result;
  const prior={observedAt:now-50000,value:cleanFinance('deposit',await read(refund(7)))};
  const fields=Object.fromEntries(rows(59,i=>['x'+i,i]));
  for(const candidate of [
    {id:'unrelated',...fields,refund_id:'late'},
    {id:'unrelated',...fields,refund_amount:money(10)},
    {id:'unrelated',refund_amount:[{bank:'private'}]},
    {id:'unrelated',refund_amount:{amount:null,currency:null}},
    {id:'unrelated','':{refund_id:'not-a-top-level-id'}},
    {id:'unrelated',refund_amount:{nested:{currency:'USD'}}},
    {id:'unrelated',refund_amount:{buyer:'private'}}
  ]){
    const value=await read(candidate);
    assert.equal(value.deposit_account.refunds_error,'incomplete');
    const kept=mergeFinance(prior,'deposit',now,cleanFinance('deposit',value));
    assert.deepEqual(kept.value.deposit_refunds,prior.value.deposit_refunds);
    assert.equal(kept.fieldObservedAt.deposit_refunds,prior.observedAt);
  }
});

test('133/140: malformed fields cannot substitute a different currency or change a long clipped amount',()=>{
  for(const refund_amount of [[],{},{other:'unrelated'},null]){
    const result=depositRefund({refund_id:'A',refund_amount,amount:money('10','USD')});
    assert.equal(result.amount,null);
    assert.equal(result.currency,null);
  }
  assert.equal(depositRefund({id:'A',refund_amount:money(' '.repeat(299)+'90.00')}),null);
  assert.equal(depositRefund({id:'A',create_time:' '.repeat(299)+now}),null);
  assert.equal(depositRefund({id:'A',refund_amount:money('23.9'+' '.repeat(301))}).amount,'23.9000');
});

test('130–146: same query, method, body and normalized amounts as Aurora 3.3.2 in memory',parity,async()=>{
  const ref=model();
  for(const group of ['deposit','funds']){
    const {response,expected}=await originalMetric(group);
    const {result,calls}=run(group);
    const value=await result;
    const plain=value=>JSON.parse(JSON.stringify(value));
    assert.deepEqual(plain(calls.map(({url,method,body,headers})=>({url,method,body,headers}))),plain(expected));
    if(group==='funds') assert.deepEqual(value,plain(ref.normalizeShopFunds(response)));
    else {
      const original=plain(ref.normalizeShopDeposit(response));
      assert.equal(value.deposit_balance,original.deposit_balance);
      assert.deepEqual(value.deposit_account,original.deposit_account);
      for(const [i,item] of value.deposit_flows.entries()) {
        for(const field of ['quote_amount','payment_amount','fee','currency','statement_id','flow_id','exchange_rate']) {
          assert.equal(item[field],original.deposit_flows[i][field]);
        }
      }
      assert.equal(value.deposit_refunds[0].refund_id,original.deposit_refunds[0].refund_id);
    }
  }
});
