// Match complete model fragments from the purchased variant. Short names such
// as A55 are shared by several brands and cannot identify a device on their own.
export function recognizeDuohongModels(attributes, {requireCompleteAlternatives = false} = {}) {
  if (typeof attributes !== 'string' || !attributes || attributes.length > 1000) return [];
  const brands = /IPHONE|APPLE|苹果|SAMSUNG|三星|GALAXY|OPPO|VIVO|REDMI|XIAOMI|MOTOROLA|MOTO|PIXEL|HONOR|HUAWEI|ONEPLUS|REALME|INFINIX|TECNO|ZTE|NOKIA|POCO/;
  const modelLabel = /^(?:MODELO?|DEVICE|机型|型号)\s*[:：]\s*/;
  const standaloneVersion = /^(?:(?:[45]\s*G|LTE)(?:\s*\/\s*(?:[45]\s*G|LTE))*|(?:(?:VERSION|EDICION)\s+)?(?:CHINA|CHINESE|CN|GLOBAL|INTERNATIONAL|NACIONAL|INTERNACIONAL)(?:\s+(?:VERSION|EDICION))?|国内版?|国外版?|中国版|国行|国际版?)$/;
  function parseModel(fragment) {
    const apple = fragment.match(/^(?:APPLE\s*)?(?:IPHONE|苹果)\s*(\d{1,2}|XS|XR|X|SE)\s*(PRO\s*MAX|PRO|PLUS|MINI|MAX|AIR|E|S|C)?$/);
    if (apple) return {name: '苹果' + apple.slice(1).join('').replaceAll(' ', ''), family: 'IPHONE'};
    const galaxy = fragment.match(/^(?:(?:SAMSUNG|三星)\s*(?:GALAXY\s*)?|GALAXY\s*)([ASMF]\s*\d{1,3}|NOTE\s*\d{1,2}|Z\s*(?:FLIP|FOLD)\s*\d{1,2})\s*(ULTRA|PLUS|PRO|FE|\+)?\s*(#?\s*(?:LTE|[45]G))?$/);
    if (galaxy) return {name: '三星GALAXY' + galaxy.slice(1).join('').replaceAll(' ', ''),
      family: 'SAMSUNG GALAXY', series: galaxy[1].match(/^[A-Z ]+(?=\d)/)?.[0]};
    const other = fragment.match(/^(OPPO|VIVO|REDMI|XIAOMI|MOTOROLA|MOTO|GOOGLE PIXEL|HONOR|HUAWEI|ONEPLUS|REALME|INFINIX|TECNO|ZTE|POCO)\s+((?:[A-Z]+\s+){0,2})([A-Z]*\d{1,4}[A-Z]*)(?:\s+(?:PRO\s+(?:MAX|PLUS)|PRO|MAX|PLUS|ULTRA|NEO|LITE))?(?:\s+(?:LTE|[45]G))?$/);
    if (!other || brands.test(other[2] + other[3]) || /^[45]G$/.test(other[3])) return null;
    return {name: fragment, family: other[1], series: other[2] + (other[3].match(/^[A-Z]+/)?.[0] ?? '')};
  }

  let models = [];
  const variants = attributes.normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase()
    .replace(/\bGALAXIA\b/g, 'GALAXY').split(/[,，;；|\n]+/);
  for (const field of variants) {
    const trimmed = field.trim();
    // A separate White-1/White-2 colour variant was observed on numeric
    // links. Do not drop unknown alphanumeric fields or a labelled model.
    if (/^WHITE-\d+$/.test(trimmed)) continue;
    const name = trimmed.replace(modelLabel, '').replace(/\.$/, '').replace(/\s+/g, ' ');
    // Preserve the already confirmed shorthand even when neither side names Apple.
    const shared = name.match(/^(16|17)\s*E\s*\/\s*(16|17)\s*E\.?$/);
    const bareApplePair = shared && shared[1] !== shared[2];
    if (!bareApplePair && !brands.test(name)) {
      if (requireCompleteAlternatives && standaloneVersion.test(name)) return [];
      if (modelLabel.test(trimmed) || /^(?:\d{2}|[ESCX]|XS|XR|SE|\+)$/.test(name)
        || /^(?:PRO(?:[ _-]*(?:MAX|PLUS))?|MAX|PLUS|ULTRA|MINI|AIR|FE|LTE)(?:\b|_)/.test(name)
        || (/\p{L}/u.test(name) && /\d/.test(name))) return [];
      continue;
    }
    const fragments = name.split('/').map(part => part.trim().replace(/^(?:PARA|FOR)\s+/, '').replace(/\.$/, ''));
    if (fragments.some(fragment => !fragment)) return [];
    const explicit = fragments.map(parseModel);
    const first = explicit.find(Boolean);
    const sharedContext = first && explicit.every((model, index) => model
      ? model.family === first.family && model.series === first.series
      : !brands.test(fragments[index]));
    let inherited = bareApplePair ? {family: 'IPHONE'} : sharedContext ? first : null;
    const group = new Set();
    const sharedNetwork = fragments.length > 1 && fragments.slice(1).every(part => /^[45]G$/.test(part));
    for (const [index, fragment] of fragments.entries()) {
      const series = /^\d/.test(fragment) ? inherited?.series ?? '' : '';
      let model = explicit[index] ?? (inherited && !brands.test(fragment) && parseModel(inherited.family + ' ' + series + fragment));
      if (sharedNetwork && (model ?? inherited)?.family === 'SAMSUNG GALAXY') {
        const base = model ?? inherited;
        const name = index === 0 ? base.name.replace(/#?([45]G)$/, '#$1')
          : base.name.replace(/#([45]G)$/, '#' + fragment);
        if (/#(?:4|5)G$/.test(name)) model = {...base, name};
      }
      if (!model && requireCompleteAlternatives) return [];
      inherited = model || null;
      if (model) group.add(model.name);
    }
    if (!group.size) return [];
    if (models.length && (group.size !== models.length || models.some(model => !group.has(model)))) return [];
    if (!models.length) models = [...group];
  }
  return models;
}

// Chrome serializes this function into the isolated world of the native order tab.
export async function operateDuohongModel(command) {
  const origin = 'https://fx.obrase.com';
  const {action, target, model, models, before, afterCode, viewProof, salt, status: expectedStatus, patch} = command ?? {};
  const saveLine = action === 'saveLine';
  const inspect = action === 'inspect';
  const lookup = action === 'lookup' || inspect;
  const indexed = saveLine || inspect || (lookup && target?.lineIndex !== undefined);
  const readOnly = lookup || action === 'prepare';
  const candidates = readOnly ? models : [model];
  const normalize = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const comparableAttributes = value => normalize(value).replace(/\s*([,，])\s*/g, '$1');
  const content = node => normalize(node?.innerText ?? node?.textContent);
  const visible = node => Boolean(node?.isConnected && node.getClientRects().length
    && !node.closest('[hidden],[inert],[aria-hidden="true"]')
    && node.ownerDocument.defaultView.getComputedStyle(node).visibility === 'visible');
  const find = (root, selector) => Array.from(root.querySelectorAll(selector)).filter(visible);
  const nativeRoute = () => window === window.top && location.origin === origin
    && location.pathname === '/hpiApp/web-shell/home2.html' && /^#\/orderV6(?:\?|$)/.test(location.hash);
  const exact = nodes => nodes.length === 1 ? nodes[0] : null;
  const fields = ['model', 'code', 'factory', 'material', 'color', 'image', 'quantity', 'childKey', 'attributes', 'editables'];
  const sameFields = (actual, expected) => Boolean(actual && expected && fields.every(field => actual[field] === expected[field]));
  const result = (outcome, reason, observed) => ({outcome, ...(reason ? {reason} : {}), ...(observed ? {observed} : {})});
  const fieldLabels = {factory: '工厂', model: '型号', material: '材质', color: '颜色', image: '图片名称'};
  const lineErrors = {
    'invalid-target': '订单标识、原生字段或允许保存的内容不完整。',
    'order-scope': '多鸿账号、页面、状态或筛选已变化。',
    'order-table': '未能唯一识别多鸿订单表。',
    'order-payment': '未能确认同一订单仍为已付款。',
    'order-child': '未能核对同一笔订单及其全部子单。',
    'order-fields': '原商品行的生产编码或数量不可读取。',
    'editor-trigger': '未找到可确认的原生子单编辑入口。',
    'editor-obstructed': '原订单页已有弹窗或页面范围已变化。',
    'editor-open': '未打开与核对时相同的多鸿子单。',
    'editor-login': '请先在多鸿重新登录。',
    'editor-loading': '原生子单编辑器仍在加载。',
    'editor-method': '读不到多鸿的录单方式。请关闭多鸿弹窗，刷新订单后重新匹配。',
    'editor-method-two': '多鸿正在用「方式 2」。请在多鸿的商品编辑窗切回「方式 1」，再回星轨重新匹配。',
    'editor-child': '编辑器中的商品、SKU 或购买规格与列表不一致。',
    'editor-fields': '方式1生产字段缺失或重复。',
    'editor-factory': '无法核实工厂编号，或原工厂与指定工厂不同。',
    'legacy-conflict': '旧编码与已有生产资料不一致，请先核对多鸿原单。',
    'editor-quantity': '原生数量与该子单的购买数量不一致。',
    'editor-code-conflict': '列表和编辑器的当前编码不同，请先核对。',
    'editor-changed': '核对后生产字段、数量或其他子单发生变化。',
    'editor-close': '多鸿子单编辑器未关闭。',
    'catalogue-fields': '选择过程中其他生产字段发生变化，已停止保存。',
    'catalogue-open': '未能打开唯一可用的原生选项列表。',
    'catalogue-option': '未找到唯一启用且名称完整一致的原生选项。',
    'catalogue-selected': '无法核实原生选项已经选中。',
    'gallery-control': '未找到可编辑的图片名称或本行可核实的图库入口。',
    'gallery-result': '原生图库没有唯一、可选择且名称完全一致的图片。',
    'gallery-value': '未能确认原生图片字段已完整填入。',
    'confirm-control': '未能确认唯一的「确定」按钮或订单原值，未提交。',
    'confirm-close': '已点击「确定」，编辑器未关闭，请核对结果。',
    'list-readback': '已点击「确定」，未读到同一子单更新后的编码。',
    'editor-readback-open': '已点击「确定」，未能重新打开同一子单。',
    'readback-fields': '提交后的生产资料、数量或列表编码尚未核对一致。'
  };
  const failure = (reason, field) => {
    if (readOnly) return {ok: false, reason};
    const reply = result((action === 'save' || saveLine) && !submitted ? 'unsent' : 'unknown', reason);
    if (saveLine && submitted) reply.submittedColor = submittedColor;
    if (saveLine) reply.detail = (field ? fieldLabels[field] + ' · ' : '') + (lineErrors[reason]
      || (submitted ? '原生确认后核对中断，结果待核对。' : '读取方式1控件时中断，未提交。'));
    if (saveLine && submitted && (reason === 'editor-method' || reason === 'editor-method-two'))
      reply.detail = '已点击确定，暂时读不到原单。请先查结果，切勿重复保存。';
    return reply;
  };
  const safeButton = button => visible(button) && button.matches('button') && (!button.form || button.type === 'button')
    && !button.closest(':disabled,[aria-disabled="true"],.disabled,.is-disabled');
  const popupSelector = '[aria-modal="true"],dialog[open],.el-dialog__wrapper,.layui-layer-dialog,.layui-layer-iframe,.modal.show';
  const editableSelector = 'input,select,textarea,[contenteditable="true"]';
  const frameSelector = 'div.layui-layer.layui-layer-iframe.edit-trade-layer > div.layui-layer-content > iframe';
  const polling = new MessageChannel();
  let resume;
  // Each poll schedules its timer from a fresh task. A chain of timers in an
  // inactive Chrome tab can be deferred for a minute even after the editor responds.
  polling.port1.onmessage = () => setTimeout(resume, 100);
  const sleep = () => new Promise(resolve => {
    resume = resolve;
    polling.port2.postMessage(null);
  });
  const preparationBudget = 25000 + Math.min(candidates?.length ?? 1, 13) * 5000;
  const deadline = Date.now() + (saveLine ? 90000 : readOnly ? preparationBudget : 24000);
  let submitted = false;
  let submittedColor;
  let owned = null;
  let submittedFrame = null;
  let originalView = '';
  let editorIssue = 'editor-open';

  function markers(root, label) {
    const nodes = find(root, '[title],[alt],[aria-label],[data-original-title],[data-tooltip]')
      .filter(node => ['title', 'alt', 'aria-label', 'data-original-title', 'data-tooltip'].some(name => node.getAttribute(name) === label));
    return nodes.filter(node => !nodes.some(other => node !== other && node.contains(other)));
  }

  function viewKey() {
    if (!nativeRoute() || find(document, 'input[type="password"]').length) return '';
    const root = exact(find(document, '#orderV2'));
    if (!root) return '';
    const accountPattern = /欢迎您\s*[,，:：]?\s*([^,，:：\s]{1,80})\s*公司\s*id\s*[:：]\s*(\d+)/i;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let account;
    while (walker.nextNode() && !account) {
      if (!walker.currentNode.nodeValue.includes('欢迎您')) continue;
      let node = walker.currentNode.parentElement;
      for (let level = 0; node && node !== document.body && level < 5; level++, node = node.parentElement) {
        if (!visible(node) || node.closest('table')) continue;
        const text = content(node);
        if (text.length > 300) break;
        account = text.match(accountPattern)?.slice(1);
        if (account) break;
      }
    }
    const status = exact(find(root, '.btn-group.statusTab.status-wp > label.btn.btn-default.buttons_bgc.active'));
    const statusText = normalize(content(status).replaceAll('\uF059', ''));
    const pages = find(root, 'div.pull-right.el-pagination.is-background').map(pager =>
      content(exact(find(pager, ':scope > ul.el-pager > li.number.active'))));
    const statusName = statusText.replace(/\s*[（(]?\s*\d+\s*[）)]?$/, '').trim();
    const correctStatus = lookup ? Boolean(expectedStatus && statusName === expectedStatus) : statusName === '待审核';
    if (!account || !correctStatus
      || pages.length !== 2 || pages[0] !== pages[1] || !/^[1-9]\d*$/.test(pages[0])) return '';
    const filters = find(document, 'input,select').filter(node => !node.closest('table,.el-pagination,' + popupSelector)
      && !node.matches('[type="hidden"],[type="password"],[type="button"],[type="submit"],[type="file"]'))
      .map(node => [node.tagName, node.name, node.type, node.value, node.checked]);
    return JSON.stringify([location.href, account, pages[0], filters]);
  }

  function lineTarget() {
    const root = exact(find(document, '#orderV2'));
    if (!root) return null;
    const ownsRow = (table, row) => row.closest('table') === table;
    const tables = find(root, 'table.table.table-condensed.table-responsive').flatMap(table =>
      find(table, 'tr').filter(row => ownsRow(table, row)).map(row => {
        const headings = Array.from(row.children).map(content);
        return ['商品信息', '数量', '订单状态'].every(label => headings.includes(label))
          ? {table, quantityIndex: headings.indexOf('数量')} : null;
      }).filter(Boolean));
    const listing = exact(tables);
    if (!listing) {
      editorIssue = 'order-table';
      return null;
    }
    const {table, quantityIndex} = listing;
    const candidates = [];
    const siblings = [];
    let orderMatches = false;
    let matchingParents = 0;
    let childCount = 0;
    for (const row of find(table, 'tr').filter(row => ownsRow(table, row))) {
      const orderMarkers = markers(row, '复制订单号').filter(node => node.closest('tr') === row);
      if (orderMarkers.length) {
        const marker = exact(orderMarkers);
        if (!marker) return null;
        const text = content(marker.closest('td,th') ?? row);
        const labeledId = text.match(/(?:订单编号|订单号)\s*[:：]?\s*([A-Za-z0-9_-]{8,50})/)?.[1];
        const longIds = text.match(/\b\d{16,24}\b/g) ?? [];
        const clipboard = marker.closest('[data-clipboard-text]')?.getAttribute('data-clipboard-text');
        const orderId = labeledId ?? (longIds.length === 1 ? longIds[0] : '');
        const shop = text.match(/(?:TikTok|Shopee|Lazada|AliExpress|Temu|Shein|Amazon)[_-][^\s|，,]{1,140}/i)?.[0]
          ?? text.match(/(?:店铺名称|店铺)\s*[:：]\s*(.{1,100}?)(?=\s+[\d￥¥]|[，,|]|$)/)?.[1] ?? '';
        orderMatches = orderId === target.orderId && shop === target.shop && (!clipboard || clipboard === orderId);
        if (orderMatches) {
          matchingParents++;
          const paid = exact(find(row, 'button').filter(button => button.closest('tr') === row && content(button) === '已付款'));
          if (!lookup && !paid) {
            editorIssue = 'order-payment';
            return null;
          }
        }
      }
      if (!orderMatches) continue;
      const children = find(row, ':scope > td[colspan] > div.box-body.no-padding > table > tbody > tr.dropDiv');
      if (!lookup && !saveLine && childCount + children.length > 1) return null;
      for (const child of children) {
        const index = childCount++;
        if (indexed && index !== target.lineIndex) {
          if (saveLine) {
            if (child.getAttribute('data-moid') === before.childKey) return null;
            siblings.push([child.getAttribute('data-moid'), content(child), controlValues(child)]);
          }
          continue;
        }
        if (target.nativeChild && child.getAttribute('data-moid') !== target.nativeChild) continue;
        const marker = exact(markers(child, '复制商品ID').filter(node => node.closest('tr') === child));
        if (!marker) continue;
        const item = marker.closest('td,th');
        const text = content(item);
        const title = content(find(item, 'a').find(link => content(link) && !/^(?:复制|修改|查看|原订单)/.test(content(link))));
        const details = text.slice(text.indexOf(title) + title.length);
        const ids = Array.from(details.matchAll(/(SKU|商品)\s*ID\s*[:：]/gi));
        if (ids.length !== 2 || ids[0][1].toUpperCase() === ids[1][1].toUpperCase()) continue;
        const value = (field, index) => details.slice(field.index + field[0].length, ids[index + 1]?.index).trim();
        if (ids.some((field, index) => value(field, index) !== (field[1] === '商品' ? target.productId : target.skuId))) continue;
        const skuLabel = /^\s*SKU\s*ID\s*[:：]\s*/i;
        const span = find(item, 'span').find(node => skuLabel.test(content(node))
          && content(node).replace(skuLabel, '') === target.skuId);
        const alternate = span?.getAttribute('title')?.replace(skuLabel, '').trim();
        if (alternate && alternate !== target.skuId) continue;
        const editor = exact(markers(child, '修改子订单New').filter(node => node.matches('img') && node.closest('tr') === child));
        const codeField = exact(find(item, 'input[type="text"],input:not([type])').filter(node => !node.matches('[role="spinbutton"],[inputmode="numeric"]')));
        let column = 0;
        const quantityCell = Array.from(child.cells).find(cell => {
          const start = column;
          column += cell.colSpan || 1;
          return start === quantityIndex && column === start + 1;
        });
        const quantityField = quantityCell && exact(find(quantityCell, 'input[type="number"],[role="spinbutton"]'));
        const quantity = Number(quantityField?.value ?? quantityField?.getAttribute('aria-valuenow'));
        if (!editor || editor.closest('a,button,label,[role="link"]')) {
          editorIssue = 'editor-trigger';
          return null;
        }
        if (!title || !codeField || !Number.isSafeInteger(quantity) || quantity < 1) {
          editorIssue = 'order-fields';
          return null;
        }
        const attributes = normalize(details.slice(0, ids[0].index));
        candidates.push({editor, attributes, code: codeField.value, quantity, childKey: child.getAttribute('data-moid')});
      }
    }
    const result = matchingParents === 1 && (lookup || saveLine || childCount === 1)
      && (!indexed || childCount === target.lineCount) ? exact(candidates) : null;
    if (!result) editorIssue = 'order-child';
    if (result && saveLine) result.siblings = JSON.stringify(siblings);
    return result;
  }

  function routeOf(frame) {
    try {
      const url = new URL(frame.getAttribute('src'), location.href);
      if (url.origin !== origin || url.username || url.password || url.pathname !== '/hpiApp/web-shel/dist/dialog.html'
        || !url.hash.startsWith('#/editTrade?')) return null;
      const values = new URLSearchParams(url.hash.slice('#/editTrade?'.length));
      if (['tid', 'v', 'moId'].some(key => values.getAll(key).length !== 1)) return null;
      if (values.get('tid') !== target.orderId || !values.get('v') || !/^[A-Za-z0-9_.-]{1,160}$/.test(values.get('moId'))) return null;
      return {url, childKey: values.get('moId')};
    } catch {
      return null;
    }
  }

  function editorDocument(active) {
    try {
      if (!visible(active.frame) || !active.frame.matches(frameSelector) || viewKey() !== originalView) return null;
      const route = routeOf(active.frame);
      if (!route || route.childKey !== active.childKey || active.frame.contentWindow.location.href !== route.url.href) return null;
      return active.frame.contentDocument;
    } catch {
      return null;
    }
  }

  async function until(get, maxMs = 5000) {
    const end = Math.min(deadline, Date.now() + maxMs);
    do {
      const value = get();
      if (value) return value;
      await sleep();
    } while (Date.now() < end);
    return null;
  }

  async function openEditor(expectedKey) {
    editorIssue = 'editor-open';
    if (viewKey() !== originalView || find(document, popupSelector).length) {
      editorIssue = 'editor-obstructed';
      return null;
    }
    const line = lineTarget();
    if (!line) return null;
    const existing = new Set(document.querySelectorAll('iframe'));
    line.editor.click();
    return until(() => {
      if (viewKey() !== originalView) return null;
      const frame = exact(find(document, frameSelector).filter(candidate => !existing.has(candidate)));
      if (!frame) return null;
      const route = routeOf(frame);
      if (!route || (expectedKey && route.childKey !== expectedKey) || (line.childKey && route.childKey !== line.childKey)) return null;
      return {frame, childKey: route.childKey, line};
    });
  }

  function buttonOf(doc, name) {
    const footer = exact(find(doc, 'div.bottom.flex'));
    const button = footer && exact(find(footer, 'button').filter(node => content(node) === name));
    return safeButton(button) ? button : null;
  }

  async function closeEditor(active) {
    const doc = editorDocument(active);
    const cancel = doc && buttonOf(doc, '取消');
    if (!cancel) return false;
    cancel.click();
    return Boolean(await until(() => !visible(active.frame), 2500));
  }

  function unchangedLine(state) {
    const line = viewKey() === originalView && lineTarget();
    return line && line.code === state.code && line.quantity === state.quantity && line.attributes === state.attributes
      && (!line.childKey || line.childKey === state.childKey);
  }

  const factoryNumber = value => normalize(value).match(/^(\d{1,24})(?:\s*\/\s*(?:[\p{L}][^/]*)?)?$/u)?.[1] ?? '';

  function controlValues(root, excluded, mutable, boundModel) {
    return find(root, editableSelector)
      .filter(node => !excluded?.contains(node) && !node.matches('[type="hidden"],[type="button"],[type="submit"],[type="file"]'))
      .map(node => [node.tagName, node.name ?? '', node.type ?? '', node === boundModel ? '型号' : node.placeholder ?? '',
        mutable?.has(node) ? null : node.value ?? content(node), node.checked ?? false]);
  }

  function editorMethod(doc) {
    const methodName = value => normalize(value).replace(/\s/g, '');
    const isMethod = value => /^方式[12]$/.test(methodName(value));
    const ariaGroups = find(doc, 'div.el-radio-group[role="radiogroup"]');
    const groups = new Set([...ariaGroups, ...find(doc, '.el-radio-group')]);
    const candidates = [];
    for (const group of groups) {
      const ariaLabels = find(group, ':scope > label.el-radio-button[role="radio"]');
      const labels = new Set([...ariaLabels, ...find(group, ':scope > label.el-radio-button')]);
      const choices = Array.from(labels, label => ({
        label, name: methodName(content(label)),
        // Element UI hides the actual radios under the visible labels. Read
        // the live checked property, never the initial checked attribute.
        inputs: Array.from(label.querySelectorAll('input'))
      }));
      if (choices.some(choice => isMethod(choice.name) || choice.inputs.some(input => isMethod(input.value))))
        candidates.push({group, choices, ariaLabels});
    }
    const candidate = exact(candidates);
    if (!candidate) return '';
    const {group, choices, ariaLabels} = candidate;
    if (choices.length !== 2 || new Set(choices.map(choice => choice.name)).size !== 2) return '';
    const native = choices.some(choice => choice.inputs.length);
    const ariaActive = find(group, ':scope > label.el-radio-button.is-active[aria-checked="true"]');
    // Retain the verified ARIA-only layout, but never let that fallback
    // override a missing, duplicate or contradictory native radio.
    if (!native && (!ariaGroups.includes(group) || ariaLabels.length !== 2 || ariaActive.length !== 1)) return '';
    const role = group.getAttribute('role');
    if (role !== null && role !== 'radiogroup') return '';
    let selected = '';
    for (const {label, name, inputs} of choices) {
      const labelRole = label.getAttribute('role');
      if (!isMethod(name) || (labelRole !== null && labelRole !== 'radio')) return '';
      const active = label.matches('.is-active') || ariaActive.includes(label);
      const agrees = node => {
        const checked = node.getAttribute('aria-checked');
        return checked === null || checked === String(active);
      };
      if (!agrees(label) || (active && selected)) return '';
      if (native) {
        const radio = exact(inputs);
        if (radio?.type !== 'radio' || radio.indeterminate || methodName(radio.value) !== name
          || radio.checked !== active || !agrees(radio)) return '';
      }
      if (active) selected = name;
    }
    return selected;
  }

  function parseEditor(active, searching) {
    const incomplete = reason => {
      editorIssue = reason;
      return null;
    };
    const doc = editorDocument(active);
    if (!doc?.body) return incomplete(viewKey() === originalView ? 'editor-loading' : 'order-scope');
    if (find(doc, 'input[type="password"]').length) return incomplete('editor-login');
    if (doc.readyState === 'loading' || find(doc, '.el-loading-mask,[aria-busy="true"]').length) return incomplete('editor-loading');
    const method = editorMethod(doc);
    if (method !== '方式1') return incomplete(method === '方式2' ? 'editor-method-two' : 'editor-method');
    const groups = find(doc, 'div.middle .overflow-auto > div[data-moid]');
    const group = exact(lookup || saveLine ? groups.filter(node => node.getAttribute('data-moid') === active.childKey) : groups);
    if (!group || group.getAttribute('data-moid') !== active.childKey) return incomplete('editor-child');
    const header = exact([...(group.matches('.goodsItem') ? [group] : []), ...find(group, '.goodsItem')]);
    if (!header) return incomplete('editor-child');
    const headerText = content(header);
    const headings = Array.from(headerText.matchAll(/(平台编码|一级编码|属性|编码|商品\s*ID|SKU\s*ID)\s*[:：]/gi));
    const labeled = new Map();
    for (const [index, match] of headings.entries()) {
      const label = match[1].replace(/\s+/g, '').toUpperCase();
      if (labeled.has(label)) return incomplete('editor-child');
      labeled.set(label, headerText.slice(match.index + match[0].length, headings[index + 1]?.index).trim());
    }
    if (labeled.get('SKUID') !== target.skuId || labeled.get('商品ID') !== target.productId) return incomplete('editor-child');
    const code = labeled.get('编码');
    const attributes = labeled.get('属性');
    if (typeof code !== 'string' || !attributes || comparableAttributes(attributes) !== comparableAttributes(active.line.attributes)) {
      return incomplete('editor-child');
    }
    // While filtering a populated Element UI select, the placeholder can be
    // the old selection. Recognize only the already bound input in its own row.
    const inputOf = (root, placeholder) => exact(find(root, 'input').filter(input => input.placeholder === placeholder
      || (placeholder === '型号' && searching?.modelInput === input && root === searching.row
        && doc === searching.doc && !input.readOnly && input.placeholder === searching.state.model)));
    const row = exact(find(group, 'div.flex.items-center.px-4.mt-1').filter(node => inputOf(node, '型号')));
    if (!row) return incomplete('editor-fields');
    const modelInput = inputOf(row, '型号');
    const selector = modelInput?.closest('div.el-select.custom-select') || ((lookup || saveLine) && modelInput?.closest('div.el-select'));
    if (searching && (searching.doc !== doc || searching.row !== row || searching.modelInput !== modelInput
      || searching.selector !== selector || modelInput.readOnly)) return incomplete('editor-changed');
    const factory = inputOf(row, '请选择工厂');
    const material = inputOf(row, '材质');
    const color = inputOf(row, '颜色');
    const image = exact(find(row, 'input').filter(input => ['图片', '图片名称'].includes(input.placeholder)));
    const quantity = exact(find(row, 'input[type="number"],input[role="spinbutton"],.el-input-number input'));
    if (!selector || !factory || !material || !color || !image || !quantity) return incomplete('editor-fields');
    const factoryCode = factoryNumber(factory.value);
    if (/^\d+$/.test(target.skuId) && /^\d{19}-\d{1,2}$/.test(code) &&
        factoryCode === code.slice(0,19) && factory.value !== factoryCode) return incomplete('legacy-conflict');
    const count = /^[1-9]\d{0,6}$/.test(quantity.value) ? Number(quantity.value) : null;
    if (!factoryCode && (factory.value !== '' || (!saveLine && !lookup))) return incomplete('editor-factory');
    if (count !== active.line.quantity) return incomplete('editor-quantity');
    // Capture the production controls other than the model selector. They must
    // remain stable through preparation, confirmation and readback.
    const controls = controlValues(group, selector);
    const editables = JSON.stringify([labeled.get('平台编码'), labeled.get('一级编码'), controls]);
    const state = {model: modelInput.value, code, factory: factoryCode, material: material.value, color: color.value,
      image: image.value, quantity: count, childKey: active.childKey, attributes: active.line.attributes, editables};
    const inputs = {factory, model: modelInput, material, color, image};
    // The original editables signature stays byte-compatible with outstanding
    // model-only approvals. During a line edit also protect every other control
    // and every sibling that shares the same editor's confirmation button.
    const fixed = (saveLine || lookup) && JSON.stringify([labeled.get('平台编码'), labeled.get('一级编码'),
      controlValues(group, null, new Set(Object.values(inputs)), modelInput),
      groups.filter(other => other !== group).map(other => [other.getAttribute('data-moid'), content(other), controlValues(other)])]);
    return {doc, state, selector, modelInput, inputs, row, fixed};
  }

  async function stableEditor(active, accept, waitMs) {
    let previous = null;
    let stableSince = 0;
    return until(() => {
      const next = parseEditor(active);
      if (!next || !accept(next)) {
        previous = null;
        return null;
      }
      if (!previous || previous.doc !== next.doc || previous.fixed !== next.fixed || !sameFields(previous.state, next.state)) {
        previous = next;
        stableSince = Date.now();
        return null;
      }
      return Date.now() - stableSince >= 200 ? next : null;
    }, waitMs);
  }

  // For a split reference, V6 may put the old suffix back into the open
  // search field after loading results. Only tolerate this exact old value
  // on the same editable input, with the matching suffix as its placeholder.
  function modelQueryMatches(input, name, suffix) {
    return input.value === name || Boolean(suffix && !input.readOnly &&
      input.placeholder === suffix && input.value === suffix);
  }

  function exactModelOption(node, name) {
    if (!enabled(node) || node.querySelector('a,button,input,select,textarea')) return false;
    if (optionName(node) === name) return true;
    const wrappers = Array.from(node.children || []).filter(visible);
    if (wrappers.length !== 1 || content(wrappers[0]) !== content(node)) return false;
    const wrapper = wrappers[0];
    if (optionName(wrapper) === name) return true;
    // V6 also renders the same model as a text node and a second span
    // separated by icons. Verify both pieces, never split an arbitrary string.
    const parts = Array.from(wrapper.childNodes || []).filter(n => n.nodeType === 3 ||
      (n.tagName === 'SPAN' && visible(n))).map(content).filter(Boolean);
    return parts.length === 2 && parts.every(text => text === name) &&
      (content(node) === parts.join(' ') || content(node) === parts.join(''));
  }

  async function findCatalogueOption(active, snapshot, suffix = '') {
    const {doc, modelInput} = snapshot;
    const dropdownSelector = 'div.el-select-dropdown.el-popper';
    editorIssue = 'catalogue-open';
    if (editorDocument(active) !== doc || modelInput.disabled || !modelInput.readOnly
      || find(doc, dropdownSelector).length) return null;
    modelInput.click();
    const dropdown = await until(() => editorDocument(active) === doc && modelInput.isConnected && !modelInput.readOnly
      && exact(find(doc, dropdownSelector)), 3000);
    if (!dropdown) return null;
    editorIssue = 'catalogue-option';
    modelInput.focus({preventScroll: true});
    const inputValue = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, 'value');
    for (const name of candidates) {
      if (Date.now() >= deadline) {
        editorIssue = 'catalogue-timeout';
        return null;
      }
      if (editorDocument(active) !== doc || !visible(dropdown) || !modelInput.isConnected || modelInput.readOnly) return null;
      inputValue.set.call(modelInput, name);
      modelInput.dispatchEvent(new doc.defaultView.Event('input', {bubbles: true}));
      let previousOption = null;
      let optionSince = 0;
      const option = await until(() => {
        if (editorDocument(active) !== doc || !visible(dropdown) || !modelInput.isConnected || modelInput.readOnly ||
            !modelQueryMatches(modelInput, name, suffix)) return null;
        const available = exact(find(dropdown, '.el-select-dropdown__item').filter(node => exactModelOption(node, name)));
        if (available !== previousOption) {
          previousOption = available;
          optionSince = Date.now();
        }
        return Date.now() - optionSince >= 500 ? available : null;
      }, 5000);
      if (option) return {option, dropdown, doc, model: name};
    }
    if (Date.now() >= deadline) editorIssue = 'catalogue-timeout';
    return null;
  }

  async function selectModel(active, catalogue) {
    const {option, dropdown, doc} = catalogue;
    if (!visible(option) || editorDocument(active) !== doc) return null;
    option.dispatchEvent(new doc.defaultView.MouseEvent('click', {
      bubbles: true, cancelable: true, composed: true, detail: 1, view: doc.defaultView
    }));
    return stableEditor(active, next => {
      if (next.doc !== doc) {
        editorIssue = 'catalogue-document';
        return false;
      }
      if (next.state.model !== model) {
        editorIssue = 'catalogue-selected';
        return false;
      }
      if (visible(dropdown) || !next.modelInput.readOnly) {
        editorIssue = 'catalogue-selected';
        return false;
      }
      editorIssue = 'catalogue-settle';
      return true;
    });
  }

  const dropdownSelector = 'div.el-select-dropdown.el-popper';
  const enabled = node => visible(node) && node.checkVisibility?.({checkOpacity: true}) !== false
    && !node.disabled && !node.closest(':disabled,[aria-disabled="true"],.is-disabled,.disabled');
  const editableText = input => enabled(input) && !input.readOnly && ['text', 'search'].includes(input.type)
    && !input.closest('a,button,[role="link"]');
  function enterValue(input, value, commit = false) {
    const win = input.ownerDocument.defaultView;
    input.focus({preventScroll: true});
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new win.Event('input', {bubbles: true}));
    if (commit && input.isConnected) {
      input.dispatchEvent(new win.Event('change', {bubbles: true}));
      input.blur();
    }
  }

  function stableOption(probe, wait = 4200) {
    let last;
    let lastText;
    let since;
    return until(() => {
      const option = probe();
      const text = content(option);
      if (!option || option !== last || text !== lastText) {
        last = option;
        lastText = text;
        since = Date.now();
        return null;
      }
      return Date.now() - since >= 500 ? option : null;
    }, wait);
  }

  function optionName(option) {
    // V6 can render the same label twice. Only collapse two equal elements,
    // never a single string which happens to repeat the desired name.
    const parts = Array.from(option.children || []).filter(visible).map(content);
    const text = content(option);
    return parts.length === 2 && parts[0] && parts[0] === parts[1]
      && (text === parts.join('') || text === parts.join(' ')) ? parts[0] : text;
  }

  // This script runs in isolation. Keep this test in sync with
  // isSplitLegacyReference in duohong-sku.js. An actual factory is protected.
  function splitReference(state) {
    return /^\d+$/.test(target.skuId) && /^\d{19}$/.test(state.factory) &&
      /^\d{1,2}$/.test(state.model) && state.code === state.factory + '-' + state.model &&
      state.material === '' && state.color === '' && state.image === '';
  }

  function unchangedAfterFactory(initial, next) {
    return next.fixed === initial.fixed && next.doc === initial.doc &&
      ['childKey','attributes','quantity','material','color','image'].every(key => next.state[key] === initial.state[key]) &&
      (next.state.model === initial.state.model || (splitReference(initial.state) && next.state.model === ''));
  }

  // Use a single unfiltered enabled option. Never type or guess a factory.
  async function chooseField(active, current, field, value) {
    const {doc, inputs} = current;
    const input = inputs[field];
    const factory = field === 'factory';
    const suffix = field === 'model' && saveLine && splitReference(before) && current.state.model === before.model
      ? before.model : '';
    if (factory && current.state.factory && !splitReference(current.state)) {
      editorIssue = 'editor-factory';
      return null;
    }
    // The only confirmed display variant is the literal [0] suffix on a
    // colour. Material finishes in brackets are distinct catalogue entries.
    const color = field === 'color';
    const name = color ? value.replace(/\[0\]$/, '') : value;
    if (color && (!name || /\[\d+\]$/.test(name))) {
      editorIssue = 'catalogue-option';
      return null;
    }
    editorIssue = 'catalogue-open';
    if (!enabled(input) || !input.closest('div.el-select') || !input.readOnly || input.closest('button,a,label')
      || editorDocument(active) !== doc || find(doc, dropdownSelector).length) return null;
    input.click();
    const dropdown = await until(() => editorDocument(active) === doc && enabled(input)
      && exact(find(doc, dropdownSelector)), 3000);
    if (!dropdown) return null;
    if (!factory && !input.readOnly) {
      if (!editableText(input)) return null;
      enterValue(input, name);
    }
    editorIssue = factory ? 'editor-factory' : 'catalogue-option';
    const matchingOption = () => {
      if (editorDocument(active) !== doc || !enabled(input) || !enabled(dropdown)
        || exact(find(doc, dropdownSelector)) !== dropdown || find(doc, '.el-loading-mask,[aria-busy="true"]').length
        || (!input.readOnly && !modelQueryMatches(input, factory ? '' : name, suffix))) return null;
      const options = find(dropdown, '.el-select-dropdown__item').filter(enabled);
      const option = factory ? exact(options) : exact(options.filter(item => {
        if (field === 'model') return exactModelOption(item, name);
        const label = optionName(item);
        return label === name || (color && label === name + '[0]');
      }));
      if (!option || option.querySelector('a,button,input,select,textarea')) return null;
      if (factory) {
        const code = factoryNumber(optionName(option));
        if (!code || code === current.state.factory || (value && code !== value)) return null;
      }
      return option;
    };
    const option = await stableOption(matchingOption);
    if (!option || matchingOption() !== option) return null;
    const expected = factory ? factoryNumber(optionName(option)) : field === 'model' ? name : optionName(option);
    editorIssue = 'catalogue-selected';
    if (current.state[field] === expected) {
      input.blur();
      await until(() => !visible(dropdown), 400);
    }
    if (visible(dropdown)) {
      if (matchingOption() !== option || (!factory && field !== 'model' && optionName(option) !== expected)) return null;
      option.dispatchEvent(new doc.defaultView.MouseEvent('click', {
        bubbles: true, cancelable: true, composed: true, detail: 1, view: doc.defaultView
      }));
    }
    return stableEditor(active, next => next.doc === doc && next.state[field] === expected
      && next.inputs[field].readOnly && !find(doc, dropdownSelector).length, 4200);
  }

  async function setImage(active, current, value) {
    const input = current.inputs.image;
    if (input.closest('div.el-select')) return chooseField(active, current, 'image', value);
    editorIssue = 'gallery-control';
    if (editorDocument(active) !== current.doc) return null;
    if (editableText(input) && !input.list && !input.closest('[role="combobox"],.el-autocomplete')) {
      enterValue(input, value, true);
    } else if (!await selectGalleryImage(active, current, value)) return null;
    editorIssue = 'gallery-value';
    return stableEditor(active, next => next.doc === current.doc && next.state.image === value
      && !find(next.doc, dropdownSelector).length, 4200);
  }

  // A read-only image field is not a text input. Only a gallery opened by
  // this very row, with its own visible image-name search and unique selectable
  // result, can write back. Never attempt an upload or use another tab.
  async function selectGalleryImage(active, current, value) {
    const {doc, row} = current;
    const button = (root, name) => exact(find(root, 'button').filter(node =>
      content(node) === name && safeButton(node) && enabled(node)));
    const trigger = button(row, '图库');
    if (!trigger) return false;
    const frames = () => [...find(document, 'iframe'), ...find(doc, 'iframe')];
    const existing = new Set(frames());
    let frame;
    const gallery = () => {
      try {
        if (editorDocument(active) !== doc || !visible(frame)) return null;
        const url = new URL(frame.getAttribute('src'), frame.ownerDocument.location.href);
        if (url.origin !== origin || url.username || url.password || !/^#\/imagesSelect(?:\?|$)/.test(url.hash)
          || frame.contentWindow.location.href !== url.href) return null;
        return frame.contentDocument;
      } catch {
        return null;
      }
    };
    trigger.click();
    frame = await until(() => exact(frames().filter(item => !existing.has(item))), 3000);
    if (!frame) return false;
    let selected = false;
    try {
      const search = await until(() => {
        const page = gallery();
        if (!page?.body || find(page, 'input[type="password"],.el-loading-mask,[aria-busy="true"]').length) return null;
        const input = exact(find(page, 'input').filter(item => item.placeholder === '图片名称' && editableText(item)));
        return input && button(page, '查询') && {input, page};
      }, 3500);
      if (!search) return false;
      const {input, page} = search;
      enterValue(input, value, true);
      const query = button(page, '查询');
      if (!query || gallery() !== page || input.value !== value) return false;
      query.click();
      editorIssue = 'gallery-result';
      const resultButton = () => {
        if (gallery() !== page || !visible(input) || input.value !== value
          || find(page, 'input[type="password"],.el-loading-mask,[aria-busy="true"]').length
          || find(page, '.btn-next,.btn-prev,[aria-label="上一页"],[aria-label="下一页"]').some(enabled)) return null;
        const tables = find(page, 'table').filter(table => find(table, 'th').some(cell => content(cell) === '图片名称'));
        const table = exact(tables);
        if (!table) return null;
        const header = exact(find(table, 'th').filter(cell => content(cell) === '图片名称'));
        if (!header || header.colSpan !== 1) return null;
        const match = exact(find(table, 'tbody > tr').filter(item => item.closest('table') === table
          && item.cells[header.cellIndex]?.colSpan === 1 && content(item.cells[header.cellIndex]) === value));
        return match && button(match, '选择');
      };
      const choice = await stableOption(resultButton);
      if (!choice || resultButton() !== choice) return false;
      selected = true;
      choice.click();
      return Boolean(await until(() => !visible(frame), 3000));
    } finally {
      if (!selected) {
        const page = gallery();
        if (page) button(page, '取消')?.click();
      }
    }
  }

  function validLinePatch() {
    if (expectedStatus !== '待审核' || !before || !/^[A-Za-z0-9_.-]{1,160}$/.test(before.childKey)
      || (target.nativeChild && target.nativeChild !== before.childKey) || !/^[a-f0-9]{64}$/.test(before.editables)
      || !patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length) return false;
    return Object.entries(patch).every(([key, value]) => ['factory', 'model', 'material', 'color', 'design'].includes(key)
      && typeof value === 'string' && value && value === value.trim() && !/[\p{Cc}\p{Cf}\uFFFD]/u.test(value)
      && (key !== 'factory' || /^\d{1,24}$/.test(value)));
  }

  async function saveProductionLine(initial, initialProtected) {
    if (!sameFields(initialProtected, before)) return failure('editor-changed');
    const requested = Object.fromEntries(Object.entries(patch).map(([key, value]) => [key === 'design' ? 'image' : key, value]));
    const wanted = {...before, ...requested};
    const split = splitReference(initial.state);
    if (split && (!requested.factory || requested.factory === before.factory || !requested.model ||
        requested.model === before.model || Object.keys(requested).length !== 2)) return failure('legacy-conflict');
    if (!wanted.factory || (before.factory && !split && before.factory !== wanted.factory)) return failure('editor-factory');
    if (!wanted.model) return failure('catalogue-option', 'model');
    const originalLine = owned.line;
    const sameSource = line => line && line.quantity === before.quantity && line.attributes === before.attributes
      && (!line.childKey || line.childKey === before.childKey) && line.siblings === originalLine.siblings;
    const unchangedSource = () => {
      const line = viewKey() === originalView && lineTarget();
      return sameSource(line) && line.editor === originalLine.editor && line.editor.isConnected && line.code === before.code;
    };
    const keys = Object.keys(fieldLabels);
    const pending = new Set(Object.keys(requested));
    const matches = (snapshot, remaining) => snapshot && snapshot.fixed === initial.fixed
      && snapshot.state.childKey === before.childKey && snapshot.state.quantity === before.quantity
      && snapshot.state.attributes === before.attributes
      && keys.every(key => remaining?.has(key) || snapshot.state[key] === wanted[key]);
    let current = initial;
    for (const field of keys) {
      if (!pending.has(field) && field !== 'model') continue;
      if (!unchangedSource() || current.doc !== editorDocument(owned)) return failure('editor-changed');
      if (field === 'factory' && before.factory && !split) {
        if (!current.inputs.factory.readOnly && !current.inputs.factory.disabled) return failure('editor-factory');
      } else if (field === 'image') {
        if (current.state.image !== wanted.image) current = await setImage(owned, current, wanted.image);
      } else {
        current = await chooseField(owned, current, field, wanted[field]);
      }
      pending.delete(field);
      if (!current) return failure(editorIssue, field);
      if (field === 'factory' && split && !unchangedAfterFactory(initial, current)) return failure('catalogue-fields', field);
      // chooseField verified the exact native spelling. Pin it for the
      // remaining controls, the final confirmation and reopened editor.
      if (field === 'color') wanted.color = current.state.color;
      if (!matches(current, pending)) return failure('catalogue-fields', field);
    }
    const stable = await stableEditor(owned, item => item.doc === initial.doc && matches(item), 2500);
    const latest = parseEditor(owned);
    if (!stable || latest?.doc !== initial.doc || !matches(latest) || !sameFields(latest.state, stable.state)
      || !unchangedSource() || find(latest.doc, popupSelector + ',' + dropdownSelector).length
      || find(document, popupSelector).some(node => !node.contains(owned.frame))) return failure('confirm-control');

    // A repeated review of an already saved item may require a fresh catalogue
    // check, but it must not produce another native submission.
    if (keys.every(field => before[field] === wanted[field])) {
      if (!before.code || !sameFields(initial.state, latest.state)) return failure('editor-changed');
      if (!await closeEditor(owned)) return failure('editor-close');
      owned = null;
      return unchangedSource() ? result('verified', null, initialProtected) : failure('editor-changed');
    }
    const save = buttonOf(latest.doc, '确定');
    if (!enabled(save) || Date.now() >= deadline) return failure('confirm-control');
    submittedColor = latest.state.color;
    submitted = true;
    submittedFrame = owned.frame;
    save.click();
    if (!await until(() => !visible(submittedFrame), 5500)) return failure('confirm-close');
    owned = null;
    // Read the ERP-generated code. A locally composed string is not evidence
    // of the native write, even if it resembles previously observed codes.
    const changed = await until(() => {
      const line = viewKey() === originalView && lineTarget();
      return sameSource(line) && line.code.trim() && line.code !== before.code && line;
    }, 6500);
    if (!changed) return failure('list-readback');
    owned = await openEditor(before.childKey);
    if (!owned) return failure('editor-readback-open');
    const reopened = await stableEditor(owned, next => matches(next) && next.state.code === changed.code, 8500);
    if (!reopened || !sameSource(owned.line) || owned.line.code !== changed.code) return failure('readback-fields');
    const observed = await protectedState(reopened.state);
    const final = parseEditor(owned);
    if (final?.doc !== reopened.doc || !sameFields(final.state, reopened.state) || !matches(final)) return failure('readback-fields');
    if (!await closeEditor(owned)) return failure('readback-fields');
    owned = null;
    const last = viewKey() === originalView && lineTarget();
    return sameSource(last) && last.code === observed.code
      ? result('verified', null, observed) : failure('readback-fields');
  }

  function expectedCode(snapshot, selection) {
    if (snapshot.model !== '' || snapshot.material !== '' || snapshot.color !== ''
      || !/^\d{1,24}$/.test(snapshot.factory) || !/^\d{1,24}$/.test(snapshot.image)
      || snapshot.code !== snapshot.factory + '----' + snapshot.image) return '';
    return snapshot.factory + '--' + selection + '--' + snapshot.image;
  }

  async function digest(value) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  const protectedState = async snapshot => ({...snapshot,
    editables: await digest(JSON.stringify([originalView, snapshot.editables]))});

  try {
    if (!['lookup', 'inspect', 'prepare', 'save', 'verify', 'saveLine'].includes(action) || !target
      || !['orderId', 'productId'].every(field => typeof target[field] === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(target[field]))
      || typeof target.skuId !== 'string' || !target.skuId || normalize(target.skuId) !== target.skuId
      || /[\p{Cc}\p{Cf}\uFFFD…⋯]|\.{3,}/u.test(target.skuId)
      || (indexed && (!Number.isSafeInteger(target.lineIndex) || !Number.isSafeInteger(target.lineCount)
        || target.lineIndex < 0 || target.lineIndex >= target.lineCount))
      || typeof target.shop !== 'string' || !target.shop || target.shop.length > 140
      || (saveLine && !validLinePatch())
      || (!inspect && !saveLine && (!Array.isArray(candidates) || !candidates.length
        || !candidates.every(name => typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}()（） .+/_#-]{0,79}$/u.test(name) && name === name.trim())))
      || typeof salt !== 'string' || !/^[a-f0-9-]{36}$/.test(salt) || typeof viewProof !== 'string' || !/^[a-f0-9]{64}$/.test(viewProof)
      || (!readOnly && !saveLine && (!before || !expectedCode(before, model) || expectedCode(before, model) !== afterCode
        || typeof before.childKey !== 'string' || !/^[a-f0-9]{64}$/.test(before.editables)))) {
      return failure('invalid-target');
    }
    originalView = viewKey();
    if (!originalView || await digest(salt + ':' + originalView) !== viewProof || viewKey() !== originalView) return failure('order-scope');
    owned = await openEditor(before?.childKey);
    if (!owned) return failure(editorIssue);
    const initial = await stableEditor(owned, () => true, readOnly || saveLine ? 12000 : 5000);
    if (!initial) return failure(editorIssue);
    if (initial.state.code !== owned.line.code) {
      if (action === 'lookup') {
        if (!await closeEditor(owned)) return failure('editor-close');
        owned = null;
      }
      return failure('editor-code-conflict');
    }
    const initialProtected = await protectedState(initial.state);
    if (saveLine) return await saveProductionLine(initial, initialProtected);
    // A manual edit can only be inspected by opening the original child and
    // cancelling it. Do not open a catalogue, select a value or confirm here.
    if (inspect) {
      const latest = parseEditor(owned);
      if (latest?.doc !== initial.doc || !sameFields(latest.state, initial.state)) return failure('editor-changed');
      if (!await closeEditor(owned)) return failure('editor-close');
      owned = null;
      if (!unchangedLine(initial.state)) return failure('order-scope');
      return {ok: true, before: initialProtected};
    }
    if (action === 'verify') {
      const closed = await closeEditor(owned);
      if (closed) owned = null;
      return closed && sameFields(initialProtected, {...before, model, code: afterCode})
        ? result('verified', null, initialProtected) : failure('readback-fields');
    }
    const expected = expectedCode(initial.state, candidates[0]);
    if ((!lookup && !expected) || (action === 'save' && (!sameFields(initialProtected, before) || expected !== afterCode))) return failure('editor-changed');
    let factorySelection = initial;
    const split = lookup && splitReference(initial.state);
    if (lookup && !split && /^\d+$/.test(target.skuId) && /^\d{19}-\d{1,2}$/.test(initial.state.code) &&
        initial.state.factory === initial.state.code.slice(0,19)) return failure('legacy-conflict');
    if (lookup && (!initial.state.factory || split)) {
      factorySelection = await chooseField(owned, initial, 'factory', '');
      if (!factorySelection || !factorySelection.state.factory) return failure('editor-factory');
      if (!unchangedAfterFactory(initial, factorySelection)) return failure('catalogue-fields');
    }
    const suffix = split && factorySelection.state.model === initial.state.model ? initial.state.model : '';
    const catalogue = await findCatalogueOption(owned, factorySelection, suffix);
    if (!catalogue) return failure(editorIssue);
    if (readOnly) {
      // The search input temporarily holds the query. The preview only needs
      // the exact catalogue entry and the unchanged production fields.
      const current = parseEditor(owned, factorySelection);
      if (current?.doc !== initial.doc || current.modelInput !== factorySelection.modelInput ||
        current.fixed !== initial.fixed || !modelQueryMatches(current.modelInput, catalogue.model, suffix) ||
        !exactModelOption(catalogue.option, catalogue.model)
        || exact(find(current.doc, dropdownSelector)) !== catalogue.dropdown
        || !sameFields(current.state, {...factorySelection.state, model: current.modelInput.value})) return failure('catalogue-fields');
      if (!await closeEditor(owned)) return failure('editor-close');
      owned = null;
      if (!unchangedLine(initial.state)) return failure('order-scope');
      if (split) return {ok:true, before:initialProtected, matchedFactory:factorySelection.state.factory, model:catalogue.model};
      return {ok: true, before: {...initialProtected, factory: factorySelection.state.factory},
        model: catalogue.model, afterCode: expectedCode(initial.state, catalogue.model)};
    }
    const selected = await selectModel(owned, catalogue);
    if (!selected) return failure(editorIssue);
    if (!sameFields(selected.state, {...initial.state, model, code: selected.state.code})
      || ![initial.state.code, expected].includes(selected.state.code)) return failure('catalogue-fields');
    const latest = parseEditor(owned);
    const save = latest?.doc === selected.doc && buttonOf(latest.doc, '确定');
    const line = lineTarget();
    if (!save || Date.now() >= deadline || !sameFields(latest.state, selected.state)
      || line?.editor !== owned.line.editor || !line.editor.isConnected
      || (line.childKey && (line.childKey !== before.childKey || line.childKey !== owned.childKey))
      || line.code !== before.code || line.attributes !== before.attributes || line.quantity !== before.quantity) return failure('confirm-control');
    submitted = true;
    submittedFrame = owned.frame;
    save.click();
    if (!await until(() => !visible(owned.frame))) return failure('confirm-close');
    owned = null;
    if (!await until(() => viewKey() === originalView && lineTarget()?.code === expected)) return failure('list-readback');
    owned = await openEditor(before.childKey);
    if (!owned) return failure('editor-readback-open');
    const reopened = await stableEditor(owned, candidate => candidate.state.code === expected);
    if (!reopened) return failure('editor-readback-fields');
    const observed = await protectedState(reopened.state);
    const closed = await closeEditor(owned);
    if (closed) owned = null;
    return closed && sameFields(observed, {...before, model, code: expected})
      ? result('verified', null, observed) : failure('readback-fields');
  } catch {
    return failure('editor-exception');
  } finally {
    if (owned && owned.frame !== submittedFrame) {
      try { await closeEditor(owned); } catch { /* Leave the editor for manual inspection if its identity changed. */ }
    }
    polling.port1.close();
    polling.port2.close();
  }
}
