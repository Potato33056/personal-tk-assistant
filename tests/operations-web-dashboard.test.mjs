import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoShops} from '../operations-service/web-demo.js';
import {readView,websiteScope,pageUrl,punishments,sortBy} from '../operations-service/web-filters.js';
import {reviewOverview,overview} from '../operations-service/web-overview.js';
import {shopBoard} from '../operations-service/web-metrics.js';
import {deadlineText,riskSeries} from '../operations-service/web-charts.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

const now=Date.parse('2026-12-14T16:00:01Z');
const day=86400000;
const samples=demoShops(now);
const query=(list,page='home',options={},demo=false)=>websiteScope(list,
  readView(new URL(pageUrl(page,options),'https://example.invalid')),now,{demo});
const site=(key,records,region='VN')=>({key,region,sellerId:'9007199254740993333',name:key,
  snapshot:{violations:{records,complete:true,total:records.length,observedAt:now}}});
const id='9007199254740993214';
const r={record_id:id,create_time:now,can_appeal:true,appeal_deadline:now+1000,appeal_status_label:'未申诉',type:'严重违规'};

test('100–102 and 120–122: only explicit demo labels support second-review and graduation counters',()=>{
  const board=shopBoard(samples,true);
  assert.deepEqual([board.active,board.shelved,board.synced,board.normal,board.second,board.novice,board.low,board.attention],[7,1,7,4,1,2,3,3]);
  for(const [tag,total] of Object.entries({second_review:1,normal:4,accu:1,order_limited:2,novice:2,attention:3,banned:1})) {
    assert.equal(query(samples,'shops',{tag},true).total,total,tag);
  }
  const account=shopBoard(samples,false);
  assert.deepEqual([account.normal,account.novice,account.second],[null,null,null]);
  for (const tag of ['second_review','normal','accu','novice']) assert.equal(query(samples,'shops',{tag}).total,0);
  assert.match(overview(query(samples,'home',{},true)),/最近一条剩不到 1 天/);
  assert.doesNotMatch(overview(query(samples)),/2 家处于新手期/);
});

test('114/115/122: the attention card keeps the selected site even for duplicate seller IDs or a missing site',()=>{
  const shops=[site('a / 站&1',[r],'TH'),site('b',[r],'MX')];
  for(const shop of shops)shop.snapshot.shop_status=3;
  const key=shops[0].key;
  for(const input of [{shop:key},{shop:shops[0].sellerId},{shop:'missing'},{region:'TH',shop:key,keyword:'站&1'}]) {
    const scope=query(shops,'shops',input);
    const html=renderWebsite(scope,{demo:false,empty:false});
    const link=[...html.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1].replaceAll('&amp;','&'),'https://example.invalid'))
      .find(url=>url.searchParams.get('tag')==='attention');
    assert.ok(link);
    const view=readView(link);
    assert.equal(view.shop,input.shop);
    assert.equal(view.region,input.region||'');
    assert.equal(view.keyword,input.keyword||'');
    const filtered=websiteScope(shops,view,now);
    assert.deepEqual(filtered.rows.map(row=>row.key),input.shop===key?[key]:[]);
  }
});

function readCounters(list,page,options={},demo=list===samples) {
  const scope=query(list,page,options,demo);
  const html=renderWebsite(scope,{demo,empty:false});
  const cards=[...html.matchAll(/class="ops-stat"[^>]*><span>[^<]*<\/span><strong>([^<]*)<\/strong>/g)].map(m=>m[1]);
  const tabs=[...html.matchAll(/data-quick-filter="kind"[^>]*>([^<]*)<\/button>/g)].map(m=>m[1]);
  return {cards,tabs,html,scope};
}

test('123: shop and unreplied filter both groups, severity only narrows the current health list and cards',()=>{
  for(const [opts,all,severe,shown,records] of [
    [{},7,3,7,42], [{unreplied:'1'},6,3,6,40], [{kind:'severe'},7,3,3,21],
    [{shop:'demo-MY'},1,1,1,6], [{shop:'demo-TH'},1,0,1,10],
    [{shop:'demo-TH',kind:'severe'},1,0,0,0], [{shop:'demo-GB'},0,0,0,0]
  ]) {
    const {scope,tabs,cards,html}=readCounters(samples,'health',opts);
    assert.equal(scope.rows.length,shown,JSON.stringify(opts));
    assert.deepEqual(tabs,['全部店铺 '+all,'有严重违规 '+severe]);
    assert.equal(cards[0],String(records));
    if(!shown) {
      assert.deepEqual(cards,Array(6).fill('0'));
      assert.match(html,/没有符合条件的店铺/);
    }
  }
  const {cards,tabs}=readCounters([{key:'unread',region:'VN'}],'health',{shop:'unread'});
  assert.deepEqual(cards,Array(6).fill('—'));
  assert.deepEqual(tabs,['全部店铺 1','有严重违规 —']);
});

test('122/126: management and violation totals span all authorized sites while rows keep the chosen site',()=>{
  const summary=readCounters(samples,'shops',{shop:'demo-MY',keyword:'EX-MY'});
  assert.equal(summary.scope.total,1);
  assert.deepEqual(summary.cards,readCounters(samples,'shops').cards);
  assert.match(summary.html,/只看[^<]*榕树小铺/);
  for(const [opts,total] of [[{shop:'demo-MY'},6],[{shop:'demo-MY',kind:'severe'},1],[{dueDays:'3'},4],[{kind:'severe'},5]]) {
    const result=readCounters(samples,'violations',opts);
    assert.equal(result.scope.total,total);
    assert.deepEqual(result.tabs,['全部 42','严重违规 5']);
    assert.deepEqual(result.cards,['42','15','5','4']);
    assert.match(result.html,/全部店铺违规概况/);
  }
  const a=site('a',[r,{...r}]), b=site('b',[r]);
  const onOne=readCounters([a,b],'violations',{shop:'a'});
  assert.deepEqual(onOne.tabs,['全部 2','严重违规 2']);
  assert.deepEqual(onOne.cards,['2','2','2','2']);
  assert.equal(onOne.scope.total,1);
  assert.equal(onOne.scope.rows[0].shop,a);
  const history=readCounters([{...b,shelved:true}],'health',{shop:'b'});
  assert.equal(history.scope.total,1);
  assert.equal(history.cards[3],'—');
});

test('104 and 123: only complete sample groups supply a rate, merchant-fault stats remain separate',()=>{
  assert.deepEqual(reviewOverview(query(samples,'home',{},true)),{unread:18,count:40,total:1183,rate:'3.4%'});
  assert.equal(reviewOverview(query(samples,'home',{region:'TH'},true)).rate,'3.1%');
  assert.deepEqual(reviewOverview(query(samples)),{unread:18,count:40,total:null,rate:null});
  const empty=site('empty',[]);
  empty.snapshot.stats={value:{total_rate:0.75}};
  assert.deepEqual(reviewOverview(query([empty])),{unread:null,count:null,total:null,rate:null});
  assert.doesNotMatch(overview(query([empty])),/75%|3\.4%|1,183|新手期代码/);
});

test('100,102,118–122: official sample labels do not follow the presence of a daily numeric quota',()=>{
  const tags=tag=>query(samples,'shops',{tag},true).rows.map(shop=>shop.region).sort();
  assert.deepEqual(tags('normal'),['ID','SG','TH','US']);
  assert.deepEqual(tags('novice'),['ID','MY']);
  assert.deepEqual(tags('graduated'),['PH','SG','TH','US','VN']);
  assert.deepEqual(tags('order_limited'),['MY','PH']);
  assert.deepEqual(tags('accu'),['US']);
  assert.deepEqual(tags('second_review'),['PH']);
  assert.deepEqual(tags('banned'),['VN']);
  assert.deepEqual(query(samples,'shops',{tag:'graduated'}).rows,[]);
  const result=readCounters(samples,'shops',{shop:'demo-ID'});
  assert.deepEqual(result.cards,['7','265','7','3']);
  assert.match(result.html,/每日上限 200 单/);
  assert.equal(result.scope.metrics.active,1);
  assert.deepEqual(samples.slice(0,7).map(s=>s.summary.sps?.value.sps_score),[4.8,4.6,3.8,4.1,3.5,2.7,undefined]);
  assert.match(overview(query(samples,'home',{},true)),/2 家店有限单提示，2 家处于新手期/);
});

test('105–110/123/126: demo charts, recent records and shop drill-downs share the observed distribution',()=>{
  const series=riskSeries(query(samples,'home',{},true));
  assert.equal(series.week.length,12);
  assert.deepEqual(Object.fromEntries(series.categories),{严重违规:5,订单履约:9,政策合规:19,服务指标:8,其他:1});
  assert.deepEqual(Object.fromEntries(series.penalties),{违规扣分:27,商品冻结:15,降曝光:8,仅通知:4,商品下架:3,限单:2,
    资金提现冻结:2,其他处罚:2,联盟取消:2,'关店/店铺暂停':1});
  assert.deepEqual(series.recent.map(row=>row.shop.region),['TH','MY','ID','US','TH','MY']);
  const result=readCounters(samples,'violations',{shop:'demo-MY',period:'7'});
  assert.equal(result.scope.total,2);
  assert.deepEqual(result.cards,['42','15','5','4']);
  assert.match(result.html,/发品受限/);
  assert.deepEqual(query(samples,'violations',{punishment:'限单'},true).rows.map(row=>row.shop.region),['MY','PH']);
  for(const [region,n,pending,severe,due,unreplied,closed] of [
    ['SG',2,0,0,0,0,0],['US',6,2,0,0,1,0],['MY',6,3,1,0,2,0],['TH',10,5,0,2,3,0],
    ['PH',8,3,2,1,5,0],['VN',7,1,2,1,6,1],['ID',3,1,0,0,1,0]
  ]) {
    const {cards}=readCounters(samples,'health',{shop:'demo-'+region});
    assert.deepEqual(cards,[n,pending,severe,due,unreplied,closed].map(String),region);
  }
});

test('105–110: dates use China midnight, partial reports leave gaps and site IDs never collapse',()=>{
  const a=site('a',[r,{...r},{...r,record_id:'yesterday',create_time:now-2000},
    {...r,record_id:'old',create_time:now-30*day},{...r,record_id:'first',create_time:now-29*day}]);
  const b=site('b',[{...r,affected_countries:['US','TH']}]);
  const scope=query([a,b]);
  assert.equal(scope.metrics.due30.length,5);
  const plot=riskSeries(scope);
  assert.deepEqual(plot.daily.slice(-3).map(d=>d.count),[0,1,2]);
  assert.deepEqual(plot.daily[0],{label:'11-16',count:1});
  assert.deepEqual(plot.countries,[['越南',5]]);
  assert.deepEqual(plot.categories,[['严重违规',5]]);
  assert.equal(plot.week.length,3);
  const links=[...overview(scope).matchAll(/class="recent-row" href="([^"]+)"/g)]
    .map(match=>readView(new URL(match[1].replaceAll('&amp;','&'),'https://example.invalid')));
  for(const shop of [a,b]) assert.ok(links.some(view=>view.shop===shop.key && view.keyword===id));
  b.snapshot.violations.total=15;
  assert.equal(riskSeries(query([a,b])).daily[2].count,null);
  assert.match(overview(query([a,b])),/空缺日期待核对/);
  assert.equal(riskSeries(query([site('x',[{...r,create_time:now+10}])])).recent.length,0);
});

test('108, 126: a multi-penalty record appears once for each literal label and still supports legacy raw text',()=>{
  const one={...r,punishment:'冻结；降曝光；冻结；<img>'};
  assert.deepEqual(punishments(one),['冻结','降曝光','<img>']);
  const list=[site('s',[one,{...r,record_id:'b',punishment:'冻结；扣分'}])];
  const scope=query(list);
  assert.equal(riskSeries(scope).penalties[0][1],2);
  for(const [punishment,count] of [['冻结',2],['<img>',1],['降曝光',1],['扣分',1],[one.punishment,1],['冻',0]]) {
    assert.equal(query(list,'violations',{punishment}).total,count);
  }
  assert.doesNotMatch(overview(scope),/<img>/);
  assert.match(overview(scope),/&lt;img&gt;/);
});

test('112: missing values always last, stable ties, sortable health links and explicit deadline direction',()=>{
  const input=[null,7,0,1,undefined,7];
  assert.deepEqual(sortBy(input,x=>x,'asc'),[0,1,7,7,null,undefined]);
  assert.deepEqual(sortBy(input,x=>x,'desc'),[7,7,1,0,null,undefined]);
  assert.deepEqual(query(samples,'shops',{sort:'links',direction:'asc'}).rows.map(shop=>shop.region),
    ['ID','SG','MY','PH','TH','VN','US']);
  const partial=demoShops(now);
  delete partial.find(s=>s.region==='ID').summary.count;
  partial.find(s=>s.region==='PH').summary.count.value.count=0;
  const asc=query(partial,'shops',{sort:'links',direction:'asc'});
  assert.equal(asc.rows[0].region,'PH');
  assert.equal(asc.rows.at(-1).region,'ID');
  const first=query(samples,'violations',{dueDays:3,sort:'deadline',direction:'desc'});
  assert.equal(first.total,4);
  assert.ok(first.rows[0].record.appeal_deadline>first.rows[1].record.appeal_deadline);
  const top=query(samples,'health',{sort:'health_asc'});
  assert.equal(top.rows[0].region,'VN');
});

test('101, 125 and 126: completed, expired, exact boundary and no-deadline cases',()=>{
  for(const [record,expected] of [[r,'剩不到 1 天'],[{...r,appeal_deadline:now},'已过期'],
    [{...r,appeal_deadline:now+day},'剩 1 天'],[{...r,can_appeal:false},''],[{...r,appeal_deadline:null},'']]) {
    assert.equal(deadlineText(record,now),expected);
  }
  const scope=query([site('u',[r,{...r,record_id:2,can_appeal:false,appeal_status_label:'未知'}])],'violations');
  const html=renderWebsite(scope,{demo:false,empty:false});
  assert.equal((html.match(/class="web-urgent"/g)||[]).length,1);
  assert.match(html,/部分记录或申诉状态待核对/);
});
