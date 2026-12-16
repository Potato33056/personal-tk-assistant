import {operationsEscape as e} from '../src/operations-ui.js';
import {metricText} from './web-ad-model.js';
import {table} from './web-table.js';
import {whitePicker} from './web-ad-posts.js';
import {creativeTabs,creativeStates,videoReason,matchesVideo,planLimits} from './web-ad-studio-model.js';

const checked=yes=>yes?' checked':'';
const off=yes=>yes?' disabled':'';
const cancel='<button type="button" data-return>取消</button>';
const done=label=>`<button type="button" data-accept class="primary">${label}</button>`;
const empty=message=>`<p role="status">${e(message)}</p>`;
const title=v=>`<b>${e(v.title)}</b><small>${e(v.author)} · ${e(v.id)}</small>`;
const allChecked=(values,picked)=>values.length&&values.every(v=>picked.has(v.id));
const toggle=(set,id,on)=>on?set.add(id):set.delete(id);

export function videoPicker(dialog,store,row,now,draw,warn,finish){
  const at=q=>dialog.querySelector(q),picked=new Set(row.videos);
  const included=row.scope==='some'?row.products:[];
  draw(`<h3>选择视频 · ${e(store.name)}</h3>
    <input type="search" data-video-query aria-label="搜标题或粘贴视频链接" placeholder="搜标题，或粘贴完整 TikTok 视频链接">
    <small>仅在本机模拟库中匹配，不访问链接。视频 ID 也可以直接搜索。</small>
    <div data-pick-videos></div><span role="status" data-picked-videos></span>`,cancel+done('确定'));
  const query=at('[data-video-query]'),box=at('[data-pick-videos]');
  const reason=v=>videoReason(v,included,now);
  const shown=()=>store.videos.filter(v=>matchesVideo(v,query.value));
  const eligible=()=>shown().filter(v=>!reason(v));
  function render(){
    const head=`<label><input type="checkbox" data-video-all${off(!eligible().length)}${checked(allChecked(eligible(),picked))}>本页可选视频</label>`;
    const rows=shown().map(v=>{
      const p=store.products.find(p=>p.id===v.product);
      return `<tr><td><label><input type="checkbox" data-video="${v.id}"${checked(picked.has(v.id))}${off(reason(v)&&!picked.has(v.id))}>
          <span>${title(v)}</span></label></td><td>${e(p?.name??'—')}</td><td>${e(reason(v)||'可选')}</td></tr>`;
    });
    box.innerHTML=rows.length?table([head,'商品','投放资格'],rows,'模拟视频选择','studio-videos'):empty('没找到对应的模拟视频。');
    at('[data-picked-videos]').textContent='合计已选 '+(row.links.length+picked.size)+' / '+planLimits.videos+' 条';
  }
  query.oninput=render;
  box.onchange=({target})=>{
    const ids=target.hasAttribute('data-video-all')?eligible().map(v=>v.id):[target.dataset.video];
    for(const id of ids)toggle(picked,id,target.checked);
    render();
  };
  at('[data-return]').onclick=finish;
  at('[data-accept]').onclick=()=>{
    if(picked.size+row.links.length>planLimits.videos)return warn('合计最多手选 50 条视频。');
    if(store.videos.some(v=>picked.has(v.id)&&reason(v)))return warn('请取消与当前商品或授权不匹配的视频。');
    row.videos=[...picked];finish();
  };
  render();
}

const codeExamples=[['valid','有效授权'],['expired','已过期'],['wrongShop','其他店铺'],['noProduct','未挂商品'],['invited','只有邀约']];
export function creatorPanel(dialog,store,draw,submit,cancelAction,after){
  const at=q=>dialog.querySelector(q);
  const video=store.videos[7];
  draw(`<h3>添加达人视频</h3><p>演练授权给 ${e(store.accountName)} · ${e(store.name)}。请勿填写真实授权码。</p>
    <label>模拟授权码 <select data-code>${codeExamples.map(([v,t])=>`<option value="${v}">#DEMO-${v} · ${t}</option>`).join('')}</select></label>`,
    cancel+done('下一步'));
  at('[data-return]').onclick=cancelAction;
  at('[data-accept]').onclick=()=>{
    const code=at('[data-code]').value;
    const sample=codeExamples.find(([key])=>key===code);
    const product=code==='noProduct'?'未挂商品':code==='wrongShop'?'其他店铺的商品':
      store.products.find(p=>p.id===video.product)?.name;
    draw(`<h3>核对模拟授权</h3><p>${title(video)}</p><p>${e(sample[1])} · ${e(product)}</p>
      <p>${e(store.name)} · ${e(store.accountName)}（${store.owner}）</p>`,
      '<button type="button" data-return>换一个码</button>'+done('模拟授权'));
    at('[data-return]').onclick=()=>creatorPanel(dialog,store,draw,submit,cancelAction,after);
    at('[data-accept]').onclick=()=>submit('authorize',[{shop:store.id,account:store.owner,code}],async(result,read)=>{
      const row=result.rows[0];
      draw(`<h3>模拟授权结果</h3><p role="status">${e(row.reason||'已给当前广告户授权，可在模拟视频列表核对。')}</p>`,done('返回'));
      at('[data-accept]').onclick=async()=>{
        try{await after(read);}catch(error){draw(empty(error.message),'<button type="button" data-close>关闭</button>');}
      };
    });
  };
}

function materialRow(v,picked,store,canEdit){
  const {currency}=store;
  const name=creativeStates[v.status][1];
  const state=v.pending?`<b class="ad-caution">${v.pending==='remove'?'正在移除':'正在加回'}</b>`:e(name);
  const select=canEdit?`<input type="checkbox" data-clip="${v.id}" aria-label="勾选 ${e(v.title)}"${checked(picked.has(v.id))}${off(v.pending)}>`:'';
  const values=['cost','orders','revenue','roi'].map(key=>`<td class="ad-num">${e(metricText(key,v[key],currency))}</td>`);
  const item=store.products.find(p=>p.id===v.attached);
  return `<tr><td><label>${select}<span>${title(v)}${item?'<small>挂商品 · '+e(item.name)+'</small>':''}</span></label></td><td>${state}</td>${values.join('')}</tr>`;
}
const noVideos={running:'当前没有在投的视频。',idle:'没有停投的视频。',auth:'没有待授权的视频。',removed:'还没有移除过视频。'};
export function materialDialog({dialog,setup,draw,warn,submit,reload}){
  const {plan:p,materials:m}=setup,store=setup.stores[0],at=q=>dialog.querySelector(q);
  const picked=new Set();
  let tab='running';
  const inTab=key=>m.rows.filter(v=>creativeStates[v.status][0]===creativeTabs[key]);
  const editable=p.editable&&p.mode==='auto';
  const candidates=store.white?.filter(v=>!m.rows.some(r=>r.id===v.id))??[];
  const restore=()=>tab==='removed';
  const label=()=>restore()?'加回计划':'从计划移除';
  function render(keep=false){
    const tabs=Object.entries(creativeTabs).map(([key,name])=>
      `<button type="button" data-material-tab="${key}" aria-pressed="${key===tab}">${name} ${inTab(key).length}</button>`);
    const items=inTab(tab),eligible=items.filter(v=>!v.pending);
    const canEdit=editable&&tab!=='auth';
    const head=canEdit?`<label><input type="checkbox" data-all-clips${checked(allChecked(eligible,picked))}${off(!eligible.length)}>本页视频</label>`:'视频';
    const rows=items.map(v=>materialRow(v,picked,store,canEdit));
    const card=m.card?`<p>商品卡 · 花费 ${e(metricText('cost',m.card.cost,store.currency))} · 订单 ${e(m.card.orders??'—')} · ROI ${e(metricText('roi',m.card.roi))}</p>`:'';
    const message=m.rows.length?noVideos[tab]:'此计划没有视频，只投商品卡。';
    const buttons=`<button type="button" data-close>关闭</button>${canEdit?
      `<button class="primary" type="button" data-video-change${off(!picked.size||picked.size>planLimits.materials)}>${label()}（${picked.size}）</button>`:''}`;
    draw(`<div class="web-between"><h3>${e(p.name)} · ${e(store.name)}</h3>
      <div class="ad-wrap"><button type="button" data-material-refresh>刷新</button>
      ${editable&&candidates.length?'<button type="button" data-place>挂白号视频</button>':''}
      ${editable?'<button type="button" data-add-creator>添加视频</button>':''}</div></div>
      <p>${e(store.accountName)} · ${e(m.start)} 至 ${e(m.end)} · 未读到的数据保留为 —</p>
      ${card}<div class="ad-wrap" role="group" aria-label="按状态看视频">${tabs.join('')}</div>
      ${!editable?'<p>当前计划的素材仅供查看，手选视频建好后需到平台处理。</p>':''}
      ${rows.length?table([head,'状态','成本','SKU 订单数','总收入','ROI'],rows,'计划里的视频','studio-videos'):empty(message)}
      ${items.some(v=>v.pending)?'<p>已提交的更改还在等待模拟更新，约 20 分钟后刷新核对。</p>':''}`,buttons,keep);
    for(const b of dialog.querySelectorAll('[data-material-tab]'))b.onclick=()=>{
      picked.clear();tab=b.dataset.materialTab;render();at('[data-material-tab="'+tab+'"]').focus();
    };
    at('[data-material-refresh]').onclick=reload;
    if(editable)at('[data-add-creator]').onclick=()=>creatorPanel(dialog,store,draw,submit,()=>render(),reload);
    if(at('[data-place]'))at('[data-place]').onclick=()=>whitePicker({
      dialog,draw,warn,store:{...store,white:candidates},row:{...p,links:[]},onCancel:()=>render(),onDone:links=>{
        if(!links.length)return warn('请先勾选白号视频。');
        const list=links.map(l=>`<li>${e(candidates.find(c=>c.id===l.video).title)} · ${e(store.products.find(i=>i.id===l.product).name)}</li>`);
        draw(`<h3>核对商品和视频</h3><p>${e(store.name)} · ${e(store.accountName)} · ${e(p.name)}</p>
          <ul>${list.join('')}</ul><p>仅在本机把视频加入这条模拟计划，实际授权和投放结果未接入。</p>`,cancel+done('确认挂上'));
        at('[data-return]').onclick=()=>render();
        at('[data-accept]').onclick=()=>submit('attach',[{id:p.id,shop:p.shop,account:p.account,revision:p.revision,links}]);
      }
    });
    if(!canEdit||!rows.length)return;
    at('[data-all-clips]').onchange=({target})=>{
      for(const v of eligible)toggle(picked,v.id,target.checked);
      render(true);
    };
    for(const b of dialog.querySelectorAll('[data-clip]'))b.onchange=()=>{
      toggle(picked,b.dataset.clip,b.checked);render(true);
    };
    at('[data-video-change]').onclick=()=>{
      if(!picked.size||picked.size>planLimits.materials)return warn('一次可选 1～400 条。');
      const clips=eligible.filter(v=>picked.has(v.id));
      if(clips.length!==picked.size)return warn('请重新核对已选视频。');
      draw(`<h3>${label()} · ${clips.length} 条</h3><p>${e(p.name)} · ${e(store.accountName)} · ${e(store.name)}</p>
        <p>${restore()?'模拟加回后视频重新排队。':'只影响这个模拟计划，其他计划不变。'}提交后约 20 分钟再核对。</p>
        <ul>${clips.map(v=>'<li>'+title(v)+'</li>').join('')}</ul>`,cancel+done(restore()?'确认加回':'确认移除'));
      at('[data-return]').onclick=()=>render();
      at('[data-accept]').onclick=()=>submit(restore()?'restore':'remove',[{id:p.id,account:p.account,shop:p.shop,
        revision:p.revision,videos:[...picked]}]);
    };
  }
  render();
}
