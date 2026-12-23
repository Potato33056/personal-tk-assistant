import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoShops} from '../operations-service/web-demo.js';
import {demoCatalog} from '../operations-service/web-product-demo.js';
import {catalogView} from '../operations-service/web-product-model.js';
import {readView,websiteScope,pageUrl,punishments,sortBy,violationReasons} from '../operations-service/web-filters.js';
import {reviewOverview,overview,nextOverviewChange} from '../operations-service/web-overview.js';
import {reviewRow,reviewReplyState,shopBoard} from '../operations-service/web-metrics.js';
import {deadlineStamp,deadlineText,riskSeries} from '../operations-service/web-charts.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';
import {summaryTimes} from '../operations-service/web-details.js';
import {pageButtons,when} from '../operations-service/web-table.js';

const now=Date.parse('2026-12-14T16:00:01Z');
test('numbered list buttons stay complete through seven pages and show only the neighbors, first and last thereafter',()=>{
  for(const [index,count,expected] of [
    [1,1,[1]], [2,3,[1,2,3]], [1,7,[1,2,3,4,5,6,7]], [1,8,[1,2,8]],
    [3,11,[1,2,3,4,11]], [4,11,[1,3,4,5,11]], [6,11,[1,5,6,7,11]], [11,11,[1,10,11]],
    [5000,1000000,[1,4999,5000,5001,1000000]]
  ]) {
    const html=pageButtons(index,count);
    assert.deepEqual([...html.matchAll(/data-page-number="(\d+)"/g)].map(m=>Number(m[1])),expected);
    assert.equal(html.match(/aria-current="page"/g)?.length,1);
    assert.ok(html.includes('data-page-number="'+index+'" aria-current="page"'));
    assert.equal(/data-page-prev[^>]*disabled/.test(html),index===1);
    assert.equal(/data-page-next[^>]*disabled/.test(html),index===count);
    assert.equal((html.match(/…/g)||[]).length,expected.filter((n,i)=>n-expected[i-1]>1).length);
  }
});
const day=86400000;
const samples=demoShops(now);
const query=(list,page='home',options={},demo=false)=>websiteScope(list,
  readView(new URL(pageUrl(page,options),'https://example.invalid')),now,{demo});
const site=(key,records,region='VN')=>({key,region,sellerId:'9007199254740993333',name:key,
  snapshot:{violations:{records,complete:true,total:records.length,observedAt:now}}});
const id='9007199254740993214';
const r={record_id:id,create_time:now,can_appeal:true,appeal_deadline:now+1000,appeal_status_label:'未申诉',type:'严重违规'};

function checkedShop() {
  const s=site('single',[],'TH');
  s.snapshot.shop_status=2;
  s.snapshot.score={observedAt:now,value:120};
  s.snapshot.reviews={observedAt:now,complete:true,total:0,records:[],review_count:0,neutral_review_count:0,positive_review_count:0};
  s.summary={deposit:{observedAt:now,value:{deposit_account:{opened:false}}},
    growth:{observedAt:now,value:{novice_status:2,order_limit:100}}};
  return s;
}

test('T01–T04: zeros, shop labels and sync gaps never turn into action links',()=>{
  const s=checkedShop();
  const html=overview(query([s]));
  assert.match(html,/暂无待处理事项/);
  assert.doesNotMatch(html,/去处理|tag=order_limited/);
  assert.match(html,/tag=novice[^>]*>1 家店处于新手期/);
  const partial=site('missing',[],'TH');
  partial.snapshot.score=s.snapshot.score;
  const board=shopBoard([partial],false,now);
  assert.deepEqual([board.normal,board.low,board.knownScores],[null,1,1]);
  assert.match(overview(query([partial])),/部分同步 1 家/);
  partial.snapshot.violations.attempt='failed';
  const mixed=overview(query([s,partial]));
  assert.doesNotMatch(mixed,/暂无待处理事项|去处理/);
  assert.match(mixed,/申诉 1 家、评价 1 家、保证金 1 家/);
  assert.match(mixed,/1 家最近读取失败或不完整/);
  s.snapshot.violations={records:[r],complete:true,total:1,observedAt:now};
  const known=overview(query([s,partial]));
  assert.equal(known.match(/去处理/g)?.length,1);
  assert.match(known,/其中 3 天内截止 1 条/);
  assert.match(known,/待核对 · 申诉 1 家/);
});

test('unconfirmed seller type hides old deposit readings without masking other failures',()=>{
  const s=checkedShop();
  s.depositIssue='seller_type';
  s.summary.funds={observedAt:now,value:{funds:{payouts:[]}}};
  s.summary.deposit={observedAt:now,failedAt:now,value:{deposit_currency:'CNY',deposit_balance:'987',
    deposit_account:{opened:true,enough:false,margin_payable_amount:'25'}}};
  const board=overview(query([s]));
  assert.match(board,/部分同步 0 家/);
  assert.match(board,/待核对 · 保证金 1 家/);
  for(const output of [board,summaryTimes(s)]){
    assert.match(output,/店铺类型待确认/);
    assert.doesNotMatch(output,/本土店无需缴纳保证金|要补缴|987\.00|读取失败|沿用上次/);
  }
  s.summary.funds.failedAt=now;
  assert.match(overview(query([s])),/1 家最近读取失败或不完整/);
  delete s.summary.funds.failedAt;
  s.sellerType=1;
  for(const [issue,label] of [['denied',/保证金权限不足/],['request',/保证金请求失败/]]){
    s.depositIssue=issue;
    for(const output of [overview(query([s])),summaryTimes(s)]){
      assert.match(output,label);
      assert.match(output,/沿用上次/);
      assert.doesNotMatch(output,/店铺类型待确认|要补缴/);
    }
  }
  s.sellerType=2;
  assert.match(summaryTimes(s),/本土店无需缴纳保证金/);
  assert.doesNotMatch(summaryTimes(s),/保证金请求失败|沿用上次/);
});

test('T17: an independently retained payout can go stale without a failed attempt',()=>{
  const s=checkedShop();
  s.sellerType=2;
  s.summary.deposit={failedAt:now};
  s.summary.funds={observedAt:now,fieldObservedAt:{payouts:now-30*day},value:{funds:{payouts:[]}}};
  const scope=query([s]);
  assert.match(overview(scope),/部分同步 0 家/);
  assert.doesNotMatch(overview(scope),/保证金 1 家|最近读取失败或不完整/);
  for(const sellerType of [undefined,1]){
    const board=overview(query([{...s,sellerType}]));
    assert.match(board,/部分同步 1 家/);
    assert.match(board,/1 家最近读取失败或不完整/);
    assert.doesNotMatch(board,/本土店无需缴纳保证金/);
  }
  assert.equal(nextOverviewChange(scope),now+1);
  const after=overview({...scope,now:now+1});
  assert.match(after,/部分同步 1 家/);
  assert.doesNotMatch(after,/最近读取失败或不完整/);
});

test('T08: an open dashboard moves the same ticket through 30 days, 3 days and expiry without a new read',()=>{
  const s=checkedShop(), at=now+30*day+1;
  s.snapshot.violations={records:[{...r,appeal_deadline:at}],complete:true,total:1,observedAt:now};
  const view=query([s]).view;
  const before=t=>websiteScope([s],view,t);
  assert.equal(nextOverviewChange(before(now)),at-30*day);
  assert.match(overview(before(now)),/截止时间在 30 天以后/);
  assert.equal(nextOverviewChange(before(at-30*day)),at-3*day);
  assert.doesNotMatch(overview(before(at-30*day)),/overview-task urgent/);
  assert.equal(nextOverviewChange(before(at-3*day)),at);
  assert.match(overview(before(at-3*day)),/overview-task urgent/);
  assert.doesNotMatch(overview(before(at)),/去处理/);
  assert.equal(nextOverviewChange(before(at)),now+30*day+1000);
  const stale=before(now+30*day+1000);
  assert.equal(nextOverviewChange(stale),Infinity);
  assert.match(overview(stale),/1 家店超过 30 天没更新数据/);
  assert.equal(nextOverviewChange(query([checkedShop()])),now+30*day+1);
  s.snapshot.violations.records.push({...r,record_id:'other'});
  s.snapshot.violations.total=2;
  const html=overview(query([s]));
  assert.match(html,/全部可申诉 2 条/);
  assert.equal(html.match(/去处理/g)?.length,1);
});

test('an incomplete or failed empty review page cannot confirm a zero on either screen',()=>{
  for(const fields of [{complete:false},{attempt:'failed'},{observedAt:now-31*day},{total:null}]){
    const s=checkedShop();
    Object.assign(s.snapshot.reviews,fields);
    assert.equal(reviewOverview(query([s])).count,null);
    assert.match(renderWebsite(query([s],'health'),{demo:false,empty:false}),/data-shop-reviews="single"[^>]*>— \/ —</);
  }
});

test('T15: the home risk count distinguishes zero known hits from unchecked listings',()=>{
  const s=checkedShop();
  s.productRisk={live:0,penalized:0,detected:1,removed:0,coverage:{checked:1,total:2,complete:true}};
  assert.match(overview(query([s])),/在售风险商品[^]*?<strong>0<\/strong><small>在售已检 1\/2 件 · 未检 1 件[^<]*仅计已知范围/);
});

test('79/92: an empty shelf differs from a filter hiding existing shelf history',()=>{
  const shelf=(shops,options={})=>renderWebsite(query(shops,'shops',{shelved:'1',...options}),{demo:false,empty:false});
  const active=samples.filter(s=>!s.shelved);
  assert.match(shelf(active),/还没有已搁置的店铺/);
  assert.match(shelf(samples,{keyword:'no-such-shop'}),/没有符合筛选条件的已搁置店铺/);
  assert.match(shelf(samples,{shop:'absent'}),/该店铺已不在当前范围内/);
  assert.doesNotMatch(shelf(samples),/没有符合筛选条件的已搁置店铺|还没有已搁置/);
});

test('100–102 and 120–122: current fields drive the labels even without sample flags, while missing fields and ACCU stay separate',()=>{
  const board=shopBoard(samples,true,now);
  assert.deepEqual([board.active,board.shelved,board.synced,board.normal,board.second,board.novice,board.low,board.attention],[7,1,7,5,1,2,1,2]);
  for(const [tag,total] of Object.entries({second_review:1,normal:5,accu:1,order_limited:1,novice:2,attention:2,banned:1})) {
    assert.equal(query(samples,'shops',{tag},true).total,total,tag);
  }
  const account=samples.map(({sample,...s})=>s);
  assert.deepEqual(shopBoard(account,false,now),board);
  for (const tag of ['second_review','normal','order_limited','novice','graduated','attention','banned']) {
    assert.deepEqual(query(account,'shops',{tag}).rows.map(s=>s.key),query(samples,'shops',{tag},true).rows.map(s=>s.key));
  }
  assert.equal(query(samples,'shops',{tag:'accu'}).total,0);
  const missing=samples.map(({key,region,sample})=>({key,region,sample}));
  const unknown=shopBoard(missing);
  assert.deepEqual([unknown.normal,unknown.novice,unknown.second,unknown.limited],[null,null,null,null]);
  for (const tag of ['second_review','normal','accu','novice']) assert.equal(query(missing,'shops',{tag}).total,0);
  assert.match(overview(query(samples,'home',{},true)),/最近一条剩不到 1 天/);
  assert.doesNotMatch(overview(query(missing)),/2 家处于新手期/);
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
  const bar=html.match(/<section class="[^"]*\bops-metrics\b[^"]*"[^>]*>(.*?)<\/section>/s)?.[1]||'';
  const cards=[...bar.matchAll(/<strong>([^<]*)<\/strong>/g)].map(m=>m[1]);
  assert.equal((bar.match(/class="ops-panel ops-stat overview-tile"/g)||[]).length,cards.length);
  const tabs=[...html.matchAll(/data-quick-filter="kind"[^>]*>([^<]*)<\/button>/g)].map(m=>m[1]);
  return {cards,tabs,html,scope};
}

test('123: shop and unreplied filter both groups, severity only narrows the current health list and cards',()=>{
  for(const [opts,all,severe,shown,records] of [
    [{},7,3,7,42], [{unreplied:'1'},6,3,6,40], [{kind:'severe'},7,3,3,21],
    [{shop:'demo-MY'},1,1,1,6], [{shop:'demo-TH'},1,0,1,10],
    [{shop:'demo-TH',kind:'severe'},1,0,0,0], [{shop:'demo-GB'},0,0,0,0],
    [{shop:'demo-US',unreplied:'1',kind:'severe'},1,0,0,0], [{unreplied:'1',kind:'severe'},6,3,3,21],
    [{shop:'demo-SG',unreplied:'1'},0,0,0,0]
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

test('89/123: health quick options remain outside the additional filters and preserve the active criteria',()=>{
  const {html}=readCounters(samples,'health',{unreplied:'1',kind:'severe'});
  assert.match(html,/web-health-main[\s\S]*name="unreplied" [^>]*checked[\s\S]*data-shop-trigger[\s\S]*id="health-options" hidden/);
  assert.match(html,/只看近 30 天有未回复且可回复差评的店，点「详情」/);
  const {html:chosen,scope}=readCounters(samples,'health',{keyword:'EX-US',region:'US',sort:'latest'});
  assert.match(chosen,/aria-controls="health-options" aria-expanded="true">更多筛选 \(2\)/);
  assert.match(chosen,/>6 条<\/a>/);
  assert.match(chosen,/差评率 0\.9% · 待回复 1/);
  scope.healthMore=false;
  assert.match(renderWebsite(scope,{demo:true,empty:false}),/aria-expanded="false">更多筛选 \(2\)/);
  assert.match(readCounters(samples,'health',{shop:'demo-ID'}).html,/<b>暂无<\/b>/);
  const actual=readCounters([{region:'ID',key:'no-snapshot'}],'health',{}).html;
  assert.doesNotMatch(actual,/暂无<\/b>|— 条<\/a>|商责差评率 0%/);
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
    assert.deepEqual(result.cards,['42','12','5','4']);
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

test('68/77/104/123: the published health card and the shop row use separate display rates',()=>{
  const scope=(filter,list=samples,demo=true)=>query(list,'health',filter,demo);
  const card=(...args)=>reviewOverview(scope(...args));
  for(const [filter,count,total,unread,rate] of [
    [{},40,1183,18,'3.4%'],[{unreplied:'1'},39,1053,18,'3.7%'],
    [{kind:'severe'},23,355,13,'6.5%'],[{kind:'severe',unreplied:'1'},23,355,13,'6.5%']
  ]) {
    assert.deepEqual(card(filter),{count,total,unread,rate});
    assert.equal(card(filter,[...samples].reverse()).rate,rate);
    assert.equal(card(filter,samples,false).rate,null);
  }
  for(const [region,head,line] of [['SG','0.8','0.4'],['US','1.5','0.9'],['MY','4.2','4.2'],
    ['TH','3.4','3.1'],['PH','6','5.8'],['VN','10.7','10.7'],['ID','5.6','5.6']]){
    const opts={shop:'demo-'+region};
    assert.equal(card(opts).rate,head+'%',region);
    const {html}=readCounters(samples,'health',opts);
    const [top,table]=html.split('aria-label="健康与评价"');
    assert.ok(top.includes('差评率 '+head+'%'),region);
    assert.ok(table.includes('差评率 '+line+'%'),region);
    assert.equal(card(opts,samples,false).rate,null);
  }
  assert.equal(card({shop:'demo-GB'}).rate,null);
  assert.equal(card({shop:'demo-SG',unreplied:'1'}).rate,null);
  // The public demo computes totals before division, even in a subset
  // without a preset label. SG + US is 7/542, not the mean of two rates.
  assert.equal(card({},samples.slice(0,2)).rate,'1.3%');
  for(let mask=1;mask<128;mask++){
    const batch=samples.slice(0,7).filter((_,i)=>mask & 1<<i);
    const count=batch.reduce((sum,s)=>sum+s.snapshot.reviews.records.length,0);
    const total=batch.reduce((sum,s)=>sum+s.sample.total,0);
    assert.equal(card({},batch).rate,Number((count*100/total).toFixed(1))+'%');
    assert.equal(card({},batch,false).rate,null);
  }
  for(const mutate of [
    s=>{s.key='other';}, s=>{s.sample.total+=1;}, s=>{s.snapshot.reviews.records=[];},
    s=>{s.snapshot.reviews.complete=false;},s=>{s.ignored=true;},s=>{s.basic_negative_review_rate=0;},
    s=>{s.snapshot.reviews.attempt='failed';}
  ]) {
    const edited=structuredClone(samples);
    mutate(edited.find(s=>s.region==='US'));
    assert.equal(card({},edited).rate,null);
    assert.equal(card({shop:'demo-US'},edited).rate,null);
  }
});

test('68/104/123: a website row prefers a reported merchant rate including zero, without changing either aggregate',()=>{
  const sg=site('a',[],'SG'),th=site('b',[],'TH');
  for(const s of [sg,th]){
    s.snapshot.reviews={records:[{review_id:'same',star_level:1,review_time:now-1000,is_replied:false,can_reply:true}],
      total:801,review_count:47,complete:true,attempt:'complete',neutral_review_count:6,positive_review_count:40};
    s.basic_negative_review_rate=.012;
  }
  sg.snapshot.stats={attempt:'complete',value:{total_rate:0}};
  th.snapshot.stats={attempt:'failed',value:{total_rate:.0325}};
  assert.equal(reviewRow(sg,1).rate,'0%');
  assert.equal(reviewRow(sg,1).source,'商责差评率');
  assert.equal(reviewRow(th,1).rate,'3.3%');
  const {html}=readCounters([sg,th],'health',{});
  assert.match(html,/1 \/ 47/);
  assert.match(html,/商责差评率 0% · 待回复 1/);
  assert.match(html,/商责差评率 3\.3% · 待回复 1/);
  assert.match(html,/商责差评率沿用上次数据/);
  assert.doesNotMatch(html,/801|1\.2%/);
  for(const page of ['home','health']){
    const result=reviewOverview(query([sg,th],page));
    assert.deepEqual(result,{unread:2,count:2,total:null,rate:null});
  }
  for(const missing of [null,undefined,'',false,NaN,-1,Infinity]){
    sg.snapshot.stats.value.total_rate=missing;
    assert.equal(reviewRow(sg,1).rate,'1.2%');
    assert.equal(reviewRow(sg,1).source,'普通差评率');
  }
  sg.basic_negative_review_rate='0';
  assert.equal(reviewRow(sg,1).rate,'0%');
  assert.match(readCounters([sg],'health').html,/普通差评率 0% · 待回复 1/);
  delete sg.basic_negative_review_rate;
  assert.equal(reviewRow(sg,1).rate,null);
  assert.equal(reviewRow(sg,0).total,null);
  sg.snapshot.reviews.attempt='failed';
  assert.equal(reviewRow(sg,1).staleCount,true);
  assert.equal(reviewOverview(query([sg,th])).total,null);
  sg.snapshot.reviews.attempt='complete';
  sg.snapshot.reviews.records[0].review_time=now-31*day;
  assert.equal(reviewOverview(query([sg,th])).total,null);
  sg.snapshot.reviews.records[0].review_time=now-1000;
  delete sg.snapshot.reviews.review_count;
  assert.equal(reviewRow(sg,1).total,null);
  assert.equal(reviewOverview(query([sg,th])).total,null);
});

test('68/77/104/123: ordinary rate divides selected window totals before paging, independently of merchant fault',()=>{
  const source=Array.from({length:21},(_,i)=>{
    const shop=site(String(i),i===20?[{...r,type:'严重违规'}]:[],i===20?'SG':'TH');
    shop.sellerId='seller-'+i;
    shop.snapshot.stats={value:{total_rate:0}};
    shop.snapshot.reviews={records:[{review_id:'same',star_level:2,review_time:now-day,is_replied:i!==20,can_reply:true}],
      observedAt:now,total:3098,review_count:i===20?80:1,complete:true,attempt:'complete',
      neutral_review_count:0,positive_review_count:i===20?79:0};
    return shop;
  });
  const read=(options={},page='health')=>reviewOverview(query(source,page,options));
  assert.deepEqual(read(),{unread:1,count:21,total:100,rate:'21%'});
  assert.deepEqual(read({index:2}),read());
  assert.deepEqual(read({},'home'),read());
  assert.equal(read({region:'TH'}).rate,'100%');
  assert.equal(read({unreplied:'1'}).rate,'1.3%');
  assert.equal(read({shop:'20'}).rate,'1.3%');
  assert.match(overview(query(source,'home')), /差评 21 \/ 评价 100/);
  source[0].shelved=true;
  assert.equal(read().rate,'20.2%');
  source[1].snapshot.reviews.attempt='partial';
  assert.equal(read().rate,null);
  assert.equal(read({unreplied:'1'}).rate,'1.3%');
  source[20].snapshot.reviews.records[0].review_time=now-30*day-1;
  assert.equal(read({shop:'20'}).rate,null);
});

test('100,102,118–122: official sample labels do not follow the presence of a daily numeric quota',()=>{
  const tags=tag=>query(samples,'shops',{tag},true).rows.map(shop=>shop.region).sort();
  assert.deepEqual(tags('normal'),['ID','MY','SG','TH','US']);
  assert.deepEqual(tags('novice'),['ID','MY']);
  assert.deepEqual(tags('graduated'),['PH','SG','TH','US','VN']);
  assert.deepEqual(tags('order_limited'),['PH']);
  assert.deepEqual(tags('accu'),['US']);
  assert.deepEqual(tags('second_review'),['PH']);
  assert.deepEqual(tags('banned'),['VN']);
  assert.deepEqual(query(samples,'shops',{tag:'graduated'}).rows.map(s=>s.region).sort(),tags('graduated'));
  const result=readCounters(samples,'shops',{shop:'demo-ID'});
  assert.deepEqual(result.cards,['7','265','7','2']);
  assert.match(result.html,/每日上限 200 单/);
  assert.match(result.html,/data-shop-tip="成长额度 · 每日上限 200 单"[^>]*><span [^>]*data-tone="neutral">每日上限 200</);
  assert.match(readCounters(samples,'shops',{shop:'demo-MY'}).html,/data-shop-tip="成长额度 · 每日上限 20 单"[^>]*><span [^>]*data-tone="neutral">每日上限 20</);
  assert.equal(result.scope.metrics.active,1);
  assert.deepEqual(samples.slice(0,7).map(s=>s.summary.sps?.value.sps_score),[4.8,4.6,3.8,4.1,3.5,2.7,undefined]);
  assert.match(overview(query(samples,'home',{},true)),/tag=novice">2 家店处于新手期.*tag=order_limited">1 家店有二审限单记录/);
});

test('79/87: the archived GB example keeps an independent shelf date and scores outside active totals',()=>{
  const sample=readCounters(samples,'shops',{shelved:'1'});
  const [gb]=sample.scope.rows;
  assert.equal(sample.scope.rows.length,1);
  assert.equal(gb.region,'GB');
  assert.deepEqual(sample.cards,['7','265','7','2']);
  assert.match(sample.html,/搁置于 2026-12-03 16:20:00（北京时间）/);
  assert.match(sample.html,/>已搁置<.*已出村/);
  assert.match(sample.html,/>133</);
  assert.match(sample.html,/>4\.3</);
  assert.match(sample.html,/>93</);
  const sampleDate=at=>demoShops(Date.parse(at)).find(s=>s.region==='GB').shelvedAt;
  const beijingMidnight=sampleDate('2026-12-14T16:00:00Z');
  assert.equal(beijingMidnight,gb.shelvedAt);
  assert.equal(sampleDate('2026-12-14T15:59:59Z'),beijingMidnight-day);
});

test('105/159/167: risk card and inventory agree on active and removed risks, detections and live penalties',()=>{
  const shops=demoShops(now);
  const catalog=demoCatalog(shops,now);
  for(const s of shops)s.productRisk=catalog.riskBySite.get(s.key);
  const card=(view={},rows=shops)=>overview(query(rows,'home',view,true)).match(/在售风险商品[^]*?<strong>([^<]*)<\/strong><small>([^<]*)<\/small>/).slice(1);
  assert.deepEqual(card(),['12','已下架 4 件 · 已检测 219 件 · 在售中已判罚 7 件']);
  for(const s of shops.filter(s=>!s.shelved)){
    const t=catalogView(catalog,{page:'products',shop:s.key}).totals;
    assert.deepEqual(card({region:s.region}),[String(t.live),'已下架 '+t.removed+' 件 · 已检测 '+t.detected+' 件 · 在售中已判罚 '+t.penalized+' 件']);
  }
  const [first,second]=shops;
  const legacy={...first,productRisk:{live:2,penalized:1}};
  assert.deepEqual(card({},[legacy]),['2','其中已被平台判罚 1 件']);
  assert.deepEqual(card({},[{...first,productRisk:null}]),['—','暂无已核实的检测结果']);
  const known={...first,productRisk:{live:1,penalized:0,removed:0,detected:null}};
  const unlisted={...second,productRisk:{live:null,penalized:null,removed:null,detected:3}};
  assert.deepEqual(card({},[known]),['1','已下架 0 件 · 已检测 — 件 · 在售中已判罚 0 件']);
  assert.deepEqual(card({},[unlisted]),['—','已下架 — 件 · 已检测 3 件']);
  assert.deepEqual(card({},[known,unlisted]),['1','已下架 0 件 · 已检测 3 件 · 在售中已判罚 0 件']);
  assert.deepEqual(card({},[known,{...unlisted,shelved:true}]),card({},[known]));
  assert.deepEqual(card({keyword:first.name},[known,unlisted]),card({},[known]));
});

test('105/106/110: the two public seven-day boundaries match the clicked list without rounding signed-in records',()=>{
  const home=readView(new URL('https://example.invalid/tk'));
  const list=readView(new URL('https://example.invalid/tk/violations?days=7'));
  for(const [time,count,first,second] of [
    ['17T00:01:00',13,'16 19:12','16 15:35'],
    ['17T10:05:59',13,'17 05:12','17 01:35'],
    ['17T10:06:00',12,'17 05:12','17 01:35'],
    ['17T11:10:00',12,'17 06:12','17 02:35'],
    ['17T13:26:59',12,'17 08:12','17 04:35'],
    ['17T13:27:00',11,'17 08:12','17 04:35'],
    ['17T20:10:00',11,'17 15:12','17 11:35'],
    ['17T23:59:59',11,'17 18:12','17 14:35'],
    ['18T00:01:00',13,'17 19:12','17 15:35']
  ]){
    const at=Date.parse('2026-12-'+time+'+08:00'),examples=demoShops(at);
    const series=riskSeries(websiteScope(examples,home,at,{demo:true}));
    const page=websiteScope(examples,list,at,{demo:true});
    const ids=rows=>rows.map(r=>r.record.record_id);
    assert.equal(series.week.length,count,time);
    assert.deepEqual(ids(page.rows),ids(series.week));
    assert.equal(ids(page.rows).at(-1),({11:'V-TH-3',12:'V-PH-1',13:'V-ID-1'})[count]);
    for(const [i,stamp] of [first,second].entries())assert.equal(series.recent[i].record.create_time,
      Date.parse('2026-12-'+stamp.replace(' ','T')+':00+08:00'));
    if(time==='17T10:05:59'||time==='17T13:26:59'){
      assert.equal(riskSeries(websiteScope(examples,home,at)).week.length,count-1);
      assert.equal(websiteScope(examples,list,at).total,count-1);
    }
  }
});

test('105–110/123/126: demo charts, recent records and shop drill-downs share the observed distribution',()=>{
  const series=riskSeries(query(samples,'home',{},true));
  assert.equal(series.week.length,13);
  assert.deepEqual(Object.fromEntries(series.categories),{严重违规:5,订单履约:9,政策合规:19,服务指标:8,其他:1});
  assert.deepEqual(Object.fromEntries(series.penalties),{违规扣分:27,商品冻结:15,降曝光:8,仅通知:4,商品下架:3,限单:2,
    资金提现冻结:2,其他处罚:2,联盟取消:2,'关店/店铺暂停':1});
  assert.deepEqual(series.recent.map(row=>row.shop.region),['TH','MY','ID','US','TH','MY']);
  const result=readCounters(samples,'violations',{shop:'demo-MY',period:'7'});
  assert.equal(result.scope.total,2);
  assert.deepEqual(result.cards,['42','12','5','4']);
  assert.match(result.html,/发品受限/);
  assert.deepEqual(query(samples,'violations',{punishment:'限单'},true).rows.map(row=>row.shop.region),['MY','PH']);
  for(const [region,n,pending,severe,due,unreplied,closed] of [
    ['SG',2,0,0,0,0,0],['US',6,1,0,0,1,0],['MY',6,2,1,0,2,0],['TH',10,5,0,2,3,0],
    ['PH',8,2,2,1,5,0],['VN',7,1,2,1,6,1],['ID',3,1,0,0,1,0]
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
  assert.deepEqual(plot.daily.slice(-3).map(d=>d.count),[null,1,2]);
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

test('108, 126: a multi-penalty record appears once for each group and still supports legacy raw text',()=>{
  const one={...r,punishment:'冻结；降曝光；冻结；<img>'};
  assert.deepEqual(punishments(one),['商品冻结','降曝光','其他处罚']);
  const list=[site('s',[one,{...r,record_id:'b',punishment:'冻结；扣分'}])];
  const scope=query(list);
  assert.equal(riskSeries(scope).penalties[0][1],2);
  for(const [punishment,count] of [['冻结',2],['<img>',1],['降曝光',1],['扣分',1],[one.punishment,1],['冻',0]]) {
    assert.equal(query(list,'violations',{punishment}).total,count);
  }
  assert.doesNotMatch(overview(scope),/<img>/);
  assert.match(overview(scope),/&lt;img&gt;/);
});

test('92/112/118/122: shop default, ties, direct sort links, full catalog and metric fallback',()=>{
  const shops=demoShops(now);
  const list=(sort,rows=shops)=>query(rows,'shops',{sort},true).rows.map(s=>s.region);
  assert.deepEqual(list(''),['US','SG','TH','MY','PH','VN','ID']);
  for(const [field,local] of Object.entries({count:'links',health:'health',deposit:'deposit',sps:'sps'})){
    for(const direction of ['asc','desc']){
      assert.deepEqual(list(field+'_'+direction),query(shops,'shops',{sort:local,direction},true).rows.map(s=>s.region));
    }
  }
  assert.deepEqual(list('count_asc'),['ID','SG','MY','PH','TH','VN','US']);
  assert.deepEqual(list('sps_desc').at(-1),'ID');
  assert.deepEqual(list('health_asc').at(-1),'ID');
  const vn=shops.find(s=>s.region==='VN');
  assert.equal(vn.summary.count.value.count,57);
  assert.equal(vn.productSyncedAt,null);
  assert.equal(vn.metricsSyncedAt,Math.floor(now/60000)*60000-184*60000);
  const more=shops.filter(s=>['SG','US','TH'].includes(s.region));
  for (const s of more) {
    s.summary.count.value.count=0;
    s.summary.deposit={observedAt:now,value:{deposit_balance:s.region==='TH'?'100':'10',
      deposit_currency:s.region==='TH'?'THB':'USD'}};
  }
  assert.deepEqual(list('deposit_desc',more),['US','SG','TH']);
  assert.deepEqual(list('deposit_asc',more),['TH','US','SG']);
  assert.deepEqual(list('count_asc',more),['US','SG','TH']);
  for (const s of more) s.metricsSyncedAt=now;
  assert.deepEqual(list('',more),['SG','TH','US']);
  assert.deepEqual(list('count_desc',[...more].reverse()),['SG','TH','US']);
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

test('89,123: all eight public health sort links, with the basic rate as the second review key',()=>{
  for(const [sort,expected] of Object.entries({
    health_desc:'SG US MY TH PH VN ID',health_asc:'VN PH TH MY US SG ID',
    reviews_desc:'PH TH VN US MY ID SG',reviews_asc:'SG ID MY US VN TH PH',
    violations_desc:'TH PH VN US MY ID SG',violations_asc:'SG ID US MY VN PH TH',
    latest_desc:'TH MY ID US PH VN SG',latest_asc:'SG VN PH US ID MY TH'
  })) {
    const result=query(samples,'health',{sort},true);
    assert.equal(result.rows.map(s=>s.region).join(' '),expected,sort);
    const [field,direction]=sort.split('_');
    assert.deepEqual(result.rows,query(samples,'health',{sort:field,direction},true).rows);
    assert.deepEqual(result.rows,query(samples,'health',result.view,true).rows);
  }
  const pair=structuredClone(samples.filter(s=>['SG','ID'].includes(s.region)));
  pair[0].snapshot.stats={value:{total_rate:0.88}};
  pair[1].snapshot.stats={value:{total_rate:0.01}};
  assert.equal(query(pair,'health',{sort:'reviews_desc'}).rows[0].region,'ID');
  delete pair[1].basic_negative_review_rate;
  assert.equal(query(pair,'health',{sort:'reviews_asc'}).rows[0].region,'ID');
  assert.equal(query(pair,'health',{sort:'reviews_desc'}).rows[0].region,'SG');
  assert.equal(query(samples,'health',{sort:'reviews_asc',unreplied:1,kind:'severe'},true).rows.map(s=>s.region).join(' '),'MY VN PH');
});

test('75/89/121: whitespace around duplicate legacy IDs cannot inflate the shop count or confirm replies',()=>{
  const s=structuredClone(samples[0]);
  const r=s.snapshot.reviews.records[0];
  const repeated=[r,{...r,review_id:' '+r.review_id+' '}];
  s.snapshot.reviews={complete:true,observedAt:now,records:repeated};
  assert.equal(reviewReplyState(s,now),'unknown');
  for(const item of repeated)Object.assign(item,{is_replied:false,can_reply:true,reply_text:''});
  const active=query([s],'health',{unreplied:'1'});
  assert.equal(active.byStore.get(s.key).unreplied.length,1);
  assert.equal(s.snapshot.reviews.records.length,2);
});

test('75,89: a filtered empty list distinguishes all replied, no negatives, no sync and inconclusive readings',()=>{
  const sg=structuredClone(samples[0]);
  const original=sg.snapshot.reviews;
  const text=(shops,more={})=>renderWebsite(query(shops,'health',{unreplied:'1',...more}),{demo:false,empty:false});
  assert.equal(reviewReplyState(sg,now),'replied');
  assert.match(text([sg]),/差评都回复过了/);
  const missing={...sg,key:'missing',snapshot:null};
  assert.match(text([missing]),/尚无可查看的同步记录/);
  for(const inputs of [[sg,missing],[{...sg,ignored:true}],[{...sg,shelved:true}]]){
    assert.doesNotMatch(text(inputs),/差评都回复过了/);
  }
  for(const filter of [{kind:'severe'},{shop:'no-such-site'},{keyword:'never-match'}]){
    assert.doesNotMatch(text([sg],filter),/差评都回复过了/);
  }
  const row=original.records[0];
  for(const update of [{complete:false},{attempt:'partial'},{attempt:'failed'},{error:'HTTP'},{requestFailed:true},
      {observedAt:now-31*day},{observedAt:now+1},{records:[row,row]},{records:[{...row,review_id:''}]},
      {review_count:12,neutral_review_count:3,positive_review_count:4},{records:[{...row,star_level:3}]},
      {records:[{...row,review_time:now+1}]},{records:[{...row,review_time:now-30*day-1}]},
      {records:[{...row,is_replied:null}]},{records:[{...row,is_replied:undefined}]}]) {
    sg.snapshot.reviews={...original,...update};
    assert.equal(reviewReplyState(sg,now),'unknown');
    assert.doesNotMatch(text([sg]),/差评都回复过了/);
    assert.match(text([sg]),/暂时无法确认/);
  }
  sg.snapshot.reviews={...original,records:[{...row,review_time:now-30*day}]};
  assert.equal(reviewReplyState(sg,now),'replied');
  sg.snapshot.reviews={...original,records:[],total:500,review_count:5,neutral_review_count:2,positive_review_count:3};
  assert.equal(reviewReplyState(sg,now),'none');
  assert.match(text([sg]),/近 30 天没有差评/);
});

test('89/104/124: public review dates, rating and reply state match the seven drawers across midnight',()=>{
  // Each line records the observed ratings, the length of the unread prefix
  // and the dates in the second view. The first event moves with the hour.
  const rows=[
    ['SG','1',0,'17:40','12-17 21:40'],
    ['US','121121',1,'16:38','12-17 20:38,12-12 10:46,12-10 19:12,12-08 23:36,12-04 23:12,11-30 16:45'],
    ['MY','1211',2,'15:05','12-17 19:05,12-13 15:35,12-09 21:20,12-06 12:07'],
    ['TH','121121121',3,'14:22','12-17 18:22,12-12 10:12,12-10 20:56,12-07 20:44,12-04 16:35,12-01 20:48,11-29 20:12,11-25 16:45,11-23 09:17'],
    ['PH','12112112112',5,'16:39','12-17 20:39,12-14 22:14,12-10 17:20,12-06 20:01,12-04 10:56,12-02 22:52,11-27 09:25,11-24 08:31,11-23 14:11,11-19 23:33,11-19 21:03'],
    ['VN','12112112',6,'16:55','12-17 20:55,12-12 22:24,12-10 11:46,12-07 21:38,12-04 15:53,11-30 16:18,11-28 14:04,11-26 14:42'],
    ['ID','1',1,'13:33','12-17 17:33']
  ];
  const start=Date.parse('2026-12-17T20:12:59+08:00');
  const end=Date.parse('2026-12-18T00:01:01+08:00');
  const before=demoShops(start),after=demoShops(end);
  for(const [region,ratings,unread,first,dates] of rows) {
    const records=shops=>shops.find(s=>s.region===region).snapshot.reviews.records;
    const a=records(before),b=records(after);
    assert.equal(when(a[0].review_time),'2026-12-17 '+first);
    assert.equal(b.map(r=>when(r.review_time).slice(5)).join(','),dates,region);
    for(const data of [a,b]) {
      assert.equal(data.map(r=>r.star_level).join(''),ratings);
      assert.deepEqual(data.map(r=>r.is_replied),data.map((_,i)=>i>=unread));
      assert.ok(data.every(r=>!!r.reply_text===r.is_replied));
      assert.ok(data.every((r,i)=>r.review_id==='R-'+region+'-'+i));
    }
    assert.ok(b.every((r,i)=>r.review_time-a[i].review_time===(i===0?4*3600000:day)));
  }
  for(const clock of [start,end,Date.parse('2027-01-01T00:00:01+08:00')]){
    const shops=demoShops(clock);
    const view=websiteScope(shops,readView(new URL('https://example.invalid/tk/health?unreplied=1')),clock,{demo:true});
    const full=websiteScope(shops,readView(new URL('https://example.invalid/tk/health')),clock,{demo:true});
    assert.deepEqual([full.total,full.metrics.unreplied.length,full.metrics.negative.length],[7,18,40]);
    assert.deepEqual([view.total,view.metrics.unreplied.length,view.metrics.negative.length],[6,18,39]);
    assert.ok(full.metrics.negative.every(({record})=>record.review_time<=clock && record.review_time>=clock-30*day));
  }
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

test('88/126: list urgency keeps creation order, dashboard urgency uses the nearest deadline',()=>{
  const ticketIds=opts=>query(samples,'violations',opts,true).rows.map(t=>t.record.record_id);
  assert.deepEqual(ticketIds({dueDays:3,sort:'created'}),['V-PH-0','V-TH-2','V-TH-3','V-VN-1']);
  assert.deepEqual(ticketIds({dueDays:3,sort:'created',kind:'severe'}),['V-PH-0','V-VN-1']);
  assert.deepEqual(ticketIds({dueDays:30,sort:'deadline'}).slice(0,4),['V-VN-1','V-TH-2','V-PH-0','V-TH-3']);
  const ascending=query(samples,'violations',{sort:'deadline',direction:'asc'},true);
  const descending=query(samples,'violations',{sort:'deadline',direction:'desc'},true);
  assert.equal(ascending.total,42);
  for(const scope of [ascending,descending]) {
    const times=scope.rows.map(({record})=>record.appeal_deadline);
    assert.ok(times.slice(0,16).every(t=>t>now));
    assert.ok(times.slice(16,36).every(t=>t>0 && t<now));
    assert.deepEqual(times.slice(36),Array(6).fill(null));
    assert.deepEqual(times.slice(16,36),times.slice(16,36).sort((a,b)=>b-a));
    const labels=scope.rows.map(({record})=>deadlineText(record,now));
    assert.equal(labels.filter(t=>t==='申诉已结束').length,21);
    assert.equal(labels.filter(t=>t==='申诉中，等结果').length,3);
    assert.equal(labels.filter(t=>t.startsWith('剩')).length,12);
    assert.equal(labels.filter(t=>!t).length,6);
  }
  assert.deepEqual(ascending.rows.slice(16),descending.rows.slice(16));
  assert.equal(ascending.rows[0].record.record_id,'V-VN-1');
  assert.equal(descending.rows[0].record.record_id,'V-MY-0');
  assert.equal(descending.rows[1].record.record_id,'V-VN-0');
  assert.equal(descending.metrics.due30.length,12);
  assert.equal(descending.metrics.due3.length,4);
});

test('88/101/126: 42 public dates, including closed and absent deadlines, never expose synthetic times',()=>{
  const clock=Date.parse('2026-12-17T20:13:00+08:00');
  const view=websiteScope(demoShops(clock),readView(new URL('https://example.invalid/tk/violations')),clock,{demo:true});
  assert.deepEqual(view.rows.map(({record:r})=>deadlineStamp(r,true).replace('2026-','')),[
    '12-24','12-30','—','12-22','12-21','—','12-19','12-19','—','12-25','12-20','12-23','12-22','12-23',
    '12-22','12-18','12-21','12-14','12-22','—','12-11','12-10','12-23','12-08','12-07','12-05','12-11','12-03',
    '—','12-07','12-05','11-25','11-21','—','11-14','11-10','11-14','11-02','11-03','10-22','10-15','09-27'
  ]);
  const html=renderWebsite(view,{demo:true,empty:false});
  assert.match(html,/<time title="2026-12-24" aria-label="2026-12-24">2026-12-24<\/time><small>剩 7 天/);
  assert.equal(deadlineStamp(r,false),'2026-12-15 00:00');
  assert.equal(deadlineStamp({appeal_deadline:1e20},true),'—');
});

test('88/126: guest deadline dates turn at 04, 07 and 18 Beijing time, only the seven-day total changes',()=>{
  for(const [moment,count,dates] of [
    ['17T03:59:59',10,'17 18 18 19'],['17T04:00:00',10,'18 18 18 19'],
    ['17T06:59:59',10,'18 18 18 19'],['17T07:00:00',10,'18 18 19 19'],
    ['17T17:59:59',10,'18 18 19 19'],['17T18:00:00',11,'18 19 19 20'],
    ['17T23:59:59',11,'18 19 19 20'],['18T00:01:00',10,'18 19 19 20']
  ]) {
    const clock=Date.parse('2026-12-'+moment+'+08:00');
    const data=demoShops(clock);
    const due=options=>websiteScope(data,readView(new URL(pageUrl('violations',options),'https://example.invalid')),clock,{demo:true});
    const week=due({dueDays:7,sort:'deadline'});
    assert.equal(week.total,count,moment);
    assert.equal(week.rows.some(({record:r})=>r.record_id==='V-TH-0'),count===11,moment);
    assert.deepEqual([due({dueDays:1}).total,week.metrics.due3.length,week.metrics.due30.length,
      due({appeal:'pending'}).total],[1,4,12,12],moment);
    const urgent=week.rows.slice(0,4).map(({record})=>record);
    assert.deepEqual(urgent.map(r=>r.record_id),['V-VN-1','V-TH-2','V-PH-0','V-TH-3']);
    assert.equal(urgent.map(r=>deadlineStamp(r,true).slice(-2)).join(' '),dates,moment);
    assert.deepEqual(urgent.map(r=>deadlineText(r,clock,{wholeDays:true})),['剩 1 天','剩 2 天','剩 2 天','剩 3 天']);
  }
});

test('126: a future deadline can be closed, dates use seconds or milliseconds, missing values go last',()=>{
  const items=[
    ['past',now-day], ['open',now+day], ['today',now/1000], ['bad',1e20],
    ['later',(now+2*day)/1000],['none',null],['zero',0]
  ].map(([record_id,appeal_deadline])=>({...r,record_id,appeal_deadline,can_appeal:false,appeal_status:0,
    appeal_status_label:record_id==='later'?'申诉失败（不可再申诉）':null}));
  const list=[site('a',items)];
  for (const direction of ['asc','desc']) {
    const scope=query(list,'violations',{sort:'deadline',direction});
    assert.deepEqual(scope.rows.map(t=>t.record.record_id),[
      ...(direction==='asc'?['open','later']:['later','open']),'today','past','bad','none','zero']);
    assert.deepEqual(scope.metrics.due30,[]);
  }
  assert.equal(deadlineText(items[4],now),'申诉已结束');
  assert.equal(deadlineText(items[1],now),'');
  assert.equal(deadlineText({...items[3],can_appeal:true},now),'');
  assert.equal(deadlineText({...items[5],appeal_status_label:'申诉中'},now),'');
});

test('125/126: exact penalties keep original descriptions searchable without assigning unknown codes',()=>{
  const raw='商品冻结；AHR 违规分：15 分';
  const original={...r,punishment:raw,punishment_types:[0,999]};
  const list=[site('a',[original])];
  assert.deepEqual(punishments(original),['商品冻结','违规扣分']);
  for(const text of ['违规扣分','商品冻结','AHR 违规分：15 分',raw]) {
    const result=readCounters(list,'violations',{punishment:text});
    assert.equal(result.scope.total,1,text);
    assert.ok(result.html.includes('value="'+text+'" selected'),text);
  }
  const unseen={punishment:'AHR 违规分：99 分；未核实文字；关店'};
  assert.deepEqual(punishments(unseen),['违规扣分','关店/店铺暂停','其他处罚']);
  for(const punishment of ['AHR 违规分：99 分','未核实文字','关店',unseen.punishment]){
    assert.equal(query([site('old',[unseen])],'violations',{punishment}).total,1);
  }
  assert.deepEqual(punishments({punishment_types:[0,999]}),[]);
  assert.deepEqual(punishments({punishment:'商品曝光度降低；店铺曝光度降低'}),['降曝光']);
  assert.equal(original.punishment,raw);
  const html=readCounters([site('b',[{...r,punishment:'<img src=x>；每日订单创建数量已受限',reason:'<i>也是文本</i>'}])],'violations').html;
  assert.doesNotMatch(html,/<img src=x>|<i>也是文本/);
  assert.match(html,/data-penalty-tip="&lt;img src=x&gt;；每日订单创建数量已受限"/);
  assert.match(html,/也是文本&lt;\/i&gt;（1）/);
});

test('126: count reasons before record filters, including repeated titles and cross-site records',()=>{
  const full=query(samples,'violations',{},true);
  const severe=query(samples,'violations',{kind:'severe'},true);
  const ranked=violationReasons(full.metrics.violations);
  assert.equal(ranked.length,18);
  assert.equal(ranked[1][1],'侵犯商标（5）');
  assert.deepEqual(violationReasons(severe.metrics.violations),ranked);
  for(const [reason,label] of ranked) {
    const result=query(samples,'violations',{reason},true);
    assert.equal(label,reason+'（'+result.total+'）');
  }
  assert.equal(query(samples,'violations',{keyword:'侵犯商标'},true).total,5);
  assert.equal(query(samples,'violations',{keyword:'服务指标违规'},true).total,8);
  assert.equal(query(samples,'violations',{punishment:'违规扣分'},true).total,27);
  assert.equal(query(samples,'violations',{punishment:'其他处罚'},true).total,2);
  assert.equal(query(samples,'violations',{punishment:'仅通知'},true).total,4);
  const dup={...r,reason:'可见原文'};
  const limited=query([site('a',[dup,dup]),site('b',[dup,{record_id:'missing'}])],'violations');
  assert.deepEqual(violationReasons(limited.metrics.violations),[['可见原文','可见原文（2）']]);
});

test('126: use whole Beijing dates in the list, and keep exact time and unrecognized labels available',()=>{
  const list=[site('a',[r]),site('b',[],'GB')];
  const {html}=readCounters(list,'violations');
  assert.match(html,/title="2026-12-15 00:00"[^>]*>2026-12-15<\/time><small>剩 1 天/);
  assert.match(html,/value="GB"/);
  assert.equal(deadlineText(r,now),'剩不到 1 天');
  const demo=readCounters(samples,'violations');
  const choices=demo.html.match(/<select name="region"[^>]*>(.*?)<\/select>/s)[1];
  assert.deepEqual([...choices.matchAll(/value="([^"]*)"/g)].map(m=>m[1]),['','ID','MY','PH','SG','TH','US','VN']);
  assert.match(demo.html,/申诉失败<small>可以再次申诉/);
  assert.match(demo.html,/申诉失败<small>无法再次申诉/);
  assert.match(readCounters([site('u',[{...r,appeal_status_label:null,appeal_status:0}])],'violations').html,/代码 0/);
});
