import {readQualificationPageInPage} from './qualification-tools.js';
import {MERCHANT_EDITOR_DEFAULTS,merchantEditorPendingStorageKey} from './merchant-editor-tools.js';
import {readNativeProductConfig} from './native-product-tools.js';
const ticketKey=tabId=>'merchant-editor-intent:'+tabId;
const pendingKey=merchantEditorPendingStorageKey;
const invalid=message=>Object.assign(new Error(message),{requestNotSent:true,outcomeUnknown:false});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sameScope=(a,b)=>a?.sellerId===b?.sellerId&&a?.region===b?.region&&a?.origin===b?.origin;
const sameEditorProduct=(url,ticket)=>{try{const target=new URL(url),front=new URL(ticket.source.pageUrl);return !target.username&&!target.password&&target.origin===front.origin&&target.pathname.match(/^\/product\/(?:local\/)?edit\/(\d+)\/?$/)?.[1]===ticket.productId;}catch{return false;}};
const tokenOf=value=>{if(typeof value==='object')return value?.operationId;try{return JSON.parse(value)?.operationId;}catch{return value;}};
const cleanConfig=value=>{
  const config={...MERCHANT_EDITOR_DEFAULTS};
  for(const key of ['isAiTitle','nativeAi','closeSizeTable','removeBrand','enableCustomPrompt','smartFilter','autoSelect'])if(typeof value?.[key]==='boolean')config[key]=value[key];
  // Source origin dropdown allows custom text; it is not a closed country enum.
  for(const key of ['originPreset','customPrompt','titlePreviewTaskId'])if(typeof value?.[key]==='string')config[key]=value[key];
  return config;
};
const sourceKey=scope=>JSON.stringify([scope.tabId,scope.documentId,scope.epoch,scope.pageUrl]);
export function installQualificationToolsBridge({bindMerchantTool,assertOfficialSeller=async()=>{},chromeApi=globalThis.chrome,
  withMerchantWrite=async(_expected,operation)=>operation(),resolveTitle,wait=sleep,timeoutMs=120000}={}){
  const jobs=new Map(),groups=new Map(),locks=new Set(),settleTails=new Map(),editorTails=new Map();
  const storage=chromeApi.storage.local,session=chromeApi.storage.session;
  const prefs=async()=>cleanConfig((await readNativeProductConfig(storage)).raw);
  const pending=async expected=>(await storage.get(pendingKey(expected)))[pendingKey(expected)]??null;
  async function savePending(ticket,kind='update',message){
    const marker={operationId:ticket.token,productId:ticket.productId,tabId:ticket.tabId,url:ticket.url,expected:ticket.expected,kind,startedAt:Date.now(),...(ticket.callerRequestId?{callerRequestId:ticket.callerRequestId}:{}),...(message?{message}:{})};
    await storage.set({[pendingKey(ticket.expected)]:marker});return marker;
  }
  async function clearOwnClaim(ticket,kind){const marker=await pending(ticket.expected);if(marker?.operationId===ticket.token&&marker.kind===kind)await storage.remove(pendingKey(ticket.expected));}
  async function verifySource(ticket){
    const target={tabId:ticket.source.tabId,...(ticket.source.documentId?{documentIds:[ticket.source.documentId]}:{frameIds:[0]})};
    const [result]=await chromeApi.scripting.executeScript({target,world:'MAIN',func:url=>location.href===url,args:[ticket.source.pageUrl]});
    if(result?.result!==true)throw Object.assign(invalid('原商品页面已切换，请核对刚才的优化结果。'),{scopeChanged:true});
    await assertOfficialSeller(ticket.source.pageUrl,ticket.expected);
  }
  async function editorBound(message,sender,{claim=false}={}){
    const ticket=(await session.get(ticketKey(sender.tab?.id)))[ticketKey(sender.tab?.id)];
    if(!ticket||ticket.tabId!==sender.tab?.id||sender.frameId!==0||!claim&&ticket.token!==message.token)throw invalid('当前编辑页没有已注册的优化任务。');
    if(ticket.status==='done'&&!claim&&message.type!=='MERCHANT_EDITOR_RESULT')throw invalid('此编辑任务已经结束，不能重复提交。');
    const bound=await bindMerchantTool(sender,message.contextEpoch,'edit',ticket.expected);await bound.verifyCurrent();
    if(claim&&ticket.status==='ready'?!sameEditorProduct(bound.scope.pageUrl,ticket):bound.scope.pageUrl!==ticket.url)throw invalid('当前编辑页没有已注册的优化任务。');
    if(!claim&&(ticket.documentId!==sender.documentId||ticket.epoch!==bound.scope.epoch))throw Object.assign(invalid('原编辑文档已变化，不能继续旧任务。'),{scopeChanged:true});
    if(ticket.status!=='done')await verifySource(ticket);
    return {ticket,bound};
  }
  function deliver(tabId,result){const job=jobs.get(tabId);if(!job)return;clearTimeout(job.timer);jobs.delete(tabId);job.resolve(result);}
  function settle(ticket,result){
    const previous=settleTails.get(ticket.token)??Promise.resolve();
    const task=previous.catch(()=>{}).then(()=>settleResult(ticket,result));settleTails.set(ticket.token,task);
    void task.finally(()=>{if(settleTails.get(ticket.token)===task)settleTails.delete(ticket.token);}).catch(()=>{});return task;
  }
  async function settleResult(ticket,result){
    const stored=(await session.get(ticketKey(ticket.tabId)))[ticketKey(ticket.tabId)];
    if(stored?.status==='done'&&stored.result)return stored.result;
    const key=pendingKey(ticket.expected),marker=await pending(ticket.expected);
    if(result.status==='success'&&(!result.submitted||!marker||marker.operationId!==ticket.token))throw invalid('商品更新缺少已保存的提交回执。');
    if(marker&&marker.operationId!==ticket.token)throw invalid('商品更新回执已变化，请先核对当前操作。');
    let actual=result;
    if(result.status==='pending'||marker&&result.status!=='success')actual={...result,status:'pending',pending:marker??await savePending(ticket,result.submitted?'update':'title',result.message)};
    try{await session.set({[ticketKey(ticket.tabId)]:{...ticket,status:'done',result:actual}});}
    catch{
      // Never release a native-write claim just because the terminal ticket could not be saved.
      actual={...result,status:'pending',pending:marker??await savePending(ticket,result.submitted?'update':'title').catch(()=>null),message:'商品编辑结果未能保存，请先核对当前商品。'};
      deliver(ticket.tabId,actual);return actual;
    }
    if(result.status==='success'){
      try{await storage.remove(key);}catch{actual={...result,status:'pending',pending:marker,message:'商品更新已完成，但本地回执未能移除，请先核对。'};await session.set({[ticketKey(ticket.tabId)]:{...ticket,status:'done',result:actual}}).catch(()=>{});}
    }
    deliver(ticket.tabId,actual);
    if(actual.status==='success'||actual.status==='failure'||actual.status==='stopped')setTimeout(()=>{void chromeApi.tabs.remove(ticket.tabId).catch(()=>{});},0);
    return actual;
  }
  const removed=tabId=>{void(async()=>{
    if(!jobs.has(tabId))return;const ticket=(await session.get(ticketKey(tabId)))[ticketKey(tabId)];if(!ticket)return;
    const result=ticket.status==='claimed'?{status:'pending',submitted:false,message:'编辑页已关闭，操作结果待确认。'}:{status:'failure',submitted:false,message:'编辑页在执行前已关闭。'};
    await settle(ticket,result);
  })().catch(()=>{deliver(tabId,{status:'pending',submitted:false,message:'编辑页结果未确认。'});});};
  chromeApi.tabs.onRemoved.addListener(removed);
  async function openOne(productId,config,previewTitle,bound,group){
    await bound.verifyCurrent();
    const url=new URL('/product/edit/'+productId,bound.scope.pageUrl).href;
    const tab=await chromeApi.tabs.create({active:false,openerTabId:bound.scope.tabId});
    const ticket={token:crypto.randomUUID(),tabId:tab.id,productId,url,expected:bound.context,config,titleRegion:group.titleRegion,...(group.callerRequestId?{callerRequestId:group.callerRequestId}:{}),source:{...bound.scope},status:'ready',
      ...(typeof previewTitle==='string'?{previewTitle}:{}),createdAt:Date.now()};
    let resolve;const promise=new Promise(done=>{resolve=done;});
    const timer=setTimeout(()=>{
      const step=jobs.get(tab.id)?.step;
      const message=`编辑页超过 ${timeoutMs/1000} 秒没有完成`+(step?`，停在「${step}」`:'');
      void settle(ticket,{status:'pending',submitted:false,message}).catch(()=>deliver(tab.id,{status:'pending',submitted:false,message}));
    },timeoutMs);
    jobs.set(tab.id,{resolve,timer,group,token:ticket.token});group.tabs.add(tab.id);
    try{await session.set({[ticketKey(tab.id)]:ticket});await bound.verifyCurrent();
      if(group.stopped){await settle(ticket,{status:'stopped',submitted:false,message:'已结束优化。'});return {tabId:tab.id,promise};}
      await chromeApi.tabs.update(tab.id,{url,active:true});}
    catch(error){clearTimeout(timer);jobs.delete(tab.id);await session.remove(ticketKey(tab.id)).catch(()=>{});await chromeApi.tabs.remove(tab.id).catch(()=>{});throw error;}
    return {tabId:tab.id,promise};
  }
  async function enqueueOfficialEditor({productIds,config,previewTitles={},titleRegion,callerRequestId,persistConfig=false,waitForResult=true}={},bound){
    if(!Array.isArray(productIds)||productIds.some(id=>typeof id!=='string'||!/^\d+$/.test(id)))throw invalid('商品ID无效，请重新读取。');
    const ids=[...new Set(productIds)];await bound.verifyCurrent();
    const key=pendingKey(bound.context);if(locks.has(key))throw invalid('当前店铺正在优化商品，请等待当前操作完成。');
    locks.add(key);let previous;
    try{previous=await pending(bound.context);}catch(error){locks.delete(key);throw error;}
    if(previous){locks.delete(key);return {successCount:0,failCount:0,pendingCount:1,succeededIds:[],pending:previous,stop:true};}
    const owner=sourceKey(bound.scope),group={tabs:new Set(),stopped:false,expected:bound.context,...(typeof callerRequestId==='string'&&callerRequestId?{callerRequestId}:{})};groups.set(owner,group);
    const task=Promise.resolve().then(()=>withMerchantWrite(bound.context,async()=>{
      const summary={successCount:0,failCount:0,pendingCount:0,succeededIds:[],stop:false};
      try{
        const {key:configKey,raw:saved}=await readNativeProductConfig(storage),settings=cleanConfig({...saved,...config});
        if(persistConfig){delete settings.titlePreviewTaskId;const next={...saved,...settings};delete next.titlePreviewTaskId;await bound.verifyCurrent();await storage.set({[configKey]:next});await bound.verifyCurrent();}
        const savedRegion=(await storage.get('ai_title_region_key')).ai_title_region_key;
        group.titleRegion=String(titleRegion??savedRegion??bound.context.region).trim().replace('LOCAL-','')||bound.context.region;
        for(const id of ids){
          if(group.stopped){summary.stop=true;break;}await bound.verifyCurrent();
          const item=await openOne(id,settings,previewTitles[id],bound,group);
          const result=await item.promise;group.tabs.delete(item.tabId);
          if(result.status==='success'){summary.successCount++;summary.succeededIds.push(id);}
          else if(result.status==='failure'){
            summary.failCount++;
            if(result.message)(summary.failed??=[]).push({id,reason:result.message});
          }
          else if(result.status==='pending'){summary.pendingCount++;summary.pending=result.pending??await pending(bound.context);summary.message=result.message;summary.stop=true;break;}
          else{summary.stop=true;break;}
          if(result.scopeChanged){summary.stop=true;break;}
          await wait(800);
        }
        return summary;
      }finally{if(groups.get(owner)===group)groups.delete(owner);}
    })).finally(()=>{if(groups.get(owner)===group)groups.delete(owner);locks.delete(key);});
    if(waitForResult)return task;
    void task.catch(()=>{});return {queued:true};
  }
  async function stopGroup(bound){
    const group=groups.get(sourceKey(bound.scope));if(!group)return null;group.stopped=true;
    for(const tabId of group.tabs)await serialEditor(tabId,async()=>{const ticket=(await session.get(ticketKey(tabId)))[ticketKey(tabId)];if(!ticket)return;const marker=await pending(ticket.expected),uncertain=marker?.operationId===ticket.token;
      await settle(ticket,{status:uncertain?'pending':'stopped',submitted:false,message:uncertain?'已结束优化，请核对当前商品。':'已结束优化，尚未授权提交商品更新。'});});
    return null;
  }
  async function acknowledge(expected,value,bound,correlation){
    const key=pendingKey(expected);if(locks.has(key))throw invalid('商品优化仍在进行，请等待完成。');locks.add(key);
    try{await bound.verifyCurrent();if(!sameScope(expected,bound.context))throw invalid('店铺已切换，不能清除旧回执。');
      const marker=await pending(expected);if(marker&&tokenOf(value)!==marker.operationId)throw invalid('商品更新回执已变化，请重新读取后核对。');
      if(marker&&correlation&&(typeof correlation.productId!=='string'||typeof correlation.requestId!=='string'||marker.productId!==correlation.productId||marker.callerRequestId!==correlation.requestId))throw invalid('此回执属于另一条标题修改任务，请先核对实际任务。');
      await storage.remove(key);if(marker){const ticket=(await session.get(ticketKey(marker.tabId)))[ticketKey(marker.tabId)];if(ticket?.token===marker.operationId)await session.remove(ticketKey(marker.tabId));}return null;
    }finally{locks.delete(key);}
  }
  const types=new Set(['QUALIFICATION_REQUEST','MERCHANT_EDITOR_CLAIM','MERCHANT_EDITOR_VERIFY','MERCHANT_EDITOR_STEP','MERCHANT_EDITOR_MARK','MERCHANT_EDITOR_TITLE','MERCHANT_EDITOR_RESULT','MERCHANT_EDITOR_STOP']);
  const serialEditor=(tabId,operation)=>{
    const previous=editorTails.get(tabId)??Promise.resolve(),task=previous.catch(()=>{}).then(operation);editorTails.set(tabId,task);
    void task.finally(()=>{if(editorTails.get(tabId)===task)editorTails.delete(tabId);}).catch(()=>{});return task;
  };
  const listener=(message,sender,respond)=>{
    if(!types.has(message?.type)||sender.id!==chromeApi.runtime.id)return;
    if(message.type==='MERCHANT_EDITOR_STEP'){
      const job=jobs.get(sender.tab?.id);
      if(job&&sender.frameId===0&&job.token===message.token)job.step=message.step;
      respond({ok:true});return;
    }
    void(async()=>{
      if(message.type==='QUALIFICATION_REQUEST'){
        const options=message.options??{},bound=await bindMerchantTool(sender,message.contextEpoch,'qualification',options.expected);await bound.verifyCurrent();
        if(options.action==='state')return {context:bound.context,config:await prefs(),pending:await pending(bound.context)};
        if(options.action==='stop')return stopGroup(bound);
        if(options.action==='ack')return acknowledge(bound.context,options.pendingToken,bound);
        if(options.action!=='edit')throw invalid('未知的商品合规工具操作。');
        const [response]=await chromeApi.scripting.executeScript({target:bound.target,world:'MAIN',func:readQualificationPageInPage,args:[bound.scope.pageUrl]});await bound.verifyCurrent();
        const ids=response?.result?.items?.map(item=>item.id);
        if(!ids||JSON.stringify(ids)!==JSON.stringify(options.ids))throw invalid('当前页商品已变化，请重新读取后优化。');
        return enqueueOfficialEditor({productIds:ids,config:{...await prefs(),isAiTitle:false}},bound);
      }
      return serialEditor(sender.tab?.id,async()=>{
      const {ticket,bound}=await editorBound(message,sender,{claim:message.type==='MERCHANT_EDITOR_CLAIM'});
      if(message.type==='MERCHANT_EDITOR_CLAIM'){
        if(ticket.status==='done')return null;
        if(ticket.status==='claimed')return {pending:await pending(ticket.expected)??await savePending(ticket,'update','编辑任务已启动，请先核对当前商品。'),stop:true};
        const existing=await pending(ticket.expected);if(existing)return {pending:existing,stop:true};
        const claimed={...ticket,url:bound.scope.pageUrl,status:'claimed',documentId:sender.documentId,epoch:bound.scope.epoch};await session.set({[ticketKey(ticket.tabId)]:claimed});await bound.verifyCurrent();
        return {token:ticket.token,url:claimed.url,config:ticket.config,...(ticket.previewTitle!==undefined?{previewTitle:ticket.previewTitle}:{}),expected:ticket.expected};
      }
      if(message.type==='MERCHANT_EDITOR_VERIFY')return null;
      if(message.type==='MERCHANT_EDITOR_MARK'){
        const existing=await pending(ticket.expected);if(existing)throw Object.assign(invalid('有一笔商品更新待确认，请勿重复提交。'),{outcomeUnknown:true});
        const marker=await savePending(ticket);
        try{await bound.verifyCurrent();await verifySource(ticket);return marker;}
        catch(error){
          const message='未提交更新：'+error.message;
          await clearOwnClaim(ticket,'update').catch(()=>{});
          await settle(ticket,{status:'failure',submitted:false,message,scopeChanged:!!error.scopeChanged});
          throw Object.assign(error,{message,requestNotSent:true,outcomeUnknown:false});
        }
      }
      if(message.type==='MERCHANT_EDITOR_TITLE'){
        if(ticket.previewTitle!==undefined)return {title:ticket.previewTitle};
        if(!ticket.config.isAiTitle||ticket.config.nativeAi)throw invalid('当前优化模式不调用本人 AI 标题服务。');
        if(!resolveTitle)throw invalid('缺少已确认的标题预览，请在本人标题工作台生成后再应用。');
        const existing=await pending(ticket.expected);if(existing)throw Object.assign(invalid('标题结果待确认，请勿重复付费提交。'),{outcomeUnknown:true});
        await savePending(ticket,'title');let output;
        try{
          try{await bound.verifyCurrent();await verifySource(ticket);}catch(error){throw Object.assign(error,{requestNotSent:true,outcomeUnknown:false});}
          output=await resolveTitle({productId:ticket.productId,originalTitle:message.originalTitle,config:ticket.config,titleRegion:ticket.titleRegion||ticket.expected.region,expected:ticket.expected},bound);
          if(output?.requestNotSent||output?.knownResult&&['failed','failure'].includes(output?.status))throw Object.assign(new Error(output.message||'本人服务未生成标题。'),{requestNotSent:!!output.requestNotSent,knownResult:!!output.knownResult,outcomeUnknown:false});
        }catch(error){if(error.requestNotSent||error.knownResult)await clearOwnClaim(ticket,'title');throw error;}
        const title=typeof output==='string'?output:output?.title??output?.t;if(!title)return {status:'unknown',message:'标题结果待确认，请先核对本人服务。'};
        await session.set({[ticketKey(ticket.tabId)]:{...ticket,previewTitle:title}});await storage.remove(pendingKey(ticket.expected));return {title};
      }
      if(message.type==='MERCHANT_EDITOR_STOP'){
        const group=jobs.get(ticket.tabId)?.group;if(group)group.stopped=true;
        return settle(ticket,{status:(await pending(ticket.expected))?'pending':'stopped',submitted:false,message:'已结束优化，请核对当前商品。'});
      }
      if(ticket.status==='done')return ticket.result;
      if(!['success','failure','pending','stopped'].includes(message.result?.status))throw invalid('商品编辑结果格式无效。');
      return settle(ticket,message.result);
      });
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged,requestNotSent:!!error.requestNotSent,outcomeUnknown:!!error.outcomeUnknown,knownResult:!!error.knownResult,...(error.taskId?{taskId:error.taskId}:{})}));return true;
  };
  chromeApi.runtime.onMessage.addListener(listener);
  return {enqueueOfficialEditor,stopGroup,acknowledge,getPending:pending,dispose(){chromeApi.runtime.onMessage.removeListener?.(listener);chromeApi.tabs.onRemoved.removeListener?.(removed);for(const [id,job] of jobs){clearTimeout(job.timer);job.resolve({status:'pending',message:'工具已停止，请核对商品结果。'});jobs.delete(id);}}};
}
