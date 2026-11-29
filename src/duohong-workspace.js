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
  DUOHONG_BUSY: ['多鸿正在处理请求', '等当前操作完成后重新操作。'],
  DUOHONG_MODEL: ['无法准备保存型号', '请按工厂目录核对型号和当前生产编码，再重试。'],
  DUOHONG_CHANGED: ['订单商品字段已变化', '请重新读取订单，再核对目标商品。'],
  DUOHONG_PENDING: ['该商品有待核对的保存结果', '请先核对上次保存的结果。']
};
const genericError = ['多鸿订单读取失败', '请确认多鸿的订单列表仍然打开，再重新读取。'];
const modelEvents = new EventTarget();
let modelResult = null;

function updateModelResult(result, sender) {
  modelResult = result;
  modelEvents.dispatchEvent(new CustomEvent('change', {detail: sender}));
}

const canFillModel = (order, line, orderScope) => orderScope === '待审核' && order.status === '已付款'
  && order.lines.length === 1 && Boolean(line?.skuId && line.productId && /^\d+----\d+$/.test(line.code));
const field = (name, value) => `<div><dt>${name}</dt><dd>${value == null ? '未读取' : value === '' ? '空白' : escape(value)}</dd></div>`;
const identity = ({orderId, skuId}) => `<dl class="dh-match-values dh-model-identity">${field('订单号', orderId)}${field('SKU', skuId)}</dl>`;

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

function matchDetails(order, orderScope) {
  if (!order.lines.length) return '<p class="notice">当前订单行未读取到商品信息，匹配待确认。</p>';
  return order.lines.map((line, index) => {
    const editable = canFillModel(order, line, orderScope);
    return `<article class="dh-match-line">
    <div class="wb-detail-product">${thumbnail(line)}<div><h3>${escape(lineLabel(line))}</h3>
      <p>${line.skuId ? `SKU ${escape(line.skuId)}` : 'SKU 未读取'}${line.quantity != null ? ` · 数量 ${escape(line.quantity)}` : ''}</p>
    </div></div>
    <dl class="dh-match-values">
      <div><dt>购买规格</dt><dd>${toText(line.attributes)}</dd></div>
      <div><dt>当前生产编码</dt><dd>${toText(line.code)}</dd></div>
    </dl>
    <div class="dh-match-actions">
      <p class="dh-match-status ${!editable && line.attributes && line.code ? 'muted' : 'dh-review'}">${editable ? '型号空白 · 待填写' : line.attributes && line.code ? '已读取原始值 · 匹配待确认' : '规格或生产编码缺失 · 待复核'}</p>
      ${editable ? button('补填型号', 'model', `class="wb-link" data-index="${index}" aria-label="SKU ${escape(line.skuId)} 补填型号"`) : ''}
    </div>
  </article>`;
  }).join('');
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
  let previewContext = null;
  let modelTarget = null;
  let typedModel = '';
  let approval = null;
  let modelBusy = false;
  let pendingModels = [];
  let displayedResult = null;
  let listedResults = [];

  function availableModelResults() {
    const inScope = modelResult && snapshot?.connection?.scope && modelResult.scope === snapshot.connection.scope;
    return inScope ? [modelResult, ...pendingModels.filter(record => record.receiptId !== modelResult.receiptId)] : pendingModels;
  }

  function render() {
    const previousAction = host.contains(host.ownerDocument.activeElement) ? host.ownerDocument.activeElement.dataset.duohongAction : '';
    const issue = error ? statusMessages[error] ?? genericError : null;
    const count = value => Number.isInteger(value) ? escape(value.toLocaleString('zh-CN')) : '—';
    const total = snapshot?.total;
    const pageInfo = snapshot?.pages > 0 ? `第 ${escape(snapshot.page)} / ${escape(snapshot.pages)} 页` : '—';
    const lineCount = snapshot?.orders.reduce((sum, order) => sum + order.lines.length, 0);
    const readAction = error === 'DUOHONG_PERMISSION' ? 'authorize' : 'read';
    const readLabel = error === 'DUOHONG_PERMISSION' ? '授权读取' : busy ? '读取中…' : snapshot ? '刷新订单' : '读取订单';
    const results = availableModelResults();
    const hasPending = results.some(record => ['unknown', 'saving', 'checking'].includes(record.outcome));
    host.innerHTML = `<div class="wb-workspace dh-workspace">
      <div class="wb-toolbar"><p class="dh-source"><strong>多鸿 ERP</strong><span class="muted">我的订单（V6）</span><span class="wb-state${snapshot ? ' wb-state--good' : ''}">${snapshot ? '已读取' : '待读取'}</span></p>
        <div>${button('图库', 'gallery', 'class="wb-link"')}${results.length && !isolated ? button(hasPending ? '核对保存结果' : '查看保存结果', 'model-result', 'class="wb-link"') : ''}${button(readLabel, readAction, `class="primary" ${busy || isolated ? 'disabled' : ''}`)}</div>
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
        <p class="wb-note">可在匹配预览中补填空白型号，确认保存后核对结果。推工待实单核验。</p>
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
    pendingModels = [];
    error = '';
    render();
    try {
      if (permission && !await grant()) {
        error = 'DUOHONG_PERMISSION';
        return;
      }
      if (signal.aborted) return;
      const data = await request(action, payload);
      if (signal.aborted || current !== operation) return;
      snapshot = data;
      try {
        const result = await request('pendingModels');
        if (!signal.aborted && current === operation && Array.isArray(result?.pending)) {
          pendingModels = result.pending.map(record => ({...record, outcome: 'unknown', scope: data.connection.scope}));
        }
      } catch {}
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

  function showDialog(kind, title, body, {
    footer = button('关闭', 'close', 'class="primary"'), focus = '.modal-close'
  } = {}) {
    const shown = dialog.open;
    dialog.classList.add('wb-modal', 'dh-modal');
    dialog.innerHTML = `<section class="modal-layout wb-dialog" data-duohong-panel="${kind}" aria-labelledby="dh-dialog-title">
      <header class="modal-head"><h2 id="dh-dialog-title">${title}</h2>${button('×', 'close', `class="modal-close" aria-label="关闭" ${modelBusy ? 'disabled' : ''}`)}</header>
      <div class="modal-body">${body}</div>
      <footer class="modal-foot">${footer}</footer>
    </section>`;
    if (!shown) dialog.showModal();
    dialog.querySelector(focus)?.focus({preventScroll: true});
  }

  function displayPreview() {
    const {order, orderScope} = previewContext;
    showDialog('preview', '匹配预览', `<p class="dh-detail-meta"><strong>订单 ${escape(order.id)}</strong> <span class="muted">${toText(order.shop)}</span></p>
      <p class="wb-note">逐行对照购买规格与现有编码。型号按工厂目录填写。</p>${matchDetails(order, orderScope)}
      <div class="dh-detail-actions">${button('图库', 'gallery', 'class="wb-link"')}<span class="muted">推工待实单核验</span></div>`);
  }

  async function preview(order, connection) {
    const current = ++dialogVersion;
    previewContext = null;
    showDialog('preview', '匹配预览', '<p class="muted" role="status">正在核对当前订单…</p>');
    try {
      const latest = await request('read', {connection});
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      const matches = latest.orders.filter(item => item.id === order.id && item.shop === order.shop);
      if (matches.length !== 1) throw Object.assign(new Error(), {code: 'DUOHONG_SCOPE'});
      previewContext = {order: matches[0], connection: latest.connection ?? connection, orderScope: latest.status};
      displayPreview();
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

  function modelDraft() {
    const {line} = modelTarget;
    showDialog('model-input', '补填型号', `${identity(modelTarget)}
      <dl class="dh-match-values">${field('购买规格', line.attributes)}${field('当前生产编码', line.code)}</dl>
      <label class="dh-model-field">型号
        <input type="text" name="duohong-model" value="${escape(typedModel)}" maxlength="80" autocomplete="off" aria-describedby="dh-model-hint" required>
        <small class="muted" id="dh-model-hint">按工厂目录原样填写，下一步核对保存内容。</small>
      </label>`, {focus: '[name="duohong-model"]', footer:
      button('返回预览', 'back-preview') + button('准备保存确认', 'prepare-model', 'class="primary"')});
  }

  function startModel(index) {
    const line = previewContext?.order.lines[index];
    if (!previewContext || !canFillModel(previewContext.order, line, previewContext.orderScope)) return;
    const {order, connection} = previewContext;
    const pending = availableModelResults().find(record => record.orderId === order.id && record.skuId === line.skuId
      && ['unknown', 'saving', 'checking'].includes(record.outcome));
    if (pending) {
      showModelResult(pending);
      return;
    }
    approval = null;
    typedModel = '';
    modelTarget = {orderId: order.id, skuId: line.skuId, productId: line.productId, connection, line};
    modelDraft();
  }

  function confirmModel(ready) {
    const {before} = ready;
    showDialog('model-confirm', '确认保存型号', `${identity(ready)}
      <dl class="dh-match-values">${field('购买规格', before.attributes)}</dl>
      <section class="dh-model-change" aria-labelledby="dh-model-change-title">
        <h3 id="dh-model-change-title">本次变更</h3>
        <dl class="dh-match-values">${field('原型号', before.model)}${field('新型号', ready.model)}
          ${field('原生产编码', before.code)}${field('预期生产编码', ready.afterCode)}</dl>
      </section>
      <section class="dh-model-change" aria-labelledby="dh-model-preserve-title">
        <h3 id="dh-model-preserve-title">保留原值</h3>
        <dl class="dh-match-values">${field('数量', before.quantity)}${field('工厂', before.factory)}
          ${field('颜色', before.color)}${field('材质', before.material)}${field('图片', before.image)}</dl>
      </section>`, {footer: button('返回填写', 'model-draft') + button('确认保存型号', 'save-model', 'class="primary"')});
  }

  async function prepareModel() {
    const input = dialog.querySelector('[name="duohong-model"]');
    if (modelBusy || !input || !modelTarget) return;
    if (!input.value.trim()) {
      input.setCustomValidity('请输入工厂目录中的型号。');
      input.reportValidity();
      return;
    }
    const model = typedModel = input.value.trim();
    const {connection, orderId, skuId, productId} = modelTarget;
    const current = ++dialogVersion;
    modelBusy = true;
    showDialog('model-wait', '正在准备保存确认', '<p class="muted" role="status" tabindex="-1">正在读取工厂型号和子订单字段…</p>',
      {footer: '', focus: '[role="status"]'});
    try {
      const ready = await request('prepareModel', {connection, orderId, skuId, productId, model});
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      if (!ready?.approvalId || ready.orderId !== orderId || ready.skuId !== skuId || ready.model !== model || !ready.before || !ready.afterCode) {
        throw Object.assign(new Error(), {code: 'DUOHONG_CHANGED'});
      }
      modelBusy = false;
      approval = ready;
      confirmModel(ready);
    } catch (caught) {
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      modelBusy = false;
      const issue = statusMessages[caught?.code] ?? ['型号确认未生成', '请核对多鸿的当前订单，再重新准备。'];
      const retry = !['DUOHONG_CHANGED', 'DUOHONG_SCOPE', 'DUOHONG_PENDING'].includes(caught?.code);
      showDialog('model-error', '准备保存型号', `<p class="notice" role="alert"><strong>${issue[0]}</strong> ${escape(caught?.detail || issue[1])}</p>`,
        retry ? {footer: button('返回填写', 'model-draft', 'class="primary"')} : {});
    }
  }

  function showModelResult(record) {
    displayedResult = record;
    const states = {
      saving: ['正在保存型号', '正在保存并回读同一条子订单。'],
      checking: ['正在核对保存结果', '正在读取多鸿记录的型号和生产编码。'],
      verified: ['型号已保存并核验', '已在同一条子订单回读核对。'],
      unsent: ['保存未提交', '请重新读取订单，再核对当前字段。'],
      unknown: ['保存结果待核对', '请核对同一条子订单的保存结果。']
    };
    const [title, text] = states[record.outcome];
    const working = record.outcome === 'saving' || record.outcome === 'checking';
    const issue = ['unsent', 'unknown'].includes(record.outcome) ? statusMessages[record.reason] : null;
    const fields = record.observed && record.outcome === 'verified'
      ? field('已核验型号', record.observed.model) + field('已核验生产编码', record.observed.code)
      : field('本次填写型号', record.model);
    showDialog('model-result', title, `${identity(record)}
      <dl class="dh-match-values">${fields}</dl>
      <p class="notice" role="status" tabindex="-1">${issue ? `${issue[0]}。 ${issue[1]}` : text}</p>`, {
      focus: working ? '[role="status"]' : '.modal-close',
      footer: modelBusy ? '' : button('关闭', 'close') +
        (record.outcome === 'unknown' ? button('核对保存结果', 'verify-model', 'class="primary"') : '')
    });
  }

  function showModelResults() {
    listedResults = availableModelResults();
    if (listedResults.length === 1) return showModelResult(listedResults[0]);
    if (!listedResults.length) return;
    showDialog('model-results', '保存结果', listedResults.map((record, index) => `
      <article class="dh-match-line">${identity(record)}
        ${button(record.outcome === 'unknown' ? '核对保存结果' : '查看结果', 'model-receipt', `class="wb-link" data-index="${index}"`)}</article>`).join(''));
  }

  async function receiveModelResult(action, record) {
    const current = ++dialogVersion;
    modelBusy = true;
    const working = {...record, outcome: action === 'saveModel' ? 'saving' : 'checking'};
    updateModelResult(working, host);
    showModelResult(working);
    let reply;
    try {
      reply = await request(action, action === 'saveModel' ? {approvalId: record.receiptId} : {receiptId: record.receiptId});
    } catch (caught) {
      reply = {outcome: 'unknown', reason: caught?.code};
    }
    const outcome = ['verified', 'unsent', 'unknown'].includes(reply?.outcome) ? reply.outcome : 'unknown';
    const result = {...record, outcome, receiptId: reply?.receiptId ?? record.receiptId, observed: reply?.observed, reason: reply?.reason};
    modelBusy = false;
    pendingModels = pendingModels.filter(item => item.receiptId !== record.receiptId);
    if (outcome === 'unknown') pendingModels.unshift(result);
    updateModelResult(result, host);
    if (signal.aborted || current !== dialogVersion || !dialog.open) return;
    render();
    showModelResult(result);
    if (outcome === 'verified' && snapshot?.connection) void load('read', {connection: snapshot.connection});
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
    } else if (action === 'model-result') {
      dialogTrigger = control;
      showModelResults();
    }
  }, {signal});

  dialog.addEventListener('click', event => {
    const control = event.target.closest('[data-duohong-action]');
    if (!control || control.disabled || modelBusy || !dialog.querySelector('[data-duohong-panel]')) return;
    const {duohongAction: action, index} = control.dataset;
    if (action === 'close') dialog.close();
    else if (action === 'gallery') gallery();
    else if (action === 'model') startModel(Number(index));
    else if (action === 'back-preview') {
      modelTarget = approval = null;
      typedModel = '';
      displayPreview();
    } else if (action === 'prepare-model') void prepareModel();
    else if (action === 'model-draft') {
      approval = null;
      modelDraft();
    } else if (action === 'save-model' && approval && modelTarget) {
      const {approvalId, orderId, skuId, model} = approval;
      approval = null;
      void receiveModelResult('saveModel', {receiptId: approvalId, orderId, skuId, model, scope: modelTarget.connection.scope});
    } else if (action === 'verify-model' && displayedResult?.outcome === 'unknown' && displayedResult.receiptId) {
      void receiveModelResult('verifyModel', displayedResult);
    } else if (action === 'model-receipt' && listedResults[Number(index)]) {
      showModelResult(listedResults[Number(index)]);
    }
  }, {signal});
  dialog.addEventListener('cancel', event => {
    if (modelBusy && dialog.querySelector('[data-duohong-panel]')) event.preventDefault();
  }, {signal});
  dialog.addEventListener('input', event => {
    if (event.target.matches('[name="duohong-model"]')) event.target.setCustomValidity('');
  }, {signal});
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && event.target.matches('[name="duohong-model"]')) {
      event.preventDefault();
      void prepareModel();
    }
  }, {signal});
  dialog.addEventListener('close', () => {
    if (dialog.open || !dialog.querySelector('[data-duohong-panel]')) return;
    ++dialogVersion;
    dialog.classList.remove('wb-modal', 'dh-modal');
    dialog.replaceChildren();
    previewContext = modelTarget = approval = displayedResult = null;
    typedModel = '';
    listedResults = [];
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
  modelEvents.addEventListener('change', event => {
    if (event.detail === host || !snapshot) return;
    render();
    if (dialog.open && displayedResult?.receiptId === modelResult?.receiptId && availableModelResults().includes(modelResult)) {
      showModelResult(modelResult);
    }
  }, {signal});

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
