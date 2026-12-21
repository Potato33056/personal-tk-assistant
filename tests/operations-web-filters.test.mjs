import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey,canStartAppeal} from '../src/operations-model.js';
import {sharedHealthShop,healthExportSheets} from '../src/shop-health-model.js';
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

test('93: violation keyword matches official name, remark or exact long store number within the selected sites',()=>{
  const id='90071992547409930001';
  const rows=[{record_id:'one',type:'服务指标',reason:'物流',appeal_status:1,create_time:now-day},
    {record_id:'two',type:'严重违规',reason:'授权',appeal_status:6,create_time:now-12*day}];
  const a=shop(id,{name:'历史名称',remark:'北岸一店',shopCode:'XG-999',violations:rows,
    summary:{identity:{value:{shop_name:'Moon Lake'}}}});
  const b=shop(id,{name:'other',region:'TH',remark:'东区',violations:[rows[0]]});
  const c=shop('201',{name:'Moon Lake 已搁置',shelved:true,violations:[rows[1]]});
  const search=(keyword,options={})=>scope([a,b,c],'violations',{keyword,...options});
  for(const term of ['北岸','   MOON lake  ','moon L','一店']){
    const match=search(term);
    assert.deepEqual(ids(match),['one','two']);
    assert.deepEqual(match.rows.map(row=>row.shop.key),[a.key,a.key]);
    assert.equal(match.allMetrics.violations.length,3);
  }
  assert.equal(search(id).total,3);
  assert.equal(search(id,{shop:id}).total,0);
  assert.deepEqual(ids(search(id,{shop:b.key})),['one']);
  assert.equal(search('北岸',{region:'TH'}).total,0);
  assert.equal(search('北岸',{shop:b.key}).total,0);
  assert.deepEqual(ids(search('北岸',{period:'7'})),['one']);
  assert.deepEqual(ids(search('北岸',{kind:'severe',reason:'授权'})),['two']);
  for(const term of ['历史名称','新加坡','XG-999','北岸一店 Moon Lake','申诉中','已搁置'])
    assert.equal(search(term).total,0,term);
  assert.deepEqual(ids(search('东区')),['one']);
  b.remark='新备注';
  assert.equal(search('东区').total,0);
  assert.equal(search('新备注').total,1);
});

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
  const c=shop('102',{violations:[{record_id:'110'},{record_id:'111',product_id:'555'}],
    penaltyReferences:[{record_id:'110',product_id},{record_id:'111',product_id}]});
  assert.deepEqual(ids(scope([b,c],'violations',{keyword:product_id})),['110']);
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

test('homepage applies the verified AHR threshold only to Thai shops and links to that subset', () => {
  const shops = [shop('200',{score:200,region:'TH'}),shop('missing'),shop('199',{score:199,region:'TH'}),shop('zero',{score:0,region:'TH'}),shop('other',{score:89})];
  const html = renderWebsite(scope(shops,'home',{}), {demo:false,empty:false});
  assert.match(html,/href="\/tk\/health\?kind=low&amp;sort=health_asc">[^]*?<strong>2<\/strong><small>泰国站 AHR 低于 200 · 可判定 3\/5 家/);
  assert.ok(html.includes('href="/tk/violations?days=7"'));
  assert.deepEqual(scope(shops,'health',{kind:'low',sort:'health_asc'}).stores.map(shop=>shop.sellerId),['zero','199']);
});

test('health rows only say no pending when status labels and the complete list are available', () => {
  const store = shop('a', {violations:[{record_id:'one',type:'严重违规',appeal_status_label:'申诉中'}]});
  Object.assign(store.snapshot.violations,{complete:true,total:1});
  const html = () => renderWebsite(scope([store],'health',{}), {demo:false,empty:false});
  assert.match(html(), /data-tone="danger">严重 1<\/span>.*无待处理/);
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

test('dashboard links request deadline order explicitly, deadline windows alone retain creation order', () => {
  const due = (record_id, days, age, can_appeal = true) => ({
    record_id, can_appeal, appeal_deadline:(now + days * day) / 1000, create_time:now - age * day
  });
  const shops = [
    shop('a', {violations:[due('end',30,1), due('expired',0,1), due('third',3,8), due('late',31,1)]}),
    shop('b', {violations:[due('first',1,7), due('blocked',2,1,false)]}),
    shop('c', {ignored:true, violations:[due('ignored',2,1)]})
  ];
  const find = query => ids(scope(shops, 'violations', query));
  assert.deepEqual(find({dueDays:3,sort:'deadline'}), ['first','third']);
  assert.deepEqual(find({dueDays:30,sort:'deadline'}), ['first','third','end']);
  assert.deepEqual(find({dueDays:30,period:7,sort:'deadline'}), ['first','end']);
  assert.deepEqual(find({dueDays:30}), ['end','first','third']);
  assert.deepEqual(find({dueDays:30,period:7}), ['end','first']);
  assert.deepEqual(find({dueDays:31,sort:'deadline'}), ['first','third','end','late']);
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
  assert.equal(view('violations',{period:'3',dueDays:'7'}).dueDays,'7');
  for (const query of [{period:'3',dueDays:'91'}, {period:'abc',dueDays:'-1'}]) {
    const parsed = view('violations', query);
    assert.equal(parsed.period, '');
    assert.equal(parsed.dueDays, '');
  }
});

test('70/72/88: all 42 published regional codes agree across the website, filters and extension workbook',()=>{
  const list=demoShops(now);
  const expected={
    US:[1,6,2,3,5,4], TH:[1,1,1,1,8,5,3,4,5,3], MY:[1,6,2,1,5,3],
    PH:[1,2,8,5,3,4,6,5], VN:[4,8,5,5,4,6,5], SG:[6,3], ID:[6,1,3], GB:[]
  };
  const labels={1:'未申诉',2:'申诉中',3:'申诉成功',4:'申诉失败（无法再次申诉）',
    5:'已过期',6:'无需申诉',8:'申诉失败（可以再次申诉）'};
  const find=appeal=>scope(list,'violations',{appeal});
  for (const s of list) {
    const raw=s.snapshot.violations.records;
    assert.deepEqual(raw.map(r=>r.appeal_status),expected[s.region],s.region);
    const text=expected[s.region].map(code=>labels[code]);
    assert.deepEqual(raw.map(appealLabel),text);
    const sheets=healthExportSheets([sharedHealthShop(s)],'violations');
    assert.deepEqual(sheets[1].data.map(r=>r['申诉状态']),text);
  }
  for(const [code,count] of [[1,9],[2,3],[3,7],[4,5],[5,9],[6,6],[8,3]]){
    const picked=find(labels[code]);
    assert.equal(picked.total,count);
    assert.ok(picked.rows.every(({record})=>record.appeal_status===code));
  }
  assert.equal(find('申诉失败（可再申诉）').total,3);
  assert.equal(find('申诉失败（不可再申诉）').total,5);
  const pending=find('pending');
  assert.equal(pending.total,12);
  assert.equal(pending.metrics.due30.length,12);
  assert.equal(pending.metrics.due3.length,4);
  assert.ok(pending.metrics.due30.every(({record})=>[1,8].includes(record.appeal_status)));
});

test('72: unknown codes, explicit denials, pending review and time boundaries remain distinct',()=>{
  const record=(code,days,allow)=>({record_id:String(code)+'-'+days,appeal_status:code,appeal_deadline:now+days*day,
    ...(allow==null?{}:{can_appeal:allow})});
  const violations=[record(1,30),record(8,3),record(2,1,true),record(4,2,true),record(8,9,false),
    record(0,2),record(7,2),record(3,1),record(5,1),record(6,1),record(1,0),record(1,31),record('1',1)];
  const account=shop('1',{violations});
  const {metrics}=scope([account],'violations',{});
  assert.deepEqual(metrics.due30.map(x=>x.record.record_id),['1-1','8-3','1-30']);
  assert.deepEqual(metrics.due3.map(x=>x.record.record_id),['1-1','8-3']);
  assert.equal(appealLabel({appeal_status:'07'}),'代码 07');
  assert.equal(appealLabel({appeal_status:7}),'代码 7');
  assert.equal(appealLabel({appeal_status:0}),'代码 0');
  assert.equal(appealLabel({appeal_status:8,appeal_status_label:'人工提供的状态'}),'人工提供的状态');
  assert.equal(canStartAppeal({appeal_status:8,appeal_status_label:'申诉成功',can_appeal:true}),false);
  assert.equal(canStartAppeal({appeal_status:1,can_appeal:false}),false);
  assert.equal(canStartAppeal({appeal_status:0,can_appeal:true}),true);
  assert.equal(canStartAppeal({appeal_deadline:now+day}),undefined);
});

test('pending appeals require eligibility and a future deadline and keep explicit permission for code zero', () => {
  const labels = ['未申诉','申诉中','申诉失败（可再申诉）','可再次申诉','申诉失败（不可再申诉）','已过期','申诉成功','无需申诉'];
  const unknown = {record_id:'zero', appeal_status:0, can_appeal:true, appeal_deadline:now + day};
  const shops = [shop('a', {violations:[
    ...labels.map((appeal_status_label, i) => ({record_id:i, appeal_status_label, create_time:now - i * day})),
    unknown, {record_id:'missing'}
  ]})];
  assert.equal(appealLabel(unknown), '代码 0');
  const find = appeal => ids(scope(shops, 'violations', {appeal}));
  assert.deepEqual(find('pending'), ['zero']);
  assert.deepEqual(find('申诉失败（不可再申诉）'), [4]);
  assert.deepEqual(find('代码 0'), ['zero']);
});

test('severe violations exclude negated types, raw codes and matches found only in reasons on both pages', () => {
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

// Exercise the rendered href, URL field allowlist and destination together.
function followCards(shops,query) {
  const source=scope(shops,'health',query);
  const html=renderWebsite(source,{});
  const cards=new Map();
  for(const [,href,label] of html.matchAll(/<a class="ops-panel ops-stat overview-tile"[^>]*href="([^"]+)"[^>]*>\s*<span>.*?<span>([^<]+)<\/span>/g)) {
    const url=new URL(href.replaceAll('&amp;','&'),'https://example.test');
    cards.set(label,websiteScope(shops,readView(url),now));
  }
  assert.equal(cards.size,6);
  return label=>cards.get(label);
}

test('health cards keep a store group distinct from ticket severity, including pending replies and banned stores',()=>{
  const reviews=[{review_id:'r',star_level:1,review_time:now,is_replied:false,can_reply:true}];
  const violations=[{record_id:'v',type:'严重违规',appeal_status:1,appeal_deadline:now+day},
    {record_id:'w',type:'一般违规',appeal_status:1,appeal_deadline:now+day*10}];
  const closed={name:'东岸 & 西岸',status:3,reviews,violations};
  const a=shop('101',closed);
  const shops=[a,shop('102',{...closed,reviews:[]}),shop('103',{...closed,violations:violations.slice(1)}),
    shop('104',{...closed,ignored:true}),shop('105',{...closed,name:'北岸'}),shop('101',{...closed,region:'TH'}),
    shop('106',{...closed,shelved:true})];
  const query={kind:'severe',unreplied:'1',keyword:'东岸 &',region:'SG',index:2};
  const card=followCards(shops,query);
  for(const label of ['违规记录','待处理违规','严重违规','临期申诉','已封店','未回复差评']){
    const result=card(label);
    assert.deepEqual([...new Set(result.rows.map(row=>(row.shop||row).key))],[a.key],label);
    assert.equal(result.view.index,1);
  }
  assert.equal(card('已封店').total,1);
  assert.match(renderWebsite(card('已封店'),{}),/只看有待回复差评的店。只看有严重违规的店/);
  assert.equal(card('未回复差评').total,1);
  assert.deepEqual(ids(card('待处理违规')),['v','w']);
  assert.deepEqual(ids(card('严重违规')),['v']);
  assert.deepEqual(ids(card('临期申诉')),['v']);
  assert.deepEqual(ids(card('违规记录')),['v','w']);
  const history=followCards(shops,{shop:shops.at(-1).key,kind:'severe'});
  assert.deepEqual(history('已封店').rows,[shops.at(-1)]);
  assert.equal(history('已封店').view.shelved,'1');
  assert.equal(history('违规记录').history,true);
  assert.equal(history('临期申诉').total,0);
  for(const key of ['101','gone']){
    const missing=followCards(shops,{shop:key});
    for(const label of ['已封店','临期申诉','未回复差评'])assert.equal(missing(label).total,0);
  }
});

test('unreplied links select only stores with explicit replies pending within 30 days', () => {
  const pending = {review_id:'one',star_level:1,review_time:(now - 30 * day) / 1000, is_replied:false,can_reply:true};
  const replied = {review_id:'two',star_level:2,review_time:now, is_replied:true};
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
  assert.equal(metrics.synced, 7); // Shelved financial history stays on the finance pages.
  assert.equal(metrics.violations.length, 42);
  assert.equal(scope(shops, 'violations').total, 42);
  assert.equal(scope(shops, 'violations', {appeal:'pending'}).total, 12);
  assert.equal(scope(shops, 'violations', {dueDays:30}).total, 12);
  assert.equal(scope(shops, 'violations', {dueDays:3}).total, 4);
  assert.equal(metrics.unreplied.length, 18);
  assert.equal(metrics.reviewStores.size, 6);
  assert.equal(scope(shops, 'health', {unreplied:1}).total, 6);
});
