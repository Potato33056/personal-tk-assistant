// Own-provider adaptation for verified native workspaces. Credentials never leave the worker.
import {normalizeBaseUrl,generateText,generateImage} from './providers.js';
import {putAiTask} from './ai-history.js';
import {buildStudioRequests} from './studio-workflows.js';
import {buildSourceStudioSetRequests,SOURCE_STUDIO_SET_MODES,sourceStudioAspectSize} from './studio-set-workflows.js';

const notSent=message=>Object.assign(new Error(message),{requestNotSent:true,outcomeUnknown:false});
const credentialScope=settings=>JSON.stringify([settings.type,normalizeBaseUrl(settings.baseUrl)]);
const imageUrl=value=>typeof value==='string'?value:value?.url;
const preflightCodes=new Set(['INVALID_CONFIG','INVALID_URL','MISSING_KEY','MISSING_MODEL','INVALID_MODEL','MISSING_PROMPT','INVALID_COUNT','INVALID_IMAGE','INVALID_SIZE','UNSUPPORTED_CAPABILITY']);
export function createOwnToolAi({chromeApi=globalThis.chrome,saveTask=putAiTask,text=generateText,image=generateImage,
  fetchImpl=globalThis.fetch,defaultTitlePrompt,readStudioPage,createId=()=>crypto.randomUUID()}={}){
  async function configuration(kind){
    const [local,session]=await Promise.all([chromeApi.storage.local.get('settings'),chromeApi.storage.session.get('aiCredential')]);
    const settings=local.settings,credential=session.aiCredential;
    if(!settings?.baseUrl||!credential?.key||credential.scope!==credentialScope(settings))throw notSent('请先在插件配置中保存本人 AI 服务和对应 API Key。');
    const model=kind==='image'?settings.imageModel:settings.textModel;
    if(!model)throw notSent('请先在插件配置中填写'+(kind==='image'?'图片':'文字')+'模型 ID。');
    const config={...settings,baseUrl:normalizeBaseUrl(settings.baseUrl),apiKey:credential.key,model};
    const serviceUrl=new URL(config.baseUrl),origin=serviceUrl.protocol+'//'+serviceUrl.hostname+'/*';
    if(!await chromeApi.permissions.contains({origins:[origin]}))throw Object.assign(notSent('AI 服务地址尚未授权，请在插件配置重新保存。'),{origins:[origin],code:'MISSING_PERMISSION'});
    return config;
  }
  async function referenceData(url,signal){
    if(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(url))return url;
    if(typeof url!=='string'||!url.startsWith('https:'))throw notSent('参考图缺少实际 HTTPS 地址。');
    const imageAddress=new URL(url),origin=imageAddress.protocol+'//'+imageAddress.hostname+'/*';
    if(!await chromeApi.permissions.contains({origins:[origin]}))throw Object.assign(notSent('参考图地址尚未授权。'),{origins:[origin],code:'MISSING_PERMISSION'});
    const response=await fetchImpl(url,{credentials:'omit',redirect:'error',signal});
    if(!response.ok)throw notSent('参考图下载失败（HTTP '+response.status+'）');
    const blob=await response.blob();if(!['image/png','image/jpeg','image/webp','image/gif'].includes(blob.type))throw notSent('参考图返回的内容不是支持的图片。');
    const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
    for(let offset=0;offset<bytes.length;offset+=32768)binary+=String.fromCharCode(...bytes.subarray(offset,offset+32768));
    return `data:${blob.type};base64,${btoa(binary)}`;
  }
  async function run(kind,input,bound,expectedConfig){
    const config=await configuration(kind);
    if(expectedConfig&&(credentialScope(config)!==credentialScope(expectedConfig)||config.apiKey!==expectedConfig.apiKey||config.model!==expectedConfig.model))throw notSent('AI 服务配置已变化，尚未发送的任务已停止。');
    await bound.verifyCurrent();
    const task={id:createId(),kind,workflow:input.workflow||'妙手'+(kind==='title'?'标题优化':'图片优化'),model:config.model,prompt:input.prompt,
      createdAt:Date.now(),status:'生成中',erpScope:bound.scope.accountScope??bound.context?.accountScope,sourceImages:input.sourceImages??[],erpProduct:input.product};
    let submitted=false;
    try{
      await saveTask(task);
      const signal=AbortSignal.timeout(120000),request={...input,signal};
      if(kind==='image'&&config.type==='gemini')request.images=await Promise.all(input.images.map(url=>referenceData(imageUrl(url),signal)));
      await bound.verifyCurrent();const current=await configuration(kind);
      if(credentialScope(current)!==credentialScope(config)||current.apiKey!==config.apiKey||current.model!==config.model)throw notSent('AI 服务配置已变化，本次尚未发送。');submitted=true;
      const result=await(kind==='image'?image(config,request):text(config,request));
      task.text=String(result.text??'');task.images=result.images??[];task.remoteId=result.id??'';task.status='已完成';
      if(kind==='image'&&Number.isInteger(input.count)&&task.images.length!==input.count)throw Object.assign(new Error('服务返回的实际图片数与请求不符，实际结果已保存在任务记录。'),{outcomeUnknown:true});
      await saveTask(task);await bound.verifyCurrent();return {...result,taskId:task.id};
    }catch(error){
      const status=Number(error.status),preflight=preflightCodes.has(error.code),rejected=status>=400&&status<500&&status!==408;
      const unknown=submitted&&!preflight&&!rejected&&(error.outcomeUnknown||error.scopeChanged||error.name==='AbortError'||error.name==='TimeoutError'||['TIMEOUT','ABORTED','NETWORK_ERROR','EMPTY_IMAGE'].includes(error.code)||status===408||status>=500||(!error.knownResult&&(!status||status<400)));
      task.status=unknown?'待核对':'生成失败';task.error=error.message;await saveTask(task).catch(()=>{});
      throw Object.assign(error,{taskId:task.id,requestNotSent:!submitted||preflight,outcomeUnknown:!!unknown,knownResult:!!error.knownResult||submitted&&!unknown&&!preflight});
    }
  }
  return {
    async generateText(input,bound){const result=await run('title',input,bound);return {text:String(result.text??''),taskId:result.taskId};},
    async generateTitle(input,bound){
      const prompt=input.enableCustomPrompt?input.customPrompt:await defaultTitlePrompt();
      const result=await run('title',{product:input.product,prompt:String(input.title),system:[prompt,`目标市场：${input.region}`,input.removeBrand?'移除品牌词。':'',
        '仅返回 JSON 对象，字段 t 为优化标题，zh 为中文意思。标题长度 25～255 个字符，不添加未提供的商品事实。'].filter(Boolean).join('\n')},bound);
      let value;try{value=JSON.parse(String(result.text??'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));}catch{}
      if(typeof value?.t!=='string'||typeof value?.zh!=='string')throw Object.assign(new Error('文字服务未返回 t / zh 格式，实际输出已保存在任务记录。'),{taskId:result.taskId,knownResult:true,outcomeUnknown:false});
      return {t:value.t,zh:value.zh,taskId:result.taskId};
    },
    async generateImage(input,bound){
      const result=await run('image',{...input,...(input.aspectRatio==='1:1'?{size:'1024x1024'}:{})},bound);
      if(!Array.isArray(result.images)||!result.images.length)throw Object.assign(new Error('图片服务未返回实际图片，请核对服务商记录。'),{taskId:result.taskId,outcomeUnknown:true});
      return {images:result.images,taskId:result.taskId};
    },
    async generateStudio({draft,product},bound){
      const page=await readStudioPage(),provider=await configuration('image'),snapshot=structuredClone(draft);
      snapshot.modelCode=provider.imageModel;
      let requests;
      if(SOURCE_STUDIO_SET_MODES.includes(snapshot.mode))requests=buildSourceStudioSetRequests(page,snapshot,{supportsCount:provider.type!=='gemini'});
      else{
        requests=buildStudioRequests(page,{mode:snapshot.mode,model:snapshot.modelCode,size:sourceStudioAspectSize(snapshot.aspectRatio),count:snapshot.count,
          country:snapshot.country,language:snapshot.language,description:snapshot.description,productCategory:snapshot.productCategory,options:snapshot.creativeOptions,
          images:snapshot.images.map(image=>image.url),styleReference:snapshot.styleReference?.url});
        if(provider.type==='gemini')requests=requests.flatMap(request=>Array.from({length:request.input.count},(_,index)=>({...request,input:{...request.input,count:1,prompt:request.input.prompt+`\n本次生成第 ${index+1}/${request.input.count} 张独立图片。`}})));
      }
      const images=[],taskIds=[];
      try{for(const request of requests){
        await bound.verifyCurrent();const result=await run('image',{...request.input,sourceImages:snapshot.images,product},bound,provider);
        images.push(...(result.images??[]));taskIds.push(result.taskId);
      }}catch(error){error.partialImages=images;error.completedTaskIds=taskIds;error.taskIds=[...new Set([...taskIds,error.taskId].filter(Boolean))];throw error;}
      return {images,taskIds};
    }
  };
}
