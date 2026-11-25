import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {normalizeShoppableVideoFeedBody,normalizeShoppableVideoScriptSkillBody,normalizeShoppableVideoBenchmarkAccountBody,getShoppableVideoCapturedPage,
  extractShoppableVideos,filterShoppableVideos,clampVideoDownloadLimit,buildShoppableVideoFileName,buildShoppableVideoDownloadPlan,extractFastMossVideos,
  SHOPPABLE_VIDEO_FEED_PATH,SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH,SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH} from '../src/video-download-tools.js';
import {normalizeCapturedVideoRequest,buildShoppableVideoPageRequest,parseShoppableVideoPage,createVideoDownloadWorker,fetchShoppableVideoPageInPage} from '../src/video-download-adapter.js';
const plain=value=>JSON.parse(JSON.stringify(value));
const source=file=>{
  const exports={},factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){},a3_0x10f8(){},URL,URLSearchParams},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}:{BRAND:{name:'TK极光'}},{},exports);return exports;
};
const origin='https://seller-th.tiktok.com',pageUrl=origin+'/shoppable-videos/inspiration?oec_seller_id=123';
const scope={tabId:1,documentId:'one',epoch:7,origin,sellerId:'123',pageUrl};
const capture=()=>({url:origin+SHOPPABLE_VIDEO_FEED_PATH+'?oec_seller_id=123&msToken=drop&X-Bogus=drop&language=zh-CN',method:'POST',bodyText:JSON.stringify({scene:'native-filter',page:{cursor:15,count:15}}),capturedAt:1000,pageUrl,sellerId:'123'});
const payload=(cursor,count=15,total=45)=>({code:0,data:{page:{cursor,total},scene_type_contents:[{videos:Array.from({length:Math.min(count,Math.max(0,total-cursor))},(_,index)=>{
  const rank=cursor+index;return {item_id:String(9000+rank),play_url:`https://cdn.example.invalid/${rank}.mp4?native-signature=keep`,vv:String(rank),like_cnt:'1'};
})}]}});

test('merchant body normalization, captured pagination, counts, filters and names agree with the actual source helper',sourceOnly,()=>{
  const original=source('project/common/shoppableVideoTools__chance__bjbWO.js');
  for(const body of [null,[],{scene_type:5,page:{cursor:30,count:20,opaque:'keep'}},{page_no:5,page_size:10,opaque:{keep:true}},
    {pagination:{page_no:4,page_size:8,opaque:'keep'}}])for(const options of [undefined,{cursor:24,count:6},{cursor:0,count:15}]){
    assert.deepEqual(normalizeShoppableVideoFeedBody(body,options),plain(original.normalizeShoppableVideoFeedBody(body,options)));
    assert.deepEqual(normalizeShoppableVideoScriptSkillBody(body,options),plain(original.normalizeShoppableVideoScriptSkillBody(body,options)));
    assert.deepEqual(normalizeShoppableVideoBenchmarkAccountBody(body,options),plain(original.normalizeShoppableVideoBenchmarkAccountBody(body,options)));
    for(const path of [SHOPPABLE_VIDEO_FEED_PATH,SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH,SHOPPABLE_VIDEO_BENCHMARK_ACCOUNT_PATH]){
      const url=origin+path+'?cursor=30&count=10&page_no=4&page_size=6';
      assert.deepEqual(getShoppableVideoCapturedPage(url,body),plain(original.getShoppableVideoCapturedPage(url,body)));
    }
  }
  const videos=[{itemId:'a',vv:'1,200',likeCnt:'9'},{itemId:'b',vv:'1.2K',likeCnt:100},{itemId:'c',vv:0}];
  for(const options of [{},{minViews:1000},{minLikes:10},{minViews:'1,000'},{minViews:-1}])assert.deepEqual(filterShoppableVideos(videos,options),plain(original.filterShoppableVideos(videos,options)));
  for(const limit of [undefined,0,-1,1.5,301,'50','bad'])assert.equal(clampVideoDownloadLimit(limit),original.clampShoppableVideoDownloadLimit(limit));
  for(const itemId of ['9007199254740993001','a/b:*? ',undefined])assert.equal(buildShoppableVideoFileName({itemId}),original.buildShoppableVideoFileName({itemId}));
});
test('three merchant response shapes and FastMoss metadata use source fields without inventing sales or signed download URLs',sourceOnly,()=>{
  const merchant=source('project/common/shoppableVideoTools__chance__bjbWO.js'),fast=source('project/common/fastMossVideoTools__chance__cbVGx.js');
  const response={code:0,data:{scene_type_contents:[{videos:[{item_id:'9007199254740993001',play_urls:['','https://cdn.example.invalid/a'],vv:12,like_cnt:3}]}],
    accounts:[{videos:[{item_id:'b',play_url:'https://cdn.example.invalid/b',play_cnt:4}]}]},stats:[{item_id:'c',video_info:{video_url:'https://cdn.example.invalid/c',duration:3},item_performance:{vv:'5',like_cnt:2}}]};
  assert.deepEqual(plain(extractShoppableVideos(response)),plain(merchant.extractShoppableVideos(response)));
  const fastResponse={code:200,data:{product_list:[{product_id:'9007199254740993999',title:'原商品',region:'TH',video_list:[
    {video_id:'9007199254740993001',author_unique_id:'@name',play_count_show:'1.5K',digg_count_show:'20'},
    {video_id:'9007199254740993001',author_unique_id:'duplicate'},{video_id:'missing-author'}]}]}};
  assert.deepEqual(plain(extractFastMossVideos(fastResponse)),plain(fast.extractFastMossVideos(fastResponse)));
  assert.equal('playUrl' in extractFastMossVideos(fastResponse)[0],false);
  assert.equal('sales' in extractFastMossVideos(fastResponse)[0],false);
});
test('selection plans ignore threshold filters as the original selected-ID path does and never duplicate an ID',()=>{
  const videos=[{itemId:'1',vv:0,playUrl:'a'},{itemId:'2',vv:100,playUrl:'b'},{itemId:'1',vv:100,playUrl:'c'}];
  assert.deepEqual(buildShoppableVideoDownloadPlan(videos,{selectedItemIds:['1'],minViews:1000}),[videos[0]]);
  assert.deepEqual(buildShoppableVideoDownloadPlan(videos,{limit:1,minViews:100}),[videos[1]]);
});
test('captured merchant requests preserve real filters, strip only the original dynamic four, and reject stale/mismatched source',()=>{
  const data=normalizeCapturedVideoRequest(capture(),scope,2000),request=buildShoppableVideoPageRequest(data,{cursor:30,count:15});
  assert.equal(new URL(request.url).searchParams.get('language'),'zh-CN');assert.equal(new URL(request.url).searchParams.has('msToken'),false);
  assert.deepEqual(JSON.parse(request.bodyText),{scene:'native-filter',page:{cursor:30,count:15}});
  for(const changed of [{sellerId:'456'},{url:'https://example.invalid'+SHOPPABLE_VIDEO_FEED_PATH},{pageUrl:origin+'/product/manage'},{method:'DELETE'},{bodyText:'bad'}])assert.throws(()=>normalizeCapturedVideoRequest({...capture(),...changed},scope,2000));
  assert.throws(()=>normalizeCapturedVideoRequest(capture(),scope,1801001),/过期/);
  const script=buildShoppableVideoPageRequest({url:origin+SHOPPABLE_VIDEO_SCRIPT_SKILL_PATH+'?language=en&page_no=9&page_size=6',method:'GET',body:null},{cursor:12,count:6});
  assert.equal(new URL(script.url).searchParams.get('page_no'),'3');assert.equal(new URL(script.url).searchParams.get('language'),'en');
  assert.throws(()=>parseShoppableVideoPage({ok:true,payload:{code:10000}}),/人工验证/);
});
test('merchant worker detects captured page then scans two pages concurrently, downloads sequentially and publishes real progress',async()=>{
  const reads=[],downloads=[],progress=[];let active=0,maximum=0;
  const worker=createVideoDownloadWorker({readCapture:async()=>capture(),assertCurrent:async()=>{},now:()=>2000,
    readPage:async(scope,request)=>{active++;maximum=Math.max(maximum,active);const {page}=JSON.parse(request.bodyText);reads.push(page.cursor);await Promise.resolve();active--;return {ok:true,payload:payload(page.cursor,page.count)};},
    download:async request=>{downloads.push(request);return downloads.length;},onProgress:async(scope,value)=>progress.push(value)});
  const current=await worker.handle({action:'fetchCurrent'},scope);assert.equal(current.video.itemId,'9015');
  const result=await worker.handle({action:'downloadBatch',runId:'run',limit:300,minViews:17},scope);
  assert.equal(maximum,2);assert.deepEqual(reads,[15,0,15,30]);assert.equal(result.downloadedCount,28);
  assert.equal(downloads[0].url,'https://cdn.example.invalid/17.mp4?native-signature=keep');assert.equal(downloads.at(-1).filename,'TK极光视频_shoppable_videos/9044.mp4');
  assert.ok(downloads.every(request=>request.saveAs===false&&request.conflictAction==='uniquify'));
  assert.equal(progress[0].phase,'collecting');assert.equal(progress.at(-1).phase,'done');assert.equal(progress.at(-1).completed,28);
});
test('stop cancels queued download IDs and prevents later files; selected IDs bypass thresholds',async()=>{
  const downloads=[],cancelled=[];let worker,stopping=false;
  worker=createVideoDownloadWorker({readCapture:async()=>capture(),assertCurrent:async()=>{},now:()=>2000,
    readPage:async(scope,request)=>({ok:true,payload:payload(JSON.parse(request.bodyText).page.cursor,15,10)}),
    download:async request=>{downloads.push(request);return downloads.length;},cancelDownload:async id=>cancelled.push(id),
    onProgress:async(scope,value)=>{if(value.phase==='downloading'&&value.completed===2&&!stopping){stopping=true;await worker.handle({action:'cancelDownload',runId:'stop'},scope);}}});
  const result=await worker.handle({action:'downloadBatch',runId:'stop',limit:10},scope);
  assert.equal(result.cancelled,true);assert.equal(result.downloadedCount,2);assert.equal(downloads.length,2);assert.deepEqual(cancelled,[1,2]);
  const selected=await worker.handle({action:'downloadBatch',runId:'select',selectedItemIds:['9000'],minViews:1e10},scope);
  assert.equal(selected.downloadedCount,1);assert.equal(selected.video.itemId,'9000');
});
test('stop while capture is pending remains effective and scope changes prevent all downloads',async()=>{
  let finish,downloads=0;
  const worker=createVideoDownloadWorker({readCapture:()=>new Promise(resolve=>finish=resolve),assertCurrent:async()=>{},now:()=>2000,
    readPage:async()=>assert.fail('cancelled collection must not request a page'),download:async()=>downloads++});
  const pending=worker.handle({action:'downloadBatch',runId:'early',limit:1},scope);await Promise.resolve();await Promise.resolve();
  await worker.handle({action:'cancelDownload',runId:'early'},scope);finish(capture());
  assert.equal((await pending).cancelled,true);assert.equal(downloads,0);
  let valid=true;
  const changed=createVideoDownloadWorker({readCapture:async()=>capture(),assertCurrent:async()=>{if(!valid)throw new Error('店铺已切换');},now:()=>2000,
    readPage:async()=>{valid=false;return {ok:true,payload:payload(0)};},download:async()=>assert.fail('changed shop')});
  await assert.rejects(()=>changed.handle({action:'downloadBatch',runId:'changed',limit:1},scope),/店铺已切换/);
});
test('MAIN replay suppresses only its synchronous fetch observation, retaining cookie/session signing and returning no header secrets',async()=>{
  const cache={suppressVideoCapture:0};let seen;
  const context={location:{pathname:'/shoppable-videos/inspiration'},URL,window:{__TK_PERSONAL_REQUEST_CONTEXT_V1__:cache,
    fetch:(url,options)=>{seen={url,options,suppressed:cache.suppressVideoCapture};return Promise.resolve({ok:true,status:200,text:async()=>'{"code":0}',headers:{get:()=>null}});}}};
  const replay=vm.runInNewContext(`(${fetchShoppableVideoPageInPage.toString()})`,context);
  const result=await replay({url:origin+SHOPPABLE_VIDEO_FEED_PATH,method:'POST',bodyText:'{"page":{"cursor":0}}'});
  assert.equal(seen.suppressed,1);assert.equal(cache.suppressVideoCapture,0);assert.equal(seen.options.credentials,'include');
  assert.deepEqual(Object.keys(result).sort(),['headerChallenge','ok','status','text']);
});
test('merchant response and captured filter keep bare long IDs exact before normalizing and reserializing',()=>{
  const id='9007199254740993001';
  const response=parseShoppableVideoPage({ok:true,text:`{"code":0,"data":{"scene_type_contents":[{"videos":[{"item_id":${id},"play_url":"https://cdn.example.invalid/a.mp4"}]}]}}`});
  assert.equal(response.videos[0].itemId,id);
  const normalized=normalizeCapturedVideoRequest({...capture(),bodyText:`{"item_id":${id},"page":{"cursor":0,"count":15}}`},scope,2000);
  assert.equal(JSON.parse(buildShoppableVideoPageRequest(normalized,{cursor:15,count:15}).bodyText).item_id,id);
});
