import {ruleDraft as rule,ruleClock as clock,ruleCondition as cond,ruleError,validMoney,validRoi} from './web-rule-model.js';

const schedule=k=>k==='midnight'?clock('at',0):k==='hourly'?clock('interval',60):clock();
const daily=['daily','hourly'],hourly=['hourly','daily'];
const noOrders=value=>[cond('cost','gte',value),cond('orders','eq',0)];
const weak=(v,window='today')=>[cond('cost','gte',v.cost,window),cond('roi','lt',v.roi,window)];
const strong=v=>[cond('usage','gte',v.usage),cond('roi','gte',v.roi)];
const fixed=value=>({type:'setBudget',value});
const more=(value,max)=>({type:'raise',unit:'amount',value,max});
export const starterTemplates=[
  ['每日零点恢复预算',true,{budget:100},['midnight'],v=>[[],fixed(v.budget)]],
  ['有花费无订单，收紧预算',true,{cost:30,budget:50},daily,v=>[noOrders(v.cost),fixed(v.budget)]],
  ['ROI 低于保本线，降低预算',true,{cost:20,roi:2,percent:20,min:20},hourly,v=>
    [weak(v),{type:'cut',value:v.percent,unit:'percent',min:v.min}]],
  ['预算快用完且 ROI 达标，加预算',true,{usage:80,roi:3,step:50,max:500},hourly,v=>[strong(v),more(v.step,v.max)]],
  ['高花费无订单，关闭计划',false,{cost:60},daily,v=>[noOrders(v.cost),{type:'pause'}]],
  ['剔除有花费但无订单的视频',true,{cost:10,keep:3},hourly,v=>[noOrders(v.cost),{type:'remove',keep:v.keep}]],
  ['剔除近三天 ROI 偏低的视频',true,{cost:20,roi:2,keep:3},daily,v=>[weak(v,'3'),{type:'remove',keep:v.keep}]],
  ['加回近七天订单达标的视频',false,{orders:3},['daily'],v=>[[cond('orders','gte',v.orders,'7')],{type:'restore'}]],
  ['剔除全部视频，保留商品卡',false,{cost:30,roi:2},['daily'],v=>[weak(v),{type:'clear'}]]
].map(([name,enabled,values,clocks,compose])=>({name,enabled,values,clocks,compose}));

export function starterDrafts(){
  return starterTemplates.map(t=>({enabled:t.enabled,values:{...t.values},when:t.clocks[0]}));
}
export function changeBreakEven(drafts,roi){
  if(!Number.isFinite(roi)||roi<=0)return '请填写大于 0 的保本 ROI。';
  drafts.forEach(({values},i)=>{
    if('roi' in values)values.roi=Math.round(roi*(i===3?1.5:1)*10)/10;
  });
  return '';
}
export function buildStarters(drafts){
  const rules=[];
  for(const [i,d] of drafts.entries()){
    if(!d.enabled)continue;
    const t=starterTemplates[i];
    const issue=message=>({error:t.name+' · '+message});
    if(!t.clocks.includes(d.when))return issue('请选择频率。');
    if(Object.keys(t.values).some(k=>!Number.isFinite(d.values[k])||
      ['keep','usage','orders','percent'].includes(k)&&!Number.isInteger(d.values[k])))return issue('请核对各项数值，比例和条数使用整数。');
    const r=rule(t.name,...t.compose(d.values),schedule(d.when));
    const error=ruleError(r);
    if(error)return issue(error);
    rules.push(r);
  }
  return rules.length?{rules}:{error:'请至少勾选一条新手模板。'};
}

export const generatorInputs={
  roi:{initial:50,min:20,roi:2,cost:30,usage:80,step:20,max:300},
  cpa:{initial:100,min:20,cpa:20,good:10,scale:500}
};
export const generatorFields={initial:'每天初始日预算',min:'最低日预算',roi:'保本 ROI',cost:'止损花费',
  usage:'预算消耗率（%）',step:'每次加预算',max:'最高日预算',cpa:'可接受的单笔成本',good:'放量的单笔成本',scale:'放量时日预算'};
export function generateRules(key,v){
  if(!['roi','cpa'].includes(key)||!v)return {error:'请选择生成方案。'};
  for(const field of Object.keys(generatorInputs[key])){
    const n=v[field];
    if(field==='roi'?!validRoi(n):field==='usage'?(!Number.isInteger(n)||n<10||n>100):!validMoney(n))
      return {error:'请核对'+generatorFields[field]+(field==='usage'?'，填写 10～100 之间的整数。':field==='roi'?'，0.1～1000，最多一位小数。':'，0.01～10000000，最多两位小数。')};
  }
  if(v.min>v.initial||v.initial>(key==='roi'?v.max:v.scale))
    return {error:'初始日预算须介于最低预算和放量上限之间。'};
  if(key==='cpa'&&v.good>=v.cpa)return {error:'放量成本须低于可接受的单笔成本。'};
  const rules=[rule('每天恢复初始预算',[],fixed(v.initial),clock('at',0)),
    rule('今日无订单先降预算',noOrders(key==='roi'?v.cost:v.cpa),fixed(v.min))];
  if(key==='roi'){
    rules.push(rule('有订单但 ROI 未保本，收紧预算',[cond('cost','gte',v.cost),cond('orders','gte',1),cond('roi','lt',v.roi)],
      fixed(v.min),clock('interval',60)));
    rules.push(rule('ROI 达标后增加预算',strong(v),more(v.step,v.max),clock('interval',30)));
  }else{
    rules.push(rule('单笔成本偏高时收紧预算',[cond('costPerOrder','gt',v.cpa)],fixed(v.min),clock('interval',60)));
    rules.push(rule('单笔成本达标后放量',[cond('orders','gte',1),cond('costPerOrder','lt',v.good)],fixed(v.scale),clock('interval',30)));
  }
  const error=rules.map(ruleError).find(Boolean);
  return error?{error}:{rules};
}

export function quickDrafts(){
  return [
    rule('无订单且花费达标，关闭计划',noOrders(20),{type:'pause'}),
    rule('单笔成本偏高，收紧预算',[cond('costPerOrder','gt',20)],fixed(20),clock('interval',60)),
    rule('单笔成本达标，放量',[cond('orders','gte',1),cond('costPerOrder','lt',10)],fixed(500),clock('interval',30)),
    rule('按今天花费限制预算',[cond('costPerOrder','gte',15)],{type:'fromCost',value:2,min:20,max:500},clock('once')),
    rule('预算快用完且 ROI 达标，加预算',strong({usage:80,roi:3}),more(50,500),clock('interval',60)),
    rule('近三天 ROI 偏低，收紧预算',[cond('roi','lt',1.5,'3'),cond('cost','gte',30,'3')],{type:'cut',value:20,unit:'percent',min:20}),
    rule('每日零点恢复预算',[],fixed(100),clock('at',0))
  ];
}
