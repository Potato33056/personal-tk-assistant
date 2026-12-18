import assert from 'node:assert/strict';
import path from 'node:path';
import {clickOrderAction} from './duohong-list-actions.mjs';

export async function checkListDrafts(app, native, reports) {
  await native.reload();
  // Three orders share an SKU. The last one stays outside the batch.
  const nativeDesign = '631003酒红色系豹纹-A';
  await native.evaluate(name => {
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
    const excludedItems = nextItems.cloneNode(true);
    excludedItems.querySelector('.product input').value = '520005----' + name;
    body.append(excluded, excludedItems);
  }, nativeDesign);
  await app.setViewportSize({width:1600,height:1000});
  await app.goto(new URL('app.html?view=workbench-orders', app.url()).href);
  await app.locator('.dh-desk[aria-busy=false]').waitFor();
  assert.equal(await app.locator('.desk-order').count(),3);
  await app.locator('[data-dh="legacy"]').click();
  const select = app.locator('[data-order-select]');
  const batch = app.locator('[data-duohong-action="batch-entry"]');
  const row = (order, child) => app.locator(`[data-order-line][data-index="${order}"][data-child="${child}"]`);
  const field = (order, child, key) => row(order,child).locator(`[data-list-field="${key}"]`);
  const material = (order, child) => field(order,child,'material').inputValue();
  const keys = ['factory','model','material','color','design','quantity'];
  const manual = {factory:'520005',model:'苹果15PROMAX',color:'透明[0]',design:'雏菊格纹-A'};
  const homepage = app.locator('.dh-orders');
  await row(1,0).waitFor();
  assert.equal(await field(2,0,'design').inputValue(),nativeDesign);
  assert.equal(await field(0,1,'design').inputValue(),'');
  const siblingValues = await Promise.all(keys.map(key => field(0,1,key).inputValue()));
  for (const key of keys) {
    const input = field(0,0,key);
    assert.ok(await input.isVisible(),key + ' is visible on a fresh child');
    assert.equal(await input.isEditable(),key !== 'quantity',key + ' respects the draft editing rules');
  }
  assert.equal(await field(0,1,'quantity').inputValue(),'2');
  for (const [key,value] of Object.entries(manual)) await field(0,0,key).fill(value);
  await clickOrderAction(app,'line-draft',{index:0,child:0});
  const detail = app.locator('dialog[open] [data-duohong-panel=entry]');
  await detail.waitFor();
  for (const [key,value] of Object.entries(manual)) {
    assert.equal(await detail.locator(`[data-entry-field="${key}"]`).inputValue(),value);
  }
  manual.design = '雏菊格纹-B';
  await detail.locator('[data-entry-field="design"]').fill(manual.design);
  await detail.locator('.modal-close').click();
  await app.locator('dialog [data-duohong-panel=entry]').waitFor({state:'detached'});
  assert.equal(await field(0,0,'design').inputValue(),manual.design,'a full-draft correction is visible in the list');
  assert.deepEqual(await Promise.all(keys.map(key => field(0,1,key).inputValue())),siblingValues,'manual edits stay in their child');
  assert.equal(await batch.isDisabled(), true);
  const selectAll = app.getByRole('checkbox',{name:'全选本页'});
  await select.nth(0).check();
  assert.equal(await selectAll.evaluate(input => input.indeterminate),true);
  await selectAll.check();
  assert.equal(await app.locator('[data-order-select]:checked').count(),3);
  assert.ok(await homepage.getByText('已选 3 单',{exact:true}).isVisible());
  await selectAll.uncheck();
  assert.equal(await app.locator('[data-order-select]:checked').count(),0);
  assert.equal(await batch.isDisabled(),true);
  await select.nth(0).check();
  await select.nth(1).check();
  await batch.click();
  await app.waitForFunction(() => {
    const control = document.querySelector('[data-duohong-action="batch-entry"]');
    return control && !control.disabled && document.querySelectorAll('[data-order-line]').length === 4;
  }, null, {timeout:60_000});
  assert.equal(await app.locator('dialog[open]').count(), 0);
  assert.equal(await row(0,0).locator('xpath=ancestor::article[1]').evaluate(el => el.classList.contains('dh-order--table')), true, 'batch results stay in the continuous table');
  assert.equal(await material(0,0),'二合一光面菲林壳');
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.match(await row(1,0).innerText(), /待核对/);
  assert.ok(await row(2,0).locator('xpath=ancestor::article[1]').getByRole('button',{name:'自动录单',exact:true}).isVisible());
  assert.equal(await row(2,0).locator('[data-line-status]').innerText(),'');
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
  assert.equal(await material(0,0),'透明天使眼');
  // Undo restores the last manual value, then a later undo restores an automatic draft.
  await clickOrderAction(app,'line-review',{index:0,child:0});
  await search.fill('彩银壳');
  await choice('彩银壳').click();
  await editor.waitFor({state:'hidden'});
  await undo.click();
  await undo.waitFor({state:'hidden'});
  assert.equal(await material(0,0),'透明天使眼');
  assert.match(await row(0,0).innerText(), /人工已确认/);

  // The earlier single draft must not join the next selected batch's confirmation sequence.
  await clickOrderAction(app,'line-entry',{index:2,child:0});
  await row(2,0).locator('[data-material-feedback]').getByText('待核对',{exact:true}).waitFor({timeout:60_000});
  assert.equal(await field(2,0,'design').inputValue(),nativeDesign,'matching preserves the existing native design');
  await batch.click();
  await app.waitForFunction(() => {
    const b = document.querySelector('[data-duohong-action="batch-entry"]');
    return b && !b.disabled;
  }, null, {timeout:60_000});
  assert.equal(await app.locator('[data-list-field]').count(),24,'every field stays in the list during batch review');
  await app.locator('[data-duohong-action="review-first"]').click();
  await search.fill('透明天使眼');
  await choice('透明天使眼').waitFor();
  assert.equal(await row(1,0).count(),1,'the other parent keeps its fields visible');
  assert.equal(await editor.count(),1,'only one child is under material review');
  await row(0,1).locator('[data-duohong-action="review-cancel"]').click();
  assert.equal(await material(0,1),'');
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
  assert.equal(await row(1,0).isVisible(),true,'batch review reaches the next parent');
  await search.fill('彩银壳');
  await choice('彩银壳').click();
  await search.waitFor({state:'hidden'});
  assert.equal(await material(1,0),'彩银壳');
  assert.equal(await material(0,1),'透明天使眼');
  assert.match(await row(2,0).innerText(), /待核对/);
  const undoPending = row(0,1).locator('[data-duohong-action="review-undo"]');
  await undoPending.click();
  await undoPending.waitFor({state:'hidden'});
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.doesNotMatch(await row(0,1).innerText(), /人工已确认/);
  assert.equal(await material(1,0),'彩银壳');
  await batch.click();
  await app.waitForFunction(() => !document.querySelector('[data-duohong-action="batch-entry"]')?.disabled, null, {timeout:60_000});
  assert.equal(await material(1,0),'彩银壳');
  assert.match(await row(0,1).innerText(), /待核对/);
  assert.equal(await material(0,0),'透明天使眼');
  for (const [key,value] of Object.entries(manual)) assert.equal(await field(0,0,key).inputValue(),value);
  await field(0,0,'material').fill('手填材质');
  await field(0,0,'color').fill('');
  await app.reload();
  await app.locator('[data-dh="legacy"]').click();
  await row(0,0).waitFor();
  assert.equal(await material(0,0),'手填材质');
  assert.equal(await field(0,0,'color').inputValue(),'','an intentionally cleared field stays empty after reload');
  assert.equal(await field(0,0,'design').inputValue(),manual.design);
  assert.equal(await material(1,0),'彩银壳','the other child with the same SKU keeps its material');
  const chooserPromise=app.waitForEvent('filechooser');
  await clickOrderAction(app,'line-image',{index:0,child:1});
  await (await chooserPromise).setFiles(path.resolve('src/workbench-assets/images/image12.jpeg'));
  await row(0,1).locator('img[alt="本行补选订单图"]').waitFor();
  await field(0,1,'material').fill('待恢复的材质');
  await clickOrderAction(app,'line-reset',{index:0,child:1});
  assert.equal(await material(0,1),'');
  assert.equal(await field(0,1,'quantity').inputValue(),'2');
  assert.equal(await material(0,0),'手填材质','resetting one child preserves the sibling edits');
  await field(2,0,'design').fill('临时修改');
  await clickOrderAction(app,'line-reset',{index:2,child:0});
  assert.equal(await field(2,0,'design').inputValue(),nativeDesign);
  assert.equal(await native.evaluate(() => window.fixtureWrites), 0);
}
