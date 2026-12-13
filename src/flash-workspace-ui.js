import {createFlashSaleTimeline,discountSchedule} from './flash-sale-model.js';

// Display only. Do not turn estimates into executable batches or change creation eligibility.
export function flashPlanEstimate(f,count){
  const size=Number(f.config.groupSize);
  if(!count||!f.context||!Number.isInteger(size)||size<=0)return null;
  const groups=Math.ceil(count/size);
  if(f.kind==='discounts')return {groups,activities:groups};
  try{
    // Mirror the length used by the task's Array.from, including existing fractional inputs.
    const rounds=Math.floor(createFlashSaleTimeline(f.config,f.context.timeZone).count);
    return {rounds,groups,activities:rounds*groups};
  }catch{
    // Custom dates may still be incomplete. The existing submit path owns validation.
    return null;
  }
}

export function flashEquivalent(value){
  if(!Number.isFinite(Number(value))||Number(value)<1||Number(value)>89)return '';
  return Number(((100-Number(value))/10).toFixed(8))+' 折';
}

export function discountDuration({start,end}){
  let seconds=end-start;
  return [[86400,'天'],[3600,'小时'],[60,'分'],[1,'秒']].map(([size,label])=>{
    const count=Math.floor(seconds/size);
    seconds%=size;
    return count?count+' '+label:'';
  }).filter(Boolean).join(' ');
}

function updateDiscountTime(time,f){
  const text=time.querySelector('span');
  const duration=time.closest('.flash-config-group').querySelector('[data-discount-duration]');
  duration.textContent='';
  time.classList.remove('warning');
  if(!f.context||!f.config.start||!f.config.end){
    text.textContent='请选择开始和结束时间，时长需超过 10 分钟且少于 90 天。';
    return;
  }
  try{
    const [period]=discountSchedule(f.config,f.context.timeZone);
    const requested=f.config.start.replace('T',' ');
    const adjusted=period.label!==requested&&period.label!==requested+':00';
    duration.textContent='共 '+discountDuration(period);
    text.textContent=adjusted?'开始时间已过，确认时将调整到约 1 分钟后':'活动时长需超过 10 分钟且少于 90 天。';
  }catch(error){
    time.classList.add('warning');
    text.textContent=error.message;
  }
}

function limitText(config,discount){
  const total=Number(config.limitTotal),buyer=Number(config.limitUser);
  if(discount)return [total?'每 SKU '+total+' 件':'',buyer?'每人每商品 '+buyer+' 件':''].filter(Boolean).join(' · ')||'不限购';
  return [total?'总量 '+total+' 件':'',buyer?'每人 '+buyer+' 件':''].filter(Boolean).join(' · ')||'不限购';
}

export function updateFlashHints(form,f,after){
  const {config}=f;
  const target=form.querySelector('[data-flash-overview]');
  const count=Number(target.querySelector('[data-flash-count]').dataset.flashCount);
  const estimate=flashPlanEstimate(f,count);
  const time=form.querySelector('[data-flash-time-hint]');
  const discount=f.kind==='discounts';
  if(discount)updateDiscountTime(time,f);
  else {
    time.hidden=config.timeType!=='hours';
    const rounds=estimate?.rounds??flashPlanEstimate(f,1)?.rounds;
    time.querySelector('span').textContent=(after?'接在现有排期后':'约 10 分钟后开始')+(rounds?'，含首场共 '+rounds+' 场':'');
  }
  for(const field of form.querySelectorAll('[data-equivalent]')){
    const discount=flashEquivalent(config[field.dataset.equivalent]);
    field.textContent=discount?'相当于 '+discount:'';
  }
  form.querySelector('[data-limit-hint]').textContent=limitText(config,discount);
  form.querySelector('[data-group-hint]').textContent='每组最多 '+config.groupSize+' 件';
  const line=target.querySelector('.flash-estimate');
  line.textContent=!estimate?'':discount?`${estimate.groups} 组商品，预计创建 ${estimate.activities} 个活动`:
    `${estimate.rounds} 场 × 每场 ${estimate.groups} 组，预计创建 ${estimate.activities} 个活动`;
  line.hidden=!estimate;
}

export function renderFlashSettings({f,fields,groupSizeControls,scope,creatable,busy,excluded,filtered,creationLabel,icon,esc,folds,maxGroup}){
  const count=creatable.length,selected=f.selected.size;
  const partial=f.total!==null&&f.items.length<f.total;
  const estimateCount=!busy&&!f.pending&&(!selected||selected===count)?count:0;
  const customized=creatable.reduce((sum,p)=>sum+Object.keys(f.config.skuOverrides?.[p.id]??{}).length,0);
  const step=(number,label)=>`<span class="flash-step">${number}</span>${label}`;
  const heading=(n,label,marker)=>`<summary>${step(n,label)}<span ${marker}></span></summary>`;
  const discount=f.kind==='discounts';
  const verb=(selected?'为已选商品':filtered?'为筛选商品':partial?'为已读商品':'全店')+'创建'+(discount?'折扣':'秒杀');
  const cta=busy?'正在创建…':f.pending?'上次结果待核对':estimateCount?verb+'（'+count+' 件）':creationLabel;
  return `<form id="flash-activity" class="surface flash-config" aria-labelledby="flash-config-title">
    <div class="flash-config-head"><h2 id="flash-config-title">${icon('flash-more')}活动设置</h2><span>${icon('flash-clock')}店铺当地时间</span></div>
    <div class="flash-config-groups">
      <section class="flash-config-group" aria-labelledby="flash-time-title">
        <h3 id="flash-time-title">${step(1,'活动时间')}${discount?'<small data-discount-duration></small>':''}</h3>
        <div class="flash-controls">${fields.timeType??''}${fields.timeRange}${fields.hours??''}${fields.extensionCount??''}</div>
        <div class="flash-hint" data-flash-time-hint role="status">${icon('flash-clock')}<span></span></div>
      </section>
      <section class="flash-config-group" aria-labelledby="flash-price-title">
        <h3 id="flash-price-title">${step(2,discount?'折扣设置':'活动价格')}${discount?'<small>优惠幅度 1%–89%</small>':''}</h3>
        <div class="flash-controls">${fields.mode??''}${fields.lowestSkuDiscount}${fields.otherSkuDiscount}${fields.lowestSkuReduction??''}${fields.otherSkuReduction??''}</div>
        <div class="flash-hint" data-override-hint>${customized?customized+' 个 SKU 已单独设置，其余项目沿用统一设置':''}</div>
      </section>
      <details class="flash-config-group" data-flash-fold="limits" ${folds.limits?'open':''}>
        ${heading(3,'限购设置','data-limit-hint')}
        <div class="flash-controls flash-limit-controls">${fields.limitTotal}${fields.limitUser}</div>
        <div class="flash-hint">填 0 或留空表示不限购，可设置 0–999 件。</div>
      </details>
      <details class="flash-config-group" data-flash-fold="advanced" ${folds.advanced?'open':''}>
        ${heading(4,'高级设置','data-group-hint')}
        <div class="flash-config-group-save">${groupSizeControls}</div>
        <div class="flash-hint">每组 10–${maxGroup} 件，保存后生效，超出自动拆分。</div>
      </details>
    </div>
    <div class="flash-config-footer">
      <div data-flash-overview role="status">
        <div id="tk-promotion-target">${scope}${excluded&&!selected&&!f.showExcluded&&estimateCount?`<span class="flash-omitted">已排除 ${excluded} 件</span>`:''}</div>
        <div class="flash-estimate" data-flash-count="${estimateCount}"></div>
      </div>
      <button class="primary" type="submit" form="flash-activity" aria-label="${esc(creationLabel)}" aria-describedby="tk-promotion-target" ${count?'':'disabled'}>${icon(discount?'create':'flash-bolt')}${esc(cta)}</button>
    </div>
  </form>`;
}
