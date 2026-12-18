// Read only the three explicitly selected, anonymous test reports. No contact with either browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const hour=3600000, regions=['MY','PH','TH','US','VN'];
const one=(list,test,label)=>{
  const matches=list.filter(test);
  assert.equal(matches.length,1,label);
  return matches[0];
};
export function verify(host,peer,db,mode) {
  assert.ok(['baseline','hostSix','six','alarms','final'].includes(mode));
  assert.ok(!host.error);
  const stages=peer.filter(e=>e.event!=='device');
  const steps=['listening','connected','starting','sync_ph','sync_my','five','one','mixed','off','on','one_out','short_pass'];
  if(['six','alarms','final'].includes(mode))steps.push('six_hours');
  if(['alarms','final'].includes(mode))steps.push('before_due');
  if(mode==='final')steps.push('observed_at_due');
  assert.deepEqual(stages.slice(0,steps.length).map(e=>e.event),steps);
  const stage=name=>one(stages,e=>e.event===name,name);
  assert.equal(stage('connected').mode,'second-computer');
  const five=stage('five').values;
  assert.deepEqual(five.filter((v,i)=>i<2||i%2===0),[4,5,206,207,205,204,208]);
  assert.deepEqual(stage('short_pass').values,five);
  const [old,prior,off]=stage('off').values;
  assert.ok(old===prior&&off>=old);
  const hostAt=e=>Date.parse(e.utc);
  const metrics={stage:mode,periodMinutes:[],hostAlarmDelay:[],peerCacheElapsed:[],hostCacheElapsed:[]};
  const checkpoint=prefix=>one(host.checks,e=>e.message.startsWith(prefix),prefix).at;
  const baseAt=checkpoint('Both profiles share');
  const clock=name=>one(host.clocks,e=>e.region===name,name);
  const firstDue=Math.min(...host.clocks.map(c=>c.nextSyncAt));
  const report=host.events.filter(e=>e.type==='unexpected');
  assert.deepEqual(report,[]);
  const device=(name,from,to=Infinity)=>peer.filter(e=>e.event==='device'&&hostAt(e)>=from&&hostAt(e)<=to&&e.path==='/api/v1/device/'+name);
  const endOfInitial=hostAt(stage('short_pass'));
  assert.equal(device('sync/finish',0,endOfInitial).length,2);
  const baseline=regions.map((region,i)=>({region,ignored:false,sync_sequence:1,finished_at:five[i*2+3]}));
  assert.deepEqual(db.filter(e=>e.rows.length===5&&e.at<firstDue).at(-1)?.rows,baseline);
  const fourSections=(r,n)=>{
    const reads=host.events.filter(e=>e.region===r&&/^read-[0-3]$/.test(e.type));
    for(let i=0;i<4;i++){
      const entries=reads.filter(e=>e.type==='read-'+i);
      assert.equal(entries.filter(e=>e.at<firstDue).length,1);
      if(n===2) assert.equal(entries.length,n);
    }
  };
  for(const r of ['US','TH']){
    const c=clock(r), b=host.before[r];
    metrics.periodMinutes.push(c.period);
    assert.ok(c.alarmAt>=c.nextSyncAt&&c.nextSyncAt>baseAt&&b.startedAt<b.finishedAt);
    assert.equal(b.finishedAt,baseline.find(x=>x.region===r).finished_at);
    assert.ok(c.lastSentAt>=b.finishedAt&&b.sequence===1);
    assert.deepEqual(b.times,Array(4).fill(b.finishedAt));
    fourSections(r,mode==='alarms'||mode==='final'?2:1);
  }
  for(const name of ['sync_ph','sync_my']){
    const [last,due,period]=stage(name).values;
    assert.ok(last<due&&stage('short_pass').peerTime<due);
    metrics.periodMinutes.push(period);
  }
  assert.deepEqual(metrics.periodMinutes,[900,900,900,900]);
  if(mode!=='baseline'){
    const six=checkpoint('6h:');
    assert.ok(six<firstDue);
    for(const c of host.clocks){
      assert.ok(six-c.checkedAt>=6*hour);
      metrics.hostCacheElapsed.push(six-c.checkedAt);
    }
    const reads=host.events.filter(e=>e.at>=Math.min(...host.clocks.map(c=>c.checkedAt))+6*hour&&e.at<=six&&e.type==='GET health'&&e.status===200);
    assert.equal(reads.length,2,'Two host health-setting checks');
  }
  if(['six','alarms','final'].includes(mode)){
    const peerSix=stage('six_hours');
    assert.equal(peerSix.values.length,4);
    for(let i=0;i<4;i+=2){
      const a=peerSix.values[i],b=peerSix.values[i+1];
      assert.ok(a<=stage('short_pass').peerTime&&b>=a+6*hour&&b<=peerSix.peerTime);
      metrics.peerCacheElapsed.push(b-a);
    }
    const until=hostAt(peerSix);
    assert.equal(device('health',endOfInitial+1,until).filter(e=>e.status===200).length,2);
    for (const name of ['sync/start','sync/finish'])assert.equal(device(name,endOfInitial+1,until).length,0);
    assert.ok(until<firstDue);
  }
  if(mode==='alarms'||mode==='final'){
    assert.equal(host.passed,true);
    assert.ok(host.finished>checkpoint('TH reopening'));
    assert.ok(checkpoint('Before 15h')<firstDue);
    const before=stage('before_due');
    assert.deepEqual(before.values,five);
    assert.ok(hostAt(before)<firstDue);
    assert.deepEqual(host.afterAlarms.TH,host.before.TH);
    assert.deepEqual(host.afterAlarms.US,host.final.US);
    const latest=structuredClone(five);
    for(const r of ['US','TH']){
      const c=clock(r), f=host.final[r],b=host.before[r];
      const alarm=one(host.events,e=>e.type==='alarm'&&e.region===r,'alarm '+r);
      assert.ok(alarm.at>=c.nextSyncAt);
      metrics.hostAlarmDelay.push(Math.round(alarm.at-c.nextSyncAt));
      assert.ok(f.sequence===2&&f.startedAt>=b.startedAt+15*hour&&f.finishedAt>f.startedAt&&f.score===b.score);
      assert.deepEqual(f.times,Array(4).fill(f.finishedAt));
      latest[regions.indexOf(r)*2+3]=f.finishedAt;
    }
    assert.ok(host.events.some(e=>e.type==='read-0'&&e.region==='US'&&e.source==='worker'&&e.at>=firstDue));
    assert.ok(host.events.some(e=>e.type==='identity'&&e.region==='TH'&&e.switched&&e.at>=firstDue));
    if(mode==='final'){
      const last=stage('observed_at_due');
      assert.deepEqual(last.values,latest);
      assert.ok(hostAt(last)>=host.final.TH.finishedAt&&hostAt(last)>=host.final.US.finishedAt);
      assert.equal(device('sync/start',endOfInitial+1,hostAt(last)).length,0);
      assert.equal(device('sync/finish',endOfInitial+1,hostAt(last)).length,0);
      metrics.peerReceivedAfterMs=hostAt(last)-Math.max(host.final.TH.finishedAt,host.final.US.finishedAt);
    }
  }
  return metrics;
}
export function loadInputs(file){
  const dir=resolve('reports/ops-1218-r29/lan');
  const bytes=[file,resolve(dir,'pair/observations.jsonl'),resolve(dir,'host-observed.jsonl')].map(n=>readFileSync(n));
  const lines=buf=>buf.toString('utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  return {data:[JSON.parse(bytes[0].toString('utf8')),lines(bytes[1]),lines(bytes[2])],
    hashes:bytes.map(b=>createHash('sha256').update(b).digest('hex'))};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {data,hashes}=loadInputs(process.argv[3]);
  console.log(JSON.stringify({...verify(...data,process.argv[2]),hashes},null,2));
}
