import {duohongOrderImage} from './duohong-auto-entry.js';
import {skuPairs} from './duohong-sku.js';
import {orderNotes} from './duohong-order-flow.js';
import {eligibleSelection as selectable} from './duohong-desk-session.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[ch]);
const disabled = value => value ? ' disabled' : '';
const checked = value => value ? ' checked' : '';
const count = value => Number.isSafeInteger(value) ? value.toLocaleString('zh-CN') : '—';
const locked = state => state.busy || state.confirm || state.editor;

const statuses = {
  all: ['全部'], ready: ['可录单', 'active', 'tick'], partial: ['待补齐', 'active', 'pencil'],
  review: ['待复核', 'warning', 'alert'], waiting: ['待推送', 'neutral', 'send'],
  pushed: ['已推工厂', 'good', 'check'], unknown: ['待核对', 'warning', 'clock'],
  kept: ['已保留','neutral','check'], notes:['有备注','danger','flag']
};
const links = {all: '全部链接', new: '新链接', old: '旧链接', mixed: '混合订单', invalid: '无法识别'};
const icons = {
  refresh: 'M21 4v6h-6M3 20v-6h6M4 9a8.5 8.5 0 0 1 15-3l2 4M3 14l2 4a8.5 8.5 0 0 0 15-3',
  grid: 'M3 3h18v18H3zM3 9h18M3 15h18M11 9v12',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  factory: 'M3 21V4h4v9l7-5v5l7-5v13H3ZM8 17h.5M12 17h.5M16 17h.5',
  shop: 'M5 12v8h14v-8M5 4h14l3 6q-2 5-7 1-3 4-6 0-5 4-7-1ZM10 20v-5h4v5',
  link: 'M9 15l6-6M7 12l-2 2a4 4 0 1 0 6 6l3-3M10 7l3-3a4 4 0 1 1 6 6l-2 2',
  copy: 'M9 9h11v12H9zM5 15H3V3h12v2',
  note: 'M4 4h16v13H9l-5 4V4ZM8 9h8M8 13h5',
  flag: 'M5 21V4c6-5 9 5 15 0v11c-6 5-9-5-15 0',
  pencil: 'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',
  tick: 'M4 12l5 5L20 6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 16v-5M12 8h.1',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 8v5M12 16h.1',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
  send: 'M3 10l18-7-7 18-3-8-8-3ZM11 13 21 3',
  photo: 'M3 4h18v16H3zM3 16l5-5 4 4 4-6 5 7M9 8h.1',
  zoom: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5M7 10.5h7M10.5 7v7',
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7', close: 'M5 5l14 14M19 5 5 19'
};


function icon(name) {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}

function target(index, child) {
  return ` data-index="${escape(index)}"` + (child == null ? '' : ` data-child="${escape(child)}"`);
}

function button(action, content, attrs = '', className = '') {
  return `<button type="button" class="${className}" data-dh="${action}"${attrs}>${content}</button>`;
}

function iconButton(action, name, label, attrs = '') {
  return button(action, icon(name), ` aria-label="${escape(label)}" title="${escape(label)}"${attrs}`, 'desk-link desk-icon');
}

function choices(options, current) {
  return options.map(([value, text]) => `<option value="${escape(value)}"${current === value ? ' selected' : ''}>${escape(text)}</option>`).join('');
}

function factoryName(orders) {
  const factories = [...new Set(orders.flatMap(order => order.lines.map(line => line.values.factory)).filter(Boolean))];
  return factories.length > 1 ? '多个工厂' : factories[0] || '';
}

function toolbar(state) {
  const {snapshot, simulated, permissionRequired, autoSave, autoPush, canAutomate} = state;
  const off = disabled(locked(state));
  const toggle = (key, label, enabled) => `<label class="desk-switch">${label}
    <input type="checkbox" role="switch" data-dh="${key}"${checked(enabled)}${disabled(locked(state) || !canAutomate)}>
    <span aria-hidden="true">${icon('tick')}</span></label>`;
  const factory = !simulated && state.orders.some(o=>o.lines.some(l=>!l.values.factory || l.needsLookup)) ?
    '' : factoryLabel(state, factoryName(state.orders));
  const source = simulated ? '本机模拟' : snapshot ? '多鸿已连接' : '多鸿 V6';
  return `<header class="desk-head">
    <h1>订单匹配与推单</h1>
    <span class="desk-source${simulated ? ' is-demo' : snapshot ? ' is-live' : ''}">${source}</span>
    ${factory ? `<span class="desk-factory">${icon('factory')}${simulated?'':'工厂 '}${escape(factory)}</span>` : ''}
    <div class="desk-automation">
      ${toggle('auto-save', '自动保存', autoSave)}
      ${toggle('auto-push', '自动推单', autoPush)}
      <span class="desk-tip" tabindex="0" title="仅处理启用后的新订单。含旧链接的订单补齐并核对后仍需手动推送。">含旧链接不自动推单 ${icon('info')}</span>
    </div>
    ${button('sku-table', icon('grid') + 'SKU 对照表', disabled(state.busy))}
    ${button(permissionRequired ? 'grant' : 'refresh', icon('refresh') +
      (permissionRequired ? '授权读取' : snapshot ? '刷新订单' : '读取订单'), off, snapshot ? '' : 'primary')}
  </header>`;
}

function matchProgress(state) {
  const {scan,snapshot,autoMatch,orders}=state;
  if (!state.canSave || !snapshot || state.confirm || snapshot.status!=='待审核') return '';
  const running=scan?.running;
  const total=orders.length;
  const done=scan ? total-scan.todo.size : 0;
  const current=orders[scan?.current];
  const ready=orders.filter(o=>o.status==='ready').length;
  const review=orders.filter(o=>['review','kept','unknown'].includes(o.status)).length;
  const title=!total?'本页暂无订单':running ? (scan.pause?'本单结束后暂停':'正在核对 #'+current.id) :
    scan?.paused?'已暂停':scan?'本页匹配完成':autoMatch?'等待匹配':'自动匹配已关闭';
  const run=running?'暂停':scan?.paused?'继续匹配':scan?'重新匹配本页':'匹配本页';
  const off=disabled(!running && locked(state));
  const percent=n=>total?Math.round(n*10000/total)/100:0;
  const checkedCount=scan?done+' / '+total+' 单':'共 '+total+' 单';
  return `<div class="desk-match">
    <strong>待审核 · 第 ${count(snapshot.page)} 页</strong>
    <label class="desk-switch">自动匹配<input type="checkbox" role="switch" data-dh="auto-match"${checked(autoMatch)}${off}>
      <span aria-hidden="true">${icon('tick')}</span></label>
    ${button('run-match',run,off+disabled(!total || running && scan.pause))}
    <div class="desk-match-flow">
      <div role="status"><strong>${escape(title)}</strong><span>${checkedCount}</span></div>
      <div class="desk-match-track" role="progressbar" aria-label="本页核对进度" aria-valuemin="0" aria-valuemax="${total||1}" aria-valuenow="${done}">
        <i style="width:${percent(scan?ready:0)}%"></i><i style="width:${percent(scan?review:0)}%"></i>
        <i style="width:${percent(Math.max(0,done-ready-review))}%"></i>
      </div>
    </div>
    <span class="desk-match-hint">匹配只查目录，不保存、不推单</span>
  </div>`;
}

function filters(state) {
  const {orders, snapshot, shop, query, link, tab} = state;
  const off = disabled(locked(state));
  const shops = new Set(orders.map(order => order.shop).filter(Boolean));
  if (shop) shops.add(shop);
  const tabs = Object.entries(statuses).map(([key, [label, tone]]) => {
    const total = key === 'all' ? orders.length : key==='notes' ? orders.filter(o=>orderNotes(o).length).length :
      orders.filter(order => order.status === key).length;
    if (key === 'review' && orders.some(order=>order.matchNeeded)) {
      label = orders.every(order=>order.status!=='review' || order.matchNeeded) ? '待匹配' : '待匹配或复核';
    }
    if (['unknown','kept'].includes(key) && !total && key !== tab) return '';
    return button('tab', `${key==='notes'?icon('flag'):''}${label}<span class="desk-count ${tone && total ? 'tone-' + tone : ''}">${snapshot ? count(total) : '—'}</span>`,
      ` data-value="${key}" aria-pressed="${key === tab}"${state.scan?.running?'':off}`, 'desk-tab');
  }).join('');
  return `<div class="desk-filters">
    <div role="group" aria-label="本页订单状态" class="desk-tabs">${tabs}
      ${button('filters',icon('search')+(state.filtersOpen?'收起筛选':'筛选'),off+' aria-expanded="'+!!state.filtersOpen+'"','desk-link desk-more')}
    </div>
    <div class="desk-controls${state.filtersOpen?' is-open':''}${shop || query || link!=='all'?' is-filtered':''}">
      <label>${icon('link')}<select data-dh="link" aria-label="链接类型"${off}>${choices(Object.entries(links), link)}</select></label>
      <label>${icon('shop')}<select data-dh="shop" aria-label="本页店铺"${off}>${choices([['', '全部店铺'], ...[...shops].map(name => [name, name])], shop)}</select></label>
      <label class="desk-query">${icon('search')}<input data-dh="query" type="search" autocomplete="off" value="${escape(query)}" aria-label="搜索本页订单号、SKU ID 或图片名称" placeholder="搜本页订单号 / SKU ID / 图片名称"${off}></label>
      ${shop || query || link !== 'all' || tab !== 'all' ? button('reset', '重置', off, 'desk-link') : ''}
    </div>
  </div>`;
}

function selection(state) {
  const chosen = state.visible.filter(order => state.selected.has(order.index) && selectable(order));
  if (!chosen.length || state.confirm) return '';
  const save = chosen.filter(order => order.status === 'ready').length;
  const push = chosen.filter(order => order.status === 'waiting').length;
  const skipped = chosen.length - save - push;
  const auto = chosen.filter(order => order.status === 'ready' && state.autoIds?.has(order.index)).length;
  return `<div class="desk-selection">
    <strong>已选 ${count(chosen.length)} 单 · ${count(chosen.flatMap(order => order.lines).length)} 条子单</strong>
    ${skipped && state.canSave ? `<span>待补齐或复核，跳过 ${count(skipped)} 单</span>` : ''}
    ${state.autoPush && auto ? `<strong>保存核对后将自动推送 ${count(auto)} 单</strong>` : ''}
    ${button('clear', '取消选择', disabled(locked(state)), 'desk-link')}
    ${!state.simulated ? button('check-selection','匹配所选工厂和型号',disabled(locked(state)),save?'':'primary') : ''}
    ${button('save', `批量保存（${count(save)}）`, disabled(locked(state) || !state.canSave || !save), push ? '' : 'primary')}
    ${button('push', `手动推单（${count(push)}）`, disabled(locked(state) || !state.canPush || !push), push ? 'primary' : '')}
  </div>`;
}

function tableHead(state) {
  const available = state.visible.filter(selectable);
  const selected = available.filter(order => state.selected.has(order.index)).length;
  const all = selected > 0 && selected === available.length;
  return `<div class="desk-columns desk-grid">
    <label title="全选本页筛选结果，已推工厂和待核对订单除外">
      <input type="checkbox" data-dh="select-all" aria-label="全选本页可选订单"${checked(all)}${selected && !all ? ' aria-checked="mixed"' : ''}${disabled(locked(state) || !available.length)}>
      <span class="desk-wide">订单 / 店铺</span><span class="desk-narrow">全选本页</span>
    </label>
    <div class="desk-item-grid"><span>原始 SKU ID / 购买属性</span><span>生产型号</span><span>材质</span><span>颜色</span><span>图片名称</span><span>数量</span></div>
    <span>订单状态</span><span>操作</span>
  </div>`;
}

function picture(state, line, attrs, large = false) {
  const sample = state.simulated && Number.isInteger(line.sampleImage) && line.sampleImage >= 0 && line.sampleImage <= 8;
  const url = state.simulated ? '' : duohongOrderImage(line.image);
  if (!url && !sample) return '<span class="desk-image is-empty">暂无图</span>';
  const image = sample
    ? `<span class="desk-sample" data-sample="${line.sampleImage}"></span>`
    : `<img src="${escape(url)}" loading="lazy" referrerpolicy="no-referrer" alt="">`;
  return button('photo', image + (large ? icon('zoom') : ''), `${attrs} aria-label="预览原图 ${escape(line.skuId)}"`, 'desk-image');
}

function sku(line) {
  if (line.skuIssue) return '<span class="desk-amber">'+escape(line.skuRaw || '未读取到 SKU ID')+'（待核对）</span>';
  const raw = String(line.skuId ?? '');
  const parts = line.kind !== 'old' && /^(.+)-([^-]+)-([^-]+)$/.exec(raw);
  if (!parts) return `${line.kind === 'old' ? '<span class="desk-tag">旧链接</span>' : ''}${escape(raw || '未读取到 SKU ID')}`;
  const [, name, material, color] = parts;
  const valid = line.kind === 'new';
  return `${escape(name)}-<span class="${valid || line.values.material ? 'desk-blue' : 'desk-amber'}">${escape(material)}</span>-<span class="${valid ? 'desk-green' : 'desk-amber'}">${escape(color)}</span>`;
}

const tone = color => `<i class="desk-swatch" data-color="${escape(color)}" aria-hidden="true"></i>`;

function orderHeader(state, order) {
  const {id, index, shop, kind, status} = order;
  const select = selectable(order)
    ? `<input type="checkbox" data-dh="select"${target(index)} aria-label="选择订单 ${escape(id)}"${checked(state.selected.has(index) || Boolean(state.confirm))}${disabled(locked(state))}>`
    : icon(['pushed','kept'].includes(status) ? 'check' : 'clock');
  return `<header class="desk-order-title">
    ${select}
    <div>
      <h3>${escape(id)}${iconButton('copy', 'copy', '复制订单号', target(index))}</h3>
      <span>${escape(shop || '—')}${kind === 'mixed' ? '<span class="desk-tag">混合订单</span>' : ''}</span>
    </div>
  </header>`;
}

function noteBlock(order) {
  const notes=orderNotes(order);
  if (!notes.length) return '';
  return `<div class="desk-notes" role="group" aria-label="订单 ${escape(order.id)} 的备注">${notes.map(note=>
    `<div class="desk-note is-${note.kind}"><strong>${icon(note.kind==='flag'?'flag':'note')}${note.kind==='flag'?'旗标备注':'买家留言'}</strong>
      <span>${escape(note.text)}</span></div>`).join('')}</div>`;
}

function lineItem(state, order, line, child) {
  const {values, issues = [], kind, colorCode} = line;
  const attrs = target(order.index, child);
  const warning = label => `<span class="desk-amber">${icon('alert')}${escape(label)}</span>`;
  const old = kind === 'old';
  const saved = line.filled;
  const source = state.snapshot?.orders?.[order.index];
  const modelOnly = !state.simulated && old && state.snapshot?.status === '待审核' &&
    source?.status === '已付款' && source.lines.length === 1 && /^\d+----\d+$/.test(line.code || '');
  const held=order.matchIssue && !line.confirmed;
  const model = held ? (order.status==='kept'?'保留原单':'待核对原单') :
    order.status==='queued' && !line.confirmed?'—':values.model ? escape(values.model) : warning('型号不明确');
  const basic = old && !saved && !['partial','pushed','unknown'].includes(order.status);
  const modelNote = old && (saved || order.status === 'partial')
    ? `<small class="desk-green">${icon('check')}${saved ? '资料已补齐' : '工厂和型号已保存'}</small>`
    : basic && !held ? '<small>仅录工厂和型号</small>' : '';
  const missing = empty => `<span class="desk-muted">${basic ? '—' : empty}</span>`;
  const material = values.material ? escape(values.material) : missing('待选择');
  const color = values.color ? tone(values.color) + escape(values.color)
    : colorCode && kind !== 'old' ? warning('未知 ' + colorCode) : missing('待选择');
  const description = [line.title, line.productId && `商品 ID ${line.productId}`, line.code && `原生产编码 ${line.code}`].filter(Boolean).join('\n');
  const editLabel = `编辑订单 ${order.id} 的第 ${child + 1} 条子单`;
  return `<div class="desk-item-grid desk-item"${attrs}>
    <div class="desk-sku">
      ${picture(state, line, attrs)}
      <div>
        <strong title="${escape(description)}">${sku(line)}</strong>
        <small>${escape(line.attributes || '购买属性未读取')}</small>
        ${!state.simulated && line.title ? `<small class="desk-title" title="${escape(line.title)}">${escape(line.title)}</small>` : ''}
      </div>
    </div>
    <div data-label="生产型号" title="${escape([values.factory, ...issues].filter(Boolean).join(' · '))}">
      ${selectable(order) && !order.matchIssue ? button('edit', model, `${attrs} aria-label="${escape(editLabel)}"${disabled(locked(state))}`, 'desk-value') : model}
      ${modelNote}
      ${!state.simulated ? '<small>'+escape(held?'未改动':values.factory ? '工厂 '+values.factory : '工厂待匹配')+'</small>' : ''}
      ${modelOnly && selectable(order) && !order.matchIssue && state.selected.has(order.index) ? button('prepare-model', '仅补型号', attrs + disabled(locked(state)), 'desk-link') : ''}
    </div>
    <div data-label="材质">${material}</div>
    <div data-label="颜色">${color}</div>
    <div data-label="图片名称">${values.design ? escape(values.design) : missing('待填写')}</div>
    <div data-label="数量">${escape(line.quantity ?? values.quantity ?? '—')}</div>
  </div>`;
}

function editCaption(line) {
  if (!line) return '复核';
  if (!line.values.model) return '补型号';
  if (line.values.material && !line.values.color && line.kind !== 'old') return '补颜色';
  return '复核';
}

function actions(state, order, editing) {
  const {index, lines, status} = order;
  const attrs = target(index) + disabled(locked(state));
  if (status==='queued') return state.scan?.current===index?'核对目录中':'—';
  if (status==='kept') return button('undo-keep','恢复复核',attrs,'desk-link');
  if (order.matchIssue) return button('review-match',state.reviewIndex===index?'收起':'查看原因',
    attrs+' aria-expanded="'+(state.reviewIndex===index)+'"','desk-next');
  if (status === 'unknown') return button('verify', '查结果', attrs, 'desk-link');
  if (status === 'pushed') return button('result', '查看结果', attrs, 'desk-link');
  if (editing) return button('cancel-edit', '收起' + icon('up'), target(index, state.editor.child) + disabled(state.busy), 'desk-link');
  if (!lines.length) return '—';
  const main = state.simulated ? 'desk-link' : 'desk-next';
  if (status === 'waiting') return button('push', '手动推单', target(index) + disabled(locked(state) || !state.canPush), main);
  const child = Math.max(0, lines.findIndex(line => status === 'partial' ? line.kind === 'old' && !line.filled : line.issues?.length));
  const editAttrs = target(index, child) + disabled(locked(state));
  if (lines[child].checkSource && !order.matchNeeded) return button('inspect','核对多鸿原单',editAttrs,main);
  const note = order.reason==='请人工核对订单备注';
  const caption = status === 'partial' ? '补齐资料' : note ? '查看备注' : status === 'review' ? editCaption(lines[child]) : '编辑';
  const edit = button('edit', caption + icon('down'), editAttrs, status==='partial'?main:'desk-link');
  if (order.matchNeeded && state.canSave) {
    return button('match-order', state.matching===index ? '匹配中…' : '匹配工厂和型号', attrs, main) +
      button('edit', '查看详情', editAttrs, 'desk-link');
  }
  const auto = state.autoPush && state.autoIds?.has(index);
  const saveText = auto ? '保存后自动推单' : state.simulated ? '保存' : order.kind==='old' ? '保存工厂和型号' : '保存到多鸿';
  const save = status === 'ready' && state.canSave ? button('save', saveText, attrs, main) : '';
  return state.simulated ? edit + save : save + edit;
}

function orderRow(state, order) {
  const {index, status, reason, lines} = order;
  const current=state.scan?.current===index;
  const [label, tone, symbol] = status==='queued' ? [current?'匹配中…':'排队中',current?'active':'neutral','clock'] :
    status==='ready'?['可录单','good','tick']:statuses[status] || statuses.review;
  const selected = state.selected.has(index) || state.confirm;
  const editing = state.editor?.index === index;
  const reviewing=order.matchIssue && state.reviewIndex===index;
  const badge=icon(symbol)+(order.matchNeeded?'待匹配':label);
  const reviewControl=order.matchIssue?'review-match':'edit';
  const reviewChild=Math.max(0,lines.findIndex(line=>line.issues.length));
  const canReview=status==='review' && !order.matchNeeded && lines.length && !lines[reviewChild].checkSource;
  return `<article class="desk-order${current?' is-matching':editing ? ' is-editing' : selected ? ' is-selected' : ''}" data-index="${escape(index)}" aria-label="订单 ${escape(order.id)}">
    <div class="desk-grid">
      ${orderHeader(state, order)}
      <div class="desk-lines">
        ${lines.map((line, child) => lineItem(state, order, line, child)).join('') || '<span class="desk-amber">未读取到子单明细</span>'}
      </div>
      <div class="desk-status">
        ${canReview ? button(reviewControl,badge,target(index,reviewChild)+disabled(locked(state))+' title="'+escape(reason)+'"','desk-badge tone-'+tone) :
          `<span class="desk-badge tone-${tone}" title="${escape(reason)}">${badge}</span>`}
        ${!state.simulated && status==='review' && !order.matchNeeded && reason ? `<small>${escape(order.matchIssue?'已跳过，未覆盖':reason)}</small>` : ''}
      </div>
      <div class="desk-actions">${actions(state, order, editing)}</div>
    </div>
    ${noteBlock(order)}
    ${reviewing?`<section class="desk-review-detail">
      <span>${escape(reason)}</span>
      ${button('retry-match','重新核对',target(index)+disabled(locked(state)))}
      ${button('keep-original','保留原单',target(index)+disabled(locked(state)),'primary')}
    </section>`:''}
    ${editing && lines[state.editor.child] ? editorPanel(state, order, lines[state.editor.child]) : ''}
  </article>`;
}

function editFields(editor, line, attrs) {
  const {values, mode} = editor;
  const {factory, model, material, color, design} = values;
  const field = name => ` data-dh="field" data-field="${name}"${attrs}`;
  const options = (entries, current) => {
    const list = new Map(entries);
    if (current && !list.has(current)) list.set(current, current + '（待核对）');
    return choices([['', '请选择'], ...list], current || '');
  };
  const materials = options(skuPairs.map(pair => [pair.material, pair.material]), material);
  const pairs = skuPairs.filter(pair => pair.material === material);
  const colors = options(pairs.map(pair => [pair.color, pair.color]), color);
  const models = [...new Set(line.candidates ?? [])];
  const restriction = pairs.find(pair => pair.color === color)?.restriction;
  const colorOnly = mode === 'review' && editCaption(line) === '补颜色' && pairs.length;
  if (colorOnly) {
    return `<fieldset class="desk-colors" aria-label="选择颜色">
      ${pairs.map(pair => `<label title="${escape(pair.restriction)}">
        <input type="radio" name="desk-color" value="${escape(pair.color)}"${field('color')}${checked(pair.color === color)}>
        ${tone(pair.color)}${escape(pair.color)} <small>${escape(pair.colorCode)}</small>${icon('check')}
      </label>`).join('')}
    </fieldset>`;
  }
  const complete = mode === 'complete';
  return `<div class="desk-fields${complete ? ' is-complete' : editor.basicOnly ? ' is-basic' : ''}">
    ${complete ? '' : `<label><span>工厂</span><input type="text"${field('factory')} value="${escape(factory)}"${factory || editor.lookupFactory ? ' readonly' : ''} placeholder="${editor.lookupFactory?'从多鸿匹配':''}"></label>
    <label><span>型号 <small>购买属性</small></span>
      <input type="text" list="desk-models" autocomplete="off"${field('model')} value="${escape(model)}">
      <datalist id="desk-models">${models.map(item => `<option value="${escape(item)}"></option>`).join('')}</datalist>
    </label>`}
    ${editor.basicOnly ? '' : `
    <label><span>材质 <small class="desk-blue">${escape(line.matCode)}</small></span><select${field('material')}>${materials}</select></label>
    <label><span>颜色 <small class="desk-green">${escape(line.colorCode)}</small></span><select${field('color')}>${colors}</select></label>
    <label><span>图片名称 ${line.kind === 'new' ? '<small>SKU ID 前缀</small>' : ''}</span><input type="text" autocomplete="off"${field('design')} value="${escape(design)}"></label>
    `}
    ${complete ? button('gallery', icon('photo') + '从图库选择', attrs) : `<label><span>数量</span><input readonly value="${escape(line.quantity ?? values.quantity ?? '—')}"></label>`}
  </div>${restriction ? `<span class="desk-amber">${escape(restriction)}</span>` : ''}`;
}

function editorPanel(state, order, line) {
  const {editor, busy} = state;
  const {index, child, mode, values, issues} = editor;
  const attrs = target(index, child) + disabled(busy);
  const complete = mode === 'complete';
  const colorOnly = mode === 'review' && editCaption(line) === '补颜色';
  const notes = order.reason==='请人工核对订单备注';
  const caption = complete ? '补齐资料' : notes ? '核对订单备注' : editor.basicOnly ? '核对工厂和型号' : mode === 'review' ? editCaption(line) : '核对匹配结果';
  const details = `第 ${child + 1} 条子单 · ${escape(values.factory)} · ${escape(values.model)} · ${escape(line.quantity ?? values.quantity)} 件`;
  const errors = (issues?.length ? issues : mode === 'review' ? line.issues?.length ? line.issues : [order.reason].filter(Boolean) : [])
    .filter(issue=>!(editor.lookupFactory && issue==='请确认工厂'));
  const save = complete && state.canSave;
  const hint = save ? '这笔订单含旧链接。保存后，整单仍需手动推送。' : '仅修改本行草稿，保留原始 SKU ID。';
  const lookup = editor.lookupFactory && !line.checkSource && !values.factory;
  const applyCaption = save ? '保存资料' : notes ? '已核对备注，确认型号' : state.simulated ? '应用到本行' : '更新草稿';
  return `<section class="dh-desk-editor${colorOnly ? ' is-short' : ''}" aria-label="${caption}" tabindex="-1">
    ${picture(state, line, attrs, true)}
    <div class="desk-editor-body">
      <div class="desk-editor-title">
        <h2>${caption}</h2>
        ${complete ? `<span>${details}</span>` : `<span>原始 SKU ID <strong>${sku(line)}</strong>${iconButton('copy', 'copy', '复制原始 SKU ID', attrs+disabled(!line.skuId&&!line.skuRaw))}</span>`}
        ${iconButton('cancel-edit', 'close', '关闭编辑', attrs)}
      </div>
      ${!state.simulated && !complete ? `<p class="desk-source-detail">购买属性　<strong>${escape(line.attributes)}</strong>${line.code?'　·　原编码 '+escape(line.code):''}</p>` : ''}
      ${!state.simulated && editor.basicOnly ? '<p>旧链接先保存工厂和型号，再补材质、颜色和图片名称，最后手动推单。</p>' : ''}
      ${errors?.length ? `<p class="desk-amber" role="alert">${icon('alert')}${escape(errors.join(' · '))}</p>` : ''}
      ${editFields(editor, line, attrs)}
      <div class="desk-editor-actions">
        ${complete || colorOnly ? `<span>${icon('info')} ${hint}</span>` :
          button('restore', icon('refresh') + '恢复匹配值', attrs, 'desk-link') + (editor.basicOnly ? '' : button('gallery', icon('photo') + '从图库选择', attrs, 'desk-link'))}
        ${!state.simulated && !line.checkSource ? (lookup ? '' : button('lookup', '核对目录', attrs, 'desk-link')) + button('inspect', '核对多鸿原单', attrs, 'desk-link') : ''}
        ${button('cancel-edit', '取消', attrs, 'desk-link')}
        ${line.checkSource ? button('inspect','核对多鸿原单',attrs,'primary') :
          lookup ? button('lookup', '匹配工厂和型号', attrs, 'primary') : button('apply', icon('tick') + applyCaption, attrs, 'primary')}
      </div>
    </div>
  </section>`;
}

function summary(orders) {
  const lines = orders.flatMap(order => order.lines);
  const quantity = lines.reduce((n, line) => n + Number(line.quantity ?? line.values.quantity), 0);
  return [orders.length, lines.length, quantity].map(count);
}

function pushPanel(state) {
  const {confirm, simulated} = state;
  const groups = new Map();
  for (const order of confirm) {
    const key = JSON.stringify([order.shop, factoryName([order])]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(order);
  }
  const totals = orders => summary(orders).map(value => `<span>${value}</span>`).join('');
  return `<section class="dh-desk-confirm" tabindex="-1" aria-label="确认手动推单">
    <div class="desk-editor-title">
        <h2>${icon('send')}${simulated?'确认手动推单':'确认向多鸿工厂推送'}</h2>
      <span class="desk-green">${icon('check')}${count(confirm.length)} 单的全部子单均已在${simulated ? '本机模拟环境' : '多鸿'}保存并核对</span>
      ${iconButton('cancel-push', 'close', '关闭推单确认', disabled(state.busy))}
    </div>
    <div class="desk-push-body">
      <div>
        <div class="desk-summary"><span>来源店铺</span><span>目标工厂</span><span>订单</span><span>子单</span><span>件数</span></div>
        ${[...groups.values()].map(orders => `<div class="desk-summary"><span>${icon('shop')}${escape(orders[0].shop)}</span><span>${escape(factoryLabel(state, factoryName(orders)))}</span>${totals(orders)}</div>`).join('')}
        <div class="desk-summary"><strong>合计</strong><span></span>${totals(confirm)}</div>
      </div>
      <div class="desk-push-options">
        <h3>推送选项</h3>
        <label><input type="checkbox" disabled>拆单推送</label>
        <label><input type="checkbox" disabled>多工厂拆单推送</label>
        <span>按原订单整单推送。两种拆单方式暂未接入。</span>
      </div>
    </div>
  </section>`;
}

function factoryLabel(state, code) {
  if (!code) return state.snapshot ? '工厂待核对' : '';
  const name = state.snapshot?.factoryOptions?.find(item => item.code === code)?.name;
  return name ? `${name} ${code}` : code;
}

function footer(state) {
  const {snapshot, confirm, stats, simulated, visible, orders, busy, message} = state;
  if (confirm) {
    const [parents, lines, units] = summary(confirm);
    return `<footer class="desk-footer">
      <strong>已选 ${parents} 单 · ${lines} 条子单 · 共 ${units} 件</strong>
      ${button('cancel-push', '取消', disabled(busy))}
      ${button('confirm-push', icon('send') + `确认推送 ${parents} 单`, disabled(busy || !state.canPush || !confirm.length), 'primary')}
    </footer>`;
  }
  const off = disabled(locked(state));
  const options = [...new Set([snapshot?.status, ...(snapshot?.statusOptions ?? [])].filter(Boolean))];
  const partial = orders.filter(order => order.status === 'partial').length;
  const unknown = orders.filter(order => order.status === 'unknown').length;
  const ready=visible.filter(order=>order.status==='ready').length;
  const info = state.autoSave || state.autoPush
    ? `<span>仅处理开启后的新订单</span><span>自动保存 ${count(stats?.saved)} 单</span><span class="desk-green">自动推单 ${count(stats?.pushed)} 单</span><span class="desk-blue">待补齐 ${count(partial)} 单</span>`
    : '<span>自动保存已关闭，核对后可批量保存。</span>';
  return `<footer class="desk-footer">
    ${snapshot ? `<div class="desk-pages">
      ${!simulated && options.length ? `<select data-dh="status" aria-label="多鸿订单状态"${disabled(locked(state) || options.length < 2)}>${choices(options.map(name => [name, name]), snapshot.status)}</select>` : ''}
      <span>共 ${count(snapshot.total)} 单${visible.length !== orders.length ? ` · 本页筛选 ${count(visible.length)} 单` : ''}</span>
      ${snapshot.pageSize ? `<span class="desk-page-size">${count(snapshot.pageSize)} 单 / 页</span>` : ''}
      ${iconButton('previous', 'prev', '上一页', disabled(locked(state) || !(snapshot.page > 1)))}
      <strong>${snapshot.pages ? `${count(snapshot.page)} / ${count(snapshot.pages)}` : '—'}</strong>
      ${iconButton('next', 'next', '下一页', disabled(locked(state) || !(snapshot.page < snapshot.pages)))}
    </div>` : ''}
    <div class="desk-feedback" role="status">
      ${message ? escape(message) : unknown ? `${icon('clock')}本页 ${count(unknown)} 单待核对，请勿重复提交。` : simulated || state.autoSave || state.autoPush ? info : ''}
    </div>
    ${unknown ? button('verify', icon('refresh') + '查询结果', off) : ''}
    ${button('records', icon('history') + '查看记录', disabled(busy))}
    ${state.canSave && !state.selected.size ? button('preview-save','预览批量保存（'+count(ready)+'）',
      disabled(!ready || locked(state) || state.scan?.paused)+' title="仅预览当前筛选结果中的可录单订单"','primary') : ''}
  </footer>`;
}

function workspaceTools(state) {
  const {simulated, hasLegacyPending, canSeed, canSave, canPush, canAutomate} = state;
  const off = disabled(locked(state));
  return `<div class="desk-tools">
    ${simulated ? `<span>${icon('info')}仅在本机模拟，不会提交到多鸿。</span>
      ${button('seed', '模拟新订单', disabled(locked(state) || !canSeed), 'desk-link')}
      ${button('back', '退出模拟', off, 'desk-link')}` :
      `<span>${!state.snapshot?.nativeDesk?'请先连接多鸿 V6。可在本机模拟中演练。':
        !canSave&&!canPush?'当前列表仅供核对。请切换到待审核订单录单。':
        canAutomate?'多鸿实单 · 自动保存和推单仅处理开启后待审核第一页的新订单。':'多鸿实单 · 自动保存和推单仅在待审核第一页可用。'}</span>
      ${button('legacy', hasLegacyPending ? '图库与型号工具（有待核对）' : '图库与型号工具', off, 'desk-link')}
      ${button('demo', '本机模拟', off, 'desk-link')}`}
  </div>`;
}

function empty(state) {
  const {snapshot, issue, busy, orders, permissionRequired} = state;
  const text = busy ? '正在读取订单…' : issue ? '请处理上方提示后重新读取' :
    !snapshot ? permissionRequired ? '请先授权读取多鸿订单 V6' : '请在同一浏览器窗口打开并登录多鸿订单 V6' :
    orders.length ? '本页没有符合条件的订单' : '当前多鸿状态下没有订单';
  return `<div class="desk-empty"><strong role="status">${text}</strong>
    ${!busy && snapshot && orders.length ? button('reset', '重置筛选') : ''}
    ${!busy && !snapshot && !state.simulated ? '<span>也可选择「本机模拟」查看样例订单，无需登录。</span>' : ''}
  </div>`;
}

export function renderDesk(state) {
  const displayed = state.confirm || state.visible;
  const issue = Array.isArray(state.issue) ? state.issue.join(' ') : state.issue;
  const live = !state.simulated && state.snapshot?.nativeDesk;
  return `<div class="dh-desk${live?' is-native':''}" aria-busy="${Boolean(state.busy)}">
    ${toolbar(state)}
    <section class="desk-panel" aria-label="订单列表">
      ${matchProgress(state)}
      ${filters(state)}
      ${live && state.canSave && state.orders.some(o=>o.hasOld) && !state.confirm && !issue ?
        '<div class="desk-guide"><strong>旧链接和混合单</strong><span>旧链接先保存工厂和型号，补齐材质、颜色和图片名称后整单手动推送。</span></div>' : ''}
      ${issue ? `<div class="desk-error" role="alert">${icon('alert')}${escape(issue)}</div>` : ''}
      ${selection(state)}
      <div class="dh-desk-scroll" tabindex="0" role="region" aria-label="订单和子单">
        ${displayed.length ? tableHead(state) + displayed.map(order => orderRow(state, order)).join('') : empty(state)}
        ${state.confirm ? pushPanel(state) : ''}
      </div>
      ${footer(state)}
    </section>
    ${workspaceTools(state)}
  </div>`;
}
