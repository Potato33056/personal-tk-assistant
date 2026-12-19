import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {operationsShopKey} from '../src/operations-model.js';
import {depositRow,financeScope,markConfirmed,markRequest} from '../operations-service/web-money.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

const resolve=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try { for(const name of ['pg','@electric-sql/pglite'])resolve.resolve(name); }
catch(error){ if(error.code!=='MODULE_NOT_FOUND')throw error;skip='requires operations-service dependencies'; }

const now=Date.UTC(2026,11,15), origin='http://127.0.0.1:18461';
const th={region:'TH',name:'模拟店 <TH>',origin:'https://seller-th.tiktok.com',
  sellerId:'9007199254740993991',bindingKey:'9007199254740993001TH'};
const sg={...th,region:'SG',name:'模拟店 SG',origin:'https://seller-sg.tiktok.com',bindingKey:'9007199254740993001SG'};
const a=operationsShopKey(th), b=operationsShopKey(sg);
const grant={bindingKey:th.bindingKey,bindingRevision:1,revision:0,markedAt:null};
const flow={flow_type:4,status:3,create_time:now-60000,quote_amount:'-5.0000'};
const deposit=(state='none',observedAt=now)=>{
  const amount=state==='full'?'0.0000':'15.0000';
  return {observedAt,value:{deposit_balance:amount,deposit_currency:'USD',
    deposit_account:{opened:true,margin_amount:amount,available_balance:amount,margin_payable_amount:'5.0000'},
    deposit_flows:state==='none'?[]:state==='unknown'?[{...flow,status:99}]:[flow],
    deposit_refunds:[{refund_id:'local',amount:'12.0000',currency:'USD'}]}};
};
const model=(state,marker=grant)=>({...th,key:a,depositMark:marker,summary:{deposit:deposit(state)}});
const query=(shops,withdraw='')=>financeScope(shops,{page:'deposits',withdraw},now);
const render=scope=>renderWebsite(scope,{});

test('138/141: combine manual and automatic counts while retaining different filters, top-ups and ledger evidence',()=>{
  const manual=model('part',{...grant,markedAt:now,revision:1});
  const automatic={...model('full'),...sg,key:b,depositMark:undefined};
  const list=[manual,automatic,{...model('none'),key:'third'}];
  assert.equal(query(list).total,1);
  assert.equal(query(list,'part').total,0);
  assert.deepEqual(query(list,'manual').stores,[manual]);
  assert.deepEqual(query(list,'full').stores,[automatic]);
  const all=query(list,'all');
  assert.equal(all.summary.withdrawn,2);
  assert.equal(all.groups[0].full,2);
  const row=all.rows.find(r=>r.shop.key===a);
  assert.equal(row.automaticState,'part');
  assert.deepEqual(row.last,flow);
  assert.equal(row.state,'manual');
  assert.equal(row.needsTopUp,true);
  const text=render(query(list,'manual'));
  assert.match(text,/人工标记于 2026-12-15 08:00/);
  assert.match(text,/含人工标记 1 家/);
  assert.match(text,/取消标记/);
  assert.doesNotMatch(text,/<TH>/);
  assert.match(render(query(list,'none')),/标记已提取/);
  assert.doesNotMatch(render(query(list,'full')),/data-money-mark/);
  assert.equal(markRequest(row).marked,false);
  assert.equal(markRequest(depositRow(model('none'))).marked,true);
  assert.equal(markRequest(depositRow(model('part'))).marked,true);
  assert.equal(markRequest(depositRow(model('unknown'))),undefined);
  assert.equal(markRequest(depositRow(model('full'))),undefined);
});

test('141: reject a malformed marker, a missing receipt, other store, new statement and toggles racing a refresh',()=>{
  const item=model('none');
  const input=markRequest(depositRow(item));
  const receipt={key:a,revision:1,markedAt:now};
  const updated={...item,depositMark:{...grant,markedAt:now,revision:1}};
  assert.ok(markConfirmed(input,receipt,{shops:[updated]}));
  for(const result of [null,{}, {...receipt,key:b},{...receipt,revision:0},{...receipt,markedAt:now+1}])
    assert.ok(!markConfirmed(input,result,{shops:[updated]}));
  for(const shops of [[],[item],[updated,updated],[{...updated,key:b}],
    [{...updated,summary:{deposit:deposit('part',now+1)}}]])assert.ok(!markConfirmed(input,receipt,{shops}));
  for(const marker of [undefined,{}, {...grant,markedAt:-1},{...grant,markedAt:'today'},{...grant,revision:0.1},
    {...grant,bindingKey:''},{...grant,bindingRevision:NaN}]) {
    const row=depositRow({...item,depositMark:marker});
    assert.equal(row.state,'none');
    assert.equal(markRequest(row),undefined);
  }
});

async function setup(t,options={}) {
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{origin,...options});
  const [web,device]=await Promise.all([f.website(),f.device()]);
  const overview=async()=>(await f.request('overview',web)).data;
  const annotation=(body,status=200,auth=web)=>f.request('finance/mark',auth,body,status);
  const add=async(shop=th)=>f.request('device/shops/bind',device,{shop});
  const fill=async(key,entry)=>f.db.query("UPDATE operations_shops SET summary=$1::jsonb WHERE shop_key=$2",
    [JSON.stringify({deposit:entry}),key]);
  const read=async(key=a)=>depositRow((await overview()).shops.find(s=>s.key===key));
  const details=async(key=a,observedAt=now)=> (await f.request('finance/details',web,{key,observedAt,group:'deposit'})).data.entry;
  await add();
  await fill(a,deposit());
  return {...f,web,device,otherDevice:f.device,overview,annotation,add,fill,read,details};
}

test('141: owner-only mark survives restart and a new statement. Cancel shows the latest ledger and does not modify it',{skip},async t=>{
  const f=await setup(t);
  await f.add(sg);
  await f.fill(b,deposit('part'));
  const second=await f.read(b);
  const original=await f.details();
  const input=markRequest(await f.read());
  assert.equal(input.key,a);
  const web2=await f.website();
  const pair=await Promise.all([f.annotation(input,[200,409]),f.annotation(input,[200,409],web2)]);
  assert.deepEqual(pair.map(p=>p.status).sort(),[200,409]);
  const receipt=pair.find(p=>p.status===200).data;
  assert.deepEqual(receipt,{key:a,revision:1,markedAt:now});
  await f.restart();
  assert.ok(markConfirmed(input,receipt,await f.overview()));
  assert.equal((await f.read()).state,'manual');
  assert.deepEqual(await f.read(b),second);
  assert.deepEqual(await f.details(),original);
  assert.deepEqual(await f.details(b),deposit('part'));
  const deviceOverview=(await f.request('device/overview',f.device)).data;
  assert.ok(deviceOverview.shops.every(s=>!s.depositMark&&!s.summary?.deposit));
  const oldUndo=markRequest(await f.read());
  f.advance(1000);
  await f.fill(a,deposit('part',now+1000));
  await f.annotation(oldUndo,409);
  const row=await f.read();
  assert.equal(row.automaticState,'part');
  assert.equal(row.markedAt,now);
  const undo=markRequest(row);
  const next=(await f.annotation(undo)).data;
  assert.ok(markConfirmed(undo,next,await f.overview()));
  assert.equal((await f.read()).state,'part');
  assert.deepEqual(await f.details(a,now+1000),deposit('part',now+1000));
  await f.annotation(undo,409);
  await f.annotation(input,409);
  assert.deepEqual(await f.read(b),second);
});

test('137/141: two devices reporting the same millisecond cannot apply a stale mark or undo to a replacement balance',{skip},async t=>{
  const f=await setup(t);
  const other=await f.otherDevice();
  const stale=markRequest(await f.read());
  const publish=async (device,amount)=>{
    const {sequence}=(await f.request('device/summary/start',device,{shop:th,observedAt:now,financeVersion:1})).data;
    const value=deposit().value;
    value.deposit_balance=value.deposit_account.available_balance=amount;
    const save=(group,value)=>f.request('device/summary/finish',device,{key:a,observedAt:now,sequence,group,value});
    assert.equal((await save('count',{count:1})).data.saved,true);
    assert.equal((await save('deposit',value)).data.saved,true);
    assert.equal((await save('deposit',value)).data.saved,true);
  };
  await publish(other,'12.0000');
  await f.annotation(stale,409);
  const row=await f.read();
  assert.equal(row.balance,120000n);
  assert.equal(row.state,'none');
  const mark=markRequest(row);
  const details=(request,status)=>f.request('finance/details',f.web,{key:a,group:'deposit',observedAt:now,
    readRevision:request.readRevision},status);
  await details(stale,409);
  assert.equal((await details(mark,200)).data.entry.value.deposit_balance,'12.0000');
  const receipt=(await f.annotation(mark)).data;
  assert.ok(markConfirmed(mark,receipt,await f.overview()));
  const undo=markRequest(await f.read());
  await publish(f.device,'15.0000');
  await f.restart();
  assert.equal(markConfirmed(mark,receipt,await f.overview()),false);
  await details(mark,409);
  await f.annotation(undo,409);
  await f.annotation({...undo,readRevision:'1'},400);
  const current=await f.read();
  assert.equal(current.state,'manual');
  assert.equal(current.balance,150000n);
  const pending=markRequest(current);
  assert.equal(pending.readRevision,2);
  await f.annotation(pending);
  assert.equal((await f.read()).state,'none');
  assert.equal((await details(pending,200)).data.entry.value.deposit_balance,'15.0000');
});

test('141: device, wrong origin, stale grant, unknown state and unbound requests cannot write',{skip},async t=>{
  const f=await setup(t);
  const input=markRequest(await f.read());
  await f.annotation(input,401,{origin});
  await f.annotation(input,401,{origin,authorization:f.device.authorization});
  await f.annotation(input,403,{...f.web,origin:'https://other.invalid'});
  await f.request('device/finance/mark',f.device,input,404);
  for(const extra of [{marked:1},{marked:'false'},{revision:-1},{bindingRevision:'1'},{key:''},{amount:'10'},{markedAt:now}])
    await f.annotation({...input,...extra},400);
  for(const extra of [{bindingKey:sg.bindingKey},{revision:1},{observedAt:now+1},{bindingRevision:99},{marked:false},{key:b}])
    await f.annotation({...input,...extra},409);
  for(const state of ['full','unknown']){
    await f.fill(a,deposit(state));
    await f.annotation(input,409);
    assert.equal((await f.read()).state,state);
  }
  await f.fill(a,deposit());
  await f.request('shops/shelve',f.web,{bindingKey:input.bindingKey,revision:input.bindingRevision,shelved:true});
  await f.annotation(input,409);
  const current=markRequest(await f.read());
  await f.annotation(current);
  const undo=markRequest(await f.read());
  await f.request('shops/shelve',f.web,{bindingKey:input.bindingKey,revision:current.bindingRevision,shelved:false});
  await f.annotation(undo,409);
  const restored=markRequest(await f.read());
  await f.request('device/shops/unbind',f.device,{bindingKey:input.bindingKey,revision:restored.bindingRevision});
  await f.annotation(restored,409);
  assert.deepEqual((await f.overview()).shops,[]);
});

test('141: ambiguous site on the same grant blocks all markers. Expired website session cannot write',{skip},async t=>{
  const f=await setup(t);
  await f.add({...sg,bindingKey:th.bindingKey});
  const input=markRequest(await f.read());
  assert.ok(input);
  await f.add(sg);
  assert.equal((await f.read()).shop.depositMark,undefined);
  await f.annotation(input,409);
  f.advance(86400000);
  await f.annotation(input,401);
  assert.deepEqual((await f.db.query('SELECT deposit_mark_at FROM operations_shops')).rows.map(s=>s.deposit_mark_at),[null,null]);
});

test('141: ordinary owner service can mark and undo without modifying the statement',{skip},async t=>{
  const f=await setup(t,{fixtureMode:false,origin:'https://operations.invalid'});
  const original=await f.details();
  await f.annotation(markRequest(await f.read()));
  assert.equal((await f.read()).state,'manual');
  await f.annotation(markRequest(await f.read()));
  assert.equal((await f.read()).state,'none');
  assert.deepEqual(await f.details(),original);
  assert.equal((await f.request('device/overview',f.device)).data.shops[0].depositMark,undefined);
});

for(const options of [{origin:'https://operations.invalid'}]){
  test('141: outside a local fixture only the original read-only guide is available '+JSON.stringify(options),{skip},async t=>{
    const f=await setup(t,options);
    const row=await f.read();
    assert.equal(row.shop.depositMark,undefined);
    assert.equal(markRequest(row),undefined);
    await f.annotation(markRequest(depositRow(model('none'))),403);
    assert.deepEqual(await f.details(),deposit());
  });
}
