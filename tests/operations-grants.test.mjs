import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsPending,appealCoverage,replyCoverage} from '../src/operations-model.js';
import {renderOperationsOverview} from '../src/operations-ui.js';
import {sharedHealthShop,healthExportSheets} from '../src/shop-health-model.js';
import {webMetrics} from '../operations-service/web-metrics.js';

test('75,89: the plugin, website and export count one known ticket per shop and preserve the saved reading',()=>{
  const now=Date.now();
  const shops=['a','b'].map(key=>({key,name:key,region:'TH',snapshot:{
    reviews:{observedAt:now,complete:true,review_count:2,records:['r',' r '].map(review_id=>({
      review_id,star_level:1,is_replied:false,can_reply:true,review_time:now-1000}))},
    violations:{observedAt:now,complete:true,total:2,records:[' v ','v'].map(record_id=>({
      record_id,can_appeal:true,appeal_deadline:now+86400000}))}
  }}));
  const saved=structuredClone(shops);
  for(const type of ['reviews','violations']){
    assert.deepEqual(operationsPending(shops,type,now).map(r=>r.shop.key),['a','b']);
    const overview=renderOperationsOverview({shops},{shop:'a',type});
    assert.equal(overview.match(/data-ops-store="a"/g)?.length,1);
  }
  const {unreplied,due30}=webMetrics(shops,now);
  assert.deepEqual([unreplied.length,due30.length],[2,2]);
  const shared=sharedHealthShop(shops[0]);
  assert.equal(shared.negative_review_count,1);
  assert.equal(shared.unreplied_negative_review_count,1);
  assert.equal(shared.review_count,null);
  assert.equal(shared.reviews_complete,false);
  assert.equal(shared.violations_complete,false);
  for(const mode of ['negativeReviews','violations']){
    assert.equal(healthExportSheets([shared],mode)[1].data.length,1);
  }
  assert.deepEqual(shops,saved);
  shops[0].snapshot.reviews.records[0].is_replied=true;
  assert.equal(sharedHealthShop(shops[0]).all_negative_reviews_replied,false);
  assert.deepEqual(operationsPending(shops,'reviews',now).map(r=>r.shop.key),['b']);
});

test('conflicting copies of a ticket or review never produce a reminder in either order',()=>{
  const now=Date.now();
  for(const [type,row,conflict,covered] of [
    ['reviews',{review_id:'r',review_time:now,star_level:2,is_replied:false,can_reply:true},{is_replied:true},replyCoverage],
    ['violations',{record_id:'v',appeal_deadline:now+86400000,can_appeal:true,appeal_status:1},{appeal_status:2},appealCoverage]
  ]){
    const other={...row,...conflict};
    for(const records of [[row,other],[other,row],[row,other,row]]){
      const shop={key:'a',snapshot:{[type]:{observedAt:now,complete:true,records,total:records.length}}};
      assert.equal(operationsPending([shop],type,now).length,0);
      assert.equal(covered(shop,now),false);
      const html=renderOperationsOverview({shops:[shop]});
      assert.ok(!html.includes('data-ops-pending="'+type+'"'));
      assert.match(html,/待核对 1 家/);
    }
  }
});

test('89: missing reply state is not an unreplied reminder and stays unknown in the retained plugin',()=>{
  const now=Date.now();
  const shop={key:'x',name:'模拟',region:'TH',snapshot:{reviews:{observedAt:now,complete:true,
    records:[{review_id:'r',review_time:now-1000,star_level:2,is_replied:null}]}}};
  assert.equal(operationsPending([shop],'reviews',now).length,0);
  const html=renderOperationsOverview({shops:[shop]},{shop:'x',type:'reviews',record:{shop:'x',type:'reviews',id:'r'}});
  assert.match(html,/回复状态未知/);
  assert.doesNotMatch(html,/<dd>未回复<\/dd>/);
  assert.equal(sharedHealthShop(shop).unreplied_negative_review_count,null);
  shop.snapshot.reviews.total=1;
  const row=shop.snapshot.reviews.records[0];
  row.is_replied=false;
  for(const [can_reply,label] of [[null,'未回复 · 权限待核'],[false,'未回复 · 不可回复']]){
    row.can_reply=can_reply;
    const detail=renderOperationsOverview({shops:[shop]},{shop:'x',type:'reviews',record:{shop:'x',type:'reviews',id:'r'}});
    assert.ok(detail.includes(label));
    assert.doesNotMatch(detail,/data-ops-pending="reviews"/);
  }
  shop.snapshot.reviews.records=[];
  assert.equal(sharedHealthShop(shop).all_negative_reviews_replied,false);
});

test('79, 90: the retained extension dashboard excludes shelved grants only from reminders and their coverage', () => {
  const now = Date.now();
  const shops = [{}, {shelved:true}, {ignored:true}].map((flags,i) => ({
    ...flags, key:String(i), name:'模拟 ' + i, sellerId:String(i), region:'TH',
    snapshot:{
      violations:{complete:i===0, total:1, observedAt:now, records:[{record_id:String(i), can_appeal:true, appeal_deadline:now+86400000}]},
      reviews:{complete:i===0, total:1, observedAt:now, records:[{review_id:String(i), star_level:1, is_replied:false, can_reply:true, review_time:now-1000}]}
    }
  }));
  const overview = renderOperationsOverview({shops});
  assert.match(overview, /3 家已绑定/);
  assert.equal(overview.match(/覆盖 1 家/g)?.length, 2);
  for (const type of ['violations','reviews']) {
    assert.deepEqual(operationsPending(shops,type,now).map(r => r.shop.key), ['0']);
    assert.match(renderOperationsOverview({shops}, {type,shop:'1'}), /data-ops-store="1"/);
    assert.doesNotMatch(renderOperationsOverview({shops}, {type,pending:true}), /data-ops-store="1"/);
  }
});
