import test from 'node:test';
import assert from 'node:assert/strict';
import {demoShops} from '../operations-service/web-demo.js';
import {violationAdvice} from '../operations-service/web-violation-advice.js';
import {canStartAppeal, operationsPending, operationsSnapshot, GROUP_RISK_LABEL} from '../src/operations-model.js';

const now=Date.parse('2026-12-17T09:00:00Z');
const stores=demoShops(now);
const rows=stores.flatMap(s=>s.snapshot.violations.records).sort((a,b)=>b.create_time-a.create_time);

test('125: all three example pages match the five visible guidance groups, subjects and case actions',()=>{
  // Public order. No use of the fixture's internal keys to obtain expectations.
  const groups={
    '履约与服务':[1,3,5,9,10,12,18,20,21,22,23,24,25,26,28,29,32,33,34],
    '商品信息与资质':[2,13,15,17,27,30,31,37,39],
    '账户合规':[6,7],
    '知识产权':[4,11,16,19,35,36,40,41,42],
    '商品安全与禁限售':[8,14,38]
  };
  const titles={
    '履约与服务':'整改履约与服务','商品信息与资质':'修改商品信息','账户合规':'核对官方要求',
    '知识产权':'准备材料申诉','商品安全与禁限售':'下架整改'
  };
  assert.equal(rows.length,42);
  assert.equal(new Set(rows.map(row=>row.label_code)).size,18);
  for(const [index,row] of rows.entries()){
    const n=index+1;
    const group=Object.keys(groups).find(key=>groups[key].includes(n));
    const guide=violationAdvice(row,now);
    assert.equal(guide?.group,group,String(n));
    const expected=[12,14,15].includes(n)?'等平台结果':[35,36,40,41].includes(n)?'核对官方要求':titles[group];
    assert.equal(guide.action,expected,String(n));
    assert.equal(guide.materials.length,3);
    assert.equal(row.sampleObject,['账户合规','履约与服务'].includes(group)?'店铺':'商品');
    if(row.appeal_status===3)assert.match(guide.summary,/申诉已成功/);
    if([4,5,6].includes(row.appeal_status))assert.match(guide.summary,/已关闭/);
  }
});

test('88 and 125: a source permission during review never offers another appeal or grows the deadline queue',()=>{
  const pending=operationsPending(stores,'violations',now);
  assert.equal(pending.length,12);
  assert.equal(pending.filter(p=>p.record.appeal_deadline<=now+3*86400000).length,4);
  const checked=rows.filter(r=>r.appeal_status===2);
  assert.equal(checked.length,3);
  for(const row of checked) {
    assert.equal(row.can_appeal,true);
    assert.equal(canStartAppeal(row),false);
    assert.match(violationAdvice(row,now).summary,/避免重复提交/);
    assert.ok(!pending.some(p=>p.record===row));
  }
});

test('125: unknown or conflicting labels and permissions never borrow a similar example',()=>{
  const item=rows[0];
  for(const patch of [
    {label_code:undefined,sampleLabel:item.label_code},{group_risk_l2:true},{label_code:'Service_Unseen'},
    {label_code:'constructor'},{label_code:'__proto__'},{appeal_status:8},{appeal_status:'01'},
    {appeal_status:[1]},{appeal_status:0},{appeal_status_label:'已过期'},
    {can_appeal:false},{can_appeal:undefined},{can_appeal:'false'},
    {appeal_deadline:undefined},{appeal_deadline:now},{appeal_deadline:Infinity}
  ])assert.equal(violationAdvice({...item,...patch},now),null);
  assert.equal(violationAdvice({...item,appeal_status:'1'},now).group,'履约与服务');
});

test('125 and 73: snapshot keeps 18 verified labels, omits sample fields, unknown labels, object IDs and raw seller data',()=>{
  const recent_records=[...rows,{...rows[0],label_code:'other-label'}].map(record=>({
    ...record,object_id:'object',object_type:1,raw_record:{hidden:true}
  }));
  const build=records=>operationsSnapshot({finishedAt:now,shop:{recent_records:records},
    readStatus:{violations:{complete:true},reviews:{complete:false},score:false,stats:false}});
  const snap=build(recent_records);
  const items=snap.violations.records;
  assert.doesNotMatch(JSON.stringify(snap),/sampleLabel|sampleObject|other-label|object_type|object_id|hidden|raw_record/);
  assert.deepEqual(build(items),snap);
  for(const [i,row] of rows.entries()){
    assert.deepEqual(violationAdvice(items[i],now),violationAdvice(row,now));
    if(row.label_code!==GROUP_RISK_LABEL)assert.equal(items[i].label_code,row.label_code);
  }
  assert.equal(items[6].group_risk_l2,true);
  assert.ok(!('label_code' in items[6]));
  assert.equal(violationAdvice(items.at(-1),now),null);
  assert.equal(violationAdvice({...items[6],appeal_status:2},now),null);
});
