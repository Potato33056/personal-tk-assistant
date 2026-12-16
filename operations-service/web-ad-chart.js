import {operationsEscape as e} from '../src/operations-ui.js';
import {adMetrics,metricText} from './web-ad-model.js';

const number=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const axes=key=>key==='orders'||key==='roi'?1:0;
const plotColor=key=>'ad-line-'+key;
const point=(n,index)=>n===1?50:index*100/(n-1);

function gridScale(series,days) {
  const peak=Math.max(0,...days.map(d=>Math.max(0,...series.map(([key])=>d[key]??0))));
  const unit=10**Math.floor(Math.log10(peak||1));
  return (Math.ceil(peak/unit)||1)*unit;
}
function lineOf(days,key,max,markers) {
  let joined=false,commands='';
  days.forEach((d,i)=>{
    if(d[key]==null){joined=false;return;}
    const x=point(days.length,i)*10,y=188-178*d[key]/max;
    commands+=(joined?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
    if(days.length<=31||(!joined&&days[i+1]?.[key]==null))
      markers.push(`<circle class="${plotColor(key)}" cx="${x/10}%" cy="${y}" r="3.25"/>`);
    joined=true;
  });
  return `<g class="${plotColor(key)}"><path d="${commands}" vector-effect="non-scaling-stroke" /></g>`;
}

export function dailyGraph(data,enabled) {
  const {days,mixed,currency}=data;
  const selected=adMetrics.filter(([k])=>enabled.includes(k));
  const drawable=selected.filter(([k])=>(!mixed||k==='orders')&&days.some(d=>Number.isFinite(d[k])));
  const axisGroups=[0,1].map(axis=>drawable.filter(([k])=>axis===axes(k)));
  const tips=mixed&&selected.some(([k])=>k!=='orders')?'<p>请选同一币种的广告户查看金额和 ROI 走势。</p>':'';
  if(!days.length)return '<p>该时段暂无 GMV Max 数据。</p>';
  if(!drawable.length)return tips||'<p>选择上方指标查看每天的走势。</p>';
  const maximum=axisGroups.map(items=>gridScale(items,days));
  const markers=[];
  const paths=drawable.map(([key])=>lineOf(days,key,maximum[axes(key)],markers));
  const labels=axisGroups.map((items,i)=>`<div class="ad-axis">${items.length?[4,3,2,1,0].map(v=>`<span>${number.format(maximum[i]*v/4)}</span>`).join(''):''}</div>`);
  const legend=drawable.map(([key,name])=>`<span class="${plotColor(key)}">${name}${axes(key)?' · 右轴':' · 左轴 '+e(currency||'')}</span>`).join('');
  const steps=Math.min(7,days.length);
  const ticks=Array.from({length:steps},(_,i)=>{
    const pos=Math.round(i*(days.length-1)/Math.max(1,steps-1));
    const anchor=steps===1?'middle':!i?'start':i===steps-1?'end':'middle';
    return `<text x="${point(days.length,pos)}%" y="14" text-anchor="${anchor}">${e(days[pos].date.slice(5))}</text>`;
  });
  return `<div class="ad-wrap ad-legend">${legend}</div>
    <div class="ad-chart">
      ${labels[0]}
      <div class="ad-plot" role="slider" aria-label="每天的走势" aria-valuemin="1" aria-valuemax="${days.length}" aria-valuenow="${days.length}" tabindex="0">
        <svg aria-hidden="true" viewBox="0 0 1000 198" preserveAspectRatio="none">
        ${[10,54.5,99,143.5,188].map(y=>`<path class="ad-gridline" d="M0 ${y} L1000 ${y}" vector-effect="non-scaling-stroke"/>`).join('')}
        ${paths.join('')}
        <line class="ad-cursor" y1="5" y2="192" x1="1000" x2="1000" vector-effect="non-scaling-stroke"/>
        </svg>
        <svg class="ad-dots" aria-hidden="true">${markers.join('')}</svg>
        <svg class="ad-ticks" aria-hidden="true">${ticks.join('')}</svg>
      </div>
      ${labels[1]}
    </div>
    <div class="ad-wrap ad-reading" data-ad-reading></div>${tips}`;
}
export function graphCursor(root,data,enabled) {
  const plot=root.querySelector('.ad-plot');
  if(!plot)return;
  const {days,currency}=data;
  const selected=adMetrics.filter(([k])=>enabled.includes(k)&&(!data.mixed||k==='orders'));
  let active;
  function show(n) {
    const i=Math.min(days.length-1,Math.max(0,n));
    if(active===i)return;
    active=i;
    const d=days[i];
    const x=point(days.length,i)*10;
    const line=plot.querySelector('.ad-cursor');
    line.setAttribute('x1',x);
    line.setAttribute('x2',x);
    const values=selected.map(([key,label])=>[key,label+' '+metricText(key,d[key],currency)]);
    root.querySelector('[data-ad-reading]').innerHTML=`<b>${e(d.date)}</b>`+values.map(([k,v])=>`<span class="${plotColor(k)}">${e(v)}</span>`).join('');
    plot.setAttribute('aria-valuenow',i+1);
    plot.setAttribute('aria-valuetext',[d.date,...values.map(([,v])=>v)].join('，'));
  }
  const hover=event=>{
    const bounds=plot.getBoundingClientRect();
    show(Math.round((event.clientX-bounds.left)/bounds.width*(days.length-1)));
  };
  plot.addEventListener('pointermove',hover);
  plot.addEventListener('pointerdown',hover);
  plot.addEventListener('keydown',event=>{
    const next={ArrowLeft:active-1,ArrowRight:active+1,Home:0,End:days.length-1};
    if(!Object.hasOwn(next,event.key))return;
    event.preventDefault();
    show(next[event.key]);
  });
  show(days.length-1);
}
