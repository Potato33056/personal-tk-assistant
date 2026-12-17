import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {previewShopPlan} from '../operations-service/preview-shops.mjs';
import {demoShops} from '../operations-service/web-demo.js';
import {readView,websiteScope,pageUrl} from '../operations-service/web-filters.js';
import {sampleSheet} from '../operations-service/web-sample-sheet.js';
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
