import {operationsPending, operationsTimestamp, appealStatusText, distinctReading, appealCoverage, replyCoverage, reviewReplyText} from './operations-model.js';

const escapes = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const operationsEscape = value => String(value ?? '').replace(/[&<>"']/g, match => escapes[match]);
const e = operationsEscape;
const formatTime = value => value ? new Date(operationsTimestamp(value)).toLocaleString('zh-CN', {hour12: false}) : '—';
const shopLabel = shop => shop.name + ' · ' + shop.region;

export function reviewImages(record) {
  const urls = [record.product_image_url, ...(Array.isArray(record.review_image_urls) ? record.review_image_urls : [])];
  return urls.filter(url => typeof url === 'string' && /^https:\/\//i.test(url)).map((url, index) =>
    `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${index === 0 && url === record.product_image_url ? '商品图片' : '评价图片 ' + (index + 1)}</a>`).join(' · ');
}

export function sectionStatus(section, format = formatTime) {
  const time = section?.observedAt ? e(format(section.observedAt)) : '—';
  if (section?.attempt === 'failed' || section?.attempt === 'partial') {
    const reason = section.attempt === 'failed' ? '读取失败' : '读取不完整';
    const preserved = section.observedAt && section.observedAt < section.attemptedAt;
    return `<span class="ops-warning">${reason}${preserved ? ' · 沿用上次' : ''}</span><small>${time}</small>`;
  }
  return section?.observedAt ? time : '<span class="ops-muted">尚未同步</span>';
}

const hasRecords = section => Array.isArray(section?.records);
const hasHealth = shop => Boolean(shop.snapshot?.violations?.observedAt || shop.snapshot?.reviews?.observedAt);
export const shopState = shop => {
  if (shop.ignored) return 'ignored';
  const sections = [shop.snapshot?.violations, shop.snapshot?.reviews];
  if (sections.some(s => s?.attempt === 'failed' || s?.attempt === 'partial' || s?.error ||
      s?.requestFailed || s?.complete===false || s?.observedAt && !hasRecords(s))) return 'partial';
  return sections.every(s => s?.observedAt) ? 'ready' : hasHealth(shop) ? 'partial' : 'waiting';
};
export const states = {ready:'已同步', partial:'需核对', waiting:'待同步', ignored:'已忽略'};
export function recordCount(section) {
  if (!hasRecords(section)) return '—';
  if (section.complete === false) return '已读 ' + section.records.length;
  return e(section.total ?? section.records.length);
}

function shopRows(shops) {
  return shops.map(shop => {
    const state = shopState(shop);
    const {score, violations, reviews} = shop.snapshot || {};
    return `<tr><td><button type="button" data-ops-shop="${e(shop.key)}">${e(shopLabel(shop))}</button>
      ${shop.sellerId ? `<small>ID ${e(shop.sellerId)}</small>` : ''}</td>
      <td><strong>${e(score?.value ?? '—')}</strong></td>
      <td>${recordCount(violations)}</td><td>${reviews?.records?.length ?? '—'}</td>
      <td>${sectionStatus(violations)}</td><td>${sectionStatus(reviews)}</td>
      <td><span class="ops-state" data-state="${state}">${states[state]}</span></td></tr>`;
  }).join('');
}

function details(record, type) {
  if (type === 'violations') {
    return `<dl><dt>原因</dt><dd>${e(record.reason || '—')}</dd><dt>处罚</dt><dd>${e(record.punishment || '—')}</dd>
      <dt>申诉状态</dt><dd>${e(appealStatusText(record) ?? record.appeal_status ?? '—')}</dd>
      <dt>申诉截止</dt><dd>${e(formatTime(record.appeal_deadline))}</dd><dt>官方建议</dt><dd>${e(record.suggestion || '—')}</dd>
      <dt>违规记录 ID</dt><dd>${e(record.record_id)}</dd></dl>`;
  }
  const images = reviewImages(record);
  return `<dl><dt>评价</dt><dd>${e(record.review_text || '—')}</dd><dt>回复</dt><dd>${e(record.reply_text || reviewReplyText(record))}</dd>
    <dt>商品</dt><dd>${e(record.product_name || record.product_id || '—')}${record.sku_specification ? ' · ' + e(record.sku_specification) : ''}</dd>
    ${images ? '<dt>图片</dt><dd>' + images + '</dd>' : ''}<dt>订单 ID</dt><dd>${e(record.order_id || '—')}</dd>
    <dt>评价 ID</dt><dd>${e(record.review_id)}</dd></dl>`;
}

function recordRow(record, shop, type, expanded) {
  const id = type === 'violations' ? record.record_id : record.review_id;
  const title = type === 'violations' ? record.type || '违规记录' : record.star_level + ' 星差评';
  const time = type === 'violations' ? record.appeal_deadline || record.create_time : record.review_time;
  const selected = expanded?.shop === shop.key && expanded?.id === id && expanded?.type === type;
  return `<tr><td>${e(shopLabel(shop))}</td><td>${e(title)}</td><td>${e(formatTime(time))}</td>
    <td><button type="button" aria-expanded="${selected}" data-ops-record="${e(id)}" data-ops-store="${e(shop.key)}" data-ops-type="${type}">${selected ? '收起详情' : '查看详情'}</button></td></tr>
    ${selected ? `<tr><td colspan="4">${details(record, type)}</td></tr>` : ''}`;
}

export function filterOperationsShops(shops, {keyword, region, status}) {
  const query = String(keyword || '').trim().toLowerCase();
  return shops.filter(shop => (!region || shop.region === region) && (!status || shopState(shop) === status) &&
    (!query || [shop.name, shop.sellerId, shop.region].some(field => String(field || '').toLowerCase().includes(query))));
}

function filters(shops, view) {
  const option = (id, label, value) => `<option value="${e(id)}" ${id === value ? 'selected' : ''}>${e(label)}</option>`;
  const regions = [...new Set(shops.map(shop => shop.region).filter(Boolean))].sort();
  if (view.region && !regions.includes(view.region)) regions.push(view.region);
  return `<form class="ops-filters" data-ops-filter-form>
    <input type="search" name="keyword" placeholder="搜索店铺、站点或 ID" aria-label="搜索店铺、站点或 ID" value="${e(view.keyword)}">
    <select name="region" aria-label="站点"><option value="">全部站点</option>${regions.map(r => option(r,r,view.region)).join('')}</select>
    <select name="status" aria-label="同步状态"><option value="">全部状态</option>${Object.entries(states).map(([id,name])=>option(id,name,view.status)).join('')}</select>
    <button type="submit">筛选</button><button type="button" data-ops-reset>重置</button></form>`;
}

function pendingCard(shops, type, rows, active, now) {
  const title = type === 'violations' ? '临期申诉' : '可回复的差评';
  const range = type === 'violations' ? '未来 30 天' : '近 30 天';
  const checked = type === 'violations' ? appealCoverage : replyCoverage;
  const covered = shops.filter(shop => checked(shop,now)).length;
  const missing = shops.length - covered;
  const n = rows.length ? (missing ? '已知 ' : '') + rows.length : covered && !missing ? '0' : '—';
  const body = `<span>${title}</span><strong>${n}</strong><small>${range} · 覆盖 ${covered} 家${missing?' · 待核对 '+missing+' 家':''}</small>`;
  if (!rows.length) return `<div class="ops-stat">${body}</div>`;
  return `<button type="button" class="ops-stat" data-ops-pending="${type}" aria-pressed="${active}" aria-label="${title} ${n}">
    ${body}<span aria-hidden="true" class="ops-arrow">›</span></button>`;
}

function recordList(selected, view, pending) {
  const type = view.type;
  const section = selected?.snapshot?.[type];
  const rows = view.pending ? pending[type] : (section?.records || []).map(record => ({shop:selected,record}));
  const title = type === 'violations' ? '30 天内到期的可申诉违规' : '近 30 天未回复且可回复的差评';
  const rate = selected?.snapshot?.stats?.value?.total_rate;
  return `<section class="ops-panel">
    <div class="ops-section-head"><h2>${selected ? e(shopLabel(selected)) : title}</h2>
      <button type="button" data-ops-all>返回店铺列表</button></div>
    ${selected ? `<div class="ops-drill"><div class="operations-controls">
      <button type="button" aria-pressed="${type==='violations'&&!view.pending}" data-ops-tab="violations">违规记录</button>
      <button type="button" aria-pressed="${type==='reviews'&&!view.pending}" data-ops-tab="reviews">差评明细</button>
      <span>健康分 ${e(selected.snapshot?.score?.value ?? '—')} · 违规记录 ${recordCount(selected.snapshot?.violations)}
      · 已读差评 ${e(selected.snapshot?.reviews?.records?.length ?? '—')} · 商责差评率 ${Number.isFinite(rate) ? e((100 * rate).toFixed(2)+'%') : '—'}</span></div>
      ${view.pending ? `<strong>${title}</strong> · ` : ''}最近同步 ${sectionStatus(section)}</div>` : ''}
    ${rows.length ? `<div class="operations-scroll"><table><thead><tr><th>店铺</th><th>记录</th><th>${type==='violations'?'申诉期限 / 发生时间':'评价时间'}</th><th>操作</th></tr></thead>
      <tbody>${rows.map(({record,shop})=>recordRow(record,shop,type,view.record)).join('')}</tbody></table></div>` :
      `<p class="ops-empty">${!view.pending && !hasRecords(section) ? '该店尚无可查看的同步记录。' : '已读取的数据中暂无符合条件的记录。'}</p>`}
  </section>`;
}

export function renderOperationsOverview(data, view = {}, {healthGuide = false} = {}) {
  const originals = new Map();
  const shops = (data.shops || []).map(shop=>{
    const {snapshot}=shop;
    if(!snapshot)return shop;
    const reviews=distinctReading(snapshot.reviews,'reviews');
    const violations=distinctReading(snapshot.violations,'violations');
    if(reviews===snapshot.reviews && violations===snapshot.violations)return shop;
    const display = {...shop,snapshot:{...snapshot,reviews,violations}};
    originals.set(display,shop);
    return display;
  });
  const filtered = filterOperationsShops(shops, view);
  const selected = filtered.find(s => s.key === view.shop);
  const scope = view.shop ? (selected ? [selected] : []) : filtered;
  const available = scope.filter(hasHealth).length;
  const types = ['violations','reviews'];
  const now = Date.now();
  const eligible = data.healthEnabled===false ? [] : scope.filter(shop=>!shop.ignored && !shop.shelved).map(shop=>originals.get(shop)??shop);
  const pending = Object.fromEntries(types.map(type => [type, operationsPending(eligible, type, now)]));
  const showRecords = types.includes(view.type) && (selected || (!view.shop && view.pending));
  const scopeLabel = selected ? shopLabel(selected) : view.keyword || view.region || view.status ? '筛选结果' : '全部店铺';
  const showDisabled = !healthGuide && data.healthEnabled === false;
  const note = showDisabled ? '店铺健康统计未开启。请在插件配置中开启，已保存的记录仍可查看。' : '';
  if (!shops.length) return `<section class="ops-panel ops-empty"><h2>还没有绑定店铺</h2>
    <p>请在商家后台打开星轨，进入「扣分违规」或「差评管理」。</p>
    <p>${showDisabled ? '开启店铺健康统计后，' : ''}点「同步当前店铺」，核对店名和站点并确认绑定。</p>
    <p>同步完成后，回到这里刷新列表。</p></section>`;
  return `<div class="operations-results">
    ${note ? `<p class="ops-notice">${note}</p>` : ''}
    <section class="ops-panel ops-metrics" aria-label="${e(scopeLabel)}健康概况">
      <div class="ops-stat"><span>已绑定店铺</span><strong>${scope.length}</strong><small>${e(scopeLabel)}</small></div>
      <div class="ops-stat"><span>已读违规或评价</span><strong>${available}</strong><small>${scope.length - available} 家尚未读到明细</small></div>
      ${types.map(type => pendingCard(eligible,type,pending[type],Boolean(view.pending && type===view.type),now)).join('')}
    </section>
    ${showRecords ? recordList(selected,view,pending) : `<section class="ops-panel">
      <div class="ops-section-head"><div class="ops-heading"><h2>店铺概览</h2><span>${scope.length} 家已绑定 · ${scope.filter(s => Number.isFinite(s.snapshot?.score?.value)).length} 家有健康分 · ${available} 家已读违规或评价</span></div>
      ${filters(shops,view)}</div>
      ${view.shop && !selected ? '<p class="ops-empty">该店铺已不在当前范围内。<button type="button" data-ops-all>返回店铺列表</button></p>' : filtered.length ? `<div class="operations-scroll"><table><thead><tr><th>店铺 / 站点</th><th>健康分</th><th>违规记录</th><th>已读差评</th><th>违规最近同步</th><th>差评最近同步</th><th>同步状态</th></tr></thead>
        <tbody>${shopRows(filtered)}</tbody></table></div>` : '<p class="ops-empty">没有符合条件的店铺，请重置筛选。</p>'}
      <p class="ops-foot">点击店名查看明细。两项待办排除已忽略和已搁置的店铺，读取失败时保留上次数据。</p>
    </section>`}
  </div>`;
}

export function operationsSelection(target, view) {
  const {keyword, region, status} = view;
  const filters = {keyword, region, status};
  if (target.hasAttribute('data-ops-reset')) return {};
  if (target.hasAttribute('data-ops-all')) return filters;
  if (target.dataset.opsShop) return {...filters, shop: target.dataset.opsShop, type: 'violations'};
  if (target.dataset.opsTab) return {...filters, shop: view.shop, type: target.dataset.opsTab};
  if (target.dataset.opsPending) return {...filters, shop: view.shop, type: target.dataset.opsPending, pending: true};
  if (target.dataset.opsRecord) {
    const record = {id: target.dataset.opsRecord, shop: target.dataset.opsStore, type: target.dataset.opsType};
    return {...view, record: JSON.stringify(record) === JSON.stringify(view.record) ? null : record};
  }
  return null;
}
