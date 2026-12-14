import assert from 'node:assert/strict';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {currentHealthShop,sharedHealthShop,sharedHealthSummary,filterHealthShops,sortHealthShops,shopHealthKey,healthExportSheets} from '../src/shop-health-model.js';
import {mountShopHealthWorkspace} from '../src/shop-health-workspace.js';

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
  assert.deepEqual(summary.issues,{product:0,service:null,other:null});
  assert.equal(Object.fromEntries(sharedHealthSummary([empty],'violations').stats)['违规记录'],null);
  a.snapshot.reviews.records.push({star_level:2},{star_level:3},{star_level:5});
  assert.equal(a.snapshot.reviews.total,29);
  assert.equal(sharedHealthShop(a).negative_review_count,2);
  a.snapshot.reviews.records=[];
  assert.equal(sharedHealthShop(a).negative_review_count,0);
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

function mount(options={}){
  const events={};
  const host={innerHTML:'',isConnected:true,addEventListener:(type,handler)=>{events[type]=handler;}};
  const controller=mountShopHealthWorkspace(host,{sharedHealth:true,epoch:92553,...options});
  return {host,controller,
    click:healthAction=>events.click({target:{closest:()=>({dataset:{healthAction}})}}),
    search:value=>events.input({target:{value,dataset:{healthFilter:'keyword'}}}),
    selectAll:()=>events.change({target:{checked:true,hasAttribute:name=>name==='data-health-select-all',dataset:{}}}),
    filter:(healthFilter,value)=>events.change({target:{value,matches:selector=>selector==='select',hasAttribute:()=>false,dataset:{healthFilter}}}),
    check:key=>events.change({target:{checked:true,hasAttribute:name=>name==='data-health-select',dataset:{healthSelect:key}}})};
}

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
  assert.match(mixed.host.innerHTML,/忽略 \(1\)/);
  await mixed.click('ignore');
  assert.deepEqual(calls.pop(),{keys:[a.key],ignored:true});
  // Change the actual ignore filter before selecting a row to restore.
  const restored=mount();
  restored.controller.setShared({shops:[b],healthEnabled:true},actions);
  restored.filter('ignoreStatus','ignored');
  assert.match(restored.host.innerHTML,/测试乙/);
  restored.check(b.key);
  await restored.click('restore');
  assert.deepEqual(calls,[{keys:[b.key],ignored:true},{keys:[b.key],ignored:false}]);
  restored.check(b.key);
  restored.controller.setShared({shops:[a],healthEnabled:true},{...actions,scope:'two'});
  assert.doesNotMatch(restored.host.innerHTML,/测试乙|导出 \(1\)/);
  restored.controller.setShared(null,{});
  assert.doesNotMatch(restored.host.innerHTML,/测试甲|测试乙|data-health-sources/);
});

test('local merchant read arriving after a shared snapshot never overwrites the active source',async()=>{
  let resolveRead;
  const {host,controller,click}=mount({canRead:true,read:()=>new Promise(resolve=>{resolveRead=resolve;})});
  const shop=fixture('运营中心店铺');
  controller.setShared({shops:[shop],healthEnabled:true},{scope:'one'});
  resolveRead({shop:{shop_id:'999',region_code:'MX',shop_name:'仅本店'},finishedAt:now});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(host.innerHTML,/运营中心店铺/);
  assert.doesNotMatch(host.innerHTML,/仅本店/);
  await click('current');
  assert.match(host.innerHTML,/仅本店/);
  await click('shared');
  assert.match(host.innerHTML,/运营中心店铺/);
});
