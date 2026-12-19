import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initialCampaigns,advertisingReport} from '../operations-service/advertising-samples.mjs';
import {createAdStudio} from '../operations-service/advertising-studio.mjs';
import {createRuleSamples} from '../operations-service/advertising-rules.mjs';
import {simulateRules} from '../operations-service/advertising-rule-trial.mjs';
import {identity} from '../operations-service/web-ad-model.js';
import {groupError,freshGroup,ruleDraft,ruleClock,ruleCondition as c,ruleError,checkDirectory,groupPlans,
  describeAction,describeClock} from '../operations-service/web-rule-model.js';
import {buildStarters,starterDrafts,generateRules,generatorInputs,quickDrafts,changeBreakEven} from '../operations-service/web-rule-templates.js';

const now=Date.UTC(2026,11,16,6,0);
const conditions=()=>[c('cost','gte',0)];
const make=(action,where=conditions(),clock)=>ruleDraft('试跑规则',where,action,clock);
const reset=(value=150)=>make({type:'setBudget',value},[]);
const scoped=(rules,stores=[],plans=[])=>({...freshGroup(),name:'测试组',rules,scope:{stores,plans}});
function setup(){
  const plans=initialCampaigns(now),studio=createAdStudio(plans,now),svc=createRuleSamples(plans,studio,now);
  const data=()=>checkDirectory(svc.read({}));
  const stamp=()=>{const {version,snapshot}=data();return {version,snapshot};};
  const change=(action,group)=>({id:randomUUID(),action,group,...stamp()});
  const send=(action,group)=>svc.apply(change(action,group),now);
  const see=(group,time=now)=>svc.preview({group,...stamp()},time).rows;
  return {plans,studio,svc,data,stamp,change,send,see};
}
test('192: beginner templates preserve order, optional items, media guard and cohort clocks',()=>{
  const d=starterDrafts();
  assert.deepEqual(d.map(r=>r.enabled),[true,true,true,true,false,true,true,false,false]);
  assert.deepEqual(d.map(r=>r.when),['midnight','daily','hourly','hourly','daily','hourly','daily','daily','daily']);
  assert.equal(buildStarters(d).rules.length,6);
  d.forEach(r=>r.enabled=true);
  const {rules}=buildStarters(d);
  assert.deepEqual(rules.map(r=>r.action.type),['setBudget','setBudget','cut','raise','pause','remove','remove','restore','clear']);
  assert.ok(rules.every(r=>r.mode==='trial'));
  assert.deepEqual(rules[1].conditions,[c('cost','gte',30),c('orders','eq',0)]);
  assert.equal(rules[5].action.keep,3);
  assert.equal(rules[6].conditions[1].window,'3');
  assert.equal(rules[7].conditions[0].window,'7');
  assert.equal(rules[8].conditions[1].window,'today');
  assert.equal(describeClock(rules[0].clock),'每天 0 点');
});
test('192: changing the break-even line updates only related fields, independent copies and optional validation',()=>{
  const d=starterDrafts();
  d[2].values.percent=30;
  assert.equal(changeBreakEven(d,2.4),'');
  assert.deepEqual(d.filter(r=>'roi' in r.values).map(r=>r.values.roi),[2.4,3.6,2.4,2.4]);
  assert.equal(d[2].values.percent,30);
  assert.equal(starterDrafts()[2].values.roi,2);
  for(const bad of [0,-2,null,NaN,Infinity])assert.ok(changeBreakEven(d,bad));
  d[2].values.roi=2.8;
  d[5].values.keep=0.5;
  assert.ok(buildStarters(d).error);
  d[5].enabled=false;
  assert.equal(buildStarters(d).rules[2].conditions[1].value,2.8);
  d.forEach(v=>v.enabled=false);
  assert.ok(buildStarters(d).error);
});
test('192: CPA and ROI generators are separate from seven individual shortcuts',()=>{
  const roi=generateRules('roi',generatorInputs.roi).rules;
  const cpa=generateRules('cpa',generatorInputs.cpa).rules;
  for(const group of [roi,cpa]){
    assert.deepEqual(group.map(r=>r.clock.value),[0,null,60,30]);
    assert.deepEqual(group.map(r=>r.clock.type),['at','daily','interval','interval']);
    for(const r of group)assert.equal(ruleError(r),'');
  }
  assert.equal(roi[0].action.value,50);
  assert.equal(cpa[0].action.value,100);
  assert.equal(cpa[1].conditions[0].value,20);
  assert.deepEqual(cpa[3].conditions,[c('orders','gte',1),c('costPerOrder','lt',10)]);
  assert.deepEqual(roi[2].conditions,[c('cost','gte',30),c('orders','gte',1),c('roi','lt',2)]);
  assert.deepEqual(roi[3].action,{type:'raise',unit:'amount',value:20,max:300});
  for(const fields of [{min:51},{max:49},{roi:0.19},{step:0},{usage:101},{usage:9},{initial:3.345}])
    assert.ok(generateRules('roi',{...generatorInputs.roi,...fields}).error);
  for(const fields of [{min:101},{scale:99},{good:21}])
    assert.ok(generateRules('cpa',{...generatorInputs.cpa,...fields}).error);
  const shortcuts=quickDrafts();
  assert.equal(shortcuts.length,7);
  assert.ok(shortcuts.every(r=>!ruleError(r)));
  assert.equal(shortcuts[3].clock.type,'once');
  assert.equal(shortcuts[3].action.type,'fromCost');
  assert.equal(shortcuts[5].action.unit,'percent');
});
test('190: conditions require supported metrics, time windows, 0 to 5 predicates and a safe mode',()=>{
  assert.equal(ruleError(reset()),'');
  for(const row of [make({type:'pause'},[]),make({type:'enable'},[]),make({type:'clear'},[]),
    make({type:'clear'},[c('usage','gt',0)]),make({type:'setBudget',value:10},[],ruleClock('check')),
    make({type:'pause'},Array(6).fill(c('cost','gte',0))),
    ...[c('orders','gt',0.1),c('usage','gte',10,'3'),c('budget','lt',3,'7'),c('roi','xxx',1),c('x','gt',1),
      c('cost','gt',null),c('cost','gt',-1),{...c('roi','lt',1),other:0}].map(item=>make({type:'pause'},[item])),
    {...reset(),name:'a'.repeat(41)},{...reset(),mode:'execute'},{...reset(),request:'x'},null
  ])assert.ok(ruleError(row));
  assert.equal(ruleError(make({type:'pause'},Array(5).fill(c('cost','gte',0)))),'');
});
test('190: interval and clock bounds reject unverified frequencies and invalid time windows',()=>{
  const r=clock=>ruleError(make({type:'remove',keep:0},conditions(),clock));
  for(const n of [60,120,240,360,720])assert.equal(r(ruleClock('interval',n)),'');
  for(const n of [0,30,90,721])assert.ok(r(ruleClock('interval',n)));
  for(const z of [ruleClock('at',24),ruleClock('check'),ruleClock('once'),ruleClock('at',-1),
      {...ruleClock(),from:1,to:1},{...ruleClock(),from:4},{...ruleClock('at',0),from:0,to:24}])assert.ok(r(z));
  assert.equal(r({...ruleClock(),from:23,to:3}),'');
});
test('190: budget boundaries, ROI increments, ratio and retention precision are checked before preview',()=>{
  const cut={type:'cut',unit:'percent',value:99,min:1};
  const raise={type:'raise',unit:'percent',value:500,max:10000000};
  for(const action of [cut,raise,{type:'remove',keep:100},{type:'fromCost',value:0.1,min:1,max:2},
    {type:'raiseRoi',value:100,max:1000},{type:'cutRoi',value:0.1,min:0.1},{type:'setRoi',value:0.1}]){
    assert.equal(ruleError(make(action)),'');assert.ok(describeAction(action));
  }
  for(const action of [{...cut,value:100},{...raise,value:501},{...cut,min:0},{...raise,max:1.234},
    {type:'cutRoi',value:0.11,min:0.2},{type:'setRoi',value:1000.1},{type:'remove',keep:101},
    {type:'fromCost',value:2,min:3,max:2},{type:'fromCost',value:21,min:1,max:2},{type:'pause',execute:true},
    {type:'setBudget',value:0.001},{type:'__proto__'},{type:'execute'}])assert.ok(ruleError(make(action)));
});
test('190: account identity, shop ownership and promo-only explicit inclusion survive future plans',()=>{
  const {plans,data,send,see}=setup();
  const group=scoped([reset()],['s3']);
  const list=()=>see(group).map(r=>r.key);
  assert.deepEqual(list(),['8102/11001','8102/12002']);
  group.scope.plans.push('8102/12003');
  assert.deepEqual(list(),['8102/11001','8102/12002','8102/12003']);
  const {group:id}=send('save',group);
  plans.push({...plans[9],id:'17001',sample:'created'});
  assert.ok(list().includes('8102/17001'));
  const fallback={...scoped([]),rest:true};
  const directory=data();
  const remaining=groupPlans(fallback,directory.groups,directory).map(identity);
  assert.ok(!remaining.includes('8102/12003')&&!remaining.includes('8102/17001')&&remaining.includes('8101/11001'));
  const copy=send('duplicate',id);
  assert.deepEqual(data().groups.find(g=>g.id===copy.group).scope,{stores:[],plans:[]});
  send('delete',id);
  assert.ok(groupPlans(fallback,data().groups,data()).some(p=>p.id==='17001'));
});
test('190: invalid scope, duplicate selection, unassigned shop, other currency and mismatched campaign cannot slip through',()=>{
  const {data,see}=setup();
  for(const g of [scoped([],['s1','s1']),scoped([],['s1'],['8101/11001']),scoped([],['s6']),scoped([],['s7']),
    scoped([],['s4']),scoped([],[],['8102/12004']),scoped([],[],['8101/12002']),scoped([],[],['8103/13001']),
    {...scoped([],['s2']),rest:true},{...scoped([]),name:' '},{...scoped([]),id:'fake'}]){
    assert.ok(groupError(g,[],data()));assert.throws(()=>see(g),{status:400});
  }
});
test('191: matches use local dates and exact logical conjunction, zero is distinct from unavailable',()=>{
  const {see}=setup();
  const both=['8101/11001','8102/11001'];
  const result=see(scoped([make({type:'pause'})],[],both));
  assert.deepEqual(result.map(r=>r.state),['hit','hit']);
  assert.match(result[0].detail[0],/2026-12-15/);
  assert.match(result[1].detail[0],/2026-12-16/);
  const bounds=[['gt',120,false],['lt',120,false],['lte',120,true],['gte',120,true],['eq',120,true],['neq',120,false]];
  for(const [op,n,ok] of bounds){
    const rule=make({type:'pause'},[c('cost','gte',0,'yesterday'),c('budget',op,n)]);
    const [row]=see(scoped([rule],[],['8101/11001']));
    assert.equal(row.state,ok?'hit':'miss');
    assert.match(row.detail[0],/2026-12-14/);
  }
  const [unknown]=see(scoped([make({type:'pause'},[c('orders','eq',0)])],[],['8101/11009']));
  assert.equal(unknown.state,'unknown');
  const [missing]=see(scoped([make({type:'pause'},[c('cost','gt',999),c('budget','gt',500)])],[],['8101/11009']));
  assert.equal(missing.state,'miss');
});
test('191: only eligible plans are evaluated for each action, switch permissions separate from edits',()=>{
  const {see}=setup();
  const check=(action,key)=>see(scoped([make(action)],[],[key]))[0];
  assert.equal(check({type:'enable'},'8101/11001').excluded,true);
  assert.equal(check({type:'enable'},'8101/11003').state,'hit');
  assert.equal(check({type:'pause'},'8101/11003').excluded,true);
  assert.equal(check({type:'pause'},'8101/11006').state,'hit');
  assert.equal(check({type:'setBudget',value:500},'8101/11006').state,'skip');
  assert.equal(check({type:'pause'},'8101/11007').state,'failed');
  const missed=make({type:'setBudget',value:10},[c('orders','gt',1e6)]);
  assert.ok(see(scoped([missed],[],['8101/11006','8101/11007'])).every(r=>r.state==='miss'));
});
test('191: proposals respect limits without ever applying one projection to the next',()=>{
  const {plans,see}=setup(),prior=structuredClone(plans);
  const rows=see(scoped([
    {type:'raise',unit:'percent',value:50,max:170},{type:'cut',unit:'amount',value:40,min:5},
    {type:'raiseRoi',value:1,max:3},{type:'cutRoi',value:0.1,min:1.8},{type:'fromCost',value:1,min:50,max:80},
    {type:'raise',unit:'amount',value:10,max:105}
  ].map(a=>make(a)),[],['8101/11001']));
  assert.deepEqual(rows.map(r=>r.effect),['日预算 120 → 170 USD','日预算 120 → 80 USD','目标 ROI 2.8 → 3',
    '目标 ROI 2.8 → 2.7','日预算 120 → 50 USD',undefined]);
  assert.ok(rows.slice(0,5).every(r=>r.conflict));
  assert.deepEqual(rows.slice(0,5).map(r=>r.projected),[true,false,true,false,false]);
  assert.equal(rows[5].state,'skip');
  assert.deepEqual(plans,prior);
});
test('191: no history for previews or misses, trial logs survive deletion and exclude the historical example',()=>{
  const {plans,see,data,send,svc}=setup();
  const group=scoped([reset(),make({type:'pause'},[c('orders','gt',1e6)]),{...reset(300),mode:'off'}],['s1','s2']);
  const before=structuredClone(plans);
  const assessment=see(group);
  assert.deepEqual(data().logs,[]);
  assert.ok(assessment.some(r=>r.state==='miss'));
  const stored=send('save',group);
  const report=svc.addMembership(advertisingReport(plans,{account:'',period:'7'},now));
  assert.deepEqual(report.plans.find(p=>identity(p)==='8102/12004').ruleGroups,[]);
  assert.deepEqual(report.plans[0].ruleGroups,['测试组']);
  assert.deepEqual(data().logs,[]);
  const {count}=send('trial',stored.group);
  const {logs,example}=data();
  assert.equal(count,logs.length);
  assert.ok(logs.some(r=>r.state==='failed'&&r.reason));
  assert.ok(logs.every(r=>r.state!=='miss'&&!r.executed&&!r.excluded));
  assert.ok(example.executed&&example.example);
  send('delete',stored.group);
  assert.deepEqual(data().logs,logs);
  assert.deepEqual(plans,before);
});
test('191/193: rule display expiry at exactly 30 days leaves groups, pending fences and original receipts intact',()=>{
  const {svc,send,change,plans}=setup(),day=86400000;
  const before=structuredClone(plans);
  const saved=send('save',scoped([reset()],['s1']));
  const trial=change('trial',saved.group),receipt=svc.apply(trial,now);
  const late=change('trial',saved.group);
  assert.equal(svc.review({id:late.id}).state,'notApplied');
  const later=svc.apply(change('trial',saved.group),now+day);
  assert.ok(receipt.count>0&&later.count>0);
  assert.ok(svc.read({},now+29*day-1).example);
  assert.equal(svc.read({},now+29*day).example,null);
  assert.equal(svc.read({},now+30*day-1).logs.length,receipt.count+later.count);
  const atLimit=svc.read({},now+30*day);
  assert.equal(atLimit.logs.length,later.count);
  assert.ok(atLimit.logs.every(r=>r.run===later.id));
  svc.expire(now+31*day);
  assert.equal(svc.read({}).logs.length,0);
  assert.equal(svc.read({}).groups[0].id,saved.group);
  assert.deepEqual(svc.review({id:trial.id}),receipt);
  assert.deepEqual(svc.apply(trial,now+40*day),receipt);
  assert.throws(()=>svc.apply(late,now+40*day),{status:409});
  assert.equal(svc.read({}).logs.length,0);
  assert.deepEqual(plans,before);
});
test('191: removal limits never silently select a winner, only removed-by-rule entries qualify for restoration',()=>{
  const {see}=setup();
  const run=action=>see(scoped([make(action)],[],['8101/11001','8102/11001']));
  assert.equal(run({type:'remove',keep:0}).filter(r=>r.state==='hit').length,6);
  const trial=run({type:'remove',keep:1});
  assert.ok(trial.every(r=>r.state==='hit'&&r.conflict&&!r.executed));
  for(const key of ['8101/11001','8102/11001'])
    assert.deepEqual(trial.filter(r=>r.key===key).map(r=>r.projected),[true,true,false]);
  assert.ok(run({type:'remove',keep:3}).every(r=>r.state==='skip'));
  const restored=run({type:'restore'});
  assert.equal(restored.length,2);
  assert.equal(restored[0].state,'skip');
  assert.equal(restored[1].state,'hit');
  assert.equal(restored[1].key,'8102/11001');
  assert.ok(restored[1].video);
  assert.ok(run({type:'clear'}).every(r=>r.state==='unknown'));
});
const removal=(cost,keep)=>make({type:'remove',keep},[c('cost','eq',cost)]);
const videos=()=>['live','test','queued'].map((status,i)=>({id:String(i+1),status,cost:i+1}));
test('190/193: disjoint removals can jointly cross a keep limit in the preview and trial receipt',()=>{
  const {plans,studio,see,send,data}=setup();
  const materials=videos();
  studio.trialMaterials=()=>({mode:'auto',rows:materials});
  const before=structuredClone({plans,materials});
  const group=scoped([removal(1,2),removal(2,1),{...removal(3,2),mode:'off'},reset()],[],['8101/11001']);
  const preview=see(group).filter(row=>row.state==='hit');
  assert.deepEqual(preview.map(row=>Boolean(row.conflict)),[true,true,false]);
  assert.deepEqual(preview.map(row=>row.projected),[true,false,true]);
  assert.ok(preview.slice(0,2).every(r=>/2 条.*1 条.*至少保留 2 条/.test(r.reason)&&!r.executed));
  assert.equal(data().logs.length,0);
  const saved=send('save',group);
  const receipt=send('trial',saved.group);
  assert.equal(receipt.conflicts,2);
  assert.equal(receipt.projected,2);
  assert.deepEqual(data().logs.filter(r=>r.conflict).map(r=>r.video).sort(),['1','2']);
  assert.ok(data().logs.every(r=>!r.executed));
  assert.deepEqual({plans,materials},before);
});
test('190/193: count distinct in-flight video targets per advertiser, ignoring duplicates, restores and pending changes',()=>{
  const {plans,studio,see}=setup();
  const media=videos();
  studio.trialMaterials=plan=>({mode:'auto',rows:plan.account==='8101'?media:videos()});
  const group=rules=>scoped(rules,[],['8101/11001','8102/11001']);
  const hits=rules=>see(group(rules)).filter(r=>r.state==='hit');
  const pair=[removal(1,1),removal(2,1)];
  assert.equal(hits(pair).length,4);
  assert.ok(hits(pair).every(r=>!r.conflict));
  const repeated=hits([...pair,removal(1,1)]);
  assert.ok(repeated.filter(r=>r.video==='1').every(r=>r.conflict&&!r.reason.includes('至少保留')));
  assert.ok(repeated.filter(r=>r.video==='2').every(r=>!r.conflict));
  assert.equal(repeated.filter(r=>r.projected&&r.video==='1').length,2);
  assert.ok(hits([removal(1,3),removal(2,1)]).every(r=>r.conflict&&!r.projected));
  media.push({id:'4',status:'removed',removedByRule:true,cost:4});
  media[2].pending='remove';
  const checked=hits([...pair,make({type:'restore'})]);
  assert.deepEqual(checked.filter(r=>r.conflict).map(r=>r.key),['8101/11001','8101/11001']);
  assert.ok(checked.find(r=>r.video==='4'&&!r.conflict));
  const eligible=[plans[0]];
  const groups=pair.map(rule=>({group:scoped([rule]),eligible}));
  assert.equal(simulateRules(plans,studio,groups,now).filter(r=>r.conflict).length,2);
});
test('190/193: rules on a plan without video access report one skip before reading individual media',()=>{
  const {plans,studio,see,send,data}=setup();
  const before=structuredClone(plans);
  let reads=0;
  studio.trialMaterials=()=>{reads++;return {mode:'auto',rows:videos()};};
  const group=scoped([removal(999,0),make({type:'clear'}),make({type:'restore'})],[],['8101/11006']);
  const rows=see(group);
  assert.equal(reads,0);
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>r.state==='skip'&&!r.video&&r.reason.includes('管理权限')));
  assert.equal(data().logs.length,0);
  const saved=send('save',group);
  assert.equal(send('trial',saved.group).count,3);
  assert.equal(reads,0);
  assert.ok(data().logs.every(r=>r.state==='skip'&&!r.executed&&!r.title));
  assert.deepEqual(plans,before);
});
test('191: the all-video calculation never treats product card revenue as video revenue or adds ratios',()=>{
  const {plans}=setup();
  const eligible=[plans[0]];
  const studio={trialMaterials:()=>({mode:'auto',rows:[{id:'1',status:'live',cost:15,orders:2,revenue:30},
    {id:'2',status:'live',cost:35,orders:1,revenue:20}],card:{revenue:500,cost:10}})};
  const read=()=>simulateRules(plans,studio,[{eligible,group:scoped([make({type:'clear'},[c('roi','eq',1),c('orders','eq',3)])])}],now);
  assert.equal(read()[0].state,'hit');
  studio.trialMaterials=()=>({mode:'custom',rows:[]});
  assert.match(read()[0].reason,/手动/);
});
test('191: trial does not settle pending videos and a later manual removal drops the old rule marker',()=>{
  const {plans,studio,see,send}=setup();
  const p=plans[9],range={start:'2026-12-16',end:'2026-12-16'};
  const req={account:p.account,shop:p.shop,id:p.id};
  const change=(action,stamp,video)=>studio.apply({id:randomUUID(),action,rows:[{...req,revision:p.revision,videos:[video]}]},stamp);
  const vid=studio.trialMaterials(p,range,now).rows.find(r=>r.removedByRule).id;
  change('restore',now,vid);
  const before=structuredClone(plans);
  const group=scoped([make({type:'restore'})],[],[identity(p)]);
  const later=now+21*60000;
  assert.equal(see(group,later)[0].state,'skip');
  const stored=send('save',group);
  send('trial',stored.group);
  assert.deepEqual(plans,before);
  assert.equal(studio.trialMaterials(p,range,later).rows.find(r=>r.id===vid).pending,'restore');
  studio.settle(later);
  change('remove',later,vid);
  studio.settle(later+21*60000);
  assert.equal(see(group,later+21*60000)[0].state,'skip');
});
test('191/193: replay, late delivery, stale plans and stale groups reject duplicates safely',()=>{
  const {plans,data,svc,change}=setup();
  const save=change('save',scoped([reset()],['s1']));
  const {group}=svc.apply(save,now);
  const trial=change('trial',group);
  const first=svc.apply(trial,now),logs=data().logs;
  assert.deepEqual(svc.review({id:trial.id}),first);
  assert.deepEqual(svc.apply(trial,now+1),first);
  assert.throws(()=>svc.apply({...trial,action:'delete'},now),{status:409});
  assert.throws(()=>svc.apply({...trial,id:randomUUID()},now),{status:409});
  const late=change('trial',group);
  assert.equal(svc.review({id:late.id}).state,'notApplied');
  assert.throws(()=>svc.apply(late,now),{status:409});
  const next=change('trial',group);
  plans[0].revision++;
  assert.throws(()=>svc.apply(next,now),{status:409});
  assert.deepEqual(data().logs,logs);
});
test('190/193: sample-only entry points refuse hidden write paths, malformed commands and live modes',()=>{
  const {svc,see,data,send}=setup();
  assert.throws(()=>send('execute',''),{status:400});
  assert.throws(()=>send('trial',''),{status:400});
  assert.throws(()=>svc.read({all:true}),{status:400});
  assert.throws(()=>svc.review({id:''}),{status:400});
  for(const rule of [{...reset(),mode:'execute'},null,{...reset(),conditions:{}}]){
    assert.throws(()=>see(scoped([rule])),{status:400});
    assert.throws(()=>send('save',scoped([rule])),{status:400});
  }
  assert.equal(data().groups.length,0);
  assert.equal(data().logs.length,0);
});
