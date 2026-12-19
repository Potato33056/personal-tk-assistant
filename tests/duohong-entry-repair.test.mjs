import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskSession} from '../src/duohong-desk-session.js';
import {savePlan} from '../src/duohong-order-flow.js';

const models=['苹果15','苹果14PRO'];
const attributes=['White-2, iPhone 15.','White-2, iPhone 14 Pro.'];

async function openDesk({pending=false,problem,edits={},count=2,noModel=false}={}) {
  const lines=attributes.slice(0,count).map((text,i)=>({
    skuId:'791000000000000100'+i, productId:'7910000000100001000',quantity:i+1,
    code:'7910000000000000001',attributes:noModel?'White-2':text
  }));
  const parent={id:'5000000000000000001',shop:'test',status:'已付款',deskProof:'mock-proof',notes:[],lines};
  const snapshot={orders:[parent],page:1,total:1,status:'待审核',accountScope:'offline',
    connection:{tabId:1,documentId:'doc',scope:'one',page:1,token:'test'},
    nativeDesk:{records:[],autoSave:true,autoPush:true}};
  const queried=[];
  const adapter={capabilities:{save:false,push:false},read:async()=>structuredClone(snapshot),
    pending:async()=>pending?[{shop:parent.shop,orderId:parent.id}]:[],
    send:async()=>assert.fail('matching must not submit'),
    lookup:async(connection,order,line)=>{
      const child=order.lines.indexOf(line);
      assert.deepEqual(connection,snapshot.connection);
      assert.equal(order.deskProof,parent.deskProof);
      queried.push(child);
      if (child===1 && problem) throw Object.assign(new Error('model'),{code:problem,detail:'请核对方式 2。'});
      return {factory:'520005',model:models[child]};
    }};
  const storage={getItem:()=>JSON.stringify(edits),setItem:()=>assert.fail('matching must not persist a draft')};
  const session=createDeskSession({storage,adapter,signal:new AbortController().signal});
  await session.refresh();
  return {session,state:session.state,queried,adapter};
}

test('one action matches two numeric references and previews the exact basic fields only',async()=>{
  const {session,state,queried}=await openDesk();
  session.filter({tab:'review'});
  assert.equal(state.visible[0].matchNeeded,true);
  assert.deepEqual(state.visible[0].lines.map(l=>l.values.model),models);
  await session.matchOrder(0);
  const [matched]=state.visible;
  assert.deepEqual(queried,[0,1]);
  assert.equal(state.tab,'all');
  assert.equal(matched.status,'ready');
  assert.equal(matched.matchNeeded,false);
  assert.equal(state.autoIds.size,0);
  assert.deepEqual(savePlan(matched).map(c=>c.patch),models.map(model=>({factory:'520005',model})));
  assert.match(state.message,/保存工厂和型号/);
  await session.matchOrder(0);
  assert.deepEqual(queried,[0,1]);
});

test('a failing sibling keeps the whole parent unchanged for a row and a selection',async()=>{
  for (const problem of ['DUOHONG_MODEL','DUOHONG_MODEL_ATTRIBUTES']) {
    for (const batch of [false,true]) {
      const {session,state,queried}=await openDesk({problem});
      if (batch) { state.selected.add(0); await session.checkSelection(); }
      else await session.matchOrder(0);
      assert.deepEqual(queried,[0,1]);
      assert.equal(state.orders[0].status,'review');
      assert.equal(state.orders[0].matchNeeded,true);
      assert.deepEqual(state.orders[0].lines.map(l=>l.values.factory),['','']);
      assert.match(state.issue,/第 2 件商品.*方式 2.*没有保存或推单/);
    }
  }
});

test('a line lookup stays visible and editable after leaving the review filter',async()=>{
  const {session,state}=await openDesk({count:1});
  session.filter({tab:'review'});
  session.edit(0,0);
  assert.ok(state.editor.lookupFactory);
  session.update('factory','012345');
  assert.equal(state.editor.values.factory,'');
  await session.matchOrder(0);
  assert.equal(state.orders[0].status,'review');
  await session.lookup(0,0);
  assert.equal(state.visible[0].index,state.editor.index);
  assert.equal(state.editor.values.factory,'520005');
  assert.equal(state.visible[0].status,'ready');
});

test('unknown model receipts and unclear attributes do not offer a match or a save',async()=>{
  for (const options of [{pending:true},{noModel:true}]) {
    const {session,state,queried}=await openDesk(options);
    const [order]=state.orders;
    assert.equal(order.status,options.pending?'unknown':'review');
    assert.equal(order.matchNeeded,false);
    if (!options.pending) {
      assert.ok(order.lines[0].checkSource);
      assert.match(order.reason,/多鸿核对购买属性/);
    }
    await session.matchOrder(0);
    assert.deepEqual(queried,[]);
    assert.throws(()=>savePlan(order));
  }
});

test('an old typed factory remains unverified and a conflicting match cannot replace it',async()=>{
  const {session,state,queried}=await openDesk({count:1,edits:{0:{factory:'800001'}}});
  assert.equal(state.visible[0].matchNeeded,true);
  await session.matchOrder(0);
  assert.deepEqual(queried,[0]);
  const [current]=state.visible;
  assert.equal(current.status,'review');
  assert.equal(current.lines[0].values.factory,'800001');
  assert.match(current.reason,/工厂/);
  assert.throws(()=>savePlan(current));
});

test('a replaced connection or an unrelated model cannot be merged into the match',async()=>{
  for (const change of ['connection','model']) {
    const {session,state,adapter}=await openDesk();
    adapter.lookup=async()=>{
      if (change==='connection') await session.refresh();
      return {factory:'520005',model:change==='connection'?models[0]:'苹果12'};
    };
    await assert.rejects(()=>session.matchOrder(0),{code:'DUOHONG_CHANGED'});
    assert.deepEqual(state.visible[0].lines.map(l=>l.values.factory),['','']);
  }
});
