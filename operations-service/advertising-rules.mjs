import {randomUUID,createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {adShops,advertisers} from './advertising-samples.mjs';
import {centerReport} from './advertising-centers.mjs';
import {identity} from './web-ad-model.js';
import {groupPlans,groupError,canScope,sameKeys,freshScope} from './web-rule-model.js';
import {simulateRules} from './advertising-rule-trial.mjs';

const reject=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const token=s=>typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const byOwner=id=>advertisers.find(a=>a.id===id);
const retained=30*86400000;
const previousExample={group:'模拟历史',rule:'恢复初始日预算',shop:'s3',key:'8102/11001',name:'院子里的花',
  state:'executed',executed:true,example:true,effect:'日预算 120 → 145 USD',action:'恢复初始日预算',
  reason:'这是内置的历史示例，与本次试运行无关。'};

export function createRuleSamples(plans,studio,started,access){
  let version=1;
  let logs=[];
  let example={...previousExample,stamp:started-86400000};
  // The in-memory sample applies the same limit to its trial display.
  // The request fence and manual adjustment receipts are separate stores.
  function expire(now) {
    if(!Number.isSafeInteger(now))return;
    logs=logs.filter(row=>row.stamp>now-retained);
    if(example&&example.stamp<=now-retained)example=null;
  }
  const groups=[],requests=new Map();
  const visible=id=>!access||access.has(id);
  const missing=group=>group.scope.stores.some(id=>!visible(adShops.find(s=>s.id===id)?.owner))||
    group.scope.plans.some(ref=>!visible(ref.split('/')[0]));
  function current(){
    const accessible=plans.filter(p=>visible(p.account));
    const shops=adShops.filter(s=>visible(s.owner)||accessible.some(p=>p.shop===s.id)).map(s=>visible(s.owner)?
      {...s,currency:byOwner(s.owner).currency,zone:byOwner(s.owner).zone}:{id:s.id,name:s.name,owner:null,known:false});
    if(!access||access.active().length)for(const shop of centerReport({center:''},access?.active()).shops)if(!shop.exclusive)shops.push({
      id:shop.id,name:shop.name,owner:null,known:shop.exclusiveKnown
    });
    const directory=accessible.map(({account,id,shop,name,budget,enabled,revision})=>({
      account,id,shop,name,budget,enabled,revision,currency:byOwner(account).currency,
      promo:account==='8102'&&id==='12003'
    }));
    const known=new Set(directory.filter(p=>canScope(p,shops)).map(identity));
    const active=groups.filter(g=>shops.some(s=>s.owner&&s.currency===g.currency)).map(g=>({...g,scope:{
      stores:g.scope.stores.filter(k=>shops.some(s=>s.id===k&&s.owner)),plans:g.scope.plans.filter(id=>known.has(id))}}));
    const snapshot=createHash('sha256').update(JSON.stringify([started,directory,access?.scope()])).digest('hex');
    return {sample:true,version,snapshot,shops,plans:directory,groups:active};
  }
  function assigned(group,data){
    const selected=new Set(groupPlans(group,data.groups,data).map(identity));
    return {group,eligible:plans.filter(p=>selected.has(identity(p)))};
  }
  function addMembership(report){
    const data=current(),members=new Map();
    for(const group of data.groups){
      for(const p of groupPlans(group,data.groups,data)){
        const key=identity(p);
        if(!members.has(key))members.set(key,[]);
        members.get(key).push(group.name);
      }
    }
    for(const p of report.plans)p.ruleGroups=members.get(identity(p))||[];
    return report;
  }
  function read(input,now=started){
    if(!sameKeys(input,[]))reject('请刷新规则页。');
    expire(now);
    const data=current(),active=new Set(data.groups.map(g=>g.id));
    const paused=groups.filter(g=>active.has(g.id)&&missing(g)).map(g=>g.id);
    // History uses the account at the time of the trial, even if the group
    // was later deleted or another account owns a plan with the same ID.
    const readable=row=>visible(row.key.split('/')[0]);
    return structuredClone({...data,logs:logs.filter(readable),paused,example:example&&readable(example)?example:null});
  }
  function guard(input){
    const data=current();
    if(input.version!==version||input.snapshot!==data.snapshot)reject('规则或广告计划有更新。请刷新后核对。',409);
    return data;
  }
  function verified(group,data){
    const error=groupError(group,data.groups,data);
    if(error)reject(error);
    const copy=structuredClone(group);
    copy.name=copy.name.trim();
    for(const r of copy.rules)r.name=r.name.trim();
    return copy;
  }
  function preview(input,now){
    if(!sameKeys(input,['version','snapshot','group']))reject('请指定要预览的规则。');
    const data=guard(input),group=verified(input.group,data);
    return {sample:true,preview:true,rows:simulateRules(plans,studio,[assigned(group,data)],now)};
  }
  function apply(input,now){
    if(!sameKeys(input,['id','version','snapshot','action','group'])||!token(input.id)||
       !['save','trial','delete','duplicate'].includes(input.action))reject('请核对本机规则操作。');
    const {id,action}=input;
    const known=requests.get(id);
    if(known){
      if(!isDeepStrictEqual(known.input,input))reject('操作编号已停用或已使用，请先核对。',409);
      return structuredClone(known.result);
    }
    const data=guard(input);
    const source=groups.find(g=>g.id===(action==='save'?input.group?.id:input.group));
    if(source&&action!=='trial'&&missing(source))
      reject('这个组还有已断开的广告户。为保留原分配，请先重新连接。',409);
    const result={sample:true,id,state:'recorded',action,count:0,matched:0,conflicts:0};
    if(action==='save'){
      const group=verified(input.group,data);
      if(group.id)groups[groups.findIndex(g=>g.id===group.id)]=group;
      else{
        group.id=randomUUID();
        groups.push(group);
      }
      result.group=group.id;
      result.count=group.rules.length;
    }else{
      const target=data.groups.find(g=>g.id===input.group);
      if(!target&&!(action==='trial'&&input.group===''))reject('请选择现有的规则组。');
      if(action==='delete')groups.splice(groups.findIndex(g=>g.id===target.id),1);
      else if(action==='duplicate'){
        const copy=structuredClone(target);
        copy.id=randomUUID();
        copy.name=Array.from(copy.name).slice(0,36).join('');
        while(copy.name.length>36)copy.name=Array.from(copy.name).slice(0,-1).join('');
        copy.name+='（副本）';
        copy.scope=freshScope();
        copy.rest=false;
        for(const r of copy.rules)r.mode='trial';
        groups.push(copy);
        result.group=copy.id;
      }else{
        const selections=(target?[target]:data.groups).map(g=>assigned(g,data));
        if(!selections.some(s=>s.eligible.length&&s.group.rules.some(r=>r.mode==='trial')))
          reject('请先分配计划并启用试运行规则。');
        const entries=simulateRules(plans,studio,selections,now).filter(row=>row.state!=='miss'&&!row.excluded);
        result.projected=entries.filter(r=>r.projected).length;
        for(const row of entries){
          row.run=id;
          if(row.state==='hit')result.matched++;
          if(row.conflict)result.conflicts++;
        }
        result.count=entries.length;
        expire(now);
        logs=entries.concat(logs);
      }
    }
    version++;
    requests.set(id,{input:structuredClone(input),result});
    return structuredClone(result);
  }
  function review(input){
    if(!sameKeys(input,['id'])||!token(input.id))reject('请核对本机操作编号。');
    // A missing receipt fences off a late POST using the same identifier.
    if(!requests.has(input.id))requests.set(input.id,{result:{sample:true,state:'notApplied',id:input.id}});
    return structuredClone(requests.get(input.id).result);
  }
  return {read,preview,apply,review,addMembership,expire};
}
