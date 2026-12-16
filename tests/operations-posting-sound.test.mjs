import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {checkMusic,musicSamples,musicRegion,demoSound,readMusicSamples} from '../operations-service/web-posting-sound.js';
import {publishingCountries} from '../operations-service/web-publish-model.js';

test('200: test tones are scoped to each market, with a dedicated empty market and no arbitrary URLs',()=>{
  assert.equal(musicRegion('TH'),'TH');
  assert.equal(musicRegion(null),'US');
  assert.equal(musicRegion('unknown'),'US');
  const keys=new Set();
  for(const country of publishingCountries.keys()){
    const source=musicSamples({country});
    const rows=readMusicSamples(source,country);
    assert.equal(rows.length,country==='IE'?0:3);
    for(const track of rows){
      assert.ok(!keys.has(track.key));
      keys.add(track.key);
      assert.equal(Object.hasOwn(track,'url'),false);
    }
    if(!rows.length)continue;
    assert.throws(()=>readMusicSamples(source,country==='TH'?'US':'TH'));
    rows[0].previewUrl='https://example.invalid/not-a-file';
    assert.throws(()=>readMusicSamples(source,country));
  }
  assert.equal(keys.size,45);
  assert.throws(()=>musicSamples({country:'ZZ'}));
});
test('200: mixer settings preserve real zero and reject silence, invalid ranges and cross-market tracks',()=>{
  const choice={country:'TH',key:'TH-0'};
  for(const originalVolume of [0,50,100]){
    for(const volume of [0,50,100]){
      const options={...choice,volume,originalVolume};
      if(volume===0&&originalVolume===0)assert.throws(()=>checkMusic(options),/至少保留一种声音/);
      else assert.ok(checkMusic(options).includes('音乐音量 '+volume+' · 视频原声 '+originalVolume));
    }
  }
  for(const bad of [null,'1',-1,101,10.5,NaN]){
    assert.throws(()=>checkMusic({...choice,volume:bad,originalVolume:50}));
    assert.throws(()=>checkMusic({...choice,volume:80,originalVolume:bad}));
  }
  assert.throws(()=>checkMusic({...choice,volume:20,originalVolume:80,country:'SG'}));
  assert.match(checkMusic(null),/保留视频原声/);
});
test('200: locally rendered audio has a valid PCM layout, different non-silent test tones and bounded amplitude',async()=>{
  const samples=[];
  for(const index of [0,1]){
    const blob=demoSound('US','US-'+index);
    assert.equal(blob.type,'audio/wav');
    const bytes=Buffer.from(await blob.arrayBuffer());
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');
    assert.equal(bytes.readUInt32LE(4),bytes.length-8);
    assert.equal(bytes.subarray(8,16).toString(),'WAVEfmt ');
    assert.equal(bytes.subarray(36,40).toString(),'data');
    assert.equal(bytes.readUInt32LE(40),bytes.length-44);
    assert.equal(bytes.readUInt32LE(24),16000);
    assert.equal(bytes.length-44,(index===0?8:10)*32000);
    let peak=0;
    for(let i=44;i<bytes.length;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
    assert.ok(peak>1000&&peak<5000);
    samples.push(bytes.subarray(44,244));
  }
  assert.notDeepEqual(samples[0],samples[1]);
  assert.throws(()=>demoSound('US','US-2'));
  assert.throws(()=>demoSound('TH','US-0'));
});
test('200: music samples require the signed-in loopback website and the explicit publishing flag',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',publishSamples:true});
  const web=await f.website(),route='publishing/music',country='TH';
  assert.deepEqual((await f.request(route,web,{country})).data,musicSamples({country}));
  await f.request(route,{origin:web.origin},{country},401);
  await f.request(route,await f.device(),{country},403);
  await f.request(route,web,{country:'ZZ'},400);
  await f.request(route,web,{country,other:true},400);
  const regular=await fixture(t,{origin:web.origin});
  await regular.request(route,await regular.website(),{country},404);
});
