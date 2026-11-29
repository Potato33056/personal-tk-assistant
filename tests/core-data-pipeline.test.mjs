import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadScheduler,createPagedProductDataset,createMemoizedProductRows,createBatchedRefresh} from '../src/core-data-pipeline.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('two read slots dedupe exact scope and prioritize a queued visible page',async()=>{
  const queue=createReadScheduler(),starts=[],release=[];
  const read=id=>()=>{starts.push(id);return new Promise(resolve=>release.push(()=>resolve(id)));};
  const a=queue.run('a',read('a'),{scope:'A'}),b=queue.run('b',read('b'),{scope:'A'});
  await tick();
  const c=queue.run('c',read('c'),{scope:'A'}),d=queue.run('d',read('d'),{scope:'A'});
  assert.equal(queue.run('d',read('duplicate'),{scope:'A',priority:100}),d);
  await tick();assert.deepEqual(starts,['a','b']);release.shift()();await tick();assert.deepEqual(starts,['a','b','d']);
  release.shift()();await tick();release.shift()();await tick();release.shift()();
  assert.deepEqual(await Promise.all([a,b,c,d]),['a','b','c','d']);assert.equal(queue.stats.peak,2);assert.equal(queue.stats.deduplicated,1);
});
test('scope cancellation abandons late data and does not poison another scope',async()=>{
  const queue=createReadScheduler();let release;
  const old=queue.run('same',()=>new Promise(resolve=>release=resolve),{scope:'old'}).catch(error=>error);
  await tick();queue.cancelScope('old');const fresh=queue.run('same',async()=>42,{scope:'new'});
  release('stale');assert.equal((await old).scopeChanged,true);assert.equal(await fresh,42);
});
test('late canceled read cannot erase a replacement with the same scope and key',async()=>{
  const queue=createReadScheduler();let releaseOld,releaseFresh,reads=0;
  const old=queue.run('same',()=>new Promise(resolve=>releaseOld=resolve),{scope:'A'}).catch(error=>error);
  await tick();queue.cancelScope('A');
  const fresh=queue.run('same',()=>{reads++;return new Promise(resolve=>releaseFresh=resolve);},{scope:'A'});
  await tick();assert.equal(queue.active,2,'a canceled physical read retains its slot until it settles');
  releaseOld('stale');assert.equal((await old).readCancelled,true);await tick();
  assert.equal(queue.run('same',async()=>{reads++;return 'duplicate';},{scope:'A'}),fresh);
  releaseFresh('fresh');assert.equal(await fresh,'fresh');await tick();
  assert.equal(reads,1);assert.equal(queue.active,0);assert.equal(queue.pending,0);assert.equal(queue.stats.peak,2);
});
test('out-of-order source pages retain source offsets and reject duplicates',()=>{
  const data=createPagedProductDataset({total:300,pageSize:100});
  const page=number=>Array.from({length:100},(_,i)=>({id:String((number-1)*100+i)}));
  data.set(1,page(1));data.set(3,page(3));
  assert.deepEqual(data.window(3,50).items,[]);assert.deepEqual(data.window(3,50).missing,[2]);
  assert.equal(data.window(5,50).items[0].id,'200');assert.equal(data.all().length,200);
  const previous=data.all();assert.equal(data.all(),previous);data.set(2,page(2));assert.equal(data.complete,true);
  assert.equal(data.window(3,50).items[0].id,'100');assert.throws(()=>data.set(2,page(1)),/重复/);
});
test('derived rows reuse exact revisions and batched paints wait for pointer release',()=>{
  let filters=0,sorts=0,paints=0,next=0;const timers=new Map();
  const derive=createMemoizedProductRows(rows=>{filters++;return rows;},rows=>{sorts++;return rows;});
  const rows=[{id:'1'}];derive(rows,{keyword:''},{});derive(rows,{keyword:''},{});assert.equal(filters,1);assert.equal(sorts,1);
  derive([...rows],{keyword:''},{});assert.equal(filters,2);
  const batch=createBatchedRefresh(()=>paints++,{setTimer:fn=>{timers.set(++next,fn);return next;},clearTimer:id=>timers.delete(id)});
  batch.setBlocked(true);batch.request();batch.request();[...timers.values()][0]();assert.equal(paints,0);
  batch.setBlocked(false);[...timers.values()].at(-1)();assert.equal(paints,1);
});
