import test from 'node:test';
import assert from 'node:assert/strict';
import {createPromotionExclusionStore,promotionExclusionPrefix} from '../src/promotion-exclusions.js';
const context={sellerId:'9007199254740993123',region:'TH'},id='9007199254740993124';
function storageFixture(){
  const values={};
  return {values,async get(keys){return Object.fromEntries(keys.filter(key=>Object.hasOwn(values,key)).map(key=>[key,structuredClone(values[key])]));},
    async set(changes){Object.assign(values,structuredClone(changes));},async remove(keys){for(const key of keys)delete values[key];}};
}

test('read pages refresh excluded metadata and preserve exclusion identity/time and absent records',async()=>{
  const storage=storageFixture(),update=createPromotionExclusionStore(storage),key=promotionExclusionPrefix(context)+id;
  storage.values[key]={id,name:'旧名',stock:10,excludedAt:123};
  const otherKey=promotionExclusionPrefix(context)+'2';storage.values[otherKey]={id:'2',name:'其他类目',excludedAt:456};
  await update(context,{action:'refresh',products:[{id,name:'新名',stock:2,activityDetails:[{id:'99',name:'活动',promotionDetailType:9}]},{id:'3',name:'未排除'}]});
  assert.equal(storage.values[key].name,'新名');assert.equal(storage.values[key].stock,2);assert.equal(storage.values[key].excludedAt,123);
  assert.deepEqual(storage.values[key].activityDetails,[{id:'99',name:'活动',promotionDetailType:9}]);
  assert.deepEqual(storage.values[otherKey],{id:'2',name:'其他类目',excludedAt:456});
  assert.equal(storage.values[promotionExclusionPrefix(context)+'3'],undefined);
});

test('serialized refresh never resurrects a concurrent restoration, and another shop is isolated',async()=>{
  const storage=storageFixture(),update=createPromotionExclusionStore(storage),product={id,name:'候选'};
  await update(context,{action:'exclude',products:[product]});
  await Promise.all([update(context,{action:'restore',ids:[id]}),update(context,{action:'refresh',products:[product]})]);
  assert.equal(storage.values[promotionExclusionPrefix(context)+id],undefined);
  const other={...context,sellerId:'2'};await update(other,{action:'exclude',products:[product]});
  assert.equal(storage.values[promotionExclusionPrefix(context)+id],undefined);
  assert.equal(storage.values[promotionExclusionPrefix(other)+id].name,'候选');
  await assert.rejects(update(other,{action:'restore',ids:[id]},async()=>{throw new Error('stale scope');}),/stale scope/);
  assert.ok(storage.values[promotionExclusionPrefix(other)+id]);
});

test('snapshot RPC failures are observable and preserve stale-scope information',async t=>{
  const previous=globalThis.chrome;let response={ok:false,error:'磁盘空间不足'};
  globalThis.chrome={runtime:{id:'fixture',sendMessage:async()=>response}};
  t.after(()=>{if(previous===undefined)delete globalThis.chrome;else globalThis.chrome=previous;});
  const platform=await import('../src/platform.js?promotion-storage-test');
  await assert.rejects(platform.saveFlashSnapshot(context,[],0,1,0),/磁盘空间不足/);
  response={ok:false,error:'旧页面',scopeChanged:true};
  await assert.rejects(platform.saveFlashSnapshot(context,[],0,1,0),error=>error.scopeChanged&&error.message==='旧页面');
  response={ok:true};await platform.saveFlashSnapshot(context,[],0,1,0);
});
