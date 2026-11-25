import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import * as model from '../src/product-image-replacement-model.js';
import * as imageX from '../src/product-image-replacement-upload.js';
import {createProductImageReplacementAdapter,createProductImageReplacementRunner} from '../src/product-image-replacement-adapter.js';
import {createProductImageReplacementState,assignReplacementTarget,buildProductImageReplacementJobs} from '../src/product-image-replacement.js';
const plain=value=>JSON.parse(JSON.stringify(value));
function original(file,deps={}){const output={},factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){},a3_0x10f8(){},URL,TextEncoder,crypto:webcrypto},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},interopDefault:value=>value,export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}:deps[name]||{},{},output);return output;}
const id='9007199254740993001',scope={sellerId:'9007199254740993999',region:'TH'},asset={uri:'new-uri',url:'https://cdn.example.invalid/new.jpg?x=1&y=2',width:800,height:800};
export function replacementFixture(){return {product:{product_id:id,product_name:'原商品',images:[{uri:'main-zero',url_list:['https://cdn.example.invalid/main0.jpg'],width:800,height:800},{uri:'main-one',url_list:['https://cdn.example.invalid/main1.jpg'],width:900,height:900}],
  description:`<p>原文</p><img src="https://cdn.example.invalid/detail.jpg?x=1&amp;y=2"><img src='https://cdn.example.invalid/detail.jpg?x=1&y=2'>`,sale_regions:['TH'],
  categories:[{id:'100',is_leaf:true}],warehouse:{warehouse_id:'101'},brand:null,submit_sale_platforms:[0],product_properties:[{id:'21',values:[{id:'22',name:'property'}]}],
  sale_properties:[{id:'11',name:'颜色',has_image:true,values:[{id:'12',name:'红',image:{uri:'sale-red',url_list:['https://cdn.example.invalid/sale.jpg'],width:800,height:800}}]}],
  skus:[{id:'102',properties:[{id:'11',value_id:'12'}],base_price:{region:'TH',currency:'THB',sale_price:'100'},quantities:[{warehouse_id:'101',available_quantity:3}],opaque_sku:'keep'}],opaque_product:{keep:true}},
  schema:{schema_context:{product_id:id,category_id:'100',product_type_list:['ProductType_Normal'],extra:{identity:'TH.LOCAL'}} ,components:[{id:'title_comp',value:' "原商品" ',control:{is_disabled:true},rules:[{rule_type:'MIN_LENGTH',rule_value:100}]},{id:'selling_method',value:'{"id":"FixedPrice"}'},{id:'product_property_normal',value:'{"21":[{"id":"22","name":"property"}]}'}]}};}
test('full image request agrees with original factory across main URI relocation, append, sale and escaped description, without title-only edit gates',sourceOnly,()=>{
  const source=original('project/common/tiktokProductEdit__chance__ggGXL.js');
  const fixtures=[[{kind:'main',mode:'replace',index:0,imageId:'main-zero',image:asset}],[{kind:'main',mode:'replace',index:0,imageId:'main-one',image:asset}],
    [{kind:'main',mode:'append',index:2,image:asset}],[{kind:'sale',mode:'replace',index:0,imageId:'sale-red',image:asset}],
    [{kind:'detail',mode:'replace',index:0,imageId:'https://cdn.example.invalid/detail.jpg?x=1&y=2',image:asset}]];
  for(const changes of [...fixtures,[...fixtures[0],...fixtures[3],...fixtures[4]]]){const {product,schema}=replacementFixture(),before=plain({product,schema});
    assert.deepEqual(plain(model.buildProductImageEditRequest(product,schema,changes)),plain(source.buildProductEditRequest(product,schema,{images:changes})));assert.deepEqual(plain({product,schema}),before);
    assert.equal(model.buildProductImageEditRequest(product,schema,changes).components[0].value,' "原商品" ');
  }
  const {product,schema}=replacementFixture();assert.deepEqual(model.assertProductImageEditable(product,schema),plain(source.assertProductEditable(product,schema)));
  assert.equal(model.buildProductImageEditRequest(product,schema,fixtures[4]).description.includes('原文'),true);
});
test('source product, schema and target restrictions remain: audit/readonly/special/price/stock, main max9 and exact sale/detail originals',sourceOnly,()=>{
  const source=original('project/common/tiktokProductEdit__chance__ggGXL.js'),base={kind:'main',mode:'replace',index:0,imageId:'main-zero',image:asset};
  for(const modify of [f=>f.product.is_in_audit=true,f=>f.product.readonly=true,f=>f.product.sale_regions.push('US'),f=>f.schema.schema_context.get_audit_version=true,
    f=>f.product.sale_type=2,f=>f.product.skus[0].base_price.sale_price='',f=>f.product.skus[0].quantities.push({available_quantity:2}),f=>f.product.images=[]]){
    const fixture=replacementFixture();modify(fixture);assert.throws(()=>source.buildProductEditRequest(fixture.product,fixture.schema,{images:[base]}));assert.throws(()=>model.buildProductImageEditRequest(fixture.product,fixture.schema,[base]));
  }
  const fixture=replacementFixture();for(const change of [{...base,imageId:'gone'},{kind:'sale',mode:'append',image:asset},{kind:'sale',mode:'replace',imageId:'gone',image:asset},{kind:'detail',mode:'replace',imageId:'https://cdn.example.invalid/gone.jpg',image:asset},{...base,image:{...asset,uri:''}},{...base,image:{...asset,width:0}}]){
    assert.throws(()=>source.buildProductEditRequest(fixture.product,fixture.schema,{images:[change]}));assert.throws(()=>model.buildProductImageEditRequest(fixture.product,fixture.schema,[change]));
  }
  fixture.product.images=Array.from({length:9},(_,index)=>({uri:'main'+index,url_list:['https://cdn.example.invalid/'+index+'.jpg']}));const changes=[{kind:'main',mode:'append',image:asset}];assert.throws(()=>model.buildProductImageEditRequest(fixture.product,fixture.schema,changes),/最多 9/);
});
test('slots, target choices and default positions agree with actual placement/dialog owners; missing source never invents placement',sourceOnly,()=>{
  const placement=original('project/common/aiImagePlacement__chance__7iIhb.js'),data=original('project/common/tiktokProductData__chance__bc4kF.js',{'./constant':{REGION_NAME_MAP:{}}}),dialog=original('modules/27d054a8baed5ac8d3f7.js',{'~common/aiImagePlacement':placement,'~common/tiktokProductEdit':{PRODUCT_MAX_MAIN_IMAGES:9}});
  const {product}=replacementFixture();const normalized=data.normalizeProductDetail({code:0,data:{product}},{productId:id,...scope}),slots=plain(placement.productImageSlots(normalized));assert.deepEqual(model.productReplacementSlots(product),slots);
  for(const count of [undefined,8,9])assert.deepEqual(model.targetOptionsForProduct(slots,count),plain(dialog.targetOptionsForProduct(slots,count)));
  const options=model.targetOptionsForProduct(slots,2);for(const candidate of [{},{placement:{kind:'main',index:0}},{placement:{kind:'main',index:0,imageId:'main-one'}},{placement:{kind:'sale',imageId:'gone'}}])assert.deepEqual(model.defaultReplacementTarget(candidate,options),plain(dialog.defaultTargetFor(candidate,options)));
  assert.equal(model.sourcePlacementForImage(product,{url:'https://cdn.example.invalid/unknown.jpg'}),null);assert.equal(model.sourcePlacementForImage(product,{url:product.images[1].url_list[0]}).imageId,'main-one');
});
test('read-back image verification agrees with the actual content client, including accepted append and HTML escaped URLs',sourceOnly,()=>{
  const source=original('project/components/productDataContentClient__chance__03hcE.js'),{product}=replacementFixture();
  const changes=[{kind:'main',mode:'replace',index:0,image:{uri:'main-zero'}},{kind:'main',mode:'append',image:{uri:'main-one'}},{kind:'sale',mode:'replace',image:{uri:'sale-red'}},{kind:'detail',mode:'replace',image:{url:'https://cdn.example.invalid/detail.jpg?x=1&y=2'}}];
  for(const values of [changes,[{kind:'main',mode:'replace',index:1,image:{uri:'gone'}}],[{kind:'detail',mode:'replace',image:{url:'https://gone.example.invalid'}}]])assert.equal(model.productImageChangesSaved(product,values),source.productImageChangesSaved(product,values));
});
test('local ImageX token/query/CRC/signatures and response parsers agree with actual original helper',sourceOnly,async()=>{
  const source=original('project/common/tiktokImageX__chance__5aX1j.js'),payload={code:0,data:{access_key_id:'fixture-access',secret_access_key:'fixture-secret',session_token:'fixture-session',service_id:'service',region:'ap-region',web_upload_domain:{normal:'https://imagex.example.invalid/path',fallback:'fallback.example.invalid'},current_time:'2026-11-25T00:00:00Z',expired_time:'2026-11-25T00:10:00Z'}};
  const token=imageX.parseImageUploadToken(payload);assert.deepEqual(plain(token),plain(source.parseImageUploadToken(payload)));assert.equal(imageX.imageTokenClockOffset(token,0),source.imageTokenClockOffset(token,0));assert.equal(imageX.imageTokenExpiresAt(token),source.imageTokenExpiresAt(token));
  const bytes=Uint8Array.from([1,2,3,4]);assert.equal(imageX.crc32Hex(bytes),source.crc32Hex(bytes));assert.deepEqual(imageX.buildApplyImageUploadQuery('service',4,'fixed'),plain(source.buildApplyImageUploadQuery('service',4,'fixed')));assert.deepEqual(imageX.buildCommitImageUploadQuery('service'),plain(source.buildCommitImageUploadQuery('service')));
  for(const method of ['GET','POST']){const input={method,host:token.host,query:method==='GET'?imageX.buildApplyImageUploadQuery('service',4,'fixed'):imageX.buildCommitImageUploadQuery('service'),token,date:new Date('2026-11-25T00:00:00Z'),...(method==='POST'?{body:'{"SessionKey":"sample"}'}:{})};assert.deepEqual(await imageX.signImageXRequest(input),plain(await source.signImageXRequest(input)));}
  const apply={Result:{UploadAddress:{StoreInfos:[{StoreUri:'real-store',Auth:'real-auth',UploadID:'upload'}],UploadHosts:['tos.example.invalid'],SessionKey:'session'},FallbackUploadAddress:{UploadHosts:['fallback.example.invalid']}}};
  assert.deepEqual(imageX.parseApplyImageUploadResponse(apply),plain(source.parseApplyImageUploadResponse(apply)));assert.equal(imageX.buildTosUploadUrl('tos.example.invalid','real/store'),source.buildTosUploadUrl('tos.example.invalid','real/store'));
  const commit={Result:{Results:[{Uri:'real-uri',UriStatus:2000}],PluginResult:[{ImageWidth:800,ImageHeight:900}]}};assert.deepEqual(imageX.parseCommitImageUploadResponse(commit),plain(source.parseCommitImageUploadResponse(commit)));
  const result={code:0,data:{image:{uri:'real-uri',url_list:['https://cdn.example.invalid/image.jpg'],width:800,height:900}}};assert.deepEqual(imageX.parseMultimediaImageResponse(result,'real-uri'),plain(source.parseMultimediaImageResponse(result,'real-uri')));
  assert.throws(()=>imageX.assertTosUploadResponse({code:2000,data:{crc32:'bad'}},'good'),/校验/);assert.throws(()=>imageX.parseMultimediaImageResponse(result,'other'),/不一致/);
});
test('uploader uses fresh merchant token, exact signed apply/TOS/commit/get chain, retries only source 5xx fallback and keeps secrets off records',async()=>{
  const merchant=[],requests=[],bytes=Uint8Array.from([1,2,3,4]),now=Date.parse('2026-11-25T00:00:00Z');let first=true;
  const uploader=imageX.createProductImageUploader({assertScope:async()=>{},now:()=>now,nonce:()=> 'fixed',readImage:async()=>({bytes,mimeType:'image/png'}),prepareImage:async value=>({...value,width:800,height:900}),
    requestMerchant:async(operation,query)=>{merchant.push({operation,query});return {ok:true,payload:operation==='imageUploadToken'?{code:0,data:{access_key_id:'access',secret_access_key:'secret',session_token:'session',service_id:'service',region:'ap',web_upload_domain:{normal:'imagex.example.invalid'},expired_time:'2026-11-25T00:10:00Z'}}:{code:0,data:{image:{uri:'uploaded',url_list:['https://cdn.example.invalid/uploaded.jpg'],width:800,height:900}}}};},
    fetch:async(url,options)=>{requests.push({url,options});let payload;if(url.includes('Action=Apply'))payload={Result:{UploadAddress:{StoreInfos:[{StoreUri:'store-uri',Auth:'store-auth'}],UploadHosts:['tos.example.invalid'],SessionKey:'store-session'},FallbackUploadAddress:{UploadHosts:['fallback.example.invalid']}}};
      else if(url.includes('Action=Commit'))payload={Result:{Results:[{Uri:'uploaded',UriStatus:2000}]}};else if(first){first=false;return {ok:false,status:503,text:async()=>'<html>503</html>'};}else payload={code:2000,data:{crc32:imageX.crc32Hex(bytes)}};
      return {ok:true,status:200,text:async()=>JSON.stringify(payload)};}});
  const result=await uploader.upload({url:'https://own-ai.example.invalid/output.png'},scope);assert.deepEqual(result,{uri:'uploaded',url:'https://cdn.example.invalid/uploaded.jpg',width:800,height:900});
  assert.equal(merchant[0].operation,'imageUploadToken');assert.deepEqual(merchant[1],{operation:'imageGet',query:{seller_id:scope.sellerId,image_uri:'uploaded',width:'800',height:'900'}});
  assert.equal(requests[1].options.headers['X-Storage-U'],scope.sellerId);assert.equal(requests[1].options.headers.Authorization,'store-auth');assert.equal(requests[1].options.headers['Content-CRC32'],imageX.crc32Hex(bytes));assert.equal(requests[2].url,'https://fallback.example.invalid/upload/v1/store-uri');assert.ok(requests.every(({options})=>options.credentials==='omit'));
  await uploader.upload({url:'https://own-ai.example.invalid/output.png'},scope);assert.equal(merchant.filter(call=>call.operation==='imageUploadToken').length,1);assert.equal(JSON.stringify(result).includes('secret'),false);
});
test('adapter rebuilds a fresh full edit, accepts complete acknowledgement and independently verifies updated or audit images',async()=>{
  for(const pending of [false,true]){const fixture=replacementFixture(),calls=[];let changed=false;
    const adapter=createProductImageReplacementAdapter({assertScope:async()=>{},requestMerchant:async(operation,query,body)=>{calls.push({operation,query,body});let payload;
      if(operation==='productDetail'||operation==='productAuditDetail'){const product=structuredClone(fixture.product);if(changed)product.images[0]={uri:asset.uri,url_list:[asset.url]};payload={code:0,data:{product}};}
      if(operation==='productEditSchema')payload={code:0,data:fixture.schema};if(operation==='updateProductImages'){changed=true;payload={code:0,data:{product_id:id,is_in_audit:pending,sale_platform_statuses:[{code:0}]}};}return {ok:true,payload};}});
    const result=await adapter.update(id,[{kind:'main',mode:'replace',index:0,imageId:'main-zero',image:asset}],scope);assert.equal(result.code,0);assert.equal(result.data.status,pending?'pending_review':'updated');assert.equal(result.data.verification,'confirmed');
    assert.equal(calls[2].operation,'updateProductImages');assert.equal(calls[2].body.images[0].uri,'new-uri');assert.equal(calls[2].body.product_name,'原商品');assert.equal(calls.at(-1).operation,pending?'productAuditDetail':'productDetail');
  }
});
test('adapter distinguishes platform denial, pure verification, unacknowledged write and accepted but unconfirmed readback; never auto-replays',async()=>{
  for(const [write,expected]of [[{code:33,msg:'denied'},{code:-1,outcomeUnknown:false}],[{code:10000},{code:-1,outcomeUnknown:false,verificationRequired:true}],[{code:0},{code:-1,outcomeUnknown:true}],[{code:0,data:{product_id:id,is_in_audit:false,sale_platform_statuses:[{code:0}]}},{code:0}]]){
    const fixture=replacementFixture();let writes=0;const adapter=createProductImageReplacementAdapter({assertScope:async()=>{},requestMerchant:async operation=>({ok:true,payload:operation==='productDetail'?{code:0,data:{product:fixture.product}}:operation==='productEditSchema'?{code:0,data:fixture.schema}:(writes++,write)})});
    const result=await adapter.update(id,[{kind:'main',mode:'replace',index:0,imageId:'main-zero',image:asset}],scope);for(const [key,value]of Object.entries(expected))assert.equal(result[key],value);assert.equal(writes,1);if(result.code===0)assert.equal(result.data.verification,'unconfirmed');
  }
  const fixture=replacementFixture();let valid=true,writes=0;const adapter=createProductImageReplacementAdapter({assertScope:async()=>{if(!valid)throw new Error('店铺已切换');},requestMerchant:async operation=>{if(operation==='productEditSchema')valid=false;if(operation==='updateProductImages')writes++;return {ok:true,payload:operation==='productDetail'?{code:0,data:{product:fixture.product}}:{code:0,data:fixture.schema}};}});
  const result=await adapter.update(id,[{kind:'main',mode:'append',image:asset}],scope);assert.equal(result.outcomeUnknown,false);assert.equal(writes,0);
});
test('adapter preserves bare long IDs in actual text and marks a lost write response unknown without replay',async()=>{
  const fixture=replacementFixture();let writes=0;
  const adapter=createProductImageReplacementAdapter({assertScope:async()=>{},requestMerchant:async operation=>{
    if(operation==='updateProductImages'){writes++;throw new Error('network interrupted');}
    const payload=operation==='productDetail'?{code:0,data:{product:fixture.product}}:{code:0,data:fixture.schema};
    return {ok:true,text:JSON.stringify(payload).replaceAll('"'+id+'"',id)};
  }});
  assert.equal((await adapter.readSnapshot(id,scope)).product.product_id,id);const result=await adapter.update(id,[{kind:'main',mode:'replace',index:0,imageId:'main-zero',image:asset}],scope);
  assert.equal(result.outcomeUnknown,true);assert.equal(result.code,-1);assert.equal(writes,1);
});
test('planner preserves explicit bindings, leaves unbound/unknown slots alone, permits partial selection and rejects duplicate/overflow',()=>{
  const {product,schema}=replacementFixture(),bound={key:'a',groupId:'own-job',sourceId:'source',resultIndex:0,resultUrl:'data:image/png;base64,AAA',productId:id,...scope};
  const state=createProductImageReplacementState([bound,{...bound,key:'b',resultIndex:1},{...bound,key:'unbound',productId:undefined}]);state.products[id]={status:'ready',product,schema,options:model.targetOptionsForProduct(model.productReplacementSlots(product),2)};
  assert.deepEqual(buildProductImageReplacementJobs(state),[]);assignReplacementTarget(state,'a','main:replace:0');assert.equal(buildProductImageReplacementJobs(state)[0].items.length,1);
  assignReplacementTarget(state,'b','main:replace:0');assert.equal(state.assignments.a,'');assert.equal(state.assignments.b,'main:replace:0');assert.equal(buildProductImageReplacementJobs(state)[0].items[0].resultIndex,1);
  state.assignments.a='main:replace:0';assert.throws(()=>buildProductImageReplacementJobs(state),/同一个位置/);delete state.assignments.a;assignReplacementTarget(state,'b','main:append:2');state.products[id].product.images.length=9;assert.throws(()=>buildProductImageReplacementJobs(state),/超过 9/);
});
test('runner uploads at original concurrency two, keeps order and partial failures, submits product once and records unknown without pretending success',async()=>{
  const records=[],updates=[];let active=0,max=0;
  const runner=createProductImageReplacementRunner({assertScope:async()=>{},upload:async candidate=>{active++;max=Math.max(max,active);await Promise.resolve();active--;if(candidate.url==='bad')throw new Error('bad image');return asset;},update:async(...args)=>{updates.push(args);return {code:-1,outcomeUnknown:true,msg:'connection lost'};},saveRecords:async values=>records.push(...values)});
  const items=[0,1,2].map(index=>({groupId:'own-job',sourceId:'source',resultIndex:index,resultUrl:index===1?'bad':'image'+index,target:{kind:'main',mode:'append',index:2}}));
  assert.equal(runner.enqueue([{productId:id,...scope,items}]),3);assert.equal(runner.enqueue([{productId:id,...scope,items}]),0);await runner.whenIdle();assert.equal(max,2);assert.equal(updates.length,1);assert.equal(updates[0][1].length,2);
  assert.equal(records.filter(record=>record.status==='failed').length,1);assert.equal(records.filter(record=>record.status==='unknown').length,2);assert.equal(records.some(record=>record.status==='updated'),false);assert.equal(runner.getSnapshot().running,false);assert.equal(runner.getSnapshot().items.size,0);
});
test('scope change during image preparation stops submission and records a known pre-write failure',async()=>{
  let valid=true,writes=0;const records=[];const runner=createProductImageReplacementRunner({assertScope:async()=>{if(!valid)throw new Error('店铺已切换');},upload:async()=>{valid=false;return asset;},update:async()=>writes++,saveRecords:async value=>records.push(...value)});
  runner.enqueue([{productId:id,...scope,items:[{groupId:'own-job',sourceId:'source',resultIndex:0,resultUrl:'image',target:{kind:'main',mode:'replace',index:0,imageId:'main-zero'}}]}]);await runner.whenIdle();assert.equal(writes,0);assert.equal(records.at(-1).status,'failed');
});
