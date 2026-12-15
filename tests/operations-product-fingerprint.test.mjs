import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {imageFingerprint, imageDistance, titleSimilarity, normalizedTitle, productImageAddress, readFingerprint} from '../src/operations-product-fingerprint.js';

const source=new URL('../../tk-aurora-3.3.2-audit/recovered/project/common/productFingerprint__background__1PSGG.js',import.meta.url);
const address='https://p19.tiktokcdn.com/obj/ecom/abc~tplv-ab12-origin.png?sig=sample#ignored';
test('image fingerprint reads accept only granted HTTPS image hosts without credentials or redirects',async t=>{
  for(const value of ['http://p19.tiktokcdn.com/obj/a','https://abc.tiktokcdn.com.example.org/a','https://tiktokcdn.com@localhost/b',
    'https://x:y@tiktokcdn.com/a','https://p.tiktokcdn.com:444/a','https://tiktokcdn.com/','file:///tmp/a','data:image/png,xx',null]) {
    assert.equal(productImageAddress(value),null);
    assert.equal(await readFingerprint(value),null);
  }
  const calls=[];
  t.mock.method(globalThis,'fetch',async (...args)=>{calls.push(args);return {ok:false};});
  assert.equal(await readFingerprint(address),null);
  const [[url,opts]]=calls;
  assert.equal(url,'https://p19.tiktokcdn.com/obj/ecom/abc~tplv-ab12-resize-jpeg:300:300.jpeg?sig=sample');
  assert.equal(productImageAddress(address).uri,'obj/ecom/abc');
  assert.equal(opts.credentials,'omit');
  assert.equal(opts.redirect,'error');
  assert.equal(opts.referrerPolicy,'no-referrer');
});
test('low information, nearest crop and weighted title tokens are independent signals',()=>{
  assert.equal(imageFingerprint(new Uint8Array(48),4,4,3).lowInformation,true);
  assert.equal(imageDistance({hash:'0000000000000000',trimHash:'000000000000000f'},{hash:'000000000000001f'}),1);
  assert.equal(titleSimilarity('Ａbc-2','abc 2 3'),3/5);
  assert.equal(titleSimilarity('',''),0);
  assert.throws(()=>imageFingerprint([],3,1));
});
test('optional v3.3.2 reference matches RGB, RGBA, bordered crops, low detail, distance, title and URI',{skip:!existsSync(source)},()=>{
  const noop=()=>{};
  const ref={};
  const factory=runInNewContext(readFileSync(source,'utf8'),{_0x503239:noop,_0x3814db:noop},{timeout:1000});
  factory(()=>({defineInteropFlag:noop,export(obj,key,get){Object.defineProperty(obj,key,{get});}}),{},ref);
  const words=['ＡＢＣ 丙','abc 丙 16','!! 12-34','','x x X 2.2','TÉST_🔑','A 1a b 1b'];
  for(const a of words)for(const b of words){
    assert.equal(normalizedTitle(a),ref.normalizeProductTitle(a));
    assert.equal(titleSimilarity(a,b),ref.productTitleSimilarity(a,b));
  }
  let previous;
  for(const [width,height,channels,border] of [[1,1,3,1],[17,23,4,0],[32,32,3,0],[33,65,4,2],[60,60,3,15],[36,84,4,17],[300,300,4,7],[50,50,4,28]]){
    const raw=new Uint8ClampedArray(width*height*channels);
    let random=12345;
    for(let i=0;i<raw.length;i++) {
      const x=Math.floor(i/channels)%width, y=Math.floor(i/channels/width);
      raw[i]=x<border || x>=width-border || y<border || y>=height-border ? 255 : (random=random*16807%2147483647)%256;
    }
    const result=imageFingerprint(raw,width,height,channels);
    assert.deepEqual(result,{...ref.productImageFingerprint(raw,width,height,channels)},String([width,height,channels,border]));
    if(previous)assert.equal(imageDistance(previous,result),ref.closestImageDistance(previous,result));
    previous=result;
  }
  assert.equal(productImageAddress(address).uri,ref.tiktokImageUri(address));
  assert.equal(productImageAddress(address).url,ref.tiktokFingerprintImageUrl(address.split('#')[0]));
});
