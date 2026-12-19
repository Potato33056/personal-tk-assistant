import {identity} from './web-ad-model.js';
import {creativeStates} from './web-ad-studio-model.js';

// Project only the verified sample fields. Never store the submission, its
// authorization code, the request identifier or the mutable campaign object.
function description(plan,detail,store) {
  if(!plan||!detail||!store)return {};
  return {
    name:plan.name,
    budget:plan.budget===null?'':'日预算 '+plan.budget.toFixed(2)+' '+store.currency,
    target:plan.target===null?'':'ROI '+plan.target.toFixed(1),
    products:detail.scope==='all'?'全部商品':'商品 '+detail.products.join('、'),
    start:detail.start?'开始 '+detail.start.replace('T',' ')+' '+store.zone:'立即开始',
    end:detail.end?'结束 '+detail.end.replace('T',' ')+' '+store.zone:'无结束时间',
    mode:detail.mode==='auto'?'自动选视频':'手选视频 '+(detail.videos.length+detail.links.length)+' 条'
  };
}
const label=clip=>clip.pending==='remove'?'待移除':clip.pending==='restore'?'待加回':creativeStates[clip.status]?.[1]||'状态未知';
function clipsSummary(clips){
  const counts=new Map();
  for(const clip of clips)counts.set(label(clip),(counts.get(label(clip))||0)+1);
  return [...counts].map(([text,count])=>text+' '+count+' 条').join('、');
}
const text=obj=>Object.values(obj).filter(Boolean).join(' · ');

export function studioHistory(record,plans,details,media){
  const pending=new Map();
  function observed(plan,stamp){
    const groups=pending.get(plan);
    if(!groups)return;
    for(const item of groups){
      if(item.clips.some(clip=>clip.pending))continue;
      // Keep the acceptance and its time immutable. Record the actual state
      // only after an ordinary report/detail read has observed settlement.
      const {entry,clips}=item;
      record({...entry,stamp,before:entry.after,after:clipsSummary(clips),outcome:'changed'});
      groups.delete(item);
    }
    if(!groups.size)pending.delete(plan);
  }
  function begin(action,row,store,stamp){
    const planFor=id=>store&&plans.find(p=>p.shop===row.shop&&p.account===row.account&&p.id===id);
    const plan=planFor(row.id);
    const materials=plan&&media.get(identity(plan));
    const selected=action==='remove'||action==='restore'?new Set(row.videos):null;
    const clips=selected?materials?.filter(v=>selected.has(v.id))??[]:[];
    const snapshot=p=>{
      if(!store)return {};
      if(selected)return {status:clipsSummary(clips)};
      if(action==='attach')return materials?{links:'已挂商品 '+materials.filter(v=>v.attached).length+' 条'}:{};
      if(action==='authorize'){
        if(row.code!=='valid')return {};
        const video=store.videos[7];
        return {status:video.authorized&&video.expires>stamp?'已授权':'未获有效授权'};
      }
      return description(p,p&&details.get(identity(p)),store);
    };
    const initial=snapshot(plan);
    return result=>{
      const failed=result.outcome==='failed';
      // A revision check may first observe an older pending operation.
      // A rejected submission itself did not change that resulting state.
      const before=failed?snapshot(plan):initial;
      const after=failed?before:snapshot(planFor(result.id));
      const fields=Object.keys(after).filter(k=>after[k]!==before[k]);
      const describe=state=>fields.length?text(fields.map(k=>state[k])):text(state);
      const entry={action,account:row.account,id:result.id,shop:row.shop,stamp,
        name:plan?.name??result.name,outcome:result.outcome,reason:result.reason,
        before:describe(before),after:describe(after)};
      record(entry);
      if(result.outcome==='accepted'&&plan&&clips.length){
        if(!pending.has(plan))pending.set(plan,new Set());
        pending.get(plan).add({entry,clips});
      }
    };
  }
  return {begin,observed};
}
