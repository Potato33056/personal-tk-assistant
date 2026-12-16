import {operationsEscape as e} from '../src/operations-ui.js';
import {checked,options} from './web-rule-scope.js';
import {describeAction,describeClock,describeCondition} from './web-rule-model.js';
import {buildStarters,changeBreakEven,generateRules,generatorFields,generatorInputs,starterDrafts,starterTemplates} from './web-rule-templates.js';

const labels={budget:'恢复日预算',cost:'花费达到',roi:'ROI',percent:'下调比例（%）',min:'最低日预算',usage:'消耗率（%）',
  step:'上调金额',max:'最高日预算',keep:'保留条数',orders:'订单达到'};
const frequencies={daily:'每天一次',hourly:'每 1 小时',midnight:'每天 0 点'};
const field=(label,key,value)=>`<label>${label}<input type="number" data-param="${key}" step="any" value="${value}" inputmode="decimal"></label>`;
export function description(r){
  return `<span>${e(r.conditions.map(describeCondition).join(' ＋ ')||'无条件')} → ${e(describeAction(r.action))}</span>
    <small>${e(describeClock(r.clock))}</small>`;
}
export function installStarters(root,update){
  const drafts=starterDrafts();
  const row=(t,i)=>`${i===5?'<h3>管理视频</h3>':''}
    <section class="rule-starter" data-template="${i}">
      <div class="web-between">
        <label class="rule-tick"><input type="checkbox" data-enabled${checked(t.enabled)}><b>${e(t.name)}</b></label>
        <select aria-label="${e(t.name)}的频率" data-frequency>${options(Object.fromEntries(t.clocks.map(k=>[k,frequencies[k]])),t.clocks[0])}</select>
      </div>
      <div class="rule-grid">${Object.entries(t.values).map(([k,v])=>field(
        i===1&&k==='budget'?'降为日预算':k==='roi'?'ROI · 随保本值调整':labels[k],k,v)).join('')}</div>
      <small data-template-description></small>
    </section>`;
  root.innerHTML=`<div class="rule-guide"><label>我的保本 ROI<input type="number" value="2" step="any" min="0" data-break-even></label>
    <div><b>保本 ROI = 售价 ÷（售价 − 商品成本 − 运费 − 平台佣金）</b>
    <p>按自己店铺的成本填写。修改后，标记的 ROI 会跟着更新，之后可单独调整。</p></div></div>
    <h3>管理预算与开关</h3>${starterTemplates.map(row).join('')}`;
  const base=root.querySelector('[data-break-even]');
  const sections=[...root.querySelectorAll('[data-template]')];
  const calculate=()=>base.valueAsNumber>0?buildStarters(drafts):{error:'我的保本 ROI 须大于 0。'};
  function redraw(){
    sections.forEach((section,i)=>{
      const d=drafts[i],t=starterTemplates[i];
      const ready=d.enabled&&Object.values(d.values).every(Number.isFinite);
      section.querySelector('[data-template-description]').textContent=ready?
        t.compose(d.values)[0].map(describeCondition).join(' ＋ ')||'无条件，按广告户时区恢复':d.enabled?'请检查模板数值。':'未勾选';
    });
    update(drafts.filter(d=>d.enabled).length);
  }
  root.addEventListener('input',({target})=>{
    if(target===base){
      if(!changeBreakEven(drafts,base.valueAsNumber)){
        for(const [i,draft] of drafts.entries())if('roi' in draft.values)
          sections[i].querySelector('[data-param="roi"]').value=draft.values.roi;
      }
    }else{
      const draft=drafts[Number(target.closest('[data-template]').dataset.template)];
      if(target.hasAttribute('data-enabled'))draft.enabled=target.checked;
      if(target.hasAttribute('data-frequency'))draft.when=target.value;
      if(target.dataset.param)draft.values[target.dataset.param]=target.valueAsNumber;
    }
    redraw();
  });
  redraw();
  return calculate;
}
export function installGenerator(root,update){
  const values=structuredClone(generatorInputs);
  let key='roi';
  root.innerHTML=`<label>按什么控预算<select data-generator>${options({roi:'保本 ROI',cpa:'单笔成本'},key)}</select></label>
    <div class="rule-grid" data-fields></div>
    <div data-generation aria-live="polite"></div>`;
  const read=()=>generateRules(key,values[key]);
  function preview(){
    const {rules,error}=read();
    root.querySelector('[data-generation]').innerHTML=error?`<p class="ad-error">${e(error)}</p>`:
      `<h3>将生成 4 条试运行规则</h3><ol>${rules.map(r=>`<li>${description(r)}</li>`).join('')}</ol>`;
    update(rules?.length||0);
  }
  function paint(){
    root.querySelector('[data-fields]').innerHTML=Object.entries(values[key]).map(([k,v])=>field(generatorFields[k],k,Number.isFinite(v)?v:'')).join('');
    preview();
  }
  root.addEventListener('input',({target})=>{
    if(target.hasAttribute('data-generator')){key=target.value;paint();}
    else if(target.dataset.param){values[key][target.dataset.param]=target.valueAsNumber;preview();}
  });
  paint();
  return read;
}
