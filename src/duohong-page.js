// This function runs in the isolated world of the already-open order tab.
// Chrome serializes the function body, so its helpers stay inside it.
export async function readDuohongPage(command) {
  const origin = 'https://fx.obrase.com';
  const statuses = ['全部', '待审核', '待推送', '推送中', '推送失败', '已推工厂', '生产中', '已发货', '已完成', '已取消', '待推送云仓', '待入云仓', '已入云仓', '待确认', '售后完成'];
  const orderStatuses = new Set([...statuses.slice(1), '待付款', '已付款', '待发货', '已签收', '已退款', '退款中', '部分退款', '交易关闭', '交易成功']);
  const rowSelector = 'tr,[role="row"]';
  const tableSelector = 'table,[role="table"]';
  const markerSelector = '[title],[aria-label],[alt],[data-original-title],[data-tooltip]';
  const emptyMessage = /抱歉[，,]?\s*没有查询到相关的订单/;
  const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const countOf = value => {
    const text = normalize(value);
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
    const count = Number(text.replaceAll(',', ''));
    return Number.isSafeInteger(count) ? count : null;
  };
  const fail = code => ({ok: false, code});
  const visible = element => element.getClientRects().length > 0
    && !element.closest('[hidden],[inert],[aria-hidden="true"]')
    && getComputedStyle(element).visibility === 'visible';
  const find = (root, selector) => Array.from(root.querySelectorAll(selector)).filter(visible);
  const content = element => normalize(element?.innerText ?? element?.textContent);
  const route = () => window === window.top && location.origin === origin
    && location.pathname === '/hpiApp/web-shell/home2.html' && /^#\/orderV6(?:\?|$)/.test(location.hash);
  const busy = () => find(document, '.el-loading-mask,.layui-layer-loading,[aria-busy="true"],.ant-spin-spinning,.loading-mask').length > 0;
  const overlay = () => find(document, '[aria-modal="true"],dialog[open],.el-dialog__wrapper,.layui-layer-dialog,.layui-layer-iframe,.modal.show').length > 0;
  const nativeRoot = document.getElementById('orderV2');

  function markers(root, label) {
    const nodes = find(root, markerSelector).filter(element => Array.from(element.attributes)
      .some(attribute => normalize(attribute.value) === label));
    return nodes.filter(element => !nodes.some(other => other !== element && element.contains(other)));
  }

  function welcome() {
    const pattern = /欢迎您\s*[,，:：]?\s*([^,，:：\s]{1,80})\s*公司\s*id\s*[:：]\s*(\d+)/i;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let identity = null;
    while (walker.nextNode()) {
      if (!walker.currentNode.nodeValue.includes('欢迎您')) continue;
      let element = walker.currentNode.parentElement;
      for (let level = 0; element && element !== document.body && level < 5; level++, element = element.parentElement) {
        if (!visible(element) || element.closest(tableSelector)) continue;
        const text = content(element);
        if (text.length > 300) break;
        const match = text.match(pattern);
        if (!match) continue;
        if (identity && (identity[0] !== match[1] || identity[1] !== match[2])) return null;
        identity = [match[1], match[2]];
        break;
      }
    }
    return identity;
  }

  function currentStatus() {
    const tabSelector = '[role="tab"],button,a,[onclick],li,span,div';
    const statusNamed = text => statuses.find(label => new RegExp('^' + label + '\\s*[（(]?\\s*\\d*\\s*[）)]?$').test(text));
    const statusOf = element => statusNamed(content(element));
    const nativeGroups = nativeRoot ? find(nativeRoot, 'div.btn-group.statusTab.status-wp') : [];
    if (nativeGroups.length) {
      if (nativeGroups.length !== 1) return null;
      const labels = find(nativeGroups[0], ':scope > label.btn.btn-default');
      const candidates = labels.map(label => ({
        label,
        status: statusNamed(normalize(content(label).replaceAll('\uF059', '')))
      }));
      const selected = candidates.filter(({label}) => label.matches('.active'));
      if (!candidates.some(item => item.status === '待审核') || !candidates.some(item => item.status === '待推送')
        || selected.length !== 1 || !selected[0].status || !selected[0].label.matches('.buttons_bgc')) return null;
      const controls = new Map();
      for (const {label, status} of candidates) {
        if (status && candidates.filter(item => item.status === status).length === 1 && safeStatusControl(label))
          controls.set(status, label);
      }
      return {status: selected[0].status, statusOptions: candidates.filter(({status, label}) =>
        status && (label === selected[0].label || controls.has(status))).map(item => item.status), controls};
    }
    const active = element => element.matches('[aria-selected="true"],[aria-current="true"],.active,.selected,.current,.layui-this,.is-active,.ant-tabs-tab-active');
    const groups = new Set();
    const matches = [];
    for (const element of find(document, tabSelector)) {
      const group = element.parentElement;
      if (!group || groups.has(group) || content(element).length > 20 || !statusOf(element)) continue;
      groups.add(group);
      const peers = Array.from(group.children).filter(visible);
      const scopeLabels = new Set(peers.map(statusOf));
      if (!scopeLabels.has('待审核') || !scopeLabels.has('待推送')) continue;
      const selected = peers.filter(peer => statusOf(peer) && (
        active(peer) || Boolean(peer.querySelector('[aria-selected="true"],.active,.layui-this,.is-active'))
      ));
      if (selected.length > 1) return null;
      if (selected.length === 1) {
        matches.push(statusOf(selected[0]));
        continue;
      }
      const colored = peers.filter(peer => {
        const coloredNode = [peer, peer.firstElementChild].filter(Boolean).some(node => {
          const values = getComputedStyle(node).backgroundColor.match(/\d+(?:\.\d+)?/g)?.map(Number);
          return values?.[2] >= 100 && values[2] > values[0] + 30 && values[2] > values[1] + 15 && values[3] !== 0;
        });
        return statusOf(peer) && coloredNode;
      });
      if (colored.length === 1) matches.push(statusOf(colored[0]));
    }
    return matches.length === 1 ? {status: matches[0], statusOptions: [matches[0]], controls: new Map()} : null;
  }

  function safeStatusControl(label) {
    const group = label.parentElement;
    if (!nativeRoot?.contains(group) || !group.matches('div.btn-group.statusTab.status-wp')
      || !label.matches('label.btn.btn-default') || !visible(label)
      || label.closest('a,button,[disabled],[aria-disabled="true"],.disabled,.is-disabled')
      || label.checkVisibility?.({checkOpacity: true}) === false
      || label.querySelector('a,button,select,textarea,input:not([type="radio"])')) return false;
    const control = label.control;
    return !control || (control.matches('input[type="radio"]:enabled') && group.contains(control));
  }

  function pageControls(table) {
    const prev = '.btn-prev,.layui-laypage-prev,.ant-pagination-prev,[aria-label="上一页"],[title="上一页"],[aria-label="Previous page"],[title="Previous page"]';
    const next = '.btn-next,.layui-laypage-next,.ant-pagination-next,[aria-label="下一页"],[title="下一页"],[aria-label="Next page"],[title="Next page"]';
    const number = '[aria-current="page"],.number.active,.pagination .active,.el-pager .active,.layui-laypage-curr,.ant-pagination-item-active';
    const groups = find(document, '.el-pagination,.pagination,.layui-laypage,.ant-pagination,[aria-label="分页"]');
    const nativePager = group => table && nativeRoot?.contains(table.root) && nativeRoot.contains(group)
      && group.matches('div.pull-right.el-pagination.is-background')
      && !group.contains(table.root) && !table.root.contains(group)
      && find(group, ':scope > ul.el-pager').length === 1;
    const controls = [];
    for (const group of groups) {
      const buttons = selector => {
        const nodes = find(group, selector).filter(node => node.matches('button,a,[role="button"]:not(li),li.ant-pagination-prev,li.ant-pagination-next'));
        return nodes.filter(node => !nodes.some(other => other !== node && node.contains(other)));
      };
      const previous = buttons(prev);
      const nextButtons = buttons(next);
      const pages = find(group, number).map(content).filter(value => /^\d+$/.test(value));
      if (new Set(pages).size > 1 || previous.length > 1 || nextButtons.length > 1) return {page: null};
      const page = countOf(pages[0]);
      if (nativePager(group) || (page > 0 && (previous.length || nextButtons.length)))
        controls.push({group, page, previousButton: previous[0], nextButton: nextButtons[0]});
    }
    if (controls.length === 2 && controls.every(({group}) => nativePager(group))) {
      const [upper, lower] = controls;
      const precedes = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (precedes(upper.group, table.root) && precedes(table.root, lower.group)) {
        if (!upper.page || upper.page !== lower.page) return {page: null, pending: true};
        const safeMirror = ({previousButton, nextButton}) =>
          previousButton?.matches('button.btn-prev') && nextButton?.matches('button.btn-next')
          && safePageControl(previousButton, true) && safePageControl(nextButton, true);
        if (!controls.every(safeMirror)) return {page: upper.page};
        if (safePageControl(upper.previousButton) !== safePageControl(lower.previousButton)
          || safePageControl(upper.nextButton) !== safePageControl(lower.nextButton)) return {page: null, pending: true};
        return upper;
      }
    }
    if (!controls.length || new Set(controls.map(control => control.page)).size > 1) return {page: null};
    const [{page}] = controls;
    const uniqueControl = key => {
      const nodes = new Set(controls.map(control => control[key]).filter(Boolean));
      return nodes.size === 1 ? nodes.values().next().value : undefined;
    };
    return {page, previousButton: uniqueControl('previousButton'), nextButton: uniqueControl('nextButton')};
  }

  function safePageControl(control, allowDisabled = false) {
    if (!control?.isConnected || !visible(control) || control.checkVisibility?.({checkOpacity: true}) === false
      || (!allowDisabled && control.closest(':disabled,[aria-disabled="true"],.disabled,.is-disabled'))) return false;
    if (control.matches('button')) return !control.form || control.type === 'button';
    if (control.matches('a')) {
      if (control.hasAttribute('download') || (control.target && control.target !== '_self')) return false;
      return !control.hasAttribute('href') || control.href === location.href;
    }
    if (control.matches('li.ant-pagination-prev,li.ant-pagination-next')) {
      const children = find(control, 'button');
      return children.length === 1 && safePageControl(children[0], allowDisabled) && !control.querySelector('a,input');
    }
    return control.matches('[role="button"]') && !control.closest('a,button,form') && !control.querySelector('a,button,input');
  }

  function totals() {
    const pattern = /总共\s*([\d,]+)\s*页\s*[,，]?\s*([\d,]+)\s*条记录/;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.nodeValue.includes('总共')) continue;
      let node = walker.currentNode.parentElement;
      for (let level = 0; node && node !== document.body && level < 5; level++, node = node.parentElement) {
        if (!visible(node)) continue;
        const text = content(node);
        if (text.length > 350) break;
        const match = text.match(pattern);
        if (!match) continue;
        const panel = node.closest('li,.el-pagination,.pagination') ?? node;
        const size = find(panel, 'select,input[readonly]').find(element => /^\d+(?:\s*条\/页)?$/.test(normalize(element.value)));
        const pageSize = countOf(size?.value?.match(/^\d+/)?.[0]
          ?? text.match(/每页\s*(\d+)\s*条/)?.[1]) || null;
        return {pages: countOf(match[1]), total: countOf(match[2]), pageSize};
      }
    }
    return {pages: null, total: null, pageSize: null};
  }

  function listRoot() {
    const candidates = find(document, tableSelector).map(table => {
      const header = find(table, rowSelector).find(row => {
        const labels = Array.from(row.children).map(content);
        return ['商品信息', '数量', '订单状态'].every(label => labels.includes(label));
      });
      if (!header) return null;
      const root = table.closest('.el-table,.ant-table') ?? table;
      const labels = Array.from(header.children).map(content);
      return {root, indexes: {product: labels.indexOf('商品信息'), quantity: labels.indexOf('数量'), status: labels.indexOf('订单状态'),
        buyer: labels.indexOf('买家信息') === labels.lastIndexOf('买家信息') ? labels.indexOf('买家信息') : -1}};
    }).filter(Boolean);
    return new Set(candidates.map(candidate => candidate.root)).size === 1 ? candidates[0] : null;
  }

  function orderHeader(cell, marker) {
    const text = content(cell);
    const rawId = normalize(marker?.closest('[data-clipboard-text]')?.getAttribute('data-clipboard-text'));
    const firstId = text.match(/(?:订单编号|订单号)\s*[:：]?\s*([A-Za-z0-9_-]{8,50})/)?.[1];
    const longIds = text.match(/\b\d{16,24}\b/g) ?? [];
    const visibleId = firstId ?? (longIds.length === 1 ? longIds[0] : '');
    if (rawId && (!/^[A-Za-z0-9_-]{8,50}$/.test(rawId) || (visibleId && visibleId !== rawId))) return null;
    const id = rawId || visibleId;
    const shop = text.match(/(?:TikTok|Shopee|Lazada|AliExpress|Temu|Shein|Amazon)[_-][^\s|，,]{1,140}/i)?.[0]
      ?? text.match(/(?:店铺名称|店铺)\s*[:：]\s*(.{1,100}?)(?=\s+[\d￥¥]|[，,|]|$)/)?.[1] ?? '';
    return id && (marker || firstId || shop) ? {id, shop, status: '', notes: [], lines: []} : null;
  }

  function lineScopes(cell) {
    return markers(cell, '复制商品ID').map(marker => {
      let scope = marker.parentElement;
      while (scope && scope !== cell) {
        if (markers(scope, '复制商品ID').length !== 1) return null;
        if (find(scope, 'a').some(link => content(link).length > 5) && /商品\s*ID\s*[:：]/i.test(content(scope))) return scope;
        scope = scope.parentElement;
      }
      return markers(cell, '复制商品ID').length === 1 ? cell : null;
    });
  }

  function productImage(scope, productCell, row, titleLink, single) {
    function imageUrl(value) {
      if (!value || value.length > 4096) return '';
      try {
        const url = new URL(value, origin);
        const cdn = /(?:^|\.)(?:ibyteimg\.com|tiktokcdn(?:-us|-eu)?\.com)$/.test(url.hostname);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash
          && (cdn || url.origin === origin) ? url.href : '';
      } catch {
        return '';
      }
    }

    function imagesIn(root, beforeTitle) {
      const urls = new Set();
      for (const element of find(root, 'img,[style*="background" i]')) {
        if (element.closest(rowSelector) !== row || (beforeTitle && !(element.compareDocumentPosition(titleLink) & Node.DOCUMENT_POSITION_FOLLOWING))) continue;
        const {width, height} = element.getBoundingClientRect();
        if (width < 24 || height < 24 || /复制|修改|删除|调整|赠品/.test((element.title || '') + (element.getAttribute('alt') || ''))) continue;
        const background = element instanceof HTMLImageElement
          ? ''
          : getComputedStyle(element).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
        const sources = [element.currentSrc, element.getAttribute('src'), element.getAttribute('data-src'), background];
        const image = sources.map(imageUrl).find(Boolean);
        if (image) urls.add(image);
      }
      return urls;
    }

    const local = imagesIn(scope, false);
    if (local.size) return local.size === 1 ? [...local][0] : '';
    if (!single) return '';
    // In V6 the SKU/title container can be a sibling of the thumbnail.
    // Expand only inside the same native child, even if its SKU repeats.
    const inCell = imagesIn(productCell, false);
    if (inCell.size) return inCell.size === 1 ? [...inCell][0] : '';
    const inRow = imagesIn(row, true);
    return inRow.size === 1 ? [...inRow][0] : '';
  }

  // Adjacent native spans are rendered as "SKUID:…商品ID:…". A character
  // whitelist or a fixed-length match could turn half a new SKU into an old
  // numeric SKU. Use the actual field boundaries and keep unreadable rows.
  function identifiers(scope, details) {
    const fields = Array.from(details.matchAll(/(SKU|商品)\s*ID\s*[:：]/gi));
    const sku = fields.find(field => field[1].toUpperCase() === 'SKU');
    const product = fields.find(field => field[1] === '商品');
    if (!product || fields.length !== (sku ? 2 : 1)) return null;
    const value = field => details.slice(field.index + field[0].length, fields[fields.indexOf(field) + 1]?.index).trim();
    const productId = value(product);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(productId)) return null;
    const attributes = normalize(details.slice(0, fields[0].index));
    const skuText = sku ? value(sku) : '';
    const label = /^\s*SKU\s*ID\s*[:：]\s*/i;
    const span = sku && find(scope, 'span').find(node => label.test(content(node))
      && content(node).replace(label, '') === skuText);
    const skuRaw = span ? String(span.innerText ?? span.textContent).replace(label, '').trim() : skuText;
    const alternate = span?.getAttribute('title')?.replace(label, '').trim();
    let skuIssue = '';
    if (!skuRaw) skuIssue = 'missing';
    else if (/\.{3,}|[…⋯]/u.test(skuRaw)) skuIssue = 'truncated';
    else if (alternate && alternate !== skuRaw) skuIssue = 'conflict';
    else if (/[\p{Cc}\p{Cf}\uFFFD]/u.test(skuRaw) || normalize(skuRaw) !== skuRaw) skuIssue = 'invalid';
    return {productId, attributes, ...(skuIssue ? {skuId: '', skuRaw, skuIssue} : {skuId: skuRaw})};
  }

  function product(scope, productCell, row, quantityCell, single) {
    const text = content(scope);
    const links = find(scope, 'a').filter(link => {
      const label = content(link);
      return label && !/^(?:复制|修改|查看|原订单)/.test(label);
    });
    const titleLink = links[0];
    const title = content(titleLink);
    if (!title) return null;
    const details = text.slice(text.indexOf(title) + title.length);
    const ids = identifiers(scope, details);
    if (!ids) return null;
    const codeFields = find(scope, 'input[type="text"],input:not([type])').filter(field => !field.matches('[role="spinbutton"],[inputmode="numeric"]'));
    const code = codeFields.length === 1 ? String(codeFields[0].value) : '';
    const quantityScope = single ? quantityCell ?? row : scope;
    const controls = find(quantityScope, 'input[type="number"],[role="spinbutton"]');
    const rawQuantity = controls.length === 1 ? controls[0].value ?? controls[0].getAttribute('aria-valuenow') : content(quantityScope);
    const quantity = countOf(rawQuantity);
    const image = productImage(scope, productCell, row, titleLink, single);
    return {...ids, title: title.slice(0, 500), code, quantity, image};
  }

  function collectOrderNotes(order, cell, row) {
    const flag = '.fa-flag,.fa-flag-o,.glyphicon-flag,[data-icon="flag"]';
    const message = '.fa-comment,.fa-commenting,.fa-comment-dots,.fa-commenting-o,.glyphicon-comment,[data-icon="comment-dots"]';
    const icons = new Map();
    for (const icon of find(cell, 'i,span,svg,img,.fa,.glyphicon,[role="img"],[data-icon],[aria-label],[title],[alt],[data-original-title]')) {
      if (icon.closest(rowSelector) !== row) continue;
      const labels = ['title', 'alt', 'aria-label', 'data-original-title'].map(key => normalize(icon.getAttribute(key)));
      const glyph = icon.firstChild?.nodeType === Node.TEXT_NODE ? icon.firstChild.data.trimStart()[0] : '';
      if (icon.matches(flag) || glyph === '\uF024' || labels.some(label => /^(?:旗标备注|卖家备注|订单备注|红旗)$/u.test(label))) icons.set(icon, 'flag');
      else if (icon.matches(message) || ['\uF075', '\uF27A', '\uF4AD'].includes(glyph)
        || labels.some(label => label === '买家留言')) icons.set(icon, 'buyer');
    }
    for (const [icon, kind] of icons) {
      // Only text on this icon's own line may leave the native buyer-information cell.
      // In particular, never fall back to a parent div, an address tooltip or the cell text.
      const parts = [icon.matches('i,span') && !icon.children.length ? icon.innerText.replace(/[\uE000-\uF8FF]/gu, '') : ''];
      for (let sibling = icon.nextSibling; sibling; sibling = sibling.nextSibling) {
        if (sibling.nodeType === Node.TEXT_NODE) { parts.push(sibling.nodeValue); continue; }
        if (sibling.nodeType !== Node.ELEMENT_NODE) continue;
        if (!sibling.matches('span,b,strong,em,small') || !visible(sibling) || !getComputedStyle(sibling).display.startsWith('inline')
          || sibling.querySelector('i,svg,img,a,input,button,br,[role="img"],[data-icon]') || icons.has(sibling)) break;
        parts.push(sibling.innerText);
      }
      const text = parts.join('').trim();
      if (text && !order.notes.some(note => note.kind === kind && note.text === text)) order.notes.push({kind, text});
    }
  }

  function ordersFrom(table) {
    const {root, indexes} = table;
    const nativeTable = nativeRoot?.contains(root) && root.matches('table.table.table-condensed.table-responsive');
    const nativeChildTable = ':scope > td[colspan] > div.box-body.no-padding > table';
    const orders = [];
    let current;
    for (const row of find(root, rowSelector)) {
      if (row.closest('.el-table__fixed,.el-table__fixed-right,.ant-table-fixed-left,.ant-table-fixed-right')) continue;
      const cells = Array.from(row.children);
      let column = 0;
      const columns = cells.map(cell => {
        const start = column;
        column += cell.colSpan || 1;
        return {cell, start, end: column};
      });
      const cellAt = index => columns.find(item => item.start <= index && item.end > index);
      const buyer = cellAt(indexes.buyer);
      if (nativeTable) {
        const wrapper = row.parentElement.closest('tr');
        if (wrapper && root.contains(wrapper)) {
          if (!Array.from(wrapper.querySelectorAll(nativeChildTable + ' > tbody > tr.dropDiv')).includes(row)) continue;
        } else {
          const nested = find(row, nativeChildTable);
          if (nested.length) {
            const children = find(nested[0], ':scope > tbody > tr');
            if (nested.length !== 1 || !children.length || children.some(child => !child.matches('tr.dropDiv'))
              || nested[0].querySelectorAll(':scope > tbody > tr.dropDiv').length !== children.length
              || markers(row, '复制订单号').length
              || markers(row, '复制商品ID').some(marker => !children.includes(marker.closest('tr')))) return null;
            // The native wrapper and its child rows expose the same product markers.
            if (current && buyer?.end === buyer?.start + 1) collectOrderNotes(current, buyer.cell, row);
            continue;
          }
        }
      }
      const handles = markers(row, '复制订单号');
      if (handles.length) {
        if (handles.length !== 1 || (current && !current.lines.length)) return null;
        current = orderHeader(handles[0].closest('td,th,[role="cell"]') ?? row, handles[0]);
        if (!current) return null;
        orders.push(current);
      }
      if (current && buyer && buyer.end === buyer.start + 1) collectOrderNotes(current, buyer.cell, row);
      const statusCell = cellAt(indexes.status);
      if (current && !current.status && statusCell?.end === statusCell?.start + 1) {
        const candidates = [statusCell.cell, ...find(statusCell.cell, 'button,[role="status"],span')];
        const labels = new Set(candidates.map(content).filter(label => orderStatuses.has(label)));
        if (labels.size === 1) [current.status] = labels;
      }
      if (handles.length && !current.status && nativeTable) {
        const labels = new Set(find(row, 'button').filter(node => node.closest(rowSelector) === row)
          .map(content).filter(label => orderStatuses.has(label)));
        if (labels.size === 1) [current.status] = labels;
      }
      const marked = markers(row, '复制商品ID');
      const productCell = cellAt(indexes.product)?.cell;
      const detailText = content(productCell);
      const skuLabels = detailText.match(/SKU\s*ID\s*[:：]/gi) ?? [];
      const productLabels = detailText.match(/商品\s*ID\s*[:：]/gi) ?? [];
      if (skuLabels.length > marked.length || productLabels.length !== marked.length
        || (nativeTable && row.matches('tr.dropDiv') && marked.length !== 1)) return null;
      if (!handles.length && !marked.length && cells.some(cell => cell !== buyer?.cell && orderHeader(cell))) return null;
      if (!marked.length) continue;
      if (!current || !productCell || !marked.every(marker => productCell.contains(marker))) return null;
      const scopes = lineScopes(productCell);
      if (scopes.length !== marked.length || scopes.some(scope => !scope)) return null;
      const quantityCell = cellAt(indexes.quantity)?.cell;
      for (const scope of scopes) {
        const item = product(scope, productCell, row, quantityCell === productCell ? undefined : quantityCell, scopes.length === 1);
        if (!item) return null;
        // The worker alone receives native child IDs on internal model probes.
        // A repeated SKU cannot be chosen for a lookup by its row number alone.
        if ((command.modelBinding || command.deskBinding) && nativeTable && row.matches('tr.dropDiv')) {
          const key = row.getAttribute('data-moid');
          if (key) item.nativeChild = key;
        }
        current.lines.push(item);
      }
    }
    if (orders.some(order => !order.lines.length) || new Set(orders.map(order => order.id)).size !== orders.length) return null;
    return orders;
  }

  function read() {
    if (!route()) return fail('DUOHONG_SCOPE');
    if (find(document, 'input[type="password"]').length) return fail('DUOHONG_LOGIN');
    if (busy() || overlay()) return fail('DUOHONG_BUSY');
    const account = welcome();
    if (!account) return fail('DUOHONG_LOGIN');
    const tabs = currentStatus();
    if (!tabs) return fail('DUOHONG_PARSE');
    const {status, statusOptions} = tabs;
    const {pages, total, pageSize} = totals();
    const table = listRoot();
    const pager = pageControls(table);
    if (pager.pending) return fail('DUOHONG_BUSY');
    const orders = table ? ordersFrom(table) : [];
    if (!orders) return fail('DUOHONG_PARSE');
    if (!orders.length && !emptyMessage.test(content(document.body))) return fail('DUOHONG_PARSE');
    if (orders.length && (!table || pager.page === null || total === 0 || (pages !== null && pager.page > pages))) return fail('DUOHONG_PARSE');
    const filterFields = find(document, 'input,select').filter(element => !element.closest(
      tableSelector + ',.el-pagination,.pagination,.layui-laypage,.ant-pagination,[aria-label="分页"],[aria-modal="true"],dialog'
    ) && !element.matches('[type="hidden"],[type="password"],[type="button"],[type="submit"],[type="file"]'));
    const filterValue = element => [element.tagName, element.name, element.type, element.value, element.checked];
    const scopeKey = JSON.stringify([account, location.href, status, pageSize, filterFields.map(filterValue)]);
    const transitionKey = command.action === 'status' ? JSON.stringify([account, location.href,
      filterFields.filter(node => !node.closest('.statusTab.status-wp')).map(filterValue)]) : '';
    let modelView = '';
    if (command.modelBinding && nativeRoot && pager.page) {
      const productionFilters = find(document, 'input,select').filter(node => !node.closest(
        'table,.el-pagination,[aria-modal="true"],dialog[open],.el-dialog__wrapper,.layui-layer-dialog,.layui-layer-iframe,.modal.show'
      ) && !node.matches('[type="hidden"],[type="password"],[type="button"],[type="submit"],[type="file"]'))
        .map(node => [node.tagName, node.name, node.type, node.value, node.checked]);
      modelView = JSON.stringify([location.href, account, String(pager.page), productionFilters]);
    }
    // A verified empty first page may receive the first new order. Preserve
    // only an actual V6 page number and explicit zero total for the desk.
    const emptyFirst = command.deskBinding && nativeRoot && status === '待审核' &&
      pager.page === 1 && total === 0 && !orders.length;
    return {ok: true, accountKey: JSON.stringify(account), scopeKey, transitionKey, tabs, tableRoot: table?.root, pager, modelView, data: {status, statusOptions, page: orders.length || emptyFirst ? pager.page : null,
      pages: orders.length ? pages : null, total: orders.length ? total : 0,
      pageSize: orders.length ? pageSize : null, orders}};
  }

  const hash = async (scopeKey, salt = command.salt) => {
    const bytes = new TextEncoder().encode(salt + ':' + scopeKey);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
  };
  const orderKey = snapshot => JSON.stringify(snapshot.data.orders);
  let accountScope;
  const result = (snapshot, scope) => ({ok: true, data: {...snapshot.data, scope, accountScope}});
  const sleep = () => new Promise(resolve => setTimeout(resolve, 140));

  async function switchStatus(before) {
    const target = command.status;
    const control = before.tabs.controls.get(target);
    if (before.data.status === target || !control || !safeStatusControl(control) || overlay()) return fail('DUOHONG_STATUS');
    let rendered = false;
    const observer = new MutationObserver(records => {
      if (records.some(record => record.target.parentElement?.closest('tbody') || record.target.nodeName === 'TBODY')) rendered = true;
    });
    if (before.tableRoot) observer.observe(before.tableRoot, {subtree: true, childList: true, characterData: true});
    try {
      control.click();
      const deadline = Date.now() + 5600;
      let stable, stableSince;
      while (Date.now() < deadline) {
        await sleep();
        if (!route() || overlay()) return fail('DUOHONG_SCOPE');
        if (busy()) { rendered = true; stable = undefined; continue; }
        const after = read();
        if (!after.ok) {
          if (after.code === 'DUOHONG_LOGIN' || after.code === 'DUOHONG_SCOPE') return after;
          stable = undefined;
          continue;
        }
        if (after.transitionKey !== before.transitionKey || ![before.data.status, target].includes(after.data.status)) return fail('DUOHONG_SCOPE');
        const freshRows = before.tableRoot !== after.tableRoot || rendered || orderKey(before) !== orderKey(after);
        if (after.data.status !== target || !freshRows) { stable = undefined; continue; }
        const signature = JSON.stringify(after.data);
        if (signature !== stable) { stable = signature; stableSince = Date.now(); continue; }
        if (Date.now() - stableSince >= 350) {
          const scope = await hash(after.scopeKey);
          const check = read();
          if (!check.ok || check.scopeKey !== after.scopeKey || JSON.stringify(check.data) !== signature) return fail('DUOHONG_SCOPE');
          return result(check, scope);
        }
      }
      return fail('DUOHONG_STATUS');
    } finally {
      observer.disconnect();
    }
  }

  try {
    const initial = read();
    if (!initial.ok) return initial;
    if (!/^[a-f0-9-]{36}$/.test(command.accountSalt)) return fail('DUOHONG_SCOPE');
    accountScope = await hash(initial.accountKey, command.accountSalt);
    const scope = await hash(initial.scopeKey);
    // Chrome's scripting serialization can omit a null command property on verified empty lists.
    const expectedPage = command.page ?? null;
    const before = read();
    if (!before.ok || before.scopeKey !== initial.scopeKey || before.data.page !== initial.data.page
      || orderKey(before) !== orderKey(initial)) return fail('DUOHONG_SCOPE');
    if (command.action === 'read') {
      if (command.scope && (scope !== command.scope || before.data.page !== expectedPage)) return fail('DUOHONG_SCOPE');
      if (command.modelBinding && before.modelView) {
        const viewProof = await hash(before.modelView);
        const check = read();
        if (!check.ok || check.scopeKey !== before.scopeKey || check.modelView !== before.modelView
          || orderKey(check) !== orderKey(before)) return fail('DUOHONG_SCOPE');
        return result({...check, data: {...check.data, viewProof}}, scope);
      }
      return result(before, scope);
    }
    if (scope !== command.scope || before.data.page !== expectedPage) return fail('DUOHONG_SCOPE');
    if (command.action === 'status') return await switchStatus(before);
    if (command.action !== 'page' || !['next', 'previous'].includes(command.direction)) return fail('DUOHONG_PAGE');
    const button = before.pager[command.direction + 'Button'];
    const target = before.data.page + (command.direction === 'next' ? 1 : -1);
    if (!safePageControl(button) || overlay() || target < 1
      || (before.data.pages !== null && target > before.data.pages)) return fail('DUOHONG_PAGE');

    button.click();
    const deadline = Date.now() + 5600;
    const previousIds = new Set(before.data.orders.map(order => order.id));
    let stable = '';
    let stableSince = 0;
    while (Date.now() < deadline) {
      await sleep();
      const after = read();
      if (!after.ok) {
        if (after.code === 'DUOHONG_SCOPE' || after.code === 'DUOHONG_LOGIN') return fail('DUOHONG_SCOPE');
        stable = '';
        continue;
      }
      if (before.scopeKey !== after.scopeKey || ![before.data.page, target].includes(after.data.page)) return fail('DUOHONG_SCOPE');
      const current = orderKey(after);
      if (after.data.page === target && after.data.orders.some(order => !previousIds.has(order.id))) {
        if (stable !== current) {
          stable = current;
          stableSince = Date.now();
        } else if (Date.now() - stableSince >= 350) {
          return result(after, scope);
        }
      } else stable = '';
    }
    return fail('DUOHONG_PAGE');
  } catch {
    return fail('DUOHONG_PARSE');
  }
}
