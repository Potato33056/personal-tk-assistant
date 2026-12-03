import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {clickOrderAction} from './duohong-list-actions.mjs';

const lastOrder = 7;
const orderNotes = [
  {flag:'待买家确认字母'},
  {flag:'定制款，按买家留言排版', buyer:'La personalización sería: S.Y'},
  {flag:'买家要求先核对字母与原图。第一件使用透明底，第二件沿用订单照片的花纹。排版确认前先保留草稿，买家回复后分别核对两件的图片名称、边框颜色和相机开孔，再按确认稿生产。'},
  {},
  {flag:'12.3 下午未回复则按原图发货'},
  {buyer:'Iniciales: KL'},
  {flag:'待买家回复'},
  {flag:'字母 “KL”', buyer:'Fondo transparente, por favor.'}
];

export async function addDrawerOrders(page) {
  await page.evaluate(({last,notes}) => {
    const body = document.getElementById('fixture-order');
    const [head, lines] = body.rows;
    for (let index = 1; index <= last; index++) {
      const copy = head.cloneNode(true);
      copy.querySelector('a').nextSibling.textContent = ' ' + String(987654321098765430n + BigInt(index + 1));
      body.append(copy, lines.cloneNode(true));
    }
    lines.querySelectorAll('tr.dropDiv')[1].remove();
    for (const [index, text] of notes.entries()) {
      const header = body.rows[index * 2];
      const buyer = header.cells[header.cells.length - 1];
      const flag = buyer.querySelector('.fa-flag');
      flag.nextElementSibling.textContent = text.flag ?? '';
      buyer.querySelector('.fa-commenting').nextSibling.textContent = text.buyer ? ' ' + text.buyer : '';
    }
    const title = body.rows[last * 2 + 1].querySelector('.product a');
    title.title = title.textContent = 'Funda personalizada con iniciales, diseño de cuadros beige, marco reforzado y acabado transparente para smartphone';
  }, {last:lastOrder, notes:orderNotes});
}

export async function measureOrderOverview(page, panel, reports) {
  const {width, height} = page.viewportSize();
  await panel.locator('.dh-order').nth(lastOrder).waitFor();
  const result = await panel.evaluate(() => {
    const area = document.querySelector('.dh-scroll');
    const main = document.querySelector('.main');
    main.scrollTop = area.scrollTop = 0;
    const listBox = area.getBoundingClientRect();
    const mainBox = main.getBoundingClientRect();
    const top = Math.max(0, mainBox.top, listBox.top);
    const bottom = Math.min(innerHeight, mainBox.bottom, listBox.bottom);
    const fits = box => box.top >= top - 1 && box.bottom <= bottom + 1;
    const orders = [...area.querySelectorAll('article.dh-order')];
    return {
      complete:orders.filter(card => fits(card.getBoundingClientRect())).length,
      headings:orders.filter(card => fits(card.querySelector('.dh-order-meta').getBoundingClientRect())).length,
      total:orders.length,
      listHeight:Math.round(bottom - top)
    };
  });
  const version = await panel.evaluate(() => chrome.runtime.getManifest().version);
  const base = path.join(reports,'duohong-overview-' + version + '-' + result.total + 'orders-' + width + 'x' + height);
  await fs.writeFile(base + '.json',JSON.stringify(result,null,2));
  await page.screenshot({path:base + '.png'});
  return result;
}

export async function addContinuousOrders(page) {
  await page.evaluate(() => {
    const body = document.querySelector('#fixture-order');
    const [head, lines] = body.rows;
    const counts = [2,1,1,1,3,1,1,2,1,2,3,1,1,1,2,1];
    const rows = document.createDocumentFragment();
    for (let i = 0; i < 48; i++) {
      const band = head.cloneNode(true);
      band.querySelector('a').nextSibling.textContent = ' ' + String(987654321098765431n + BigInt(i));
      band.querySelector('.fa-flag').nextElementSibling.textContent = ['按买家留言排版','字母 KL','','','三件分别核对图片和边框颜色'][i % 5];
      band.querySelector('.fa-commenting').nextSibling.textContent = ['Iniciales: S.Y','','','Inicial: M','Fondo transparente, por favor.'][i % 5];
      const products = lines.cloneNode(true);
      const table = products.querySelector('tbody');
      const child = table.querySelector('.dropDiv');
      table.replaceChildren();
      for (let j = 0; j < counts[i % counts.length]; j++) {
        const item = child.cloneNode(true);
        const product = item.querySelector('.product');
        product.querySelector('a').title = product.querySelector('a').textContent = j ? '星纹手机壳' : '方格字母手机壳';
        product.querySelector('input').value = '520005----6';
        product.querySelector('span').textContent = j ? 'Azul, iPhone 14' : 'Beige, iPhone 16';
        table.append(item);
      }
      rows.append(band, products);
    }
    body.replaceChildren(rows);
    const size = document.querySelector('select[aria-label="每页"]');
    size.options[0].textContent = '50';
    size.parentNode.firstChild.textContent = '全部 总共 1 页, 48 条记录, 已选：0 条记录，每页 ';
    document.querySelector('.statusTab .badge').textContent = '48';
    for (const paginator of document.querySelectorAll('.el-pagination')) {
      paginator.querySelector('.el-pager li:last-child').remove();
      paginator.querySelector('.btn-next').disabled = true;
    }
  });
}

export async function checkContinuousOrders(page, panel, reports) {
  const cards = panel.locator('.dh-order');
  await cards.nth(47).waitFor({state:'attached'});
  assert.equal(await panel.locator('[data-order-line]').count(),72);
  for (const [width,height] of [[1080,540],[1440,900]]) {
    await page.setViewportSize({width,height});
    const view = await measureOrderOverview(page,panel,reports);
    assert.ok(view.complete >= (width === 1080 ? 4 : 5), JSON.stringify(view));
    const all = panel.getByRole('checkbox',{name:'全选本页'});
    await all.check();
    assert.equal(await panel.locator('[data-order-select]:checked').count(),48);
    await panel.getByRole('button',{name:'取消选择'}).click();
    assert.equal(await panel.locator('[data-order-select]:checked').count(),0);
    const head = panel.locator('.dh-table-head');
    const headerY = (await head.boundingBox()).y;
    await cards.last().scrollIntoViewIfNeeded();
    assert.equal((await head.boundingBox()).y,headerY);
    assert.ok(await panel.locator('.dh-scroll').evaluate(el => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth + 1));
  }
}

export async function expandDrawerOrder(panel, index) {
  const card = panel.locator('article.dh-order').nth(index);
  await card.waitFor();
  const folded = card.locator('[data-duohong-action="order-toggle"][aria-expanded="false"]');
  if (await folded.count()) await clickOrderAction(panel,'order-toggle',{index});
  await card.locator('[data-order-line]').first().waitFor();
}

export async function checkOrderGroups(page, panel, reports) {
  const {width} = page.viewportSize();
  const cards = panel.locator('article.dh-order');
  const parentNotes = card => card.locator(':scope > .dh-order-band > .dh-order-notes');
  const first = cards.nth(0), second = cards.nth(1);
  const firstHead = first.locator('.dh-order-meta'), secondHead = second.locator('.dh-order-meta');
  await secondHead.waitFor();
  const mode = value => panel.locator('[data-duohong-action="list-mode"][data-mode="' + value + '"]');
  assert.equal(await mode('compact').getAttribute('aria-pressed'),'true');
  const visibleRows = panel.locator('[data-order-line]:visible');
  assert.equal(await visibleRows.count(),15,'all purchased children appear on first open');
  assert.equal(await first.locator('[data-order-line]').count(),1);
  assert.equal(await second.locator('[data-order-line]').count(),2);
  assert.equal(await panel.locator('[data-list-field]').count(),15 * 6);
  const overview = await measureOrderOverview(page,panel,reports);
  if (width >= 1080) {
    const minimum = width === 1080 || width === 1536 ? 3 : 4;
    assert.ok(overview.complete >= minimum,width + 'px full-field overview: ' + JSON.stringify(overview));
  }
  assert.match(await firstHead.innerText(),/987654321098765431/);
  assert.match(await secondHead.innerText(),/987654321098765432/);
  const flag = parentNotes(first).locator('.dh-order-note--flag');
  const buyer = parentNotes(second).locator('.dh-order-note--buyer');
  for (const [note,label,value] of [[flag,'旗标备注',orderNotes[0].flag],[buyer,'买家留言',orderNotes[1].buyer]]) {
    assert.ok((await note.innerText()).includes(value));
    const labelElement = note.getByText(label,{exact:true});
    const bounds = await labelElement.boundingBox();
    assert.ok(bounds && bounds.width > 20 && bounds.height > 8,'the native note type has a visible text label');
  }
  assert.doesNotMatch(await first.innerText(),/按买家留言排版|S\.Y/);
  assert.doesNotMatch(await second.innerText(),/待买家确认字母/);
  assert.equal(await parentNotes(cards.nth(3)).count(),0);

  if (width >= 1536) {
    const positions = await panel.evaluate(() => {
      const [first, second] = document.querySelectorAll('article.dh-order');
      const bounds = element => element.getBoundingClientRect();
      const list = bounds(document.querySelector('.dh-scroll'));
      return {
        gap:bounds(second).top - bounds(first).bottom,
        bothHeads:[first,second].every(card => {
          const heading = bounds(card.querySelector('.dh-order-meta'));
          return heading.top >= list.top - 1 && heading.bottom <= list.bottom + 1;
        })
      };
    });
    assert.ok(positions.gap > 0,'the two parent cards have a visible separation');
    assert.ok(positions.bothHeads,'two separate native order headings are visible in the overview');
    await page.screenshot({path:path.join(reports,'duohong-order-notes-' + width + '.png')});
  }
  {
    await first.locator('[data-order-select]').check();
    assert.equal(await first.locator('[data-duohong-action="order-toggle"]').getAttribute('aria-expanded'),'false');
    await first.locator('[data-order-select]').uncheck();
    await expandDrawerOrder(panel,1);
    assert.equal(await panel.locator('.dh-order--form').count(),1);
    assert.equal(await visibleRows.count(),15,'opening a form keeps other children visible');
    const field = second.locator('[data-list-field="design"]').first();
    await field.fill('字母定制稿');
    await clickOrderAction(panel,'order-toggle',{index:1});
    assert.equal(await second.locator('[data-list-field]').count(),12);
    assert.equal(await field.inputValue(),'字母定制稿');
    await expandDrawerOrder(panel,1);
    assert.equal(await field.inputValue(),'字母定制稿');
  }
  const reference = second.locator('[data-order-line]').nth(1).locator('.dh-child-notes');
  await reference.locator('summary').click();
  const selected = second.locator('[data-order-select]');
  for (const checked of [true, false]) {
    await selected.setChecked(checked);
    assert.ok(await reference.evaluate(element => element.open),'the current child keeps its note open when selecting orders');
    assert.match(await reference.innerText(),/按买家留言排版/);
    assert.doesNotMatch(await reference.innerText(),/待买家确认字母/);
  }
  await reference.locator('summary').click();
  if (width === 390) {
    const sourceTitle=cards.nth(lastOrder).locator('.dh-product-title').first();
    assert.ok(await sourceTitle.evaluate(el => {
      const range=document.createRange();
      range.selectNodeContents(el);
      const box=el.getBoundingClientRect();
      return [...range.getClientRects()].every(part=>part.right<=box.right+1 && part.bottom<=box.bottom+1);
    }),'the full product title wraps within its cell');
    const longFlag = parentNotes(cards.nth(2)).locator('.dh-order-note--flag');
    await longFlag.scrollIntoViewIfNeeded();
    assert.ok((await longFlag.innerText()).includes(orderNotes[2].flag));
    const fullNoteFits = await longFlag.getByText(orderNotes[2].flag,{exact:true}).evaluate(note => {
      const range = document.createRange();
      range.selectNodeContents(note);
      const lines = [...range.getClientRects()];
      const noteBox = note.getBoundingClientRect();
      return lines.length >= 2 && lines.every(line => line.top >= noteBox.top - 1 && line.bottom <= noteBox.bottom + 1 && line.right <= noteBox.right + 1);
    });
    assert.ok(fullNoteFits,'a long native note wraps completely at 390px');
    assert.ok(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  if (width === 1366) {
    const longDesign = 'SombraFresca_买家字母SY_米色格纹_印花与边框核对_生产确认稿';
    const cell = first.locator('[data-field="design"]');
    const input = cell.locator('input');
    await input.fill(longDesign);
    await input.press('Tab');
    const display = cell.locator('[data-field-display]');
    assert.equal(await display.innerText(),longDesign);
    assert.ok(await display.evaluate(el => {
      const range=document.createRange();
      range.selectNodeContents(el);
      const box=el.closest('.dh-field-control').getBoundingClientRect();
      return [...range.getClientRects()].every(part=>part.right<=box.right+1 && part.bottom<=box.bottom+1);
    }),'the unfocused overview shows the entire design name');
    await mode('full').click();
    assert.equal(await cards.nth(lastOrder).locator('[data-order-line]').count(),2);
    await mode('compact').click();
    assert.equal(await panel.locator('.dh-order--form').count(),0);
    assert.equal(await visibleRows.count(),15);
  }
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
  await expandDrawerOrder(panel,lastOrder);
  await last.waitFor();
  const scrollOwner = await panel.locator('.dh-scroll').evaluate(list => getComputedStyle(list).overflowY === 'visible' ? '.main' : '.dh-scroll');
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
