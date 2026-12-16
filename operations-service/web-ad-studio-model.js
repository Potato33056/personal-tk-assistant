import {postingInstant,postingZones,wallTime} from './web-posting-time.js';
import {editValue} from './web-ad-batch-model.js';

// Limits are control-specific. The editing dialog accepts more products
// than creation, and white-account videos share the manual selection limit.
export const planLimits={shops:50,products:50,editing:400,profiles:20,videos:50,materials:400,name:512};
export const creativeTabs={running:'在投',idle:'没在投',auth:'要授权',removed:'已移除'};
export const creativeStates={
  live:['在投','投放中'],test:['在投','测试中'],queued:['在投','排队中'],
  idle:['没在投','没投'],old:['没在投','太久没出单'],rejected:['没在投','审核没过'],
  unusable:['没在投','用不了'],unknown:['没在投','状态未知'],auth:['要授权','要授权'],removed:['已移除','已移除']
};
const digit=id=>typeof id==='string'&&/^\d{1,32}$/.test(id);
const unique=list=>Array.isArray(list)&&list.length===new Set(list).size;
const exact=(obj,names)=>obj!==null&&typeof obj==='object'&&Object.keys(obj).length===names.length&&names.every(k=>Object.hasOwn(obj,k));
export function productIds(value){
  const tokens=[...new Set(value.trim().split(/[\s,，、;；]+/).filter(Boolean))];
  return {ids:tokens.filter(digit),errors:tokens.filter(n=>!digit(n))};
}
export function matchesVideo(video,query){
  const q=query.trim().toLowerCase();
  if(!q)return true;
  // Never navigate to, expand, or fetch pasted links.
  if(/^https?:/i.test(q)){
    try{
      const url=new URL(q);
      return !url.username&&!url.password&&!url.port&&/^(?:www\.|m\.)?tiktok\.com$/.test(url.hostname)&&
        url.pathname.match(/^\/@[\w.-]+\/video\/([0-9]{15,20})\/?$/)?.[1]===video.id;
    }catch{return false;}
  }
  return q===video.id||video.title.toLowerCase().includes(q);
}
const zoneKey=zone=>[...postingZones].find(([,v])=>v.tz===zone)?.[0];
export function defaultCampaignName(store,now){
  const date=wallTime(now,zoneKey(store.zone)).replace('T',' ');
  return '商品 GMV Max_总收入_'+store.name+'_'+date+':'+String(new Date(now).getUTCSeconds()).padStart(2,'0');
}
export function campaignTime(value,zone){
  if(value==='')return null;
  try{return postingInstant(value,zoneKey(zone));}
  catch{throw new Error('请核对广告户时区，选择有效且唯一的当地时间。');}
}
export function timeError(row,store,now,prior){
  try{
    const begin=campaignTime(row.start,store.zone);
    const end=campaignTime(row.end,store.zone);
    if(end!==null&&(!prior||prior.end!==row.end)&&end<=Math.max(begin??now,now))
      return '结束时间须晚于当前时间和开始时间。';
  }catch(error){return error.message;}
  return '';
}
export function videoReason(video,products,now){
  if(!video.product)return '没挂商品';
  if(products.length&&!products.includes(video.product))return '不在指定商品中';
  if(video.expires!==null&&(!Number.isSafeInteger(video.expires)||video.expires<=now))return '投放授权已过期';
  if(video.authorized!==true)return '未获投放授权';
  return '';
}
const formFields=['shop','account','name','scope','products','target','budget','mode','profiles','videos','links','start','end'];
export const isPublishedId=s=>typeof s==='string'&&/^\d{15,20}$/.test(s);
export function checkLinks(links,store,products,other=[]){
  if(!Array.isArray(links)||links.length+other.length>planLimits.videos)return '白号视频和手选视频加起来最多 50 条。';
  if(!unique([...links.map(p=>p?.video),...other]))return '同一条视频只选一次，换商品前请先取消原选择。';
  for(const pair of links){
    if(!exact(pair,['video','product'])||!isPublishedId(pair.video)||!digit(pair.product))return '请核对视频和商品编号。';
    const clip=store.white?.find(c=>c.id===pair.video);
    const product=store.products.find(p=>p.id===pair.product);
    if(!clip)return '该视频未授权给这家店的广告户。';
    if(!product||product.blocked||products.length&&!products.includes(pair.product))return '该商品不在当前推广范围。';
    if(clip.denied.includes(product.id))return '该视频不能挂这个商品。';
  }
  return '';
}
export const isPlanInput=(row,edit)=>exact(row,edit?[...formFields,'id','revision']:formFields);
export function checkCampaign(row,store,now,prior=null,batch=false){
  if(!isPlanInput(row,!!prior)||!store||row.shop!==store.id||row.account!==store.owner)return '店铺与广告户不匹配。';
  if(prior){
    if(!prior.editable||!prior.detail)return '当前计划不允许修改。';
    if(row.id!==prior.id||row.shop!==prior.shop||row.account!==prior.account||row.revision!==prior.revision)return '计划有变，请刷新核对。';
    for(const key of ['start','scope','mode','profiles','videos','links'])
      if(JSON.stringify(row[key])!==JSON.stringify(prior[key]))return '不能更改开始时间、商品范围或视频方式。';
    if(!prior.roiBidding&&row.target!==prior.target)return '这项出价不能修改 ROI 目标。';
  }
  if(typeof row.name!=='string'||!row.name.trim()||row.name.length>planLimits.name)return '计划名不能为空，最多 512 个字符。';
  if(editValue('budget',row.budget)===null||editValue('budget',row.budget)!==row.budget)return '日预算须大于 0，最多两位小数。';
  if((!prior||prior.roiBidding)&&(editValue('target',row.target)===null||editValue('target',row.target)!==row.target))
    return 'ROI 目标须大于 0，最多一位小数。';
  const timing=timeError(row,store,now,prior);
  if(timing)return timing;
  const max=prior?planLimits.editing:planLimits.products;
  if(!unique(row.products)||!row.products.every(digit)||!['all','some'].includes(row.scope))return '请检查商品 ID。';
  if(row.scope==='all'&&(row.products.length||!prior&&!store.all))return '这家店现在不能推所有商品。';
  if(row.scope==='some'&&(!row.products.length||row.products.length>max))return '请指定 1～'+max+' 件商品。';
  for(const id of row.products){
    const product=store.products.find(p=>p.id===id);
    if(!product)return '在当前店铺未找到商品 '+id+'。';
    if(product.blocked&&!prior?.products.includes(id))return product.blocked;
  }
  if(!unique(row.profiles)||!unique(row.videos)||!['custom','auto'].includes(row.mode))return '请核对视频选择。';
  if(batch&&(row.mode!=='auto'||row.scope!=='all'||row.profiles.length!==store.profiles.length))return '批量新建使用全店商品和全部可用账号。';
  if(prior)return '';
  const grant=checkLinks(row.links,store,row.products,row.videos);
  if(grant)return grant;
  if(row.mode==='auto'){
    if(row.links.length||row.videos.length||row.profiles.length>planLimits.profiles||
       row.profiles.some(id=>!store.profiles.some(p=>p.id===id)))return '请从本店选择最多 20 个可用的 TikTok 账号。';
  }else{
    if(row.profiles.length||!row.videos.length&&!row.links.length)return '请手选 1～50 条视频。';
    for(const id of row.videos){
      const video=store.videos.find(v=>v.id===id);
      if(!video)return '该视频不属于当前店铺与广告户。';
      const reason=videoReason(video,row.products,now);
      if(reason)return video.title+' · '+reason;
    }
  }
  return '';
}

export function newPlan(store,now){
  return {account:store.owner,shop:store.id,name:defaultCampaignName(store,now),scope:store.all?'all':'some',products:[],
    budget:store.budget,target:store.target,mode:'auto',profiles:store.profiles.map(p=>p.id),videos:[],links:[],start:'',end:''};
}
export function selectedPlan(plan){
  return Object.fromEntries([...formFields,'id','revision'].map(key=>[key,plan[key]]));
}
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export function hasChanges(row,prior){
  return row.name.trim()!==prior.name||row.budget!==prior.budget||row.target!==prior.target||
    row.end!==prior.end||!same(row.products,prior.products);
}
const numberOrMissing=n=>n===null||Number.isFinite(n)&&n>=0;
const known=(a,k)=>typeof k==='string'&&Object.hasOwn(a,k);
export const validItems=items=>Array.isArray(items)&&items.every(item=>item&&digit(item.id))&&unique(items.map(item=>item.id));
export function readStudio(data,expected){
  const bad=()=>{throw new Error('模拟计划资料不完整，请重试。');};
  if(data?.sample!==true||!Number.isSafeInteger(data.now)||!Array.isArray(data.stores)||!unique(data.stores.map(s=>s?.id))||
    !data.stores.every(s=>s&&typeof s.name==='string'&&/^s\d+$/.test(s.id)&&digit(s.owner)&&typeof s.accountName==='string'&&
      !!zoneKey(s.zone)&&/^[A-Z]{3}$/.test(s.currency)&&typeof s.all==='boolean'&&editValue('target',s.target)>0&&editValue('budget',s.budget)>0&&
      (s.white==null||validItems(s.white)&&s.white.every(v=>isPublishedId(v.id)&&typeof v.title==='string'&&
        typeof v.author==='string'&&unique(v.denied)&&v.denied.every(digit)))&&
      validItems(s.profiles)&&s.profiles.every(p=>typeof p.name==='string')&&validItems(s.products)&&s.products.every(p=>typeof p.name==='string'&&
         typeof p.blocked==='string'&&numberOrMissing(p.price)&&numberOrMissing(p.sold))&&
      validItems(s.videos)&&s.videos.every(v=>typeof v.title==='string'&&typeof v.author==='string'&&typeof v.authorized==='boolean'&&
        (v.product===null||s.products.some(p=>p.id===v.product))&&(v.expires===null||Number.isSafeInteger(v.expires)))))bad();
  if(!expected?.id){if(data.plan!=null||data.materials!=null)bad();return data;}
  const p=data.plan;
  if(!p||p.id!==expected.id||p.account!==expected.account||p.shop!==expected.shop||p.revision!==expected.revision||
     !data.stores.some(s=>s.id===p.shop&&s.owner===p.account)||!['auto','custom'].includes(p.mode)||!['all','some'].includes(p.scope)||
     ![p.products,p.profiles,p.videos].every(ids=>unique(ids)&&ids.every(digit))||typeof p.name!=='string'||
     typeof p.start!=='string'||typeof p.end!=='string'||typeof p.editable!=='boolean'||typeof p.roiBidding!=='boolean'||typeof p.detail!=='boolean')bad();
  if(checkLinks(p.links,data.stores[0],[],p.videos))bad();
  if(expected.range){
    const m=data.materials;
    if(!m||m.start!==expected.range.start||m.end!==expected.range.end||!validItems(m.rows)||
      !m.rows.every(v=>known(creativeStates,v.status)&&typeof v.title==='string'&&typeof v.author==='string'&&
        [v.cost,v.revenue,v.roi,v.orders].every(numberOrMissing)&&[null,'remove','restore'].includes(v.pending)))bad();
  }
  return data;
}

export const studioLabels={create:'新建',multi:'批量新建',edit:'修改',authorize:'授权',remove:'移除',restore:'加回',attach:'挂商品'};
export function readStudioResult(data,id,input){
  const bad=()=>{throw new Error('这次模拟操作的结果还需要核对。');};
  if(data?.sample!==true||data.id!==id||!Array.isArray(data.rows))bad();
  if(!input&&data.state==='notApplied'&&!data.rows.length)return data;
  if(data.state!=='recorded'||!known(studioLabels,data.action)||!data.rows.length||
     data.rows.length>(data.action==='multi'?50:1)||input&&(input.action!==data.action||input.rows.length!==data.rows.length))bad();
  for(const [i,r] of data.rows.entries()){
    const before=input?.rows[i];
    if(!r||typeof r.shop!=='string'||!/^s\d+$/.test(r.shop)||!digit(r.account)||typeof r.name!=='string'||typeof r.reason!=='string'||
       !['changed','failed','accepted'].includes(r.outcome)||r.outcome==='failed'&&!r.reason||
       !Number.isInteger(r.count)||r.count<0||r.count>planLimits.materials||
       before&&(r.shop!==before.shop||r.account!==before.account||before.id&&r.id!==before.id)||
       r.outcome!=='failed'&&!digit(r.id))bad();
    if(['restore','remove'].includes(data.action)&&r.outcome!=='failed'&&(r.outcome!=='accepted'||before&&r.count!==before.videos.length))bad();
    if(r.outcome==='failed'?r.count!==0:!['restore','remove'].includes(data.action)&&(r.outcome!=='changed'||
      (data.action==='attach'?(!r.count||before&&r.count!==before.links.length):r.count!==1)))bad();
  }
  if(!unique(data.rows.map(row=>row.shop)))bad();
  return data;
}
