import {grantDuohongReadPermission, requestDuohong} from './duohong-client.js';
import {orderNotes, renderOrderList, renderReviewChoices, syncListEdit} from './duohong-list-view.js';
import {matchDraftRows} from './duohong-draft-match.js';
import {
  designFiles, duohongOrderImage, indexDesignFiles, indexDesignScope, indexMaterials, loadMaterialCatalogue,
  materialDraftName, productionDraft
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
  DUOHONG_STATUS: ['订单状态切换未确认', '请核对多鸿当前显示的订单状态，再重新读取。'],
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
  const pageScopeFiles = new Map();
  const needsFolderPicker = new Set();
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
  let rows = new Map();
  const selected = new Set();
  const draftCache = new Map();
  let editor = null;
  let batchMessage = '';
  let batchKeys = [];
  let batchRunning = false;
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
    if (key === 'material' || key === 'color') delete row.materialUndo;
    if (key === 'material' && row.values.material !== value && row.values.color) row.colorNotice = true;
    if (key === 'color') row.colorNotice = false;
    row.values[key] = value;
    row.edited[key] = value;
    const committed = draftCache.get(row.draftKey)?.[row.lineIndex];
    if (committed && committed !== row) {
      if (key === 'material' || key === 'color') delete committed.materialUndo;
      committed.values[key] = committed.edited[key] = value;
      committed.colorNotice = row.colorNotice;
    }
    if (key === 'material') batchMessage = '';
    saveEntryEdits(row);
  }

  function saveEntryEdits(row) {
    const draftKey = row.draftKey;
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

  const lineKey = (index, child) => index + ':' + child;
  const draftRowKey = row => row.draftKey + ':' + row.lineIndex;
  const orderKey = order => JSON.stringify([order.shop, order.id]);
  const needsReview = row => Boolean(row?.generated && !row.values.material?.trim());

  function listContext() {
    const results = availableModelResults();
    return {snapshot, busy:busy || entryRunning, isolated, issue:error ? statusMessages[error] ?? genericError : null,
      hasResults:results.length > 0, hasPending:results.some(row => ['unknown','saving','checking'].includes(row.outcome)),
      permissionRequired:error === 'DUOHONG_PERMISSION', selected, rows, editor, batchMessage, running:batchRunning,
      escape, button, toText, lineLabel, canFillModel, thumbnail, filePreview, needsReview, materialDraftName, entryLabels, draftRowKey};
  }

  function render() {
    const active = host.ownerDocument.activeElement;
    const action = host.contains(active) && active.matches('[data-duohong-action],[data-order-select],[data-order-select-all],[data-order-status]') ? {...active.dataset} : null;
    const field = host.contains(active) && active.dataset.listField;
    const fieldRow = field && active.closest('[data-draft-row]')?.dataset.draftRow;
    const scrollTop = host.querySelector('.dh-scroll')?.scrollTop ?? 0;
    const outer = host.closest('main, .main');
    const outerTop = outer?.scrollTop;
    host.innerHTML = renderOrderList(listContext());
    const partialSelection = host.querySelector('[data-order-select-all][aria-checked="mixed"]');
    if (partialSelection) partialSelection.indeterminate = true;
    const list = host.querySelector('.dh-scroll');
    if (list) list.scrollTop = scrollTop;
    if (outer && outerTop != null) outer.scrollTop = outerTop;
    if (fieldRow) {
      const input = host.querySelector('[data-draft-row="' + CSS.escape(fieldRow) + '"] [data-list-field="' + CSS.escape(field) + '"]:not(:disabled)');
      if (input) {
        if (field === 'design' && input.value === designStem(active.value.trim())) input.value = active.value;
        input.focus({preventScroll:true});
        input.setSelectionRange(active.selectionStart,active.selectionEnd,active.selectionDirection);
      }
    } else if (action) {
      const match = [...host.querySelectorAll('[data-duohong-action]:not(:disabled),[data-order-select]:not(:disabled),[data-order-select-all]:not(:disabled),[data-order-status]:not(:disabled)')]
        .find(control => Object.entries(action).every(([key,value]) => control.dataset[key] === value));
      match?.focus({preventScroll:true});
    }
  }

  function originalRow(line, lineIndex, draftKey) {
    const values = productionDraft(line), edited = {};
    for (const key of Object.keys(entryLabels)) {
      const value = entryDrafts[draftKey]?.[lineIndex]?.[key];
      if (key !== 'quantity' && typeof value === 'string') values[key] = edited[key] = value.slice(0,240);
    }
    return {line, lineIndex, draftKey, values, edited, generated:false};
  }

  async function bindSnapshot(data, previous, valid) {
    const keys = await Promise.all(data.orders.map(order => entryDraftKey({order, connection:data.connection})));
    if (!valid()) return false;
    const sameScope = previous && ['scope','tabId','documentId'].every(k => data.connection[k] === previous.connection[k]);
    const oldOrders = new Map(sameScope ? previous.orders.map((order,i) => [orderKey(order),i]) : []);
    const selectedIds = new Set(sameScope ? [...selected].map(i => previous.orders[i]).filter(Boolean).map(orderKey) : []);
    selected.clear();
    const nextRows = new Map();
    data.orders.forEach((order,index) => {
      const key = keys[index], oldIndex = oldOrders.get(orderKey(order));
      const oldOrder = oldIndex == null ? null : previous.orders[oldIndex];
      const sameLines = oldOrder && sameOrderLines(oldOrder.lines, order.lines);
      if (sameLines && selectedIds.has(orderKey(order))) selected.add(index);
      const cached = draftCache.get(key);
      const next = order.lines.map((line,child) => {
        const prior = sameLines ? rows.get(lineKey(oldIndex,child)) : null;
        let row = cached?.[child];
        if (!row && prior && prior.line.image === line.image) row = prior;
        if (!row) {
          row = originalRow(line, child, key);
          if (prior && !prior.line.image) {
            row.file = prior.file;
            Object.assign(row.edited, prior.edited);
            Object.assign(row.values, prior.edited);
          }
        }
        const changedKey = row.draftKey !== key;
        row.line = line;
        row.draftKey = key;
        if ((changedKey || (!cached && prior)) && Object.keys(row.edited).length) saveEntryEdits(row);
        nextRows.set(lineKey(index,child),row);
        return row;
      });
      draftCache.delete(key);
      draftCache.set(key,next);
    });
    while (draftCache.size > Math.max(48,data.orders.length)) draftCache.delete(draftCache.keys().next().value);
    rows = nextRows;
    snapshot = data;
    if (editor) {
      const matches = [...rows].filter(([,row]) => draftRowKey(row) === editor.rowKey);
      if (matches.length === 1) [editor.index,editor.child] = matches[0][0].split(':').map(Number);
      else editor = null;
    }
    return true;
  }

  function targetFor(index, child = null) {
    const order = snapshot?.orders[index];
    return order && (child == null || order.lines[child]) ? {order, child} : null;
  }

  async function recheckTargets(targets, connection, valid, {exactImages = false} = {}) {
    const data = await request('recheck', {connection});
    if (!valid()) return null;
    const bound = targets.map(target => {
      const matches = data.orders.filter(o => o.id === target.order.id && o.shop === target.order.shop);
      const order = matches[0];
      if (matches.length !== 1 || !sameOrderLines(target.order.lines,order.lines) ||
          (exactImages && target.order.lines.some((line,i) => line.image !== order.lines[i].image))) {
        throw Object.assign(new Error(), {code:'DUOHONG_CHANGED'});
      }
      return {order, index:data.orders.indexOf(order), child:target.child};
    });
    if (!await bindSnapshot(data,snapshot,valid)) return null;
    return {data, bound};
  }

  function targetRows(target) {
    return target.order.lines.flatMap((line, i) => (target.child == null || target.child === i)
      ? [{order:target.order, row:rows.get(lineKey(target.index,i))}] : []);
  }

  function startEntry() {
    if (!previewContext) return;
    entryRows = targetRows(previewContext).map(item => item.row);
    entryMessage = entryRows.some(row => Object.keys(row.edited).length) ? '已恢复本次浏览会话核对过的录单字段。' : '';
    entryError = '';
    displayEntry();
  }

  function staleCode(code) {
    return ['DUOHONG_TAB','DUOHONG_SCOPE','DUOHONG_CHANGED','DUOHONG_LOGIN','DUOHONG_PERMISSION'].includes(code);
  }

  function invalidateSnapshot(code) {
    snapshot = null;
    rows = new Map();
    selected.clear();
    batchKeys = [];
    batchMessage = '';
    editor = null;
    error = code || 'DUOHONG_UNKNOWN';
    render();
  }

  async function openDraft(index, child, model = false) {
    const target = targetFor(index,child);
    if (!target || busy || batchRunning || dialog.open) return;
    const version = ++dialogVersion;
    const connection = snapshot.connection;
    const valid = () => !signal.aborted && dialogVersion === version && dialog.open;
    showDialog('entry-loading','核对当前订单','<p role="status">正在读取当前子单…</p>');
    try {
      const latest = await recheckTargets([target],connection,valid);
      if (!latest) return;
      const bound = latest.bound[0];
      previewContext = {...bound,connection:latest.data.connection,orderScope:latest.data.status};
      render();
      if (model && !canFillModel(bound.order,bound.order.lines[child],latest.data.status)) throw Object.assign(new Error(), {code:'DUOHONG_CHANGED'});
      if (model) startModel(child);
      else startEntry();
    } catch (err) {
      if (!valid()) return;
      const issue = statusMessages[err?.code] || genericError;
      invalidateSnapshot(err?.code);
      showDialog('entry-error','订单需要重新读取','<p class="notice" role="alert">'+issue.join('。')+'</p>');
    }
  }


  function restoreFocus(action) {
    const controls = Array.from(host.querySelectorAll('button:not(:disabled)[data-duohong-action]'));
    const matching = controls.find(control => control.dataset.duohongAction === action);
    const readControl = controls.find(control => ['read', 'authorize'].includes(control.dataset.duohongAction));
    (matching || readControl)?.focus({preventScroll: true});
  }

  async function load(action = 'read', payload = {}, {permission = false, focus = ''} = {}) {
    if (isolated || busy || entryRunning || batchRunning || signal.aborted) return;
    const current = ++operation;
    const previous = snapshot;
    editor = null;
    if (action === 'page' || action === 'status') {
      selected.clear();
    }
    batchKeys = [];
    batchMessage = '';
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
      if (!await bindSnapshot(data, previous, () => !signal.aborted && current === operation)) return;
      try {
        const result = await request('pendingModels');
        if (!signal.aborted && current === operation && Array.isArray(result?.pending)) {
          pendingModels = result.pending.map(record => ({...record, outcome: 'unknown', scope: data.connection.scope}));
        }
      } catch {}
    } catch (caught) {
      if (!signal.aborted && current === operation) invalidateSnapshot(caught?.code);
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

  function gallery() {
    ++dialogVersion;
    const source = dialog.querySelector('[data-duohong-panel]')?.dataset.duohongPanel;
    galleryReturn = source === 'entry' ? 'entry' : '';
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
    const canSync = folderFiles.length || designScopes.some(canReadScope);
    const scopes = designScopes.map(scope => `<li>
      <strong>${escape(scope.handle.name)}</strong>
      <label class="dh-library-recursive"><input type="checkbox" data-library-recursive="${escape(scope.id)}" ${scope.recursive ? 'checked' : ''} ${disabled}>包含子文件夹</label>
      ${canReadScope(scope) ? `<span class="wb-state wb-state--good">${scope.permission === 'granted' ? '可读取' : '本页可读取'}</span>` : button(needsFolderPicker.has(scope.id) ? '本页选择此目录' : '恢复读取授权', 'library-permission', `data-scope="${escape(scope.id)}" ${disabled}`)}
      ${button('从范围移除', 'library-remove', `data-scope="${escape(scope.id)}" ${disabled}`)}
    </li>`).join('');
    const notice = libraryMessage || (libraryBusy ? '正在读取图库设置…' : '');
    const legacy = folderName ? '<p class="wb-note">临时目录 ' + escape(folderName) + ' · ' + folderFiles.length + ' 张图片</p>' : '';
    const footer = galleryReturn ? button('返回', 'library-back', libraryBusy ? 'disabled' : '') : undefined;
    showDialog('gallery', '图库范围', `<p class="wb-note">添加设计稿总目录。图库在本机只读搜索，默认包含子文件夹。</p>
      <div class="dh-entry-folder">${topAction}${button('同步图库', 'library-sync', canSync ? disabled : 'disabled')}</div>
      <p class="wb-note" role="status" data-library-progress ${notice ? '' : 'hidden'}>${escape(notice)}</p>
      <div class="dh-library-drop" data-library-drop>拖入设计稿目录，可在浏览器支持时记住该目录。</div>
      ${scopes ? '<ul class="dh-library-scopes">' + scopes + '</ul>' : '<p class="muted">尚未添加图库目录。</p>'}
      ${legacy}
      <input type="file" data-entry-folder webkitdirectory multiple hidden>`, {footer});
  }

  function canReadScope(scope) {
    return scope.permission === 'granted' || pageScopeFiles.has(scope.id);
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
    for (const id of pageScopeFiles.keys()) {
      if (!scopes.some(scope => scope.id === id && scope.permission !== 'granted')) pageScopeFiles.delete(id);
    }
  }

  function invalidateDesigns() {
    folderIndex = null;
    for (const row of new Set([...draftCache.values()].flat().concat(entryRows))) {
      if (!Object.hasOwn(row.edited, 'design') &&
          row.result?.designs?.some(design => designStem(design.name) === row.values.design)) row.values.design = productionDraft(row.line).design;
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
      if (current() && error?.name === 'AbortError') progress('已取消本次操作。');
      else if (current()) progress(
        error?.name === 'SecurityError' || error?.name === 'NotAllowedError'
          ? '浏览器未授权读取此目录。可在本页重新选择或拖入目录。'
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
    progress('请在系统窗口选择设计稿目录。');
    const handle = await window.showDirectoryPicker({mode: 'read', id: 'tk-design-library'});
    progress('已选中「' + handle.name + '」，正在登记图库目录…');
    await rememberDirectory(handle, signal, progress);
  }

  async function rememberDirectory(handle, signal, progress) {
    signal.throwIfAborted();
    const records = await loadDesignScopes();
    for (const record of records) {
      if (await record.handle.isSameEntry(handle)) {
        signal.throwIfAborted();
        await saveDesignScope({...record, handle});
        needsFolderPicker.delete(record.id);
        progress('已读取 ' + handle.name + '。');
        return;
      }
    }
    signal.throwIfAborted();
    await saveDesignScope({id: crypto.randomUUID(), handle, recursive: true});
    progress('已添加 ' + handle.name + '。');
  }

  async function readDesignLibrary(signal, progress) {
    progress('正在准备图库文件清单…');
    const countProgress = name => (done,total) => progress('「' + name + '」正在分析 ' + done + ' / ' + total + ' 张');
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
        const files = pageScopeFiles.get(scope.id);
        if (files) {
          const selected = scope.recursive ? files : files.filter(file => file.webkitRelativePath.split('/').length === 2);
          const result = await indexDesignFiles(selected, signal, countProgress(scope.handle.name));
          for (const image of result) images.push(image);
        } else warnings.push(scope.handle.name + ' 待读取授权');
        continue;
      }
      const listing = found => progress('「' + scope.handle.name + '」正在列出文件，已找到 ' + found + ' 张图片');
      listing(0);
      try {
        const result = await indexDesignScope(scope, signal, countProgress(scope.handle.name), listing);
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
      const temporary = await indexDesignFiles(folderFiles, signal, countProgress(folderName), folderPaths);
      for (const image of temporary) images.push(image);
    }
    signal.throwIfAborted();
    const result = {images, warning: warnings.join('，')};
    if (!warnings.length) folderIndex = result;
    return result;
  }

  function displayEntry() {
    const {order} = previewContext;
    const scroll = dialog.querySelector('[data-duohong-panel="entry"] .modal-body')?.scrollTop ?? 0;
    const disabled = entryRunning ? 'disabled' : '';
    const pendingScopes = designScopes.filter(scope => !canReadScope(scope));
    const needsLibraryGrant = !entryRunning && pendingScopes.length;
    const singleScope = pendingScopes.length === 1 ? pendingScopes[0] : null;
    const needsSelection = singleScope && needsFolderPicker.has(singleScope.id);
    const grantHint = singleScope
      ? (needsSelection ? '请选择图库目录「' : '请允许读取图库目录「') + escape(singleScope.handle.name) + '」。'
      : '请选择需要授权的图库目录。';
    const body = `<div class="dh-entry-top"><p class="dh-detail-meta"><strong>订单 ${escape(order.id)}</strong> <span class="muted">${previewContext.child == null ? order.lines.length + ' 条子单' : '子单 ' + (previewContext.child + 1)}</span></p>
      ${folderControl()}${button(entryRunning ? '匹配中…' : '自动匹配并填入', 'entry-match', `class="primary" ${disabled}`)}
      <p class="wb-note">型号取自购买规格，材质对照广墨壳体结构。图片名称沿用多鸿原图名，缺少时按本地印花匹配。广墨开售状态待核对。</p></div>
      ${orderNotes(order.notes, escape)}
      ${needsLibraryGrant ? `<div class="dh-entry-feedback"><p class="wb-note dh-review">${grantHint}</p>${button(needsSelection ? '本页选择此目录' : '授权读取图库', 'entry-authorize-library')}<input type="file" data-entry-folder webkitdirectory multiple hidden></div>` : ''}
      <div class="dh-entry-feedback" ${entryMessage ? '' : 'hidden'}><p class="wb-note${entryError ? ' dh-review' : ''}" data-entry-progress role="${entryError ? 'alert' : 'status'}">${escape(entryMessage)}</p>
      ${['DUOHONG_SCOPE', 'DUOHONG_CHANGED', 'DUOHONG_TAB'].includes(entryError) ? button('刷新订单', 'entry-refresh') : ''}</div>
      ${entryRows.map((row, index) => entryCard(row, index)).join('')}`;
    showDialog('entry', '录单草稿', body, {footer: button('关闭', 'close', 'class="primary"')});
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
      ${row.colorNotice ? '<p class="wb-note dh-review">材质已修改，请核对所选材质的颜色。</p>' : ''}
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
    const compareDesigns = control.dataset.duohongAction === 'line-design';
    const inList = compareDesigns || control.dataset.duohongAction === 'line-photo';
    const row = inList ? rows.get(lineKey(index,Number(control.dataset.child))) : entryRows[index];
    if (!row?.line || entryRunning || photoDialog.open) return;
    const source = row.file ? filePreview(row.file) : duohongOrderImage(row.line.image);
    const designs = !inList || compareDesigns ? row.result?.designs ?? [] : [];
    if (!source && !designs.length && !compareDesigns) return;
    photoView = {row, designs, trigger: control, inList};
    if (!photoDialog.isConnected) dialog.after(photoDialog);
    photoDialog.className = 'wb-modal dh-modal dh-photo-modal';
    photoDialog.setAttribute('aria-labelledby', 'dh-photo-title');
    photoDialog.innerHTML = `<section class="modal-layout wb-dialog" data-duohong-photo-view>
      <header class="modal-head"><h2 id="dh-photo-title">子单 ${row.lineIndex + 1} · ${compareDesigns ? '对照图稿' : '图片预览'}</h2>
        <button type="button" class="modal-close" data-photo-close aria-label="关闭图片预览" autofocus>×</button></header>
      <div class="modal-body">
        ${designs.length ? `<label class="dh-photo-picker">对照设计稿<select data-photo-design>
          <option value="">选择候选稿</option>${designs.map((item, choice) => `<option value="${choice}" title="${escape(item.path || item.name)}">${escape(item.name)}</option>`).join('')}
        </select></label>` : compareDesigns ? '<p class="wb-note">暂无设计稿候选。可在图库中选择本地设计稿目录，再对本行自动录单。</p>' : ''}
        <div class="dh-photo-pair">
          ${source ? photoFigure(source, '订单图') : '<p class="wb-note dh-photo-missing">本行暂无可预览的订单图。</p>'}
          <div data-photo-comparison hidden></div>
        </div>
      </div>
      <footer class="modal-foot"><button type="button" data-photo-close>${inList ? '返回订单列表' : '返回录单'}</button>
        ${designs.length ? '<button type="button" class="primary" data-photo-use disabled>使用此图</button>' : ''}</footer>
    </section>`;
    const picker = photoDialog.querySelector('[data-photo-design]');
    if (picker && (control.dataset.choice != null || compareDesigns)) {
      const current = designs.findIndex(item => designStem(item.name) === row.values.design);
      picker.value = control.dataset.choice ?? String(Math.max(0,current));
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

  function authorizeEntryLibrary() {
    const pending = designScopes.filter(scope => !canReadScope(scope));
    if (entryRunning || !pending.length) return;
    if (pending.length !== 1) {
      gallery();
      return;
    }
    void authorizeScope(pending[0], true);
  }

  function folderNotice(input, message) {
    const panel = input.closest('[data-duohong-panel]');
    const inEntry = panel.dataset.duohongPanel === 'entry';
    const region = panel.querySelector(inEntry ? '[data-entry-progress]' : '[data-library-progress]');
    if (inEntry) {
      entryMessage = message;
      region.parentElement.hidden = false;
    } else libraryMessage = message;
    region.hidden = false;
    region.textContent = message;
  }

  function pickScopeFolder(scope) {
    const input = dialog.querySelector('[data-entry-folder]');
    if (scope) input.dataset.scope = scope.id;
    else delete input.dataset.scope;
    const nextStep = input.closest('[data-duohong-panel="entry"]') ? '收到文件清单后会自动继续匹配。' : '收到文件清单后即可同步图库。';
    folderNotice(input, '请在系统窗口选择' + (scope ? '「' + scope.handle.name + '」' : '设计稿目录') + '。' + nextStep);
    input.value = '';
    input.click();
  }

  async function authorizeScope(scope, fromEntry = false) {
    if (needsFolderPicker.has(scope.id)) { pickScopeFolder(scope); return; }
    const input = dialog.querySelector('[data-entry-folder]');
    if (input.dataset.authorizing) return;
    input.dataset.authorizing = 'true';
    folderNotice(input, '正在请求读取「' + scope.handle.name + '」，请在浏览器提示中确认。');
    let granted = false, blocked = false;
    try { granted = await requestScopePermission(scope) === 'granted'; }
    catch (error) { blocked = error.name === 'SecurityError'; }
    delete input.dataset.authorizing;
    if (signal.aborted || !input.isConnected || !dialog.open) return;
    if (granted) {
      if (fromEntry) void matchEntry();
      else void updateLibrary(() => {});
    } else {
      if (blocked || !libraryTopLevel) needsFolderPicker.add(scope.id);
      const message = needsFolderPicker.has(scope.id) ? '请选择「' + scope.handle.name + '」，供本页读取设计稿。' : '尚未取得「' + scope.handle.name + '」的读取权限。';
      if (fromEntry) { entryMessage = message; displayEntry(); }
      else { libraryMessage = message; showLibrary(); }
      if (blocked && navigator.userActivation?.isActive) pickScopeFolder(scope);
    }
  }

  function matchEntry() {
    if (!previewContext) return;
    return runTargets([previewContext], true);
  }

  async function runTargets(targets, inDialog = false) {
    const connection = inDialog ? previewContext?.connection : snapshot?.connection;
    if (!targets.length || !connection || busy || entryRunning || batchRunning || signal.aborted) return;
    const task = new AbortController();
    let originalRows = entryRows;
    const valid = () => !signal.aborted && !task.signal.aborted && entryJob === task && (!inDialog || dialog.open);
    entryJob = task;
    entryRunning = inDialog;
    batchRunning = !inDialog;
    editor = null;
    entryError = '';
    const paint = () => { if (inDialog && valid()) displayEntry(); };
    function progress(message) {
      if (!valid()) return;
      if (inDialog) entryMessage = message;
      else batchMessage = message;
      const output = inDialog ? dialog.querySelector('[data-entry-progress]') : host.querySelector('.dh-batch-message');
      if (output) {
        if (inDialog) output.parentElement.hidden = false;
        output.textContent = message;
      }
    }
    progress('正在核对当前订单…');
    render();
    paint();
    try {
      const start = await recheckTargets(targets,connection,valid);
      if (!start) return;
      const items = start.bound.flatMap(targetRows);
      if (!items.length) throw Object.assign(new Error(), {code:'DUOHONG_CHANGED'});
      originalRows = items.map(item => item.row);
      for (const item of items) item.row = {...item.row,values:{...item.row.values},edited:{...item.row.edited}};
      if (inDialog) {
        previewContext = {...start.bound[0],connection:start.data.connection,orderScope:start.data.status};
        entryRows = items.map(item => item.row);
      }
      const result = await matchDraftRows(items,start.data,{
        signal:task.signal, request, progress, paint,
        readCatalogue:materialCatalogue, readDesigns:readDesignLibrary,
        readMaterials:async (catalogue, jobSignal) => {
          if (materialIndex) return materialIndex;
          const index = await indexMaterials(catalogue,jobSignal);
          jobSignal.throwIfAborted();
          return materialIndex = index;
        }
      });
      if (!valid()) return;
      const finish = await recheckTargets(start.bound,start.data.connection,valid,{exactImages:true});
      if (!finish) return;
      const finalRows = finish.bound.flatMap(targetRows);
      for (const [i,{row}] of finalRows.entries()) {
        const matched = items[i].row;
        delete row.materialUndo;
        Object.assign(row,{values:matched.values, edited:matched.edited, models:matched.models, modelNotice:matched.modelNotice,
          catalogueModel:matched.catalogueModel, result:matched.result, generated:true});
      }
      batchKeys = finalRows.map(({row}) => draftRowKey(row));
      if (inDialog) {
        previewContext = {...finish.bound[0],connection:finish.data.connection,orderScope:finish.data.status};
        entryRows = finalRows.map(item => item.row);
        entryMessage = result.message;
      } else {
        const pending = finalRows.filter(({row}) => needsReview(row)).length;
        batchMessage = '本次已生成 ' + finalRows.length + ' 条子单草稿' + (pending ? '，其中 ' + pending + ' 条材质待核对。' : '。');
        if (result.failed) batchMessage += ' ' + result.failed + ' 条子单原图待读取。';
        if (result.warning) batchMessage += ' 图库提示 ' + result.warning + '。';
      }
    } catch (err) {
      if (!valid()) return;
      const code = err?.code || 'DUOHONG_UNKNOWN';
      const issue = statusMessages[code];
      const message = issue ? issue.join('。') : '匹配中断，请重新匹配。';
      if (staleCode(code)) invalidateSnapshot(code);
      if (inDialog) {
        entryRows = originalRows;
        entryMessage = message;
        entryError = code;
      } else batchMessage = message;
    } finally {
      if (entryJob === task) {
        const stopped = task.signal.aborted;
        task.abort();
        entryJob = null;
        entryRunning = batchRunning = false;
        if (stopped && !inDialog) batchMessage = '已停止本次录单。';
        if (!signal.aborted) {
          render();
          if (inDialog && dialog.open) displayEntry();
        }
      }
    }
  }

  function pendingRows(scopeKeys) {
    const pending = [...rows.entries()].filter(([,row]) => needsReview(row));
    if (scopeKeys) return pending.filter(([,row]) => scopeKeys.includes(draftRowKey(row)));
    if (!batchKeys.length) return pending;
    const recent = new Set(batchKeys);
    const inBatch = ([,row]) => recent.has(draftRowKey(row));
    return pending.filter(inBatch).concat(pending.filter(item => !inBatch(item)));
  }

  function orderScrollArea() {
    const list = host.querySelector('.dh-scroll');
    if (!list) return null;
    return getComputedStyle(list).overflowY === 'visible' ? host.closest('main, .main') : list;
  }

  function revealEditor(index, child, {editing = false, returnScroll} = {}) {
    const area = orderScrollArea();
    const row = host.querySelector('[data-order-line][data-index="' + index + '"][data-child="' + child + '"]');
    if (!area || !row) return;
    if (returnScroll != null) area.scrollTop = returnScroll;
    const panel = editing ? host.querySelector('.dh-material-editor') : null;
    const top = area.getBoundingClientRect().top + area.clientTop;
    const rowBounds = row.getBoundingClientRect();
    if (panel?.closest('.dh-line-field')) {
      const cell = panel.parentElement.getBoundingClientRect();
      panel.classList.toggle('dh-editor-above', cell.top - top > top + area.clientHeight - cell.bottom);
    }
    const bounds = panel ? panel.getBoundingClientRect() : rowBounds;
    // Keep the choices visible when the child and its open editor cannot fit together.
    const start = bounds.bottom - rowBounds.top > area.clientHeight ? bounds.top : rowBounds.top;
    // Move only the surface that owns these orders, even inside the native ERP iframe.
    area.scrollTop += Math.min(start - top, Math.max(0, bounds.bottom - (top + area.clientHeight)));
    if (!editing) {
      const controls = [...row.querySelectorAll('[data-duohong-action]:not(:disabled)')].filter(control =>
        !control.closest('details:not([open])') && control.getClientRects().length);
      const trigger = controls.find(control => control.dataset.duohongAction === 'line-review') ?? controls[0];
      trigger?.focus({preventScroll:true});
    }
  }

  async function reviewMaterial(index, child, scroll = false, scopeKeys) {
    const row = rows.get(lineKey(index,child));
    if (!row || busy || entryRunning || batchRunning) return;
    const rowKey = draftRowKey(row);
    const queue = scopeKeys ?? [rowKey];
    const next = {index, child, rowKey, queue, search:'', page:0, loading:true, entries:[], candidates:[],
      scrollTop:orderScrollArea()?.scrollTop ?? 0,
      hasNext:pendingRows(queue).some(([key]) => key !== lineKey(index,child))};
    editor = next;
    render();
    if (scroll) {
      revealEditor(index,child,{editing:true});
      next.scrollTop = orderScrollArea()?.scrollTop ?? 0;
    }
    host.querySelector('.dh-material-editor')?.focus({preventScroll:true});
    try {
      const entries = await materialCatalogue();
      if (signal.aborted || editor !== next) return;
      next.entries = entries;
      const candidates = [...(row.result?.recordedMaterials ?? []), ...(row.result?.materials ?? [])];
      next.candidates = [...new Map(candidates.map(item => [item.name,item])).values()].slice(0,6);
    } catch {
      if (editor !== next) return;
      next.error = '材质图册暂时无法读取，请收起后重试。';
    } finally {
      if (!signal.aborted && editor === next) {
        next.loading = false;
        updateReviewChoices();
        const search = host.querySelector('[data-review-search]');
        if (search && next.entries.length) search.placeholder = '搜索全部 ' + next.entries.length + ' 款材质';
        revealEditor(next.index,next.child,{editing:true});
      }
    }
  }

  function updateReviewChoices() {
    if (!editor) return;
    const output = host.querySelector('[data-review-results]');
    if (output) output.innerHTML = renderReviewChoices(editor,rows.get(lineKey(editor.index, editor.child)),escape,button);
  }

  function closeReview() {
    const current = editor;
    editor = null;
    render();
    revealEditor(current.index,current.child,{returnScroll:current.scrollTop});
  }

  // Dismiss the cell menu without replacing the control the user is about to click.
  host.ownerDocument.addEventListener('pointerdown', event => {
    if (!editor || busy || entryRunning || batchRunning) return;
    const panel = host.querySelector('.dh-line-field .dh-material-editor');
    const cell = panel?.closest('.dh-line-field');
    if (!cell || cell.contains(event.target)) return;
    const toggle = cell.querySelector('[data-duohong-action="review-cancel"]');
    const undo = cell.querySelector('[data-duohong-action="review-undo"]');
    toggle.dataset.duohongAction = 'line-review';
    toggle.setAttribute('aria-expanded','false');
    toggle.textContent = '改材质';
    undo.hidden = !rows.get(lineKey(editor.index,editor.child))?.materialUndo;
    editor = null;
    panel.remove();
  }, {signal});

  async function changeReviewMaterial(index, child, name) {
    if (busy || entryRunning || batchRunning) return;
    const current = editor;
    const undoing = name === undefined;
    const target = targetFor(index,child);
    const currentRow = rows.get(lineKey(index,child));
    if (!target || !currentRow) return;
    const rowKey = draftRowKey(currentRow);
    const undo = currentRow.materialUndo;
    if (undoing) {
      if (!undo || undo.rowKey !== rowKey || currentRow.values.material !== undo.applied) return;
    } else if (current?.rowKey !== rowKey || current.loading || !current.entries.some(item => item.name === name)) return;
    const valid = () => !signal.aborted && current === editor;
    busy = true;
    render();
    let bound;
    let row;
    let changed = false;
    try {
      const verified = await recheckTargets([target],snapshot.connection,valid,{exactImages:true});
      if (!verified) return;
      bound = verified.bound[0];
      row = rows.get(lineKey(bound.index,child));
      if (!valid() || !row || draftRowKey(row) !== rowKey) return;
      if (undoing) {
        if (row.materialUndo !== undo || row.values.material !== undo.applied) return;
        row.values.material = undo.value;
        if (undo.hadEdit) row.edited.material = undo.edit;
        else delete row.edited.material;
        row.colorNotice = undo.colorNotice;
        delete row.materialUndo;
        saveEntryEdits(row);
      } else {
        const applied = materialDraftName(name);
        const previous = {rowKey, applied, value:row.values.material, edit:row.edited.material,
          hadEdit:Object.hasOwn(row.edited,'material'), colorNotice:row.colorNotice};
        editEntryField(row,'material',applied);
        row.materialUndo = previous;
      }
      changed = true;
    } catch (err) {
      if (valid()) invalidateSnapshot(err?.code);
      return;
    } finally {
      busy = false;
      if (!changed && !signal.aborted) render();
    }
    const remaining = undoing ? [] : pendingRows(current.queue);
    editor = null;
    batchMessage = undoing ? '已撤销这条子单的材质修改。' : '子单 ' + (child + 1) + ' 草稿已改为「' + row.values.material + '」。'
      + (row.colorNotice ? '请核对该子单的颜色。' : '');
    if (remaining.length) {
      const [i,c] = remaining[0][0].split(':').map(Number);
      void reviewMaterial(i,c,true,current.queue);
    } else {
      render();
      revealEditor(bound.index,child,{returnScroll:undoing ? undefined : current.scrollTop});
    }
  }


  async function selectEntryFile(input) {
    if (entryRunning || batchRunning || busy) return;
    if (input.hasAttribute('data-entry-folder')) {
      const source = input.files;
      if (!source.length) { folderNotice(input, '未收到文件，可重新选择图库目录。'); return; }
      const name = source[0].webkitRelativePath.split('/')[0];
      const scope = designScopes.find(item => item.id === input.dataset.scope);
      const fromEntry = Boolean(input.closest('[data-duohong-panel="entry"]'));
      if (input.dataset.scope) {
        if (!scope) return;
        if (name !== scope.handle.name) {
          folderNotice(input, '所选目录是「' + name + '」，请选择「' + scope.handle.name + '」。');
          return;
        }
      }
      folderNotice(input, '已选中「' + name + '」，正在准备文件清单…');
      const files = [];
      const panel = input.closest('[data-duohong-panel]');
      for (const control of panel.querySelectorAll('button:not([data-duohong-action="close"]), [data-library-recursive]')) control.disabled = true;
      // Yield before accessing file metadata and between chunks so selection feedback stays visible.
      for (let offset = 0; offset < source.length; offset += 256) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (signal.aborted || !dialog.open || !input.isConnected) return;
        if (offset) folderNotice(input, '「' + name + '」正在整理文件 ' + offset + ' / ' + source.length);
        files.push(...designFiles(Array.prototype.slice.call(source, offset, offset + 256)));
      }
      if (scope) {
        pageScopeFiles.set(scope.id, files);
        invalidateDesigns();
        libraryMessage = files.length ? '已选中「' + name + '」。点击「同步图库」可分析设计稿。' : '「' + name + '」中没有可读取的设计稿图片。';
        if (fromEntry) void matchEntry();
        else showLibrary();
        return;
      }
      setTemporaryFolder(name || '所选目录', files);
      if (dialog.querySelector('[data-duohong-panel="entry"]')) displayEntry();
      else showLibrary();
    } else if (input.files[0]) {
      const inList = input.hasAttribute('data-list-image');
      const row = inList ? rows.get(lineKey(input.dataset.index,input.dataset.child)) : entryRows[Number(input.dataset.index)];
      if (!row || (inList && input.closest('[data-draft-row]')?.dataset.draftRow !== draftRowKey(row))) return;
      const previousUrl = filePreviews.get(row.file);
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl);
        filePreviews.delete(row.file);
      }
      row.file = input.files[0];
      row.result = null;
      row.generated = false;
      delete row.materialUndo;
      if (!Object.hasOwn(row.edited, 'material')) row.values.material = productionDraft(row.line).material;
      if (!Object.hasOwn(row.edited, 'design')) row.values.design = productionDraft(row.line).design;
      if (inList) {
        batchMessage = '已更换子单 ' + (row.lineIndex + 1) + ' 的订单图。';
        render();
      } else {
        entryMessage = '';
        displayEntry();
      }
    }
  }

  function restoreOriginalFields(row) {
    row.edited = {};
    row.values = productionDraft(row.line);
    row.colorNotice = false;
    row.generated = false;
    delete row.materialUndo;
    delete row.modelNotice;
    delete row.catalogueModel;
    saveEntryEdits(row);
  }
  function setTemporaryFolder(name, files, paths) {
    folderFiles = files;
    folderPaths = paths;
    folderName = name;
    invalidateDesigns();
    releasePreviews();
    entryMessage = '';
    libraryMessage = files.length ? '已选中「' + name + '」，共 ' + files.length + ' 张图片。点击「同步图库」可开始分析。' : '所选目录没有可读取的设计稿图片。';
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
      </section>`, {footer: button('返回订单列表', 'close') + button('确认保存型号', 'save-model', 'class="primary"')});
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
        {footer: button('返回订单列表', 'close')});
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
    const index = Number(control.dataset.index);
    const child = control.hasAttribute('data-child') ? Number(control.dataset.child) : null;
    if (action === 'stop-entry' && batchRunning) { entryJob?.abort(); return; }
    if (busy || entryRunning || batchRunning) return;
    if (action === 'clear-selection') {
      selected.clear();
      render();
    } else if (action === 'read' || action === 'authorize') void load('read', {}, {permission: action === 'authorize', focus: action});
    else if ((action === 'previous' || action === 'next') && snapshot) {
      void load('page', {direction: action, connection: snapshot.connection}, {focus: action});
    } else if (action === 'batch-entry' || action === 'line-entry' || action === 'order-entry') {
      const targets = action === 'batch-entry'
        ? [...selected].sort((a,b) => a-b).map(i => targetFor(i))
        : [targetFor(index,child)];
      void runTargets(targets.filter(Boolean));
    } else if (action === 'line-draft' || action === 'order-draft' || action === 'line-model') {
      dialogTrigger = control;
      void openDraft(index,child,action === 'line-model');
    } else if (action === 'line-photo' || action === 'line-design') showEntryPhoto(control);
    else if (action === 'line-image') control.closest('[data-order-line]')?.querySelector('[data-list-image]')?.click();
    else if (action === 'line-reset') {
      const row = rows.get(lineKey(index,child));
      if (!row || control.closest('[data-draft-row]')?.dataset.draftRow !== draftRowKey(row)) return;
      restoreOriginalFields(row);
      batchMessage = '已恢复子单 ' + (child + 1) + ' 的原字段。';
      render();
    }
    else if (action === 'line-review') void reviewMaterial(index,child);
    else if (action === 'review-first') {
      const pending = pendingRows();
      const first = pending[0];
      if (first) {
        const queue = batchKeys.includes(draftRowKey(first[1])) ? batchKeys : pending.map(([,row]) => draftRowKey(row));
        void reviewMaterial(...first[0].split(':').map(Number),true,queue);
      }
    } else if (action === 'review-choice' && editor) {
      void changeReviewMaterial(editor.index,editor.child,control.dataset.name);
    } else if (action === 'review-page' && editor) {
      editor.page = Math.max(0,Number(control.dataset.page) || 0);
      updateReviewChoices();
      host.querySelector('[data-review-results] button:not(:disabled)')?.focus({preventScroll:true});
    } else if (action === 'review-cancel' && editor) {
      closeReview();
    } else if (action === 'review-undo') {
      void changeReviewMaterial(index,child);
    } else if (action === 'gallery') {
      dialogTrigger = control;
      gallery();
    } else if (action === 'model-result') {
      dialogTrigger = control;
      showModelResults();
    }
  }, {signal});

  host.ownerDocument.addEventListener('keydown', event => {
    if (!editor || event.key !== 'Escape' || event.defaultPrevented || event.isComposing
      || host.ownerDocument.querySelector('dialog[open], :popover-open')) return;
    event.preventDefault();
    if (!busy && !entryRunning && !batchRunning) closeReview();
  }, {signal});

  host.addEventListener('change', event => {
    if (!snapshot || busy || batchRunning || entryRunning) return;
    const control = event.target;
    if (control.matches('[data-list-field]')) {
      editListField(control, true);
    } else if (control.matches('[data-list-image]')) {
      selectEntryFile(control);
    } else if (control.matches('[data-order-select-all]')) {
      selected.clear();
      if (control.checked) snapshot.orders.forEach((order, index) => {
        if (order.lines.length) selected.add(index);
      });
      render();
    } else if (control.matches('[data-order-select]')) {
      const index = Number(control.dataset.orderSelect);
      if (!snapshot.orders[index]?.lines.length) return;
      if (control.checked) selected.add(index); else selected.delete(index);
      render();
    } else if (control.matches('[data-order-status]') && control.value !== snapshot.status && snapshot.statusOptions?.includes(control.value)) {
      void load('status',{status:control.value,connection:snapshot.connection});
    }
  }, {signal});
  host.addEventListener('input', event => {
    if (event.target.matches('[data-list-field]')) {
      editListField(event.target, false);
    } else if (editor && event.target.matches('[data-review-search]')) {
      editor.search = event.target.value;
      editor.page = 0;
      updateReviewChoices();
    }
  }, {signal});

  function editListField(input, commit) {
    const {listField:key, index, child} = input.dataset;
    if (!snapshot || busy || entryRunning || batchRunning || input.readOnly || input.disabled ||
        !Object.hasOwn(entryLabels,key) || key === 'quantity') return;
    const line = input.closest('[data-order-line]');
    const row = rows.get(lineKey(index,child));
    if (!row || draftRowKey(row) !== line?.dataset.draftRow) return;
    const value = key === 'design' ? designStem(input.value.trim()) : input.value;
    if (commit && input.value !== value) input.value = value;
    if (Object.hasOwn(row.edited,key) && row.values[key] === value) {
      if (commit) syncListEdit(host,line,listContext(),{field:key,refreshTotals:false});
      return;
    }
    const firstEdit = !Object.hasOwn(row.edited,key);
    const wasEmpty = !row.values[key]?.trim();
    const priorMaterial = row.values.material;
    const priorNotice = row.colorNotice;
    const priorUndo = row.materialUndo;
    const priorMessage = batchMessage;
    editEntryField(row,key,value);
    const refreshTotals = firstEdit || wasEmpty !== !value.trim() || priorNotice !== row.colorNotice ||
      priorUndo !== row.materialUndo || priorMessage !== batchMessage;
    syncListEdit(host,line,listContext(),{field:key,refreshTotals});
    if (key === 'material' && editor?.rowKey === draftRowKey(row) && editor.entries.some(item => {
      const name = materialDraftName(item.name);
      return name === value || name === priorMaterial;
    })) updateReviewChoices();
  }

  dialog.addEventListener('click', event => {
    const control = event.target.closest('[data-duohong-action]');
    if (!control || control.disabled || modelBusy || !dialog.querySelector('[data-duohong-panel]')) return;
    const {duohongAction: action, index} = control.dataset;
    if (action === 'close') dialog.close();
    else if (action === 'gallery') gallery();
    else if (action === 'library-legacy') pickScopeFolder();
    else if (action === 'library-add') void updateLibrary(addLibraryScope);
    else if (action === 'library-back') {
      if (galleryReturn === 'entry') displayEntry();
      else dialog.close();
    } else if (action === 'library-sync') {
      invalidateDesigns();
      void updateLibrary(async (signal, progress) => {
        const {images, warning} = await readDesignLibrary(signal, progress);
        progress('已同步 ' + images.length + ' 张图片。' + (warning ? ' ' + warning + '。' : ''));
      });
    } else if (action === 'library-remove' || action === 'library-permission') {
      const scope = designScopes.find(item => item.id === control.dataset.scope);
      if (!scope) return;
      if (action === 'library-permission') void authorizeScope(scope);
      else void updateLibrary(() => removeDesignScope(scope.id));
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
      restoreOriginalFields(row);
      displayEntry();
      const card = dialog.querySelector('[data-entry-field][data-index="' + Number(index) + '"]').closest('.dh-entry-line');
      card.querySelector('[data-entry-row-status]').textContent = '已恢复此子单的原字段。';
      card.querySelector('[data-duohong-action="entry-reset"]').focus({preventScroll:true});
    }
    else if (action === 'entry-photo-preview') showEntryPhoto(control);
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
    else if (action === 'save-model' && approval && modelTarget) {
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
    const droppedHandle = event.dataTransfer.items[0]?.getAsFileSystemHandle?.().catch(() => null);
    void updateLibrary(async (signal, progress) => {
      const handle = await droppedHandle;
      if (handle?.kind === 'directory' && await scopePermission({handle}) === 'granted') {
        try { await rememberDirectory(handle, signal, progress); return; }
        catch { signal.throwIfAborted(); }
      }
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
    if (event.target.matches('[data-entry-folder]')) {
      folderNotice(event.target, '已取消选择。需要读取图库时可重新选择目录。');
      return;
    }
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
      const {row, designs, inList, trigger} = photoView;
      const value = photoDialog.querySelector('[data-photo-design]').value;
      const choice = value === '' ? null : designs[Number(value)];
      if (!choice || !row.result?.designs?.includes(choice)) return;
      if (inList && rows.get(lineKey(trigger.dataset.index,trigger.dataset.child)) !== row) return;
      const line = inList && host.querySelector('[data-draft-row="' + CSS.escape(draftRowKey(row)) + '"]');
      const field = inList ? line?.querySelector('[data-list-field="design"]')
        : dialog.querySelector(`[data-entry-field="design"][data-index="${entryRows.indexOf(row)}"]`);
      if (!field) return;
      editEntryField(row, 'design', designStem(choice.name));
      field.value = row.values.design;
      if (inList) syncListEdit(host,line,listContext());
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
    if (photoView?.trigger.isConnected) photoView.trigger.focus({preventScroll:true});
    else if (photoView?.inList) {
      const {row, trigger} = photoView;
      const live = host.querySelector('[data-draft-row="' + CSS.escape(draftRowKey(row)) + '"]');
      live?.querySelector('[data-duohong-action="' + CSS.escape(trigger.dataset.duohongAction) + '"]')?.focus({preventScroll:true});
    }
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
    const trigger = dialogTrigger?.dataset;
    render();
    if (trigger) {
      const anchor = Array.from(host.querySelectorAll('[data-duohong-action]')).find(control =>
        ['duohongAction','index','child'].every(key => control.dataset[key] === trigger[key]));
      if (anchor?.offsetWidth) anchor.focus({preventScroll:true}); else if (trigger.index != null && trigger.child != null) revealEditor(Number(trigger.index),Number(trigger.child));
      else restoreFocus('read');
    }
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
