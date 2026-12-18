import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeOrders} from '../src/duohong-native-orders.js';
import {describeOrder,savePlan} from '../src/duohong-order-flow.js';

const sender={tab:{id:7},documentId:'desk'};
const connection={tabId:5,documentId:'v6',scope:'query',page:1,token:'first'};
const nativeLine=(id,skuId='631003MX000175-TYJT-GD')=>({
  productId:'10000000'+id,skuId,attributes:'iPhone 16 Pro Max',quantity:1,code:'520005----6'
});
const parent=(id,lines=[nativeLine(1)])=>({id:String(id),shop:'TikTok_TEST',status:'已付款',notes:[],lines});
const auto={save:true,push:true};

function fixture(lines) {
  let book={}, desk;
  const storage={
    get:async()=>structuredClone(book),
    set:async value=>{book=structuredClone(value);}
  };
  const restart=()=>desk=createNativeOrders(storage);
  restart();
  const order=parent(101,lines);
  const original={status:'待审核',page:1,total:1,orders:[order],viewProof:'visible',accountScope:'company-a'};
  const read=async()=>structuredClone(original);
  const observed=order.lines.map((line,i)=>({...line,childKey:'native-'+i,factory:'520005',model:'',material:'',color:'',image:'6'}));
  const calls={inspect:0,save:0,push:0};
  const io={
    fresh:read,current:read,
    inspect:async(_,index)=>{calls.inspect++;return structuredClone(observed[index]);},
    async save(_,index,snapshot,before,patch) {
      calls.save++;
      assert.equal(Object.keys(book['duohong.orders.ledger.v1'].pending).length,1);
      const {design,...values}=patch;
      const row=observed[index];
      Object.assign(row,values);
      if (design) row.image=design;
      if (values.color) row.color=values.color+'[0]';
      row.code=order.lines[index].code=[row.factory,row.material,row.model,row.color,row.image].join('-');
      return {outcome:'verified',observed:structuredClone(row)};
    },
    async push(){
      calls.push++;
      assert.equal(Object.keys(book['duohong.orders.ledger.v1'].pending).length,1);
      order.status='已推工厂';
      return {outcome:'submitted'};
    }
  };
  const display=async(arm,token,conn=connection)=>desk.decorate(await read(),conn,sender,arm,token);
  const prepare=async(action='save',automatic=false,token,lookups={})=>{
    const data=await display(undefined,token);
    const row=describeOrder({...data,connection},0,{lookups});
    return {orderId:order.id,shop:order.shop,proof:row.deskProof,connection,action,automatic,
      changes:action==='save'&&row.status==='ready'?savePlan(row):[]};
  };
  const send=async(payload,legacy=[])=>desk.submit(await read(),payload,sender,legacy,io);
  const check=operation=>send({verify:true,operation});
  return {order,original,display,prepare,send,check,restart,calls,io,observed,storage};
}

const splitLine=(id=1,suffix='07')=>({...nativeLine(id,'000123456789000000'+id),
  attributes:'White-2, iPhone 17 Pro Max.',code:'000000123456789000'+id+'-'+suffix});

function splitFixture(lines=[splitLine()]) {
  const x=fixture(lines), lookups={}, queries=[];
  for (const [index,line] of lines.entries()) {
    if (!/^\d{19}-\d{1,2}$/.test(line.code)) continue;
    const [factory,model]=line.code.split('-');
    Object.assign(x.observed[index],{factory,model,image:'',editables:'a'.repeat(64)});
    lookups[index]={factory:'520005',model:'苹果17PROMAX'};
  }
  x.io.lookup=async(order,index,data,models)=>{
    queries.push({index,models});
    assert.equal(order.id,x.order.id);
    assert.equal(data.viewProof,x.original.viewProof);
    return {ok:true,before:structuredClone(x.observed[index]),matchedFactory:lookups[index].factory,model:lookups[index].model};
  };
  const plan=(automatic=false)=>x.prepare('save',automatic,automatic?connection.token:undefined,lookups);
  return {...x,queries,lookups,plan};
}

test('split old references are resolved before the first sibling write and preserve the original inspection',async()=>{
  const x=splitFixture([nativeLine(1),splitLine(2),splitLine(3,'9')]);
  const originals=structuredClone(x.observed);
  const save=x.io.save;
  x.io.save=async(...args)=>{
    const [,index,,before,patch]=args;
    assert.deepEqual(x.queries,[{index:1,models:['苹果17PROMAX']},{index:2,models:['苹果17PROMAX']}]);
    assert.deepEqual(before,originals[index]);
    if(index) assert.deepEqual(patch,x.lookups[index]);
    return save(...args);
  };
  const plan=await x.plan();
  assert.deepEqual(plan.changes.map(c=>c.stage),['full','basic','basic']);
  assert.equal((await x.send(plan)).outcome,'verified');
  assert.equal(x.calls.save,3);
  const data=await x.display();
  assert.equal(describeOrder({...data,connection},0).status,'partial');
  assert.deepEqual(data.orders[0].lines.map(l=>l.confirmed),['full','basic','basic']);
  await assert.rejects(x.send(plan),/重新读取/);
  await assert.rejects(x.send(await x.prepare('push')),/资料/);
  assert.equal(x.calls.push,0);
});

test('a split exception cannot discard real fields, fill a different SKU or omit unverified siblings',async()=>{
  for(const conflict of [{factory:'520006'},{model:'7'},{material:'原材质'},{color:'原颜色'},{image:'无图'},
    {image:'1'},{material:null},{code:'0000001234567890001'},{skuId:'631003MX000175-TYJT-GD'}]){
    const x=splitFixture();
    const payload=await x.plan();
    Object.assign(x.observed[0],conflict);
    if(conflict.code) x.order.lines[0].code=conflict.code;
    if(conflict.skuId) x.order.lines[0].skuId=payload.changes[0].skuId=conflict.skuId;
    payload.proof=(await x.display()).orders[0].deskProof;
    await assert.rejects(x.send(payload),/工厂|型号|保存范围/);
    assert.equal(x.calls.save,0);
    assert.equal(x.queries.length,0);
  }
  for(const omitted of [0,1]){
    const x=splitFixture([nativeLine(1),splitLine(2)]);
    const payload=await x.plan();
    payload.changes.splice(omitted,1);
    await assert.rejects(x.send(payload),/子单/);
    assert.equal(x.calls.save,0);
  }
  const mixed=splitFixture([nativeLine(1),splitLine(2)]);
  mixed.observed[0].factory='520006';
  await assert.rejects(mixed.send(await mixed.plan()),/多个工厂/);
  assert.equal(mixed.calls.save,0);
});

test('a split repair requires a purchase model and an unchanged native lookup, not an arbitrary patch',async()=>{
  for(const conflict of ['factory','model','attributes','extra','full','no-change','catalogue','missing','wrong-factory',
    'wrong-model','childKey','code','quantity','editables','image','changed-page']){
    const x=splitFixture(), payload=await x.plan(), change=payload.changes[0];
    if(conflict==='factory') change.patch.factory='654321';
    if(conflict==='model') change.patch.model='苹果15';
    if(conflict==='no-change') change.patch.factory=x.observed[0].factory;
    if(conflict==='extra') change.patch.material='天眼阶梯';
    if(conflict==='full') change.stage='full';
    if(conflict==='attributes'){
      x.order.lines[0].attributes=x.observed[0].attributes='White-2';
      payload.proof=(await x.display()).orders[0].deskProof;
    }
    const lookup=x.io.lookup;
    x.io.lookup=async(...args)=>{
      const reply=await lookup(...args);
      if(conflict==='catalogue') reply.ok=false;
      if(conflict==='missing') delete reply.matchedFactory;
      if(conflict==='wrong-factory') reply.matchedFactory='789012';
      if(conflict==='wrong-model') reply.model='苹果15';
      if(conflict==='changed-page') x.order.lines[0].quantity++;
      if(['childKey','code','quantity','editables','image'].includes(conflict)) reply.before[conflict]='changed';
      return reply;
    };
    const reason=conflict==='factory'?/与多鸿目录不符/:/型号|目录|原值|范围|变化/;
    await assert.rejects(x.send(payload),reason,conflict);
    assert.equal(x.calls.save,0,conflict);
    assert.equal((await x.display()).nativeDesk.records.length,0,conflict);
  }
});

test('ordinary legacy rows keep valid factories and models without an extra catalogue read',async()=>{
  for(const [suffix,factory,model] of [['','',''],['-07','520005',''],['-07','520005','苹果15']]){
    const x=fixture([{...splitLine(),code:'0000001234567890001'+suffix}]);
    Object.assign(x.observed[0],{factory,model,image:''});
    const plan=await x.prepare('save',false,undefined,{0:{factory:'520005',model:'苹果17PROMAX'}});
    if(model){
      await assert.rejects(x.send(plan),/已有其他型号/);
      assert.equal(x.calls.save,0);
    }else{
      assert.equal((await x.send(plan)).outcome,'verified');
      assert.equal(x.calls.save,1);
    }
  }
});

test('split repairs respect automatic enrollment and still require manual dispatch after completion',async()=>{
  const x=splitFixture();
  x.lookups[0].factory='880025';
  await assert.rejects(x.send(await x.plan(true)),/自动操作/);
  x.original.orders=[];
  x.original.total=0;
  await x.display(auto);
  x.original.orders=[x.order];
  x.original.total=1;
  assert.equal((await x.send(await x.plan(true))).outcome,'verified');
  const row=describeOrder({...await x.display(undefined,connection.token),connection},0);
  assert.equal(row.status,'partial');
  assert.equal(row.lines[0].values.factory,'880025');
  const complete=await x.prepare('save',false,connection.token);
  complete.changes=savePlan(row,{child:0,values:{material:'天眼阶梯',color:'古董白',design:'TEST-01'}});
  assert.equal((await x.send(complete)).outcome,'verified');
  assert.equal(x.queries.length,1);
  await assert.rejects(x.send(await x.prepare('push',true,connection.token)),/自动操作/);
  assert.equal(x.calls.push,0);
  assert.equal((await x.send(await x.prepare('push'))).outcome,'verified');
});

test('an interrupted split repair keeps its claim and never replays a verified sibling',async()=>{
  const x=splitFixture([nativeLine(1),splitLine(2)]);
  const save=x.io.save;
  x.io.save=async(...args)=>args[1]===1?{outcome:'unsent'}:save(...args);
  assert.equal((await x.send(await x.plan())).outcome,'partial');
  const remaining=await x.plan();
  assert.deepEqual(remaining.changes.map(c=>c.child),[1]);
  x.io.save=async(...args)=>{await save(...args);throw Error('lost response');};
  const pending=await x.send(remaining);
  assert.equal(pending.outcome,'unknown');
  x.restart();
  await assert.rejects(x.send(await x.plan()),/待核对/);
  x.observed[1].model='07';
  assert.equal((await x.check(pending.operation)).outcome,'unknown');
  x.observed[1].model='苹果17PROMAX';
  assert.equal((await x.check(pending.operation)).outcome,'verified');
  assert.equal(x.calls.save,2);
  assert.equal(x.calls.push,0);
});

test('list without child keys uses the native editor, persists confirmation, and blocks a second push',async()=>{
  const x=fixture();
  assert.equal((await x.send(await x.prepare())).outcome,'verified');
  x.restart();
  const data=await x.display();
  assert.doesNotMatch(JSON.stringify(data),/native-0|childKey|rawColor/);
  const row=describeOrder({...data,connection},0);
  assert.equal(row.status,'waiting');
  assert.equal(row.lines[0].values.color,'古董白');
  const push=await x.prepare('push');
  x.observed[0].childKey='other';
  await assert.rejects(x.send(push),/身份/);
  x.observed[0].childKey='native-0';
  x.observed[0].color='古董白';
  await assert.rejects(x.send(push),/资料/);
  x.observed[0].color='古董白[0]';
  assert.equal((await x.send(push)).outcome,'verified');
  x.order.status='已付款';
  await assert.rejects(x.send(push),/已推送/);
  assert.equal(x.calls.push,1);
});

test('an interrupted save stays claimed across workers and requires same account, code change and exact native fields',async()=>{
  const x=fixture();
  const save=x.io.save;
  x.io.save=async(...args)=>{await save(...args);throw Error('transport loss');};
  const result=await x.send(await x.prepare());
  assert.equal(result.outcome,'unknown');
  x.restart();
  await assert.rejects(x.send(await x.prepare()),/待核对/);
  x.original.accountScope='company-b';
  assert.equal((await x.display()).nativeDesk.records.length,0);
  await assert.rejects(x.check(result.operation),/该账号/);
  x.original.accountScope='company-a';
  const saved=x.observed[0].code;
  x.order.lines[0].code=x.observed[0].code='520005----6';
  assert.equal((await x.check(result.operation)).outcome,'unknown');
  x.order.lines[0].code=x.observed[0].code=saved;
  x.observed[0].color='古董白';
  assert.equal((await x.check(result.operation)).outcome,'unknown');
  x.observed[0].color='古董白[0]';
  x.observed[0].childKey='swapped';
  assert.equal((await x.check(result.operation)).outcome,'unknown');
  x.observed[0].childKey='native-0';
  assert.equal((await x.check(result.operation)).outcome,'verified');
  assert.equal(x.calls.save,1);
  assert.equal(x.calls.push,0);
});

test('a mixed parent with an unsent sibling only plans the remaining line and never pushes automatically',async()=>{
  const x=fixture([nativeLine(1),nativeLine(2,'0011234')]);
  const save=x.io.save;
  x.io.save=async(...args)=>args[1]===1?{outcome:'unsent'}:save(...args);
  assert.equal((await x.send(await x.prepare())).outcome,'partial');
  const remaining=await x.prepare();
  assert.deepEqual(remaining.changes.map(c=>[c.child,Object.keys(c.patch)]),[[1,['factory','model']]]);
  x.io.save=save;
  assert.equal((await x.send(remaining)).outcome,'verified');
  const data=await x.display();
  assert.equal(describeOrder({...data,connection},0).status,'partial');
  await assert.rejects(x.send(await x.prepare('push',true)),/自动操作/);
  await assert.rejects(x.send(await x.prepare('push')),/资料/);
  assert.equal(x.calls.save,2);
  assert.equal(x.calls.push,0);
});

test('read-only recovery pins the raw selected label even if the list also changed spelling',async()=>{
  const x=fixture();
  const save=x.io.save;
  x.io.save=async(...args)=>{
    await save(...args);
    return {outcome:'unknown',submittedColor:'古董白[0]'};
  };
  const result=await x.send(await x.prepare());
  x.observed[0].color='古董白';
  x.observed[0].code=x.order.lines[0].code=x.observed[0].code.replace('[0]','');
  x.restart();
  assert.equal((await x.check(result.operation)).outcome,'unknown');
  assert.equal(x.calls.save,1);
});

test('an unkeyed dispatch receipt requires the exact editor child even after leaving pending review',async()=>{
  const x=fixture();
  await x.send(await x.prepare());
  x.io.push=async()=>{x.calls.push++;throw Error('response lost');};
  const result=await x.send(await x.prepare('push'));
  x.restart();
  x.observed[0].childKey='replacement';
  for(const status of ['推送失败','已推工厂']){
    x.original.status=status;
    assert.equal((await x.check(result.operation)).outcome,'unknown');
  }
  x.observed[0].childKey='native-0';
  assert.equal((await x.check(result.operation)).outcome,'verified');
  assert.equal(x.calls.push,1);
});

test('duplicate lines need stable child keys, which stay out of the UI and bind to the preview',async()=>{
  const x=fixture([nativeLine(1),nativeLine(1)]);
  await assert.rejects(x.send(await x.prepare()),/唯一区分/);
  x.order.lines[0].nativeChild='native-0';
  await assert.rejects(x.send(await x.prepare()),/唯一区分/);
  x.order.lines[1].nativeChild='native-1';
  const approved=await x.prepare();
  assert.doesNotMatch(JSON.stringify(await x.display()),/native-0|nativeChild/);
  x.order.lines.reverse();
  await assert.rejects(x.send(approved),/重新读取/);
  assert.deepEqual(x.calls,{inspect:0,save:0,push:0});
});

test('a parent with two factories stays under review and cannot trigger split dispatch',async()=>{
  const x=fixture([nativeLine(1),nativeLine(2)]);
  x.order.lines[1].code=x.observed[1].code='520006----6';
  x.observed[1].factory='520006';
  const row=describeOrder({...await x.display(),connection},0);
  assert.equal(row.status,'review');
  assert.match(row.reason,/多个工厂/);
  await assert.rejects(x.send(await x.prepare('push')),/多个工厂/);
  assert.equal(x.calls.push,0);
});

test('stale order, stale legacy operation or storage failure cannot reach the native save',async()=>{
  const x=fixture();
  const planned=await x.prepare();
  await assert.rejects(x.send(planned,[{target:{orderId:x.order.id}}]),/待核对/);
  x.order.lines[0].quantity++;
  await assert.rejects(x.send(planned),/重新读取/);
  x.order.lines[0].quantity--;
  x.storage.set=async()=>{throw Error('disk full');};
  await assert.rejects(x.send(planned),/disk full/);
  assert.equal(x.calls.save,0);
});

test('a full-page backfill is never an arrival, and disconnected switches cannot revive automatically',async()=>{
  const x=fixture();
  x.original.total=16;
  assert.equal((await x.display(auto)).orders[0].deskArrival,false);
  x.original.orders=[parent(102)];
  x.original.total=15;
  assert.equal((await x.display(undefined,'first')).orders[0].deskArrival,false);
  x.original.orders.unshift(parent(103));
  x.original.total++;
  assert.equal((await x.display(undefined,'first')).orders[0].deskArrival,true);
  assert.equal((await x.display()).nativeDesk.autoSave,false);
  assert.equal((await x.display(undefined,'first')).nativeDesk.autoPush,false);
  await x.display(auto);
  const changed=await x.display(undefined,'first',{...connection,documentId:'other'});
  assert.equal(changed.nativeDesk.autoSave,false);
});

test('storage failure while closing a verified operation preserves the claim and never reports unsent',async()=>{
  const x=fixture();
  const persist=x.storage.set;
  x.storage.set=async value=>{
    if (value['duohong.orders.ledger.v1'].history.length) throw Error('write interrupted');
    await persist(value);
  };
  const result=await x.send(await x.prepare());
  assert.equal(result.outcome,'unknown');
  x.storage.set=persist;
  x.restart();
  assert.equal((await x.display()).orders[0].deskPending,result.operation);
  assert.equal((await x.check(result.operation)).outcome,'verified');
  assert.equal(x.calls.save,1);
});

test('manual revisions, existing ERP fields and order notes prevent automatic overwrite',async()=>{
  for(const conflict of ['note','native','edit']){
    const x=fixture();
    x.original.orders=[];
    x.original.total=0;
    await x.display(auto);
    if(conflict==='note') x.order.notes=[{kind:'flag',text:'待确认'}];
    if(conflict==='native') x.observed[0].material='原材质';
    x.original.total=1;
    x.original.orders=[x.order];
    const plan=await x.prepare('save',true,'first');
    if(conflict==='edit') plan.changes[0].patch.design='edited';
    await assert.rejects(x.send(plan),/自动/);
    assert.equal(x.calls.save,0);
  }
});
