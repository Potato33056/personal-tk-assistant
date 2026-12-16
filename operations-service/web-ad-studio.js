import {operationsEscape as e} from '../src/operations-ui.js';
import {identity} from './web-ad-model.js';
import {readStudio,readStudioResult,studioLabels} from './web-ad-studio-model.js';
import {planDialog} from './web-ad-plan.js';
import {materialDialog} from './web-ad-videos.js';

const pendingKey='xinggui.sample.ad.studio';
export const createButtons=`<div class="ad-wrap"><button type="button" data-studio="multi">批量新建</button>
  <button type="button" class="primary" data-studio="create">新建计划</button></div>`;
export function planButtons(p,data){
  if(!p.detail||p.account!==data.shops.find(s=>s.id===p.shop)?.owner)return '';
  const action=(mode,title)=>`<button type="button" data-studio="${mode}" data-id="${e(identity(p))}" aria-label="${title} · ${e(p.name)}">${title}</button>`;
  return (p.editable?action('edit','修改'):'')+action('materials','素材');
}
function preserve(state,id){
  state.studioWait=id;
  try{if(id)sessionStorage.setItem(pendingKey,id);else sessionStorage.removeItem(pendingKey);}catch{}
}
function report(result){
  if(result.state==='notApplied')return '<p>本机服务没有这次操作记录，此编号已停用。服务重启后无法恢复旧结果。</p>';
  const rows=result.rows,ok=rows.filter(r=>r.outcome==='changed').length;
  const pending=rows.filter(r=>r.outcome==='accepted').length;
  const lines=rows.map(r=>`<li>${e(r.name)} · 广告户 ${e(r.account)} · ${e(r.reason||
    (r.outcome==='accepted'?r.count+' 条已提交，约 20 分钟后刷新素材核对':r.outcome==='changed'?'模拟成功 · '+r.id:'未完成'))}</li>`);
  return `<strong>本机模拟${studioLabels[result.action]} · ${pending?'已提交 '+pending+' 项':'成功 '+ok+' 项'}，失败 ${rows.length-ok-pending} 项</strong><ul>${lines.join('')}</ul>`;
}
const titles={create:'新建 GMV Max 计划',multi:'批量新建 GMV Max 计划',edit:'修改计划',materials:'计划素材'};

export function startStudio(root,state,getData,{openDialog,request,refresh,expired,listen,batchSync,hang}){
  try{
    const id=sessionStorage.getItem(pendingKey);
    if(!state.studioWait&&/^[a-f0-9-]{36}$/.test(id))state.studioWait=id;
  }catch{}
  let busy=false;
  const sync=()=>{
    const box=root.querySelector('[data-studio-result]');
    if(!box)return;
    box.innerHTML=busy?'<p>正在核对模拟操作…</p>':state.studioWait?
      '<div class="ad-wrap"><span class="ad-caution">上次模拟操作结果待核对，请勿重复提交。</span><button type="button" data-studio-check>核对操作</button></div>':
      state.studioResult?report(state.studioResult):'';
    for(const button of root.querySelectorAll('[data-studio]'))button.disabled=!!(state.studioWait||state.pending||busy);
  };
  async function send(input,after){
    if(busy||input&&(state.studioWait||state.pending)||!input&&!state.studioWait)return;
    const id=input?.id??state.studioWait;
    if(input)preserve(state,id);
    busy=true;
    state.studioResult=null;
    batchSync();
    try{
      const r=await request(input?'advertising/submit':'advertising/receipt',input??{id});
      if(!root.isConnected||state.studioWait!==id)return;
      state.studioResult=readStudioResult(r,id,input);
      preserve(state,null);
    }catch(error){
      if(root.isConnected&&error.status===401)expired();
    }finally{
      busy=false;
      if(root.isConnected)batchSync();
    }
    if(!root.isConnected)return;
    if(after&&state.studioResult&&await after(state.studioResult))return;
    await refresh();
  }
  function launch(button,mode){
    const data=getData();
    const originVideo=mode==='create'?hang:'';
    hang='';
    const p=button.dataset.id?data.plans.find(p=>identity(p)===button.dataset.id):null;
    if(!p&&['edit','materials'].includes(mode))return;
    const range=p&&data.periods[p.account];
    const input=p?{id:p.id,account:p.account,shop:p.shop,revision:p.revision,
      range:mode==='materials'?{start:range.start,end:range.end}:null}:{};
    const dialog=openDialog(root,button,titles[mode],'','ad-studio');
    const content=dialog.querySelector('.web-content'),footer=document.createElement('footer');
    dialog.append(footer);
    const alive=()=>root.isConnected&&dialog.open&&dialog.isConnected;
    const draw=(body,tools='',keep=false)=>{
      const top=keep?content.scrollTop:0;
      content.innerHTML=body+'<p role="alert" class="ad-error" data-studio-error></p>';
      footer.innerHTML='<span>本机模拟 · 不会投放</span>'+tools;
      content.scrollTop=top;
    };
    const warn=message=>{
      const target=dialog.querySelector('[data-studio-error]');
      if(!target)return;
      target.textContent=message;
      target.scrollIntoView({block:'nearest'});
    };
    const read=async()=>readStudio(await request('advertising/studio',input),input);
    const submit=(action,rows,after)=>{
      if(!alive()||busy||state.studioWait||state.pending)return;
      if(after)draw('<p role="status">正在核对模拟结果…</p>');
      else dialog.close();
      void send({id:crypto.randomUUID(),action,rows},after?async result=>{
        if(!alive())return false;
        try{await after(result,read);return true;}
        catch(error){if(error.status===401)expired();else if(alive())warn(error.message);return true;}
      }:null).then(()=>{if(after&&alive()&&state.studioWait)dialog.close();});
    };
    async function load(){
      draw('<p role="status">正在读取模拟计划资料…</p>');
      try{
        const setup=await read();
        if(!alive())return;
        const options={dialog,mode,setup,draw,submit,warn,alive,originVideo};
        if(mode==='materials')materialDialog({...options,reload:load});
        else planDialog(options);
      }catch(error){
        if(!alive())return;
        if(error.status===401)return expired();
        const stale=error.status===409;
        draw(`<p role="alert">${e(error.message)}</p>`,
          `<button type="button" data-close>关闭</button><button type="button" data-studio-retry>${stale?'刷新计划':'重试'}</button>`);
        footer.querySelector('[data-studio-retry]').onclick=stale?()=>{dialog.close();void refresh();}:load;
      }
    }
    void load();
  }
  listen('click',event=>{
    const b=event.target.closest('button');
    if(!b||b.disabled||b.closest('dialog'))return;
    if(b.hasAttribute('data-studio-check'))return void send();
    if(Object.hasOwn(titles,b.dataset.studio)&&!state.pending&&!state.studioWait&&!busy)launch(b,b.dataset.studio);
  });
  return sync;
}
