import test from 'node:test';
import assert from 'node:assert/strict';
import {planPenaltyDetails, parsePenaltyDetail} from '../src/operations-penalty-details.js';

const scope = 'account-A:shop-1:US';
const record = '9007199254740993123', product = '9007199254740993124';
const target = (record_id = record, product_id = product) => ({record_id, product_id});
const plan = (records, options = {}) => planPenaltyDetails({records, ...options}, {scope});
const detail = (record_id, ...rows) => JSON.stringify({code: 0, data: {detail: {
  record_id, dynamic_expression: {product_modules: rows.map(product_expressions => ({product_expressions}))}
}}});

test('73: without an explicit applicable list there is no detail plan', () => {
  for (const missing of [null, {}, {enabled: false, records: [target()]}, {records: []},
    {records: [{record_id: record, object_id: product}, null, target('1x'), target('2'.repeat(33)),
      target(record, '12345'), target(record, '9'.repeat(33)), target(record, Number(product))]}]) {
    assert.equal(planPenaltyDetails(missing, {scope}), null);
  }
  assert.equal(planPenaltyDetails({records: [target()]}), null);
  assert.equal(planPenaltyDetails({records: [target()]}, {scope, recentProductIds: new Set([product])}), null);
});

test('73: the limit applies to records, with all listed products for each retained record', () => {
  const records = [target(), target(2), target(), target(record, '000001'), target(3, '123456')];
  assert.deepEqual(plan(records, {query_limit: '1', query_gap_ms: 80}), {
    gapMs: 1000, batches: [[{scope, recordId: record, productIds: [product, '000001']}]]
  });
  const many = Array.from({length: 215}, (_, i) => target(i + 1));
  assert.deepEqual(plan(many).batches.map(batch => batch.length), [10, 10]);
  assert.equal(plan(many, {query_limit: -2, query_gap_ms: 0}).gapMs, 3000);
  assert.equal(plan(many, {query_limit: 400}).batches.flat().length, 200);
  assert.equal(plan(many, {query_gap_ms: 80000}).gapMs, 60000);
  assert.deepEqual(plan(many, {query_limit: 11}).batches.map(batch => batch.length), [10, 1]);
});

test('73: preserve bare long IDs and select only listed products within each record and account/shop scope', () => {
  const [first, second] = plan([target(), target('2', '654321')]).batches[0];
  const rows = [{product_id: '654321', product_name: '其他记录'}, {product_id: product, product_name: '  模拟   商品  ', extra: 'omit'}];
  const text = detail(record, rows, [{product_id: product, product_name: '重复'}])
    .replace('"' + record + '"', record).replace('"' + product + '"', product);
  assert.deepEqual(parsePenaltyDetail(text, first, scope), {
    record_id: record, products: [{product_id: product, title: '模拟 商品', image_url: null}]
  });
  assert.throws(() => parsePenaltyDetail(text, second, scope), /记录号不一致/);
  assert.deepEqual(parsePenaltyDetail(detail('2', rows), second, scope).products.map(row => row.product_id), ['654321']);
  for (const other of ['account-B:shop-1:US', 'account-A:shop-1:TH', 'account-A:shop-2:US', undefined]) {
    assert.throws(() => parsePenaltyDetail(text, first, other), /账号或店铺/);
  }
});

test('73: drop empty products and unsafe image URLs and keep the original list order', () => {
  const query = plan([target(), target(record, '654321'), target(record, '123456')]).batches[0][0];
  const bad = ['http://images.invalid/p', 'https://user:pass@images.invalid/p', 'data:,no', 'https://images.invalid/' + 'x'.repeat(1000)];
  const text = detail(record, [{product_id: '123456', product_image_urls: bad},
    {product_id: '654321', product_name: '杯'.repeat(502), product_image_urls: bad},
    {product_id: product, product_image_urls: [...bad, 'https://images.invalid/p', 'https://images.invalid/later']}]);
  assert.deepEqual(parsePenaltyDetail(text, query, scope).products, [
    {product_id: product, title: null, image_url: 'https://images.invalid/p'},
    {product_id: '654321', title: '杯'.repeat(500), image_url: null}
  ]);
  assert.deepEqual(parsePenaltyDetail('{"code":"0"}', query, scope), {record_id: record, products: []});
  assert.throws(() => parsePenaltyDetail('{"code":1}', query, scope), /读取失败/);
  assert.throws(() => parsePenaltyDetail('{', query, scope), SyntaxError);
});
