import assert from 'node:assert/strict';
import {test} from 'node:test';
import {installQualificationToolsBridge} from '../src/qualification-tools-bridge.js';

const expected={sellerId:'9007199254740993123',region:'TH',origin:'https://seller-th.tiktok.com'};
const pageUrl=expected.origin+'/product/qualification';
const ids=['9007199254740993456','9007199254740993789'];
const pendingKey='merchant-editor-pending:'+JSON.stringify([expected.origin,expected.region,expected.sellerId]);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function until(condition){for(let index=0;index<100;index++){if(condition())return;await tick();}throw new Error('Fixture did not reach expected state');}
const event=()=>{const listeners=new Set();return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),emit:(...args)=>listeners.forEach(fn=>fn(...args)),listeners};};
function fixture(t,{context=expected,sourcePageUrl=pageUrl,...options}={}){
  const local={},session={},state={created:[],navigated:[],removed:[],sourceCurrent:true,current:true,identity:true,ids:[...ids],waits:[],writeLocks:0};
  const area=(data,name)=>({get:async key=>{await state.beforeGet?.(name,key);return key in data?{[key]:structuredClone(data[key])}:{};},set:async values=>{await state.beforeSet?.(name,values);Object.assign(data,structuredClone(values));await state.afterSet?.(name,values);},remove:async key=>{await state.beforeRemove?.(name,key);delete data[key];}});
  const onMessage=event(),onRemoved=event();let nextTab=10;
  const chromeApi={runtime:{id:'editor-fixture',onMessage},storage:{local:area(local,'local'),session:area(session,'session')},tabs:{onRemoved,
    create:async input=>{const tab={id:nextTab++,...input};state.created.push(tab);return tab;},
    update:async(id,input)=>{assert.ok(session['merchant-editor-intent:'+id],'ticket must exist before native URL navigation');state.navigated.push({id,...input});return {id,...input};},
    remove:async id=>{state.removed.push(id);onRemoved.emit(id);}},scripting:{executeScript:async request=>{
      state.scripts??=[];state.scripts.push(request);
      return [{result:request.func.name==='readQualificationPageInPage'?{items:state.ids.map(id=>({id,status:'Live'})),hasNext:false}:state.sourceCurrent}];
    }}};
  const scope={tabId:1,documentId:'source-doc',epoch:4,pageUrl:sourcePageUrl,origin:new URL(sourcePageUrl).origin,apiOrigin:context.origin,sellerId:context.sellerId,region:context.region};
  const verify=async()=>{if(!state.current)throw Object.assign(new Error('scope changed'),{scopeChanged:true,requestNotSent:true});};
  const bound={context,scope,target:{tabId:1,documentIds:['source-doc']},assertCurrent:verify,verifyCurrent:verify};
  const bridge=installQualificationToolsBridge({chromeApi,bindMerchantTool:async(sender,epoch,tool,identity)=>{
    assert.equal(sender.frameId,0);assert.equal(epoch,tool==='edit'?7:4);assert.deepEqual(identity??context,context);
    return {...bound,scope:tool==='edit'?{...scope,tabId:sender.tab.id,documentId:sender.documentId,epoch,pageUrl:sender.url}:scope};
  },assertOfficialSeller:async()=>{if(!state.identity)throw Object.assign(new Error('shop changed'),{scopeChanged:true});},
  withMerchantWrite:async(_context,operation)=>{state.writeLocks++;try{return await operation();}finally{state.writeLocks--;}},
  wait:async ms=>state.waits.push(ms),timeoutMs:100000,...options});
  const source={id:chromeApi.runtime.id,frameId:0,documentId:'source-doc',url:sourcePageUrl,tab:{id:1,url:sourcePageUrl}};
  const sender=id=>({id:chromeApi.runtime.id,frameId:0,documentId:'editor-doc-'+id,url:session['merchant-editor-intent:'+id]?.url??new URL('/product/edit/'+ids[0],sourcePageUrl).href,tab:{id}});
  const rpc=(message,from=source)=>new Promise(resolve=>{assert.equal([...onMessage.listeners].some(listener=>listener(message,from,resolve)===true),true);});
  const editor=(id,type,extra={})=>rpc({type,contextEpoch:7,token:session['merchant-editor-intent:'+id]?.token,...extra},sender(id));
  const enqueue=(input={})=>bridge.enqueueOfficialEditor({productIds:ids,...input},bound);
  t.after(()=>bridge.dispose());
  return {state,local,session,bridge,chromeApi,bound,rpc,editor,enqueue,sender,source};
}
async function claim(f,index=0){await until(()=>f.state.navigated.length>index);const id=f.state.navigated[index].id;const response=await f.editor(id,'MERCHANT_EDITOR_CLAIM');assert.equal(response.ok,true);assert.ok(response.data.token);return id;}
async function success(f,id){assert.equal((await f.editor(id,'MERCHANT_EDITOR_MARK')).ok,true);return f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'success',submitted:true}});}

test('registered source queue preserves long IDs, opens one editor at a time and holds the seller write lock',async t=>{
  const f=fixture(t),work=f.enqueue();const first=await claim(f);
  assert.equal(f.state.navigated[0].url,expected.origin+'/product/edit/'+ids[0]);assert.equal(f.state.created.length,1);assert.equal(f.state.writeLocks,1);
  await assert.rejects(f.enqueue(),/正在优化/);
  assert.equal((await success(f,first)).data.status,'success');const second=await claim(f,1);
  assert.equal(f.state.navigated[1].url,expected.origin+'/product/edit/'+ids[1]);await success(f,second);
  assert.deepEqual(await work,{successCount:2,failCount:0,pendingCount:0,succeededIds:ids,stop:false});assert.equal(f.state.writeLocks,0);
  assert.deepEqual(f.state.waits,[800,800]);assert.equal(pendingKey in f.local,false);
  assert.equal((await f.editor(first,'MERCHANT_EDITOR_MARK')).ok,false,'terminal ticket never permits a second update');
});

test('only registered top-level document/token/epoch can claim and submit, and source config types are not coerced',async t=>{
  const f=fixture(t);assert.equal((await f.editor(77,'MERCHANT_EDITOR_CLAIM')).ok,false);
  f.local['jg_product_manage_config-new-2']={nativeAi:'false',isAiTitle:'true',closeSizeTable:true,originPreset:'自定义原产地',customPrompt:42,unknown:'discard'};
  const work=f.enqueue({productIds:[ids[0]],config:{removeBrand:false}});await until(()=>f.state.navigated.length===1);const id=f.state.navigated[0].id;
  const top=f.sender(id);assert.equal((await f.rpc({type:'MERCHANT_EDITOR_CLAIM',contextEpoch:7},{...top,frameId:1})).ok,false);
  const claimed=await f.editor(id,'MERCHANT_EDITOR_CLAIM');assert.deepEqual(claimed.data.config,{isAiTitle:false,nativeAi:true,closeSizeTable:true,originPreset:'自定义原产地',removeBrand:false,enableCustomPrompt:false});
  assert.equal((await f.editor(id,'MERCHANT_EDITOR_MARK',{token:'forged'})).ok,false);
  assert.equal((await f.rpc({type:'MERCHANT_EDITOR_MARK',contextEpoch:7,token:claimed.data.token},{...top,documentId:'reloaded'})).scopeChanged,true);
  assert.equal((await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}})).ok,true);assert.equal((await work).failCount,1);
});

test('main native mode persists original mode overrides, preserves unrelated source preferences and removes stale preview task IDs',async t=>{
  const f=fixture(t),key='jg_product_manage_config-new-2';f.local[key]={isAiTitle:true,nativeAi:false,closeSizeTable:false,enableCustomPrompt:true,customPrompt:'saved prompt',originPreset:'自选原产地',removeBrand:true,showDay:15,titlePreviewTaskId:'old-author-task'};
  const work=f.enqueue({productIds:[ids[0]],config:{isAiTitle:false,nativeAi:true,closeSizeTable:true,enableCustomPrompt:false},persistConfig:true}),tab=await claim(f);
  const config=f.session['merchant-editor-intent:'+tab].config;
  assert.equal(config.isAiTitle,false);assert.equal(config.nativeAi,true);assert.equal(config.closeSizeTable,true);assert.equal(config.enableCustomPrompt,false);
  assert.equal(config.customPrompt,'saved prompt');assert.equal(config.originPreset,'自选原产地');assert.equal(config.removeBrand,true);assert.equal('titlePreviewTaskId' in config,false);
  assert.equal(f.local[key].showDay,15);assert.equal(f.local[key].nativeAi,true);assert.equal('titlePreviewTaskId' in f.local[key],false);
  await success(f,tab);assert.equal((await work).successCount,1);
});

test('uncertain update stops the remaining queue, survives restart, and ACK requires the current stable operation identity',async t=>{
  const f=fixture(t),work=f.enqueue();const id=await claim(f);await f.editor(id,'MERCHANT_EDITOR_MARK');
  const result=await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'pending',submitted:true,message:'response lost'}});
  const summary=await work;assert.equal(summary.pendingCount,1);assert.equal(summary.stop,true);assert.equal(f.state.created.length,1);assert.deepEqual(result.data.pending,f.local[pendingKey]);
  assert.equal((await f.enqueue()).pendingCount,1);assert.equal(f.state.created.length,1);
  const marker=structuredClone(f.local[pendingKey]);await assert.rejects(f.bridge.acknowledge(expected,{...marker,operationId:'stale'},f.bound),/已变化/);
  assert.deepEqual(f.local[pendingKey],marker);
  await f.bridge.acknowledge(expected,Object.fromEntries(Object.entries(marker).reverse()),f.bound);assert.equal(pendingKey in f.local,false);assert.equal('merchant-editor-intent:'+id in f.session,false);
});

test('claim storage failure never navigates; source changes before MARK never acquire a native-write claim',async t=>{
  const f=fixture(t);f.state.beforeSet=(area)=>{if(area==='session')throw new Error('ticket disk failure');};
  await assert.rejects(f.enqueue(),/ticket disk failure/);assert.equal(f.state.navigated.length,0);assert.equal(f.state.writeLocks,0);
  f.state.beforeSet=null;const work=f.enqueue({productIds:[ids[0]]});const id=await claim(f);f.state.sourceCurrent=false;
  const result=await f.editor(id,'MERCHANT_EDITOR_MARK');assert.equal(result.ok,false);assert.equal(result.scopeChanged,true);assert.equal(pendingKey in f.local,false);
  f.state.sourceCurrent=true;await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});assert.equal((await work).failCount,1);
});

test('shop change while awaiting durable MARK records known-unsent Update and stops without leaving a false update claim',async t=>{
  const f=fixture(t),work=f.enqueue();const id=await claim(f);f.state.afterSet=area=>{if(area==='local')f.state.sourceCurrent=false;};
  const mark=await f.editor(id,'MERCHANT_EDITOR_MARK');assert.equal(mark.scopeChanged,true);assert.equal(mark.requestNotSent,true);assert.match(mark.error,/未提交更新/);assert.equal(pendingKey in f.local,false);
  f.state.sourceCurrent=true;const result=await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});
  assert.equal(result.data.status,'failure');const summary=await work;assert.equal(summary.pendingCount,0);assert.equal(summary.failCount,1);assert.equal(summary.stop,true);assert.equal(f.state.created.length,1);
});

test('terminal ticket persistence failure resolves immediately as pending and never clears the native claim',async t=>{
  const f=fixture(t),work=f.enqueue();const id=await claim(f);await f.editor(id,'MERCHANT_EDITOR_MARK');
  f.state.beforeSet=(area,values)=>{if(area==='session'&&Object.values(values).some(value=>value.status==='done'))throw new Error('terminal disk failure');};
  const reply=await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'success',submitted:true}});
  assert.equal(reply.data.status,'pending');assert.match(reply.data.message,/未能保存/);assert.ok(f.local[pendingKey]);assert.equal((await work).pendingCount,1);assert.equal(f.state.created.length,1);
});

test('qualification backend rereads exact visible eligible IDs before opening editor tabs',async t=>{
  const f=fixture(t);
  const mismatch=await f.rpc({type:'QUALIFICATION_REQUEST',contextEpoch:4,options:{action:'edit',expected,ids:[ids[1]]}});assert.equal(mismatch.ok,false);assert.equal(f.state.created.length,0);
  const work=f.rpc({type:'QUALIFICATION_REQUEST',contextEpoch:4,options:{action:'edit',expected,ids}});const first=await claim(f);
  await success(f,first);const second=await claim(f,1);await f.editor(second,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false,message:'编辑页没找到「更新」按钮'}});
  assert.deepEqual((await work).data,{successCount:1,failCount:1,pendingCount:0,succeededIds:[ids[0]],stop:false,
    failed:[{id:ids[1],reason:'编辑页没找到「更新」按钮'}]});
  assert.equal(f.state.scripts.find(request=>request.func.name==='readQualificationPageInPage').world,'MAIN');
});

test('user stop and closed claimed editor settle once, preserve uncertain result, and never open the next queued product',async t=>{
  const f=fixture(t),work=f.enqueue();const id=await claim(f);
  await f.editor(id,'MERCHANT_EDITOR_MARK');
  assert.equal((await f.rpc({type:'QUALIFICATION_REQUEST',contextEpoch:4,options:{action:'stop',expected}})).ok,true);
  assert.equal((await work).pendingCount,1);assert.equal(f.state.created.length,1);const marker=structuredClone(f.local[pendingKey]);
  f.chromeApi.tabs.onRemoved.emit(id);await tick();assert.deepEqual(f.local[pendingKey],marker);
  assert.equal((await f.editor(id,'MERCHANT_EDITOR_MARK')).ok,false);
});
test('stop before a durable native update authorization is known unsent and does not fabricate a pending write',async t=>{
  const f=fixture(t),work=f.enqueue();const id=await claim(f);
  await f.bridge.stopGroup(f.bound);const result=await work;
  assert.equal(result.stop,true);assert.equal(result.pendingCount,0);assert.equal(result.successCount,0);assert.equal(pendingKey in f.local,false);
  assert.equal((await f.editor(id,'MERCHANT_EDITOR_MARK')).ok,false);assert.equal(f.state.created.length,1);
});

test('cached own title does not call author services; unknown own title remains blocked by a durable paid-request claim',async t=>{
  let calls=0;const f=fixture(t,{resolveTitle:async()=>{calls++;return {status:'unknown'};}}),work=f.enqueue({productIds:[ids[0]],previewTitles:{[ids[0]]:'A confirmed title from the own title workspace'}});
  const id=await claim(f);const title=await f.editor(id,'MERCHANT_EDITOR_TITLE',{originalTitle:'real original'});
  assert.equal(title.data.title,'A confirmed title from the own title workspace');assert.equal(calls,0);
  await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});await work;
  const next=f.enqueue({productIds:[ids[1]],config:{isAiTitle:true,nativeAi:false}});const second=await claim(f,1);assert.equal((await f.editor(second,'MERCHANT_EDITOR_TITLE',{originalTitle:'real original'})).data.status,'unknown');assert.equal(calls,1);
  assert.equal((await f.editor(second,'MERCHANT_EDITOR_TITLE')).outcomeUnknown,true);assert.equal(calls,1);
  await f.editor(second,'MERCHANT_EDITOR_RESULT',{result:{status:'pending',submitted:false}});assert.equal((await next).pendingCount,1);
});

test('concurrent document claims cannot both start and concurrent MARKs cannot both authorize Update',async t=>{
  const f=fixture(t),work=f.enqueue({productIds:[ids[0]]});await until(()=>f.state.navigated.length===1);const id=f.state.navigated[0].id;
  const claims=await Promise.all([f.editor(id,'MERCHANT_EDITOR_CLAIM'),f.editor(id,'MERCHANT_EDITOR_CLAIM')]);
  assert.equal(claims.filter(reply=>reply.data?.token).length,1);assert.equal(claims.filter(reply=>reply.data?.stop).length,1);
  assert.equal((await f.editor(id,'MERCHANT_EDITOR_MARK')).ok,false);
  await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'pending',submitted:false}});assert.equal((await work).pendingCount,1);
  await f.bridge.acknowledge(expected,f.local[pendingKey],f.bound);
  const secondWork=f.enqueue({productIds:[ids[1]]});const second=await claim(f,1);
  const marks=await Promise.all([f.editor(second,'MERCHANT_EDITOR_MARK'),f.editor(second,'MERCHANT_EDITOR_MARK')]);assert.equal(marks.filter(reply=>reply.ok).length,1);
  await f.editor(second,'MERCHANT_EDITOR_RESULT',{result:{status:'pending',submitted:true}});await secondWork;
});

test('Stop while a new ticket is being persisted never navigates the newly created tab',async t=>{
  const f=fixture(t);let release;const hold=new Promise(resolve=>release=resolve);let writing=false;
  f.state.beforeSet=async(area,values)=>{if(area==='session'&&Object.values(values).some(value=>value.status==='ready')){writing=true;await hold;}};
  const work=f.enqueue();await until(()=>writing);
  assert.equal((await f.rpc({type:'QUALIFICATION_REQUEST',contextEpoch:4,options:{action:'stop',expected}})).ok,true);release();
  const result=await work;assert.equal(result.stop,true);assert.equal(f.state.navigated.length,0);assert.equal(f.state.created.length,1);assert.equal(pendingKey in f.local,false);
});

test('first CLAIM accepts the same product local edit redirect, then pins its actual URL/document and rejects other products or origins',async t=>{
  const f=fixture(t),work=f.enqueue({productIds:[ids[0]]});await until(()=>f.state.navigated.length===1);const id=f.state.navigated[0].id;
  const request={type:'MERCHANT_EDITOR_CLAIM',contextEpoch:7},from=f.sender(id),actual=expected.origin+'/product/local/edit/'+ids[0];
  for(const url of [expected.origin+'/product/local/edit/'+ids[1],'https://seller-vn.tiktok.com/product/local/edit/'+ids[0],'https://user:pass@seller-th.tiktok.com/product/edit/'+ids[0]])assert.equal((await f.rpc(request,{...from,url})).ok,false);
  const claimed=await f.rpc(request,{...from,url:actual});assert.equal(claimed.ok,true);assert.equal(claimed.data.url,actual);assert.equal(f.session['merchant-editor-intent:'+id].url,actual);
  assert.equal((await f.rpc({type:'MERCHANT_EDITOR_MARK',contextEpoch:7,token:claimed.data.token},from)).ok,false,'old alias is not the claimed current document URL');
  assert.equal((await f.rpc({type:'MERCHANT_EDITOR_MARK',contextEpoch:7,token:claimed.data.token},{...from,url:actual,documentId:'new-document'})).scopeChanged,true);
  await success(f,id);assert.equal((await work).successCount,1);
});

test('own-service requestNotSent and known rejection release only their title claim; ambiguous paid errors retain it',async t=>{
  let kind='requestNotSent',calls=0;const f=fixture(t,{resolveTitle:async()=>{calls++;throw Object.assign(new Error('own service '+kind),{[kind]:true,taskId:'real-own-task'});}});
  for(const errorKind of ['requestNotSent','knownResult']){
    kind=errorKind;const work=f.enqueue({productIds:[ids[0]],config:{isAiTitle:true,nativeAi:false}});const index=f.state.navigated.length;const id=await claim(f,index);
    const reply=await f.editor(id,'MERCHANT_EDITOR_TITLE',{originalTitle:'real original'});assert.equal(reply.ok,false);assert.equal(reply[errorKind],true);assert.equal(reply.taskId,'real-own-task');assert.equal(pendingKey in f.local,false);
    await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});assert.equal((await work).failCount,1);
  }
  kind='outcomeUnknown';const work=f.enqueue({productIds:[ids[0]],config:{isAiTitle:true,nativeAi:false}});const id=await claim(f,2);const reply=await f.editor(id,'MERCHANT_EDITOR_TITLE',{originalTitle:'real original'});
  assert.equal(reply.outcomeUnknown,true);assert.equal(f.local[pendingKey].kind,'title');await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});assert.equal((await work).pendingCount,1);assert.equal(calls,3);
});

test('cross-border merchant keeps the seller frontend for edit aliases while independently validating the actual API origin identity',async t=>{
  const context={...expected,origin:'https://api16-normal-sg.tiktokshopglobalselling.com'},sourcePageUrl='https://seller.tiktokglobalshop.com/product/qualification';
  const f=fixture(t,{context,sourcePageUrl}),work=f.enqueue({productIds:[ids[0]]});await until(()=>f.state.navigated.length===1);const id=f.state.navigated[0].id;
  assert.equal(f.state.navigated[0].url,'https://seller.tiktokglobalshop.com/product/edit/'+ids[0]);
  const from=f.sender(id),request={type:'MERCHANT_EDITOR_CLAIM',contextEpoch:7};
  assert.equal((await f.rpc(request,{...from,url:context.origin+'/product/edit/'+ids[0]})).ok,false,'API host is not the registered seller frontend');
  const actual='https://seller.tiktokglobalshop.com/product/local/edit/'+ids[0],claimed=await f.rpc(request,{...from,url:actual});
  assert.equal(claimed.ok,true);assert.equal(claimed.data.url,actual);assert.deepEqual(claimed.data.expected,context);
  await success(f,id);assert.equal((await work).successCount,1);
});
test('registered free and legal-only modes cannot invoke the paid TITLE callback even through a direct typed message',async t=>{
  let calls=0;const f=fixture(t,{resolveTitle:async()=>{calls++;return {title:'A real paid title that must never be requested'};}});
  for(const config of [{nativeAi:true,isAiTitle:true},{nativeAi:false,isAiTitle:false}]){
    const index=f.state.navigated.length,work=f.enqueue({productIds:[ids[0]],config}),id=await claim(f,index);
    const result=await f.editor(id,'MERCHANT_EDITOR_TITLE',{originalTitle:'actual title'});assert.equal(result.ok,false);assert.equal(result.requestNotSent,true);assert.equal(calls,0);assert.equal(pendingKey in f.local,false);
    await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'failure',submitted:false}});await work;
  }
});

test('preview worker pending retains caller request ID and correlated ACK rejects another task for the same product',async t=>{
  const f=fixture(t),work=f.enqueue({productIds:[ids[0]],callerRequestId:'actual-title-apply-request'}),id=await claim(f);
  await f.editor(id,'MERCHANT_EDITOR_MARK');await f.editor(id,'MERCHANT_EDITOR_RESULT',{result:{status:'pending',submitted:true}});
  const result=await work,marker=result.pending;assert.equal(marker.callerRequestId,'actual-title-apply-request');
  await assert.rejects(f.bridge.acknowledge(expected,marker,f.bound,{productId:ids[0],requestId:'different-request'}),/另一条/);assert.equal(f.local[pendingKey].operationId,marker.operationId);
  await f.bridge.acknowledge(expected,marker,f.bound,{productId:ids[0],requestId:'actual-title-apply-request'});assert.equal(pendingKey in f.local,false);
});

test('native title generation uses the source selected title region without changing merchant identity',async t=>{
  for(const explicit of [undefined,'LOCAL-JP']){
    const calls=[],f=fixture(t,{resolveTitle:async input=>{calls.push(input);return {title:'An actual descriptive native product title'};}});
    f.local.ai_title_region_key='LOCAL-US';const work=f.enqueue({productIds:[ids[0]],titleRegion:explicit,config:{nativeAi:false,isAiTitle:true}}),id=await claim(f);
    const result=await f.editor(id,'MERCHANT_EDITOR_TITLE',{originalTitle:'actual current native title'});assert.equal(result.ok,true);
    assert.equal(calls[0].titleRegion,explicit?'JP':'US');assert.deepEqual(calls[0].expected,expected);
    await success(f,id);assert.deepEqual((await work).succeededIds,[ids[0]]);
  }
});
