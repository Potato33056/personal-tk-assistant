import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchTabPool} from '../src/workbench-tabs.js';

const source='https://www.shein.com.mx/p-p-123.html';
const tenant={accountId:'account-a',windowId:1};
function fixture(){
  const tabs=new Map([[1,{id:1,windowId:1,url:source,status:'complete'}]]);
  const saved={},closed=[],protectedIds=new Set();
  let next=2;
  const chrome={storage:{session:{
    get:async key=>({[key]:structuredClone(saved[key])}),
    set:async value=>Object.assign(saved,structuredClone(value))
  }},tabs:{
    get:async id=>{if(!tabs.has(id))throw Error('closed');return {...tabs.get(id)};},
    remove:async id=>{tabs.delete(id);closed.push(id);}
  }};
  const pool=workbenchTabPool(chrome),protect=async()=>protectedIds;
  const take=(owner,scope=tenant,preferred)=>pool.take(scope,owner,'shein',preferred,url=>url===source,protect,async()=>{
    const tab={id:next++,windowId:scope.windowId,url:source,status:'complete'};
    tabs.set(tab.id,tab);
    return tab;
  });
  const bind=(picked,scope=tenant)=>pool.record(scope,'shein',picked.tab.id,{url:source,documentId:'document-'+picked.tab.id});
  const release=(owner,picked,scope=tenant,verify=async()=>true)=>pool.release(scope,owner,{shein:picked.tab.id},protect,verify,()=>{});
  return {take,bind,release,tabs,closed,protectedIds};
}

test('a fresh collection executor reuses only its own inactive tab in the same account and window',async()=>{
  const f=fixture(),first={},second={};
  const a=await f.take(first);
  assert.notEqual(a.tab.id,1);
  await f.bind(a);
  await f.release(first,a);
  const b=await f.take(second);
  assert.equal(b.tab.id,a.tab.id);
  assert.equal((await f.take(second)).held,true);
  await f.release(second,b);
  const other=await f.take({},{...tenant,accountId:'account-b'});
  const window=await f.take({},{...tenant,windowId:2});
  assert.notEqual(other.tab.id,a.tab.id);
  assert.notEqual(window.tab.id,a.tab.id);
  assert.equal(window.tab.windowId,2);
  assert.deepEqual(f.closed,[]);
});

test('pending, foreground and changed-document tabs are kept; verified idle replacements are reaped',async()=>{
  const f=fixture(),first={},second={},third={},fourth={};
  const a=await f.take(first);
  await f.bind(a);
  await f.release(first,a);
  f.protectedIds.add(a.tab.id);
  const b=await f.take(second,tenant,a.tab.id);
  assert.notEqual(b.tab.id,a.tab.id);
  await f.bind(b);
  await f.release(second,b);
  assert.deepEqual(f.closed,[]);
  f.protectedIds.clear();
  f.tabs.get(a.tab.id).active=true;
  const c=await f.take(third,tenant,b.tab.id);
  await f.release(third,c);
  assert.deepEqual(f.closed,[]);
  f.tabs.get(a.tab.id).active=false;
  const d=await f.take(fourth,tenant,b.tab.id);
  await f.release(fourth,d,tenant,async()=>false);
  assert.deepEqual(f.closed,[]);
  const fifth={},e=await f.take(fifth,tenant,b.tab.id);
  await f.release(fifth,e);
  assert.deepEqual(f.closed,[a.tab.id]);
  assert.ok(f.tabs.has(1));
});

test('a closed owned tab is replaced once and a concurrent reader cannot borrow a leased tab',async()=>{
  const f=fixture(),first={},second={},third={};
  const a=await f.take(first);
  await f.release(first,a);
  f.tabs.delete(a.tab.id);
  const b=await f.take(second,tenant,a.tab.id);
  assert.notEqual(b.tab.id,a.tab.id);
  const c=await f.take(third,tenant,b.tab.id);
  assert.notEqual(c.tab.id,b.tab.id);
  assert.equal((await f.take(second,tenant,b.tab.id)).tab.id,b.tab.id);
});
