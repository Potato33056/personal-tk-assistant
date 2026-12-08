import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {PHONE_MODEL_SOURCES,parsePhoneModels,createPhoneModelCatalog,effectiveModelSettings,usableModelSources} from '../src/workbench-phone-models.js';
import {WORKBENCH_DEFAULTS,cleanSettings,preferredSupportedModels,validateDraft,hasModel} from '../src/workbench-model.js';
import {resolveWorkbenchShop,workbenchShopLabel} from '../src/workbench-shops.js';
import {readWorkbenchPageContext} from '../src/workbench-page-context.js';

const clock=Date.parse('2026-12-04T12:00:00Z');
const html={apple:'<h2>iPhone 18 Pro Max</h2><h2>iPhone 18 Pro</h2><h2>iPhone 17 Pro</h2>',google:'Pixel 11 Pro XL Pixel 11 Pro Pixel 10a',samsung:'<h2>Galaxy S26 | S26+</h2><h2>Galaxy A57 5G</h2>'};
function fixture(){
  const seed={version:1,attemptedAt:clock,sources:PHONE_MODEL_SOURCES.map(source=>({...source,models:parsePhoneModels(source.id,html[source.id]),checkedAt:clock,error:''}))};
  let saved;const calls=[];
  const storage={get:async()=>saved?{'workbench-phone-models-v1':saved}:{},set:async data=>{saved=structuredClone(data['workbench-phone-models-v1']);}};
  const service=createPhoneModelCatalog({storage,seedLoader:async()=>structuredClone(seed),now:()=>clock,fetcher:async(url,options)=>{calls.push({url,options});const id=PHONE_MODEL_SOURCES.find(source=>source.url===url).id;return {ok:true,text:async()=>html[id]};}});
  return {seed,storage,service,calls,saved:()=>saved};
}
test('official parsers ignore scripts and distinguish base, plus and 5G models',()=>{
  assert.deepEqual(parsePhoneModels('apple',html.apple+'<script>iPhone 99 Pro</script>'),['iPhone 18 Pro Max','iPhone 18 Pro','iPhone 17 Pro']);
  assert.deepEqual(parsePhoneModels('samsung',html.samsung),['Galaxy S26','Galaxy A57 5G','Galaxy S26+']);
  assert.equal(hasModel('Galaxy S26+','Galaxy S26'),false);
  assert.throws(()=>parsePhoneModels('apple','<h1>Verification required</h1>'));
});
test('fresh seed needs no network; explicit refresh is deduplicated and records only successful reads',async()=>{
  const f=fixture();assert.equal((await f.service.get()).sources.length,3);assert.equal(f.calls.length,0);
  await Promise.all([f.service.get({force:true}),f.service.get({force:true})]);
  assert.equal(f.calls.length,3);assert.equal(f.saved().attemptedAt,clock);
  assert.ok(f.calls.every(call=>call.options.credentials==='omit'&&call.options.redirect==='error'));
});
test('source failures retain last success dates and stale sources never become fresh',async()=>{
  const f=fixture(),old=clock-91*86400000;f.seed.sources[0].checkedAt=old;
  const service=createPhoneModelCatalog({storage:f.storage,seedLoader:async()=>f.seed,now:()=>clock,fetcher:async()=>{throw new Error('offline');}});
  const value=await service.get({force:true});assert.equal(value.sources[0].checkedAt,old);
  assert.equal(value.sources[0].error,'offline');assert.equal(usableModelSources(value,clock).length,2);
  const settings=effectiveModelSettings(WORKBENCH_DEFAULTS,value,clock);assert.ok(!settings.latestModels.some(name=>name.startsWith('iPhone')));
  assert.equal(settings.modelsReviewedOn,'2026-12-04');
});
test('automatic preference intersects official catalogue, product evidence and actual template',()=>{
  const f=fixture(),settings=effectiveModelSettings(WORKBENCH_DEFAULTS,f.seed,clock);
  assert.deepEqual(preferredSupportedModels(['iPhone 17 Pro','iPhone 18 Pro'],settings),['iPhone 18 Pro']);
  assert.deepEqual(preferredSupportedModels(['iPhone 17 Pro'],settings),['iPhone 17 Pro']);
  assert.deepEqual(preferredSupportedModels(['iPhone 99 Pro'],settings),[]);
  const draft={title:'Funda Galaxy S26+',description:'Protección',models:['Galaxy S26+']};
  assert.doesNotThrow(()=>validateDraft(draft,['Galaxy S26+'],['Galaxy S26+'],settings,{}));
  assert.deepEqual(validateDraft({...draft,models:['Galaxy S26']},['Galaxy S26+'],['Galaxy S26+'],settings,{}).models,['Galaxy S26+']);
  assert.doesNotThrow(()=>validateDraft({title:'Funda iPhone 17 Pro',description:'Funda flexible.'},['iPhone 17 Pro','iPhone 18 Pro'],['iPhone 17 Pro','iPhone 18 Pro'],settings,{}));
  assert.throws(()=>validateDraft({title:'Funda iPhone 18 Pro',description:'Compatible con iPhone Duo',models:['iPhone 18 Pro']},['iPhone 18 Pro'],['iPhone 18 Pro'],{...settings,latestModels:[...settings.latestModels,'iPhone Duo']},{}));
});
test('legacy explicit lists stay manual and automatic mode keeps their editable values',()=>{
  const legacy={temporaryShop:'Old name',latestModels:['iPhone 17 Pro'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-12-03'};
  assert.equal(cleanSettings(legacy).modelsMode,'manual');assert.equal(cleanSettings({}).modelsMode,'auto');
  const automatic=cleanSettings({...legacy,modelsMode:'auto'}),effective=effectiveModelSettings(automatic,fixture().seed,clock);
  assert.deepEqual(automatic.latestModels,['iPhone 17 Pro']);assert.ok(effective.latestModels.includes('iPhone 18 Pro'));
});
test('shop IDs survive name changes, duplicate aliases require an exact ID, legacy names still resolve',()=>{
  const shops=[{id:'1',name:'Platform A',nick:'SY-71',site:'MX'},{id:'2',name:'Platform B',nick:'SY-71',site:'MX'}];
  assert.equal(resolveWorkbenchShop(shops,'SY-71'),null);assert.equal(resolveWorkbenchShop(shops,'1').name,'Platform A');
  assert.equal(resolveWorkbenchShop(shops,'Platform B').id,'2');assert.equal(workbenchShopLabel(shops[0]),'SY-71');
  shops[0].nick='Renamed';assert.equal(resolveWorkbenchShop(shops,'1').nick,'Renamed');
});
test('serialized real shop reader retains ERP nickname, platform name and string ID only',async()=>{
  const url='https://erp.91miaoshou.com/tiktok/collect_box/items';
  const context={location:{href:url,origin:'https://erp.91miaoshou.com',pathname:'/tiktok/collect_box/items'},document:{querySelectorAll:()=>[],readyState:'complete'},fetch:async endpoint=>({ok:true,json:async()=>endpoint.includes('getAccountInfo')?{result:'success',accountId:'A'}:{data:{shopList:[{shopId:'12345678901234567890',platformShopName:'Platform name',shopNick:'SY-71',site:'MX',accessToken:'secret'},{shopId:'2',platformShopName:'Other',site:'US'}]}}})};
  const result=await vm.runInNewContext('('+readWorkbenchPageContext.toString()+')('+JSON.stringify({expectedUrl:url,includeShops:true})+')',context);
  assert.deepEqual(JSON.parse(JSON.stringify(result.shops)),[{id:'12345678901234567890',name:'Platform name',nick:'SY-71',label:'SY-71',site:'MX'}]);
});
test('packaged catalogue contains only models from its declared manufacturer pages',async()=>{
  const data=JSON.parse(await fs.readFile(new URL('../src/workbench-assets/phone-models.json',import.meta.url),'utf8'));
  assert.equal(data.version,1);assert.equal(usableModelSources(data,clock).length,3);
  for(const source of data.sources){assert.ok(source.models.length>=3);assert.ok(PHONE_MODEL_SOURCES.some(known=>known.url===source.url));assert.ok(!JSON.stringify(source).includes('apiKey'));}
});
