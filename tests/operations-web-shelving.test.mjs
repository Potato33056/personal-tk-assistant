import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsShopKey} from '../src/operations-model.js';
import {shelfTargets, shelfConfirmed, pageUrl, readView, websiteScope} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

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

test('79: a success requires a newer matching readback for all original sites, including after restoration', () => {
  const initial = shelfTargets([a,b],[grant]).get(a.key);
  const shops = [a,b].map(shop=>({...shop,shelved:true}));
  const updated = {...grant,revision:1,shelved:true,siteKeys:[b.key,a.key]};
  const confirmed = patch => shelfConfirmed(initial,{shops,bindings:[{...updated,...patch}]});
  assert.ok(confirmed({}));
  for (const patch of [{revision:0},{shelved:false},{bindingKey:'different'},{siteKeys:[a.key]},{manageable:false}]) {
    assert.equal(confirmed(patch),false);
  }
  assert.equal(shelfConfirmed(initial,{shops:[a,b],bindings:[{...grant,revision:2}]}), false);
  const restore = shelfTargets(shops,[updated]).get(a.key);
  assert.equal(shelfConfirmed(restore,{shops:[a,b],bindings:[{...grant,revision:2}]}),true);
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
  assert.equal(scope(shops,{shelved:'1'},'violations').total,21);
  assert.equal(scope(shops,{dueDays:3},'violations').total,0);
  assert.equal(scope(shops,{unreplied:1},'health').total,0);
  assert.equal(last.metrics.negative.length,21);
  const targets = shelfTargets(shops,[{...grant,shelved:true,siteKeys:[shelved[20].key]}]);
  const html = renderWebsite(last,{targets});
  assert.match(html, /已搁置 \(21\)/);
  assert.match(html, />还原<\/button>/);
  assert.doesNotMatch(html, />搁置<\/button>/);
});
