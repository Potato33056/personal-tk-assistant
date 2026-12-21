import test from 'node:test';
import assert from 'node:assert/strict';
import {lastSync, webMetrics, reviewReplyState, replyCoverage, appealCoverage} from '../operations-service/web-metrics.js';

const now = Date.parse('2026-12-15T08:00:00Z');
const day = 86_400_000;

test('86/87: empty bindings and unobserved sections have no synchronized data', () => {
  assert.deepEqual(webMetrics([], now), {
    bound:0, active:0, synced:0, withHealth:0, closed:0,
    violations:[], negative:[], unreplied:[], pending:[], due30:[], due3:[], reviewStores:new Set()
  });
  const shops = [
    {key:'new'},
    {key:'legacy', snapshot:null},
    {key:'failed', snapshot:{
      violations:{attempt:'failed', attemptedAt:now, records:null},
      reviews:{observedAt:'not a time'}, score:{observedAt:Infinity}, stats:{observedAt:0}
    }}
  ];
  const result = webMetrics(shops, now);
  assert.equal(result.bound, 3);
  assert.equal(result.active, 3);
  assert.equal(result.synced, 0);
  assert.equal(result.withHealth, 0);
  assert.deepEqual(shops.map(lastSync), [0, 0, 0]);
});

test('87/92/94: use the latest observation, including zero and retained snapshots, not a failed attempt', () => {
  const shops = [
    {key:'score', snapshot:{score:{observedAt:now / 1000, value:0}}},
    {key:'stats', snapshot:{stats:{observedAt:now - day, value:{total_count:0}}}},
    {key:'empty', snapshot:{violations:{records:[], observedAt:now - 30}}},
    {key:'preserved', snapshot:{
      reviews:{records:[], observedAt:String((now - 2000) / 1000), attempt:'failed', attemptedAt:now},
      violations:{records:[], observedAt:now - 3000},
      stats:{observedAt:now - 4000},
      shop_status:3
    }}
  ];
  const result = webMetrics(shops, now);
  assert.deepEqual(shops.map(lastSync), [now, now - day, now - 30, now - 2000]);
  assert.equal(result.bound, 4);
  assert.equal(result.active, 4);
  assert.equal(result.synced, 4);
  assert.equal(result.withHealth, 2);
  assert.equal(result.closed, 1);
});

test('88: the 3-day reminder is a subset of the sorted 30-day window with exact deadlines', () => {
  const records = [
    {record_id:'30d', can_appeal:true, appeal_deadline:(now + 30 * day) / 1000},
    {record_id:'expired', can_appeal:true, appeal_deadline:now},
    {record_id:'3d+', can_appeal:true, appeal_deadline:now + 3 * day + 1},
    {record_id:'3d', can_appeal:true, appeal_deadline:String((now + 3 * day) / 1000)},
    {record_id:'unknown', appeal_deadline:now + 10},
    {record_id:'closed', can_appeal:false, appeal_deadline:now + 10},
    {record_id:'30d+', can_appeal:true, appeal_deadline:now + 30 * day + 1},
    {record_id:'reviewing', appeal_status:2, can_appeal:true, appeal_deadline:now + day},
    {record_id:'unknown-code', appeal_status:0, appeal_deadline:now + day},
    {record_id:'next', can_appeal:true, appeal_deadline:now + 1}
  ];
  const shop = {key:'shop', snapshot:{violations:{records, observedAt:now}}};
  const result = webMetrics([shop], now);
  assert.deepEqual(result.pending.map(row=>row.record.record_id),['next','3d','3d+','30d','30d+']);
  assert.deepEqual(result.due30.map(row => row.record.record_id), ['next', '3d', '3d+', '30d']);
  assert.deepEqual(result.due3, result.due30.slice(0, 2));
  assert.equal(result.violations.length, records.length);
  assert.equal(result.violations[0].record.record_id, '30d');
});

test('89: recent reviews preserve unknown reply status and identify stores by their full site key', () => {
  const records = [
    {review_id:'same', star_level:1, review_time:(now - 30 * day) / 1000, is_replied:false, can_reply:true},
    {review_id:'past', star_level:1, review_time:now - 30 * day - 1, is_replied:false, can_reply:true},
    {review_id:'future', star_level:1, review_time:now + 1, is_replied:false, can_reply:true},
    {review_id:'blocked', star_level:1, review_time:now, is_replied:false, can_reply:false},
    {review_id:'permission', star_level:1, review_time:now, is_replied:false},
    {review_id:'unknown', star_level:2, review_time:now},
    {review_id:'replied', star_level:1, review_time:now, is_replied:true},
    {review_id:'recent', star_level:2, review_time:now, is_replied:false, can_reply:true}
  ];
  const us = {key:'["123","US","https://us.invalid"]', sellerId:'123', snapshot:{reviews:{records, observedAt:now}}};
  const th = {key:'["123","TH","https://th.invalid"]', sellerId:'123', snapshot:{reviews:{
    records:[{...records[0], review_time:now - 1000}], observedAt:now
  }}};
  const result = webMetrics([us, th], now);
  assert.equal(result.negative.length, 7);
  assert.deepEqual(result.unreplied.map(({shop, record}) => [shop.key, record.review_id]),
    [[us.key, 'recent'], [th.key, 'same'], [us.key, 'same']]);
  assert.deepEqual(result.reviewStores, new Set([us.key, th.key]));
});

test('87/90: ignored sites count as active and keep their history, while pending tasks omit them', () => {
  const snapshot = {
    violations:{records:[{record_id:'a', can_appeal:true, appeal_deadline:now + day}], observedAt:now},
    reviews:{records:[{review_id:'b', star_level:2, review_time:now, is_replied:false, can_reply:true}], observedAt:now}
  };
  const ignored = {key:'ignored', ignored:true, snapshot};
  const shelved = {key:'shelved', shelved:true, snapshot};
  const result = webMetrics([ignored, shelved], now);
  assert.equal(result.bound, 2);
  assert.equal(result.active, 1);
  assert.equal(result.withHealth, 2);
  assert.equal(result.violations.length, 2);
  assert.equal(result.negative.length, 2);
  assert.deepEqual(result.due30, []);
  assert.deepEqual(result.due3, []);
  assert.deepEqual(result.unreplied, []);
  assert.equal(result.reviewStores.size, 0);
  const restored = webMetrics([{...ignored, ignored:false}, shelved], now);
  assert.equal(restored.active, 1);
  assert.equal(restored.due3.length, 1);
  assert.deepEqual(restored.reviewStores, new Set([ignored.key]));
});

test('an expired or retained list is history only, and missing totals or permissions cannot confirm a zero',()=>{
  const section={complete:true,observedAt:now/1000,total:1};
  const ticket={record_id:'a',can_appeal:true,appeal_deadline:now+day};
  const review={review_id:'b',star_level:2,review_time:now/1000,is_replied:false,can_reply:true};
  const shop=(fields={},row=review)=>({key:'site',snapshot:{
    violations:{...section,...fields,records:[ticket]},reviews:{...section,...fields,records:[row]}
  }});
  for(const fields of [{observedAt:now-30*day-1},{observedAt:now+1},{attempt:'failed'},{attempt:'partial'},{attemptedAt:now+1}]){
    const site=shop(fields),m=webMetrics([site],now);
    assert.equal(m.violations.length,1);
    assert.equal(m.negative.length,1);
    assert.equal(m.pending.length,0);
    assert.equal(m.unreplied.length,0);
    assert.equal(appealCoverage(site,now),false);
    assert.equal(replyCoverage(site,now),false);
  }
  assert.equal(reviewReplyState(shop(),now),'pending');
  assert.equal(reviewReplyState(shop({},{...review,can_reply:false}),now),'blocked');
  assert.equal(reviewReplyState(shop({total:undefined}),now),'unknown');
  assert.equal(appealCoverage(shop({total:undefined}),now),false);
  for(const row of [null,{...review,review_id:''},{...review,can_reply:null},{...review,is_replied:null}]){
    assert.equal(reviewReplyState(shop({},row),now),'unknown');
  }
});
