import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {shelfTargets, shelfConfirmed, pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';
import {shopBoard,shopSyncTimes,syncAge} from '../operations-service/web-metrics.js';
import {riskSeries} from '../operations-service/web-charts.js';
import {catalogView} from '../operations-service/web-product-model.js';

const now = Date.parse('2026-12-15T04:00:00Z');
function site(region, origin, extra = {}) {
  const identity = {sellerId:'9007199254740993123', region, origin};
  return {...identity, key:operationsShopKey(identity), name:region+' 模拟店', shelved:false, ignored:false, ...extra};
}
const a = site('TH','https://first.invalid');
const b = site('US','https://second.invalid',{ignored:true});
const other = site('TH','https://third.invalid');
const grant = {bindingKey:'confirmed-grant', boundAt:now, revision:0, manageable:true, shelved:false, siteKeys:[a.key,b.key]};
function scope(shops, query = {}, page = 'shops') {
  return websiteScope(shops, readView(new URL(pageUrl(page,query),'https://example.invalid')), now);
}

test('79: only an explicit unique binding resolves the complete site list, independent of filters and same seller IDs', () => {
  const shops = [a,b,other];
  const targets = shelfTargets(shops,[grant]);
  assert.deepEqual([...targets.keys()], [a.key,b.key]);
  assert.equal(targets.get(a.key), targets.get(b.key));
  assert.deepEqual(targets.get(a.key).sites, [a,b]);
  const html = renderWebsite(scope(shops,{region:'TH'}), {targets});
  assert.equal(html.match(/data-shelf-site=/g).length, 1);
  assert.match(html, /涉及 2 个站点/);
  assert.match(html, /授权待核对/);
  assert.doesNotMatch(html, /confirmed-grant|US 模拟店/);
  for (const options of [{targets,demo:true},{targets,empty:true},{targets:shelfTargets(shops,undefined)}]) {
    assert.doesNotMatch(renderWebsite(scope(shops),options), /data-shelf-site/);
  }
  assert.doesNotMatch(renderWebsite(scope(shops,{},'home'),{targets}), /data-shelf-site/);
});

test('79: reject missing, ambiguous, duplicate, inconsistent or unmanageable authorization snapshots as a whole', () => {
  for (const bindings of [undefined, null, {}, [], [null], [grant,{...grant,siteKeys:[]}],
    [grant,{...grant,bindingKey:'other',siteKeys:[b.key],manageable:false}]]) {
    assert.equal(shelfTargets([a,b],bindings).size, 0);
  }
  for (const missing of [{manageable:1},{manageable:false},{bindingKey:' '},{revision:-1},{revision:'1'},
    {revision:2**53},{shelved:0},{siteKeys:[a.key,a.key]},{siteKeys:[a.sellerId,b.key]},{siteKeys:null}]) {
    assert.equal(shelfTargets([a,b],[{...grant,...missing}]).size, 0);
  }
  for (const shops of [[a],[a,b,b],[a,{...b,shelved:true}],[a,{...b,shelved:undefined}]]) {
    assert.equal(shelfTargets(shops,[grant]).size, 0);
  }
});

test('79: only a shelved shop with a recorded timestamp offers its Beijing shelf time',()=>{
  const row={...a,shelved:true,boundAt:now-5*86400000,metricsSyncedAt:now};
  const web=(shelvedAt,shelved=true)=>renderWebsite(scope([{...row,shelved,shelvedAt}],{shelved:shelved?'1':''}),{});
  assert.match(web(now-3000),/data-shop-tip="搁置于 2026-12-15 11:59:57（北京时间）"/);
  assert.doesNotMatch(web(now,false),/搁置于/);
  for(const invalid of [null,undefined,'2026-01-01',-1,0,Number.MAX_SAFE_INTEGER]){
    assert.match(web(invalid),/>已搁置</);
    assert.doesNotMatch(web(invalid),/搁置于/);
  }
});

test('79: a success requires a newer matching readback for all original sites, including after restoration', () => {
  const initial = shelfTargets([a,b],[grant]).get(a.key);
  const shops = [a,b].map(shop=>({...shop,shelved:true}));
  const updated = {...grant,revision:1,shelved:true,siteKeys:[b.key,a.key]};
  const confirmed = patch => shelfConfirmed(initial,{shops,bindings:[{...updated,...patch}]});
  assert.ok(confirmed({}));
  for (const patch of [{revision:0},{revision:3},{shelved:false},{bindingKey:'different'},{siteKeys:[a.key]},{manageable:false}]) {
    assert.equal(confirmed(patch),false);
  }
  assert.equal(shelfConfirmed(initial,{shops:[a,b],bindings:[{...grant,revision:2}]}), false);
  const restore = shelfTargets(shops,[updated]).get(a.key);
  assert.equal(shelfConfirmed(restore,{shops:[a,b],bindings:[{...grant,revision:2}]}),true);
  assert.equal(shelfConfirmed(restore,{shops:[a,b],bindings:[{...grant,revision:4}]}),false);
});

test('79/87: tabs paginate separately, retain filters and total coverage, and keep history outside pending lists', () => {
  const snapshot = {
    reviews:{observedAt:now, records:[{review_time:now,is_replied:false,star_level:2}]},
    violations:{observedAt:now, records:[{can_appeal:true,appeal_deadline:now+60000}]}
  };
  const shelved = Array.from({length:21}, (_,i) => site('TH','https://s'+i+'.invalid',{shelved:true,snapshot}));
  const shops = [a,b,...shelved];
  const query = {region:'TH',keyword:'模拟店'};
  const active = scope(shops,query);
  const last = scope(shops,{...query,shelved:'1',index:2});
  assert.deepEqual(active.visible,[a]);
  assert.deepEqual(last.visible,[shelved[20]]);
  assert.equal(last.total,21);
  assert.deepEqual(last.metrics,active.metrics);
  assert.deepEqual(['bound','active','synced','withHealth'].map(key=>last.metrics[key]), [22,1,21,21]);
  assert.deepEqual(scope(shops,{status:'ignored'}).visible,[b]);
  assert.deepEqual(scope(shops,{shelved:'invalid'}).visible,[a,b]);
  assert.equal(scope(shops,{shelved:'1'},'violations').total,0);
  assert.equal(scope(shops,{shop:shelved[0].key},'violations').total,1);
  assert.equal(scope(shops,{shop:shelved[0].key},'violations').allMetrics.violations.length,0);
  assert.equal(scope(shops,{dueDays:3},'violations').total,0);
  assert.equal(scope(shops,{unreplied:1},'health').total,0);
  assert.equal(last.metrics.negative.length,21);
  const targets = shelfTargets(shops,[{...grant,shelved:true,siteKeys:[shelved[20].key]}]);
  const html = renderWebsite(last,{targets});
  assert.match(html, /已搁置 \(21\)/);
  assert.match(html, />还原<\/button>/);
  assert.doesNotMatch(html, />搁置<\/button>/);
});

test('79/87: shelving drops saved risks and health data from all active views without deleting history',()=>{
  const snapshot = (name,n)=>({
    shop_status:2,score:{value:100,observedAt:now},
    reviews:{observedAt:now,records:[{review_time:now,star_level:2,is_replied:false}]},
    violations:{observedAt:now,complete:true,total:n,records:Array.from({length:n},(_,i)=>({
      record_id:String(i),type:'严重违规',reason:name,create_time:now,appeal_status:1,
      can_appeal:true,appeal_deadline:now+86400000
    }))}
  });
  const live = {...a,snapshot:snapshot('在用记录',1),productRisk:{live:2,penalized:1}};
  const paused = {...b,ignored:false,shelved:true,snapshot:snapshot('历史原因',3),productRisk:{live:9,penalized:3}};
  const input=[live,paused],copy=structuredClone(input);
  const home=scope(input,{},'home');
  assert.deepEqual(home.stores,[live]);
  assert.deepEqual(riskSeries(home).daily.at(-1).count,1);
  assert.equal(riskSeries(home).countries.length,1);
  const html=renderWebsite(home,{});
  assert.doesNotMatch(html,/历史原因/);
  assert.match(html,/有同步记录 1 家 · 部分同步 1 家 · 搁置 1 家/);
  assert.match(html,/在售风险商品[^]*?<strong>2<\/strong><small>其中已被平台判罚 1 件/);
  for(const page of ['health','violations']){
    const list=scope(input,{},page);
    assert.equal(list.total,1);
    assert.equal(list.allMetrics.violations.length,1);
    assert.doesNotMatch(renderWebsite(list,{}),/历史原因/);
    const old=scope(input,{shop:paused.key},page);
    assert.equal(old.history,true);
    assert.equal(old.metrics.due30.length,0);
    assert.equal(old.metrics.violations.length,3);
    assert.match(renderWebsite(old,{}),/当前查看历史记录/);
    assert.equal(scope(input,{shop:paused.sellerId},page).total,0);
    const restored=scope([live,{...paused,shelved:false}],{},page);
    assert.equal(restored.allMetrics.violations.length,4);
    assert.equal(restored.metrics.due30.length,4);
  }
  const empty=renderWebsite(scope([paused],{},'violations'),{});
  assert.match(empty,/全部 —/);
  assert.doesNotMatch(empty,/历史原因/);
  assert.deepEqual(input,copy);
});

test('79/206: product filters, detection time and both risk counters exclude archived sites before paging',()=>{
  const input={sites:[{key:'a',completedAt:now,active:1},{key:'b',completedAt:now,active:28,shelved:true}],
    products:Array.from({length:29},(_,i)=>({key:i?'b':'a',product_id:String(i),catalog:true,
      risk:true,removed:false,detected_at:now+i,penalty:i%2===1}))};
  const current=catalogView(input,{page:'products',index:2});
  assert.deepEqual([current.total,current.index,current.totals.live,current.totals.last],[1,1,1,now]);
  assert.deepEqual(current.counts,[1,0,1,1]);
  const old=catalogView(input,{page:'products',shop:'b',penalized:'1'});
  assert.deepEqual([old.history,old.total,old.totals.live],[true,14,28]);
  assert.ok(old.visible.every(p=>p.key==='b'));
  input.sites[1].shelved=false;
  assert.deepEqual(catalogView(input,{page:'products'}).counts,[15,14,15,15]);
});

test('92/127: the latest catalog or shop metric sets the clock, finance and failed attempts stay separate',()=>{
  const old = now-31*86400000+23000;
  const finance = {deposit:{observedAt:now},funds:{observedAt:now}};
  const financialOnly = {...a,summary:finance};
  const countsOnly = {...b,summary:{...finance, count:{value:{count:57},observedAt:old,failedAt:now}}};
  const product = {...other,summary:countsOnly.summary,productSyncedAt:now/1000};
  assert.deepEqual(shopSyncTimes(financialOnly),{product:0,metrics:0,latest:0});
  assert.deepEqual(shopSyncTimes(countsOnly),{product:0,metrics:old,latest:old});
  assert.deepEqual(shopSyncTimes(product),{product:now,metrics:old,latest:now});
  assert.deepEqual(shopSyncTimes({...product,metricsSyncedAt:null}),{product:now,metrics:0,latest:now});
  assert.deepEqual(shopSyncTimes({...product,metricsSyncedAt:now,productSyncedAt:old}),
    {product:old,metrics:now,latest:now});
  assert.deepEqual(shopSyncTimes({...product,metricsSyncedAt:'invalid',productSyncedAt:Infinity}),
    {product:0,metrics:0,latest:0});
  const shops = [financialOnly,countsOnly,product];
  assert.deepEqual(scope(shops,{sync:'never'}).rows,[financialOnly]);
  assert.deepEqual(scope(shops,{sync:'stale'}).rows,[countsOnly]);
  assert.deepEqual(scope(shops,{sort:'sync',direction:'asc'}).rows,[countsOnly,product,financialOnly]);
  const html = renderWebsite(scope(shops),{});
  assert.match(html,/北京时间\n最近同步：2026-11-14 12:00:23\n商品同步：未同步\n指标同步：2026-11-14 12:00:23/);
  assert.match(html,/最近同步：2026-12-15 12:00:00\n商品同步：2026-12-15 12:00:00\n指标同步：2026-11-14 12:00:23/);
  assert.match(html,/最近同步：未同步\n商品同步：未同步\n指标同步：未同步/);
  assert.equal(shopBoard(shops,false,now).stale,1);
});

test('92: whole-second cutoff, latest success, failures, archived sites, sorting and both dashboard links',()=>{
  const cutoff=now-30*86400000;
  const old={...a,summary:{growth:{observedAt:cutoff-1,failedAt:now},sps:{failedAt:now}}};
  const recent={...other,summary:old.summary,productSyncedAt:cutoff};
  const never={...b,boundAt:now,summary:{health:{failedAt:now},funds:{observedAt:'invalid'}}};
  const missing=site('SG','https://missing.invalid',{shelved:true});
  const shops=[never,old,recent,missing];
  assert.deepEqual(shops.map(shop=>syncAge(shop,now+999)),['never','stale','recent','never']);
  assert.equal(syncAge(recent,now+1000),'stale');
  const board=shopBoard(shops,false,now);
  assert.deepEqual([board.active,board.synced,board.stale,board.never],[3,2,1,1]);
  const html=renderWebsite(scope(shops,{},'home'),{});
  for (const [sync,expected] of [['never',never],['stale',old]]) {
    assert.ok(html.includes('href="/tk/shops?sync='+sync+'"'));
    assert.deepEqual(scope(shops,{sync}).rows,[expected]);
    assert.deepEqual(scope(shops,{sync,region:'SG'}).rows,[]);
    assert.ok(renderWebsite(scope(shops,{sync}),{}).includes('value="'+sync+'" selected'));
    assert.equal(scope(shops,{sync},'health').view.sync,undefined);
  }
  assert.deepEqual(scope(shops,{sync:'never',shelved:'1'}).rows,[missing]);
  assert.deepEqual(scope(shops,{sync:'unknown',sort:'sync'}).rows,[recent,old,never]);
  assert.deepEqual(scope(shops,{sort:'sync',direction:'asc'}).rows,[old,recent,never]);
  assert.doesNotMatch(renderWebsite(scope([recent,missing],{},'home'),{}),/shops\?sync=/);
});
