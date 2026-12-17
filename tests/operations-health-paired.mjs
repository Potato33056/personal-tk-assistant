import assert from 'node:assert/strict';
import {downloadHealthWorkbook} from './operations-health-workbook.mjs';

const regions = {US:'美国', TH:'泰国'};

async function checkWorkbook({seller, frame, mode}, expected) {
  const reviews = mode === 'reviews';
  const book = await downloadHealthWorkbook(seller, expected.length, frame);
  assert.deepEqual(book.names, ['店铺汇总', reviews ? '差评明细' : '违规明细']);
  assert.deepEqual(book.summary.map(row => row.slice(0, 5)), expected.map(shop => [
    shop.name, regions[shop.region], shop.snapshot.shop_status === 2 ? '正常' : '关店',
    String(shop.snapshot.score.value), String(shop.snapshot.violations.records.length)
  ]));
  assert.ok(book.summary.every(row => row[5] === '-' && row[7] === '33.3%' && row[8] === '1.0%'));
  const key = reviews ? 'reviews' : 'violations';
  assert.deepEqual(book.details.map(row => [row[0], row[1], row[3], row.at(-1)]),
    expected.flatMap(shop => shop.snapshot[key].records.map(record => [
      shop.name, regions[shop.region], reviews ? record.review_text : record.reason,
      reviews ? record.review_id : record.record_id
    ])));
}

export async function checkPairedLists(stations, saved) {
  // Use the peer's snapshot as well as the current seller. Both have the same
  // first violation ID and review ID, and different detail text.
  for (const station of stations) {
    const {seller, frame, mode} = station;
    const action = name => frame.locator('[data-health-action="' + name + '"]');
    const filter = name => frame.locator('[data-health-filter="' + name + '"]');
    const rows = frame.locator('.health-shop-row');
    const row = shop => rows.filter({hasText: shop.name});
    const details = frame.locator('.health-details');
    const other = saved.find(shop => new URL(shop.origin).hostname !== new URL(seller.url()).hostname);
    const current = saved.find(shop => shop.key !== other.key);
    await action('refresh-shared').click();
    await rows.nth(1).waitFor();
    await rows.first().getByText('当前店铺', {exact:false}).waitFor();
    assert.match(await rows.first().innerText(), new RegExp(current.name));
    if(mode==='reviews') {
      await frame.locator('.health-summary').getByText('33.3%',{exact:true}).waitFor();
      assert.equal(await rows.getByText('差评率 33.3%',{exact:true}).count(),2);
    }
    for (const shop of saved) {
      await row(shop).locator('button').click();
      assert.ok((await row(shop).innerText()).includes(regions[shop.region] + ' · 同步'));
      const stamp = shop.snapshot[mode].observedAt;
      const expected = await seller.evaluate(ms => {
        const d = new Date(ms);
        return new Date(ms - 60000 * d.getTimezoneOffset()).toISOString().slice(0, 16).replace('T', ' ');
      }, stamp);
      for (const location of [row(shop), details]) {
        const time = location.locator('time');
        assert.equal(await time.getAttribute('datetime'), new Date(stamp).toISOString());
        assert.equal(await time.getAttribute('title'), expected);
        assert.match(await time.innerText(), /^(刚刚|\d+分钟前)$/);
      }
    }
    if (mode === 'violations') {
      const distribution = frame.locator('.health-summary .health-distribution');
      const bars = distribution.locator('.health-score-bars progress');
      const checkDistribution = async total => {
        await distribution.getByText('健康分分布 · 共 ' + total + ' 店').waitFor();
        assert.deepEqual(await bars.evaluateAll(items => items.map(item => item.value)), [100,0,0,0,0]);
      };
      await checkDistribution(2);
      await filter('country').selectOption('TH');
      await checkDistribution(1);
      assert.equal(await rows.count(), 1);
      assert.equal(await row(other).count(), 1);
      await checkWorkbook(station, [other]);
      await filter('country').selectOption('');
      await filter('minHealthScore').fill('200');
      await row(current).waitFor({state:'detached'});
      assert.equal(await row(other).count(), 1);
      await checkDistribution(2);
      await filter('minHealthScore').fill('');
      await row(other).locator('button').click();
      const suggestions = details.locator('[data-health-suggestion]');
      assert.equal(await details.locator('article').count(), 2);
      assert.equal(await suggestions.count(), 1);
      await suggestions.click();
      const dialog = frame.locator('dialog.health-suggestion[open]');
      await dialog.getByText(other.name + '处理建议', {exact:true}).waitFor();
      assert.equal(await dialog.getByText(current.name + '处理建议').count(), 0);
      await seller.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      assert.ok(await suggestions.evaluate(button => button === document.activeElement));
    }
    // Pinning, sorting and filtering affect the list independently. The XLSX
    // order comes from the service, and a selection can include a hidden shop.
    await action('sort').click();
    await checkWorkbook(station, saved);
    await action('sort').click();
    await row(other).locator('[data-health-select]').check();
    await filter('country').selectOption(current.region);
    assert.equal(await rows.count(), 1);
    assert.equal(await row(other).count(), 0);
    await checkWorkbook(station, [other]);
    await filter('country').selectOption('');
    await row(other).locator('[data-health-select]').uncheck();
    await action('sort').waitFor();
    await row(current).locator('button').click();
  }
}
