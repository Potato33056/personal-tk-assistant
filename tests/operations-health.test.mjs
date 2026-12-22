import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey,operationsSnapshot,mergeOperationsSnapshot,violationHealth,accountReviewHealth,accountViolationHealth} from '../src/operations-model.js';
import {demoShops} from '../operations-service/web-demo.js';
import {currentHealthShop,sharedHealthShop,sharedHealthSummary,filterHealthShops,sortHealthShops,shopHealthKey,healthExportSheets,normalizeReviewRecord} from '../src/shop-health-model.js';
import {mountShopHealthWorkspace} from '../src/shop-health-workspace.js';
import {mountOperationsWorkspace} from '../src/operations-workspace.js';

const now=1765000000000;
function fixture(name,origin='https://first.invalid',region='MX'){
  const site={name,origin,region,sellerId:'4400000000000000001'};
  return {...site,key:operationsShopKey(site),boundAt:now-86400000,snapshot:{
    score:{value:0,observedAt:now},
    stats:{value:{total_rate:0,product_count:0},observedAt:now},
    violations:{observedAt:now,complete:true,total:2,records:[
      {record_id:'1',type:name+' 违规',create_time:now/1000},
      {record_id:'2',type:'另一条',create_time:now-60000}
    ]},
    reviews:{observedAt:now,complete:true,total:29,records:[
      {review_id:'r1',star_level:1,review_time:now,is_replied:false,review_text:name+' 差评'}
    ]}
  }};
}

test('shared shops keep zero, partial and missing data distinct and never use all ratings as negatives',()=>{
  const a=fixture('A'),b=fixture('B','https://second.invalid');
  b.snapshot={};
  a.snapshot.violations.attempt='failed';
  const [shop,empty]=[a,b].map(sharedHealthShop);
  assert.equal(shop.latest_violation_time,now);
  assert.equal(shop.health_score,0);
  assert.equal(shop.negative_review_rate,0);
  assert.equal(shop.basic_negative_review_rate,null);
  assert.equal(shop.negative_review_count,1);
  assert.equal(shop.recent_negative_reviews[0].review_image_urls.length,0);
  assert.equal(shop.violationStale,true);
  assert.equal(empty.violation_count,null);
  assert.equal(empty.negative_review_count,null);
  assert.equal(empty.health_score,null);
  const summary=sharedHealthSummary([shop,empty],'negativeReviews');
  assert.equal(summary.coverage,1);
  assert.equal(summary.incomplete,true);
  assert.deepEqual(summary.issues,{product:0,service:null,other:null,total:null});
  assert.equal(Object.fromEntries(sharedHealthSummary([empty],'violations').stats)['违规记录'],null);
  a.snapshot.reviews.records.push({star_level:2},{star_level:3},{star_level:5});
  assert.equal(a.snapshot.reviews.total,29);
  assert.equal(sharedHealthShop(a).negative_review_count,2);
  a.snapshot.reviews.records=[];
  assert.equal(sharedHealthShop(a).negative_review_count,0);
});

test('only complete rating counts travel with the corresponding negative reviews and survive a failed refresh',()=>{
  const site=fixture('A');
  const collect=(stars,finishedAt,complete=true,shopStatus=3)=>{
    const reviews=stars.map((star_level,index)=>normalizeReviewRecord({
      main_review_id:String(index+1),star_level,review_time:now-index*1000,
      user_name:'buyer-private',review_text:star_level>2?'local-only':'negative'
    }));
    const shop=currentHealthShop({...site,shopStatus},{reviews:{reviews,complete}},finishedAt);
    return operationsSnapshot({shop,readStatus:{reviews:{complete,total:stars.length},violations:{complete:false},score:false,stats:false},finishedAt});
  };
  const first=collect([1,2,3,4,5],now);
  assert.equal(first.reviews.review_count,5);
  assert.doesNotMatch(JSON.stringify(first),/buyer-private|local-only/);
  assert.deepEqual(first.reviews.records.map(row=>row.star_level),[1,2]);
  site.snapshot=mergeOperationsSnapshot({},first);
  const partial=collect([1],now+10,false);
  assert.equal(Object.hasOwn(partial.reviews,'review_count'),false);
  assert.equal(Object.hasOwn(partial.reviews,'neutral_review_count'),false);
  assert.equal(sharedHealthShop({...site,snapshot:mergeOperationsSnapshot({},partial)}).positive_review_count,null);
  site.snapshot=mergeOperationsSnapshot(site.snapshot,partial);
  site.snapshot=mergeOperationsSnapshot(site.snapshot,collect([],now-10,true,2));
  const saved=sharedHealthShop(site);
  assert.deepEqual([saved.negative_review_count,saved.neutral_review_count,saved.positive_review_count],[2,1,2]);
  assert.equal(saved.review_count,5);
  assert.equal(saved.reviewStale,true);
  assert.equal(saved.reviewUpdated,now);
  assert.equal(saved.shop_status,3);
  assert.equal(saved.latest_negative_review_time,now);
  const exported=healthExportSheets([saved],'negativeReviews');
  assert.equal(exported[0].data[0]['店铺状态'],'关店');
  assert.equal(exported[0].data[0]['最近差评时间'],now);
  assert.equal(exported[1].data.length,2);
  const legacy=collect([],now+20);
  delete legacy.shop_status;
  delete legacy.reviews.review_count;
  delete legacy.reviews.neutral_review_count;
  delete legacy.reviews.positive_review_count;
  site.snapshot=mergeOperationsSnapshot(site.snapshot,legacy);
  const old=sharedHealthShop(site);
  assert.equal(old.review_count,null);
  assert.deepEqual([old.shop_status,old.negative_review_count,old.neutral_review_count,old.positive_review_count],[3,0,null,null]);
  site.snapshot=mergeOperationsSnapshot(site.snapshot,collect([],now+30,true,2));
  const empty=sharedHealthShop(site);
  assert.equal(empty.review_count,0);
  assert.deepEqual([empty.shop_status,empty.negative_review_count,empty.neutral_review_count,empty.positive_review_count],[2,0,0,0]);
});

test('review_count follows the complete window, not the historical source total or merchant-fault stats',()=>{
  const a={review_id:'one',star_level:2},b={review_id:'two',star_level:1};
  const full={review_count:4,neutral_review_count:1,positive_review_count:1,recent_negative_reviews:[a,b]};
  const collect=(fields,status)=>operationsSnapshot({shop:{...full,...fields},finishedAt:now,
    readStatus:{violations:{complete:true},reviews:{complete:true,total:901,...status},stats:false,score:false}}).reviews;
  assert.equal(collect().review_count,4);
  assert.equal(collect().total,901);
  for(const override of [{review_count:2},{review_count:'4'},{review_count:undefined},{review_count:1001,positive_review_count:998},
    {neutral_review_count:undefined},{positive_review_count:-1},{recent_negative_reviews:[a,a]},
    {recent_negative_reviews:[{...a,star_level:3},b]},{recent_negative_reviews:[{...a,review_id:''},b]}])
    assert.equal(collect(override).review_count,undefined);
  assert.equal(collect({},{requestFailed:true}).review_count,undefined);
  assert.equal(collect({},{complete:false}).review_count,undefined);
});

test('68/77: each site keeps its own ID set, and a trusted ordinary rate needs one complete window per site',()=>{
  const a=fixture('A'),b=fixture('B','https://second.invalid','TH');
  Object.assign(a.snapshot.reviews,{review_count:4,neutral_review_count:1,positive_review_count:2,attempt:'complete'});
  Object.assign(b.snapshot.reviews,{review_count:96,neutral_review_count:1,positive_review_count:94,total:1802});
  const rate=(...shops)=>accountReviewHealth(shops,now)?.basic_negative_review_rate;
  assert.equal(rate(a,b),.02);
  assert.equal(rate(b,a),.02);
  assert.equal(rate(a),.25);
  assert.equal(rate(a,a),undefined);
  assert.equal(rate(),undefined);
  const edge=now-30*86400000;
  a.snapshot.reviews.records[0].review_time=edge;
  assert.equal(rate(a),.25);
  const same=a.snapshot.reviews.records[0];
  for(const changes of [
    {total:9999,review_count:undefined},{review_count:3},{review_count:1001,positive_review_count:999},
    {neutral_review_count:-1,positive_review_count:4},{positive_review_count:'2'},
    {records:[same,{...same,review_id:' r1 '}],review_count:5},
    {requestFailed:true},{error:'read failed'},{attempt:'failed'},{attempt:'partial'},{complete:false},
    {observedAt:edge-1},{observedAt:now+1},{observedAt:null},
    ...[{star_level:4},{review_id:' '},{review_time:0},{review_time:edge-1},{review_time:now+1}].map(row=>({records:[{...same,...row}]}))
  ]) {
    const bad={...a,snapshot:{...a.snapshot,reviews:{...a.snapshot.reviews,...changes}}};
    assert.equal(rate(b,bad),undefined,JSON.stringify(changes));
  }
  a.snapshot.reviews={...a.snapshot.reviews,records:[],review_count:3};
  assert.equal(rate(a),0);
  assert.equal(rate(a,b),1/99);
  Object.assign(a.snapshot.reviews,{review_count:0,neutral_review_count:0,positive_review_count:0});
  assert.equal(rate(a),undefined);
  assert.equal(rate(a,b),1/96);
  const record=sharedHealthShop({...b,...accountReviewHealth([b],now)});
  assert.equal(record.basic_negative_review_rate,1/96);
  assert.equal(record.negative_review_rate,0);
  const row=healthExportSheets([record],'negativeReviews')[0].data[0];
  assert.equal(row['差评率'],'1.0%');
  assert.equal(row['商责差评率'],'0%');
});

test('account totals, base-filtered problems and the keyword or score list have separate scopes',()=>{
  const a=fixture('Alpha'),b=fixture('Beta','https://second.invalid'),c=fixture('Gamma','https://third.invalid');
  a.snapshot.shop_status=2;
  b.snapshot.shop_status=3;
  b.snapshot.score.value=100;
  c.ignored=true;
  for(const [shop,n] of [[a,1],[b,2],[c,9]])shop.snapshot.stats.value={total_count:n+1,product_count:n,other_count:0,service_count:1};
  const rows=[a,b,c].map(sharedHealthShop);
  const base=filterHealthShops(rows);
  assert.deepEqual(filterHealthShops(rows,{ignoreStatus:'all',shopStatus:'normal'}),[rows[0],rows[2]]);
  assert.equal(healthExportSheets([rows[2]],'violations')[0].data[0]['店铺状态'],'-');
  assert.deepEqual(filterHealthShops(rows,{ignoreStatus:'all',shopStatus:'banned'}),[rows[1]]);
  assert.deepEqual(filterHealthShops(base,{minHealthScore:0}),[rows[1]]);
  assert.deepEqual(filterHealthShops(base,{keyword:'Alpha'}),[rows[0]]);
  const violations=sharedHealthSummary(rows,'violations',base);
  assert.equal(violations.statusCoverage,2);
  assert.deepEqual(violations.stats,[['已绑定店铺',3],['有违规店铺',3],['关店',1],['违规记录',6],['跟进中',null]]);
  const summary=sharedHealthSummary(rows,'negativeReviews',base);
  assert.deepEqual(summary.issues,{product:3,service:2,other:0,total:5});
  assert.equal(summary.incomplete,false);
  assert.equal(sharedHealthSummary([{...rows[0],negative_review_stats:null}],'negativeReviews').incomplete,true);
  assert.deepEqual(summary.stats,[['已绑定店铺',3],['差评率',null],['近30天差评',3],['有差评店铺',3],['商品问题',3]]);
  assert.equal(Object.fromEntries(sharedHealthSummary([rows[2]],'violations').stats)['关店'],null);
  assert.equal(Object.fromEntries(sharedHealthSummary([rows[0]],'violations').stats)['关店'],0);
});

test('current shop compares mixed timestamps as instants and keeps the winning timestamp in its original unit',()=>{
  const seconds=now/1000,millis=now-60000;
  for(const dates of [[seconds,millis],[millis,seconds],[seconds,now+5000]]){
    const {snapshot,...context}=fixture('A');
    const shop=currentHealthShop(context,{
      violations:{records:dates.map(create_time=>({create_time}))},
      reviews:{reviews:dates.map(review_time=>({review_time,rating_level:'negative'}))}
    });
    const winner=dates.includes(now+5000)?now+5000:seconds;
    assert.equal(shop.latest_violation_time,winner);
    assert.equal(shop.latest_negative_review_time,winner);
    assert.equal(healthExportSheets([shop],'violations')[0].data[0]['最近违规时间'],winner);
    assert.deepEqual(shop.recent_records.map(record=>record.create_time),dates);
  }
});

test('same seller and region on different origins remain independent in filters, selection and both exports',()=>{
  const a=fixture('A'),b=fixture('B','https://second.invalid'),c=fixture('C','https://first.invalid','TH');
  c.ignored=true;
  b.snapshot.score.value=190;
  b.snapshot.reviews.records[0].is_replied=true;
  const shops=[a,b,c].map(sharedHealthShop);
  assert.deepEqual(shops.map(shopHealthKey),[a.key,b.key,c.key]);
  assert.deepEqual(filterHealthShops(shops,{country:'TH',ignoreStatus:'ignored'}),[shops[2]]);
  assert.deepEqual(filterHealthShops(shops,{mode:'negativeReviews',replyStatus:'replied'}),[shops[1]]);
  assert.deepEqual(filterHealthShops(shops,{minHealthScore:0}),[shops[1]]);
  assert.equal(sortHealthShops(shops,{currentKey:a.key})[0],shops[0]);
  const selected=new Set([b.key,c.key]);
  for(const mode of ['negativeReviews','violations']){
    const [summary,detail]=healthExportSheets(shops,mode,{selected});
    assert.deepEqual(summary.data.map(row=>row['店铺名称']),['B','C']);
    assert.equal(summary.data[0]['近30天差评数'],1);
    assert.equal(summary.data[0]['差评率'],'—');
    assert.equal(detail.data.length,mode==='negativeReviews'?2:4);
    assert.ok(detail.data.every(row=>row['店铺名称']!=='A'));
  }
});

test('current-shop status distinguishes closed, open and unknown without claiming a binding',async()=>{
  for(const [shopStatus,count] of [[3,'1'],[2,'0'],[undefined,'—']]){
    const context={sellerId:'12345',region:'TH',shopStatus};
    const shop=currentHealthShop(context,{},now);
    const panel=mount({epoch:93010+(shopStatus||0),sharedHealth:false,canRead:true,read:async()=>({context,shop,finishedAt:now,warnings:[]})});
    await panel.click('read');
    assert.ok(panel.host.innerHTML.includes('<dt>关店</dt><dd>'+count+'</dd>'));
    assert.ok(panel.host.innerHTML.includes('<dt>已绑定店铺</dt><dd>—</dd>'));
  }
});

function mount(options={}){
  const events={};
  const host={innerHTML:'',isConnected:true,addEventListener:(type,handler)=>{events[type]=handler;}};
  const controller=mountShopHealthWorkspace(host,{sharedHealth:true,epoch:92553,...options});
  return {host,controller,
    click:healthAction=>events.click({target:{closest:()=>({dataset:{healthAction}})}}),
    openShop:healthShop=>events.click({target:{closest:()=>({dataset:{healthShop}})}}),
    search:value=>events.input({target:{value,dataset:{healthFilter:'keyword'}}}),
    selectAll:()=>events.change({target:{checked:true,hasAttribute:name=>name==='data-health-select-all',dataset:{}}}),
    filter:(healthFilter,value)=>events.change({target:{value,matches:selector=>selector==='select',hasAttribute:()=>false,dataset:{healthFilter}}}),
    check:key=>events.change({target:{checked:true,hasAttribute:name=>name==='data-health-select',dataset:{healthSelect:key}}})};
}

test('ordinary review rates only use explicit shop and summary fields, separately from merchant rates and counts',()=>{
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid');
  a.basic_negative_review_rate='0.0045';
  a.snapshot.stats.value.total_rate=.025;
  b.basic_negative_review_rate=0;
  const rows=[a,b].map(sharedHealthShop);
  assert.deepEqual(rows.map(shop=>shop.basic_negative_review_rate),[.0045,0]);
  const rate=summary=>Object.fromEntries(sharedHealthSummary(rows,'negativeReviews',[rows[1]],summary).stats)['差评率'];
  assert.equal(rate({basic_negative_review_rate:.012}),'1.2%');
  assert.equal(rate({basic_negative_review_rate:'0'}),'0%');
  assert.equal(rate({negative_review_rate:.025}),null);
  const [exported]=healthExportSheets(rows,'negativeReviews');
  assert.deepEqual(exported.data.map(row=>[row['差评率'],row['商责差评率']]),[['0.45%','2.5%'],['0%','0%']]);
  a.snapshot.basic_negative_review_rate=.25;
  a.snapshot.stats.value.basic_negative_review_rate=.5;
  for(const value of [undefined,null,'','   ',false,true,[],{},'3%',NaN,Infinity,-.2]){
    a.basic_negative_review_rate=value;
    assert.equal(sharedHealthShop(a).basic_negative_review_rate,null);
    assert.equal(rate(a),null);
  }
});

test('ordinary rate sort keeps missing values last in both directions, ties stable and the current shop pinned',()=>{
  const rows=[null,.02,0,.02,undefined].map((basic_negative_review_rate,i)=>sharedHealthShop({
    ...fixture(String(i),'https://shop-'+i+'.invalid'),basic_negative_review_rate
  }));
  const order=options=>sortHealthShops(rows,{mode:'negativeReviews',...options}).map(shop=>shop.shop_name);
  assert.deepEqual(order(),['1','3','2','0','4']);
  assert.deepEqual(order({direction:'asc'}),['2','1','3','0','4']);
  assert.deepEqual(order({currentKey:shopHealthKey(rows[4])}),['4','1','3','2','0']);
  assert.deepEqual(rows.map(shop=>shop.shop_name),['0','1','2','3','4']);
});

test('the reviews list defaults to ordinary rate even without data and retains explicit sort choices',()=>{
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid');
  b.snapshot.reviews.records.push({review_id:'r2',star_level:2});
  a.snapshot.stats.value.total_rate=.04;
  const panel=mount({mode:'negativeReviews',epoch:92689});
  const show=summary=>panel.controller.setShared({shops:[a,b],summary,healthEnabled:true},{scope:'one'});
  const names=()=>Array.from(panel.host.innerHTML.matchAll(/class="health-shop-title"><strong>([^<]+)<\/strong>/g),m=>m[1]);
  show();
  assert.match(panel.host.innerHTML,/<option value="basic_negative_review_rate" selected>差评率<\/option>/);
  assert.match(panel.host.innerHTML,/差评率 高→低/);
  assert.match(panel.host.innerHTML,/<dt>差评率<\/dt><dd>—<\/dd>/);
  assert.deepEqual(names(),['甲店','乙店']);
  b.basic_negative_review_rate=.001;
  show({basic_negative_review_rate:.05});
  assert.deepEqual(names(),['乙店','甲店']);
  assert.match(panel.host.innerHTML,/<dt>差评率<\/dt><dd>5.0%<\/dd>/);
  assert.match(panel.host.innerHTML,/<b>差评率 0.10%<\/b>/);
  panel.filter('sortBy','negative_review_rate');
  assert.deepEqual(names(),['甲店','乙店']);
  show();
  assert.match(panel.host.innerHTML,/<dt>差评率<\/dt><dd>—<\/dd>/);
  assert.match(panel.host.innerHTML,/商责差评率 高→低/);
  panel.filter('sortBy','negative_review_count');
  assert.deepEqual(names(),['乙店','甲店']);
  assert.match(panel.host.innerHTML,/差评数 高→低/);
});

test('70,71: pending and risk match all seven published sites, independent of deadlines, health scores and appeal permissions',()=>{
  const examples=demoShops(now);
  const rows=examples.map(s=>violationHealth(s.snapshot.violations));
  assert.deepEqual(rows.map(r=>r.actionable_record_count),[0,2,3,5,3,1,1,0]);
  assert.deepEqual(accountViolationHealth(rows),{actionable_record_count:15});
  assert.deepEqual(rows.map(r=>r.health_status),['watch',...Array(6).fill('action_required'),'healthy']);
  assert.equal(accountViolationHealth([]),null);
  assert.equal(accountViolationHealth([...rows,{}]),null);
  const empty={complete:true,records:[],total:0};
  assert.deepEqual(accountViolationHealth([violationHealth(empty)]),{actionable_record_count:0});
  const shop=currentHealthShop({sellerId:'11',region:'TH'},{violations:examples[3].snapshot.violations,score:{score:0}},now);
  assert.equal(shop.actionable_record_count,5);
  assert.equal(shop.health_status,'action_required');
});

test('70,71: stale, truncated, repeated, missing and unknown records never establish an exact total or a healthy badge',()=>{
  const row={record_id:'1',appeal_status:2,can_appeal:false};
  const section={complete:true,records:[row],total:1};
  assert.equal(violationHealth(section).actionable_record_count,1);
  for(const change of [{total:0},{total:undefined},{total:2},{attempt:'partial'},{attempt:'failed'},{complete:false},
    {requestFailed:true},{error:'incomplete'},{records:null},{records:[null]},{records:[{...row,record_id:'  '}]},
    {records:[row,{...row,record_id:' 1 '}],total:2},...[0,7,9,'8.5',true,null,undefined].map(appeal_status=>({records:[{...row,appeal_status}]}))]){
    const violations={...section,...change};
    assert.equal(violationHealth(violations),null,JSON.stringify(change));
  }
  assert.equal(violationHealth(null),null);
});

test('reported summary counts stay independent of selected shops, deadlines and per-shop actionable counts',()=>{
  const raw=fixture('甲店');
  Object.assign(raw.snapshot.violations.records[0],{can_appeal:true,appeal_deadline:now+60000,appeal_status:0,appeal_status_label:''});
  raw.snapshot.actionable_record_count=7;
  const stats=(mode,summary)=>Object.fromEntries(sharedHealthSummary([sharedHealthShop(raw)],mode,[],summary).stats);
  for(const value of [null,undefined,-1,NaN,1.5,'',false]){
    raw.actionable_record_count=value;
    assert.equal(sharedHealthShop(raw).actionable_record_count,null);
    assert.equal(stats('violations',{actionable_record_count:value})['跟进中'],null);
  }
  raw.actionable_record_count=0;
  const [summary,detail]=healthExportSheets([sharedHealthShop(raw)],'violations');
  assert.equal(summary.data[0]['跟进中'],0);
  assert.equal(detail.data[0]['申诉状态'],'0');
  assert.equal(stats('violations')['跟进中'],null);
  const totals={shop_count:81,violated_shop_count:60,banned_shop_count:0,violation_record_count:124,
    actionable_record_count:19,negative_review_shop_count:9,negative_review_count:42,product_count:12};
  assert.deepEqual(stats('violations',totals),{'已绑定店铺':81,'有违规店铺':60,'关店':0,'违规记录':124,'跟进中':19});
  assert.deepEqual(stats('negativeReviews',totals),{'已绑定店铺':81,'差评率':null,'近30天差评':42,'有差评店铺':9,'商品问题':null});
});

test('risk badges require an explicit status on the open shop and only appear in violation details',()=>{
  const shop=fixture('甲店');
  shop.snapshot.health_status='watch';
  const panel=mount({mode:'violations',epoch:92671});
  const render=()=>{
    panel.controller.setShared({shops:[shop],healthEnabled:true},{scope:'one'});
    return panel.host.innerHTML;
  };
  for(const state of [undefined,null,'','unknown','constructor']){
    shop.health_status=state;
    assert.doesNotMatch(render(),/>(暂无违规|需关注|跟进中)<\/span>/);
  }
  for(const [state,label] of [['healthy','暂无违规'],['watch','需关注'],['action_required','跟进中']]){
    shop.health_status=state;
    assert.ok(render().includes('>'+label+'</span>'));
  }
  shop.snapshot.shop_status=3;
  assert.doesNotMatch(render(),/>跟进中<\/span>/);
  assert.match(render(),/>关店<\/span>/);
});

test('only local reviews retain buyer names, including when old responses or read metadata contain extra fields',()=>{
  const review={review_id:'r1',star_level:1,review_text:'差评',user_name:'buyer-private',raw_review:{buyer:'buyer-private'},
    review_image_urls:['https://images.invalid/a',{buyer:'buyer-private'}]};
  const other={review_id:'r2',star_level:4,review_text:'local-only'};
  const shop={shop_id:'1',recent_negative_reviews:[review,other],neutral_review_count:0,positive_review_count:1};
  const payload=operationsSnapshot({shop,readStatus:{violations:{complete:true},reviews:{complete:true,records:[other],raw_review:review}},finishedAt:now});
  assert.doesNotMatch(JSON.stringify(payload),/buyer-private|user_name|raw_review|local-only/);
  assert.equal(payload.reviews.positive_review_count,1);
  assert.deepEqual(payload.reviews.records[0].review_image_urls,['https://images.invalid/a']);
  const legacy=fixture('旧店');
  legacy.snapshot.reviews.records=[{...review,buyer_name:'buyer-private',order_id:{buyer:'buyer-private'},extra:{user:'buyer-private'}},
    other,{review_id:'r3',star_level:[1],review_text:'local-only'}];
  const exported=row=>healthExportSheets([row],'negativeReviews')[1].data;
  assert.equal(exported(shop)[0]['买家'],'buyer-private');
  const shared=sharedHealthShop(legacy);
  assert.doesNotMatch(JSON.stringify(shared),/buyer-private|user_name|raw_review|local-only/);
  assert.deepEqual(shared.recent_negative_reviews[0].review_image_urls,['https://images.invalid/a']);
  assert.doesNotMatch(JSON.stringify(exported(shared)),/buyer-private|local-only/);
  assert.equal(legacy.snapshot.reviews.records[0].buyer_name,'buyer-private');
  assert.equal(exported(shared).length,1);
  assert.equal(exported(shared)[0]['买家'],'-');
});

test('refresh losing a selected shop never widens an export or a write to the remaining shops',async()=>{
  const a=fixture('A'),b=fixture('B','https://second.invalid');
  const files=[],writes=[];
  const panel=mount({download:(_,name)=>files.push(name)});
  const show=shops=>panel.controller.setShared({shops,healthEnabled:true},{scope:'one',ignore:async keys=>writes.push(keys)});
  show([a,b]);
  panel.check(a.key);
  show([b]);
  assert.match(panel.host.innerHTML,/重新勾选/);
  await panel.click('export');
  assert.equal(files.length,0);
  panel.check(b.key);
  await panel.click('export');
  await panel.click('ignore');
  assert.equal(files.length+writes.length,0);
  await panel.click('clear');
  panel.check(b.key);
  await panel.click('export');
  assert.match(files[0],/健康_1店_/);
});

test('refresh retains a disappeared country until the user explicitly changes the filter',async()=>{
  const a=fixture('A'),b=fixture('B','https://second.invalid','TH');
  const files=[];
  const panel=mount({download:(_,name)=>files.push(name)});
  const show=shops=>panel.controller.setShared({shops,healthEnabled:true},{scope:'one'});
  show([a,b]);
  panel.filter('country','TH');
  show([a]);
  assert.match(panel.host.innerHTML,/value="TH" selected>TH（暂无店铺）/);
  await panel.click('export');
  assert.equal(files.length,0);
  panel.filter('country','');
  await panel.click('export');
  assert.match(files[0],/健康_1店_/);
});

test('export and select-all commit the latest keyword without waiting for the debounce',async()=>{
  const a=fixture('测试甲'),b=fixture('测试乙','https://second.invalid');
  const files=[],writes=[];
  const panel=mount({download:(_,name)=>files.push(name)});
  panel.controller.setShared({shops:[a,b],healthEnabled:true},{scope:'one',ignore:async keys=>writes.push(keys)});
  panel.search('不存在');
  await panel.click('export');
  assert.equal(files.length,0);
  panel.search('测试乙');
  await panel.click('export');
  assert.match(files[0],/健康_1店_/);
  panel.search('测试甲');
  panel.selectAll();
  await panel.click('ignore');
  assert.deepEqual(writes,[[a.key]]);
});

test('both XLSX sheets keep filtered source order despite sorting and pinning; selected hidden shops remain in scope',async()=>{
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid','TH'),c=fixture('丙店','https://third.invalid');
  a.snapshot.score.value=150;
  a.snapshot.violations.records[0].record_id='7512300100000000001';
  a.snapshot.reviews.records[0].review_id='7312200100000000001';
  for(const mode of ['violations','negativeReviews']){
    let file;
    const panel=mount({mode,download:blob=>{file=blob;}});
    panel.controller.setShared({shops:[a,b,c],healthEnabled:true,currentShopKey:c.key},{scope:'one'});
    await panel.click('sort');
    panel.filter('country','MX');
    assert.ok(panel.host.innerHTML.indexOf('丙店')<panel.host.innerHTML.indexOf('甲店'));
    async function checkExport(names){
      file=null;
      await panel.click('export');
      const xml=await file.text(); // StoreZipWriter stores each sheet uncompressed.
      const rows=Array.from(xml.matchAll(/<c r="A\d+" t="inlineStr"><is><t xml:space="preserve">([^<]*)<\/t>/g),match=>match[1]);
      const details=mode==='violations'?names.flatMap(name=>[name,name]):names;
      assert.deepEqual(rows,['店铺名称',...names,'店铺名称',...details]);
      const id=mode==='violations'?'7512300100000000001':'7312200100000000001';
      assert.ok(xml.includes('t="inlineStr"><is><t xml:space="preserve">'+id+'</t>'));
    }
    await checkExport(['甲店','丙店']);
    panel.filter('country','');
    panel.check(b.key);
    panel.check(a.key);
    panel.filter('country','MX');
    assert.match(panel.host.innerHTML,/含筛选外 1 家/);
    await checkExport(['甲店','乙店']);
  }
});

test('ignore only acts on explicitly checked keys, restore only acts on ignored shops; account change clears selection and old records',async()=>{
  const a=fixture('测试甲'),b=fixture('测试乙','https://second.invalid');
  const calls=[];
  const actions={scope:'one',ignore:async(keys,ignored)=>{calls.push({keys,ignored});}};
  const {controller,host,click,check}=mount();
  const show=()=>controller.setShared({shops:[a,b],healthEnabled:true},actions);
  show();
  await click('ignore');
  assert.equal(calls.length,0);
  check(b.key);
  await click('ignore');
  b.ignored=true;
  show();
  assert.doesNotMatch(host.innerHTML,/测试乙/);
  const mixed=mount();
  mixed.controller.setShared({shops:[a,b],healthEnabled:true},actions);
  mixed.filter('ignoreStatus','all');
  mixed.check(a.key);
  mixed.check(b.key);
  assert.match(mixed.host.innerHTML,/忽略 \(2\)/);
  assert.doesNotMatch(mixed.host.innerHTML,/data-health-action="sort"|data-health-action="restore"/);
  await mixed.click('restore');
  assert.equal(calls.length,1);
  await mixed.click('ignore');
  assert.deepEqual(calls.pop(),{keys:[a.key,b.key],ignored:true});
  assert.match(mixed.host.innerHTML,/data-health-action="sort"/);
  // Change the actual ignore filter before selecting a row to restore.
  const restored=mount();
  restored.controller.setShared({shops:[b],healthEnabled:true},actions);
  restored.filter('ignoreStatus','ignored');
  assert.match(restored.host.innerHTML,/测试乙/);
  restored.check(b.key);
  assert.match(restored.host.innerHTML,/移除忽略 \(1\)/);
  assert.doesNotMatch(restored.host.innerHTML,/data-health-action="sort"/);
  await restored.click('clear');
  assert.match(restored.host.innerHTML,/data-health-action="sort"/);
  restored.check(b.key);
  await restored.click('restore');
  assert.deepEqual(calls,[{keys:[b.key],ignored:true},{keys:[b.key],ignored:false}]);
  restored.check(b.key);
  restored.controller.setShared({shops:[a],healthEnabled:true},{...actions,scope:'two'});
  assert.doesNotMatch(restored.host.innerHTML,/测试乙|导出 \(1\)/);
  restored.controller.setShared(null,{});
  assert.doesNotMatch(restored.host.innerHTML,/测试甲|测试乙|data-health-sources/);
});

test('16: switching the current shop within one account moves the pin without changing checked shops or open details',async()=>{
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid'),c=fixture('丙店','https://third.invalid');
  c.snapshot.score.value=190;
  c.basic_negative_review_rate=.05;
  for(const mode of ['violations','negativeReviews']){
    const {controller,host,check,openShop}=mount({mode});
    const show=shop=>controller.setShared({healthEnabled:true,shops:[a,b,c],currentShopKey:shop.key},{scope:'one'});
    const rows=()=>host.innerHTML.split('class="toolbar health-shop-row"').slice(1).map(row=>row.split('</button>')[0]);
    show(b);
    assert.match(rows()[0],/乙店[\s\S]*当前店铺/);
    assert.match(host.innerHTML,/<h2>乙店<\/h2>/);
    check(b.key);
    await openShop(c.key);
    show(a);
    const [first,second,third]=rows();
    assert.match(first,/甲店[\s\S]*当前店铺/);
    assert.doesNotMatch(second+third,/当前店铺/);
    assert.match(third,/aria-label="选择乙店 [^"]+" checked/);
    assert.doesNotMatch(first+second,/\bchecked\b/);
    assert.match(second,/aria-current="true"[\s\S]*丙店/);
    assert.match(host.innerHTML,/<h2>丙店<\/h2>/);
    assert.ok(host.innerHTML.includes(mode==='violations'?'丙店 违规':'丙店 差评'));
  }
});

test('both health pages use the shared list and seller key without reading local health on entry or refresh',async()=>{
  const a=fixture('高分店铺'),b=fixture('当前低分店铺','https://second.invalid');
  a.snapshot.score.value=188;
  for(const [index,mode] of ['violations','negativeReviews'].entries()){
    let reads=0;
    const {host,controller,click}=mount({epoch:93020+index,mode,canRead:true,read:async()=>{
      reads++;
      return {shop:{shop_id:'999',region_code:'MX',shop_name:'仅读本店'},finishedAt:now};
    }});
    const show=(shops,currentShopKey)=>controller.setShared({healthEnabled:true,shops,currentShopKey},{scope:'one'});
    show([],b.key);
    assert.match(host.innerHTML,/首次绑定/);
    show([a,b],b.key);
    assert.ok(host.innerHTML.indexOf(b.name)<host.innerHTML.indexOf(a.name));
    assert.match(host.innerHTML,/health-shop-flags">当前店铺/);
    show([a,b],'');
    assert.doesNotMatch(host.innerHTML,/health-shop-flags">当前店铺/);
    assert.equal(reads,0);
    await click('current');
    assert.match(host.innerHTML,/仅读本店/);
    assert.equal(reads,1);
    await click('shared');
    await click('current');
    assert.equal(reads,1);
    await click('read');
    assert.equal(reads,2);
  }
});

test('signed-out merchant health requires an explicit read even when the user can access the seller page',async()=>{
  let reads=0;
  const {host,controller,click}=mount({epoch:93023,canRead:true,read:async()=>{
    reads++;
    return {shop:{shop_id:'999',region_code:'MX',shop_name:'本地店铺'},finishedAt:now};
  }});
  controller.setShared(null,{scope:''});
  assert.match(host.innerHTML,/仅读取当前店铺/);
  assert.equal(reads,0);
  await click('read');
  assert.equal(reads,1);
  assert.match(host.innerHTML,/本地店铺/);
});

test('local merchant read arriving after a shared snapshot never overwrites the active source',async()=>{
  let resolveRead;
  const {host,controller,click}=mount({epoch:93024,canRead:true,read:()=>new Promise(resolve=>{resolveRead=resolve;})});
  const shop=fixture('运营中心店铺');
  const pending=click('read');
  controller.setShared({shops:[shop],healthEnabled:true},{scope:'one'});
  resolveRead({shop:{shop_id:'999',region_code:'MX',shop_name:'仅本店'},finishedAt:now});
  await pending;
  assert.match(host.innerHTML,/运营中心店铺/);
  assert.doesNotMatch(host.innerHTML,/仅本店/);
  await click('current');
  assert.match(host.innerHTML,/仅本店/);
  await click('shared');
  assert.match(host.innerHTML,/运营中心店铺/);
});

test('pending or disabled health statistics keep both merchant views local and opt-in',async()=>{
  for(const [index,mode] of ['violations','negativeReviews'].entries()){
    let reads=0;
    const {host,controller,click}=mount({mode,canRead:true,epoch:94000+index,read:async()=>{
      reads++;
      return {shop:{shop_id:'999',region_code:'MX',shop_name:'手动读取本店'},finishedAt:now};
    }});
    assert.equal(reads,0);
    assert.doesNotMatch(host.innerHTML,/health-filters|health-summary/);
    controller.setShared({healthEnabled:false,shops:[fixture('旧的店铺')]},{scope:'one'});
    assert.equal(reads,0);
    assert.match(host.innerHTML,/仅读取当前店铺/);
    assert.doesNotMatch(host.innerHTML,/旧的店铺|health-filters|health-summary|data-health-action="export"/);
    await click('read');
    assert.equal(reads,1);
    assert.match(host.innerHTML,/手动读取本店/);
    assert.doesNotMatch(host.innerHTML,/旧的店铺|data-health-sources/);
  }
});

test('closing health statistics hides cached rows even if a merchant read finishes late',async()=>{
  let release;
  const {host,controller,click}=mount({canRead:true,epoch:94002,read:()=>new Promise(resolve=>{release=resolve;})});
  const shops=[fixture('共享数据')];
  controller.setShared({healthEnabled:true,shops},{scope:'one'});
  assert.match(host.innerHTML,/共享数据/);
  const pending=click('current');
  controller.setShared({healthEnabled:false,shops},{scope:'one'});
  release({shop:{shop_id:'999',region_code:'MX',shop_name:'过时数据'},finishedAt:now});
  await pending;
  assert.doesNotMatch(host.innerHTML,/共享数据|过时数据|health-summary/);
  assert.match(host.innerHTML,/仅读取当前店铺/);
});

async function mountEnable(t,onShared){
  const events={},requests=[],previous=globalThis.chrome;
  const host={innerHTML:'',isConnected:true,querySelector:()=>null,addEventListener:(name,listener)=>{events[name]=listener;}};
  const session={authenticated:true,origin:'https://service.invalid',username:'test'};
  const state={enabled:false,accountVisits:0,overviewError:null,shops:[]};
  const ok=data=>({ok:true,data});
  const onChanged={addListener(fn){events.storage=fn;},removeListener(){delete events.storage;}};
  globalThis.chrome={storage:{onChanged},runtime:{async sendMessage(message){
    requests.push(message);
    if(message.type==='OPERATIONS_CONNECTION')return ok({...session});
    if(message.type==='OPERATIONS_OVERVIEW'){
      if(state.expireBeforeReply){
        session.authenticated=false;
        events.storage({operationsAccountSession:{}},'local');
        return {ok:false,status:401,error:'登录已失效'};
      }
      return state.overviewError||ok({healthEnabled:state.enabled,shops:structuredClone(state.shops)});
    }
    if(message.type==='OPERATIONS_IGNORE'){
      for(const shop of state.shops)if(message.keys.includes(shop.key))shop.ignored=message.ignored;
      if(state.ignoreError)return state.ignoreError;
      return ok({ok:true});
    }
    if(message.type==='OPERATIONS_HEALTH'){
      state.enabled=message.enabled;
      return ok({healthEnabled:state.enabled});
    }
    if(message.type==='OPERATIONS_CURRENT_SHOP')return ok({shop:fixture('本店'),alreadyBound:!state.firstBind});
    if(state.transport && ['OPERATIONS_BIND','OPERATIONS_SYNC'].includes(message.type))return state.transport();
    if(message.type==='OPERATIONS_BIND')return ok({shop:{key:message.key},sync:state.sync});
    if(message.type==='OPERATIONS_SYNC')return ok(state.sync);
    return {ok:false,error:'Unexpected request'};
  }}};
  t.after(()=>{mountOperationsWorkspace(null,{});if(previous)globalThis.chrome=previous;else delete globalThis.chrome;});
  mountOperationsWorkspace(host,{health:true,canRead:true,extension:true,epoch:94003,onShared,onAccount:()=>state.accountVisits++});
  await new Promise(resolve=>setImmediate(resolve));
  const click=opsAction=>events.click({target:{closest:()=>({dataset:{opsAction},hasAttribute:()=>false})}});
  return {host,requests,session,state,click};
}

test('health actions submit a mixed selection once, then restore only when the entire selection is ignored',async t=>{
  const panel=mount({mode:'negativeReviews',epoch:94020});
  let actions;
  const {state,click,requests,host}=await mountEnable(t,(data,next)=>{
    actions=next;
    panel.controller.setShared(data,next);
  });
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid'),c=fixture('丙店','https://third.invalid','TH');
  a.ignored=true;
  state.shops=[a,b,c];
  await click('enable');
  await assert.rejects(actions.ignore([a.key,b.key],false),/选择已失效/);
  await assert.rejects(actions.ignore([a.key,'removed'],true),/选择已失效/);
  await assert.rejects(actions.ignore([b.key,b.key],true),/选择已失效/);
  panel.filter('ignoreStatus','all');
  panel.filter('country','MX');
  panel.selectAll();
  assert.match(panel.host.innerHTML,/忽略 \(2\)/);
  panel.filter('ignoreStatus','active');
  assert.match(panel.host.innerHTML,/含筛选外 1 家/);
  await Promise.all([panel.click('ignore'),panel.click('ignore')]);
  assert.match(panel.host.innerHTML,/data-health-action="sort"/);
  assert.match(host.innerHTML,/已忽略 2 个店铺/);
  panel.filter('ignoreStatus','ignored');
  panel.selectAll();
  assert.match(panel.host.innerHTML,/移除忽略 \(2\)/);
  await panel.click('restore');
  assert.match(host.innerHTML,/已移除 2 个店铺的忽略/);
  assert.deepEqual(requests.filter(q=>q.type==='OPERATIONS_IGNORE').map(q=>[q.keys,q.ignored]),[
    [[a.key,b.key],true],[[a.key,b.key],false]
  ]);
  assert.equal(c.ignored,undefined);
  assert.deepEqual([a.ignored,b.ignored],[false,false]);
});

test('shared list timeout shows one warning, keeps the previous selection and clears the warning on refresh',async t=>{
  const panel=mount({mode:'negativeReviews',epoch:94021});
  const {state,click,requests,host}=await mountEnable(t,(data,actions)=>panel.controller.setShared(data,actions));
  const shop=fixture('甲店');
  shop.ignored=true;
  state.shops=[shop];
  await click('enable');
  panel.filter('ignoreStatus','ignored');
  panel.selectAll();
  shop.ignored=false; // A different browser has already restored this shop.
  state.overviewError={ok:false,error:'signal timed out'};
  await panel.click('refresh-shared');
  assert.match(panel.host.innerHTML,/刷新超时，当前显示上次获取的店铺数据/);
  assert.match(panel.host.innerHTML,/移除忽略 \(1\)/);
  assert.doesNotMatch(host.innerHTML+panel.host.innerHTML,/signal timed out/);
  assert.doesNotMatch(host.innerHTML,/超时|ops-error/);
  state.overviewError=null;
  await panel.click('clear');
  panel.filter('ignoreStatus','active');
  await panel.click('refresh-shared');
  assert.match(panel.host.innerHTML,/甲店/);
  assert.doesNotMatch(host.innerHTML+panel.host.innerHTML,/超时|ops-error|移除忽略 \(1\)/);
  assert.equal(requests.filter(q=>q.type==='OPERATIONS_IGNORE').length,0);
});

test('a timed-out restore is not resent and an acknowledged write keeps its receipt if the read times out',async t=>{
  const panel=mount({mode:'violations',epoch:94022});
  const {state,click,requests,host}=await mountEnable(t,(data,actions)=>panel.controller.setShared(data,actions));
  const shop=fixture('乙店');
  shop.ignored=true;
  state.shops=[shop];
  await click('enable');
  panel.filter('ignoreStatus','ignored');
  panel.selectAll();
  state.ignoreError={ok:false,error:'signal timed out'};
  await panel.click('restore');
  assert.match(panel.host.innerHTML,/无法确认店铺状态是否已更新。请先刷新列表核对/);
  assert.match(panel.host.innerHTML,/移除忽略 \(1\)/);
  assert.match(panel.host.innerHTML,/data-health-action="restore"[^>]*disabled/);
  await panel.click('restore');
  assert.doesNotMatch(host.innerHTML,/超时|已移除|signal timed out/);
  state.ignoreError=null;
  await panel.click('clear');
  panel.filter('ignoreStatus','active');
  await panel.click('refresh-shared');
  assert.match(panel.host.innerHTML,/乙店/);
  assert.doesNotMatch(panel.host.innerHTML,/超时/);
  assert.equal(requests.filter(q=>q.type==='OPERATIONS_IGNORE').length,1);
  panel.selectAll();
  state.overviewError={ok:false,error:'signal timed out'};
  await panel.click('ignore');
  assert.match(host.innerHTML,/已保存，列表未能刷新。请刷新列表核对/);
  assert.doesNotMatch(panel.host.innerHTML,/乙店|无法确认店铺状态/);
  assert.deepEqual(requests.filter(q=>q.type==='OPERATIONS_IGNORE').map(q=>q.ignored),[false,true]);
});

test('45 pending writes survive a failed read and overlap without blocking an unrelated site',async t=>{
  const panel=mount({mode:'negativeReviews',epoch:94023});
  const {state,click,requests}=await mountEnable(t,(data,actions)=>panel.controller.setShared(data,actions));
  const a=fixture('甲店'),b=fixture('乙店','https://second.invalid','TH');
  state.shops=[a,b];
  await click('enable');
  panel.check(a.key);
  state.ignoreError={ok:false,error:'Failed to fetch'};
  await panel.click('ignore');
  assert.match(panel.host.innerHTML,/无法确认店铺状态是否已更新/);
  await panel.click('clear');
  state.overviewError={ok:false,error:'signal timed out'};
  await panel.click('refresh-shared');
  panel.selectAll();
  assert.match(panel.host.innerHTML,/data-health-action="ignore"[^>]*disabled/);
  assert.match(panel.host.innerHTML,/忽略 \(2\)/);
  await panel.click('ignore');
  const writes=()=>requests.filter(r=>r.type==='OPERATIONS_IGNORE').map(r=>r.keys);
  assert.deepEqual(writes(),[[a.key]]);
  await panel.click('clear');
  panel.check(b.key);
  assert.doesNotMatch(panel.host.innerHTML,/data-health-action="ignore"[^>]*disabled/);
  state.overviewError=state.ignoreError=null;
  await panel.click('ignore');
  assert.deepEqual(writes(),[[a.key],[b.key]]);
  panel.filter('ignoreStatus','ignored');
  panel.selectAll();
  await panel.click('restore');
  assert.deepEqual(writes(),[[a.key],[b.key],[a.key,b.key]]);
});

for(const [i,response] of [{ok:true,data:{}},{ok:false,status:502,error:'上游暂不可用'}].entries()){
  test('45 uncertain ignore receipt '+i+' cannot be replayed from the old view',async t=>{
    const panel=mount({mode:'violations',epoch:94024+i});
    const {state,click,requests,host}=await mountEnable(t,(data,actions)=>panel.controller.setShared(data,actions));
    const shop=fixture('甲店');
    state.shops=[shop];
    await click('enable');
    state.ignoreError=response;
    panel.selectAll();
    await panel.click('ignore');
    assert.match(panel.host.innerHTML,/无法确认店铺状态是否已更新/);
    assert.doesNotMatch(host.innerHTML,/已忽略|已保存/);
    await panel.click('ignore');
    state.ignoreError=null;
    await panel.click('refresh-shared');
    assert.equal(requests.filter(r=>r.type==='OPERATIONS_IGNORE').length,1);
    assert.doesNotMatch(panel.host.innerHTML,/无法确认店铺状态|data-health-action="restore"[^>]*disabled/);
    assert.match(panel.host.innerHTML,/移除忽略 \(1\)/);
  });
}

test('the disabled health panel checks the account, enables once without binding, and refreshes',async t=>{
  const {host,requests,click}=await mountEnable(t);
  for(const text of ['店铺健康统计尚未开启','开启后，插件会统计绑定的店铺违规信息和健康分数，用于感知名下店铺健康状态。',
    '按账号保存','只统计已绑定店铺','关闭后停止后续记录','开启店铺健康统计','刷新列表'])assert.ok(host.innerHTML.includes(text));
  assert.doesNotMatch(host.innerHTML,/data-ops-action="sync"/);
  await Promise.all([click('enable'),click('enable')]);
  assert.deepEqual(requests.map(q=>q.type),['OPERATIONS_CONNECTION','OPERATIONS_OVERVIEW',
    'OPERATIONS_CONNECTION','OPERATIONS_OVERVIEW','OPERATIONS_HEALTH','OPERATIONS_CONNECTION','OPERATIONS_OVERVIEW']);
  assert.deepEqual(requests[4],{type:'OPERATIONS_HEALTH',enabled:true,accountOrigin:'https://service.invalid',accountUsername:'test',contextEpoch:94003});
  assert.ok(requests.filter(q=>q.type==='OPERATIONS_OVERVIEW').every(q=>q.includeCurrentShop===true&&q.contextEpoch===94003));
  assert.match(host.innerHTML,/已开启店铺健康统计/);
  assert.match(host.innerHTML,/data-ops-action="sync"/);
  assert.doesNotMatch(host.innerHTML,/店铺健康统计尚未开启/);
});

test('manual sync reports this attempt’s violation count only for saved, complete violations',async t=>{
  const {host,state,click}=await mountEnable(t);
  await click('enable');
  state.firstBind=true;
  state.sync={saved:true,recordCount:3};
  await click('sync');
  assert.match(host.innerHTML,/确认绑定店铺/);
  await click('bind');
  assert.match(host.innerHTML,/已绑定。店铺健康数据已同步，违规记录 3 条/);
  state.firstBind=false;
  for(const [result,expected] of [
    [{saved:true,recordCount:0},/店铺健康数据已同步，违规记录 0 条/],
    [{saved:true,recordCount:1,problems:['差评']},/违规记录 1 条。差评本次未完整读取/],
    [{saved:true,recordCount:1,problems:['健康分','差评','商责差评率'],rateLimited:true},/违规记录 1 条。健康分、差评、商责差评率本次未完整读取，已触发限流，请稍后重试/],
    [{saved:true,recordCount:0,problems:['违规记录']},/违规记录本次未完整读取/],
    [{saved:true,recordCount:null},/违规记录数量待核对/],
    [{saved:true},/违规记录数量待核对/],
    [{saved:false,recordCount:3},/同步未保存/],
    [{skipped:'ignored'},/当前店铺已忽略/]
  ]){
    state.sync=result;
    await click('sync');
    assert.match(host.innerHTML,expected);
    if(!result.saved||result.recordCount==null||result.problems?.includes('违规记录'))assert.doesNotMatch(host.innerHTML,/违规记录 \d+ 条/);
  }
});

test('44: ambiguous sync receipt cannot produce a success count, an unsaved claim or a blank message',async t=>{
  const {host,state,click,requests}=await mountEnable(t);
  await click('enable');
  const cases=[{saved:'false',recordCount:9},{saved:1},null,{}, {skipped:'unknown'}, {skipped:'constructor'}];
  for (const sync of cases) {
    state.sync=sync;
    await click('sync');
    assert.match(host.innerHTML,/未能确认本次同步结果.*刷新列表/);
    assert.doesNotMatch(host.innerHTML,/已同步|同步未保存|违规记录 \d+ 条|signal timed out/);
  }
  state.firstBind=true;
  state.sync={error:'未能确认本次同步结果，请先刷新列表核对，避免重复提交。'};
  await click('sync');
  await click('bind');
  assert.match(host.innerHTML,/已绑定。未能确认本次同步结果/);
  assert.equal(requests.filter(r=>r.type==='OPERATIONS_SYNC').length,cases.length);
  assert.equal(requests.filter(r=>r.type==='OPERATIONS_BIND').length,1);
});

test('44: closed message channel or absent worker reply never confirms a binding or repeats a write',async t=>{
  const {host,state,click,requests}=await mountEnable(t);
  await click('enable');
  const cases=[()=>undefined,()=>{throw new Error('The message port closed before a response was received.');},
    ()=>({ok:true,data:{}})];
  for(const transport of cases) {
    state.transport=transport;
    state.firstBind=false;
    await click('sync');
    assert.match(host.innerHTML,/未能确认本次同步结果.*避免重复提交/);
    state.firstBind=true;
    await click('sync');
    await click('bind');
    assert.match(host.innerHTML,/未能确认店铺绑定.*避免重复提交/);
    assert.doesNotMatch(host.innerHTML,/已绑定。|已同步|同步未保存/);
  }
  assert.equal(requests.filter(r=>r.type==='OPERATIONS_SYNC').length,cases.length);
  assert.equal(requests.filter(r=>r.type==='OPERATIONS_BIND').length,cases.length);
});

test('manual sync receipt precedes the refresh and remains visible if only the list failed',async t=>{
  const {host,state,click,requests}=await mountEnable(t);
  await click('enable');
  state.sync={saved:true,recordCount:4};
  const refresh=Promise.withResolvers();
  state.overviewError=refresh.promise;
  const pending=click('sync');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(host.innerHTML,/店铺健康数据已同步，违规记录 4 条/);
  refresh.resolve({ok:false,status:503,error:'暂不可用'});
  await pending;
  assert.match(host.innerHTML,/店铺健康数据已同步，违规记录 4 条.*列表刷新失败/);
  assert.equal(requests.filter(q=>q.type==='OPERATIONS_SYNC').length,1);
});

test('an unknown setting or changed account never authorizes enabling for another user',async t=>{
  const {host,state,session,requests,click}=await mountEnable(t);
  state.enabled=null;
  await click('reload');
  assert.match(host.innerHTML,/暂时无法读取健康统计状态/);
  assert.doesNotMatch(host.innerHTML,/店铺健康统计尚未开启|data-ops-action="enable"/);
  state.enabled=false;
  await click('reload');
  session.username='another';
  await click('enable');
  assert.match(host.innerHTML,/another/);
  assert.ok(!requests.some(q=>q.type==='OPERATIONS_HEALTH'));
});

test('an expired account goes to the account page before enabling, without binding or saving',async t=>{
  const {state,requests,click}=await mountEnable(t);
  state.overviewError={ok:false,status:401,error:'登录已失效'};
  await click('enable');
  assert.equal(state.accountVisits,1);
  assert.ok(requests.every(q=>['OPERATIONS_CONNECTION','OPERATIONS_OVERVIEW'].includes(q.type)));
});

test('session removal before the authorization reply redirects once without saving',async t=>{
  const {state,requests,click}=await mountEnable(t);
  state.expireBeforeReply=true;
  await click('enable');
  assert.equal(state.accountVisits,1);
  assert.ok(!requests.some(q=>q.type==='OPERATIONS_HEALTH'));
});

test('a failed refresh does not present stale account settings as disabled',async t=>{
  const {state,host,click}=await mountEnable(t);
  state.overviewError={ok:false,status:503,error:'服务暂不可用'};
  await click('reload');
  assert.match(host.innerHTML,/服务暂不可用/);
  assert.doesNotMatch(host.innerHTML,/店铺健康统计尚未开启|data-ops-action="enable"/);
  state.overviewError=null;
  await click('reload');
  assert.match(host.innerHTML,/店铺健康统计尚未开启/);
});
