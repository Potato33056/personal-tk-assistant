import assert from 'node:assert/strict';
import path from 'node:path';
import {sites, catalog} from './operations-commerce-seller.mjs';

const units = {THB:'泰铢', USD:'美金'};

// Exercise the real website with only the two sites just read by the extension.
// No secondary mock of the account, catalog or finance APIs is installed.
export async function openCommerceWebsite({context, origin, account, directory}) {
  const page = await context.newPage();
  await page.setViewportSize({width:1600,height:1000});
  const el = selector => page.locator(selector);
  const shot = name => page.screenshot({path:path.join(directory,name+'.png'), animations:'disabled', fullPage:true});
  const ready = async () => {
    await el('#workspace:not([aria-busy]) .web-title').waitFor();
    await el('#session').waitFor();
    assert.equal(await el('[data-demo-guide]').count(), 0);
    assert.doesNotMatch(await el('#workspace').innerText(), /PRIVATE|900719925474099680[12]|演示数据/);
  };
  const open = async route => {
    const response = await page.goto(origin + '/tk' + route);
    assert.equal(response.status(), 200);
    await ready();
  };
  const count = async (selector, n) => {
    if (n) await el(selector).nth(n-1).waitFor();
    assert.equal(await el(selector).count(), n);
  };
  await page.goto(origin + '/tk');
  await el('#guest-login').click();
  await el('#login [name=username]').fill(account.username);
  await el('#login [name=password]').fill(account.password);
  await el('#login [type=submit]').click();
  await ready();
  return {page,el,shot,open,count};
}

export async function checkCommerceWebsite({context, origin, account, directory, checkpoint}) {
  const {page,el,shot,open,count}=await openCommerceWebsite({context,origin,account,directory});
  await count('.money-home tbody tr', 2);
  const scope = el('.web-list .ops-heading').filter({hasText:'家已绑定'});
  assert.match(await scope.innerText(), /2 家有健康分 · 0 家已读违规或评价/);
  for (const site of sites) {
    const row = el('.money-home tbody tr').filter({hasText:units[site.currency]});
    assert.ok((await row.innerText()).includes(site.balance));
  }
  assert.match(await el('.overview-tasks .money-due').innerText(),/1 家店保证金要补缴/);
  await shot('commerce-home');
  await el('.overview-tasks .money-due').click();
  const moneyRows = '.money-stores > table > tbody > tr:not(.money-inline)';
  await count(moneyRows,1);
  assert.match(await el(moneyRows).innerText(), /模拟泰国店/);
  assert.match(await el(moneyRows).innerText(), /待补缴 44\.99 泰铢/);
  assert.match(await el(moneyRows).innerText(), /应缴 250\.00/);
  await el('.money-list [data-ops-reset]').click();
  await count(moneyRows,2);
  const valuation=el('.money-stats [data-money-tip]');
  assert.equal(await valuation.first().locator('strong').innerText(),'—');
  assert.match(await valuation.first().innerText(),/泰铢、美金 没有汇率，未计入人民币合计/);
  for (const site of sites) {
    const row = el(moneyRows).filter({hasText:site.name});
    assert.ok((await row.innerText()).includes(site.balance+' '+units[site.currency]));
    assert.equal(await row.locator('td').nth(4).innerText(),'9.35');
    const trigger = row.locator('[data-money-detail]');
    await trigger.click();
    const dialog = el('dialog[open]');
    for (const id of ['fl-5','fl-2','rf-1']) await dialog.getByText(id,{exact:true}).waitFor();
    const refund=dialog.locator('tr').filter({hasText:'rf-1'});
    assert.equal(await refund.locator('td').nth(2).innerText(),'2.00 '+units[site.currency]);
    assert.doesNotMatch(await dialog.innerText(),/PRIVATE/);
    assert.ok((await dialog.innerText()).includes(site.name));
    assert.ok(!(await dialog.innerText()).includes(sites.find(s => s !== site).name));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await trigger.evaluate(button => document.activeElement === button),true);
  }
  await shot('commerce-deposits');
  await open('/funds');
  await count(moneyRows,2);
  const tip=el('.web-money-tip');
  assert.equal(await el('.money-summary tbody tr').filter({hasText:'没有汇率'}).count(),2);
  await valuation.first().hover();
  await tip.waitFor();
  assert.match(await tip.innerText(),/缺少估算汇率/);
  assert.match(await tip.innerText(),/泰铢、美金 没有汇率，未计入人民币合计/);
  assert.doesNotMatch(await tip.innerText(),/演示汇率|≈/);
  await page.keyboard.press('Escape');
  await tip.waitFor({state:'hidden'});
  for(const month of [1,2]) {
    await valuation.nth(month).hover();
    await tip.waitFor();
    assert.match(await tip.innerText(),/按北京时间自然月统计/);
    assert.doesNotMatch(await tip.innerText(),/泰铢|美金|没有汇率，未计入/);
    await page.keyboard.press('Escape');
    await tip.waitFor({state:'hidden'});
  }
  for (const site of sites) {
    const row = el(moneyRows).filter({hasText:site.name});
    const text = await row.innerText();
    assert.ok(text.includes('45.00 '+units[site.currency]), text);
    assert.ok(text.includes(site.payout+' 人民币'), text);
    assert.ok(!text.includes('≈'), 'No estimate without an exchange rate');
    await row.locator('[data-money-tip]').click();
    await tip.waitFor();
    const statement=await tip.innerText();
    for (const value of ['已结算 100.00','调整 −5.00','减去已付款 70.00','未结算 20.00']) {
      assert.ok(statement.includes(value+' '+units[site.currency]),statement);
    }
    assert.doesNotMatch(statement,/演示汇率|≈/);
    await page.keyboard.press('Escape');
    await tip.waitFor({state:'hidden'});
    const trigger = row.locator('[data-money-detail]');
    await trigger.click();
    const detail = el('.money-inline');
    await detail.getByText('9007199254740993333',{exact:true}).waitFor();
    assert.ok((await detail.innerText()).includes(site.payout));
    assert.ok(!(await detail.innerText()).includes(sites.find(s => s !== site).payout));
    if (site === sites[0]) await shot('commerce-funds');
    await trigger.click();
    await detail.waitFor({state:'detached'});
  }
  await open('/shops');
  assert.match(await el('.web-store-coverage').innerText(), /2 家已绑定 · 2 家有健康分 · 0 家已读违规或评价/);
  assert.equal(await el('.web-records th:visible').count(), 8);
  assert.deepEqual(await el('.web-short-status:visible').allInnerTexts(), ['待同步','待同步']);
  await el('[data-store-details]').check();
  assert.equal(await el('[data-state="waiting"]:visible').count(), 2);
  await el('[data-store-details]').uncheck();
  for (const site of sites) {
    const row = el('tbody tr').filter({hasText:site.name});
    const text = await row.innerText();
    const quota=site.region==='US'?0:30;
    for (const value of [site.region+'-SHOP',String(site.sps),String(site.score),site.balance,'每日限单 '+quota]) {
      assert.ok(text.includes(value),text+' / '+value);
    }
    assert.equal(await row.locator('[data-shop-tip]').getAttribute('data-shop-tip'),'成长额度 · 每日上限 '+quota+' 单');
  }
  await checkpoint('Signed-in dashboard, deposit shortage, four ledger and two refund rows, four transit components per site without demo rates, CNY payouts, SPS, order limits and scores agree with snapshots.');
  await open('/products');
  const table = '.catalog-table tbody tr';
  await el('.catalog-title').getByText('全部商品',{exact:true}).click();
  await count(table,10);
  for (const site of sites) {
    const expected = catalog(site);
    const rows = el(table).filter({hasText:site.name});
    assert.equal(await rows.count(),expected.length);
    for (const item of expected) {
      const row = rows.filter({hasText:item.product_id});
      assert.ok((await row.innerText()).includes(item.product_name));
    }
  }
  await shot('commerce-catalog');
  await page.setViewportSize({width:610,height:620});
  const list = el('.catalog-table');
  const sort = el('[data-sort=created]');
  const position = () => list.evaluate(node => [node.scrollLeft, node.scrollTop]);
  const activeSort = () => sort.evaluate(node => node === document.activeElement);
  const previous = page.url();
  await list.evaluate(node => {
    node.scrollIntoView({block:'center'});
    node.scrollTo(node.scrollWidth, 177);
  });
  const offset = await position();
  const windowTop = await page.evaluate(() => window.scrollY);
  assert.ok(offset[0] > 0 && offset[1] > 0);
  // A native pointer click on a pinned heading must not scroll the list.
  const box = await sort.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForURL(url => url.href !== previous);
  await count(table, 10);
  assert.notEqual(page.url(), previous);
  assert.ok(await activeSort());
  assert.deepEqual(await position(), [offset[0],0]);
  assert.equal(await page.evaluate(() => window.scrollY), windowTop);
  await page.goBack();
  await page.waitForURL(previous);
  await count(table, 10);
  assert.deepEqual(await page.evaluate(() => history.state.tables.at(-1)), offset, 'saved catalog position');
  assert.deepEqual(await position(), offset);
  assert.ok(await activeSort());
  assert.equal(await page.evaluate(() => window.scrollY), windowTop);
  const query = el('[data-catalog-query] [name=keyword]');
  await query.fill('还未提交的搜索词');
  const picker = el('[data-catalog-query] [data-shop-trigger]');
  const chooser = el('[data-catalog-query] [data-picker-search]');
  await picker.click();
  await chooser.fill(sites[0].name);
  await chooser.press('Escape');
  await list.evaluate((node, [left, top]) => node.scrollTo(left, top), offset);
  await Promise.all([
    page.waitForResponse(origin + '/api/v1/products'),
    el('#session [data-action=refresh]').click()
  ]);
  await count(table, 10);
  assert.equal(await query.inputValue(), '还未提交的搜索词');
  assert.deepEqual(await position(), offset);
  await picker.click();
  assert.equal(await chooser.inputValue(), sites[0].name);
  await el('.web-picker [role=status]').filter({hasText:'匹配 1 家'}).waitFor();
  await chooser.press('Escape');
  await checkpoint('Signed-in asynchronous catalog restores both axes and sort focus on Back. Refresh keeps an unsubmitted search separate from the applied filter.');
  await page.setViewportSize({width:1600,height:1000});
  await open('/keywords');
  const term = catalog(sites[0])[0].product_name;
  await el('[data-product=import]').click();
  const form = el('dialog[open] .word-form');
  await form.locator('input[type=file]').setInputFiles({name:'词库.csv',mimeType:'text/csv',
    buffer:Buffer.from(term+',模拟本人词\n'+term+',重复原因\n')});
  await form.locator('button[type=submit]').click();
  await form.getByRole('region',{name:'导入结果'}).filter({hasText:'成功 1 条'}).waitFor();
  await form.getByRole('button',{name:'关闭',exact:true}).click();
  await form.waitFor({state:'detached'});
  await count(table,1);
  assert.match(await el(table).innerText(), /模拟本人词/);
  assert.doesNotMatch(await el(table).innerText(), /重复原因/);
  await open('/products');
  await count(table,1);
  const hit = await el(table).innerText();
  assert.ok(hit.includes(term) && hit.includes(sites[0].name) && !hit.includes(sites[1].name),hit);
  await shot('commerce-match');
  await open('/keywords');
  await el('[data-product=remove]').click();
  await form.locator('button[type=submit]').click();
  await form.waitFor({state:'detached'});
  await open('/products');
  await el('.catalog-title').waitFor();
  await count(table,0);
  await el('.catalog-title').getByText('全部商品',{exact:true}).click();
  await count(table,10);
  await el('#session [data-action=logout]').click();
  await el('#login').waitFor();
  assert.equal(await el('#workspace').innerHTML(),'');
  await page.close();
  await checkpoint('10 items, 5 repeated product IDs. Importing a duplicate personal keyword matches exactly one TH item. Removing it retains the full list.');
}
