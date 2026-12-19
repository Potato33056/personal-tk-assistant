import {operationsEscape as e} from '../src/operations-ui.js';
import {options,checked} from './web-rule-scope.js';
import {ruleActions,ruleMetrics,videoFilters,metricWindow,ruleOperators,ruleClocks,ruleClock,ruleCondition,intervals,
  actionDraft,isVideo,isRoi,isSwitch,hasActionValue,ruleDraft,ruleError} from './web-rule-model.js';
import {quickDrafts} from './web-rule-templates.js';

const byVideo=(list,flag)=>Object.fromEntries(Object.entries(list).filter(([k])=>isVideo(k)===flag));
const hours=(first,end)=>Object.fromEntries(Array.from({length:end-first+1},(_,i)=>[i+first,(i+first)+' 点']));
const select=(attr,label,choices,value)=>`<label>${label}<select ${attr}>${options(choices,value)}</select></label>`;
const number=(key,label,value)=>`<label>${label}<input type="number" step="any" inputmode="decimal" data-number="${key}" value="${value??''}"></label>`;
const show=(flag,text)=>flag?text:'';
function actionBody(a){
  const k=a.type;
  const unit='unit' in a?select('data-unit','调整方式',{amount:'金额',percent:'百分比'},a.unit):'';
  const label=k==='fromCost'?'今天花费的倍数':k==='setRoi'?'ROI 目标':k==='setBudget'?'日预算':
    isRoi(k)?'调整幅度':a.unit==='percent'?'比例（%）':'金额';
  const bounds=isRoi(k)?'目标 ROI':'日预算';
  return `<div class="rule-grid">
    ${select('data-action-type','动作',byVideo(ruleActions,isVideo(k)),k)}${unit}
    ${show(hasActionValue(k),number('value',label,a.value))}
    ${show('min' in a,number('min','最低'+bounds,a.min))}${show('max' in a,number('max','最高'+bounds,a.max))}
    ${show('keep' in a,number('keep','至少保留条数',a.keep))}
  </div>
  ${k==='remove'?'<p>只检查在投视频，填 0 不设最低保留条数。平台剔除约 20 分钟后生效，处理中会跳过该视频。</p>':
    k==='restore'?'<p>只加回规则剔除的视频，手动移除的保持原状。</p>':
    k==='clear'?'<p>按全部视频的合计表现判断。全部剔除后只投商品卡，恢复时需在「TikTok 广告」的素材里手动加回。</p>':''}`;
}
function conditions(list,type){
  const video=isVideo(type);
  const scope=type==='clear'?'全部视频合计':video?'每条视频':'每个计划';
  return `<div class="web-between"><b>条件 · ${scope}同时满足</b>
    <button type="button" data-add-condition${list.length>=5?' disabled':''}>添加条件（${list.length}/5）</button></div>
    ${!list.length?'<p>无条件时仅限每天一次或固定时间调整预算、目标 ROI。</p>':''}
    ${list.map((c,i)=>`<div class="rule-condition" data-condition="${i}">
      ${select('data-test-field="metric"','指标',video?videoFilters:ruleMetrics,c.metric)}
      ${select('data-test-field="window"','时段',metricWindow(c.metric),c.window)}
      ${select('data-test-field="op"','比较',ruleOperators,c.op)}
      ${number('limit','数值',c.value)}
      <button type="button" data-remove-condition aria-label="移除条件 ${i+1}">移除</button>
    </div>`).join('')}`;
}
function clockHelp(type,action){
  if(type==='daily')return '同一计划每天最多调整一次。';
  if(type==='check')return '自动执行时约 8 分钟检查一次，每次满足条件都会执行。';
  if(type==='once'){
    const budget=!isSwitch(action)&&!isRoi(action);
    return '每个计划调整一次后锁定。'+(budget?'预算经手动、其他规则或平台修改后，才可再次调整。':'对应设置被其他操作修改后才会重新触发。');
  }
  return '';
}
function timeBody(c,action){
  const video=isVideo(action);
  const clocks=video?{daily:ruleClocks.daily,interval:ruleClocks.interval,at:ruleClocks.at}:ruleClocks;
  const times=Object.fromEntries(intervals.filter(v=>!video||v>=60).map(n=>[n,n===30?'30 分钟':n/60+' 小时']));
  return `<div class="rule-grid">
    ${select('data-clock-type','执行计划',clocks,c.type)}
    ${c.type==='at'?select('data-time="value"','每天几点后',hours(0,23),c.value):''}
    ${c.type==='interval'?select('data-time="value"','每隔多久',times,c.value):''}
    ${c.type==='at'?'':`<label class="rule-tick"><input type="checkbox" data-time-period${checked(c.from!==null)}>只在固定时段检查</label>`}
    ${c.from===null?'':select('data-time="from"','开始',hours(0,23),c.from)+select('data-time="to"','结束',hours(1,24),c.to)}
    <label>运行方式<select data-mode>${options({trial:'试运行',off:'停用'},'trial')}<option disabled>自动执行 · 待接入</option></select></label>
    </div><small data-clock-help>${clockHelp(c.type,action)}按广告户当地时间保存。本机仅支持手动预览和试运行，不会自动改广告。</small>`;
}
export function installRuleForm(root,existing){
  const starters=quickDrafts();
  let draft=existing?structuredClone(existing):ruleDraft('',[ruleCondition('cost','gte',null)],actionDraft('pause'));
  let current='';
  function paint(focus){
    const video=isVideo(draft.action.type);
    root.innerHTML=`<div class="rule-grid">
      ${'<label>从模板开始<select data-starter><option value="">自定义</option>'+
        options(Object.fromEntries(starters.map((r,i)=>[i,r.name])),current)+'</select></label>'}
      <label>规则名称<input data-rule-name maxlength="40" placeholder="填写规则名称" value="${e(draft.name)}"></label>
      ${select('data-goal','管理对象',{plan:'计划',video:'计划里的视频'},video?'video':'plan')}
      </div>${conditions(draft.conditions,draft.action.type)}
      <p>近 N 天包含今天，金额按广告户币种填写。</p>
      ${actionBody(draft.action)}${timeBody(draft.clock,draft.action.type)}`;
    root.querySelector('[data-mode]').value=draft.mode;
    if(focus)root.querySelector(focus)?.focus({preventScroll:true});
  }
  root.addEventListener('input',({target:t})=>{
    const {number:key}=t.dataset;
    if(t.hasAttribute('data-rule-name'))draft.name=t.value;
    if(key==='limit')draft.conditions[t.closest('[data-condition]').dataset.condition].value=t.valueAsNumber;
    else if(key)draft.action[key]=t.valueAsNumber;
  });
  root.addEventListener('click',({target:t})=>{
    if(t.hasAttribute('data-add-condition')&&draft.conditions.length<5){
      draft.conditions.push(ruleCondition('cost','gte',null));
      paint('[data-condition="'+(draft.conditions.length-1)+'"] select');
    }else if(t.hasAttribute('data-remove-condition')){
      draft.conditions.splice(Number(t.closest('[data-condition]').dataset.condition),1);
      paint('[data-add-condition]');
    }
  });
  root.addEventListener('change',({target:t})=>{
    const {testField,time}=t.dataset;
    const typed=t.value;
    if(t.hasAttribute('data-starter')){
      current=typed;
      draft=current===''?ruleDraft('',[ruleCondition('cost','gte',null)],actionDraft('pause')):structuredClone(starters[typed]);
      paint('[data-starter]');
    }else if(t.hasAttribute('data-goal')){
      const video=typed==='video';
      draft.action=actionDraft(video?'remove':'pause');
      if(video){
        draft.conditions=draft.conditions.filter(c=>Object.hasOwn(videoFilters,c.metric));
        if(!draft.conditions.length)draft.conditions.push(ruleCondition('cost','gte',null));
        if(!['daily','at'].includes(draft.clock.type)&&!(draft.clock.type==='interval'&&draft.clock.value>=60))draft.clock=ruleClock();
      }
      paint('[data-goal]');
    }else if(t.hasAttribute('data-action-type')){
      draft.action=actionDraft(typed);paint('[data-action-type]');
    }else if(t.hasAttribute('data-unit')){
      draft.action.unit=typed;paint('[data-unit]');
    }else if(t.hasAttribute('data-clock-type')){
      draft.clock=ruleClock(typed,typed==='interval'?60:typed==='at'?0:null);
      paint('[data-clock-type]');
    }else if(t.hasAttribute('data-time-period')){
      Object.assign(draft.clock,t.checked?{from:0,to:24}:{from:null,to:null});
      paint('[data-time-period]');
    }else if(time)draft.clock[time]=Number(typed);
    else if(t.hasAttribute('data-mode'))draft.mode=typed;
    else if(testField){
      const i=t.closest('[data-condition]').dataset.condition,c=draft.conditions[i];
      c[testField]=typed;
      if(testField==='metric'){
        if(!Object.hasOwn(metricWindow(typed),c.window))c.window='today';
        paint('[data-condition="'+i+'"] select');
      }
    }
  });
  paint();
  return ()=>({rules:[structuredClone(draft)],error:ruleError(draft)});
}
