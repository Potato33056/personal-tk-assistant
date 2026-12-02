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

function orderNotes(notes, escape) {
  const flag = '<path d="M3 1v14M4 3c3-2 5 2 9 0v6c-4 2-6-2-9 0z"/>';
  const message = '<path d="M2 2h12v9H7l-3 3v-3H2zM4 5h8M4 8h5"/>';
  const items = (notes ?? []).filter(note => note.text && ['flag', 'buyer'].includes(note.kind));
  if (!items.length) return '';
  return `<div class="dh-order-notes">${items.map(note => {
    const isFlag = note.kind === 'flag';
    const label = isFlag ? '旗标备注' : '买家留言';
    return `<span class="dh-order-note dh-order-note--${note.kind}"><svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">${isFlag ? flag : message}</svg><span><span class="dh-sr-only">${label}：</span>${escape(note.text)}</span></span>`;
  }).join('')}</div>`;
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

function lineCard(ctx, order, index, line, child) {
  const {button, escape, toText, lineLabel, canFillModel, needsReview, editor} = ctx;
  const row = ctx.rows.get(`${index}:${child}`);
  const hasDraft = row && (row.generated || Object.keys(row.edited ?? {}).length > 0);
  const review = hasDraft && needsReview(row);
  const opened = editor?.index === index && editor.child === child;
  const locked = ctx.busy || ctx.running ? 'disabled' : '';
  const attrs = `data-index="${index}" data-child="${child}" ${locked}`;
  const link = (label, action) => button(label, action, `class="wb-link" ${attrs}`);
  const material = row?.values.material;
  const suggested = !material && row?.result?.materials?.[0]?.name;
  const materialLabel = material || (suggested ? materialDraftName(suggested) : '');
  const materialText = hasDraft && materialLabel && !review && !opened
    ? button(escape(materialLabel), 'line-review', `class="dh-material-link" aria-label="修改子单 ${child + 1} 材质：${escape(materialLabel)}" ${attrs}`)
    : `<strong>${escape(materialLabel || '—')}</strong>`;
  const actions = [];
  let primary;
  if (opened) primary = link('收起', 'review-cancel');
  else if (!hasDraft) primary = link('自动录单', 'line-entry');
  else if (review) primary = link('改材质', 'line-review');
  else primary = link('查看草稿', 'line-draft');
  if (!hasDraft || review || opened) actions.push(link(hasDraft ? '查看草稿' : '手动录单', 'line-draft'));
  if (hasDraft && !review && !materialLabel && !opened) actions.push(link('改材质', 'line-review'));
  if (hasDraft) actions.push(link('重新自动录单', 'line-entry'));
  if (canFillModel(order, line, ctx.snapshot.status)) actions.push(link('仅补填型号', 'line-model'));
  const undo = row?.materialUndo && !opened
    ? button('撤销', 'review-undo', `class="wb-link" title="撤销上次材质修改" aria-label="撤销子单 ${child + 1} 上次材质修改" ${attrs}`)
    : '';
  const image = rowPhoto(ctx, line, row);
  const photo = row?.file || duohongOrderImage(line.image)
    ? button(image, 'line-photo', `class="dh-list-photo" aria-label="预览子单 ${child + 1} 原图" ${attrs}`)
    : image;
  return `<div class="dh-order-line" data-order-line data-index="${index}" data-child="${child}">
    <div class="wb-product">${photo}<div><strong title="${escape(lineLabel(line))}">${escape(lineLabel(line))}</strong>
      <small class="muted">子单 ${child + 1}${line.skuId ? ' · SKU ' + escape(line.skuId) : ''}${line.quantity != null ? ' · 数量 ' + escape(line.quantity) : ''}</small></div></div>
    <div class="dh-order-value"><span class="dh-narrow-label">购买规格</span>${toText(line.attributes)}</div>
    <div class="dh-order-value"><span class="dh-narrow-label">当前生产编码</span>${toText(line.code)}</div>
    <div class="dh-order-material"><span class="dh-narrow-label">草稿材质</span>${suggested ? '<small class="muted">参考候选</small>' : ''}${materialText}
      ${review ? '<span class="wb-state wb-state--warning">待核对</span>' : row?.edited?.material ? '<span class="wb-state wb-state--good">人工已确认</span>' : ''}</div>
    <div class="dh-row-actions">${primary}${undo}<details class="dh-extra"><summary aria-label="子单 ${child + 1} 更多操作" title="更多操作">⋯</summary><div>${actions.join('')}</div></details></div>
  </div>${opened ? reviewPanel(ctx, line, row, attrs) : ''}`;
}

function orderCard(ctx, order, index) {
  const {button, toText, escape, selected, busy, running} = ctx;
  const locked = busy || running || !order.lines.length ? 'disabled' : '';
  const orderActions = order.lines.length > 1 ? `<details class="dh-extra dh-parent-extra"><summary aria-label="订单 ${escape(order.id)} 整单操作">整单操作</summary><div>
    ${button('整单自动录单', 'order-entry', `class="wb-link" data-index="${index}" ${locked}`)}${button('整单草稿', 'order-draft', `class="wb-link" data-index="${index}" ${locked}`)}</div></details>` : '';
  return `<article class="dh-order">
    <header class="dh-order-meta"><input type="checkbox" data-order-select="${index}" aria-label="选择订单 ${escape(order.id)}" ${selected.has(index) ? 'checked' : ''} ${locked}>
      <strong>订单 <span>${escape(order.id)}</span></strong><span>${toText(order.shop)}</span>
      <span class="dh-order-status">${order.status ? `<span class="wb-state">${escape(order.status)}</span>` : ''}${orderActions}</span></header>
    ${orderNotes(order.notes, escape)}
    <div class="dh-order-grid">${order.lines.length
      ? order.lines.map((line, child) => lineCard(ctx, order, index, line, child)).join('')
      : '<p class="dh-missing muted">当前订单行未读取到商品信息。</p>'}</div>
  </article>`;
}

export function renderOrderList(ctx) {
  const {snapshot, busy, isolated, permissionRequired, hasPending, hasResults, running, selected, issue, button, escape} = ctx;
  const orders = snapshot?.orders ?? [];
  const readLabel = permissionRequired ? '授权读取' : busy ? '读取中…' : snapshot ? '刷新订单' : '读取订单';
  const drafts = [...ctx.rows.values()].filter(row => row.generated || Object.keys(row.edited ?? {}).length);
  const pending = drafts.filter(ctx.needsReview).length;
  const locked = busy || running;
  return `<div class="wb-workspace dh-workspace">
    <div class="wb-toolbar"><p class="dh-source"><strong>多鸿 ERP</strong><span class="muted">我的订单（V6）</span><span class="wb-state${snapshot ? ' wb-state--good' : ''}">${snapshot ? '已读取' : '待读取'}</span>
      ${snapshot ? `<span class="dh-counts"><span>订单总数 <b>${count(snapshot.total)}</b></span><span>当前页 <b>${count(orders.length)} 单</b></span><span>子单 <b>${count(orders.reduce((sum, order) => sum + order.lines.length, 0))} 条</b></span></span>` : ''}</p>
      <div>${button('图库', 'gallery', `class="wb-link" ${locked ? 'disabled' : ''}`)}
      ${hasResults && !isolated ? button(hasPending ? '核对保存结果' : '查看保存结果', 'model-result', `class="wb-link" ${locked ? 'disabled' : ''}`) : ''}
      ${button(readLabel, permissionRequired ? 'authorize' : 'read', `class="primary" ${locked || isolated ? 'disabled' : ''}`)}</div></div>
    <section class="surface wb-products dh-orders" aria-labelledby="dh-orders-title" aria-busy="${busy}">
      <div class="wb-product-head"><h2 id="dh-orders-title">订单列表</h2>${statusControl(ctx)}
        ${orders.length ? `<div class="dh-batch-actions">
          ${drafts.length ? `<span class="dh-draft-count">${count(drafts.length)} 条草稿</span>` : ''}
          ${pending ? button(`${count(pending)} 条材质待核对`, 'review-first', `class="wb-link dh-pending" ${locked ? 'disabled' : ''}`) : ''}
          ${running ? button('停止录单', 'stop-entry') : button('自动录单（' + selected.size + ' 单）', 'batch-entry', `class="primary" ${!selected.size || busy ? 'disabled' : ''}`)}
        </div>` : ''}</div>
      ${ctx.batchMessage ? `<p class="dh-batch-message" role="status">${escape(ctx.batchMessage)}</p>` : ''}
      ${orders.length ? `<div class="dh-order-head" aria-hidden="true"><span>订单商品</span><span>购买规格</span><span>当前生产编码</span><span>草稿材质</span><span>操作</span></div>
        <div class="dh-scroll" role="region" aria-label="订单和子单" tabindex="0">${orders.map((order, index) => orderCard(ctx, order, index)).join('')}</div>`
      : `<div class="wb-empty"><strong role="${issue && !busy ? 'alert' : 'status'}">${busy ? '正在读取多鸿订单…' : issue ? escape(issue[0]) : '当前订单条件下没有记录'}</strong>${issue && !busy ? `<p>${escape(issue[1])}</p>` : ''}</div>`}
      <div class="wb-pagination"><span>${Number.isInteger(snapshot?.total) ? `共 ${count(snapshot.total)} 单${snapshot.pageSize > 0 ? ' · 每页 ' + count(snapshot.pageSize) + ' 单' : ''}` : '订单总数待读取'}</span>
        <div>${button('上一页', 'previous', `${!snapshot || snapshot.page <= 1 || locked ? 'disabled' : ''}`)}<span aria-live="polite">${snapshot?.pages > 0 ? `第 ${count(snapshot.page)} / ${count(snapshot.pages)} 页` : '—'}</span>
        ${button('下一页', 'next', `${!snapshot || snapshot.page >= snapshot.pages || locked ? 'disabled' : ''}`)}</div></div>
    </section></div>`;
}
