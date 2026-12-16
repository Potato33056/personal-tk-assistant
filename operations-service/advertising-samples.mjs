// StarTrack local advertising exercise. No external account, API or ad tokens.
// Monetary samples stay in the account's native currency, as integer cents.
const dayMs=86400000;
const validDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const shift=(date,offset)=>new Date(Date.parse(date)+offset*dayMs).toISOString().slice(0,10);
const invalid=message=>Object.assign(new Error(message),{status:400});
function today(now,timeZone) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const read=type=>parts.find(item=>item.type===type).value;
  return [read('year'),read('month'),read('day')].join('-');
}

export const advertisers=[
  {id:'8101',name:'模拟北美 · 西岸',currency:'USD',zone:'America/Los_Angeles'},
  {id:'8102',name:'模拟北美 · 东岸',currency:'USD',zone:'America/New_York'},
  {id:'8103',name:'模拟泰国 · 曼谷',currency:'THB',zone:'Asia/Bangkok'},
  {id:'8104',name:'模拟北美 · 备用',currency:'USD',zone:'America/New_York'}
];
export const adShops=[
  {id:'s1',name:'模拟家居 · US',owner:'8101'},
  {id:'s2',name:'模拟运动 · US',owner:'8101'},
  {id:'s3',name:'模拟花园 · US',owner:'8102'},
  {id:'s4',name:'模拟小物 · TH',owner:'8103'},
  {id:'s5',name:'模拟灯饰 · TH',owner:'8103'}
];

// Stable identifiers deliberately include the same plan number in two accounts.
export function initialCampaigns(now) {
  const templates=[
    ['8101','s1','11001','春日收纳',120,2.8],
    ['8101','s2','11002','City 徒步',60,3.1],
    ['8101','s1','11003','旅行茶具',95,null,'off'],
    ['8101','s2','11004','运动水壶',200,2.2,'balance'],
    ['8101','s1','11005','日用精选',70,3.6,'off','old'],
    ['8101','s1','11006','餐桌好物',90,2.5,'on','limited'],
    ['8101','s2','11007','户外防晒帽',null,null,'on','unknown'],
    ['8101','s1','11008','春日收纳 · 二期',115,4.2,'off','limited'],
    ['8101','s1','11009','吊篮',100,3.5,'on','missing'],
    ['8102','s3','11001','院子里的花',145,1.6],
    ['8102','s3','12002','花架',75,2.3,'off'],
    ['8102','s3','12003','工具套装',45,2.9],
    ['8102','s2','12004','旧户 · 跑步腰包',150,2.7,'on','moved'],
    ['8103','s4','13001','冰箱贴',650,2.1],
    ['8103','s4','13002','通勤小袋',980,3.4,'off'],
    ['8103','s5','13003','花灯',550,3.3],
    ['8103','s5','13004','床头阅读灯',1400,2.4,'on','limited'],
    ['8103','s5','13005','旧款夜灯',230,2.6,'off','old']
  ];
  return templates.map(([account,shop,id,name,budget,target,state='on',sample='normal'],index)=>({
    account,shop,id,name,budget,target,revision:1,enabled:state!=='off',balanceLow:state==='balance',
    roiBidding:target!==null,
    editable:!['old','limited','moved','unknown'].includes(sample),detail:sample!=='unknown',
    syncedAt:sample==='unknown'?null:now-(index+1)*60000,sample,seed:index+2
  }));
}
export function adWindow(input,now,zone) {
  const end=today(now,zone);
  if(input.period==='custom') {
    if(!validDay(input.start)||!validDay(input.end)||input.end<input.start)
      throw invalid('请检查起止日期。');
    const length=(Date.parse(input.end)-Date.parse(input.start))/dayMs+1;
    if(length>365)throw invalid('最多选择 365 天。');
    if(input.end>end)throw invalid('结束日期超过广告户当地的今天。');
    return {start:input.start,end:input.end,length};
  }
  if(!['7','14'].includes(input.period))throw invalid('请选择时间范围。');
  return {start:shift(end,1-Number(input.period)),end,length:Number(input.period)};
}

function sampleDay(plan,date,localToday) {
  const age=(Date.parse(localToday)-Date.parse(date))/dayMs;
  // Unavailable report, a confirmed day without spend and an unread field
  // must remain distinguishable even though this sample is generated locally.
  if(['missing','created'].includes(plan.sample)||age>=730)return null;
  if(['old','moved'].includes(plan.sample)||age===3||age%19===11)return {};
  const ordinal=Date.parse(date)/dayMs;
  const factor=plan.account==='8103'?9:1;
  const cost=(((ordinal*73+plan.seed*167)%3700)+140)*factor;
  const orders=(ordinal*7+plan.seed*5)%13;
  return {cost,orders,revenue:orders*(1260+plan.seed*19)*factor};
}

const empty=()=>({cost:0,orders:0,revenue:0});
function add(total,point,mixed=false) {
  total.orders+=point.orders??0;
  if(mixed)return;
  total.cost+=point.cost??0;
  total.revenue+=point.revenue??0;
}
const ratio=(num,den)=>den>0?num/den:null;
function present(sum,mixed=false) {
  if(!sum)return {cost:null,orders:null,revenue:null,costPerOrder:null,roi:null};
  return {cost:mixed?null:sum.cost/100,orders:sum.orders,revenue:mixed?null:sum.revenue/100,
    costPerOrder:mixed?null:ratio(sum.cost/100,sum.orders),roi:mixed?null:ratio(sum.revenue,sum.cost)};
}

function rollup(plans,spans,previous=false) {
  const dates=new Map(),totals=new Map(),overall=empty();
  const currencies=new Set(plans.map(p=>spans.get(p.account).currency));
  const mixed=currencies.size>1;
  let partial=false,received=false;
  for(const plan of plans){
    const {end,length,today:localToday}=spans.get(plan.account);
    let complete=true;
    const total=empty();
    for(let offset=0;offset<length;offset++){
      const date=shift(end,-offset-(previous?length:0));
      const value=sampleDay(plan,date,localToday);
      if(!value){complete=false;partial=true;continue;}
      received=true;
      if(!dates.has(date))dates.set(date,empty());
      add(dates.get(date),value,mixed);
      add(total,value);
      add(overall,value,mixed);
    }
    totals.set(plan,complete?total:null);
  }
  const days=[...dates].sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date,...present(value,mixed)}));
  return {mixed,currency:mixed?null:currencies.values().next().value??null,partial,
    summary:present(received?overall:null,mixed),totals,days};
}

function otherAds(spans) {
  const rows=[];
  for(const [id,span] of spans) {
    if(id==='8104'||id==='8201'||span.end<shift(span.today,-729))continue;
    const days=span.length;
    const n=Number(id)%10;
    rows.push({id:'OTHER-'+id,name:['','陈列推广','节日直播','新品视频'][n],account:id,currency:span.currency,
      impressions:days*(100+n*67),clicks:days*(7+n),conversion:days*(n-1),spend:days*(n===3?75:6)});
  }
  return rows;
}

export function advertisingReport(plans,input,now,connected=advertisers) {
  if(!input||typeof input!=='object'||Array.isArray(input)||
     Object.keys(input).some(k=>!['account','period','start','end'].includes(k)))throw invalid('广告筛选条件不正确。');
  if(!connected.length&&input.account==='')return {sample:true,disconnected:true,accounts:[]};
  const selected=connected.filter(a=>input.account===''||input.account===a.id);
  if(!selected.length)throw invalid('未找到这个模拟广告户。');
  const spans=new Map(selected.map(a=>[a.id,{...adWindow(input,now,a.zone),currency:a.currency,today:today(now,a.zone)}]));
  const visible=plans.filter(plan=>spans.has(plan.account));
  const {totals,...summary}=rollup(visible,spans);
  const before=rollup(visible,spans,true);
  return {sample:true,accounts:connected.map(a=>({...a,today:today(now,a.zone)})),
    shops:adShops.filter(s=>spans.has(s.owner)||visible.some(p=>p.shop===s.id)||input.account==='8104'&&s.id==='s2'),
    periods:Object.fromEntries(spans),...summary,previous:before.summary,
    plans:visible.map(plan=>{
      const {sample,seed,...fields}=plan;
      const metrics=present(totals.get(plan));
      const owner=adShops.find(s=>s.id===plan.shop)?.owner;
      const state=!plan.enabled?'off':owner!==plan.account?'moved':plan.balanceLow?'balance':'on';
      return {...fields,...metrics,state,currency:spans.get(plan.account).currency,
        hidden:state==='off'&&!plan.editable&&metrics.cost===0};
    }),other:otherAds(spans)};
}
