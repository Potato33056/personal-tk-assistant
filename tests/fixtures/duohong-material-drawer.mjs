import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {clickOrderAction} from './duohong-list-actions.mjs';

const lastOrder = 7;
export async function addDrawerOrders(page) {
  await page.evaluate(last => {
    const body = document.getElementById('fixture-order');
    const [head, lines] = body.rows;
    for (let index = 1; index <= last; index++) {
      const copy = head.cloneNode(true);
      copy.querySelector('a').nextSibling.textContent = ' ' + String(987654321098765430n + BigInt(index + 1));
      body.append(copy, lines.cloneNode(true));
    }
  }, lastOrder);
}

async function geometry(page, panel) {
  const host = await page.locator('#tk-personal-page-root iframe').boundingBox();
  const nativeTop = await page.evaluate(() => window.scrollY);
  return {host,nativeTop,...await panel.evaluate(() => {
    const box = selector => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const {top,bottom} = element.getBoundingClientRect();
      return [Math.round(top),Math.round(bottom),element.scrollTop];
    };
    return {frameTop:window.scrollY, shell:box('.shell'),bar:box('.erp-drawer-bar'),sidebar:box('.sidebar'),heading:box('.heading'),
      list:box('.dh-scroll'),footer:box('.wb-pagination'),root:box('#app'),main:box('.main'),editor:box('.dh-material-editor')};
  })};
}

function stableDrawer(before, after, short) {
  for (const key of ['host','nativeTop','frameTop','shell','bar','sidebar','root']) {
    assert.deepEqual(after[key], before[key], 'opening or editing material moved ' + key);
  }
  assert.equal(after.shell[2],0,'the outer shell must never scroll');
  assert.equal(after.bar[0],0,'the drawer bar stays visible');
  if (!short) {
    assert.deepEqual(after.main,before.main);
    assert.deepEqual(after.heading,before.heading);
    assert.ok(after.heading[0] >= 0 && after.footer[1] <= after.host.height + 1, 'heading and footer fit inside the frame');
    assert.ok(Math.abs(after.footer[1] - before.footer[1]) <= 1, 'the footer stays anchored to the bottom');
  }
}

export async function checkMaterialDrawer(page, panel, reports) {
  const {width,height} = page.viewportSize();
  const short = height <= 560;
  const last = panel.locator('[data-order-line][data-index="' + lastOrder + '"][data-child="1"]');
  await last.waitFor();
  const scrollOwner = short ? '.main' : '.dh-scroll';
  const box = await panel.locator(scrollOwner).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 6000);
  await panel.waitForFunction(owner => {
    const node = document.querySelector(owner);
    return node.scrollTop > 0 && node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
  }, scrollOwner);
  const action = last.locator('[data-duohong-action="line-review"]');
  await clickOrderAction(panel,'line-entry',{index:lastOrder,child:1});
  await panel.waitForFunction(index => {
    const button = document.querySelector('[data-duohong-action="line-entry"][data-index="' + index + '"][data-child="1"]');
    return button && !button.disabled;
  }, lastOrder, {timeout:60000});
  const field = key => last.locator('[data-list-field="' + key + '"]');
  await field('factory').fill('520005');
  await field('color').fill('透明[0]');
  await field('design').fill('星光格纹-SY');
  await last.locator('.wb-product strong').click();
  assert.equal(await field('quantity').inputValue(),'2');
  assert.equal(await field('quantity').isEditable(),false);
  for (const key of ['factory','model','material','color','design','quantity']) {
    assert.ok(await field(key).isVisible(),'the ' + key + ' field is visible directly in the order list');
  }
  await panel.locator(scrollOwner).evaluate(node => { node.scrollTop = node.scrollHeight; });
  await page.screenshot({path:path.join(reports,'duohong-order-fields-' + width + '.png')});
  await action.waitFor({timeout:60000});
  const before = await geometry(page,panel);
  await action.click();
  const choices = panel.locator('[data-duohong-action="review-choice"]');
  await choices.first().waitFor();
  await panel.waitForFunction(() => {
    const buttons = [...document.querySelectorAll('[data-duohong-action="review-choice"]')];
    return buttons.length > 0 && buttons.every(button => button.querySelector('img')?.naturalWidth > 0);
  });
  await choices.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  const opened = await geometry(page,panel);
  const artifact = path.join(reports,'duohong-drawer-material-' + width);
  await page.screenshot({path:artifact + '.png'});
  await fs.writeFile(artifact + '.json',JSON.stringify({before,opened},null,2));
  stableDrawer(before, opened,short);
  const visibleBounds = short ? opened.main : opened.list;
  assert.ok(opened.editor[0] >= visibleBounds[0] - 1 && opened.editor[1] <= visibleBounds[1] + 1, 'the choices fit inside the visible workspace');
  const search = panel.locator('[data-review-search]');
  await search.click();
  await search.fill('菲林');
  stableDrawer(before, await geometry(page,panel),short);
  const choice = choices.first();
  const name = await choice.locator('.dh-choice-name').innerText();
  await search.press('Tab');
  if (!await choice.evaluate(node => node === document.activeElement)) await page.keyboard.press('Tab');
  assert.equal(await choice.evaluate(node => node === document.activeElement),true,'the first suggestion is reachable from search using Tab');
  await page.keyboard.press('Enter');
  await panel.locator('.dh-material-editor').waitFor({state:'detached'});
  assert.equal(await field('material').inputValue(),name);
  stableDrawer(before,await geometry(page,panel),short);
  const undo = last.locator('[data-duohong-action="review-undo"]');
  await undo.click();
  await undo.waitFor({state:'hidden'});
  await action.waitFor();
  stableDrawer(before,await geometry(page,panel),short);
  assert.equal(await last.evaluate(row => row.contains(document.activeElement)),true,'undo returns keyboard focus to the edited row');
}
