import {operationsEscape as e} from '../src/operations-ui.js';
import {defaultZone,postingZones,wallTime,timePair,postingChoices,checkSchedule,minimumLead,maximumLead} from './web-posting-time.js';
import {mountPostingList} from './web-posting-list.js';

const choices=[['now','现在发'],['later','定时发'],['inbox','发到草稿箱']];
const inputs=`<div class="pub-when">
  <h3>什么时候发</h3>
  <div class="product-pair" role="group" aria-label="什么时候发">
    ${choices.map(([key,label])=>`<button type="button" data-post-mode="${key}" aria-pressed="${key==='now'}">${label}</button>`).join('')}
  </div>
  <div class="pub-fields" data-time-editor hidden>
    <label>按哪个国家的时间<select aria-label="按哪个国家的时间" data-post-zone>
      ${[...postingZones].map(([key,v])=>`<option value="${key}">${e(v.label)}</option>`).join('')}
    </select></label>
    <small data-zone-now></small>
    <label>当地发布时间<input type="datetime-local" aria-label="当地发布时间" aria-describedby="post-time-hint" step="60" data-post-local></label>
    <div class="pub-chips" role="group" aria-label="快捷时间" data-post-quick></div>
    <output id="post-time-hint" data-post-hint></output>
    <small>可排在 5 分钟后至 10 天内。这里只记录模拟账号、时长和时间，到点不会发布。</small>
  </div>
  <small data-post-note></small>
</div>`;

export function mountPostingControls(root,ctx,events){
  root.innerHTML=inputs;
  const at=s=>root.querySelector(s);
  const local=at('[data-post-local]'),zone=at('[data-post-zone]'),quick=at('[data-post-quick]');
  const field=at('[data-time-editor]'),hint=at('[data-post-hint]'),note=at('[data-post-note]');
  const list=mountPostingList(ctx);
  const selected=()=>ctx.rows.find(r=>r.key===ctx.state.publishKey);
  let mode='now',owner=selected()?.key,timer,tried=false;
  const buttons=root.querySelectorAll('[data-post-mode]');
  const sync=()=>{
    clearTimeout(timer);
    if(mode!=='later')return;
    const now=Date.now(),key=zone.value;
    const clock=wallTime(now,key);
    at('[data-zone-now]').textContent='当地现在 '+clock.replace('T',' ');
    local.min=wallTime(Math.ceil((now+minimumLead)/60000)*60000,key);
    local.max=wallTime(now+maximumLead,key);
    const options=postingChoices(key,now);
    if(quick.firstElementChild?.dataset.quickTime!==options[0]?.value||
       quick.firstElementChild?.textContent!==options[0]?.label){
      const focused=quick.contains(document.activeElement);
      quick.innerHTML=options.map(c=>`<button type="button" data-quick-time="${c.value}">${c.label}</button>`).join('');
      if(focused)local.focus({preventScroll:true});
    }
    for(const button of quick.children)button.setAttribute('aria-pressed',String(local.value===button.dataset.quickTime));
    try{
      hint.textContent=timePair(checkSchedule(local.value,key,now),key);
      hint.classList.remove('pub-error');
      local.removeAttribute('aria-invalid');
    }catch(err){
      hint.textContent=err.message;
      hint.classList.toggle('pub-error',tried||!!local.value);
      if(tried||local.value)local.setAttribute('aria-invalid','true');
      else local.removeAttribute('aria-invalid');
    }
    timer=setTimeout(sync,60000-now%60000+25);
  };
  const setMode=key=>{
    mode=key;
    events.mode(key);
    tried=false;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.postMode===key));
    field.hidden=mode!=='later';
    note.textContent=mode==='inbox'?'草稿需在 TikTok 收件箱打开。AI 视频请在发布前开启「AI 生成内容」。本机只模拟，不投递。':
      mode==='now'?'本机只预览当前视频与账号，不能对外发布。':'';
    note.hidden=!note.textContent;
    sync();
  };
  for(const button of buttons)button.addEventListener('click',()=>setMode(button.dataset.postMode));
  const reset=()=>{zone.value=defaultZone(selected()?.country);local.value='';tried=false;sync();};
  zone.addEventListener('change',()=>{local.value='';tried=false;sync();});
  local.addEventListener('input',sync);
  quick.addEventListener('click',event=>{
    const target=event.target.closest('[data-quick-time]');
    if(!target)return;
    local.value=target.dataset.quickTime;
    sync();
  });
  reset();setMode(mode);events.account(selected());
  ctx.onChoose=row=>{
    if(owner===row?.key)return;
    owner=row?.key;
    reset();
    events.account(row);
  };

  const read=(account,clip)=>{
    if(mode==='now')return {mode,label:ctx.receipts?'现在发 · 仅本机模拟':'现在发 · 仅本机预览'};
    if(mode==='inbox')return ctx.receipts?{mode,label:'草稿箱 · 仅本机模拟'}:null;
    if(list.waiting()){
      list.focus();
      return null;
    }
    let instant;
    try{instant=checkSchedule(local.value,zone.value,Date.now());}
    catch{tried=true;sync();local.focus();return null;}
    const draft={key:crypto.randomUUID(),account:account.key,revision:account.revision,
      zone:zone.value,value:local.value,instant,durationMs:Math.round(clip.seconds*1000)};
    return {mode,label:timePair(instant,zone.value),draft};
  };
  const confirm=(dialog,plan)=>{
    const scheduled=plan.mode==='later';
    const text=scheduled?'确认模拟排期':'确认发布';
    dialog.insertAdjacentHTML('beforeend',`<footer>
      <button type="button" data-close>返回修改</button>
      <button type="button" class="primary" data-queue-time ${scheduled?'':'disabled'}>${text}</button>
    </footer>`);
    if(!scheduled)return;
    const button=dialog.querySelector('[data-queue-time]'),error=dialog.querySelector('[data-time-error]');
    let pending=false;
    button.addEventListener('click',async()=>{
      if(pending||button.disabled)return;
      error.textContent='';
      pending=true;button.disabled=true;
      try{
        const {draft}=plan;
        checkSchedule(draft.value,draft.zone,Date.now());
        if(selected()?.key!==draft.account)throw new Error('当前账号已变化，请返回重新核对。');
        const result=await list.change(draft);
        if(!result||!dialog.isConnected)return;
        dialog.close();
        local.value='';tried=false;sync();
        list.focus();
      }catch(err){
        if(!dialog.isConnected)return;
        error.textContent=err.message;
        if(!err.uncertain)button.disabled=false;
      }finally{pending=false;}
    });
  };
  return {read,confirm,inbox:()=>mode==='inbox',stop(){clearTimeout(timer);list.stop();ctx.onChoose=null;}};
}
