import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyDiscountTimeDefaults,discountSchedule,filterFlashSaleProducts} from '../src/flash-sale-model.js';
import {waitForNextPromotionBatch} from '../src/flash-sale-task.js';
import {readFlashSalePage} from '../src/flash-sale-adapter.js';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';

test('new discount periods use shop time with the original five-minute start and 88-day duration across DST',()=>{
  const now=Date.parse('2026-03-28T12:00:00Z')/1000;
  for(const zone of ['Europe/Berlin','Asia/Bangkok','America/New_York']){
    const config=applyDiscountTimeDefaults({lowestSkuDiscount:20},zone,now);
    const [period]=discountSchedule(config,zone,now);
    assert.equal(period.start,now+300);
    assert.equal(period.end-period.start,7603200);
    assert.equal(applyDiscountTimeDefaults(config,zone,now+600),config);
  }
});

test('discount synchronization never replaces an edited or explicitly cleared time draft',()=>{
  for(const config of [{start:''},{end:''},{start:'2027-01-01T10:00',end:'2027-01-02T10:00'}]){
    assert.equal(applyDiscountTimeDefaults(config,'Asia/Bangkok'),config);
  }
  assert.throws(()=>applyDiscountTimeDefaults({},''),/店铺时区/);
});

test('both promotion kinds wait five seconds between local-shop batches and honor a stop during that wait',async()=>{
  let release,stopped=false;
  const waits=[];
  const pending=waitForNextPromotionBatch({local:true,shouldStop:()=>stopped,wait:milliseconds=>{
    waits.push(milliseconds);return new Promise(resolve=>{release=resolve;});
  }});
  assert.deepEqual(waits,[5000]);
  stopped=true;release();
  assert.equal(await pending,false);
  assert.equal(await waitForNextPromotionBatch({local:false,wait:()=>{throw Error('cross-border shops do not wait');}}),true);
  assert.equal(await waitForNextPromotionBatch({local:true,shouldStop:()=>true,wait:()=>{throw Error('already stopped');}}),false);
});

test('promotion reads keep every first-record activity with exact IDs, including duplicate names, and ignore later abnormal records',async t=>{
  const sellerId='9007199254740993123',productId='9007199254740993124';
  const firstId='9007199254740993141',secondId='9007199254740993142';
  t.mock.method(globalThis,'fetch',async()=>Response.json({code:0,data:{seller:{seller_id:sellerId,shop_region:'TH',seller_type:2}}}));
  const result=await readFlashSalePage({page:1},'https://seller-th.tiktok.com/homepage',null,async()=>{},async()=>({
    ok:true,status:200,text:`{"code":0,"data":{"total_count":1,"products":[{"product_id":${productId},"product_name":"活动模拟商品","skus":[],"product_abnormal_info":{"abnormal_infos":[{"overlap_promotion_list":[{"seller_promotion_infos":[{"id":${firstId},"name":"同名活动","promotion_detail_type":11},{"id":${secondId},"name":"同名活动","promotion_detail_type":11}]}]},{"overlap_promotion_list":[{"seller_promotion_infos":[{"id":"later","name":"另一异常记录的秒杀","promotion_detail_type":9}]}]}]}}]}}`
  }));
  const [product]=result.products;
  assert.deepEqual(product.activities,['同名活动','同名活动']);
  assert.deepEqual(product.activityDetails,[{id:firstId,name:'同名活动',promotionDetailType:11},{id:secondId,name:'同名活动',promotionDetailType:11}]);
  assert.deepEqual(product.activityTypes,[11]);
  assert.deepEqual(filterFlashSaleProducts(result.products,{promotionTypes:[9]}),[product]);
  assert.deepEqual(filterFlashSaleProducts(result.products,{promotionTypes:[11]}),[]);
});

test('the recovered activity owner consumes the first abnormal record without deduplicating names',sourceOnly,()=>{
  const source=readSourceReference('modules/a5515a6e7f731bed0e9e.js');
  const expression=source.match(/_0x28bed6 = ([\s\S]*?),\n    _0x2ea659 =/);
  assert.ok(expression,'original promotion-activity owner is present');
  const original=vm.runInNewContext('('+expression[1]+')',{_0x2abdbd:()=>''});
  const activities=[{id:'1000000000000000001',name:'同名',promotion_detail_type:11},{id:'1000000000000000002',name:'同名',promotion_detail_type:11}];
  const product={product_abnormal_info:{abnormal_infos:[{overlap_promotion_list:[{seller_promotion_infos:activities}]},
    {overlap_promotion_list:[{seller_promotion_infos:[{id:'other',promotion_detail_type:9}]}]}]}};
  assert.deepEqual(original(product),activities);
});
