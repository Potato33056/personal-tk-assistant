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

test('104 and 123: only complete sample groups supply a rate, merchant-fault stats remain separate',()=>{
  assert.deepEqual(reviewOverview(query(samples,'home',{},true)),{unread:18,count:40,total:1183,rate:'3.4%'});
  assert.equal(reviewOverview(query(samples,'home',{region:'TH'},true)).rate,'3.1%');
  assert.deepEqual(reviewOverview(query(samples)),{unread:18,count:40,total:null,rate:null});
  const empty=site('empty',[]);
  empty.snapshot.stats={value:{total_rate:0.75}};
  assert.deepEqual(reviewOverview(query([empty])),{unread:null,count:null,total:null,rate:null});
  assert.doesNotMatch(overview(query([empty])),/75%|3\.4%|1,183|新手期代码/);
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
  const asc=query(samples,'shops',{sort:'links',direction:'asc'});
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
