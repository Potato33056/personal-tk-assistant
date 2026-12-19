import {operationsEscape as e} from '../src/operations-ui.js';
import {table,when} from './web-table.js';
import {publishingName} from './web-publish-model.js';

const pendingKey='xinggui.sample.post.pending';
const validId=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const sources={generated:'生成记录',assets:'资产库',upload:'本地视频'};
const failure=()=>{throw new Error('未能核对模拟发布记录。');};
function valid(row) {
  if(!validId(row?.id)||!['inbox','direct'].includes(row.action)||typeof row.account!=='string'||
    !Number.isSafeInteger(row.revision)||row.revision<0||!Number.isSafeInteger(row.durationMs)||
    row.durationMs<3000||row.durationMs>600000||!Number.isSafeInteger(row.at)||row.at<1||row.at>8640000000000000||
    typeof row.source!=='string'||!Object.hasOwn(sources,row.source)||
    (row.source==='upload'?row.item!==null:typeof row.item!=='string'||!row.item)||
    typeof row.publishId!=='string'||!/^sample-publish-[0-9a-f]{16}$/.test(row.publishId))return false;
  return row.action==='inbox'?row.ai===null&&row.videoId===null:
    typeof row.ai==='boolean'&&(row.source!=='generated'||row.ai)&&typeof row.videoId==='string'&&
    /^sample-video-[0-9a-f]{16}$/.test(row.videoId);
}
export function checkLocalPosts(rows,profiles) {
  if(!Array.isArray(rows))failure();
  const seen=new Set();
  for(const row of rows){
    if(!valid(row)||!profiles.has(row.account)||Object.hasOwn(row,'disconnected')&&row.disconnected!==true)failure();
    for(const value of [row.id,row.publishId,row.videoId].filter(Boolean)){
      if(seen.has(value))failure();
      seen.add(value);
    }
  }
  return rows;
}
export function checkPostResult(data,attempt,input) {
  if(!validId(attempt?.id)||data?.sample!==true||data.id!==attempt.id)failure();
  if(!input&&['notApplied','gone'].includes(data.state))return data.state;
  if(attempt.action==='remove'){
    if(data.state!=='removed'||!validId(data.target)||data.target!==attempt.target)failure();
    return data.state;
  }
  const r=data.post;
  if(data.state!=='recorded'||!valid(r)||r.id!==attempt.id||r.action!==attempt.action||
    input&&Object.keys(input).some(k=>r[k]!==input[k]))failure();
  return data.state;
}
function held(state) {
  if(state.postPending)return state.postPending;
  try {
    const r=JSON.parse(sessionStorage.getItem(pendingKey));
    if(validId(r?.id)&&(['inbox','direct'].includes(r.action)||r.action==='remove'&&validId(r.target)))return r;
  }catch{}
  return null;
}
function remember(state,attempt) {
  state.postPending=attempt;
  try {
    if(attempt)sessionStorage.setItem(pendingKey,JSON.stringify(attempt));
    else sessionStorage.removeItem(pendingKey);
  }catch{}
}

const author=(row,profiles)=>row.disconnected?'已断开的模拟账号':publishingName(profiles.get(row.account));
function postedRows(items,profiles) {
  if(!items.length)return '';
  const rows=items.map((r,i)=>`<tr data-post-local-row="${i}">
    <td class="pub-wrap" data-caption="发布账号">${e(author(r,profiles))}<small>${when(r.at)}</small></td>
    <td data-caption="视频来源">${sources[r.source]} · ${(r.durationMs/1000).toFixed(1)} 秒
      <small>${r.action==='inbox'?'草稿 · 在 App 内标注':'直发 · '+(r.ai?'已标注 AI 生成':'未标注 AI 生成')}</small></td>
    <td class="pub-wrap" data-caption="本机结果">模拟${r.action==='inbox'?'草稿':'直发'}已记录
      <small>发布号 ${e(r.publishId)}</small>
      ${r.videoId?`<small>视频号 ${e(r.videoId)}</small>`:''}</td>
    <td><button type="button" data-remove-post="${i}" aria-label="删除模拟发布记录 ${e(r.publishId)}">删除记录</button></td>
  </tr>`);
  return table(['发布账号 / 北京时间','视频来源','本机结果','操作'],rows,'本机模拟发布记录','pub-table');
}

export function mountPostReceipts(ctx,renderExamples) {
  const {root,rows,available,request,expired,openDialog,state}=ctx;
  const profiles=new Map(rows.map(row=>[row.key,row]));
  for(const {key} of available)profiles.set(key,{displayName:'已断开的模拟账号',disconnected:true});
  root.querySelector('[data-published]')?.remove();
  const section=document.createElement('section');
  section.className='ops-panel pub-times';
  section.setAttribute('data-published','');
  section.innerHTML=`<div class="web-between"><h3>发布记录</h3><button type="button" data-post-reload>刷新记录</button></div>
    <p role="status" tabindex="-1" data-post-result></p>
    <button type="button" data-post-review hidden>核对结果</button>
    <div data-personal-posts></div><div data-post-examples></div>`;
  root.append(section);
  const at=q=>section.querySelector(q),status=at('[data-post-result]'),review=at('[data-post-review]');
  const refresh=at('[data-post-reload]'),list=at('[data-personal-posts]'),examples=at('[data-post-examples]');
  let items=[],busy=false,loaded=false;
  const live=()=>section.isConnected;
  const notice=(message,error=false)=>{
    status.textContent=message;
    status.classList.toggle('pub-error',error);
  };
  function lock(){
    const waiting=!!held(state);
    review.hidden=!waiting;
    review.disabled=busy;
    refresh.disabled=busy||waiting;
    for(const b of list.querySelectorAll('[data-remove-post]'))b.disabled=busy||waiting||!loaded;
    if(waiting&&!busy)notice('上次模拟操作结果待核对，请先查回原结果，避免重复提交。',true);
  }
  async function read(message=''){
    loaded=false;
    const data=await request('publishing/records');
    if(!live())return;
    if(data?.sample!==true)failure();
    const next=checkLocalPosts(data.local,profiles);
    const sample=renderExamples(data);
    items=next;
    list.innerHTML=postedRows(items,profiles);
    examples.innerHTML=sample;
    loaded=true;
    notice(message||(items.length||sample?'本机模拟记录，未向 TikTok 投递。':'暂无模拟发布记录。'));
  }
  async function run(input) {
    if(!live()||busy||input&&held(state))return;
    if(input)remember(state,{id:input.id,action:input.action,...(input.target?{target:input.target}:{})});
    const attempt=held(state);
    busy=true;lock();
    notice(attempt?'正在核对本机操作…':'正在读取本机发布记录…');
    let message='';
    try {
      if(attempt){
        const reply=await request('publishing/receipts',input||{action:'review',id:attempt.id});
        if(!live())return;
        const result=checkPostResult(reply,attempt,input);
        remember(state,null);
        message=result==='removed'||result==='gone'?'已核对，模拟记录已删除。':
          result==='notApplied'?'未执行这次操作，原编号已停用。':
          (attempt.action==='direct'?'模拟直发':'模拟草稿')+'已记录，未投递到 TikTok。';
        if(result==='removed'||result==='gone'){items=[];list.replaceChildren();}
      }
      await read(message);
    } catch(error) {
      if(!live())return;
      if(error.status===401)return expired();
      if(error.status===409){
        items=[];list.replaceChildren();examples.replaceChildren();
      }
      if(attempt&&input&&held(state)&&[400,403,404,409].includes(error.status)){
        remember(state,null);
        loaded=false;
        notice('本机未接受本次操作，请刷新页面核对账号和记录。',true);
      }else notice(message+'未能读取最新记录，请刷新核对。',true);
    } finally {
      busy=false;
      if(live()){lock();if(attempt)status.focus();}
    }
  }
  function confirm(dialog,input,label){
    const button=dialog.querySelector('[data-confirm-post]');
    button.textContent=label;
    button.disabled=busy||!!held(state)||!loaded;
    if(button.disabled)dialog.querySelector('[data-time-error]').textContent='请先刷新发布记录，核对上一次操作。';
    button.onclick=()=>{
      if(!live()||!dialog.open||button.disabled||!loaded||busy||held(state))return;
      button.disabled=true;
      dialog.close();
      void run(input);
    };
  }
  list.onclick=event=>{
    const button=event.target.closest('[data-remove-post]');
    const r=items[button?.dataset.removePost];
    if(!r||button.disabled||busy||held(state))return;
    const dialog=openDialog(root,button,'删除这条模拟记录？',
      `<p>${e(author(r,profiles))} · ${when(r.at)}</p><p class="pub-wrap">${e(r.publishId)}</p>
       <p>这条记录和其中的编号会一起删除。原视频、其他排期和广告计划不受影响。</p>
       <p role="alert" data-time-error></p>`,'publisher');
    dialog.insertAdjacentHTML('beforeend',`<footer><button type="button" data-close>取消</button>
      <button type="button" class="pub-remove" data-confirm-post>删除记录</button></footer>`);
    dialog.querySelector('footer [data-close]').focus();
    confirm(dialog,{action:'remove',id:crypto.randomUUID(),target:r.id,publishId:r.publishId},'删除记录');
  };
  // A refresh alone may never clear an unknown receipt or send another command.
  refresh.onclick=()=>{if(!busy&&!held(state))void run();else review.focus();};
  review.onclick=()=>{if(held(state))void run();};
  if(held(state)){notice('上次模拟操作结果待核对。',true);lock();}
  else void run();
  return {confirm};
}
