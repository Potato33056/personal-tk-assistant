// Validate the cross-device report reader against incomplete and inconsistent
// copies of existing reports. This test never creates a browser profile or timer.
import assert from 'node:assert/strict';
import {verify,loadInputs} from './clock.mjs';
const {data}=loadInputs(process.argv[2]);
const [h,p]=data;
const completed=p.some(e=>e.event==='observed_at_due');
const six=p.some(e=>e.event==='six_hours');
const mode=completed?'final':six?'six':'baseline';
verify(...data,mode);
let cases=0;
function reject(change,phase=mode) {
  const copy=structuredClone(data);
  change(...copy);
  assert.throws(()=>verify(...copy,phase));
  cases++;
}
reject((_,peer)=>{peer.find(x=>x.event==='connected').mode='loopback';});
reject((_,peer)=>{peer.find(x=>x.event==='short_pass').values[3]++;});
reject((_,peer)=>{peer.find(x=>x.event==='sync_my').values[2]=899;});
reject((host)=>{host.before.US.times.pop();});
reject((host)=>{host.events.push({type:'read-2',region:'US',at:host.before.US.finishedAt+1});});
reject((_,peer)=>{peer.splice(peer.findIndex(e=>e.event==='short_pass'));},'six');
if(six) {
  reject((_,peer)=>{
    const x=peer.find(e=>e.event==='six_hours');
    x.values[1]=x.values[0]+6*3600000-1;
  });
  reject((_,peer)=>{
    const n=peer.findIndex(e=>e.event==='six_hours');
    peer.splice(n,0,{utc:peer[n].utc,event:'device',path:'/api/v1/device/sync/start',status:200});
  });
  reject(host=>{host.checks.find(e=>e.message.startsWith('6h:')).at=host.clocks[0].checkedAt+6*3600000-1;});
}
if(completed) {
  reject((_,peer)=>{peer.find(e=>e.event==='observed_at_due').values[3]++;});
  reject(host=>{host.final.US.times[0]--;});
  reject(host=>{host.afterAlarms.TH.sequence=2;});
  reject(host=>{host.events.find(e=>e.type==='alarm'&&e.region==='TH').at=host.before.TH.finishedAt+1;});
}
console.log(JSON.stringify({phase:mode,validated:true,rejected:cases,hasHostResult:h.passed===true}));
