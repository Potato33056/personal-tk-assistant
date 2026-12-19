import {adWindow,advertisers,advertisingReport} from './advertising-samples.mjs';
import {identity} from './web-ad-model.js';
import {describeCondition,describeAction,isSwitch,isRoi,isVideo} from './web-rule-model.js';

// A preview evaluates the observed snapshot at one instant. It never advances
// delayed media changes, runs a timer or chooses an execution winner.
const offset=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
const compare={
  gte:(a,b)=>a>=b,gt:(a,b)=>a>b,lte:(a,b)=>a<=b,lt:(a,b)=>a<b,eq:(a,b)=>a===b,neq:(a,b)=>a!==b
};
const fmt=n=>Number.isFinite(n)?String(Number(n.toFixed(4))):'—';
function snapshot(plans,studio,now){
  const cache=new Map(),materialCache=new Map();
  function rangeFor(account,period){
    const key=account+'/'+period;
    if(!cache.has(key)){
      const {zone}=advertisers.find(a=>a.id===account);
      const today=adWindow({period:'7'},now,zone).end;
      const end=period==='yesterday'?offset(today,-1):today;
      const start=offset(end,1-(Number(period)||1));
      const rows=advertisingReport(plans,{account,period:'custom',start,end},now).plans;
      cache.set(key,{range:{start,end},rows:new Map(rows.map(p=>[identity(p),p]))});
    }
    return cache.get(key);
  }
  function media(p,window){
    const key=identity(p)+'/'+window;
    if(!materialCache.has(key)){
      const {range}=rangeFor(p.account,window);
      const data=studio.trialMaterials(p,range,now);
      materialCache.set(key,data);
    }
    return materialCache.get(key);
  }
  function point(p,window,video){
    const {range,rows}=rangeFor(p.account,window);
    const plan=rows.get(identity(p));
    if(!video)return {...plan,range,usage:plan.budget>0&&plan.cost!==null?plan.cost*100/plan.budget:null};
    const materials=media(p,window).rows;
    if(video!=='*'){
      const row=materials.find(v=>v.id===video);
      return {...row,range,costPerOrder:row?.orders>0&&row.cost!==null?row.cost/row.orders:null};
    }
    // The all-video rule must not include a product card or turn unread rows
    // into zero. Derive ratios from totals instead of adding row-level ratios.
    const sum=k=>materials.length&&materials.every(v=>Number.isFinite(v[k]))?
      materials.reduce((total,v)=>total+Math.round(v[k]*100),0)/100:null;
    const cost=sum('cost'),orders=sum('orders'),revenue=sum('revenue');
    return {range,cost,orders,revenue,roi:cost>0&&revenue!==null?revenue/cost:null,
      costPerOrder:orders>0&&cost!==null?cost/orders:null};
  }
  return {point,media};
}
function evaluate(where,read){
  const results=where.map(c=>{
    const point=read(c.window);
    const n=point[c.metric];
    const ok=Number.isFinite(n)?compare[c.op](n,c.value):null;
    const {start,end}=point.range;
    const period=start===end?start:start+' 至 '+end;
    return {ok,text:describeCondition(c)+'，实际 '+fmt(n)+'（'+period+'）'};
  });
  const detail=results.map(r=>r.text);
  if(results.some(r=>r.ok===false))return {state:'miss',reason:'条件未全部满足。',detail};
  if(results.some(r=>r.ok===null))return {state:'unknown',reason:'指标未读到或分母为零。请核对该时段数据。',detail};
  return {state:'hit',reason:'',detail};
}
const skip=reason=>({state:'skip',reason});
const unknown=reason=>({state:'unknown',reason});
function estimate(p,a,today){
  const k=a.type;
  if(isSwitch(k))return {effect:k==='pause'?'开启 → 关闭':'关闭 → 开启',field:'enabled'};
  const roi=isRoi(k);
  const field=roi?'target':'budget';
  const base=p[field];
  if(!Number.isFinite(base))return unknown('未读到当前数值。请先核对计划详情。');
  let next=a.value;
  if(k==='fromCost'){
    if(!Number.isFinite(today.cost))return unknown('没有今天的花费，无法估计日预算。');
    next=Math.max(a.min,Math.min(a.max,today.cost*a.value));
  }else if('max' in a||'min' in a){
    const delta=a.unit==='percent'?base*a.value/100:a.value;
    const up='max' in a;
    if(up?base>=a.max:base<=a.min)return skip('已到'+(up?'上':'下')+'限。请核对规则的边界。');
    next=up?Math.min(a.max,base+delta):Math.max(a.min,base-delta);
  }
  if(next===base)return skip('预计数值与当前相同。');
  return {effect:(roi?'目标 ROI ':'日预算 ')+fmt(base)+' → '+fmt(next)+(roi?'':' '+today.currency),field};
}
const runningVideos=data=>data.rows.filter(v=>['live','test','queued'].includes(v.status));
const availableVideos=running=>running.filter(v=>!v.pending).length;
function checkVideos(p,a,where,read,media){
  const data=media(p,'today');
  if(data.mode!=='auto')return [skip('手动指定了视频。请检查自动选视频的计划。')];
  const running=runningVideos(data);
  if(a.type==='clear'){
    if(!running.length)return [skip('没有在投视频。')];
    if(data.rows.some(v=>v.pending))return [skip('有素材正在处理。请先核对素材结果。')];
    const result=evaluate(where,w=>read(w,'*'));
    return [{...result,...result.state==='hit'?{field:'allVideos',effect:'预计只保留商品卡'}:{}}];
  }
  const restore=a.type==='restore';
  const list=restore?data.rows.filter(v=>v.status==='removed'&&v.removedByRule):running;
  if(!list.length)return [skip(restore?'没有被规则剔除的视频。手动移除的视频保持原状。':'没有在投视频。')];
  const results=list.map(v=>{
    const base={video:v.id,title:v.title};
    if(v.pending)return {...base,...skip('素材已提交变更。等状态更新后再试。')};
    const result=evaluate(where,w=>read(w,v.id));
    return {...base,...result,...result.state==='hit'?{field:'video/'+v.id,effect:restore?'预计加回':'预计剔除'}:{}};
  });
  if(restore)return results;
  const available=Math.max(0,availableVideos(running)-a.keep);
  const hits=results.filter(r=>r.state==='hit');
  if(!available)for(const row of hits)
    Object.assign(row,skip('已到保留条数。请核对至少保留几条在投。'),{effect:'',field:'',atLimit:true});
  return results;
}
function evaluatePlan(plan,rule,reader){
  const {action:a,conditions}=rule;
  if(plan.enabled===(a.type==='enable'))return [{...skip(plan.enabled?'计划已开启。':'仅检查已开启的计划。'),excluded:true}];
  const read=(w,video)=>reader.point(plan,w,video);
  const failure={state:'failed',reason:'读取计划详情失败。请刷新计划并核对连接。'};
  const denied=skip('缺少管理权限。请核对商务中心的店铺授权。');
  if(isVideo(a.type)&&!plan.detail)return [failure];
  if(isVideo(a.type)&&!plan.editable)return [denied];
  const results=isVideo(a.type)?checkVideos(plan,a,conditions,read,reader.media):[evaluate(conditions,read)];
  return results.map(result=>{
    if(result.state!=='hit')return result;
    if(!plan.detail)return {...result,...failure};
    if(!plan.editable&&!isSwitch(a.type))return {...result,...denied,effect:'',field:''};
    if(isRoi(a.type)&&!plan.roiBidding)return {...result,...skip('此计划不支持调整目标 ROI。请改用预算或开关。')};
    return isVideo(a.type)?result:{...result,...estimate(plan,a,read('today'))};
  });
}
export function simulateRules(plans,studio,assignments,now){
  const reader=snapshot(plans,studio,now),rows=[],hits=new Map();
  const removals=new Map();
  for(const {group,eligible} of assignments){
    for(const rule of group.rules){
      if(rule.mode==='off')continue;
      for(const plan of eligible){
        const key=identity(plan);
        const header={key,shop:plan.shop,name:plan.name,group:group.name,rule:rule.name,
          action:describeAction(rule.action),currency:group.currency,stamp:now,executed:false};
        for(const item of evaluatePlan(plan,rule,reader)){
          const result={...header,...item};
          if(result.state==='hit'||result.atLimit){
            if(!hits.has(key))hits.set(key,[]);
            if(!result.atLimit)hits.get(key).push(result);
            if(rule.action.type==='remove'){
              // Independent rules can select different videos from the same
              // snapshot. Check the union without applying any of the actions.
              if(!removals.has(key))removals.set(key,{
                available:availableVideos(runningVideos(reader.media(plan,'today'))),keep:0,targets:new Set()
              });
              const batch=removals.get(key);
              if(!result.atLimit)batch.targets.add(result.video);
              batch.keep=Math.max(batch.keep,rule.action.keep);
            }
          }
          rows.push(result);
        }
      }
    }
  }
  // Keep the independent projections. Only the local dry run resolves ties.
  // An admitted action never changes the readings used by subsequent rules.
  for(const [key,entries] of hits){
    const counts=new Map();
    for(const r of entries)counts.set(r.field,(counts.get(r.field)||0)+1);
    const videoCount=entries.filter(r=>r.field.startsWith('video/')).length;
    const batch=removals.get(key);
    const remaining=batch&&batch.available-batch.targets.size;
    const chosen=new Set(),selectedVideos=new Set();
    for(const row of entries){
      const isVideo=row.field.startsWith('video/');
      const isRemoval=isVideo&&batch?.targets.has(row.video);
      if(batch&&remaining<batch.keep&&batch.targets.has(row.video)){
        row.conflict=true;
        row.reason='若合计剔除 '+batch.targets.size+' 条不同视频，可用视频只剩 '+remaining+
          ' 条。有规则要求至少保留 '+batch.keep+' 条。';
      }else if(counts.get(row.field)>1||row.field==='allVideos'&&(videoCount||batch?.keep)||
          row.field.startsWith('video/')&&counts.has('allVideos')||counts.has('enabled')&&entries.length>1){
        row.conflict=true;
        row.reason='同一计划有多条规则，按规则组、规则和素材列表的顺序试算。';
      }
      let skipReason='';
      if(chosen.has(row.field))skipReason='前面的规则已处理同一项';
      else if(chosen.has('enabled')||row.field==='enabled'&&chosen.size)skipReason='计划开关与其他动作互斥';
      else if(isVideo&&chosen.has('allVideos')||row.field==='allVideos'&&[...chosen].some(f=>f.startsWith('video/')))
        skipReason='清空与单条视频操作互斥';
      else if(row.field==='allVideos'&&batch?.keep)skipReason='其他规则要求保留在投视频';
      else if(isRemoval&&selectedVideos.size>=batch.available-batch.keep)skipReason='已到共同保留条数';
      if(skipReason){
        row.projected=false;
        row.reason+=(row.reason?' ':'')+'星轨试算跳过，'+skipReason+'。';
      }else{
        chosen.add(row.field);
        if(isRemoval)selectedVideos.add(row.video);
        row.projected=true;
      }
    }
  }
  return rows;
}
