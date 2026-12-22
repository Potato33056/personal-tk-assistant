// Aurora v3.3.2: i77KL (schedule, reminder, capacity) and 4xxQ8 (activity reads).
const seconds=value=>Math.floor(Number(value)>1e12?Number(value)/1000:Number(value));
export const flashScheduleKeys=({sellerId,region})=>['xg','jg'].map(prefix=>`${prefix}-flash-sale-schedule:v1:${sellerId}|${region}`);
export async function storedFlashSchedule(keys,read,expectedKey){
  const data=await read(keys),found=keys.filter(key=>data[key]!==undefined),key=found[0]??keys[0];
  if(found.length>1||expectedKey&&expectedKey!==key)
    throw new Error('当前店铺的秒杀排期记录冲突，已暂停自动续，请先核对。');
  return {key,stored:data[key]};
}
export const defaultFlashSchedule={snapshot:null,remindEnabled:true,dismissedEndAt:null,dismissedAt:null,autoRenew:null};

function mergeIntervals(periods){
  const intervals=[];
  for(const [start,end] of [...periods].sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
    const last=intervals.at(-1);
    if(last&&start-last[1]<=300)last[1]=Math.max(last[1],end);
    else intervals.push([start,end]);
  }
  return intervals.slice(0,200);
}

// Aurora i77KL merges confirmed creation periods into both the cached and refreshed schedules.
export function mergeCreatedFlashPeriods(snapshot,periods,now){
  const created=periods.filter(([start,end])=>Number.isFinite(start)&&Number.isFinite(end)&&start<end&&end>now);
  if(!created.length)return snapshot;
  const previous=snapshot??{syncedAt:now,intervals:[],ongoingCount:0,upcomingCount:0,truncated:false,recentEndedAt:null};
  return {...previous,intervals:mergeIntervals([...previous.intervals.filter(([,end])=>end>now),...created])};
}

export async function readFlashSchedule(readPage,previous,now=Math.floor(Date.now()/1000)){
  const seen=new Set(),periods=[];
  let ongoingCount=0,upcomingCount=0,truncated=false;
  for(const status of [2,3]){
    for(let index=0;index<20;index++){
      const {promotions,total}=await readPage(index,status);
      for(const row of promotions){
        if(row.status!==undefined&&Number(row.status)!==status)continue;
        if(row.promotionDetailType!=null&&Number(row.promotionDetailType)!==9)continue;
        if(row.id&&seen.has(row.id))continue;
        if(row.id)seen.add(row.id);
        const start=seconds(row.start),end=seconds(row.end);
        if(!(start>0&&end>start&&end>now))continue;
        if(start<=now)ongoingCount++;else upcomingCount++;
        periods.push([start,end]);
      }
      if(!promotions.length||total!==null&&(index+1)*50>=total)break;
      if(index===19)truncated=true;
    }
  }
  const recentEndedAt=Math.max(previous?.recentEndedAt??0,...(previous?.intervals??[]).map(period=>period[1]).filter(end=>end<=now));
  return {syncedAt:now,intervals:mergeIntervals(periods),ongoingCount,upcomingCount,truncated,
    recentEndedAt:recentEndedAt&&now-recentEndedAt<=21600?recentEndedAt:null};
}

export function flashScheduleReminder(state,now){
  if(!state.remindEnabled||!state.snapshot)return null;
  const {intervals,recentEndedAt}=state.snapshot;
  const {autoRenew}=state;
  const coverage=intervals.find(([,end])=>end>now);
  const active=coverage&&coverage[0]-now<=300;
  const failed=autoRenew?.enabled&&autoRenew.lastResult==='failed'&&autoRenew.lastAttemptAt&&now-autoRenew.lastAttemptAt<=21600;
  const ended=Math.max(recentEndedAt??0,...intervals.map(period=>period[1]).filter(end=>end<=now));
  const end=active?coverage[1]:ended,remaining=end-now;
  if(!end||remaining>3600||remaining< -21600)return null;
  if(active&&remaining>600&&autoRenew?.enabled&&!failed)return null;
  if(state.dismissedEndAt===end&&(remaining>600||state.dismissedAt>=end-600))return null;
  const nextStart=active?intervals.find(([start])=>start>end)?.[0]:coverage?.[0];
  return {kind:active?'ending':'ended',end,remaining:Math.max(0,remaining),nextStart:nextStart??null,
    ...(failed?{autoRenewFailure:autoRenew.lastMessage||'自动续没有成功'}:{})};
}

export function validateFlashAutoRenew({hours,renewHours,beforeHours,scope,ids,prefix}){
  if(!(hours>0&&hours<=72))return '每场时长要大于 0、不超过 72 小时';
  if(!(renewHours>=12&&renewHours<=168))return '每次续的时长要在半天到 7 天之间';
  if(renewHours<hours)return '每次续的时长不能短于一场秒杀的时长';
  if(Math.ceil(renewHours/hours-1e-9)>168)return '每次最多续 168 场，请加长每场时长或少续几天';
  if(!(beforeHours>=1))return '至少提前 1 小时';
  if(scope==='fixed'&&!ids.length)return '没有要固定的商品，请先在商品列表里勾选，或改成全店';
  if(scope==='fixed'&&ids.length>2000)return '自动续固定商品最多 2000 个，商品多请改成全店';
  return prefix?'':'请填写活动标题前缀';
}

export function flashContinueStart(snapshot,now,lookAhead){
  const first=snapshot?.intervals.find(([,end])=>end>now);
  const coverageEnd=first&&first[0]-now<=Math.max(300,Math.min(lookAhead,2592000))?first[1]:null;
  return {coverageEnd,start:Math.max(now+600,coverageEnd===null?0:coverageEnd+60)};
}

// Aurora i77KL refreshes around coverage boundaries as well as on the regular interval.
export function shouldRefreshFlashSchedule(snapshot,now){
  if(!snapshot)return true;
  const age=now-snapshot.syncedAt;
  if(age<0||age>=21600)return true;
  if(age<600)return false;
  const {coverageEnd}=flashContinueStart(snapshot,now,300);
  if(coverageEnd!==null)return coverageEnd-now<=4200;
  return snapshot.intervals.some(period=>period.some(boundary=>boundary>snapshot.syncedAt&&boundary<=now));
}

export function flashRenewWindow(plan,snapshot,now,{force=false}={}){
  if(!plan?.enabled||!snapshot)return null;
  const hours=plan.config.hours,capHours=48*hours;
  const renew=Math.min(plan.renewHours,capHours);
  const before=Math.min(plan.beforeHours,capHours-Math.min(renew,capHours/2));
  const {start,coverageEnd}=flashContinueStart(snapshot,now,before*3600);
  if(!force&&(coverageEnd!==null&&coverageEnd-now>before*3600||
    plan.lastResult==='failed'&&now-plan.lastAttemptAt<1800))return null;
  const room=Math.max(0,48-Math.ceil(Math.max(0,start-now-600)/(hours*3600)-1e-9));
  return {start,count:Math.min(room,168,48,Math.max(1,Math.ceil(renew/hours-1e-9)))};
}
