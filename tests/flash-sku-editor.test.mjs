import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {sourceOnly,readSourceReference} from './source-reference.mjs';
import {FLASH_SKU_MODES,flashSkuEntries,flashSkuPage,resolveFlashSkuSetting,flashSkuPrice,editFlashSkuEntry,applyFlashSkuChanges} from '../src/flash-sku-editor.js';

const sku=(id,price)=>({sku_id:id,sku_name:`SKU ${id}`,sale_price_range:{lowest_price_value:price}});
const product={id:'123',product_id:'123',skus:[sku('11','50'),sku('12','100')]};
const config={mode:'discount',lowestSkuDiscount:20,otherSkuDiscount:30,lowestSkuReduction:2,otherSkuReduction:3,limitTotal:9,skuOverrides:{}};
const originalOwner=()=>{
  const factory=vm.runInNewContext(readSourceReference('project/common/flashSaleSkuSettings__chance__2Jjk8.js'),{a3_0x147ff1(){}},{timeout:1000});
  const exports={};
  factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exports);
  return exports;
};
const accepts=callback=>{try{callback();return true;}catch{return false;}};

test('single and batch entry lists share twenty-SKU pages and unambiguous keys',()=>{
  const single=flashSkuEntries([{id:'a:b',skus:Array.from({length:21},(_,i)=>sku(String(i),10))}]);
  assert.equal(flashSkuPage(single).entries.length,20);
  assert.equal(flashSkuPage(single,2).entries[0].skuId,'20');
  assert.equal(flashSkuPage(single,99).page,2);
  const batch=flashSkuEntries([{id:'a:b',skus:[sku('c',1),sku('',1),sku(null,1)]},{id:'a',skus:[sku('b:c',1),sku(0,1)]}]);
  assert.equal(batch.length,3);
  assert.equal(new Set(batch.map(entry=>entry.key)).size,3);
  assert.deepEqual(FLASH_SKU_MODES.map(([mode])=>mode),['discount','price_cut','fixed_price']);
  assert.deepEqual(flashSkuEntries([{id:'empty',skus:{}},{id:'mixed',skus:[null,undefined,sku('kept',1)]}]).map(entry=>entry.skuId),['kept']);
});

test('effective row settings match the source owner including lowest ties and invalid-price fallback',sourceOnly,()=>{
  const original=originalOwner();
  for(const prices of [['50','100'],['50','50'],['invalid','10'],['10','invalid'],['','20']]){
    const p={...product,skus:prices.map((price,i)=>sku(String(i),price))};
    for(const mode of ['discount','price_cut'])for(const setting of [undefined,{limitTotal:0},{price:{mode:'fixed_price',value:12}},{price:{mode:'discount',value:undefined}}]){
      const c={...config,mode,skuOverrides:setting?{'123':{'0':setting}}:{}};
      for(const s of p.skus)assert.deepEqual(resolveFlashSkuSetting(p,s,c),{...original.resolveFlashSaleSkuSettings(p,s,c)});
    }
  }
  assert.equal(resolveFlashSkuSetting(product,product.skus[0],{...config,lowestSkuDiscount:'25'}).value,25);
  assert.equal(resolveFlashSkuSetting(product,product.skus[0],{...config,lowestSkuDiscount:''}).value,undefined);
});

test('displayed preview matches original price helpers across modes and store precision',sourceOnly,()=>{
  const original=originalOwner();
  for(const region of ['TH','JP'])for(const raw of ['50','14000','0.01','',undefined,'invalid']){
    const p={...product,skus:[sku('11',raw)]};
    for(const price of [undefined,{mode:'discount',value:20},{mode:'price_cut',value:0.1},{mode:'fixed_price',value:35},{mode:'fixed_price',value:undefined}]){
      const c={...config,skuOverrides:price?{'123':{'11':{price}}}:{}};
      assert.equal(flashSkuPrice(p,p.skus[0],c,false,region),original.getFlashSaleSkuPrice(p,p.skus[0],c,region));
      assert.equal(flashSkuPrice(p,p.skus[0],c,true,region),original.getProductDiscountSkuPrice(p,p.skus[0],c,region));
    }
  }
});

test('row edits are immediate, preserve independent fields, and keep cleared prices explicitly invalid',()=>{
  const [entry]=flashSkuEntries([product]);
  const base={...config,skuOverrides:{untouched:{other:{limitTotal:5}}}};
  const limited=editFlashSkuEntry(base,entry,'limit','');
  assert.deepEqual(limited.skuOverrides['123']['11'],{limitTotal:0});
  assert.equal(resolveFlashSkuSetting(product,entry.sku,limited).value,20);
  const cleared=editFlashSkuEntry(limited,entry,'price','');
  assert.deepEqual(cleared.skuOverrides['123']['11'],{limitTotal:0,price:{mode:'discount',value:undefined}});
  assert.equal(resolveFlashSkuSetting(product,entry.sku,cleared).value,undefined);
  const typed=editFlashSkuEntry(cleared,entry,'price','12.5');
  const sameMode=editFlashSkuEntry(typed,entry,'mode','discount');
  assert.equal(sameMode.skuOverrides['123']['11'].price.value,12.5);
  const switched=editFlashSkuEntry(typed,entry,'mode','fixed_price');
  assert.deepEqual(switched.skuOverrides['123']['11'],{limitTotal:0,price:{mode:'fixed_price',value:undefined}});
  const reset=editFlashSkuEntry(switched,entry,'reset');
  assert.equal(reset.skuOverrides['123'],undefined);
  assert.equal(reset.skuOverrides.untouched,base.skuOverrides.untouched);
  assert.equal(base.skuOverrides['123'],undefined);
});

test('batch changes affect selected entries only and restore defaults removes whole entries',()=>{
  const entries=flashSkuEntries([product]);
  const base={...config,skuOverrides:{'123':{'11':{limitTotal:6},'12':{price:{mode:'discount',value:undefined}}}}};
  const next=applyFlashSkuChanges(base,[entries[0]],{mode:'fixed_price',value:35});
  assert.deepEqual(next.skuOverrides['123']['11'],{limitTotal:6,price:{mode:'fixed_price',value:35}});
  assert.equal(next.skuOverrides['123']['12'],base.skuOverrides['123']['12']);
  assert.deepEqual(base.skuOverrides['123']['11'],{limitTotal:6});
  const unlimited=applyFlashSkuChanges(next,[entries[0]],{limitTotal:0});
  assert.deepEqual(unlimited.skuOverrides['123']['11'],{limitTotal:0,price:{mode:'fixed_price',value:35}});
  assert.equal(applyFlashSkuChanges(unlimited,entries,{reset:true}).skuOverrides['123'],undefined);
  assert.throws(()=>applyFlashSkuChanges(base,entries,{}),/请填写/);
});

test('batch apply validation matches source on only the proposed selected price entries',sourceOnly,()=>{
  const original=originalOwner(),[entry]=flashSkuEntries([product]);
  for(const discount of [false,true])for(const mode of ['discount','price_cut','fixed_price'])for(const value of [NaN,-1,0,0.01,1,20,50,89,90]){
    const proposed={...config,skuOverrides:{'123':{'11':{price:{mode,value}}}}};
    const originalAccepts=accepts(()=>discount?original.validateProductDiscountSkuOverrides([product],proposed):original.validateFlashSaleSkuOverrides([product],proposed,'TH'));
    assert.equal(accepts(()=>applyFlashSkuChanges(config,[entry],{discount,mode,value,region:'TH'})),originalAccepts,`${discount}/${mode}/${value}`);
  }
  const broken={...product,skus:[sku('11','invalid')]},[brokenEntry]=flashSkuEntries([broken]);
  assert.doesNotThrow(()=>applyFlashSkuChanges(config,[brokenEntry],{discount:true,value:20}));
  assert.throws(()=>applyFlashSkuChanges(config,[brokenEntry],{value:20}),/原价无效/);
  assert.doesNotThrow(()=>applyFlashSkuChanges(config,[brokenEntry],{limitTotal:0}));
  for(const limitTotal of [-1,1.5,1000])assert.throws(()=>applyFlashSkuChanges(config,[entry],{limitTotal}),/整数/);
});
