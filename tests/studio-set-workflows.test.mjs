import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {createImageStudioDraft} from '../src/image-studio-form.js';
import {SOURCE_STUDIO_SET_MODES,sourceStudioAspectSize,buildSourceStudioSetRequests} from '../src/studio-set-workflows.js';
const page=JSON.parse(await readFile(new URL('../src/original-ui.json',import.meta.url),'utf8')).pages.studio;
const plain=value=>JSON.parse(JSON.stringify(value));
function source(){
  const output={},helpers={defineInteropFlag(){},export:(target,key,get)=>Object.defineProperty(target,key,{get})};
  const factory=vm.runInNewContext(readSourceReference('project/common/imageStudioForm__chance__BCKnP.js'),{a3_0x147ff1(){}},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?helpers:{},{},output);return output;
}
function draft(mode){
  const value=createImageStudioDraft(page,mode,{modelCode:'my-image-model',region:'TH'});
  value.images=Array.from({length:mode==='batch-set'?2:3},(_,index)=>({url:`https://example.invalid/reference-${index}.png`,label:'真实参考 '+index,productName:'真实商品 '+index,productDescription:'该款真实描述 '+index}));
  value.description='用户提供的真实商品与场景要求';value.productCategory='真实商品类目';return value;
}

test('four set request modes retain recovered local counts, field conversion and validation order',sourceOnly,()=>{
  const original=source();
  assert.deepEqual(SOURCE_STUDIO_SET_MODES,['product-set','a-plus','multi-angle','batch-set']);
  for(const mode of SOURCE_STUDIO_SET_MODES){
    assert.deepEqual(page.studioFeatures[mode],plain(original.IMAGE_STUDIO_FEATURES[mode]));
    const base=draft(mode),expected=plain(original.buildImageStudioCreateInput(base,{}));
    const requests=buildSourceStudioSetRequests(page,base);
    assert.equal(requests.reduce((sum,request)=>sum+request.input.count,0),expected.count*(mode==='batch-set'?expected.batchProducts.length:1));
    assert.deepEqual(requests.flatMap(request=>request.input.images),mode==='batch-set'?expected.imageUrls:expected.imageUrls);
    for(const variant of [{...base,images:[]},{...base,modelCode:''},{...base,aspectRatio:''},{...base,count:1},{...base,description:'😀'.repeat(2001)},{...base,productCategory:'😀'.repeat(81)}]){
      const error=original.imageStudioDraftError(variant);assert.ok(error);assert.throws(()=>buildSourceStudioSetRequests(page,variant),exception=>exception.message===error);
    }
    if(mode==='batch-set')for(const variant of [{...base,images:[base.images[0],base.images[0]]},{...base,images:base.images.map(image=>({...image,productName:' '}))}])
      assert.throws(()=>buildSourceStudioSetRequests(page,variant),exception=>exception.message===original.imageStudioDraftError(variant));
  }
});

test('product sets map only actual references, market/language/category and source intent to the own provider',()=>{
  const input=draft('product-set');input.count=7;input.country='TH';input.language='th';input.aspectRatio='3:4';input.creativeOptions={invented:'must-not-leak'};
  const before=plain(input),requests=buildSourceStudioSetRequests(page,input);
  assert.equal(requests.length,1);assert.equal(requests[0].input.count,7);assert.equal(requests[0].input.size,'768x1024');
  for(const value of ['AI商品套图','同一商品的正面、侧面或细节图','泰国','泰语','真实商品类目','用户提供的真实商品与场景要求','独立图片'])assert.ok(requests[0].input.prompt.includes(value),value);
  assert.equal('product' in requests[0],false);assert.deepEqual(input,before);
  assert.doesNotMatch(requests[0].input.prompt,/must-not-leak/);
  for(const key of ['slots','groupId','quote','expectedCredits','creditsCost','modelCapabilities','price'])assert.equal(key in requests[0],false,key);
});

test('A+ retains detailStyle and the original mostly-text-free guidance without adding a hidden language control',sourceOnly,()=>{
  const original=source();
  for(const detailStyle of ['clean','editorial','technical']){
    const input=draft('a-plus');input.country='DE';input.language='invalid-hidden-language';input.creativeOptions={detailStyle};
    const [{input:request}]=buildSourceStudioSetRequests(page,input);
    const field=plain(original.imageStudioCreativeControls('a-plus'))[0],option=field.options.find(item=>item.value===detailStyle);
    assert.match(request.prompt,/德国/);assert.ok(request.prompt.includes(option.label));assert.ok(request.prompt.includes(field.hint));
    assert.match(request.prompt,/分模块呈现商品卖点/);assert.doesNotMatch(request.prompt,/图片语言：/);
  }
});

test('multi-angle carries only source product/on-model choices and preserves nine outputs under count-one protocols',()=>{
  for(const angleStyle of ['product','on-model']){
    const input=draft('multi-angle');input.count=9;input.creativeOptions={angleStyle};input.country='invalid-hidden-country';input.language='invalid-hidden-language';input.aspectRatio='16:9';
    const requests=buildSourceStudioSetRequests(page,input,{supportsCount:false});
    assert.equal(requests.length,9);assert.ok(requests.every(request=>request.input.count===1&&request.input.size==='1024x576'));
    assert.ok(requests.every(request=>request.input.prompt.includes(angleStyle==='product'?'纯商品':'人物穿戴')));
    assert.ok(requests.every(request=>!request.input.prompt.includes('国家 / 市场：')&&!request.input.prompt.includes('图片语言：')));
    for(let index=0;index<9;index++){assert.match(requests[index].label,new RegExp(`${index+1}/9`));assert.ok(requests[index].input.prompt.includes(`第 ${index+1} / 9 张`));assert.deepEqual(requests[index].input.images,input.images.map(image=>image.url));}
    assert.equal(input.count,9,'provider limits must not rewrite the original form count');
  }
});

test('batch sets produce productCount times source count with isolated refs, names, descriptions and real bindings',sourceOnly,()=>{
  const original=source(),input=draft('batch-set');input.count=5;
  input.images=[{url:'https://example.invalid/A.png',productName:' 商品 Alpha ',productDescription:' Alpha的真实材质 ',productId:'9007199254740993123',sellerId:'9007199254740993124',region:'TH',source:'main'},
    {url:'https://example.invalid/B.png',productName:'商品 Beta',productDescription:'Beta的真实细节'}];
  const normalized=plain(original.buildImageStudioCreateInput(input,{}));
  for(const supportsCount of [true,false]){
    const requests=buildSourceStudioSetRequests(page,input,{supportsCount});assert.equal(requests.length,supportsCount?2:10);
    assert.equal(requests.reduce((sum,request)=>sum+request.input.count,0),10);
    for(const request of requests){
      const index=request.product.index,other=index===0?1:0,info=normalized.batchProducts[index];
      assert.equal(request.product.name,info.name);assert.equal(request.product.description,info.description);
      assert.deepEqual(request.input.images,[input.images[index].url]);assert.ok(request.input.prompt.includes(info.name));assert.ok(request.input.prompt.includes(info.description));
      assert.ok(!request.input.prompt.includes(normalized.batchProducts[other].name));assert.ok(!request.input.prompt.includes(normalized.batchProducts[other].description));
      assert.match(request.input.prompt,/所有商品的统一要求：用户提供的真实商品与场景要求/);
      assert.equal('price' in request.product,false);
      if(index===0)assert.equal(request.product.productId,'9007199254740993123');else assert.equal('productId' in request.product,false,'unknown binding is not inferred from the other item');
    }
  }
});

test('batch metadata follows original name/description truncation and never adds an unexposed per-product form field',sourceOnly,()=>{
  const original=source(),input=draft('batch-set');input.images[0].productName=' 名 '.repeat(80);input.images[0].productDescription=' 描述 '.repeat(200);
  const expected=plain(original.buildImageStudioCreateInput(input,{})).batchProducts[0],request=buildSourceStudioSetRequests(page,input)[0];
  assert.equal(request.product.name,expected.name);assert.equal(request.product.description,expected.description);assert.ok(request.product.name.length<=80);assert.ok(request.product.description.length<=500);
});

test('size maps the source ratio to real pixels, preserves explicit size and ignores obsolete ownSize',()=>{
  for(const [ratio,size] of [['1:1','1024x1024'],['3:4','768x1024'],['4:3','1024x768'],['9:16','576x1024'],['16:9','1024x576'],['4:5','819x1024'],['auto','auto']])assert.equal(sourceStudioAspectSize(ratio),size);
  assert.equal(sourceStudioAspectSize('1000000000000000000000000000000:1000000000000000000000000000000'),'1024x1024');
  for(const invalid of ['0:1','1:0','1.5:2','invalid',''])assert.throws(()=>sourceStudioAspectSize(invalid));
  const input=draft('product-set');input.aspectRatio='9:16';input.ownSize='1024x1024';
  assert.equal(buildSourceStudioSetRequests(page,input)[0].input.size,'576x1024');
  input.size='custom-provider-size';assert.equal(buildSourceStudioSetRequests(page,input)[0].input.size,'custom-provider-size');
  assert.match(buildSourceStudioSetRequests(page,input)[0].input.prompt,/图片比例：9:16/);
});

test('all original set counts survive count-one splitting without guessing model capabilities or total caps',()=>{
  for(const mode of SOURCE_STUDIO_SET_MODES)for(const count of page.studioFeatures[mode].counts){
    const input=draft(mode);input.count=count;
    if(mode==='batch-set')input.images=Array.from({length:4},(_,index)=>({url:`https://example.invalid/product-${index}.png`,productName:'商品 '+index}));
    const requests=buildSourceStudioSetRequests(page,input,{supportsCount:false});
    assert.equal(requests.length,count*(mode==='batch-set'?4:1));assert.ok(requests.every(request=>request.input.count===1));
  }
  const input=draft('product-set');input.images=Array.from({length:6},(_,index)=>({url:`https://example.invalid/ref-${index}.png`}));
  assert.equal(buildSourceStudioSetRequests(page,input)[0].input.images.length,6);
});
