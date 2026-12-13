// Visible workflow: original modules/4596a9dd2aa354f01837.js; generation uses the caller's own service.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const clone=value=>structuredClone(value);
const idOf=product=>String(product.id??product.product_unique_id??'');
const titleOf=product=>String(product.title??product.product_name??'');
const metric=(product,key)=>product[key]??product.gmvInfos?.stats?.[key==='order_30d'?'unit_sold_cnt':'impression_cnt'];
const ready=row=>row?.status==='ready'&&!!row.optimizedTitle?.trim();
const unresolved=row=>!!row?.previewRequestId||!!row?.applyRequestId||['applying','pending'].includes(row?.applyStatus);
function titleReviewHint(rows){
  const preview=rows.some(row=>row?.previewRequestId);
  const apply=rows.some(row=>row?.applyRequestId||['applying','pending'].includes(row?.applyStatus));
  if(preview&&apply)return '请分别核对本人 AI 服务记录和商家后台的商品标题，勿重复提交。';
  return apply?'请先在商家后台核对商品标题，勿重复修改。':'请先核对本人 AI 服务记录，勿重复生成。';
}
export function titlePromptFingerprint(config){
  const text=JSON.stringify({enableCustomPrompt:!!config.enableCustomPrompt,customPrompt:config.enableCustomPrompt?config.customPrompt.trim():'',removeBrand:config.removeBrand});
  let hash=0;for(let index=0;index<text.length;index++)hash=(hash<<5)-hash+text.charCodeAt(index)|0;
  return Math.abs(hash).toString(36);
}
export function sortTitleWorkspaceProducts(products){
  const compare=(left,right)=>Number.isFinite(left)!==Number.isFinite(right)?Number.isFinite(left)?-1:1:Number.isFinite(left)&&left!==right?right-left:0;
  return products.map((product,index)=>({product,index})).sort((a,b)=>compare(metric(a.product,'order_30d'),metric(b.product,'order_30d'))||compare(metric(a.product,'pv_30d'),metric(b.product,'pv_30d'))||a.index-b.index).map(item=>item.product);
}
export function restoreTitleWorkspaceRow(product,cached){
  const row={productId:idOf(product),originalTitle:titleOf(product),optimizedTitle:'',titleZh:'',status:'idle',applyStatus:'idle'};
  if(!cached)return row;
  const text=String(cached.optimizedTitle||'').trim();let status=cached.status??cached.generateStatus??'idle';
  if(text)status='ready';else if(status==='previewing')status=cached.previewRequestId?'stale':'failed';else if(status==='ready')status='stale';
  const applyStatus=cached.applyStatus==='applying'?'pending':cached.applyStatus||'idle';
  return {...row,optimizedTitle:cached.optimizedTitle||'',titleZh:String(cached.titleZh||'').trim(),status,
    originalTitle:cached.previewRequestId&&cached.originalTitle||row.originalTitle,
    previewRequestId:cached.previewRequestId,promptFingerprint:cached.promptFingerprint,applyStatus,
    applyRequestId:cached.applyRequestId,applyPending:cached.applyPending,applyMessage:cached.applyMessage,
    uncertainAcknowledgements:cached.uncertainAcknowledgements,
    applyError:['failed','pending'].includes(applyStatus)?cached.applyError:undefined,
    error:status==='failed'?cached.error:status==='stale'?'缓存缺少预览标题，请重新生成后再应用':undefined};
}
export function titleWorkspaceTargets(state){return state.selected.size?state.ids.filter(id=>state.selected.has(id)):state.ids.slice();}
export function titleGenerationTargets(state,explicit){
  const wanted=new Set(explicit??titleWorkspaceTargets(state));
  const all=state.ids.filter(id=>wanted.has(id)),missing=all.filter(id=>!ready(state.rows[id]));
  return missing.length?missing:all.filter(id=>ready(state.rows[id]));
}
export function titleApplicationTargets(state){
  const all=titleWorkspaceTargets(state),available=all.filter(id=>ready(state.rows[id])&&!unresolved(state.rows[id]));
  const pending=available.filter(id=>state.rows[id].applyStatus!=='success');
  return pending.length?pending:!state.result&&!all.some(id=>unresolved(state.rows[id]))?available:[];
}
export function normalizeTitleWorkspaceResult(result){
  if(!result||typeof result!=='object'||Array.isArray(result))throw Object.assign(new Error('AI 返回的工作台数据格式错误'),{knownResult:true});
  const raw=String(result.t??'').trim(),zh=String(result.zh??'').trim();
  let t=raw;
  if(t.length>255){t=t.slice(0,255);const space=t.lastIndexOf(' ');if(space>-1)t=t.slice(0,space);t=t.replace(/,+$/,'');}
  if(!t)throw Object.assign(new Error('AI 返回的标题为空'),{knownResult:true});
  if(t.length<30)throw Object.assign(new Error('优化后标题长度不足 30 个字符'),{knownResult:true});
  return {t,zh};
}
function unknownError(error){return !error?.knownResult&&!error?.requestNotSent&&(error?.outcomeUnknown===true||error?.name==='AbortError'||['TIMEOUT','NETWORK_ERROR','INVALID_RESPONSE'].includes(error?.code)||!Number.isFinite(Number(error?.status))||Number(error.status)>=500);}
function applicationOutcome(result,id){
  if(result?.status==='unknown'||result?.unknown?.includes(id)||result?.verification==='unconfirmed')return 'pending';
  if(result?.succeeded?.includes(id)||['updated','pending_review','applied'].includes(result?.status))return 'success';
  return 'failed';
}

export function createTitleWorkspaceRunner(options={}){
  const products=sortTitleWorkspaceProducts(options.products??[]),productMap=new Map(products.map(product=>[idOf(product),product]));
  const defaults={enableCustomPrompt:false,customPrompt:options.defaultPrompt??'',removeBrand:true};
  const state={ids:products.map(idOf),rows:Object.fromEntries(products.map(product=>[idOf(product),restoreTitleWorkspaceRow(product)])),selected:new Set(options.initialSelectedIds??[]),
    preferences:{...defaults},page:1,pageSize:20,loaded:false,busy:false,phase:'',stopping:false,error:'',message:'',progress:null,result:null};
  let disposed=false,stopRequested=false,writeQueue=Promise.resolve(),retainedRows={};
  const current=()=>!disposed&&(options.isCurrent?.()??true);
  const update=()=>{
    if(state.phase==='generate'&&!state.stopping){const active=state.ids.findIndex(id=>state.rows[id].status==='previewing');if(active>=0)state.page=Math.floor(active/state.pageSize)+1;}
    options.onChange?.(state);
  };
  const persist=(nextRows=state.rows)=>{
    const rows=clone({...retainedRows,...nextRows});
    const operation=writeQueue.then(()=>options.saveRows?.(rows));
    writeQueue=operation.catch(()=>{});return operation;
  };
  const available=()=>current()&&state.loaded&&!state.busy;
  const assertCurrent=()=>{if(!current())throw Object.assign(new Error('店铺或地区已变化，当前预览不能继续修改，请返回商品管理后重新进入。'),{scopeChanged:true,requestNotSent:true});};
  function changedPreferences(next,{notify=true}={}){
    if(!available())return false;
    if(Object.values(state.rows).some(unresolved)){state.error='暂时无法修改生成设置。'+titleReviewHint(Object.values(state.rows));update();return false;}
    Object.assign(state.preferences,next);state.error='';if(notify)update();return true;
  }
  function begin(phase,total){state.busy=true;state.phase=phase;state.stopping=false;stopRequested=false;state.error='';state.message='';state.result=null;state.progress={current:0,total,success:0,failed:0,pending:0};options.onBusy?.(true);update();}
  function finish(){state.busy=false;state.stopping=false;state.phase='';options.onBusy?.(false);update();}
  const initialize=(async()=>{
    try{
      const [rows,prefs]=await Promise.all([options.loadRows?.(),options.loadPreferences?.()]);
      if(!current())return;
      retainedRows=rows??{};
      state.preferences={...defaults,...prefs};
      state.rows=Object.fromEntries(products.map(product=>[idOf(product),restoreTitleWorkspaceRow(product,rows?.[idOf(product)])]));
      state.selected=new Set([...state.selected].filter(id=>productMap.has(id)));state.loaded=true;update();
      if(options.autoGenerate&&state.ids.some(id=>!ready(state.rows[id]))){
        if(state.ids.some(id=>unresolved(state.rows[id]))){state.error=titleReviewHint(state.ids.map(id=>state.rows[id]));update();}
        else{
          const ids=state.ids.filter(id=>!ready(state.rows[id])&&!(state.rows[id].status==='failed'&&state.rows[id].uncertainAcknowledgements?.some(item=>item.kind==='preview')));
          if(ids.length)await generate(ids);
        }
      }
    }catch(error){state.error='无法读取原任务，已暂停提交；请恢复存储后重新打开工作台';options.onError?.(error);update();}
  })();
  async function generate(explicit){
    if(!available())return;
    const targets=titleGenerationTargets(state,explicit);
    if(!targets.length)return;
    if(targets.some(id=>unresolved(state.rows[id]))){state.error=titleReviewHint(targets.map(id=>state.rows[id]));update();return;}
    if(state.preferences.enableCustomPrompt&&!state.preferences.customPrompt.trim()){state.error='自定义AI优化指令 不能为空';update();return;}
    if(typeof options.generate!=='function'){state.error='本人标题生成服务未接入';update();return;}
    begin('generate',targets.length);
    let cursor=0;
    try{
      await options.savePreferences?.(clone(state.preferences));assertCurrent();
      const fingerprint=titlePromptFingerprint(state.preferences),promptConfig=clone(state.preferences);
      await Promise.all(Array.from({length:Math.min(2,targets.length)},async()=>{
        while(cursor<targets.length&&!stopRequested&&current()){
          const id=targets[cursor++],row=state.rows[id],requestId='title-preview-'+crypto.randomUUID();
          const previous=clone(row);let outcome='pending',sent=false;
          try{
            Object.assign(row,{status:'previewing',previewRequestId:requestId,error:undefined});await persist();
            assertCurrent();if(stopRequested){Object.assign(row,previous);await persist();break;}
            update();sent=true;
            const value=normalizeTitleWorkspaceResult(await options.generate({product:productMap.get(id),originalTitle:row.originalTitle,region:options.region??options.scope?.region,
              promptConfig,requestId,signal:options.signal}));
            Object.assign(row,{optimizedTitle:value.t,titleZh:value.zh,status:'ready',previewRequestId:undefined,promptFingerprint:fingerprint,
              applyStatus:'idle',applyRequestId:undefined,applyPending:undefined,applyError:undefined,applyMessage:undefined,error:undefined});
            await persist();outcome='success';
          }catch(error){
            const unknown=sent&&unknownError(error);outcome=unknown?'pending':'failed';
            Object.assign(row,{status:previous.optimizedTitle?'ready':unknown?'stale':'failed',error:error.message,
              previewRequestId:unknown?requestId:undefined});
            if(unknown||error.scopeChanged||!sent)stopRequested=true;
            try{await persist();}catch{stopRequested=true;row.previewRequestId=sent?requestId:undefined;state.error='无法保存标题任务，已暂停提交；请恢复存储后继续原任务';}
            if(error.scopeChanged)options.onScopeChanged?.(error);
            if(!sent){state.error=state.error||error.message;options.onError?.(error);}
          }finally{
            state.progress.current++;state.progress[outcome]++;update();
          }
        }
      }));
      state.result={phase:'generate',status:stopRequested||!current()?'stopped':'completed',...state.progress};
    }catch(error){state.error=error.message;options.onError?.(error);}
    finally{finish();}
  }
  async function apply(){
    if(!available())return;
    const targets=titleApplicationTargets(state);
    if(!targets.length){state.error='当前没有已生成的标题，请先勾选商品并生成标题';update();return;}
    if(typeof options.apply!=='function'){state.error='商品标题写入服务未接入';update();return;}
    begin('apply',targets.length);
    try{
      for(const id of targets){
        if(stopRequested||!current())break;
        const row=state.rows[id],requestId='title-apply-'+crypto.randomUUID();let sent=false,outcome='pending';
        try{
          Object.assign(row,{applyStatus:'applying',applyRequestId:requestId,applyPending:undefined,applyError:undefined});await persist();assertCurrent();
          if(stopRequested){row.applyStatus='idle';row.applyRequestId=undefined;await persist();break;}
          update();sent=true;
          const result=await options.apply({productId:id,title:row.optimizedTitle,previousTitle:row.originalTitle,product:productMap.get(id),requestId});
          outcome=applicationOutcome(result,id);
          row.applyStatus=outcome==='pending'?'pending':outcome;row.applyRequestId=outcome==='pending'?requestId:undefined;
          row.applyPending=outcome==='pending'&&result?.pending?clone(result.pending):undefined;
          row.applyError=outcome==='success'?undefined:result?.reason??result?.message??result?.failed?.find(item=>item.id===id)?.reason??'标题修改未完成';
          row.applyMessage=result?.status==='pending_review'?'已提交审核':outcome==='success'?'已修改':undefined;
          if(outcome==='success'&&result?.status!=='pending_review')row.originalTitle=row.optimizedTitle;
          if(outcome==='pending'||result?.stop)stopRequested=true;
          await persist();options.onProductSettled?.({productId:id,outcome,result});
        }catch(error){
          outcome=sent&&unknownError(error)?'pending':'failed';row.applyStatus=outcome;row.applyError=error.message;row.applyRequestId=outcome==='pending'?requestId:undefined;
          if(outcome==='pending'||error.scopeChanged||!sent)stopRequested=true;
          try{await persist();}catch{stopRequested=true;state.error='无法保存标题修改结果，请先核对商家后台。';}
          if(error.scopeChanged)options.onScopeChanged?.(error);
        }finally{state.progress.current++;state.progress[outcome==='success'?'success':outcome==='failed'?'failed':'pending']++;update();}
      }
      state.result={phase:'apply',status:stopRequested||!current()?'stopped':state.progress.failed?'failed':'completed',...state.progress,
        remainingIds:targets.slice(state.progress.current)};
    }finally{finish();}
  }
  async function ack(kind,id,requestId){
    if(!available())return false;
    const field=kind==='preview'?'previewRequestId':kind==='apply'?'applyRequestId':null,row=state.rows[id];
    if(!field||!row||typeof requestId!=='string'||!requestId||row[field]!==requestId){
      state.error='待核对的标题请求已变化，请重新读取后核对。';update();return false;
    }
    if(typeof options.acknowledgeUncertain!=='function'){
      state.error='当前标题任务的核验入口未接入，请返回后重新打开工作台。';update();return false;
    }
    const before=clone(row),workerPendingToken=kind==='apply'&&before.applyPending?clone(before.applyPending):undefined;
    state.busy=true;state.phase='ack';state.error='';state.message='';options.onBusy?.(true);update();
    try{
      assertCurrent();
      const acknowledged=await options.acknowledgeUncertain({productId:id,kind,requestId,...(workerPendingToken?{workerPendingToken}:{})});
      assertCurrent();
      if(state.rows[id]?.[field]!==requestId)throw new Error('待核对的标题请求已变化，请重新读取后核对。');
      const next=clone(before),audit={kind,requestId,acknowledgedAt:(options.now??Date.now)(),outcome:'unknown',
        ...(workerPendingToken?{workerPendingToken}:{})};
      next.uncertainAcknowledgements=[...(Array.isArray(before.uncertainAcknowledgements)?before.uncertainAcknowledgements:[]),audit];
      if(kind==='preview'){
        const recovered=acknowledged?.preview?normalizeTitleWorkspaceResult(acknowledged.preview):null;
        next.previewRequestId=undefined;next.status=recovered||next.optimizedTitle?.trim()?'ready':'failed';
        if(recovered){next.optimizedTitle=recovered.t;next.titleZh=recovered.zh;audit.recoveredPreview=true;next.error=undefined;}
        else next.error='已核对本人服务记录；原请求结果仍未确认，未自动重新生成。';
      }else{
        next.applyRequestId=undefined;next.applyPending=undefined;next.applyStatus='failed';next.applyMessage=undefined;
        next.applyError='已在商家后台核对；未将原请求标记为修改成功，未自动重新提交。';
      }
      await persist({...state.rows,[id]:next});assertCurrent();
      state.rows[id]=next;state.result=null;state.message=kind==='preview'?(audit.recoveredPreview?'已恢复本人服务实际完成的预览，未自动修改商品。':'已记录本人服务核验，未自动重新生成。'):'已记录商家后台核验，未自动重新提交。';
      return true;
    }catch(error){
      state.error=error.message;options.onError?.(error);if(error.scopeChanged)options.onScopeChanged?.(error);return false;
    }finally{finish();}
  }
  return {state,products,ready:initialize,generate,apply,ack,preferences:changedPreferences,
    select(ids){if(available()){state.selected=new Set(ids.filter(id=>state.ids.includes(id)));update();}},
    page(page,pageSize=state.pageSize){state.pageSize=pageSize;state.page=Math.max(1,Math.min(page,Math.max(1,Math.ceil(state.ids.length/pageSize))));update();},
    stop(){if(state.busy){stopRequested=true;state.stopping=true;update();}},
    clearable(){return titleWorkspaceTargets(state).filter(id=>{const row=state.rows[id];return !unresolved(row)&&!!(row.optimizedTitle||row.titleZh||row.status!=='idle'||row.applyStatus!=='idle'||row.error);});},
    async clear(ids){if(!available())return;for(const id of ids){if(state.rows[id]&&!unresolved(state.rows[id])){const previous=state.rows[id];state.rows[id]={...restoreTitleWorkspaceRow({...productMap.get(id),title:previous.originalTitle}),uncertainAcknowledgements:previous.uncertainAcknowledgements};}}await persist();state.message=`已清除 ${ids.length} 个商品的生成结果`;update();},
    remove(){if(!available())return;state.ids=state.ids.filter(id=>!state.selected.has(id));state.selected.clear();state.page=Math.min(state.page,Math.max(1,Math.ceil(state.ids.length/state.pageSize)));update();},
    destroy(){disposed=true;stopRequested=true;},isCurrent:current};
}

const statusNames={idle:'待预览',previewing:'生成中',ready:'等待修改',stale:'已失效',failed:'生成失败'};
function originalConfirm(modal,title,message,ok){
  if(!modal||modal.open)return Promise.resolve(false);
  const form=document.createElement('form');form.method='dialog';form.className='modal-layout modal-layout--compact module-confirm-dialog title-confirm-dialog';form.innerHTML=`<div class="modal-head"><h2>${esc(title)}</h2></div><div class="modal-body"><p>${esc(message)}</p></div><div class="modal-foot"><button value="cancel">取消</button><button class="danger-primary" value="ok">${esc(ok)}</button></div>`;
  modal.replaceChildren(form);modal.returnValue='';modal.showModal();return new Promise(resolve=>modal.addEventListener('close',()=>resolve(modal.returnValue==='ok'),{once:true}));
}
export function mountTitleWorkspace(host,options={}){
  if(!host)return null;
  let runner,disposed=false;
  const draw=()=>{
    if(disposed||!runner)return;
    const state=runner.state,busy=state.busy||!state.loaded,disabled=busy?'disabled':'',targets=titleWorkspaceTargets(state),generated=targets.filter(id=>ready(state.rows[id])).length;
    const productMap=new Map(runner.products.map(product=>[idOf(product),product])),start=(state.page-1)*state.pageSize,ids=state.ids.slice(start,start+state.pageSize);
    const applyTargets=titleApplicationTargets(state),notApplied=applyTargets.filter(id=>state.rows[id].applyStatus!=='success');
    const applyLabel=state.phase==='apply'?`正在修改 (${state.progress.current}/${state.progress.total})`:notApplied.length?`${state.result?.phase==='apply'&&['stopped','failed'].includes(state.result.status)?'继续修改':'批量修改标题'} (${notApplied.length})`:applyTargets.length?`再次修改标题 (${applyTargets.length})`:targets.length&&generated===targets.length&&targets.every(id=>state.rows[id].applyStatus==='success')?'已全部修改':'批量修改标题';
    const message=state.result?.phase==='apply'?`标题修改${state.result.status==='stopped'?'已停止':'完成'}，共 ${state.result.total} 个，成功 ${state.result.success} 个，失败 ${state.result.failed} 个${state.result.pending?`，待确认 ${state.result.pending} 个`:''}${state.result.remainingIds?.length?`，剩余 ${state.result.remainingIds.length} 个`:''}`:state.message;
    const table=host.querySelector('.table-wrap'),scrollTop=table?.scrollTop??0,scrollLeft=table?.scrollLeft??0;
    const pendingCount=targets.filter(id=>unresolved(state.rows[id])).length;
    const selectedElsewhere=state.selected.size?targets.length-ids.filter(id=>state.selected.has(id)).length:0;
    const scopeHint=state.selected.size?(selectedElsewhere?`含其他页 ${selectedElsewhere} 个`:'翻页保留勾选'):'未勾选时按整个工作台批量处理';
    const active=host.ownerDocument?.activeElement;
    const restoreFocus=active&&host.contains(active)&&active.matches('[data-title-id], [data-title-all], [data-title-custom]')?active:null;
    host.innerHTML=`<section class="workspace-stack title-workspace" aria-busy="${busy}"><header class="title-workspace-header"><div><h2>AI 标题工作台</h2>
      <p>生成预览使用已配置的 AI 服务额度。修改标题会写入商家后台。</p></div>
      <div class="toolbar title-workspace-actions">
      <button type="button" data-title-action="back" ${state.busy?'disabled':''}>返回商品管理</button>
      <button type="button" data-title-action="clear" ${busy||!state.ids.some(id=>['ready','stale','failed'].includes(state.rows[id].status))?'disabled':''}>清除生成的标题</button>
      <button type="button" class="${applyTargets.length?'primary':''}" data-title-action="apply" ${busy||!applyTargets.length?'disabled':''}>${applyLabel}</button></div></header>
      ${state.error?`<p class="notice error" role="alert">${esc(state.error)}</p>`:''}${message?`<p role="status">${esc(message)}</p>`:''}
      ${state.busy&&state.phase!=='ack'?`<div class="toolbar" role="status"><span>${state.phase==='apply'?'正在修改标题':'正在生成标题'} · 已完成 ${state.progress.current}/${state.progress.total} · 成功 ${state.progress.success} · 失败 ${state.progress.failed}${state.phase==='generate'?` · 待确认 ${state.progress.pending}`:''}</span><progress value="${state.progress.current}" max="${state.progress.total}"></progress><button type="button" data-title-action="stop" ${state.stopping?'disabled':''}>${state.stopping?(state.phase==='apply'?'当前商品完成后停止':'当前生成中的商品完成后停止'):(state.phase==='apply'?'停止修改':'停止生成')}</button></div>`:''}
      <div class="title-workspace-catalog"><div class="title-workspace-controls">
      <div class="toolbar title-workspace-tools">
        <span><strong>${state.selected.size?'已勾选':'当前工作台'} ${targets.length} 个商品</strong>${targets.length?`（${scopeHint}）`:''} · 已生成新标题 ${generated} 个 · 待生成 ${targets.length-generated} 个${pendingCount?`<b> · 待核对 ${pendingCount} 个</b>`:''}</span>
        ${state.selected.size?`<button type="button" data-title-action="remove" ${disabled}>批量移出</button>`:''}
        <label class="check"><input type="checkbox" data-title-custom aria-label="启用自定义AI优化指令" ${state.preferences.enableCustomPrompt?'checked':''} ${disabled}>自定义AI优化指令</label>
        <button type="button" class="${applyTargets.length?'':'primary'}" data-title-action="generate" ${busy||!targets.length?'disabled':''}>${targets.length?(targets.length-generated?`开始生成新标题 (${targets.length-generated})`:'重新生成新标题'):'暂无可生成商品'}</button>
      </div>
      ${state.preferences.enableCustomPrompt?`<section class="title-workspace-prompt"><div class="toolbar"><h2>自定义AI优化指令</h2><button type="button" data-title-action="restore" ${disabled}>恢复默认</button></div><textarea data-title-prompt aria-label="自定义标题优化指令" maxlength="10000" placeholder="输入标题优化指令" ${disabled}>${esc(state.preferences.customPrompt)}</textarea></section>`:''}
      </div>
      <div class="table-wrap"><table class="title-preview-table"><thead><tr><th><input type="checkbox" data-title-all aria-label="选择当前页商品" ${ids.length&&ids.every(id=>state.selected.has(id))?'checked':''} ${busy||!ids.length?'disabled':''}></th><th>商品信息</th><th>AI 生成新标题</th></tr></thead><tbody>
      ${ids.map(id=>{const product=productMap.get(id),row=state.rows[id],image=product.image??product.product_pic,applied=row.applyStatus==='success',pending=['pending','applying'].includes(row.applyStatus);
        const finite=value=>Number.isFinite(value)?value.toLocaleString():'—';
        return `<tr data-title-product-id="${esc(id)}"><td><input type="checkbox" data-title-id="${esc(id)}" aria-label="选择商品 ${esc(titleOf(product))}" ${state.selected.has(id)?'checked':''} ${disabled}></td>
        <td><div class="product-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}<div class="product-details"><span title="${esc(row.originalTitle)}">${esc(row.originalTitle)}</span><small>ID: ${esc(id)}</small><small>${esc(product.categoryName??product.category_name??'未分类')} · ${esc(options.exposureDays??30)}天曝光: ${finite(metric(product,'pv_30d'))} · 销量: ${finite(metric(product,'order_30d'))}</small></div></div></td>
        <td><p>新标题:</p><div>${esc(row.optimizedTitle||(row.status==='previewing'?'AI 正在重写标题…':row.previewRequestId?'请先核对本人 AI 服务记录':'点击开始生成标题预览'))}</div><p>中文意思:</p><div>${esc(row.titleZh||(row.status==='previewing'?'正在同步生成中文释义…':row.optimizedTitle?'暂无中文释义':row.previewRequestId?'待核对':'生成完成后将在这里显示中文意思'))}</div>
        <small class="title-row-status" data-state="${unresolved(row)?'pending':applied?'saved':row.applyError||row.status==='failed'?'failed':'idle'}">${row.optimizedTitle.length} / 255 · ${esc(unresolved(row)?'待核对':applied?row.applyMessage||'已修改':statusNames[row.status]||'待预览')}</small>
        ${row.applyError||row.error&&!(row.status==='stale'&&unresolved(row))?`<p role="status">${esc(row.applyError||row.error)}</p>`:''}<div class="actions">
        ${row.previewRequestId?`<button type="button" data-title-action="ack-preview" data-id="${esc(id)}" data-request-id="${esc(row.previewRequestId)}" ${disabled}>已核对本人服务记录</button>`:''}
        ${row.applyRequestId?`<button type="button" data-title-action="ack-apply" data-id="${esc(id)}" data-request-id="${esc(row.applyRequestId)}" ${disabled}>已在商家后台核对</button>`:''}
        ${['idle','failed','stale'].includes(row.status)&&!unresolved(row)?`<button type="button" data-title-action="generate-one" data-id="${esc(id)}" ${disabled}>${row.status==='idle'?'生成新标题':'重新生成'}</button>`:''}
        ${ready(row)&&!applied?`<button type="button" data-title-action="editor" data-id="${esc(id)}" ${busy?'disabled':''}>立即修改</button>`:''}</div></td></tr>`;}).join('')||'<tr><td colspan="3">当前工作台中没有商品</td></tr>'}</tbody></table></div>
      ${state.ids.length>state.pageSize?`<div class="pagination"><span>共 ${state.ids.length} 条</span><button type="button" data-title-action="prev" ${state.page===1?'disabled':''}>上一页</button><span>${state.page} / ${Math.ceil(state.ids.length/state.pageSize)}</span><button type="button" data-title-action="next" ${start+state.pageSize>=state.ids.length?'disabled':''}>下一页</button><label>每页 <select data-title-size aria-label="每页标题商品数量">${[20,50,100].map(size=>`<option value="${size}" ${state.pageSize===size?'selected':''}>${size}</option>`).join('')}</select> 条</label></div>`:''}</div>
    </section>`;
    const nextTable=host.querySelector('.table-wrap');if(nextTable){nextTable.scrollTop=scrollTop;nextTable.scrollLeft=scrollLeft;}
    const all=host.querySelector('[data-title-all]');if(all)all.indeterminate=ids.some(id=>state.selected.has(id))&&!ids.every(id=>state.selected.has(id));
    if(restoreFocus){
      const attr=['data-title-id','data-title-all','data-title-custom'].find(key=>restoreFocus.hasAttribute(key));
      const next=[...host.querySelectorAll(`[${attr}]`)].find(node=>node.getAttribute(attr)===restoreFocus.getAttribute(attr));
      next?.focus({preventScroll:true});
    }
  };
  runner=createTitleWorkspaceRunner({...options,onChange:state=>{draw();options.onChange?.(state);}});
  const fail=error=>{runner.state.error=error.message;options.onError?.(error);draw();};
  const click=async event=>{
    const button=event.target.closest('[data-title-action]');if(!button||button.disabled)return;
    const action=button.dataset.titleAction,id=button.dataset.id;
    try{
      if(action==='generate')await runner.generate();
      if(action==='generate-one'){if(runner.state.selected.size&&!runner.state.selected.has(id))runner.select([...runner.state.selected,id]);await runner.generate([id]);}
      if(action==='apply')await runner.apply();
      if(action==='ack-preview'||action==='ack-apply')await runner.ack(action==='ack-preview'?'preview':'apply',id,button.dataset.requestId);
      if(action==='stop')runner.stop();
      if(action==='editor')await options.openEditor?.(id);
      if(action==='back')options.onBack?.();
      if(action==='prev'||action==='next')runner.page(runner.state.page+(action==='next'?1:-1));
      if(action==='restore')runner.preferences({customPrompt:options.defaultPrompt??''});
      if(action==='clear'){
        const ids=runner.clearable(),selected=runner.state.selected.size;
        const pending=titleWorkspaceTargets(runner.state).map(id=>runner.state.rows[id]).filter(unresolved);
        if(!ids.length){runner.state.error=pending.length?'待核对的记录已保留。'+titleReviewHint(pending):'当前没有可清除的生成结果';draw();return;}
        if(ids.length&&await originalConfirm(options.modal,selected?'清除已勾选商品的生成结果？':'清除当前工作台全部生成结果？',
          `${selected?'将清除已勾选的':'将清除当前工作台'} ${ids.length} 个商品的生成结果。已消耗的 AI 额度不会退回。${pending.length?`另有 ${pending.length} 个商品待核对，将保留这些记录。${titleReviewHint(pending)}`:''}`,'确认清除'))await runner.clear(ids);
      }
      if(action==='remove'){
        const hasResults=[...runner.state.selected].some(id=>runner.state.rows[id]?.optimizedTitle&&['ready','stale'].includes(runner.state.rows[id].status));
        if(!hasResults||await originalConfirm(options.modal,'移出所选商品？','移出只影响当前工作台列表。已保存的生成结果仍会保留，再次进入时可恢复；已消耗的 AI 额度不会退回。','确认移出'))runner.remove();
      }
    }catch(error){fail(error);}
  };
  const change=event=>{
    const input=event.target,state=runner.state;
    if(input.matches('[data-title-id]')){const ids=new Set(state.selected);if(input.checked)ids.add(input.dataset.titleId);else ids.delete(input.dataset.titleId);runner.select([...ids]);}
    if(input.matches('[data-title-all]')){const ids=new Set(state.selected);for(const id of state.ids.slice((state.page-1)*state.pageSize,state.page*state.pageSize)){if(input.checked)ids.add(id);else ids.delete(id);}runner.select([...ids]);}
    if(input.matches('[data-title-size]'))runner.page(1,Number(input.value));
    if(input.matches('[data-title-custom]'))runner.preferences({enableCustomPrompt:input.checked});
  };
  const input=event=>{if(event.target.matches('[data-title-prompt]')&&!runner.preferences({customPrompt:event.target.value},{notify:false}))draw();};
  host.addEventListener('click',click);host.addEventListener('change',change);host.addEventListener('input',input);draw();
  return {...runner,destroy(){disposed=true;runner.destroy();host.removeEventListener('click',click);host.removeEventListener('change',change);host.removeEventListener('input',input);}};
}
