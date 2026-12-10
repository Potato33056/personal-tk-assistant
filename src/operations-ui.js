import {operationsPending, operationsTimestamp} from './operations-model.js';

const escapes = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const operationsEscape = value => String(value ?? '').replace(/[&<>"']/g, match => escapes[match]);
const e = operationsEscape;
const label = {violations: '违规', reviews: '差评', score: '健康分', stats: '商责差评'};
const formatTime = value => value ? new Date(operationsTimestamp(value)).toLocaleString('zh-CN', {hour12: false}) : '—';
const shopLabel = shop => shop.name + ' · ' + shop.region;

function reviewImages(record) {
  const urls = [record.product_image_url, ...(Array.isArray(record.review_image_urls) ? record.review_image_urls : [])];
  return urls.filter(url => typeof url === 'string' && /^https:\/\//i.test(url)).map((url, index) =>
    `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${index === 0 && url === record.product_image_url ? '商品图片' : '评价图片 ' + (index + 1)}</a>`).join(' · ');
}

function sectionStatus(section) {
  if (!section) return '尚未同步';
  const time = section.observedAt ? formatTime(section.observedAt) : '暂无成功数据';
  const status = section.attempt === 'failed' ? ' · 最近读取失败' : section.attempt === 'partial' ? ' · 最近读取不完整' : '';
  return time + status;
}

function shopRows(shops) {
  return shops.map(shop => `<tr><td><button type="button" data-ops-shop="${e(shop.key)}">${e(shopLabel(shop))}</button>${shop.ignored ? ' <small>已忽略</small>' : ''}</td>
    <td>${e(shop.snapshot?.score?.value ?? '—')}</td>
    <td>${e(sectionStatus(shop.snapshot?.violations))}</td><td>${e(sectionStatus(shop.snapshot?.reviews))}</td></tr>`).join('');
}

function details(record, type) {
  if (type === 'violations') {
    return `<dl><dt>原因</dt><dd>${e(record.reason || '—')}</dd><dt>处罚</dt><dd>${e(record.punishment || '—')}</dd>
      <dt>申诉状态</dt><dd>${e(record.appeal_status_label ?? record.appeal_status ?? '—')}</dd>
      <dt>申诉截止</dt><dd>${e(formatTime(record.appeal_deadline))}</dd><dt>官方建议</dt><dd>${e(record.suggestion || '—')}</dd>
      <dt>违规记录 ID</dt><dd>${e(record.record_id)}</dd></dl>`;
  }
  const images = reviewImages(record);
  return `<dl><dt>评价</dt><dd>${e(record.review_text || '—')}</dd><dt>回复</dt><dd>${e(record.reply_text || (record.is_replied ? '已回复' : '未回复'))}</dd>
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
    <td><button type="button" aria-expanded="${selected}" data-ops-record="${e(id)}" data-ops-store="${e(shop.key)}" data-ops-type="${type}">查看详情</button></td></tr>
    ${selected ? `<tr><td colspan="4">${details(record, type)}</td></tr>` : ''}`;
}

export function renderOperationsOverview(data, view) {
  const shops = data.shops || [];
  const selected = shops.find(shop => shop.key === view.shop);
  const types = ['violations', 'reviews'];
  const pending = types.map(type => operationsPending(selected ? [selected] : shops, type));
  const type = types.includes(view.type) ? view.type : '';
  const rate = selected?.snapshot?.stats?.value?.total_rate;
  let rows = [];
  if (type) {
    rows = view.pending ? pending[types.indexOf(type)] : selected ? (selected.snapshot?.[type]?.records || []).map(record => ({shop: selected, record})) : [];
  }
  return `<div class="operations-results">
    <div class="operations-cards">
      <button type="button" data-ops-pending="violations">临期申诉 <strong>${pending[0].length}</strong></button>
      <button type="button" data-ops-pending="reviews">未回复差评 <strong>${pending[1].length}</strong></button>
    </div>
    <p>${shops.length} 家已绑定 · ${shops.filter(shop => shop.snapshot?.violations?.observedAt || shop.snapshot?.reviews?.observedAt).length} 家有健康数据</p>
    ${!data.healthEnabled ? '<p>店铺健康统计未开启。</p>' : ''}
    ${shops.length ? `<div class="operations-scroll"><table><thead><tr><th>店铺</th><th>健康分</th><th>违规最近同步</th><th>差评最近同步</th></tr></thead><tbody>${shopRows(shops)}</tbody></table></div>` : '<p>请在商家后台的星轨插件中绑定当前店铺。</p>'}
    ${selected ? `<div class="operations-controls"><strong>${e(shopLabel(selected))}</strong>
      <button type="button" data-ops-tab="violations">违规记录</button><button type="button" data-ops-tab="reviews">差评明细</button>
      <button type="button" data-ops-all>查看全部店铺</button></div>
      <p>健康分 ${e(selected.snapshot?.score?.value ?? '—')} · 违规记录 ${e(selected.snapshot?.violations?.total ?? '—')}
      · 已读差评 ${e(selected.snapshot?.reviews?.records?.length ?? '—')} · 商责差评率 ${Number.isFinite(rate) ? e((100 * rate).toFixed(2) + '%') : '—'}</p>` : ''}
    ${type ? `<h3>${view.pending ? (type === 'violations' ? '30 天内到期的可申诉违规' : '近 30 天未回复差评') : label[type]}</h3>
      ${rows.length ? `<div class="operations-scroll"><table><thead><tr><th>店铺</th><th>记录</th><th>时间</th><th>操作</th></tr></thead>
        <tbody>${rows.map(({record, shop}) => recordRow(record, shop, type, view.record)).join('')}</tbody></table></div>` : '<p>已同步的数据中暂无符合条件的记录。</p>'}` : ''}
    </div>`;
}

export function operationsSelection(target, view) {
  if (target.hasAttribute('data-ops-all')) return {};
  if (target.dataset.opsShop) return {shop: target.dataset.opsShop, type: view.type || 'violations'};
  if (target.dataset.opsTab) return {shop: view.shop, type: target.dataset.opsTab};
  if (target.dataset.opsPending) return {shop: view.shop, type: target.dataset.opsPending, pending: true};
  if (target.dataset.opsRecord) {
    const record = {id: target.dataset.opsRecord, shop: target.dataset.opsStore, type: target.dataset.opsType};
    return {...view, record: JSON.stringify(record) === JSON.stringify(view.record) ? null : record};
  }
  return null;
}
