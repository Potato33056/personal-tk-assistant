import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {appendFile} from 'node:fs/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import path from 'node:path';
import {PGlite} from '../../operations-service/node_modules/@electric-sql/pglite/dist/index.js';
import {createOperationsService} from '../../operations-service/server.mjs';
import {allowed} from './routes.mjs';
import {runSide} from './side.mjs';

export async function open(check,root){
  const db=new PGlite(),account={username:'r32-clock-test',password:randomUUID()};
  let service,closed=false,started=false,failed=false;
  const http=createServer((req,res)=>{
    if(!service||req.headers.host!==new URL(origin).host||!(req.url==='/api/health'||allowed(req.method,req.url))){
      res.writeHead(404);res.end();return;
    }
    service.emit('request',req,res);
  });
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const origin='http://127.0.0.1:'+http.address().port;
  const steps=new Set(),initial={},clocks={};
  let sequence=Promise.resolve();
  async function log(event,other={}){
    const entry={at:Date.now(),event,...other};
    const line=JSON.stringify(entry)+'\n';
    sequence=sequence.then(()=>appendFile(path.join(root,'measure.jsonl'),line,'utf8'));
    await sequence;
    if(!event.endsWith('_device'))console.log(event,entry.at);
  }
  const close=async()=>{
    if(closed)return;
    closed=true;
    const end=once(http,'close');http.close();http.closeIdleConnections();await end;
    service?.emit('close');await db.close();
  };
  try{
    service=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true});
    const forward=async(req,res)=>{
      if(closed||!allowed(req.method,req.url)){res.writeHead(404);res.end();return}
      req.headers.host=new URL(origin).host;
      res.once('finish',()=>void log('host_device',{path:req.url,status:res.statusCode}));
      service.emit('request',req,res);
    };
    async function snapshot(){
      const {rows}=await db.query('SELECT region,sync_sequence,started_at,finished_at,snapshot FROM operations_shops ORDER BY region');
      return Object.fromEntries(rows.map(r=>[r.region,{seq:Number(r.sync_sequence),start:Number(r.started_at),end:Number(r.finished_at),
        score:r.snapshot?.score?.value,stamps:['violations','reviews','stats','score'].map(k=>r.snapshot?.[k]?.observedAt)}]));
    }
    const observe=async(role,stage,ms,values=[])=>{
      if(stage==='status')return {steps:[...steps],failed};
      const key=role+'_'+stage;
      if(stage==='failed'){
        failed=true;await log(key,{ms,values});return {};
      }
      assert.ok(!closed&&!steps.has(key)&&Number.isSafeInteger(ms));
      const order=check?['ready','four','preview','preview_done']:['ready','four','six','early','alarms','reopened','verified','finished'];
      const i=order.indexOf(stage);
      assert.ok(i>=0&&(!i||steps.has(role+'_'+order[i-1])));
      const state=await snapshot();
      const pair=role==='host'?['US','TH']:['PH','MY'];
      const names=['MY','PH','TH','US'];
      const scores=[206,207,205,204];
      const rows=pair.map(n=>state[n]);
      const verify=(r,n,j)=>{
        assert.ok(r.seq===j&&r.start>0&&r.end>=r.start);
        assert.equal(r.score,scores[names.indexOf(n)]);
        assert.deepEqual(r.stamps,Array(4).fill(r.end));
        if(j===2)assert.ok(r.start>=initial[n].start+54000000);
        else if(initial[n])assert.deepEqual(r,initial[n]);
      };
      if(stage==='ready'){
        assert.equal(values.length,10);
        pair.forEach((n,k)=>{
          verify(state[n],n,1);
          const [sent,next,alarm,checked,period]=values.slice(k*5,k*5+5);
          assert.ok(sent>0&&checked>0&&next>ms&&alarm>=next&&period===900);
          initial[n]=state[n];clocks[n]={sent,next,alarm,checked};
        });
      }else if(stage==='four'||stage==='preview'||stage==='preview_done'){
        assert.deepEqual(Object.keys(state),names);
        names.forEach(n=>verify(state[n],n,1));
        if(stage==='four')assert.deepEqual(values,names.map(n=>state[n].end));
      }else if(stage==='six'||stage==='early'){
        pair.forEach(n=>verify(state[n],n,1));
        assert.ok(pair.every(n=>clocks[n].next>ms));
        if(stage==='six')assert.ok(pair.every((n,k)=>values[k]>=clocks[n].checked+21600000&&values[k]<=ms));
        else assert.deepEqual(values,[Math.min(...pair.map(n=>clocks[n].next))]);
      }else if(stage==='alarms'||stage==='reopened'){
        const reopen=stage==='reopened';
        pair.forEach((n,k)=>verify(state[n],n,k===1&&!reopen?1:2));
        assert.deepEqual(values.slice(-2),rows.map(r=>r.end));
        if(!reopen)assert.ok(pair.every((n,k)=>values[k]>=clocks[n].next));
      }else{
        names.forEach(n=>verify(state[n],n,2));
        assert.deepEqual(values,names.map(n=>state[n].end));
        if(stage==='finished')assert.ok(steps.has('host_verified'));
      }
      await log(key,{ms,values,rows});steps.add(key);
      return {};
    };
    function begin(){
      assert.ok(!started);started=true;
      void runSide({role:'host',account,forward,check,aborted:()=>closed||failed,
        stage:(name,values)=>observe('host',name,Date.now(),values)}).catch(async e=>{
          failed=true;
          await log('host_error',{kind:e.name,line:(e.stack||'').match(/(?:service|side|fixture)\.mjs:(\d+)/)?.[1]||''});
          if(check)console.error(e.name,e.stack?.split('\n').filter(s=>s.includes('.mjs:')).slice(0,3));
        });
    }
    return {origin,...account,begin,observe,close};
  }catch(e){await close();throw e}
}
