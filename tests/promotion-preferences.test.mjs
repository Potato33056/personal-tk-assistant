import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PROMOTION_FORM_FIELDS,promotionPreferenceKey,serializePromotionPreferences,restorePromotionPreferences} from '../src/promotion-preferences.js';

test('promotion forms use separate original keys and restore only the original form fields',()=>{
  assert.equal(promotionPreferenceKey('flashsales'),'flash_sale_form_data');
  assert.equal(promotionPreferenceKey('discounts'),'product_discount_form_data');
  assert.deepEqual(PROMOTION_FORM_FIELDS,['timeType','mode','hours','extensionCount','lowestSkuDiscount','otherSkuDiscount',
    'lowestSkuReduction','otherSkuReduction','limitTotal','limitUser','timeRange']);
  const saved={timeType:'hours',mode:'price_cut',hours:1.5,extensionCount:0,lowestSkuDiscount:20.5,otherSkuDiscount:10,
    lowestSkuReduction:0,otherSkuReduction:2,limitTotal:0,limitUser:undefined,titlePrefix:'自用前缀',timezoneName:'Asia/Bangkok',
    skuOverrides:{one:{two:{}}},sellerId:'old-shop',groupSize:100,apiKey:'secret',items:[{}]};
  const stored=serializePromotionPreferences('flashsales',saved);
  assert.deepEqual(stored,{timeType:'hours',mode:'price_cut',hours:1.5,extensionCount:0,lowestSkuDiscount:20.5,otherSkuDiscount:10,
    lowestSkuReduction:0,otherSkuReduction:2,limitTotal:0,titlePrefix:'自用前缀',timezoneName:'Asia/Bangkok'});
  const restored=restorePromotionPreferences('flashsales',stored);
  const {timezoneName,...expected}=stored;
  assert.deepEqual(restored,expected);
});

test('flash custom wall times round trip without browser timezone conversion or losing cleared drafts',()=>{
  const stored=serializePromotionPreferences('flashsales',{timeType:'custom',start:'2027-01-02T10:30:45',end:'2027-01-03T11:30',titlePrefix:''});
  assert.deepEqual(stored.timeRange,['2027-01-02T10:30:45','2027-01-03T11:30']);
  assert.deepEqual(restorePromotionPreferences('flashsales',stored),{timeType:'custom',start:'2027-01-02T10:30:45',end:'2027-01-03T11:30',titlePrefix:''});
  assert.deepEqual(restorePromotionPreferences('flashsales',{timeRange:['2027-01-02 10:30:45','']}),{start:'2027-01-02T10:30:45',end:''});
});

test('legacy Date and epoch millisecond range values are restored like the original date objects',()=>{
  const date=new Date(2027,0,2,10,30,45),millis=date.getTime();
  assert.deepEqual(serializePromotionPreferences('flashsales',{timeRange:[date,date]}),{timeRange:['2027-01-02 10:30:45','2027-01-02 10:30:45']});
  assert.deepEqual(restorePromotionPreferences('flashsales',{timeRange:[millis,date]}),{start:'2027-01-02T10:30:45',end:'2027-01-02T10:30:45'});
});

test('discount never persists or restores dates and forces custom discount without restoring old shop timezone',()=>{
  const config={timeType:'hours',mode:'price_cut',hours:1,limitUser:0,start:'2020-01-01T00:00',end:'2020-01-02T00:00',
    timeRange:['2020-01-01 00:00','2020-01-02 00:00'],titlePrefix:'折扣',skuOverrides:{a:{}}};
  assert.deepEqual(serializePromotionPreferences('discounts',config),{timeType:'hours',mode:'price_cut',hours:1,limitUser:0,titlePrefix:'折扣'});
  assert.deepEqual(restorePromotionPreferences('discounts',{...config,timezoneName:'old-zone'}),{timeType:'custom',mode:'discount',hours:1,limitUser:0,titlePrefix:'折扣'});
  assert.deepEqual(restorePromotionPreferences('discounts',{timeRange:config.timeRange}),{});
});

test('missing saved values do not override defaults, and source-permitted zero and decimal values survive',()=>{
  for(const value of [null,undefined,[],true,'bad'])assert.deepEqual(restorePromotionPreferences('flashsales',value),{});
  assert.deepEqual(restorePromotionPreferences('flashsales',{hours:null,limitTotal:0,limitUser:'',lowestSkuReduction:1.25}),{lowestSkuReduction:1.25,limitTotal:0,limitUser:''});
});

test('trial platform saves separate original preference records without persisting ephemeral configuration',async()=>{
  const previousLocal=globalThis.localStorage,previousSession=globalThis.sessionStorage;
  const values=new Map();
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  globalThis.sessionStorage={getItem:()=>null};
  try{
    const platform=await import('../src/platform.js?promotion-preferences-trial');
    await platform.savePromotionPreferences('flashsales',{timeType:'custom',start:'2027-01-01T10:00',end:'2027-01-02T10:00',skuOverrides:{a:1},apiKey:'secret'});
    await platform.savePromotionPreferences('discounts',{mode:'discount',lowestSkuDiscount:12.5,start:'old',end:'old'});
    const saved=await platform.loadSaved();
    assert.deepEqual(Object.keys(JSON.parse(values.get('personal-tk-v1'))).sort(),['flash_sale_form_data','product_discount_form_data']);
    assert.deepEqual(await platform.readPromotionPreferences('discounts'),{mode:'discount',lowestSkuDiscount:12.5,timeType:'custom'});
    assert.equal((await platform.readPromotionPreferences('flashsales')).start,'2027-01-01T10:00');
    assert.equal(JSON.stringify(saved).includes('secret'),false);
    assert.equal(JSON.stringify(saved).includes('skuOverrides'),false);
  }finally{
    if(previousLocal===undefined)delete globalThis.localStorage;else globalThis.localStorage=previousLocal;
    if(previousSession===undefined)delete globalThis.sessionStorage;else globalThis.sessionStorage=previousSession;
  }
});

test('extension platform reads and writes only the matching local form key',async()=>{
  const previous=globalThis.chrome,stored={},calls=[];
  globalThis.chrome={runtime:{id:'fixture'},storage:{local:{
    get:async keys=>{calls.push(keys);return Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in stored).map(key=>[key,stored[key]]));},
    set:async data=>Object.assign(stored,data)
  },session:{get:async()=>({})}}};
  try{
    const platform=await import('../src/platform.js?promotion-preferences-extension');
    await platform.savePromotionPreferences('flashsales',{hours:2,titlePrefix:'测试',skuOverrides:{}});
    assert.deepEqual(stored,{flash_sale_form_data:{hours:2,titlePrefix:'测试'}});
    assert.deepEqual(await platform.readPromotionPreferences('flashsales'),{hours:2,titlePrefix:'测试'});
    const saved=await platform.loadSaved();
    assert.deepEqual(saved.flash_sale_form_data,stored.flash_sale_form_data);
    assert.ok(calls.at(-1).includes('flash_sale_form_data'));
    assert.ok(calls.at(-1).includes('product_discount_form_data'));
  }finally{if(previous===undefined)delete globalThis.chrome;else globalThis.chrome=previous;}
});
