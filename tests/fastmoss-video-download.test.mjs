import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {extractTikTokVideoDownloadInfo,isDirectTikTokVideoDownloadUrl,buildFastMossVideoFileName,isPublicHttpsVideoUrl,
  isMp4VideoPrefix,probeTikTokVideoUrl,waitForVideoDownloadComplete,normalizeFastMossVideoCapture,parseFastMossVideoList,
  createFastMossVideoWorker,fetchFastMossVideoListInPage} from '../src/fastmoss-video-download.js';
const plain=value=>JSON.parse(JSON.stringify(value));
function original(file){const exports={},factory=vm.runInNewContext(readSourceReference(file),{_0x61643e(){},_0x18aadf(){},a0_0x59b2(){},a3_0x147ff1(){},a3_0x10f8(){},URL},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}:{BRAND:{name:'TK极光'}},{},exports);return exports;}
const html=(id='123')=>`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify({scope:{item:{id,video:{cover:'cover',downloadAddr:'https://cdn.example.invalid/'+id+'.mp4?signature=keep',playAddr:'https://www.tiktok.com/aweme/v1/play?item_id='+id}}}})}</script>`;
const mp4=Uint8Array.from([0,0,0,32,...Buffer.from('ftypisom'),0,0,0,0]);
const probeResponse=(url,status=206,total=200000)=>({url,status,headers:new Headers({'content-range':`bytes 0-15/${total}`}),body:new ReadableStream({start(controller){controller.enqueue(mp4);controller.close();}})});
const origin='https://www.fastmoss.com',pageUrl=origin+'/zh/e-commerce/hotvideo',scope={tabId:1,documentId:'fast-one',epoch:8,origin,pageUrl};
const capture=()=>({url:origin+'/api/video/hotGoodsVideoGroupByProduct?page=3&signature_query=keep',method:'GET',capturedAt:1000,pageUrl,
  headers:{'fm-sign':'real-captured-sign',region:'TH',authorization:'MUST-NOT-FORWARD',cookie:'MUST-NOT-FORWARD'}});
const listPayload=(ids=['123'])=>({code:200,data:{product_list:[{product_id:'product',video_list:ids.map(id=>({video_id:id,author_unique_id:'name'}))}]}});
test('TikTok extraction agrees with actual recovered source including candidate ordering, raw fallback and source diagnostics',sourceOnly,()=>{
  const parser=original('modules/34fee3fa83f1feefb90e.js');
  const fixtures=[html(),html().replace('"downloadAddr":"https://cdn.example.invalid/123.mp4?signature=keep"','"downloadAddr":{"UrlList":["https://cdn.example.invalid/123.mp4","https://cdn.example.invalid/123.mp4"],"PlayAddr":{"url":"https://cdn.example.invalid/other.mp4"}}'),
    '<title>video</title>https:\\u002F\\u002Fcdn.example.invalid\\u002F123.mp4?x=1\\u0026y=2',
    'https://cdn.example.invalid/123.mp4?item_id=999 https://cdn.example.invalid/ok.mp4?format=webvtt https://cdn.example.invalid/123.mp4?item_id=123'];
  for(const input of fixtures)assert.deepEqual(plain(extractTikTokVideoDownloadInfo(input,'123')),plain(parser.extractTikTokVideoDownloadInfo(input,'123')));
  for(const input of ['<title>Login required</title>','<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">bad JSON</script>']){
    let message;try{parser.extractTikTokVideoDownloadInfo(input,'123');}catch(error){message=error.message;}
    assert.throws(()=>extractTikTokVideoDownloadInfo(input,'123'),error=>error.message===message);
  }
  for(const url of ['https://x.example/a.mp4','https://x.example/video/tos/a','https://x.example/?mime_type=video_mp4','https://x.example/image'])assert.equal(isDirectTikTokVideoDownloadUrl(url),parser.isDirectTikTokVideoDownloadUrl(url));
  const helper=original('project/common/fastMossVideoTools__chance__cbVGx.js');
  for(const authorUniqueId of ['@name','a/b:*? ',undefined])assert.equal(buildFastMossVideoFileName({authorUniqueId,videoId:'9007199254740993001'}),helper.buildFastMossVideoFileName({authorUniqueId,videoId:'9007199254740993001'}));
});
test('FastMoss replay requires observed fresh signed same-origin list and forwards only exact source headers',async()=>{
  const request=normalizeFastMossVideoCapture(capture(),scope,2000);assert.equal(request.headers['fm-sign'],'real-captured-sign');assert.equal(request.url,capture().url);
  assert.deepEqual(Object.keys(request.headers).sort(),['accept','fm-sign','lang','region','source']);
  for(const changed of [{capturedAt:1},{url:'https://evil.invalid/api/video/hotGoodsVideoGroupByProduct'},{method:'POST'},{headers:{}},{pageUrl:origin+'/product'}])assert.throws(()=>normalizeFastMossVideoCapture({...capture(),...changed},scope,901002));
  assert.throws(()=>parseFastMossVideoList({ok:true,payload:{code:'MAG_AUTH_3019'}}),/重新登录/);
  assert.throws(()=>parseFastMossVideoList({ok:true,payload:{code:0}}),/获取 FastMoss/);
  const cache={};let seen;const replay=vm.runInNewContext(`(${fetchFastMossVideoListInPage.toString()})`,{URL,location:new URL(pageUrl),window:{__TK_PERSONAL_REQUEST_CONTEXT_V1__:cache,
    fetch:(url,options)=>{seen={url,options,suppressed:cache.suppressVideoCapture};return Promise.resolve({ok:true,status:200,text:async()=>'{}'});}}});
  await replay({...request,headers:{...request.headers,authorization:'reject',cookie:'reject'}});assert.equal(seen.suppressed,1);assert.equal(cache.suppressVideoCapture,0);
  assert.equal(seen.options.credentials,'include');assert.equal(seen.options.headers.authorization,undefined);assert.equal(seen.options.headers.cookie,undefined);
});
test('video probe uses source Range, no credentials, MP4 bytes and minimum size; rejects private or non-HTTPS candidates',async()=>{
  for(const url of ['http://cdn.example/a.mp4','https://127.0.0.1/a.mp4','https://localhost/a.mp4','https://host.local/a.mp4','https://user:pass@cdn.example/a.mp4','https://[::1]/a.mp4'])assert.equal(isPublicHttpsVideoUrl(url),false);
  assert.equal(isMp4VideoPrefix(mp4),true);assert.equal(isMp4VideoPrefix(Buffer.from('<html>ftyp')),false);assert.equal(isMp4VideoPrefix(Buffer.from('WEBVTT ftyp')),false);
  let seen;const url='https://cdn.example.invalid/123.mp4?native-sign=keep';
  assert.deepEqual(await probeTikTokVideoUrl(url,{fetch:async(address,options)=>{seen={address,options};return probeResponse(address);}}),{url,sourceUrl:url,totalBytes:200000});
  assert.equal(seen.options.headers.Range,'bytes=0-1023');assert.equal(seen.options.credentials,'omit');assert.equal(seen.address,url);
  assert.equal(await probeTikTokVideoUrl(url,{fetch:async()=>probeResponse(url,206,90000)}),null);
  assert.equal(await probeTikTokVideoUrl(url,{fetch:async()=>probeResponse(url,403)}),null);
  assert.equal(await probeTikTokVideoUrl('http://cdn.example/a.mp4',{fetch:()=>assert.fail('HTTP must not fetch')}),null);
});
test('Chrome monitor waits for actual completion and cleans listeners after complete, interruption and timeout',async()=>{
  const listeners=new Set(),downloads={onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)},search:async()=>[]};
  const pending=waitForVideoDownloadComplete(7,downloads);assert.equal(listeners.size,1);for(const listener of listeners)listener({id:8,state:{current:'complete'}});assert.equal(listeners.size,1);
  for(const listener of listeners)listener({id:7,state:{current:'complete'}});await pending;assert.equal(listeners.size,0);
  const interrupted=waitForVideoDownloadComplete(9,downloads);for(const listener of listeners)listener({id:9,state:{current:'interrupted'},error:{current:'NETWORK_FAILED'}});await assert.rejects(interrupted,/NETWORK_FAILED/);assert.equal(listeners.size,0);
  await assert.rejects(waitForVideoDownloadComplete(10,downloads,5),/超时/);assert.equal(listeners.size,0);
  await waitForVideoDownloadComplete(11,{...downloads,search:async()=>[{state:'complete'}]});assert.equal(listeners.size,0);
});
test('FastMoss worker reads captured current filter then resolves HTML, probes candidates and waits for each actual file; individual failure continues',async()=>{
  const fetched=[],queued=[],waited=[],progress=[],reads=[];
  const worker=createFastMossVideoWorker({readCapture:async()=>capture(),assertCurrent:async()=>{},now:()=>2000,
    readList:async(scope,request)=>{reads.push(request);return {ok:true,payload:listPayload(['123','bad','456'])};},
    fetch:async(url,options)=>{fetched.push({url,options});if(url.includes('www.tiktok.com/@'))return {ok:true,text:async()=>url.endsWith('/bad')?'<title>failed</title>':html(url.split('/').at(-1))};return probeResponse(url);},
    download:async request=>{queued.push(request);return queued.length;},waitDownload:async id=>waited.push(id),onProgress:async(scope,value)=>progress.push(value)});
  assert.equal((await worker.handle({action:'fetchCurrent'},scope)).video.videoId,'123');
  const result=await worker.handle({action:'downloadBatch',runId:'fast',limit:30},scope);
  assert.equal(reads.length,2);assert.equal(result.downloadedCount,2);assert.equal(result.failedCount,1);assert.deepEqual(waited,[1,2]);assert.equal(progress.at(-1).completed,3);assert.equal(progress.at(-1).phase,'done');
  assert.equal(queued[0].url,'https://www.tiktok.com/aweme/v1/play?item_id=123');assert.equal(queued[0].filename,'TK极光视频_fastmoss/name_123.mp4');
  assert.ok(fetched.every(({options})=>!('fm-sign' in options.headers)));assert.ok(fetched.filter(({url})=>url.includes('/aweme/')).every(({options})=>options.credentials==='omit'));
  assert.ok(queued.every(request=>request.saveAs===false&&request.conflictAction==='uniquify'));
});
test('FastMoss cancellation aborts current public request, prevents later files and stale scope never downloads',async()=>{
  let started,worker,fetchStarted;const startedPromise=new Promise(resolve=>started=resolve),cancelled=[];
  worker=createFastMossVideoWorker({readCapture:async()=>capture(),assertCurrent:async()=>{},now:()=>2000,readList:async()=>({ok:true,payload:listPayload(['123','456'])}),
    fetch:(url,options)=>new Promise((resolve,reject)=>{fetchStarted=options;started();options.signal.addEventListener('abort',()=>reject(new Error('Aborted')),{once:true});}),download:async()=>assert.fail('cancelled'),cancelDownload:async id=>cancelled.push(id)});
  const pending=worker.handle({action:'downloadBatch',runId:'abort',limit:30},scope);await startedPromise;await worker.handle({action:'cancelDownload',runId:'abort'},scope);
  assert.equal(fetchStarted.signal.aborted,true);assert.equal((await pending).cancelled,true);assert.deepEqual(cancelled,[]);
  let valid=true;const changed=createFastMossVideoWorker({readCapture:async()=>capture(),assertCurrent:async()=>{if(!valid)throw new Error('页面已切换');},now:()=>2000,
    readList:async()=>{valid=false;return {ok:true,payload:listPayload()};},download:async()=>assert.fail('stale scope')});
  await assert.rejects(()=>changed.handle({action:'downloadBatch',limit:1},scope),/页面已切换/);
});
test('FastMoss raw list and universal HTML preserve bare long product/video IDs exactly',()=>{
  const id='9007199254740993001',product='9007199254740993999';
  const videos=parseFastMossVideoList({ok:true,text:`{"code":200,"data":{"product_list":[{"product_id":${product},"video_list":[{"video_id":${id},"author_unique_id":"name"}]}]}}`});
  assert.equal(videos[0].videoId,id);assert.equal(videos[0].productId,product);assert.ok(videos[0].tiktokUrl.endsWith('/'+id));
  const info=extractTikTokVideoDownloadInfo(`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{"item":{"id":${id},"video":{"playAddr":"https://cdn.example.invalid/a.mp4","cover":"structured-cover"}}}</script>`,id);
  assert.equal(info.videoId,id);assert.equal(info.coverUrl,'structured-cover');
});
