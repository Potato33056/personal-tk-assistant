import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {allowed} from './routes.mjs';
const hour=3600000,minute=60000;
const once=(data,key)=>{
  const found=data.filter(x=>x.event===key);
  assert.equal(found.length,1,key);return found[0];
};
export function verify(samples,wire,phase){
  const rehearsal=phase==='rehearsal';
  assert.ok(['rehearsal','first','six','final'].includes(phase));
  const mode=rehearsal?'loopback':'second-computer';
  assert.deepEqual(wire.filter(e=>e.event!=='device').map(e=>[e.event,e.mode]),
    [['listening',mode],['connected',mode]]);
  const events=samples.filter(e=>e.event!=='host_device');
  const phases=rehearsal?['ready','four','preview']:['ready','four','six','early','alarms','reopened','verified'];
  const n=phase==='first'?2:phase==='six'?3:phases.length;
  const results={mode,phase};
  assert.ok(!events.some(x=>x.event.includes('failed')||x.event.includes('error')));
  for(const [index,role] of ['host','peer'].entries()){
    const own=events.filter(e=>e.event.startsWith(role+'_'));
    const expected=phases.slice(0,n);
    if(index&&(rehearsal||phase==='final'))expected.push(rehearsal?'preview_done':'finished');
    assert.deepEqual(own.slice(0,expected.length).map(e=>e.event),expected.map(s=>role+'_'+s));
    if(rehearsal||phase==='final')assert.equal(own.length,expected.length);
    const local=own.slice(0,expected.length);
    assert.ok(local.every((e,i)=>e.rows.length===2&&Number.isSafeInteger(e.ms)&&e.at>=Date.parse(wire[1].utc)
      &&(!i||(e.ms>=own[i-1].ms&&e.at>=own[i-1].at))));
    const calls=(index?wire:samples).filter(e=>e.event===(index?'device':'host_device'))
      .map(e=>({at:index?Date.parse(e.utc):e.at,path:e.path,status:e.status}))
      .filter(e=>phase==='final'||rehearsal||e.at<=local.at(-1).at);
    assert.ok(calls.every(call=>call.status===200&&(allowed('GET',call.path)||allowed('POST',call.path))));
    const hits=(name,from=0,to=Infinity)=>calls.filter(c=>c.at>=from&&c.at<=to&&c.path==='/api/v1/device/'+name).length;
    const [ready,four,six,early,alarm,reopened]=local;
    const rows=ready.rows;
    const times=ready.values;
    const delays=local.map(e=>e.ms-e.at);
    const next=[times[1],times[6]], scheduled=[times[2],times[7]],checked=[times[3],times[8]];
    const offset=ready.ms-ready.at;
    const result=results[role]={stations:index?['PH','MY']:['US','TH'],offsetMs:[Math.min(...delays),Math.max(...delays)],
      sixAt:new Date(Math.max(...checked)+6*hour+4000-offset).toISOString(),
      due:scheduled.map(t=>new Date(t-offset).toISOString()),finishes:hits('sync/finish')};
    assert.deepEqual(rows.map(r=>r.score),index?[207,206]:[204,205]);
    assert.equal(times.length,10);
    assert.equal(hits('sync/finish',0,ready.at),2);
    assert.equal(result.finishes,phase==='final'?4:2);
    for(const [i,r] of rows.entries()){
      assert.equal(r.seq,1);assert.ok(r.start>0&&r.end>=r.start);
      assert.deepEqual(r.stamps,Array(4).fill(r.end));
      const [last,due,timer,check,period]=times.slice(5*i,5*i+5);
      assert.equal(period,900);
      assert.ok(last<=ready.ms&&due>ready.ms&&timer>=due&&check<=ready.ms&&last>0);
      assert.ok(Math.abs(due-15*hour-offset-r.start)<minute);
    }
    for(const current of local.slice(1,4)){
      assert.deepEqual(current.rows,rows);
      assert.equal(hits('sync/start',four.at+1,current.at),0);
      assert.equal(hits('sync/finish',four.at+1,current.at),0);
    }
    if(phase==='six'||phase==='final'){
      assert.equal(six.values.length,2);
      result.rechecks=six.values.map((t,i)=>t-checked[i]);
      assert.ok(result.rechecks.every(t=>t>=6*hour));
      assert.ok(six.ms<Math.min(...next)&&six.values.every(t=>t<=six.ms));
      assert.equal(hits('health',four.at+1,six.at),2);
    }
    if(phase==='final'){
      assert.equal(early.values[0],Math.min(...next));
      assert.ok(early.ms<early.values[0]);
      assert.equal(alarm.values.length,9);
      assert.equal(reopened.values.length,6);
      result.alarmDelay=alarm.values.slice(0,2).map((at,i)=>at-next[i]);
      assert.ok(result.alarmDelay.every(t=>t>=0));
      assert.deepEqual(alarm.rows[1],rows[1]);
      assert.deepEqual(reopened.rows[0],alarm.rows[0]);
      assert.deepEqual(alarm.rows.map(r=>r.end),alarm.values.slice(-2));
      assert.deepEqual(reopened.rows.map(r=>r.end),reopened.values.slice(-2));
      assert.ok(alarm.values.slice(2,6).every(t=>t>=next[0]&&t<=alarm.ms));
      assert.ok(alarm.values[6]>=next[1]&&alarm.values[6]<=alarm.ms);
      assert.ok(reopened.values.slice(0,4).every(t=>t>=alarm.ms&&t<=reopened.ms));
      assert.equal(hits('sync/finish',early.at+1,alarm.at),1);
      assert.equal(hits('sync/finish',alarm.at+1,reopened.at),1);
      for(const [i,row] of reopened.rows.entries()){
        assert.ok(row.seq===2&&row.start>=rows[i].start+15*hour&&row.end>=row.start);
        assert.deepEqual(row.stamps,Array(4).fill(row.end));
        assert.equal(row.score,rows[i].score);
      }
      assert.deepEqual(local[6].rows,reopened.rows);
      assert.equal(hits('sync/start',reopened.at+1),0);
      assert.equal(hits('sync/finish',reopened.at+1),0);
      if(index)assert.deepEqual(local[7].rows,reopened.rows);
    }
  }
  const packed=(host,peer)=>[peer[1],peer[0],host[1],host[0]].map(x=>x.end);
  for(const [state,stage] of [['ready','four'],...phase==='final'?[['reopened','verified']]:[]]){
    const target=packed(once(events,'host_'+state).rows,once(events,'peer_'+state).rows);
    for(const role of ['host','peer'])assert.deepEqual(once(events,role+'_'+stage).values,target);
    if(stage==='verified')assert.deepEqual(once(events,'peer_finished').values,target);
  }
  return results;
}
export function read(phase){
  const base=phase==='rehearsal'?'rehearsal':'pair';
  const path=file=>new URL(base+'/'+file+'.jsonl',import.meta.url);
  const bytes=['measure','observations'].map(k=>readFileSync(path(k)));
  return {data:bytes.map(b=>b.toString('utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s))),
    hashes:bytes.map(b=>createHash('sha256').update(b).digest('hex'))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const phase=process.argv[2]||'first';
  if(phase!=='rehearsal'&&!existsSync(new URL('pair/measure.jsonl',import.meta.url))){
    console.log('Waiting for both computers.');
  }else{
    const {data,hashes}=read(phase);
    console.log(JSON.stringify({...verify(...data,phase),hashes},null,2));
  }
}
