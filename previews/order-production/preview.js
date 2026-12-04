/* Isolated visual prototype. No extension RPC, fetch, storage or remote writes. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false && !key.startsWith('aria-')) continue;
      if (key === 'class') node.className = value;
      else if (key === 'checked') node.checked = value;
      else if (key === 'value') node.value = value;
      else node.setAttribute(key, key.startsWith('aria-') ? String(value) : value === true ? '' : String(value));
    }
    for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    return node;
  }
  const div = (className, ...children) => el('div', {class: className}, ...children);
  const small = text => el('small', {}, text);
  const button = (text, action, attrs = {}) => el('button', {type: 'button', 'data-action': action, ...attrs}, text);
  const badge = (text, tone = '') => el('span', {class: 'wb-state' + (tone ? ' wb-state--' + tone : '')}, text);
  const imageRoot = '../../src/workbench-assets/images/';
  const variants = [
    {title: '透明四角防摔手机壳', model: 'Samsung Galaxy S24 Ultra', craft: '四角防摔壳', color: '透明', pattern: '几何线条 · G-013', image: 'image15.jpeg'},
    {title: '轻薄磨砂纯色手机壳', model: 'iPhone 15', craft: '大孔仿液态TPU', color: '雾粉', pattern: '无图', image: 'image3.jpeg'},
    {title: '透明保护壳 · 花卉图案', model: 'iPhone 15 Pro Max', craft: '四角防摔壳', color: '透明', pattern: '花卉 · F-028', image: 'image13.jpeg'},
    {title: '磁吸透明防护手机壳', model: 'iPhone 16 Pro', craft: '透明亚克力磁吸壳', color: '透明', pattern: '无图', image: 'image19.jpeg'},
    {title: '银色边框保护手机壳', model: 'iPhone 16', craft: '彩银壳', color: '银色', pattern: '无图', image: 'image7.jpeg'},
    {title: '轻薄防摔手机壳 · 组合订单', model: 'iPhone 15 Plus', craft: '四角防摔壳', color: '透明', pattern: '线条 · G-006', image: 'image15.jpeg'}
  ];
  const states = ['pushed', 'pending', 'review', 'processing', 'unknown', 'review', ...Array(16).fill('pending'), ...Array(3).fill('review'), ...Array(47).fill('pushed')];
  const orders = states.map((status, index) => ({
    ...variants[index % variants.length], id: 'DEMO-' + String(index + 1).padStart(4, '0'), status,
    shop: index % 6 === 5 ? 'MX-02' : 'MX-01', quantity: index % 6 === 5 ? 2 : 1,
    sku: 'DEMO-SKU-' + String(index % variants.length + 1).padStart(3, '0'),
    basis: status === 'review' ? 'AI 建议' : index % 3 === 1 ? '唯一规则匹配' : '已确认 SKU 映射',
    note: status === 'review' ? (index === 5 ? '第 2 件商品缺少图案映射' : '两个工艺候选，需确认') : ''
  }));
  const names = {pushed: ['ERP 已推工', 'good', '已取得 ERP 状态'], pending: ['待处理', '', '等待本轮自动处理'], review: ['待复核', 'warning', '确认后继续本单'], processing: ['保存核验中', 'active', '正在核对生产规格'], unknown: ['推工待核对', 'warning', '先查询原提交结果']};
  const view = {filter: 'all', query: '', shop: 'all', basis: 'all', page: 1, size: 20, running: true, selected: new Set()};
  let toastTimer;
  function toast(message) {
    clearTimeout(toastTimer); $('#preview-toast').textContent = message; $('#preview-toast').hidden = false;
    toastTimer = setTimeout(() => { $('#preview-toast').hidden = true; }, 4200);
  }
  const paths = {
    products: '<path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v8"/>',
    opportunities: '<path d="M9 18h6m-6 3h6M8 14a6 6 0 1 1 8 0l-1 2H9z"/>',
    collections: '<path d="M3 8V5h6l3 3h9v11H3zm0 3h18"/>',
    studio: '<path d="m12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
    flashsales: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
    discounts: '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7" cy="7" r="1"/>',
    workbench: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    publish: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
    orders: '<path d="M8 4H5v17h14V4h-3"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m8 13 3 3 5-6"/>',
    tasks: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    violations: '<path d="M12 3 4 6v6q0 6 8 9 8-3 8-9V6zM12 8v5m0 3v1"/>',
    reviews: '<path d="M3 3h18v14H8l-5 4zm4 5h10M7 12h7"/>',
    hotsale: '<path d="M12 3q1 4 4 7c5 5 2 11-4 11S3 15 6 11q2 4 4 0t2-8z"/>',
    rankings: '<path d="M3 3v18h18M8 17v-4m5 4V6m5 11v-7"/>',
    exchange: '<path d="M4 7h16m-12-4-4 4 4 4m12 6H4m12-4 4 4-4 4"/>',
    resources: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q-8 9 0 18 8-9 0-18z"/>',
    settings: '<path d="m9 3-1 3-3 1 1 4-2 2 2 4 3-1 3 3 3-3 3 1 2-4-2-2 1-4-3-1-1-3z"/><circle cx="12" cy="11" r="3"/>',
    updates: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4"/>',
    collapse: '<path d="m15 18-6-6 6-6"/>'
  };
  function icon(name) {
    const holder = el('span');
    holder.innerHTML = '<svg class="nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.products) + '</svg>';
    return holder.firstChild;
  }
  function navigation() {
    const groups = [
      ['核心功能', [['products', '商品管理'], ['opportunities', '商品机会'], ['collections', '采集管理'], ['studio', 'AI智能体'], ['flashsales', '秒杀管理'], ['discounts', '商品折扣']]],
      ['商品工作台', [['workbench', '采集改品'], ['publish', '上架管理'], ['orders', '订单匹配与推工'], ['tasks', '任务记录']]],
      ['店铺管理', [['violations', '扣分违规'], ['reviews', '差评管理']]],
      ['货盘中心', [['hotsale', '跨境热卖'], ['rankings', '销量榜单']]],
      ['工具资源', [['exchange', '汇率计算'], ['resources', '跨境资源']]],
      ['配置信息', [['settings', '插件配置'], ['updates', '更新动态']]]
    ];
    const nav = el('nav', {class: 'nav-items', id: 'preview-nav', 'aria-label': '主菜单'});
    for (const [title, items] of groups) {
      nav.append(div('caption', title));
      for (const [id, text] of items) {
        const node = button('', 'nav', {class: 'nav', 'data-nav': id, title: text, 'aria-label': text});
        if (id === 'orders') node.setAttribute('aria-current', 'page');
        node.append(icon(id), el('span', {class: 'nav-label'}, text)); nav.append(node);
      }
    }
    return nav;
  }
  function optionSelect(label, id, options) {
    return el('select', {id, 'aria-label': label}, options.map(([value, text]) => el('option', {value}, text)));
  }
  function shell() {
    const sidebar = el('aside', {class: 'sidebar'},
      el('header', {class: 'chrome'},
        div('brand', el('span', {class: 'logo', 'aria-hidden': 'true'}, '极'), div('brand-copy', el('strong', {}, 'TK极光'), el('span', {class: 'version'}, '个人试用版 0.2.61'))),
        button('菜单', 'menu', {class: 'nav-toggle', 'aria-expanded': 'false', 'aria-controls': 'preview-nav'})
      ), navigation(),
      button('', 'collapse', {class: 'nav-collapse', 'aria-label': '收起菜单', 'aria-expanded': 'true'})
    );
    sidebar.lastChild.append(icon('collapse'), el('span', {class: 'nav-label'}, '收起菜单'));
    const workspace = div('wb-workspace op-workspace',
      div('op-toolbar',
        div('op-preview-note', el('span', {class: 'op-preview-label'}, '交互预览'), el('span', {}, '模拟订单与连接 · 不会保存或推工')),
        div('op-toolbar-actions', button('匹配规则', 'rules', {class: 'wb-link'}), button('任务记录', 'records', {class: 'wb-link'}))
      ),
      el('section', {class: 'surface wb-stats op-stats', id: 'op-stats', 'aria-label': '模拟订单统计'}),
      el('section', {class: 'surface op-automation', 'aria-label': '自动处理设置'},
        div('op-automation-head',
          div('op-task-title', el('h2', {}, '自动处理'), el('span', {id: 'run-status', class: 'wb-state wb-state--good'}, el('span', {class: 'op-live-dot'}), '运行中')),
          div('op-task-buttons', button('调整范围', 'scope'), button('暂停自动处理', 'toggle', {class: 'primary', id: 'toggle-run'}))
        ),
        div('op-scope',
          div('', small('处理店铺'), el('strong', {}, '墨西哥店铺（2 家）')),
          div('', small('目标工厂'), el('strong', {}, '按已确认 SKU 映射')),
          div('', small('订单范围'), el('strong', {}, '启动后新增订单')),
          div('', small('自动处理条件'), el('strong', {}, '已确认映射 / 唯一规则匹配'))
        ),
        div('op-process',
          el('ol', {class: 'op-steps', 'aria-label': '自动处理阶段'}, ['读取订单', '匹配规格', '保存核验', '推工', '查询结果'].map((name, index) => el('li', {class: index < 2 ? 'done' : index === 2 ? 'current' : '', ...(index === 2 ? {'aria-current': 'step'} : {})}, el('span', {}, index < 2 ? '✓' : index + 1), name))),
          div('op-cycle', el('span', {}, '每 60 秒检查新订单'), el('span', {}, '异常订单单独待复核'))
        )
      ),
      div('op-run-bar',
        el('p', {}, el('strong', {id: 'run-description'}, '本轮已处理 54 / 72 单'), el('span', {class: 'muted'}, '当前：核验 DEMO-0004 的保存结果')),
        div('op-run-end', div('op-progress-track', el('span')), el('span', {}, '上次检查 11:32:18'), button('查看进度', 'records', {class: 'wb-link'}))
      ),
      el('section', {class: 'surface wb-products op-orders', 'aria-label': '订单列表'},
        div('wb-product-head', div('wb-tabs', el('div', {id: 'tabs', class: 'wb-tabs', role: 'tablist', 'aria-label': '按处理状态筛选'})), button('刷新订单', 'refresh', {class: 'wb-link'})),
        div('wb-list-actions',
          el('input', {type: 'search', id: 'search', 'aria-label': '搜索订单号、商品或 SKU', placeholder: '搜索订单号、商品或 SKU'}),
          optionSelect('店铺范围', 'shop-filter', [['all', '全部店铺'], ['MX-01', '模拟店铺 MX-01'], ['MX-02', '模拟店铺 MX-02']]),
          optionSelect('匹配来源', 'basis-filter', [['all', '全部匹配来源'], ['mapped', '已确认 SKU 映射'], ['rule', '唯一规则匹配'], ['ai', 'AI 建议']]),
          el('span', {class: 'op-selection', id: 'selection-count'}, '已选 0 单'),
          div('op-selection-actions', button('匹配所选', 'match-selected', {id: 'match-selected', disabled: true}), button('预览推工', 'preview-push', {id: 'preview-push', disabled: true}))
        ),
        div('wb-table-wrap', el('table', {class: 'wb-table op-table', 'aria-label': '模拟订单生产规格匹配'},
          el('colgroup', {}, Array.from({length: 6}, () => el('col'))),
          el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, el('input', {type: 'checkbox', id: 'select-all', 'aria-label': '选择当前页订单'})), ...['订单商品', '生产规格', '匹配依据', '处理状态', '操作'].map(text => el('th', {scope: 'col'}, text)))),
          el('tbody', {id: 'order-rows'})
        )),
        div('wb-pagination',
          el('span', {class: 'op-pagination-count', id: 'page-count'}),
          div('', optionSelect('每页订单数', 'page-size', [['20', '每页 20 单'], ['50', '每页 50 单']]), button('上一页', 'previous', {id: 'previous'}), el('span', {id: 'page-number'}), button('下一页', 'next', {id: 'next'}))
        )
      ),
      el('p', {class: 'op-footnote'}, el('strong', {}, '处理说明：'), '保存后回读核验，通过后按当前规则推工；结果不明先查询，待复核订单不阻塞其他完整订单。')
    );
    const main = el('main', {class: 'main', id: 'workspace', tabindex: '-1'},
      el('header', {class: 'heading'}, div('heading-title', el('h1', {}, '订单匹配与推工'), el('div', {class: 'connection', 'data-connected': 'false'}, '多鸟 ERP · 预览账号 · 连接状态示意'))), workspace
    );
    $('#app').replaceChildren(div('shell', el('a', {class: 'skip-link', href: '#workspace'}, '跳到当前页面内容'), div('layout', sidebar, main)));
  }
  function counts() {
    const output = {all: orders.length, pending: 0, review: 0, unknown: 0, pushed: 0};
    orders.forEach(row => output[row.status === 'processing' ? 'pending' : row.status]++); return output;
  }
  function renderStats() {
    const c = counts();
    if (view.running) $('#run-description').textContent = '本轮已处理 ' + (c.all - c.pending) + ' / ' + c.all + ' 单';
    $('.op-progress-track>span').style.width = (c.all - c.pending) / c.all * 100 + '%';
    $('#op-stats').replaceChildren(...[['本轮订单', c.all], ['待处理', c.pending], ['待复核', c.review], ['推工待核对', c.unknown], ['ERP 已推工', c.pushed]].map(([label, count]) => div('', small(label), el('strong', {}, count))));
    $('#tabs').replaceChildren(...[['all', '全部'], ['pending', '待处理'], ['review', '待复核'], ['unknown', '推工待核对'], ['pushed', 'ERP 已推工']].map(([key, label]) => {
      const node = button('', 'filter', {class: 'wb-tab', role: 'tab', 'aria-selected': view.filter === key, 'data-filter': key}); node.append(label, small(c[key])); return node;
    }));
  }
  function filtered() {
    const query = view.query.trim().toLocaleLowerCase();
    return orders.filter(row => (view.filter === 'all' || (row.status === 'processing' ? 'pending' : row.status) === view.filter) &&
      (view.shop === 'all' || row.shop === view.shop) &&
      (view.basis === 'all' || (view.basis === 'mapped' ? row.basis === '已确认 SKU 映射' : view.basis === 'rule' ? row.basis === '唯一规则匹配' : row.basis === 'AI 建议')) &&
      (!query || [row.id, row.title, row.sku, row.model].some(text => text.toLocaleLowerCase().includes(query))));
  }
  function renderTable() {
    const rows = filtered(), pages = Math.max(1, Math.ceil(rows.length / view.size));
    view.page = Math.min(view.page, pages);
    const current = rows.slice((view.page - 1) * view.size, view.page * view.size);
    $('#order-rows').replaceChildren(...(current.length ? current.map(row => {
      const [label, tone, note] = names[row.status];
      const checkbox = el('input', {type: 'checkbox', 'data-select': row.id, checked: view.selected.has(row.id), 'aria-label': '选择订单 ' + row.id});
      const action = row.status === 'review' ? '处理问题' : row.status === 'unknown' ? '查询结果' : '匹配详情';
      return el('tr', {'data-order': row.id, class: view.selected.has(row.id) ? 'wb-selected-row' : ''},
        el('td', {}, checkbox),
        el('td', {},
          div('op-order-meta', el('span', {class: 'op-order-id'}, row.id), el('span', {class: 'op-shop'}, '模拟店铺 ' + row.shop), el('span', {}, '11:' + String(32 - Number(row.id.slice(-2)) % 20).padStart(2, '0'))),
          div('wb-product op-product', el('img', {src: imageRoot + row.image, alt: row.title + '参考图', width: 48, height: 54}), div('', el('strong', {}, row.title),
            small(row.model + ' · ' + row.color), small(row.sku),
            row.quantity > 1 ? el('span', {class: 'op-extra-product'}, '2 件商品 · 其中 1 件待复核') : null))
        ),
        el('td', {}, div('op-specs',
          el('strong', {}, row.model),
          div('op-spec-line', el('span', {}, row.craft), el('span', {}, row.color)),
          small('图案：' + row.pattern),
          small('模拟工厂 A · 520005 · 数量 ' + row.quantity)
        )),
        el('td', {}, div('op-match-basis' + (row.status === 'review' ? ' is-review' : ''),
          el('strong', {}, (row.status === 'review' ? '◦ ' : '✓ ') + row.basis),
          small(row.note || (row.basis === '唯一规则匹配' ? '购买规格与目录唯一对应' : '规格与当前目录一致'))
        )),
        el('td', {}, badge(label, tone), el('small', {class: 'op-status-note'}, note)),
        el('td', {}, div('op-row-actions', button(action, row.status === 'unknown' ? 'query' : 'detail', {'data-id': row.id, class: row.status === 'review' ? 'op-warning-action' : ''}), button('处理记录', 'row-records', {'data-id': row.id})))
      );
    }) : [el('tr', {}, el('td', {colspan: '6', class: 'op-empty'}, '当前条件下没有模拟订单，调整搜索或筛选条件后再试。'))]));
    const selected = current.filter(row => view.selected.has(row.id));
    $('#select-all').checked = current.length > 0 && selected.length === current.length;
    $('#select-all').indeterminate = selected.length > 0 && selected.length < current.length;
    $('#selection-count').textContent = '已选 ' + view.selected.size + ' 单';
    $('#match-selected').disabled = view.selected.size === 0; $('#preview-push').disabled = view.selected.size === 0;
    $('#page-count').textContent = rows.length ? '显示 ' + ((view.page - 1) * view.size + 1) + '–' + Math.min(view.page * view.size, rows.length) + ' 单，共 ' + rows.length + ' 单' : '共 0 单';
    $('#page-number').textContent = view.page + ' / ' + pages; $('#previous').disabled = view.page === 1; $('#next').disabled = view.page === pages;
  }
  function showModal(title, subtitle, body, actions, compact = false) {
    const modal = $('#preview-modal'); if (modal.open) modal.close();
    modal.replaceChildren(div('modal-layout' + (compact ? ' modal-layout--compact' : ''),
      el('header', {class: 'modal-head'}, div('', el('h2', {id: 'preview-modal-title'}, title), small(subtitle)), button('×', 'close', {'aria-label': '关闭弹窗'})),
      div('modal-body', body),
      el('footer', {class: 'modal-foot'}, small('交互预览 · 不会写入 ERP 或提交推工'), ...actions)
    ));
    modal.showModal(); modal.querySelector('[data-action=close]').focus({preventScroll: true});
  }
  function field(label, name, choices, value, wide = false) {
    const select = el('select', {name}, choices.map(text => el('option', {value: text}, text))); select.value = value;
    return el('label', {class: wide ? 'wide' : ''}, label, select);
  }
  function openDetail(row) {
    const review = row.status === 'review';
    const source = div('op-source-panel',
      div('op-detail-heading', el('h3', {}, '原始订单商品'), badge('购买规格')),
      div('op-source-card', el('img', {src: imageRoot + row.image, alt: row.title + '参考图', width: 92, height: 106}), div('', el('h3', {}, row.title), el('p', {}, '模拟店铺 ' + row.shop), el('p', {}, row.sku))),
      el('dl', {class: 'op-detail-list'}, ...[['购买机型', row.model], ['购买颜色', row.color], ['商品数量', row.quantity + ' 件'], ['原始材质', 'TPU / 透明保护壳'], ['来源图案', row.pattern]].map(([title, value]) => div('', el('dt', {}, title), el('dd', {}, value)))),
      div('op-evidence', el('strong', {}, '匹配依据'), el('p', {}, review ? '购买规格已明确机型；款式图存在两个工艺候选，需要人工核对开孔和壳型。' : '当前 SKU 映射与购买规格一致；保存前仍需核对实际生产目录。'), el('p', {}, '图案来自模拟图库记录，未生成生产图片。'))
    );
    const form = el('form', {class: 'op-match-form', id: 'detail-form', 'data-id': row.id},
      div('op-detail-heading', el('h3', {}, '生产规格'), badge(review ? '待确认工艺' : '匹配完成', review ? 'warning' : 'good')),
      review ? div('op-warning', el('strong', {}, '请确认工艺后继续'), el('p', {}, row.note + '。本单暂不推工，其他完整订单继续处理。')) : null,
      div('op-field-grid',
        field('目标工厂', 'factory', ['模拟工厂 A', '模拟工厂 B'], '模拟工厂 A'),
        el('label', {}, '工厂商品编码', el('input', {name: 'code', value: '520005', required: true})),
        field('手机型号', 'model', [...new Set(variants.map(item => item.model))], row.model, true),
        field('生产工艺', 'craft', ['四角防摔壳', '大孔仿液态TPU', '透明亚克力磁吸壳', '彩银壳'], row.craft),
        field('颜色', 'color', ['透明', '雾粉', '银色', '黑色'], row.color),
        field('图案 / 图库编号', 'pattern', [...new Set(['无图', ...variants.map(item => item.pattern)])], row.pattern),
        el('label', {}, '数量', el('input', {name: 'quantity', type: 'number', min: '1', step: '1', value: row.quantity, required: true}))
      ),
      el('label', {class: 'op-checkbox'}, el('input', {type: 'checkbox', name: 'remember'}), el('span', {}, '同时记住此 SKU 的匹配')),
      el('p', {class: 'op-form-note'}, '未勾选时仅修改本单；保存后需回读核验，再按任务规则处理。')
    );
    showModal('匹配详情', row.id + ' · 原始规格与生产规格对照', div('op-comparison', source, form), [button('取消', 'close'), button('保存匹配', 'save-detail', {class: 'primary'})]);
  }
  function records(row) {
    const entries = row?.status === 'unknown' ?
      [['11:31:06', '保存核验通过', '回读生产规格与预期一致。', 'good'], ['11:31:08', '已发送推工请求', '保存了本次订单与生产规格快照。', 'active'], ['11:31:28', '推工结果待核对', '未取得可关联的完成证据，保留原操作并等待查询。', 'warning']] :
      [['11:32:18', '读取订单', '本轮读取 72 单，按店铺与订单标识去重。', 'good'], ['11:32:20', '匹配生产规格', '已确认映射和唯一规则自动处理；5 单进入待复核。', 'good'], ['11:32:24', '保存并回读', '当前正在核验 DEMO-0004 的规格。', 'active'], ['11:32:25', '推工结果', '48 单显示 ERP 已推工；1 单保留查询入口。', 'good']];
    showModal(row ? '订单处理记录' : '自动任务记录', row ? row.id + ' · 模拟事件记录' : '持续自动处理 · 本轮示意',
      div('op-records', entries.map(([time, title, text, tone]) => div('op-record', el('time', {}, time), div('', el('strong', {}, title), el('p', {}, text)), badge(tone === 'warning' ? '待核对' : tone === 'active' ? '处理中' : '已完成', tone)))),
      [button('关闭', 'close')]);
  }
  function scope(resuming = false) {
    const body = div('op-scope-form',
      el('p', {class: 'op-dialog-note'}, '仅在当前账号、店铺与工厂规则范围内运行。正常订单自动保存、核验并推工，异常订单单独待复核。'),
      div('op-field-grid',
        field('多鸟账号', 'account', ['预览账号'], '预览账号'),
        field('处理店铺', 'shops', ['墨西哥店铺（2 家）', '模拟店铺 MX-01', '模拟店铺 MX-02'], '墨西哥店铺（2 家）'),
        field('目标工厂', 'route', ['按已确认 SKU 映射', '模拟工厂 A'], '按已确认 SKU 映射'),
        field('检查间隔', 'interval', ['60 秒', '120 秒', '300 秒'], '60 秒'),
        field('订单范围', 'range', ['仅处理启动后新增订单', '包含当前待处理订单'], '仅处理启动后新增订单', true),
        field('拆单策略', 'split', ['沿用已确认的 ERP 规则', '不拆单'], '沿用已确认的 ERP 规则', true)
      ),
      div('op-scope-options',
        el('label', {class: 'op-checkbox'}, el('input', {type: 'checkbox', checked: true}), el('span', {}, '自动保存、回读核验并推工')),
        el('label', {class: 'op-checkbox'}, el('input', {type: 'checkbox', checked: true}), el('span', {}, '只自动处理已确认映射和唯一规则匹配')),
        el('label', {class: 'op-checkbox'}, el('input', {type: 'checkbox'}), el('span', {}, '启用本人 AI 辅助识别，新建议进入待复核'))
      )
    );
    showModal(resuming ? '启动自动处理' : '自动处理范围', '预览账号 · 模拟店铺与规则', body, [button('取消', 'close'), button(resuming ? '开始演示' : '保存范围', 'save-scope', {class: 'primary', 'data-resume': resuming ? 'yes' : 'no'})]);
  }
  function showRules() {
    showModal('匹配规则', '预览账号 · 模拟工厂目录与映射',
      div('op-scope-form',
        el('p', {class: 'op-dialog-note'}, '优先使用已确认 SKU 映射，再匹配唯一规则；图案或工艺存在多个候选时进入待复核。'),
        ...orders.slice(0, 2).map(row => div('op-rule-row', div('', el('strong', {}, row.sku), small('模拟店铺 ' + row.shop)), el('span', {}, '→'), div('', el('strong', {}, row.model), small(row.craft + ' · ' + row.color + ' · ' + row.pattern)))),
        div('op-evidence', el('strong', {}, '映射记忆范围'), el('p', {}, '人工修正默认只修改本单。明确选择记住 SKU 后，后续同款订单才复用该映射。'))
      ), [button('关闭', 'close')]);
  }
  function previewPush() {
    const selected = orders.filter(row => view.selected.has(row.id));
    const ready = selected.filter(row => row.status === 'pending');
    showModal('预览推工', '仅展示所选模拟订单，不会发起实际推工',
      div('op-scope-form', div('op-warning', el('strong', {}, '所选 ' + selected.length + ' 单'), el('p', {}, ready.length + ' 单待保存核验；其他订单需按当前状态处理。此预览不将待核验订单标记为推工成功。')),
        ...selected.slice(0, 8).map(row => div('op-rule-row', div('', el('strong', {}, row.id), small(row.model)), el('span', {}, '→'), div('', badge(names[row.status][0], names[row.status][1]), small(row.craft + ' · ' + row.pattern))))
      ), [button('关闭', 'close')]);
  }
  shell(); renderStats(); renderTable();
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-action]'); if (!target || target.disabled) return;
    const action = target.dataset.action, row = orders.find(item => item.id === target.dataset.id);
    if (action === 'close') return $('#preview-modal').close();
    if (action === 'detail') return openDetail(row);
    if (action === 'query') { records(row); return toast('已展示查询路径；没有远端证据，预览保留“推工待核对”。'); }
    if (action === 'records' || action === 'row-records') return records(row);
    if (action === 'rules') return showRules();
    if (action === 'scope') return scope();
    if (action === 'toggle') {
      if (!view.running) return scope(true);
      view.running = false; $('#run-status').replaceChildren('已暂停'); $('#run-status').className = 'wb-state';
      $('#toggle-run').textContent = '继续自动处理'; $('#run-description').textContent = '自动处理已暂停';
      return toast('已暂停预览中的自动处理，没有真实任务或远端请求。');
    }
    if (action === 'save-scope') {
      if (target.dataset.resume === 'yes') {
        view.running = true; $('#run-status').replaceChildren(el('span', {class: 'op-live-dot'}), '运行中'); $('#run-status').className = 'wb-state wb-state--good';
        $('#toggle-run').textContent = '暂停自动处理'; $('#run-description').textContent = '本轮已处理 54 / 72 单';
      }
      $('#preview-modal').close(); return toast('已演示范围设置，仅用于当前预览，不会启动真实自动化。');
    }
    if (action === 'save-detail') {
      const form = $('#detail-form'); if (!form.reportValidity()) return;
      const data = new FormData(form), current = orders.find(item => item.id === form.dataset.id);
      Object.assign(current, {model: data.get('model'), craft: data.get('craft'), color: data.get('color'), pattern: data.get('pattern'), quantity: Number(data.get('quantity')), status: 'pending', basis: '人工已确认', note: ''});
      $('#preview-modal').close(); renderStats(); renderTable();
      return toast('已更新模拟订单的匹配展示；未保存至 ERP，也未提交推工。');
    }
    if (action === 'filter') { view.filter = target.dataset.filter; view.page = 1; view.selected.clear(); renderStats(); renderTable(); return; }
    if (action === 'previous' || action === 'next') { view.page += action === 'next' ? 1 : -1; renderTable(); $('.wb-table-wrap').scrollTop = 0; return; }
    if (action === 'refresh') return toast('预览中的模拟订单已刷新；未连接多鸟或读取真实订单。');
    if (action === 'match-selected') return openDetail(orders.find(item => view.selected.has(item.id)));
    if (action === 'preview-push') return previewPush();
    if (action === 'menu') {
      const open = $('#preview-nav').classList.toggle('op-menu-open'); target.setAttribute('aria-expanded', String(open)); return;
    }
    if (action === 'collapse') { const collapsed = $('.shell').classList.toggle('nav-collapsed'); target.setAttribute('aria-expanded', String(!collapsed)); return; }
    if (action === 'nav') {
      if (target.dataset.nav === 'tasks') records();
      else if (target.dataset.nav !== 'orders') toast('当前为订单页面独立预览，其他模块沿用已发布界面。');
      $('#preview-nav').classList.remove('op-menu-open'); $('.nav-toggle').setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('change', event => {
    const target = event.target;
    if (target.dataset.select) { target.checked ? view.selected.add(target.dataset.select) : view.selected.delete(target.dataset.select); renderTable(); }
    if (target.id === 'select-all') { filtered().slice((view.page - 1) * view.size, view.page * view.size).forEach(row => target.checked ? view.selected.add(row.id) : view.selected.delete(row.id)); renderTable(); }
    if (target.id === 'shop-filter' || target.id === 'basis-filter' || target.id === 'page-size') {
      if (target.id === 'shop-filter') view.shop = target.value;
      if (target.id === 'basis-filter') view.basis = target.value;
      if (target.id === 'page-size') view.size = Number(target.value);
      view.page = 1; view.selected.clear(); renderTable();
    }
  });
  $('#search').addEventListener('input', event => { view.query = event.target.value; view.page = 1; renderTable(); });
  document.addEventListener('submit', event => event.preventDefault());
  $('#preview-modal').addEventListener('click', event => { if (event.target === $('#preview-modal')) { const rect = event.target.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close(); } });
  if (document.body.dataset.preview === 'matching') openDetail(orders.find(row => row.status === 'review'));
  document.documentElement.dataset.ready = 'true';
})();
