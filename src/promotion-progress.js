// Original inline FlashSaleStatusBar: modules/d2b760c75ca81a8843e9.js.
// The owner renders it only while running or after at least one processed activity.
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

export function promotionProgressState(value={}){
  const {isRunning=false,total=0,current=0,success=0,failed=0,skipped,currentActivityName='',runningLabel='创建中',doneLabel='创建完成'}=value;
  return {isRunning,total,current,success,failed,...(skipped?{skipped}:{}),currentActivityName,runningLabel,doneLabel,
    visible:!!isRunning||current>0,percent:total>0?Math.round(current/total*100):0};
}

export function renderPromotionProgress(value={}){
  const state=promotionProgressState(value);
  if(!state.visible)return '';
  return `<section class="surface promotion-progress" data-promotion-progress aria-label="活动创建进度">
    <div class="toolbar">
      <span class="promotion-progress-label">${escape(state.isRunning?state.runningLabel:state.doneLabel)}</span>
      <span class="promotion-progress-meter"><progress max="100" value="${state.percent}" aria-label="活动创建进度"></progress><span data-promotion-progress-percent>${state.percent}%</span></span>
      <span>进度：<strong data-promotion-progress-current>${escape(state.current)}</strong>/${escape(state.total)}</span>
      <span>成功：<strong data-promotion-progress-success>${escape(state.success)}</strong></span>
      <span>失败：<strong data-promotion-progress-failed>${escape(state.failed)}</strong></span>
      ${state.skipped?`<span>跳过：<strong>${escape(state.skipped)}</strong></span>`:''}
      ${state.isRunning&&state.currentActivityName?`<span class="muted promotion-progress-current" title="${escape(state.currentActivityName)}">当前: ${escape(state.currentActivityName)}</span>`:''}
      <div class="actions">${state.isRunning?'<button type="button" data-promotion-progress-action="stop">停止</button>':'<button type="button" data-promotion-progress-action="reset">重置</button>'}</div>
    </div>
  </section>`;
}

export function mountPromotionProgress(host,{state={},onStop,onReset,isCurrent=()=>true}={}){
  if(!host)return null;
  let current=state,disposed=false;
  const draw=()=>{
    const html=!disposed&&isCurrent()?renderPromotionProgress(current):'';
    host.hidden=!html;host.innerHTML=html;
  };
  const click=event=>{
    if(disposed||!isCurrent())return;
    const button=event.target.closest('[data-promotion-progress-action]');
    if(!button||!host.contains(button)||button.disabled)return;
    if(button.dataset.promotionProgressAction==='stop'&&current.isRunning)onStop?.();
    if(button.dataset.promotionProgressAction==='reset'&&!current.isRunning)onReset?.();
  };
  host.addEventListener('click',click);draw();
  return {update(next={}){if(!disposed){current=next;draw();}},
    destroy(){if(disposed)return;disposed=true;host.removeEventListener('click',click);host.innerHTML='';host.hidden=true;}};
}
