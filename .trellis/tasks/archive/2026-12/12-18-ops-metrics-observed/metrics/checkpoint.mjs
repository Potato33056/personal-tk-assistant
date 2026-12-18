import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {select,restore} from './evidence.mjs';
import {check} from './verify.mjs';

const path=new URL('th-through-hour.json',import.meta.url);
if(process.argv[2]==='--save'){
  const data=readFileSync(new URL('pair/observations.jsonl',import.meta.url),'utf8').trim()
    .split(/\r?\n/).map(e=>JSON.parse(e));
  const end=data.findIndex(e=>e.event==='th_recovered');
  assert.ok(end>=0);
  const source=data.slice(0,end+1);
  const selected=source.map(select);
  assert.deepEqual(check(restore(selected),'--partial'),check(source,'--partial'));
  writeFileSync(path,JSON.stringify(selected).replaceAll('],[','],\n[')+'\n',{flag:'wx'});
}
const data=restore(JSON.parse(readFileSync(path,'utf8')));
const verify=events=>check(events,'--partial');
const result=verify(data);
assert.equal(result.mode,'second-computer');
assert.equal(result.done,false);
assert.equal(result.last,'th_recovered');
assert.equal(result.repeatChecks,4);
assert.equal(result.retainedOriginal,4);
assert.deepEqual(result.retry.map(x=>x.minutes),[5,15,30,60]);
assert.deepEqual(result.retry.map(x=>x.afterDueMs!==null),[true,true,true,false]);
assert.throws(()=>check(data,'pair'));
for(const [key,bad] of [
  ['th_late',r=>r.count--],
  ['th_recovered',r=>r.values[1]=r.values[0]-1],
  ['th_recovered',r=>r.observed=data.find(e=>e.event==='race').primarySaved],
  ['us_failed',r=>r.retained=r.observed],
  ['us_wait',r=>r.peerTime=r.values[1]]]){
  const copy=structuredClone(data);
  bad(copy.filter(e=>e.event===key).at(-1));
  assert.throws(()=>verify(copy));
}
console.log('TH recovery, four US holds, three US retries. Last retry not covered by this record.');
console.log(JSON.stringify(result));
