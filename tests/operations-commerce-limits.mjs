// Synthetic HTTP responses are injected in the disposable seller transport.
// Verify database receipts, browser storage and actual path counts together.
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {catalog,sites} from './operations-commerce-seller.mjs';

const minute=60_000;
const hour=60*minute;
const statement='/api/v1/pay/statement/order/list';
const payments='/api/v1/pay/payout/seller/payment/list';
const flow='/api/v1/seller/governance_margin/flow/list';
const refunds='/api/v1/finance/acquiring/security_deposit_refund/order/list';
const score='/api/v1/account/ahr/score';
const tickets='/api/v1/seller/growth_center/shop/violation/records/list';

async function competingRead(site,{account,actions,checkpoint,clocks,openSeller,post,report,saved,until}) {
  const {credential}=await post('login',account);
  const calls=report.calls.length;
  const start=Date.now();
  const {name,region,origin,sellerId,bindingKey}=site;
  const shop={name,region,origin,sellerId,bindingKey};
  let updated;
  site.onLimit=async ()=>{
    const first=await saved(site);
    assert.deepEqual(first.written,['count','identity','sps','growth','deposit']);
    const observedAt=Date.now();
    const {sequence,financeVersion}=await post('summary/start',{shop,observedAt,financeVersion:1},credential);
    assert.equal(financeVersion,1);
    assert.notEqual(String(sequence),first.seq);
    const save=async (group,value)=>{
      const receipt=await post('summary/finish',{key:operationsShopKey(shop),sequence,observedAt,group,value},credential);
      assert.equal(receipt.saved,true);
    };
    await save('count',{count:23});
    await save('funds',{funds:{payouts_since:observedAt-70*24*hour,payouts:[
      {payment_id:'second-device',currency:'THB',amount:'17.7500',paid_at:observedAt-1000}
    ]}});
    updated=await saved(site);
  };
  const page=await openSeller(site);
  await until(async ()=>{
    const timing=await clocks(site);
    return updated && timing.metrics?.funds?.retryAt && timing.product;
  },'second device and first device retry');
  delete site.onLimit;
  const row=await saved(site);
  const timing=await clocks(site);
  assert.equal(actions(calls,'summary/start').length,2);
  assert.equal(actions(calls,'summary/finish').length,8);
  assert.equal(actions(calls,'products/complete').length,1);
  assert.deepEqual(row.summary,updated.summary);
  assert.equal(row.summary.count.value.count,23);
  assert.equal(row.summary.funds.value.funds.payouts[0].payment_id,'second-device');
  assert.equal(row.summary.funds.failedAt,undefined);
  assert.deepEqual(row.written,['count','funds']);
  await page.close();
  await post('logout',{},credential);
  await checkpoint('The second device kept its count and funds. The first received HTTP 429 and kept the retry deadline locally.');
  return {row,timing,start};
}

async function refreshingRead(site,{actions,checkpoint,clocks,openSeller,report,saved,until}) {
  const calls=report.calls.length;
  const start=Date.now();
  let replacement;
  site.onLimit=async ()=>{
    delete site.onLimit;
    const first=await saved(site);
    assert.deepEqual(first.written,['count','identity','sps','growth','deposit']);
    await until(async ()=>(await clocks(site)).product,'catalog before refresh');
    replacement=await openSeller(site);
    // The merchant page also reads the product endpoint before the extension
    // binds. Wait for the extension to render its final page, not a path count.
    await replacement.frameLocator('iframe[src*="app.html"]')
      .getByText(catalog(site).at(-1).product_name,{exact:true}).first().waitFor();
    assert.equal(actions(calls,'summary/start').length,1);
    assert.equal(actions(calls,'summary/finish').length,5);
  };
  const page=await openSeller(site);
  await until(async ()=>{
    const timing=await clocks(site);
    return timing.metrics?.funds?.retryAt && actions(calls,'summary/finish').length>=6;
  },'retry time and replacement count');
  assert.equal(actions(calls,'summary/start').length,2);
  assert.equal(actions(calls,'summary/finish').length,6);
  assert.equal(actions(calls,'products/complete').length,1);
  const row=await saved(site);
  const timing=await clocks(site);
  assert.deepEqual(row.written,['count']);
  assert.equal(row.summary.funds,undefined);
  await Promise.all([page.close(),replacement.close()]);
  await checkpoint('Another tab started a first page before the TH 429 returned. Only its count was written, retry preserved.');
  return {row,timing,start};
}

export async function checkCommerceLimits(options) {
  const {actions,checkpoint,groups,natural,race,refresh,read,report,saved,sleepTo}=options;
  const [th,us]=sites;
  const hits=(site,path)=>report.reads.filter(r=>r.region===site.region && r.path===path);
  const blocked=['funds','health','violations'];
  const paths=[statement,payments,score,tickets];
  function assertBlocked(){
    assert.deepEqual(paths.map(path=>hits(th,path).length),[1,0,0,0]);
    assert.equal(hits(th,statement)[0].status,429);
  }

  th.limitedPath=statement;
  const stopped=refresh ? await refreshingRead(th,options) : race ? await competingRead(th,options)
    : await read(th,groups.slice(0,groups.indexOf('funds')+1),'full');
  const {summary}=stopped.row;
  const {metrics}=stopped.timing;
  const due=metrics.funds.retryAt;
  assert.equal(metrics.funds.fails,1);
  assert.equal(metrics.funds.successAt,undefined);
  if(!race && !refresh){
    assert.equal(summary.funds.value,undefined);
    assert.ok(summary.funds.failedAt>=stopped.start);
  }
  assert.equal(summary.deposit.value.deposit_balance,th.balance+'00');
  assert.equal(summary.deposit.value.deposit_refunds.length,1);
  assert.ok(due>=hits(th,statement)[0].at+hour && due<=Date.now()+hour);
  for (const name of ['health','violations']) {
    assert.deepEqual(metrics[name],{retryAt:due});
    assert.equal(summary[name],undefined);
  }
  assertBlocked();
  report.limit={at:hits(th,statement)[0].at,due,blocked};
  await checkpoint('TH statement HTTP 429. Prior groups retained, no payout, health or violations read. All three due in 1 h.');
  delete th.limitedPath;
  const calls=report.calls.length;
  const again=await read(th,[]);
  assert.deepEqual(again.timing,stopped.timing);
  assertBlocked();

  // The original intentionally returns a usable deposit account on a flow
  // failure. Only the refund request is skipped, independently of statement data.
  us.limitedPath=flow;
  const unaffected=await read(us,groups,'full');
  delete us.limitedPath;
  const usSummary=unaffected.row.summary;
  assert.equal(hits(us,flow).length,1);
  assert.equal(hits(us,flow)[0].status,429);
  assert.equal(hits(us,refunds).length,0);
  const deposit=usSummary.deposit.value;
  assert.equal(deposit.deposit_balance,us.balance+'00');
  assert.equal(deposit.deposit_account.flows_error,'limited');
  assert.equal(deposit.deposit_account.refunds_error,'skipped');
  assert.equal(deposit.deposit_flows,undefined);
  assert.equal(deposit.deposit_refunds,undefined);
  assert.equal(usSummary.funds.value.funds.payouts[0].amount,us.payout+'00');
  assert.equal(usSummary.health.value.health_score,us.score);
  assert.deepEqual(usSummary.violations.value.review_cases,[]);
  for(const group of groups)assert.ok(unaffected.timing.metrics[group].successAt && !unaffected.timing.metrics[group].retryAt);
  assert.equal(actions(calls,'products/complete').length,1);
  assert.deepEqual(await saved(th),again.row);
  assertBlocked();
  await checkpoint('US flow HTTP 429. Kept the account and skipped refunds without invented empty lists. Its other metrics completed.');

  if(!natural)return;
  const baseline=report.calls.length;
  const initialPaths=report.reads.length;
  await sleepTo(due-minute);
  assert.equal(report.reads.length,initialPaths);
  const early=await read(th,[]);
  assert.ok(Date.now()<due);
  assert.deepEqual(early.timing,stopped.timing);
  assertBlocked();
  await checkpoint('One minute before the deadline, a TH visit still refreshed only count. No idle retry occurred.');

  await sleepTo(due+2000);
  const recovered=await read(th,blocked);
  assert.ok(recovered.start>=due);
  assert.deepEqual(paths.map(path=>hits(th,path).length),[3,1,1,1]);
  assert.ok(hits(th,statement)[1].at>=due);
  for(const group of blocked){
    const state=recovered.timing.metrics[group];
    assert.ok(state.successAt>=due && !state.retryAt && !state.fails);
    assert.equal(recovered.row.summary[group].failedAt,undefined);
  }
  for(const group of groups.filter(name=>!blocked.includes(name))){
    assert.deepEqual(recovered.timing.metrics[group],metrics[group]);
  }
  assert.equal(recovered.timing.product,stopped.timing.product);
  assert.equal(recovered.row.summary.funds.value.funds.payouts[0].amount,th.payout+'00');
  assert.equal(recovered.row.summary.health.value.health_score,th.score);
  assert.deepEqual(recovered.row.summary.violations.value.review_cases,[]);
  const repeated=await read(th,[]);
  assert.deepEqual(repeated.timing,recovered.timing);
  assert.equal(actions(baseline,'products/complete').length,0);
  assert.deepEqual(await saved(us),unaffected.row);
  assert.deepEqual(paths.map(path=>hits(th,path).length),[3,1,1,1]);
  report.limit.recoveredAt=hits(th,statement)[1].at;
  await checkpoint('At 1 h, TH recovered only funds, health and violations. US and both catalogs remained untouched.');
}
