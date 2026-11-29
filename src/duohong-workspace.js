import {grantDuohongReadPermission, requestDuohong} from './duohong-client.js';

const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const button = (label, action, attributes = '') => `<button type="button" data-duohong-action="${action}" ${attributes}>${label}</button>`;
const toText = value => escape(value || '未读取');
const statusMessages = {
  DUOHONG_EXTENSION: ['请在已安装的扩展中使用', '此页面可查看工作台入口。请从扩展读取多鸿订单。'],
  DUOHONG_PERMISSION: ['需要授权读取多鸿订单', '点击「授权读取」允许扩展访问多鸿页面。'],
  DUOHONG_TAB: ['请打开多鸿「我的订单（V6）」', '在当前 Chrome 窗口登录多鸿并打开订单列表，再回到工作台读取。'],
  DUOHONG_LOGIN: ['请登录多鸿', '在多鸿页面完成登录后，打开「我的订单（V6）」并重新读取。'],
  DUOHONG_SCOPE: ['多鸿订单页已变化', '请确认店铺、订单状态和当前页，再重新读取。'],
  DUOHONG_PARSE: ['当前订单列表读取失败', '请确认多鸿已显示完整列表，再重新读取。'],
  DUOHONG_PAGE: ['翻页结果未确认', '请回到多鸿核对当前页，再重新读取。'],
  DUOHONG_BUSY: ['多鸿正在读取或翻页', '等当前操作完成后重新读取。']
};
const genericError = ['多鸿订单读取失败', '请确认多鸿的订单列表仍然打开，再重新读取。'];

function thumbnail(line) {
  let image = '';
  if (line.image) {
    try {
      const url = new URL(line.image);
      if (url.origin === 'https://fx.obrase.com' && !url.username && !url.password && !url.search && !url.hash) image = url.href;
    } catch {}
  }
  return `<span class="dh-thumbnail"><span class="wb-no-image" ${image ? 'hidden' : ''}>暂无预览</span>${image ? `<img alt="" src="${escape(image)}" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`;
}

function lineLabel(line) {
  return line.title || (line.productId ? `商品 ${line.productId}` : '商品名称缺失');
}

function orderCards(orders, busy) {
  return orders.map((order, index) => `<article class="dh-order">
    <header class="dh-order-meta">
      <strong>订单 <span>${escape(order.id)}</span></strong><span>${toText(order.shop)}</span>
      ${order.status ? `<span class="wb-state">${escape(order.status)}</span>` : ''}
    </header>
    <div class="dh-order-grid">
      ${order.lines.length ? order.lines.map(line => `<div class="dh-order-line">
        <div class="wb-product">${thumbnail(line)}<div><strong>${escape(lineLabel(line))}</strong>
          ${line.skuId ? `<small class="muted">SKU ${escape(line.skuId)}</small>` : ''}
          ${line.quantity != null ? `<small class="muted">数量 ${escape(line.quantity)}</small>` : ''}
        </div></div>
        <div class="dh-order-value"><span class="dh-narrow-label">购买规格</span>${toText(line.attributes)}</div>
        <div class="dh-order-value"><span class="dh-narrow-label">当前生产编码</span>${toText(line.code)}</div>
      </div>`).join('') : '<p class="dh-missing muted">当前订单行未读取到商品信息。</p>'}
    </div>
    ${button('匹配预览', 'preview', `class="wb-link dh-preview" data-index="${index}" aria-label="订单 ${escape(order.id)} 匹配预览" ${busy ? 'disabled' : ''}`)}
  </article>`).join('');
}

function matchDetails(order) {
  if (!order.lines.length) return '<p class="notice">当前订单行未读取到商品信息，匹配待确认。</p>';
  return order.lines.map(line => `<article class="dh-match-line">
    <div class="wb-detail-product">${thumbnail(line)}<div><h3>${escape(lineLabel(line))}</h3>
      <p>${line.skuId ? `SKU ${escape(line.skuId)}` : 'SKU 未读取'}${line.quantity != null ? ` · 数量 ${escape(line.quantity)}` : ''}</p>
    </div></div>
    <dl class="dh-match-values">
      <div><dt>购买规格</dt><dd>${toText(line.attributes)}</dd></div>
      <div><dt>当前生产编码</dt><dd>${toText(line.code)}</dd></div>
    </dl>
    <p class="dh-match-status ${line.attributes && line.code ? 'muted' : 'dh-review'}">${line.attributes && line.code ? '已读取原始值 · 匹配待确认' : '规格或生产编码缺失 · 待复核'}</p>
  </article>`).join('');
}

export function mountDuohongWorkspace(host, {
  modal, isolated = false, request = requestDuohong, grant = grantDuohongReadPermission
} = {}) {
  const listeners = new AbortController();
  const {signal} = listeners;
  const dialog = modal || host.ownerDocument.createElement('dialog');
  if (!modal) host.ownerDocument.body.append(dialog);
  let operation = 0;
  let dialogVersion = 0;
  let snapshot = null;
  let busy = false;
  let error = isolated ? 'DUOHONG_EXTENSION' : '';
  let dialogTrigger = null;

  function render() {
    const previousAction = host.contains(host.ownerDocument.activeElement) ? host.ownerDocument.activeElement.dataset.duohongAction : '';
    const issue = error ? statusMessages[error] ?? genericError : null;
    const count = value => Number.isInteger(value) ? escape(value.toLocaleString('zh-CN')) : '—';
    const total = snapshot?.total;
    const pageInfo = snapshot?.pages > 0 ? `第 ${escape(snapshot.page)} / ${escape(snapshot.pages)} 页` : '—';
    const lineCount = snapshot?.orders.reduce((sum, order) => sum + order.lines.length, 0);
    const readAction = error === 'DUOHONG_PERMISSION' ? 'authorize' : 'read';
    const readLabel = error === 'DUOHONG_PERMISSION' ? '授权读取' : busy ? '读取中…' : snapshot ? '刷新订单' : '读取订单';
    host.innerHTML = `<div class="wb-workspace dh-workspace">
      <div class="wb-toolbar"><p class="dh-source"><strong>多鸿 ERP</strong><span class="muted">我的订单（V6）</span><span class="wb-state${snapshot ? ' wb-state--good' : ''}">${snapshot ? '已读取' : '只读接入'}</span></p>
        <div>${button('图库', 'gallery', 'class="wb-link"')}${button(readLabel, readAction, `class="primary" ${busy || isolated ? 'disabled' : ''}`)}</div>
      </div>
      <section class="surface wb-stats" aria-label="订单统计">
        <div><small>订单总数</small><strong>${count(total)}</strong></div>
        <div><small>当前页订单</small><strong>${count(snapshot?.orders.length)}</strong></div>
        <div><small>当前页商品行</small><strong>${count(lineCount)}</strong></div>
      </section>
      <section class="surface dh-automation" aria-labelledby="dh-automation-title">
        <div class="wb-section-head"><h2 id="dh-automation-title">自动处理</h2><span class="wb-state">待实单核验</span></div>
        <ol class="wb-stage-timeline" aria-label="处理流程">
          <li class="wb-stage-done">读取订单</li><li class="wb-stage-done">匹配预览</li><li>保存核验</li><li>推工</li><li>查询结果</li>
        </ol>
        <p class="wb-note">当前开放订单读取、翻页和匹配预览。保存与推工待实单回执核验。</p>
      </section>
      <section class="surface wb-products dh-orders" aria-labelledby="dh-orders-title" aria-busy="${busy}">
        <div class="wb-product-head"><h2 id="dh-orders-title">订单列表</h2><span class="muted">${snapshot?.status ? `多鸿当前状态 · ${escape(snapshot.status)}` : '以多鸿当前页面为准'}</span></div>
        ${snapshot?.orders.length ? `<div class="dh-order-head" aria-hidden="true"><span>订单商品</span><span>购买规格</span><span>当前生产编码</span><span>操作</span></div><div class="dh-scroll">${orderCards(snapshot.orders, busy)}</div>` : `<div class="wb-empty">
          <strong role="${issue && !busy ? 'alert' : 'status'}">${busy ? '正在读取多鸿订单…' : issue ? issue[0] : '当前订单条件下没有记录'}</strong>
          ${issue && !busy ? `<p>${issue[1]}</p>` : ''}</div>`}
        <div class="wb-pagination"><span>${Number.isInteger(total) ? `共 ${count(total)} 单${Number.isInteger(snapshot.pageSize) && snapshot.pageSize > 0 ? ` · 每页 ${count(snapshot.pageSize)} 单` : ''}` : '订单总数待读取'}</span>
          <div>${button('上一页', 'previous', `${!snapshot || snapshot.page <= 1 || busy ? 'disabled' : ''}`)}
            <span aria-live="polite">${pageInfo}</span>${button('下一页', 'next', `${!snapshot || snapshot.page >= snapshot.pages || busy ? 'disabled' : ''}`)}</div>
        </div>
      </section>
    </div>`;
    if (previousAction && !busy) restoreFocus(previousAction);
  }

  function restoreFocus(action) {
    const controls = Array.from(host.querySelectorAll('button:not(:disabled)[data-duohong-action]'));
    const matching = controls.find(control => control.dataset.duohongAction === action);
    const readControl = controls.find(control => ['read', 'authorize'].includes(control.dataset.duohongAction));
    (matching || readControl)?.focus({preventScroll: true});
  }

  async function load(action = 'read', payload = {}, {permission = false, focus = ''} = {}) {
    if (isolated || busy || signal.aborted) return;
    const current = ++operation;
    busy = true;
    snapshot = null;
    error = '';
    render();
    try {
      if (permission && !await grant()) {
        error = 'DUOHONG_PERMISSION';
        return;
      }
      if (signal.aborted) return;
      const data = await request(action, payload);
      if (!signal.aborted && current === operation) snapshot = data;
    } catch (caught) {
      if (!signal.aborted && current === operation) error = caught?.code || 'DUOHONG_UNKNOWN';
    } finally {
      if (!signal.aborted && current === operation) {
        busy = false;
        render();
        if (focus && host.ownerDocument.activeElement === host.ownerDocument.body) restoreFocus(focus);
      }
    }
  }

  function showDialog(kind, title, body) {
    const shown = dialog.open;
    dialog.classList.add('wb-modal', 'dh-modal');
    dialog.innerHTML = `<section class="modal-layout wb-dialog" data-duohong-panel="${kind}" aria-labelledby="dh-dialog-title">
      <header class="modal-head"><h2 id="dh-dialog-title">${title}</h2>${button('×', 'close', 'class="modal-close" aria-label="关闭"')}</header>
      <div class="modal-body">${body}</div>
      <footer class="modal-foot">${button('关闭', 'close', 'class="primary"')}</footer>
    </section>`;
    if (!shown) dialog.showModal();
    dialog.querySelector('.modal-close').focus({preventScroll: true});
  }

  async function preview(order, connection) {
    const current = ++dialogVersion;
    showDialog('preview', '匹配预览', '<p class="muted" role="status">正在核对当前订单…</p>');
    try {
      const latest = await request('read', {connection});
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      const matches = latest.orders.filter(item => item.id === order.id && item.shop === order.shop);
      if (matches.length !== 1) throw Object.assign(new Error(), {code: 'DUOHONG_SCOPE'});
      const confirmed = matches[0];
      showDialog('preview', '匹配预览', `<p class="dh-detail-meta"><strong>订单 ${escape(confirmed.id)}</strong> <span class="muted">${toText(confirmed.shop)}</span></p>
        <p class="wb-note">逐行对照购买规格与现有编码。生产规格待工厂目录核验。</p>${matchDetails(confirmed)}
        <div class="dh-detail-actions">${button('图库', 'gallery', 'class="wb-link"')}<span class="muted">保存与推工待实单回执核验</span></div>`);
    } catch (caught) {
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      const issue = statusMessages[caught?.code] ?? genericError;
      snapshot = null;
      error = caught?.code || 'DUOHONG_UNKNOWN';
      render();
      showDialog('preview', '匹配预览', `<p class="notice" role="alert"><strong>${issue[0]}</strong> ${issue[1]}</p>`);
    }
  }

  function gallery() {
    ++dialogVersion;
    showDialog('gallery', '图库', '<p class="notice">图库入口已保留，待核对图库关联和实单回执后开放。</p>');
  }

  host.addEventListener('click', event => {
    const control = event.target.closest('[data-duohong-action]');
    if (!control || control.disabled) return;
    const action = control.dataset.duohongAction;
    if (action === 'read' || action === 'authorize') void load('read', {}, {permission: action === 'authorize', focus: action});
    else if ((action === 'previous' || action === 'next') && snapshot) {
      void load('page', {direction: action, connection: snapshot.connection}, {focus: action});
    } else if (action === 'preview' && snapshot && !busy) {
      const order = snapshot.orders[Number(control.dataset.index)];
      if (!order) return;
      dialogTrigger = control;
      void preview(order, snapshot.connection);
    } else if (action === 'gallery') {
      dialogTrigger = control;
      gallery();
    }
  }, {signal});

  dialog.addEventListener('click', event => {
    const action = event.target.closest('[data-duohong-action]')?.dataset.duohongAction;
    if (!dialog.querySelector('[data-duohong-panel]')) return;
    if (action === 'close') dialog.close();
    else if (action === 'gallery') gallery();
  }, {signal});
  dialog.addEventListener('close', () => {
    if (dialog.open || !dialog.querySelector('[data-duohong-panel]')) return;
    ++dialogVersion;
    dialog.classList.remove('wb-modal', 'dh-modal');
    dialog.replaceChildren();
    if (dialogTrigger?.isConnected) dialogTrigger.focus({preventScroll: true});
    else if (dialogTrigger) restoreFocus('read');
    dialogTrigger = null;
  }, {signal});

  function hideMissingImage(event) {
    if (!event.target.matches('.dh-thumbnail > img')) return;
    event.target.previousElementSibling.hidden = false;
    event.target.remove();
  }
  host.addEventListener('error', hideMissingImage, {capture: true, signal});
  dialog.addEventListener('error', hideMissingImage, {capture: true, signal});

  if (isolated) render();
  else void load();
  return {
    destroy() {
      listeners.abort();
      if (dialog.querySelector('[data-duohong-panel]')) {
        if (dialog.open) dialog.close();
        dialog.classList.remove('wb-modal', 'dh-modal');
        dialog.replaceChildren();
      }
      if (!modal) dialog.remove();
      host.replaceChildren();
    }
  };
}
