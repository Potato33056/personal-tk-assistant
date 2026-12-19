import {operationsEscape as e} from '../src/operations-ui.js';
import {identity} from './web-ad-model.js';
import {freshScope,freshGroup,groupPlans,canScope} from './web-rule-model.js';

export const options=(pairs,key)=>Object.entries(pairs).map(([value,label])=>
  `<option value="${e(value)}"${String(key)===value?' selected':''}>${e(label)}</option>`).join('');
export const checked=value=>value?' checked':'';
const badge=v=>`<small>${e(v)}</small>`;
const matches=(value,q)=>value.toLowerCase().includes(q);
export const groupAmount=(group,data)=>groupPlans(group,data.groups,data).length;

function scopeRows(group,data,q){
  return data.shops.filter(s=>s.owner&&s.currency===group.currency).map(shop=>{
    const all=group.scope.stores.includes(shop.id);
    const include=matches(shop.name+' '+shop.owner,q);
    const plans=data.plans.filter(p=>p.shop===shop.id);
    const moved=plans.filter(p=>!canScope(p,data.shops)).length;
    const rows=plans.filter(p=>p.account===shop.owner&&(include||matches(p.name+' '+p.id,q)));
    if(!rows.length&&!include)return '';
    return `<section class="rule-shop">
      <div class="web-between"><label class="rule-tick"><input type="checkbox" data-whole="${e(shop.id)}"${checked(all)}>
        <b>${e(shop.name)}</b>整家店</label>${badge(shop.owner+' · '+shop.zone)}</div>
      ${moved?badge(moved+' 个旧广告户计划已排除'):''}
      <div class="rule-plan-list">${rows.map(p=>{
        const included=all&&!p.promo;
        return `<label class="rule-tick"><input type="checkbox" data-one="${e(identity(p))}"${checked(included||group.scope.plans.includes(identity(p)))}${included?' disabled':''}>
          <span>${e(p.name)}${p.promo?'<b class="rule-alert"> · 大促计划</b>':''}
            ${badge(p.id+' · '+(p.enabled?'开启':'已关')+' · 日预算 '+(p.budget??'—'))}</span></label>`;
      }).join('')||'<p>暂无已授权计划</p>'}</div></section>`;
  }).join('')||'<p>没有符合条件的店铺或计划。</p>';
}
export function installScope(root,data,initial,kind,preselected=[]){
  const append=kind!=='scope';
  const canChoose=append&&kind!=='edit';
  const currencies=[...new Set(data.shops.filter(s=>s.owner).map(s=>s.currency))];
  const chosen=()=>data.plans.filter(p=>preselected.includes(identity(p)));
  const isBatch=preselected.length>0;
  const batchCurrency=chosen()[0]?.currency;
  const candidates=data.groups.filter(g=>!isBatch||!g.rest&&g.currency===batchCurrency);
  const newDraft=()=>({...freshGroup(batchCurrency||currencies[0]),name:kind==='starter'?'日常投放':''});
  const draft=initial?structuredClone(initial):newDraft();
  let group=draft;
  const at=sel=>root.querySelector(sel);
  const selectOptions=Object.fromEntries(candidates.map(g=>[g.id,g.name+' · '+g.currency]));
  root.innerHTML=`${canChoose?`<label>放在哪个规则组<select data-destination>
      <option value="">新建一个组</option>${options(selectOptions,group.id)}</select></label>`:''}
    <div data-scope-detail></div><p data-scope-total role="status"></p>`;
  const details=at('[data-scope-detail]');
  function withSelected(){
    const result=structuredClone(group);
    for(const p of chosen()){
      const id=identity(p);
      if(result.scope.plans.includes(id)||result.scope.stores.includes(p.shop)&&!p.promo)continue;
      result.scope.plans.push(id);
    }
    return result;
  }
  function summary(){
    const targets=groupPlans(withSelected(),data.groups,data);
    const promo=targets.some(p=>p.promo);
    const text=targets.length?'当前范围共 '+targets.length+' 个计划 · '+group.currency:'还没分配计划，可保存后再选。';
    at('[data-scope-total]').innerHTML=e(text)+(promo?
      '<span class="rule-alert"> 包含单独选择的大促计划，恢复预算也会作用于它。</span>':'');
  }
  function rows(){
    const list=at('[data-scope-list]');
    if(!list)return;
    const top=list.scrollTop;
    list.innerHTML=scopeRows(group,data,at('[data-scope-search]').value.trim().toLowerCase());
    list.scrollTop=top;
  }
  function paint(){
    const locked=append&&group.id;
    const none=data.shops.filter(s=>!s.owner);
    details.innerHTML=locked?
      `<p>${isBatch?'只添加已选计划。':'沿用「'+e(group.name)+'」的范围。'}${kind==='edit'?'':' 组内已有 '+group.rules.length+' 条规则。'}
        ${!isBatch&&kind!=='edit'&&group.rules.length?'新规则追加到末尾。组内相同规则会分别执行，请先核对是否重复。':''}</p>`:
      `<div class="rule-grid">
      <label>组名<input data-group-name maxlength="40" value="${e(group.name)}" placeholder="填写组名"></label>
      <label>广告户币种<select data-currency${isBatch?' disabled':''}>${options(Object.fromEntries(currencies.map(c=>[c,c])),group.currency)}</select></label>
      ${isBatch?'':`<label>管哪些计划<select data-scope-type>${options({pick:'勾选的店铺和计划',rest:'其余全部计划'},group.rest?'rest':'pick')}</select></label>`}
      </div>
      ${isBatch?'':group.rest?'<p>同币种下，未分配到其他组的计划会归入本组。大促计划除外。</p>':
        `<div class="web-between"><span>整店含以后新增的计划，大促计划请单独勾选。</span>
           <input type="search" data-scope-search aria-label="筛选店铺和计划" placeholder="搜店铺、计划或 ID"></div>
         <div class="rule-scope" data-scope-list></div>
         ${none.length?`<details><summary>未授权或待核对 · ${none.length} 家</summary>
         <p>${none.map(s=>e(s.name)+'（'+(s.known?'未授权':'未知')+'）').join('、')}。请先核对店铺的广告户授权。</p></details>`:''}`}`;
    if(isBatch)details.insertAdjacentHTML('beforeend',`<p>已选 ${chosen().map(p=>e(p.name)+'（'+e(identity(p))+'）').join('、')}</p>`);
    rows();summary();
  }
  root.addEventListener('input',({target:t})=>{
    if(t.hasAttribute('data-group-name'))group.name=t.value;
    if(t.hasAttribute('data-scope-search'))rows();
  });
  root.addEventListener('change',({target:t})=>{
    if(t.hasAttribute('data-destination')){
      group=t.value?structuredClone(data.groups.find(g=>g.id===t.value)):draft;
      paint();return;
    }
    if(t.hasAttribute('data-scope-type')||t.hasAttribute('data-currency')){
      group.scope=freshScope();
      group.rest=at('[data-scope-type]').value==='rest';
      group.currency=at('[data-currency]').value;
      paint();return;
    }
    const {whole,one}=t.dataset;
    if(!whole&&!one)return;
    const key=whole?'stores':'plans';
    group.scope[key]=group.scope[key].filter(id=>id!==(whole||one));
    if(t.checked)group.scope[key].push(whole||one);
    if(whole&&t.checked){
      const drop=new Set(data.plans.filter(p=>p.shop===whole&&!p.promo).map(identity));
      group.scope.plans=group.scope.plans.filter(id=>!drop.has(id));
    }
    rows();summary();
    at(whole?'[data-whole="'+whole+'"]':'[data-one="'+one+'"]')?.focus({preventScroll:true});
  });
  paint();
  return withSelected;
}
