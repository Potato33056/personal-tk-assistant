import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {normalizeProductStats,normalizeProductOffer,productMetricKeys,recentProductDates} from '../src/operations-product-values.js';

test('product performance matches all 23 workbench columns and excludes merchant extras',async()=>{
  const config=JSON.parse(await readFile(new URL('../src/product-metrics.json',import.meta.url),'utf8'));
  assert.deepEqual(productMetricKeys,config.options.map(option=>option.key));
  assert.equal(new Set(productMetricKeys).size,23);
  const input=Object.fromEntries(productMetricKeys.map(key=>[key,'0']));
  const values=normalizeProductStats({...input,video_order_cnt:3,private:'secret'});
  assert.deepEqual(Object.keys(values),productMetricKeys);
  for(const [key,value] of Object.entries(values))assert.deepEqual(value,key.endsWith('gmv')?{amount:'0'}:0);
  assert.deepEqual(normalizeProductStats(values),values);
});

test('missing metrics, implausible counts and display amounts never become real zeroes or inferred currencies',()=>{
  const result=normalizeProductStats({
    pv:'9',unit_sold_cnt:'90071992547409933001',order_cnt:Number.MAX_SAFE_INTEGER+1,
    video_uv:-1,product_card_uv:1.7,product_card_pv:true,video_pv:'3e7',video_buyer_cnt:' ',
    video_ctr:'1',video_cvr:0.5,product_card_ctr:'25%',product_card_cvr:1.01,
    gmv:{amount_formatted:'$10.20'},product_card_gmv:{amount:'123456789012345678.12340',currency:'usd',private:'omit'},
    video_gmv:{amount:7,currency:'$'}
  });
  assert.deepEqual(result,{pv:9,unit_sold_cnt:'90071992547409933001',video_ctr:1,video_cvr:0.5,
    product_card_gmv:{amount:'123456789012345678.12340',currency:'USD'},video_gmv:{amount:'7'}});
  assert.deepEqual(normalizeProductStats(result),result);
  assert.deepEqual(normalizeProductStats(null),{});
});

test('offer values are idempotent and contain only verified inventory, prices, currency and promotion metadata',()=>{
  const offer=normalizeProductOffer({stock:'0',currency:'thb',min_promotion_price:'0',max_promotion_price:'7.2000',
    promotions:[{promotion_id:'90071992547409932111',promotion_name:' 活动 ',coupon:'secret'},{promotion_id:2},{promotion_name:'其他'},null],token:'secret'});
  assert.deepEqual(offer,{stock:0,currency:'THB',min_promotion_price:'0',max_promotion_price:'7.2000',
    promotions:[{promotion_id:'90071992547409932111',promotion_name:'活动'},{promotion_id:'2'},{promotion_name:'其他'}]});
  assert.deepEqual(normalizeProductOffer(offer),offer);
  assert.deepEqual(normalizeProductOffer({stock:'90071992547409932111',min_promotion_price:false,max_promotion_price:'฿2.00',
    currency:'',promotions:[{},null,{promotion_id:Number.MAX_SAFE_INTEGER+1,promotion_name:'\0'}]}),{});
  assert.deepEqual(normalizeProductOffer({promotions:[]}),{promotions:[]});
  assert.deepEqual(normalizeProductOffer(null),{});
});

test('automatic date bounds follow workbench local calendar days with both endpoints included',()=>{
  assert.deepEqual(recentProductDates(undefined,new Date(2026,0,1,0,5).getTime()),['2025-12-25','2026-01-01']);
  assert.deepEqual(recentProductDates(7,new Date(2024,2,7,23,59).getTime()),['2024-02-29','2024-03-07']);
  assert.deepEqual(recentProductDates(15,new Date(2026,2,10,0,1).getTime()),['2026-02-23','2026-03-10']);
});
