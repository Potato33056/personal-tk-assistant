import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveProductOriginals,fetchProductOriginal,productOriginalFiles} from '../src/product-original-download.js';
import {productMediaUrl} from '../src/product-media.js';
import {StoreZipWriter} from '../src/store-zip.js';

const id='9007199254740993124';
const image=(source,name,label=name)=>({source,label,url:'https://cdn.fixture.example/'+name+'.png'});
const emptySignal=()=>new AbortController().signal;

test('product original plan uses main and SKU folders in source order and rejects suspicious locations',()=>{
  const files=productOriginalFiles({productId:id,images:[
    image('sale','sku','../黑色:大号'),image('detail','description'),image('main','cover'),image('sale','cover'),
    {...image('main','private'),url:'https://user:pass@cdn.fixture.example/private.png'}
  ]});
  assert.deepEqual(files.map(({stem,source,url})=>[stem,source,url]),[
    [id+'/商品主图/主图_01','main','https://cdn.fixture.example/cover.png'],
    [id+'/SKU图/规格_01__黑色_大号','sale','https://cdn.fixture.example/sku.png']
  ]);
  for(const url of ['http://cdn.fixture.example/a','https://cdn.fixture.example:488/a','https://localhost/a','https://less.local/a',
    'https://127.0.0.1/a','https://[::1]/a','https://0x7f000001/a','data:image/png;base64,AA=='])assert.equal(productMediaUrl(url),'');
});

test('image fetch omits credentials and referrer, disallows redirects, and checks image signatures',async()=>{
  const png=Uint8Array.of(137,80,78,71,13,10,26,10);
  const result=await fetchProductOriginal({url:'https://cdn.fixture.example/a'},{
    signal:emptySignal(),fetcher:async(url,options)=>{
      assert.equal(url,'https://cdn.fixture.example/a');
      assert.deepEqual([options.credentials,options.redirect,options.referrerPolicy],['omit','error','no-referrer']);
      return new Response(png);
    }
  });
  assert.deepEqual(result,{format:'png',bytes:png});
  await assert.rejects(fetchProductOriginal({url:'https://cdn.fixture.example/a'},{signal:emptySignal(),
    fetcher:async()=>new Response('<script>bad</script>',{headers:{'Content-Type':'image/png'}})}),/无法识别/);
  await assert.rejects(fetchProductOriginal({url:'https://127.0.0.1/a'},
    {fetcher:()=>assert.fail('reserved origin must not be contacted')}),/地址无效/);
});

test('ZIP Store emits UTF-8 paths, matching checksum and offsets, and rejects traversal and duplicate names',async()=>{
  const writer=new StoreZipWriter(new Date(2026,10,24,12));
  const bytes=new TextEncoder().encode('123456789');
  const path=id+'/商品主图/主图_01.png';
  writer.add(path,bytes);
  assert.throws(()=>writer.add('../outside.png',bytes),/路径无效/);
  assert.throws(()=>writer.add(path,bytes),/路径无效/);
  const zip=writer.finish();
  assert.equal(zip.type,'application/zip');
  const blob=await zip.arrayBuffer();
  const data=new DataView(blob),encoded=new Uint8Array(blob);
  const size=encoded.length;
  assert.equal(data.getUint32(0,true),0x04034b50);
  assert.equal(data.getUint16(6,true),0x0800);
  assert.equal(data.getUint16(8,true),0);
  assert.equal(data.getUint32(14,true),0xcbf43926);
  const nameBytes=data.getUint16(26,true);
  assert.equal(new TextDecoder().decode(encoded.slice(30,30+nameBytes)),path);
  assert.deepEqual(encoded.slice(30+nameBytes,30+nameBytes+bytes.length),bytes);
  const directory=data.getUint32(size-6,true);
  assert.equal(directory,30+nameBytes+bytes.length);
  assert.equal(data.getUint32(directory,true),0x02014b50);
  assert.equal(data.getUint32(directory+16,true),0xcbf43926);
  assert.equal(data.getUint16(directory+28,true),nameBytes);
  assert.equal(data.getUint32(directory+42,true),0);
  assert.equal(data.getUint16(size-12,true),1);
  assert.equal(data.getUint32(size-22,true),0x06054b50);
});

test('retry archives only failed entries and leaves completed files untouched',async()=>{
  const files=productOriginalFiles({productId:id,images:[image('main','cover'),image('sale','sku')]});
  const downloaded=[],attempts=[];
  let allow=false;
  const options={signal:emptySignal(),isCurrent:()=>true,download:(blob,name)=>downloaded.push({blob,name}),baseName:'商品原图_20261124_120000',
    fetchImage:async file=>{
      attempts.push(file.source);
      if(file.source==='sale'&&!allow)throw new Error('HTTP 503');
      return {bytes:Uint8Array.of(137,80,78,71,13,10,26,10),format:'png'};
    }};
  assert.equal(await archiveProductOriginals(files,options),1);
  assert.deepEqual(files.map(file=>file.status),['已交给浏览器保存','下载失败']);
  allow=true;
  assert.equal(await archiveProductOriginals(files,options),1);
  assert.deepEqual(files.map(file=>file.status),['已交给浏览器保存','已交给浏览器保存']);
  assert.deepEqual(attempts,['main','sale','sale']);
  assert.equal(downloaded.length,2);
  assert.equal(downloaded[0].name,'商品原图_20261124_120000.zip');
  assert.equal(downloaded[1].blob.type,'application/zip');
});

test('shop scope change and cancellation leave unfetched files available without emitting stale output',async()=>{
  const files=productOriginalFiles({productId:id,images:[image('main','cover')]});
  let current=true;
  const options={signal:emptySignal(),isCurrent:()=>current,download:()=>assert.fail('must not save stale image'),
    fetchImage:async()=>{current=false;return {bytes:Uint8Array.of(255,216,255),format:'jpg'};},baseName:'fixture'};
  assert.equal(await archiveProductOriginals(files,options),0);
  assert.equal(files[0].status,'待下载');
  const controller=new AbortController();
  controller.abort();
  await archiveProductOriginals(files,{...options,isCurrent:()=>true,signal:controller.signal,
    fetchImage:()=>assert.fail('must not fetch after cancellation')});
  assert.equal(files[0].status,'待下载');
});
