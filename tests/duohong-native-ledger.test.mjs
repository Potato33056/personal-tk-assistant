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
  const prepare=async(action='save',automatic=false,token)=>{
    const data=await display(undefined,token);
    const row=describeOrder({...data,connection},0);
    return {orderId:order.id,shop:order.shop,proof:row.deskProof,connection,action,automatic,
      changes:action==='save'&&row.status==='ready'?savePlan(row):[]};
  };
  const send=async(payload,legacy=[])=>desk.submit(await read(),payload,sender,legacy,io);
  const check=operation=>send({verify:true,operation});
  return {order,original,display,prepare,send,check,restart,calls,io,observed,storage};
}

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
