import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskSession} from '../src/duohong-desk-session.js';
import {savePlan} from '../src/duohong-order-flow.js';
import {renderDesk} from '../src/duohong-desk-view.js';

const old={productId:'p',skuId:'1234567912345678901',code:'7910000000000000001-07',attributes:'White-2, iPhone 15.',quantity:1};
const fresh={...old,skuId:'631003MX000175-TYJT-GD',code:'520005----6',attributes:'iPhone 14 Pro'};
const parent=(id,...lines)=>({id,shop:'shop',status:'已付款',deskProof:'proof-'+id,notes:[],lines});
const result=line=>({factory:'520005',model:line.candidates[0]});
const draw=()=>{};

async function setup(orders,settings={}) {
  const data={orders,page:1,status:'待审核',total:orders.length,accountScope:'test-only',
    connection:{tabId:3,scope:'test',documentId:'a',token:'x'},nativeDesk:{records:[]}};
  const requests=[],drafts=new Map(),controller=new AbortController();
  const adapter={capabilities:{save:false,push:false},read:async()=>structuredClone(data),
    send:async()=>assert.fail('page match must never submit a save or push'),
    pending:async()=>settings.pending||[],lookup:async(connection,order,line)=>{
      requests.push([order.id,line.skuId]);
      return settings.lookup?settings.lookup(order,line):result(line);
    }};
  const storage={getItem:key=>drafts.get(key),setItem:(key,value)=>drafts.set(key,value)};
  const session=createDeskSession({adapter,storage,signal:controller.signal,autoMatch:settings.autoMatch});
  await session.refresh();
  return {session,state:session.state,data,requests,drafts,controller};
}

test('page match stages parent results, pauses between orders and ignores local filters',async()=>{
  const {session,state,requests,drafts}=await setup([parent('a',old,fresh),parent('b',fresh)]);
  session.filter({link:'new'});
  await session.matchPage(()=>{
    assert.ok(state.scan.running);
    assert.equal(state.scan.current,0);
    session.pauseMatch();
  });
  assert.deepEqual(requests,[['a',old.skuId],['a',fresh.skuId]]);
  assert.equal(state.scan.paused,true);
  assert.deepEqual(state.orders.map(o=>o.status),['ready','queued']);
  assert.deepEqual(savePlan(state.orders[0]).map(c=>c.stage),['basic','full']);
  assert.throws(()=>savePlan(state.orders[1]));
  await session.matchPage(draw,'resume');
  assert.equal(state.scan.todo.size,0);
  assert.equal(state.visible[0].status,'ready');
  assert.equal(requests.length,3);
  await session.refresh();
  await session.matchPage(draw);
  assert.equal(requests.length,3);
  await session.matchPage(draw,'restart');
  assert.equal(requests.length,6);
  assert.equal(drafts.size,0);
  assert.equal(state.autoSave||state.autoPush,false);
});

test('one sibling conflict rolls back its parent, blocks save, survives refresh and can be kept or retried',async()=>{
  let conflict=true;
  const {session,state,requests}=await setup([parent('a',old,fresh),parent('b',old)],{lookup(order,line){
    if (conflict && line.kind==='new') throw Object.assign(new Error(),{code:'DUOHONG_MODEL',detail:'原单编码不一致'});
    return result(line);
  }});
  await session.matchPage(draw);
  assert.equal(state.orders[0].lines[0].values.factory,'');
  assert.match(state.orders[0].reason,/第 2 件商品.*编码不一致/);
  assert.throws(()=>savePlan(state.orders[0]));
  assert.equal(state.orders[1].status,'ready');
  session.keepOriginal(0,true);
  await session.refresh();
  await session.matchPage(draw,'restart');
  assert.equal(requests.length,4);
  assert.equal(state.orders[0].status,'kept');
  assert.throws(()=>savePlan(state.orders[0]));
  conflict=false;
  session.keepOriginal(0,false);
  await session.retryMatch(0);
  assert.equal(state.orders[0].status,'ready');
});

test('manual corrections, pending claims, settled parents, invalid and unpaid orders stay out of the queue',async()=>{
  const rows=[parent('a',fresh),{...parent('b',old),deskPending:'held'},parent('c',old),
    {...parent('d',old),pushed:true},parent('e',{...old,skuId:'unknown'}),
    {...parent('f',old),status:'未付款'},parent('g',{...fresh,confirmed:'full',values:{
      factory:'520005',model:'苹果14PRO',material:'天眼阶梯',color:'古董白',design:'631003MX000175'}})];
  const {session,state,requests}=await setup(rows,{pending:[{orderId:'c',shop:'shop'}]});
  session.edit(0,0);
  session.update('design','changed');
  await session.apply();
  await session.matchPage(draw,'restart');
  assert.deepEqual(requests,[]);
  assert.deepEqual(state.orders.slice(1).map(o=>o.status),['unknown','unknown','pushed','review','review','waiting']);
  assert.equal(state.orders[0].lines[0].values.design,'changed');
});

test('notes filter counts each parent once, escapes the original and keeps both messages after review',async()=>{
  const row={...parent('n',old),notes:[{kind:'flag',text:'<i>确认</i>'},{kind:'buyer',text:'请确认\n型号'}]};
  const {session,state,data}=await setup([row,parent('z',old)]);
  await session.matchPage(draw);
  session.filter({tab:'notes'});
  assert.equal(state.visible.length,1);
  assert.equal(state.visible[0].status,'review');
  session.edit(0,0);
  await session.apply();
  assert.equal(state.visible[0].status,'ready');
  const view=renderDesk(state);
  assert.match(view,/&lt;i&gt;确认&lt;\/i&gt;/);
  assert.match(view,/请确认\n型号/);
  assert.doesNotMatch(view,/<i>确认/);
  data.orders[0].notes[0].text='已经变化';
  await session.refresh();
  await session.matchPage(draw);
  assert.equal(state.visible[0].status,'review');
});

test('disabled matching leaves manual lookup available and a scope switch clears the paused batch',async()=>{
  const {session,state,data,requests}=await setup([parent('a',old),parent('b',old)],{autoMatch:false});
  await session.matchPage(draw);
  assert.equal(state.scan,null);
  await session.matchOrder(0);
  assert.equal(requests.length,1);
  await session.matchPage(()=>session.pauseMatch(),'restart');
  assert.equal(state.scan.paused,true);
  data.connection.documentId='other';
  data.page=2;
  await session.refresh();
  assert.equal(state.scan,null);
  assert.deepEqual(state.orders.map(o=>o.status),['review','review']);
  state.autoMatch=true;
  await session.matchPage(draw);
  assert.equal(requests.length,4);
  assert.equal(state.canAutomate,false);
});

test('switching matching off releases the remaining queue to the manual controls',async()=>{
  const {session,state,requests}=await setup([parent('a',old),parent('b',old)]);
  await session.matchPage(()=>session.setAutoMatch(false));
  assert.equal(state.autoMatch,false);
  assert.equal(state.scan,null);
  assert.equal(state.orders[1].matchNeeded,true);
  await session.matchOrder(1);
  assert.equal(requests.length,2);
  assert.equal(state.orders[1].status,'ready');
});

test('unmount or identity mismatch stops before another child and discards the late answer',async()=>{
  for (const change of ['unmount','document']) {
    const settings={};
    const {session,state,data,requests,controller}=await setup([parent('a',old,fresh),parent('b',old)],settings);
    settings.lookup=async(order,line)=>{
      if (change==='unmount') controller.abort();
      else {data.connection.documentId='changed';await session.refresh();}
      return result(line);
    };
    await assert.rejects(()=>session.matchPage(draw),change==='unmount'?{name:'AbortError'}:{code:'DUOHONG_CHANGED'});
    assert.equal(requests.length,1);
    assert.equal(state.orders[0].lines[0].values.factory,'');
  }
});
