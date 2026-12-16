import {operationsEscape as e} from '../src/operations-ui.js';
import {table} from './web-table.js';
import {describeCondition,describeAction,describeClock,canScope} from './web-rule-model.js';
import {groupAmount} from './web-rule-scope.js';
import {installLog} from './web-rule-log.js';
import {ruleSession,ruleDialog} from './web-rule-editor.js';
import {identity} from './web-ad-model.js';

const action=(act,title,extra='')=>`<button type="button" data-rule="${act}" ${extra}>${title}</button>`;
const busyText='上次操作的结果还不明确。先核对，避免重复提交。';
const review=()=>`<div class="ad-wrap"><p>${busyText}</p>${action('review','核对结果')}</div>`;
function groupPanel(g,data,i){
  const active=g.rules.filter(r=>r.mode==='trial').length;
  const count=groupAmount(g,data);
  const lines=g.rules.map((r,k)=>`<tr data-rule-index="${k}">
    <td><input type="checkbox" data-pick-rule="${k}" aria-label="选择规则 ${e(r.name)}"></td>
    <td><b>${e(r.name)}</b><small>${e(describeClock(r.clock))}</small></td>
    <td>${r.conditions.length?r.conditions.map(c=>e(describeCondition(c))).join('<br>'):'无条件'}</td>
    <td>${e(describeAction(r.action))}</td>
    <td><b class="rule-status">${r.mode==='trial'?'试运行':'停用'}</b></td>
    <td><div class="ad-wrap">${action('edit','编辑')+action(r.mode==='trial'?'disable':'enable',r.mode==='trial'?'停用':'启用')+action('remove','删除')}</div></td></tr>`);
  const head=['<input type="checkbox" data-pick-all aria-label="全选本组规则">','规则 / 频率','全部条件','预计动作','状态','操作'];
  return `<section class="ops-panel ad-section" data-group="${i}">
      <div class="web-between">
        <div><h3>${e(g.name)}</h3><small>${e(g.currency)} · ${g.rest?'其余全部计划':'指定店铺和计划'} · ${count} 个计划 · ${active} 条试运行</small></div>
        <div class="ad-wrap">${action('scope','分配店铺和计划')+action('create','新建规则')+action('duplicate','复制组')+
          (lines.length?action(active?'offGroup':'onGroup',active?'停用本组':'启用本组'):'')+
          action('delete','删除组')+action('trial','试运行本组',active&&count?'class="primary"':'disabled')}</div>
      </div>
      ${count?'':'<p>请先为本组分配店铺或计划。</p>'}
      ${lines.length?`<div class="ad-wrap" data-chosen hidden><span></span>${action('enable','改为试运行')+action('disable','停用')+action('remove','删除')}</div>
        ${table(head,lines,'规则组 '+g.name,'rule-list')}`:'<p>本组还没有规则。可新建规则或添加模板。</p>'}
    </section>`;
}
function layout(data,blocked){
  const count=data.groups.reduce((n,g)=>n+g.rules.length,0);
  return `<div class="web-between">
      <p>本机模拟 · 手动试运行只写记录，不改广告。自动检查与执行待接入。</p>
      <div class="ad-wrap">${action('refresh','刷新')}<a href="/tk/ads">查看广告计划</a></div>
    </div>
    <div data-rule-notice role="status"></div>
    ${data.paused?.length?'<p class="ad-caution">部分广告户已断开。只试运行仍可访问的计划。为保留原分配，修改相关组前请先重新连接。</p>':''}
    ${blocked?review():''}
    <div data-rule-main class="ad-section"${blocked?' inert':''}>
      <div class="web-between"><h3>规则组 <small>${data.groups.length} 组 · ${count} 条</small></h3>
        <div class="ad-wrap">${action('generator','按我的数生成一套')+action('starter','新手模板','class="primary"')+
          action('scope','新建规则组')+action('create','新建规则')+(count?action('all','全部试运行'):'')}</div>
      </div>
      ${!data.shops.some(s=>s.owner)?'<p>当前广告户还没有可用的授权店铺。</p>':''}
      ${data.groups.length?data.groups.map((g,i)=>groupPanel(g,data,i)).join(''):
        `<section class="ops-panel ad-section rule-empty">
          <h3>还没有规则</h3><p>从新手模板开始，填写保本 ROI，勾选要试跑的规则，再分配店铺或计划。</p>
          <p>每一组按广告户的币种、当地日期分别检查。模拟服务重启后清空。</p>
        </section>`}
    </div>
    <section class="ops-panel ad-section" data-rule-log></section>`;
}
function confirmRemove(root,button,openDialog,group,parts,go){
  const deleting=parts===null;
  const text=deleting?'删除「'+group.name+'」和组内 '+group.rules.length+' 条规则？':'删除选中的 '+parts.length+' 条规则？';
  const modal=openDialog(root,button,deleting?'删除规则组':'删除规则',`<p>${e(text)}</p>
    <p>保留原来的规则记录。删除后请核对其余计划的分配范围。</p>
    <div class="ad-wrap"><button type="button" data-close>取消</button>
    <button type="button" data-confirm-remove>确认删除</button></div>`,'rule-confirm');
  modal.querySelector('[data-confirm-remove]').onclick=()=>{modal.close();go();};
}
export async function mountRules(root,state,tools){
  const {request,openDialog,expired}=tools;
  const session=ruleSession(state,request);
  const events=new AbortController();
  const live=()=>root.isConnected&&!events.signal.aborted;
  state.dispose=()=>events.abort();
  const at=s=>root.querySelector(s);
  let data,busy=false;
  async function refresh(text=''){
    if(!live())return;
    busy=true;
    root.setAttribute('aria-busy','true');
    try{
      data=await session.load();
      if(!live())return;
      root.innerHTML=layout(data,session.pending());
      installLog(at('[data-rule-log]'),data);
      at('[data-rule-notice]').textContent=text;
    }catch(error){
      if(!live())return;
      if(error.status===401)return expired();
      root.innerHTML=`<div class="ad-wrap"><p class="ad-error" role="alert">${e(text)} ${e(error.message)}</p>${action('refresh','刷新')}</div>`;
    }finally{root.removeAttribute('aria-busy');busy=false;}
  }
  async function submit(verb,value){
    if(busy||!live())return;
    busy=true;
    at('[data-rule-main]').inert=true;
    try{
      const msg=verb==='review'?await session.review():await session.change(data,verb,value);
      await refresh(msg);
    }catch(error){
      if(!live())return;
      if(error.status===401)return expired();
      await refresh(error.message);
    }finally{busy=false;}
  }
  const selected=section=>[...section.querySelectorAll('[data-pick-rule]:checked')].map(t=>Number(t.dataset.pickRule));
  root.addEventListener('change',({target:t})=>{
    const section=t.closest('[data-group]');
    if(!section||!t.matches('[data-pick-all],[data-pick-rule]'))return;
    const all=section.querySelector('[data-pick-all]'),rows=section.querySelectorAll('[data-pick-rule]');
    if(t===all)for(const row of rows)row.checked=t.checked;
    const n=selected(section).length,box=section.querySelector('[data-chosen]');
    all.checked=n===rows.length;
    all.indeterminate=n>0&&!all.checked;
    box.hidden=!n;box.querySelector('span').textContent='已选 '+n+' 条';
  },{signal:events.signal});
  root.addEventListener('click',event=>{
    const b=event.target.closest('[data-rule]');
    if(!b||b.disabled||busy)return;
    const act=b.dataset.rule;
    if(act==='refresh')return void refresh();
    if(act==='review')return void submit('review');
    if(session.pending())return void refresh(busyText);
    const section=b.closest('[data-group]');
    const group=section?data.groups[Number(section.dataset.group)]:null;
    const index=Number(b.closest('[data-rule-index]')?.dataset.ruleIndex);
    if(['create','edit','generator','scope','starter'].includes(act)){
      ruleDialog({...tools,root,button:b,kind:act,initial:group,index,data,session,done:refresh});
    }else if(['all','trial'].includes(act))void submit('trial',group?.id||'');
    else if(act==='duplicate')void submit('duplicate',group.id);
    else if(act==='onGroup'||act==='offGroup'){
      const copy=structuredClone(group);
      for(const rule of copy.rules)rule.mode=act==='onGroup'?'trial':'off';
      void submit('save',copy);
    }
    else if(act==='delete')confirmRemove(root,b,openDialog,group,null,()=>void submit('delete',group.id));
    else if(['enable','disable','remove'].includes(act)){
      const parts=Number.isInteger(index)?[index]:selected(section);
      const copy=structuredClone(group);
      if(!parts.length)return;
      if(act==='remove'){
        copy.rules=copy.rules.filter((_,k)=>!parts.includes(k));
        confirmRemove(root,b,openDialog,group,parts,()=>void submit('save',copy));
      }else{
        for(const k of parts)copy.rules[k].mode=act==='enable'?'trial':'off';
        void submit('save',copy);
      }
    }
  },{signal:events.signal});
  await refresh();
}

export async function assignFromAds(root,state,button,keys,tools,notice){
  const session=ruleSession(state,tools.request);
  button.disabled=true;
  try{
    if(session.pending())return notice('请先到「自动规则」核对上一次操作。');
    const data=await session.load();
    if(!button.isConnected||!root.isConnected)return;
    const plans=data.plans.filter(p=>keys.includes(identity(p)));
    if(!plans.length||plans.length!==keys.length||plans.some(p=>!canScope(p,data.shops)))
      return notice('有计划的广告户已变化。请刷新后排除旧户计划。');
    if(new Set(plans.map(p=>p.currency)).size>1)return notice('请按广告户币种分别选择计划。');
    ruleDialog({...tools,root,button,session,data,kind:'batch',selected:keys,done:async msg=>{
      if(root.isConnected){await tools.refresh();if(root.isConnected)notice(msg);}
    }});
  }catch(error){
    if(!root.isConnected)return;
    if(error.status===401)return tools.expired();
    notice(error.message);
  }finally{if(button.isConnected)button.disabled=false;}
}
