export const adMetrics=[
  ['cost','成本'],['orders','SKU 订单数'],['costPerOrder','平均下单成本'],['revenue','总收入'],['roi','ROI']
];
export const states={all:'全部',on:'开着',balance:'余额不足',off:'已关',moved:'投不了'};
export const stateLabels={on:'投放中',balance:'余额不足',off:'已关',moved:'店铺授权已转走'};
export const identity=plan=>plan.account+'/'+plan.id;
const isAmount=v=>v===null||Number.isFinite(v)&&v>=0;
const allUnique=values=>values.length===new Set(values).size;
const isId=v=>typeof v==='string'&&/^[a-z0-9-]+$/i.test(v);
const hasFields=obj=>obj&&adMetrics.every(([key])=>isAmount(obj[key]));
const isDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
function correctList(items) {
  return Array.isArray(items)&&items.every(i=>isId(i?.id)&&typeof i.name==='string'&&i.name.trim())&&allUnique(items.map(i=>i.id));
}
export function adReport(data,requested) {
  const bad=()=>{throw new Error('广告报表不完整，请刷新重试。');};
  if(data?.sample!==true||!correctList(data.accounts)||!data.accounts.length||!correctList(data.shops)||
     !data.accounts.every(a=>/^[A-Z]{3}$/.test(a.currency)&&typeof a.zone==='string'&&isDay(a.today)))bad();
  const selected=data.accounts.filter(a=>!requested.account||requested.account===a.id);
  if(!selected.length||!data.periods||Object.keys(data.periods).length!==selected.length||
      !selected.every(a=>{
        const p=data.periods[a.id];
        return isDay(p?.start)&&isDay(p.end)&&p.start<=p.end&&p.end<=a.today&&p.currency===a.currency&&
          (Date.parse(p.end)-Date.parse(p.start))/86400000+1===p.length&&
          (requested.period==='custom'?p.start===requested.start&&p.end===requested.end:p.end===a.today&&p.length===Number(requested.period));
      }))bad();
  const known=(a,c)=>selected.some(account=>account.id===a&&account.currency===c);
  if(!Array.isArray(data.plans)||!data.plans.every(p=>isId(p?.id)&&known(p.account,p.currency)&&
      typeof p.name==='string'&&data.shops.some(s=>s.id===p.shop)&&['on','balance','off','moved'].includes(p.state)&&
      typeof p.roiBidding==='boolean'&&Number.isSafeInteger(p.revision)&&p.revision>=1&&
      typeof p.enabled==='boolean'&&typeof p.editable==='boolean'&&typeof p.hidden==='boolean'&&typeof p.detail==='boolean'&&
      (p.ruleGroups===undefined||Array.isArray(p.ruleGroups)&&p.ruleGroups.every(g=>typeof g==='string'&&g.length<=40))&&
      (p.syncedAt===null||Number.isSafeInteger(p.syncedAt))&&isAmount(p.budget)&&isAmount(p.target)&&hasFields(p))||
      !allUnique(data.plans.map(identity)))bad();
  if(!Array.isArray(data.other)||!data.other.every(p=>isId(p?.id)&&known(p.account,p.currency)&&typeof p.name==='string'&&
      ['impressions','clicks','conversion','spend'].every(k=>isAmount(p[k]))))bad();
  const multi=new Set(data.plans.map(p=>p.currency)).size>1;
  const valid=point=>hasFields(point)&&(!multi||adMetrics.every(([key])=>key==='orders'||point[key]===null));
  if(data.mixed!==multi||data.currency!==(multi?null:data.plans[0]?.currency??null)||
     typeof data.partial!=='boolean'||!valid(data.summary)||!valid(data.previous)||
     !Array.isArray(data.days)||data.days.length>366||!data.days.every((d,i)=>valid(d)&&isDay(d.date)&&
       Object.values(data.periods).some(p=>d.date>=p.start&&d.date<=p.end)&&(!i||data.days[i-1].date<d.date)))bad();
  return data;
}

export function orderAds(items,sort) {
  if(!sort?.key)return items;
  return [...items].sort((a,b)=>{
    const x=a[sort.key],y=b[sort.key];
    if(x==null||y==null)return (x==null)-(y==null);
    return (typeof x==='string'?x.localeCompare(y):x-y)*(sort.direction==='asc'?1:-1);
  });
}

export function visibleAds(data,state) {
  const needle=state.query.trim().toLowerCase();
  const scope=data.plans.filter(p=>(!state.stores.length||state.stores.includes(p.shop))&&
    (!needle||p.name.toLowerCase().includes(needle)||p.id.includes(needle)));
  const hidden=scope.filter(p=>p.hidden).length;
  const shown=scope.filter(p=>state.showOld||!p.hidden);
  const counts={all:shown.length,on:0,off:0,balance:0,moved:0};
  for(const p of shown)counts[p.state]++;
  const filtered=shown.filter(p=>state.status==='all'||p.state===state.status);
  const rows=state.plans?.key?orderAds(filtered,state.plans):filtered.sort((a,b)=>Number(b.enabled)-Number(a.enabled));
  const pages=Math.max(1,Math.ceil(rows.length/state.size)),page=Math.min(state.page,pages);
  return {rows,counts,hidden,page,pages,current:rows.slice((page-1)*state.size,page*state.size)};
}
const fixed=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const integer=new Intl.NumberFormat('zh-CN');
export function metricText(key,value,currency) {
  if(!Number.isFinite(value))return '—';
  if(['orders','impressions','clicks','conversion'].includes(key))return integer.format(value);
  if(key==='ctr')return fixed.format(value*100)+'%';
  if(key==='target'||key==='roi')return fixed.format(value);
  return fixed.format(value)+(currency?' '+currency:'');
}
export function comparison(value,previous,length) {
  if(!Number.isFinite(value)||!(previous>0))return '';
  const pct=(value-previous)/previous*100;
  if(Math.abs(pct)<0.05)return '比前 '+length+' 天持平';
  return '比前 '+length+' 天 '+(pct>0?'↑':'↓')+Math.abs(pct).toFixed(1)+'%';
}
