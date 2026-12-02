import {grantDuohongReadPermission, requestDuohong} from './duohong-client.js';
import {
  describeEntryPhoto, designFiles, duohongOrderImage, entryModelCandidates, indexDesignFiles, indexDesignScope,
  indexMaterials, loadMaterialCatalogue, matchEntryDesigns, matchEntryMaterials, materialDraftName,
  productionDraft, recordedMaterialReferences
} from './duohong-auto-entry.js';
import {designStem, isDesignFilename, loadDesignScopes, removeDesignScope, requestScopePermission, saveDesignScope, scopePermission} from './duohong-library.js';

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
  DUOHONG_BUSY: ['多鸿正在处理请求', '等多鸿列表加载完成。如原页开着编辑或图库弹窗，请先关闭，再重试。'],
  DUOHONG_MODEL: ['无法准备保存型号', '请核对购买规格、工厂目录和当前生产编码。'],
  DUOHONG_MODEL_ATTRIBUTES: ['型号待复核', '购买规格中没有可唯一识别的机型。'],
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
  const image = duohongOrderImage(line.image);
  return `<span class="dh-thumbnail"><span class="wb-no-image" ${image ? 'hidden' : ''}>暂无预览</span>${image ? `<img alt="" src="${escape(image)}" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`;
}

function photoFigure(source, label) {
  return `<figure class="dh-photo-figure">
    <figcaption><strong>${escape(label)}</strong>
      <div class="dh-photo-tools">
        <button type="button" data-photo-zoom="-1" aria-label="缩小${escape(label)}">−</button>
        <button type="button" data-photo-zoom="0" aria-label="${escape(label)}适应窗口">100%</button>
        <button type="button" data-photo-zoom="1" aria-label="放大${escape(label)}">+</button>
      </div>
    </figcaption>
    <div class="dh-photo-stage" data-zoom="1" tabindex="0" role="region" aria-label="${escape(label)}预览">
      <div class="dh-photo-canvas"><img src="${escape(source)}" alt="${escape(label)}" referrerpolicy="no-referrer" draggable="false"></div>
      <p class="wb-note dh-photo-error" role="status" hidden>图片读取失败。</p>
    </div>
  </figure>`;
}

function zoomPhoto(figure, step, pointer) {
  const stage = figure.querySelector('.dh-photo-stage');
  if (!stage.querySelector('img')) return;
  const previous = Number(stage.dataset.zoom);
  const zoom = step ? Math.min(4, Math.max(1, previous + step * 0.25)) : 1;
  if (zoom === previous) return;
  const bounds = stage.getBoundingClientRect();
  const x = pointer ? pointer.clientX - bounds.left : stage.clientWidth / 2;
  const y = pointer ? pointer.clientY - bounds.top : stage.clientHeight / 2;
  const ratio = zoom / previous;
  const left = (stage.scrollLeft + x) * ratio - x;
  const top = (stage.scrollTop + y) * ratio - y;
  stage.dataset.zoom = zoom;
  stage.style.setProperty('--photo-size', zoom * 100 + '%');
  figure.querySelector('[data-photo-zoom="0"]').textContent = zoom * 100 + '%';
  stage.scrollTo(left, top);
}

function lineLabel(line) {
  return line.title || (line.productId ? `商品 ${line.productId}` : '商品名称缺失');
}

const orderLineSignature = ({skuId, productId, title, attributes, code, quantity}) =>
  JSON.stringify([skuId, productId, title, attributes, code, quantity]);

function sameOrderLines(before, after) {
  if (before.length !== after.length) return false;
  const signatures = before.map(orderLineSignature);
  const counts = new Map();
  for (const key of signatures) counts.set(key, (counts.get(key) ?? 0) + 1);
  return after.every((line, index) => signatures[index] === orderLineSignature(line)
    && (counts.get(signatures[index]) === 1 || line.image === before[index].image));
}

async function entryDraftKey({order, connection}) {
  const identity = [connection.scope, connection.tabId, connection.documentId, order.id, order.shop,
    order.lines.map(line => [orderLineSignature(line), line.image])];
  const bytes = new TextEncoder().encode(JSON.stringify(identity));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readDroppedDesigns(directory, signal) {
  const files = [], paths = new WeakMap(), pending = [directory];
  let skipped = 0;
  while (pending.length) {
    signal.throwIfAborted();
    const reader = pending.pop().createReader();
    try {
      for (;;) {
        const entries = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        signal.throwIfAborted();
        if (!entries.length) break;
        for (const entry of entries) {
          signal.throwIfAborted();
          if (entry.isDirectory) pending.push(entry);
          else if (entry.isFile && isDesignFilename(entry.name)) {
            try {
              const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
              if (file.size) {
                files.push(file);
                paths.set(file, entry.fullPath.replace(/^\//, ''));
              }
            } catch { skipped++; }
          }
        }
      }
    } catch {
      signal.throwIfAborted();
      skipped++;
    }
  }
  return {files, paths, skipped};
}

function orderCards(orders, busy) {
  return orders.map((order, index) => `<article class="dh-order">
    <header class="dh-order-meta">
      <strong>订单 <span>${escape(order.id)}</span></strong><span>${toText(order.shop)}</span>
      ${order.status ? `<span class="wb-state">${escape(order.status)}</span>` : ''}
      ${order.lines.length > 1 ? button('整单预览', 'preview', `class="wb-link" data-index="${index}" aria-label="订单 ${escape(order.id)} 整单预览" ${busy ? 'disabled' : ''}`) : ''}
    </header>
    <div class="dh-order-grid">
      ${order.lines.length ? order.lines.map((line, child) => `<div class="dh-order-line">
        <div class="wb-product">${thumbnail(line)}<div><strong>${escape(lineLabel(line))}</strong>
          <small class="muted">子单 ${child + 1}${line.skuId ? ` · SKU ${escape(line.skuId)}` : ''}</small>
          ${line.quantity != null ? `<small class="muted">数量 ${escape(line.quantity)}</small>` : ''}
        </div></div>
        <div class="dh-order-value"><span class="dh-narrow-label">购买规格</span>${toText(line.attributes)}</div>
        <div class="dh-order-value"><span class="dh-narrow-label">当前生产编码</span>${toText(line.code)}</div>
        ${button('匹配预览', 'preview', `class="wb-link dh-preview" data-index="${index}" data-child="${child}" aria-label="订单 ${escape(order.id)} 子单 ${child + 1} 匹配预览" ${busy ? 'disabled' : ''}`)}
      </div>`).join('') : '<p class="dh-missing muted">当前订单行未读取到商品信息。</p>'}
    </div>
  </article>`).join('');
}

function matchDetails(order, orderScope, child) {
  if (!order.lines.length) return '<p class="notice">当前订单行未读取到商品信息，匹配待确认。</p>';
  return order.lines.map((line, index) => {
    if (child != null && index !== child) return '';
    const editable = canFillModel(order, line, orderScope);
    const photo = duohongOrderImage(line.image) ? button(thumbnail(line), 'preview-photo', `class="dh-entry-photo-trigger" data-index="${index}" aria-label="预览子单 ${index + 1} 原图"`) : thumbnail(line);
    return `<article class="dh-match-line">
    <div class="wb-detail-product">${photo}<div><h3>子单 ${index + 1} · ${escape(lineLabel(line))}</h3>
      <p>${line.skuId ? `SKU ${escape(line.skuId)}` : 'SKU 未读取'}${line.quantity != null ? ` · 数量 ${escape(line.quantity)}` : ''}</p>
    </div></div>
    <dl class="dh-match-values">
      <div><dt>购买规格</dt><dd>${toText(line.attributes)}</dd></div>
      <div><dt>当前生产编码</dt><dd>${toText(line.code)}</dd></div>
    </dl>
    <div class="dh-match-actions">
      <p class="dh-match-status ${line.attributes && line.code ? 'muted' : 'dh-review'}">${line.attributes && line.code ? '自动录单会按购买规格带出型号' : '规格或生产编码缺失 · 待复核'}</p>
      ${editable ? button('仅补填型号', 'model', `class="wb-link" data-index="${index}" aria-label="SKU ${escape(line.skuId)} 仅补填型号"`) : ''}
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
  const photoDialog = host.ownerDocument.createElement('dialog');
  let operation = 0;
  let dialogVersion = 0;
  let snapshot = null;
  let busy = false;
  let error = isolated ? 'DUOHONG_EXTENSION' : '';
  let dialogTrigger = null;
  let previewContext = null;
  let modelTarget = null;
  let approval = null;
  let modelBusy = false;
  let pendingModels = [];
  let displayedResult = null;
  let listedResults = [];
  let folderFiles = [];
  let folderPaths;
  let folderName = '';
  let folderIndex;
  let designScopes = [];
  let scopeSignature = '';
  let scopeRefresh = 0;
  let libraryMessage = '';
  let libraryBusy = false;
  let libraryJob;
  let galleryReturn = '';
  const libraryTopLevel = window.top === window;
  let materialIndex;
  let catalogueReady;
  let catalogueRow = null;
  let entryRows = [];
  let entryRunning = false;
  let entryJob;
  let entryMessage = '';
  let entryError = '';
  let photoView = null;
  const filePreviews = new Map();

  const entryLabels = {
    factory: '工厂', model: '型号', material: '材质', color: '颜色', design: '图片名称', quantity: '数量'
  };
  const draftStorageKey = 'duohong-entry-drafts-v1';
  let entryDrafts = {};
  try {
    const stored = JSON.parse(sessionStorage.getItem(draftStorageKey) ?? '{}');
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) entryDrafts = stored;
  } catch {}

  function editEntryField(row, key, value) {
    row.values[key] = value;
    row.edited[key] = value;
    saveEntryEdits(row);
  }

  function saveEntryEdits(row) {
    const draftKey = previewContext?.draftKey;
    if (!draftKey) return;
    const drafts = {...entryDrafts[draftKey]};
    if (Object.keys(row.edited).length) drafts[row.lineIndex] = row.edited;
    else delete drafts[row.lineIndex];
    delete entryDrafts[draftKey];
    if (Object.keys(drafts).length) entryDrafts[draftKey] = drafts;
    const recent = Object.keys(entryDrafts);
    for (const key of recent.slice(0, -24)) delete entryDrafts[key];
    try { sessionStorage.setItem(draftStorageKey, JSON.stringify(entryDrafts)); } catch {}
  }

  function filePreview(file) {
    if (!filePreviews.has(file)) filePreviews.set(file, URL.createObjectURL(file));
    return filePreviews.get(file);
  }

  function releasePreviews() {
    for (const url of filePreviews.values()) URL.revokeObjectURL(url);
    filePreviews.clear();
  }

  function resetEntry() {
    if (photoDialog.open) photoDialog.close();
    entryJob?.abort();
    entryJob = null;
    entryRunning = false;
    entryRows = [];
    catalogueRow = null;
    entryMessage = '';
    entryError = '';
    releasePreviews();
  }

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
      ${libraryTopLevel ? `<section class="surface wb-stats" aria-label="订单统计">
        <div><small>订单总数</small><strong>${count(total)}</strong></div>
        <div><small>当前页订单</small><strong>${count(snapshot?.orders.length)}</strong></div>
        <div><small>当前页商品行</small><strong>${count(lineCount)}</strong></div>
      </section>
      <section class="surface dh-automation" aria-labelledby="dh-automation-title">
        <div class="wb-section-head"><h2 id="dh-automation-title">自动处理</h2><span class="wb-state">录单试用</span></div>
        <ol class="wb-stage-timeline" aria-label="处理流程">
          <li class="wb-stage-done">读取订单</li><li class="wb-stage-done">匹配预览</li><li>保存核验</li><li>推工</li><li>查询结果</li>
        </ol>
        <p class="wb-note">打开子单的匹配预览可以查看原图与自动录单。多条子单也可通过「整单预览」一起核对。</p>
      </section>` : ''}
      <section class="surface wb-products dh-orders" aria-labelledby="dh-orders-title" aria-busy="${busy}">
        <div class="wb-product-head"><h2 id="dh-orders-title">${!libraryTopLevel && snapshot?.status ? escape(snapshot.status) + '订单' : '订单列表'}</h2><span class="muted">${!libraryTopLevel && snapshot ? `${count(snapshot.orders.length)} 笔订单 · ${count(lineCount)} 条子单` : snapshot?.status ? `多鸿当前状态 · ${escape(snapshot.status)}` : '以多鸿当前页面为准'}</span></div>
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
    const {order, orderScope, child} = previewContext;
    showDialog('preview', '匹配预览', `<p class="dh-detail-meta"><strong>订单 ${escape(order.id)}</strong> <span class="muted">${toText(order.shop)}</span></p>
      ${matchDetails(order, orderScope, child)}
      <div class="dh-detail-actions">${button('图库', 'gallery', 'class="wb-link"')}${order.lines.length ? button('自动录单', 'entry', 'class="primary"') : ''}</div>`);
  }

  function acceptMatchingSnapshot(latest) {
    const scroll = host.querySelector('.dh-scroll')?.scrollTop ?? 0;
    snapshot = latest;
    error = '';
    render();
    const list = host.querySelector('.dh-scroll');
    if (list) list.scrollTop = scroll;
    const {order, child} = previewContext;
    const orderIndex = latest.orders.indexOf(order);
    const childSelector = child == null ? ':not([data-child])' : `[data-child="${child}"]`;
    dialogTrigger = host.querySelector(`[data-duohong-action="preview"][data-index="${orderIndex}"]${childSelector}`);
  }

  async function preview(order, connection, child) {
    const current = ++dialogVersion;
    previewContext = null;
    showDialog('preview', '匹配预览', '<p class="muted" role="status">正在核对当前订单…</p>');
    try {
      const latest = await request('recheck', {connection});
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      const matches = latest.orders.filter(item => item.id === order.id && item.shop === order.shop);
      if (matches.length !== 1) throw Object.assign(new Error(), {code: 'DUOHONG_SCOPE'});
      if (child != null && !sameOrderLines(order.lines, matches[0].lines)) throw Object.assign(new Error(), {code: 'DUOHONG_CHANGED'});
      const context = {order: matches[0], connection: latest.connection, orderScope: latest.status, child};
      context.draftKey = await entryDraftKey(context).catch(() => '');
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      previewContext = context;
      acceptMatchingSnapshot(latest);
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
    const source = dialog.querySelector('[data-duohong-panel]')?.dataset.duohongPanel;
    galleryReturn = source === 'entry' ? 'entry' : previewContext ? 'preview' : '';
    if (!isolated) void updateLibrary(() => {});
    else showLibrary();
  }

  function folderControl() {
    const label = [designScopes.length ? designScopes.length + ' 个图库目录' : '',
      folderName ? escape(folderName) + ' · ' + folderFiles.length + ' 张图片' : ''].filter(Boolean).join(' / ') || '未设置图库范围';
    return `<div class="dh-entry-folder"><span>${label}</span>${button('管理图库范围', 'gallery', entryRunning ? 'disabled' : '')}</div>`;
  }

  function showLibrary() {
    const disabled = libraryBusy || isolated ? 'disabled' : '';
    const topAction = libraryTopLevel && typeof window.showDirectoryPicker === 'function'
      ? button('添加目录', 'library-add', disabled)
      : button('临时选择目录', 'library-legacy', disabled);
    const canSync = folderFiles.length || designScopes.some(scope => scope.permission === 'granted');
    const scopes = designScopes.map(scope => `<li>
      <strong>${escape(scope.handle.name)}</strong>
      <label class="dh-library-recursive"><input type="checkbox" data-library-recursive="${escape(scope.id)}" ${scope.recursive ? 'checked' : ''} ${disabled}>包含子文件夹</label>
      ${scope.permission === 'granted' ? '<span class="wb-state wb-state--good">可读取</span>' : button('恢复读取授权', libraryTopLevel ? 'library-permission' : 'library-open', `data-scope="${escape(scope.id)}" ${disabled}`)}
      ${button('从范围移除', 'library-remove', `data-scope="${escape(scope.id)}" ${disabled}`)}
    </li>`).join('');
    const notice = libraryMessage || (libraryBusy ? '正在读取图库设置…' : '');
    const persistent = !libraryTopLevel ? button('管理长期目录授权', 'library-open', disabled) : '';
    const legacy = folderName ? '<p class="wb-note">临时目录 ' + escape(folderName) + ' · ' + folderFiles.length + ' 张图片</p>' : '';
    const footer = galleryReturn ? button('返回', 'library-back', libraryBusy ? 'disabled' : '') : undefined;
    showDialog('gallery', '图库范围', `<p class="wb-note">添加设计稿总目录。图库在本机只读搜索，默认包含子文件夹。</p>
      <div class="dh-entry-folder">${topAction}${button('同步图库', 'library-sync', canSync ? disabled : 'disabled')}${persistent}</div>
      <div class="dh-library-drop" data-library-drop>也可将设计稿目录拖到这里，在本页临时使用。</div>
      ${scopes ? '<ul class="dh-library-scopes">' + scopes + '</ul>' : '<p class="muted">尚未添加图库目录。</p>'}
      ${legacy}<p class="wb-note" role="status" data-library-progress ${notice ? '' : 'hidden'}>${escape(notice)}</p>
      <input type="file" data-entry-folder webkitdirectory multiple hidden>`, {footer});
  }

  async function refreshDesignScopes() {
    const operation = ++scopeRefresh;
    const records = await loadDesignScopes();
    const scopes = await Promise.all(records.map(async scope => ({...scope, permission: await scopePermission(scope)})));
    if (signal.aborted || operation !== scopeRefresh) return;
    const signature = JSON.stringify(scopes.map(({id, recursive, permission}) => [id, recursive, permission]));
    if (signature !== scopeSignature) invalidateDesigns();
    scopeSignature = signature;
    designScopes = scopes;
  }

  function invalidateDesigns() {
    folderIndex = null;
    for (const row of entryRows) {
      if (!Object.hasOwn(row.edited, 'design') &&
          row.result?.designs?.some(design => designStem(design.name) === row.values.design)) row.values.design = '';
      if (row.result) row.result = {...row.result, designs: []};
    }
  }

  async function updateLibrary(action) {
    if (libraryBusy || signal.aborted || isolated) return;
    const task = new AbortController();
    libraryJob = task;
    libraryBusy = true;
    libraryMessage = '';
    showLibrary();
    const current = () => !task.signal.aborted && !signal.aborted && libraryJob === task
      && dialog.open && Boolean(dialog.querySelector('[data-duohong-panel="gallery"]'));
    const progress = text => {
      libraryMessage = text;
      const region = dialog.querySelector('[data-library-progress]');
      if (current() && region) {
        region.hidden = false;
        region.textContent = text;
      }
    };
    try {
      await action(task.signal, progress);
      if (current()) {
        try { await refreshDesignScopes(); }
        catch (error) {
          if (!folderFiles.length) throw error;
          progress([libraryMessage, '长期目录设置暂不可用，本次目录仍可读取。'].filter(Boolean).join(' '));
        }
      }
    } catch (error) {
      if (current() && error?.name !== 'AbortError') progress(
        error?.name === 'SecurityError' || error?.name === 'NotAllowedError'
          ? '浏览器未授权读取此目录。请在独立工作台中选择可访问的图库目录。'
          : '图库操作未完成，请检查目录或共享盘连接后重试。'
      );
    } finally {
      if (libraryJob === task) {
        const show = current();
        libraryJob = null;
        libraryBusy = false;
        if (show) showLibrary();
      }
    }
  }

  async function addLibraryScope(signal, progress) {
    if (typeof window.showDirectoryPicker !== 'function') {
      progress('当前浏览器无法使用只读目录选择，可临时选择目录。');
      return;
    }
    const handle = await window.showDirectoryPicker({mode: 'read', id: 'tk-design-library'});
    signal.throwIfAborted();
    const records = await loadDesignScopes();
    for (const record of records) {
      if (await record.handle.isSameEntry(handle)) {
        progress('此目录已在图库范围中。');
        return;
      }
    }
    signal.throwIfAborted();
    await saveDesignScope({id: crypto.randomUUID(), handle, recursive: true});
    progress('已添加 ' + handle.name + '。');
  }

  async function readDesignLibrary(signal, progress) {
    let scopeError = false;
    try { await refreshDesignScopes(); }
    catch (error) {
      if (!folderFiles.length) throw error;
      scopeError = true;
    }
    signal.throwIfAborted();
    if (folderIndex && !scopeError) return folderIndex;
    const images = [];
    const warnings = scopeError ? ['长期图库设置暂不可用'] : [];
    for (const scope of scopeError ? [] : designScopes) {
      signal.throwIfAborted();
      if (scope.permission !== 'granted') {
        warnings.push(scope.handle.name + ' 待读取授权');
        continue;
      }
      const note = (done, total) => progress('正在读取 ' + scope.handle.name + ' ' + done + ' / ' + total);
      progress('正在读取 ' + scope.handle.name + ' 的文件列表…');
      try {
        const result = await indexDesignScope(scope, signal, note);
        for (const image of result.images) images.push(image);
        if (result.skippedDirectories || result.skippedFiles) {
          warnings.push(scope.handle.name + ' 跳过 ' + result.skippedDirectories + ' 个子目录、' + result.skippedFiles + ' 个文件');
        }
      } catch {
        signal.throwIfAborted();
        warnings.push(scope.handle.name + ' 暂不可访问');
      }
    }
    if (folderFiles.length) {
      const temporary = await indexDesignFiles(folderFiles, signal, (done, total) => progress('正在读取临时图库 ' + done + ' / ' + total), folderPaths);
      for (const image of temporary) images.push(image);
    }
    signal.throwIfAborted();
    const result = {images, warning: warnings.join('，')};
    if (!warnings.length) folderIndex = result;
    return result;
  }

  function startEntry() {
    if (!previewContext) return;
    if (!entryRows.length) {
      const saved = entryDrafts[previewContext.draftKey];
      entryRows = previewContext.order.lines.map((line, lineIndex) => {
        const values = productionDraft(line);
        const edited = {};
        for (const key of Object.keys(entryLabels)) {
          const value = saved?.[lineIndex]?.[key];
          if (key !== 'quantity' && typeof value === 'string') values[key] = edited[key] = value.slice(0, 240);
        }
        return {line, lineIndex, values, edited};
      }).filter(row => previewContext.child == null || row.lineIndex === previewContext.child);
      if (entryRows.some(row => Object.keys(row.edited).length)) entryMessage = '已恢复本次浏览会话核对过的录单字段。';
    }
    displayEntry();
  }

  function displayEntry() {
    const {order} = previewContext;
    const scroll = dialog.querySelector('[data-duohong-panel="entry"] .modal-body')?.scrollTop ?? 0;
    const disabled = entryRunning ? 'disabled' : '';
    const needsLibraryGrant = !entryRunning && designScopes.some(scope => scope.permission !== 'granted');
    const body = `<div class="dh-entry-top"><p class="dh-detail-meta"><strong>订单 ${escape(order.id)}</strong> <span class="muted">${previewContext.child == null ? order.lines.length + ' 条子单' : '子单 ' + (previewContext.child + 1)}</span></p>
      ${folderControl()}${button(entryRunning ? '匹配中…' : '自动匹配并填入', 'entry-match', `class="primary" ${disabled}`)}
      <p class="wb-note">型号取自购买规格，材质对照广墨壳体结构，图片名称按本地印花匹配。广墨开售状态待核对。</p></div>
      ${needsLibraryGrant ? `<div class="dh-entry-feedback"><p class="wb-note dh-review">图库目录待读取授权。</p>${button('授权读取图库', 'entry-authorize-library')}</div>` : ''}
      <div class="dh-entry-feedback" ${entryMessage ? '' : 'hidden'}><p class="wb-note${entryError ? ' dh-review' : ''}" data-entry-progress role="${entryError ? 'alert' : 'status'}">${escape(entryMessage)}</p>
      ${['DUOHONG_SCOPE', 'DUOHONG_CHANGED', 'DUOHONG_TAB'].includes(entryError) ? button('刷新订单', 'entry-refresh') : ''}</div>
      ${entryRows.map((row, index) => entryCard(row, index)).join('')}`;
    showDialog('entry', '自动录单', body, {footer: button('返回匹配预览', 'back-preview', disabled) + button('关闭', 'close', 'class="primary"')});
    dialog.querySelector('.modal-body').scrollTop = scroll;
  }

  function entryCard(row, index) {
    const {line, file, values, result, models} = row;
    const photo = file ? `<span class="dh-thumbnail"><img src="${escape(filePreview(file))}" alt=""></span>` : thumbnail(line);
    const preview = file || duohongOrderImage(line.image) || result?.designs?.length
      ? button(photo, 'entry-photo-preview', `class="dh-entry-photo-trigger" data-index="${index}" title="查看大图" aria-label="预览子单 ${row.lineIndex + 1} 图片" ${entryRunning ? 'disabled' : ''}`)
      : photo;
    const fields = Object.entries(entryLabels).map(([key, label]) => {
      const locked = entryRunning || key === 'quantity';
      const choices = key === 'model' && models?.length > 1 ? 'list="dh-entry-models-' + index + '"' : '';
      return `<label class="dh-entry-field">${label}<input type="text" autocomplete="off" data-entry-field="${key}" data-index="${index}" value="${escape(values[key])}" maxlength="240"
        ${locked ? 'readonly' : ''} ${choices} placeholder="待核对"></label>`;
    }).join('');
    function candidates(entries, kind, title) {
      if (!entries?.length) return '';
      const action = kind === 'designs' ? 'entry-photo-preview' : 'entry-candidate';
      return `<div class="dh-entry-candidates"><strong>${title}</strong><div>${entries.map((entry, choice) => `<button type="button" data-duohong-action="${action}" data-index="${index}" data-choice="${choice}" data-kind="${kind}" title="${escape(entry.path || entry.name)}" ${entryRunning && kind === 'designs' ? 'disabled' : ''}><img src="${escape(entry.url || filePreview(entry.file))}" alt="" loading="lazy"><span>${escape(entry.name)}${kind === 'recordedMaterials' ? `<small>${entry.sameSku ? '同 SKU' : '同商品其他 SKU'}</small>` : ''}</span></button>`).join('')}</div></div>`;
    }
    return `<article class="dh-match-line dh-entry-line" aria-label="子单 ${row.lineIndex + 1}">
      <div class="wb-detail-product">${preview}<div>
        <h3>子单 ${row.lineIndex + 1} · ${escape(lineLabel(line))}</h3>
        <p>${toText(line.attributes)} · SKU ${toText(line.skuId)}</p>
      </div></div>
      <p class="wb-note">原生产编码 ${toText(line.code)}</p>
      <div class="dh-entry-fields">${fields}</div>
      ${models?.length > 1 ? `<datalist id="dh-entry-models-${index}">${models.map(model => `<option value="${escape(model)}"></option>`).join('')}</datalist>` : ''}
      ${row.modelNotice ? `<p class="wb-note dh-review">${escape(row.modelNotice)}</p>` : ''}
      ${models?.length === 0 && !values.model ? '<p class="wb-note dh-review">型号待核对，请按本行购买规格确认机型和版本。</p>' : ''}
      ${result?.error ? `<p class="dh-review">${escape(result.error)}</p>` : ''}
      <div class="dh-match-actions">
        ${button(file ? '换本行订单图' : '补选本行订单图', 'entry-image', `class="wb-link" data-index="${index}" ${entryRunning ? 'disabled' : ''}`)}
        ${button('查全部广墨材质', 'entry-material-catalog', `class="wb-link" data-index="${index}" ${entryRunning ? 'disabled' : ''}`)}
        ${button('恢复原字段', 'entry-reset', `class="wb-link" data-index="${index}" aria-label="恢复子单 ${row.lineIndex + 1} 原字段" ${entryRunning ? 'disabled' : ''}`)}
        <input type="file" data-entry-image data-index="${index}" accept="image/*" hidden>
      </div>
      <p class="wb-note" data-entry-row-status role="status"></p>
      ${candidates(result?.recordedMaterials, 'recordedMaterials', '同店铺、同工厂 · 已录单材质参考')}
      ${candidates(result?.materials, 'materials', '广墨材质候选 · 按壳体结构')}
      ${candidates(result?.designs, 'designs', '本地设计稿候选 · 按印花')}
      ${result?.designs?.length && !result.matchedDesign && !values.design ? '<p class="wb-note">尚未唯一匹配图案和配色。点候选稿对照本行图片，可用「使用此图」填入名称。</p>' : ''}
    </article>`;
  }

  function showEntryPhoto(control) {
    const index = Number(control.dataset.index);
    const inPreview = control.dataset.duohongAction === 'preview-photo';
    const row = inPreview ? {line: previewContext?.order.lines[index], lineIndex: index} : entryRows[index];
    if (!row?.line || entryRunning || photoDialog.open) return;
    const source = row.file ? filePreview(row.file) : duohongOrderImage(row.line.image);
    const designs = row.result?.designs ?? [];
    if (!source && !designs.length) return;
    photoView = {row, designs, trigger: control};
    if (!photoDialog.isConnected) dialog.after(photoDialog);
    photoDialog.className = 'wb-modal dh-modal dh-photo-modal';
    photoDialog.setAttribute('aria-labelledby', 'dh-photo-title');
    photoDialog.innerHTML = `<section class="modal-layout wb-dialog" data-duohong-photo-view>
      <header class="modal-head"><h2 id="dh-photo-title">子单 ${row.lineIndex + 1} · 图片预览</h2>
        <button type="button" class="modal-close" data-photo-close aria-label="关闭图片预览" autofocus>×</button></header>
      <div class="modal-body">
        ${designs.length ? `<label class="dh-photo-picker">对照设计稿<select data-photo-design>
          <option value="">选择候选稿</option>${designs.map((item, choice) => `<option value="${choice}" title="${escape(item.path || item.name)}">${escape(item.name)}</option>`).join('')}
        </select></label>` : ''}
        <div class="dh-photo-pair">
          ${source ? photoFigure(source, '订单图') : '<p class="wb-note dh-photo-missing">本行暂无可预览的订单图。</p>'}
          <div data-photo-comparison hidden></div>
        </div>
      </div>
      <footer class="modal-foot"><button type="button" data-photo-close>${inPreview ? '返回匹配预览' : '返回录单'}</button>
        ${designs.length ? '<button type="button" class="primary" data-photo-use disabled>使用此图</button>' : ''}</footer>
    </section>`;
    const picker = photoDialog.querySelector('[data-photo-design]');
    if (picker && control.dataset.choice != null) {
      picker.value = control.dataset.choice;
      updatePhotoComparison(picker.value);
    }
    photoDialog.showModal();
  }

  function updatePhotoComparison(value) {
    const choice = value === '' ? null : photoView?.designs[Number(value)];
    const comparison = photoDialog.querySelector('[data-photo-comparison]');
    comparison.hidden = !choice;
    comparison.innerHTML = choice ? photoFigure(filePreview(choice.file), '本地设计稿') : '';
    photoDialog.querySelector('[data-photo-use]').disabled = !choice;
  }

  function materialCatalogue() {
    catalogueReady ??= loadMaterialCatalogue(signal).catch(error => {
      catalogueReady = null;
      throw error;
    });
    return catalogueReady;
  }

  function updateCatalogueResults(output, search) {
    const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const query = normalize(search);
    const matches = catalogueRow.entries.map((item, index) => ({item, index}))
      .filter(({item}) => normalize(item.name).includes(query));
    output.innerHTML = matches.length ? `<p class="wb-note">共 ${matches.length} 项</p><div>
      ${matches.map(({item, index}) => `<button type="button" data-duohong-action="entry-catalog-choice" data-choice="${index}"><img src="${escape(item.url)}" alt="" loading="lazy"><span>${escape(item.name)}</span></button>`).join('')}
    </div>` : '<p class="wb-note">没有匹配的材质。</p>';
  }

  async function openMaterialCatalogue(index) {
    const row = entryRows[index];
    if (entryRunning || !row) return;
    const version = ++dialogVersion;
    const options = {footer: button('返回自动录单', 'entry-catalog-back')};
    showDialog('entry-catalog', '广墨全材质目录', '<p class="wb-note" role="status">正在读取图片目录…</p>', options);
    try {
      const entries = await materialCatalogue();
      if (signal.aborted || version !== dialogVersion || !dialog.open) return;
      catalogueRow = {row, entries};
      const source = row.file ? `<span class="dh-thumbnail"><img src="${escape(filePreview(row.file))}" alt=""></span>` : thumbnail(row.line);
      showDialog('entry-catalog', '广墨全材质目录', `<div class="wb-detail-product">${source}<p>子单 ${index + 1} · ${toText(row.line.attributes)}</p></div>
        <label>搜索材质<input type="search" data-entry-catalog-search placeholder="例如 菲林、磁吸或卡包"></label>
        <div class="dh-entry-candidates" data-entry-catalog-results></div>`, {...options, focus: '[data-entry-catalog-search]'});
      updateCatalogueResults(dialog.querySelector('[data-entry-catalog-results]'), '');
    } catch {
      if (!signal.aborted && version === dialogVersion && dialog.open) {
        showDialog('entry-catalog', '广墨全材质目录', '<p class="notice" role="alert">广墨图册读取失败，请返回后重试。</p>', options);
      }
    }
  }

  async function authorizeEntryLibrary() {
    const pending = designScopes.filter(scope => scope.permission !== 'granted');
    if (entryRunning || !pending.length) return;
    if (!libraryTopLevel || pending.length !== 1) {
      gallery();
      return;
    }
    const version = dialogVersion;
    entryRunning = true;
    entryError = '';
    entryMessage = '等待浏览器确认图库读取权限…';
    displayEntry();
    let granted = false;
    try {
      granted = await requestScopePermission(pending[0]) === 'granted';
    } catch {}
    if (signal.aborted || !dialog.open || version !== dialogVersion) return;
    entryRunning = false;
    if (granted) {
      void matchEntry();
      return;
    }
    entryMessage = '图库仍待读取授权。可在「管理图库范围」检查目录。';
    displayEntry();
  }

  async function matchEntry() {
    if (!previewContext || entryRunning) return;
    const context = previewContext;
    const task = new AbortController();
    entryJob = task;
    entryRunning = true;
    entryError = '';
    entryMessage = '正在核对当前订单…';
    displayEntry();
    const current = () => !task.signal.aborted && !signal.aborted && entryJob === task && dialog.open;
    function progress(text) {
      if (!current()) return;
      entryMessage = text;
      const output = dialog.querySelector('[data-entry-progress]');
      if (output) {
        output.parentElement.hidden = false;
        output.textContent = text;
      }
    }
    try {
      const latest = await request('recheck', {connection: context.connection});
      if (!current()) return;
      const order = latest.orders.find(order => order.id === context.order.id && order.shop === context.order.shop);
      if (!order || !sameOrderLines(order.lines, context.order.lines)) {
        throw Object.assign(new Error(), {code: 'DUOHONG_CHANGED'});
      }
      const next = {...context, order, connection: latest.connection, orderScope: latest.status};
      const refreshedImages = order.lines.some((line, index) => line.image !== context.order.lines[index].image);
      if (refreshedImages) next.draftKey = await entryDraftKey(next).catch(() => '');
      if (!current()) return;
      previewContext = next;
      acceptMatchingSnapshot(latest);
      for (const row of entryRows) {
        const line = order.lines[row.lineIndex];
        if (!row.file && row.line.image !== line.image) {
          const previous = row.result;
          if (row.line.image) {
            row.edited = {};
            row.values = productionDraft(line);
          }
          if (!Object.hasOwn(row.edited, 'material') && previous?.matchedMaterial &&
              row.values.material === materialDraftName(previous.matchedMaterial.name)) {
            row.values.material = productionDraft(line).material;
          }
          if (!Object.hasOwn(row.edited, 'design') &&
              previous?.matchedDesign && row.values.design === designStem(previous.matchedDesign.name)) row.values.design = '';
          row.result = null;
        }
        row.line = line;
        row.models = entryModelCandidates(row.line);
        row.modelNotice = '';
        if (row.catalogueModel === row.values.model && !Object.hasOwn(row.edited, 'model')) row.values.model = '';
        row.catalogueModel = undefined;
        if (row.models.length === 1 && !row.values.model && !Object.hasOwn(row.edited, 'model')) row.values.model = row.models[0];
        if (refreshedImages && Object.keys(row.edited).length) saveEntryEdits(row);
      }
      for (const row of entryRows) {
        if (row.models.length < 2 || row.values.model || Object.hasOwn(row.edited, 'model')) continue;
        progress('正在查询多鸿型号目录 · 子单 ' + (row.lineIndex + 1));
        try {
          const {skuId, productId} = row.line;
          const {model, factory} = await request('lookupModel', {connection: latest.connection, orderId: order.id, skuId, productId});
          if (!current()) return;
          if (!row.models.includes(model) || !factory || (row.values.factory && row.values.factory !== factory)) {
            row.modelNotice = '当前工厂型号未核实，型号待核对。';
            continue;
          }
          if (!Object.hasOwn(row.edited, 'factory')) row.values.factory ||= factory;
          row.values.model = row.catalogueModel = model;
        } catch (error) {
          if (!current()) return;
          if (['DUOHONG_CHANGED', 'DUOHONG_SCOPE', 'DUOHONG_TAB'].includes(error?.code)) throw error;
          row.modelNotice = error?.detail || '多鸿目录未确认可选的通用型号，请核对原生下拉。';
        }
      }
      entryMessage = '已核对购买规格，正在准备材质和图库…';
      displayEntry();
      const hasImage = entryRows.some(row => row.file || duohongOrderImage(row.line.image));
      const libraryReady = hasImage
        ? readDesignLibrary(task.signal, progress).catch(() => ({images: [], warning: '图库读取失败'}))
        : Promise.resolve({images: [], warning: ''});
      const catalogue = await materialCatalogue().catch(() => []);
      if (!current()) return;
      materialIndex ??= hasImage && catalogue.length ? await indexMaterials(catalogue, task.signal) : undefined;
      if (!current()) return;
      const photos = new Map();
      for (const [index, row] of entryRows.entries()) {
        progress('正在核对壳体 · 子单 ' + (index + 1) + ' / ' + entryRows.length);
        const photo = await describeEntryPhoto(row.line, row.file, task.signal);
        if (!current()) return;
        photos.set(row, photo);
        const materials = matchEntryMaterials(photo.source, materialIndex ?? []);
        const recordedMaterials = recordedMaterialReferences(order.shop, row.line, latest.orders, catalogue);
        row.result = {...materials, recordedMaterials, designs: [], error: photo.error};
        if (!row.values.material && !Object.hasOwn(row.edited, 'material') && materials.matchedMaterial) {
          row.values.material = materialDraftName(materials.matchedMaterial.name);
        }
      }
      displayEntry();
      const {images: designs, warning} = await libraryReady;
      if (!current()) return;
      for (const [index, row] of entryRows.entries()) {
        progress('正在匹配子单 ' + (index + 1) + ' / ' + entryRows.length);
        const result = matchEntryDesigns(photos.get(row).source, designs);
        row.result = {...row.result, ...result};
        if (!row.values.design && !Object.hasOwn(row.edited, 'design') && result.matchedDesign) row.values.design = designStem(result.matchedDesign.name);
      }
      const failed = entryRows.filter(row => row.result.error).length;
      entryMessage = failed === entryRows.length
        ? '本单未取得可用于匹配的子单图片。'
        : (designs.length ? '匹配完成 · 已搜索 ' + designs.length + ' 张设计稿，请核对每行候选。'
          : '已生成材质候选 · 读取图库目录后可搜索设计稿。')
          + (failed ? ' 有 ' + failed + ' 条子单图片待处理。' : '');
      if (warning) entryMessage += ' 图库提示 ' + warning + '。';
      if (!catalogue.length) entryMessage += ' 广墨图册暂未读取。';
    } catch (caught) {
      if (current()) {
        entryError = caught?.code || 'DUOHONG_UNKNOWN';
        const issue = statusMessages[entryError];
        entryMessage = issue ? issue.join('。') : '匹配中断，请重新匹配。';
      }
    } finally {
      if (current()) {
        task.abort();
        entryJob = null;
        entryRunning = false;
        displayEntry();
      }
    }
  }

  function selectEntryFile(input) {
    if (entryRunning) return;
    if (input.hasAttribute('data-entry-folder')) {
      if (!input.files.length) return;
      setTemporaryFolder(input.files[0].webkitRelativePath.split('/')[0] || '所选目录', designFiles(input.files));
      if (dialog.querySelector('[data-duohong-panel="entry"]')) displayEntry();
      else showLibrary();
    } else if (input.hasAttribute('data-entry-image') && input.files[0]) {
      const row = entryRows[Number(input.dataset.index)];
      if (!row) return;
      releasePreviews();
      row.file = input.files[0];
      row.result = null;
      if (!Object.hasOwn(row.edited, 'material')) row.values.material = productionDraft(row.line).material;
      if (!Object.hasOwn(row.edited, 'design')) row.values.design = '';
      entryMessage = '';
      displayEntry();
    }
  }
  function setTemporaryFolder(name, files, paths) {
    folderFiles = files;
    folderPaths = paths;
    folderName = name;
    invalidateDesigns();
    releasePreviews();
    entryMessage = '';
    libraryMessage = files.length ? '已选择本次图库。' : '所选目录没有可读取的设计稿图片。';
  }

  function applyEntryCandidate(control) {
    const {index, kind, choice} = control.dataset;
    const row = entryRows[Number(index)];
    const candidate = row?.result?.[kind]?.[Number(choice)];
    if (!candidate?.name || !['materials', 'recordedMaterials'].includes(kind)) return;
    const name = materialDraftName(candidate.name);
    editEntryField(row, 'material', name);
    const card = control.closest('.dh-entry-line');
    const input = card.querySelector('[data-entry-field="material"]');
    input.value = name;
    input.focus({preventScroll: true});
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
    modelTarget = {orderId: order.id, skuId: line.skuId, productId: line.productId, connection};
    void prepareModel();
  }

  function confirmModel(ready) {
    const {before} = ready;
    showDialog('model-confirm', '确认保存型号', `${identity(ready)}
      <dl class="dh-match-values">${field('购买规格', before.attributes)}</dl>
      <section class="dh-model-change" aria-labelledby="dh-model-change-title">
        <h3 id="dh-model-change-title">本次变更</h3>
        <dl class="dh-match-values">${field('原型号', before.model)}${field('识别型号', ready.model)}
          ${field('原生产编码', before.code)}${field('预期生产编码', ready.afterCode)}</dl>
      </section>
      <section class="dh-model-change" aria-labelledby="dh-model-preserve-title">
        <h3 id="dh-model-preserve-title">保留原值</h3>
        <dl class="dh-match-values">${field('数量', before.quantity)}${field('工厂', before.factory)}
          ${field('颜色', before.color)}${field('材质', before.material)}${field('图片', before.image)}</dl>
      </section>`, {footer: button('返回预览', 'back-preview') + button('确认保存型号', 'save-model', 'class="primary"')});
  }

  async function prepareModel() {
    if (modelBusy || !modelTarget) return;
    const {connection, orderId, skuId, productId} = modelTarget;
    const current = ++dialogVersion;
    modelBusy = true;
    showDialog('model-wait', '正在识别型号', '<p class="muted" role="status" tabindex="-1">正在核对购买规格和工厂型号目录…</p>',
      {footer: '', focus: '[role="status"]'});
    try {
      const ready = await request('prepareModel', {connection, orderId, skuId, productId});
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      if (!ready?.approvalId || ready.orderId !== orderId || ready.skuId !== skuId || !ready.model || !ready.before || !ready.afterCode) {
        throw Object.assign(new Error(), {code: 'DUOHONG_CHANGED'});
      }
      modelBusy = false;
      approval = ready;
      confirmModel(ready);
    } catch (caught) {
      if (signal.aborted || current !== dialogVersion || !dialog.open) return;
      modelBusy = false;
      const issue = statusMessages[caught?.code] ?? ['型号确认未生成', '请核对多鸿的当前订单，再重新准备。'];
      showDialog('model-error', '识别型号', `<p class="notice" role="alert"><strong>${issue[0]}</strong> ${escape(caught?.detail || issue[1])}</p>`,
        {footer: button('返回预览', 'back-preview')});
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
      : field('本次识别型号', record.model);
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
      const child = control.hasAttribute('data-child') ? Number(control.dataset.child) : null;
      if (child != null && !order.lines[child]) return;
      void preview(order, snapshot.connection, child);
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
    else if (action === 'entry') startEntry();
    else if (action === 'library-open') void chrome.tabs.create({url: chrome.runtime.getURL('app.html?view=workbench-orders&gallery=1')});
    else if (action === 'library-legacy') dialog.querySelector('[data-entry-folder]')?.click();
    else if (action === 'library-add') void updateLibrary(addLibraryScope);
    else if (action === 'library-back') {
      if (galleryReturn === 'entry') displayEntry();
      else displayPreview();
    } else if (action === 'library-sync') {
      invalidateDesigns();
      void updateLibrary(async (signal, progress) => {
        const {images, warning} = await readDesignLibrary(signal, progress);
        progress('已同步 ' + images.length + ' 张图片。' + (warning ? ' ' + warning + '。' : ''));
      });
    } else if (action === 'library-remove' || action === 'library-permission') {
      const scope = designScopes.find(item => item.id === control.dataset.scope);
      if (!scope) return;
      void updateLibrary(async (_signal, progress) => {
        if (action === 'library-remove') await removeDesignScope(scope.id);
        else if (await requestScopePermission(scope) !== 'granted') progress('此目录仍未授权读取。');
      });
    }
    else if (action === 'entry-match') void matchEntry();
    else if (action === 'entry-authorize-library') void authorizeEntryLibrary();
    else if (action === 'entry-refresh') {
      dialog.close();
      void load('read', {}, {focus: 'read'});
    }
    else if (action === 'entry-image') dialog.querySelector('[data-entry-image][data-index="' + Number(index) + '"]')?.click();
    else if (action === 'entry-reset') {
      const row = entryRows[Number(index)];
      if (!row) return;
      row.edited = {};
      row.values = productionDraft(row.line);
      saveEntryEdits(row);
      const card = control.closest('.dh-entry-line');
      for (const input of card.querySelectorAll('[data-entry-field]')) input.value = row.values[input.dataset.entryField];
      card.querySelector('[data-entry-row-status]').textContent = '已恢复此子单的原字段。';
    }
    else if (action === 'entry-photo-preview' || action === 'preview-photo') showEntryPhoto(control);
    else if (action === 'entry-candidate') applyEntryCandidate(control);
    else if (action === 'entry-material-catalog') void openMaterialCatalogue(Number(index));
    else if (action === 'entry-catalog-back' || action === 'entry-catalog-choice') {
      if (action === 'entry-catalog-choice') {
        const match = catalogueRow?.entries[Number(control.dataset.choice)];
        if (!match) return;
        editEntryField(catalogueRow.row, 'material', materialDraftName(match.name));
      }
      ++dialogVersion;
      catalogueRow = null;
      displayEntry();
    }
    else if (action === 'model') startModel(Number(index));
    else if (action === 'back-preview') {
      modelTarget = approval = null;
      displayPreview();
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
  dialog.addEventListener('change', event => {
    if (event.target.matches('[data-entry-folder],[data-entry-image]')) selectEntryFile(event.target);
    if (event.target.matches('[data-entry-field="design"]') && !event.target.readOnly) {
      const row = entryRows[Number(event.target.dataset.index)];
      if (row) {
        event.target.value = designStem(event.target.value.trim());
        editEntryField(row, 'design', event.target.value);
      }
    }
    const id = event.target.dataset.libraryRecursive;
    const scope = designScopes.find(item => item.id === id);
    if (scope && !libraryBusy) {
      const {id, handle} = scope;
      const recursive = event.target.checked;
      void updateLibrary(() => saveDesignScope({id, handle, recursive}));
    }
  }, {signal});
  dialog.addEventListener('dragover', event => {
    if (!event.target.closest('[data-library-drop]')) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = libraryBusy || isolated ? 'none' : 'copy';
  }, {signal});
  dialog.addEventListener('drop', event => {
    if (!event.target.closest('[data-library-drop]')) return;
    event.preventDefault();
    if (libraryBusy || isolated) return;
    const roots = Array.from(event.dataTransfer?.items ?? []).map(item => item.webkitGetAsEntry?.()).filter(Boolean);
    if (roots.length !== 1 || !roots[0].isDirectory) {
      libraryMessage = '请拖入一个设计稿总目录，或点击上方按钮选择目录。';
      showLibrary();
      return;
    }
    const root = roots[0];
    void updateLibrary(async (signal, progress) => {
      progress('正在读取目录 ' + root.name + '…');
      const {files, paths, skipped} = await readDroppedDesigns(root, signal);
      signal.throwIfAborted();
      if (skipped && !files.length) { progress('此目录无法读取，请检查本地或共享盘权限。'); return; }
      setTemporaryFolder(root.name, files, paths);
      if (skipped) progress('已读取 ' + files.length + ' 张图片，另有 ' + skipped + ' 项无法读取。');
    });
  }, {signal});
  dialog.addEventListener('input', event => {
    const input = event.target;
    if (catalogueRow && input.hasAttribute('data-entry-catalog-search')) {
      updateCatalogueResults(dialog.querySelector('[data-entry-catalog-results]'), input.value);
      return;
    }
    const key = input.dataset.entryField;
    if (!key || !Object.hasOwn(entryLabels, key) || input.readOnly) return;
    const row = entryRows[Number(input.dataset.index)];
    if (row) editEntryField(row, key, input.value);
  }, {signal});
  dialog.addEventListener('cancel', event => {
    if (modelBusy && dialog.querySelector('[data-duohong-panel]')) event.preventDefault();
  }, {signal});
  photoDialog.addEventListener('change', event => {
    if (event.target.matches('[data-photo-design]')) updatePhotoComparison(event.target.value);
  }, {signal});
  photoDialog.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control || !photoView) return;
    if (control.hasAttribute('data-photo-close')) photoDialog.close();
    else if (control.hasAttribute('data-photo-zoom')) zoomPhoto(control.closest('figure'), Number(control.dataset.photoZoom));
    else if (control.hasAttribute('data-photo-use')) {
      const {row, designs} = photoView;
      const value = photoDialog.querySelector('[data-photo-design]').value;
      const choice = value === '' ? null : designs[Number(value)];
      const index = entryRows.indexOf(row);
      const field = dialog.querySelector(`[data-entry-field="design"][data-index="${index}"]`);
      if (!choice || !row.result?.designs.includes(choice) || !field) return;
      editEntryField(row, 'design', designStem(choice.name));
      field.value = row.values.design;
      photoDialog.close();
    }
  }, {signal});
  photoDialog.addEventListener('wheel', event => {
    const stage = event.target.closest('.dh-photo-stage');
    if (!stage || !event.deltaY || event.ctrlKey) return;
    event.preventDefault();
    zoomPhoto(stage.closest('figure'), -Math.sign(event.deltaY), event);
  }, {passive: false, signal});
  photoDialog.addEventListener('error', event => {
    if (!event.target.matches('.dh-photo-canvas > img')) return;
    const figure = event.target.closest('figure');
    figure.querySelector('.dh-photo-error').hidden = false;
    figure.querySelector('.dh-photo-tools').hidden = true;
    event.target.parentElement.remove();
    if (figure.closest('[data-photo-comparison]')) photoDialog.querySelector('[data-photo-use]').disabled = true;
  }, {capture: true, signal});
  photoDialog.addEventListener('close', () => {
    if (photoDialog.open) return;
    photoView?.trigger.focus({preventScroll: true});
    photoView = null;
    photoDialog.replaceChildren();
  }, {signal});
  dialog.addEventListener('close', () => {
    if (dialog.open || !dialog.querySelector('[data-duohong-panel]')) return;
    ++dialogVersion;
    libraryJob?.abort();
    libraryJob = null;
    libraryBusy = false;
    dialog.classList.remove('wb-modal', 'dh-modal');
    dialog.replaceChildren();
    resetEntry();
    previewContext = modelTarget = approval = displayedResult = null;
    listedResults = [];
    if (dialogTrigger?.isConnected) dialogTrigger.focus({preventScroll: true});
    else if (dialogTrigger) restoreFocus('read');
    dialogTrigger = null;
  }, {signal});

  function hideMissingImage(event) {
    if (!event.target.matches('.dh-thumbnail > img')) return;
    const fallback = event.target.previousElementSibling;
    if (fallback) fallback.hidden = false;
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
  else {
    void load();
    if (libraryTopLevel && new URLSearchParams(location.search).get('gallery') === '1') gallery();
    else void refreshDesignScopes().catch(() => {});
  }
  return {
    destroy() {
      listeners.abort();
      libraryJob?.abort();
      resetEntry();
      if (dialog.querySelector('[data-duohong-panel]')) {
        if (dialog.open) dialog.close();
        dialog.classList.remove('wb-modal', 'dh-modal');
        dialog.replaceChildren();
      }
      if (!modal) dialog.remove();
      photoDialog.remove();
      host.replaceChildren();
    }
  };
}
