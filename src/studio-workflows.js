// Feature rules and labels come from the v3.2.2 imageStudioForm.
// Each supported mode translates those visible choices into one own-provider request.
const workflowModes=new Set(['style-copy','six-grid','retouch','ad-creative','social-post']);
const marketLanguages={
  US:'en',GB:'en',CA:'en',AU:'en',SG:'en',DE:'de',FR:'fr',ES:'es',MX:'es',IT:'it',
  JP:'ja',KR:'ko',TH:'th',VN:'vi',ID:'id',MY:'ms',PH:'fil',BR:'pt',CN:'zh-CN'
};
const defaultOptions={
  'style-copy':{copyFocus:'layout'},
  retouch:{retouchPreset:'natural',retouchStrength:'light'},
  'ad-creative':{adPlatform:'generic'},
  'social-post':{socialPlatform:'generic'}
};
const choices=(key,label,type,options,hint)=>({key,label,type,options:options.map(([value,label])=>({value,label})),...(hint?{hint}:{})});
const overlay={
  key:'overlayText',label:'上图文案（选填）',type:'textarea',maxLength:300,
  placeholder:'留空不新增文字；填写希望出现在图片上的原文',
  hint:'仅填写要出现在画面上的文字；生成后请检查文字准确性。'
};
const creativeFields={
  'style-copy':[choices('copyFocus','重点借鉴','select',[
    ['layout','构图布局 · 位置与留白'],['lighting','光影质感 · 光向与阴影'],['mood','整体氛围 · 配色与场景']
  ])],
  retouch:[
    choices('retouchPreset','精修方式','select',[
      ['natural','自然精修 · 保留原背景'],['white-background','纯白背景 · 清理与抠图'],['studio','影棚质感 · 调整光影背景']
    ]),
    choices('retouchStrength','精修强度','radio',[
      ['light','轻度 · 保留质感'],['standard','标准 · 整体优化']
    ],'不改变商品结构、颜色、标识或实际功能；需要保留的细节可在要求里说明。')
  ],
  'ad-creative':[choices('adPlatform','投放平台','select',[
    ['generic','通用广告'],['tiktok','TikTok'],['meta','Meta · Facebook / Instagram'],['google','Google']
  ]),overlay],
  'social-post':[choices('socialPlatform','发布平台','select',[
    ['generic','通用社交内容'],['instagram','Instagram'],['tiktok','TikTok'],['pinterest','Pinterest'],['xiaohongshu','小红书']
  ]),overlay]
};
const workflowPrompt={
  'style-copy':'以前面上传的商品参考为主体，最后一张仅作风格参考。按所选借鉴方向调整表现，保留自己商品的结构、颜色和标识。风格图中的其他商品、商标与文字不得带入。',
  'six-grid':'在一张图片中以六宫格展示同一商品。各格展示参考图可见的不同角度或材质细节，网格等宽、背景与光线一致，商品外观保持一致。',
  retouch:'精修上传的原商品图。清理灰尘与杂点，按所选方式和强度调整光影或背景，保留商品原有的结构、色彩、材质纹理和标识。',
  'ad-creative':'根据真实商品参考和用户已确认的卖点制作广告素材。突出商品主体，构图适合所选平台。不要增加未经确认的宣传承诺、折扣或认证。',
  'social-post':'围绕填写的主题制作社交配图，展示参考图中同一商品及与主题相关的使用场景。保持商品外观、标识和材质一致。'
};

function normalizedMarket(page,region){
  const market=String(region??'').toUpperCase().replace(/^LOCAL-/,'').replace(/^UK$/,'GB');
  return page.studioCountries?.some(item=>item.value===market)?market:page.studioDefaults?.country??'US';
}

export function studioWorkflow(page,mode,region){
  const feature=page?.studioFeatures?.[mode];
  if(!workflowModes.has(mode)||!feature)return null;
  const country=normalizedMarket(page,feature.showMarket?region:undefined);
  return {...feature,id:mode,minImages:1,maxImages:mode==='retouch'?1:mode==='style-copy'?5:6,
    requiresStyleReference:mode==='style-copy',fields:creativeFields[mode]??[],
    defaults:{count:feature.defaultCount,country,language:marketLanguages[country]??page.studioDefaults?.language??'en',
      aspectRatio:page.studioDefaults?.aspectRatio??'1:1',options:{...defaultOptions[mode]}}};
}

export function studioMarketLanguage(page,country){
  return marketLanguages[normalizedMarket(page,country)]??page.studioDefaults?.language??'en';
}

function normalizeReference(value){
  if(typeof Blob!=='undefined'&&value instanceof Blob)return value;
  if(typeof value==='string'){
    const ref=value.trim();
    if(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(ref))return ref;
    try{
      const url=new URL(ref);
      if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
    }catch{/* Invalid or unsupported reference. */}
  }
  throw new Error('参考图应为 HTTPS 图片地址或本机位图。');
}

export function buildStudioRequests(page,{
  mode,model,size,count,country,language,description='',productCategory='',options={},images=[],styleReference
},{supportsCount=true}={}){
  const workflow=studioWorkflow(page,mode);
  if(!workflow)throw new Error('此创作类型暂未接入。');
  if(!Array.isArray(images)||images.length<workflow.minImages||images.length>workflow.maxImages){
    throw new Error(mode==='retouch'?'请添加 1 张需要精修的商品原图':`请添加同一商品的 1～${workflow.maxImages} 张图片`);
  }
  if(workflow.requiresStyleReference&&!styleReference)throw new Error('请另外添加 1 张风格参考图');
  const references=images.map(normalizeReference);
  if(workflow.requiresStyleReference){
    const style=normalizeReference(styleReference);
    if(references.includes(style))throw new Error('风格参考图不能与商品参考图相同');
    references.push(style);
  }
  if(typeof model!=='string'||!model.trim())throw new Error('请选择图片模型');
  const outputCount=Number(count??workflow.defaults.count);
  if(!workflow.counts.includes(outputCount))throw new Error(`生成数量请选择 ${workflow.counts.join('、')} 张`);
  if(!supportsCount&&outputCount!==1)throw new Error('当前图片协议每次只支持生成 1 张');
  const market=country??workflow.defaults.country,locale=language??workflow.defaults.language;
  const marketOption=page.studioCountries?.find(item=>item.value===market);
  const languageOption=page.studioLanguages?.find(item=>item.value===locale);
  if(workflow.showMarket&&!marketOption)throw new Error('请选择有效的国家 / 市场');
  if(workflow.showLanguage&&!languageOption)throw new Error('请选择有效的图片语言');
  const requirements=String(description).trim(),category=String(productCategory).trim();
  if([...requirements].length>2000)throw new Error(`${workflow.descriptionTitle}最多 2000 字`);
  if([...category].length>80)throw new Error('商品类目最多 80 字');
  const dimensions=String(size??'').trim();
  const prompt=[workflowPrompt[mode]];
  if(workflow.showMarket)prompt.push(`国家 / 市场：${marketOption.label}`);
  if(workflow.showLanguage)prompt.push(`图片语言：${languageOption.label}`);
  if(category)prompt.push(`商品类目：${category}`);
  for(const field of workflow.fields){
    const value=options?.[field.key]??workflow.defaults.options[field.key];
    if(field.type==='textarea'){
      const copy=String(value??'').trim();
      if([...copy].length>field.maxLength)throw new Error(`${field.label}最多 ${field.maxLength} 字`);
      prompt.push(copy?`上图文案请按原文呈现：${copy}`:'保留商品原有文字和标识，画面不新增文字。');
      continue;
    }
    const selected=field.options.find(option=>option.value===value);
    if(!selected)throw new Error(`请选择有效的${field.label}`);
    prompt.push(`${field.label}：${selected.label}`);
  }
  if(requirements)prompt.push(`${workflow.descriptionTitle}：${requirements}`);
  return [{label:workflow.outputTitle,input:{prompt:prompt.join('\n'),images:references,size:dimensions,count:outputCount}}];
}
