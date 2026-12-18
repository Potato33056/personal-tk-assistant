// Recheck the two real clocks independently. No request, credential or shop data is needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const minute=60_000;
const intervals=[5,15,30,60];
export function check(events,mode='pair'){
  const rehearsal=mode==='--rehearsal';
  const partial=mode==='--partial';
  assert.ok(rehearsal||partial||mode==='pair');
  const ordered=['listening','connected','start','race','th_late','th_wait','us_failed','us_wait','first',
    ...(rehearsal?['preview_done']:['us_failed','us_wait','us_failed','us_wait','us_failed','us_wait',
      'th_wait','th_recovered','us_recovered','done'])];
  const steps=events.filter(e=>e.event!=='device');
  assert.deepEqual(steps.map(e=>e.event),partial?ordered.slice(0,steps.length):ordered);
  assert.equal(steps[0].mode,rehearsal?'loopback':'second-computer');
  assert.equal(steps[1].mode,steps[0].mode);
  const times=events.map(x=>Date.parse(x.utc));
  assert.ok(times.every((ms,i)=>Number.isSafeInteger(ms)&&(!i||ms>=times[i-1])));
  const stations=steps.filter(e=>Object.hasOwn(e,'peerTime'));
  for(const [i,e] of stations.entries()){
    assert.ok(Number.isSafeInteger(e.peerTime)&&Number.isSafeInteger(e.hostMinusPeer));
    assert.ok(i===0||e.peerTime>=stations[i-1].peerTime);
    assert.ok(Math.abs(e.hostMinusPeer)<5*minute);
    assert.ok(e.peerTime+e.hostMinusPeer<=Date.parse(e.utc));
  }
  const get=event=>steps.filter(e=>e.event===event);
  const [race]=get('race'),[late]=get('th_late'),[early,near]=get('th_wait');
  assert.ok(race.observed<race.primarySaved);
  assert.equal(late.count,23); assert.equal(late.lateDidNotReplace,true);
  const [hit,due,product]=late.values;
  assert.ok(due>=hit+60*minute&&due<=late.peerTime+60*minute&&product>=hit+19*60*minute);
  assert.equal(early.values[0],due);assert.ok(early.peerTime<due);
  const failures=get('us_failed'), holds=get('us_wait');
  assert.deepEqual(get('first')[0].values,[due,failures[0].values[2]]);
  const retry=[];
  for(const [i,e] of failures.entries()){
    const [count,at,next,catalog]=e.values;
    assert.equal(count,i+1);
    assert.equal(count,e.attempt);
    assert.equal(catalog,failures[0].values[3]);
    assert.equal(e.retained,failures[0].retained);
    assert.ok(e.retained<e.observed);
    assert.ok(!i||e.observed>failures[i-1].observed);
    assert.ok(!i||at>=failures[i-1].values[2]);
    assert.ok(next>=at+intervals[i]*minute&&next<=e.peerTime+intervals[i]*minute);
    if(holds[i]){
      assert.deepEqual(holds[i].values,[count,next]);
      assert.ok(holds[i].peerTime<next);
    }
    const nextAttempt=failures[i+1]?.values[1]??get('us_recovered')[0]?.values[1];
    retry.push({minutes:intervals[i],scheduledMs:next-at,afterDueMs:nextAttempt==null?null:nextAttempt-next});
  }
  assert.ok(retry.every(r=>r.afterDueMs==null||r.afterDueMs>=0));
  if(near){
    assert.deepEqual(near.values,[due]);
    assert.ok(near.peerTime>=due-minute&&near.peerTime<due);
  }
  const [th]=get('th_recovered'),[us]=get('us_recovered');
  if(th){
    assert.equal(th.values[0],due);
    assert.ok(th.values[1]>=due&&th.values[1]<=th.peerTime);
    assert.ok(th.observed>race.primarySaved);
  }
  if(us){
    assert.equal(us.values[0],failures[3].values[2]);
    assert.ok(us.observed>failures[3].observed);
    assert.ok(us.values[1]>=us.values[0]&&us.values[2]>=us.values[0]&&us.values[2]<=us.peerTime);
  }
  const requests=events.filter(e=>e.event==='device');
  assert.ok(requests.every(r=>r.status===200&&r.path.startsWith('/api/v1/device/')));
  const count=name=>requests.filter(r=>r.path==='/api/v1/device/'+name).length;
  const [done]=get('done');
  if(done){
    assert.deepEqual(done.values,[5,2]);
    assert.equal(count('summary/start'),15);
    assert.equal(count('summary/finish'),34);
    for(const name of ['begin','upload','complete']) assert.equal(count('products/'+name),2);
  }
  const delta=stations.map(e=>-e.hostMinusPeer);
  return {mode:steps[1].mode,last:steps.at(-1).event,done:Boolean(done),deviceCalls:requests.length,
    peerAheadMs:[Math.min(...delta),Math.max(...delta)],retry,thDueCheckMs:near?due-near.peerTime:null,
    thAfterDueMs:th?th.values[1]-due:null,retainedOriginal:failures.length,repeatChecks:holds.length,
    elapsedMs:Date.parse(steps.at(-1).utc)-Date.parse(steps[2].utc)};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const mode=process.argv[2]||'pair';
  const root=path.resolve('reports/ops-1218-metrics');
  const bytes=readFileSync(path.join(root,mode==='--rehearsal'?'rehearsal':'pair','observations.jsonl'));
  const events=bytes.toString('utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const summary=check(events,mode);
  console.log(JSON.stringify({...summary,recordSha256:createHash('sha256').update(bytes).digest('hex')},null,2));
}
