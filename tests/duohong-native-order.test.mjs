import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {installDuohongBridge} from '../src/duohong-bridge.js';
import {readDuohongPage} from '../src/duohong-page.js';
import {operateDuohongModel} from '../src/duohong-model-page.js';

const url = 'https://fx.obrase.com/hpiApp/web-shell/home2.html#/orderV6';
const target = {orderId: '000987654321098765437', shop: 'TikTok_FIXTURE'};
const productId = '0017380115589408818800';
const line = {productId, skuId: '0017380111585089275504', quantity: 2, attributes: 'iPhone 17 Pro', code: '520005----6'};
const markers = '[title],[aria-label],[alt],[data-original-title],[data-tooltip]';
const editorMarkers = '[title],[alt],[aria-label],[data-original-title],[data-tooltip]';
const frameSelector = 'div.layui-layer.layui-layer-iframe.edit-trade-layer > div.layui-layer-content > iframe';
const getComputedStyle = () => ({visibility: 'visible'});

// Replay the isolated functions, including their serialization boundary, against
// a minimal in-memory V6 list. No browser, persisted user data or network.
function nativePage(state) {
  const window = {};
  window.top = window;
  const node = (innerText = '', attrs = {}, selectors = {}) => ({
    innerText, selectors, isConnected: true, children: [],
    ownerDocument: {defaultView: {getComputedStyle}},
    attributes: Object.values(attrs).map(value => ({value})),
    getAttribute: key => attrs[key] ?? null,
    getClientRects: () => [{}], contains: () => false, matches: () => false, closest: () => null,
    querySelectorAll(selector) { return this.selectors[selector] ?? []; },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  });
  const row = (children, selectors = {}) => Object.assign(node('', {}, selectors), {children, cells: children, parentElement: node()});
  const account = node('欢迎您, ' + state.account + ' 公司id:' + state.company);
  const page = node(String(state.page));
  const pager = node('', {}, {
    ':scope > ul.el-pager': [node()], ':scope > ul.el-pager > li.number.active': [page]
  });
  pager.matches = selector => selector === 'div.pull-right.el-pagination.is-background';
  pager.querySelectorAll = selector => selector.startsWith('[aria-current="page"]') ? [page] : pager.selectors[selector] ?? [];
  const statuses = node();
  statuses.matches = selector => selector === 'div.btn-group.statusTab.status-wp';
  const labels = ['待审核', '待推送', '已推工厂'].map(status => {
    const label = node(status + '(1)');
    label.parentElement = statuses;
    label.matches = selector => selector === 'label.btn.btn-default' || (status === state.status && ['.active', '.buttons_bgc'].includes(selector));
    return label;
  });
  statuses.selectors[':scope > label.btn.btn-default'] = labels;
  const headings = row(['商品信息', '数量', '订单状态'].map(text => node(text)));
  const orderCell = node(target.shop + ' 订单编号:' + target.orderId);
  const parentMarker = node('', {title: '复制订单号'});
  const parent = row([orderCell, node(), node('已付款')], {[markers]: [parentMarker], [editorMarkers]: [parentMarker]});
  parentMarker.closest = selector => selector === 'tr' ? parent : selector.startsWith('td,th') ? orderCell : null;
  const children = state.lines.map((entry, index) => {
    const skuText = entry.omit ? '' : 'SKU ID：' + entry.skuId;
    const span = node(skuText, {title: entry.tooltip ?? entry.skuId});
    const title = node('Funda simulada');
    const product = node('', {title: '复制商品ID'});
    const editor = node('', {title: '修改子订单New'});
    const item = node(title.innerText + ' ' + entry.attributes + ' ' + skuText + '商品ID:' + entry.productId, {}, {
      a: [title], span: [span], [markers]: [product],
      'input[type="text"],input:not([type])': [Object.assign(node(), {value: entry.code})]
    });
    const quantity = node(String(entry.quantity), {}, {
      'input[type="number"],[role="spinbutton"]': [Object.assign(node(), {value: String(entry.quantity)})]
    });
    const child = row([item, quantity, node('已付款')], {
      [markers]: entry.unmarked ? [] : [product], [editorMarkers]: [product, editor]
    });
    const childKey = entry.key ?? 'internal-' + index;
    child.getAttribute = key => key === 'data-moid' ? childKey : null;
    child.matches = selector => selector === 'tr.dropDiv';
    item.contains = candidate => candidate === product;
    product.parentElement = item;
    product.closest = selector => selector === 'tr' ? child : selector === 'td,th' ? item : null;
    editor.closest = selector => selector === 'tr' ? child : null;
    editor.matches = selector => selector === 'img';
    editor.click = () => openEditor(entry, childKey);
    return child;
  });
  parent.selectors[':scope > td[colspan] > div.box-body.no-padding > table > tbody > tr.dropDiv'] = children;
  const table = node('', {}, {'tr,[role="row"]': [headings, parent, ...children], tr: [headings, parent]});
  table.matches = selector => selector === 'table.table.table-condensed.table-responsive';
  headings.closest = parent.closest = selector => selector === 'table' ? table : null;
  const root = node('', {}, {
    'div.btn-group.statusTab.status-wp': [statuses],
    '.btn-group.statusTab.status-wp > label.btn.btn-default.buttons_bgc.active': labels.filter(label => label.matches('.active')),
    'div.pull-right.el-pagination.is-background': [pager, pager],
    'table.table.table-condensed.table-responsive': [table]
  });
  root.contains = child => [statuses, pager, table].includes(child);
  const document = node('', {}, {
    '#orderV2': [root], 'table,[role="table"]': [table],
    '.el-pagination,.pagination,.layui-laypage,.ant-pagination,[aria-label="分页"]': [pager]
  });
  document.body = node();
  document.getElementById = id => id === 'orderV2' ? root : null;
  document.createTreeWalker = () => {
    let visited = false;
    return {nextNode() { if (visited) return false; visited = true; return true; },
      currentNode: {nodeValue: account.innerText, parentElement: account}};
  };

  function openEditor(entry, childKey) {
    state.opens++;
    const src = url.split('#')[0].replace('web-shell/home2.html', 'web-shel/dist/dialog.html')
      + '#/editTrade?tid=' + target.orderId + '&v=1&moId=' + childKey;
    const frame = node('', {src});
    frame.matches = selector => selector === frameSelector;
    frame.contentWindow = {location: new URL(src)};
    document.selectors[frameSelector] = [frame];
    const method = node('方式1');
    const modes = node('', {}, {
      ':scope > label.el-radio-button[role="radio"]': [method, node('方式2')],
      ':scope > label.el-radio-button.is-active[aria-checked="true"]': [method]
    });
    const header = node('属性:' + entry.attributes + ' 编码:' + (entry.editorCode ?? entry.code)
      + ' 商品ID:' + entry.productId + ' skuID:' + entry.skuId + ' 一级编码:INTERNAL');
    const selector = node();
    const inputs = ['请选择工厂', '型号', '材质', '颜色', '图片', '数量'].map((placeholder, index) => {
      const value = [entry.factory ?? '520005 /', entry.model ?? '', entry.material ?? '', entry.color ?? '',
        entry.design ?? '6', String(entry.quantity)][index];
      const input = Object.assign(node(), {placeholder, value, readOnly: true});
      input.click = () => state.unexpected++;
      if (index === 1) input.closest = name => name === 'div.el-select.custom-select' ? selector : null;
      return input;
    });
    selector.contains = input => input === inputs[1];
    const controls = node('', {}, {input: inputs, 'input[type="number"],input[role="spinbutton"],.el-input-number input': [inputs[5]]});
    const group = node('', {'data-moid': childKey}, {
      '.goodsItem': [header], 'div.flex.items-center.px-4.mt-1': [controls],
      'input,select,textarea,[contenteditable="true"]': inputs
    });
    const buttons = ['取消', '确定', '修改并推送'].map(text => {
      const button = node(text);
      button.matches = name => name === 'button';
      button.click = () => {
        if (text !== '取消') { state.unexpected++; return; }
        state.cancels++;
        frame.isConnected = false;
        state.onCancel?.(entry);
      };
      return button;
    });
    const doc = node('', {}, {
      'div.el-radio-group[role="radiogroup"]': [modes], 'div.middle .overflow-auto > div[data-moid]': [group],
      'div.bottom.flex': [node('', {}, {button: buttons})]
    });
    frame.contentDocument = Object.assign(doc, {body: node(), readyState: 'complete'});
    if (state.catalogues) {
      const option = node('苹果17PRO');
      if (entry.disabled) option.closest = query => query.includes('aria-disabled') ? option : null;
      const dropdown = node('', {}, {'.el-select-dropdown__item': [option]});
      const model = inputs[1];
      model.click = () => {
        model.readOnly = false;
        doc.selectors['div.el-select-dropdown.el-popper'] = [dropdown];
      };
      model.focus = () => {};
      model.dispatchEvent = () => state.catalogues.push([childKey, model.value]);
      doc.defaultView = {Event, HTMLInputElement: class { set value(name) { this.value = name; } }};
    }
  }

  let time = 0;
  return {document, window, location: new URL(url), getComputedStyle, NodeFilter: {SHOW_TEXT: 4}, crypto, TextEncoder,
    URL, URLSearchParams, MessageChannel, Date: {now: () => time}, setTimeout(fn, ms) { time += ms; queueMicrotask(fn); }};
}

function fixture(lines = [{...line}]) {
  const state = {page: 1, account: 'PRIVATE_ACCOUNT', company: '300114', status: '待审核', lines,
    opens: 0, cancels: 0, unexpected: 0, writes: 0};
  const local = {};
  const tab = {id: 1, url, windowId: 2};
  const storage = records => ({
    async get(key) { return Object.hasOwn(records, key) ? {[key]: structuredClone(records[key])} : {}; },
    async set(update) { Object.assign(records, structuredClone(update)); },
    async remove(key) { delete records[key]; }
  });
  const runtime = {id: 'extension', getURL: path => 'chrome-extension://extension/' + path, onMessage: {
    addListener(fn) { this.receive = fn; }, removeListener() { delete this.receive; }
  }};
  const sender = {id: runtime.id, url: runtime.getURL('app.html'), tab: {id: 3, windowId: 2}, documentId: 'app-doc'};
  const chromeApi = {
    runtime, permissions: {contains: async () => true}, storage: {local: storage(local)},
    tabs: {get: async () => tab, query: async () => [tab]},
    scripting: {async executeScript({func, args, target, world}) {
      const [command] = args;
      assert.equal(world, 'ISOLATED');
      assert.equal(target.tabId, tab.id);
      assert.ok(func === readDuohongPage || func === operateDuohongModel);
      const isolated = vm.runInNewContext('(' + func.toString() + ')', nativePage(state));
      const result = func === operateDuohongModel && state.model
        ? state.model(command) : await isolated(command);
      return [{frameId: 0, documentId: 'native-doc', result: structuredClone(result)}];
    }}
  };
  let bridge;
  function restart() {
    bridge?.dispose();
    chromeApi.storage.session = storage({});
    bridge = installDuohongBridge({chromeApi});
  }
  restart();
  const rpc = (action, payload = {}) => new Promise(resolve =>
    runtime.onMessage.receive({type: 'DUOHONG_ORDERS', action, payload}, sender, resolve));
  const read = async () => {
    const reply = await rpc('read');
    assert.equal(reply.ok, true, JSON.stringify(reply));
    return reply.data;
  };
  return {read, rpc, restart, state, local};
}

test('V6 reads full SKU strings without coercion and keeps unreadable rows out of matching', async () => {
  const long = '000-花朵-' + '007-'.repeat(21) + '01-09';
  const {read, rpc, state} = fixture([
    line, {...line, skuId: long}, {...line, skuId: '0008.01/9'}, {...line, skuId: '123…'},
    {...line, skuId: '123...-01-09'}, {...line, skuId: '0008', tooltip: '00089'},
    {...line, skuId: ''}, {...line, omit: true}, {...line, skuId: '123\u200B456'}
  ]);
  const {orders: [{lines}], connection} = await read();
  assert.deepEqual(lines.map(item => item.skuId), [line.skuId, long, '0008.01/9', '', '', '', '', '', '']);
  assert.deepEqual(lines.slice(3).map(item => item.skuIssue), ['truncated', 'truncated', 'conflict', 'missing', 'missing', 'invalid']);
  assert.equal(lines[3].skuRaw, '123…');
  assert.equal(lines[6].attributes, line.attributes);
  assert.equal((await rpc('inspectOrder', {...target, connection})).code, 'DUOHONG_CHANGED');
  assert.equal(state.opens, 0);
  state.lines.push({...line, unmarked: true});
  assert.equal((await rpc('read')).code, 'DUOHONG_PARSE');
});

test('account proof persists through paging, status and restart without weakening the current view', async () => {
  const {read, rpc, restart, state, local} = fixture();
  const first = await read();
  assert.match(first.accountScope, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify([first, local]), /PRIVATE_ACCOUNT|300114/);
  state.page = 2;
  const next = await read();
  assert.equal(next.accountScope, first.accountScope);
  assert.equal(next.connection.scope, first.connection.scope);
  assert.equal((await rpc('recheck', {connection: first.connection})).code, 'DUOHONG_SCOPE');
  state.status = '已推工厂';
  const other = await read();
  assert.equal(other.accountScope, first.accountScope);
  assert.notEqual(other.connection.scope, first.connection.scope);
  restart();
  const restarted = await read();
  assert.equal(restarted.accountScope, first.accountScope);
  assert.notEqual(restarted.connection.scope, other.connection.scope);
  state.company = '300115';
  assert.notEqual((await read()).accountScope, first.accountScope);
  state.company = '300114';
  state.account = 'OTHER_ACCOUNT';
  assert.notEqual((await read()).accountScope, first.accountScope);
  assert.notEqual((await fixture().read()).accountScope, first.accountScope);
});

test('inspectOrder reads matching native children with a repeated SKU and never selects or submits', async () => {
  const skuId = '000-春日-' + '01-'.repeat(28) + '12-03';
  const filled = {...line, skuId, code: '520005-材质-苹果17PRO-白色-图案-01',
    model: '苹果17PRO', material: '材质', color: '白色', design: '图案-01'};
  const {read, rpc, state, local} = fixture([filled, {...filled, quantity: 3}]);
  state.status = '已推工厂';
  const {connection, accountScope} = await read();
  assert.equal((await rpc('inspectOrder', {...target, connection, shop: 'another-shop'})).code, 'DUOHONG_CHANGED');
  const reply = await rpc('inspectOrder', {...target, connection});
  assert.equal(reply.ok, true, JSON.stringify(reply));
  assert.deepEqual(reply.data, {...target, accountScope, status: '已推工厂', orderStatus: '已付款',
    lines: [2, 3].map(quantity => ({skuId, productId, quantity, attributes: line.attributes, code: filled.code,
      factory: '520005', model: filled.model, color: '白色', material: '材质', image: '图案-01'}))});
  assert.deepEqual([state.opens, state.cancels, state.unexpected], [2, 2, 0]);
  assert.equal(local['duohong.model.pending.v1'], undefined);
  for (const action of ['save', 'saveOrder', 'pushOrder', 'push']) assert.equal((await rpc(action, {...target, connection})).ok, false);
});

test('inspection rejects duplicate child identity, mismatched editor, stale siblings, factory and account changes', async () => {
  for (const mode of ['duplicate', 'editor', 'changed', 'factory', 'account']) {
    const {read, rpc, state} = fixture([{...line}, {...line}]);
    if (mode === 'duplicate') state.lines[1].key = 'internal-0';
    if (mode === 'editor') state.lines[0].editorCode = '520005----7';
    if (mode === 'factory') state.lines[0].factory = 'unknown';
    if (mode === 'changed') state.onCancel = () => { state.lines[0].quantity = 4; };
    if (mode === 'account') state.onCancel = () => { state.account = 'OTHER'; };
    const {connection} = await read();
    const reply = await rpc('inspectOrder', {...target, connection});
    assert.equal(reply.code, ['editor', 'factory'].includes(mode) ? 'DUOHONG_MODEL' : 'DUOHONG_CHANGED', mode);
    if (mode === 'editor') assert.match(reply.detail, /列表编码/);
    if (mode === 'factory') assert.match(reply.detail, /工厂编号/);
    assert.equal(reply.data, undefined);
    assert.equal(state.unexpected, 0);
    assert.equal(state.opens, state.cancels);
  }
});

test('an indexed catalogue lookup binds the repeated SKU to one native child and rejects missing evidence', async () => {
  const skuId = '000' + '07-图片-'.repeat(20) + '01-08';
  const {read, rpc, state} = fixture([{...line, skuId}, {...line, skuId, quantity: 5}]);
  state.catalogues = [];
  const {connection, orders} = await read();
  assert.doesNotMatch(JSON.stringify(orders), /internal-|nativeChild/);
  const payload = {connection, ...target, skuId, productId};
  for (const extra of [{}, {lineIndex: -1}, {lineIndex: 2}, {lineIndex: '1'}]) {
    assert.equal((await rpc('lookupModel', {...payload, ...extra})).code, 'DUOHONG_CHANGED');
  }
  assert.equal(state.opens, 0);
  const reply = await rpc('lookupModel', {...payload, lineIndex: 1});
  assert.deepEqual(reply.data, {factory: '520005', model: '苹果17PRO'});
  assert.deepEqual(state.catalogues, [['internal-1', '苹果17PRO']]);
  state.lines[0].disabled = true;
  assert.equal((await rpc('lookupModel', {...payload, lineIndex: 0})).code, 'DUOHONG_MODEL');
  for (const key of ['', 'internal-0']) {
    state.lines[1].key = key;
    assert.equal((await rpc('lookupModel', {...payload, lineIndex: 1})).code, 'DUOHONG_CHANGED');
  }
  assert.deepEqual([state.opens, state.cancels, state.unexpected], [2, 2, 0]);
});

test('desk lookup checks the complete parent before and after reading a child', async () => {
  for (const change of ['none','before','during','existing']) {
    const {rpc,state} = fixture([{...line}, {...line,code:'7910000000000000001',model:change==='existing'?'苹果14':''}]);
    state.catalogues=[];
    const initial = await rpc('read',{desk:true});
    assert.equal(initial.ok,true);
    const {orders,connection}=initial.data;
    const proof=orders[0].deskProof;
    assert.ok(proof);
    if (change==='before') state.lines[0].quantity=3;
    if (change==='during') state.onCancel=()=>{state.lines[0].quantity=3;};
    const result=await rpc('lookupModel',{connection,...target,productId,skuId:line.skuId,lineIndex:1,proof});
    if (change==='existing') {
      assert.equal(result.code,'DUOHONG_MODEL');
      assert.match(result.detail,/已有其他型号/);
    } else if (change==='none') assert.deepEqual(result.data,{factory:'520005',model:'苹果17PRO'});
    else assert.equal(result.code,'DUOHONG_CHANGED',change);
    assert.equal(state.opens,change==='before'?0:1);
    assert.equal(state.opens,state.cancels);
    assert.equal(state.unexpected,0);
  }
});

test('pending native model writes remain idempotent after restart and isolated by account', async () => {
  const {read, rpc, restart, state, local} = fixture();
  const key = 'duohong.model.pending.v1';
  const before = {code: line.code, quantity: line.quantity, attributes: line.attributes, model: '', factory: '520005',
    material: '', color: '', image: '6', childKey: 'internal-0', editables: 'a'.repeat(64)};
  // The actual catalogue and native confirmation are covered in the MV3 smoke.
  // Here the simulated confirmation explicitly loses its response.
  state.model = command => {
    if (command.action === 'prepare') return {ok: true, before, model: '苹果17PRO', afterCode: '520005--苹果17PRO--6'};
    if (command.action === 'verify') return {outcome: 'verified', observed: {...before, code: command.afterCode, model: command.model}};
    if (command.action === 'save') {
      state.writes++;
      state.claimBeforeClick = local[key].some(record => !record.outcome && record.accountScope === state.expectedAccount);
      return {outcome: 'unknown'};
    }
    throw new Error('Unexpected action');
  };
  async function prepare() {
    const snapshot = await read();
    state.expectedAccount = snapshot.accountScope;
    return rpc('prepareModel', {...target, productId, skuId: line.skuId, connection: snapshot.connection});
  }
  async function attempt() {
    const {data} = await prepare();
    const reply = await rpc('saveModel', {approvalId: data.approvalId});
    assert.equal(reply.data.outcome, 'unknown');
    assert.equal(state.claimBeforeClick, true);
    assert.equal((await rpc('saveModel', {approvalId: data.approvalId})).ok, false);
    return reply.data.receiptId;
  }
  const first = await attempt();
  restart();
  assert.equal((await prepare()).code, 'DUOHONG_PENDING');
  assert.equal((await rpc('pendingModels')).data.pending[0].receiptId, first);
  state.account = 'OTHER';
  assert.deepEqual((await rpc('pendingModels')).data.pending, []);
  assert.equal((await rpc('verifyModel', {receiptId: first})).ok, false);
  const second = await attempt();
  assert.notEqual(first, second);
  state.account = 'PRIVATE_ACCOUNT';
  assert.equal((await rpc('verifyModel', {receiptId: first})).data.outcome, 'verified');
  assert.deepEqual((await rpc('pendingModels')).data.pending, []);
  const pending = local[key].find(item => item.id === second);
  assert.equal(pending.outcome, undefined);
  // Only the salted view is available on older outstanding receipts.
  delete pending.accountScope;
  assert.equal((await prepare()).code, 'DUOHONG_PENDING');
  assert.equal(state.writes, 2);
});
