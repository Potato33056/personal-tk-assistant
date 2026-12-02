import {duohongOrderImage, materialDraftName} from './duohong-auto-entry.js';

const count = value => Number.isSafeInteger(value) ? value.toLocaleString('zh-CN') : '—';
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

function statusControl({snapshot, busy, running, escape}) {
  if (!snapshot?.status) return '';
  const statuses = [...new Set([snapshot.status, ...(snapshot.statusOptions ?? [])])];
  return `<select data-order-status aria-label="多鸿订单状态" ${busy || running || statuses.length < 2 ? 'disabled' : ''}>
    ${statuses.map(status => `<option value="${escape(status)}" ${status === snapshot.status ? 'selected' : ''}>${escape(status)}订单</option>`).join('')}
  </select>`;
}

export function orderNotes(notes, escape) {
  const groups = [];
  for (const [kind, label] of [['flag', '旗标备注'], ['buyer', '买家留言']]) {
    const items = (notes ?? []).filter(note => note.kind === kind && note.text?.trim());
    if (items.length) groups.push(`<div class="dh-order-note dh-order-note--${kind}"><dt>${label}</dt>
      <dd>${items.map(note => `<p>${escape(note.text)}</p>`).join('')}</dd></div>`);
  }
  return groups.length ? `<dl class="dh-order-notes" aria-label="订单备注与买家留言">${groups.join('')}</dl>` : '';
}

export function renderReviewChoices(editor, row, escape, button) {
  if (editor.loading) return '<p class="wb-note" role="status">正在读取材质目录…</p>';
  const query = normalize(editor.search ?? '');
  const entries = editor.entries ?? [];
  const current = row?.values.material;
  const currentEntry = current && entries.find(item => materialDraftName(item.name) === current);
  const byName = new Map(entries.map(item => [item.name, item]));
  const rankedNames = new Set((editor.candidates ?? []).map(item => item.name));
  const ranked = [...rankedNames].map(name => byName.get(name)).filter(Boolean);
  if (ranked.length && currentEntry && !rankedNames.has(currentEntry.name)) ranked.push(currentEntry);
  const showRanked = !query && ranked.length > 0;
  const choices = showRanked ? ranked : entries.filter(item => normalize(item.name).includes(query));
  const error = editor.error ? `<p class="wb-note dh-review" role="alert">${escape(editor.error)}</p>` : '';
  if (!choices.length) return error || `<p class="wb-note" role="status">${query ? '没有匹配的材质。' : '暂无材质候选。'}</p>`;
  const pageSize = showRanked ? ranked.length : 6;
  const pages = Math.ceil(choices.length / pageSize);
  const page = Math.min(Math.max(0, editor.page || 0), pages - 1);
  const visible = choices.slice(page * pageSize, (page + 1) * pageSize);
  return error + `<div class="dh-review-choices${visible.length > 6 ? ' dh-review-choices--extra' : ''}">${visible.map(item => {
    const name = materialDraftName(item.name);
    const active = name === current;
    const image = item.url ? `<img src="${escape(item.url)}" alt="">` : '<span class="dh-choice-no-photo">暂无图</span>';
    return button(`${image}<span class="dh-choice-name">${active ? '<small>当前</small>' : ''}${escape(name)}</span>`, 'review-choice',
      `class="dh-material-choice" data-name="${escape(item.name)}" title="应用${escape(name)}" aria-label="将${escape(name)}用于当前子单"${active ? ' aria-current="true"' : ''}`);
  }).join('')}</div>` + (pages > 1 ? `<div class="dh-choice-pages" aria-label="材质候选翻页">
    <span>共 ${count(choices.length)} 款 · ${page + 1} / ${pages}</span>
    ${button('上一组', 'review-page', `class="wb-link" data-page="${page - 1}" ${page ? '' : 'disabled'}`)}
    ${button('下一组', 'review-page', `class="wb-link" data-page="${page + 1}" ${page + 1 < pages ? '' : 'disabled'}`)}</div>` : '');
}

function rowPhoto(ctx, line, row) {
  return row?.file && ctx.filePreview
    ? `<span class="dh-thumbnail"><span class="wb-no-image" hidden>暂无预览</span><img alt="本行补选订单图" src="${ctx.escape(ctx.filePreview(row.file))}"></span>`
    : ctx.thumbnail(line);
}

function reviewPanel(ctx, line, row, attrs) {
  const {editor, button, escape} = ctx;
  const searchHint = editor.entries?.length ? `搜索全部 ${count(editor.entries.length)} 款材质` : '搜索材质';
  const photo = rowPhoto(ctx, line, row);
  const source = row?.file || duohongOrderImage(line.image)
    ? button(`${photo}<span>放大${row?.file ? '补选图' : '原图'}</span>`, 'line-photo', `class="dh-review-photo" ${attrs}`)
    : `${photo}<span>子单原图</span>`;
  return `<section class="dh-material-editor" tabindex="-1" aria-label="纠正子单 ${editor.child + 1} 的材质" ${ctx.busy || ctx.running ? 'inert aria-busy="true"' : ''}>
    <div class="dh-review-head"><h3>改材质</h3><span>点选即保存到草稿${editor.hasNext ? '，并核对下一条' : ''}</span><input type="search" data-review-search aria-label="搜索材质" autocomplete="off" value="${escape(editor.search)}" placeholder="${searchHint}"></div>
    <div class="dh-review-compare">
      <div class="dh-review-source">${source}${row?.values.model ? `<small>${escape(row.values.model)}</small>` : ''}</div>
      <div data-review-results>${renderReviewChoices(editor, row, escape, button)}</div>
    </div>
  </section>`;
}

function materialFeedback(ctx, row) {
  if (ctx.needsReview(row)) {
    const suggested = row?.result?.materials?.[0]?.name;
    const hint = suggested ? ` title="参考候选：${ctx.escape(materialDraftName(suggested))}"` : '';
    return `<span class="wb-state wb-state--warning"${hint}>待核对</span>`;
  }
  return row?.edited?.material?.trim() ? '<span class="wb-state wb-state--good">人工已确认</span>' : '';
}

function draftFields(ctx, row, index, child, attrs, opened) {
  const {button, escape} = ctx;
  return `<div class="dh-line-fields" role="group" aria-label="子单 ${child + 1} 录单草稿">${Object.entries(ctx.entryLabels).map(([key, label]) => {
    const id = `dh-line-${index}-${child}-${key}`;
    let tools = '';
    let options = '';
    if (key === 'material') {
      const toggle = button(opened ? '收起' : '改材质', opened ? 'review-cancel' : 'line-review', `class="wb-link" ${attrs} aria-expanded="${opened}"`);
      const undo = button('撤销', 'review-undo', `class="wb-link" ${attrs} ${row?.materialUndo && !opened ? '' : 'hidden'} aria-label="撤销子单 ${child + 1} 上次材质修改"`);
      tools = `<span data-material-feedback>${materialFeedback(ctx, row)}</span><span class="dh-field-tools">${toggle}${undo}</span>`;
    } else if (key === 'color') {
      tools = `<small data-color-feedback ${row?.colorNotice ? '' : 'hidden'}>需核对</small>`;
    } else if (key === 'model' && row?.models?.length > 1) {
      options = `<datalist id="${id}-options">${row.models.map(model => `<option value="${escape(model)}"></option>`).join('')}</datalist>`;
    }
    return `<div class="dh-line-field"><div class="dh-field-caption"><label for="${id}">${label}</label>${tools}</div>
      <input id="${id}" type="text" autocomplete="off" maxlength="240" data-list-field="${key}" ${attrs} value="${escape(row?.values[key])}" ${key === 'quantity' ? 'readonly' : ''} ${options ? `list="${id}-options"` : ''}>${options}</div>`;
  }).join('')}</div>`;
}

function lineCard(ctx, order, index, line, child, notes) {
  const {button, escape, toText, lineLabel, canFillModel, editor} = ctx;
  const row = ctx.rows.get(`${index}:${child}`);
  const opened = editor?.index === index && editor.child === child;
  const locked = ctx.busy || ctx.running ? 'disabled' : '';
  const attrs = `data-index="${index}" data-child="${child}" ${locked}`;
  const link = (label, action) => button(label, action, `class="wb-link" ${attrs}`);
  const primary = link(row?.generated ? '重新自动录单' : '自动录单', 'line-entry');
  const actions = [link('查看草稿', 'line-draft')];
  if (canFillModel(order, line, ctx.snapshot.status)) actions.push(link('仅补填型号', 'line-model'));
  const image = rowPhoto(ctx, line, row);
  const photo = row?.file || duohongOrderImage(line.image)
    ? button(image, 'line-photo', `class="dh-list-photo" aria-label="预览子单 ${child + 1} 原图" ${attrs}`)
    : image;
  const identity = `<b>子单 ${child + 1}<span> / ${count(order.lines.length)}</span></b>`;
  const orderContext = child ? `<span class="dh-child-parent" title="订单 ${escape(order.id)}">订单尾号 ${escape(order.id.slice(-6))}</span>` : '';
  const childHeading = child && notes
    ? `<details class="dh-child-notes"><summary class="dh-child-heading">${identity}${orderContext}<span class="dh-child-note-toggle">本单备注</span></summary>${notes}</details>`
    : `<div class="dh-child-heading">${identity}${orderContext}</div>`;
  return `<div class="dh-order-line" data-order-line data-index="${index}" data-child="${child}" data-draft-row="${row ? escape(ctx.draftRowKey(row)) : ''}">
    ${childHeading}
    <div class="wb-product">${photo}<div><strong title="${escape(lineLabel(line))}">${escape(lineLabel(line))}</strong>
      ${line.skuId ? `<small class="muted">SKU ${escape(line.skuId)}</small>` : ''}</div></div>
    <div class="dh-order-value"><span class="dh-value-label">购买规格</span>${toText(line.attributes)}</div>
    <div class="dh-order-value"><span class="dh-value-label">当前生产编码</span>${toText(line.code)}</div>
    <div class="dh-row-actions">${primary}<details class="dh-extra"><summary aria-label="子单 ${child + 1} 更多操作" title="更多操作">⋯</summary><div>${actions.join('')}</div></details></div>
    ${draftFields(ctx, row, index, child, attrs, opened)}
  </div>${opened ? reviewPanel(ctx, line, row, attrs) : ''}`;
}

function compactProduct(ctx, order, index) {
  const line = order.lines[0];
  if (!line) return '';
  const row = ctx.rows.get(`${index}:0`);
  const photo = row?.file || duohongOrderImage(line.image) ? rowPhoto(ctx, line, row) : '';
  const title = ctx.lineLabel(line);
  const spec = line.attributes || row?.values.model || title;
  return `<span class="dh-compact-product" title="${ctx.escape([title, line.attributes].filter(Boolean).join(' · '))}">${photo}<span>${ctx.escape(spec)}</span></span>`;
}

function orderCard(ctx, order, index) {
  const {button, toText, escape, selected, busy, running} = ctx;
  const locked = busy || running || !order.lines.length ? 'disabled' : '';
  const notes = orderNotes(order.notes, escape);
  const expanded = !ctx.compact || ctx.isOrderExpanded(order);
  let body = '';
  if (expanded) {
    body = order.lines.length ? order.lines.map((line, child) => lineCard(ctx, order, index, line, child, notes)).join('')
      : '<p class="dh-missing muted">当前订单行未读取到商品信息。</p>';
  }
  const toggle = ctx.compact && order.lines.length ? button(expanded ? '收起录单' : '展开录单', 'order-toggle',
    `class="dh-order-toggle" data-index="${index}" aria-expanded="${expanded}" aria-controls="dh-order-body-${index}" ${locked}`) : '';
  const orderActions = expanded && order.lines.length > 1 ? `<details class="dh-extra dh-parent-extra"><summary aria-label="订单 ${escape(order.id)} 整单操作">整单操作</summary><div>
    ${button('整单自动录单', 'order-entry', `class="wb-link" data-index="${index}" ${locked}`)}${button('整单草稿', 'order-draft', `class="wb-link" data-index="${index}" ${locked}`)}</div></details>` : '';
  return `<article class="dh-order${expanded ? '' : ' dh-order--collapsed'}" data-index="${index}" aria-labelledby="dh-order-title-${index}">
    <header class="dh-order-meta"><input type="checkbox" data-order-select="${index}" aria-label="选择订单 ${escape(order.id)}" ${selected.has(index) ? 'checked' : ''} ${locked}>
      <h3 id="dh-order-title-${index}">订单 ${escape(order.id)}</h3>
      ${order.status ? `<span class="wb-state dh-order-status">${escape(order.status)}</span>` : ''}
      ${!expanded ? compactProduct(ctx, order, index) : ''}
      <span class="dh-order-shop" title="${escape(order.shop)}">${toText(order.shop)}</span>
      ${ctx.compact ? `<span class="dh-compact-count">${count(order.lines.length)} 条子单</span>` : ''}
      ${!notes ? '<small class="dh-empty-notes">未读取到备注</small>' : ''}${orderActions}${toggle}</header>
    ${notes}
    <div id="dh-order-body-${index}"${expanded ? ' class="dh-order-grid"' : ' hidden'}>${body}</div>
  </article>`;
}

export function renderOrderList(ctx) {
  const {snapshot, busy, isolated, permissionRequired, hasPending, hasResults, running, selected, issue, button, escape} = ctx;
  const orders = snapshot?.orders ?? [];
  const readLabel = permissionRequired ? '授权读取' : busy ? '读取中…' : snapshot ? '刷新订单' : '读取订单';
  const locked = busy || running;
  return `<div class="wb-workspace dh-workspace${ctx.compact ? ' dh-workspace--compact' : ''}">
    <div class="wb-toolbar"><p class="dh-source"><strong>多鸿 ERP</strong><span class="muted">我的订单（V6）</span><span class="wb-state${snapshot ? ' wb-state--good' : ''}">${snapshot ? '已读取' : '待读取'}</span>
      ${snapshot ? `<span class="dh-counts"><span>订单总数 <b>${count(snapshot.total)}</b></span><span>当前页 <b>${count(orders.length)} 单</b></span><span>子单 <b>${count(orders.reduce((sum, order) => sum + order.lines.length, 0))} 条</b></span></span>` : ''}</p>
      <div>${button('图库', 'gallery', `class="wb-link" ${locked ? 'disabled' : ''}`)}
      ${hasResults && !isolated ? button(hasPending ? '核对保存结果' : '查看保存结果', 'model-result', `class="wb-link" ${locked ? 'disabled' : ''}`) : ''}
      ${button(readLabel, permissionRequired ? 'authorize' : 'read', `class="primary" ${locked || isolated ? 'disabled' : ''}`)}</div></div>
    <section class="surface wb-products dh-orders" aria-labelledby="dh-orders-title" aria-busy="${busy}">
      <div class="wb-product-head"><h2 id="dh-orders-title">订单列表</h2>${statusControl(ctx)}
        ${orders.length ? `<div class="dh-list-mode" role="group" aria-label="订单列表布局">
          ${button('紧凑', 'list-mode', `data-mode="compact" aria-pressed="${Boolean(ctx.compact)}" ${locked ? 'disabled' : ''}`)}
          ${button('展开', 'list-mode', `data-mode="full" aria-pressed="${!ctx.compact}" ${locked ? 'disabled' : ''}`)}
        </div>` : ''}
        ${orders.length ? `<div class="dh-batch-actions">
          <span data-draft-totals>${draftTotals(ctx)}</span>
          ${running ? button('停止录单', 'stop-entry') : button('自动录单（' + selected.size + ' 单）', 'batch-entry', `class="primary" ${!selected.size || busy ? 'disabled' : ''}`)}
        </div>` : ''}</div>
      ${ctx.batchMessage ? `<p class="dh-batch-message" role="status">${escape(ctx.batchMessage)}</p>` : ''}
      ${orders.length ? `<div class="dh-scroll" role="region" aria-label="订单和子单" tabindex="0">${orders.map((order, index) => orderCard(ctx, order, index)).join('')}</div>`
      : `<div class="wb-empty"><strong role="${issue && !busy ? 'alert' : 'status'}">${busy ? '正在读取多鸿订单…' : issue ? escape(issue[0]) : '当前订单条件下没有记录'}</strong>${issue && !busy ? `<p>${escape(issue[1])}</p>` : ''}</div>`}
      <div class="wb-pagination"><span>${Number.isInteger(snapshot?.total) ? `共 ${count(snapshot.total)} 单${snapshot.pageSize > 0 ? ' · 每页 ' + count(snapshot.pageSize) + ' 单' : ''}` : '订单总数待读取'}</span>
        <div>${button('上一页', 'previous', `${!snapshot || snapshot.page <= 1 || locked ? 'disabled' : ''}`)}<span aria-live="polite">${snapshot?.pages > 0 ? `第 ${count(snapshot.page)} / ${count(snapshot.pages)} 页` : '—'}</span>
        ${button('下一页', 'next', `${!snapshot || snapshot.page >= snapshot.pages || locked ? 'disabled' : ''}`)}</div></div>
    </section></div>`;
}

function draftTotals(ctx) {
  const drafts = [...ctx.rows.values()].filter(row => row.generated || Object.keys(row.edited ?? {}).length);
  const pending = drafts.filter(ctx.needsReview).length;
  const status = drafts.length ? `<span class="dh-draft-count">${count(drafts.length)} 条草稿</span>` : '';
  const review = pending ? ctx.button(`${count(pending)} 条材质待核对`, 'review-first', `class="wb-link dh-pending" ${ctx.busy || ctx.running ? 'disabled' : ''}`) : '';
  return status + review;
}

export function syncListEdit(host, line, ctx) {
  const row = ctx.rows.get(`${line.dataset.index}:${line.dataset.child}`);
  if (!row) return;
  line.querySelector('[data-material-feedback]').innerHTML = materialFeedback(ctx, row);
  line.querySelector('[data-color-feedback]').hidden = !row.colorNotice;
  const editing = ctx.editor?.index === Number(line.dataset.index) && ctx.editor.child === Number(line.dataset.child);
  line.querySelector('[data-duohong-action="review-undo"]').hidden = !row.materialUndo || editing;
  host.querySelector('[data-draft-totals]').innerHTML = draftTotals(ctx);
  if (!ctx.batchMessage) host.querySelector('.dh-batch-message')?.remove();
}
