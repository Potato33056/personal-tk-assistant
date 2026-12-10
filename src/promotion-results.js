// Aurora result categories: a5515a6e7f731bed0e9e:1164–1182,1239–1405.
// These are display projections only. Never truncate execution targets or change a result status.
export const PROMOTION_RESULT_DISPLAY_LIMIT=50;
const rows=task=>Array.isArray(task?.results)?task.results:[];
const count=value=>Number.isFinite(value)&&value>=0;
const recent=records=>({count:records.length,records:records.slice(-PROMOTION_RESULT_DISPLAY_LIMIT),
  truncated:records.length>PROMOTION_RESULT_DISPLAY_LIMIT});
const complete=records=>({count:records.length,records,truncated:false});

export function summarizePromotionTask(task={}){
  const counts={created:0,failed:0,unknown:0,stopped:0,skipped:0};
  for(const result of rows(task))if(Object.hasOwn(counts,result.status))counts[result.status]++;
  const processed=counts.created+counts.failed+counts.unknown+counts.skipped;
  const total=count(task.total)?task.total:rows(task).length;
  // The original's current counter advances before a request. Completed results alone cannot name an in-flight activity.
  const current=count(task.current)?task.current:processed;
  const {skipped,...outcomes}=counts;
  return {...outcomes,...(skipped?{skipped}:{}),total,processed,current,unsubmitted:Math.max(0,total-processed),
    percent:total>0?Math.round(current/total*100):0,running:task.running===true,
    currentActivityName:task.running===true&&typeof task.currentActivityName==='string'?task.currentActivityName:''};
}

export function promotionResultRecords(task={}){
  const all=rows(task).map((result,index)=>({index:index+1,...result}));
  const groups={created:complete(all.filter(result=>result.status==='created')),
    failed:(task.discount===true?complete:recent)(all.filter(result=>result.status==='failed')),
    uncertain:complete(all.filter(result=>result.status==='unknown'))};
  if(task.discount===true)return {kind:'discount',...groups};
  const excluded=type=>all.flatMap(result=>Array.isArray(result.excluded)?result.excluded.filter(item=>item.type===type)
    .map(item=>({index:result.index,name:result.name,...item})):[]);
  const delayed=all.filter(result=>result.status==='created'&&result.delayCount>0).map(result=>{
    const first=Array.isArray(result.attempts)?result.attempts[0]:null;
    return {index:result.index,name:result.name,start:result.start,end:result.end,delayCount:result.delayCount,
      ...(first?.start!==undefined?{originalStart:first.start}:{}),
      ...(first?.end!==undefined?{originalEnd:first.end}:{}),
      ...(result.productCount!==undefined?{productCount:result.productCount}:{})};
  });
  return {kind:'flash',...groups,skipped:recent(all.filter(result=>result.status==='skipped')),priceExcluded:recent(excluded('price')),
    conflictExcluded:recent(excluded('conflict')),delayed:recent(delayed)};
}
