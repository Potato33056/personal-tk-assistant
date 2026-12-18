// Keep only counts and timings. No request contents, identifiers or connection details.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {check} from './verify.mjs';
import {allowed} from './routes.mjs';

const fields=['peerTime','hostMinusPeer','observed','primarySaved','count','attempt','retained'];
const kinds=new Set(['listening','connected','start','race','th_late','th_wait','us_failed','us_wait','first',
  'th_recovered','us_recovered','done','preview_done','device']);
function integer(n){
  assert.ok(Number.isSafeInteger(n)&&Math.abs(n)<4e12);
  return n;
}
export function select(e){
  assert.ok(kinds.has(e.event));
  const ms=integer(Date.parse(e.utc));
  if(e.event==='device'){
    assert.ok(allowed('GET',e.path)||allowed('POST',e.path));
    assert.equal(e.status,200);
    return [ms,e.path.slice('/api/v1/device/'.length)];
  }
  const values={};
  if(['listening','connected'].includes(e.event)){
    assert.ok(['loopback','second-computer'].includes(e.mode));
    values.mode=e.mode;
  }
  if(e.event==='th_late'){
    assert.equal(e.lateDidNotReplace,true);
    values.lateDidNotReplace=true;
  }
  for(const k of fields)if(Object.hasOwn(e,k))values[k]=integer(e[k]);
  if(Array.isArray(e.values)){
    assert.ok(e.values.length<=4);
    values.values=e.values.map(integer);
  }
  return [ms,e.event,values];
}
export function restore(rows){
  return rows.map(([ms,key,detail])=>{
    const utc=new Date(ms).toISOString();
    return detail?{utc,event:key,...detail}:{utc,event:'device',status:200,path:'/api/v1/device/'+key};
  });
}
export function decode(){
  const data=JSON.parse(readFileSync(new URL('timing.json',import.meta.url),'utf8'));
  return {pair:restore(data.pair),rehearsal:restore(data.rehearsal)};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const write=process.argv[2]==='--save';
  if(write||process.argv[2]==='--partial'){
    const notes={};
    for(const group of ['rehearsal','pair']){
      const events=readFileSync(new URL(group+'/observations.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
      const mode=group==='rehearsal'?'--rehearsal':write?'pair':'--partial';
      const summary=check(events,mode);
      notes[group]=events.map(select);
      assert.deepEqual(check(restore(notes[group]),mode),summary);
      console.log(group,summary.last,summary.deviceCalls);
    }
    if(write)writeFileSync(new URL('timing.json',import.meta.url),JSON.stringify(notes).replaceAll('],[','],\n[')+'\n',{flag:'wx'});
  }else{
    const {pair,rehearsal}=decode();
    assert.equal(check(rehearsal,'--rehearsal').done,false);
    console.log(JSON.stringify(check(pair),null,2));
  }
}
