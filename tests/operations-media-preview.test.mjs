import assert from 'node:assert/strict';
import test from 'node:test';
import {Readable} from 'node:stream';
import {inspectFile,coverLimit,videoLimit,checkDuration,checkFrame,checkCaption,
  appendTopic,lastFrameMs,coverSize,videoCaption} from '../operations-service/web-video-model.js';
import {receiveSample} from '../operations-service/publishing-media.mjs';
import {fixture} from '../operations-service/acceptance-fixture.mjs';

test('195/196: file gate distinguishes extension, format, size and missing content',()=>{
  for(const [ext,type] of [['mp4','video/mp4'],['mov','video/quicktime'],['webm','video/webm']]){
    assert.equal(inspectFile({name:'视频.试.'+ext.toUpperCase(),size:videoLimit}),type);
    assert.equal(inspectFile({name:'视频',size:1,type}),type);
    assert.throws(()=>inspectFile({name:'a.'+ext,size:videoLimit+1}),/500 MB/);
  }
  for(const size of [undefined,0,-1,0.001,Infinity])assert.throws(()=>inspectFile({name:'test.mov',size}),/为空/);
  assert.throws(()=>inspectFile({name:'test.mov.txt',type:'text/plain',size:20}),/MP4/);
  for(const extension of ['jpg','jpeg','png','webp']){
    const image={name:'封面.'+extension,size:coverLimit};
    assert.match(inspectFile(image,true),/^image\/(?:jpeg|png|webp)$/);
    assert.throws(()=>inspectFile({...image,size:coverLimit+1},true),/20 MB/);
    assert.throws(()=>inspectFile(image),/MP4/);
  }
  assert.throws(()=>inspectFile({name:'cover.gif',type:'image/gif',size:100},true));
  assert.throws(()=>inspectFile({name:'cover.constructor',size:100},true));
});

test('196: video duration lower and upper bounds, account limits and incomplete metadata',()=>{
  for(const n of [0,-1,NaN,'60',null,Infinity])assert.throws(()=>checkDuration(n),/读取/);
  assert.throws(()=>checkDuration(2.999),/3 秒/);
  assert.equal(checkDuration(3),3);
  assert.equal(checkDuration(600),600);
  assert.throws(()=>checkDuration(600.001,1000),/10 分钟/);
  assert.equal(checkDuration(60,60),60);
  assert.throws(()=>checkDuration(60.001,60),/60 秒/);
  assert.equal(checkDuration(90,0),90);
});

test('199: no photo upscaling, 360 pixel lower bound and orientation independent fitting',()=>{
  for(const args of [[720,359],[359,1080],[90,90],[0,600],[NaN,780],[720,1e6]])assert.throws(()=>coverSize(...args));
  assert.deepEqual(coverSize(360,360),{width:360,height:360,scaled:false});
  assert.deepEqual(coverSize(1920,1080),{width:1920,height:1080,scaled:false});
  assert.deepEqual(coverSize(2160,3840),{width:1080,height:1920,scaled:true});
  assert.deepEqual(coverSize(3840,2160),{width:1920,height:1080,scaled:true});
  assert.deepEqual(coverSize(2048,2048),{width:1080,height:1080,scaled:true});
  assert.deepEqual(coverSize(1800,2400),{width:1080,height:1440,scaled:true});
});

test('199: cover seeking stops 100 milliseconds before duration and rejects stale frame positions',()=>{
  for(const sec of [3,3.01,3.14,9.999,600]){
    const end=lastFrameMs(sec);
    assert.ok(end<=sec*1000-100);
    assert.equal(checkFrame(0,sec),0);
    assert.equal(checkFrame(end,sec),end/1000);
    assert.throws(()=>checkFrame(end+100,sec));
  }
  assert.equal(checkFrame(2900,3),2.9);
  assert.throws(()=>checkFrame(2901,3));
  for(const ms of [undefined,-1,NaN,1.45])assert.throws(()=>checkFrame(ms,60));
});

test('199: optional title and topic composition respect independent and combined limits',()=>{
  assert.equal(checkCaption('',[]),'');
  assert.equal(videoCaption('  一日三餐 #tag  ',['TAG','晚餐','晚餐']),'一日三餐 #tag #晚餐');
  assert.deepEqual(appendTopic(['主号'],' #主号  #cooking #COOKING  #早餐 '),['主号','cooking','早餐']);
  const tags=appendTopic([],'a b c d e f g h i j');
  assert.equal(tags.length,10);
  assert.deepEqual(appendTopic(tags,' #A '),tags);
  assert.throws(()=>appendTopic(tags,'更多'),/10/);
  assert.throws(()=>checkCaption('',[...tags,'更多']),/10/);
  assert.equal(checkCaption('a'.repeat(2197),['店']).length,2200);
  assert.throws(()=>checkCaption('a'.repeat(2198),['店']),/2200/);
  assert.throws(()=>checkCaption('a'.repeat(2201),[]),/2200/);
});

test('196: isolated receiver only acknowledges a complete bounded stream and a still active session',async()=>{
  const submit=({size=6,type='video/mp4',blocks=['abc','xyz'],cover=false,active=true,aborted=false}={})=>{
    const req=Readable.from(blocks.map(s=>Buffer.from(s)));
    req.headers={origin:'http://127.0.0.1','content-length':String(size),'content-type':type};
    req.aborted=aborted;
    return receiveSample(req,cover,async()=>active);
  };
  assert.deepEqual(await submit(),{sample:true,received:6,type:'video/mp4'});
  assert.deepEqual(await submit({cover:true,type:'image/jpeg'}),{sample:true,received:6,type:'image/jpeg'});
  for(const p of [{size:0},{size:4},{size:7},{type:'text/plain'},{cover:true},{aborted:true}]){
    await assert.rejects(submit(p),{status:400});
  }
  await assert.rejects(submit({size:videoLimit+1}),{status:413});
  await assert.rejects(submit({type:'image/jpeg',size:coverLimit+1,cover:true}),{status:413});
  await assert.rejects(submit({active:false}),{status:401});
});

test('195/196: ordinary services, extension and expired website do not receive media',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',fixtureMode:false,publishSamples:true});
  const web=await f.website(),device=await f.device();
  for(const dest of ['publishing/video','publishing/cover']){
    await f.request(dest,web,{},404);
    await f.request('device/'+dest,device,{},404);
    await f.request(dest,device,{},403);
  }
  f.advance(86400001);
  await f.request('publishing/video',web,{},401);
});
