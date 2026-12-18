// Preserve measured times, fixed stage names, scores and counts, never a request body or identity.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {read,verify} from './verify.mjs';
import {allowed} from './routes.mjs';

const phases=['rehearsal','first','six','final'];
const prefix='/api/v1/device/';
function integer(n){
  assert.ok(Number.isSafeInteger(n)&&n>=0&&n<4e12);
  return n;
}
function summarize(row){
  const {score,seq,start,end,stamps}=row;
  assert.equal(stamps.length,4);
  return [score,seq,start,end,...stamps].map(integer);
}
export function reduce([samples,wire]){
  return [samples,wire].map((events,remote)=>events.map(e=>{
    const time=integer(remote?Date.parse(e.utc):e.at);
    if(e.event===(remote?'device':'host_device')){
      assert.equal(e.status,200);
      assert.ok(allowed('GET',e.path)||allowed('POST',e.path));
      return [time,e.path.slice(prefix.length)];
    }
    if(remote){
      assert.ok(['listening','connected'].includes(e.event)&&['loopback','second-computer'].includes(e.mode));
      return [time,e.event,e.mode];
    }
    assert.match(e.event,/^(host|peer)_(ready|four|preview|preview_done|six|early|alarms|reopened|verified|finished)$/);
    assert.ok(e.rows.length===2&&Array.isArray(e.values)&&e.values.length<=10);
    return [time,e.event,integer(e.ms),e.values.map(integer),e.rows.map(summarize)];
  }));
}
export function restore(data){
  return data.map((rows,remote)=>rows.map(([time,event,ms,values,snapshots])=>{
    const clock=remote?{utc:new Date(time).toISOString()}:{at:time};
    if(ms===undefined)return {...clock,event:remote?'device':'host_device',path:prefix+event,status:200};
    if(remote)return {...clock,event,mode:ms};
    return {...clock,event,ms,values,rows:snapshots.map(([score,seq,start,end,...stamps])=>({score,seq,start,end,stamps}))};
  }));
}
const file=new URL('timing.json',import.meta.url);
export function loadData(){
  const {rehearsal,pair}=JSON.parse(readFileSync(file,'utf8'));
  return {rehearsal:restore(rehearsal),pair:restore(pair)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const arg=process.argv[2];
  if(!arg){
    const {rehearsal,pair}=loadData();
    assert.equal(verify(...rehearsal,'rehearsal').mode,'loopback');
    for(const phase of phases.slice(1)){
      const summary=verify(...pair,phase);
      if(phase==='final')console.log(JSON.stringify(summary,null,2));
    }
  }else{
    assert.ok(['rehearsal','first','six','--save'].includes(arg));
    const out={};
    for(const phase of arg==='--save'?['rehearsal','final']:[arg]){
      const {data}=read(phase);
      const expected=verify(...data,phase);
      const packed=reduce(data);
      assert.deepEqual(verify(...restore(packed),phase),expected);
      console.log('Checked',expected.mode,phase,...packed.map(s=>s.length));
      out[phase==='rehearsal'?'rehearsal':'pair']=packed;
    }
    if(arg==='--save')writeFileSync(file,JSON.stringify(out).replaceAll('],[','],\n[')+'\n',{flag:'wx'});
  }
}
