import assert from 'node:assert/strict';

// A real browser must keep the column labels visible during a native scroll.
// The selection service has no connected data source. Add only inert DOM rows
// for this layout check, then return the page to its original empty state.
export async function checkLongTable(page, selector, capture) {
  const selection = selector === '.selection-scroll';
  const table = page.locator(selector);
  if (selection) {
    assert.equal(await table.locator('tbody tr').count(), 0);
    await table.evaluate(box => {
      const list = box.querySelector('tbody');
      const columns = box.querySelectorAll('th').length;
      for (let i = 1; i <= 20; i++) {
        const row = list.insertRow();
        for (let c = 0; c < columns; c++) row.insertCell().textContent = c === 1 ? '排版样本 ' + i : '—';
      }
      box.nextElementSibling.hidden = true;
    });
  }
  const view = page.viewportSize();
  try {
    for (const [width, height] of [[1440,900],[1280,720],[1024,768],[768,768],[320,640],[2560,1305]]) {
      await page.setViewportSize({width, height});
      const geometry = await table.evaluate(async (box, selection) => {
        const header = box.querySelector('thead th');
        const nav = document.querySelector('.web-header');
        const panel = box.closest('.ops-panel');
        const controls = panel.querySelector('.catalog-toolbar,.selection-tools,.money-toolbar,.web-store-toolbar,.web-filters');
        const footer = panel.querySelector('.web-pages');
        const top = getComputedStyle(nav).position === 'sticky' ? nav.getBoundingClientRect().bottom : 0;
        const original = box.getBoundingClientRect().top + scrollY;
        const pad = innerWidth > 1150 ? controls.offsetHeight : 6;
        window.scrollTo(0, original - top - pad);
        box.scrollTo(box.scrollWidth, box.scrollHeight);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const headTop = header.getBoundingClientRect().top;
        const bounds = box.getBoundingClientRect();
        const pinned = Math.abs(headTop - bounds.top) <= 2 && headTop >= top - 1;
        const labels = getComputedStyle(controls);
        const filter = (controls.querySelector('[data-money-filters],.web-filters')||controls).getBoundingClientRect();
        const bottom = footer?.getBoundingClientRect();
        const tail = box.querySelector('tbody tr:last-child').getBoundingClientRect();
        return {
          pinned, headTop, top, scroll: box.scrollTop, visibleHeight: box.clientHeight,
          filterMode: labels.position, controlsTop: controls.getBoundingClientRect().top,
          filterTop: filter.top, filterBottom: filter.bottom,
          fits: document.documentElement.scrollWidth <= innerWidth + 1,
          footerMode: bottom && getComputedStyle(footer).position,
          footerVisible: bottom && bottom.bottom <= innerHeight + 1 && bottom.top > header.getBoundingClientRect().bottom,
          tailReachable: !selection || tail.bottom <= bottom.top + 2
        };
      }, selection);
      const label = selector + ' ' + width + ' ' + JSON.stringify(geometry);
      assert.ok(geometry.fits && geometry.pinned, label);
      assert.ok(geometry.scroll > 0 || height > 900, label);
      if (width > 1150) {
        assert.equal(geometry.filterMode, 'sticky', label);
        assert.ok(geometry.controlsTop >= geometry.top - 1, label);
        if(selector==='.money-stores'||selector==='.web-records'){
          assert.ok(geometry.filterTop>=geometry.top-1 && geometry.filterBottom<=geometry.headTop+1,label);
        }
      }
      if (selection) {
        assert.equal(geometry.footerMode, 'sticky', label);
        assert.ok(geometry.footerVisible && geometry.tailReachable, label);
      }
      if (width === 1280 || width === 320) {
        const theme = await page.locator('html').getAttribute('data-xg-theme');
        await capture(selector.slice(1) + '-' + theme + '-' + width);
      }
    }
  } finally {
    await page.setViewportSize(view);
    await table.evaluate((box, selection) => {
      box.scrollTo(0, 0);
      if (selection) {
        box.querySelector('tbody').replaceChildren();
        box.nextElementSibling.hidden = false;
      }
      window.scrollTo(0, 0);
    }, selection);
  }
}

export async function checkShopCopyNavigation(page,selector,capture) {
  const table=page.locator(selector);
  const shop=table.locator('[data-ops-shop]').first();
  const card=page.locator('.web-copy-panel');
  const view=page.viewportSize();
  const settled=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  try {
    for(const [width,height] of [[1280,720],[320,640]]) {
      await page.setViewportSize({width,height});
      await page.mouse.move(1,1);
      await page.keyboard.press('Tab');
      await table.evaluate(box=>box.scrollTo(box.scrollWidth,box.scrollHeight));
      await settled();
      assert.ok(await table.evaluate(box=>box.scrollTop>0));
      await shop.focus();
      await settled();
      assert.ok(await shop.evaluate(n=>n.matches(':focus-visible')));
      assert.equal(await card.isVisible(),true,'键盘自动滚入店名后仍可复制 '+width);
      assert.equal(await card.locator('b').first().innerText(),await shop.getAttribute('data-name'));
      await page.keyboard.press('Tab');
      assert.ok(await card.locator('[data-copy=name]').evaluate(n=>n===document.activeElement));
      const rect=await card.boundingBox();
      assert.ok(rect.x>=0 && rect.x+rect.width<=width && rect.y>=0 && rect.y+rect.height<=height,JSON.stringify(rect));
      if(capture)await capture('shop-copy-keyboard-'+width);
      await page.keyboard.press('Escape');
      await settled();
      assert.equal(await card.count(),0);
      assert.ok(await shop.evaluate(n=>n===document.activeElement));
      await shop.press('Enter');
      await page.locator('dialog.web-menu[open]').waitFor();
      await page.keyboard.press('Escape');
      await settled();
      assert.equal(await page.locator('dialog[open]').count(),0);
      assert.ok(await shop.evaluate(n=>n===document.activeElement));
      await page.keyboard.press('Escape');
      await shop.hover();
      await card.waitFor();
      await settled();
      assert.ok(await card.isVisible());
      await page.mouse.move(1,1);
      await table.evaluate(box=>box.scrollTo(0,box.scrollHeight));
      await settled();
      assert.equal(await card.count(),0,'手动滚动收起店名卡');
    }
  } finally {
    await page.setViewportSize(view);
    await table.evaluate(box=>{box.scrollTo(0,0);window.scrollTo(0,0);});
  }
}

export async function checkCatalogHistory(page) {
  const rows = page.locator('.catalog-table');
  const next = page.locator('[data-page-next]');
  const read = () => rows.evaluate(el => [el.scrollTop, el.scrollLeft]);
  await page.setViewportSize({width: 768, height: 768});
  await rows.evaluate(el => el.scrollTo(el.scrollWidth, el.scrollHeight / 2));
  const before = await read();
  assert.ok(before[0] > 0 && before[1] > 0);
  const old = page.url();
  await next.click();
  await page.waitForURL(url => url.searchParams.get('page') === '2');
  await rows.waitFor();
  assert.equal((await read())[0], 0);
  await page.goBack();
  await page.waitForURL(old);
  await rows.waitFor();
  assert.deepEqual(await read(), before);
  assert.ok(await next.evaluate(el => el === document.activeElement));
  await page.setViewportSize({width: 1440, height: 900});
}
