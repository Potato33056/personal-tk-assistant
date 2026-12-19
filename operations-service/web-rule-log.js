import {operationsEscape as e} from '../src/operations-ui.js';
import {table,when} from './web-table.js';
import {ruleStates} from './web-rule-model.js';
import {options} from './web-rule-scope.js';

function recordRow(r){
  const label=r.state==='executed'&&r.example?'已执行 · 历史示例':ruleStates[r.state]||'未知';
  const fields=r.detail?.length?`<details><summary>核对条件</summary>
    ${r.detail.map(text=>`<small>${e(text)}</small>`).join('')}</details>`:'';
  return `<tr data-result="${e(r.state)}"><td>${when(r.stamp)}<small>${e(r.group)}</small></td>
    <td><b>${e(r.name)}</b><small>${e(r.key)} · ${e(r.currency||'')}</small>
    ${r.video?`<small>${e(r.title)} · ${e(r.video)}</small>`:''}</td>
    <td>${e(r.rule)}<small>${e(r.action)}</small>${fields}</td>
    <td><b class="rule-status">${e(label)}</b>${r.conflict?`<small class="rule-alert">${r.projected?'冲突 · 试算采纳':r.projected===false?'冲突 · 试算跳过':'冲突待核'}</small>`:''}</td>
    <td>${e(r.effect||'—')}${r.reason?`<small>${e(r.reason)}</small>`:''}</td></tr>`;
}
function logTable(rows,title){
  return table(['北京时间 / 规则组','广告户 / 计划','规则与动作','结果','预计变化与原因'],rows.map(recordRow),title,'rule-records rule-list');
}
export function trialPreview(rows){
  const hit=rows.filter(r=>r.state==='hit');
  const conflicts=hit.filter(r=>r.conflict).length;
  return `<div class="web-between"><h3>预览 · 命中 ${hit.length} 条</h3>
    <span>${conflicts?'其中 '+conflicts+' 条冲突，星轨试算共采纳 '+hit.filter(r=>r.projected).length+' 条 · ':''}不改广告，不写记录</span></div>
    ${rows.length?logTable(rows,'规则预览'):'<p>请分配计划并核对规则是否已停用。</p>'}`;
}
export function installLog(root,data){
  const filters=Object.fromEntries(Object.entries(ruleStates).filter(([k])=>k!=='miss'));
  let page=0,filter='';
  const limit=20;
  function show(){
    const list=filter?data.logs.filter(r=>r.state===filter):data.logs;
    const pages=Math.ceil(list.length/limit);
    const view=list.slice(page*limit,(page+1)*limit);
    root.innerHTML=`<div class="web-between"><h3>规则记录 <small>${list.length} 条</small></h3>
      <label class="rule-tick">结果<select data-log-filter><option value="">全部</option>${options(filters,filter)}</select></label></div>
      <p>试运行只记录预计动作和异常，未命中不记。本机模拟记录最多保留 30 天，重启服务后清空。手动修改记录单独保存。</p>
      ${view.length?logTable(view,'规则执行记录'):'<p data-no-record>'+(!filter?'还没有记录，请先试运行。':'当前结果下还没有记录。')+'</p>'}
      ${pages>1?`<div class="ad-wrap"><button type="button" data-log-page="-1" ${page===0?'disabled':''}>上一页</button>
        ${page+1} / ${pages}<button type="button" data-log-page="1" ${page===pages-1?'disabled':''}>下一页</button></div>`:''}
      ${data.example?.example===true&&data.example.executed&&(!filter||filter==='executed')?
        `<details data-history-example><summary>查看已执行的历史示例 · 不计入本机记录</summary>${logTable([data.example],'模拟历史示例')}</details>`:''}`;
  }
  root.onchange=({target})=>{
    if(target.hasAttribute('data-log-filter')){
      page=0;filter=target.value;show();root.querySelector('[data-log-filter]').focus({preventScroll:true});
    }
  };
  root.onclick=({target})=>{
    if(!target.dataset.logPage||target.disabled)return;
    page+=Number(target.dataset.logPage);show();
    root.querySelector('.rule-records')?.focus({preventScroll:true});
  };
  show();
}
