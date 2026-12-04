import test from 'node:test';
import assert from 'node:assert/strict';
import {initialWorkbenchState} from '../src/workbench-model.js';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {createWorkbenchShortcutReader,resolveShortcutRefs,shortcutImages,shortcutTitleKey} from '../src/workbench-shortcuts.js';
import {createMiaoshouImageHistory} from '../src/miaoshou-page-tools-history.js';
import {createWorkbenchAi} from '../src/workbench-ai.js';

const now=()=>Date.parse('2026-12-04T12:00:00Z');
const accountId='seller-a',erpId='810001',sid='910001',shopId='shop-a',site='MX';
const scope={accountId,erpId,site,shopId};
const originalTitle='Funda de TPU para iPhone 16 Pro';
const title='Funda protectora de TPU para iPhone 16 Pro';
const originalUrl='https://source.test/original.jpg',newUrl='https://images.test/written.jpg';
const receipt={kind:'title',site,receipt:'saved-action'};
const imageRef={kind:'image',historyKey:'image-history',slotKey:'slot',receipt:'verified-image-action'};
const titleChoice={ref:receipt,kind:'title',title,originalTitle,site,shopId};
const imageChoice={ref:imageRef,kind:'image',job:'studio',position:'detail',index:0,url:newUrl,site,shopId};
const rules={forbidden_terms:['Marvel','Hello Kitty']};
const sourceUrl='https://www.shein.com.mx/p-p-'+sid+'.html';
const nativeItem={id:erpId,sid,sourceUrl,accountId,site,shopId};
const sku=['iPhone 16 Pro'];

function fixture({choices=[titleChoice,imageChoice],verify=()=>{},actualSave=actual=>actual}={}){
 const state=initialWorkbenchState();
 state.settings={...state.settings,modelsMode:'manual',latestModels:sku,modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-12-01',temporaryShop:shopId};
 state.capability={passed:true,signature:'vision-signature'};
 const store=createMemoryWorkbenchStore(state),operations=[];
 const executor={
  context:async()=>({erp:{connected:true,accountId,shops:[{id:shopId,name:'Mock MX',site}]}}),
  resolveNativeItems:async(items,account)=>{
   assert.equal(account,accountId);assert.deepEqual(items,[nativeItem]);
   return [{...nativeItem,erpId, title:originalTitle}];
  },
  verifyShortcutContent:async(selectedScope,value)=>{
   assert.deepEqual(selectedScope,scope);operations.push('shortcut-read');verify(value);
  },
  erp:async(action,args)=>{
   operations.push(action);
   assert.equal(args.expectedShopId,shopId);
   if(action==='source')return {text:title+'\nDescripción existente\n'+sku[0],title,urls:[originalUrl],sku,detailImages:[newUrl]};
   if(action==='template')return {sku};
   if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:[...args.expected.urls,...args.expected.appendUrls],sku};
   if(action==='save')return actualSave(args.expected);
   return {};
  }
 };
 const engine=createWorkbenchEngine({store,createExecutor:()=>executor,loadShortcuts:async actual=>{
  assert.deepEqual(actual,scope);return structuredClone(choices);
 },loadResources:async()=>({catalog:{entries:[{name:'TPU',sha256:'fixture'}]},rules}),createModel:()=>({
  signature:async()=>'vision-signature',
  analyze:async(input,_settings,before)=>{
   assert.deepEqual(input.urls,choices.some(item=>item.kind==='image')?[originalUrl,newUrl]:[originalUrl]);
   if(choices.some(item=>item.kind==='title'))assert.ok(input.text.startsWith(originalTitle+'\n'));
   operations.push('analyze');await before({signature:'vision-signature'});
   return {template_name:'TPU',confidence:1,case_type:'Funda',material_evidence:'TPU',image_issues:[],needs_review:false,supported_models:[{name:sku[0],evidence:sku[0]}]};
  },
  copy:async(_a,_s,_sku,_settings,before)=>{
   operations.push('copy');await before({signature:'vision-signature'});
   return {title:'Funda de TPU flexible para iPhone 16 Pro',description:'Descripción nueva.',models:sku};
  }
 }),now});
 const start=refs=>engine.start({workflow:'edit',quantity:1,urls:[],nativeItems:[nativeItem],shortcutRefs:refs});
 return {store,engine,operations,start};
}

test('shop-scoped saved title and image are only eligible after complete edit and four-field reopen',async()=>{
 const f=fixture();
 const listed=await f.engine.dispatch('shortcutChoices',{nativeItem});
 assert.equal(listed.choices.length,2);assert.equal((await f.store.read()).products.length,0);
 assert.deepEqual(f.operations,[]);
 await f.start([receipt,imageRef]);await f.engine.drain();
 const product=(await f.store.read()).products[0];
 assert.deepEqual(f.operations,['shortcut-read','prepareShop','source','analyze','template','copy','shortcut-read','fill','save']);
 assert.equal(product.status,'saved_verified');
 assert.deepEqual(product.verified,{title,description:'Descripción nueva.',images:[originalUrl,newUrl],sku});
 assert.deepEqual(product.sourceImages,[originalUrl]);assert.deepEqual(product.shortcutImageUrls,[newUrl]);
});

for(const invalid of ['', 'corto', 'x'.repeat(256), 'Funda protectora Marvel para iPhone 16 Pro'])test('invalid shortcut title stops before modifying ERP or sending AI ('+invalid.length+' characters)',async()=>{
 const f=fixture({choices:[{...titleChoice,title:invalid}]});
 await f.start([receipt]);await f.engine.drain();
 const product=(await f.store.read()).products[0];
 assert.equal(product.status,'needs_review');assert.equal(product.issue.code,'WORKBENCH_SHORTCUT_REVIEW');
 assert.deepEqual(f.operations,[]);
});

test('forged or expired reference and conflicting image placement cannot start complete edit actions',async()=>{
 const other={...imageChoice,ref:{...imageRef,slotKey:'different-history'},url:'https://images.test/another.jpg'};
 for(const refs of [[{...imageRef,receipt:'forged'}],[imageRef,other.ref]]){
  const f=fixture({choices:[imageChoice,other]});
  await f.start(refs);await f.engine.drain();
  assert.deepEqual(f.operations,[]);
  assert.equal((await f.store.read()).products[0].status,'needs_review');
 }
});

test('a confirmed shortcut receipt whose actual slot changed blocks before writes',async()=>{
 const f=fixture({verify:()=>{throw Object.assign(Error('当前图位已变化'),{code:'WORKBENCH_SHORTCUT_REVIEW',requestNotSent:true});}});
 await f.start([imageRef]);await f.engine.drain();
 assert.deepEqual(f.operations,['shortcut-read']);
 assert.equal((await f.store.read()).products[0].status,'needs_review');
});

test('an image port mismatch discovered after draft generation does not save or publish',async()=>{
 let reads=0;
 const f=fixture({verify:()=>{if(++reads===2)throw Object.assign(Error('当前图位已变化'),{code:'WORKBENCH_SHORTCUT_REVIEW'});}});
 await f.start([receipt,imageRef]);await f.engine.drain();
 assert.equal(reads,2);assert.ok(!f.operations.includes('fill'));assert.ok(!f.operations.includes('save'));
 assert.equal((await f.store.read()).products[0].status,'needs_review');
});

test('missing or reordered shortcut image at reopen remains pending without release eligibility',async()=>{
 const f=fixture({actualSave:actual=>({...actual,images:[...actual.images].reverse()})});
 await f.start([receipt,imageRef]);await f.engine.drain();
 const product=(await f.store.read()).products[0];
 assert.equal(product.pending.kind,'save');assert.equal(product.status,'needs_review');
 assert.deepEqual(product.verificationDifferences,['images']);
 await assert.rejects(()=>f.engine.previewPublish({ids:[product.id],shop:shopId}));
});

test('source URLs plus distinct shortcut URLs cannot exceed 30 or leave permitted HTTPS',()=>{
 assert.deepEqual(shortcutImages([originalUrl],[{url:originalUrl},{url:newUrl},{url:newUrl}]),[newUrl]);
 const urls=Array.from({length:30},(_,i)=>'https://example.test/'+i+'.png');
 for(const url of [newUrl,'http://example.test/image.png','https://user@host.test/a','https://127.0.0.1/a','https://localhost/a']){
  const base=url===newUrl?urls:[originalUrl];assert.throws(()=>shortcutImages(base,[{url}]));
 }
});

test('promoted images retain the 20 MB and no-redirect gate before any AI send',async()=>{
 for(const oversized of [false,true]){
  let registered=0,reads=0;
  const ai=createWorkbenchAi({
   providerLoader:async()=>({type:'openai',baseUrl:'https://ai.test/v1',apiKey:'test-fixture',textModel:'test-model'}),
   fetcher:async(url,options)=>{
    assert.equal(url,newUrl);reads++;
    assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
    if(!oversized)throw Error('redirect refused by fetch');
    return {ok:true,blob:async()=>({type:'image/jpeg',size:20_000_001,arrayBuffer:async()=>assert.fail('oversized image bytes must be rejected')})};
   },resources:{}
  });
  await assert.rejects(()=>ai.analyze({text:originalTitle,urls:[newUrl],sku},{latestModels:sku},async()=>{registered++;}),oversized?/大小/:/跳转/);
  assert.equal(reads,1);assert.equal(registered,0);
 }
});

test('shortcut reader loads actual written single and studio receipts only for the exact saved shop',async()=>{
 const data={},storage={
  async get(keys){
   if(keys===null)return structuredClone(data);
   return structuredClone(Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in data).map(key=>[key,data[key]])));
  },
  async set(value){Object.assign(data,structuredClone(value));}
 };
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('account:'+accountId));
 const accountScope=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
 const account={accountId,accountScope};
 const localKey=shortcutTitleKey(accountScope,'tiktok',erpId,site);
 data[localKey]={optimizedTitle:title,originalTitle,titleOptimized:true,site,actionId:receipt.receipt,shopIds:[shopId]};
 const readTask=async id=>({id,erpScope:accountScope,erpProduct:{id:erpId,source:'tiktok',site,shopId},images:['https://media.test/'+id+'.jpg']});
 const history=createMiaoshouImageHistory({storage,readTask});
 for(const [job,kind,targetIndex] of [['studio','detail',1],['edit','main',0]]){
  const context={job,source:'tiktok',productId:erpId,title,scope:{site,shopId},kind,index:targetIndex,placement:'replace',originals:[originalUrl],originalUrl};
  const entry=await history.record({key:job,account,context,taskIds:[job],outcome:'completed'});
  const prepared=await history.prepareWrite(entry.key,[entry.slots[0].key],false,account);
  await history.applyWrite(prepared,{results:[{ok:true,kind,index:prepared.replacements[0].index,mode:'replace',url:newUrl,targetIndex}]},false);
 }
 await history.record({key:'unsaved',account,context:{job:'edit',source:'tiktok',productId:erpId,scope:{site,shopId},kind:'main',index:0,originalUrl},taskIds:['unsaved']});
 const read=createWorkbenchShortcutReader({storage,readTask});
 const choices=await read(scope);
 assert.deepEqual(new Set(choices.map(choice=>choice.job||choice.kind)),new Set(['title','edit','studio']));
 assert.equal(resolveShortcutRefs([receipt],choices,rules).title,title);
 assert.deepEqual(await read({...scope,shopId:'another-shop'}),[]);
 data['miaoshou-page-pending:'+accountScope]={operationId:'live-write'};
 await assert.rejects(()=>read(scope),/待核对/);
});
