import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {appealLabel, pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

const now = Date.parse('2026-12-15T06:00:00Z');
const day = 86_400_000;
const render = scope => renderWebsite(scope, {demo:false, empty:false});
function view(shops, page, query = {}) {
  const url = new URL(pageUrl(page, query), 'https://example.test');
  return websiteScope(shops, readView(url), now);
}

function site(sellerId, region, violations = [], reviews = []) {
  const shop = {sellerId, region, origin:'https://seller-' + region.toLowerCase() + '.test'};
  const section = records => ({records, complete:true, observedAt:now, total:records.length});
  return {...shop, key:operationsShopKey(shop), snapshot:{violations:section(violations), reviews:section(reviews)}};
}

test('76: website pagination keeps the 81st shop and all 51 saved records in scope', () => {
  // The plugin list request sizes do not constrain saved data or the website.
  const violations = Array.from({length:51}, (_, i) => ({
    record_id:String(i + 1), create_time:now - i * 1000, appeal_status_label:'未申诉',
    can_appeal:true, appeal_deadline:now + day + i * 1000
  }));
  const reviews = violations.map(({record_id}) => ({
    review_id:record_id, review_time:now, star_level:2, is_replied:false, can_reply:true
  }));
  const last = site('81', 'TH', violations, reviews);
  const shops = Array.from({length:80}, (_, i) => site(String(i + 1), 'US')).concat(last);
  const tied = [1,2,3,4,5].flatMap(index=>view(shops,'shops',{index}).visible);
  assert.equal(tied.length,81);
  assert.equal(new Set(tied.map(shop=>shop.key)).size,81);
  assert.equal(tied.at(-1).sellerId,'9');
  assert.deepEqual(tied.find(s=>s.key===last.key).snapshot.violations.records,violations);
  assert.deepEqual(view([...shops].reverse(),'shops',{size:'100'}).visible,tied);
  // Move the detail-rich shop to the last page using the default time order.
  last.snapshot.reviews.observedAt=now-1;
  last.snapshot.violations.observedAt=now-1;
  const home = view(shops, 'home');
  assert.equal(home.metrics.bound, 81);
  assert.equal(home.metrics.violations.length, 51);
  assert.equal(home.metrics.unreplied.length, 51);
  assert.equal(home.metrics.reviewStores.size, 1);
  assert.equal(home.byStore.get(last.key).reviews.length, 51);
  assert.deepEqual(view(shops, 'shops', {index:5}).visible, [last]);
  assert.deepEqual(view(shops, 'health', {unreplied:1}).visible, [last]);

  const pages = [1, 2, 3].map(index => view(shops, 'violations', {dueDays:3, index}));
  assert.deepEqual(pages.map(page => page.visible.length), [20, 20, 11]);
  assert.deepEqual(pages.flatMap(page => page.visible.map(row => row.record)), violations);
  for (const page of pages) {
    assert.equal(page.total, 51);
    assert.equal(page.metrics.due3.length, 51);
    assert.equal(page.metrics.due30.length, 51);
  }
  const html = render(pages[2]);
  assert.match(html, /共 51 条/);
  assert.match(html, /<select [^>]*data-list-size[^>]*>\s*<option value="20" selected>20 条\/页/);
  for (const size of [50,100]) {
    const pages = Array.from({length:Math.ceil(51/size)}, (_,i) =>
      view(shops,'violations',{dueDays:3,index:i+1,size:String(size)}));
    assert.deepEqual(pages.flatMap(page=>page.visible.map(row=>row.record)),violations);
    assert.equal(pages.at(-1).visible.length, size===50 ? 1 : 51);
    assert.equal(view(shops,'shops',{size:String(size),index:2}).visible.at(-1),last);
    assert.ok(render(pages.at(-1)).includes(`<option value="${size}" selected>${size} 条/页`));
  }
  assert.match(html, /data-ops-record="51"/);
  assert.doesNotMatch(html, /data-ops-record="40"/);
});

test('77: identical seller and record IDs on different sites contribute separately and stay isolated', () => {
  const violation = {record_id:'7512300100000000001', create_time:now, can_appeal:true};
  const review = {review_id:'7312200100000000001', review_time:now, is_replied:false, can_reply:true, star_level:1};
  const us = site('9007199254740993123', 'US', [{...violation, reason:'甲店', appeal_deadline:now + day}], [review]);
  const th = site(us.sellerId, 'TH', [{...violation, reason:'乙店', appeal_deadline:now + 4*day}], [{...review}]);
  const shops = [us, th];
  const filtered = view(shops, 'violations', {reason:'乙店'});
  assert.deepEqual(filtered.visible.map(row => row.shop.key), [th.key]);
  assert.equal(filtered.metrics.violations.length, 2);
  assert.equal(filtered.metrics.due30.length, 2);
  assert.equal(filtered.metrics.due3.length, 1);
  assert.equal(filtered.metrics.unreplied.length, 2);
  assert.deepEqual(filtered.metrics.reviewStores, new Set([us.key, th.key]));
  assert.deepEqual(view(shops, 'violations', {shop:us.sellerId}).rows, []);
  assert.deepEqual(view(shops, 'violations', {shop:us.key}).rows.map(row => row.record.reason), ['甲店']);
  const regional = view(shops, 'health', {region:'TH', unreplied:1});
  assert.deepEqual(regional.stores, [th]);
  assert.equal(regional.metrics.due30.length, 1);
  assert.equal(regional.metrics.due3.length, 0);
  assert.equal(regional.metrics.unreplied.length, 1);
  assert.equal(regional.byStore.has(us.key), false);

  const ignored = view([us, {...th, ignored:true}], 'home');
  assert.equal(ignored.metrics.bound, 2);
  assert.equal(ignored.metrics.violations.length, 2);
  assert.equal(ignored.metrics.negative.length, 2);
  assert.deepEqual(ignored.metrics.due30.map(row => row.shop.key), [us.key]);
  assert.deepEqual(ignored.metrics.unreplied.map(row => row.shop.key), [us.key]);
});

function pendingCount(html) {
  const cards=[...html.matchAll(/<a class="ops-panel ops-stat overview-tile"[^>]*>(.*?)<\/a>/gs)];
  const found=cards.filter(([,body])=>body.includes('>待处理违规<'));
  assert.equal(found.length,1);
  return found[0][1].match(/<strong>([^<]+)<\/strong>/)?.[1];
}

test('70, 72: an unknown appeal code stays separate from pending labels, deadlines and unreplied reviews', () => {
  const unknown = {record_id:'1', appeal_status:0, can_appeal:true, appeal_deadline:now + day};
  const reviewing = {record_id:'2', appeal_status:0, appeal_status_label:'申诉中', can_appeal:false};
  const closed = {record_id:'3', appeal_status_label:'申诉成功'};
  const review = {review_id:'1', star_level:2, review_time:now, is_replied:false, can_reply:true};
  const shops = [site('1', 'US', [unknown, reviewing, closed], [review])];
  const records = query => view(shops, 'violations', query).rows.map(row => row.record);
  assert.equal(appealLabel(unknown), '代码 0');
  assert.equal(appealLabel(reviewing), '申诉中');
  assert.deepEqual(records({appeal:'pending'}), [unknown]);
  assert.deepEqual(records({appeal:'申诉中'}), [reviewing]);
  assert.deepEqual(records({appeal:'代码 0'}), [unknown]);
  assert.deepEqual(records({dueDays:30}), [unknown]);
  assert.deepEqual(records({dueDays:3, appeal:'pending'}), [unknown]);
  const scope = view(shops, 'violations', {appeal:'pending'});
  assert.deepEqual(scope.metrics.unreplied.map(row => row.record), [review]);
  assert.equal(pendingCount(render(scope)),'1');
  delete unknown.can_appeal;
  assert.deepEqual(records({appeal:'pending'}), []);
  assert.equal(pendingCount(render(view(shops,'health'))),'—');
});

test('70, 77: incomplete records cannot establish a zero and still expose known pending cases', () => {
  for (const reason of ['partial', 'truncated', 'unknown label']) {
    const known = {record_id:'1', appeal_status_label:'申诉成功'};
    const store = site('1', 'TH', [known]);
    const section = store.snapshot.violations;
    if (reason === 'partial') section.complete = false;
    if (reason === 'truncated') section.total = 2;
    if (reason === 'unknown label') {
      section.records.push({record_id:'2', appeal_status_label:'未核实状态'});
      section.total = 2;
    }
    const health = () => render(view([store], 'health'));
    assert.equal(pendingCount(health()),'—',reason);
    assert.doesNotMatch(health(), /无待处理/, reason);
    Object.assign(known, {appeal_status_label:'未申诉', can_appeal:true, appeal_deadline:now + day});
    assert.match(health(), /已知待处理 1/, reason);
    const pending = view([store], 'violations', {appeal:'pending'});
    assert.equal(pendingCount(render(pending)),'1',reason);
    assert.match(render(pending), /部分记录或申诉状态待核对/, reason);
    assert.deepEqual(pending.rows.map(row => row.record), [known], reason);
    assert.equal(pending.metrics.due3.length, 1, reason);
    assert.equal(pending.metrics.due30.length, 1, reason);
  }
});

test('77: a site with no violation read leaves the total unknown only while it is in scope', () => {
  const store = site('1', 'US', [{record_id:'1', appeal_status_label:'无需申诉'}]);
  const unread = site('2', 'TH');
  delete unread.snapshot.violations;
  const shops = [store, unread];
  const health = query => render(view(shops, 'health', query));
  assert.equal(pendingCount(health()),'—');
  assert.doesNotMatch(health({shop:unread.key}), /无待处理/);
  const complete = health({region:'US'});
  assert.equal(pendingCount(complete),'0');
  assert.match(complete, /无待处理/);
  unread.snapshot.violations = {complete:true, records:[], total:0, observedAt:now};
  assert.equal(pendingCount(health()),'0');
});
