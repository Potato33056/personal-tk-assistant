import test from 'node:test';
import assert from 'node:assert/strict';
import {installVideoDownloadBridge} from '../src/video-download-bridge.js';
import {SHOPPABLE_VIDEO_FEED_PATH} from '../src/video-download-tools.js';
function setup(kind='merchant'){
  const listeners=new Set(),changes=new Set(),calls={scripts:[],downloads:[],cancelled:[],progress:[],verified:0,asserted:0,bound:[]};
  const origin=kind==='merchant'?'https://seller-th.tiktok.com':'https://www.fastmoss.com',pageUrl=origin+(kind==='merchant'?'/shoppable-videos/inspiration?oec_seller_id=123':'/zh/e-commerce/hotvideo');
  const scope={tabId:1,documentId:'document-one',epoch:7,origin,pageUrl,...(kind==='merchant'?{sellerId:'123'}:{})};
  const sender={id:'extension-id',frameId:0,documentId:scope.documentId,url:pageUrl,tab:{id:1,url:pageUrl}};
  let valid=true;
  const binding={scope,target:{tabId:1,documentIds:[scope.documentId]},assertCurrent:async()=>{calls.asserted++;if(!valid)throw new Error('页面已切换');},verifyCurrent:async()=>{calls.verified++;if(!valid)throw new Error('页面已切换');}};
  const chrome={runtime:{id:'extension-id',onMessage:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}},
    scripting:{executeScript:async options=>{calls.scripts.push(options);let result;
      if(options.func.name==='readShoppableVideoCaptureInPage')result={url:origin+SHOPPABLE_VIDEO_FEED_PATH,method:'POST',bodyText:'{"scene":"native","page":{"cursor":0,"count":15}}',capturedAt:1000,pageUrl,sellerId:'123'};
      else if(options.func.name==='fetchShoppableVideoPageInPage')result={ok:true,payload:{code:0,data:{page:{total:1,cursor:0},scene_type_contents:[{videos:[{item_id:'123',play_url:'https://cdn.example.invalid/native.mp4?sign=keep'}]}]}}};
      else if(options.func.name==='readFastMossVideoCaptureInPage')result={url:origin+'/api/video/hotGoodsVideoGroupByProduct?page=5',method:'GET',headers:{'fm-sign':'native-sign'},capturedAt:1000,pageUrl};
      else if(options.func.name==='fetchFastMossVideoListInPage')result={ok:true,payload:{code:200,data:{product_list:[{video_list:[{video_id:'123',author_unique_id:'native-author'}]}]}}};
      else assert.fail('unknown MAIN function');return [{frameId:0,documentId:scope.documentId,result}];}},
    downloads:{download:async request=>{calls.downloads.push(request);return calls.downloads.length;},cancel:async id=>calls.cancelled.push(id),search:async()=>[{state:'complete'}],onChanged:{addListener:fn=>changes.add(fn),removeListener:fn=>changes.delete(fn)}},
    tabs:{sendMessage:async(...args)=>calls.progress.push(args)}};
  const bind=(source,epoch,tool)=>{calls.bound.push({source,epoch,tool});return binding;};
  const bridge=installVideoDownloadBridge({chrome,now:()=>2000,bindMerchantTool:bind,bindPublicTool:bind,
    fetch:async url=>url.includes('/@')?{ok:true,text:async()=>'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({item:{id:'123',video:{playAddr:'https://cdn.example.invalid/native.mp4'}}})+'</script>'}:
      {url,status:206,headers:new Headers({'content-range':'bytes 0-11/200000'}),body:new ReadableStream({start(controller){controller.enqueue(Uint8Array.from([0,0,0,32,102,116,121,112,105,115,111,109]));controller.close();}})}});
  const send=(options,overrides={},source=sender)=>new Promise(resolve=>{const accepted=[...listeners][0]?.({type:'VIDEO_TOOL_REQUEST',kind,contextEpoch:7,options,...overrides},source,resolve);if(!accepted)resolve(null);});
  return {calls,scope,sender,send,bridge,listeners,changes,chrome,invalidate:()=>valid=false};
}
test('bridge binds merchant sender/document/epoch and reads only MAIN captured native request; UI cannot supply request URL/body/header',async()=>{
  const fixture=setup();const {calls,send,bridge,scope}=fixture;
  assert.equal((await send({action:'getTabState'})).ok,true);assert.equal(calls.verified,0);assert.equal(calls.scripts.length,0);
  const detected=await send({action:'fetchCurrent',url:'https://evil.invalid',headers:{cookie:'bad'},bodyText:'forged'});assert.equal(detected.ok,true);assert.equal(detected.data.video.itemId,'123');
  assert.equal(calls.scripts[1].args[0].url,'https://seller-th.tiktok.com'+SHOPPABLE_VIDEO_FEED_PATH);assert.equal(JSON.parse(calls.scripts[1].args[0].bodyText).scene,'native');
  assert.ok(calls.scripts.every(options=>options.world==='MAIN'&&options.target.documentIds[0]===scope.documentId));assert.equal(calls.verified,4);
  const result=await send({action:'downloadBatch',runId:'merchant-run',limit:1,url:'https://evil.invalid'});assert.equal(result.ok,true);assert.equal(result.data.downloadedCount,1);assert.equal(calls.downloads[0].url,'https://cdn.example.invalid/native.mp4?sign=keep');
  assert.ok(calls.progress.every(([id,message,options])=>id===1&&message.kind==='merchant'&&message.contextEpoch===7&&options.documentId===scope.documentId));
  const verified=calls.verified;await send({action:'cancelDownload',runId:'merchant-run'});assert.equal(calls.verified,verified);bridge.dispose();assert.equal(fixture.listeners.size,0);
});
test('bridge rejects forged sender, frame, document, source route, kind, action and invalid epoch before MAIN or download',async()=>{
  const fixture=setup(),{send,sender,calls}=fixture;
  for(const source of [{...sender,id:'other'},{...sender,frameId:1},{...sender,documentId:undefined},{...sender,url:'https://evil.invalid/shoppable-videos/inspiration'}])assert.equal((await send({action:'fetchCurrent'},{},source)).ok,false);
  for(const overrides of [{kind:'unknown'},{kind:'fastmoss'},{contextEpoch:8},{contextEpoch:'7'},{contextEpoch:-1}])assert.equal((await send({action:'fetchCurrent'},overrides)).ok,false);
  assert.equal((await send({action:'fetch',url:'https://evil.invalid'})).ok,false);assert.equal((await send({action:'downloadBatch',selectedItemIds:[{}]})).ok,false);
  assert.equal(calls.scripts.length,0);assert.equal(calls.downloads.length,0);fixture.invalidate();assert.equal((await send({action:'fetchCurrent'})).ok,false);assert.equal(calls.scripts.length,0);fixture.bridge.dispose();
});
test('bridge uses bound actual SPA route rather than Chrome initial-document sender URL',async()=>{
  const fixture=setup();assert.equal((await fixture.send({action:'getTabState'},{},{...fixture.sender,url:'https://seller-th.tiktok.com/product/manage'})).ok,true);
  fixture.scope.pageUrl='https://seller-th.tiktok.com/product/manage';assert.equal((await fixture.send({action:'fetchCurrent'})).ok,false);assert.equal(fixture.calls.scripts.length,0);fixture.bridge.dispose();
});
test('FastMoss bridge replays real signed current list and routes only its completed downloads/progress to source document',async()=>{
  const fixture=setup('fastmoss'),{calls,send,scope}=fixture;
  const result=await send({action:'downloadBatch',runId:'fast-run',limit:1,selectedItemIds:['forged'],url:'https://evil.invalid',headers:{'fm-sign':'forged'}});
  assert.equal(result.ok,true);assert.equal(result.data.downloadedCount,1);assert.equal(calls.downloads[0].filename,'TK极光视频_fastmoss/native-author_123.mp4');assert.equal(calls.scripts[1].args[0].headers['fm-sign'],'native-sign');
  assert.equal(calls.scripts[1].args[0].url,'https://www.fastmoss.com/api/video/hotGoodsVideoGroupByProduct?page=5');assert.equal(fixture.changes.size,0);
  assert.ok(calls.progress.every(([id,message,options])=>id===scope.tabId&&message.kind==='fastmoss'&&message.contextEpoch===scope.epoch&&options.documentId===scope.documentId));
  assert.equal(calls.progress.at(-1)[1].progress.phase,'done');assert.equal((await send({action:'downloadCurrent'})).ok,false);fixture.bridge.dispose();
});
test('internal lifecycle cancelTab stops only an actually bound matching tab/epoch, even after its source becomes invalid',async()=>{
  const fixture=setup();let started,finish;const pendingDownload=new Promise(resolve=>started=resolve);
  fixture.chrome.downloads.download=()=>new Promise(resolve=>{finish=resolve;started();});
  const pending=fixture.send({action:'downloadBatch',runId:'lifecycle',limit:1});await pendingDownload;
  await fixture.bridge.cancelTab(99,7);await fixture.bridge.cancelTab(1,8);assert.deepEqual(fixture.calls.cancelled,[]);
  fixture.invalidate();await fixture.bridge.cancelTab(1,7);finish(123);const result=await pending;
  assert.equal(result.ok,true);assert.equal(result.data.cancelled,true);assert.deepEqual(fixture.calls.cancelled,[123]);
  fixture.bridge.dispose();
});
