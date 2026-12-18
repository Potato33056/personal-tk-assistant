import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskSession} from '../src/duohong-desk-session.js';
import {createDemoOrders} from '../src/duohong-demo.js';
import {createOrderFlow,describeOrder,orderKey,savePlan} from '../src/duohong-order-flow.js';

function setup() {
  const data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const adapter=createDemoOrders(storage);
  const reload=()=>createDeskSession({storage,adapter,simulated:true,signal:new AbortController().signal});
  const flow=()=>createOrderFlow({adapter,storage,scope:adapter.read().accountScope,lock:null});
  const desk=reload();
  return {data,storage,adapter,reload,flow,desk,state:desk.state};
}

for (const autoSave of [false,true]) for (const autoPush of [false,true]) {
  test('new, numeric and mixed parents with switches '+[autoSave,autoPush], async()=>{
    const {adapter,desk,state}=setup();
    await desk.refresh();
    await desk.toggle('auto-save',autoSave);
    await desk.toggle('auto-push',autoPush);
    assert.deepEqual(desk.records(),[]);
    await desk.refresh('seed');
    assert.deepEqual(state.orders.slice(0,3).map(o=>o.kind),['new','old','mixed']);
    if (!autoSave) {
      assert.deepEqual(state.orders.slice(0,3).map(o=>o.status),['ready','ready','ready']);
      assert.deepEqual(desk.records(),[]);
      await desk.save(state.orders.slice(0,3));
    }
    assert.deepEqual(state.orders.slice(0,3).map(o=>o.status),[autoPush?'pushed':'waiting','partial','partial']);
    assert.deepEqual(state.stats,{saved:autoSave?3:0,pushed:autoPush?1:0});
    const [newer,old,mixed]=adapter.read().orders;
    assert.deepEqual(newer.lines[0].values,{factory:'520005',model:'苹果16PROMAX',material:'天眼阶梯',color:'古董白',design:'631003MX000175'});
    assert.deepEqual(old.lines[0].values,{factory:'520005',model:'苹果17PROMAX'});
    assert.equal(old.lines[0].quantity,2);
    assert.equal(mixed.lines[0].confirmed,'full');
    assert.deepEqual(mixed.lines[1].values,{factory:'520005',model:'苹果16'});
    await desk.refresh();
    assert.equal(desk.records().length,3+Number(autoPush));
    assert.throws(()=>desk.preparePush(2),/整单/);
    desk.edit(2,1);
    desk.update('color','不存在');
    await desk.apply();
    assert.ok(state.editor.issues.length);
    desk.update('material','天眼阶梯');
    assert.equal(state.editor.values.color,'');
    desk.update('color','古董白');
    desk.update('design','pattern-001');
    desk.update('model','苹果15');
    await desk.apply();
    assert.equal(state.orders[2].status,'waiting');
    assert.equal(state.orders[2].kind,'mixed');
    const lines=adapter.read().orders[2].lines;
    assert.deepEqual(lines[0],mixed.lines[0]);
    assert.equal(lines[1].skuId,mixed.lines[1].skuId);
    assert.equal(lines[1].values.model,'苹果16');
    await assert.rejects(setupAutomaticPush(adapter,state.orders[2]),/手动/);
    desk.preparePush(2);
    await desk.push();
    assert.equal(state.orders[2].status,'pushed');
    assert.equal(desk.records().filter(r=>r.action==='push'&&r.automatic).length,Number(autoPush));
  });
}
function setupAutomaticPush(adapter,order) {
  const storage={getItem:()=>null,setItem:()=>{throw new Error('unexpected write');}};
  return createOrderFlow({adapter,storage,scope:adapter.read().accountScope}).submit('push',[order],{automatic:true});
}

test('arming rechecks the current baseline, disabling does not apply to backlog or other pages',async()=>{
  const {adapter,desk,state,reload}=setup();
  await desk.refresh();
  adapter.seed();
  await desk.toggle('auto-save',true);
  await desk.toggle('auto-push',true);
  await desk.refresh();
  assert.deepEqual(desk.records(),[]);
  assert.equal(state.orders[0].status,'ready');
  await desk.toggle('auto-save',false);
  await desk.refresh('seed');
  assert.ok(state.autoIds.has(0));
  await desk.toggle('auto-push',false);
  await desk.toggle('auto-push',true);
  await desk.save([state.orders[0]]);
  assert.equal(state.orders[0].status,'waiting');
  await desk.refresh('seed');
  assert.equal(state.orders.length,15);
  await desk.refresh('page','next');
  assert.equal(state.orders.length,1);
  await desk.refresh('page','previous');
  assert.equal(state.autoIds.size,0);
  const other=reload();
  await other.refresh();
  assert.ok(!other.state.autoSave&&!other.state.autoPush);
  assert.equal(other.records().length,1);
});

test('editable fields follow the original SKU and stage even on a corrected order',async()=>{
  const {adapter,desk,state}=setup();
  await desk.refresh();
  desk.edit(3,0);
  desk.update('design','new-file');
  await desk.apply();
  assert.equal(state.orders[3].status,'ready');
  await desk.save([state.orders[3]]);
  assert.equal(state.orders[3].status,'waiting');
  assert.equal(adapter.read().orders[3].lines[0].values.design,'new-file');
  desk.edit(4,0);
  desk.update('color','冷咖');
  await desk.apply();
  assert.equal(state.orders[4].kind,'invalid');
  await desk.save([state.orders[4]]);
  assert.equal(state.orders[4].status,'waiting');
  await assert.rejects(setupAutomaticPush(adapter,state.orders[4]),/手动/);
  await desk.refresh('seed');
  desk.edit(1,0);
  assert.equal(state.editor.basicOnly,true);
  desk.update('material','天眼阶梯');
  assert.equal(state.editor.values.material,'');
});

test('save plans skip previously confirmed basic children and restrict a single completion',()=>{
  const {adapter}=setup();
  const snapshot=adapter.read(), mixed=snapshot.orders[2];
  mixed.lines[0].confirmed='';
  mixed.lines[0].values={};
  assert.deepEqual(savePlan(describeOrder(snapshot,2)).map(c=>c.child),[0]);
  mixed.lines[0]=structuredClone(mixed.lines[1]);
  const partial=describeOrder(snapshot,2);
  const changes=savePlan(partial,{child:1,values:{material:'天眼阶梯',color:'古董白',design:'pattern'}});
  assert.equal(changes.length,1);
  assert.equal(changes[0].child,1);
  assert.deepEqual(Object.keys(changes[0].patch),['material','color','design']);
  assert.throws(()=>savePlan(partial,{child:2,values:{}}),/补齐/);
});

test('read only recovery after partial acknowledgment survives reload and paging',async()=>{
  const {desk,state,adapter,reload}=setup();
  await desk.refresh();
  desk.edit(2,1);
  for(const [field,value] of Object.entries({material:'天眼阶梯',color:'古董白',design:'print'})) desk.update(field,value);
  await desk.apply();
  state.selected.add(2);state.selected.add(3);
  desk.preparePush();
  const previous=state.confirm;
  await desk.push();
  assert.deepEqual(state.orders.slice(2,4).map(o=>o.status),['pushed','unknown']);
  const next=reload();
  await next.refresh();
  assert.equal(next.state.orders[3].status,'unknown');
  assert.throws(()=>next.preparePush(3),/整单/);
  for (let n=0;n<5;n++) adapter.seed();
  await next.refresh();
  assert.ok(!next.state.orders.some(o=>o.id===previous[1].id));
  adapter.submit=()=>assert.fail('unexpected resubmission');
  await next.verify();
  assert.equal(next.records().filter(r=>r.outcome==='unknown').length,0);
  assert.equal(next.records().length,3);
});

test('an intent must exist before handoff, no Web Locks still serializes duplicate calls',async()=>{
  const {flow,adapter}=setup();
  const original=describeOrder(adapter.read(),3);
  let count=0;
  adapter.submit=async(action,[{claim}])=>{
    count++;
    assert.equal(flow().pending()[claim.key].operation,claim.operation);
    throw new Error('disconnect');
  };
  const [a,b]=await Promise.allSettled([flow().submit('push',[original]),flow().submit('push',[original])]);
  assert.deepEqual(a.value,['unknown']);
  assert.match(b.reason.message,/待核对/);
  assert.equal(count,1);
  assert.equal(await flow().check(original),'unknown');
  assert.equal(flow().records().length,1);
});

test('storage failure, stale contents, payment state, page and account changes all stop before sending', async()=>{
  for(const change of ['storage','quantity','factory','status','scope','tab','page','catalogue','flag','shop','duplicate']) {
    const {storage,adapter,flow}=setup();
    const snapshot=adapter.read();
    const order=describeOrder(snapshot,3);
    const current=snapshot.orders[3];
    if (change==='storage') storage.setItem=()=>{throw new Error('quota');};
    if (change==='quantity') current.lines[0].quantity++;
    if (change==='factory') snapshot.factoryOptions.push({code:'123'});
    if (change==='status') current.status='已取消';
    if (change==='scope') snapshot.accountScope='other';
    if (change==='tab') snapshot.connection.documentId='another-tab';
    if (change==='page') snapshot.page++;
    if (change==='catalogue') snapshot.availableModels=[];
    if (change==='flag') current.notes.push({kind:'flag',text:'请暂缓发货'});
    if (change==='shop') current.shop='other';
    if (change==='duplicate') snapshot.orders.push(current);
    const original=flow();
    adapter.read=()=>snapshot;
    let count=0;
    adapter.submit=()=>{count++;};
    await assert.rejects(original.submit('push',[order]),undefined,change);
    assert.equal(count,0,change);
  }
});

test('mismatched or duplicate return values do not settle an unknown submission', async()=>{
  for (const reason of ['duplicate','shop','scope','action','operation']) {
    const {flow,adapter}=setup();
    const order=describeOrder(adapter.read(),3);
    let ack;
    adapter.submit=(action,[{claim}])=>{
      ack={...claim,outcome:'submitted'};
      if(reason==='duplicate')return [ack,ack];
      return [ack];
    };
    adapter.verify=()=>({...ack,outcome:'verified',[reason==='shop'?'key':reason]:'other'});
    const instance=flow();
    assert.deepEqual(await instance.submit('push',[order]),['unknown']);
    assert.ok(instance.pending()[orderKey(order)]);
    await assert.rejects(instance.submit('push',[order]),/待核对/);
  }
});

test('filter only active rows and restore drafts for the same shop, source and child',async()=>{
  const {adapter,desk,state,reload}=setup();
  await desk.refresh();
  state.selected.add(1);state.selected.add(2);
  desk.filter({link:'mixed'});
  assert.deepEqual([...state.selected],[2]);
  desk.reset();
  desk.edit(2,0);
  desk.update('design','first');
  await desk.apply();
  const next=reload();
  await next.refresh();
  const mixed=next.state.orders[2].lines;
  assert.equal(mixed[0].values.design,'first');
  assert.equal(mixed[1].values.design,'');
  const snapshot=adapter.read();
  snapshot.orders[2].lines[0].image='different';
  adapter.read=()=>snapshot;
  await next.refresh();
  assert.notEqual(next.state.orders[2].lines[0].values.design,'first');
});

test('live read adapter remains restricted, supports recheck and rejects changed children',async()=>{
  const {adapter,storage}=setup();
  const snapshot=adapter.read();
  const order=snapshot.orders[1];
  const original={accountScope:snapshot.accountScope,shop:order.shop,orderId:order.id,status:snapshot.status,
    orderStatus:order.status,lines:structuredClone(order.lines)};
  const source={capabilities:{save:false,push:false},read:()=>snapshot,pending:()=>[],inspect:()=>original};
  const desk=createDeskSession({storage,adapter:source,signal:new AbortController().signal});
  await desk.refresh();
  await desk.toggle('auto-save',true);
  assert.ok(!desk.state.autoSave);
  await assert.rejects(desk.save([desk.state.orders[1]]),/草稿/);
  assert.equal((await desk.inspect(1)).orderId,order.id);
  original.lines[0].quantity++;
  await assert.rejects(desk.inspect(1),/原订单已变化/);
});
