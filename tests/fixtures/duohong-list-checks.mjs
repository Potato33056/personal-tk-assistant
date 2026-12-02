import assert from 'node:assert/strict';
import path from 'node:path';
import {clickOrderAction} from './duohong-list-actions.mjs';

export async function checkListDrafts(app, native, reports) {
  await native.reload();
  // Three orders share an SKU. The last one stays outside the batch.
  await native.evaluate(() => {
    const body = document.querySelector('#fixture-order');
    const [header, items] = body.rows;
    function setId(row, id) {
      const cell = row.cells[0];
      const number = Array.from(cell.childNodes).find(node => node.nodeType === Node.TEXT_NODE && /\d{12,}/.test(node.textContent));
      number.textContent = ' ' + id;
    }
    setId(header, '987654321098760001');
    items.querySelector('[data-fixture-thumbnail]').remove();
    const nextHeader = header.cloneNode(true);
    setId(nextHeader, '987654321098760002');
    const nextItems = items.cloneNode(true);
    nextItems.querySelector('.dropDiv').remove();
    body.append(nextHeader, nextItems);
    const excluded = header.cloneNode(true);
    setId(excluded, '987654321098760003');
    body.append(excluded, nextItems.cloneNode(true));
  });
  await app.setViewportSize({width:1600,height:1000});
  await app.goto(new URL('app.html?view=workbench-orders', app.url()).href);
  const select = app.locator('[data-order-select]');
  const batch = app.locator('[data-duohong-action="batch-entry"]');
  const row = (order, child) => app.locator(`[data-order-line][data-index="${order}"][data-child="${child}"]`);
  const homepage = app.locator('.dh-orders');
  await row(1,0).waitFor();
  assert.equal(await batch.isDisabled(), true);
  await select.nth(0).check();
  await select.nth(1).check();
  await batch.click();
  await app.waitForFunction(() => {
    const control = document.querySelector('[data-duohong-action="batch-entry"]');
    return control && !control.disabled && document.querySelectorAll('[data-order-line]').length === 4;
  }, null, {timeout:60_000});
  assert.equal(await app.locator('dialog[open]').count(), 0);
  assert.match(await row(0,0).innerText(), /二合一光面菲林壳/);
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.match(await row(1,0).innerText(), /待核对/);
  assert.ok(await row(2,0).getByRole('button',{name:'自动录单',exact:true}).isVisible());
  assert.doesNotMatch(await row(2,0).innerText(), /待核对/);
  await app.screenshot({path:path.join(reports,'duohong-list-drafts.png')});
  await clickOrderAction(app,'line-review',{index:0,child:0});
  const editor = app.locator('.dh-material-editor');
  const search = editor.locator('[data-review-search]');
  const choice = name => editor.locator('[data-duohong-action="review-choice"]').filter({hasText:name}).first();
  await choice('二合一光面菲林壳').waitFor();
  await app.screenshot({path:path.join(reports,'duohong-list-material-with-photo.png')});
  await search.fill('透明天使眼');
  await choice('透明天使眼').click();
  await editor.waitFor({state:'hidden'});
  const undo = row(0,0).locator('[data-duohong-action="review-undo"]');
  await undo.waitFor();
  assert.match(await row(0,0).innerText(), /透明天使眼/);
  // Undo restores the last manual value, then a later undo restores an automatic draft.
  await clickOrderAction(app,'line-review',{index:0,child:0});
  await search.fill('彩银壳');
  await choice('彩银壳').click();
  await editor.waitFor({state:'hidden'});
  await undo.click();
  await undo.waitFor({state:'hidden'});
  assert.match(await row(0,0).innerText(), /透明天使眼/);
  assert.match(await row(0,0).innerText(), /人工已确认/);

  // The earlier single draft must not join the next selected batch's confirmation sequence.
  await clickOrderAction(app,'line-entry',{index:2,child:0});
  await row(2,0).getByText('待核对',{exact:true}).waitFor({timeout:60_000});
  await batch.click();
  await app.waitForFunction(() => {
    const b = document.querySelector('[data-duohong-action="batch-entry"]');
    return b && !b.disabled;
  }, null, {timeout:60_000});
  await app.locator('[data-duohong-action="review-first"]').click();
  await search.fill('透明天使眼');
  await choice('透明天使眼').waitFor();
  assert.doesNotMatch(await row(1,0).innerText(), /透明天使眼/);
  await row(0,1).locator('[data-duohong-action="review-cancel"]').click();
  assert.doesNotMatch(await row(0,1).innerText(), /透明天使眼/);
  await app.locator('[data-duohong-action="review-first"]').click();
  await search.fill('透明天使眼');
  for (const width of [390, 1024, 1600]) {
    await app.setViewportSize({width,height:width === 390 ? 844 : 1000});
    assert.ok(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'page fits '+width);
    assert.ok(await homepage.evaluate(el => el.scrollWidth <= el.clientWidth+2), 'list fits '+width);
    assert.ok(await choice('透明天使眼').isVisible());
  }
  await app.screenshot({path:path.join(reports,'duohong-list-material.png')});
  await choice('透明天使眼').click();
  await app.getByRole('region',{name:'纠正子单 1 的材质',exact:true}).waitFor();
  assert.match(await row(0,1).innerText(), /透明天使眼/);
  await search.fill('彩银壳');
  await choice('彩银壳').click();
  await search.waitFor({state:'hidden'});
  assert.match(await row(1,0).innerText(), /彩银壳/);
  assert.match(await row(0,1).innerText(), /透明天使眼/);
  assert.match(await row(2,0).innerText(), /待核对/);
  const undoPending = row(0,1).locator('[data-duohong-action="review-undo"]');
  await undoPending.click();
  await undoPending.waitFor({state:'hidden'});
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.doesNotMatch(await row(0,1).innerText(), /人工已确认/);
  assert.match(await row(1,0).innerText(), /彩银壳/);
  await batch.click();
  await app.waitForFunction(() => !document.querySelector('[data-duohong-action="batch-entry"]')?.disabled, null, {timeout:60_000});
  assert.match(await row(1,0).innerText(), /彩银壳/);
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.match(await row(0,0).innerText(), /透明天使眼/);
  assert.equal(await native.evaluate(() => window.fixtureWrites), 0);
}
