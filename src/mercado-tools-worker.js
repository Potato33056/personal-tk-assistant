import {normalizeMercadoConfig,mercadoPageBody,mercadoCapturedParams,mercadoAlreadySaved,trimMercadoTitle,buildMercadoSaveBody,MERCADO_DEFAULT_AI_TITLE_PROMPT,MERCADO_DEFAULT_AI_DESC_PROMPT} from './mercado-tools-model.js';
export const emptyMercadoState=()=>({cache:{},pending:{}});
const pool=async(values,count,operation)=>{let cursor=0,failure;await Promise.all(Array.from({length:Math.min(count,values.length)},async()=>{for(;;){if(failure)return;const index=cursor++;if(index>=values.length)return;try{await operation(values[index]);}catch(error){failure||=error;return;}}}));if(failure)throw failure;};
const sourceId=item=>String(item?.sourceItemId??'').trim();
const unknownError=error=>error.requestNotSent!==true&&error.knownResult!==true&&error.outcomeUnknown!==false;
export function createMercadoToolsWorker({getState,mutateState,request,generateText,readTask,verifyCurrent,publish=()=>{},now=()=>Date.now(),createId=()=>crypto.randomUUID()}={}){
  const progress={running:false,pageNo:0,total:0,processed:0,success:0,failed:0,pending:0,phase:'',message:''},logs=[],errors=new Map();let stop=false,stopReason='';
  const emit=async()=>publish({progress:{...progress},logs:[...logs],errors:[...errors.values()]});
  const log=async(level,msg)=>{logs.push({ts:now(),level,msg});if(logs.length>200)logs.splice(0,logs.length-200);await emit();};
  const merge=async(id,value)=>mutateState(state=>{state.cache[id]={...(state.cache[id]||{}),...value};});
  const mark=async(id,kind,field)=>{const marker={operationId:createId(),startedAt:now(),detailId:id,kind,...(field?{field}:{}),status:'submitting'};try{await mutateState(state=>{state.pending[marker.operationId]=marker;});}catch(error){error.requestNotSent=true;throw error;}return marker;};
  const clear=async marker=>mutateState(state=>{delete state.pending[marker.operationId];});
  const fail=async(id,item,value)=>{errors.set(id,{itemKey:id,sourceItemId:sourceId(item),...errors.get(id),...value});progress.failed=errors.size;await emit();};
  const knownScope=async()=>{try{await verifyCurrent();}catch(error){error.requestNotSent=true;throw error;}};
  const hasPending=async id=>Object.values((await getState()).pending).some(marker=>marker.detailId===id);
  const actualLocalText=async(marker,accountScope)=>{
    if(!marker.taskId||typeof readTask!=='function')return '';const task=await readTask(marker.taskId);
    return task&&task.status==='已完成'&&task.erpScope===accountScope&&task.erpProduct?.source==='mercadolibre'&&task.erpProduct?.id===marker.detailId&&task.erpProduct?.field===marker.field&&typeof task.text==='string'&&task.text.trim()?task.text:'';
  };
  const optimize=async(item,config,bound)=>{
    if(stop)return;const id=String(item?.collectBoxDetailId??item?.detailId??''),originalTitle=String(item?.title??'').trim(),originalDesc=String(item?.notes??'').trim();
    if(!originalTitle){await fail(id,item,{oldTitle:'',optimizedTitle:'',reasonTitle:'empty-title'});await log('warn','['+sourceId(item)+'] 原标题为空，跳过');return;}
    if(!originalDesc){await fail(id,item,{oldDesc:'',optimizedDesc:'',reasonDesc:'empty-desc'});await log('warn','['+sourceId(item)+'] 原描述为空，跳过');return;}
    // Only a real local task result can settle a previous paid result; no author-task recovery is invented.
    const prior=(await getState()).pending;
    for(const marker of Object.values(prior).filter(marker=>marker.detailId===id&&marker.kind==='ai')){
      const text=await actualLocalText(marker,bound.scope.accountScope);if(!text)continue;
      await merge(id,marker.field==='title'?{optimizedTitle:trimMercadoTitle(text,60),titleTaskId:marker.taskId}:{optimizedDesc:text,descTaskId:marker.taskId});await clear(marker);
    }
    if(await hasPending(id)){progress.pending++;await log('warn','['+sourceId(item)+'] 上次操作仍待核对，已跳过；请核验实际任务或采集箱后再决定重试');return;}
    let cache=(await getState()).cache[id]||{},title=cache.optimizedTitle,desc=cache.optimizedDesc;
    for(const field of ['title','description']){
      if(field==='title'?title:desc)continue;let marker,completedTaskId;
      try{
        await knownScope();marker=await mark(id,'ai',field);await knownScope();
        const result=await generateText({prompt:field==='title'?originalTitle:item.notes?.slice(0,500),system:field==='title'?(config.customPrompt||MERCADO_DEFAULT_AI_TITLE_PROMPT):(config.customDescPrompt||MERCADO_DEFAULT_AI_DESC_PROMPT),
          product:{source:'mercadolibre',id,sourceItemId:sourceId(item),field,operationId:marker.operationId},workflow:'美客多'+(field==='title'?'标题':'描述')+'优化'},bound);
        completedTaskId=result?.taskId;const text=typeof result?.text==='string'?result.text:'';if(!text.trim())throw Object.assign(new Error('AI返回空内容'),{knownResult:true,outcomeUnknown:false});
        if(field==='title'){title=trimMercadoTitle(text,60);if(!title)throw Object.assign(new Error('AI标题截断后为空'),{knownResult:true,outcomeUnknown:false});await merge(id,{id,originalTitle,optimizedTitle:title,titleTimestamp:now(),titleTaskId:result.taskId,titlePromptType:'own'});}
        else {desc=text;await merge(id,{id,optimizedDesc:desc,descTimestamp:now(),descTaskId:result.taskId,descPromptType:'own'});}
        await clear(marker);await log('success','['+sourceId(item)+'] AI'+(field==='title'?'标题':'描述')+'优化成功');
      }catch(error){
        if(marker){if(unknownError(error))await mutateState(state=>{state.pending[marker.operationId]={...marker,status:'unknown',message:error.message,...(error.taskId||completedTaskId?{taskId:error.taskId||completedTaskId}:{})};});else await clear(marker);}
        if(unknownError(error)){progress.pending++;await log('warn','['+sourceId(item)+'] '+(field==='title'?'标题':'描述')+'结果待核对：'+error.message+'；请查看本人AI任务记录');}
        else {await fail(id,item,field==='title'?{oldTitle:originalTitle,optimizedTitle:'',reasonTitle:error.message}:{oldDesc:originalDesc,optimizedDesc:'',reasonDesc:error.message});await log('error','['+sourceId(item)+'] AI失败：'+error.message);}
        if(error.scopeChanged||error.requestNotSent||[401,403,429].includes(Number(error.status))){stop=true;stopReason=error.message;}return;
      }
    }
    let marker;try{
      await knownScope();let rules={productAttributeRules:{}};try{const current=await request('detail',new URLSearchParams({detailId:id}).toString());if(current.result==='success')rules=current;}catch(error){if(error.scopeChanged||error.requestNotSent)throw error;}
      const body=buildMercadoSaveBody(item,rules,title,desc,config);await knownScope();marker=await mark(id,'save');await knownScope();const result=await request('save',body);
      if(result?.result!=='success'){
        if(typeof result?.result==='string'&&result.result)throw Object.assign(new Error(result.reason||'保存失败'),{knownResult:true,outcomeUnknown:false});throw new Error('保存响应无法确认，请核验采集箱商品信息');
      }
      await merge(id,{id,sourceItemId:sourceId(item),saveStatus:'success',saveErrorMsg:'',saveTimestamp:now(),mercadoBrandName:config.mercadoBrandName,mercadoForceBrand:config.mercadoForceBrand});await clear(marker);
      errors.delete(id);progress.failed=errors.size;progress.processed++;progress.success++;await log('success','['+sourceId(item)+'] 商品编辑成功，保存成功');
    }catch(error){
      const unknown=!!marker&&unknownError(error);if(marker){if(unknown)await mutateState(state=>{state.pending[marker.operationId]={...marker,status:'unknown',message:error.message};});else await clear(marker);}
      await merge(id,{id,sourceItemId:sourceId(item),saveStatus:unknown?'unknown':'failed',saveErrorMsg:error.message,mercadoBrandName:config.mercadoBrandName,mercadoForceBrand:config.mercadoForceBrand});
      await fail(id,item,{oldTitle:originalTitle,optimizedTitle:title,reason:error.message});if(unknown)progress.pending++;await log(unknown?'warn':'error','['+sourceId(item)+'] 保存'+(unknown?'结果待核对':'失败')+'：'+error.message);
      if(unknown||error.scopeChanged){stop=true;stopReason=error.message;}
    }
  };
  return {getSnapshot:()=>({progress:{...progress},logs:[...logs],errors:[...errors.values()]}),stop(){stop=true;return {stopping:true,message:'已触发停止，等待当前信息保存完成...'};},clearLogs(){logs.length=0;void emit();},
    async refresh(capture){const params=mercadoCapturedParams(capture.body);if(!params)throw new Error('请先触发采集箱搜索或翻页');const payload=await request('list',params.toString(),capture.headers),data=payload.data??payload;return {total:Number.isFinite(Number(data.total))?Number(data.total):null,captured:true};},
    async run({capture,config:input,bound,initialStopped=false}){
      stop=initialStopped;stopReason='';Object.assign(progress,{running:true,pageNo:0,total:0,processed:0,success:0,failed:0,pending:0,phase:'获取列表数据',message:'准备开始...'});logs.length=0;errors.clear();const config=normalizeMercadoConfig(input);await log('info','开始优化任务，已清空历史日志');
      try{for(let pageNo=1;;pageNo++){
        if(stop)break;Object.assign(progress,{pageNo,phase:'获取列表数据',message:'拉取列表：第 '+pageNo+' 页'});await emit();
        const payload=await request('list',mercadoPageBody(capture,pageNo),capture.headers),data=payload.data??payload,list=Array.isArray(data.detailList)?data.detailList:[];
        if(Number.isFinite(Number(data.total)))progress.total=Number(data.total);if(!list.length){progress.message='第 '+pageNo+' 页无数据，全部完成。';break;}
        const ids=list.map(item=>String(item.collectBoxDetailId??'')).filter(Boolean),details=[];if(!ids.length)break;const state=await getState(),needed=[];
        for(const id of ids){if(mercadoAlreadySaved(state.cache[id],config)){progress.processed++;progress.success++;await log('success','['+id.slice(-8)+'] 商品已优化，跳过');}else needed.push(id);}
        if(stop)break;progress.phase='获取信息';progress.message='获取信息：第 '+pageNo+' 页';await emit();
        await pool(needed,3,async id=>{if(stop)return;try{const value=await request('detail',new URLSearchParams({detailId:id}).toString());if(value.siteCollectItemInfo){const actual=String(value.siteCollectItemInfo.collectBoxDetailId??value.siteCollectItemInfo.detailId??'');if(actual!==id)throw new Error('ERP返回的实际商品ID不匹配，未进行优化');details.push(value.siteCollectItemInfo);}}catch(error){if(error.scopeChanged){stop=true;stopReason=error.message;}await log('error','['+id.slice(-8)+'] 获取信息失败：'+error.message);}});
        if(stop)break;if(!details.length)continue;progress.phase='AI优化+保存';progress.message='AI优化+保存：第 '+pageNo+' 页';await emit();await pool(details,3,item=>optimize(item,config,bound));
      }}catch(error){stop=true;stopReason=error.message;await log('error',error.message);}
      finally{progress.running=false;progress.phase='';progress.failed=errors.size;progress.message=(stop?'已停止':'全部完成')+(progress.failed?'（'+progress.failed+'个操作失败，已缓存成功的优化文本）':'')+(progress.pending?'，'+progress.pending+'个结果待核对':'')+(stopReason?'：'+stopReason:'');await log(stop||progress.failed||progress.pending?'warn':'success',progress.message);}
      return this.getSnapshot();
    }};
}
