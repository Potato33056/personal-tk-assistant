/* Self-use provider adapters. No credentials or generated content are logged. */
export const presets = Object.freeze([
  {id:'openai',type:'openai',name:'OpenAI',baseUrl:'https://api.openai.com/v1',capabilities:['text','image']},
  {id:'compatible',type:'compatible',name:'OpenAI 兼容接口',baseUrl:'',capabilities:['text']},
  {id:'anthropic',type:'anthropic',name:'Anthropic / Claude',baseUrl:'https://api.anthropic.com/v1',capabilities:['text']},
  {id:'gemini',type:'gemini',name:'Google / Gemini',baseUrl:'https://generativelanguage.googleapis.com/v1beta',capabilities:['text','image']},
  {id:'deepseek',type:'compatible',name:'DeepSeek',baseUrl:'https://api.deepseek.com',capabilities:['text']},
  {id:'qwen',type:'compatible',name:'通义千问 / 百炼（北京）',baseUrl:'https://dashscope.aliyuncs.com/compatible-mode/v1',capabilities:['text']},
  {id:'kimi',type:'compatible',name:'Kimi（月之暗面）',baseUrl:'https://api.moonshot.cn/v1',capabilities:['text']},
  {id:'glm',type:'compatible',name:'GLM / Z.ai',baseUrl:'https://api.z.ai/api/paas/v4',capabilities:['text']}
]);

export class ProviderError extends Error {
  constructor(message, code='PROVIDER_ERROR', status=0){super(message);this.name='ProviderError';this.code=code;this.status=status;}
}

export function redactKey(message, key='') {
  let text=String(message??'');
  if(key){text=text.split(key).join('[已隐藏]');const encoded=encodeURIComponent(key);text=text.split(encoded).join('[已隐藏]');}
  return text.replace(/Bearer\s+[^\s"'<>]+/gi,'Bearer [已隐藏]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g,'[已隐藏]')
    .replace(/((?:api[_-]?key|authorization|x-goog-api-key)["']?\s*[:=]\s*["']?)[^\s,"'<>]+/gi,'$1[已隐藏]')
    .slice(0,600);
}

function configuration(input={}) {
  const preset=presets.find(item=>item.id===(input.preset||input.provider||input.type));
  const type=['openai','compatible','anthropic','gemini'].includes(input.type)?input.type:preset?.type;
  if(!type)throw new ProviderError('请选择支持的 AI 接口协议。','INVALID_CONFIG');
  const apiKey=String(input.apiKey||input.key||'').trim();
  if(!apiKey)throw new ProviderError('请先在插件配置中填写 API Key。','MISSING_KEY');
  const baseUrl=normalizeBaseUrl(input.baseUrl||input.baseURL||preset?.baseUrl||presets.find(item=>item.type===type)?.baseUrl);
  return {...input,type,apiKey,baseUrl};
}

/** Preserve proxy/version prefixes. Base URL must not include credentials or query secrets. */
export function normalizeBaseUrl(value) {
  let url;
  try{url=new URL(String(value||'').trim());}catch{throw new ProviderError('API 地址不是有效的网址。','INVALID_URL');}
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&local))throw new ProviderError('API 地址需使用 HTTPS；本机服务可使用 HTTP。','INVALID_URL');
  if(url.username||url.password||url.search||url.hash)throw new ProviderError('请填写不含账号、密码、查询参数或片段的 API 基础地址。','INVALID_URL');
  url.pathname=url.pathname.replace(/\/+$/,'');
  return url.href.replace(/\/$/,'');
}

function endpoint(config,path){return config.baseUrl+'/'+path.replace(/^\/+/,'');}
function authHeaders(config){
  if(config.type==='gemini')return {'x-goog-api-key':config.apiKey};
  if(config.type==='anthropic')return {'Authorization':'Bearer '+config.apiKey,'anthropic-version':config.anthropicVersion||'2026-10-21','anthropic-dangerous-direct-browser-access':'true'};
  return {'Authorization':'Bearer '+config.apiKey};
}
function deadline(signal,timeoutMs){
  const controller=new AbortController();let expired=false;
  const abort=()=>controller.abort();
  if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(()=>{expired=true;controller.abort();},timeoutMs);
  return {signal:controller.signal,expired:()=>expired,dispose(){clearTimeout(timeout);signal?.removeEventListener('abort',abort);}};
}

async function request(config,path,{body,method=body?'POST':'GET',signal,timeoutMs=120000,headers={}}={}) {
  const clock=deadline(signal,Math.min(600000,Math.max(1000,Number(config.timeoutMs)||timeoutMs)));
  try{
    const response=await fetch(endpoint(config,path),{method,credentials:'omit',redirect:'error',cache:'no-store',signal:clock.signal,
      headers:{...authHeaders(config),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
    const raw=await response.text();
    let data;try{data=JSON.parse(raw);}catch{throw new ProviderError('AI 服务返回了非 JSON 内容，请核对接口地址及协议。','INVALID_RESPONSE',response.status);}
    if(!response.ok||data.error){
      const detail=redactKey(data.error?.message||data.message||'服务未接受请求',config.apiKey);
      throw new ProviderError('AI 请求失败'+(response.status?'（HTTP '+response.status+'）':'')+'：'+detail,'HTTP_ERROR',response.status);
    }
    return data;
  }catch(error){
    if(error instanceof ProviderError)throw error;
    if(clock.signal.aborted)throw new ProviderError(clock.expired()?'AI 请求等待超时，提交结果可能已在服务端产生，请先核对后再重试。':'已停止本地等待；服务端请求不一定已取消。',clock.expired()?'TIMEOUT':'ABORTED');
    throw new ProviderError('无法连接 AI 服务，请检查网络、API 地址和扩展的网站访问权限。','NETWORK_ERROR');
  }finally{clock.dispose();}
}

function chosenModel(config,capability){
  const model=String((capability==='image'?config.imageModel:config.textModel)||config.model||'').trim();
  if(!model)throw new ProviderError('请填写本次使用的模型 ID。','MISSING_MODEL');
  if(/[\r\n]/.test(model))throw new ProviderError('模型 ID 格式无效。','INVALID_MODEL');
  return model;
}
function promptText(value){const prompt=String(value||'').trim();if(!prompt)throw new ProviderError('请输入提示词。','MISSING_PROMPT');return prompt;}
function textContent(parts){return (parts||[]).filter(part=>part?.type==='text'||part?.type==='output_text'||typeof part?.text==='string').map(part=>part.text||'').join('\n');}
function requireText(text){if(!text.trim())throw new ProviderError('该模型未返回可显示的文字，请核对模型能力或服务端拦截状态。','EMPTY_OUTPUT');return text;}

/** Read-only model lookup; it never submits a generation request. */
export async function listModels(input,{signal}={}){
  const config=configuration(input);const models=[],seenCursors=new Set();let cursor='';let hasMore=false;
  for(;;){
    const query=new URLSearchParams();
    if(config.type==='gemini'){query.set('pageSize','1000');if(cursor)query.set('pageToken',cursor);}
    if(config.type==='anthropic'){query.set('limit','100');if(cursor)query.set('after_id',cursor);}
    const data=await request(config,'models'+(query.size?'?'+query:''),{signal,timeoutMs:30000});
    const rows=config.type==='gemini'?data.models:data.data;
    if(!Array.isArray(rows))throw new ProviderError('模型列表格式与所选协议不一致。','INVALID_RESPONSE');
    for(const model of rows){const id=String(model.id||model.name||'').replace(/^models\//,'');if(id)models.push({id,name:model.display_name||model.displayName||id,...(model.supportedGenerationMethods?{supportedMethods:model.supportedGenerationMethods}:{} )});}
    if(config.type==='gemini'){cursor=data.nextPageToken||'';hasMore=Boolean(cursor);}
    else if(config.type==='anthropic'){hasMore=Boolean(data.has_more);cursor=hasMore?data.last_id||rows.at(-1)?.id||'':'';}
    else{hasMore=Boolean(data.has_more);cursor=data.last_id||'';break;}
    if(!hasMore||!cursor)break;
    if(seenCursors.has(cursor))throw new ProviderError('模型列表分页游标重复，已停止读取。','INVALID_RESPONSE');
    seenCursors.add(cursor);
  }
  return {models:[...new Map(models.map(model=>[model.id,model])).values()],hasMore,nextPageToken:hasMore?cursor:null};
}

export async function generateText(input,{prompt,system='',signal,visionImage}={}){
  const config=configuration(input);const model=chosenModel(config,'text');prompt=promptText(prompt);
  // Send the image bytes, never a seller URL or its query parameters.
  const photo=visionImage==null?null:await imageReference(visionImage);
  if(photo&&!photo.startsWith('data:'))throw new ProviderError('识图需要已读取的主图。','INVALID_IMAGE');
  const mime=photo?.slice(5,photo.indexOf(';')),bytes=photo?.slice(photo.indexOf(',')+1);
  let data,text;
  if(config.type==='openai'){
    const content=photo?[{role:'user',content:[{type:'input_text',text:prompt},{type:'input_image',image_url:photo}]}]:prompt;
    data=await request(config,'responses',{signal,body:{model,input:content,store:false,...(system?{instructions:String(system)}:{})}});
    text=typeof data.output_text==='string'?data.output_text:(data.output||[]).map(item=>textContent(item.content)).filter(Boolean).join('\n');
  }else if(config.type==='compatible'){
    const parts=photo?[{type:'text',text:prompt},{type:'image_url',image_url:{url:photo}}]:prompt;
    data=await request(config,'chat/completions',{signal,body:{model,messages:[...(system?[{role:'system',content:String(system)}]:[]),{role:'user',content:parts}],stream:false}});
    const content=data.choices?.[0]?.message?.content;text=typeof content==='string'?content:textContent(Array.isArray(content)?content:[]);
  }else if(config.type==='anthropic'){
    const maxTokens=Number(config.maxTokens);
    const content=photo?[{type:'image',source:{type:'base64',media_type:mime,data:bytes}},{type:'text',text:prompt}]:prompt;
    data=await request(config,'messages',{signal,body:{model,max_tokens:Number.isSafeInteger(maxTokens)&&maxTokens>0?maxTokens:4096,messages:[{role:'user',content}],...(system?{system:String(system)}:{})}});
    text=textContent(data.content);
  }else{
    const id=model.replace(/^models\//,'');
    const parts=[{text:prompt}];
    if(photo)parts.push({inlineData:{mimeType:mime,data:bytes}});
    data=await request(config,'models/'+encodeURIComponent(id)+':generateContent',{signal,body:{contents:[{role:'user',parts}],...(system?{systemInstruction:{parts:[{text:String(system)}]}}:{})}});
    text=(data.candidates?.[0]?.content?.parts||[]).filter(part=>!part.thought).map(part=>part.text||'').join('\n');
  }
  return {text:requireText(text||''),model:data.model||data.modelVersion||model,id:data.id||data.responseId||null,usage:data.usage||data.usageMetadata||null};
}

async function imageReference(image){
  if(typeof image==='string'){
    if(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(image))return image;
    try{const url=new URL(image);if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;}catch{}
    throw new ProviderError('参考图应为 HTTPS 图片地址或本机图片。','INVALID_IMAGE');
  }
  if(typeof Blob!=='undefined'&&image instanceof Blob){
    if(!['image/png','image/jpeg','image/webp','image/gif'].includes(image.type))throw new ProviderError('参考图需为 PNG、JPEG、WebP 或 GIF。','INVALID_IMAGE');
    const bytes=new Uint8Array(await image.arrayBuffer());let binary='';for(let offset=0;offset<bytes.length;offset+=32768)binary+=String.fromCharCode(...bytes.subarray(offset,offset+32768));
    return 'data:'+image.type+';base64,'+btoa(binary);
  }
  throw new ProviderError('不支持的参考图格式。','INVALID_IMAGE');
}

function safeImageUrl(value){
  if(typeof value!=='string')return null;
  if(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(value))return value;
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
function imagesResponse(data,model){
  const format=['png','jpeg','webp','gif'].includes(data.output_format)?data.output_format:'png';
  const images=(data.data||[]).map(item=>({url:item.b64_json?'data:image/'+format+';base64,'+item.b64_json:safeImageUrl(item.url),mimeType:'image/'+format,...(item.revised_prompt?{revisedPrompt:item.revised_prompt}:{})})).filter(item=>safeImageUrl(item.url));
  if(!images.length)throw new ProviderError('该模型没有返回图片。请核对图片模型 ID 和所选图片接口协议。','EMPTY_IMAGE');
  return {images,text:'',model,id:data.id||null,usage:data.usage||null};
}

/** Never falls back to another provider or retries a potentially billable create request. */
export async function generateImage(input,{prompt,image,images,size,count=1,signal}={}){
  const config=configuration(input);const model=chosenModel(config,'image');prompt=promptText(prompt);
  count=Number(count);
  if(!Number.isSafeInteger(count)||count<1)throw new ProviderError('生成数量必须为正整数。','INVALID_COUNT');
  if(config.type==='anthropic')throw new ProviderError('Claude Messages 接口不提供图片生成。请选择图片服务。','UNSUPPORTED_CAPABILITY');
  if(config.type==='compatible'&&config.imageProtocol!=='openai-images')throw new ProviderError('兼容文字接口不代表支持图片生成。请在配置中明确选择 OpenAI Images 图片协议。','UNSUPPORTED_CAPABILITY');
  if(images!==undefined&&!Array.isArray(images))throw new ProviderError('参考图参数格式无效。','INVALID_IMAGE');
  const references=await Promise.all((images??(image?[image]:[])).map(imageReference));
  if(config.type==='gemini'){
    if(count!==1)throw new ProviderError('当前 Gemini 图片协议未接入生成数量参数。','UNSUPPORTED_CAPABILITY');
    if(references.some(reference=>!reference.startsWith('data:')))throw new ProviderError('Gemini 图片编辑请上传本机参考图。','INVALID_IMAGE');
    const parts=[{type:'text',text:prompt}];
    for(const reference of references){const parsed=reference.match(/^data:([^;]+);base64,(.*)$/s);parts.push({type:'image',mime_type:parsed[1],data:parsed[2]});}
    const responseFormat={type:'image'};
    if(size&&size!=='auto'){
      const dimensions=String(size).match(/^(\d+)x(\d+)$/);
      if(!dimensions)throw new ProviderError('Gemini 图片尺寸请使用宽x高格式或 auto。','INVALID_SIZE');
      const width=Number(dimensions[1]),height=Number(dimensions[2]);
      if(!width||!height)throw new ProviderError('图片宽高必须大于零。','INVALID_SIZE');
      const gcd=(a,b)=>b?gcd(b,a%b):a;const divisor=gcd(width,height);
      responseFormat.aspect_ratio=width/divisor+':'+height/divisor;
    }
    const data=await request(config,'interactions',{signal,timeoutMs:300000,headers:{'Api-Revision':'2026-05-20'},body:{model:model.replace(/^models\//,''),input:parts,response_format:responseFormat}});
    const outputs=[];if(data.output_image)outputs.push(data.output_image);
    const steps=data.steps||data.outputs||[];
    const text=[];
    for(const step of steps){if(step.type==='image')outputs.push(step);if(step.type&&step.type!=='model_output'&&step.type!=='image')continue;for(const part of Array.isArray(step.content)?step.content:[]){if(part.type==='image')outputs.push(part);if(part.type==='text')text.push(part.text||'');}}
    const seen=new Set();const images=outputs.map(part=>{const mime=part.mime_type||part.mimeType||'image/png';return {url:part.data?'data:'+mime+';base64,'+part.data:safeImageUrl(part.uri||part.url),mimeType:mime};}).filter(item=>item.url&&safeImageUrl(item.url)&&!seen.has(item.url)&&seen.add(item.url));
    if(!images.length)throw new ProviderError('Gemini 没有返回图片。请核对模型是否支持 Interactions 图片生成；本次不会自动换接口重复提交。','EMPTY_IMAGE');
    return {images,text:data.output_text||text.join('\n'),model:data.model||model,id:data.id||null,usage:data.usage||null};
  }
  const body={model,prompt,n:count,...(size?{size:String(size)}:{})};
  if(references.length){
    // Current official endpoint supports JSON image references. Compatible gateways may differ.
    body.images=references.map(image_url=>({image_url}));
  }
  const data=await request(config,references.length?'images/edits':'images/generations',{signal,timeoutMs:300000,body});
  return imagesResponse(data,model);
}
