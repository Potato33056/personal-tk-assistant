// Local contracts recovered from imageStudioForm BCKnP and ImageStudioPanel e4fc.
// This module never quotes, plans, generates, replaces merchant images, or calls an author service.
export const IMAGE_STUDIO_MODES=['product-set','a-plus','style-copy','six-grid','retouch','multi-angle','ad-creative','social-post','batch-set'];
export const IMAGE_STUDIO_IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
export const IMAGE_STUDIO_IMAGE_MAX_BYTES=5*1048576;
const languages={US:'en',GB:'en',CA:'en',AU:'en',SG:'en',DE:'de',FR:'fr',ES:'es',MX:'es',IT:'it',JP:'ja',KR:'ko',TH:'th',VN:'vi',ID:'id',MY:'ms',PH:'fil',BR:'pt',CN:'zh-CN'};
const choices=(key,label,type,options,hint)=>({key,label,type,...(hint?{hint}:{}),options:options.map(([value,label])=>({value,label}))});
const overlay={key:'overlayText',label:'上图文案（选填）',type:'textarea',maxLength:300,placeholder:'留空不新增文字；填写希望出现在图片上的原文',hint:'仅填写要出现在画面上的文字；生成后请检查文字准确性。'};
const controls={
  'a-plus':[choices('detailStyle','详情视觉风格','select',[
    ['clean','简洁展示 · 清晰聚焦商品'],['editorial','生活编辑 · 场景与氛围'],['technical','技术细节 · 材质与结构']
  ],'每张独立输出，图片尽量无字；标题和正文请在平台模板中另行排版。')],
  'style-copy':[choices('copyFocus','重点借鉴','select',[
    ['layout','构图布局 · 位置与留白'],['lighting','光影质感 · 光向与阴影'],['mood','整体氛围 · 配色与场景']
  ])],
  retouch:[choices('retouchPreset','精修方式','select',[
    ['natural','自然精修 · 保留原背景'],['white-background','纯白背景 · 清理与抠图'],['studio','影棚质感 · 调整光影背景']
  ]),choices('retouchStrength','精修强度','radio',[
    ['light','轻度 · 保留质感'],['standard','标准 · 整体优化']
  ],'不改变商品结构、颜色、标识或实际功能；需要保留的细节可在要求里说明。')],
  'multi-angle':[choices('angleStyle','展示方式','radio',[
    ['product','纯商品'],['on-model','人物穿戴']
  ],'纯商品围绕参考图可见结构展示整体与细节；人物穿戴适合服装、鞋包与饰品。')],
  'ad-creative':[choices('adPlatform','投放平台','select',[
    ['generic','通用广告'],['tiktok','TikTok'],['meta','Meta · Facebook / Instagram'],['google','Google']
  ]),overlay],
  'social-post':[choices('socialPlatform','发布平台','select',[
    ['generic','通用社交内容'],['instagram','Instagram'],['tiktok','TikTok'],['pinterest','Pinterest'],['xiaohongshu','小红书']
  ]),overlay]
};
const creativeDefaults={'a-plus':{detailStyle:'clean'},'style-copy':{copyFocus:'layout'},retouch:{retouchPreset:'natural',retouchStrength:'light'},'multi-angle':{angleStyle:'product'},'ad-creative':{adPlatform:'generic'},'social-post':{socialPlatform:'generic'}};
export const imageStudioCreativeControls=mode=>structuredClone(controls[mode]??[]);
export const defaultImageStudioCreativeOptions=mode=>({...creativeDefaults[mode]});
export function studioCountryForRegion(page,region){
  const country=String(region||'').toUpperCase().replace(/^LOCAL-/,'').replace(/^UK$/,'GB');
  return page.studioCountries.some(item=>item.value===country)?country:'US';
}
export const studioLanguageForCountry=country=>languages[String(country||'').toUpperCase()]||'en';
export function imageStudioInputLimits(mode){
  return mode==='batch-set'?{minImages:2,maxImages:4}:mode==='retouch'?{minImages:1,maxImages:1}:{minImages:1,maxImages:mode==='style-copy'?5:6};
}
export function imageStudioImageBounds(mode,model){
  const limits=imageStudioInputLimits(mode);
  if(mode==='batch-set'||!model)return {min:limits.minImages,max:limits.maxImages};
  const style=mode==='style-copy'?1:0;
  return {min:Math.max(limits.minImages,(model.minImages??1)-style),max:Math.min(limits.maxImages,Math.max(1,model.maxImages-style))};
}
export const imageStudioModelSupports=(mode,model)=>model.maxImages>=(mode==='style-copy'?2:1)&&(model.minImages??1)<=(mode==='batch-set'||mode==='retouch'?1:6);
export const resolveImageStudioMode=(page,input)=>input?.mode&&Object.hasOwn(page.studioFeatures,input.mode)?input.mode:'product-set';
export function normalizeImageStudioCount(page,mode,count){
  const feature=page.studioFeatures[mode];
  return feature.counts.includes(Number(count))?Number(count):feature.defaultCount;
}
export function imageStudioWorkflow(page,mode,region){
  if(!IMAGE_STUDIO_MODES.includes(mode)||!page.studioFeatures[mode])return null;
  const country=studioCountryForRegion(page,region);
  return {...page.studioFeatures[mode],id:mode,...imageStudioInputLimits(mode),requiresStyleReference:mode==='style-copy',
    fields:imageStudioCreativeControls(mode),defaults:{count:page.studioFeatures[mode].defaultCount,country,language:studioLanguageForCountry(country),aspectRatio:page.studioDefaults?.aspectRatio??'1:1',options:defaultImageStudioCreativeOptions(mode)}};
}
export function defaultImageStudioImages(detail,maximum){
  if(!detail||maximum<1)return [];
  const urls=new Set(),images=[];
  for(const image of [...detail.images.filter(item=>item.source==='main'),...detail.images.filter(item=>item.source==='sale')]){
    if(!image.url||urls.has(image.url))continue;
    urls.add(image.url);images.push({url:image.url,label:image.label});
    if(images.length>=maximum)break;
  }
  return images;
}
export function createImageStudioDraft(page,mode,{region,modelCode='',aspectRatio,detail}={}){
  mode=resolveImageStudioMode(page,{mode});
  const workflow=imageStudioWorkflow(page,mode,detail?.region??region),country=workflow.defaults.country;
  return {mode,modelCode,aspectRatio:aspectRatio??workflow.defaults.aspectRatio,count:workflow.defaults.count,country,
    language:studioLanguageForCountry(country),description:detail?.productName??'',productCategory:'',creativeOptions:defaultImageStudioCreativeOptions(mode),
    images:defaultImageStudioImages(detail,Math.min(3,workflow.maxImages)),styleReference:null};
}
export function transitionImageStudioMode(page,draft,mode){
  mode=resolveImageStudioMode(page,{mode});
  if(mode===draft.mode)return draft;
  return {...draft,mode,count:normalizeImageStudioCount(page,mode,draft.count),creativeOptions:defaultImageStudioCreativeOptions(mode),styleReference:mode==='style-copy'?draft.styleReference:null};
}
export function pickImageStudioCreativeOptions(mode,options){
  const fields=imageStudioCreativeControls(mode);
  if(!fields.length||!options)return undefined;
  const picked={};
  for(const field of fields){
    const value=options[field.key];
    if(value==null)continue;
    if(field.type==='textarea'){
      const text=String(value).trim();if(text)picked[field.key]=text.slice(0,field.maxLength??300);
    }else if(field.options.some(item=>item.value===value))picked[field.key]=value;
  }
  return Object.keys(picked).length?picked:undefined;
}
export function imageStudioDraftError(page,draft,model){
  const {mode,images}=draft,limits=imageStudioInputLimits(mode),feature=page.studioFeatures[mode];
  if(images.length<limits.minImages||images.length>limits.maxImages)return mode==='batch-set'?'请添加 2～4 款商品，每张图片对应一款商品':mode==='retouch'?'请添加 1 张需要精修的商品原图':`请添加同一商品的 1～${limits.maxImages} 张图片`;
  if(mode==='style-copy'&&!draft.styleReference)return '请另外添加 1 张风格参考图';
  if(mode==='style-copy'&&images.some(image=>image.url===draft.styleReference.url))return '风格参考图不能与商品参考图相同';
  if(mode==='batch-set'&&new Set(images.map(image=>image.url)).size!==images.length)return '每款商品需要独立的参考图';
  if(mode==='batch-set'&&images.some(image=>!String(image.productName||'').trim()))return '请填写每款商品的名称，便于区分结果';
  if(!draft.modelCode)return '请选择图片模型';
  const bounds=imageStudioImageBounds(mode,model);
  if(model&&mode!=='batch-set'&&images.length<bounds.min)return `当前模型至少需要 ${bounds.min} 张商品参考图`;
  if(model&&mode!=='batch-set'&&images.length>bounds.max)return `当前模型最多支持 ${bounds.max} 张商品参考图，请移除多余图片或切换模型`;
  if(!draft.aspectRatio)return '请选择图片比例';
  if(!feature.counts.includes(draft.count))return `${feature.title}生成数量请选择 ${feature.counts.join('、')} 张`;
  if(feature.showMarket&&!page.studioCountries.some(item=>item.value===draft.country))return '请选择有效的国家 / 市场';
  if(feature.showLanguage&&!page.studioLanguages.some(item=>item.value===draft.language))return '请选择有效的图片语言';
  if([...draft.description].length>2000)return `${feature.descriptionTitle}最多 2000 字`;
  if([...draft.productCategory].length>80)return '商品类目最多 80 字';
  return '';
}
export function buildImageStudioQuoteInput(page,draft){
  return {mode:draft.mode,modelCode:draft.modelCode,aspectRatio:draft.aspectRatio,count:normalizeImageStudioCount(page,draft.mode,draft.count),...(draft.mode==='batch-set'?{productCount:draft.images.length}:{})};
}
export function buildImageStudioCreateInput(page,draft,request={},mapUrl=value=>value){
  const {mode}=draft,feature=page.studioFeatures[mode],creativeOptions=pickImageStudioCreativeOptions(mode,draft.creativeOptions);
  const country=feature.showMarket?draft.country:'US',language=feature.showLanguage?draft.language:studioLanguageForCountry(country);
  const category=draft.productCategory.trim().slice(0,80);
  return {mode,modelCode:draft.modelCode,imageUrls:draft.images.map(image=>mapUrl(image.url)),
    ...(mode==='style-copy'&&draft.styleReference?{styleReferenceUrl:mapUrl(draft.styleReference.url)}:{}),
    ...(creativeOptions?{creativeOptions}:{}),...(mode==='batch-set'?{batchProducts:draft.images.map((image,index)=>({name:String(image.productName||'').trim().slice(0,80)||`商品 ${index+1}`,description:String(image.productDescription||'').trim().slice(0,500)}))}:{}),
    country:page.studioCountries.some(item=>item.value===country)?country:'US',language:page.studioLanguages.some(item=>item.value===language)?language:'en',
    aspectRatio:draft.aspectRatio,description:draft.description.trim().slice(0,2000),count:normalizeImageStudioCount(page,mode,draft.count),
    ...(category?{productCategory:category}:{}),clientRequestId:request.clientRequestId,expectedCredits:request.expectedCredits};
}
export function validateImageStudioFile(file){
  const mime=String(file.type).toLowerCase().replace(/^image\/jpg$/,'image/jpeg');
  if(!IMAGE_STUDIO_IMAGE_TYPES.includes(mime))return `${file.name}格式不支持，支持 ${IMAGE_STUDIO_IMAGE_TYPES.join(' / ')}`;
  if(!file.size||file.size>IMAGE_STUDIO_IMAGE_MAX_BYTES)return `${file.name}大小须在 0 到 5 MiB 之间`;
  return null;
}
export function mergeImageStudioCompletedImages(draft,images){
  const next=[...draft.images],urls=new Set(next.map(image=>image.url));
  for(const image of images){if(!image.url||urls.has(image.url))continue;urls.add(image.url);next.push({...image,label:image.label||`上传图片 ${next.length+1}`});}
  return {...draft,images:next};
}
export function appendImageStudioImages(draft,images,model){
  const next=mergeImageStudioCompletedImages(draft,images);
  if(next.images.length>imageStudioImageBounds(draft.mode,model).max)throw new Error(`此项最多添加 ${imageStudioImageBounds(draft.mode,model).max} 张参考图。`);
  return next;
}

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
const modelCode=model=>typeof model==='string'?model:model.code??model.id;
export function renderImageStudioForm(page,draft,{disabled=false,models=[],model,canSubmit=false,canPickImages=false,pendingMessage='',pendingImages=0,hasPendingUploads=false}={}){
  const workflow=imageStudioWorkflow(page,draft.mode),bounds=imageStudioImageBounds(draft.mode,model),off=disabled?'disabled':'';
  const imageCount=draft.images.length+pendingImages;
  const radio=(name,label,items,value)=>`<fieldset class="field"><legend>${esc(label)}</legend><div class="actions">${items.map(item=>`<label class="check"><input type="radio" name="${esc(name)}" value="${esc(item.value)}" ${String(item.value)===String(value)?'checked':''} ${off}>${esc(item.label)}</label>`).join('')}</div></fieldset>`;
  const select=(name,label,items,value)=>`<label class="field">${esc(label)}<select name="${esc(name)}" ${off}>${items.map(item=>option(item.value,item.label,value)).join('')}</select></label>`;
  const creative=workflow.fields.filter(field=>field.type!=='textarea').map(field=>{
    const value=draft.creativeOptions[field.key]??field.options?.[0]?.value??'';
    return (field.type==='radio'?radio(`creative:${field.key}`,field.label,field.options,value):select(`creative:${field.key}`,field.label,field.options,value))+(field.hint?`<small class="muted">${esc(field.hint)}</small>`:'');
  }).join('');
  const overlayFields=workflow.fields.filter(field=>field.type==='textarea').map(field=>`<label class="field">${esc(field.label)}<textarea name="creative:${esc(field.key)}" maxlength="${field.maxLength}" placeholder="${esc(field.placeholder)}" ${off}>${esc(draft.creativeOptions[field.key]??'')}</textarea><small class="muted">${esc(field.hint??'')}</small></label>`).join('');
  return `<form data-image-studio-form class="studio-fields surface studio-compose" novalidate>
    <header class="studio-compose-head"><h2>${esc(workflow.title)}</h2></header><div class="studio-compose-body"><p class="muted studio-workflow-description">${esc(workflow.description)}</p>
    <div class="group-head"><h3>${esc(workflow.uploadTitle)}</h3><small>${imageCount} / ${bounds.max}${draft.mode==='batch-set'?' 款':' 张'}</small></div>
    <div class="studio-references">${draft.images.map((image,index)=>`<div class="image-studio-material"><button type="button" data-studio-preview="${index}" aria-label="预览 ${esc(image.label)}"><img class="studio-reference" src="${esc(image.url)}" alt="${esc(image.label)}"></button><button type="button" data-studio-remove="${index}" aria-label="移除 ${esc(image.label)}" ${off}>移除</button>
      ${draft.mode==='batch-set'?`<label class="field">商品 ${index+1} 名称<input name="productName:${index}" aria-label="商品 ${index+1} 名称" placeholder="商品 ${index+1} 名称" maxlength="80" value="${esc(image.productName||'')}" ${off}></label>`:''}</div>`).join('')}</div>
    <div class="actions">${imageCount<bounds.max?`<label class="field">上传图片<input type="file" name="sourceImages" aria-label="上传商品图片" multiple accept="${IMAGE_STUDIO_IMAGE_TYPES.join(',')}" ${off}></label>`:''}
      <button type="button" data-studio-pick="images" ${disabled||!canPickImages||imageCount>=bounds.max?'disabled':''}>选择商品图片</button></div>
    <p class="muted">${esc(workflow.uploadHint)}${draft.mode!=='batch-set'&&bounds.min>1?`；当前模型至少 ${bounds.min} 张`:''}</p>
    ${draft.mode==='style-copy'?`<h3>② 风格参考图</h3><div class="studio-references">${draft.styleReference?`<div><button type="button" data-studio-preview="style" aria-label="预览风格参考图"><img class="studio-reference" src="${esc(draft.styleReference.url)}" alt="风格参考图"></button><button type="button" data-studio-remove="style" ${off}>移除风格参考图</button></div>`:''}</div>
      <div class="actions"><label class="field">上传风格图<input type="file" name="sourceStyle" aria-label="上传风格参考图" accept="${IMAGE_STUDIO_IMAGE_TYPES.join(',')}" ${off}></label><button type="button" data-studio-pick="style" ${disabled||!canPickImages?'disabled':''}>选商品图作风格</button></div><p class="muted">想借鉴的爆款图：构图、光影和氛围以它为准，商品外观仍以上面的商品图为准。</p>`:''}
    <div class="fields">${models.length?select('modelCode','图片模型',models.map(item=>({value:modelCode(item),label:item.name??modelCode(item)})),draft.modelCode):`<label class="field">图片模型<input name="modelCode" value="${esc(draft.modelCode)}" ${off}></label>`}
      ${model?.aspectRatios?.length?select('aspectRatio','图片比例',model.aspectRatios.map(value=>({value,label:value})),draft.aspectRatio):`<label class="field">图片比例<input name="aspectRatio" value="${esc(draft.aspectRatio)}" ${off}></label>`}
      ${workflow.showMarket?select('country','国家 / 市场',page.studioCountries,draft.country):''}${workflow.showLanguage?select('language','图片语言',page.studioLanguages,draft.language):''}
      ${creative}<label class="field">商品类目（选填）<input name="productCategory" maxlength="80" placeholder="例如：耳机、连衣裙" value="${esc(draft.productCategory)}" ${off}></label></div>
    ${radio('count',workflow.countTitle,workflow.counts.map(value=>({value,label:`${value} 张`})),draft.count)}
    ${overlayFields}<label class="field">${esc(workflow.descriptionTitle)}<textarea name="description" placeholder="${esc(workflow.descriptionPlaceholder)}" ${off}>${esc(draft.description)}</textarea><small class="muted"><span data-studio-description-count>${[...draft.description].length}</span> / 2000 字</small></label>
    ${pendingMessage?`<p class="notice" data-studio-planning-pending>${esc(pendingMessage)}</p>`:''}
    <p class="muted" data-studio-draft-status role="status">${esc(imageStudioDraftError(page,draft,model))}</p><p class="warning" data-studio-form-error role="alert"></p></div>
    <footer class="studio-compose-foot"><small>提交会使用已配置的图片服务额度，费用以服务商账单为准。</small><button type="submit" class="primary" ${disabled||!canSubmit||(typeof hasPendingUploads==='function'?hasPendingUploads():hasPendingUploads)?'disabled':''}>生成${esc(workflow.outputTitle)}</button></footer></form>`;
}

const mounted=new WeakMap();
const readImageFile=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('图片读取失败。'));reader.readAsDataURL(file);});
export function mountImageStudioForm(container,options){
  const form=container?.matches?.('[data-image-studio-form]')?container:container?.querySelector?.('[data-image-studio-form]');
  if(!form)return null;
  if(mounted.has(form))return mounted.get(form);
  const {page,draft,onChange=()=>{},onSubmit,onPickImages,onPreview,onError=()=>{},readFile=readImageFile,isCurrent=()=>form.isConnected}=options;
  let loading=false,reading=0,pendingImages=0,pendingStyle=0,disposed=false,lastError='';
  const current=()=>!disposed&&isCurrent();
  const available=()=>!loading&&!options.disabled;
  const imageReads=()=>options.getPendingImageCount?options.getPendingImageCount():pendingImages;
  const styleReads=()=>options.getPendingStyleCount?options.getPendingStyleCount():pendingStyle;
  const pending=()=>reading>0||(typeof options.hasPendingUploads==='function'?options.hasPendingUploads():!!options.hasPendingUploads);
  const selectedModel=()=>options.models?.find(item=>typeof item==='object'&&modelCode(item)===draft.modelCode&&item.maxImages!==undefined)??
    (options.model&&(!modelCode(options.model)||modelCode(options.model)===draft.modelCode)?options.model:undefined);
  const error=message=>{if(current()){lastError=message;const node=form.querySelector('[data-studio-form-error]');if(node)node.textContent=message;onError(message);}};
  const status=()=>{const node=form.querySelector('[data-studio-draft-status]');if(node)node.textContent=imageStudioDraftError(page,draft,selectedModel());};
  const changed=()=>{onChange(draft);if(current())status();};
  const repaint=()=>{if(current()){const holder=form.ownerDocument.createElement('div');holder.innerHTML=renderImageStudioForm(page,draft,{...options,model:selectedModel(),disabled:options.disabled||loading,canSubmit:options.canSubmit&&!pending(),canPickImages:!!onPickImages,pendingImages:imageReads()});form.innerHTML=holder.firstElementChild.innerHTML;form.querySelector('[data-studio-form-error]').textContent=lastError;}};
  const updateInput=input=>{
    if(!input.name||input.type==='radio'&&!input.checked)return;
    if(input.name.startsWith('productName:')){const index=Number(input.name.split(':')[1]);if(draft.images[index])draft.images[index].productName=input.value;}
    else if(input.name.startsWith('creative:'))draft.creativeOptions[input.name.slice(9)]=input.value;
    else if(input.name==='count')draft.count=Number(input.value);
    else if(['modelCode','aspectRatio','country','language','productCategory','description'].includes(input.name)){
      draft[input.name]=input.value;
      if(input.name==='country'){
        draft.language=studioLanguageForCountry(input.value);
        const language=form.querySelector('[name="language"]');if(language)language.value=draft.language;
      }
      if(input.name==='description')form.querySelector('[data-studio-description-count]').textContent=[...input.value].length;
    }else return;
    changed();
  };
  const input=event=>{if(available())updateInput(event.target);};
  const change=async event=>{
    if(!available())return;
    const input=event.target;
    if(!['sourceImages','sourceStyle'].includes(input.name)){
      updateInput(input);
      if(input.name==='modelCode'){
        const model=selectedModel();
        if(model?.aspectRatios?.length){
          if(!model.aspectRatios.includes(draft.aspectRatio))draft.aspectRatio=model.defaultAspectRatio||model.aspectRatios[0]||'';
          changed();repaint();
        }
      }
      return;
    }
    const files=[...input.files];input.value='';if(!files.length)return;
    const style=input.name==='sourceStyle',selected=style?files.slice(0,1):files;
    const token=crypto.randomUUID(),kind=style?'style':'images';let started=0;
    try{
      for(const file of selected){const issue=validateImageStudioFile(file);if(issue)throw new Error(issue);}
      const maximum=style?1:imageStudioImageBounds(draft.mode,selectedModel()).max;
      if((style?styleReads():draft.images.length+imageReads())+selected.length>maximum)throw new Error(`${style?'风格参考图':'商品图片'}最多 ${maximum} 个，请减少素材`);
      started=selected.length;reading+=started;if(style)pendingStyle+=started;else pendingImages+=started;
      options.onUploadStatus?.(token,'start',kind,started);
      lastError='';repaint();
      const images=await Promise.all(selected.map(async file=>({url:await readFile(file),label:file.name})));
      if(!current())return;
      if(style)draft.styleReference={...images[0],label:'风格参考图'};
      else Object.assign(draft,mergeImageStudioCompletedImages(draft,images));
      changed();
    }catch(reason){error(reason.message);}
    finally{
      reading-=started;if(style)pendingStyle-=started;else pendingImages-=started;
      if(started)options.onUploadStatus?.(token,'end',kind,started);
      repaint();
    }
  };
  const click=async event=>{
    const button=event.target.closest?.('button');if(!button||!form.contains(button))return;
    if(button.hasAttribute('data-studio-preview')){
      const key=button.dataset.studioPreview;
      onPreview?.(key==='style'?[draft.styleReference]:draft.images,key==='style'?0:Number(key));return;
    }
    if(!available()||button.disabled)return;
    if(button.hasAttribute('data-studio-remove')){
      if(button.dataset.studioRemove==='style')draft.styleReference=null;else draft.images.splice(Number(button.dataset.studioRemove),1);
      changed();repaint();return;
    }
    if(!button.hasAttribute('data-studio-pick')||!onPickImages)return;
    const kind=button.dataset.studioPick,style=kind==='style';
    try{
      const images=await onPickImages({kind,selectedUrls:style?(draft.styleReference?[draft.styleReference.url]:[]):draft.images.map(image=>image.url),maxCount:style?1:Math.max(0,imageStudioImageBounds(draft.mode,selectedModel()).max-imageReads()),draft});
      if(!images||!current())return;
      if(style)draft.styleReference=images[0]?{...images[0],label:'风格参考图'}:null;
      else Object.assign(draft,appendImageStudioImages(draft,images,selectedModel()));
      changed();repaint();
    }catch(reason){error(reason.message);}
  };
  const submit=async event=>{
    event.preventDefault();if(!available()||pending()||!options.canSubmit||!onSubmit)return;
    const issue=imageStudioDraftError(page,draft,selectedModel());if(issue){error(issue);return;}
    loading=true;lastError='';repaint();
    try{await onSubmit(structuredClone(draft));}catch(reason){error(reason.message);}
    finally{loading=false;repaint();}
  };
  form.addEventListener('input',input);form.addEventListener('change',change);form.addEventListener('click',click);form.addEventListener('submit',submit);
  const controller={draft,refresh:repaint,dispose(){disposed=true;form.removeEventListener('input',input);form.removeEventListener('change',change);form.removeEventListener('click',click);form.removeEventListener('submit',submit);mounted.delete(form);}};
  mounted.set(form,controller);return controller;
}
