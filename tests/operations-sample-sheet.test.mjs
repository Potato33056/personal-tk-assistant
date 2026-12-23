import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {previewShopPlan} from '../operations-service/preview-shops.mjs';
import {mergeFinance,publicShopSummary} from '../operations-service/finance-summary.mjs';
import {demoShops} from '../operations-service/web-demo.js';
import {readView,websiteScope,pageUrl} from '../operations-service/web-filters.js';
import {sampleSheet} from '../operations-service/web-sample-sheet.js';
import {financeScope} from '../operations-service/web-money.js';
import {csvButton} from '../operations-service/web-csv.js';

const now=Date.parse('2026-12-17T08:00:00Z');
const origin='http://127.0.0.1:18496';
const make=(page,options={},shops=demoShops(now))=>({
  ...websiteScope(shops,readView(new URL(pageUrl(page,options),origin)),now),sheetRevision:'a'.repeat(64)
});
async function read(scope) {
  const {filename,blob}=sampleSheet(scope);
  const bytes=Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
  assert.equal(bytes.subarray(-2).toString(),'\r\n');
  const text=bytes.subarray(3).toString();
  assert.ok(text.startsWith('"星轨样表 · '));
  assert.ok(!text.includes(scope.sheetRevision));
  return {filename,text};
}

test('local and unconfirmed shops stay in deposit exports without old amounts or failures',async()=>{
  const shop=demoShops(now).find(s=>s.summary?.deposit?.value?.deposit_balance);
  shop.summary.deposit.failedAt=now;
  for(const [sellerType,notice] of [[2,/本土店无需缴纳保证金/],[undefined,/店铺类型待确认/]]){
    const scope=make('deposits',{},[{...shop,sellerType,depositIssue:'seller_type'}]);
    assert.equal(scope.summary.count,0);
    assert.equal(scope.total,1);
    assert.equal(scope.rows[0].balance,undefined);
    const {text}=await read(scope);
    const row=text.trimEnd().split('\r\n')[1];
    assert.match(row,notice);
    assert.doesNotMatch(row,/读取失败|未同步|待补缴|平台判定不足额|未开户|undefined/);
  }
});

test('93: export all matching rows in the committed order, including earlier pages, never unfiltered totals',async()=>{
  for(const [options,count] of [[{index:3},42],[{sort:'created',direction:'asc'},42],
    [{dueDays:'3',sort:'deadline'},4],[{shop:'demo-US',region:'US'},6]]) {
    const scope=make('violations',options);
    assert.equal(scope.total,count);
    if(options.index===3)assert.equal(scope.visible.length,2);
    const {filename,text}=await read(scope);
    assert.equal(filename,'星轨样表-违规记录.csv');
    const data=text.trimEnd().split('\r\n').slice(1);
    assert.equal(data.length,count);
    for(const [i,row] of scope.rows.entries()) {
      assert.ok(data[i].includes('"'+row.record.record_id+'"'));
      assert.ok(data[i].includes('"'+row.shop.region+'"'));
      assert.ok(data[i].includes('"'+(row.record.violation_type||row.record.type)+'"'));
    }
  }
  const empty=make('violations',{keyword:'不存在的店和违规'});
  assert.match(csvButton(empty),/disabled.*星轨样表/);
  assert.throws(()=>sampleSheet(empty),/星轨样表/);
  const scope=make('funds');
  for(const patch of [{sheetRevision:null},{demo:true},{shops:[]},{total:999},{view:{page:'ads'}}])
    assert.throws(()=>sampleSheet({...scope,...patch}));
});

test('142/153: per-currency amounts, missing versus zero, four-place precision and signed values survive without Number conversion',async()=>{
  const funds=make('funds',{currency:'USD'});
  assert.equal(funds.total,1);
  const {filename,text}=await read(funds);
  assert.equal(filename,'星轨样表-在途资金.csv');
  assert.match(text,/"USD","1087.60","1002.18"/);
  assert.doesNotMatch(text,/月回款回款/);
  const row=funds.rows[0];
  Object.assign(row,{transit:-90071992547409931234n,unsettled:0n,
    current:{count:3,currencies:new Map([['USD',20100n],['THB',500500n]]),incomplete:true},
    previous:{count:null},partial:true});
  const changed=(await read(funds)).text;
  assert.ok(changed.includes('"-9007199254740993.1234","0.00","USD 2.01 / THB 50.05 / 金额待核对","3","—","—"'));
  assert.match(changed,/回款覆盖有限/);
  const deposits=make('deposits',{withdraw:'all',currency:'USD'});
  assert.equal(deposits.total,6);
  assert.ok(deposits.rows.every(row=>row.currency==='USD'));
  Object.assign(deposits.rows[0],{balance:0n,available:null,frozen:123400n,state:'manual',markedAt:now});
  const out=await read(deposits);
  assert.equal(out.filename,'星轨样表-保证金.csv');
  assert.ok(out.text.includes('"USD","0.00","—","12.34"'));
  assert.match(out.text,/"人工标记已提取","2026-12-17 16:00"/);
});

test('137/142: the sample sheet uses only the independent freeze observation from the selected site',async()=>{
  const shop=structuredClone(demoShops(now).find(s=>s.region==='PH'));
  const entry=shop.summary.deposit;
  entry.observedAt=now;
  entry.first_frozen_at=Date.parse('2026-12-12T20:06+08:00');
  entry.value.deposit_account.frozen_at=Date.parse('2026-12-11T14:33+08:00');
  entry.value.deposit_flows=[{flow_id:'debit',flow_type:2,create_time:Date.parse('2026-12-12T20:39+08:00')}];
  entry.value.deposit_refunds=[{refund_id:'private',create_time:Date.parse('2026-12-13T17:35+08:00')}];
  const other=structuredClone(shop);
  other.key='unrelated';
  other.summary.deposit.first_frozen_at=now-60000;
  const check=async(expected)=>{
    const selected={...shop,summary:publicShopSummary(shop.summary,true,now)};
    const scope=make('deposits',{shop:shop.key,withdraw:'all'},[other,selected]);
    assert.equal(scope.total,1);
    const {text}=await read(scope);
    const [heading,data]=text.trimEnd().split('\r\n').map(line=>line.slice(1,-1).split('","'));
    assert.equal(data[heading.indexOf('冻结时间（北京）')],expected);
    assert.doesNotMatch(text,/20:39|17:35|15:59|private/);
  };
  await check('2026-12-12 20:06');
  for(const missing of [null,0,'2026-12-12',Number.MAX_SAFE_INTEGER]){
    entry.first_frozen_at=missing;
    await check('—');
  }
  delete entry.first_frozen_at;
  await check('2026-12-11 14:33');
  delete entry.value.deposit_account.frozen_at;
  await check('—');
});

test('93/142/153: export all 201 matching rows across every supported page size, keeping the selected order',async()=>{
  const template=demoShops(now).find(s=>s.region==='US');
  const shops=Array.from({length:203},(_,i)=>{
    const shop=structuredClone(template);
    const id=String(2345678900+i);
    const {violations}=shop.snapshot;
    violations.records=[{...violations.records[0],record_id:id,create_time:now-(203-i)*60000}];
    violations.total=1;
    shop.summary.deposit.value.deposit_balance=String(203-i);
    shop.summary.funds.value.funds.statement.settled_amount=String(100000+i);
    if(i>=201){
      shop.region='TH';
      shop.summary.deposit.value.deposit_currency='THB';
      shop.summary.funds.value.funds.statement.currency='THB';
    }
    return {...shop,key:'sample-'+id,sellerId:id};
  });
  for(const [page,options] of [['deposits',{currency:'USD',withdraw:'all',direction:'asc'}],
    ['funds',{currency:'USD',sort:'asc'}],['violations',{region:'US',sort:'created',direction:'asc'}]]) {
    const expected=shops.slice(0,201).map(s=>s.sellerId);
    if(page==='deposits')expected.reverse();
    for(const size of ['20','50','100']) {
      const scope=make(page,{...options,size,index:999},shops);
      assert.equal(scope.size,Number(size));
      assert.equal(scope.view.index,Math.ceil(201/Number(size)));
      assert.equal(scope.visible.length,1);
      const rows=(await read(scope)).text.trimEnd().split('\r\n').slice(1);
      assert.deepEqual(rows.map(row=>row.split('","')[3]),expected,page+' size '+size);
    }
  }
});

test('149/150/153: applied filters export signed original amounts independently of yuan rounding',async()=>{
  const list=demoShops(now).slice(0,3).map((shop,i)=>({
    ...shop,summary:{funds:{observedAt:now,value:{funds:{statement:{
      settled_amount:['2.23','-0.1251','10'][i],unsettled_amount:'0',adjustment_amount:'0',paid_amount:'0',
      currency:i===2?'GBP':'THB'
    }}}}}
  }));
  const options={page:'funds',currency:'THB',sort:'asc'};
  const sheet=rates=>read({...financeScope(list,options,now,rates),sheetRevision:'a'.repeat(64)});
  const {text}=await sheet({THB:'0.2085',GBP:'8.94'});
  assert.equal(text,(await sheet()).text);
  const lines=text.trimEnd().split('\r\n');
  assert.equal(lines.length,3);
  assert.match(lines[1],/"THB","-0\.1251","0\.00"/);
  assert.match(lines[2],/"THB","2\.23","0\.00"/);
  assert.doesNotMatch(text,/"GBP"|"0\.46"|"0\.47"/);
});

test('153: payment-only, skipped, retained and failed reads preserve independent timestamps and notices',async()=>{
  const source=demoShops(now).find(s=>s.region==='US').summary.funds;
  const {statement}=source.value.funds;
  const at=now-3600000;
  const sheet=async funds=>(await read(make('funds',{},[{key:'x',region:'US',summary:publicShopSummary({funds},true,now)}]))).text;
  const one={observedAt:now,value:{funds:{statement_error:'failed',payouts_since:now-60*86400000,
    payouts:[{paid_at:at,amount:'2.0000',currency:'CNY'}]}}};
  const payment=await sheet(one);
  assert.match(payment,/"最近付款成功（北京）","摘要同步（北京）","回款同步（北京）","数据提示"/);
  assert.match(payment,/"CNY","2.00","2026-12-17 15:00","—","2026-12-17 16:00","摘要未读全"/);
  assert.doesNotMatch(payment,/未同步|沿用上次/);
  const diagnosed={...one,value:{funds:{...one.value.funds,statement_issue:'unsettled_currency_mismatch'}}};
  assert.match(await sheet(diagnosed),/"未结算币种与其他项不一致"/);
  const skipped=await sheet({observedAt:now,value:{funds:{statement,payouts_error:'skipped'}}});
  assert.match(skipped,/"2026-12-17 16:00","—","回款已跳过"/);
  const older={...source,observedAt:at};
  const previous=await sheet(mergeFinance(older,'funds',now,{funds:{statement,payouts_error:'failed'}}));
  assert.match(previous,/"2026-12-17 16:00","2026-12-17 15:00","回款沿用上次/);
  const fresh=await sheet(mergeFinance(older,'funds',now,one.value));
  assert.match(fresh,/"2026-12-17 15:00","2026-12-17 16:00","摘要沿用上次/);
  assert.match(await sheet({failedAt:now}),/"—","—","读取失败"/);
  assert.match(await sheet(undefined),/"—","—","未同步"/);
  assert.match(await sheet({...older,failedAt:now}),/"2026-12-17 15:00","2026-12-17 15:00","读取失败，沿用上次/);
});

test('142: an old withdrawal ledger has its own date even when no refund detail is exposed',async()=>{
  const source=demoShops(now).find(s=>s.region==='US').summary.deposit;
  const sheet=async deposit=>(await read(make('deposits',{withdraw:'all'},[
    {key:'x',region:'US',summary:publicShopSummary({deposit},true,now)}]))).text;
  const {deposit_flows,deposit_refunds,...fresh}=source.value;
  const old={...source,observedAt:now-7200000};
  const current=await sheet(mergeFinance(old,'deposit',now,fresh));
  assert.match(current,/"账户同步（北京）","流水同步（北京）","数据提示"/);
  assert.match(current,/"2026-12-17 16:00","2026-12-17 14:00","流水沿用上次 \/ 退款沿用上次/);
  const missing={observedAt:now,value:{...fresh,deposit_account:{...fresh.deposit_account,flows_error:'failed',refunds_error:'skipped'}}};
  assert.match(await sheet(missing),/"2026-12-17 16:00","—","流水未读全 \/ 退款已跳过/);
  const limited=await sheet({observedAt:now,value:{...source.value,flows_capped:true,refunds_capped:true}});
  assert.match(limited,/"2026-12-17 16:00","2026-12-17 16:00"/);
  assert.match(limited,/流水覆盖有限 \/ 退款覆盖有限/);
});

test('93: protect long and zero-prefixed identifiers and escape formulas, line breaks, commas and quotes as text',async()=>{
  const scope=make('violations',{dueDays:'1'});
  const {shop,record}=scope.rows[0];
  shop.remark=' \t=2+2';
  shop.sellerId='9999999999999999999';
  record.record_id='00123';
  record.reason='\n+备注,"内容"\r\n@计算';
  record.punishment='\u200b＠A1';
  const {text}=await read(scope);
  assert.ok(text.includes('"\' \t=2+2"'));
  assert.ok(text.includes('"\'9999999999999999999"'));
  assert.ok(text.includes('"\'00123"'));
  assert.ok(text.includes('"\'\n+备注,""内容""\r\n@计算"'));
  assert.ok(text.includes('"\'\u200b＠A1"'));
  assert.doesNotMatch(text,/xinggui_session|bindingKey|access_token|https?:/);
});

test('only declared loopback samples get a revision bound to the website session and exact active list',async t=>{
  assert.throws(()=>previewShopPlan('https://operations.invalid'));
  const plan=previewShopPlan(origin,now);
  const enabled=[...plan.keys];
  const f=await fixture(t,{origin,sampleSheetKeys:enabled});
  const web=await f.website();
  const version=async(headers=web)=>(await f.request('overview',headers)).data.sheetRevision;
  assert.equal(await version(),undefined);
  await plan.populate(f.db);
  await assert.rejects(()=>plan.populate(f.db),/空模拟库/);
  const first=await version();
  assert.match(first,/^[0-9a-f]{64}$/);
  assert.equal(await version(),first);
  assert.notEqual(await version(await f.website()),first);
  assert.equal((await f.request('device/overview',await f.device())).data.sheetRevision,undefined);
  await f.request('export/funds',web,undefined,404);
  await f.db.query("UPDATE operations_shops SET web_remark='新备注',web_remark_revision=web_remark_revision+1 WHERE region='US'");
  const marked=await version();
  assert.notEqual(marked,first);
  assert.match(marked,/^[0-9a-f]{64}$/);
  await f.db.query('UPDATE operations_bindings SET revision=revision+1');
  assert.notEqual(await version(),marked);
  await f.db.query("UPDATE operations_shops SET origin='https://other.invalid' WHERE region='US'");
  assert.equal(await version(),undefined);
  await f.db.query("UPDATE operations_shops SET origin=$1 WHERE region='US'",[origin]);
  assert.match(await version(),/^[0-9a-f]{64}$/);
  await f.db.query("INSERT INTO operations_shops(shop_key,seller_id,region,origin,name,bound_at) VALUES('undeclared','1000','XX',$1,'模拟扩展',1)",[origin]);
  assert.equal(await version(),undefined);
});

test('an incomplete declared set, non-loopback service or disabled fixture mode cannot opt in',async t=>{
  for(const opts of [{origin,sampleSheetKeys:[]},{origin,sampleSheetKeys:undefined},{origin,fixtureMode:false},{origin:'https://operations.invalid'},
    {origin,sampleSheetKeys:previewShopPlan(origin,now).keys.slice(1)}]) {
    await t.test(JSON.stringify([opts.origin,opts.fixtureMode,opts.sampleSheetKeys?.length]),async tt=>{
      const plan=previewShopPlan(origin,now);
      const f=await fixture(tt,{sampleSheetKeys:plan.keys,...opts});
      await plan.populate(f.db);
      assert.equal((await f.request('overview',await f.website())).data.sheetRevision,undefined);
    });
  }
});
