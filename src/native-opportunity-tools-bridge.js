import {NATIVE_OPPORTUNITY_CONFIG_KEY,nativeOpportunityConfig,nativeOpportunityDom,splitNativeOpportunityAiQueries,normalizeNativeOpportunityBanList} from './native-opportunity-tools.js';
const notSent=message=>Object.assign(new Error(message),{requestNotSent:true,outcomeUnknown:false});
export const nativeOpportunityPendingKey=context=>'native-opportunity-pending:'+JSON.stringify([context.origin,context.region,context.sellerId]);
const sourceKey=scope=>JSON.stringify([scope.tabId,scope.documentId,scope.epoch,scope.pageUrl]);
const same=(a,b)=>a?.title===b?.title&&a?.image===b?.image&&Number.isSafeInteger(b?.index)&&a?.index===b.index;
const operationId=value=>{if(typeof value==='object')return value?.operationId;try{return JSON.parse(value)?.operationId;}catch{return value;}};
export function installNativeOpportunityToolsBridge({bindMerchantTool,openWorkspace,detectBannedWords,collectSimilar,acknowledgeCollection,withMerchantWrite=async(_scope,operation)=>operation(),chromeApi=globalThis.chrome,now=Date.now,createId=()=>crypto.randomUUID()}={}){
  const storage=chromeApi.storage.local,session=chromeApi.storage.session,runs=new Map(),scopeRuns=new Map(),collectRuns=new Map(),tails=new Map(),activeClaims=new Set();let prefsTail=Promise.resolve(),disposed=false;
  const runKey=token=>'native-opportunity-run:'+token;
  const snapshot=async bound=>{await bound.verifyCurrent();const [response]=await chromeApi.scripting.executeScript({target:bound.target,world:'MAIN',func:nativeOpportunityDom,args:[null,{snapshotOnly:true,expectedUrl:bound.scope.pageUrl}]});await bound.verifyCurrent();if(!response?.result)throw notSent('原商机页面已变化');return response.result;};
  const pending=async context=>(await storage.get(nativeOpportunityPendingKey(context)))[nativeOpportunityPendingKey(context)]??null;
  const prefs=async()=>nativeOpportunityConfig((await storage.get(NATIVE_OPPORTUNITY_CONFIG_KEY))[NATIVE_OPPORTUNITY_CONFIG_KEY]);
  const serial=(key,operation)=>{const previous=tails.get(key)??Promise.resolve(),task=previous.catch(()=>{}).then(operation);tails.set(key,task);void task.finally(()=>{if(tails.get(key)===task)tails.delete(key);}).catch(()=>{});return task;};
  function release(run){if(!run)return;run.stopped=true;clearInterval(run.watch);runs.delete(run.token);if(scopeRuns.get(run.sellerKey)===run)scopeRuns.delete(run.sellerKey);run.release();}
  async function readRun(token,bound,{allowStopped=false}={}){
    const run=runs.get(token);if(!run||run.source!==sourceKey(bound.scope)||run.sellerKey!==nativeOpportunityPendingKey(bound.context))throw notSent('当前商机任务已失效，请重新开始');
    if(run.stopped&&!allowStopped)throw Object.assign(notSent('已结束提报'),{stopped:true});await bound.verifyCurrent();if(runs.get(token)!==run||run.stopped&&!allowStopped)throw Object.assign(notSent('已结束提报'),{stopped:true});return run;
  }
  async function begin(options,bound){
    const key=nativeOpportunityPendingKey(bound.context);if(scopeRuns.has(key)||collectRuns.has(key))throw notSent('当前店铺正在提报或采集，请先结束当前任务');
    const marker=await pending(bound.context);if(marker)return {pending:marker,stop:true};const current=await snapshot(bound);
    if(options.onlyTarget&&!current.targets.some(target=>same(target,options.onlyTarget)))throw notSent('该商机已不在当前页面，请重新读取');
    if(!current.targets.length)throw notSent('未找到提报拿奖励按钮');if(collectRuns.has(key))throw notSent('当前店铺正在采集，请先结束当前任务');
    let granted,denied,unlock;const ready=new Promise((resolve,reject)=>{granted=resolve;denied=reject;}),held=new Promise(resolve=>unlock=resolve);
    const run={token:createId(),source:sourceKey(bound.scope),sellerKey:key,expected:bound.context,scope:bound.scope,onlyTarget:options.onlyTarget,release:unlock,stopped:false,watch:null};scopeRuns.set(key,run);
    void withMerchantWrite(bound.context,async()=>{try{await bound.verifyCurrent();const existing=await pending(bound.context);if(existing)throw notSent('有一笔原生提报结果待核对');
      if(disposed||scopeRuns.get(key)!==run)throw notSent('商机工具已停止');await session.set({[runKey(run.token)]:{token:run.token,source:run.source,expected:bound.context,startedAt:now()}});await bound.verifyCurrent();
      runs.set(run.token,run);run.watch=setInterval(()=>{void bound.assertCurrent().catch(()=>release(run));},500);granted({token:run.token});await held;
    }catch(error){denied(error);}finally{release(run);}}).catch(denied);
    try{return await ready;}catch(error){release(run);throw error;}
  }
  async function save(patch,bound){
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw notSent('提报设置无效');
    const task=prefsTail.catch(()=>{}).then(async()=>{await bound.verifyCurrent();const next=nativeOpportunityConfig({...await prefs(),...patch});await storage.set({[NATIVE_OPPORTUNITY_CONFIG_KEY]:next});await bound.verifyCurrent();return next;});prefsTail=task;return task;
  }
  async function resolveResult(options,bound,run){
    const key=run.sellerKey,marker=await pending(bound.context);if(!marker||marker.runToken!==run.token)throw notSent('当前提报没有对应的提交回执，请核对商家后台');
    let status='pending',message=String(options.message||''),view;
    try{view=await snapshot(bound);}catch(error){message=error.message;}
    if(options.status==='success'&&options.submitted===true&&view&&!view.modal)status='success';
    if(options.status==='failure'&&options.submitted===true&&view?.errors?.length){status='failure';message=view.errors.join('、');}
    if(status==='pending'){
      const updated={...marker,status:'pending',message:message||'原生提报结果待核对，请先检查商家后台'};await storage.set({[key]:updated});run.stopped=true;return {status,pending:updated,stop:true,message:updated.message};
    }
    try{await storage.remove(key);return {status,message};}
    catch{return {status:'pending',pending:marker,stop:true,message:'平台结果已读取，但本地回执尚未清除，请先核对。'};}
  }
  async function brand(options,bound,run){
    const current=await snapshot(bound),config=await prefs();if(!config.keyword||current.hot||!config.ai)throw notSent('当前设置不需要 AI 检测');
    if(!current.targets.some(target=>same(target,options.target))||run.onlyTarget&&!same(run.onlyTarget,options.target)||JSON.stringify(options.titles)!==JSON.stringify(current.titles))throw notSent('当前商机标题已变化，尚未发送 AI 检测');
    const key='native-opportunity-ai-cache:'+JSON.stringify([bound.context.origin,bound.context.region,bound.context.sellerId]);const data=(await storage.get(key))[key]??{},title=options.target.title.replaceAll('# ','');
    const matched=Object.entries(data).find(([query])=>query.includes(title)||title.includes(query));let bans=matched?normalizeNativeOpportunityBanList(matched[1]):null;
    if(!bans){if(!detectBannedWords)throw notSent('本人 AI 检测尚未接入');const batches=splitNativeOpportunityAiQueries(current.titles),all=[];
      for(const titles of batches){await readRun(run.token,bound);const claimKey=run.sellerKey,previous=await pending(bound.context);if(previous)throw Object.assign(notSent('仍有结果待核对，请勿重复提交'),{outcomeUnknown:true});
        const marker={operationId:createId(),runToken:run.token,kind:'brand',target:options.target,titles,expected:bound.context,startedAt:now()};
        await storage.set({[claimKey]:marker});let sent=false;
        try{await readRun(run.token,bound);sent=true;const value=await detectBannedWords({titles,query:titles.join('\n'),type:'2'},bound);
          if(!Array.isArray(value)||value.some(item=>typeof item!=='string'))throw Object.assign(new Error('本人 AI 未返回违禁词字符串数组，请核对任务实际输出'),{knownResult:true});
          all.push(...normalizeNativeOpportunityBanList(value));await storage.remove(claimKey);
        }catch(error){if(!sent||error.requestNotSent||error.knownResult){const actual=await pending(bound.context);if(actual?.operationId===marker.operationId)await storage.remove(claimKey);return {bans:[...new Set(Object.values(data).flatMap(normalizeNativeOpportunityBanList))],warning:error.message};}run.stopped=true;await storage.set({[claimKey]:{...marker,status:'pending',message:error.message,...(error.taskId?{taskId:error.taskId}:{})}}).catch(()=>{});throw Object.assign(error,{outcomeUnknown:true});}
      }
      bans=[...new Set(all)];const keys=Object.keys(data);if(keys.length>=50)keys.slice(0,25).forEach(key=>delete data[key]);data[current.titles.join(' ')]=bans;await storage.set({[key]:data}).catch(()=>{});
    }
    return {bans:[...new Set([...bans,...Object.values(data).flatMap(normalizeNativeOpportunityBanList)])]};
  }
  const supported=new Set(['state','save','begin','verify','mark','result','finish','stop','stopCollect','brand','collect','ack','openCollect']);
  const listener=(message,sender,respond)=>{if(message?.type!=='NATIVE_OPPORTUNITY_REQUEST'||sender.id!==chromeApi.runtime.id)return;
    void(async()=>{
      const options=message.options??{},bound=await bindMerchantTool(sender,message.contextEpoch,'opportunities',options.expected);await bound.verifyCurrent();if(!supported.has(options.action))throw notSent('未知商机工具操作');
      if(options.action==='state')return {context:bound.context,config:await prefs(),pending:await pending(bound.context),page:await snapshot(bound)};
      if(options.action==='save')return save(options.config,bound);
      if(options.action==='openCollect'){if(!openWorkspace)throw notSent('商品机会面板尚未接通');await bound.verifyCurrent();return openWorkspace(sender,bound,{view:'opportunities',highlightCollect:true});}
      if(options.action==='begin')return serial(nativeOpportunityPendingKey(bound.context),()=>begin(options,bound));
      if(options.action==='ack')return serial(nativeOpportunityPendingKey(bound.context),async()=>{const key=nativeOpportunityPendingKey(bound.context);if(scopeRuns.has(key)||collectRuns.has(key))throw notSent('提报或采集仍在进行，请先结束');const marker=await pending(bound.context);if(marker&&operationId(options.pendingToken)!==marker.operationId)throw notSent('核对记录已变化，请重新读取后核对');await bound.verifyCurrent();if(marker?.kind==='collect'){if(!acknowledgeCollection)throw notSent('妙手核对入口尚未接通');await acknowledgeCollection(marker.actualPending,bound);}await storage.remove(key);return null;});
      if(options.action==='stopCollect'){const run=collectRuns.get(nativeOpportunityPendingKey(bound.context));if(run?.source===sourceKey(bound.scope))run.stopped=true;return null;}
      if(options.action==='collect'){
        if(options.uploadConfirmed!==true)throw notSent('请先确认主图上传去向。');
        if(!collectSimilar)throw notSent('妙手同款采集尚未接通');const key=nativeOpportunityPendingKey(bound.context);if(scopeRuns.has(key)||collectRuns.has(key))throw notSent('当前店铺正在提报或采集，请等待完成');
        const run={source:sourceKey(bound.scope),stopped:false};collectRuns.set(key,run);
        const check=async()=>{if(disposed||run.stopped)throw notSent('采集结束');await bound.verifyCurrent();if(run.stopped)throw notSent('采集结束');};
        try{const previous=await pending(bound.context);if(previous)return {status:'unknown',stop:true,pending:previous,message:'仍有结果待核对，请先核对当前操作'};
          const current=await snapshot(bound);if(!current.targets.some(target=>same(target,options.target))||!options.target.image)throw notSent('未找到当前商机商品图片');await check();
          const result=await collectSimilar({image:options.target.image,target:options.target,uploadConfirmed:true},{...bound,verifyCurrent:check,assertCurrent:check});
          if(result?.pending){const marker={operationId:createId(),kind:'collect',actualPending:result.pending,target:options.target,expected:bound.context,startedAt:now(),message:result.message};await storage.set({[key]:marker});return {...result,pending:marker};}return result;
        }finally{if(collectRuns.get(key)===run)collectRuns.delete(key);}
      }
      const run=await readRun(options.token,bound,{allowStopped:['result','finish','stop'].includes(options.action)});
      if(options.action==='verify')return null;
      if(options.action==='finish'){release(run);await session.remove(runKey(run.token));return null;}
      if(options.action==='stop'){run.stopped=true;return null;}
      return serial(run.token,async()=>{
        if(options.action==='brand')return brand(options,bound,run);
        if(options.action==='result')return resolveResult(options,bound,run);
        const key=run.sellerKey;if(activeClaims.has(key))throw notSent('当前提报正在保存回执');activeClaims.add(key);
        try{const current=await snapshot(bound);if(run.stopped)throw notSent('已结束提报');if(!current.targets.some(target=>same(target,options.target))||run.onlyTarget&&!same(run.onlyTarget,options.target)||!current.modal||!current.submit||current.submitDisabled)throw notSent('商机或原生提交弹窗已变化，或平台提交按钮不可用，未提交');
          if(await pending(bound.context))throw Object.assign(notSent('已有原生提报结果待核对'),{outcomeUnknown:true});
          const marker={operationId:createId(),runToken:run.token,kind:'submit',target:options.target,modalTitles:current.modalTitles,rows:current.rows,expected:bound.context,startedAt:now()};await storage.set({[key]:marker});
          try{await bound.verifyCurrent();if(run.stopped)throw notSent('已结束提报');const fresh=await snapshot(bound);if(run.stopped||runs.get(run.token)!==run||!fresh.targets.some(target=>same(target,marker.target))||!fresh.modal||!fresh.submit||fresh.submitDisabled||JSON.stringify(fresh.modalTitles)!==JSON.stringify(current.modalTitles))throw notSent('原生提交弹窗已变化，未提交');return marker;}
          catch(error){const actual=await pending(bound.context);if(actual?.operationId===marker.operationId)await storage.remove(key);throw Object.assign(error,{requestNotSent:true,outcomeUnknown:false});}
        }finally{activeClaims.delete(key);}
      });
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,scopeChanged:!!error.scopeChanged,requestNotSent:!!error.requestNotSent,outcomeUnknown:!!error.outcomeUnknown,knownResult:!!error.knownResult,...(error.code?{code:error.code}:{}),...(error.origins?{origins:error.origins}:{}),...(error.permissionToken?{permissionToken:error.permissionToken}:{}),...(error.taskId?{taskId:error.taskId}:{})}));return true;
  };
  chromeApi.runtime.onMessage.addListener(listener);return {dispose(){disposed=true;chromeApi.runtime.onMessage.removeListener?.(listener);for(const run of runs.values())release(run);},getPending:pending};
}
