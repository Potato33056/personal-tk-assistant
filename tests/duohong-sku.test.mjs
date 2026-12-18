import test from 'node:test';
import assert from 'node:assert/strict';
import {completionIssues, isLegacyReference, matchSkuLine, parseSkuId, skuPairs} from '../src/duohong-sku.js';

function line(overrides = {}) {
  return {skuId: '631003MX000175-TYJT-GD', attributes: 'A, iPhone 16 Pro Max', code: '830001----6',
    quantity: 2, ...overrides};
}

test('all 393 verified material/colour pairs round trip, with no cross-product expansion', () => {
  assert.ok(Object.isFrozen(skuPairs));
  assert.equal(skuPairs.length, 393);
  assert.equal(skuPairs.filter(pair => pair.restriction).length, 133);
  assert.equal(skuPairs.filter(pair => pair.fourOnly).length, 8);
  const suffixes = new Set();
  const materials = new Set();
  const colors = new Set();
  for (const pair of skuPairs) {
    assert.ok(Object.isFrozen(pair));
    const {material, color, matCode, colorCode} = pair;
    assert.match(matCode, /^[A-Z0-9]+$/);
    assert.match(colorCode, /^[A-Z0-9]+$/);
    materials.add(matCode);
    colors.add(colorCode);
    const suffix = matCode + '-' + colorCode;
    suffixes.add(suffix);
    const design = '000-A--B-07';
    assert.deepEqual(parseSkuId(design + '-' + suffix), {kind:'new', design, matCode, colorCode, material, color, issue:''});
  }
  assert.equal(suffixes.size, 393);
  assert.equal(materials.size, 108);
  assert.equal(colors.size, 67);
  for (const material of materials) {
    for (const color of colors) {
      const suffix = material + '-' + color;
      if (!suffixes.has(suffix)) assert.equal(parseSkuId('009-' + suffix).kind, 'invalid');
    }
  }
});

test('only the original string ID classifies a link and a numeric design is retained', () => {
  assert.equal(parseSkuId('00000000001729463512850012034').kind, 'old');
  assert.equal(parseSkuId('000001-TYJT-JH').design, '000001');
  assert.equal(parseSkuId('图-片--A-0-TYJT-GD').design, '图-片--A-0');
  for (const id of [null, undefined, 123, '', ' ', 'A', '12.0', '1e12', '-TYJT-GD',
    'A-TYJT', 'A-TYJT-', 'A--GD', 'A-TYJT-gd', 'A-TYJT-XX', 'A-XX-GD', 'A-TYJT-BS']) {
    const parsed = parseSkuId(id);
    assert.equal(parsed.kind, 'invalid');
    assert.ok(parsed.issue);
  }
  const invalid = matchSkuLine(line({skuId:'', title:'A-TYJT-JH', sku:'1', productId:'00000',
    code:'830001-天眼阶梯-苹果16PROMAX-古董白-图-A'}));
  assert.equal(invalid.kind, 'invalid');
  assert.ok(invalid.issues.length);
});

test('purchase examples preserve the model suffix, design and each child quantity', () => {
  for (const [skuId, attributes, model, material, color] of [
    ['631003MX000175-TYJT-GD', 'A, iPhone 16 Pro Max', '苹果16PROMAX', '天眼阶梯', '古董白'],
    ['631003MX000186-EHYGMFLK-BS', 'A, iPhone 16 Pro Máx.', '苹果16PROMAX', '二合一光面菲林壳', '白色'],
    ['631003MX000338-TYJT-JH', 'iPhone 14 Pro Max', '苹果14PROMAX', '天眼阶梯', '酒红'],
    ['005-A-TYJT-GD', 'A, Samsung GALAXY S26 ULTRA', '三星GALAXYS26ULTRA', '天眼阶梯', '古董白'],
    ['005-A-TYJT-GD', 'A, iPhone 15', '苹果15', '天眼阶梯', '古董白']
  ]) {
    const source = Object.freeze(line({skuId, attributes}));
    const result = matchSkuLine(source, {availableModels:[model], edits:{quantity:'8'}});
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.values, {factory:'830001', model, material, color,
      design:skuId.split('-').slice(0, -2).join('-'), quantity:'2'});
    assert.equal(matchSkuLine({...source, quantity:5}).values.quantity, '5');
  }
});

test('slash alternatives follow purchase order and require a unique enabled exact match', () => {
  const source = line({attributes:'Rosa, iPhone 17 Pro Máx.／iPhone 18 Pro Máx'});
  const a = '苹果17PROMAX', b = '苹果18PROMAX';
  const match = availableModels => matchSkuLine(source, {availableModels});
  assert.deepEqual(match([b, a]).candidates, [a, b]);
  assert.equal(match([b, a]).values.model, a);
  assert.equal(match([a, a, b]).values.model, b);
  assert.equal(match([b]).values.model, b);
  assert.deepEqual(match([b]).issues, []);
  for (const options of [[], [a, a], ['苹果17PRO'], ['苹果17PROMAXX'], [null], null]) {
    assert.equal(match(options).values.model, '');
    assert.ok(match(options).issues.length);
  }
  const inherited = matchSkuLine(line({attributes:'Samsung Galaxy A15 4G/5G'}), {availableModels:['三星GALAXYA15#5G']});
  assert.deepEqual(inherited.candidates, ['三星GALAXYA15#4G','三星GALAXYA15#5G']);
  assert.equal(inherited.values.model, '三星GALAXYA15#5G');
  const restricted = line({skuId:'图-A-SJFSK-TM', attributes:'iPhone 17 Pro Max/16 Pro Max'});
  assert.equal(matchSkuLine(restricted, {availableModels:[a,'苹果16PROMAX']}).values.model, '苹果16PROMAX');
});

test('ambiguous purchases have no automatic model and can be corrected manually using the current catalogue', () => {
  for (const attributes of ['Samsung Galaxy A 系列', 'A55', 'iPhone 15, iPhone 16', 'iPhone 15, 5G',
    'iPhone 15/unknown', 'iPhone 15, Pro', '', undefined]) {
    const source = line({attributes, title:'iPhone 15'});
    const result = matchSkuLine(source);
    assert.deepEqual(result.candidates, []);
    assert.ok(result.issues.length);
    assert.equal(result.values.model, '');
  }
  const source = line({attributes:'Samsung Galaxy A 系列', skuId:'0000001234'});
  const edits = {model:'三星GALAXYA55'};
  assert.deepEqual(matchSkuLine(source, {edits, availableModels:[edits.model]}).issues, []);
  assert.ok(matchSkuLine(source, {edits, availableModels:['三星GALAXYA56']}).issues.length);
});

test('old links retain existing fields but never infer an image or pair from other evidence', () => {
  const source = line({skuId:'000000000000000123', title:'A-TYJT-GD', image:'a.png', attributes:'A, iPhone 16'});
  for (const code of ['830001----6','830001----无图','830001----','830001----　无图 ','830001---- 6 ']) {
    const result = matchSkuLine({...source, code});
    assert.equal(result.kind, 'old');
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.values, {factory:'830001', model:'苹果16', material:'', color:'', design:'', quantity:'2'});
    assert.equal(completionIssues(result.values).length, 3);
  }
  const result = matchSkuLine({...source, code:'830001-仿原水晶壳-苹果16-橙色-图-片-07'});
  assert.equal(result.values.design, '图-片-07');
  assert.equal(result.values.material, '仿原水晶壳');
  assert.equal(result.values.color, '橙色');
  assert.deepEqual(completionIssues(result.values), []);
  assert.deepEqual(completionIssues({...result.values, design:'无图'}), []);
  assert.ok(completionIssues({...result.values, design:'  '}).length);
  assert.ok(completionIssues({...result.values, color:'酒红'}).length);
});

test('legacy numeric references preserve the source and require a separate factory lookup', () => {
  const skuId = '0000000000000000007';
  const reference = '0000000000000000042';
  for (const [code, attributes, model] of [
    [reference, 'White-2, iPhone 15.', '苹果15'],
    [reference + '-93', 'White-2, iPhone 14 Pro.', '苹果14PRO'],
    [reference + '-0', 'iPhone 15.', '苹果15'],
    [reference + '-09', 'iPhone 14 Pro.', '苹果14PRO']
  ]) {
    const source = Object.freeze(line({skuId, code, attributes}));
    assert.equal(isLegacyReference(source), true);
    const draft = matchSkuLine(source);
    assert.equal(draft.kind, 'old');
    assert.deepEqual(draft.issues, ['请确认工厂']);
    assert.deepEqual(draft.values, {factory:'', model, material:'', color:'', design:'', quantity:'2'});
    assert.deepEqual(matchSkuLine(source, {edits:{factory:'830001'}}).issues, ['请确认工厂']);
    const checked = matchSkuLine(source, {factory:'830001', availableModels:[model]});
    assert.deepEqual(checked.issues, []);
    assert.deepEqual(checked.values, {...draft.values, factory:'830001'});
    assert.equal(source.code, code);
  }
});

test('only complete numeric old SKUs can carry the observed 19-digit reference format', () => {
  const code = '1234567890123456789';
  const old = line({skuId:'00007', code});
  for (const invalid of [code.slice(1), code + '0', code + '-', code + '-123', code + '-9A',
    code + '--9', code + '-9-3', code + '－93', code + ' ', ' ' + code, code + '\n', 123, [code]]) {
    const source = {...old, code:invalid};
    assert.equal(isLegacyReference(source), false);
    assert.ok(matchSkuLine(source, {factory:'830001'}).issues.includes('原生产编码无法核对'));
  }
  for (const source of [line({code}), {...old, skuIssue:'conflict'}, ...['', 'A12', '12-3', '１２３', 123, [123]]
    .map(skuId => ({...old, skuId}))]) {
    assert.equal(isLegacyReference(source), false);
    assert.ok(matchSkuLine(source, {factory:'830001'}).issues.includes('原生产编码无法核对'));
  }
  assert.equal(isLegacyReference(null), false);
  assert.equal(isLegacyReference({...old, code:'830001----6'}), false);
});

test('legacy references cannot override existing production fields or clear a conflict', () => {
  const values = Object.freeze({factory:'830001', model:'苹果16PROMAX', material:'天眼阶梯', color:'古董白', design:'图-07'});
  const source = line({skuId:'123', code:'1234567890123456789-93', values, confirmed:'full'});
  const checked = matchSkuLine(source, {factory:values.factory, availableModels:[values.model]});
  assert.deepEqual(checked.issues, []);
  assert.deepEqual(checked.values, {...values, quantity:'2'});
  const conflict = matchSkuLine(source, {factory:'830002', availableModels:['苹果14PRO']});
  assert.deepEqual(conflict.values, checked.values);
  assert.ok(conflict.issues.includes('工厂与当前选项不符'));
  assert.ok(conflict.issues.includes('当前工厂未确认唯一在售型号'));
  assert.ok(matchSkuLine({...source, values:{}}, {factory:'830001'}).issues.includes('已保存资料缺少原值，请重新核对'));
});

test('existing values win over suggestions, edits can explicitly clear every production field', () => {
  const source = line({code:'830001-天眼阶梯-苹果16PROMAX-古董白-631003MX000175'});
  assert.deepEqual(matchSkuLine(source, {factory:'830001'}).issues, []);
  const saved = Object.freeze({factory:'830002', model:'苹果15', material:'仿原水晶壳', color:'橙色', design:'原-图'});
  const result = matchSkuLine(line({code:'', values:saved}), {factory:'830001'});
  assert.deepEqual(result.values, {...saved, quantity:'2'});
  assert.equal(result.issues.length, 5);
  for (const field of Object.keys(saved)) {
    const edited = matchSkuLine(source, {edits:{[field]:''}});
    assert.equal(edited.values[field], '');
    assert.ok(edited.issues.length);
  }
  assert.ok(matchSkuLine(line({code:'不完整'})).issues.length);
  assert.ok(matchSkuLine(line({code:'', values:{}})).issues.length);
  assert.equal(matchSkuLine(line({code:''}), {factory:'003700'}).values.factory, '003700');
  assert.ok(matchSkuLine(line({values:{factory:'830002'}})).issues.length);
  for (const quantity of [undefined, 0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = matchSkuLine(line({quantity}), {edits:{quantity:'1'}});
    assert.equal(invalid.values.quantity, '');
    assert.ok(invalid.issues.length);
  }
});

test('an unknown or incompatible suffix stays invalid even after a legal manual correction', () => {
  for (const skuId of ['631003MX000229-TYJT-XX', '631003MX000229-TYJT-BS']) {
    const source = line({skuId});
    const raw = matchSkuLine(source);
    assert.equal(raw.values.material, '天眼阶梯');
    assert.equal(raw.values.design, '631003MX000229');
    assert.ok(raw.issues.length);
    assert.ok(matchSkuLine(source, {edits:{color:'白色'}}).issues.length);
    const corrected = matchSkuLine(source, {edits:{color:'酒红'}});
    assert.equal(corrected.kind, 'invalid');
    assert.ok(corrected.parsed.issue);
    assert.deepEqual(corrected.issues, []);
  }
  assert.equal(parseSkuId('图-XXX-GD').color, '古董白');
  const partial = line({skuId:'图-TYJT-XX', values:{color:'古董白'}});
  assert.ok(matchSkuLine(partial, {edits:{design:'只改图片名称'}}).issues.length);
  assert.deepEqual(matchSkuLine(partial, {edits:{color:'古董白'}}).issues, []);
});

test('empty overrides stay empty, non-string fields and incomplete readback cannot be auto-filled as verified', () => {
  for (const field of ['factory', 'model', 'material', 'color', 'design']) {
    for (const blank of [null, undefined, 0, false, {}, [], '　 ']) {
      const result = matchSkuLine(line(), {edits:{[field]:blank}});
      assert.equal(result.values[field].trim(), '');
      assert.ok(result.issues.length, field);
    }
  }
  assert.deepEqual(matchSkuLine(line(), {edits:null}).issues, []);
  assert.ok(matchSkuLine(line({values:{design:123}})).issues.length);
  assert.ok(matchSkuLine(line({confirmed:'full'})).issues.length);
  assert.ok(matchSkuLine(line({skuId:'123', confirmed:'basic'})).issues.length);
  assert.deepEqual(matchSkuLine(line({skuId:'123', confirmed:'basic', values:{model:'苹果16PROMAX'}})).issues, []);
  assert.ok(completionIssues().length);
  const complete = {material:'天眼阶梯', color:'古董白', design:'无图', model:'苹果16PROMAX'};
  assert.ok(completionIssues(complete, {availableModels:[]}).length);
  assert.deepEqual(completionIssues(complete, {availableModels:[complete.model]}), []);
});

test('explicit sale restrictions apply to corrections and cannot be overridden by an enabled option', () => {
  for (const [suffix, stopped, allowed] of [
    ['SJFSK-TM', '苹果17PROMAX', '苹果17PRO'],
    ['SJFSK-TM', 'iPhone 17 Pro Máx.', '苹果17PRO'],
    ['SJFSK-TM', 'iPhone 18 Pro Max', '苹果16PROMAX'],
    ['TYJT-GD', '苹果XS', '苹果11'],
    ['TYJT-HS', '三星GALAXYA36', '三星GALAXYA35'],
    ['EHYGMFLK-BS', '三星GALAXYA17#5G', '三星GALAXYA17#4G'],
    ['EHYGMFLK-BS', 'Samsung Galaxy A17 5G', 'Samsung Galaxy A17 4G'],
    ['DKFYTTPU-HU', '三星GALAXYA55', '苹果16PRO'],
    ['GDCXK-LS', '苹果16PRO', '三星GALAXYS26ULTRA'],
    ['MSTSY-GD', 'POCO X5 PRO', 'POCO X6 PRO'],
    ['ZBTPU-GD', 'HONOR X9 4G', 'HONOR X9 5G'],
    ['ZBTPU-GD', 'MOTOROLA G84', 'MOTOROLA G85'],
    ['ZBTMK-TM', 'TECNO CAMON 17P', 'TECNO CAMON 17'],
    ['MSTSY-BG', '苹果16PROMAX', '苹果17PROMAX'],
    ['GFZWCXK-BG', '苹果16PRO', '苹果15PRO'],
    ['GFZWCXK-BG', '苹果18PRO', '苹果15PRO'],
    ['TPULTZD-CS', '苹果18PRO', 'iPhone 18 Duo'],
    ['TPULTZD-TM', '苹果18DUO', '苹果18PRO'],
    ['FYTPK-JH', '苹果14PLUS', '苹果14PRO'],
    ['EHYZSK-LV', '三星GALAXYS25FE', '苹果14PRO'],
    ['SZYKLPBT-HS', 'IPAD Air6代2024款13英寸', 'IPAD Air6代2024款11英寸']
  ]) {
    const values = parseSkuId('图-' + suffix);
    assert.equal(values.kind, 'new');
    assert.ok(completionIssues({...values, model:stopped}, {availableModels:[stopped]}).length, suffix + ' ' + stopped);
    assert.deepEqual(completionIssues({...values, model:allowed}, {availableModels:[allowed]}), [], suffix + ' ' + allowed);
  }
  const stopped = matchSkuLine(line({attributes:'iPhone 17 Pro Max', skuId:'图-SJFSK-TM'}),
    {edits:{model:'苹果17PROMAX', material:'四角防摔壳', color:'透明'}, availableModels:['苹果17PROMAX']});
  assert.match(stopped.issues.join(), /停售/);
});

test('a sheet count without named exclusions needs exact availability for this material and colour', () => {
  const groups = skuPairs.filter(pair => pair.restriction.includes('详见该材质页'));
  assert.equal(groups.length, 5);
  for (const pair of groups) {
    const values = {...pair, design:'无图', model:'苹果16PRO'};
    const pairModels = {material:pair.material, color:pair.color, models:[values.model]};
    assert.ok(completionIssues({...values, model:''}, {pairModels}).length);
    assert.ok(completionIssues(values).length);
    assert.ok(completionIssues(values, {availableModels:['苹果16']}).length);
    assert.ok(completionIssues(values, {availableModels:[values.model]}).length);
    assert.ok(completionIssues(values, {pairModels:{...pairModels, color:'透明'}}).length);
    assert.ok(completionIssues(values, {pairModels:{...pairModels, models:['苹果16']}}).length);
    assert.deepEqual(completionIssues(values, {pairModels}), []);
    const source = line({skuId:'图-' + pair.matCode + '-' + pair.colorCode, attributes:'iPhone 16 Pro'});
    assert.ok(matchSkuLine(source, {availableModels:[values.model]}).issues.length);
    assert.deepEqual(matchSkuLine(source, {availableModels:[values.model], pairModels}).issues, []);
  }
});
