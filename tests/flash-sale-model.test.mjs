import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {buildDiscountProducts,buildFlashSaleProducts,discountSchedule,filterFlashSaleProducts,flashSaleSchedule,previewDiscountPrices,previewFlashPrices} from '../src/flash-sale-model.js';

test('flash candidates match lists of product or SKU IDs and exact SKU names, then apply exclusions and numeric prices',()=>{
  const a={id:'9007199254740993001',name:'Alpha 棉布',skus:[{sku_id:'9007199254740993999',sku_name:'  Blue / M '}],priceRange:{lowest_price_value:'10.0'}};
  const b={id:'9007199254740993002',name:'Beta',activityTypes:[11],priceRange:{lowest_price_value:'2.5'}};
  const c={id:'9007199254740993003',name:'Missing price'};
  const products=[a,b,c];
  assert.deepEqual(filterFlashSaleProducts(products,{productIds:`${a.skus[0].sku_id}, ${b.id}, ${b.id}`}),[a,b]);
  assert.deepEqual(filterFlashSaleProducts(products,{keyword:'Blue / M'}),[a]);
  assert.deepEqual(filterFlashSaleProducts(products,{keyword:'blue / m'}),[]);
  assert.deepEqual(filterFlashSaleProducts(products,{productIds:b.id,keyword:'ALPHA'}),[]);
  assert.deepEqual(filterFlashSaleProducts(products,{sort:'asc'}),[b,a,c]);
  assert.deepEqual(filterFlashSaleProducts(products,{sort:'desc'}),[a,b,c]);
  const exclusions={promotionTypes:[11],excluded:new Set([a.id])};
  assert.deepEqual(filterFlashSaleProducts(products,exclusions),[c]);
  assert.deepEqual(filterFlashSaleProducts(products,{...exclusions,showExcluded:true}),[a,b]);
});

test('promotion sorting does not invent a product price from SKU values or formatted currency strings',()=>{
  const products=[9,2,7,1,8,3,6,4,5].map((price,index)=>({id:String(index),priceRange:{lowest_price:`฿${price}.00`},skus:[{sku_id:`s${index}`,sale_price_range:{lowest_price_value:String(price)}}]}));
  for(const sort of ['asc','desc'])assert.deepEqual(filterFlashSaleProducts(products,{sort}).map(product=>product.id),products.map(product=>product.id));
  const mixed=[products[0],{id:'high',priceRange:{lowest_price_value:'30'},skus:[{sale_price_range:{lowest_price_value:'1'}}]},products[1],{id:'low',priceRange:{lowest_price_value:'10'},skus:[{sale_price_range:{lowest_price_value:'100'}}]},products[2]];
  assert.deepEqual(filterFlashSaleProducts(mixed,{sort:'asc'}).map(product=>product.id),['low','high','0','1','2']);
  assert.deepEqual(filterFlashSaleProducts(mixed,{sort:'desc'}).map(product=>product.id),['high','low','0','1','2']);
  assert.deepEqual(mixed.map(product=>product.id),['0','high','1','low','2']);
});

test('promotion sorting agrees with the original comparator when product numeric prices are absent but SKU prices exist',sourceOnly,()=>{
  const source=readSourceReference('modules/a5515a6e7f731bed0e9e.js'),definitions=source.match(/(_0x35db4d = [\s\S]*?),\n    _0x3f3ef4 =/);
  assert.ok(definitions,'original numeric price reader and comparator are present');
  const original=vm.runInNewContext(`(()=>{const ${definitions[1]};return _0x511011;})()`,{_0x2abdbd:()=>''});
  const missing=[9,2,7,1,8,3,6,4,5].map((price,index)=>({product_id:String(index),sale_price_range:{lowest_price:`฿${price}.00`},skus:[{sku_id:`s${index}`,sale_price_range:{lowest_price_value:String(price)}}]}));
  const mixed=[missing[0],{product_id:'high',sale_price_range:{lowest_price_value:'30'}},missing[1],{product_id:'low',sale_price_range:{lowest_price_value:'10'}},...missing.slice(2),{product_id:'invalid',sale_price_range:{lowest_price_value:'Infinity'}}];
  for(const raw of [missing,mixed])for(const sort of ['asc','desc']){
    const normalized=raw.map(product=>({...product,id:product.product_id,priceRange:product.sale_price_range}));
    assert.deepEqual(filterFlashSaleProducts(normalized,{sort}).map(product=>product.id),Array.from(original(raw,sort==='asc'?'ascend':'descend'),product=>product.product_id));
  }
});

test('custom flash sale windows use the shop timezone and split after 72 hours',()=>{
  const now=Date.parse('2026-03-20T00:00:00Z')/1000;
  const schedule=flashSaleSchedule({timeType:'custom',start:'2026-03-27T10:00',end:'2026-03-31T10:00'},'Europe/Berlin',now);
  assert.equal(schedule.length,2);
  assert.equal(schedule[0].start,Date.parse('2026-03-27T09:00:00Z')/1000);
  assert.equal(schedule[1].start-schedule[0].start,259200);
  assert.equal(schedule[1].start-schedule[0].end,60);
  assert.equal(schedule[1].end,Date.parse('2026-03-31T08:00:00Z')/1000);
  assert.throws(()=>flashSaleSchedule({timeType:'custom',start:'2026-03-29T02:30',end:'2026-03-30T10:00'},'Europe/Berlin',now),/时区中无效/);
});

test('product discount uses one window, its own SKU rates and separate limits',()=>{
  const now=Date.parse('2026-03-20T00:00:00Z')/1000;
  const config={start:'2026-03-30T10:00:07',end:'2026-04-04T10:30:00',lowestSkuDiscount:25,otherSkuDiscount:17,
    limitUser:2,limitTotal:3,skuOverrides:{'1':{'4':{price:{mode:'discount',value:12.5},limitTotal:0}}}};
  const windows=discountSchedule(config,'Asia/Bangkok',now);
  assert.equal(windows.length,1);
  assert.equal(windows[0].start,Date.parse('2026-03-30T03:00:07Z')/1000);
  assert.throws(()=>discountSchedule({...config,end:'2026-03-30T10:10:07'},'Asia/Bangkok',now),/长于 10 分钟/);
  const skus=[{sku_id:'2',sale_price_range:{lowest_price_value:'50'}},{sku_id:'3',sale_price_range:{lowest_price_value:'20'}},
    {sku_id:'4',sale_price_range:{lowest_price_value:'20'}}];
  const [product]=buildDiscountProducts([{id:'1',skus}],config);
  assert.deepEqual(product.user_purchase_limit,{limit_dimension:4,purchase_max_quantity:2});
  assert.deepEqual(product.skus.map(sku=>sku.discount_percentage),['17','25','12.5']);
  assert.deepEqual(product.skus.map(sku=>sku.total_purchase_limit?.purchase_max_quantity),[3,3,undefined]);
  assert.deepEqual(product.skus[0].user_purchase_limit,{limit_dimension:-1,purchase_max_quantity:-1});
});

test('discount previews use the original precision and both builders reject an obsolete SKU setting',()=>{
  const product={id:'123',skus:[{sku_id:'11',sale_price_range:{lowest_price_value:'29.99'}}]};
  const config={lowestSkuDiscount:16.5,otherSkuDiscount:20,mode:'discount'};
  assert.equal(previewDiscountPrices(product,config)[0].price,'25.04');
  const stale={...config,skuOverrides:{'123':{'12':{limitTotal:1}}}};
  assert.throws(()=>buildDiscountProducts([product],stale),/SKU 12 已不在当前商品快照/);
  assert.throws(()=>buildFlashSaleProducts([product],stale,'TH'),/SKU 12 已不在当前商品快照/);
});

test('live SKU drafts retain the original creation-time validation for discounts and limits',()=>{
  const product={id:'123',skus:[{sku_id:'11',sale_price_range:{lowest_price_value:'50'}}]};
  const config={mode:'discount',lowestSkuDiscount:20,otherSkuDiscount:20};
  const withSetting=setting=>({...config,skuOverrides:{'123':{'11':setting}}});
  for(const setting of [{price:{mode:'discount',value:99}},{price:{mode:'fixed_price',value:0}},
    {price:{mode:'price_cut',value:-1}},{limitTotal:1.5},{limitTotal:1000}]){
    assert.throws(()=>buildFlashSaleProducts([product],withSetting(setting),'TH'));
  }
  const [result]=buildFlashSaleProducts([product],withSetting({price:{mode:'discount',value:12.5},limitTotal:0}),'TH');
  assert.equal(result.skus[0].flash_sale_price,'43.75');
  assert.equal(result.skus[0].total_purchase_limit,undefined);
  const empty=withSetting({price:{mode:'discount',value:undefined}});
  assert.equal(previewFlashPrices(product,empty,'TH')[0].price,null);
  assert.equal(previewDiscountPrices(product,empty)[0].price,null);
  assert.throws(()=>buildFlashSaleProducts([product],empty,'TH'),/价格设置无效/);
});

test('SKU draft validation agrees with the isolated v3.2.2 owner',sourceOnly,()=>{
  const factory=vm.runInNewContext(readSourceReference('project/common/flashSaleSkuSettings__chance__2Jjk8.js'),{a3_0x147ff1(){}},{timeout:1000});
  const original={};
  factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},original);
  const product={id:'123',product_id:'123',skus:[{sku_id:'11',sale_price_range:{lowest_price_value:'50'}}]};
  const accepts=callback=>{try{callback();return true;}catch{return false;}};
  for(const setting of [{},{limitTotal:0},{limitTotal:999},{limitTotal:1.5},{limitTotal:1000},
    {price:{mode:'discount',value:1}},{price:{mode:'discount',value:89}},{price:{mode:'discount',value:99}},{price:{mode:'discount',value:undefined}},
    {price:{mode:'fixed_price',value:0}},{price:{mode:'fixed_price',value:35}},{price:{mode:'fixed_price',value:50}},
    {price:{mode:'price_cut',value:0}},{price:{mode:'price_cut',value:1}},{price:{mode:'price_cut',value:-1}}]){
    const config={mode:'discount',lowestSkuDiscount:20,otherSkuDiscount:20,skuOverrides:{'123':{'11':setting}}};
    assert.equal(accepts(()=>buildFlashSaleProducts([product],config,'TH')),
      accepts(()=>original.validateFlashSaleSkuOverrides([product],config,'TH')),JSON.stringify(setting));
    assert.equal(accepts(()=>buildDiscountProducts([product],config)),
      accepts(()=>original.validateProductDiscountSkuOverrides([product],config)),JSON.stringify(setting));
  }
});
