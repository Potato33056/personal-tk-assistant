import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {createOperationsService} from '../../operations-service/server.mjs';
import {PGlite} from '../../operations-service/node_modules/@electric-sql/pglite/dist/index.js';
import {operationsShopKey} from '../../src/operations-model.js';
import {sites} from './seller.mjs';
import {allowed} from './routes.mjs';

export async function openMetrics(){
  const db=new PGlite();
  const [th,us]=sites;
  const username='r31-metrics-test',password=randomUUID(),account={username,password};
  let service;
  const server=createServer((req,res)=>{
    if(!service||req.headers.host!==new URL(origin).host||!(req.url==='/api/health'||
      req.url==='/api/v1/device/shops/bind'||allowed(req.method,req.url))){
      res.writeHead(404);res.end();return;
    }
    service.emit('request',req,res);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const close=async()=>{
    const shutdown=once(server,'close');
    server.close();
    server.closeIdleConnections();
    await shutdown;
    service?.emit('close');
    await db.close();
  };
  try{
    service=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:false});
    const post=async(route,input,credential)=>{
      const response=await fetch(origin+'/api/v1/device/'+route,{method:'POST',redirect:'error',
        headers:{'Content-Type':'application/json',Origin:origin,...(credential?{Authorization:'Bearer '+credential}:{})},
        body:JSON.stringify(input),signal:AbortSignal.timeout(20000)});
      assert.equal(response.status,200,route);
      return response.json();
    };
    const shop=({name,origin,region,sellerId,bindingKey})=>({name,origin,region,sellerId,bindingKey});
    const {credential}=await post('login',account);
    const submit=(path,input)=>post(path,input,credential);
    const snapshot=async site=>{
      const {rows:[row]}=await db.query("SELECT summary,summary_request->'groups' AS groups,summary_request->>'sequence' AS seq FROM operations_shops WHERE seller_id=$1",[site.sellerId]);
      assert.doesNotMatch(JSON.stringify(row),/PRIVATE|base_region|ubo_region|900719925474099680[12]/);
      return row;
    };
    for(const site of sites)await submit('shops/bind',{shop:shop(site)});
    async function primary(site,amount,group,value){
      const observedAt=Date.now();
      const key=operationsShopKey(site);
      const {sequence}=await submit('summary/start',{shop:shop(site),observedAt,financeVersion:1});
      assert.ok(sequence>0);
      const finish=(group,value)=>submit('summary/finish',{key,sequence,observedAt,group,value});
      assert.ok((await finish('count',{count:amount})).saved);
      assert.ok((await finish(group,value)).saved);
      assert.ok((await finish(group,value)).saved);
      assert.equal((await finish('count',{count:amount+10})).saved,false);
      return await snapshot(site);
    }
    const original=await primary(us,13,'sps',{sps_score:4.1});
    const old=original.summary.sps;
    let race,firstUS,firstTH,failed=0,limit=false,success=false;
    const sharedStamp=(summary,groups)=>{
      const times=groups.map(k=>summary[k].failedAt||summary[k].observedAt);
      assert.ok(times.every(t=>Number.isSafeInteger(t)&&t<=Date.now()));
      assert.equal(new Set(times).size,1);
      return times[0];
    };
    const observe=async(step,ms,values)=>{
      const metrics={hostMinusPeer:Date.now()-ms};
      if(step==='failed'||step==='start')return metrics;
      if(step==='race'){
        assert.ok(!race);
        const before=await snapshot(th);
        assert.deepEqual(before.groups,['count','identity','sps','growth','deposit']);
        const at=Date.now();
        race=await primary(th,23,'funds',{funds:{payouts_since:at-70*24*3600_000,
          payouts:[{payment_id:'primary-sample',currency:'THB',amount:'17.7500',paid_at:at-1000}]}});
        assert.notEqual(race.seq,before.seq);
        assert.deepEqual(race.groups,['count','funds']);
        return {...metrics,observed:sharedStamp(before.summary,before.groups.slice(1)),primarySaved:race.summary.funds.observedAt};
      }
      const a=await snapshot(th),b=await snapshot(us);
      if(step==='th_late'){
        assert.deepEqual(a,race);
        assert.equal(a.summary.count.value.count,23);
        assert.equal(a.summary.funds.value.funds.payouts[0].amount,'17.7500');
        assert.equal(a.summary.funds.failedAt,undefined);
        assert.equal(a.summary.health,undefined);
        return {...metrics,count:23,lateDidNotReplace:true};
      }
      if(step==='th_wait'){
        assert.deepEqual(a.groups,['count']);
        assert.equal(a.summary.count.value.count,5);
        assert.deepEqual(a.summary.funds,race.summary.funds);
        firstTH=a.summary;
      }else if(step==='th_recovered'){
        assert.deepEqual(a.groups,['count','funds','health','violations']);
        const stamp=sharedStamp(a.summary,a.groups.slice(1));
        for(const g of ['identity','sps','growth','deposit'])assert.deepEqual(firstTH[g],a.summary[g]);
        assert.equal(a.summary.funds.value.funds.payouts[0].amount,th.payout+'00');
        assert.equal(a.summary.health.value.health_score,th.score);
        assert.equal(a.summary.violations.value.review_cases.length,0);
        assert.ok(stamp>race.summary.funds.observedAt);
        limit=true;
        return {...metrics,observed:stamp};
      }else if(step==='us_failed'){
        if(!failed){
          assert.deepEqual(b.groups,['count','identity','sps','growth','deposit','funds','health','violations']);
          firstUS=b.summary;
        }else assert.deepEqual(b.groups,['count','sps']);
        const stamp=sharedStamp(b.summary,b.groups.slice(1));
        assert.deepEqual(b.summary.sps.value,old.value);
        assert.equal(b.summary.sps.observedAt,old.observedAt);
        assert.equal(b.summary.sps.failedAt,stamp);
        failed++;
        assert.equal(values[0],failed);
        return {...metrics,attempt:failed,observed:stamp,retained:old.observedAt};
      }else if(step==='us_wait'){
        assert.deepEqual(b.groups,['count']);
        assert.deepEqual(b.summary.sps.value,old.value);
        assert.equal(b.summary.sps.observedAt,old.observedAt);
      }else if(step==='us_recovered'){
        assert.equal(failed,4);
        assert.deepEqual(b.groups,['count','sps']);
        assert.equal(b.summary.sps.value.sps_score,us.sps);
        assert.equal(b.summary.sps.failedAt,undefined);
        for(const g of ['identity','growth','deposit','funds','health','violations'])assert.deepEqual(firstUS[g],b.summary[g]);
        success=true;
        return {...metrics,observed:b.summary.sps.observedAt};
      }else if(step==='done'){
        assert.ok(success&&limit);
        assert.equal(a.summary.funds.value.funds.payouts[0].amount,th.payout+'00');
      }else if(step==='preview_done'||step==='first'){
        assert.ok(race&&firstTH&&firstUS&&failed===1);
      }else throw Error('Unknown validation step');
      return metrics;
    };
    return {origin,...account,observe,close};
  }catch(err){await close();throw err;}
}
