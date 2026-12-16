import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {renderWebsite, when} from '../operations-service/web-dashboard.js';
import {demoShops} from '../operations-service/web-demo.js';
import {summaryTimes} from '../operations-service/web-details.js';
import {pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {healthScore, lastHealthSync, lastSync, linkTotals, operatingStatus, orderLimits} from '../operations-service/web-metrics.js';

const now = Date.parse('2026-12-15T10:00:00Z');
const old = now - 3600000;
const entry = (value, observedAt = now) => ({observedAt,value});
const scope = (shops, query = {}, page = 'shops') =>
  websiteScope(shops, readView(new URL(pageUrl(page, query),'https://example.invalid')), now);
const html = (shops, query, page) => renderWebsite(scope(shops, query, page), {empty:false,demo:false});
function site(id, summary = {}, extra = {}) {
  const shop = {name:'模拟店 '+id, sellerId:String(id), region:'MY', origin:'https://store.invalid', summary,...extra};
  return {...shop,key:operationsShopKey(shop)};
}

test('117: seller fields are escaped, searchable and restricted to the current site', () => {
  const identity = entry({shop_name:'<img> 新店', shop_code:'C&A-7', shop_status:3,
    base_region:'private-base', ubo_region:'private-beneficiary'});
  const a = site('17',{identity},{remark:'备注',snapshot:{shop_status:2,score:entry(99,old)}});
  const b = site('17',{}, {region:'SG'});
  for (const keyword of ['C&a-7','新店','备注']) assert.deepEqual(scope([a,b],{keyword}).rows,[a]);
  for (const keyword of ['private-base','private-beneficiary']) assert.equal(scope([a,b],{keyword}).total,0);
  assert.deepEqual(scope([a,b],{tag:'banned'}).rows,[a]);
  const page = html([a,b]);
  assert.match(page,/&lt;img&gt; 新店 · C&amp;A-7/);
  assert.doesNotMatch(page+summaryTimes(a),/<img>|private-base|private-beneficiary/);
  assert.match(html([a,b],{},'home'),/href="\/tk\/shops\?tag=banned"[^>]*><b>1 家店已封店/);
  identity.fieldObservedAt = {shop_status:old-5000};
  assert.equal(operatingStatus(a),2);
  assert.equal(scope([a,b],{tag:'banned'}).total,0);
  assert.match(summaryTimes(a),/经营状态.*沿用上次/);
});

test('118: link totals span filtered pages, distinguish zero and missing, and keep shelf tabs separate', () => {
  const stores = Array.from({length:21}, (_,i)=>site(i,{count:entry({count:i})}));
  stores[3].summary.count.failedAt = now + 60000;
  stores.push(site(21,{count:{failedAt:now}}),site(22),site(23,{count:entry({count:7})},{shelved:true}));
  assert.deepEqual(linkTotals([stores[0]]),{total:'0', known:1, retained:0});
  assert.deepEqual(linkTotals([stores[21],stores[22]]),{total:null, known:0, retained:0});
  for (const index of [1,2]) {
    assert.match(html(stores,{index}),/商品链接 <b>210<\/b> · 本列表覆盖 21 \/ 23 家 · 1 家沿用上次/);
  }
  assert.match(html(stores,{shelved:'1'}),/商品链接 <b>7<\/b> · 本列表覆盖 1 \/ 1 家/);
  assert.match(html(stores,{keyword:'店 20'}),/商品链接 <b>20<\/b> · 本列表覆盖 1 \/ 1 家/);
  const big = site(24,{count:entry({count:Number.MAX_SAFE_INTEGER})});
  assert.equal(linkTotals([big,stores[2]]).total,'9007199254740993');
});

test('119: SPS and health stay separate for zero, absent, explicitly unscored, invalid and retained data', () => {
  const shop = site(1,{sps:entry({sps_score:0}),health:entry({health_score:88})});
  assert.match(html([shop]),/data-sort="sps"[^>]+>SPS .+?<\/th><th scope="col"><button[^>]+>健康分 /s);
  assert.match(html([shop]),/<td>0<\/td>\s*<td><b>88<\/b>/);
  shop.summary.sps = entry({sps_score:null});
  assert.match(html([shop]),/—<small>暂无评分/);
  delete shop.summary.sps;
  assert.doesNotMatch(html([shop]),/暂无评分/);
  for (const score of [-1,5.01,'0',NaN]) {
    shop.summary.sps = entry({sps_score:score});
    assert.match(html([shop]),/<td>—<\/td>\s*<td><b>88/);
  }
  shop.summary.sps = {...entry({sps_score:5},old),failedAt:now};
  assert.match(html([shop]),/<td>5<small[^>]+>读取失败 · 沿用上次/);
  assert.ok(summaryTimes(shop).includes(when(now)+' 读取失败 · 沿用上次'));
  shop.summary.sps = {failedAt:now};
  assert.match(html([shop]),/<td>—<small[^>]+>读取失败<\/small>/);
});

test('120: numeric quotas, explicit order-limit records and unknown growth codes remain distinguishable', () => {
  const a = site('quota',{growth:entry({order_limit:0,novice_status:29})});
  const b = site('flag',{violations:entry({review_cases:[{order_limited:true}]})});
  const c = site('code',{growth:entry({order_limit:-1,novice_status:1})});
  const d = site('historical',{}, {snapshot:{violations:{observedAt:old,records:[{order_limited:true}]}}});
  const e = site('unknown',{violations:entry({review_cases:[{order_limited:'true'}]})});
  assert.deepEqual(scope([a,b,c,d,e],{tag:'order_limited'}).rows,[a,b,d]);
  const page = html([a,b,c,d,e]);
  assert.match(page,/每日上限 0 单/);
  assert.match(page,/新手期代码 29/);
  assert.match(page,/上限代码 -1 待核/);
  assert.match(page,/有限单记录/);
  assert.doesNotMatch(page,/已出村|未出村|已解除|不限单|每日上限 -1/);
  b.snapshot = {violations:{observedAt:now+1,complete:true,records:[]}};
  assert.equal(orderLimits(b).relevant,false);
  a.summary.growth.fieldObservedAt = {order_limit:old};
  assert.match(html([a]),/每日上限 0 单（上次）/);
  assert.match(summaryTimes(a),/每日上限.*沿用上次/);
});

test('120: dashboard links carry scope and count each active, non-ignored store only once', () => {
  const summary = {growth:entry({order_limit:15}), violations:entry({review_cases:[{order_limited:true}]})};
  const a = site('active',summary);
  const others = [site('ignored',summary,{ignored:true}),site('shelf',summary,{shelved:true}),site('other',summary,{region:'SG'})];
  const shops = [a,...others];
  const view = {keyword:'店',region:'MY'};
  const link = pageUrl('shops',{...view,tag:'order_limited'});
  assert.ok(html(shops,view,'home').includes('href="'+link.replaceAll('&','&amp;')+'" ><b>每日上限或限单记录 · 1 家'));
  const result = websiteScope(shops,readView(new URL(link,'https://example.invalid')),now);
  assert.deepEqual(result.rows,[a]);
  assert.deepEqual(scope(shops,{...result.view,shelved:'1'}).rows,[others[1]]);
});

test('127–129: failures never advance observation time or turn count-only sync into health history', () => {
  const a = site('a',{count:{...entry({count:0},old),failedAt:now}, growth:{failedAt:now}});
  const b = site('b',{sps:{failedAt:now}});
  assert.equal(lastSync(a),old);
  assert.equal(lastHealthSync(a),0);
  assert.equal(lastSync(b),0);
  assert.equal(scope([a,b]).metrics.synced,1);
  assert.equal(scope([a,b]).metrics.withHealth,0);
  assert.ok(summaryTimes(a).includes(when(old)));
  assert.equal(summaryTimes(site(1)),'');
  a.snapshot = {score:entry(124,old)};
  a.summary.health = entry({health_score:0});
  b.snapshot = {score:entry(104)};
  b.summary.health = entry({health_score:12},old);
  assert.equal(healthScore(a).value,0);
  assert.equal(healthScore(b).value,104);
  assert.match(html([a,b],{},'home'),/健康分低于 90 · 1 家/);
  assert.deepEqual(scope([a,b],{sort:'health_asc'},'health').rows,[a,b]);
  assert.equal(a.snapshot.score.value,124);
});

test('87: report available scores separately from successful violation or review reads', () => {
  const scored = site('score-only',{health:entry({health_score:0})});
  const empty = site('empty',{}, {snapshot:{violations:{observedAt:old,records:[]}}});
  const unknown = site('unavailable',{health:entry({health_score:null})});
  const retained = site('retained',{}, {snapshot:{reviews:{observedAt:old,records:[],attempt:'failed'},
    score:entry(173,old)}});
  const shops = [scored,empty,unknown,retained];
  for (const page of ['home','shops','health','violations']) {
    assert.match(html(shops,{},page),/4 家已绑定 · 2 家有健康分 · 2 家已读违规或评价/);
    assert.match(html(shops,{region:'MY'},page),/2 家有健康分 · 2 家已读违规或评价/);
    assert.doesNotMatch(html([scored],{},page),/0 家有健康数据/);
  }
  assert.match(html([scored],{},'shops'),/已读违规或评价 0 家 · 含搁置/);
  assert.match(html([scored],{},'home'),/1 家有健康分 · 0 家已读违规或评价/);
  assert.match(html([unknown],{},'home'),/0 家有健康分 · 0 家已读违规或评价/);
  assert.equal(scope(shops).metrics.withHealth,2);
});

test('demo summary shows partial link coverage and two quota examples without changing health data', () => {
  const shops = demoShops(now);
  assert.deepEqual(linkTotals(shops),{total:'295', known:6, retained:0});
  assert.deepEqual(scope(shops,{tag:'order_limited'}).rows.map(s=>s.region),['MY','PH']);
  assert.equal(scope(shops).metrics.violations.length,42);
});
