import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {normalizeCreatorPayload,mergeCreatorVideos,selectCreatorDownloadUrls,creatorVideoFilename,formatCreatorCount,formatCreatorRange,filterCreatorVideos,creatorVideoStats,creatorCsv,creatorDate,creatorDuration,downloadCreatorBatch,creatorIdFromPath} from '../src/creator-tools.js';
import {downloadCapturedCreatorVideo} from '../src/creator-adapter.js';
import {installCreatorBridge} from '../src/creator-bridge.js';
const clone=value=>JSON.parse(JSON.stringify(value));
const raw=(id='7496314056348436617',time=1764000000)=>({id,desc:'.. 测试视频, "title" #tag @mention',createTime:time,author:{id:'123',uniqueId:'creator',nickname:'Creator'},video:{duration:65.2,VQScore:'88',cover:'https://images.example.test/a.png',playAddr:'https://cdn.example.test/backup.mp4',bitrateInfo:[{QualityType:20,PlayAddr:{UrlList:['https://cdn.example.test/high.mp4']}},{QualityType:10,PlayAddr:{UrlList:['https://cdn.example.test/bad.mp4?a=1&amp;b=2','https://cdn.example.test/good.mp4']}}]},stats:{playCount:1000,diggCount:10,commentCount:4,shareCount:2,collectCount:3},textExtra:[{type:1,hashtagName:'tag'},{type:0,userUniqueId:'other'}]});
function original(){const exports={};vm.runInNewContext(readSourceReference('project/common/tiktokCreatorTools__chance__1XRV5.js'),{a3_0x147ff1(){},a3_0x10f8(){},URL,Intl,Date})(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exports);return exports;}

test('creator payload/dedupe/download-choice/name/metrics/filter/stats execute identically to source1XRV5',sourceOnly,()=>{
  const source=original(),payload={tkOrder:'Popular',itemList:[raw(),raw('2',1763000000),{},raw('3',0)],has_more:true};
  assert.deepEqual(normalizeCreatorPayload(payload),clone(source.normalizeTikTokVideoPayload(payload)));
  const rows=normalizeCreatorPayload(payload).videos,incoming=normalizeCreatorPayload({tkOrder:'Oldest',itemInfo:{itemStruct:{...raw(),desc:'updated'}}}).videos;
  assert.deepEqual(mergeCreatorVideos(rows,incoming),clone(source.mergeCreatorVideos(rows,incoming)));assert.deepEqual(selectCreatorDownloadUrls(rows[0]),clone(source.selectVideoDownloadUrls(rows[0])));assert.equal(creatorVideoFilename(rows[0]),source.buildTikTokVideoFileName(rows[0]));
  for(const n of [0,99.9,9999,10000,1200000,-1234567])assert.equal(formatCreatorCount(n),source.formatTikTokMetricCount(n));assert.equal(formatCreatorRange(10,20),source.formatTikTokMetricRange(10,20));
  for(const dateRange of ['all','7d','30d','90d'])for(const order of ['All','Popular','Latest'])assert.deepEqual(filterCreatorVideos(rows,{order,dateRange,nowSeconds:1764000000}),clone(source.filterCreatorVideos(rows,{order,dateRange,nowSeconds:1764000000})));
  assert.deepEqual(creatorVideoStats(rows),clone(source.buildCreatorVideoStats(rows)));assert.deepEqual(creatorVideoStats([]),clone(source.buildCreatorVideoStats([])));
  const detail={data:{item_info:{item_struct:raw()}}};assert.deepEqual(normalizeCreatorPayload(detail),clone(source.normalizeTikTokVideoPayload(detail)));
});

test('creator16-column BOM CSV executes original source exporter and preserves quoted title/long IDs',sourceOnly,async()=>{
  const source=readSourceReference('project/pages/tiktokCreator__chance__jsdWT.js'),start=source.indexOf('function (_0x3367f1, _0x207104) {'),end=source.indexOf('}(_0x233fdc.videos',start),rows=normalizeCreatorPayload({itemList:[raw()]}).videos;let blob;
  const exportOriginal=vm.runInNewContext('('+source.slice(start,end+1)+')',{_0x3a2101(){},_0x51f097:creatorDate,_0xf986f9:creatorDuration,_0x43f124:original(),_0x3b864d:value=>{const text=String(value??'');return /[",\n\r]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;},URL:{createObjectURL:value=>{blob=value;return 'blob:fixture';},revokeObjectURL(){}},Blob,Date,document:{createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}},window:{setTimeout(){}}});
  exportOriginal(rows,'creator');const actual=creatorCsv(rows,'creator'),expected=new Uint8Array(await blob.arrayBuffer());assert.deepEqual(new TextEncoder().encode(actual),expected);assert.ok(actual.startsWith('\ufeff达人ID,视频ID'));assert.ok(actual.includes('7496314056348436617'));assert.ok(actual.includes('".. 测试视频, ""title"" #tag @mention"'));
});

test('creator batch takes first30 downloadable videos sequentially with source450ms delay and stops on scope loss',async()=>{
  const rows=normalizeCreatorPayload({itemList:Array.from({length:35},(_,i)=>raw(String(i+1)))}).videos,calls=[],waits=[];
  assert.equal(await downloadCreatorBatch(rows,{download:async video=>calls.push(video.id),wait:async ms=>waits.push(ms)}),30);assert.equal(calls.length,30);assert.deepEqual(waits,Array(30).fill(450));
  let active=true,count=0;assert.equal(await downloadCreatorBatch(rows,{download:async()=>{count++;active=false;},wait:async()=>{},isCurrent:()=>active}),1);assert.equal(count,1);
  assert.equal(creatorIdFromPath('/@hello%2Eworld/video/123'),'hello.world');assert.equal(creatorIdFromPath('/tag/not-a-creator'),'');
});

test('public creator hook observes only source list/detail JSON and preserves native fetch/XHR without auth capture',async()=>{
  const messages=[],location={href:'https://www.tiktok.com/@creator',hostname:'www.tiktok.com',pathname:'/@creator',origin:'https://www.tiktok.com'};let payload={itemList:[raw()],hasMore:true};
  class XHR extends EventTarget{open(){}send(){this.status=200;this.responseText=JSON.stringify(payload);this.dispatchEvent(new Event('loadend'));}}
  const window={fetch:async()=>Response.json({...payload,notPublicPayload:'must-not-retain'}),postMessage:message=>messages.push(message)};
  const sandbox={window,location,URL,XMLHttpRequest:XHR,setTimeout:callback=>queueMicrotask(callback),Date};vm.runInNewContext(fs.readFileSync(new URL('../src/creator-hook.js',import.meta.url),'utf8'),sandbox);
  const cache=window.__TK_PERSONAL_CREATOR_CAPTURE_V1__;
  await window.fetch('/api/recommend/item_list/');await new Promise(resolve=>setImmediate(resolve));assert.equal(messages.length,0);
  await window.fetch('/api/post/item_list/?post_item_list_request_type=1',{headers:{Authorization:'must-not-retain'}});await new Promise(resolve=>setImmediate(resolve));assert.equal(messages[0].detail.tkOrder,'Popular');assert.ok(!JSON.stringify(cache).includes('must-not-retain'));
  payload={itemInfo:{itemStruct:raw('2')}};const xhr=new XHR();xhr.open('GET','/api/item/detail?itemId=2');xhr.send();assert.equal(messages.at(-1).eventName,'userVideoDetail');assert.equal(Object.keys(cache.items).length,2);
  location.href='https://www.tiktok.com/@other';location.pathname='/@other';payload={itemList:[{...raw('3'),author:{uniqueId:'other'}}]};await window.fetch('/api/creator/item_list?type=LoadPrevious');await new Promise(resolve=>setImmediate(resolve));assert.equal(cache.creatorId,'other');assert.deepEqual(Object.keys(cache.items),['3']);assert.equal(messages.at(-1).detail.tkOrder,'Oldest');
});

test('creator worker uses captured lowestQuality candidates, probes sourceMP4 shape, waits actual Chrome completion and never trusts caller URL/name',async()=>{
  const row=raw(),capture={creatorId:'creator',payloads:[{itemList:[row]}]},requests=[],downloads=[];let completed=false;
  const result=await downloadCapturedCreatorVideo({videoId:row.id,urls:['https://evil.example.test/forged.mp4'],filename:'../../forged'},capture,{fetchImpl:async(url,options)=>{requests.push({url,options});assert.equal(options.headers.Range,'bytes=0-1023');assert.equal(options.credentials,'omit');return url.includes('bad.mp4')?new Response('<html>error</html>'):new Response(new Uint8Array([0,0,0,20,...new TextEncoder().encode('ftypisom')]),{status:206,headers:{'content-range':'bytes 0-1023/500000'}});},downloads:{download:async request=>{downloads.push(request);return 7;}},waitDownload:async id=>{assert.equal(id,7);completed=true;}});
  assert.equal(result.downloadId,7);assert.equal(completed,true);assert.equal(requests.length,2);assert.equal(downloads[0].url,'https://cdn.example.test/good.mp4');assert.equal(downloads[0].filename,creatorVideoFilename(normalizeCreatorPayload({itemList:[row]}).videos[0]));
  await assert.rejects(()=>downloadCapturedCreatorVideo({videoId:'not-captured'},capture),/不在当前达人已捕获数据/);
});

test('creator real worker bridge binds document/route/epoch and cancels in-flight native download on invalidation',async()=>{
  const pageUrl='https://www.tiktok.com/@creator',listeners=[],cancelledIds=[],requests=[],capture={creatorId:'creator',payloads:[{itemList:[raw()]}]};let valid=true,rejectWait;
  const api={runtime:{id:'creator-fixture',onMessage:{addListener:listener=>listeners.push(listener),removeListener(){}}},scripting:{executeScript:async({target,world,func})=>{assert.equal(world,'MAIN');assert.deepEqual(target,{tabId:1,documentIds:['doc']});return [{frameId:0,documentId:'doc',result:func.name==='installCreatorHookInPage'?true:capture}];}},downloads:{download:async request=>{requests.push(request);return 7;},cancel:async id=>{cancelledIds.push(id);rejectWait?.(new Error('cancelled'));}}};
  const dispose=installCreatorBridge({chromeApi:api,bindPublicTool:async(sender,epoch,kind)=>{assert.equal(kind,'creator');if(sender.frameId!==0||sender.url!==pageUrl||epoch!==7)throw new Error('invalid scope');return {scope:{tabId:1,documentId:'doc',epoch:7,pageUrl,origin:'https://www.tiktok.com'},target:{tabId:1,documentIds:['doc']},assertCurrent:async()=>{if(!valid)throw Object.assign(new Error('changed'),{scopeChanged:true});}};},fetchImpl:async()=>new Response(new Uint8Array([0,0,0,20,...new TextEncoder().encode('ftypisom')]),{status:206,headers:{'content-range':'bytes 0-1023/500000'}}),waitDownload:async()=>new Promise((_,reject)=>rejectWait=reject)});
  const rpc=(type,options={},patch={})=>new Promise(resolve=>{assert.equal(listeners[0]({type,options,contextEpoch:7,...patch},{id:api.runtime.id,frameId:0,documentId:'doc',url:pageUrl,tab:{id:1}},resolve),true);});
  try{
    assert.equal((await rpc('CREATOR_STATE')).data.creatorId,'creator');assert.equal((await rpc('CREATOR_STATE',{}, {contextEpoch:6})).ok,false);
    const pending=rpc('CREATOR_DOWNLOAD',{videoId:raw().id});while(!rejectWait)await new Promise(resolve=>setImmediate(resolve));valid=false;const result=await pending;assert.equal(result.ok,false);assert.equal(result.scopeChanged,true);assert.deepEqual(cancelledIds,[7]);assert.equal(requests.length,1);
  }finally{dispose();}
});
