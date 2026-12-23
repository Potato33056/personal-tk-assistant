import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {HEALTH_BATCH_SIZE,healthSyncBatches,operationsShopKey} from '../src/operations-model.js';
import {depositRow,financeSyncInfo} from '../operations-service/web-money.js';
import {summaryTimes} from '../operations-service/web-details.js';

const requireService=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const lib of ['pg','@electric-sql/pglite'])requireService.resolve(lib);}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;skip='Requires operations-service dependencies';}

const shop={bindingKey:'789TH',sellerId:'9007199254740993234',region:'TH',origin:'https://seller-th.tiktok.com',sellerType:1};
const key=operationsShopKey(shop),start=Date.UTC(2026,11,15),minute=60000;
async function setup(t){
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{fixtureMode:false});
  const device=await f.device(),web=await f.website();
  const send=async(route,input,status)=>(await f.request('device/'+route,device,input,status)).data;
  const current=async()=>(await f.request('overview',web)).data.shops[0];
  const release=({autoId})=>send('auto/finish',{key,autoId});
  await send('shops/bind',{shop});
  return {...f,send,current,release};
}

test('missing deposit owner retries only due parts, retains money and clears on success or local correction',{skip},async t=>{
  const {current,send,advance,release,restart}=await setup(t);
  let observedAt=start;
  const begin=(overrides={})=>send('auto/start',{shop,metricVersion:1,financeVersion:1,depositSubjectVersion:1,...overrides});
  const save=(lease,group,data,status)=>send('summary/finish',{key,autoId:lease.autoId,sequence:lease.metricSequence,
    group,observedAt,...data},status);
  const missing={failed:true,depositIssue:'subject'};
  const deposit={deposit_currency:'THB',deposit_balance:'1.0000',deposit_account:{opened:true},deposit_flows:[],deposit_refunds:[]};
  const prior=await begin({depositSubjectVersion:undefined});
  assert.equal(prior.depositSubjectVersion,undefined);
  assert.equal((await save(prior,'deposit',missing)).saved,false);
  assert.equal((await save(prior,'deposit',{value:deposit})).saved,true);
  await release(prior);
  const wait=ms=>{advance(ms);observedAt+=ms;};
  wait(15*60*minute);
  const lease=await begin();
  assert.equal(lease.depositSubjectVersion,1);
  await save(lease,'deposit',{...missing,retry:'denied'},400);
  await save(lease,'deposit',{...missing,value:deposit},400);
  await save(lease,'funds',missing,400);
  const expected={saved:true,partial:true,nextSyncAt:observedAt+5*minute};
  assert.deepEqual(await save(lease,'deposit',missing),expected);
  assert.deepEqual(await save(lease,'deposit',missing),expected);
  const statement={currency:'THB',settled_amount:'1.0000',adjustment_amount:'0.0000',paid_amount:'1.0000',unsettled_amount:'0.0000'};
  for(const [group,value] of Object.entries({identity:{shop_status:2},sps:{sps_score:null},growth:{order_limit:0},
    funds:{funds:{statement,payouts:[],payouts_since:start}}})){
    assert.equal((await save(lease,group,{value})).saved,true);
  }
  assert.equal((await release(lease)).nextSyncAt,expected.nextSyncAt);
  await restart();
  const row=await current();
  assert.equal(row.depositIssue,'subject');
  assert.equal(row.summary.deposit.observedAt,start);
  assert.equal(row.summary.deposit.failedAt,observedAt);
  assert.equal(row.summary.funds.observedAt,observedAt);
  assert.equal((await send('overview')).shops[0].depositIssue,undefined);
  assert.match(summaryTimes(row),/保证金账户主体未确认 · 沿用上次/);
  const item=depositRow(row,{},observedAt);
  assert.equal(item.needsTopUp,false);
  assert.deepEqual(financeSyncInfo(item).notices,['保证金账户主体未确认，沿用上次']);
  assert.equal((await begin()).skipped,'interval');
  wait(5*minute);
  const retry=await begin();
  assert.deepEqual(retry.metricDue,['deposit','deposit_flows','deposit_refunds']);
  assert.equal((await save(retry,'deposit',missing)).nextSyncAt,observedAt+15*minute);
  await release(retry);
  wait(15*minute);
  const recovered=await begin();
  assert.equal((await save(recovered,'deposit',{value:deposit})).saved,true);
  await release(recovered);
  assert.equal((await current()).depositIssue,undefined);
  assert.equal((await current()).summary.deposit.failedAt,undefined);
  const refresh=await begin({loginRefresh:true});
  assert.equal((await save(refresh,'deposit',missing)).partial,true);
  await release(refresh);
  await begin({shop:{...shop,sellerType:2}});
  const corrected=await current();
  assert.equal(corrected.depositIssue,undefined);
  assert.equal(corrected.summary.deposit,undefined);
  assert.match(summaryTimes(corrected),/本土店无需缴纳保证金/);
});

test('failed violations preserve their own prior observation while reviews, score and stats advance across batches',{skip},async t=>{
  const {send,advance,current,release}=await setup(t);
  await send('health',{enabled:true});
  const reserve=async()=>{
    const {autoId}=await send('auto/start',{shop});
    const {batchId,sequence}=await send('sync/start',{shop,autoId,batchSize:HEALTH_BATCH_SIZE});
    return {key,sequence,autoId,batchId};
  };
  const first=await reserve();
  const records=[{record_id:'retained'}];
  assert.equal((await send('sync/finish',{...first,snapshot:{violations:{complete:true,total:1,records}}})).saved,true);
  await release(first);
  advance(15*60*minute);
  const next=await reserve();
  const list=Array.from({length:HEALTH_BATCH_SIZE+1},(_,i)=>({review_id:String(i+1),star_level:1}));
  const chunks=healthSyncBatches({
    violations:{records:null,requestFailed:true,complete:false,error:'违规读取失败'},
    score:{value:198,complete:true},stats:{value:{total_rate:0.05},complete:true},
    reviews:{records:list,total:list.length,review_count:list.length,positive_review_count:0,neutral_review_count:0,complete:true}
  });
  assert.equal(chunks.length,2);
  for(const chunk of chunks)assert.equal((await send('sync/batch',{...next,...chunk})).saved,chunk.part===chunks.length);
  const {snapshot}=await current();
  assert.equal(snapshot.violations.observedAt,start);
  assert.equal(snapshot.violations.attempt,'failed');
  assert.deepEqual(snapshot.violations.records,records);
  for(const part of ['score','stats','reviews']){
    assert.equal(snapshot[part].attempt,'complete');
    assert.equal(snapshot[part].observedAt,start+15*60*minute);
  }
  assert.equal(snapshot.reviews.review_count,list.length);
  assert.equal(snapshot.stats.value.total_rate,0.05);
  assert.equal(snapshot.score.value,198);
});
