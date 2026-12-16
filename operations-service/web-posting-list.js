import {operationsEscape as e} from '../src/operations-ui.js';
import {table} from './web-table.js';
import {publishingName} from './web-publish-model.js';
import {timePair,postingZones} from './web-posting-time.js';

const path='publishing/times';
const rejected=()=>Object.assign(new Error('模拟排期的结果未确认。请返回核对列表，避免重复操作。'),{uncertain:true});
function validate(data,profiles){
  const keys=new Set();
  if(data?.sample!==true||!Number.isSafeInteger(data.time)||!Array.isArray(data.items))throw rejected();
  for(const item of data.items){
    if(!item||typeof item.key!=='string'||!item.key||keys.has(item.key)||!profiles.has(item.account)||
      (profiles.get(item.account).disconnected===true)!==(item.disconnected===true)||
      !postingZones.has(item.zone)||!Number.isSafeInteger(item.instant)||item.instant<0||
      item.instant>8640000000000000||!Number.isInteger(item.durationMs)||item.durationMs<3000||
      item.durationMs>600000||item.due!==(item.instant<=data.time))throw rejected();
    keys.add(item.key);
  }
  return data;
}

export function mountPostingList({root,rows,available=[],request,state,expired}){
  root.insertAdjacentHTML('beforeend',`<section class="ops-panel pub-times" hidden>
    <div class="web-between"><h3>定时发布</h3><button type="button" data-read-times>刷新列表</button></div>
    <p role="status" tabindex="-1"></p>
    <div data-post-rows></div>
    <small>本机模拟排期只能在到点前取消。不会保存视频，也不会发布到 TikTok。</small>
  </section>`);
  const panel=root.querySelector('.pub-times'),list=panel.querySelector('[data-post-rows]');
  const feedback=panel.querySelector('[role=status]'),refresh=panel.querySelector('[data-read-times]');
  const profiles=new Map(rows.map(r=>[r.key,r]));
  for(const {key} of available)profiles.set(key,{displayName:'已断开的模拟账号',reconnect:true,disconnected:true});
  let ended=false,block=true,pending=false,timer,snapshot;
  const live=()=>!ended&&root.isConnected;
  const focus=()=>{if(live())feedback.focus();};
  const tell=(message,error=false)=>{
    panel.hidden=false;
    feedback.textContent=message;
    feedback.classList.toggle('pub-error',error);
  };
  const lock=()=>{
    refresh.disabled=pending;
    for(const button of list.querySelectorAll('[data-cancel-time]'))button.disabled=pending||block;
  };
  function paint(data){
    clearTimeout(timer);
    snapshot=data;
    if(!data.items.length){list.replaceChildren();return;}
    let next;
    const rows=data.items.map(item=>{
      const profile=profiles.get(item.account);
      const label=publishingName(profile);
      if(item.instant>data.time&&next===undefined)next=item.instant;
      const status=item.due?'已到时间 · 未发布':'已排好 · 本机模拟';
      const control=item.due||profile.reconnect?'—':
        `<button type="button" data-cancel-time="${e(item.key)}" aria-label="取消 ${e(label)} 的模拟排期">取消</button>`;
      return `<tr><td>模拟视频 · ${(item.durationMs/1000).toFixed(1)} 秒</td>
        <td class="pub-wrap">${e(label)}</td><td class="pub-wrap">${e(timePair(item.instant,item.zone))}</td>
        <td>${status}</td><td>${control}</td></tr>`;
    });
    list.innerHTML=table(['视频','账号','发布时间','状态','操作'],rows,'本机模拟排期','pub-table');
    if(next!==undefined)timer=setTimeout(()=>void read(),Math.max(50,next-data.time+15));
  }
  const load=async()=>validate(await request(path),profiles);
  async function read(){
    if(!live()||pending)return;
    pending=true;lock();
    try{
      const data=await load();
      if(!live())return;
      block=false;
      paint(data);
      if(!panel.hidden||data.items.length)tell(data.items.length?'仅列出本机模拟排期。':'没有模拟排期。');
    }catch(err){
      if(!live())return;
      if(err.status===401)return expired();
      block=true;
      tell('未能读取模拟排期，请刷新列表核对。',true);
    }finally{pending=false;if(live())lock();}
  }

  async function submit(draft){
    let failed;
    try{
      const receipt=await request(path,draft);
      if(receipt?.sample!==true||receipt.key!==draft.key||receipt.canceled!==Boolean(draft.cancel))
        failed=rejected();
    }
    catch(err){
      if(err.status===401){if(live())expired();return false;}
      failed=err;
    }
    // A POST timeout can happen after a commit. Re-read by stable identity.
    // A missing row cannot, by itself, confirm that our cancellation won.
    let fresh;
    try{fresh=await load();}
    catch(err){
      if(!live())return false;
      if(err.status===401){expired();return false;}
      block=true;
      const error=rejected();
      tell(error.message,true);
      throw error;
    }
    if(!live())return false;
    paint(fresh);
    const row=fresh.items.find(r=>r.key===draft.key);
    if(!failed&&draft.cancel&&!row){
      tell('模拟排期已取消。');
      return true;
    }
    if(!draft.cancel&&row&&['account','instant','durationMs','zone'].every(k=>row[k]===draft[k])){
      tell('已核对本机模拟排期，到点不会对外发布。');
      return true;
    }
    if(failed&&[400,403,404,409].includes(failed.status)){
      tell(failed.message,true);
      throw failed;
    }
    block=true;
    const error=rejected();
    tell(error.message,true);
    throw error;
  }
  async function change(draft){
    if(!live())return false;
    if(block||pending||state.pending)throw new Error('请先等模拟排期列表读取完成，失败时点刷新列表。');
    clearTimeout(timer);
    pending=true;lock();
    tell('正在核对模拟排期…');
    const job=submit(draft);
    // Navigating away waits for the write to settle but handles any error on
    // the original screen, never as an unhandled navigation rejection.
    state.pending=job.catch(()=>{});
    try{return await job;}
    finally{
      pending=false;state.pending=null;
      if(live())lock();
    }
  }
  refresh.addEventListener('click',read);
  list.addEventListener('click',async event=>{
    const button=event.target.closest('[data-cancel-time]');
    if(!button||button.disabled||!snapshot?.items.some(i=>i.key===button.dataset.cancelTime&&!i.due))return;
    try{await change({key:button.dataset.cancelTime,cancel:true});}
    catch(err){if(live())tell(err.message,true);}
    focus();
  });
  void read();
  return {focus,change,stop(){ended=true;clearTimeout(timer);}};
}
