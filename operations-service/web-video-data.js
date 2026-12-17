export const videoFields=new Map([
  ['createdAt','发布时间'],['views','播放'],['likes','点赞'],['comments','评论'],['shares','分享']
]);
export const recentLimit=2000;
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const metric=v=>v===null||integer(v);
const safeStamp=v=>v===null||integer(v)&&v>0&&v<8640000000000000;
const invalid=()=>{throw new Error('视频数据不完整或账号已变化，请重新读取。');};

export function allowedProfiles(rows,account) {
  return rows.filter(r=>r.statsReconnect===false&&(account==='all'||r.key===account));
}

// The loopback service has a fixed roster. A disconnect followed by a new
// connection can have exactly the same names, clips and counts as before.
export function videoScope(profiles) {
  if(profiles.some(p=>!integer(p.revision)))invalid();
  return profiles.map(p=>p.key+'-'+p.revision).join('.');
}

const changed=()=>{throw Object.assign(new Error('可见数据已发生变化，请重新读取。'),{status:409});};

export function orderVideos(videos,sort='createdAt',dir='desc') {
  const key=videoFields.has(sort)?sort:'createdAt';
  return [...videos].sort((a,b)=>{
    if(a[key]===null||b[key]===null)return a[key]===b[key]?0:a[key]===null?1:-1;
    return (dir==='asc'?1:-1)*(a[key]-b[key]);
  });
}

const sum=(items,key)=>{
  if(!items.length||items.some(r=>!integer(r[key])))return null;
  const value=items.reduce((s,r)=>s+r[key],0);
  return integer(value)?value:null;
};
export function videoTotals(profiles,reports){
  const windows=profiles.map(p=>reports.find(r=>r.key===p.key)).filter(Boolean);
  const totals={followers:sum(profiles,'followers'),likes:sum(profiles,'likes'),videos:sum(profiles,'videos')};
  const days=windows.map(r=>r.days).filter(integer);
  const period=days.length?Math.max(...days):null;
  const recent=period?windows:[];
  return {...totals,days:period,views:sum(recent,'views'),recentLikes:sum(recent,'likes'),comments:sum(recent,'comments'),
    shares:sum(recent,'shares'),newFollowers:sum(recent,'newFollowers'),reported:recent.length};
}

// Only one complete read of one account selection may be exported. Keep an
// account-local identity even when two profiles report the same video key.
export function readVideoBatch(before,response,profiles,account) {
  const visible=allowedProfiles(profiles,account);
  const owners=new Map(visible.map(p=>[p.key,p]));
  if(response?.sample===true&&response.account===account&&(
      response.version!==videoScope(visible)||before&&(
        before.version!==response.version||before.total!==response.total||
        JSON.stringify(before.reports)!==JSON.stringify(response.reports))))changed();
  if(!visible.length||response?.sample!==true||response.account!==account||
      !Array.isArray(response.entries)||!Array.isArray(response.reports)||
      !integer(response.total)||response.total>owners.size*recentLimit||typeof response.done!=='boolean'||
      response.offset!==(before?.entries.length||0)||before?.done||
      before&&before.account!==account||
      typeof response.version!=='string'||!response.version)invalid();
  const reports=response.reports;
  const checked=new Set();
  for(const r of reports){
    if(!owners.has(r?.key)||checked.has(r.key)||!integer(r.days)||r.days===0||
        ![r.views,r.likes,r.comments,r.shares,r.newFollowers].every(metric))invalid();
    checked.add(r.key);
  }
  const entries=[...before?.entries||[]];
  const seen=new Map(visible.map(p=>[p.key,new Set()]));
  for(const row of [...entries,...response.entries]){
    const group=seen.get(row?.owner);
    if(!group||typeof row.key!=='string'||!row.key||group.has(row.key)||group.size>=recentLimit||
      typeof row.caption!=='string'||!safeStamp(row.createdAt)||!metric(row.durationSec)||
      typeof row.shareUrl!=='string'||!['views','likes','comments','shares'].every(k=>metric(row[k]))||
      !(row.cover===null||integer(row.cover)))invalid();
    group.add(row.key);
  }
  for(const row of response.entries){
    const profile=owners.get(row.owner);
    entries.push({...row,accountName:profile.username?'@'+profile.username:profile.displayName});
  }
  if(entries.length>response.total||response.done!==(entries.length===response.total)||
     !response.done&&!response.entries.length)invalid();
  return {entries,account,total:response.total,version:response.version,done:response.done,reports,
    totals:videoTotals(visible,reports)};
}
