import {createMiaoshouPageClient} from './miaoshou-page-tools-adapter.js';
import {MIAOSHOU_PAGE_SOURCES,miaoshouRowKey,resolveMiaoshouSelectedScopes,readAllMiaoshouPages} from './miaoshou-page-tools.js';
import {parseSellerJson} from './product-actions.js';
import {buildMiaoshouStudioDraft,normalizeMiaoshouAiPrefs,miaoshouStudioConfig,MIAOSHOU_EDIT_PRESETS} from './miaoshou-page-tools-ai.js';
import {sameReceipt} from './miaoshou-generation-receipt.js';
import {readAiHistoryTask} from './ai-history.js';
import {createMiaoshouImageHistory} from './miaoshou-page-tools-history.js';
import {shortcutTitleKey} from './workbench-shortcuts.js';
const BASE='https://erp.91miaoshou.com/api',fail=message=>Object.assign(new Error(message),{requestNotSent:true}),record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export function installMiaoshouPageToolsBridge({bindPublicTool,openAiWorkspace,generateTitle,generateImage,generateStudio,getAiDefaults=async()=>aiDefaults,aiDefaults={},getAiTask=readAiHistoryTask,chromeApi=globalThis.chrome,fetchImpl=globalThis.fetch}={}){
  const registry=new Map(),locks=new Set(),writeTails=new Map(),receiptGates=new Map(),generationLocks=new Set(),imageSelections=new Map();
  const imageHistory=createMiaoshouImageHistory({storage:chromeApi.storage.local,readTask:getAiTask,isActive:key=>generationLocks.has(key)});
  const documentKey=scope=>JSON.stringify([scope.tabId,scope.documentId,scope.epoch]),pendingKey=account=>'miaoshou-page-pending:'+account.accountScope;
  async function fetchAccount(bound){await bound.assertCurrent();const response=await fetchImpl(BASE+'/auth/account/getAccountInfo',{credentials:'include',redirect:'error'});if(!response.ok)throw fail('当前窗口妙手ERP暂未登录');let raw;try{raw=parseSellerJson(await response.text());}catch{}if(raw?.result!=='success')throw Object.assign(fail('操作失败：当前窗口妙手ERP暂未登录'),{code:'miaoshou-login'});await bound.assertCurrent();const id=String(raw.accountId??'').trim(),name=String(raw.accountName||raw.fullName||'').trim(),identity=id?'account:'+id:'unverified-document:'+documentKey(bound.scope),bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity));return {accountId:id,identityKnown:!!id,accountName:name.length>4?name.slice(0,3)+'***'+name.slice(-2):name,accountScope:[...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('')};}
  async function post(path,body,bound,account,{write=false,operation}={}){
    await verify(bound,account);if(write){await operation.claim(path);operation.sent=true;}
    let response,payload;try{response=await fetchImpl(BASE+path,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded; charset=UTF-8',...(path==='/move/common_collect_box/deleteItemByDetailIds'?{'x-breadcrumb':'item-common-commonCollectBox'}:{})},credentials:'include',redirect:'error',...(write?{}:{cache:'no-store'}),...(body!==undefined?{body}:{})});const text=await response.text();try{payload=parseSellerJson(text);}catch{}if(!response.ok||!record(payload)&&!Array.isArray(payload))throw new Error('妙手请求失败'+(response.status?'（HTTP '+response.status+'）':''));if(write&&(!record(payload)||payload.result===undefined&&payload.code===undefined&&payload.success===undefined))throw new Error('妙手写入响应不明确，请核对商品');await verify(bound,account);return payload;}catch(error){if(write)error.outcomeUnknown=true;throw error;}
  }
  async function verify(bound,account){await bound.assertCurrent();const current=await fetchAccount(bound);if(current.accountScope!==account.accountScope)throw Object.assign(new Error('妙手账号已切换，请重新打开工具'),{scopeChanged:true});await bound.assertCurrent();}
  const generationPrefix=account=>'miaoshou-generation:'+account.accountScope+':';
  const readActualTask=async id=>{try{return await getAiTask(id);}catch{return null;}};
  async function generationPending(account){const all=await chromeApi.storage.local.get(null);return Object.entries(all).filter(([key,value])=>key.startsWith(generationPrefix(account))&&value?.operationId&&value.status!=='confirmed').map(([storageKey,marker])=>({storageKey,...marker}));}
  async function generation(bound,account,source,row,action,slot,invoke,recoveryContext,recoverOnly=false){
    const storageKey=generationPrefix(account)+JSON.stringify([source,row.id,slot]);
    let stored=(await chromeApi.storage.local.get(storageKey))[storageKey];
    if(recoverOnly&&!stored)stored=(await chromeApi.storage.local.get(storageKey+':result'))[storageKey+':result'];
    const pending=marker=>({status:'unknown',stop:true,generationPending:{storageKey,...marker},message:marker.message||'本人服务任务结果待核对，请先查看服务商任务记录'});
    if(stored){
      if(stored.status!=='confirmed')return pending(stored);
      if(recoverOnly&&action==='generateTitle'&&stored.recoveryContext?.title&&recoveryContext?.title!==stored.recoveryContext.title&&recoveryContext?.title!==stored.output?.t)return pending({...stored,status:'unknown',message:'妙手当前标题已变化，请核对原任务与当前商品，未重新生成或保存'});
      const tasks=await Promise.all((stored.taskIds||[]).map(readActualTask));
      if(!tasks.length||tasks.some(task=>!task||task.erpScope!==account.accountScope||task.erpProduct?.source!==source||String(task.erpProduct?.id)!==row.id)){const unknown={...stored,status:'unknown',message:'原任务记录不可恢复，请先核对服务商结果'};await chromeApi.storage.local.set({[storageKey]:unknown});return pending(unknown);}
      await verify(bound,account);return {...(action==='generateTitle'?stored.output:{images:tasks.flatMap(task=>task.images||[])}),...(stored.partial?{status:'partial',message:stored.message}:{}),recovered:true,recoveryContext:stored.recoveryContext,...(stored.historyKey?{history:await imageHistory.get(stored.historyKey)}:{}),taskIds:stored.taskIds,generationReceipt:{storageKey,...stored}};
    }
    if(recoverOnly)return {status:'empty'};
    if(generationLocks.has(storageKey))return pending({action,source,productId:row.id,message:'当前商品任务仍在生成，请等待实际结果'});
    generationLocks.add(storageKey);
    const marker={operationId:crypto.randomUUID(),action,source,productId:row.id,slot,status:'claimed',startedAt:Date.now(),recoveryContext};
    const saveHistory=async(taskIds,outcome,message='')=>action==='generateTitle'?null:imageHistory.record({key:marker.operationId,generationKey:storageKey,account,context:recoveryContext,taskIds,outcome,message});
    try{
      await verify(bound,account);await chromeApi.storage.local.set({[storageKey]:marker});try{await saveHistory([],'preparing');}catch(error){await chromeApi.storage.local.remove(storageKey).catch(()=>{});throw Object.assign(error,{requestNotSent:true});}
      let actualTaskIds=[];
      try{const result=await invoke(),taskIds=actualTaskIds=Array.isArray(result.taskIds)?result.taskIds:result.taskId?[result.taskId]:[];if(!taskIds.length)throw Object.assign(new Error('本人服务未返回实际任务记录，结果需先核对'),{outcomeUnknown:true});await verify(bound,account);
        const receipt={...marker,status:'confirmed',taskIds,...(action==='generateTitle'?{output:{t:String(result.t||'').trim().slice(0,255),zh:String(result.zh||'').trim()}}:{})};await chromeApi.storage.local.set({[storageKey]:receipt});const history=await saveHistory(taskIds,'completed');if(history){receipt.historyKey=history.key;await chromeApi.storage.local.set({[storageKey]:receipt});}return {...result,recoveryContext,...(history?{history}:{}),generationReceipt:{storageKey,...receipt}};
      }catch(error){
        const completedTaskIds=Array.isArray(error.completedTaskIds)?error.completedTaskIds:[];
        if(actualTaskIds.length||completedTaskIds.length&&error.scopeChanged)error.outcomeUnknown=true;
        if(completedTaskIds.length&&!error.outcomeUnknown){
          const tasks=await Promise.all(completedTaskIds.map(readActualTask));
          if(tasks.every(task=>task?.erpScope===account.accountScope&&task.erpProduct?.source===source&&String(task.erpProduct?.id)===row.id)){
            try{await verify(bound,account);const receipt={...marker,status:'confirmed',partial:true,taskIds:completedTaskIds,message:'部分图片已完成：'+error.message};await chromeApi.storage.local.set({[storageKey]:receipt});const history=await saveHistory(completedTaskIds,'partial',receipt.message);if(history){receipt.historyKey=history.key;await chromeApi.storage.local.set({[storageKey]:receipt});}return {status:'partial',message:receipt.message,images:tasks.flatMap(task=>task.images||[]),recoveryContext,...(history?{history}:{}),generationReceipt:{storageKey,...receipt}};}catch(scopeError){error=scopeError;error.outcomeUnknown=true;}
          }else error.outcomeUnknown=true;
        }
        if((error.requestNotSent&&!completedTaskIds.length)||!error.outcomeUnknown){await chromeApi.storage.local.remove(storageKey);await saveHistory(error.taskId?[error.taskId]:[],'failed',error.message);throw error;}
        const ids=[...new Set([...completedTaskIds,...actualTaskIds,...(error.taskId?[error.taskId]:[])])],unknown={...marker,status:'unknown',...(ids.length?{taskIds:ids}:{}),...(completedTaskIds.length?{completedTaskIds}:{}),message:error.message};await chromeApi.storage.local.set({[storageKey]:unknown});const history=await saveHistory(ids,'unknown',error.message);return {...pending(unknown),...(history?{history}:{}),recoveryContext};
      }
    }finally{generationLocks.delete(storageKey);}
  }
  async function readSupport(bound,account,source){
    if(source==='public'){
      const [groupData,countData]=await Promise.all([
        post('/move/common_collect_box/getGroupList',undefined,bound,account),
        post('/move/common_collect_box/getGroupIdAndDetailCountMap',undefined,bound,account)
      ]);
      if(!Array.isArray(groupData.group)||!record(countData.groupIdAndDetailCountMap))throw fail('公用采集箱分组未就绪，请刷新后重试');
      const groups=groupData.group.map(group=>({...group,name:group.name+'【'+(countData.groupIdAndDetailCountMap[group.commonCollectBoxGroupId]??0)+'】'}));
      return {groups};
    }
    if(source==='store'){
      const shopData=await post('/platform/tiktok/move/collect_box/getAccountShopList','',bound,account);
      const data=shopData.data??shopData,shops=data.shopList??data;
      if(!Array.isArray(shops))throw fail('妙手店铺列表未就绪，请刷新后重试');
      return {shops:shops.filter(shop=>shop.siteName!=='全球')};
    }
    return {};
  }
  const within=(items,rows)=>{if(!Array.isArray(items))throw fail('请选择当前列表中的商品');return items.map(item=>{const found=rows.get(miaoshouRowKey(item));if(!found)throw fail('商品已不在当前妙手列表，请刷新后重试');return found;});};
  const releaseReceipt=key=>{const gate=receiptGates.get(key);if(gate){receiptGates.delete(key);clearTimeout(gate.timer);gate.release();}};
  const changed=(changes,area)=>{if(area==='local')for(const [key,gate] of receiptGates)if(Object.hasOwn(changes,key)&&changes[key].newValue?.operationId!==gate.marker.operationId)releaseReceipt(key);};chromeApi.storage.onChanged?.addListener(changed);
  async function queuedTransaction(bound,account,action,source,body,details={}){
    const key=pendingKey(account),previous=writeTails.get(key)||Promise.resolve();let resolveTurn,released=false;const turn=new Promise(resolve=>resolveTurn=resolve),tail=previous.catch(()=>{}).then(()=>turn);writeTails.set(key,tail);const release=()=>{if(released)return;released=true;resolveTurn();void tail.then(()=>{if(writeTails.get(key)===tail)writeTails.delete(key);});};
    try{let ready=false;void previous.finally(()=>ready=true).catch(()=>{});while(!ready){let timer;try{await Promise.race([previous.catch(()=>{}),new Promise(resolve=>timer=setTimeout(resolve,500))]);}finally{clearTimeout(timer);}await bound.assertCurrent();}
      const result=await transaction(bound,account,action,source,body,details);if(result.pending?.status==='confirmed'){const gate={marker:result.pending,release,timer:null};receiptGates.set(key,gate);const poll=()=>{gate.timer=setTimeout(()=>{bound.assertCurrent().then(()=>{if(receiptGates.get(key)===gate)poll();},()=>releaseReceipt(key));},500);};poll();const stored=(await chromeApi.storage.local.get(key))[key];if(stored?.operationId!==gate.marker.operationId)releaseReceipt(key);}else release();return result;
    }catch(error){release();throw error;}
  }
  async function transaction(bound,account,action,source,operationBody,details={}){const key=pendingKey(account);if(locks.has(key))throw fail('当前妙手操作仍在进行，请等待完成');locks.add(key);try{const previous=(await chromeApi.storage.local.get(key))[key];if(previous)return {status:'unknown',stop:true,pending:previous,message:'上次妙手操作结果仍待核对，请先查看对应商品'};const marker={operationId:crypto.randomUUID(),action,source,startedAt:Date.now(),accountId:account.accountId,...details},operation={id:marker.operationId,sent:false,async claim(path){await verify(bound,account);await chromeApi.storage.local.set({[key]:{...marker,path}});}};try{const result=await operationBody(operation);await verify(bound,account);if(!operation.sent)return result;const receipt={...marker,status:'confirmed',outcome:result.status};await chromeApi.storage.local.set({[key]:receipt});return {...result,pending:receipt};}catch(error){if(operation.sent){if(error.definite){const receipt={...marker,status:'confirmed',outcome:'failed'};await chromeApi.storage.local.set({[key]:receipt});return {status:'failed',pending:receipt,message:error.message};}return {status:'unknown',stop:true,pending:(await chromeApi.storage.local.get(key))[key]||marker,message:error.message};}throw error;}}finally{locks.delete(key);}}
  const listener=(message,sender,respond)=>{if(message?.type!=='MIAOSHOU_PAGE_REQUEST')return;
    void(async()=>{
      if(sender.id!==chromeApi.runtime.id)throw fail('妙手工具来源无效');const options=message.options||{},bound=await bindPublicTool(sender,message.contextEpoch,'miaoshou'),source=options.source,action=options.action;if(!Object.hasOwn(MIAOSHOU_PAGE_SOURCES,source))throw fail('当前数据源不支持');await bound.assertCurrent();
      if(action==='historyImage'){const result=await imageHistory.image(options.historyKey,options.slotKey,options.pick);await bound.assertCurrent();return result;}
      if(action==='clearHistory'){const result=await imageHistory.clearCompleted();await bound.assertCurrent();return result;}
      const account=await fetchAccount(bound);if(options.expected?.accountScope&&options.expected.accountScope!==account.accountScope)throw Object.assign(fail('妙手账号已切换，请刷新工具'),{scopeChanged:true});
      const key=documentKey(bound.scope)+':'+account.accountScope+':'+source,rows=registry.get(key)||new Map(),pendingStorageKey=pendingKey(account);
      const titleKey=(id,site)=>shortcutTitleKey(account.accountScope,source,id,site);
      async function rememberTitle(id,site,originalTitle,optimizedTitle,saved,shopIds=[],actionId){
        const key=titleKey(id,site),previous=(await chromeApi.storage.local.get(key))[key];
        await chromeApi.storage.local.set({[key]:{originalTitle:previous?.originalTitle||originalTitle,
          optimizedTitle,titleOptimized:saved,site:site||'',...(saved?{actionId,shopIds:[...new Set(shopIds)]}:{})}});
      }
      async function attachTitles(products){
        if(!account.identityKnown||source==='store'||!products.length)return;
        const keysFor=row=>(source==='public'?['']:row.titleSites||[]).map(site=>titleKey(row.id,site));
        const saved=await chromeApi.storage.local.get(products.flatMap(keysFor));
        const verifyTitles=new Map();
        for(const row of products){
          const entries=keysFor(row).map(key=>saved[key]).filter(Boolean);
          const entry=entries.length===1?entries[0]:entries.find(item=>item.optimizedTitle===row.title);
          if(entry){row.originalTitle??=entry.originalTitle;row.optimizedTitle??=entry.optimizedTitle;row.titleOptimized??=entry.titleOptimized;
            if(entry.optimizedTitle){const site=entry.site||'';verifyTitles.set(site,[...(verifyTitles.get(site)||[]),{row,entry}]);}}
        }
        // The box search endpoint can keep the original collection title after a
        // site title is saved. Read that site's actual content rather than trusting cache.
        for(const [site,group] of verifyTitles){
          const actual=await client().readItems(source,group.map(item=>item.row.id),'title',site||'TIKTOKGLOBAL');
          for(const {row,entry} of group){const matches=actual.filter(item=>item.id===row.id&&(source!=='tiktok'||item.raw.site===site));
            if(matches.length===1){row.title=matches[0].title;row.titleOptimized=row.title===entry.optimizedTitle;}
            else row.titleOptimized=false;
          }
        }
      }
      if(action==='state'){const defaults=await getAiDefaults();return {account,pending:(await chromeApi.storage.local.get(pendingStorageKey))[pendingStorageKey]??null,generationPending:await generationPending(account),aiDefaults:{titlePrompt:String(defaults.titlePrompt||''),imageModel:String(defaults.imageModel||''),imageIssue:String(defaults.imageIssue||''),studioPage:defaults.studioPage},...await readSupport(bound,account,source)};}
      if(action==='ackGeneration'){const storageKey=String(options.storageKey||'');if(!storageKey.startsWith(generationPrefix(account)))throw fail('本人服务任务核对范围无效');if(generationLocks.has(storageKey))throw fail('本人服务任务仍在进行，请等待实际结果');generationLocks.add(storageKey);try{const marker=(await chromeApi.storage.local.get(storageKey))[storageKey];if(marker&&!sameReceipt(marker,options.pendingToken))throw fail('本人服务任务记录已更新，请重新读取后核对');await verify(bound,account);if(marker?.status==='confirmed')await chromeApi.storage.local.set({[storageKey+':result']:marker});await chromeApi.storage.local.remove(storageKey);return null;}finally{generationLocks.delete(storageKey);}}
      if(action==='aiPrefs'||action==='saveAiPrefs'){if(!['title','image'].includes(options.kind))throw fail('未知AI工具');const prefKey='personal:miaoshouAi:'+options.kind,previous=(await chromeApi.storage.local.get(prefKey))[prefKey];const value=normalizeMiaoshouAiPrefs(options.kind,action==='saveAiPrefs'?options.value:previous);if(action==='saveAiPrefs'){await verify(bound,account);await chromeApi.storage.local.set({[prefKey]:value});}return value;}
      if(action==='ack'){if(locks.has(pendingStorageKey))throw fail('妙手操作仍在进行，请等待完成');locks.add(pendingStorageKey);try{const pending=(await chromeApi.storage.local.get(pendingStorageKey))[pendingStorageKey];if(pending){let token;try{token=JSON.parse(options.pendingToken);}catch{}if(token?.operationId!==pending.operationId)throw fail('妙手核对记录已更新，请刷新后重试');}await verify(bound,account);if(pending?.historyKey)await imageHistory.reveal(pending.historyKey,account);await chromeApi.storage.local.remove(pendingStorageKey);releaseReceipt(pendingStorageKey);return null;}finally{locks.delete(pendingStorageKey);}}
      const client=operation=>createMiaoshouPageClient({assertCurrent:()=>verify(bound,account),request:(path,body,flags)=>post(path,body,bound,account,{...flags,operation})});
      async function verifyRemoval(ids){
        const {products,total}=await readAllMiaoshouPages(value=>client().list(value),{source:'tiktok'});
        const known=new Set(products.map(row=>row.id));
        if(products.length!==total||known.has('')||known.size!==total)throw fail('采集箱分页结果已变化，请重新核对删除结果');
        const remaining=ids.filter(id=>known.has(id));
        return {verified:remaining.length===0,remaining,count:ids.length,message:remaining.length?
          '以下妙手 ID 仍在采集箱：'+remaining.join('、'):'已核对 '+ids.length+' 个妙手 ID 均已移出采集箱'};
      }
      if(action==='verifyRemoval'){
        const marker=(await chromeApi.storage.local.get(pendingStorageKey))[pendingStorageKey];
        if(!account.identityKnown||source!=='tiktok'||marker?.source!==source||marker.action!=='delete'||marker.accountId!==account.accountId||
          JSON.stringify(marker)!==options.pendingToken||!marker.productIds?.length)throw fail('请刷新当前账号的删除记录后再核对');
        return verifyRemoval(marker.productIds);
      }
      if(action==='history')return {entries:await imageHistory.list(),account,pending:(await chromeApi.storage.local.get(pendingStorageKey))[pendingStorageKey]??null};
      if(action==='historyChoose'){
        if(options.mode!==undefined){
          const entry=await imageHistory.get(options.historyKey);
          if(entry.accountScope!==account.accountScope||locks.has(pendingStorageKey)||(await chromeApi.storage.local.get(pendingStorageKey))[pendingStorageKey])throw fail('当前账号或写入状态已变化，请先核对再设置图片位置');
        }
        await imageHistory.choose(options.historyKey,options.slotKey,{pick:options.pick,selected:options.selected,mode:options.mode});
        await bound.assertCurrent();return imageHistory.get(options.historyKey);
      }
      if(action==='list'){if(!Number.isSafeInteger(Number(options.page))||Number(options.page)<1||!Number.isSafeInteger(Number(options.pageSize))||Number(options.pageSize)<1)throw fail('妙手分页参数无效');const result=await client().list({...options,page:Number(options.page),pageSize:Number(options.pageSize)});await attachTitles(result.products);for(const row of result.products)if(row.id)rows.set(miaoshouRowKey(row),row);registry.set(key,rows);await verify(bound,account);return result;}
      if(!account.identityKnown)throw fail('无法确认当前妙手账号，列表可以查看；生成和商品写入需先重新打开妙手并读取真实账号 ID');
      if(action==='writeHistory'){
        if(options.restore!==undefined&&typeof options.restore!=='boolean')throw fail('原图还原参数无效');const prepared=await imageHistory.prepareWrite(options.historyKey,options.slotKeys,!!options.restore,account),context=prepared.entry.context;
        if(!options.restore&&(!record(options.expectedRefs)||prepared.picked.some(slot=>options.expectedRefs[slot.key]!==slot.candidates[slot.pick].ref)))throw fail('本机图片方案已变化，请重新读取后写入');
        if(options.expectedPositions&&prepared.picked.some(slot=>options.expectedPositions[slot.key]!==JSON.stringify([slot.kind,slot.index,slot.mode])))throw fail('写回位置已变化，请重新核对所选图片');
        if(!prepared.replacements.length)return {status:'success',results:[],history:await imageHistory.get(options.historyKey)};
        return queuedTransaction(bound,account,action,context.source,async operation=>{const current=await imageHistory.prepareWrite(options.historyKey,options.slotKeys,!!options.restore,account);if(!current.replacements.length)return {status:'success',results:[],history:await imageHistory.get(options.historyKey)};if(!options.restore&&current.picked.some(slot=>{const previous=prepared.picked.find(item=>item.key===slot.key);return !previous||previous.mode!==slot.mode||previous.index!==slot.index||previous.candidates[previous.pick].ref!==slot.candidates[slot.pick].ref;}))throw fail('本机图片方案已变化，请重新读取后写入');const result=await client(operation).replaceImages(context.source,context.productId,current.replacements,context.scope);await imageHistory.applyWrite(current,result,!!options.restore);return {...result,status:result.results.every(item=>item.ok)?'success':result.results.some(item=>item.ok)?'partial':'failed',history:await imageHistory.get(options.historyKey)};},{productIds:[context.productId],scope:context.scope,historyKey:options.historyKey});
      }
      const items=within(options.items||[],rows);
      const aiBound={...bound,scope:{...bound.scope,accountScope:account.accountScope},verifyCurrent:()=>verify(bound,account)};
      const assertSelectedImageScope=row=>{if(source!=='tiktok')return;const selected=imageSelections.get(key)?.get(row?.id);if(!selected||selected.site!==options.scope?.site||(selected.shopId||'')!==(options.scope?.shopId||''))throw fail('请先为该商品选择一个目标店铺并读取图片');return {site:selected.site,...(selected.shopId?{shopId:selected.shopId}:{})};};
      if(action==='generateTitle'||action==='recoverTitle'){
        if(source==='store'||!items.length)throw fail('当前数据源不支持编辑');if(!generateTitle)throw fail('本人文字服务尚未接入');const row=items[0],region=String(options.region||''),site=source==='tiktok'?(row.titleSites.includes('TIKTOKGLOBAL')?'TIKTOKGLOBAL':row.titleSites.includes(region)?region:''):undefined;if(source==='tiktok'&&!site)throw fail('该商品未绑定当前站点，请选择已绑定站点');
        const actual=(await client().readItems(source,[row.id],'title',site)).filter(item=>item.id===row.id&&(source!=='tiktok'||item.raw.site===site));if(!actual.length)throw fail('妙手中找不到该商品，可能已删除');await verify(bound,account);
        const result=await generation(bound,account,source,row,'generateTitle',['title',site||''],()=>generateTitle({title:actual[0].title,region,removeBrand:options.removeBrand!==false,enableCustomPrompt:!!options.enableCustomPrompt,customPrompt:String(options.customPrompt||'').slice(0,1500),product:{source,id:row.id,title:actual[0].title,...(site?{site}:{})}},aiBound),{job:'title',title:actual[0].title,source,productId:row.id,region,...(site?{site}:{})},action==='recoverTitle');
        if(result.t&&action==='generateTitle'&&!result.recovered)await rememberTitle(row.id,site,actual[0].title,result.t,false);
        return {...result,currentTitle:actual[0].title};
      }
      if(action==='generateImage'){
        if(source==='store'||!items.length)throw fail('当前数据源不支持编辑');if(!generateImage)throw fail('本人图片服务尚未接入');const row=items[0],kind=options.kind,scope=assertSelectedImageScope(row);if(!['main','sku','detail'].includes(kind)||!Number.isInteger(options.index)||options.index<0)throw fail('图片位置无效');if(source==='tiktok'&&!row.imageTargets.some(target=>target.site===scope.site&&(target.shopId||'')===(scope.shopId||'')))throw fail('妙手图片目标店铺已变化，请重新读取');
        const details=await client().images(source,[row.id],[kind],source==='tiktok'?[{id:row.id,...options.scope}]:undefined),detail=details.find(item=>item.id===row.id&&(source==='public'||item.site===options.scope.site&&(item.shopId||'')===(options.scope.shopId||''))),url=kind==='sku'?detail?.sku?.[options.index]?.url:detail?.[kind]?.[options.index];if(!url||url!==options.sourceUrl)throw fail('原图已变化，请重新读取后生成');const prompt=String(options.prompt||'').trim();if(!prompt)throw fail('请填写修图要求');await verify(bound,account);
        const context={job:'edit',source,productId:row.id,title:detail.title||row.title||'',scope,kind,index:options.index,originalUrl:url,presetName:MIAOSHOU_EDIT_PRESETS.find(preset=>preset.key===options.presetKey)?.name||'AI修图'};
        return generation(bound,account,source,row,action,['image',kind,options.index,scope?.site||'',scope?.shopId||''],()=>generateImage({prompt,images:[url],count:1,...(options.square?{aspectRatio:'1:1'}:{}),sourceImages:[{source,productId:row.id,kind,index:options.index,url,...(scope||{})}],product:{source,id:row.id,title:context.title,...(scope||{})}},aiBound),context);
      }
      if(action==='generateStudio'){
        if(source==='store'||!items.length)throw fail('当前数据源不支持编辑');if(!generateStudio)throw fail('本人套图服务尚未接入');const row=items[0],scope=assertSelectedImageScope(row);if(source==='tiktok'&&!row.imageTargets.some(target=>target.site===scope.site&&(target.shopId||'')===(scope.shopId||'')))throw fail('妙手图片目标店铺已变化，请重新读取');
        const defaults=await getAiDefaults(),config=miaoshouStudioConfig(defaults.studioPage,options.studio?.mode),placement=options.studio?.placement??config.placement;if(!['replace','append'].includes(placement))throw fail('套图写入位置无效');const details=await client().images(source,[row.id],config.target==='detail'?['main','detail']:['main'],source==='tiktok'?[{id:row.id,...scope}]:undefined),detail=details.find(item=>item.id===row.id&&(source==='public'||item.site===scope.site&&(item.shopId||'')===(scope.shopId||'')));if(!detail)throw fail('妙手中找不到该商品，可能已删除');const draft=buildMiaoshouStudioDraft(defaults.studioPage,{...options.studio,modelCode:defaults.imageModel},detail);if(JSON.stringify(draft.images.map(image=>image.url))!==JSON.stringify(options.sourceUrls))throw fail('商品参考图已变化，请重新读取后生成');await verify(bound,account);const context={job:'studio',source,productId:row.id,title:detail.title||row.title||'',scope,kind:config.target,placement,originals:(detail[config.target]||[]).slice(0,draft.count),presetName:config.name};
        return generation(bound,account,source,row,action,['studio',scope?.site||'',scope?.shopId||''],()=>generateStudio({draft,product:{source,id:row.id,title:context.title,...(scope||{})}},aiBound),context);
      }
      if(action==='openAi'){if(source==='store')throw fail('当前数据源不支持编辑');if(!['title','image'].includes(options.kind))throw fail('未知AI工具');if(!openAiWorkspace)throw fail('本人AI工作台尚未接入');return openAiWorkspace(sender,bound,{kind:options.kind,source,items,account});}
      if(action==='images'){if(source==='store')throw fail('当前数据源不支持编辑');const scopes=source==='tiktok'?resolveMiaoshouSelectedScopes(items,options.selectedScopes):undefined,ids=source==='tiktok'?scopes.map(scope=>scope.id):items.map(row=>row.id),result=ids.length?await client().images(source,ids,options.kinds||['main'],scopes):[];if(source==='tiktok'){const selections=imageSelections.get(key)||new Map();for(const row of items)selections.delete(row.id);for(const scope of scopes)selections.set(scope.id,scope);imageSelections.set(key,selections);}return {items:result};}
      if(action==='saveTitles'){
        const changes=(options.items||[]).map((item,index)=>{const row=items[index];if(source==='tiktok'&&!row.titleSites.includes(item.site))throw fail('妙手标题站点已变化，请重新读取');return {id:row.id,title:item.title,...(source==='tiktok'?{site:item.site}:{})};});
        return queuedTransaction(bound,account,action,source,async operation=>{
          const verifiedShops=new Map(),results=await client(operation).saveTitles(source,changes,(id,shopIds)=>verifiedShops.set(id,shopIds));
          for(const [index,change] of changes.entries())if(results.some(result=>result.id===change.id&&result.ok))
            await rememberTitle(change.id,change.site,items[index].title,change.title.trim().slice(0,255),true,verifiedShops.get(change.id),operation.id);
          return {status:results.every(item=>item.ok)?'success':results.some(item=>item.ok)?'partial':'failed',results};
        },{productIds:changes.map(item=>item.id)});
      }
      if(action==='replaceImages'){
        const row=items[0];if(!row)throw fail('请选择需要修图的商品');assertSelectedImageScope(row);if(source==='tiktok'&&!row.imageTargets.some(scope=>scope.site===options.scope?.site&&(scope.shopId||'')===(options.scope.shopId||'')))throw fail('妙手图片目标店铺已变化，请重新读取');
        return queuedTransaction(bound,account,action,source,async operation=>{const result=await client(operation).replaceImages(source,row.id,options.replacements,options.scope);return {...result,status:result.results.every(item=>item.ok)?'success':result.results.some(item=>item.ok)?'partial':'failed'};},{productIds:[row.id],scope:assertSelectedImageScope(row)});
      }
      if(action==='delete'||action==='offsale'){if(!items.length)throw fail('请先勾选要处理的商品');if(action==='offsale'&&source!=='store')throw fail('仅店铺产品支持下架');return queuedTransaction(bound,account,action,source,async operation=>{if(action==='offsale')return client(operation).offsale(items);const result=await client(operation).remove(source,items);if(source==='tiktok'&&result.status==='success'){const check=await verifyRemoval(items.map(item=>item.id));if(!check.verified)throw new Error(check.message);return {...result,message:check.message};}return result;},{productIds:items.map(item=>item.id)});}
      throw fail('未知的妙手工具操作');
    })().then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,code:error.code,origins:error.origins,knownResult:!!error.knownResult,taskId:error.taskId,scopeChanged:!!error.scopeChanged,requestNotSent:!!error.requestNotSent,outcomeUnknown:!!error.outcomeUnknown}));return true;};
  chromeApi.runtime.onMessage.addListener(listener);return ()=>{chromeApi.runtime.onMessage.removeListener?.(listener);chromeApi.storage.onChanged?.removeListener?.(changed);for(const key of receiptGates.keys())releaseReceipt(key);};
}
