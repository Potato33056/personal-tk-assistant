// Run with the local event summaries; contains no recorded sessions or device identifiers.
import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {check} from './verify.mjs';
import {select,restore,decode} from './evidence.mjs';
const read=dir=>readFileSync(new URL(dir+'/observations.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
const {rehearsal:first,pair}=existsSync(new URL('pair/observations.jsonl',import.meta.url))
  ?{rehearsal:read('rehearsal'),pair:read('pair')}:decode();
const n=pair.findIndex(e=>e.event==='us_wait'&&e.values[0]===3);
assert.ok(n>0,'Requires the first two observed retry intervals.');
const prefix=pair.slice(0,n+1);
test('offline replay keeps exactly the measured outcomes and excludes connection details',()=>{
  const data=pair.map(x=>select({...x,source:'do-not-keep',body:'do-not-keep',user:'do-not-keep'}));
  const mode=pair.at(-1).event==='done'?'pair':'--partial';
  assert.deepEqual(check(restore(data),mode),check(pair,mode));
  assert.doesNotMatch(JSON.stringify(data),/do-not-keep/);
  const call=pair.find(x=>x.event==='device');
  assert.throws(()=>select({...call,path:call.path+'?user=abc'}));
  assert.throws(()=>select({...call,status:401}));
  assert.throws(()=>select({...pair.find(x=>x.event==='us_failed'),values:['invalid']}));
});
const alter=(data,event,index,modify)=>{
  const copy=structuredClone(data);
  modify(copy.filter(x=>x.event===event)[index]);
  return copy;
};
test('a loopback rehearsal and a partial run cannot pass for a completed second computer run',()=>{
  assert.equal(check(first,'--rehearsal').done,false);
  assert.throws(()=>check(first));
  assert.throws(()=>check(first,'--partial'));
  assert.equal(check(prefix,'--partial').done,false);
  assert.throws(()=>check(prefix));
});
test('timing differences between computers cannot hide an early retry on the sending computer',()=>{
  for(const step of [1,2]){
    const early=alter(prefix,'us_failed',step,e=>{e.values[1]=prefix.filter(x=>x.event==='us_failed')[step-1].values[2]-1});
    assert.throws(()=>check(early,'--partial'));
  }
});
test('reject a changed success stamp, a late replacement, a failed device route or missing wait',()=>{
  for (const copy of [
    alter(prefix,'us_failed',1,e=>{e.retained=e.observed}),
    alter(prefix,'th_late',0,e=>{e.lateDidNotReplace=false}),
    alter(prefix,'device',0,e=>{e.status=401}),
    prefix.filter(e=>!(e.event==='us_wait'&&e.values[0]===2))
  ]) assert.throws(()=>check(copy,'--partial'));
});
if(pair.at(-1).event==='done'){
  test('full run requires expiry of both sites, two catalog commits and four delayed retries',()=>{
    assert.equal(check(pair).done,true);
    assert.throws(()=>check(alter(pair,'th_recovered',0,e=>{e.values[1]=e.values[0]-1})));
    assert.throws(()=>check(alter(pair,'us_recovered',0,e=>{e.values[1]=e.values[0]-1})));
    assert.throws(()=>check(alter(pair,'done',0,e=>{e.values[1]++})));
    assert.throws(()=>check(pair.filter(e=>e.path!=='/api/v1/device/products/complete')));
  });
}
