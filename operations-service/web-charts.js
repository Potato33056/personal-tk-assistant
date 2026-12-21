import {operationsEscape as e} from '../src/operations-ui.js';
import {operationsTimestamp, canStartAppeal} from '../src/operations-model.js';
import {appealLabel, appealFilterLabel, pageUrl, punishments, regionName, shopName, violationStart} from './web-filters.js';
import {completeViolations} from './web-metrics.js';
import {when} from './web-table.js';
import {isSevere,violationCategory} from './web-violation-groups.js';

const day = 86_400_000;
const localDay = time=>Math.floor((time + 8*3600000)/day);
const area = (title, caption, body) => `<section class="ops-panel trend-card">
  <div class="ops-section-head"><h3>${title}</h3><small>${caption}</small></div>${body}</section>`;
const none = message=>`<p class="ops-empty">${message}</p>`;
const entry = record=>operationsTimestamp(record.create_time);
const round = x=>Math.round(x*100)/100;

function group(items) {
  const grouped = new Map();
  for (const label of items) grouped.set(label,(grouped.get(label)||0)+1);
  return [...grouped.entries()].sort((a,b)=>b[1]-a[1]);
}

export function riskSeries(scope) {
  const {stores,now,metrics:{violations}} = scope;
  const today = localDay(now);
  const recent = violations.filter(({record})=>entry(record)>0 && entry(record)<=now)
    .sort((a,b)=>entry(b.record)-entry(a.record));
  const complete = stores.length>0 && stores.every(shop=>completeViolations(shop,now)) &&
    recent.length===violations.length;
  const daily = Array.from({length:30},(_,index)=>{
    const date = today-29+index;
    return {label:new Date(date*day).toISOString().slice(5,10),count:0};
  });
  for (const {record} of recent) {
    const index = localDay(entry(record))-today+29;
    if (daily[index]) daily[index].count++;
  }
  // Unknown days stay empty. Count the shop country independently from
  // the countries mentioned in an individual incident.
  if (!complete) for (const item of daily) if (!item.count) item.count=null;
  const countries = group(violations.map(({shop})=>regionName(shop)==='—' ? shop.region || '地区待核对' : regionName(shop)));
  const categories = group(violations.map(({record})=>violationCategory(record)));
  const penalties = group(violations.flatMap(({record})=>punishments(record)));
  const since = n=>{
    const start=violationStart(now,n,scope.demo);
    return recent.filter(({record})=>entry(record)>=start);
  };
  return {complete,daily,penalties,categories,countries,recent:recent.slice(0,6),week:since(7),month:since(30)};
}

function lineChart(series) {
  const {daily,complete}=series;
  if (!daily.some(d=>d.count!=null)) return none('暂无可按日期统计的违规记录');
  const top = Math.max(1,...daily.map(d=>d.count));
  const steps = Math.min(top,4);
  const step = Math.ceil(top/steps);
  const x = i=>round(34+i*514/29);
  const y = n=>round(194-170*n/(steps*step));
  const lines = Array.from({length:steps+1},(_,i)=>`<path d="M34 ${y(i*step)}H548" class="plot-grid"/>
    <text x="22" y="${y(i*step)+4}" text-anchor="end">${i*step}</text>`);
  const points = daily.map((d,i)=>d.count==null?'':`${x(i)},${y(d.count)}`);
  const curve = points.map((p,i)=>p?(points[i-1]?'L':'M')+p:'').join(' ');
  const marks = daily.map(({label,count},i)=>`${i%5===0||i===29?`<text x="${x(i)}" y="217" text-anchor="middle">${label}</text>`:''}
    ${count==null?'':`<circle cx="${x(i)}" cy="${y(count)}" r="3.1"><title>${label} 新增 ${count} 条</title></circle>`}`);
  return `<svg class="trend-line" role="img" viewBox="0 0 580 228" aria-label="${daily.map(({label,count})=>label+' '+(count??'未知')).join('，')}">
    ${lines.join('')}${complete?`<path class="plot-field" d="${curve}L548,194 H34Z"/>`:''}
    <path class="plot-line" d="${curve}"/>${marks.join('')}</svg>`;
}

function donut(groups) {
  if (!groups.length) return none('尚无已读违规');
  const sum = groups.reduce((acc,pair)=>acc+pair[1],0);
  let at=0;
  const slices=groups.map(([name,n],i)=>{
    const pos=at;
    at+=100*n/sum;
    return `<circle cx="70" cy="70" r="53" fill="none" pathLength="100" stroke-width="18" class="plot-${i%5}"
      stroke-dasharray="${at-pos} 100" stroke-dashoffset="${-pos}" transform="rotate(-90 70 70)"><title>${e(name)} · ${n}</title></circle>`;
  });
  return `<div class="trend-donut"><svg viewBox="0 0 140 140" aria-hidden="true">${slices.join('')}
    <text x="70" y="71" text-anchor="middle">${sum}</text><text x="70" y="89" text-anchor="middle">违规记录</text></svg>
    <ul>${groups.map(([name,count],i)=>`<li><i class="plot-${i%5}"></i><span>${e(name)}</span><b>${count}</b>
      <small>${Math.round(count/sum*1000)/10}%</small></li>`).join('')}</ul></div>`;
}

function bars(groups,filters) {
  if(!groups.length) return none('目前没有可分组的记录');
  return `<div class="trend-bars">${groups.map(([name,count])=>{
    const row=`<span>${e(name)}</span><svg viewBox="0 0 280 10" preserveAspectRatio="none" aria-hidden="true">
      <rect class="plot-track" width="280" height="10" rx="3"/><rect width="${round(280*count/groups[0][1])}" height="10" rx="3"/></svg><b>${count}</b>`;
    return filters?`<a href="${e(pageUrl('violations',{...filters,punishment:name}))}">${row}</a>`:`<div>${row}</div>`;
  }).join('')}</div>`;
}

// The public example confirms a date and countdown only. Do not present
// the local simulation anchor as a precise time in a tooltip or detail.
export function deadlineStamp(record,demo) {
  const stamp=when(record.appeal_deadline);
  return demo?stamp.slice(0,10):stamp;
}

export function deadlineText(record,now,{wholeDays=false}={}) {
  const until = operationsTimestamp(record.appeal_deadline);
  if (!until || !Number.isFinite(new Date(until).getTime())) return '';
  if (canStartAppeal(record)!==true) {
    const label=appealFilterLabel(record);
    if(label==='申诉中')return '申诉中，等结果';
    if(['申诉成功','申诉失败（不可再申诉）','已过期'].includes(label))return '申诉已结束';
    return '';
  }
  const left = until-now;
  return left<=0 ? '已过期' : left<day && !wholeDays?'剩不到 1 天':'剩 '+Math.ceil(left/day)+' 天';
}

export function charts(scope,series,filters) {
  const {complete,categories,penalties,countries,recent}=series;
  const list = recent.map(({record:r,shop})=>{
    const {record_id:id}=r;
    const href=e(pageUrl('violations',{shop:shop.key,keyword:id}));
    const label=deadlineText(r,scope.now);
    return `<a class="recent-row" href="${href}">
      <span><b class="web-pill" data-tone="${isSevere(r)?'danger':'info'}">${e(violationCategory(r))}</b> ${e(appealLabel(r))}</span>
      <span><b>${e(shopName(shop))}</b> · ${e(regionName(shop))}<small>${when(r.create_time)}</small></span>
      <span>${e(r.reason||'—')}<small>${e(r.punishment||'—')}</small></span>
      <span>${label||'—'}<small>${deadlineStamp(r,scope.demo)}</small></span><i aria-hidden="true">→</i></a>`;
  }).join('');
  return `<div class="trend-grid">
    ${area('近 30 天每日新增违规',complete?'北京时间':'记录不全，空缺日期待核对',lineChart(series))}
    ${area('违规大类占比','累计 · 已读记录',donut(categories))}
    ${area('处罚类型分布','同条记录可含多项处罚',bars(penalties,filters))}
    ${area('违规分布','按店铺所在国家或地区',bars(countries))}
  </div><section class="ops-panel recent-panel"><div class="ops-section-head"><h3>最近违规</h3>
    <a href="${e(pageUrl('violations',filters))}">全部 →</a></div>${list||none('暂无带日期的违规记录')}</section>`;
}
