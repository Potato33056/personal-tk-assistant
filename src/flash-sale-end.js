import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const FLASH_END_DEFAULT_KEYWORD='星轨秒杀';
const idle=()=>({phase:'idle',total:0,current:0,success:0,failed:0,unknown:0,currentActivityName:'',summary:'',results:[]});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sameContext=(a,b)=>a?.sellerId===b?.sellerId&&a?.region===b?.region&&a?.origin===b?.origin;

export function flashSaleEndSelection(promotions,{keyword='',closeAll=false}={}){
  const unstarted=promotions.filter(promotion=>promotion.status===3);
  if(closeAll===true)return unstarted;
  if(typeof keyword!=='string'||!keyword.trim())return [];
  return unstarted.filter(promotion=>typeof promotion.name==='string'&&promotion.name.includes(keyword));
}

export async function collectUnstartedFlashSales(list,{shouldStop=()=>false,isCurrent=()=>true}={}){
  const promotions=[];let total=Infinity,context;
  for(let index=0;!shouldStop()&&isCurrent();index++){
    const data=await list({index,expected:context});
    if(!isCurrent())return {context,promotions:[],stopped:true};
    if(!data?.context?.sellerId||!data.context.region||!data.context.origin)throw new Error('未能确认当前店铺，活动列表已丢弃。');
    if(context&&!sameContext(context,data.context))throw Object.assign(new Error('店铺已切换，活动列表已丢弃。'),{scopeChanged:true,outcomeUnknown:false});
    context=data.context;
    if(data.pending)return {context,promotions:[],pending:data.pending};
    if(!Array.isArray(data.promotions))throw new Error('获取活动列表失败：响应缺少活动数据。');
    promotions.push(...data.promotions);
    if(Number.isSafeInteger(data.total)&&data.total>=0)total=data.total;
    if(data.promotions.length===0||promotions.length>=total)break;
  }
  return {context,promotions:promotions.filter(promotion=>promotion.status===3),stopped:shouldStop()||!isCurrent()};
}

export async function runFlashSaleEnd({keyword='',closeAll=false,list,end,shouldStop=()=>false,isCurrent=()=>true,sleep:wait=sleep,onProgress=()=>{}}){
  let state={...idle(),phase:'listing'};
  const update=patch=>{state={...state,...patch};onProgress({...state,results:[...state.results]});};
  update({});
  let collected;
  try{collected=await collectUnstartedFlashSales(list,{shouldStop,isCurrent});}
  catch(error){update({phase:'idle',error:error.message,summary:'',scopeChanged:error.scopeChanged===true});return state;}
  const {context,promotions}=collected;
  if(collected.pending){update({phase:'done',context,pending:collected.pending,summary:'上一笔活动操作结果待确认，请先到 Seller Center 核验，勿重复提交。'});return state;}
  if(collected.stopped){update({phase:'done',context,summary:'已停止：列表拉取阶段中断'});return state;}
  const targets=flashSaleEndSelection(promotions,{keyword,closeAll});
  if(!targets.length){update({phase:'idle',context,notice:!promotions.length||closeAll?'当前没有未开始的秒杀活动':`未找到标题包含「${keyword}」的活动（共 ${promotions.length} 个未开始活动）`});return state;}
  update({phase:'ending',context,total:targets.length});
  let stopped=false;
  for(const [index,promotion] of targets.entries()){
    if(shouldStop()||!isCurrent()){stopped=true;break;}
    update({current:index,currentActivityName:promotion.name});
    let result;
    try{result=await end({promotionId:promotion.id,name:promotion.name,expected:context});}
    catch(error){result={status:error.outcomeUnknown===false?'failed':'unknown',id:promotion.id,message:error.message,stop:true,scopeChanged:error.scopeChanged===true};}
    if(!result||!['ended','failed','unknown'].includes(result.status))result={status:'unknown',id:promotion.id,message:'终止秒杀活动结果未确认，请先到 Seller Center 核验，请勿直接重复操作。',stop:true};
    state.results=[...state.results,{...result,id:promotion.id,name:promotion.name}];
    if(result.pending)update({pending:result.pending});
    update({current:index+1,success:state.success+(result.status==='ended'?1:0),failed:state.failed+(result.status==='failed'?1:0),unknown:state.unknown+(result.status==='unknown'?1:0)});
    if(result.status==='unknown'){update({pending:result.pending||{id:promotion.id,name:promotion.name},summary:result.message});stopped=true;break;}
    if(result.stop||shouldStop()||!isCurrent()){stopped=true;break;}
    if(index<targets.length-1)await wait(200);
  }
  const summary=state.unknown?state.summary:stopped||shouldStop()||!isCurrent()?`已停止：已处理 ${state.current} / ${state.total}，成功 ${state.success}，失败 ${state.failed}`:`共结束 ${state.total} 个活动，成功 ${state.success}，失败 ${state.failed}`;
  update({phase:'done',currentActivityName:'',summary});return state;
}

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

// Content-script UI. The bridge owns scope/epoch checks, the shared promotion lock and durable pending intents.
export function mountFlashSaleEnd(host,{bridge,isCurrent=()=>true,onBusy=()=>{}}={}){
  let state=idle(),running=false,stopRequested=false,disposed=false,loadingPending=true,pending=null,context,keyword=FLASH_END_DEFAULT_KEYWORD,preferenceError='';
  const document=host.ownerDocument,controller=new AbortController(),signal=controller.signal;
  const status=document.createElement('div'),button=document.createElement('button'),dialog=document.createElement('dialog'),style=document.createElement('style');
  button.type='button';dialog.className='tk-flash-end-dialog';
  style.textContent='.tk-flash-end-dialog{width:min(560px,calc(100vw - 40px));max-height:85vh;overflow:auto;border:1px solid var(--line,#dce3ed);border-radius:12px;padding:22px;background:var(--surface,#fff);color:var(--ink,#142236);font:inherit}.tk-flash-end-dialog::backdrop{background:#0a152773}.tk-flash-end-dialog h3{margin:0 0 18px}.tk-flash-end-dialog label{display:flex;gap:8px;margin:12px 0}.tk-flash-end-dialog input[type=text]{display:block;box-sizing:border-box;width:100%;padding:9px;border:1px solid var(--line,#dce3ed);border-radius:7px;color:inherit;background:var(--surface,#fff);font:inherit}.tk-flash-end-dialog footer{display:flex;justify-content:flex-end;gap:9px;margin-top:20px}.tk-flash-end-progress progress{width:100%;accent-color:var(--accent,#1954c9)}.tk-flash-end-progress p{margin:6px 0}.tk-flash-end-progress ul{max-height:180px;overflow:auto;padding-left:20px}';
  style.textContent+=nativeDialogCSS+'dialog.tk-flash-end-dialog{--native-dialog-width:620px}.tk-native-dialog [data-flash-end-error]:empty{display:none}.tk-native-dialog [data-flash-end-error]{color:var(--xg-danger,#9e3e1a)}';
  host.append(style,status,button,dialog);
  const active=()=>!disposed&&host.isConnected&&isCurrent();
  function render(){
    if(!active())return;
    button.textContent=running?'停止结束':'批量结束秒杀活动（未开始状态）';button.disabled=loadingPending||!!pending;
    const listing=state.phase==='listing',ending=state.phase==='ending',done=state.phase==='done';
    status.className='tk-flash-end-progress';
    status.innerHTML=`${preferenceError?`<p role="alert">${esc(preferenceError)}</p>`:''}${state.error?`<p role="alert">${esc(state.error)}</p>`:''}${state.notice?`<p role="status">${esc(state.notice)}</p>`:''}
      ${state.phase!=='idle'?`<div><strong>${listing?'正在拉取活动列表…':ending?'正在结束活动…':'结束完成'}</strong> <button type="button" data-flash-end-action="${listing||ending?'stop':'reset'}">${listing||ending?'停止':'重置'}</button></div>
      <progress ${listing?'':`value="${state.current}" max="${state.total||1}"`}></progress>
      ${listing?'<p>请稍候，正在匹配可结束的活动…</p>':`<p>进度：${state.current}/${state.total||'—'} · 成功：${state.success} · 失败：${state.failed}${state.unknown?' · 待确认：'+state.unknown:''}${state.total?' · 完成度：'+Math.round(state.current/state.total*100)+'%':''}</p>`}
      ${ending&&state.currentActivityName?`<p>当前：${esc(state.currentActivityName)}</p>`:''}${done&&state.summary?`<p role="status">${esc(state.summary)}</p>`:''}`:''}
      ${stopRequested&&running?'<p role="status">正在停止，当前活动处理完成后不再继续</p>':''}
      ${pending?`<p role="alert">「${esc(pending.name||pending.promotionId||pending.id||'活动')}」活动操作结果待确认。请到商家后台核对活动记录，勿重复提交。</p><button type="button" data-flash-end-action="ack">我已核对活动记录</button>`:''}`;
  }
  async function refreshPending(){
    loadingPending=true;render();
    try{const data=await bridge.getPending({expected:context});if(!active())return false;context=data.context;pending=data.pending||null;if(typeof data.keyword==='string')keyword=data.keyword;return !pending;}
    catch(error){if(active())state={...state,error:error.message};return false;}
    finally{loadingPending=false;render();}
  }
  function stop(){stopRequested=true;if(state.phase==='listing')state={...state,summary:'已停止：列表拉取阶段中断'};else state={...state,summary:'正在停止，当前活动处理完成后不再继续'};render();}
  async function open(){
    if(running){stop();return;}
    if(!active()||!await refreshPending()||!active())return;
    const initial=String(keyword||FLASH_END_DEFAULT_KEYWORD).trim()||FLASH_END_DEFAULT_KEYWORD;
    dialog.innerHTML=`<form><header><h3>批量结束秒杀活动</h3><button type="button" class="native-dialog-close" tabindex="-1" aria-label="关闭" data-flash-end-close>×</button></header><label>标题关键词<input type="text" name="keyword" autofocus aria-label="标题关键词" placeholder="例如：星轨秒杀" maxlength="30" value="${esc(initial)}"></label>
      <label><input type="checkbox" name="closeAll">全部关闭</label><p class="native-dialog-warning" data-flash-end-note>仅终止未开始，并且活动标题中包含所填关键词的秒杀活动</p><p role="alert" data-flash-end-error></p><footer><button type="button" data-flash-end-cancel>取消</button><button type="submit" class="native-dialog-danger">确认结束</button></footer></form>`;
    nativeDialogLayout(dialog,{form:true});
    dialog.showModal();
  }
  button.addEventListener('click',()=>{void open();},{signal});
  status.addEventListener('click',async event=>{
    const action=event.target.closest('button')?.dataset.flashEndAction;
    if(action==='stop')stop();
    if(action==='reset'&&!running){state=idle();render();}
    if(action==='ack'&&!running){
      const control=event.target.closest('button');control.disabled=true;
      try{await bridge.ackPending({expected:context,promotionId:pending?.promotionId||pending?.id,pendingToken:JSON.stringify(pending)});if(active()){pending=null;state=idle();await refreshPending();}}
      catch(error){if(active()){state={...state,error:error.message};if(/核对记录已更新/.test(error.message))await refreshPending();else render();}}
    }
  },{signal});
  dialog.addEventListener('click',event=>{if(event.target.closest('[data-flash-end-cancel],[data-flash-end-close]'))dialog.close();},{signal});
  dialog.addEventListener('change',event=>{
    if(event.target.name!=='closeAll')return;
    const field=dialog.querySelector('[name=keyword]');field.disabled=event.target.checked;if(event.target.checked)field.value='';
    dialog.querySelector('[data-flash-end-note]').textContent=event.target.checked?'将关闭所有未开始的秒杀活动，无需填写关键词':'仅终止未开始，并且活动标题中包含所填关键词的秒杀活动';
  },{signal});
  dialog.addEventListener('submit',async event=>{
    event.preventDefault();if(running||!active())return;
    const closeAll=dialog.querySelector('[name=closeAll]').checked,value=closeAll?'':dialog.querySelector('[name=keyword]').value.trim();
    if(!closeAll&&!value){dialog.querySelector('[data-flash-end-error]').textContent='请输入标题关键词';return;}
    keyword=value;dialog.close();preferenceError='';
    Promise.resolve().then(()=>bridge.saveKeyword?.(value)).catch(error=>{if(active()){preferenceError='保存标题关键词失败：'+error.message;render();}});
    running=true;stopRequested=false;onBusy(true);
    try{
      state=await runFlashSaleEnd({keyword:value,closeAll,list:options=>bridge.list({...options,expected:options.expected||context}),end:options=>bridge.end(options),
        shouldStop:()=>stopRequested,isCurrent:active,onProgress:progress=>{state=progress;if(progress.context)context=progress.context;if(progress.pending)pending=progress.pending;render();}});
      if(state.pending)pending=state.pending;
    }finally{running=false;onBusy(false);render();}
  },{signal});
  render();void refreshPending();
  return {open,stop,get busy(){return running;},destroy(){disposed=true;stopRequested=true;controller.abort();if(dialog.open)dialog.close();style.remove();status.remove();button.remove();dialog.remove();}};
}
