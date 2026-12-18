// Chrome serializes this entire function into the isolated world of the V6 tab.
// Only the worker can verify a submission, using a fresh per-order readback.
export async function pushDuohongOrder(command) {
  const {order, status, salt, viewProof} = command ?? {};
  const keyed = order?.lines?.[0]?.nativeChild != null;
  const popupSelector = '[aria-modal="true"],dialog[open],.el-dialog__wrapper,.layui-layer-dialog,.layui-layer-iframe,.modal.show';
  const dialogSelector = popupSelector + ',[role="dialog"],[role="alertdialog"],.el-message-box__wrapper';
  const blocked = ':disabled,[disabled],[aria-disabled="true"],.disabled,.is-disabled';
  const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const content = node => normalize(node?.innerText ?? node?.textContent);
  const visible = node => Boolean(node?.isConnected && node.getClientRects().length
    && !node.closest('[hidden],[inert],[aria-hidden="true"]') && getComputedStyle(node).visibility === 'visible');
  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const find = (root, selector) => all(root, selector).filter(visible);
  const exact = nodes => nodes.length === 1 ? nodes[0] : null;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const selected = node => node.checked || node.indeterminate || node.matches('[aria-checked="true"],[aria-checked="mixed"]');
  class NativeCheck extends Error {}
  const fail = message => { throw new NativeCheck(message); };
  const invalidView = '多鸿账号、查询条件、订单状态或页码已变化，请重新读取';
  const ambiguous = '无法确认仅选中目标父订单，请核对多鸿勾选范围';
  const changed = '目标订单的商品、SKU、数量或生产编码已变化，请重新核对整单';
  let originalView, owned, opened = false, confirmed = false, dialog;

  function markers(row, label) {
    const names = ['title', 'alt', 'aria-label', 'data-original-title', 'data-tooltip'];
    const nodes = find(row, '[title],[alt],[aria-label],[data-original-title],[data-tooltip]')
      .filter(node => node.closest('tr') === row && names.some(name => normalize(node.getAttribute(name)) === label));
    return nodes.filter(node => !nodes.some(other => node !== other && node.contains(other)));
  }

  // Keep the hash input identical to readDuohongPage({modelBinding:true}).
  function viewKey() {
    if (window !== window.top || location.origin !== 'https://fx.obrase.com' ||
        location.pathname !== '/hpiApp/web-shell/home2.html' || !/^#\/orderV6(?:\?|$)/.test(location.hash) ||
        find(document, 'input[type="password"]').length) fail(invalidView);
    const root = exact(find(document, '#orderV2'));
    if (!root) fail(invalidView);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let account;
    while (walker.nextNode()) {
      if (!walker.currentNode.nodeValue.includes('欢迎您')) continue;
      let node = walker.currentNode.parentElement;
      for (let level = 0; node && node !== document.body && level < 5; level++, node = node.parentElement) {
        if (!visible(node) || node.closest('table,[role="table"]')) continue;
        const text = content(node);
        if (text.length > 300) break;
        const found = text.match(/欢迎您\s*[,，:：]?\s*([^,，:：\s]{1,80})\s*公司\s*id\s*[:：]\s*(\d+)/i)?.slice(1);
        if (!found) continue;
        if (account && (account[0] !== found[0] || account[1] !== found[1])) fail(invalidView);
        account = found;
        break;
      }
    }
    const active = exact(find(root, '.btn-group.statusTab.status-wp > label.btn.btn-default.active'));
    const tab = normalize(content(active).replaceAll('\uF059', '')).replace(/\s*[（(]?\s*\d+\s*[）)]?$/, '').trim();
    const pages = find(root, 'div.pull-right.el-pagination.is-background').map(pager =>
      content(exact(find(pager, ':scope > ul.el-pager > li.number.active'))));
    if (!account || !active?.matches('.buttons_bgc') || tab !== status ||
        pages.length !== 2 || pages[0] !== pages[1] || !/^[1-9]\d*$/.test(pages[0])) fail(invalidView);
    const filters = find(document, 'input,select').filter(node => !node.closest('table,.el-pagination,' + popupSelector)
      && !dialog?.contains(node) && !node.matches('[type="hidden"],[type="password"],[type="button"],[type="submit"],[type="file"]'))
      .map(node => [node.tagName, node.name, node.type, node.value, node.checked]);
    return JSON.stringify([location.href, account, pages[0], filters]);
  }

  function parentIdentity(marker) {
    const text = content(marker.closest('td,th'));
    const longIds = text.match(/\b\d{16,24}\b/g) ?? [];
    const id = text.match(/(?:订单编号|订单号)\s*[:：]?\s*([A-Za-z0-9_-]{8,50})(?![A-Za-z0-9_-])/)?.[1]
      ?? (longIds.length === 1 ? longIds[0] : '');
    const clipboard = marker.closest('[data-clipboard-text]')?.getAttribute('data-clipboard-text');
    const shop = text.match(/(?:TikTok|Shopee|Lazada|AliExpress|Temu|Shein|Amazon)[_-][^\s|，,]{1,140}/i)?.[0]
      ?? text.match(/(?:店铺名称|店铺)\s*[:：]\s*(.{1,100}?)(?=\s+[\d￥¥]|[，,|]|$)/)?.[1] ?? '';
    if (!id || clipboard && clipboard !== id) fail('父订单编号与原生复制标记不一致');
    return {id, shop};
  }

  function cellAt(row, index) {
    let column = 0;
    return Array.from(row.cells).find(cell => {
      const start = column;
      column += cell.colSpan || 1;
      return start === index && column === start + 1;
    });
  }

  function verifyChild(row, line, headings) {
    const product = exact(markers(row, '复制商品ID'))?.closest('td,th');
    if (!visible(row) || !row.matches('tr.dropDiv') || !line || !product ||
        product !== cellAt(row, headings.indexOf('商品信息')) || row.getAttribute('data-moid') !== (line.nativeChild ?? null)) fail(changed);
    const title = content(find(product, 'a').find(link => content(link) && !/^(?:复制|修改|查看|原订单)/.test(content(link))));
    const text = content(product);
    const details = text.slice(text.indexOf(title) + title.length);
    const ids = Array.from(details.matchAll(/(SKU|商品)\s*ID\s*[:：]/gi));
    if (!title || ids.length !== 2 || ids[0][1].toUpperCase() === ids[1][1].toUpperCase() ||
        normalize(details.slice(0, ids[0].index)) !== line.attributes) fail(changed);
    for (const [i, field] of ids.entries()) {
      const value = details.slice(field.index + field[0].length, ids[i + 1]?.index).trim();
      if (value !== (field[1] === '商品' ? line.productId : line.skuId)) fail(changed);
    }
    const label = /^\s*SKU\s*ID\s*[:：]\s*/i;
    for (const span of find(product, 'span').filter(node => label.test(content(node)))) {
      const full = span.getAttribute('title')?.replace(label, '').trim();
      if (full && full !== line.skuId || span.innerText.replace(label, '').trim() !== line.skuId) fail(changed);
    }
    const field = exact(find(product, 'input[type="text"],input:not([type])')
      .filter(node => !node.matches('[role="spinbutton"],[inputmode="numeric"]')));
    const quantity = cellAt(row, headings.indexOf('数量'));
    const count = quantity && exact(find(quantity, 'input[type="number"],[role="spinbutton"]'));
    const raw = count?.value ?? count?.getAttribute('aria-valuenow');
    if (field?.value !== line.code || !/^\d+$/.test(raw) || Number(raw) !== line.quantity) fail(changed);
  }

  // Match the V6 reader's icon-bound notes only. Buyer profile text must not
  // leave this cell or become part of an error message.
  function collectNotes(row, index, notes) {
    const cell = cellAt(row, index);
    if (!cell) return;
    const icons = new Map();
    for (const icon of find(cell, 'i,span,svg,img,.fa,.glyphicon,[role="img"],[data-icon],[aria-label],[title],[alt],[data-original-title]')) {
      if (icon.closest('tr') !== row) continue;
      const names = ['title','alt','aria-label','data-original-title'].map(key => normalize(icon.getAttribute(key)));
      const glyph = icon.firstChild?.nodeType === Node.TEXT_NODE ? icon.firstChild.data.trimStart()[0] : '';
      if (icon.matches('.fa-flag,.fa-flag-o,.glyphicon-flag,[data-icon="flag"]') || glyph === '\uF024'
          || names.some(name => /^(?:旗标备注|卖家备注|订单备注|红旗)$/.test(name))) icons.set(icon, 'flag');
      else if (icon.matches('.fa-comment,.fa-commenting,.fa-comment-dots,.fa-commenting-o,.glyphicon-comment,[data-icon="comment-dots"]')
          || ['\uF075','\uF27A','\uF4AD'].includes(glyph) || names.includes('买家留言')) icons.set(icon, 'buyer');
    }
    for (const [icon, kind] of icons) {
      let text = icon.matches('i,span') && !icon.children.length ? icon.innerText.replace(/[\uE000-\uF8FF]/gu, '') : '';
      for (let next = icon.nextSibling; next; next = next.nextSibling) {
        if (next.nodeType === Node.TEXT_NODE) { text += next.nodeValue; continue; }
        if (next.nodeType !== Node.ELEMENT_NODE) continue;
        if (!next.matches('span,b,strong,em,small') || !visible(next) || !getComputedStyle(next).display.startsWith('inline')
            || next.querySelector('i,svg,img,a,input,button,br,[role="img"],[data-icon]') || icons.has(next)) break;
        text += next.innerText;
      }
      text = text.trim();
      if (text && !notes.some(note => note.kind === kind && note.text === text)) notes.push({kind, text});
    }
  }

  function parentBox(row, marker, id) {
    const box = exact(all(row, 'input[type="checkbox"]').filter(node => node.closest('tr') === row));
    if (!visible(box) || box.closest(blocked + ',a,button,[role="link"]') ||
        box.checkVisibility?.({checkOpacity:true}) === false || box.indeterminate ||
        (/^\d{16,24}$/.test(box.value) && box.value !== id)) fail(ambiguous);
    if (row.matches('tr.vm.bg-muted.small-tr.tr-top')) {
      const cell = marker.closest('td,th');
      if (box.value !== id || exact(all(cell, 'label.cp > input[type="checkbox"]')) !== box) fail(ambiguous);
    }
    return box;
  }

  function readTarget(root) {
    const listings = find(root, 'table.table.table-condensed.table-responsive').flatMap(table =>
      Array.from(table.rows).filter(visible).map(row => ({table, headings:Array.from(row.cells).map(content)}))
        .filter(({headings}) => ['商品信息', '数量', '订单状态'].every(name =>
          headings.includes(name) && headings.indexOf(name) === headings.lastIndexOf(name))));
    const listing = exact(listings);
    if (!listing) fail('未能定位唯一的多鸿订单表');
    const {table, headings} = listing;
    const buyer = headings.indexOf('买家信息');
    const notes = [], children = [], parents = new Set();
    let target, active = false;
    for (const row of table.rows) {
      const handles = markers(row, '复制订单号');
      if (handles.length) {
        const marker = exact(handles);
        if (!marker) fail(ambiguous);
        const {id, shop} = parentIdentity(marker);
        if (parents.has(id)) fail('订单号在当前列表中重复');
        parents.add(id);
        active = id === order.id;
        if (active) {
          if (shop !== order.shop) fail('父订单所属店铺已变化');
          const paid = exact(find(row, 'button').filter(node => node.closest('tr') === row && content(node) === '已付款'));
          if (!paid || find(row, 'button,span,[role="status"]').some(node => node.closest('tr') === row &&
              /^(?:待付款|已退款|退款中|部分退款|交易关闭|已取消|推送中|已推工厂|已发货|已完成)$/.test(content(node)))) {
            fail('无法确认父订单仍为已付款');
          }
          target = {box:parentBox(row, marker, id), marker, table};
        }
      }
      if (!active) continue;
      collectNotes(row, buyer, notes);
      const wrappers = all(row, ':scope > td[colspan] > div.box-body.no-padding > table');
      const rows = wrappers.flatMap(wrapper => all(wrapper, ':scope > tbody > tr'));
      if (wrappers.length > 1 || all(row, 'tr').some(child => !rows.includes(child))
          || markers(row, '复制商品ID').length) fail(changed);
      for (const child of rows) {
        verifyChild(child, order.lines[children.length], headings);
        collectNotes(child, buyer, notes);
        children.push(child);
      }
    }
    if (!target || children.length !== order.lines.length) fail(changed);
    if (parents.has(target.box.value) && target.box.value !== order.id) fail(ambiguous);
    if (keyed) {
      const nativeIds = all(table, 'tr[data-moid]').map(row => row.getAttribute('data-moid'));
      if (order.lines.some(line => nativeIds.filter(id => id === line.nativeChild).length !== 1)) fail(changed);
    }
    if (notes.length !== order.notes.length ||
        notes.some((note, i) => note.kind !== order.notes[i].kind || note.text !== order.notes[i].text)) {
      fail('订单备注或买家留言已变化，请重新核对');
    }
    return target;
  }

  function popups() {
    const nodes = find(document, dialogSelector);
    return nodes.filter(node => !nodes.some(other => other !== node && node.contains(other)));
  }

  function checkSelection(root, target, mustBeChecked) {
    const {box, table} = target;
    if (mustBeChecked && !box.checked) fail(ambiguous);
    for (const other of all(table, 'input[type="checkbox"],[role="checkbox"],[aria-checked],[aria-selected="true"],.is-checked,.is-indeterminate')) {
      if (other === box || (other.contains(box) && box.checked)) continue;
      if (selected(other) || other.matches('[aria-selected="true"],.is-checked,.is-indeterminate')) fail(ambiguous);
    }
    const counts = new Set();
    // The native pagination link wraps the count and several controls. Its
    // twelve children exceed the generic small-label scan below.
    const pagination = find(root, 'div.pagenate.clearfix > ul.pagination.pull-left > li.page-item.m-l-md > a');
    const labels = find(root, 'span,div,label,p,strong,small,li,b,em').filter(node => node.children.length <= 8);
    for (const node of [...pagination, ...labels]) {
      if (node.closest('table,' + dialogSelector)) continue;
      const text = content(node);
      if (text.length > 160 && !pagination.includes(node)) continue;
      for (const match of text.matchAll(/已选(?:中|择)?\s*[:：]?\s*([\d,]+)\s*(?:[笔条张个]?订单|单|条记录)/gu)) {
        counts.add(Number(match[1].replaceAll(',', '')));
      }
    }
    if ([...counts].some(count => count !== Number(box.checked))) fail(ambiguous);
    return counts.has(1);
  }

  function action(root, labels, outside = false) {
    // V6's footer uses an authorization-class div, not a semantic button.
    // Keep this exception local to the observed footer and exact push label.
    const footer = outside ? find(root, ':scope > div.footer.fixed.footer-toolbox.df.animated.bounce.fadeInUp > div.auth_订单管理_订单推送.cp.bg-danger.m-r-sm') : [];
    const controls = new Set([...find(root, 'button,a,[role="button"]'), ...footer]);
    const node = exact([...controls].filter(button =>
      labels.includes(content(button)) && (!outside || !button.closest('table,' + dialogSelector))));
    if (!node || node.closest(blocked) || node.checkVisibility?.({checkOpacity:true}) === false ||
        normalize(node.textContent) !== content(node) ||
        node.querySelector('button,a,input,select,textarea,[role="button"]') ||
        node.parentElement?.closest('a,button,[role="button"]') ||
        ['aria-label','title'].some(key => node.getAttribute(key) && normalize(node.getAttribute(key)) !== content(node))) return null;
    if (footer.includes(node)) {
      const style = getComputedStyle(node);
      return node.textContent.trim() === '订单推送' && style.cursor === 'pointer' && style.pointerEvents !== 'none'
        && !node.closest('form') ? node : null;
    }
    if (node.matches('button')) return !node.form || node.type === 'button' ? node : null;
    if (node.matches('a')) return !node.hasAttribute('href') && !node.hasAttribute('download') && !node.target ? node : null;
    return !node.closest('form') ? node : null;
  }

  function inspect(mustBeChecked = false) {
    if (viewKey() !== originalView) fail(invalidView);
    const layers = popups();
    if ((dialog ? exact(layers) !== dialog : layers.length) ||
        find(document, '.el-loading-mask,.layui-layer-loading,[aria-busy="true"],.ant-spin-spinning,.loading-mask').length) {
      fail('多鸿页面正在加载或存在其他弹窗，请先处理');
    }
    const root = exact(find(document, '#orderV2'));
    const target = readTarget(root);
    const counted = checkSelection(root, target, mustBeChecked);
    return {...target, root, counted};
  }

  function splitOptions(layer) {
    const boxes = all(layer, 'input[type="checkbox"]');
    if (boxes.length !== 2) return null;
    const labels = boxes.map(box => exact(Array.from(box.labels ?? []).filter(label => layer.contains(label) && visible(label))));
    if (labels.some((label, i) => !label || label.control !== boxes[i])) return null;
    if (labels.map(content).sort().join('|') !== ['拆单推送', '多工厂拆单推送'].sort().join('|')) return null;
    return {boxes, labels};
  }

  function confirmAction(layer, counted) {
    const options = splitOptions(layer);
    if (!options) fail('未能核对拆单推送和多工厂拆单推送选项');
    const {boxes, labels} = options;
    if (boxes.some((box, i) => selected(box) || box.closest('.is-checked,.is-indeterminate,[aria-checked="true"],[aria-checked="mixed"]')
        || selected(labels[i]) || labels[i].querySelector('.is-checked,.is-indeterminate,[aria-checked="true"],[aria-checked="mixed"]'))) {
      fail('多鸿已勾选拆单推送或多工厂拆单推送，请人工核对');
    }
    const text = content(layer);
    const references = Array.from(text.matchAll(/(?:订单号|订单编号|订单\s*ID)\s*[:：]?\s*([A-Za-z0-9_-]+)/gi), m => m[1]);
    references.push(...(text.match(/\b\d{16,24}\b/g) ?? []));
    const totals = Array.from(text.matchAll(/([\d,]+)\s*(?:[笔条张个]?订单|单(?!号)|条记录)/gu), m => Number(m[1].replaceAll(',', '')));
    if (references.some(id => id !== order.id) || totals.some(count => count !== 1) ||
        /(?:订单号|订单编号|订单\s*ID)\s*[:：]?\s*[A-Za-z0-9_-]+\s*[,，、/]\s*[A-Za-z0-9_-]{8,50}/i.test(text) ||
        (!references.includes(order.id) && !counted && !totals.includes(1)) ||
        /全部|所有|全选|跨页|其他订单|其它订单|批量|云仓/.test(text) ||
        find(layer, 'input:not([type="checkbox"]),select,textarea,[contenteditable="true"],iframe').length) {
      fail('推送确认范围与目标父订单不符');
    }
    const confirm = action(layer, ['确定','确认','确认推送']);
    if (!confirm) fail('未找到唯一且可用的推送确认按钮');
    return confirm;
  }

  function validLine(line) {
    return typeof line?.productId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(line.productId) &&
      (line.nativeChild == null || typeof line.nativeChild === 'string' && /^[A-Za-z0-9_.-]{1,160}$/.test(line.nativeChild)) &&
      typeof line.skuId === 'string' && line.skuId && line.skuId === normalize(line.skuId) &&
      !/[\p{Cc}\p{Cf}\uFFFD…⋯]|\.{3,}/u.test(line.skuId) && !line.skuIssue &&
      typeof line.attributes === 'string' && line.attributes.trim() &&
      Number.isSafeInteger(line.quantity) && line.quantity > 0 && typeof line.code === 'string' && line.code.trim();
  }

  // Undo only this invocation's selection, on the same document and parent.
  function restoreSelection() {
    if (!owned?.box?.checked) return true;
    const {box, marker} = owned;
    if (!visible(box) || !visible(marker) || viewKey() !== originalView || box.closest(blocked) ||
        box.closest('tr') !== marker.closest('tr') || popups().length) return false;
    const identity = parentIdentity(marker);
    if (identity.id !== order.id || identity.shop !== order.shop || parentBox(box.closest('tr'), marker, identity.id) !== box) return false;
    box.click();
    return !box.checked;
  }

  try {
    if (!['待审核','待推送'].includes(status) || order?.status !== '已付款' ||
        typeof order.id !== 'string' || !/^[A-Za-z0-9_-]{8,50}$/.test(order.id) ||
        typeof order.shop !== 'string' || !order.shop.trim() || !Array.isArray(order.notes) ||
        !Array.isArray(order.lines) || !order.lines.length || !order.lines.every(validLine) ||
        typeof salt !== 'string' || !/^[a-f0-9-]{36}$/.test(salt) ||
        typeof viewProof !== 'string' || !/^[a-f0-9]{64}$/.test(viewProof)) fail('订单、子单或页面凭据不完整');
    // Some V6 lists expose only index/iindex. The worker has checked moId in
    // each editor. Recheck the exact ordered rows here, never use a row index
    // to distinguish identical purchases or downgrade a previously keyed row.
    if (order.lines.some(line => (line.nativeChild != null) !== keyed)) fail('原生子单标识部分缺失，请核对整单');
    const identities = order.lines.map(line => keyed ? line.nativeChild :
      JSON.stringify([line.productId, line.skuId, normalize(line.attributes)]));
    if (new Set(identities).size !== identities.length) fail('原生子单无法唯一区分，请核对整单');
    originalView = viewKey();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + originalView));
    if (Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') !== viewProof) fail(invalidView);

    const initial = inspect();
    if (!initial.box.checked) {
      owned = initial;
      initial.box.click();
      await wait(120);
    }
    const before = inspect(true);
    if (before.box !== initial.box) fail(ambiguous);
    const send = action(before.root, ['订单推送'], true);
    if (!send) fail('未找到唯一且可用的「订单推送」按钮');
    opened = true;
    send.click();

    // Without an identifiable confirmation we cannot prove that the first
    // click was harmless. Never repeat it or infer success from the tab count.
    for (const delay of [150,350,1000,2500]) {
      if (popups().length) break;
      await wait(delay);
    }
    dialog = exact(popups());
    if (!dialog || !splitOptions(dialog)) fail('未识别唯一的多鸿推送确认窗');
    await wait(150);
    const current = inspect(true);
    if (current.box !== initial.box) fail(ambiguous);
    const confirm = confirmAction(dialog, current.counted);
    confirmed = true;
    confirm.click();
    return {outcome:'submitted'};
  } catch (error) {
    const detail = error instanceof NativeCheck ? error.message : '原生订单推送控件无法核对';
    try {
      if (opened && !confirmed && dialog && exact(popups()) === dialog && viewKey() === originalView && splitOptions(dialog)) {
        const cancel = action(dialog, ['取消']);
        if (cancel) {
          cancel.click();
          if (visible(dialog)) await wait(250);
          if (!visible(dialog)) opened = false;
        }
      }
      if (!opened && restoreSelection()) return {outcome:'unsent', detail};
    } catch { /* Keep uncertain operations pending even if the page closed. */ }
    return opened
      ? {outcome:'unknown', detail:detail + '，请核对原单结果，勿重复推送'}
      : {outcome:'unsent', detail:detail + '，请检查多鸿勾选状态'};
  }
}
