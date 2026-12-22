// Simulated responses only. An older snapshot comes from a second authenticated
// test session. The extension then supplies today's partial results normally.
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {when} from '../operations-service/web-table.js';
import {sites} from './operations-commerce-seller.mjs';
import {openCommerceWebsite} from './operations-commerce-website.mjs';

const day=86400000;
async function priorRead(site,account,post) {
  const {credential}=await post('login',account);
  const observedAt=Date.now()-day;
  const {name,region,origin,sellerId,bindingKey}=site;
  const shop={name,region,origin,sellerId,bindingKey};
  const {sequence,financeVersion}=await post('summary/start',{shop,observedAt,financeVersion:1},credential);
  assert.equal(financeVersion,1);
  const save=async (group,value)=>{
    const result=await post('summary/finish',{key:operationsShopKey(shop),group,sequence,observedAt,value},credential);
    assert.equal(result.saved,true);
  };
  await save('count',{count:4});
  await save('deposit',{deposit_balance:'900.0000',deposit_currency:'USD',
    deposit_account:{opened:true,sale_type:2,currency:'USD',enough:true},
    deposit_flows:[{flow_id:'flow-prior',flow_type:4,status:'成功',currency:'USD',quote_amount:'-35.0000',create_time:observedAt-1000}],
    deposit_refunds:[{refund_id:'refund-prior',currency:'USD',amount:'17.0000',create_time:observedAt-2000}]});
  await save('funds',{funds:{payouts_since:observedAt-70*day,payouts:[
    {payment_id:'payment-prior',amount:'17.7500',currency:'CNY',paid_at:observedAt-1000}
  ]}});
  await post('logout',{},credential);
  return observedAt;
}

export async function checkCommercePartial({account,checkpoint,context,directory,groups,origin,post,read,report,saved}) {
  const [th,us]=sites;
  const old=await priorRead(us,account,post);
  th.errors={'/api/v1/seller/governance_margin/account/get':500,'/api/v1/pay/statement/order/list':500};
  us.errors={'/api/v1/seller/governance_margin/flow/list':429,'/api/v1/pay/payout/seller/payment/list':500};
  const first=(await read(th,groups,'full')).row.summary;
  const next=(await read(us,groups,'full')).row.summary;
  assert.ok(first.deposit.failedAt&&!first.deposit.value);
  assert.equal(first.funds.value.funds.statement_error,'failed');
  assert.equal(first.funds.value.funds.statement_issue,'settled_request');
  assert.ok(!report.calls.some(call=>call.path==='device/auto/start'));
  assert.equal(first.funds.value.funds.statement,undefined);
  assert.equal(first.funds.value.funds.payouts[0].amount,th.payout+'00');
  assert.deepEqual(next.deposit.fieldObservedAt,{deposit_flows:old,deposit_refunds:old});
  assert.equal(next.deposit.value.deposit_balance,us.balance+'00');
  assert.equal(next.deposit.value.deposit_account.refunds_error,'skipped');
  assert.deepEqual(next.funds.fieldObservedAt,{payouts:old});
  assert.equal(next.funds.value.funds.payouts_error,'failed');
  assert.equal(next.funds.value.funds.payouts[0].payment_id,'payment-prior');
  assert.equal(report.reads.filter(r=>r.path.includes('deposit_refund')).length,0);
  await checkpoint('TH has a first deposit failure and a payment without a statement. US has a fresh balance and statement with three older detail groups.');

  const before=await Promise.all(sites.map(saved)),reads=report.reads.length;
  const {page,el,shot,open,count}=await openCommerceWebsite({context,origin,account,directory});
  const selector='.money-stores > table > tbody > tr:not(.money-inline)';
  const row=site=>el(selector).filter({hasText:site.name});
  const trigger=site=>row(site).locator('[data-money-detail]');
  const dialog=el('dialog[open]');
  assert.match(await el('.money-home').innerText(),/1 家保证金读取失败/);
  await open('/deposits');
  await count(selector,2);
  assert.equal(await el('.money-stats strong').last().innerText(),'—');
  assert.match(await row(th).innerText(),/读取失败/);
  assert.doesNotMatch(await row(th).innerText(),/沿用|未同步/);
  await trigger(th).click();
  await dialog.getByText('本次读取失败，暂无可查看的记录。').waitFor();
  await page.keyboard.press('Escape');
  const retained=await row(us).innerText();
  for(const value of [us.balance,'待核对','流水沿用上次','退款沿用上次'])assert.ok(retained.includes(value),retained);
  assert.doesNotMatch(retained,/900\.00|标记已提取/);
  await shot('partial-deposits');
  await trigger(us).click();
  await dialog.getByText('refund-prior',{exact:true}).waitFor();
  const detail=await dialog.innerText();
  assert.match(detail,/flow-prior/);
  assert.equal(detail.split('同步于 '+when(old)).length-1,2);
  assert.equal(detail.split('沿用上次记录').length-1,2);
  assert.doesNotMatch(detail,/rf-1|900\.00|模拟泰国店/);
  await shot('partial-deposit-history');
  await page.keyboard.press('Escape');
  await open('/funds');
  await count(selector,2);
  const received=await row(th).innerText();
  assert.ok(received.includes(th.payout+' 人民币'),received);
  assert.match(received,/已结算金额读取失败/);
  assert.doesNotMatch(received,/摘要未读全/);
  assert.doesNotMatch(received,/未同步|沿用|45\.00/);
  assert.equal(await row(th).locator('time').getAttribute('title'),when(first.funds.observedAt));
  const clocks=await row(us).locator('time').evaluateAll(nodes=>nodes.map(n=>n.title));
  assert.deepEqual(clocks,[when(next.funds.observedAt),when(old)]);
  assert.match(await row(us).innerText(),/45\.00 美金/);
  assert.match(await row(us).innerText(),/回款沿用上次/);
  await trigger(us).click();
  const inline=el('.money-inline');
  await inline.getByText('payment-prior',{exact:true}).waitFor();
  const payments=await inline.innerText();
  assert.ok(payments.includes('同步于 '+when(old)));
  assert.match(payments,/沿用上次记录/);
  assert.doesNotMatch(payments,/400\.34|900\.71/);
  await shot('partial-funds');
  const calls=report.calls.length;
  await el('#appearance select[name=theme]').selectOption('dark');
  await el('#appearance select[name=density]').selectOption('compact');
  const outer=el('.money-stores');
  const inside=inline.locator('.operations-scroll');
  for(const width of [320,390]){
    await page.setViewportSize({width,height:760});
    await inline.getByText('payment-prior',{exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const end of [true,false]){
      await outer.evaluate((n,end)=>{n.scrollLeft=end?n.scrollWidth:0;},end);
      const box=await outer.boundingBox();
      const visible=await inline.locator('.money-detail-title .ops-warning').boundingBox();
      assert.ok(visible.x>=box.x-1 && visible.x+visible.width<=box.x+box.width+1);
      const position=await outer.evaluate(n=>n.scrollLeft);
      assert.equal(position>0,end);
      await inside.evaluate((n,end)=>{n.scrollLeft=end?n.scrollWidth:0;},end);
      assert.equal(await inside.evaluate(n=>n.scrollLeft>0),end);
      assert.equal(await outer.evaluate(n=>n.scrollLeft),position);
    }
  }
  assert.equal(report.calls.length,calls);
  await shot('partial-funds-dark-390');
  await trigger(us).click();
  await trigger(th).click();
  await inline.getByText('9007199254740993333',{exact:true}).waitFor();
  assert.doesNotMatch(await inline.innerText(),/沿用|payment-prior/);
  assert.equal(report.reads.length,reads);
  assert.deepEqual(await Promise.all(sites.map(saved)),before);
  await page.close();
  await checkpoint('Website shows only the retained times and amounts in their own rows. No merchant reads or writes during drilldown or appearance changes.');
}
