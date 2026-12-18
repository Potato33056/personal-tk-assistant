import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {read,verify} from './verify.mjs';
import {loadData,reduce,restore} from './evidence.mjs';
const exists=path=>existsSync(new URL(path,import.meta.url));
const {rehearsal,pair}=exists('timing.json')?loadData():{
  rehearsal:read('rehearsal').data,
  pair:exists('pair/measure.jsonl')?read('first').data:null
};
const pick=(d,name)=>d[0].find(e=>e.event===name);
const both=stage=>pair&&['host','peer'].every(role=>pick(pair,role+'_'+stage));
const phase=both('verified')&&pick(pair,'peer_finished')?'final':both('six')?'six':both('four')?'first':'rehearsal';
const used=phase==='rehearsal'?rehearsal:pair;
function reject(data,stage,change){
  const d=structuredClone(data);
  change(d);
  assert.throws(()=>verify(...d,stage));
}
test('keeps only fixed event names, timings, counts and accepted device calls',()=>{
  const copy=structuredClone(used);
  for(const list of copy)for(const e of list){
    Object.assign(e,{body:'omit-me',device:'omit-me',key:'omit-me'});
    if(e.rows)e.rows[0].extra='omit-me';
  }
  const packed=reduce(copy);
  assert.doesNotMatch(JSON.stringify(packed),/omit-me/);
  assert.deepEqual(verify(...restore(packed),phase),verify(...used,phase));
  const call=copy[1].find(x=>x.event==='device');
  call.path+='?user=omit-me';
  assert.throws(()=>reduce(copy));
  const wrong=structuredClone(used);
  pick(wrong,'host_four').values[0]='omit-me';
  assert.throws(()=>reduce(wrong));
});
test('cannot promote a local rehearsal or a single PC to a physical pair',()=>{
  assert.equal(verify(...rehearsal,'rehearsal').mode,'loopback');
  for(const mode of ['first','six','final'])assert.throws(()=>verify(...rehearsal,mode));
  reject(used,phase,d=>d[0]=d[0].filter(e=>!e.event.startsWith('peer_')));
  reject(used,phase,d=>d[1].find(e=>e.event==='device').status=401);
});
test('initial period, both independent deadlines, scores and common view must match',()=>{
  for(const side of ['host','peer']){
    for(const i of [0,1]){
      reject(used,phase,d=>pick(d,side+'_ready').values[5*i+4]=899);
      reject(used,phase,d=>pick(d,side+'_ready').values[5*i+1]-=3600000);
      reject(used,phase,d=>pick(d,side+'_ready').rows[i].score++);
      reject(used,phase,d=>pick(d,side+'_four').rows[i].stamps[0]++);
      reject(used,phase,d=>pick(d,side+'_four').values[i]++);
    }
  }
});
if(both('four'))test('each phase requires both receipts instead of assuming subsequent checks passed',()=>{
  assert.equal(verify(...pair,'first').mode,'second-computer');
  const early=pair.map(list=>list.filter(e=>!e.event.endsWith('_early')));
  assert.throws(()=>verify(...early,'final'));
  reject(pair,'six',d=>d[0]=d[0].filter(e=>e.event!=='peer_six'));
});
if(both('six'))test('check each local six-hour interval and reject an early write or stale timestamp',()=>{
  verify(...pair,'six');
  for(const side of ['host','peer']){
    for(const i of [0,1]){
      reject(pair,'six',d=>pick(d,side+'_six').values[i]=pick(d,side+'_ready').values[5*i+3]+21600000-1);
      reject(pair,'six',d=>pick(d,side+'_six').rows[i].seq++);
    }
  }
});
if(phase==='final')test('require each closed-page read, switched identity guard, recovery and final cross-check',()=>{
  const checked=verify(...pair,'final');
  for(const side of ['host','peer']){
    assert.equal(checked[side].finishes,4);
    reject(pair,'final',d=>pick(d,side+'_early').ms=pick(d,side+'_early').values[0]);
    reject(pair,'final',d=>pick(d,side+'_alarms').values[0]=pick(d,side+'_ready').values[1]-1);
    reject(pair,'final',d=>pick(d,side+'_alarms').rows[1].seq=2);
    reject(pair,'final',d=>pick(d,side+'_reopened').rows[1].stamps[2]--);
    reject(pair,'final',d=>pick(d,side+'_verified').values[0]--);
  }
  reject(pair,'final',d=>pick(d,'peer_finished').rows[0].seq++);
  reject(pair,'final',d=>d[1].push({event:'device',utc:new Date(pick(d,'peer_finished').at+5).toISOString(),
    path:'/api/v1/device/sync/finish',status:200}));
});
