import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {previewShopPlan} from '../operations-service/preview-shops.mjs';
import {previewPictures,seedPreviewCatalog} from '../operations-service/preview-catalog.mjs';
import {productPage,webRiskCounts} from '../operations-service/product-risk.mjs';
import {readView,websiteScope} from '../operations-service/web-filters.js';
import {productMarkup} from '../operations-service/web-products.js';
import {demoCatalog} from '../operations-service/web-product-demo.js';
import {keywordStatus} from '../operations-service/web-product-model.js';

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
  assert.deepEqual(source.totals,{live:10,removed:2,penalized:7,detected:219,onSale:208,
    coverage:{checked:208,total:209,complete:false},last:now-23*60000});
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

test('169/173: legacy library survives two starts and review text stays with the matching owner and status',async t=>{
  const {db,restart}=await fixture(t,{prepare:db=>db.exec(`
    CREATE TABLE operations_keywords (
      id bigserial PRIMARY KEY,keyword text NOT NULL,reason text NOT NULL,audience text NOT NULL,
      audit text NOT NULL,created_by text NOT NULL,updated_at bigint NOT NULL,removed_at bigint);
    CREATE TABLE operations_brands (
      id bigserial PRIMARY KEY,keyword text NOT NULL,region text,source text,occurrences integer,
      reason text NOT NULL,evidence text,ignored boolean NOT NULL);
    INSERT INTO operations_keywords(keyword,reason,audience,audit,created_by,updated_at) VALUES
      ('旧词','保留','self','effective','local-fixture',1),
      ('共享','保留','global','approved','another',2),
      ('本人的词','保留','global','pending','local-fixture',3);
    INSERT INTO operations_brands(keyword,region,source,occurrences,reason,evidence,ignored)
      VALUES ('示例',null,'手工',1,'保留','旧说明',false);`)});
  const words=()=>productPage(db,{page:'keywords'});
  const brands=()=>productPage(db,{page:'penalty-library'});
  assert.equal((await words()).total,3);
  const old=(await brands()).visible[0];
  assert.equal(old.evidence,'旧说明');
  assert.equal(old.reason_tags,undefined);
  assert.equal(old.region,null);
  await db.exec(`UPDATE operations_keywords SET audit_note='不应显示',audit_by_username='隐藏';
    UPDATE operations_brands SET evidence_countries=ARRAY['SG','SG','<b>','US',NULL];`);
  await restart();
  assert.doesNotMatch(JSON.stringify(await words()),/不应显示|隐藏/);
  const current=(await brands()).visible[0];
  assert.deepEqual(current,{...old,reason_tags:{countries:['SG','US']}});
  await db.query("UPDATE operations_keywords SET audit='rejected',audit_note='请核对' WHERE keyword='本人的词'");
  const after=await words();
  assert.equal(after.visible.find(k=>k.keyword==='本人的词').audit_note,'请核对');
  assert.doesNotMatch(JSON.stringify(after),/不应显示|隐藏/);
});

test('169/173: signed-in preview retains the review explanations and distinct evidence countries',async t=>{
  const {db}=await fixture(t,{origin});
  const plan=previewShopPlan(origin,now);
  await db.query('UPDATE operations_owner SET username=$1 WHERE singleton=1',[owner]);
  await plan.populate(db);
  await seed(db,plan);
  const reference=demoCatalog([],now);
  const view={page:'keywords'};
  const words=await productPage(db,view);
  assert.equal(words.total,14);
  for(const item of words.visible) {
    const source=reference.keywords.find(k=>k.keyword===item.keyword);
    assert.deepEqual(keywordStatus(item),keywordStatus(source),item.keyword);
    assert.equal(item.can_delete,item.audience==='self');
  }
  const html=productMarkup({view,catalog:words});
  assert.match(html,/审核人 平台审核/);
  assert.match(html,/用作普通描述的词容易误判正常商品/);
  const library={page:'penalty-library',size:'200'};
  const brands=await productPage(db,library);
  const countries=brands.visible.filter(b=>b.reason_tags?.countries.length);
  assert.ok(countries.length>0);
  for(const b of brands.visible) {
    const source=reference.brands.find(k=>k.keyword===b.keyword && k.region===b.region);
    assert.deepEqual(b.reason_tags?.countries||[],source.reason_tags.countries);
  }
  assert.match(productMarkup({view:library,catalog:brands}),/data-brand-tip=/);
  assert.doesNotMatch(JSON.stringify(await productPage(db,{page:'products'})),/audit_note|audit_by_username|reason_tags/);
});
