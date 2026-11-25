import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {IMAGE_STUDIO_MODES,imageStudioCreativeControls,defaultImageStudioCreativeOptions,studioCountryForRegion,studioLanguageForCountry,
  imageStudioInputLimits,imageStudioImageBounds,imageStudioModelSupports,imageStudioWorkflow,defaultImageStudioImages,createImageStudioDraft,
  transitionImageStudioMode,normalizeImageStudioCount,imageStudioDraftError,pickImageStudioCreativeOptions,buildImageStudioQuoteInput,
  buildImageStudioCreateInput,validateImageStudioFile,appendImageStudioImages,mergeImageStudioCompletedImages,renderImageStudioForm} from '../src/image-studio-form.js';
import {IMAGE_STUDIO_RESOURCE_ENTRIES,openImageStudioResource} from '../src/image-studio-resources.js';
const page=JSON.parse(fs.readFileSync(new URL('../src/original-ui.json',import.meta.url),'utf8')).pages.studio;
const plain=value=>JSON.parse(JSON.stringify(value));
const interop={defineInteropFlag(){},interopDefault:value=>({default:value}),export(target,key,getter){Object.defineProperty(target,key,{get:getter});}};
const owner=(file,require=name=>name.includes('esmodule-helpers')?interop:{})=>{
  const module={exports:{}};
  const factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){}},{timeout:1000});
  factory(require,module,module.exports);return module.exports;
};
const formOwner=()=>owner('project/common/imageStudioForm__chance__BCKnP.js');
const validDraft=mode=>{
  const draft=createImageStudioDraft(page,mode,{region:'TH',modelCode:'own-image-model'});
  draft.images=Array.from({length:mode==='batch-set'?2:1},(_,index)=>({url:`https://example.invalid/${index}.png`,label:`图 ${index}`,productName:`商品 ${index}`}));
  if(mode==='style-copy')draft.styleReference={url:'https://example.invalid/style.png',label:'风格'};
  return draft;
};

test('all nine mode options, defaults, image bounds and model contracts match the original local owner',sourceOnly,()=>{
  const original=formOwner();
  assert.deepEqual(IMAGE_STUDIO_MODES,plain(original.IMAGE_STUDIO_MODES));
  assert.deepEqual(page.studioFeatures,plain(original.IMAGE_STUDIO_FEATURES));
  for(const mode of IMAGE_STUDIO_MODES){
    assert.deepEqual(imageStudioCreativeControls(mode),plain(original.imageStudioCreativeControls(mode)));
    assert.deepEqual(defaultImageStudioCreativeOptions(mode),plain(original.defaultCreativeOptions(mode)));
    assert.deepEqual(imageStudioInputLimits(mode),plain(original.imageStudioInputLimits(mode)));
    const workflow=imageStudioWorkflow(page,mode,'LOCAL-TH');
    assert.equal(workflow.defaults.count,original.IMAGE_STUDIO_FEATURES[mode].defaultCount);
    for(const model of [undefined,{minImages:1,maxImages:1},{minImages:2,maxImages:4},{minImages:7,maxImages:10}]){
      assert.deepEqual(imageStudioImageBounds(mode,model),plain(original.imageStudioImageBounds(mode,model)));
      if(model)assert.equal(imageStudioModelSupports(mode,model),original.imageStudioModelSupports(mode,model));
    }
    for(const count of [undefined,1,2,3,4,5,7,9,'5',100])assert.equal(normalizeImageStudioCount(page,mode,count),original.normalizeImageStudioCount(mode,count));
  }
  for(const region of ['UK','LOCAL-TH','ZZ','CN',undefined]){
    assert.equal(studioCountryForRegion(page,region),original.studioCountryForRegion(region));
    assert.equal(studioLanguageForCountry(region),original.studioLanguageForCountry(region));
  }
});

test('draft validation preserves source order and every mode-specific branch, including batch names and code point lengths',sourceOnly,()=>{
  const original=formOwner();
  for(const mode of IMAGE_STUDIO_MODES){
    const base=validDraft(mode);
    const variants=[base,{...base,images:[]},{...base,modelCode:''},{...base,aspectRatio:''},{...base,count:100},
      {...base,country:'ZZ'},{...base,language:'ZZ'},{...base,description:'😀'.repeat(2001)},{...base,productCategory:'😀'.repeat(81)},
      {...base,description:'😀'.repeat(2000),productCategory:'😀'.repeat(80)}];
    if(mode==='style-copy')variants.push({...base,styleReference:null},{...base,styleReference:base.images[0]});
    if(mode==='batch-set')variants.push({...base,images:[base.images[0],base.images[0]]},{...base,images:base.images.map(image=>({...image,productName:' '}))});
    for(const draft of variants)for(const model of [undefined,{minImages:2,maxImages:3}])assert.equal(imageStudioDraftError(page,draft,model),original.imageStudioDraftError(draft,model),mode);
  }
});

test('create/quote conversion is exactly local source data mapping, without synthesizing planning slots',sourceOnly,()=>{
  const original=formOwner(),request={clientRequestId:'local-test',expectedCredits:0};
  for(const mode of IMAGE_STUDIO_MODES){
    const draft=validDraft(mode);
    draft.description='  商品要求  ';draft.productCategory='  耳机  ';
    draft.creativeOptions={...draft.creativeOptions,overlayText:' x '.repeat(200),unknown:'ignored'};
    draft.images[0].productName=' 名 '.repeat(81);draft.images[0].productDescription=' 描述 '.repeat(200);
    assert.deepEqual(pickImageStudioCreativeOptions(mode,draft.creativeOptions),plain(original.pickCreativeOptions(mode,draft.creativeOptions)??null)??undefined);
    assert.deepEqual(buildImageStudioQuoteInput(page,draft),plain(original.buildImageStudioQuoteInput(draft)));
    assert.deepEqual(buildImageStudioCreateInput(page,draft,request,url=>url+'?mapped'),plain(original.buildImageStudioCreateInput(draft,request,url=>url+'?mapped')));
    assert.equal('slots' in buildImageStudioCreateInput(page,draft,request),false);
  }
});

test('file validation uses the actual source JPEG/PNG/WebP and nonempty five MiB limits',sourceOnly,()=>{
  const original=owner('project/common/aiAgentForm__chance__9NBbu.js');
  for(const type of ['image/jpeg','image/jpg','image/png','image/webp','image/gif','application/pdf'])for(const size of [0,1,5*1048576,5*1048576+1]){
    const file={name:'图片',type,size};
    assert.equal(validateImageStudioFile(file),original.validateAgentFile({role:'image'},file));
  }
});

test('mode transitions and product defaults retain the source local form state rather than making a new generation plan',sourceOnly,()=>{
  const original=formOwner();
  const detail={region:'TH',productName:'原商品',images:[{url:'sale',source:'sale',label:'SKU'},
    {url:'main',source:'main',label:'主图'},{url:'main',source:'main',label:'重复'},{url:'detail',source:'description',label:'详情'}]};
  assert.deepEqual(defaultImageStudioImages(detail,3),plain(original.defaultStudioImages(detail,3)));
  const first=createImageStudioDraft(page,'product-set',{detail});
  assert.equal(first.description,'原商品');assert.equal(first.country,'TH');assert.equal(first.language,'th');
  assert.equal(first.count,5);assert.deepEqual(first.images.map(image=>image.url),['main','sale']);
  const second=transitionImageStudioMode(page,{...first,count:3,description:'保留要求',styleReference:{url:'style'}},'a-plus');
  assert.equal(second.count,3);assert.equal(second.description,'保留要求');assert.equal(second.styleReference,null);
  assert.deepEqual(second.creativeOptions,{detailStyle:'clean'});
  const third=transitionImageStudioMode(page,second,'multi-angle');assert.equal(third.count,3);assert.deepEqual(third.creativeOptions,{angleStyle:'product'});
  const batch=transitionImageStudioMode(page,{...third,count:9},'batch-set');assert.equal(batch.count,3);
  const added=appendImageStudioImages(batch,[{url:'main'},{url:'new',productName:'新商品'}]);
  assert.equal(added.images.length,3);assert.equal(batch.images.length,2);
  assert.throws(()=>appendImageStudioImages(batch,[{url:'3'},{url:'4'},{url:'5'}]),/最多添加 4/);
});

test('new mode renderers preserve original fields/visibility and mark generation pending without a fake submit flow',()=>{
  const aplus=renderImageStudioForm(page,validDraft('a-plus'),{pendingMessage:'套图规划协议待接入'});
  assert.match(aplus,/name="creative:detailStyle"/);assert.match(aplus,/name="country"/);assert.doesNotMatch(aplus,/name="language"/);
  assert.match(aplus,/type="submit" class="primary" disabled/);
  const angle=renderImageStudioForm(page,validDraft('multi-angle'));
  assert.match(angle,/name="creative:angleStyle" value="on-model"/);assert.doesNotMatch(angle,/name="country"/);
  const batch=renderImageStudioForm(page,validDraft('batch-set'));
  assert.match(batch,/name="productName:0"/);assert.match(batch,/name="productName:1"/);
  assert.doesNotMatch(batch,/name="productDescription/);assert.doesNotMatch(batch,/name="prompt"/);
});

test('accepted upload completions retain a canonical draft across mode changes even when the destination has a smaller image maximum',()=>{
  const draft=createImageStudioDraft(page,'product-set',{modelCode:'own-model'}),canonical=draft;
  // Two images were accepted by product-set before their local reads completed.
  Object.assign(draft,transitionImageStudioMode(page,draft,'retouch'));
  Object.assign(draft,mergeImageStudioCompletedImages(draft,[{url:'one',label:'上传图片 1',productName:'水杯'},{url:'two',label:'上传图片 2'}]));
  assert.equal(draft,canonical);assert.equal(draft.mode,'retouch');assert.equal(draft.images.length,2);
  assert.equal(imageStudioDraftError(page,draft),'请添加 1 张需要精修的商品原图');
  Object.assign(draft,transitionImageStudioMode(page,draft,'batch-set'));
  assert.equal(draft.images[0].productName,'水杯');
  assert.equal(mergeImageStudioCompletedImages(draft,[{url:'one',label:'重复'}]).images.length,2);
});

test('the actual original upload onComplete appends accepted references after a mode switch instead of applying the new mode cap',sourceOnly,()=>{
  const original=formOwner(),agent=owner('project/common/aiAgentForm__chance__9NBbu.js');
  const states=[];let cursor=0,queue;
  const react={useState:initial=>{const index=cursor++;if(!(index in states))states[index]=typeof initial==='function'?initial():initial;return [states[index],value=>states[index]=typeof value==='function'?value(states[index]):value];},
    useRef:value=>({current:value}),useMemo:callback=>callback(),useCallback:callback=>callback,useEffect(){}};
  const jsx=(type,props)=>({type,props});
  const panel=owner('modules/e4fc77fa5731616bc788.js',name=>{
    if(name.includes('esmodule-helpers'))return interop;
    if(name==='react')return react;
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(name==='~common/imageStudioForm')return original;
    if(name==='~common/aiAgentForm')return agent;
    if(name==='~hooks/useAgentUploadQueue')return options=>{queue=options;return {items:[],pending:false,hasFailed:false,reset(){}};};
    return {};
  });
  const props={active:false,memoryScope:'',submissionAccountScope:'',placements:{},replacementByResult:new Map(),onLoadPlacements(){}};
  cursor=0;panel.ImageStudioPanel({...props,mode:'product-set'});
  const accepted=queue.onComplete;
  cursor=0;panel.ImageStudioPanel({...props,mode:'retouch'});
  accepted({key:'studio-images'},{url:'one'});accepted({key:'studio-images'},{url:'two'});
  assert.deepEqual(plain(states[11]),[{url:'one',label:'上传图片 1'},{url:'two',label:'上传图片 2'}]);
});

test('resource cards preserve the six original website routes and local mode callback behavior',sourceOnly,()=>{
  const selected=[],jsx=(type,props)=>({type,props});
  const original=owner('modules/2f69c77d3a3a76bb527a.js',name=>{
    if(name.includes('esmodule-helpers'))return interop;
    if(name==='react')return {memo:value=>value};
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(name==='~common/brand')return {brandText:value=>value,siteUrl:path=>'https://example.invalid'+path};
    return {};
  });
  const nodes=[],visit=node=>{if(Array.isArray(node)){node.forEach(visit);return;}if(!node||typeof node!=='object')return;nodes.push(node);visit(node.props?.children);};
  visit(original.default({onOpenImageStudio:mode=>selected.push(mode)}));
  for(const button of nodes.filter(node=>node.props?.className==='ai-image-plugin'))button.props.onClick();
  assert.deepEqual(selected,IMAGE_STUDIO_RESOURCE_ENTRIES.map(item=>item.mode));
  const local=[];
  for(const entry of IMAGE_STUDIO_RESOURCE_ENTRIES){
    assert.ok(nodes.some(node=>node.type==='a'&&node.props.href==='https://example.invalid'+entry.path));
    assert.equal(openImageStudioResource(entry.path,mode=>local.push(mode)),true);
  }
  assert.deepEqual(local,selected);
  assert.equal(openImageStudioResource('/unknown',()=>assert.fail()),false);
});
