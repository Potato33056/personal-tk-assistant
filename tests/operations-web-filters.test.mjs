import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {appealLabel, pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {demoShops} from '../operations-service/web-demo.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

const now = Date.parse('2026-12-15T08:00:00Z');
const day = 86_400_000;
const view = (page, query) => readView(new URL(pageUrl(page, query), 'https://example.test'));
const scope = (shops, page, query) => websiteScope(shops, view(page, query), now);
const ids = result => result.rows.map(({record}) => record.record_id);

function shop(sellerId, {violations = [], reviews = [], score = null, status = 2, ...fields} = {}) {
  const store = {sellerId, region:'SG', origin:'https://first.test', ...fields};
  return {...store, key:operationsShopKey(store), snapshot:{
    shop_status:status, score:{observedAt:now, value:score},
    violations:{observedAt:now, records:violations}, reviews:{observedAt:now, records:reviews}
  }};
}

test('165/172 product lookup uses same-site tickets, also for older snapshots without product IDs',()=>{
  const product_id='9007199254740999001';
  const a=shop('101',{violations:[{record_id:'a'},{record_id:'b',product_id},{record_id:'c',product_id:'555'}],
    penaltyProducts:[{record_id:'a',product_id},{record_id:'c',product_id}]});
  const b=shop('101',{region:'TH',violations:[{record_id:'a'},{record_id:'b'}],
    penaltyProducts:[{record_id:'a',product_id:'666'}]});
  const search=fields=>scope([a,b],'violations',{keyword:product_id,...fields});
  assert.deepEqual(ids(search({})),['a','b']);
  assert.deepEqual(ids(search({shop:a.key})),['a','b']);
  assert.equal(search({shop:b.key}).total,0);
  assert.equal(search({shop:'101'}).total,0);
  assert.deepEqual(ids(search({shop:b.key,keyword:'666'})),['a']);
});

test('full shop keys select the exact origin and plain seller IDs must be unambiguous', () => {
  const a = shop('100', {violations:[{record_id:'a'}]});
  const b = shop('100', {origin:'https://second.test', violations:[{record_id:'b'}]});
  const c = shop('101', {violations:[{record_id:'c'}]});
  const shops = [a,b,c];
  for (const page of ['health','violations']) {
    assert.deepEqual(scope(shops, page, {shop:b.key}).stores, [b]);
    assert.equal(scope(shops, page, {shop:'100'}).total, 0);
    const unique = scope(shops, page, {shop:'101'});
    assert.equal(unique.view.shop, c.key);
    assert.deepEqual(unique.stores, [c]);
  }
  assert.deepEqual(ids(scope(shops, 'violations', {shop:b.key})), ['b']);
});

test('shop searches include name, remark, ShopCode, region labels and seller ID, independently of closure', () => {
  const a = shop('1234', {name:'海风文具', remark:'一号仓', shopCode:'FoO-17', region:'MY', status:3});
  const b = shop('5678', {name:'海风百货', ignored:true, status:2});
  const c = shop('9012', {region:'MY', status:0, score:0});
  const search = query => scope([a,b,c], 'shops', query).stores;
  for (const keyword of ['文具','一号','  foo-17  ','1234']) assert.deepEqual(search({keyword}), [a]);
  for (const keyword of ['马来西亚','my']) assert.deepEqual(search({keyword}), [a,c]);
  assert.deepEqual(search({keyword:'海风', region:'MY'}), [a]);
  assert.deepEqual(search({tag:'banned'}), [a]);
  assert.deepEqual(search({status:'ignored'}), [b]);
  assert.deepEqual(search({region:'SG', tag:'banned'}), []);
});

test('health scores sort before pagination, including zero ahead of missing scores', () => {
  const missing = shop('missing');
  const ranked = Array.from({length:21}, (_,score) => shop(String(score), {score}));
  const shops = [missing, ...ranked];
  const first = scope(shops, 'health', {index:-1});
  assert.equal(first.total, 22);
  assert.equal(first.pageCount, 2);
  assert.equal(first.view.index, 1);
  assert.deepEqual(first.visible, ranked.slice(1).reverse());
  const last = scope(shops, 'health', {index:99});
  assert.equal(last.view.index, 2);
  assert.deepEqual(last.visible, [ranked[0],missing]);
  assert.deepEqual(shops, [missing,...ranked]);
});

test('homepage links count scores strictly below 90 and open the verified sort and time ranges', () => {
  const shops = [shop('90',{score:90}),shop('missing'),shop('89',{score:89}),shop('zero',{score:0})];
  const html = renderWebsite(scope(shops,'home',{}), {demo:false,empty:false});
  assert.match(html,/href="\/tk\/health\?sort=health_asc">[^]*?<strong>2<\/strong><small>健康分低于 90 · 2 家/);
  assert.ok(html.includes('href="/tk/violations?days=7"'));
  assert.deepEqual(scope(shops,'health',{sort:'health_asc'}).stores.map(shop=>shop.sellerId),['zero','89','90','missing']);
});

test('health rows only say no pending when status labels and the complete list are available', () => {
  const store = shop('a', {violations:[{type:'严重违规',appeal_status_label:'申诉中'}]});
  const html = () => renderWebsite(scope([store],'health',{}), {demo:false,empty:false});
  assert.match(html(), /data-tone="danger">严重 1<\/span>\s*<span class="web-pill" data-tone="warning">待处理 1<\/span>/);
  const section = store.snapshot.violations;
  section.records[0].appeal_status_label = '已过期';
  assert.match(html(), /无待处理/);
  section.complete = false;
  assert.doesNotMatch(html(), /无待处理/);
  section.complete = true;
  section.records[0].appeal_status_label = '未知状态';
  assert.doesNotMatch(html(), /无待处理/);
  delete section.records[0].appeal_status_label;
  assert.doesNotMatch(html(), /无待处理/);
});

test('3 and 30 day appeal links sort eligible deadlines nearest first, separately from creation dates', () => {
  const due = (record_id, days, age, can_appeal = true) => ({
    record_id, can_appeal, appeal_deadline:(now + days * day) / 1000, create_time:now - age * day
  });
  const shops = [
    shop('a', {violations:[due('end',30,1), due('expired',0,1), due('third',3,8), due('late',31,1)]}),
    shop('b', {violations:[due('first',1,7), due('blocked',2,1,false)]}),
    shop('c', {ignored:true, violations:[due('ignored',2,1)]})
  ];
  const find = query => ids(scope(shops, 'violations', query));
  assert.deepEqual(find({dueDays:3}), ['first','third']);
  assert.deepEqual(find({dueDays:30}), ['first','third','end']);
  assert.deepEqual(find({dueDays:30, period:7}), ['first','end']);
});

test('113: the three verified lists offer 20, 50 and 100, clamp pages and reject other sizes',()=>{
  const shops=Array.from({length:105},(_,i)=>shop(String(i),{violations:[{record_id:'r'+i}]}));
  for(const page of ['shops','health','violations']){
    for(const [size,count] of [[undefined,20],['20',20],['50',50],['100',100],['30',20],['1e2',20],['0',20]]) {
      const first=scope(shops,page,{size});
      assert.equal(first.visible.length,count);
      const last=scope(shops,page,{size,index:999});
      assert.equal(last.pageCount,Math.ceil(shops.length/count));
      assert.equal(last.visible.length,5);
      assert.equal(last.view.index,last.pageCount);
      assert.deepEqual(last.visible,first.rows.slice(-5));
    }
  }
  assert.equal(scope(shops,'home',{size:'100'}).visible.length,20);
});

test('creation periods include the lower boundary, reject future and missing dates and allow only listed windows', () => {
  const shops = [shop('a', {violations:[
    ...[90,91,30,7,0,-1].map(age => ({record_id:age, create_time:(now - age * day) / 1000})),
    {record_id:'missing'}
  ]})];
  const find = period => ids(scope(shops, 'violations', {period}));
  assert.deepEqual(find(7), [0,7]);
  assert.deepEqual(find(30), [0,7,30]);
  assert.deepEqual(find(90), [0,7,30,90]);
  for (const query of [{period:'3',dueDays:'7'}, {period:'abc',dueDays:'-1'}]) {
    const parsed = view('violations', query);
    assert.equal(parsed.period, '');
    assert.equal(parsed.dueDays, '');
  }
});

test('pending appeals depend on explicit labels and keep unknown code zero separately searchable', () => {
  const labels = ['未申诉','申诉中','申诉失败（可再申诉）','可再次申诉','申诉失败（不可再申诉）','已过期','申诉成功','无需申诉'];
  const unknown = {record_id:'zero', appeal_status:0, can_appeal:true, appeal_deadline:now + day};
  const shops = [shop('a', {violations:[
    ...labels.map((appeal_status_label, i) => ({record_id:i, appeal_status_label, create_time:now - i * day})),
    unknown, {record_id:'missing'}
  ]})];
  assert.equal(appealLabel(unknown), '代码 0');
  const find = appeal => ids(scope(shops, 'violations', {appeal}));
  assert.deepEqual(find('pending'), [0,1,2,3]);
  assert.deepEqual(find('申诉失败（不可再申诉）'), [4]);
  assert.deepEqual(find('代码 0'), ['zero']);
});

test('severe violations require the exact type label on both health and violation pages', () => {
  const a = shop('a', {name:'总部', violations:[{record_id:'a1', type:'严重违规', reason:'描述', punishment:'下架'}]});
  const b = shop('b', {status:3, violations:[
    {record_id:'b1', type:'非严重违规'}, {record_id:'b2', type:1, reason:'严重违规', punishment:'下架'}
  ]});
  const shops = [a,b];
  assert.deepEqual(scope(shops, 'health', {kind:'severe'}).stores, [a]);
  assert.deepEqual(scope(shops, 'violations', {storeKind:'severe'}).stores, [a]);
  assert.deepEqual(ids(scope(shops, 'violations', {kind:'severe'})), ['a1']);
  const query = {storeQuery:'总部', keyword:'A1', reason:'描述', punishment:'下架'};
  assert.deepEqual(ids(scope(shops, 'violations', query)), ['a1']);
  assert.deepEqual(ids(scope(shops, 'violations', {...query, punishment:'冻结'})), []);
});

test('unreplied links select only stores with explicit replies pending within 30 days', () => {
  const pending = {review_time:(now - 30 * day) / 1000, is_replied:false};
  const replied = {review_time:now, is_replied:true};
  const a = shop('100', {reviews:[pending,replied], violations:[{record_id:'a'}]});
  const b = shop('100', {origin:'https://second.test', violations:[{record_id:'b'}], reviews:[
    replied, {review_time:now}, {...pending, review_time:now - 30 * day - 1}, {...pending, review_time:now + 1}
  ]});
  const c = shop('101', {ignored:true, reviews:[pending]});
  const result = scope([a,b,c], 'health', {unreplied:1});
  assert.deepEqual(result.stores, [a]);
  assert.equal(result.metrics.bound, 1);
  assert.deepEqual(result.byStore.get(a.key).unreplied, [pending]);
  assert.deepEqual(result.byStore.get(a.key).reviews, [pending,replied]);
  assert.deepEqual(ids(scope([a,b,c], 'violations', {unreplied:1})), ['a']);
});

test('demo counts agree across overview, pending appeals, due links and unreplied stores', () => {
  const shops = demoShops(now);
  const {metrics} = scope(shops, 'home');
  assert.equal(metrics.active, 7);
  assert.equal(metrics.synced, 8); // Seven active sites plus the shelved financial example.
  assert.equal(metrics.violations.length, 42);
  assert.equal(scope(shops, 'violations').total, 42);
  assert.equal(scope(shops, 'violations', {appeal:'pending'}).total, 15);
  assert.equal(scope(shops, 'violations', {dueDays:30}).total, 12);
  assert.equal(scope(shops, 'violations', {dueDays:3}).total, 4);
  assert.equal(metrics.unreplied.length, 18);
  assert.equal(metrics.reviewStores.size, 6);
  assert.equal(scope(shops, 'health', {unreplied:1}).total, 6);
});
