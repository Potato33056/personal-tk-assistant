// Synthetic HTTP responses are injected in the disposable seller transport.
// Verify database receipts, browser storage and actual path counts together.
import assert from 'node:assert/strict';
import {sites} from './operations-commerce-seller.mjs';

const minute=60_000;
const hour=60*minute;
const statement='/api/v1/pay/statement/order/list';
const payments='/api/v1/pay/payout/seller/payment/list';
const flow='/api/v1/seller/governance_margin/flow/list';
const refunds='/api/v1/finance/acquiring/security_deposit_refund/order/list';
const score='/api/v1/account/ahr/score';
const tickets='/api/v1/seller/growth_center/shop/violation/records/list';

export async function checkCommerceLimits({actions,checkpoint,groups,natural,read,report,saved,sleepTo}) {
  const [th,us]=sites;
  const hits=(site,path)=>report.reads.filter(r=>r.region===site.region && r.path===path);
  const blocked=['funds','health','violations'];
  const paths=[statement,payments,score,tickets];
  function assertBlocked(){
    assert.deepEqual(paths.map(path=>hits(th,path).length),[1,0,0,0]);
    assert.equal(hits(th,statement)[0].status,429);
  }

  th.limitedPath=statement;
  const stopped=await read(th,groups.slice(0,groups.indexOf('funds')+1),'full');
  const {summary}=stopped.row;
  const {metrics}=stopped.timing;
  const due=metrics.funds.retryAt;
  assert.equal(metrics.funds.fails,1);
  assert.equal(metrics.funds.successAt,undefined);
  assert.equal(summary.funds.value,undefined);
  assert.ok(summary.funds.failedAt>=stopped.start);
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
