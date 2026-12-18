// Offline verification using selected, anonymous timing records. Keep explicit
// projections so an unexpected new field in the browser report stays local.
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadInputs,verify} from './clock.mjs';
const [phase,input,out]=process.argv.slice(2);
assert.ok(['baseline','six','final'].includes(phase));
const fields=(row,names)=>Object.fromEntries(names.map(k=>[k,row[k]]));
const state=rows=>rows&&Object.fromEntries(['US','TH'].map(code=>[
  code,fields(rows[code],['score','sequence','startedAt','finishedAt','times'])]));
const prefixes=['Both profiles share','6h:','TH reopening','Before 15h'];
const stages=['listening','connected','starting','sync_ph','sync_my','five','one','mixed',
  'off','on','one_out','short_pass','six_hours','before_due','observed_at_due'];
function summarize([host,peer,db]){
  const {passed,finished}=host;
  const clocks=host.clocks.map(c=>fields(c,['region','checkedAt','nextSyncAt','lastSentAt','alarmAt','period']));
  const checks=host.checks.flatMap(({message,at})=>{
    const id=prefixes.findIndex(prefix=>message.startsWith(prefix));
    return id===-1?[]:[[id,at]];
  });
  const events=host.events.filter(e=>/^(read-[0-3]|GET health|alarm|identity|unexpected)$/.test(e.type))
    .map(({type,region,at,status,source,switched})=>[type,region||null,at,status,source==='worker',switched]);
  const partner=peer.flatMap(e=>{
    const ms=Date.parse(e.utc);
    if(e.event==='device'){
      const calls=['sync/start','sync/finish','health'];
      const id=calls.findIndex(name=>e.path==='/api/v1/device/'+name);
      return id<0?[]:[[ms,id,e.status]];
    }
    const i=stages.indexOf(e.event);
    assert.ok(i>=0);
    return [[ms,e.event,e.peerTime,e.values,e.mode]];
  });
  const due=Math.min(...clocks.map(c=>c.nextSyncAt));
  const last=db.filter(e=>e.rows.length===5&&e.at<due).at(-1);
  const sample={at:last.at,rows:last.rows.map(r=>fields(r,['region','ignored','sync_sequence','finished_at']))};
  const evidence={passed,finished,clocks,checks,events,before:state(host.before),afterAlarms:state(host.afterAlarms),
    final:state(host.final),partner,sample};
  // The only permitted strings are fixed stage names, fixed simulated regions,
  // known event types and test mode. In particular no network or user identity.
  JSON.stringify(evidence,(_,v)=>{
    if(typeof v==='string')assert.ok([...stages,'US','TH','MY','PH','VN','read-0','read-1','read-2',
      'read-3','GET health','identity','alarm','second-computer'].includes(v));
    if(typeof v==='number')assert.ok(Number.isFinite(v)&&Math.abs(v)<4e12);
    return v;
  });
  return evidence;
}
function replay({events,checks,partner,sample,...host}){
  host.checks=checks.map(([i,at])=>({message:prefixes[i],at}));
  host.events=events.map(([type,region,at,status,worker,switched])=>({type,region,at,status,source:worker?'worker':'',switched}));
  const peer=partner.map(([at,event,value,values,mode])=>{
    const utc=new Date(at).toISOString();
    if(typeof event==='number')return {utc,event:'device',status:value,
      path:'/api/v1/device/'+['sync/start','sync/finish','health'][event]};
    return {utc,event,peerTime:value,values,mode};
  });
  return verify(host,peer,[sample],phase);
}
if(input?.endsWith('/result.json')){
  const {data}=loadInputs(input);
  const result=verify(...data,phase);
  const packed=JSON.stringify(summarize(data)).replaceAll('],[','],\n[')+'\n';
  assert.deepEqual(replay(JSON.parse(packed)),result);
  if(out&&phase!=='baseline')writeFileSync(out,packed,{flag:'wx'});
  console.log(JSON.stringify(result));
}else{
  const file=input||new URL(phase+'.json',import.meta.url);
  console.log(JSON.stringify(replay(JSON.parse(readFileSync(file,'utf8')))));
}
