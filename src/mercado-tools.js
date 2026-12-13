import {normalizeMercadoConfig,mercadoBrand,MERCADO_DEFAULT_AI_TITLE_PROMPT,MERCADO_DEFAULT_AI_DESC_PROMPT} from './mercado-tools-model.js';
import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
const mercadoDialogCSS=nativeDialogCSS+String.raw`
dialog[data-mercado-dialog]{--native-dialog-width:760px}
[data-mercado-dialog] .mercado-brand-settings{padding:14px 16px;margin-bottom:18px;border:1px solid var(--native-line);border-radius:8px;background:var(--native-soft)}
[data-mercado-dialog] .mercado-brand-heading{display:flex;gap:12px;align-items:center;justify-content:space-between}
[data-mercado-dialog] .mercado-brand-heading p{margin:0;color:var(--native-ink);font-weight:600}
[data-mercado-dialog] .mercado-brand-settings small{display:block;margin:7px 0 14px;color:var(--native-muted);font-size:12px}
[data-mercado-dialog] button[role=switch]{min-width:60px;background:var(--native-soft)}
[data-mercado-dialog] button[role=switch][aria-checked=true]{background:var(--native-button);border-color:var(--native-button);color:var(--native-button-text)}
[data-mercado-dialog] textarea{min-height:140px}
[data-mercado-dialog] .mercado-error-table-wrap{overflow:auto;margin-top:16px;border:1px solid var(--native-line);border-radius:8px}
[data-mercado-dialog] table{width:100%;min-width:520px;border-collapse:collapse;table-layout:fixed;font-size:13px}
[data-mercado-dialog] th{padding:11px 12px;text-align:left;background:var(--native-soft);color:var(--native-ink);font-size:12px;font-weight:600}
[data-mercado-dialog] th:first-child{width:150px}[data-mercado-dialog] th:nth-child(2){width:110px}
[data-mercado-dialog] td{padding:12px;vertical-align:top;overflow-wrap:anywhere;border-top:1px solid var(--native-line)}
[data-mercado-dialog] td p{font-size:12px;margin:0 0 8px}[data-mercado-dialog] td p:last-child{margin-bottom:0}
[data-mercado-dialog] [data-expand]{margin-top:14px}
@media(max-width:540px){[data-mercado-dialog] .mercado-brand-settings{padding:12px}[data-mercado-dialog] table{min-width:480px}}
`;
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function renderMercadoTools(state){const progress=state.progress||{},busy=state.busy||progress.running,percent=progress.total?Math.min(100,Math.max(0,Math.round(progress.processed/progress.total*100))):0;
  return `<style>[data-mercado-tools]{display:grid;gap:10px;min-width:0}[data-mercado-tools] header,[data-mercado-tools] .mercado-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}[data-mercado-tools] header{justify-content:space-between}[data-mercado-tools] .mercado-log{max-height:160px;overflow:auto;font-size:12px;line-height:1.7}[data-mercado-tools] .mercado-log p{margin:0}[data-mercado-tools] small{display:block}[data-mercado-tools] progress{width:100%}${mercadoDialogCSS}</style>
  <div data-mercado-tools><header><strong>美客多商品信息优化</strong><button type="button" data-mercado-action="minimize">${state.minimized?'展开':'收起'}</button></header>${state.minimized?'':`
  <div class="mercado-actions"><button type="button" data-mercado-action="config">配置指令</button><button type="button" data-mercado-action="refresh" ${state.refreshing?'disabled':''}>刷新 ${state.total!=null?'('+state.total+')':''}</button><button type="button" data-mercado-action="${busy?'stop':'start'}">${busy?'停止':'优化全部商品信息'}</button></div>
  <p role="status">${esc(state.error||state.notice||(state.captured?'已捕获妙手采集箱请求 · '+(state.total??'?')+' 条':'请先在妙手ERP采集箱页面触发一次搜索/翻页'))}</p>
  <div class="mercado-actions"><span>已缓存：${state.counts?.title||0} 条标题，${state.counts?.description||0} 条描述</span>${state.counts?.title||state.counts?.description?'<button type="button" data-mercado-action="clearCache">清除缓存</button>':''}</div>
  ${progress.running||progress.processed>0||progress.failed>0?`<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><div class="mercado-actions"><span>进度：${progress.processed||0}/${progress.total||'-'}</span><span>成功：${progress.success||0}</span><span>失败：${progress.failed||0}</span>${progress.pending?'<span>待核对：'+progress.pending+'</span>':''}${progress.failed?'<button type="button" data-mercado-action="errors">查看错误</button>':''}<span>页：${progress.pageNo||0}</span>${progress.phase?'<span>阶段：'+esc(progress.phase)+'</span>':''}</div><progress max="100" value="${percent}"></progress><p>${esc(progress.message)}</p></div>`:''}
  ${(state.pending||[]).length?`<div>${state.pending.map((marker,index)=>`<p>商品 ${esc(marker.detailId)} ${marker.kind==='save'?'保存':'AI'+(marker.field==='title'?'标题':'描述')}结果待核对${marker.taskId?`<small>本地AI任务 ${esc(marker.taskId)}</small>`:''}<button type="button" data-mercado-action="ack" data-pending-index="${index}" ${busy?'disabled':''}>已核对记录</button></p>`).join('')}<small>请先核验本人AI任务记录或ERP采集箱，再决定是否重新发起。</small></div>`:''}
  ${state.logs?.length?`<div><div class="mercado-actions"><strong>日志</strong><button type="button" data-mercado-action="clearLogs">清空</button></div><div class="mercado-log">${state.logs.map(entry=>`<p data-level="${esc(entry.level)}"><time>${esc(new Date(entry.ts).toLocaleTimeString())}</time> ${esc(entry.msg)}</p>`).join('')}</div></div>`:''}`}</div>`;
}
export function mountMercadoTools(container,{request,subscribeProgress,subscribeCapture,isCurrent=()=>container.isConnected,confirm=message=>globalThis.confirm(message)}={}){
  const state={captured:false,total:null,config:normalizeMercadoConfig(),counts:{title:0,description:0},logs:[],errors:[],pending:[],busy:false,error:'',notice:'',minimized:false};let disposed=false,revision=0,dialog=null,dialogKind='',initialized=false;
  const current=()=>!disposed&&isCurrent(),paint=()=>{if(current())container.innerHTML=renderMercadoTools(state);};
  const apply=data=>{if(data&&typeof data==='object'){Object.assign(state,data);if(data.progress?.running===false)state.notice='';}paint();};
  const load=async()=>{const value=++revision;try{const data=await request({action:'state'});if(current()&&value===revision){initialized=true;apply(data);}}catch(error){if(current()&&value===revision){state.error=error.message;paint();}}};
  const appendDialog=node=>{dialog?.close();dialog?.remove();dialog=node;node.setAttribute('data-mercado-dialog','');nativeDialogLayout(node);const initialFocus=node.querySelector('button:not([data-error-close]):not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)'),root=container.getRootNode();(root.nodeType===9?container.ownerDocument.body:root).append(node);node.showModal();initialFocus?.focus({preventScroll:true});};
  const config=()=>{
    const draft=normalizeMercadoConfig(state.config),node=container.ownerDocument.createElement('dialog');dialogKind='config';
    node.innerHTML=`<header><h3>AI优化 - 自定义指令</h3><button type="button" class="native-dialog-close" data-config-save aria-label="关闭并保存">×</button></header><section class="mercado-brand-settings"><div class="mercado-brand-heading"><p>品牌填充</p><button type="button" role="switch" aria-label="品牌填充" aria-checked="${draft.mercadoForceBrand}">${draft.mercadoForceBrand?'打开':'关闭'}</button></div><small>关闭时仅空品牌补齐，打开时覆盖已有品牌</small><label>品牌<input name="mercadoBrandName" value="${esc(draft.mercadoBrandName)}" placeholder="无" maxlength="80"></label></section><label>标题优化指令<textarea name="customPrompt" maxlength="1500">${esc(draft.customPrompt||MERCADO_DEFAULT_AI_TITLE_PROMPT)}</textarea></label><label>描述优化指令<textarea name="customDescPrompt" maxlength="1500">${esc(draft.customDescPrompt||MERCADO_DEFAULT_AI_DESC_PROMPT)}</textarea></label><p data-config-error role="alert"></p><footer><span></span><button type="button" class="native-dialog-primary" data-config-save>保存并关闭</button></footer>`;
    const save=async()=>{draft.mercadoBrandName=mercadoBrand(node.querySelector('[name=mercadoBrandName]').value);draft.customPrompt=node.querySelector('[name=customPrompt]').value;draft.customDescPrompt=node.querySelector('[name=customDescPrompt]').value;
      try{const result=await request({action:'saveConfig',config:draft});if(current()){state.config=result;node.close();paint();}}catch(error){node.querySelector('[data-config-error]').textContent=error.message;}};
    node.querySelector('[role=switch]').addEventListener('click',event=>{draft.mercadoForceBrand=!draft.mercadoForceBrand;event.currentTarget.setAttribute('aria-checked',String(draft.mercadoForceBrand));event.currentTarget.textContent=draft.mercadoForceBrand?'打开':'关闭';});
    node.querySelector('[name=mercadoBrandName]').addEventListener('blur',event=>event.target.value=mercadoBrand(event.target.value));
    node.addEventListener('click',event=>{if(event.target.closest('[data-config-save]'))void save();});node.addEventListener('cancel',event=>{event.preventDefault();void save();});node.addEventListener('close',()=>{node.remove();if(dialog===node){dialog=null;dialogKind='';}});appendDialog(node);
  };
  const showErrors=()=>{
    const node=container.ownerDocument.createElement('dialog');dialogKind='errors';let expanded=false;const render=()=>{node.innerHTML=`<header><h3>MercadoLibre 商品信息优化完成，其中 ${state.errors.length} 个商品操作失败</h3><button type="button" class="native-dialog-close" data-error-close aria-label="关闭失败明细" tabindex="-1">×</button></header><p class="native-dialog-warning">共 ${state.errors.length} 个失败货源id</p><button type="button" data-copy>复制全部货源id</button><div class="mercado-error-table-wrap"><table><thead><tr><th>货源 ID</th><th>失败项</th><th>失败原因</th></tr></thead><tbody>${(expanded?state.errors:state.errors.slice(0,20)).map((item,index)=>`<tr><td><strong>#${index+1} 货源id ${esc(item.sourceItemId||'未获取到货源id')}</strong></td><td>${[item.reasonTitle?'标题优化':'',item.reasonDesc?'描述优化':'',item.reason?'商品保存':''].filter(Boolean).join('、')}</td><td>${item.reasonTitle?`<p>原标题 ${esc(item.oldTitle)}</p><p>优化后 ${esc(item.optimizedTitle)}</p><p>失败原因：${esc(item.reasonTitle)}</p>`:''}${item.reasonDesc?`<p>原描述 ${esc(item.oldDesc?.slice(0,100))}...</p><p>优化后 ${esc(item.optimizedDesc?.slice(0,100))}...</p><p>失败原因：${esc(item.reasonDesc)}</p>`:''}${item.reason?`<p>商品保存失败原因：${esc(item.reason)}</p>`:''}</td></tr>`).join('')}</tbody></table></div>${state.errors.length>20?'<button type="button" data-expand>'+(expanded?'收起':'展开全部')+'</button>':''}<footer><span></span><button type="button" class="native-dialog-primary" data-close>知道了</button></footer>`;nativeDialogLayout(node);};render();
    node.addEventListener('click',async event=>{if(event.target.closest('[data-close],[data-error-close]'))node.close();if(event.target.closest('[data-expand]')){expanded=!expanded;render();}if(event.target.closest('[data-copy]')){const ids=state.errors.map(item=>String(item.sourceItemId||'').trim()).filter(Boolean).join(',');if(ids){try{await navigator.clipboard.writeText(ids);}catch{const area=node.ownerDocument.createElement('textarea');area.value=ids;node.append(area);area.select();node.ownerDocument.execCommand('copy');area.remove();}event.target.textContent='已复制';}}});node.addEventListener('close',()=>{node.remove();if(dialog===node){dialog=null;dialogKind='';}});appendDialog(node);
  };
  const click=async event=>{const button=event.target.closest?.('[data-mercado-action]');if(!button||button.disabled)return;const action=button.dataset.mercadoAction;state.error='';state.notice='';
    try{
      if(action==='minimize'){state.minimized=!state.minimized;paint();return;}if(action==='config'){config();return;}if(action==='errors'){showErrors();return;}
      if(action==='clearLogs'){await request({action});state.logs=[];paint();return;}
      if(action==='clearCache'){if(!confirm(`确定要清除所有已缓存（${state.counts.title} 条标题 + ${state.counts.description} 条描述）吗？清除后将无法命中缓存。`))return;await request({action});await load();return;}
      if(action==='ack'){const marker=state.pending[Number(button.dataset.pendingIndex)];if(marker){await request({action,pendingToken:marker});await load();}return;}
      if(action==='refresh'){state.refreshing=true;paint();try{const data=await request({action});if(current())apply(data);}finally{state.refreshing=false;paint();}return;}
      if(action==='stop'){const result=await request({action,runId:state.runId});state.notice=result.message;paint();return;}
      if(action==='start'){
        if(state.busy||state.progress?.running)return;state.busy=true;state.runId=crypto.randomUUID();paint();
        try{const data=await request({action,runId:state.runId});if(current()){apply(data);if(state.errors.length)showErrors();}}finally{state.busy=false;paint();}
      }
    }catch(error){if(current()){state.error=error.message;paint();}}
  };
  container.addEventListener('click',click);const unprogress=subscribeProgress?.(data=>{if(!current()||!initialized)return;if(state.accountScope&&data.accountScope&&data.accountScope!==state.accountScope){void load();return;}apply(data);});
  const uncapture=subscribeCapture?.(()=>{if(current())void load();});paint();void load();
  return {state,load,dispose(){if(state.busy||state.progress?.running)void request({action:'stop',runId:state.runId}).catch(()=>{});disposed=true;revision++;container.removeEventListener('click',click);unprogress?.();uncapture?.();dialog?.close();dialog?.remove();}};
}
