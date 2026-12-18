import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {previewShopPlan} from '../operations-service/preview-shops.mjs';
import {previewPictures,seedPreviewCatalog} from '../operations-service/preview-catalog.mjs';
import {productPage,webRiskCounts} from '../operations-service/product-risk.mjs';
import {readView,websiteScope} from '../operations-service/web-filters.js';
import {productMarkup} from '../operations-service/web-products.js';

const origin='http://127.0.0.1:18450', owner='xinggui-local', now=Date.UTC(2026,11,18,3);
const seed=(db,plan)=>db.transaction(tx=>seedPreviewCatalog(tx,origin,owner,plan.keys,now));

test('integrated preview rejects another origin, owner or site set without altering a shop',async t=>{
  const {db}=await fixture(t,{origin});
  const plan=previewShopPlan(origin,now);
  await plan.populate(db);
  const shops=async()=>(await db.query('SELECT shop_key,snapshot FROM operations_shops ORDER BY shop_key')).rows;
  const before=await shops();
  await assert.rejects(seedPreviewCatalog(db,'https://operations.invalid',owner,plan.keys,now),/仅限本机/);
  await assert.rejects(seedPreviewCatalog(db,origin,'other',plan.keys,now),/仅限本机/);
  await assert.rejects(seed(db,plan),/账号不匹配/);
  await db.query('UPDATE operations_owner SET username=$1 WHERE singleton=1',[owner]);
  await assert.rejects(seed(db,{keys:plan.keys.slice(1)}),/初始模拟店/);
  await assert.rejects(seed(db,{keys:[...plan.keys.slice(1),'other']}),/初始模拟店/);
  assert.deepEqual(await shops(),before);
  assert.equal((await db.query('SELECT 1 FROM operations_products')).rows.length,0);
});

test('integrated preview keeps IDs consistent across shop tickets, risk counts, catalog and local pictures',async t=>{
  const {db}=await fixture(t,{origin});
  const plan=previewShopPlan(origin,now);
  await db.query('UPDATE operations_owner SET username=$1 WHERE singleton=1',[owner]);
  await plan.populate(db);
  await seed(db,plan);
  await assert.rejects(plan.populate(db),/空模拟库/);
  const {rows:shops}=await db.query('SELECT shop_key AS key,region,name,snapshot FROM operations_shops ORDER BY region');
  assert.equal(shops.length,8);
  assert.equal(shops.find(s=>s.region==='US').snapshot.reviews.records.length,101);
  await webRiskCounts(db,shops);
  const links=new Set();
  for(const s of shops){
    const records=s.snapshot.violations?.records||[];
    for(const r of records){
      assert.match(r.record_id,/^9918\d{14}$/);
      if(r.product_id)assert.match(r.product_id,/^9917\d{14}$/);
    }
    for(const p of s.penaltyProducts||[]){
      assert.ok(records.some(r=>r.record_id===p.record_id && r.product_id===p.product_id));
      links.add([s.key,p.product_id,p.record_id].join('|'));
    }
  }
  assert.ok(links.size>0);
  const decorate=previewPictures(db,plan.keys);
  const view=readView(new URL('/tk/products',origin));
  const render=catalog=>productMarkup({...websiteScope(shops,view,now,{demo:false}),catalog});
  const source=await productPage(db,view);
  assert.deepEqual(source.totals,{live:10,removed:2,penalized:7,detected:219,onSale:208,last:now-23*60000});
  assert.ok(source.visible.length>0);
  assert.match(render(source),/globalselling\.com\/product\/edit/);
  const local=await decorate(structuredClone(source));
  assert.ok(local.visible.every(row=>row.previewOnly && /^\d+$/.test(row.product_id)));
  assert.ok(local.visible.some(row=>Number.isInteger(row.illustration)));
  const html=render(local);
  assert.match(html,/本机模拟商品/);
  assert.match(html,/sample-product/);
  assert.doesNotMatch(html,/globalselling|去 TikTok 处理/);
  assert.deepEqual(local.totals,source.totals);
  const second=await productPage(db,view);
  assert.deepEqual(second,source);
  assert.deepEqual(await decorate(second),local);
});
