import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {sampleVideoSource} from '../operations-service/publishing-library.mjs';
import {matchVideo,videoBatch} from '../operations-service/web-video-sources.js';
import {webmFrames} from '../operations-service/web-sample-video.js';

const origin='http://127.0.0.1:18441',route='publishing/library';
const start={source:'generated',after:''},assets={source:'assets',after:''};

test('195: unavailable to normal services, guests and extension sessions',async t=>{
  for(const flags of [{origin},{origin,fixtureMode:false,publishSamples:true},{publishSamples:true}]){
    const f=await fixture(t,flags);
    await f.request(route,await f.website(),start,404);
  }
  const f=await fixture(t,{origin,publishSamples:true});
  const device=await f.device(),web=await f.website();
  await f.request(route,{origin},start,401);
  await f.request(route,device,start,403);
  await f.request('device/'+route,device,start,404);
  await f.request(route,{...web,origin:'https://other.invalid'},start,403);
  await f.request(route,web,undefined,404);
  const generated=(await f.request(route,web,start)).data;
  const row=generated.rows[0];
  assert.deepEqual((await f.request(route,web,{key:row.key,source:row.source})).data.video,row);
  await f.request(route,web,{key:row.key,source:'assets'},404);
  await f.request(route,web,{key:'g-marked',source:'generated'},409);
  await f.request(route,web,{key:'g-archived',source:'generated'},404);
  for(const bad of [null,[],{},'generated',{...start,key:row.key},{...assets,source:'all'},
    {...assets,owner:'out-of-scope'},{...start,after:'a-flask'},{...start,url:'https://other.invalid/'}])
    await f.request(route,web,bad,400);
  f.advance(86400001);
  await f.request(route,web,{key:row.key,source:row.source},401);
});

test('195/203: filter unavailable clips before reading older videos, preserve AI origin across libraries',()=>{
  const first=videoBatch(sampleVideoSource(start),start);
  const next={...start,after:first.after};
  const {rows,after}=videoBatch(sampleVideoSource(next),next,first.rows);
  assert.equal(rows.length,4);
  assert.equal(after,'');
  assert.ok(rows.every(r=>r.generated));
  assert.equal(rows.filter(r=>r.posted).length,1);
  assert.ok(rows.every(r=>!['g-archived','g-marked'].includes(r.key)));
  const list=videoBatch(sampleVideoSource(assets),assets);
  assert.ok(list.rows.some(r=>!r.generated));
  assert.ok(list.rows.some(r=>r.generated));
  for(const item of [...rows,...list.rows]){
    const response=sampleVideoSource({source:item.source,key:item.key});
    assert.deepEqual(matchVideo(response,item),item);
    assert.doesNotMatch(JSON.stringify(response),/https?:|owner|cookie|path/);
  }
});

test('195: stale source, changed video or malformed thumbnail cannot replace a usable clip',()=>{
  const reply=sampleVideoSource(start),row=reply.rows[0];
  for(const bad of [{sample:false},{after:'g-flask'},{source:'assets'},{rows:[row,row]},{rows:[null]},
    {next:'unrelated'},{rows:[{...row,generated:false}]},{rows:[{...row,scene:'missing'}]}])
    assert.throws(()=>videoBatch({...reply,...bad},start),/来源/);
  assert.throws(()=>videoBatch(reply,start,[row]),/来源/);
  const video=sampleVideoSource({source:row.source,key:row.key});
  for(const bad of [{sample:false},{video:null},{video:{...row,source:'assets'}},{video:{...row,posted:true}},
    {video:{...row,name:'替换'}},{video:{...row,url:'https://other.invalid/'}}])
    assert.throws(()=>matchVideo({...video,...bad},row),/来源/);
  assert.throws(()=>webmFrames([new Uint8Array(12)]),/样片/);
});
