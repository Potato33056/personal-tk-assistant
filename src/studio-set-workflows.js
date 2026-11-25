// Own-provider prompt adaptation of the published imageStudioForm. No author quote, slots or service calls.
import {imageStudioDraftError,buildImageStudioCreateInput,imageStudioCreativeControls,defaultImageStudioCreativeOptions} from './image-studio-form.js';

export const SOURCE_STUDIO_SET_MODES=['product-set','a-plus','multi-angle','batch-set'];

// The source form chooses an aspect ratio. Our providers accept actual pixel dimensions.
export function sourceStudioAspectSize(value){
  const ratio=String(value??'').trim();
  if(ratio==='auto')return 'auto';
  const match=ratio.match(/^(\d+)\s*:\s*(\d+)$/);
  if(!match)throw new Error('图片比例请填写正整数宽:高。');
  const width=BigInt(match[1]),height=BigInt(match[2]);
  if(width<=0n||height<=0n)throw new Error('图片比例宽高必须大于零。');
  const longest=width>height?width:height;
  const pixels=side=>{const rounded=(side*1024n+longest/2n)/longest;return rounded>0n?rounded:1n;};
  return `${pixels(width)}x${pixels(height)}`;
}

function reference(value){
  if(typeof Blob!=='undefined'&&value instanceof Blob)return value;
  if(typeof value==='string'){
    const text=value.trim();
    if(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(text))return text;
    try{const url=new URL(text);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;}catch{}
  }
  throw new Error('参考图应为 HTTPS 图片地址或本机位图。');
}

function productMetadata(image,index,info){
  const metadata={index,name:info.name,description:info.description};
  for(const key of ['productId','sellerId','region','source','imageId'])if(typeof image[key]==='string'&&image[key])metadata[key]=image[key];
  return metadata;
}

export function buildSourceStudioSetRequests(page,draft,{supportsCount=true}={}){
  if(!SOURCE_STUDIO_SET_MODES.includes(draft?.mode))throw new Error('此创作类型不属于套图请求。');
  const error=imageStudioDraftError(page,draft);
  if(error)throw new Error(error);
  // Use the original field whitelist/trimming/defaults, not inferred product facts or server planning.
  const normalized=buildImageStudioCreateInput(page,draft),feature=page.studioFeatures[draft.mode];
  const references=normalized.imageUrls.map(reference);
  const count=normalized.count;
  const size=typeof draft.size==='string'&&draft.size.trim()?draft.size.trim():sourceStudioAspectSize(normalized.aspectRatio);
  const country=page.studioCountries.find(item=>item.value===normalized.country);
  const language=page.studioLanguages.find(item=>item.value===normalized.language);
  const creative=imageStudioCreativeControls(draft.mode),defaults=defaultImageStudioCreativeOptions(draft.mode);
  const common=[`${feature.title}：${feature.description}`,`${feature.uploadTitle}：${feature.uploadHint}`,
    '只依据本请求提供的真实商品图片和用户信息，保持商品外观、结构、配色与标识一致；不编造未提供的商品属性、功能、认证、价格或促销信息。',
    `图片比例：${normalized.aspectRatio}`];
  if(feature.showMarket)common.push(`国家 / 市场：${country.label}`);
  if(feature.showLanguage)common.push(`图片语言：${language.label}`);
  if(normalized.productCategory)common.push(`商品类目：${normalized.productCategory}`);
  for(const field of creative){
    const value=normalized.creativeOptions?.[field.key]??defaults[field.key];
    const selected=field.options?.find(option=>option.value===value);
    if(selected)common.push(`${field.label}：${selected.label}`);
    if(field.hint)common.push(field.hint);
  }
  if(normalized.description)common.push(`${feature.descriptionTitle}：${normalized.description}`);
  const groups=draft.mode==='batch-set'?draft.images.map((image,index)=>({
    images:[references[index]],product:productMetadata(image,index,normalized.batchProducts[index])
  })):[{images:references}];
  const requests=[];
  for(const group of groups){
    const base=[...common];
    if(group.product){
      base.push(`当前商品名称：${group.product.name}`);
      if(group.product.description)base.push(`当前商品描述：${group.product.description}`);
      base.push('本请求仅处理所附参考图对应的当前一款商品；每款商品独立成套，不混入其他商品。');
    }
    base.push(draft.mode==='a-plus'?`本组详情模块共 ${count} 张，围绕参考图可见的整体、材质与用户已确认的使用细节分模块呈现商品卖点，保持统一视觉风格。`:
      `本套图片共 ${count} 张，围绕参考图可见的整体、侧面或细节采用不同构图，保持统一视觉风格。`);
    const requestCount=supportsCount?1:count;
    for(let index=0;index<requestCount;index++){
      const prompt=[...base,supportsCount?
        `本次输出 ${count} 张独立图片，每张单独呈现；不要将整套图片拼成一张图。`:
        `本次生成第 ${index+1} / ${count} 张，只输出 1 张独立图片；不要将整套图片拼成一张图。`].join('\n');
      const label=feature.outputTitle+(group.product?` · ${group.product.name}`:'')+(supportsCount?'':` · ${index+1}/${count}`);
      requests.push({label,input:{prompt,images:[...group.images],size,count:supportsCount?count:1},...(group.product?{product:{...group.product}}:{})});
    }
  }
  return requests;
}
