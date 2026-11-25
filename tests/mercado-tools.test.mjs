import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import * as model from '../src/mercado-tools-model.js';
import {createMercadoToolsWorker} from '../src/mercado-tools-worker.js';
import {requestMercadoInPage} from '../src/mercado-tools-bridge.js';
const plain=value=>JSON.parse(JSON.stringify(value));
function original(file){const output={},factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){},a3_0x10f8(){},_0x61643e(){},_0x18aadf(){},a14_0x38d6(){},URL,URLSearchParams,FormData},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},interopDefault:value=>({default:value}),export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}:name==='./brandConnection'?{tenantStorageKey:value=>value}:name==='./brand'?{BRAND:{supportWechat:'fixture'}}:{},{},output);return output;}
const id='9007199254740993001',capture={url:'https://erp.91miaoshou.com'+model.MERCADO_PATHS.list,body:{kind:'urlsearchparams',text:'pageNo=8&pageSize=50&status=active&opaque=actual%2Bfilter'}};
function item(index=0){return {collectBoxDetailId:String(BigInt(id)+BigInt(index)),sourceItemId:'source-'+index,title:'Original Product '+index,notes:'Original Notes '+index,skuMap:{'color，Red':{skuId:'9007199254740993999',opaque:true}},saleAttributes:[{name:'Color，',values:[{skuKey:'color，Red',name:'Red，'}]}],attributes:[{name:'Brand',values:[{name:'Existing Brand'}]}],opaque:{must:'keep'}};}
const rules={productAttributeRules:{brand:{name:'Brand'},required:{name:'Audience',valueType:'list',tags:{required:true},values:[{name:'specific'},{name:'generic'}]},boolean:{name:'Renewed',valueType:'boolean',values:[{name:'Yes',metadata:{value:true}},{name:'No',metadata:{value:false}}]}}};
test('Mercado config and both full prompts equal actual original constants; title truncation uses original word boundary',sourceOnly,()=>{
  const constants=original('project/common/constant__chance__54el5.js');assert.equal(model.MERCADO_DEFAULT_AI_TITLE_PROMPT,constants.MERCADO_DEFAULT_AI_TITLE_PROMPT);assert.equal(model.MERCADO_DEFAULT_AI_DESC_PROMPT,constants.MERCADO_DEFAULT_AI_DESC_PROMPT);
  assert.deepEqual(model.MERCADO_DEFAULT_CONFIG,plain(constants.JG_CONFIG_PRODUCT_MANAGE_DEFAULT_DATA_MERCADO));assert.equal(model.normalizeMercadoConfig({mercadoBrandName:'  '}).mercadoBrandName,'无');assert.equal(model.normalizeMercadoConfig().mercadoForceBrand,false);
  const text=readSourceReference('project/common/methods__chance__6AR8E.js'),start=text.indexOf('function _0x2dfc6a('),end=text.indexOf('function _0x4b8ab3(',start),trim=vm.runInNewContext('('+text.slice(start,end).trim()+')',{a3_0x147ff1(){},_0x3aa030(){}});
  for(const value of ['Short title','Long Product Name '.repeat(8),'x'.repeat(100),'prefix '+','.repeat(70)])assert.equal(model.trimMercadoTitle(value,60),trim(value,60));
});
test('original preprocessing and full save body preserve raw fields, brand semantics, required/boolean rules, comma normalization and source SKU100 reduction',sourceOnly,()=>{
  const source=original('project/background/miaoshou__background__8jrSD.js');
  for(const raw of [item(),{...item(),attributes:[]},{...item(),attributes:[{name:'Brand',values:[{id:'known'}]},{name:'Audience',values:[]}]},
    {...item(),saleAttributes:[{name:'A',values:Array.from({length:11},(_,i)=>({skuKey:'A'+i,name:'A'+i}))},{name:'B',values:Array.from({length:10},(_,i)=>({skuKey:'B'+i,name:'B'+i}))}],skuMap:Object.fromEntries(Array.from({length:110},(_,i)=>['A'+Math.floor(i/10)+';B'+i%10,{opaque:i}]))}])for(const config of [{brandName:'无',forceBrand:false},{brandName:'Chosen Brand',forceBrand:true},{brandName:'',forceBrand:true}]){
    assert.deepEqual(plain(model.preprocessMercadoLibreItem(structuredClone(raw),rules,config)),plain(source.preprocessMercadoLibreItem(structuredClone(raw),rules,config)));
    const body=model.buildMercadoSaveBody(raw,rules,'New title','New notes',{mercadoBrandName:config.brandName,mercadoForceBrand:config.forceBrand});assert.deepEqual(JSON.parse(new URLSearchParams(body).get('siteCollectItemInfo')),plain(source.preprocessMercadoLibreItem({...structuredClone(raw),title:'New title',notes:'New notes'},rules,config)));
  }
});
test('captured list pagination keeps all original filters and overrides only original pageNo/pageSize; cache skips only matching successful brand configuration',()=>{
  const params=new URLSearchParams(model.mercadoPageBody(capture,2));assert.equal(params.get('pageNo'),'2');assert.equal(params.get('pageSize'),'20');assert.equal(params.get('opaque'),'actual+filter');assert.equal(params.get('status'),'active');
  const config=model.normalizeMercadoConfig(),entry={optimizedTitle:'t',optimizedDesc:'d',saveStatus:'success',mercadoBrandName:'无',mercadoForceBrand:false};assert.equal(model.mercadoAlreadySaved(entry,config),true);
  for(const changed of [{optimizedDesc:''},{saveStatus:'unknown'},{mercadoForceBrand:true},{mercadoBrandName:'Other'}])assert.equal(model.mercadoAlreadySaved({...entry,...changed},config),false);
});
test('independent MAIN capture observes only actual exact endpoint, sanitized headers and no query; fetch and XHR retain native behavior and suppression',async()=>{
  const cacheEvents=[],native=[],location=new URL('https://erp.91miaoshou.com/mercadolibre/collect_box/items?session=not-captured');
  class Xhr{open(){}setRequestHeader(){}send(value){native.push(value);}}
  const window={fetch:(...args)=>{native.push(args);return Promise.resolve({});},dispatchEvent:event=>cacheEvents.push(event)},context={location,window,URL,URLSearchParams,Headers,FormData,Request,XMLHttpRequest:Xhr,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}};
  vm.runInNewContext(fs.readFileSync(new URL('../src/mercado-hook.js',import.meta.url),'utf8'),context);
  await window.fetch(model.MERCADO_PATHS.list+'?token=private-query',{method:'POST',headers:{Authorization:'private-header','x-requested-with':'XMLHttpRequest'},body:new URLSearchParams('pageNo=2&pageSize=30&status=active')});
  const state=window.__TK_PERSONAL_MERCADO_CONTEXT_V1__;assert.equal(state.capture.url,'https://erp.91miaoshou.com'+model.MERCADO_PATHS.list);assert.deepEqual(plain(state.capture.headers),{'x-requested-with':'XMLHttpRequest'});assert.equal(state.capture.pageUrl,'https://erp.91miaoshou.com/mercadolibre/collect_box/items');
  assert.equal(JSON.stringify(state).includes('private'),false);assert.deepEqual(Object.keys(JSON.parse(cacheEvents[0].detail)),['at']);const first=state.capture;
  await window.fetch(model.MERCADO_PATHS.list+'-wrong',{method:'POST',body:'pageNo=3'});assert.equal(state.capture,first);state.suppressCapture=1;await window.fetch(model.MERCADO_PATHS.list,{method:'POST',body:'pageNo=3'});assert.equal(state.capture,first);state.suppressCapture=0;
  const xhr=new Xhr();xhr.open('POST',model.MERCADO_PATHS.list);xhr.setRequestHeader('Cookie','private');xhr.setRequestHeader('accept','application/json');xhr.send('pageNo=4&pageSize=20');assert.equal(state.capture.body.text,'pageNo=4&pageSize=20');assert.equal(state.capture.headers.cookie,undefined);
  const before=state.capture;await window.fetch(model.MERCADO_PATHS.list,{method:'POST',body:'pageNo=5&access_token=private'});assert.equal(state.capture,before);
});
function fixture({count=4,cache={},pending={},save,ai,readTask,failMarker}={}){
  const state={cache:structuredClone(cache),pending:structuredClone(pending)},requests=[],generated=[],snapshots=[];let sequence=0,active=0,max=0,mutating=Promise.resolve();
  const mutateState=operation=>{const pending=mutating.then(async()=>{const next=structuredClone(state);await operation(next);if(failMarker&&Object.values(next.pending).some(marker=>marker.kind===failMarker))throw new Error('marker storage failed');Object.assign(state,next);});mutating=pending.catch(()=>{});return pending;};
  const worker=createMercadoToolsWorker({getState:async()=>structuredClone(state),mutateState,verifyCurrent:async()=>{},createId:()=> 'operation-'+(++sequence),now:()=>1000,
    request:async(operation,body)=>{requests.push({operation,body});active++;max=Math.max(max,active);await Promise.resolve();active--;const params=new URLSearchParams(body);
      if(operation==='list')return {result:'success',total:count,detailList:params.get('pageNo')==='1'?Array.from({length:count},(_,index)=>({collectBoxDetailId:item(index).collectBoxDetailId})):[]};
      if(operation==='detail')return {result:'success',siteCollectItemInfo:item(Number(BigInt(params.get('detailId'))-BigInt(id))),...rules};
      if(operation==='save'){assert.ok(Object.values(state.pending).some(marker=>marker.kind==='save'),'save marker must exist before native save');return save?save(body):{result:'success'};}
    },generateText:async(input,bound)=>{generated.push(input);assert.ok(Object.values(state.pending).some(marker=>marker.kind==='ai'&&marker.detailId===input.product.id));return ai?ai(input,bound):{text:input.product.field==='title'?'Optimized Product Title':'Optimized English Description',taskId:'local-'+input.product.id+'-'+input.product.field};},readTask,
    publish:async value=>snapshots.push(value)});
  return {state,worker,requests,generated,snapshots,maximum:()=>max,run:()=>worker.run({capture,config:model.normalizeMercadoConfig(),bound:{scope:{accountScope:'scope'}}})};
}
test('worker replays native pages20, fetches details at concurrency3, sends original AI inputs, preserves raw save mapping and reuses matching successful cache',async()=>{
  const data=fixture(),result=await data.run();assert.equal(data.maximum(),3);assert.deepEqual(data.requests.filter(row=>row.operation==='list').map(row=>new URLSearchParams(row.body).get('pageNo')),['1','2']);
  assert.equal(data.generated.length,8);assert.equal(data.generated[0].system,model.MERCADO_DEFAULT_AI_TITLE_PROMPT);assert.equal(data.generated.find(row=>row.product.field==='description').prompt,'Original Notes 0');assert.equal(result.progress.success,4);assert.equal(result.progress.processed,4);assert.deepEqual(data.state.pending,{});
  const saved=JSON.parse(new URLSearchParams(data.requests.find(row=>row.operation==='save').body).get('siteCollectItemInfo'));assert.equal(saved.opaque.must,'keep');assert.equal(saved.skuMap.colorRed.skuId,'9007199254740993999');assert.equal(saved.attributes.find(row=>row.name==='Brand').values[0].name,'Existing Brand');
  data.generated.length=0;data.requests.length=0;await data.run();assert.equal(data.generated.length,0);assert.equal(data.requests.filter(row=>row.operation==='save').length,0);
});
test('stop waits for already-started current items to save and schedules no further items or pages',async()=>{
  let data,started=0;data=fixture({count:5,ai:async input=>{started++;if(started===1)data.worker.stop();return {text:input.product.field==='title'?'Actual Title':'Actual Desc',taskId:'own-'+started};}});const result=await data.run();assert.equal(result.progress.running,false);assert.match(result.progress.message,/已停止/);assert.ok(result.progress.success>0&&result.progress.success<=3);assert.equal(data.requests.filter(row=>row.operation==='list').length,1);assert.equal(data.requests.filter(row=>row.operation==='save').length,result.progress.success);
});
test('unknown ERP save stays pending and is never automatically replayed; already-paid text cache survives',async()=>{
  const data=fixture({count:1,save:async()=>{throw new Error('connection lost');}});await data.run();assert.equal(data.state.cache[id].saveStatus,'unknown');assert.equal(Object.values(data.state.pending)[0].kind,'save');assert.equal(data.generated.length,2);const writes=data.requests.filter(row=>row.operation==='save').length;await data.run();assert.equal(data.generated.length,2);assert.equal(data.requests.filter(row=>row.operation==='save').length,writes);
});
test('an explicit non-success ERP result remains a known denial as the source does, without an invented unresolved write',async()=>{
  const data=fixture({count:1,save:async()=>({result:'error',reason:'explicit native denial'})});await data.run();assert.equal(data.state.cache[id].saveStatus,'failed');assert.deepEqual(data.state.pending,{});assert.equal(data.generated.length,2);await data.run();assert.equal(data.generated.length,2);
});
test('durable marker failure blocks paid request or native write before sending, without claiming an unknown sent operation',async()=>{
  const beforeAi=fixture({count:1,failMarker:'ai'});await beforeAi.run();assert.equal(beforeAi.generated.length,0);assert.deepEqual(beforeAi.state.pending,{});
  const beforeWrite=fixture({count:1,failMarker:'save'});await beforeWrite.run();assert.equal(beforeWrite.generated.length,2);assert.equal(beforeWrite.requests.filter(row=>row.operation==='save').length,0);assert.deepEqual(beforeWrite.state.pending,{});assert.equal(beforeWrite.state.cache[id].saveStatus,'failed');
});
test('unknown AI retains real task reference, does not invent author recovery or pay again; only completed matching local task text is reused',async()=>{
  const data=fixture({count:1,ai:async()=>{throw Object.assign(new Error('provider uncertain'),{taskId:'real-local-id',outcomeUnknown:true});}});await data.run();assert.equal(data.generated.length,1);assert.equal(Object.values(data.state.pending)[0].taskId,'real-local-id');await data.run();assert.equal(data.generated.length,1);
  const marker={operationId:'prior',startedAt:2,detailId:id,kind:'ai',field:'title',status:'unknown',taskId:'actual'};
  for(const status of ['待核对','已完成']){const local=fixture({count:1,pending:{prior:marker},readTask:async()=>({id:'actual',status,erpScope:'scope',erpProduct:{source:'mercadolibre',id,field:'title'},text:'Actual Saved Title'})});await local.run();assert.equal(local.generated.length,status==='已完成'?1:0);if(status==='已完成')assert.equal(local.state.cache[id].saveStatus,'success');else assert.ok(local.state.pending.prior);}
});
