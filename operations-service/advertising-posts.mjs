import {centerReport} from './advertising-centers.mjs';
import {linksForVideo} from './web-bc-model.js';
import {adShops} from './advertising-samples.mjs';

// Example publication receipts are not inferred from draft schedules or
// account statistics. Profile keys, not nicknames, identify the sample owner.
const samples=[
  ['sample-orbit-us','9101','101','能折叠的收纳盒','published','direct'],
  ['sample-orbit-th','9102','201','床头小灯的一天','published','direct'],
  ['sample-garden','9101','102','阳台上的香草','published','direct'],
  ['sample-orbit-us','9101','101','等待补充的视频','inbox','inbox'],
  ['sample-orbit-th','9102','201','整理抽屉','failed','direct'],
  ['sample-orbit-us','9101','101','拍摄花絮','sending','direct'],
  ['sample-orbit-us','9101','101','换季打包','published','direct'],
  ['sample-orbit-th','9102','201','帆布包开箱','published','direct'],
  ['sample-orbit-th','9102','201','周末尝试','published','direct']
];
export function publicationDirectory(profiles){
  return samples.flatMap(([owner,centerId,accountId,title,status,mode],i)=>{
    const profile=profiles.find(p=>p.key===owner&&!p.reconnect);
    if(!profile)return [];
    const center=centerReport({center:centerId});
    const account=center.accounts.find(a=>a.id===accountId&&a.name==='@'+profile.username);
    const accounts=linksForVideo(account,center);
    const shops=center.shops.filter(s=>s.exclusiveKnown&&s.exclusive&&accounts.some(a=>a.id===s.exclusive)&&
      adShops.some(store=>store.id===s.id&&store.owner===s.exclusive));
    const id=status==='published'?'78000000000000000'+(i+1):null;
    return [{key:'sample-post-'+i,owner,author:'@'+profile.username,title,status,mode,id,
      publishedAt:Date.UTC(2026,11,12-i,5,30),stores:id&&mode==='direct'?shops.map(s=>s.id):[]}];
  });
}
export function publicationHistory(directory,profiles,access){
  const active=profiles&&new Set(profiles.filter(p=>!p.reconnect).map(p=>p.key));
  return {sample:true,rows:directory.map(({stores,...entry})=>active&&!active.has(entry.owner)?
    {...entry,author:null,disconnected:true,eligible:false}:{...entry,eligible:stores.some(id=>
      !access||access.has(adShops.find(s=>s.id===id)?.owner))})};
}

export function whiteCatalog(directory,store){
  return directory.filter(item=>item.stores.includes(store.id)).map(v=>({
    id:v.id,title:v.title,author:v.author,
    // The last example exercises a negative product-specific eligibility result.
    denied:v.key==='sample-post-8'?[store.products[0].id]:[]
  }));
}
