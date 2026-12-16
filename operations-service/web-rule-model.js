import {identity} from './web-ad-model.js';

export const ruleMetrics={cost:'花费',orders:'订单',revenue:'毛收入',roi:'ROI',costPerOrder:'单笔成本',usage:'预算消耗率（%）',budget:'当前日预算'};
export const ruleWindows={today:'今天',yesterday:'昨天',3:'近 3 天',7:'近 7 天',14:'近 14 天',30:'近 30 天'};
export const ruleOperators={gte:'≥',gt:'>',lte:'≤',lt:'<',eq:'=',neq:'≠'};
export const ruleActions={pause:'关闭计划',enable:'开启计划',raise:'加日预算',cut:'减日预算',setBudget:'日预算设为固定值',
  fromCost:'按今天花费设日预算',raiseRoi:'调高 ROI 目标',cutRoi:'调低 ROI 目标',setRoi:'ROI 目标设为固定值',
  remove:'剔除视频',restore:'加回规则剔除的视频',clear:'剔除全部视频，只跑商品卡'};
export const ruleClocks={daily:'每天一次',interval:'每隔一段时间',at:'每天固定几点',check:'每次检查',once:'只执行一次'};
export const intervals=[30,60,120,240,360,720];
export const isVideo=type=>['remove','restore','clear'].includes(type);
export const videoFilters=Object.fromEntries(Object.entries(ruleMetrics).filter(([k])=>!['budget','usage'].includes(k)));
export const isSwitch=type=>type==='enable'||type==='pause';
export const isRoi=type=>['raiseRoi','cutRoi','setRoi'].includes(type);
export const hasActionValue=type=>!(isVideo(type)||isSwitch(type));
export const metricWindow=key=>['usage','budget'].includes(key)?{today:ruleWindows.today}:ruleWindows;
export const choice=(list,k)=>typeof k==='string'&&Object.hasOwn(list,k);
export const sameKeys=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===fields.length&&fields.every(key=>Object.hasOwn(obj,key));
export const precision=(n,digits)=>Number.isFinite(n)&&Number.isSafeInteger(Math.round(n*10**digits))&&Number(n.toFixed(digits))===n;
export const ruleCondition=(metric,op,value,window='today')=>({metric,op,value,window});
export const ruleClock=(type='daily',value=null)=>({type,value,from:null,to:null});
export const ruleDraft=(name,conditions,action,clock=ruleClock())=>({name,conditions,action,clock,mode:'trial'});
export function checkedClock(clock){
  if(!sameKeys(clock,['type','value','from','to'])||!choice(ruleClocks,clock.type))return '请核对执行计划。';
  const {type,value,from,to}=clock;
  if(type==='interval'&&!intervals.includes(value))return '请选检查间隔。';
  if(type==='at'&&(!Number.isInteger(value)||value<0||value>23))return '执行时间应为 0 到 23 点。';
  if(type!=='at'&&type!=='interval'&&value!==null)return '请核对时间参数。';
  if(from!=null||to!=null){
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>23||to<1||to>24||from===to||type==='at')
      return '请核对检查时段，开始和结束不能相同。';
  }
  return '';
}
export function describeClock(c){
  const duration=c.type==='interval'?'每 '+(c.value===30?'30 分钟':c.value/60+' 小时'):
    c.type==='at'?'每天 '+c.value+' 点':ruleClocks[c.type];
  return duration+(c.from===null?'':' · '+c.from+'～'+c.to+' 点');
}
export function describeCondition(c){
  return (c.metric==='budget'?'':ruleWindows[c.window]+' ')+ruleMetrics[c.metric]+' '+ruleOperators[c.op]+' '+c.value;
}
export function describeAction(a){
  const type=a.type;
  if(type==='remove')return ruleActions[type]+(a.keep?'，至少留 '+a.keep+' 条':'');
  if(!hasActionValue(type))return ruleActions[type];
  const suffix=a.unit==='percent'?'%':'';
  const effect=type==='fromCost'?'日预算设为今天花费 × '+a.value:ruleActions[type]+' '+a.value+suffix;
  return effect+(a.min!=null?'，最低 '+a.min:'')+(a.max!=null?'，最高 '+a.max:'');
}
export function canScope(plan,shops){
  return shops.some(shop=>shop.id===plan.shop&&shop.owner===plan.account);
}
export function scopeError(scope,directory){
  const unique=a=>Array.isArray(a)&&a.length===new Set(a).size;
  if(!sameKeys(scope,['stores','plans'])||!unique(scope.stores)||!unique(scope.plans))return '请核对分配范围。';
  if(!scope.stores.every(key=>directory.shops.some(s=>s.id===key&&s.owner)))return '找不到已授权的店铺。';
  for(const key of scope.plans){
    const plan=directory.plans.find(p=>identity(p)===key);
    if(!plan||!canScope(plan,directory.shops)||scope.stores.includes(plan.shop)&&!plan.promo)
      return '请核对单独选择的计划和店铺归属。';
  }
  return '';
}
export function selectedPlans(scope,directory){
  return directory.plans.filter(p=>canScope(p,directory.shops)&&
    (scope.plans.includes(identity(p))||!p.promo&&scope.stores.includes(p.shop)));
}

const range=(v,lo,hi,d)=>precision(v,d)&&v>=lo&&v<=hi;
export const validMoney=v=>range(v,0.01,10000000,2);
export const validRoi=v=>range(v,0.1,1000,1);
const actionFields={
  pause:[],enable:[],raise:['unit','value','max'],cut:['unit','value','min'],setBudget:['value'],
  fromCost:['value','min','max'],raiseRoi:['value','max'],cutRoi:['value','min'],setRoi:['value'],
  remove:['keep'],restore:[],clear:[]
};
export function actionDraft(type){
  const result={type};
  for(const key of actionFields[type])result[key]=key==='unit'?'amount':key==='keep'?3:null;
  return result;
}
function actionError(a){
  const k=a?.type;
  if(!choice(ruleActions,k)||!sameKeys(a,['type',...actionFields[k]]))return '请核对动作类型和参数。';
  if(isSwitch(k)||['restore','clear'].includes(k))return '';
  if(k==='remove')return range(a.keep,0,100,0)?'':'至少保留条数须在 0～100 之间，填整数。';
  const limit=isRoi(k)?validRoi:validMoney;
  if('min' in a&&!limit(a.min)||'max' in a&&!limit(a.max))return isRoi(k)?
    'ROI 目标边界须在 0.1～1000 之间，最多一位小数。':'请核对日预算边界，金额在 0.01～10000000 之间，最多两位小数。';
  if(k==='fromCost'){
    if(a.min>a.max)return '最低日预算不能高于最高日预算。';
    return range(a.value,0.1,20,2)?'':'倍数在 0.1～20 之间，最多两位小数。';
  }
  if(k==='setRoi')return validRoi(a.value)?'':'请输入 0.1～1000 的 ROI，最多一位小数。';
  if(isRoi(k))return range(a.value,0.1,100,1)?'':'调节幅度在 0.1～100 之间，最多一位小数。';
  if(['raise','cut'].includes(k)){
    if(!['amount','percent'].includes(a.unit))return '请选择金额或比例。';
    if(a.unit==='percent'){
      const max=k==='raise'?500:99;
      return range(a.value,1,max,2)?'':'比例在 1～'+max+' 之间，最多两位小数。';
    }
  }
  return validMoney(a.value)?'':'金额在 0.01～10000000 之间，最多两位小数。';
}
export function ruleError(rule){
  if(!sameKeys(rule,['name','conditions','action','clock','mode'])||!['trial','off'].includes(rule.mode))
    return '仅支持本机试运行和停用。';
  if(typeof rule.name!=='string'||!rule.name.trim()||rule.name.length>40)return '请填写最多 40 个字的规则名。';
  const issue=checkedClock(rule.clock)||actionError(rule.action);
  if(issue)return issue;
  const {clock,action:{type},conditions}=rule;
  const video=isVideo(type);
  if(!Array.isArray(conditions)||conditions.length>5)return '每条规则最多 5 个条件。';
  if(!conditions.length){
    if(video||isSwitch(type))return '视频和开关计划的规则至少需要一个条件。';
    if(!['daily','at'].includes(clock.type))return '没有条件时只能选每天一次或每天固定几点。';
  }
  if(video&&!(['daily','at'].includes(clock.type)||clock.type==='interval'&&clock.value>=60))
    return '视频按间隔检查时至少相隔一小时，也可选择每天一次或每天固定几点。';
  for(const c of conditions){
    if(!sameKeys(c,['metric','op','window','value'])||!choice(video?videoFilters:ruleMetrics,c.metric)||
       !choice(metricWindow(c.metric),c.window)||!choice(ruleOperators,c.op)||!Number.isFinite(c.value)||c.value<0)
      return '请核对条件的指标、时段和数值。';
    if(c.metric==='orders'&&!Number.isSafeInteger(c.value))return '订单数请填整数。';
  }
  return '';
}

export const freshScope=()=>({stores:[],plans:[]});
export const freshGroup=(currency='USD')=>({id:'',name:'',currency,rest:false,scope:freshScope(),rules:[]});
export function groupPlans(group,groups,directory){
  if(!group.rest)return selectedPlans(group.scope,directory);
  const used=new Set(groups.filter(g=>!g.rest&&g.id!==group.id)
    .flatMap(g=>selectedPlans(g.scope,directory)).map(identity));
  return directory.plans.filter(p=>canScope(p,directory.shops)&&p.currency===group.currency&&!p.promo&&!used.has(identity(p)));
}
export function groupError(group,groups,directory){
  if(!sameKeys(group,['id','name','currency','rest','scope','rules'])||
     typeof group.id!=='string'||group.id&&!groups.some(g=>g.id===group.id)||
     typeof group.name!=='string'||!group.name.trim()||group.name.length>40)return '请给规则组起一个不超过 40 个字的名字。';
  if(!directory.shops.some(s=>s.currency===group.currency&&s.owner)||typeof group.rest!=='boolean')return '请核对广告户币种。';
  const reason=scopeError(group.scope,directory);
  if(reason)return reason;
  const {stores,plans}=group.scope;
  if(group.rest&&(stores.length||plans.length))return '选择其余全部计划后请清空指定范围。';
  if(group.rest&&groups.some(g=>g.rest&&g.id!==group.id&&g.currency===group.currency))return '已为这种币种分配了其余计划，请先核对现有组。';
  if(directory.shops.some(s=>stores.includes(s.id)&&s.currency!==group.currency)||
     directory.plans.some(p=>plans.includes(identity(p))&&p.currency!==group.currency))
    return '不能把不同币种的广告户放进同一组。请按币种分开设置。';
  if(!Array.isArray(group.rules))return '请核对规则列表。';
  for(const r of group.rules){
    const error=ruleError(r);
    if(error)return error;
  }
  return '';
}
export const ruleStates={hit:'试运行',executed:'已执行',failed:'失败',skip:'没改',unknown:'未知',miss:'未命中'};
export function checkDirectory(data){
  if(data?.sample!==true||!Number.isSafeInteger(data.version)||data.version<1||
      !Array.isArray(data.groups)||!Array.isArray(data.logs)||!Array.isArray(data.shops)||!Array.isArray(data.plans)||
      !data.shops.every(s=>typeof s.name==='string'&&typeof s.id==='string'&&(!s.owner||/^[A-Z]{3}$/.test(s.currency)))||
      !data.plans.every(p=>typeof p.name==='string'&&typeof p.account==='string'&&typeof p.id==='string'&&
        data.shops.some(s=>s.id===p.shop))||data.groups.some(g=>!g?.id||groupError(g,data.groups,data))||
      !data.logs.every(row=>row?.executed===false&&row.state!=='executed'&&choice(ruleStates,row.state)))
    throw new Error('规则数据不完整，请刷新核对。');
  return data;
}
