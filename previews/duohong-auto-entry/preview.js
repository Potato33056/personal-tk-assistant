'use strict';

const $ = selector => document.querySelector(selector);
const images = '../../src/workbench-assets/images/';
const defaultFolder = 'D:\\印花图库';
const orders = [
  {
    id: '01', option: 'B', spec: 'iPhone 15 Pro Max', model: '苹果15PROMAX',
    image: 'image13.jpeg', crop: ' ae-thumb--right', material: '大孔羽纱壳', quantity: 1,
    designs: [{name: '631003-小狗玫瑰.png', image: 'image13.jpeg', crop: ' ae-thumb--right'}]
  },
  {
    id: '02', option: 'A', spec: 'iPhone 13 Pro', model: '苹果13PRO',
    image: 'image12.jpeg', crop: '', material: '闪钻星星壳', quantity: 2,
    designs: [
      {name: '631026-幻彩星星.png', image: 'image12.jpeg', crop: ''},
      {name: '631028-细闪星点.png', image: 'image23.jpeg', crop: ''}
    ]
  }
];

const navigation = [
  ['核心功能', ['商品管理', '商品机会', '采集管理', 'AI智能体', '秒杀管理', '商品折扣']],
  ['商品工作台', ['采集改品', '上架管理', '订单匹配与推工', '任务记录']],
  ['店铺管理', ['扣分违规', '差评管理']],
  ['货盘中心', ['跨境热卖', '销量榜单']],
  ['工具资源', ['汇率计算', '跨境资源']],
  ['配置信息', ['插件配置', '更新动态']]
];

const navShapes = [
  'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5m-9 5v8',
  'M9 18h6m-6 3h6M8 14a6 6 0 1 1 8 0l-1 2H9z',
  'M3 8V5h6l3 3h9v11H3zm0 3h18',
  'm12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
  'm13 2-9 12h7l-1 8 10-12h-7z',
  'M3 3h8l10 10-8 8L3 11zM7 7h.1',
  'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  'M8 4H5v17h14V4h-3M8 2h8v4H8zm0 11 3 3 5-6',
  'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2'
];

const dialog = $('#review-dialog');
const folderDialog = $('#folder-dialog');
const designs = new Map();
let reviewOrder = null;
let hasMatched = false;
let confirmed = false;

function thumbnail(entry, alt, small = false) {
  return '<img class="ae-thumb' + entry.crop + (small ? ' ae-thumbnail-small' : '') +
    '" src="' + images + entry.image + '" alt="' + alt + '">';
}

function navigationItem(label, index) {
  const active = label === '订单匹配与推工';
  const path = navShapes[index] ?? navShapes[0];
  return '<button ' + (active ? 'aria-current="page"' : 'tabindex="-1"') +
    ' class="nav" type="button"><span class="nav-icon ae-nav-icon">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    path + '"/></svg></span><span class="nav-label">' + label + '</span></button>';
}

let navIndex = 0;
$('#preview-nav').innerHTML = navigation.map(([heading, labels]) =>
  '<div class="caption">' + heading + '</div>' + labels.map(label => navigationItem(label, navIndex++)).join('')
).join('');

function field(label, value, needsReview = false) {
  const tone = needsReview ? ' ae-value--review' : value ? '' : ' ae-value--empty';
  return '<div class="ae-field"><span class="ae-label">' + label +
    '</span><div class="ae-value' + tone + '">' + (value || '待填入') + '</div></div>';
}

function child(order) {
  const chosen = designs.get(order.id);
  const needsReview = hasMatched && !chosen;
  const state = chosen ? ['good', '已填入'] : needsReview ? ['warning', '待核对'] : ['', '待匹配'];
  const chipClass = state[0] ? ' wb-state--' + state[0] : '';
  const imageValue = chosen ? thumbnail(chosen, '', true) + chosen.name : needsReview ? '选择设计稿' : '';
  const reviewButton = needsReview || (chosen && order.designs.length > 1)
    ? '<button type="button" class="wb-link" data-review="' + order.id + '">' + (needsReview ? '核对图稿' : '更换图稿') + '</button>' : '';
  const evidence = hasMatched ? `
    <details class="ae-evidence">
      <summary>查看匹配依据</summary>
      <div class="ae-evidence-grid">
        <div><strong>广墨材质与规格</strong>本行图片匹配「${order.material}」。规格对应系统型号 ${order.model}，示例颜色「透明[0]」开售。</div>
        <div><strong>本地设计稿</strong>本行图片搜索指定目录，找到 ${order.designs.length} 张${order.designs.length > 1 ? '候选图稿。' : '匹配图稿。'}</div>
      </div>
    </details>` : '';

  return `<article class="ae-child" aria-label="子单 ${order.id}">
    <div class="ae-child-head">
      <div class="ae-child-info">
        ${thumbnail(order, '子单 ' + order.id + ' 的订单图片')}
        <div>
          <span class="ae-child-number">子单 ${order.id}</span>
          <h3>印花透明手机壳</h3>
          <div class="ae-child-meta"><span>款式 <strong>${order.option}</strong></span><span>购买型号 <strong>${order.spec}</strong></span><span>购买数量 <strong>${order.quantity}</strong></span></div>
        </div>
      </div>
      <div class="ae-child-status"><span class="wb-state${chipClass}">${state[1]}</span>${reviewButton}</div>
    </div>
    <div class="ae-fields">
      ${field('工厂', hasMatched ? '520005' : '')}
      ${field('型号', hasMatched ? order.model : '')}
      ${field('材质', hasMatched ? order.material : '')}
      ${field('颜色', hasMatched ? '透明[0]' : '')}
      ${field('图片名称', imageValue, needsReview)}
      ${field('数量', hasMatched ? order.quantity : '')}
    </div>
    ${needsReview ? '<p class="ae-row-note">找到 2 张候选图稿，请核对这条子单的图片名称。</p>' : ''}
    ${evidence}
  </article>`;
}

function renderSummary() {
  const ready = designs.size;
  const remaining = orders.length - ready;
  const summary = $('#match-summary');
  if (confirmed) {
    summary.innerHTML = '<span class="wb-state wb-state--good">预览已确认</span><span>2 条子单已填齐</span>';
  } else if (hasMatched) {
    summary.innerHTML = '<span class="wb-state wb-state--good">已填入 ' + ready + ' / ' + orders.length +
      '</span>' + (remaining ? '<span class="wb-state wb-state--warning">' + remaining + ' 条待核对</span>' : '<span>请检查后确定</span>');
  } else {
    summary.textContent = '2 条子单待匹配';
  }
  $('#confirm-order').disabled = remaining > 0 || confirmed;
}

function renderRows() {
  const rows = $('#order-lines');
  const open = Array.from(rows.querySelectorAll('.ae-evidence'), detail => detail.open);
  rows.innerHTML = orders.map(child).join('');
  rows.querySelectorAll('.ae-evidence').forEach((detail, index) => { detail.open = open[index] ?? false; });
  renderSummary();
}

function startMatching() {
  $('#run-match').disabled = true;
  $('#change-folder').disabled = true;
  $('#confirm-order').disabled = true;
  $('#run-match').textContent = '匹配中…';
  $('#match-summary').textContent = '正在匹配两条子单的订单图片';
  window.setTimeout(() => {
    hasMatched = true;
    confirmed = false;
    for (const order of orders) {
      if (order.designs.length === 1) designs.set(order.id, order.designs[0]);
    }
    renderRows();
    $('#run-match').disabled = false;
    $('#change-folder').disabled = false;
    $('#run-match').textContent = '重新匹配';
  }, 380);
}

function openReview(order) {
  reviewOrder = order;
  $('#review-title').textContent = '核对子单 ' + order.id + ' 的图片名称';
  $('#review-source').innerHTML = thumbnail(order, '当前子单订单图片') +
    '<div><strong>子单 ' + order.id + ' · 款式 ' + order.option + '</strong><p class="muted">' + order.spec + '</p></div>';
  const previous = designs.get(order.id);
  $('#review-candidates').innerHTML = order.designs.map((design, index) =>
    '<label class="ae-candidate"><input type="radio" name="design" value="' + index + '"' +
    (previous === design ? ' checked' : '') + '>' + thumbnail(design, '', true) + '<span>' + design.name + '</span></label>'
  ).join('');
  $('#apply-candidate').disabled = !previous;
  dialog.showModal();
}

$('#run-match').addEventListener('click', startMatching);
$('#order-lines').addEventListener('click', event => {
  const review = event.target.closest('[data-review]');
  if (review) openReview(orders.find(order => order.id === review.dataset.review));
});
$('#review-candidates').addEventListener('change', () => { $('#apply-candidate').disabled = false; });
$('#apply-candidate').addEventListener('click', () => {
  const selected = dialog.querySelector('input:checked');
  if (!selected) return;
  const orderId = reviewOrder.id;
  designs.set(orderId, reviewOrder.designs[Number(selected.value)]);
  confirmed = false;
  dialog.close();
  renderRows();
  $('#order-lines').querySelector('[data-review="' + orderId + '"]').focus();
});
$('#confirm-order').addEventListener('click', () => {
  confirmed = true;
  renderSummary();
});

$('#change-folder').addEventListener('click', () => {
  $('#folder-input').value = $('#folder-path').textContent;
  folderDialog.showModal();
});
function useFolder() {
  const input = $('#folder-input');
  const path = input.value.trim();
  if (!path) {
    input.value = '';
    input.reportValidity();
    return;
  }
  const folder = $('#folder-path');
  if (path !== folder.textContent) {
    hasMatched = false;
    confirmed = false;
    designs.clear();
    $('#run-match').textContent = '自动匹配并填入';
    renderRows();
  }
  folder.textContent = path;
  folder.title = path;
  folderDialog.close();
}
$('#apply-folder').addEventListener('click', useFolder);
$('#folder-input').addEventListener('keydown', event => {
  if (event.key === 'Enter') useFolder();
});
document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});

$('.nav-toggle').addEventListener('click', event => {
  const open = $('#preview-nav').toggleAttribute('data-open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
});
$('.nav-collapse').addEventListener('click', event => {
  const collapsed = $('#preview-shell').classList.toggle('nav-collapsed');
  event.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  event.currentTarget.firstElementChild.textContent = collapsed ? '›' : '‹';
  event.currentTarget.lastElementChild.textContent = collapsed ? '展开菜单' : '收起菜单';
});

$('#reset-preview').addEventListener('click', () => window.location.reload());
$('#folder-path').textContent = defaultFolder;
renderRows();
