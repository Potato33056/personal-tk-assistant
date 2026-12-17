import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {mockAdChanges} from '../operations-service/advertising-changes.mjs';
import {initialCampaigns,advertisingReport} from '../operations-service/advertising-samples.mjs';
import {batchDraft,editValue,skipPlan,readBatchResult,readAdjustments} from '../operations-service/web-ad-batch-model.js';
import {identity} from '../operations-service/web-ad-model.js';

const now=Date.UTC(2026,11,15);
const setup=()=>{
  const plans=initialCampaigns(now);
  return {plans,...mockAdChanges(plans)};
};
function row(p,value) {return {account:p.account,id:p.id,revision:p.revision,value};}
const change=(action,...rows)=>({id:randomUUID(),action,rows});
test('184: numeric edits respect decimal places and require a finite positive value',()=>{
  for(const bad of ['1.01','1e1','0','-1',0,-1,null,false,{},[],NaN,Infinity,' ','1,000','0x10','+1','1.0001','99.99']){
    assert.equal(editValue('target',bad),null);
  }
  for(const bad of ['1.101','-0.01',false,{},NaN,null,'1e4',Number.MAX_VALUE])assert.equal(editValue('budget',bad),null);
  for(const [raw,value] of [['.1',.1],['12.30',12.3],[' 001.000 ',1],[5,5]])assert.equal(editValue('target',raw),value);
  for(const [raw,value] of [['.01',.01],['12.30',12.3],['1.00',1],[5.99,5.99]])assert.equal(editValue('budget',raw),value);
});
test('184: skip unchanged, unread details, non-ROI and toggle-only rows by operation',()=>{
  const {plans}=setup();
  const draft=batchDraft(plans,'target',new Map(plans.map(p=>[identity(p),2.8])));
  assert.equal(draft.error,'');
  assert.equal(draft.skips.get('8101/11001'),'与当前值相同');
  assert.equal(draft.skips.get('8101/11003'),'不是按 ROI 出价');
  assert.equal(draft.skips.get('8101/11005'),'只能开关');
  assert.equal(draft.skips.get('8101/11007'),'计划详情没读到');
  assert.equal(draft.skips.size+draft.rows.length,plans.length);
  assert.equal(skipPlan(plans[2],'budget'),'');
  assert.equal(skipPlan(plans[6],'disable'),'');
  assert.equal(skipPlan(plans[6],'enable'),'已经开着');
  assert.equal(skipPlan(plans[2],'disable'),'已经关了');
  assert.equal(skipPlan(plans[4],'enable'),'');
  const invalid=batchDraft([plans[0]],'budget',new Map([['8101/11001',-1]]));
  assert.deepEqual(invalid.invalid,['8101/11001']);
  assert.equal(invalid.rows.length,0);
  assert.ok(invalid.error);
});
test('184: amounts are scoped by both IDs and are independent of reports and historical dates',()=>{
  const {plans,apply}=setup();
  const prev=advertisingReport(plans,{account:'',period:'14'},now);
  const cmd=change('budget',row(plans[0],121.25),row(plans[13],999.85));
  const result=readBatchResult(apply(cmd,now+12000),cmd.id,cmd);
  assert.deepEqual(result.rows.map(r=>r.outcome),['changed','changed']);
  assert.equal(plans[0].budget,121.25);
  assert.equal(plans[13].budget,999.85);
  assert.equal(plans[9].budget,145);
  assert.equal(plans[0].revision,2);
  assert.equal(plans[0].syncedAt,now+12000);
  const after=advertisingReport(plans,{account:'',period:'14'},now);
  assert.deepEqual(prev.summary,after.summary);
  assert.deepEqual(prev.days,after.days);
  assert.deepEqual(prev.other,after.other);
});
test('184: backend ignores client attempts to change non-ROI or toggle-only rows, accepts valid neighbors',()=>{
  const {plans,apply}=setup();
  const input=change('target',...[2,4,6,9].map(i=>row(plans[i],2.1)));
  const result=apply(input,now);
  assert.deepEqual(result.rows.map(r=>r.outcome),['skipped','skipped','skipped','changed']);
  assert.equal(plans[2].target,null);
  assert.equal(plans[4].target,3.6);
  assert.equal(plans[9].target,2.1);
  assert.equal(plans[6].revision,1);
  const accepted=apply(change('disable',row(plans[6],false),row(plans[2],false)),now);
  assert.deepEqual(accepted.rows.map(r=>r.outcome),['changed','skipped']);
  assert.equal(plans[6].enabled,false);
  assert.equal(apply(change('enable',row(plans[6],true)),now).rows[0].outcome,'changed');
  assert.equal(plans[6].enabled,true);
});
test('184: batch cap 50, duplicate, irrelevant or malformed entries cannot partially write',()=>{
  const base=initialCampaigns(now)[0];
  const plans=Array.from({length:51},(_,i)=>({...base,id:String(i+1)}));
  const {apply}=mockAdChanges(plans);
  const draft=batchDraft(plans,'disable',new Map());
  assert.match(draft.error,/50/);
  const bad=[
    change('disable',...draft.rows),change('disable'),change('disable',draft.rows[0],draft.rows[0]),
    change('disable',draft.rows[0],row(plans[1],true)),change('enable',row(plans[0],1)),
    change('disable',{...draft.rows[0],revision:0}),change('delete',draft.rows[0]),
    change('budget',row(plans[0],5),row(plans[1],null)),change('budget',row(plans[0],'5.01')),
    change('target',row(plans[0],1.22)),change('enable',{...row(plans[0],true),enabled:false}),
    {...change('disable',draft.rows[0]),id:'fake'},null,{},change(['target'],row(plans[0],1.2))
  ];
  for(const input of bad)assert.throws(()=>apply(input,now),{status:400});
  assert.equal(plans.every(p=>p.revision===1),true);
  assert.equal(apply(change('disable',...draft.rows.slice(0,50)),now).rows.length,50);
  assert.equal(plans.filter(p=>p.enabled).length,1);
});
test('184/193: stale and missing targets are distinct from success, repeated or conflicting tokens never replay',()=>{
  const {plans,apply,review}=setup();
  const a=change('budget',row(plans[0],234.56),row(plans[9],220),{...row(plans[2],10),id:'99999'});
  apply(change('disable',row(plans[0],false)),now);
  const reply=apply(a,now+30000);
  assert.deepEqual(reply.rows.map(r=>r.outcome),['failed','changed','failed']);
  assert.match(reply.rows[0].reason,/刷新/);
  assert.equal(plans[0].budget,120);
  assert.equal(plans[9].revision,2);
  assert.deepEqual(readBatchResult(review({id:a.id}),a.id,a),reply);
  assert.deepEqual(apply(a,now+60000),reply);
  assert.equal(plans[9].revision,2);
  assert.equal(plans[9].syncedAt,now+30000);
  assert.throws(()=>apply({...a,rows:a.rows.slice(0,1)},now),{status:409});
  assert.throws(()=>review({id:a.id,rows:[]}),{status:400});
});
test('184/193: adjustment history keeps actual values on skips, stale plans and lost receipts',()=>{
  const {plans,apply,review,history}=setup(),account='8101';
  const permissions=new Set([account,'8102','8103']);
  const query={account,before:0};
  const planned=change('budget',row(plans[0],421),row(plans[1],60),row(plans[9],301),
    {...row(plans[0],411),id:'9999'});
  const disable=change('disable',row(plans[0],false));
  apply(disable,now);
  const receipt=apply(planned,now+1);
  const after=receipt.rows.map(r=>[r.before,r.after,r.outcome]);
  assert.deepEqual(after,[[120,120,'failed'],[60,60,'skipped'],[145,301,'changed'],[null,null,'failed']]);
  assert.deepEqual(history(query,permissions).rows.at(-1).after,false);
  receipt.rows.pop();
  assert.equal(review({id:planned.id}).rows.length,4);
  assert.equal(apply(planned,now+2).rows.length,4);
  assert.equal(history(query,permissions).rows.length,4);
  const record=history({...query,account:'8102'},permissions).rows[0];
  assert.ok(!JSON.stringify(record).includes(planned.id));
  record.before='changed by caller';
  assert.equal(history({...query,account:'8102'},permissions).rows[0].before,145);
  permissions.delete('8102');
  assert.throws(()=>history({...query,account:'8102'},permissions),{status:403});
  assert.equal(history({...query,account:''},permissions).rows.length,4);
  for(const bad of [{},null,{...query,before:-1},{...query,includeDisconnected:true},{...query,account:[]}])
    assert.throws(()=>history(bad,permissions),{status:400});
  const legacy=review({id:planned.id});
  delete legacy.stamp;
  for(const r of legacy.rows){delete r.before;delete r.after;delete r.currency;}
  assert.deepEqual(readBatchResult(legacy,planned.id,planned),legacy);
});

test('184/193: an intervening edit cannot duplicate older history pages or change their amounts',()=>{
  const {plans,apply,history}=setup(),p=plans[0],access=new Set([p.account]);
  const query={account:p.account,before:0},accounts=[{id:p.account,currency:'USD'}];
  for(let i=1;i<=41;i++)apply(change('budget',row(p,120+i)),now);
  const get=q=>readAdjustments(history(q,access),q,accounts);
  const first=get(query);
  apply(change('budget',row(p,900)),now+1);
  const second=get({...query,before:first.rows.at(-1).sequence});
  const last=get({...query,before:second.rows.at(-1).sequence});
  assert.deepEqual([first.more,second.more,last.more],[true,true,false]);
  assert.deepEqual([...first.rows,...second.rows,...last.rows].map(r=>r.after),Array.from({length:41},(_,i)=>161-i));
  assert.equal(get(query).rows[0].after,900);
  for(const change of [a=>a.rows[0].account='8103',a=>a.rows[0].currency='THB',a=>a.rows[0].after=0,
    a=>a.rows[0].before=true,a=>a.rows[1].sequence=a.rows[0].sequence,a=>a.rows[0].stamp=0,
    a=>a.rows[0].action='other',a=>a.rows.pop(),a=>a.sample=false]){
    const bad=structuredClone(first);
    change(bad);
    assert.throws(()=>readAdjustments(bad,query,accounts),/核对/);
  }
});
test('184/193: reviewing a lost request fences any late write without resubmission',()=>{
  const {plans,apply,review}=setup();
  const input=change('disable',row(plans[0],false));
  const receipt=review({id:input.id});
  assert.equal(readBatchResult(receipt,input.id).state,'notApplied');
  assert.throws(()=>apply(input,now),{status:409});
  assert.equal(plans[0].enabled,true);
  assert.deepEqual(review({id:input.id}),receipt);
});
test('184/193: malformed, swapped, altered, truncated or unrelated replies remain unverified',()=>{
  const {plans,apply}=setup();
  const input=change('target',row(plans[0],1.2),row(plans[1],2.4));
  const reply=apply(input,now);
  for(const damage of [r=>r.rows.pop(),r=>r.rows.reverse(),r=>r.id=randomUUID(),r=>r.action='budget',
    r=>r.rows[0].value=7,r=>r.rows[1].outcome='pending',r=>r.rows[0].outcome='failed',
    r=>r.rows[1].account='999',r=>r.rows[1]=r.rows[0],r=>r.sample=false,
    r=>r.rows[0].after=99,r=>delete r.rows[0].before,r=>r.rows[0].currency='<b>' ]){
    const bad=structuredClone(reply);
    damage(bad);
    assert.throws(()=>readBatchResult(bad,input.id,input),/核对/);
  }
});
