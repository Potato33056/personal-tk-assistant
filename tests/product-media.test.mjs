import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSellerJson} from '../src/product-actions.js';
import {clearProductImage,normalizeProductMedia,productMediaRequestUrl,resolveProductMediaTargets} from '../src/product-media.js';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {applyProductBatchPrompt,submitProductImageBatch} from '../src/product-image-batch.js';
import {sourcePlacementForResult} from '../src/product-image-replacement.js';
import {generateImage} from '../src/providers.js';

const productId='9007199254740993124';

test('Aurora prompt template changes each product separately in all three modes',()=>{
  const data={productName:'手机壳',productId,countryName:'墨西哥'};
  assert.equal(applyProductBatchPrompt('原词',{mode:'replace',template:'｛产品名｝ · {市场} · {ID} · {自定义}'},data),
    `手机壳 · 墨西哥 · ${productId} · {自定义}`);
  assert.equal(applyProductBatchPrompt('原词  ',{mode:'append',template:' {商品名称} '},data),'原词\n手机壳');
  assert.equal(applyProductBatchPrompt('原词和原词',{mode:'find',find:'原词',template:'{商品名称}'},data),'手机壳和手机壳');
  assert.equal(applyProductBatchPrompt('原词',{mode:'find',find:'其他',template:'{商品名称}'},data),null);
});

test('composite source selects a matching main image before falling back from another matching slot',()=>{
  const image=(uri,name)=>({uri,url_list:[`https://example.invalid/${name}.jpg`]});
  const first=image('first','one'),second=image('second','two'),variant=image('variant','sku');
  const product={images:[first,second],sale_properties:[{values:[{image:variant}]}]};
  const source=entry=>({url:entry.url_list[0]});
  assert.equal(sourcePlacementForResult(product,{sourceImages:[source(variant),source(second)]}).imageId,'second');
  assert.equal(sourcePlacementForResult(product,{sourceImages:[source(variant),{url:'https://example.invalid/other.jpg'}]}).imageId,'first');
  assert.equal(sourcePlacementForResult(product,{sourceImages:[{url:'https://example.invalid/other.jpg'},{url:'https://example.invalid/third.jpg'}]}),null);
  assert.equal(sourcePlacementForResult(product,{sourceImage:source(variant)}).imageId,'variant');
});
const sellerId='9007199254740993125';

test('clear image preview matches the original helper without rewriting URL signatures',sourceOnly,()=>{
  const original={};
  const factory=vm.runInNewContext(readSourceReference('project/common/productImageUrl__chance__llJqR.js'),{URL,a3_0x147ff1:()=>{},a3_0x10f8:()=>{}});
  factory(()=>({defineInteropFlag(){},export(target,key,get){Object.defineProperty(target,key,{get});}}),{},original);
  const base='https://p.tiktokcdn.com/tos-sg/token~tplv-image';
  for(const value of [undefined,null,3,'',base+':200:300.png?signature=a%2fb+z#Keep%2f',base+':900:200.png',
    base+':0:200.png',base+':200:200',base+':800:800.webp','https://other.example/tos-sg/token~tplv-image:200:200.png',
    base.replace('https:','http:')+':200:200.png',base.replace('p.tiktokcdn.com','user:secret@p.tiktokcdn.com')+':200:200.png']){
    assert.equal(clearProductImage(value),original.toClearProductImageUrl(value));
  }
  assert.equal(clearProductImage(base+':200:300.png?signature=a%2fb+z#Keep%2f'),base+':800:800.png?signature=a%2fb+z#Keep%2f');
});

test('image batches use the selected order or sorted current page with the original 100-product limit',()=>{
  const rows=Array.from({length:102},(_,index)=>({id:String(BigInt(productId)+BigInt(index))}));
  const selection=[rows[80].id,rows[10].id,rows[80].id];
  assert.deepEqual(resolveProductMediaTargets(rows,selection,rows.slice(100)),{targets:[rows[80],rows[10]],total:2});
  assert.deepEqual(resolveProductMediaTargets(rows,[],rows.slice().reverse()),{targets:rows.slice().reverse().slice(0,100),total:102});
  assert.throws(()=>resolveProductMediaTargets(rows,['10'],rows),/重新勾选/);
  assert.throws(()=>resolveProductMediaTargets(rows,[],[]),/当前页/);
});

test('detail request keeps product IDs exact and accepts only allowed query fields from the current seller',()=>{
  const origin='https://seller-th.tiktok.com',pageUrl=origin+'/product/manage';
  const scope={sellerId,origin,region:'TH'};
  const request=new URL(productMediaRequestUrl(scope,pageUrl,{sellerId,origin,query:{fp:'fixture-fp',msToken:'never-copy'}},productId));
  assert.equal(request.origin,origin);
  assert.equal(request.pathname,'/api/v1/product/local/product/get');
  assert.deepEqual(['product_id','seller_id','oec_seller_id','fp','msToken'].map(key=>request.searchParams.get(key)),[productId,sellerId,sellerId,'fixture-fp',null]);
  const other=new URL(productMediaRequestUrl(scope,pageUrl,{sellerId:'2',origin,query:{fp:'wrong-shop'}},productId));
  assert.equal(other.searchParams.has('fp'),false);
});

test('product detail keeps ordered and deduplicated main, variant and description images and drops invalid URLs',()=>{
  const image=(url,uri)=>({uri,url_list:[url]});
  const initial='https://p.tiktokcdn.com/tos-sg/token~tplv-image:200:200.png?expire=10';
  const first='https://p.tiktokcdn.com/tos-sg/token~tplv-image:800:800.png?expire=10';
  const sale='https://fixture.example/sale.webp';
  const product={product_name:'  商品标题 ',images:[image(initial,'a'),image(first,'b'),image('https://user:secret@fixture.example/no.png','c')],
    sale_properties:[{values:[{name:'蓝色',image:image(sale,'s')},{name:'曾有重复URI',image:image('https://fixture.example/duplicate.png','s')}]}],
    description:`<img src="${sale}"><img src='https://fixture.example/detail.png?a=1&amp;b=2'><img src="data:image/svg+xml,unsafe">`};
  const data=parseSellerJson(`{"code":0,"data":{"product":{"product_id":${productId},${JSON.stringify(product).slice(1)}}}`);
  assert.deepEqual(normalizeProductMedia(data,productId),{productId,productName:'商品标题',images:[
    {url:first,source:'main',label:'主图 1'},{url:sale,source:'sale',label:'蓝色'},
    {url:'https://fixture.example/detail.png?a=1&b=2',source:'detail',label:'详情图 2'}
  ]});
  assert.throws(()=>normalizeProductMedia(data,'1'),/ID 不匹配/);
});

test('batch generation reserves each item before one provider dispatch, stops new items on uncertainty, and keeps the pending marker',async()=>{
  const items=Array.from({length:5},(_,index)=>({id:String(index+1),sellerId,region:'TH',model:'fixture',input:{prompt:String(index+1)}}));
  const pending=new Map(),attempts=[],tasks=[],states=[];
  await submitProductImageBatch(items,{
    prepare:()=>{},signal:new AbortController().signal,
    async markPending(item,task){assert.ok(!pending.has(item.id));pending.set(item.id,task.id);return true;},
    async clearPending(item,id){assert.equal(pending.get(item.id),id);pending.delete(item.id);},
    async generate(input){assert.ok(pending.has(input.prompt));attempts.push(input.prompt);
      if(input.prompt==='1')throw Object.assign(new Error('等待超时'),{code:'TIMEOUT'});
      return {id:'response-'+input.prompt,images:[{url:'data:image/png;base64,AA=='}]};
    },
    saveTask:task=>tasks.push(task),
    update:(item,status)=>states.push([item.id,status])
  });
  assert.deepEqual(attempts,['1','2','3']);
  assert.deepEqual([...pending.keys()],['1']);
  assert.deepEqual(states.filter(([,status])=>status!=='sending'),[['1','pending'],['2','done'],['3','done']]);
  assert.equal(tasks.find(task=>task.productId==='1'&&task.status==='待核对').error,'等待超时');
  assert.equal(tasks.find(task=>task.productId==='2'&&task.status==='已完成').remoteId,'response-2');
});

test('a pending marker or cancellation prevents restarting an earlier paid request',async()=>{
  for(const cancelled of [false,true]){
    const controller=new AbortController();
    if(cancelled)controller.abort();
    let reservations=0;
    await submitProductImageBatch([{id:productId,input:{prompt:'previous request'}}],{
      prepare:()=>{},signal:controller.signal,
      markPending:async()=>{reservations++;return false;},
      clearPending:()=>assert.fail('must preserve existing pending'),
      generate:()=>assert.fail('must not generate again'),
      saveTask:()=>assert.fail('must preserve prior task'),
      update:(_item,status)=>assert.equal(status,'pending')
    });
    assert.equal(reservations,cancelled?0:1);
  }
});

test('provider sends multiple valid reference images in one request in input order',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    calls.push({url,body:JSON.parse(body)});
    return Response.json({data:[{b64_json:'AA=='}]});
  });
  const refs=['https://image.fixture.invalid/main.png',new Blob(['fixture'],{type:'image/webp'})];
  await generateImage({type:'openai',baseUrl:'https://provider.fixture.invalid/v1',apiKey:'fixture-key',imageModel:'fixture-model'},
    {prompt:'fixture prompt',images:refs,size:'auto',count:2});
  assert.deepEqual(calls,[{url:'https://provider.fixture.invalid/v1/images/edits',body:{
    model:'fixture-model',prompt:'fixture prompt',n:2,size:'auto',
    images:[{image_url:refs[0]},{image_url:'data:image/webp;base64,Zml4dHVyZQ=='}]
  }}]);
});
