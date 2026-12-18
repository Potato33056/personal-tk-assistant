import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {operateDuohongModel, recognizeDuohongModels} from '../src/duohong-model-page.js';
import {isSplitLegacyReference, lookupFactory} from '../src/duohong-sku.js';

const page = 'https://fx.obrase.com/hpiApp/web-shell/home2.html#/orderV6';
const target = {orderId: '000987654321098765437', shop: 'TikTok_FIXTURE', productId: '0017380115589408818800',
  skuId: '000-春日-01-TYJT-GD', lineIndex: 1, lineCount: 2, nativeChild: 'child-2'};
const patch = {factory: '520005', model: '苹果16PROMAX', material: '天眼阶梯', color: '古董白', design: '000-春日-01'};
const salt = crypto.randomUUID();
const viewProof = createHash('sha256').update(salt + ':' + JSON.stringify([page, ['TEST', '100'], '1', []])).digest('hex');
const getComputedStyle = () => ({visibility: 'visible'});
const markers = '[title],[alt],[aria-label],[data-original-title],[data-tooltip]';
const frameSelector = 'div.layui-layer.layui-layer-iframe.edit-trade-layer > div.layui-layer-content > iframe';
const controls = 'input,select,textarea,[contenteditable="true"]';
const dropdown = 'div.el-select-dropdown.el-popper';

function element(innerText = '', attrs = {}, selectors = {}) {
  return {
    innerText, selectors, isConnected: true, children: [], ownerDocument: {defaultView: {getComputedStyle}},
    getAttribute: key => attrs[key] ?? null, getClientRects: () => [{}], contains: () => false, matches: () => false,
    closest: () => null, querySelectorAll(selector) { return this.selectors[selector] ?? []; },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  };
}

function methodGroup(state) {
  const mode = state.method;
  const nativeClick = () => { state.methodClicks = (state.methodClicks ?? 0) + 1; };
  const labels = [1, 2].map(index => {
    const active = mode === 'both' || (mode !== 'none' && index === (mode === 'two' ? 2 : 1));
    const checked = mode === 'checked-conflict' ? !active : active;
    const value = mode === 'wrong-value' && index === 1 ? '方式2' : '方式' + index;
    const radio = Object.assign(element('', {'aria-checked': mode === 'input-conflict' ? String(!active) : null}), {
      type: 'radio', value, checked, getClientRects: () => [], click: nativeClick
    });
    const attrs = {};
    if (mode === 'aria') Object.assign(attrs, {role: 'radio', 'aria-checked': String(active)});
    if (mode === 'aria-conflict') attrs['aria-checked'] = String(!active);
    const inputs = mode === 'missing' && index === 2 ? [] : mode === 'duplicate-input' ? [radio, radio] : [radio];
    const label = element(' 方式 \n ' + index + ' ', attrs, {input: inputs});
    label.matches = selector => selector === '.is-active' && active;
    label.click = nativeClick;
    return label;
  });
  return element('', mode === 'aria' ? {role: 'radiogroup'} : {}, {':scope > label.el-radio-button': labels});
}

// The page world runs serialized function bodies. Polling advances virtual time.
// Only the fixture knows the display code the native page will generate.
function fixture(mode = '', skuId = target.skuId) {
  const state = {factory: mode === 'blank' || mode === 'factories' ? '' : patch.factory,
    model: '', material: '', color: '', image: '6', quantity: 3, code: '520005----6'};
  const document = element();
  const window = {};
  window.top = window;
  const counts = {opens: 0, saves: 0, cancels: 0, push: 0};
  const label = element('欢迎您, TEST 公司id:100');
  document.createTreeWalker = () => ({nextNode: () => true, currentNode: {nodeValue: label.innerText, parentElement: label}});
  const header = element();
  header.children = ['商品信息', '数量', '订单状态'].map(text => element(text));
  const parent = element();
  const paid = element('已付款');
  paid.closest = key => key === 'tr' ? parent : null;
  const order = element(target.shop + ' ' + target.orderId, {title: '复制订单号'});
  order.closest = key => key === 'tr' ? parent : key === 'td,th' ? order : null;
  const sibling = element('sibling', {'data-moid': 'child-1'});
  const item = element('商品 iPhone 16 Pro Max SKUID:' + skuId + '商品ID:' + target.productId);
  const codeInput = element();
  Object.defineProperty(codeInput, 'value', {get: () => state.code});
  item.selectors.a = [element('商品')];
  item.selectors['input[type="text"],input:not([type])'] = [codeInput];
  const qty = element('', {}, {'input[type="number"],[role="spinbutton"]': [Object.assign(element(), {value: '3'})]});
  const child = Object.assign(element('', {'data-moid': target.nativeChild}), {cells: [item, qty]});
  const productMarker = element('', {title: '复制商品ID'});
  productMarker.closest = name => name === 'tr' ? child : name === 'td,th' ? item : null;
  const edit = element('', {title: '修改子订单New'});
  edit.closest = name => name === 'tr' ? child : null;
  edit.matches = name => name === 'img';
  edit.click = () => installEditor();
  child.selectors[markers] = [productMarker, edit];
  parent.selectors = {[markers]: [order], button: [paid],
    ':scope > td[colspan] > div.box-body.no-padding > table > tbody > tr.dropDiv': [sibling, child]};
  const table = element('', {}, {tr: [header, parent]});
  parent.closest = header.closest = name => name === 'table' ? table : null;
  const pager = element('', {}, {':scope > ul.el-pager > li.number.active': [element('1')]});
  document.selectors['#orderV2'] = [element('', {}, {
    '.btn-group.statusTab.status-wp > label.btn.btn-default.buttons_bgc.active': [element('待审核')],
    'div.pull-right.el-pagination.is-background': [pager, pager],
    'table.table.table-condensed.table-responsive': [table]
  })];

  function installEditor() {
    counts.opens++;
    const src = 'https://fx.obrase.com/hpiApp/web-shel/dist/dialog.html#/editTrade?tid=' + target.orderId + '&v=1&moId=' + target.nativeChild;
    const frame = element('', {src});
    frame.matches = key => key === frameSelector;
    frame.contentWindow = {location: new URL(src)};
    document.selectors[frameSelector] = [frame];
    const doc = frame.contentDocument = element();
    doc.body = element();
    doc.readyState = 'complete';
    doc.defaultView = {getComputedStyle, Event, MouseEvent: Event, HTMLInputElement: class { set value(name) { this.value = name; } }};
    const method = element('方式1');
    const methods = element('', {}, {
      ':scope > label.el-radio-button[role="radio"]': [method, element('方式2')],
      ':scope > label.el-radio-button.is-active[aria-checked="true"]': [method]
    });
    const summary = element('属性:iPhone 16 Pro Max 编码:' + state.code +
      ' 商品ID:' + target.productId + ' skuID:' + skuId + ' 一级编码:TEST');
    const product = element('', {'data-moid': target.nativeChild});
    const siblingInput = Object.assign(element(), {value: '原值'});
    const other = element('', {'data-moid': 'child-1'}, {[controls]: [siblingInput]});
    const names = {factory: '请选择工厂', model: '型号', material: '材质', color: '颜色', image: '图片名称', quantity: '数量'};
    const inputs = {};
    for (const [key, placeholder] of Object.entries(names)) {
      const input = inputs[key] = Object.assign(element(), {ownerDocument: doc, placeholder,
        type: key === 'quantity' ? 'number' : 'text', value: String(state[key]),
        readOnly: key !== 'image' || mode === 'readonly' || mode.startsWith('gallery'), focus() {}, blur() {}, dispatchEvent() {}});
      if (key === 'image' || key === 'quantity') continue;
      const selector = element();
      selector.contains = node => node === input;
      input.closest = name => name.startsWith('div.el-select') ? selector : null;
      input.click = () => {
        const options = [patch[key]];
        if (key === 'color' && mode.startsWith('color-')) {
          options[0] += mode === 'color-other' ? '[1]' : '[0]';
          if (mode === 'color-both') options.push(patch.color);
          if (mode === 'color-duplicate') options.push(options[0]);
        }
        if (key === 'material' && ['color-native', 'finishes'].includes(mode)) {
          if (mode === 'finishes') options.length = 0;
          options.push(...['局部光油', '纯色', '光油'].map(finish => patch.material + '[' + finish + ']'));
        }
        if (key === 'material' && mode === 'duplicate') options.push(patch.material);
        if (key === 'factory' && mode === 'factories') options.push('000009');
        if (key === 'factory' && mode === 'echo') options[0] = state.factory;
        const original = input.value;
        const close = text => {
          input.placeholder = placeholder;
          input.value = text;
          input.readOnly = true;
          for (const popup of doc.selectors[dropdown]) popup.isConnected = false;
          doc.selectors[dropdown] = [];
        };
        input.blur = () => close(original);
        input.readOnly = key !== 'model';
        if (key === 'model' && original) {
          input.placeholder = mode === 'wrong-placeholder' ? '未知控件' : original;
          input.value = '';
          if (mode.startsWith('redisplay')) input.dispatchEvent = () => {
            input.value = mode === 'redisplay-wrong' ? '09' : original;
          };
        }
        doc.selectors[dropdown] = [element('', {}, {'.el-select-dropdown__item': options.map(text => {
          const option = element(text);
          option.children = [element(text)];
          if (key === 'model' && mode.startsWith('redisplay')) {
            const wrapper = element(text+' '+text);
            const first = {nodeType:3,textContent:text}, copy = Object.assign(element(text),{tagName:'SPAN'});
            const icon = Object.assign(element(),{tagName:'IMG'});
            wrapper.childNodes = [first,icon,copy,icon];
            wrapper.children = [icon,copy,icon];
            option.innerText = wrapper.innerText;
            option.children = [wrapper];
          }
          if (key === 'model' && mode === 'duplicate-text') {
            option.innerText = text + text;
            option.children = [element(option.innerText)];
          }
          option.disabled = (key === 'model' && mode === 'disabled-model') || (key === 'color' && mode === 'disabled');
          option.dispatchEvent = () => {
            if (key === 'factory' && mode === 'split-reset') inputs.model.value = '';
            if (key === 'factory' && mode === 'split-model') inputs.model.value = '苹果13';
            if (key === 'factory' && mode === 'split-image') inputs.image.value = 'changed';
            if (mode === 'sibling') siblingInput.value = '改变';
            if (mode === 'quantity') inputs.quantity.value = '4';
            close(key === 'color' && mode === 'color-trimmed' ? patch.color : text);
          };
          return option;
        })})];
      };
    }
    const row = element('', {}, {input: Object.values(inputs),
      'input[type="number"],input[role="spinbutton"],.el-input-number input': [inputs.quantity]});
    product.selectors = {'.goodsItem': [summary], 'div.flex.items-center.px-4.mt-1': [row], [controls]: Object.values(inputs)};
    const button = (text, click) => Object.assign(element(text), {matches: value => value === 'button', click});
    if (mode.startsWith('gallery')) {
      row.selectors.button = [button('图库', () => {
        const galleryUrl = 'https://fx.obrase.com/hpiApp/web-shel/dist/dialog.html#/imagesSelect';
        const popup = element('', {src: galleryUrl});
        doc.location = {href: src};
        popup.ownerDocument = doc;
        popup.contentWindow = {location: new URL(galleryUrl)};
        const gallery = popup.contentDocument = Object.assign(element(), {body: element(), defaultView: doc.defaultView});
        const name = Object.assign(element(), {type: 'text', placeholder: '图片名称', ownerDocument: gallery,
          focus() {}, blur() {}, dispatchEvent() {}});
        gallery.selectors.input = [name];
        const close = () => { popup.isConnected = false; };
        const choose = button('选择', () => { inputs.image.value = name.value; close(); });
        gallery.selectors.button = [button('取消', close), button('查询', () => {
          const header = Object.assign(element('图片名称'), {colSpan: 1, cellIndex: 0});
          const results = element('', {}, {th: [header]});
          const result = Object.assign(element('', {}, {button: [choose]}), {
            cells: [Object.assign(element(patch.design), {colSpan: 1})],
            closest: selector => selector === 'table' ? results : null
          });
          results.selectors['tbody > tr'] = mode === 'gallery-duplicate' ? [result, result] : [result];
          gallery.selectors.table = [results];
        })];
        doc.selectors.iframe = [popup];
      })];
    }
    const save = button('确定', () => {
      counts.saves++;
      frame.isConnected = false;
      for (const key of ['factory', 'model', 'material', 'color', 'image']) state[key] = inputs[key].value;
      if (mode !== 'stale') state.code = 'opaque-ERP-result-' + counts.saves;
      if (mode === 'lost') state.color = '未更新';
      if (mode === 'color-native' || mode === 'color-reopened') {
        state.code = [state.factory, state.material, state.model, state.color, state.image].join('-');
        if (mode === 'color-reopened') state.color = patch.color;
      }
    });
    const cancel = button('取消', () => { counts.cancels++; frame.isConnected = false; });
    const buttons = [save, cancel, button('修改并推送', () => { counts.push++; })];
    if (mode === 'buttons') buttons.push(save);
    const groupSelectors = state.method ? {'.el-radio-group': state.method === 'duplicate-group'
      ? [methodGroup(state), methodGroup(state)] : [methodGroup(state)]} : {'div.el-radio-group[role="radiogroup"]': [methods]};
    doc.selectors = {...groupSelectors,
      'div.middle .overflow-auto > div[data-moid]': [other, product], 'div.bottom.flex': [element('', {}, {button: buttons})]};
  }

  let time = 0;
  const isolated = vm.runInNewContext('(' + operateDuohongModel.toString() + ')', {
    document, window, location: new URL(page), NodeFilter: {SHOW_TEXT: 4}, crypto, TextEncoder, URL, URLSearchParams, MessageChannel,
    Date: {now: () => time}, setTimeout(callback, ms) { time += ms; queueMicrotask(callback); }
  });
  const run = async (action, options = {}) => structuredClone(await isolated({
    action, salt, viewProof, status: '待审核', target: {...target, skuId}, ...options
  }));
  const save = async (fields = patch) => {
    const initial = await run('inspect');
    assert.equal(initial.ok, true, initial.reason);
    return run('saveLine', {before: initial.before, patch: fields});
  };
  return {run, save, counts, state};
}

test('numbered White variants do not obscure the purchase model or weaken conflicts and version guards', () => {
  for (const requireCompleteAlternatives of [false, true]) {
    for (const [attributes, model] of [
      ['White-2, iPhone 15.', '苹果15'],
      ['White-2, iPhone 14 Pro.', '苹果14PRO'],
      ['white-1, iPhone 16.', '苹果16']
    ]) {
      assert.deepEqual(recognizeDuohongModels(attributes, {requireCompleteAlternatives}), [model]);
    }
    for (const attributes of ['White-2', 'White-2, iPhone 15, iPhone 14 Pro', 'White-2, iPhone 15., Pro',
      'White-2G, iPhone 15.', 'A55-2, iPhone 15.', '型号: White-2, iPhone 15.', 'White-1, iPhone 16., 5G']) {
      assert.deepEqual(recognizeDuohongModels(attributes, {requireCompleteAlternatives}), [], attributes);
    }
  }
  assert.deepEqual(recognizeDuohongModels('White-2, iPhone 15., Global', {requireCompleteAlternatives: true}), []);
  assert.deepEqual(recognizeDuohongModels('white-1, iPhone 16e/17e', {requireCompleteAlternatives: true}), ['苹果16E', '苹果17E']);
});

test('visible native method labels can use real checked radios without ARIA, and never trigger a method switch', async () => {
  for (const mode of ['native', 'aria']) {
    const {save, counts, state} = fixture();
    state.method = mode;
    const reply = await save();
    assert.equal(reply.outcome, 'verified', reply.detail);
    assert.equal(counts.saves, 1);
    assert.equal(state.methodClicks, undefined);
  }
});

test('method two is distinguished from conflicting, incomplete or ambiguous radio evidence before saving', async () => {
  for (const mode of ['two', 'checked-conflict', 'input-conflict', 'wrong-value', 'aria-conflict', 'missing',
    'duplicate-input', 'duplicate-group', 'both', 'none']) {
    const {run, counts, state} = fixture();
    const {before} = await run('inspect');
    state.method = mode;
    const reply = await run('saveLine', {before, patch});
    assert.equal(reply.outcome, 'unsent', mode);
    assert.equal(reply.reason, mode === 'two' ? 'editor-method-two' : 'editor-method', mode);
    assert.match(reply.detail, mode === 'two' ? /正在用「方式 2」/ : /读不到多鸿的录单方式.*刷新订单/, mode);
    assert.equal(counts.saves, 0);
    assert.equal(counts.cancels, 2);
    assert.equal(state.methodClicks, undefined);
  }
});

test('a full isolated line save uses the observed native code and repeats as a read-only check', async () => {
  const {save, counts, state} = fixture();
  const first = await save();
  assert.equal(first.outcome, 'verified', JSON.stringify(first));
  assert.equal(first.observed.code, 'opaque-ERP-result-1');
  assert.equal(first.observed.image, patch.design);
  assert.equal(first.observed.quantity, 3);
  assert.equal(state.material, patch.material);
  assert.deepEqual(counts, {opens: 3, saves: 1, cancels: 2, push: 0});
  const repeated = await save();
  assert.equal(repeated.outcome, 'verified', repeated.detail);
  assert.equal(counts.saves, 1);
});

function splitFixture(mode, suffix='07', skuId='00012345678901234567') {
  const test=fixture(mode,skuId);
  const prefix='0010000000000000101';
  Object.assign(test.state,{code:prefix+'-'+suffix,factory:prefix,model:suffix,image:''});
  return {...test,line:{skuId,code:test.state.code}};
}

test('V6 split references are matched by exact purchase model without treating the suffix as an existing model',async()=>{
  for(const [mode,tail] of [['split-reset','07'],['redisplay','07'],['','3'],['','93']]){
    const {run,save,counts,state,line}=splitFixture(mode,tail);
    const raw=structuredClone(state);
    const preview=await run('lookup',{models:[patch.model]});
    assert.equal(preview.ok,true,preview.reason);
    assert.equal(isSplitLegacyReference(line,preview.before),true);
    assert.equal(preview.before.factory,raw.factory);
    assert.equal(preview.before.model,tail);
    assert.equal(lookupFactory(line,preview),patch.factory);
    assert.equal(preview.model,patch.model);
    assert.deepEqual(state,raw);
    assert.deepEqual([counts.cancels,counts.saves,counts.push],[1,0,0]);
    const saved=await save({factory:patch.factory,model:patch.model});
    assert.equal(saved.outcome,'verified',saved.detail);
    assert.deepEqual([state.factory,state.model,state.material,state.color,state.image,state.quantity],
      [patch.factory,patch.model,'','','',3]);
    assert.equal(counts.saves,1);
    assert.equal(counts.push,0);
  }
});

test('split references never accept ambiguous, stale or redirected options or unrelated changes',async()=>{
  for(const mode of ['factories','echo','split-model','split-image','sibling','quantity',
    'redisplay-wrong','duplicate-text','disabled-model']){
    const {run,save,counts,state}=splitFixture(mode);
    const raw=structuredClone(state);
    const preview=await run('lookup',{models:[patch.model]});
    assert.equal(preview.ok,false,mode);
    const saved=await save({factory:patch.factory,model:patch.model});
    assert.equal(saved.outcome,'unsent',mode);
    assert.deepEqual(state,raw);
    assert.equal(counts.saves+counts.push,0);
  }
});

test('a displayed factory name is never a split reference, even if the number matches the prefix',async()=>{
  const {run,state,counts}=splitFixture('');
  state.factory+=' / 已选工厂';
  const preview=await run('lookup',{models:[patch.model]});
  assert.equal(preview.ok,false);
  assert.equal(preview.reason,'legacy-conflict');
  assert.equal(counts.saves+counts.push,0);
});

test('only untouched numeric SKU reference fragments can be replaced',async()=>{
  for(const updates of [{model:'7'},{model:'苹果13'},{image:'6'},{material:'天眼阶梯'},{color:'白色'},
    {code:'0010000000000000101-007',model:'007'},{factory:'520007'},{skuId:target.skuId}]){
    const {run,save,counts,state,line}=splitFixture('','07',updates.skuId);
    const {skuId,...changed}=updates;
    Object.assign(state,changed);
    line.code=state.code;
    const before=(await run('inspect')).before;
    assert.equal(isSplitLegacyReference(line,before),false);
    assert.equal(lookupFactory(line,{ok:true,before,matchedFactory:patch.factory,model:patch.model}),'');
    assert.equal((await save({factory:patch.factory,model:patch.model})).outcome,'unsent');
    assert.equal(counts.saves+counts.push,0);
  }
  const {run,save,counts,state,line}=splitFixture('');
  const {before}=await run('inspect');
  for(const matchedFactory of [undefined,'',state.factory,'unknown']){
    assert.equal(lookupFactory(line,{ok:true,before,matchedFactory,model:patch.model}),'');
  }
  for(const partial of [{model:patch.model},{factory:patch.factory},{factory:'520006',model:patch.model},patch]){
    assert.equal((await save(partial)).outcome,'unsent');
  }
  assert.equal(counts.saves+counts.push,0);
});

test('a blank factory can be resolved only from the single enabled option, and omitted fields survive', async () => {
  const {run, save, state, counts} = fixture('blank', '00012345678901234567');
  const lookup = await run('lookup', {models: [patch.model]});
  assert.equal(lookup.ok, true, lookup.reason);
  assert.equal(lookup.before.factory, '520005');
  assert.equal(state.factory, '');
  assert.equal(counts.saves, 0);
  const result = await save({factory: patch.factory, model: patch.model});
  assert.equal(result.outcome, 'verified', JSON.stringify(result));
  assert.deepEqual([state.factory, state.model, state.image, state.material, state.color, state.quantity],
    [patch.factory, patch.model, '6', '', '', 3]);
  const completed = await save({material: patch.material, color: patch.color, design: patch.design});
  assert.equal(completed.outcome, 'verified', completed.detail);
  assert.equal(state.image, patch.design);
  assert.equal(state.model, patch.model);
  assert.equal(counts.saves, 2);
});

test('only colour admits the unique [0] label and preserves the selected native spelling through readback', async () => {
  const {save, run, counts} = fixture('color-native');
  const first = await save();
  assert.equal(first.outcome, 'verified', first.detail);
  assert.equal(first.observed.color, '古董白[0]');
  assert.equal(first.observed.material, '天眼阶梯');
  assert.equal(first.observed.code, '520005-天眼阶梯-苹果16PROMAX-古董白[0]-000-春日-01');
  assert.equal((await run('inspect')).before.color, '古董白[0]');
  const repeated = await save();
  assert.equal(repeated.outcome, 'verified', repeated.detail);
  assert.equal(repeated.observed.color, '古董白[0]');
  assert.equal(counts.saves, 1);
});

test('ambiguous colours, other suffixes and material finishes fail before confirmation', async () => {
  for (const mode of ['color-both', 'color-duplicate', 'color-other', 'finishes', 'color-trimmed']) {
    const {save, counts} = fixture(mode);
    const reply = await save();
    assert.equal(reply.outcome, 'unsent', mode);
    assert.equal(counts.saves, 0);
  }
  const {save, counts} = fixture('color-reopened');
  const changed = await save();
  assert.equal(changed.outcome, 'unknown');
  assert.equal(changed.reason, 'readback-fields');
  assert.equal(counts.saves, 1);
});

test('model search accepts only its bound input temporarily using the original model as placeholder', async () => {
  for (const mode of ['', 'wrong-placeholder']) {
    const {run, counts, state} = fixture(mode);
    state.model = patch.model;
    const result = await run('lookup', {models: [patch.model]});
    assert.equal(result.ok, mode === '', result.reason);
    if (result.ok) assert.equal(result.before.model, patch.model);
    else assert.equal(result.reason, 'catalogue-fields');
    assert.equal(counts.cancels, 1);
    assert.equal(counts.saves, 0);
  }
});

test('changed or ambiguous native controls and invalid patches stop before confirmation', async () => {
  for (const mode of ['factories', 'duplicate', 'disabled', 'readonly', 'sibling', 'quantity', 'buttons']) {
    const {save, counts} = fixture(mode);
    const result = await save();
    assert.equal(result.outcome, 'unsent', mode + JSON.stringify(result));
    assert.ok(result.detail);
    assert.deepEqual(counts, {opens: 2, saves: 0, cancels: 2, push: 0});
  }
  const {save, counts} = fixture();
  for (const proposal of [{...patch, quantity: '4'}, {...patch, push: true}, {...patch, factory: '999999'}]) {
    assert.equal((await save(proposal)).outcome, 'unsent');
  }
  assert.equal(counts.saves, 0);
});

test('unchanged fields still need catalogue evidence and a stale approval cannot save another child', async () => {
  const {save, run, counts, state} = fixture('disabled');
  Object.assign(state, {model: patch.model, color: patch.color, material: patch.material, image: patch.design});
  assert.equal((await save()).reason, 'catalogue-option');
  const {before} = await run('inspect');
  const stale = await run('saveLine', {before: {...before, childKey: 'child-1'}, patch});
  assert.equal(stale.outcome, 'unsent');
  state.material = '已有其他材质';
  const changed = await run('saveLine', {before, patch});
  assert.equal(changed.reason, 'editor-changed');
  assert.equal(counts.saves, 0);
});

test('a stale list or different native outcome stays unknown after exactly one confirmation', async () => {
  for (const mode of ['stale', 'lost']) {
    const {save, counts} = fixture(mode);
    const result = await save();
    assert.equal(result.outcome, 'unknown', mode + JSON.stringify(result));
    assert.equal(result.observed, undefined);
    assert.equal(counts.saves, 1);
    assert.equal(counts.push, 0);
  }
});

test('a read-only image can only use one exact selectable result from the child gallery', async () => {
  for (const mode of ['gallery', 'gallery-duplicate']) {
    const {save, state, counts} = fixture(mode);
    const reply = await save();
    const unique = mode === 'gallery';
    assert.equal(reply.outcome, unique ? 'verified' : 'unsent', reply.detail);
    assert.equal(state.image, unique ? patch.design : '6');
    assert.equal(counts.saves, unique ? 1 : 0);
    assert.equal(counts.push, 0);
  }
});
