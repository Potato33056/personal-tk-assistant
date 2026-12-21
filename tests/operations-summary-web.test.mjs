import test from 'node:test';
import assert from 'node:assert/strict';
import {GROUP_RISK_LABEL, operationsShopKey, operationsSnapshot} from '../src/operations-model.js';
import {renderWebsite, when} from '../operations-service/web-dashboard.js';
import {demoShops} from '../operations-service/web-demo.js';
import {summaryTimes} from '../operations-service/web-details.js';
import {pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {healthScore, lastHealthSync, lastSync, linkTotals, operatingStatus, orderLimits, shopBoard, storeLabels} from '../operations-service/web-metrics.js';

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
  assert.match(html([a,b],{},'home'),/href="\/tk\/shops\?tag=banned">1 家店已封店/);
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
  assert.match(html([shop]),/<td data-sps="danger">0<\/td>\s*<td><b>88<\/b>/);
  for(const [rating,tone] of [[3.5,'danger'],[3.51,''],[4.49,''],[4.5,'good']]){
    shop.summary.sps=entry({sps_score:rating});
    const attr=tone?' data-sps="'+tone+'"':'';
    assert.ok(html([shop]).includes('<td'+attr+'>'+rating+'</td>'));
  }
  shop.summary.sps = entry({sps_score:null});
  assert.match(html([shop]),/—<small>暂无评分/);
  delete shop.summary.sps;
  assert.doesNotMatch(html([shop]),/暂无评分/);
  for (const score of [-1,5.01,'0',NaN]) {
    shop.summary.sps = entry({sps_score:score});
    assert.match(html([shop]),/<td>—<\/td>\s*<td><b>88/);
  }
  shop.summary.sps = {...entry({sps_score:5},old),failedAt:now};
  assert.match(html([shop]),/<td data-sps="good">5<small[^>]+>读取失败 · 沿用上次/);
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
  // Identical sync times use seller and region order before older history.
  assert.deepEqual(scope([a,b,c,d,e],{tag:'order_limited'}).rows,[b,a,d]);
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
  assert.doesNotMatch(html(shops,view,'home'),/每日上限或限单记录|去处理/);
  const result = websiteScope(shops,readView(new URL(link,'https://example.invalid')),now);
  assert.deepEqual(result.rows,[a]);
  assert.deepEqual(scope(shops,{...result.view,shelved:'1'}).rows,[others[1]]);
});

test('100,102,120,122: separate current order limits, graduation, history and unknown stages at 0, 49, 50 and 200',()=>{
  const shop=(code,quota)=>site(code+'-'+quota,{identity:entry({shop_status:2}),
    growth:entry({novice_status:code,order_limit:quota}),violations:entry({review_cases:[]})});
  const list=[shop(2,0),shop(2,49),shop(2,50),shop(2,200),shop(4,-1),shop(4,1)];
  const select=tag=>scope(list,{tag}).rows.map(s=>s.sellerId).sort();
  assert.deepEqual(select('novice'),['2-0','2-200','2-49','2-50']);
  assert.deepEqual(select('graduated'),['4--1','4-1']);
  assert.deepEqual(select('order_limited'),[]);
  assert.deepEqual(select('normal'),['2-0','2-200','2-49','2-50','4--1','4-1']);
  assert.deepEqual(select('limit_records'),['2-0','2-200','2-49','2-50','4-1']);
  assert.deepEqual(select('attention'),select('order_limited'));
  assert.match(html(list,{},'home'),/tag=novice">4 家店处于新手期/);
  assert.doesNotMatch(html(list),/上限代码 -1|每日上限 -1/);
  for(const code of [0,1,29,undefined]){
    const s=shop(code,-1);
    assert.equal(storeLabels(s).novice,null);
    assert.equal(storeLabels(s).normal,null);
  }
  list[0].summary.growth.fieldObservedAt={order_limit:old};
  assert.equal(storeLabels(list[0]).novice,true);
  assert.equal(storeLabels(list[0]).limited,false);
  list[1].summary.growth.fieldObservedAt={novice_status:old};
  assert.equal(storeLabels(list[1]).novice,null);
  list[2].summary.growth.failedAt=now+1;
  assert.equal(storeLabels(list[2]).limited,false);
  assert.equal(shopBoard(list,false,now).limited,0);
  assert.deepEqual(select('order_limited'),[]);
  assert.equal(select('limit_records').length,5);
});

test('100,102,120–122: only an outstanding GroupRisk case with an explicit limit has both labels',()=>{
  const item=(appeal_status,id='1')=>({record_id:id,label_code:GROUP_RISK_LABEL,appeal_status});
  const cases=(rows,region='PH')=>site('42',{identity:entry({shop_status:2}),
    growth:entry({novice_status:4,order_limit:-1}),violations:entry({review_cases:rows})},{region});
  for (const code of [1,2,4,5,8]){
    const tags=storeLabels(cases([item(code)]));
    assert.deepEqual([tags.limited,tags.second,tags.attention,tags.normal],[false,true,true,false]);
  }
  for (const code of [0,null,undefined])assert.equal(storeLabels(cases([item(code)])).second,null);
  const ph=cases([item(3),{...item(2,'2'),order_limited:true},item(1,'3')]);
  const my=cases([{...item(3),order_limited:true},item(6,'2')],'MY');
  const shops=[ph,my];
  assert.deepEqual(scope(shops,{tag:'normal'}).rows,[my]);
  assert.deepEqual(scope(shops,{tag:'order_limited'}).rows,[ph]);
  assert.deepEqual(scope(shops,{tag:'limit_records'}).rows,[my,ph]);
  assert.deepEqual(scope(shops,{tag:'second_review'}).rows,[ph]);
  const board=shopBoard(shops,false,now);
  assert.deepEqual([board.limited,board.second,board.attention,board.normal],[1,1,1,1]);
  const open=html(shops,{tag:'second_review'});
  assert.match(open,/>已出村<\/span>.*>二审提示<\/span>.*>限单记录<\/span>/s);
  assert.match(open,/data-shop-tip="2 · 申诉中\n3 · 未申诉"/);
  assert.match(open,/data-shop-tip="2 · 申诉中"/);
  assert.doesNotMatch(open,/1 · 申诉成功/);
  assert.equal(storeLabels(cases([{...item(1),label_code:'other'}])).second,null);
  assert.equal(storeLabels(cases([item(1),item(3)])).second,null);
  ph.summary.violations.failedAt=now+1;
  assert.equal(storeLabels(ph).second,null);
  assert.doesNotMatch(html([ph]),/data-shop-tip|2 · 申诉中/);
  assert.equal(shopBoard(shops,false,now).normal,1);
  delete my.summary.growth;
  assert.equal(scope([my],{tag:'order_limited'}).total,0,'resolved cases must not reopen the historical quota view');
  assert.equal(scope([my],{tag:'limit_records'}).total,1);
  delete ph.summary.growth;
  ph.summary.violations.value.review_cases[1].order_limited=true;
  assert.equal(scope([ph],{tag:'order_limited'}).total,0,'a failed refresh does not broaden a filter');
  assert.equal(scope([ph],{tag:'limit_records'}).total,1);
});

test('120,121: a fresh complete matching list can change the tag, a legacy or failed list cannot claim a normal store',()=>{
  const snapshot=(label_code,appeal_status,stamp=now+1000)=>operationsSnapshot({
    shop:{recent_records:[{record_id:'5',label_code,appeal_status,raw_record:{private:'hidden'}}]},
    readStatus:{violations:{total:1,complete:true},reviews:{}},finishedAt:stamp
  }).violations;
  const ph=site('42',{identity:entry({shop_status:2}),growth:entry({novice_status:4}),
    violations:entry({review_cases:[{label_code:GROUP_RISK_LABEL,record_id:'5',appeal_status:2}]})},{snapshot:{}});
  const update=(label,status,extra={})=>{
    ph.snapshot.violations={observedAt:now+1000,...snapshot(label,status),...extra};
    assert.doesNotMatch(JSON.stringify(ph.snapshot),/label_code|private|hidden|other-label/);
    return storeLabels(ph);
  };
  assert.equal(update(GROUP_RISK_LABEL,6).normal,true);
  assert.equal(update(GROUP_RISK_LABEL,1).second,true);
  assert.equal(update('other-label',2).second,false);
  assert.equal(update(undefined,2).second,null);
  assert.equal(update(GROUP_RISK_LABEL,3,{attempt:'failed'}).normal,null);
  assert.equal(update(GROUP_RISK_LABEL,3,{complete:false}).normal,null);
  assert.equal(update(GROUP_RISK_LABEL,3,{observedAt:old}).second,true);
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
  assert.match(html([a,b],{},'home'),/泰国站 AHR 低于 200 · 可判定 0\/2 家/);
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
  assert.match(html([scored],{},'shops'),/已读违规或评价 0 家 · 仅在用/);
  assert.match(html([scored],{},'home'),/1 家有健康分 · 0 家已读违规或评价/);
  assert.match(html([unknown],{},'home'),/0 家有健康分 · 0 家已读违规或评价/);
  assert.equal(scope(shops).metrics.withHealth,2);
});

test('demo shows seven active link totals separately from the shelf and a missing observation remains missing', () => {
  const shops = demoShops(now);
  const active=()=>scope(shops).rows;
  assert.deepEqual(linkTotals(active()),{total:'265', known:7, retained:0});
  assert.deepEqual(linkTotals(scope(shops,{shelved:'1'}).rows),{total:'133',known:1,retained:0});
  assert.deepEqual(linkTotals(shops),{total:'398',known:8,retained:0});
  delete shops[6].summary.count;
  assert.deepEqual(linkTotals(active()),{total:'249', known:6, retained:0});
  assert.equal(scope(shops).metrics.violations.length,42);
});
