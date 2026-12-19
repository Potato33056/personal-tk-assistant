import {operationsEscape as e} from '../src/operations-ui.js';
import {identity,visibleAds,metricText} from './web-ad-model.js';
import {adActions,studioLabels,batchDraft,withValue,actionField,skipPlan,readBatchResult,readAdjustments} from './web-ad-batch-model.js';
import {table,when} from './web-table.js';

const pendingKey='xinggui.sample.ad.pending';
function pending(state,value) {
  state.pending=value;
  // A tab stores only the opaque local operation ID, never plans or amounts.
  try{
    if(value)sessionStorage.setItem(pendingKey,value);
    else sessionStorage.removeItem(pendingKey);
  }catch{}
}
const mark=v=>v?' checked':'';
const disable=v=>v?' disabled':'';
const button=(action,text,off)=>`<button type="button" data-ad-operation="${action}"${disable(off)}>${text}</button>`;
export function pageCheck(view,s){
  return `<input type="checkbox" aria-label="全选这一页的计划" data-ad-all${mark(view.current.every(p=>s.chosen.has(identity(p))))}>`;
}
export const planCheck=(p,s)=>`<input type="checkbox" data-ad-select="${e(identity(p))}" aria-label="勾选 ${e(p.name)}"${mark(s.chosen.has(identity(p)))}>`;
export const planToggle=p=>`<button type="button" data-ad-toggle="${e(identity(p))}">${p.enabled?'关闭':'开启'}</button>`;
export function batchTools(view,s) {
  const allowed=new Set(view.rows.map(identity));
  for(const key of s.chosen)if(!allowed.has(key))s.chosen.delete(key);
  const n=s.chosen.size;
  return `<div class="ad-wrap ad-tools" role="group" aria-label="批量修改">
    <span data-ad-picked>${n?'已选 '+n+' 个计划':'勾选计划后可批量修改'}</span>
    ${Object.entries(adActions).map(([action,text])=>button(action,text,!n)).join('')}
    <button type="button" data-ad-assign${disable(!n)}>放进规则组</button>
    <button type="button" data-ad-clear${disable(!n)}>取消选择</button>
  </div>`;
}
const valueText=(p,key,value)=>typeof value==='boolean'?value?'开启':'关闭':metricText(key,value,p.currency);
function editTable(plans,data,action) {
  const numeric=withValue(action),field=actionField(action);
  const step=action==='budget'?'0.01':'0.1';
  const fill=numeric?`<div class="ad-wrap ad-fill"><label>统一改成 <input name="adFill" type="number" inputmode="decimal" min="0" step="${step}"></label>
    <button type="button" data-ad-fill disabled>全部填上</button></div>`:'';
  const rows=plans.map(p=>{
    const key=identity(p),before=p[field],skip=skipPlan(p,action);
    const current=valueText(p,field,before);
    const value=numeric?`<input name="adEdit" type="number" min="0" step="${step}" value="${e(before??'')}"
       inputmode="decimal" aria-label="${e(p.name)}的${action==='budget'?'日预算':'ROI 目标'}" data-ad-edit="${e(key)}"> ${action==='budget'?e(p.currency):''}`:
      (action==='enable'?'开启':'关闭')+(action==='enable'&&data.shops.find(shop=>shop.id===p.shop)?.owner!==p.account?' · 店铺在其他户投放，不会花钱':'');
    return `<tr data-ad-target="${e(key)}"><td data-caption="计划">${e(p.name)}<small>${e(p.id)}</small></td>
      <td data-caption="店铺">${e(data.shops.find(shop=>shop.id===p.shop)?.name)}</td>
      <td data-caption="广告户">${e(data.accounts.find(a=>a.id===p.account)?.name)}</td>
      <td data-caption="现在">${e(current)}</td><td data-caption="改成">${skip?'':value}<small data-ad-skip>${e(skip)}</small></td></tr>`;
  });
  const hint={
    enable:'开启后按各自的日预算模拟投放，余额不足的计划仍无法投放。',
    disable:'关闭后模拟停止投放，可再次开启。',
    budget:'按计划所在广告户的币种填写日预算，不换算币种。',
    target:'ROI 目标最多一位小数。'
  }[action];
  return `<p>本机模拟 · ${hint} 不会在 TikTok 执行。</p>
    ${fill}${table(['计划','店铺','广告户','现在','改成'],rows,'要改的计划','ad-targets')}
    <p role="alert" class="ad-error" data-ad-invalid></p>`;
}

function reviewDialog(root,button,plans,data,action,openDialog,onSend) {
  const dialog=openDialog(root,button,'模拟'+adActions[action],editTable(plans,data,action),'ad-adjust');
  const footer=document.createElement('footer');
  footer.innerHTML=`<span role="status"></span><button type="button" data-close>取消</button>
    <button type="button" data-ad-confirm class="primary" disabled>确认${adActions[action]}</button>`;
  dialog.append(footer);
  const send=footer.querySelector('[data-ad-confirm]');
  const inputs=[...dialog.querySelectorAll('[data-ad-edit]')];
  const fill=dialog.querySelector('[name=adFill]'),apply=dialog.querySelector('[data-ad-fill]');
  const message=dialog.querySelector('[data-ad-invalid]');
  function validate() {
    const values=new Map(inputs.map(n=>[n.dataset.adEdit,n.value]));
    const draft=batchDraft(plans,action,values);
    if(fill)apply.disabled=!fill.value.trim()||!inputs.length;
    for(const n of inputs)n.setAttribute('aria-invalid',String(draft.invalid.includes(n.dataset.adEdit)));
    for(const tr of dialog.querySelectorAll('[data-ad-target]')){
      const reason=draft.skips.get(tr.dataset.adTarget);
      tr.querySelector('[data-ad-skip]').textContent=reason?reason+'，跳过':'';
    }
    message.textContent=draft.error;
    footer.querySelector('span').textContent='将改 '+draft.rows.length+' 个，跳过 '+draft.skips.size+' 个';
    send.disabled=!!draft.error;
    return draft;
  }
  dialog.addEventListener('input',validate);
  apply?.addEventListener('click',()=>{
    if(!fill.value.trim())return;
    for(const n of inputs)n.value=fill.value;
    validate();
  });
  send.addEventListener('click',()=>{
    if(!dialog.isConnected||!dialog.open||send.disabled)return;
    const draft=validate();
    if(draft.error)return;
    send.disabled=true;
    dialog.close();
    void onSend({id:crypto.randomUUID(),action,rows:draft.rows});
  });
  validate();
}

function historyTable(rows,accounts) {
  const labels={changed:'已修改',failed:'失败',skipped:'跳过',accepted:'已受理'};
  const subject={create:'计划',multi:'计划',edit:'计划',authorize:'视频',remove:'视频',restore:'视频',attach:''};
  const body=rows.map(r=>{
    const name=accounts.find(a=>a.id===r.account)?.name;
    const studio=r.kind==='studio';
    const display=value=>e(studio?value||'—':valueText(r,actionField(r.action),value));
    const label=studio?studioLabels[r.action]+subject[r.action]:adActions[r.action];
    const outcome=studio&&r.outcome==='changed'?(r.action==='create'||r.action==='multi'?'已新建':'已生效'):labels[r.outcome];
    return `<tr data-ad-history-row="${e(identity(r))}">
      <td data-caption="${r.action==='authorize'?'素材':'计划'}">${e(r.name)}<small>${e(r.id||'—')}</small></td>
      <td data-caption="广告户">${e(name)}<small>${e(r.account)}</small></td>
      <td data-caption="操作">${label}<small>${when(r.stamp)}</small></td>
      <td data-caption="修改前">${display(r.before)}</td>
      <td data-caption="修改后">${display(r.after)}</td>
      <td data-caption="结果"><b class="${r.outcome==='failed'?'ad-error':''}">${outcome}</b>
        ${r.reason?`${studio?'':'<small>申请值 '+display(r.value)+'</small>'}<small>${e(r.reason)}</small>`:''}</td>
    </tr>`;
  });
  return table(['计划 / 素材','广告户','操作 / 北京时间','修改前','修改后','结果'],body,'手动修改记录','ad-targets');
}

function showHistory(root,button,account,accounts,{openDialog,request,expired}) {
  const label=account?accounts.find(a=>a.id===account)?.name:'全部已连接广告户';
  if(!label)return;
  const dialog=openDialog(root,button,'修改记录',
    `<p>${e(label)} · 本次模拟服务中的计划、预算、ROI 和视频操作。已受理的素材在刷新确认后另记生效结果。</p>
      <div data-history-list></div>`,'ad-adjust');
  const list=dialog.querySelector('[data-history-list]');
  const cursors=[0];
  async function load() {
    const input={account,before:cursors.at(-1)};
    list.innerHTML='<p role="status">正在读取修改记录…</p>';
    try {
      const result=await request('advertising/adjustments',input);
      if(!dialog.open||!dialog.isConnected)return;
      const {rows,more}=readAdjustments(result,input,accounts);
      list.innerHTML=rows.length?historyTable(rows,accounts):'<p>暂无手动修改记录。</p>';
      if(more||cursors.length>1){
        list.insertAdjacentHTML('beforeend',`<div class="web-pages"><button type="button" data-prev${disable(cursors.length===1)}>上一页</button>
          <span>第 ${cursors.length} 页</span><button type="button" data-next${disable(!more)}>下一页</button></div>`);
        list.querySelector('[data-prev]').onclick=()=>{cursors.pop();void load();};
        list.querySelector('[data-next]').onclick=()=>{cursors.push(rows.at(-1).sequence);void load();};
      }
      list.querySelector('.ad-targets')?.focus({preventScroll:true});
    } catch(error) {
      if(!dialog.open||!dialog.isConnected)return;
      if(error.status===401){dialog.close();expired();return;}
      list.innerHTML='<p role="alert" class="ad-error">'+
        ([403,409].includes(error.status)?'广告户连接已变化，请关闭后刷新列表。':'未能核对修改记录，请关闭后重试。')+'</p>';
    }
  }
  void load();
}

function receiptText(result,data) {
  if(result.state==='notApplied')return '<p>当前模拟服务没有这次调整记录，已停用该编号。若服务重启，旧结果无法恢复。</p>';
  const other=result.rows.filter(r=>r.outcome!=='changed');
  const line=`本机模拟${adActions[result.action]} · 已改 ${result.rows.length-other.length} 个，失败 ${other.filter(r=>r.outcome==='failed').length} 个，跳过 ${other.filter(r=>r.outcome==='skipped').length} 个`;
  if(!other.length)return `<p>${line}</p>`;
  return `<p>${line}</p><ul>${other.map(row=>`<li>${e(data.accounts.find(a=>a.id===row.account)?.name||row.account)} · ${e(row.name)}（${e(row.id)}） · ${row.outcome==='failed'?'失败':'跳过'} · ${e(row.reason)}</li>`).join('')}</ul>`;
}

export function startBatch(root,state,s,getData,{openDialog,request,expired,refresh,listen,onSync}) {
  const at=query=>root.querySelector(query);
  s.chosen??=new Set();
  try {
    const token=sessionStorage.getItem(pendingKey);
    if(!state.pending&&/^[0-9a-f-]{36}$/.test(token))state.pending=token;
  }catch{}
  let busy=false;
  const view=()=>visibleAds(getData(),s);
  function sync() {
    const results=at('[data-ad-receipt]');
    if(!results)return;
    results.innerHTML=busy?'<p role="status">正在核对本机结果…</p>':state.pending?
      `<div class="ad-wrap"><p class="ad-caution">上次模拟调整的结果待核对，请勿重复提交。</p>
        <button type="button" data-ad-review>核对结果</button></div>`:
      state.receipt?receiptText(state.receipt,getData()):'';
    onSync?.();
    const n=s.chosen.size,locked=!!state.pending||!!state.studioWait||busy;
    const picked=at('[data-ad-picked]');
    if(picked)picked.textContent=n?'已选 '+n+' 个计划':'勾选计划后可批量修改';
    for(const input of root.querySelectorAll('[data-ad-select]'))input.checked=s.chosen.has(input.dataset.adSelect);
    for(const b of root.querySelectorAll('[data-ad-operation],[data-ad-assign]'))b.disabled=locked||!n;
    for(const b of root.querySelectorAll('[data-ad-toggle]'))b.disabled=locked;
    if(at('[data-ad-clear]'))at('[data-ad-clear]').disabled=!n;
    const check=at('[data-ad-all]');
    if(check) {
      const current=view().current,chosen=current.filter(p=>s.chosen.has(identity(p)));
      check.checked=chosen.length===current.length;
      check.indeterminate=!!chosen.length&&!check.checked;
    }
  }
  async function submit(input) {
    if(busy||state.pending&&input||!input&&!state.pending)return;
    const id=input?.id||state.pending;
    if(input)pending(state,id);
    busy=true;
    state.receipt=null;
    sync();
    try {
      const reply=await request(input?'advertising/adjust':'advertising/review',input||{id});
      if(!root.isConnected||state.pending!==id)return;
      state.receipt=readBatchResult(reply,id,input);
      pending(state,null);
      s.chosen.clear();
      await refresh();
    }catch(error){
      if(!root.isConnected)return;
      if(error.status===401)expired();
    }finally{
      busy=false;
      if(root.isConnected)sync();
    }
  }
  listen('change',({target})=>{
    if(!target.matches('[data-ad-select],[data-ad-all]'))return;
    const current=view().current;
    const page=target.hasAttribute('data-ad-all');
    for(const p of current){
      const key=identity(p);
      if(!page&&key!==target.dataset.adSelect)continue;
      if(target.checked)s.chosen.add(key);else s.chosen.delete(key);
    }
    sync();
  });
  listen('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled||button.closest('dialog'))return;
    if(button.hasAttribute('data-ad-review'))return void submit();
    if(button.hasAttribute('data-ad-history')&&getData())
      return showHistory(root,button,s.account,getData().accounts,{openDialog,request,expired});
    if(button.hasAttribute('data-ad-clear')){s.chosen.clear();sync();return;}
    const {adOperation,adToggle}=button.dataset;
    if((!adOperation&&!adToggle)||state.pending||state.studioWait||busy)return;
    const plans=view().rows.filter(p=>adToggle?identity(p)===adToggle:s.chosen.has(identity(p)));
    if(!plans.length)return;
    const action=adToggle?plans[0].enabled?'disable':'enable':adOperation;
    if(Object.hasOwn(adActions,action))reviewDialog(root,button,plans,getData(),action,openDialog,submit);
  });
  return sync;
}
