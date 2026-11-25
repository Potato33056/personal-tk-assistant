import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {studioWorkflow,studioMarketLanguage,buildStudioRequests} from '../src/studio-workflows.js';

const {pages:{studio}}=JSON.parse(await readFile(new URL('../src/original-ui.json',import.meta.url),'utf8'));
const image=new Blob(['image fixture'],{type:'image/png'});
const base={model:'own-image-model',size:'1024x1024',images:[image]};

test('image workflows preserve original reference caps, defaults and market language mapping',()=>{
  const style=studioWorkflow(studio,'style-copy');
  assert.deepEqual([style.minImages,style.maxImages,style.requiresStyleReference],[1,5,true]);
  assert.equal(style.defaults.options.copyFocus,'layout');
  const retouch=studioWorkflow(studio,'retouch');
  assert.deepEqual([retouch.minImages,retouch.maxImages],[1,1]);
  assert.deepEqual(retouch.defaults.options,{retouchPreset:'natural',retouchStrength:'light'});
  assert.deepEqual(studioWorkflow(studio,'social-post','LOCAL-TH').defaults,{
    count:1,country:'TH',language:'th',aspectRatio:'1:1',options:{socialPlatform:'generic'}
  });
  assert.equal(studioWorkflow(studio,'ad-creative','UK').defaults.country,'GB');
  assert.equal(studioMarketLanguage(studio,'MX'),'es');
  assert.equal(studioMarketLanguage(studio,'unknown'),'en');
  for(const type of ['free','product-set','a-plus','multi-angle','batch-set','video'])assert.equal(studioWorkflow(studio,type),null);
});

test('style copy sends product references first and one separate reference, with one billed request',()=>{
  const style='https://example.org/style.png';
  const draft={...base,mode:'style-copy',count:3,styleReference:style,options:{copyFocus:'lighting'},description:'使用柔光'};
  const [request,...rest]=buildStudioRequests(studio,draft);
  assert.equal(rest.length,0);
  assert.equal(request.label,'商品风格图');
  assert.deepEqual(request.input.images,[image,style]);
  assert.equal(request.input.count,3);
  assert.equal(request.input.size,'1024x1024');
  assert.match(request.input.prompt,/最后一张仅作风格参考/);
  assert.match(request.input.prompt,/光影质感/);
  assert.match(request.input.prompt,/使用柔光/);
  assert.throws(()=>buildStudioRequests(studio,{...draft,styleReference:undefined}),/另.*风格参考图/);
  assert.throws(()=>buildStudioRequests(studio,{...draft,images:[image,style]}),/参考图相同/);
});

test('retouch and six-grid apply their own instructions without inventing image count or platform values',()=>{
  const [{input:retouch}]=buildStudioRequests(studio,{...base,mode:'retouch',count:2,options:{retouchPreset:'white-background',retouchStrength:'standard'}});
  assert.equal(retouch.count,2);
  assert.match(retouch.prompt,/纯白背景.*清理与抠图/);
  assert.match(retouch.prompt,/标准.*整体优化/);
  assert.doesNotMatch(retouch.prompt,/国家|投放平台/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'retouch',images:[image,image]}),/1 张需要精修/);
  const [{input:grid}]=buildStudioRequests(studio,{...base,mode:'six-grid'});
  assert.equal(grid.count,1);
  assert.match(grid.prompt,/在一张图片.*六宫格/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'six-grid',count:7}),/生成数量/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'six-grid',count:2},{supportsCount:false}),/每次只支持生成 1 张/);
});

test('ad and social image modes carry selected market, language and only the requested overlay into the prompt',()=>{
  const [{input:ad}]=buildStudioRequests(studio,{...base,mode:'ad-creative',country:'TH',language:'th',productCategory:'玻璃杯',
    options:{adPlatform:'tiktok',overlayText:'ชาร้อน'}});
  for(const value of ['泰国','泰语','玻璃杯','TikTok','ชาร้อน'])assert.ok(ad.prompt.includes(value));
  const [{input:social}]=buildStudioRequests(studio,{...base,mode:'social-post',options:{socialPlatform:'instagram'}});
  assert.match(social.prompt,/Instagram/);
  assert.match(social.prompt,/画面不新增文字/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'ad-creative',country:'001'}),/选择有效的国家/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'ad-creative',language:'unknown'}),/选择有效的图片语言/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'ad-creative',images:['http://example.org/image.png']}),/HTTPS/);
  assert.throws(()=>buildStudioRequests(studio,{...base,mode:'ad-creative',options:{overlayText:'x'.repeat(301)}}),/最多 300 字/);
});

test('description limit counts original Unicode characters rather than UTF-16 units',()=>{
  const draft={...base,mode:'retouch',description:'😀'.repeat(2000)};
  assert.ok(buildStudioRequests(studio,draft)[0].input.prompt.includes(draft.description));
  assert.throws(()=>buildStudioRequests(studio,{...draft,description:draft.description+'😀'}),/最多 2000 字/);
});
