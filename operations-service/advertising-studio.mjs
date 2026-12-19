import {campaignSamples,campaignDetails,initialMaterials,settleMaterials,measureMaterials} from './advertising-catalog.mjs';
import {checkCampaign,planLimits,hasChanges,studioLabels,isPlanInput,checkLinks} from './web-ad-studio-model.js';
import {identity} from './web-ad-model.js';
import {whiteCatalog} from './advertising-posts.mjs';
import {studioHistory} from './advertising-studio-history.mjs';

const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
const exact=(obj,keys)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&
  keys.every(key=>Object.hasOwn(obj,key));
const token=s=>typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const id=s=>typeof s==='string'&&/^[0-9]{1,32}$/.test(s);
const scoped=row=>id(row?.account)&&typeof row.shop==='string'&&/^s[0-9]+$/.test(row.shop);
const knownPlan=row=>id(row.id)&&Number.isSafeInteger(row.revision)&&row.revision>=1;
const codes=['valid','expired','wrongShop','noProduct','invited'];
const mediaActions=new Set(['remove','restore']);
const repeated=list=>list.length!==new Set(list).size;
function checkRequest(input){
  if(!exact(input,['id','action','rows'])||!token(input.id)||typeof input.action!=='string'||
    !Object.hasOwn(studioLabels,input.action)||!Array.isArray(input.rows)||!input.rows.length||
    input.rows.length>(input.action==='multi'?planLimits.shops:1))throw invalid('请核对模拟操作和店铺数量。');
  const {action,rows}=input;
  for(const row of rows){
    if(!scoped(row))throw invalid('缺少店铺或广告户。');
    if(mediaActions.has(action)){
      if(!exact(row,['shop','account','id','revision','videos'])||!knownPlan(row)||!Array.isArray(row.videos)||
         !row.videos.length||row.videos.length>planLimits.materials||!row.videos.every(id)||repeated(row.videos))
        throw invalid('请选择同一计划内的 1～400 条不同视频。');
    }else if(action==='attach'){
      if(!exact(row,['shop','account','id','revision','links'])||!knownPlan(row)||!Array.isArray(row.links)||!row.links.length)
        throw invalid('请选择要挂商品的视频。');
    }else if(action==='authorize'){
      if(!exact(row,['shop','account','code'])||!codes.includes(row.code))throw invalid('仅支持内置的模拟授权样例。');
    }else if(!isPlanInput(row,action==='edit')||action==='edit'&&!knownPlan(row))throw invalid('计划参数不完整。');
  }
  if(repeated(rows.map(r=>r.shop)))throw invalid('每家店只能建一条计划。');
  return JSON.stringify([action,rows.map(r=>Object.keys(r).sort().map(k=>[k,r[k]]))]);
}

// All changes belong to one authenticated local sample service. No external
// platform keys, video URLs, bearer tokens, uploads, or persistent store.
export function createAdStudio(campaigns,initialTime,published=null,recordStudio=null){
  const stores=campaignSamples(initialTime),details=new Map(),media=new Map(),receipts=new Map();
  const history=recordStudio&&studioHistory(recordStudio,campaigns,details,media);
  if(published)for(const store of stores)store.white=whiteCatalog(published,store);
  let nextId=15001;
  const findStore=row=>stores.find(s=>s.id===row.shop&&s.owner===row.account);
  function attach(plan,store,detail,now){
    details.set(identity(plan),detail);
    media.set(identity(plan),initialMaterials(plan,store,detail,now));
  }
  for(const plan of campaigns){
    const store=findStore(plan);
    if(store)attach(plan,store,campaignDetails(plan,store),initialTime);
  }
  function settlePlan(p,now){
    settleMaterials(media.get(identity(p))??[],p,now);
    history?.observed(p,now);
  }
  function settle(now){
    for(const p of campaigns)settlePlan(p,now);
  }
  function lookup(row,now){
    const p=campaigns.find(c=>c.id===row.id&&c.account===row.account&&c.shop===row.shop);
    const list=p&&media.get(identity(p));
    if(!p||!list||!p.detail)throw invalid('未读到当前店铺和广告户的计划详情。',404);
    settlePlan(p,now);
    if(p.revision!==row.revision)throw invalid('计划有变，请刷新核对。',409);
    return p;
  }
  function read(input,now){
    if(exact(input,[]))return {sample:true,now,stores:structuredClone(stores)};
    if(!exact(input,['shop','account','id','revision','range'])||!scoped(input)||!knownPlan(input)||
       !(input.range===null||exact(input.range,['start','end'])))throw invalid('请指定要查看的广告计划。');
    const p=lookup(input,now),key=identity(p);
    const {seed,sample,...publicPlan}=p;
    const plan={...publicPlan,...details.get(key)};
    const materials=input.range?measureMaterials(p,media.get(key),input.range,now):null;
    return structuredClone({sample:true,now,stores:[findStore(p)],plan,materials});
  }
  function authorize(store,code,now){
    const rejected={expired:'这份投放授权已过期。',wrongShop:'视频关联的是其他店铺。',noProduct:'视频尚未挂商品。',invited:'达人邀约不包含投放授权。'};
    if(code!=='valid')throw invalid(rejected[code]);
    const video=store.videos[7];
    if(video.authorized&&video.expires>now)throw invalid('这个广告户已有该视频的模拟授权。');
    video.authorized=true;
    video.expires=now+86400000;
    for(const p of campaigns){
      if(p.account!==store.owner||p.shop!==store.id||details.get(identity(p))?.mode!=='auto')continue;
      const item=media.get(identity(p))?.find(v=>v.id===video.id);
      if(item?.status==='auth')item.status='queued';
    }
    return {id:video.id,name:video.title};
  }
  function changeVideos(p,action,videos,now){
    const detail=details.get(identity(p));
    if(!p.editable||detail.mode!=='auto')throw invalid('请在能管理的自动选视频计划里操作。');
    const list=media.get(identity(p));
    const selected=videos.map(v=>list.find(m=>m.id===v));
    if(selected.some(v=>!v||v.pending||v.status==='auth'||(v.status==='removed')!==(action==='restore')))
      throw invalid('请核对视频状态和所属计划。');
    for(const v of selected){v.pending=action;v.until=now+20*60000;}
    p.revision++;
    return {outcome:'accepted',count:selected.length,name:p.name};
  }
  function place(p,store,links,now){
    const detail=details.get(identity(p)),list=media.get(identity(p));
    if(!p.editable||detail.mode!=='auto'||!store.white?.length)throw invalid('未取得当前计划的挂车权限。');
    const error=checkLinks(links,store,detail.products);
    if(error)throw invalid(error);
    if(links.some(pair=>list.some(v=>v.id===pair.video)))throw invalid('视频已在当前计划中，请刷新素材核对。');
    for(const {video,product} of links){
      const v=store.white.find(c=>c.id===video);
      list.push({id:v.id,title:v.title,author:v.author,status:'queued',pending:null,until:null,attached:product});
    }
    p.revision++;
    p.syncedAt=now;
    return {name:p.name,count:links.length};
  }
  function handle(row,action,now){
    const store=findStore(row);
    if(!store)throw invalid('当前广告户没有这家店的授权。');
    if(action==='authorize')return authorize(store,row.code,now);
    const current=row.id?lookup(row,now):null;
    if(action==='attach')return place(current,store,row.links,now);
    if(mediaActions.has(action))return changeVideos(current,action,row.videos,now);
    const prior=current&&{...current,...details.get(identity(current))};
    const error=checkCampaign(row,store,now,prior,action==='multi');
    if(error)throw invalid(error);
    const {shop,account,budget,target,start,end,scope,mode,profiles,products,videos,links}=row;
    const name=row.name.trim();
    if(current){
      if(!hasChanges(row,prior))throw invalid('没有需要修改的内容。');
      const detail=details.get(identity(current));
      Object.assign(detail,{products:[...products],end});
      Object.assign(current,{name,budget,target,syncedAt:now,revision:current.revision+1});
      return {name};
    }
    const plan={id:String(nextId++),account,shop,name,budget,target,enabled:true,editable:true,roiBidding:true,
      detail:true,balanceLow:false,syncedAt:now,revision:1,sample:'created'};
    attach(plan,store,structuredClone({start,end,scope,mode,profiles,products,videos,links}),now);
    campaigns.push(plan);
    return {id:plan.id,name};
  }
  function apply(input,now){
    const signature=checkRequest(input),{action,id}=input;
    const prior=receipts.get(id);
    if(prior){
      if(prior.signature!==signature)throw invalid('本机操作编号已停用或已使用，请先核对。',409);
      return structuredClone(prior.result);
    }
    const rows=input.rows.map(row=>{
      const store=findStore(row);
      const base={shop:row.shop,account:row.account,id:row.id??'',name:store?.name??row.shop};
      const save=history?.begin(action,row,store,now);
      let result;
      try{
        result={...base,outcome:'changed',count:1,reason:'',...handle(row,action,now)};
      }catch(error){
        if(!error.status)throw error;
        result={...base,outcome:'failed',count:0,reason:error.message};
      }
      save?.(result);
      return result;
    });
    const result={sample:true,id,state:'recorded',action,rows};
    receipts.set(id,{signature,result});
    return structuredClone(result);
  }
  function review(input){
    if(!exact(input,['id'])||!token(input.id))throw invalid('请核对本机操作编号。');
    if(!receipts.has(input.id))receipts.set(input.id,{result:{sample:true,id:input.id,state:'notApplied',rows:[]}});
    return structuredClone(receipts.get(input.id).result);
  }
  // Rule previews must not acknowledge pending changes, even if the clock
  // has passed their due time. Only a regular refresh observes settlement.
  function trialMaterials(p,range,stamp){
    const key=identity(p);
    return {mode:details.get(key).mode,rows:measureMaterials(p,media.get(key),range,stamp).rows};
  }
  return {read,apply,review,settle,trialMaterials};
}
