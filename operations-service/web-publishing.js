import {operationsEscape as e} from '../src/operations-ui.js';
import {table,when} from './web-table.js';
import {mountVideoEditor} from './web-video-editor.js';
import {mountVideoStats} from './web-video-stats.js';
import {confirmPublisher,disconnectedPanel} from './web-publish-connection.js';
import {changeSelection,countryName,connectionConfirmed,labelsConfirmed,publisherChange,publisherRows,publishingCountries,
  publishingMatches,publishingName,selectionState} from './web-publish-model.js';

const option=(key,name,current)=>`<option value="${e(key)}"${key===current?' selected':''}>${e(name)}</option>`;
const tagsOf=rows=>[...new Set(rows.flatMap(row=>row.tags))];
const selected=(rows,chosen)=>rows.filter(row=>chosen.has(row.key));
const tagsHTML=tags=>tags.length?`<div class="pub-chips">${tags.map(t=>`<span>${e(t)}</span>`).join('')}</div>`:'—';
const nameCell=r=>`<b>${e(r.displayName)}</b>${r.username?`<small>@${e(r.username)}</small>`:''}`;
const count=n=>Number.isSafeInteger(n)?e(n.toLocaleString('zh-CN')):'—';
const empty=(body,message)=>{const p=document.createElement('p');p.textContent=message;body.replaceChildren(p);};
const allCountries=[...publishingCountries];
const countryOptions=(rows,current)=>{
  const freq=new Map();
  for(const r of rows)freq.set(r.country,(freq.get(r.country)||0)+1);
  return option('','全部国家 · '+rows.length,current)+option('none','没设国家 · '+(freq.get(null)||0),current)+
    allCountries.filter(([k])=>freq.has(k)||current===k).map(([k,title])=>option(k,title+' · '+(freq.get(k)||0),current)).join('');
};

function accountTable(visible,chosen,blocked) {
  const all=selectionState(visible,chosen);
  const selectAll=`<label class="web-check"><input type="checkbox" data-account-all aria-label="全选"
    ${all.checked?'checked':''} ${all.disabled?'disabled':''}>全选</label>`;
  return table([selectAll,'账号','国家','标签','备注','粉丝','获赞','作品','能做什么','连接时间','操作'],
    visible.map(r=>`<tr>
      <td><label class="web-check"><input type="checkbox" data-account="${e(r.key)}" aria-label="选 ${e(publishingName(r))}" ${chosen.has(r.key)?'checked':''}></label></td>
      <td class="pub-wrap pub-account">${nameCell(r)}</td>
      <td>${countryName(r.country)}</td>
      <td class="pub-wrap">${tagsHTML(r.tags)}</td>
      <td class="pub-wrap">${e(r.note||'—')}</td>
      <td>${count(r.followers)}</td><td>${count(r.likes)}</td><td>${count(r.videos)}</td>
      <td class="pub-action">${r.reconnect?'要重新连接才能发':'能直接发'}${r.statsReconnect?'<small>重新连接才能看数据</small>':''}</td>
      <td>${when(r.connectedAt)}</td>
      <td><button class="web-text" type="button" data-edit-account="${e(r.key)}" aria-label="编辑 ${e(publishingName(r))}" ${blocked?'disabled':''}>编辑</button>
        ${r.reconnect||r.statsReconnect?`<button type="button" data-reconnect-publisher="${e(r.key)}" aria-label="重新连接 ${e(publishingName(r))}">重新连接</button>`:''}
        ${!r.statsReconnect?`<button class="web-text" type="button" data-account-stats="${e(r.key)}">看数据</button>`:''}
        <button type="button" data-disconnect-publisher="${e(r.key)}" aria-label="断开 ${e(publishingName(r))}">断开</button></td>
    </tr>`),'TikTok 账号','pub-table');
}

function editDialog(ctx,button,action,targets) {
  const {root,rows,state,openDialog,save}=ctx;
  if(!targets.length||state.pending||state.blocked)return;
  const one=action==='edit'?targets[0]:null;
  const hidden=targets.length-publishingMatches(targets,state.filters).length;
  const title=one?'编辑账号资料':'给 '+targets.length+' 个账号'+(action==='country'?'设国家':'加标签');
  const list=targets.map(r=>`<li>${e(publishingName(r))} · ${countryName(r.country)}</li>`).join('');
  const dialog=openDialog(root,button,title,`
    <p>只保存到本机模拟账号，不修改 TikTok 资料。${hidden?'含筛选外 '+hidden+' 个账号。':''}</p>
    <ul class="pub-targets">${list}</ul>
    <form class="pub-fields">
      ${action!=='tags'?`<label>国家<select name="country">${option('','不设',one?.country||'')}
        ${allCountries.map(([k,name])=>option(k,name,one?.country)).join('')}</select>
        <small>选择“不设”会清除所选账号的国家设置。</small></label>`:''}
      ${action!=='country'?`<label>标签<input name="tag" type="text" autocomplete="off" placeholder="输入后按回车"></label>
        <div class="pub-chips" data-edit-tags></div>
        <small>${one?'':'新标签追加在原有标签后。'}每个账号最多 8 个标签。</small>
        <div class="pub-chips" data-known-tags></div>`:''}
      ${one?`<label>备注<input name="note" maxlength="200" placeholder="只有你自己看得到" value="${e(one.note)}"></label>`:''}
    </form>
    <p role="alert"></p>`,'publisher');
  dialog.insertAdjacentHTML('beforeend',`<footer><span>共 ${targets.length} 个账号</span>
    <button type="button" data-close>取消</button><button type="button" class="primary" data-save-label>保存</button></footer>`);
  const form=dialog.querySelector('form'),error=dialog.querySelector('[role=alert]');
  const input=form.elements.tag;
  let tags=one?[...one.tags]:[];
  const known=tagsOf(rows);
  const paint=()=>{
    form.querySelector('[data-edit-tags]').innerHTML=tags.map((value,i)=>`<button type="button" data-delete-tag="${i}" aria-label="移除 ${e(value)}">${e(value)} ×</button>`).join('');
    form.querySelector('[data-known-tags]').innerHTML=known.map((t,i)=>tags.includes(t)?'':
      `<button type="button" data-add-tag="${i}" aria-label="添加 ${e(t)}">${e(t)} +</button>`).join('');
  };
  function add(value) {
    const tag=value.trim();
    error.textContent='';
    if(tag&&!tags.includes(tag)) {
      if(tags.length===8){error.textContent='每个账号最多 8 个标签。';return false;}
      tags.push(tag);paint();
    }
    return true;
  }
  if(input){
    paint();
    input.addEventListener('keydown',event=>{
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
      event.preventDefault();
      if(add(input.value))input.value='';
    });
    form.addEventListener('click',event=>{
      const btn=event.target.closest('button');
      if(btn?.hasAttribute('data-delete-tag')){
        tags.splice(Number(btn.dataset.deleteTag),1);
        error.textContent='';paint();input.focus();
      }
      if(btn?.hasAttribute('data-add-tag')){add(known[Number(btn.dataset.addTag)]);input.focus();}
    });
  }
  form.addEventListener('submit',event=>event.preventDefault());
  dialog.querySelector('[data-save-label]').addEventListener('click',()=>{
    if(state.pending||state.blocked)return;
    if(input&&!add(input.value))return;
    if(input)input.value='';
    const draft={action,targets:targets.map(({key,revision})=>({key,revision}))};
    if(form.elements.country)draft.country=form.elements.country.value||null;
    if(input)draft.tags=tags;
    if(one)draft.note=form.elements.note.value;
    if(action==='tags'&&!tags.length){error.textContent='请先添加标签。';input.focus();return;}
    try {
      const preview=publisherChange(rows,draft);
      dialog.close();
      void save(draft,preview);
    }catch(err){error.textContent=err.message;}
  });
  form.querySelector('select,input').focus();
}

function accountList(ctx) {
  const {rows,body,state}=ctx;
  const filters=state.filters;
  if(!tagsOf(rows).includes(filters.tag))filters.tag='';
  body.innerHTML=`<section class="ops-panel web-list">
    <div class="web-between"><h3>TikTok 账号</h3><button type="button" data-connect-publisher>连接新账号</button></div>
    <p>国家、标签和备注仅自己可见。按国家、标签分组后，可在发视频时搜索和选择。</p>
    <div class="pub-filter">
      <input type="search" aria-label="搜账号、标签、备注" placeholder="搜账号、标签、备注" value="${e(filters.search)}">
      <select aria-label="按国家筛选" name="country">${countryOptions(rows,filters.country)}</select>
      <select aria-label="按标签筛选" name="tag">${option('','全部标签',filters.tag)}${tagsOf(rows).map(t=>option(t,t,filters.tag)).join('')}</select>
    </div>
    <div class="pub-batch"><strong aria-live="polite"></strong>
      <button type="button" data-batch="country">设国家</button>
      <button type="button" data-batch="tags">加标签</button>
    </div>
    <div data-account-table></div>
  </section>`;
  const container=body.querySelector('[data-account-table]');
  let visible;
  const sync=()=>{
    const summary=selectionState(visible,state.chosen);
    const all=container.querySelector('[data-account-all]');
    all.checked=summary.checked;all.indeterminate=summary.partial;
    for(const box of container.querySelectorAll('[data-account]'))box.checked=state.chosen.has(box.dataset.account);
    const other=summary.hidden?'（含筛选外 '+summary.hidden+' 个）':'';
    body.querySelector('.pub-batch strong').textContent=`筛选出 ${visible.length} 个 · 已选 ${state.chosen.size} 个${other}`;
    for(const button of body.querySelectorAll('[data-batch]'))button.disabled=!state.chosen.size || !!state.pending || state.blocked;
    for(const button of body.querySelectorAll('[data-edit-account],[data-reconnect-publisher],[data-disconnect-publisher]'))
      button.disabled=!!state.pending || state.blocked;
    const add=body.querySelector('[data-connect-publisher]');
    add.disabled=!!state.pending||state.blocked||!ctx.available.length;
    add.title=ctx.available.length?'':'本机模拟账号均已连接';
  };
  const paint=()=>{
    visible=publishingMatches(rows,filters);
    container.innerHTML=accountTable(visible,state.chosen,state.blocked)+
      (visible.length?'':'<p class="ops-foot">没有匹配的账号，请调整筛选条件。</p>');
    sync();
  };
  body.oninput=({target})=>{
    if(!target.matches('input[type=search]'))return;
    filters.search=target.value;paint();
  };
  body.onchange=({target})=>{
    if(target.matches('.pub-filter select')) {filters[target.name]=target.value;paint();return;}
    if(!target.matches('[data-account-all],[data-account]'))return;
    const items=target.hasAttribute('data-account-all')?visible:visible.filter(r=>r.key===target.dataset.account);
    state.chosen=changeSelection(state.chosen,items,target.checked);
    sync();
  };
  body.onclick=event=>{
    const btn=event.target.closest('[data-batch],[data-edit-account],[data-connect-publisher],[data-disconnect-publisher],[data-reconnect-publisher]');
    if(!btn||btn.disabled)return;
    if(btn.hasAttribute('data-connect-publisher'))return confirmPublisher(ctx,btn,'connect');
    const {disconnectPublisher,reconnectPublisher}=btn.dataset;
    if(disconnectPublisher||reconnectPublisher)return confirmPublisher(ctx,btn,disconnectPublisher?'disconnect':'reconnect',
      rows.find(r=>r.key===(disconnectPublisher||reconnectPublisher)));
    const mode=btn.dataset.batch||'edit';
    const targets=mode==='edit'?rows.filter(r=>r.key===btn.dataset.editAccount):selected(rows,state.chosen);
    editDialog(ctx,btn,mode,targets);
  };
  ctx.lock=sync;
  paint();
}

function accountChooser(ctx) {
  const {body,rows,state}=ctx;
  const chosen=rows.find(r=>r.key===state.publishKey&&!r.reconnect);
  body.innerHTML=`<section class="ops-panel pub-chooser">
    <div class="web-between"><h3>发到哪个账号</h3><p data-chosen-account></p></div>
    <input type="search" placeholder="搜账号、标签、备注、国家" aria-label="搜账号">
    <div class="pub-list" role="group" aria-label="选账号"></div>
    <small>仅用于核对选择。当前未连接 TikTok，不能对外发布。</small>
  </section>`;
  const list=body.querySelector('.pub-list'),status=body.querySelector('[data-chosen-account]');
  const mark=row=>{
    state.publishKey=row?.key;
    ctx.onChoose?.(row);
    status.textContent=row?'已选 '+publishingName(row):'选一个账号';
    for(const btn of list.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.choose===row?.key));
  };
  const filter=value=>{
    const visible=publishingMatches(rows,{search:value},true);
    list.innerHTML=visible.map(r=>`<button type="button" data-choose="${e(r.key)}" aria-pressed="${state.publishKey===r.key}" ${r.reconnect?'disabled':''}>
      <span>${nameCell(r)}</span>
      <span>${countryName(r.country)}<small>${e([...r.tags,r.note].filter(Boolean).join(' · '))}</small></span>
      ${r.reconnect?'<span>要重新连接才能发</span>':''}</button>`).join('')||'<p>没有匹配的账号。</p>';
  };
  filter('');mark(chosen);
  body.querySelector('[type=search]').addEventListener('input',event=>filter(event.target.value));
  list.addEventListener('click',event=>{
    const btn=event.target.closest('[data-choose]');
    if(btn&&!btn.disabled)mark(rows.find(r=>r.key===btn.dataset.choose&&!r.reconnect));
  });
}

import {loadPostHistory} from './web-ad-posts.js';
import {mountPostingList} from './web-posting-list.js';

export async function mountPublishing(root,tab,state,{request,openDialog,expired,showHistory=false}) {
  if(state.pending)await state.pending;
  if(!root.isConnected)return;
  let recentTopics=[],available=[];
  const read=async()=>{
    const result=await request('publishing/accounts');
    if(Array.isArray(result?.recentTopics))recentTopics=result.recentTopics.filter(t=>typeof t==='string'&&t.trim());
    const profiles=publisherRows(result);
    available=result.available||[];
    return profiles;
  };
  let rows;
  try {rows=await read();}
  catch(err){
    if(!root.isConnected)return;
    root.removeAttribute('aria-busy');
    if(err.status===401)return expired();
    empty(root,'暂时无法读取发布账号，请刷新列表核对。');return;
  }
  if(!root.isConnected)return;
  state.filters??={search:'',country:'',tag:''};
  state.chosen=new Set(rows.filter(r=>state.chosen?.has(r.key)).map(r=>r.key));
  state.blocked=false;
  root.innerHTML=`<div class="pub-summary"><span class="web-pill" data-tone="warning">本机模拟</span>
    <span>账号和统计均为测试数据，不会连接或修改 TikTok。</span></div>
    <p class="pub-status" tabindex="-1" role="status"></p><div class="pub-body"></div>`;
  const status=root.querySelector('[role=status]'),body=root.querySelector('.pub-body');
  const ctx={root,rows,state,openDialog,body,expired,recentTopics,request,available};
  let detachedTimes;
  const render=()=>{
    detachedTimes?.stop();
    detachedTimes=undefined;
    body.oninput=body.onchange=body.onclick=null;
    if(!ctx.rows.length){
      disconnectedPanel(ctx);
      if(tab!=='accounts'&&tab!=='data'){
        detachedTimes=mountPostingList(ctx);
        state.disposePublishing=detachedTimes.stop;
        if(showHistory)loadPostHistory(ctx);
      }
      return;
    }
    if(tab==='accounts')accountList(ctx);
    else if(tab==='data')state.disposePublishing=mountVideoStats(ctx,request,async signal=>{
      const fresh=await read();
      if(signal.aborted||!root.isConnected)return;
      state.disposePublishing?.();
      state.disposePublishing=undefined;
      ctx.rows=fresh;
      ctx.available=available;
      render();
    });
    else {
      accountChooser(ctx);
      state.disposePublishing=mountVideoEditor(ctx);
      if(showHistory)loadPostHistory(ctx);
    }
  };
  const show=(message,error=false)=>{
    status.textContent=message;
    status.classList.toggle('pub-error',error);
    status.focus({preventScroll:true});
  };
  const persist=async(draft,preview)=>{
    const connection=!Array.isArray(preview);
    try {
      const receipt=await request(connection?'publishing/connection':'publishing/labels',draft);
      const fresh=await read();
      const confirmed=connection?connectionConfirmed(preview,receipt,{sample:true,accounts:fresh,available}):
        labelsConfirmed(preview,receipt,fresh);
      if(!confirmed)throw new Error('无法确认保存结果。');
      if(!root.isConnected)return;
      if(!connection&&draft.action!=='edit')state.chosen=changeSelection(state.chosen,preview,false);
      state.chosen=new Set(fresh.filter(r=>state.chosen.has(r.key)).map(r=>r.key));
      if(!fresh.some(r=>r.key===state.publishKey))state.publishKey=undefined;
      if(!fresh.some(r=>r.key===state.statsKey))state.statsKey=undefined;
      ctx.rows=fresh;
      ctx.available=available;
      state.blocked=false;
      render();
      show(!connection?'已核对 '+preview.length+' 个模拟账号的资料。':draft.action==='disconnect'?
        '模拟账号已断开，国家、标签和备注已清空。':draft.action==='connect'?'已连接模拟账号。':'已重新连接模拟账号。');
    }catch(err){
      if(!root.isConnected)return;
      if(err.status===401)return expired();
      show((err.status===409?'账号资料已变化。':connection?'尚未确认连接状态。':'尚未确认保存结果。')+'请先刷新列表核对，避免重复提交。',true);
    }
  };
  ctx.save=async(draft,preview)=>{
    if(!root.isConnected||state.pending||state.blocked)return;
    state.blocked=true;
    ctx.lock();
    show(Array.isArray(preview)?'正在保存并核对账号资料…':'正在核对连接状态…');
    state.pending=persist(draft,preview);
    try {await state.pending;}
    finally {state.pending=null;if(root.isConnected)ctx.lock();}
  };
  render();
  root.removeAttribute('aria-busy');
}
