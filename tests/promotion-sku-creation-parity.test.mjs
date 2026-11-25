import assert from 'node:assert/strict';
import vm from 'node:vm';
import test from 'node:test';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {buildDiscountProducts} from '../src/flash-sale-model.js';

function loadFactory(file,dependencies={}){
  const factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){}},{timeout:1000}),exports={};
  factory(name=>name==='@parcel/transformer-js/src/esmodule-helpers.js'?{defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});},interopDefault:value=>({default:value})}:dependencies[name]||{}, {},exports);
  return exports;
}
function sourceRunner(){
  const settings=loadFactory('project/common/flashSaleSkuSettings__chance__2Jjk8.js');
  return loadFactory('modules/6b8a6eb7e306ce97f7f7.js',{'~common/flashSaleSkuSettings':settings,'~common/constant':{PRODUCT_DISCOUNT_CHUNK_SIZE_MAX:1000},'~common/brand':{brandText:text=>text},'~common/promotionTime':{normalizePromotionTimezoneName:value=>value,parsePromotionTime:value=>({unix:()=>value}),formatPromotionTime:()=>''},'~common/tiktokProductData':{validateProductDiscountPeriod(){}},dayjs:()=>({unix:()=>1000})}).runProductDiscountCreationTask;
}
const sku={sku_id:'sku-1',sale_price_range:{lowest_price_value:'50'}},product={id:'product-1',product_id:'product-1',skus:[sku]},config={lowestSkuDiscount:20,otherSkuDiscount:20,limitTotal:0,limitUser:0,timeRange:[2000,5000],timezoneName:'Asia/Bangkok'};
async function originalRequest(run,products,config){
  let payload;
  await run({products,config,chunkSize:1000,requestIdentity:{sellerId:'seller',region:'TH'},createRequest:async request=>{payload=request;return {code:0,data:{code:0,data:{promotion_id:'created'}}};},isScopeCurrent:()=>true,shouldStop:()=>false,requestStop(){},wait:async()=>{},onProgressStart(){},onProgress(){},onProgressComplete(){},randomSuffix:()=>''});
  return payload?.products;
}
test('discount request builder matches source 6b runtime for exact IDs, actual rates and omitted limits',sourceOnly,async()=>{
  const run=sourceRunner();
  for(const limits of [{},{limitTotal:null,limitUser:''},{limitTotal:0,limitUser:0},{limitTotal:999,limitUser:2}]){
    const value={...config,...limits},actual=await originalRequest(run,[product],value);
    assert.deepEqual(buildDiscountProducts([product],value),JSON.parse(JSON.stringify(actual)));
  }
});
test('source rejected missing/nonstring IDs and malformed discount overrides never produce a request',sourceOnly,async()=>{
  const run=sourceRunner(),cases=[
    {products:[{...product,id:undefined,product_id:undefined}]},{products:[{...product,id:1,product_id:1}]},
    {products:[{...product,skus:[{...sku,sku_id:''}]}]},{products:[{...product,skus:[{...sku,sku_id:1}]}]},
    ...[null,[],false,0].map(overrides=>({config:{skuOverrides:{'product-1':overrides}}})),
    {config:{skuOverrides:{'product-1':{'sku-1':[]}}}}
  ];
  for(const item of cases){const products=item.products||[product],value={...config,...item.config};await assert.rejects(originalRequest(run,products,value));assert.throws(()=>buildDiscountProducts(products,value));}
});
test('HTML numeric drafts adapt to the same source InputNumber payload',sourceOnly,async()=>{
  const typed={...config,lowestSkuDiscount:'20.25',otherSkuDiscount:'10',limitTotal:'0',limitUser:'2'},numeric={...typed,lowestSkuDiscount:20.25,otherSkuDiscount:10,limitTotal:0,limitUser:2};
  assert.deepEqual(buildDiscountProducts([product],typed),JSON.parse(JSON.stringify(await originalRequest(sourceRunner(),[product],numeric))));
});
