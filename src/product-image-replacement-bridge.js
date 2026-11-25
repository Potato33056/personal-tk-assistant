import {readAiHistoryTask} from './ai-history.js';
import {readSellerPageQuery} from './product-adapter.js';
import {fetchTitleRequestInPage} from './product-actions.js';
import {createProductImageReplacementAdapter,createProductImageReplacementRunner,PRODUCT_IMAGE_OPERATIONS} from './product-image-replacement-adapter.js';
import {createProductImageUploader,prepareProductReplacementImage} from './product-image-replacement-upload.js';
import {productReplacementSlots,targetOptionsForProduct,assertProductImageEditable} from './product-image-replacement-model.js';

const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const numericId=value=>typeof value==='string'&&/^\d+$/.test(value)&&/[1-9]/.test(value);
const resultKey=ref=>ref.taskId+':'+ref.resultIndex;
const storageKey=scope=>'product-image-replacement:v1:'+scope.region+':'+scope.sellerId;
const pendingMatches=(pending,token)=>object(token)&&pending.operationId===token.operationId&&pending.startedAt===token.startedAt;
function publicHttps(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&url.hostname.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)&&!/(?:^|\.)(?:localhost|local|internal|home\.arpa)\.?$/i.test(url.hostname)?url:null;}catch{return null;}}
function imageFromTask(task,ref){
  if(!task||task.id!==ref.taskId||task.kind!=='image'||task.status==='生成中')throw new Error('图片任务不存在或仍在生成，请重新打开任务记录');
  if(!Number.isInteger(ref.resultIndex)||ref.resultIndex<0||!Array.isArray(task.images)||ref.resultIndex>=task.images.length)throw new Error('生成结果序号已变化，请重新打开任务记录');
  const image=task.images[ref.resultIndex];if(!object(image)||typeof image.url!=='string'||!(/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(image.url)||publicHttps(image.url)))throw new Error('任务中没有可读取的实际图片');return image;
}
function checkedJobs(value){
  if(!Array.isArray(value)||!value.length)throw new Error('请选择要替换的生成结果');const seen=new Set();
  return value.map(job=>{if(!object(job)||!numericId(job.productId)||!Array.isArray(job.items)||!job.items.length)throw new Error('目标商品或生成结果引用无效');
    return {productId:job.productId,items:job.items.map(item=>{if(!object(item)||typeof item.taskId!=='string'||!item.taskId||!Number.isInteger(item.resultIndex)||item.resultIndex<0||!object(item.target))throw new Error('生成结果引用或目标位置无效');
      const key=resultKey(item);if(seen.has(key))throw new Error('同一生成结果只能安排一个目标，请重新选择');seen.add(key);
      const {kind,mode,index,imageId}=item.target;if(!['main','sale','detail'].includes(kind)||!['replace','append'].includes(mode)||!Number.isInteger(index)||index<0||mode==='replace'&&(typeof imageId!=='string'||!imageId)||mode==='append'&&kind!=='main')throw new Error('图片目标位置无效');
      return {taskId:item.taskId,resultIndex:item.resultIndex,target:{kind,mode,index,...(imageId?{imageId}:{})}};})};});
}
const cleanExpected=expected=>{if(!object(expected)||!numericId(expected.sellerId)||typeof expected.region!=='string'||!expected.region||!publicHttps(expected.origin))throw new Error('当前商家上下文无效');return {sellerId:expected.sellerId,region:expected.region,origin:new URL(expected.origin).origin};};

export function installProductImageReplacementBridge({bindAppScope,withProductWriteLock,invalidateProducts=async()=>{},chrome:api=globalThis.chrome,
  readTask=readAiHistoryTask,fetch:fetcher=globalThis.fetch,prepareImage=prepareProductReplacementImage,now=()=>Date.now(),createId=()=>crypto.randomUUID()}={}){
  const active=new Set(),inFlightIntents=new Map(),mutations=new Map();let disposed=false;
  const readState=async scope=>{const key=storageKey(scope),stored=(await api.storage.local.get(key))[key],orphan=object(stored?.pending)&&stored.pending.status==='submitting'&&!active.has(key);
    return {records:(Array.isArray(stored?.records)?stored.records:[]).map(record=>orphan&&record.status==='submitting'?{...record,status:'unknown'}:record),pending:object(stored?.pending)?orphan?{...stored.pending,status:'unknown'}:stored.pending:null};};
  const mutate=async(scope,operation)=>{const key=storageKey(scope),before=mutations.get(key)||Promise.resolve();const pending=before.catch(()=>{}).then(async()=>{const state=await readState(scope);await operation(state);await api.storage.local.set({[key]:state});return state;});
    mutations.set(key,pending);try{return await pending;}finally{if(mutations.get(key)===pending)mutations.delete(key);}};
  const execute=async(bound,func,args=[])=>{await bound.verifyCurrent();const results=await api.scripting.executeScript({target:bound.target,world:'MAIN',func,args});await bound.verifyCurrent();
    const item=results.find(item=>item.frameId===0&&(!bound.scope.documentId||!item.documentId||item.documentId===bound.scope.documentId));if(!item||item.error)throw new Error(item?.error?.message||'原商家文档已关闭或切换');return item.result;};
  const makeRuntime=async(bound,expected)=>{
    const scope=bound.scope,requiredOrigins=new Set(),assets=new Map(),references=new Map(),reported=new Map();let sentWrites=0,editMarker=null,editRefs=[],blockedPending=false,receiptPersistenceFailed=false;
    const assertScope=async requested=>{if(disposed)throw new Error('图片替换工具已关闭');if(blockedPending)throw new Error('上次图片替换结果仍待核对，后续替换已停止');if(requiredOrigins.size)throw new Error('实际图片服务权限尚未授予，后续替换已停止');if(requested.sellerId!==expected.sellerId||requested.region!==expected.region)throw new Error('图片目标店铺或地区不一致');await bound.verifyCurrent();};
    const requireOrigin=async urlValue=>{const url=publicHttps(urlValue);if(!url)throw Object.assign(new Error('图片服务返回的地址不是有效公开 HTTPS 地址'),{requestNotSent:true});const origin=url.origin+'/*';
      if(!await api.permissions.contains({origins:[origin]})){requiredOrigins.add(origin);throw Object.assign(new Error('需要授权实际图片服务地址：'+url.origin),{code:'PERMISSION_REQUIRED',origins:[origin],requestNotSent:true});}return url.href;};
    const secureFetch=async(url,options)=>{await assertScope(expected);const target=await requireOrigin(url);const response=await fetcher(target,{...options,redirect:'error'});await assertScope(expected);return response;};
    let pageQuery=null;try{pageQuery=await execute(bound,readSellerPageQuery,[scope.pageUrl]);}catch{/* Optional source query fields can be absent; scope is verified before every real call. */}
    const requestMerchant=async(operation,query,body)=>{
      const endpoint=PRODUCT_IMAGE_OPERATIONS[operation];if(!endpoint)throw Object.assign(new Error('图片接口操作无效'),{requestNotSent:true});
      try{await assertScope(expected);}catch(error){error.requestNotSent=true;throw error;}
      const url=new URL(endpoint.path,expected.origin),params=new URLSearchParams({locale:'zh-CN',language:'zh-CN',aid:'6556',app_name:'i18n_ecom_shop',device_platform:'web',oec_seller_id:expected.sellerId});
      if(pageQuery?.sellerId===expected.sellerId&&[expected.origin,new URL(scope.pageUrl).origin].includes(pageQuery.origin))for(const key of ['locale','language','aid','app_name','device_platform','cookie_enabled','screen_width','screen_height','browser_language','browser_platform','browser_name','browser_version','browser_online','timezone_name','fp'])if(typeof pageQuery.query?.[key]==='string')params.set(key,pageQuery.query[key]);
      for(const [key,value]of Object.entries(query||{}))params.set(key,String(value));url.search=params;
      if(operation==='updateProductImages'){
        if(!editRefs.length)throw Object.assign(new Error('缺少实际任务引用，未发送商品编辑'),{requestNotSent:true});
        const marker={operationId:createId(),startedAt:now(),productId:body.product_id,sellerId:expected.sellerId,region:expected.region,origin:expected.origin,tabId:scope.tabId,documentId:scope.documentId,contextEpoch:scope.epoch??scope.contextEpoch,
          refs:editRefs.map(ref=>({taskId:ref.taskId,resultIndex:ref.resultIndex,target:ref.target})),status:'submitting'};
        try{await mutate(expected,state=>{if(state.pending)throw new Error('上次图片替换仍待核对，请先核验商品后处理记录');state.pending=marker;for(const ref of editRefs)mergeRecord(state,compact(ref,'submitting',undefined,assets.get(resultKey(ref)),marker));});}
        catch(error){error.requestNotSent=true;throw error;}
        editMarker=marker;
        try{await assertScope(expected);}catch(error){await mutate(expected,state=>{if(state.pending&&pendingMatches(state.pending,marker))state.pending=null;});editMarker=null;error.requestNotSent=true;throw error;}
        sentWrites++;
      }
      const response=await execute(bound,fetchTitleRequestInPage,[scope.pageUrl,url.href,expected.region.replace(/^LOCAL-/,''),endpoint.method==='GET'?null:JSON.stringify(body)]);
      if(!response)throw new Error('原商家页面已切换，商品请求结果未确认');return response;
    };
    const compact=(ref,status,message,asset,marker)=>({id:resultKey(ref),taskId:ref.taskId,resultIndex:ref.resultIndex,groupId:ref.groupId,productId:ref.productId,sellerId:expected.sellerId,region:expected.region,target:{...ref.target},status,updatedAt:now(),
      ...(message?{message}:{}),...(asset?{asset:{uri:asset.uri,url:asset.url,width:asset.width,height:asset.height}}:{}),...(marker?{operationId:marker.operationId,startedAt:marker.startedAt}:{}),...(publicHttps(ref.resultUrl)?{resultUrl:ref.resultUrl}:{})});
    const mergeRecord=(state,record)=>{const index=state.records.findIndex(item=>item.id===record.id);if(index<0)state.records.push(record);else state.records[index]={...state.records[index],...record};};
    const adapter=createProductImageReplacementAdapter({requestMerchant,assertScope,invalidate:(id)=>invalidateProducts([id],expected)});
    const uploader=createProductImageUploader({requestMerchant,assertScope,prepareImage,fetch:secureFetch,now,readImage:async candidate=>{
      const ref=references.get(candidate.refKey);if(!ref||candidate.url!==ref.resultUrl)throw new Error('图片任务引用已变化，未读取其他地址');await assertScope(expected);
      const image=imageFromTask(await readTask(ref.taskId),ref);if(image.url!==ref.resultUrl)throw new Error('生成结果已变化，请重新选择');
      const inline=image.url.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/i);if(inline)return {mimeType:inline[1],base64:inline[2]};
      const response=await secureFetch(image.url,{credentials:'omit',signal:AbortSignal.timeout(120000)});if(!response.ok)throw new Error('读取实际生成图片失败：'+response.status);return {bytes:new Uint8Array(await response.arrayBuffer()),mimeType:response.headers.get('content-type')?.split(';')[0]||image.mimeType||''};
    }});
    const submit=async inputJobs=>{
      const canonical=[],urls=new Map();
      for(const inputJob of inputJobs){
        const snapshot=await adapter.readSnapshot(inputJob.productId,expected);assertProductImageEditable(snapshot.product,snapshot.schema);const options=targetOptionsForProduct(productReplacementSlots(snapshot.product),snapshot.product.images.length),used=new Set();let appendCount=0;
        const job={productId:inputJob.productId,productName:snapshot.product.product_name,sellerId:expected.sellerId,region:expected.region,items:[]};
        for(const input of inputJob.items){
          const task=await readTask(input.taskId),image=imageFromTask(task,input),target=input.target.mode==='append'?options.find(target=>target.kind==='main'&&target.mode==='append'):options.find(target=>target.mode==='replace'&&target.kind===input.target.kind&&target.imageId===input.target.imageId);
          if(!target)throw new Error('目标图片已变化，请重新读取并选择位置');if(target.mode==='append')appendCount++;else {const key=target.kind+':'+target.imageId;if(used.has(key))throw new Error('同一个位置安排了多张结果');used.add(key);}
          const ref={taskId:task.id,resultIndex:input.resultIndex,groupId:typeof task.groupId==='string'&&task.groupId||task.id,productId:job.productId,resultUrl:image.url,target:{kind:target.kind,mode:target.mode,index:target.index,...(target.imageId?{imageId:target.imageId}:{}),label:target.label}};
          references.set(resultKey(ref),ref);if(!urls.has(image.url))urls.set(image.url,[]);urls.get(image.url).push(ref);
          job.items.push({groupId:ref.groupId,sourceId:task.id,resultIndex:ref.resultIndex,resultUrl:ref.resultUrl,target:ref.target});
        }
        if(snapshot.product.images.length+appendCount>9)throw new Error('新增主图后超过 9 张上限，请改为覆盖已有主图');canonical.push(job);
      }
      const runner=createProductImageReplacementRunner({assertScope,now,upload:async candidate=>{const ref=urls.get(candidate.url)?.shift();if(!ref)throw new Error('缺少实际生成图片引用');const asset=await uploader.upload({...candidate,refKey:resultKey(ref)},expected);assets.set(resultKey(ref),asset);return asset;},
        update:async(id,changes)=>{
          editMarker=null;editRefs=[...references.values()].filter(ref=>ref.productId===id&&assets.has(resultKey(ref)));
          if(requiredOrigins.size)return {code:-1,msg:'实际上传地址权限未授予，商品编辑尚未发送',outcomeUnknown:false};
          const result=await adapter.update(id,changes,expected);
          if(editMarker){const marker=editMarker;
            try{await mutate(expected,state=>{
              if(!state.pending||!pendingMatches(state.pending,marker))throw new Error('图片核对记录已变化');
              const unknown=result.outcomeUnknown===true,status=result.code===0?result.data.status:unknown?'unknown':result.verificationRequired?'verification_required':'failed';
              for(const ref of editRefs)mergeRecord(state,{...compact(ref,status,result.msg,assets.get(resultKey(ref)),marker),...(result.data?.verification?{verification:result.data.verification}:{}),...(result.data?.verificationMessage?{verificationMessage:result.data.verificationMessage}:{})});
              if(unknown)state.pending={...marker,status:'unknown',message:result.msg||'商品图片替换结果未确认'};else state.pending=null;
            });if(result.outcomeUnknown)blockedPending=true;}catch{blockedPending=true;receiptPersistenceFailed=true;return {code:-1,msg:'商品编辑可能已提交，但本地回执保存失败；请核对商家商品图片，勿重复提交',outcomeUnknown:true};}
          }
          return result;
        },saveRecords:async records=>{for(const record of records){const ref=references.get(record.sourceId+':'+record.resultIndex);if(!ref)continue;reported.set(resultKey(ref),{...compact(ref,record.status,record.message,assets.get(resultKey(ref))),...(record.verification?{verification:record.verification}:{})});}
          try{await mutate(expected,state=>{for(const record of records){const ref=references.get(record.sourceId+':'+record.resultIndex);if(!ref)continue;const prior=state.records.find(item=>item.id===resultKey(ref));
          // A durable unknown marker dominates the queue's secondary status/error record.
          if(prior?.status==='unknown'&&record.status!=='submitting')continue;
          mergeRecord(state,{...compact(ref,record.status,record.message,assets.get(resultKey(ref))),...(record.verification?{verification:record.verification}:{})});}});}catch(error){receiptPersistenceFailed=true;throw error;}}});
      runner.enqueue(canonical);await runner.whenIdle();await bound.verifyCurrent();const state=await readState(expected);for(const record of reported.values())if(!state.records.some(prior=>prior.id===record.id&&prior.status==='unknown'&&record.status!=='submitting'))mergeRecord(state,record);if(blockedPending&&state.pending)state.pending={...state.pending,status:'unknown'};
      return {...state,origins:[...requiredOrigins],requestNotSent:sentWrites===0,submittedProducts:sentWrites,...(receiptPersistenceFailed?{receiptPersistenceFailed:true}:{}),...(requiredOrigins.size?{code:'PERMISSION_REQUIRED',message:'需要授权实际图片服务地址，商品编辑尚未发送的任务可以继续'}:{})};
    };
    return {adapter,submit};
  };
  const listener=(message,sender,respond)=>{
    if(message?.type!=='PRODUCT_IMAGE_REPLACEMENT')return false;
    void(async()=>{
      const app=new URL(api.runtime.getURL('app.html'));let actual;try{actual=new URL(sender.url);}catch{}
      if(disposed||sender.id!==api.runtime.id||!actual||actual.protocol!==app.protocol||actual.host!==app.host||actual.pathname!==app.pathname||!Number.isInteger(sender.tab?.id)||!Number.isSafeInteger(message.contextEpoch)||message.contextEpoch<0)throw new Error('商品图片替换来源无效');
      const action=message.action;if(!['snapshot','detail','submit','state','ack'].includes(action))throw new Error('商品图片替换操作无效');const options=object(message.options)?message.options:{},expected=cleanExpected(options.expected),bound=await bindAppScope(sender,message.contextEpoch,expected);
      if(bound.scope.sellerId!==expected.sellerId||bound.scope.region!==expected.region||bound.scope.origin!==expected.origin||(bound.scope.epoch??bound.scope.contextEpoch)!==message.contextEpoch||bound.scope.tabId!==sender.tab.id)throw new Error('商家上下文已变化');await bound.verifyCurrent();
      const key=storageKey(expected);
      if(action==='state'){const state=await readState(expected);await bound.assertCurrent();return {...state,running:[...inFlightIntents.values()].includes(key)};}
      if(action==='ack')return withProductWriteLock(expected,async()=>{await bound.verifyCurrent();if([...inFlightIntents.values()].includes(key))throw new Error('请等待当前图片替换完成');return mutate(expected,state=>{
        if(!state.pending||!pendingMatches(state.pending,options.pendingToken))throw new Error('待核对记录已更新，请重新读取并核验');for(const record of state.records)if(record.operationId===state.pending.operationId&&['unknown','submitting'].includes(record.status))record.acknowledgedAt=now();state.pending=null;});});
      const runtime=await makeRuntime(bound,expected);
      if(action==='snapshot'||action==='detail'){if(!numericId(options.productId))throw new Error('商品 ID 无效');return runtime.adapter[action==='snapshot'?'readSnapshot':'readDetail'](options.productId,expected);}
      const jobs=checkedJobs(options.jobs??(options.refs?[{productId:options.productId,items:options.refs}]:undefined));
      const intent=JSON.stringify([key,jobs.map(job=>({...job,items:[...job.items].sort((a,b)=>resultKey(a).localeCompare(resultKey(b)))})).sort((a,b)=>a.productId.localeCompare(b.productId))]);
      if(inFlightIntents.has(intent))throw new Error('相同图片替换任务正在处理，请等待当前操作完成');inFlightIntents.set(intent,key);
      try{return await withProductWriteLock(expected,async()=>{await bound.verifyCurrent();const state=await readState(expected);if(state.pending)return {...state,blocked:true,requestNotSent:true,message:'上次图片替换仍待核对，请先核验商家商品图片'};active.add(key);
        try{return await runtime.submit(jobs);}finally{active.delete(key);}});}finally{inFlightIntents.delete(intent);}
    })().then(data=>respond(data?.code==='PERMISSION_REQUIRED'&&data.requestNotSent?{ok:false,error:data.message,code:data.code,origins:data.origins,requestNotSent:true,scopeChanged:false,data}:{ok:true,data}),error=>respond({ok:false,error:error.message||String(error),scopeChanged:error.scopeChanged===true,...(error.code?{code:error.code}:{}),...(error.origins?{origins:error.origins}:{}),...(error.requestNotSent?{requestNotSent:true}:{})}));return true;
  };
  api.runtime.onMessage.addListener(listener);return ()=>{disposed=true;api.runtime.onMessage.removeListener(listener);};
}
