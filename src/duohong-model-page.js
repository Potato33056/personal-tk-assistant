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
  const {action, target, model, models, before, afterCode, viewProof, salt, status: expectedStatus} = command ?? {};
  const inspect = action === 'inspect';
  const lookup = action === 'lookup' || inspect;
  const indexed = inspect || (lookup && target?.lineIndex !== undefined);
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
  const failure = reason => readOnly ? {ok: false, reason} : result(action === 'save' && !submitted ? 'unsent' : 'unknown', reason);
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
  const deadline = Date.now() + (readOnly ? preparationBudget : 24000);
  let submitted = false;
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
      if (!lookup && childCount + children.length > 1) return null;
      for (const child of children) {
        const index = childCount++;
        if (indexed && index !== target.lineIndex) continue;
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
    const result = matchingParents === 1 && (lookup || childCount === 1)
      && (!indexed || childCount === target.lineCount) ? exact(candidates) : null;
    if (!result) editorIssue = 'order-child';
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

  function parseEditor(active) {
    const incomplete = reason => {
      editorIssue = reason;
      return null;
    };
    const doc = editorDocument(active);
    if (!doc?.body) return incomplete(viewKey() === originalView ? 'editor-loading' : 'order-scope');
    if (find(doc, 'input[type="password"]').length) return incomplete('editor-login');
    if (doc.readyState === 'loading' || find(doc, '.el-loading-mask,[aria-busy="true"]').length) return incomplete('editor-loading');
    const methodGroup = exact(find(doc, 'div.el-radio-group[role="radiogroup"]').filter(group => {
      const choices = find(group, ':scope > label.el-radio-button[role="radio"]').map(content);
      return choices.length === 2 && choices.includes('方式1') && choices.includes('方式2');
    }));
    const method = methodGroup && exact(find(methodGroup, ':scope > label.el-radio-button.is-active[aria-checked="true"]'));
    if (content(method) !== '方式1') return incomplete('editor-method');
    const groups = find(doc, 'div.middle .overflow-auto > div[data-moid]');
    const group = exact(lookup ? groups.filter(node => node.getAttribute('data-moid') === active.childKey) : groups);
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
    const inputOf = (root, placeholder) => exact(find(root, 'input').filter(input => input.placeholder === placeholder));
    const row = exact(find(group, 'div.flex.items-center.px-4.mt-1').filter(node => inputOf(node, '型号')));
    if (!row) return incomplete('editor-fields');
    const modelInput = inputOf(row, '型号');
    const selector = modelInput?.closest('div.el-select.custom-select');
    const factory = inputOf(row, '请选择工厂');
    const material = inputOf(row, '材质');
    const color = inputOf(row, '颜色');
    const image = inputOf(row, '图片');
    const quantity = exact(find(row, 'input[type="number"],input[role="spinbutton"],.el-input-number input'));
    if (!selector || !factory || !material || !color || !image || !quantity) return incomplete('editor-fields');
    const factoryCode = factory.value.match(/^(\d{1,24})\s*\/\s*$/)?.[1];
    const count = /^[1-9]\d{0,6}$/.test(quantity.value) ? Number(quantity.value) : null;
    if (!factoryCode) return incomplete('editor-factory');
    if (count !== active.line.quantity) return incomplete('editor-quantity');
    // Capture the production controls other than the model selector. They must
    // remain stable through preparation, confirmation and readback.
    const controls = find(group, editableSelector)
      .filter(node => !selector.contains(node) && !node.matches('[type="hidden"],[type="button"],[type="submit"],[type="file"]'))
      .map(node => [node.tagName, node.name ?? '', node.type ?? '', node.placeholder ?? '', node.value ?? content(node), node.checked ?? false]);
    const editables = JSON.stringify([labeled.get('平台编码'), labeled.get('一级编码'), controls]);
    const state = {model: modelInput.value, code, factory: factoryCode, material: material.value, color: color.value,
      image: image.value, quantity: count, childKey: active.childKey, attributes: active.line.attributes, editables};
    return {doc, state, selector, modelInput};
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
      if (!previous || previous.doc !== next.doc || !sameFields(previous.state, next.state)) {
        previous = next;
        stableSince = Date.now();
        return null;
      }
      return Date.now() - stableSince >= 200 ? next : null;
    }, waitMs);
  }

  async function findCatalogueOption(active, snapshot) {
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
        if (editorDocument(active) !== doc || !visible(dropdown) || !modelInput.isConnected || modelInput.value !== name) return null;
        const available = exact(find(dropdown, '.el-select-dropdown__item').filter(node => {
          if (node.closest('[aria-disabled="true"],.is-disabled,.disabled') || node.querySelector('a,button,input')) return false;
          const text = content(node);
          return text === name || text === name + name || text === name + ' ' + name;
        }));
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
    if (!['lookup', 'inspect', 'prepare', 'save', 'verify'].includes(action) || !target
      || !['orderId', 'productId'].every(field => typeof target[field] === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(target[field]))
      || typeof target.skuId !== 'string' || !target.skuId || normalize(target.skuId) !== target.skuId
      || /[\p{Cc}\p{Cf}\uFFFD…⋯]|\.{3,}/u.test(target.skuId)
      || (indexed && (!Number.isSafeInteger(target.lineIndex) || !Number.isSafeInteger(target.lineCount)
        || target.lineIndex < 0 || target.lineIndex >= target.lineCount))
      || typeof target.shop !== 'string' || !target.shop || target.shop.length > 140
      || (!inspect && (!Array.isArray(candidates) || !candidates.length
        || !candidates.every(name => typeof name === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}()（） .+/_#-]{0,79}$/u.test(name) && name === name.trim())))
      || typeof salt !== 'string' || !/^[a-f0-9-]{36}$/.test(salt) || typeof viewProof !== 'string' || !/^[a-f0-9]{64}$/.test(viewProof)
      || (!readOnly && (!before || !expectedCode(before, model) || expectedCode(before, model) !== afterCode
        || typeof before.childKey !== 'string' || !/^[a-f0-9]{64}$/.test(before.editables)))) {
      return failure('invalid-target');
    }
    originalView = viewKey();
    if (!originalView || await digest(salt + ':' + originalView) !== viewProof || viewKey() !== originalView) return failure('order-scope');
    owned = await openEditor(before?.childKey);
    if (!owned) return failure(editorIssue);
    const initial = await stableEditor(owned, () => true, readOnly ? 12000 : 5000);
    if (!initial) return failure(editorIssue);
    if (initial.state.code !== owned.line.code) return failure('editor-code-conflict');
    const initialProtected = await protectedState(initial.state);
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
    const catalogue = await findCatalogueOption(owned, initial);
    if (!catalogue) return failure(editorIssue);
    if (readOnly) {
      // The search input temporarily holds the query. The preview only needs
      // the exact catalogue entry and the unchanged production fields.
      const current = parseEditor(owned);
      if (current?.doc !== initial.doc || !sameFields(current.state, {...initial.state, model: current.state.model})) return failure('catalogue-fields');
      if (!await closeEditor(owned)) return failure('editor-close');
      owned = null;
      if (!unchangedLine(initial.state)) return failure('order-scope');
      return {ok: true, before: initialProtected, model: catalogue.model, afterCode: expectedCode(initial.state, catalogue.model)};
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
