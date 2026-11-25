import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PROMOTION_RESULT_DISPLAY_LIMIT,promotionResultRecords,summarizePromotionTask} from '../src/promotion-results.js';

test('promotion progress counts all terminal results and keeps unknown separate from failed',()=>{
  const task={total:8,running:false,results:[{status:'created'},{status:'failed'},{status:'unknown'},{status:'stopped'}]};
  assert.deepEqual(summarizePromotionTask(task),{created:1,failed:1,unknown:1,stopped:1,total:8,
    processed:3,current:3,unsubmitted:5,percent:38,running:false,currentActivityName:''});
  assert.deepEqual(task.results.map(row=>row.status),['created','failed','unknown','stopped']);
});

test('live progress uses the actual started counter and name, never inventing the next activity from results',()=>{
  const task={total:4,running:true,current:2,currentActivityName:'当前正在请求的活动',results:[{status:'created',name:'已完成'}]};
  const summary=summarizePromotionTask(task);
  assert.equal(summary.processed,1);assert.equal(summary.current,2);assert.equal(summary.percent,50);
  assert.equal(summary.currentActivityName,'当前正在请求的活动');
  assert.equal(summarizePromotionTask({...task,running:false}).currentActivityName,'');
  assert.equal(summarizePromotionTask({total:4,running:true,results:task.results}).currentActivityName,'');
});

test('progress preserves the original fractional planned total independently from completed loop iterations',()=>{
  const task={total:2.5,current:1,running:true,results:[{status:'created'}]};
  const summary=summarizePromotionTask(task);
  assert.equal(summary.total,2.5);
  assert.equal(summary.unsubmitted,1.5);
  assert.equal(summary.percent,40);
  const completed=summarizePromotionTask({...task,current:3,running:false,results:Array.from({length:3},()=>({status:'created'}))});
  assert.equal(completed.total,2.5);
  assert.equal(completed.processed,3);
  assert.equal(completed.percent,120);
  assert.equal(completed.unsubmitted,0);
});

test('flash records classify only explicit price/conflict exclusions and successful delayed batches',()=>{
  const task={results:[
    {status:'created',name:'顺延成功',id:'9007199254740993001',start:200,end:300,delayCount:2,
      attempts:[{start:100,end:200},{start:150,end:250},{start:200,end:300}],
      excluded:[{id:'a',type:'price',message:'原价不合规则'},{id:'b',type:'conflict',message:'已参加促销'},{id:'c',type:'other'}]},
    {status:'failed',name:'顺延仍失败',start:400,end:500,delayCount:5,message:'冲突',details:[{id:'d',message:'不可推断为已排除'}]},
    {status:'unknown',name:'待核验',pending:{name:'待核验'}},
    {status:'stopped',name:'已停止'}
  ]};
  const before=JSON.stringify(task),records=promotionResultRecords(task);
  assert.equal(records.kind,'flash');
  assert.equal(records.created.records[0].id,'9007199254740993001');
  assert.equal(records.failed.count,1);assert.equal(records.uncertain.count,1);
  assert.deepEqual(records.priceExcluded.records,[{index:1,name:'顺延成功',id:'a',type:'price',message:'原价不合规则'}]);
  assert.deepEqual(records.conflictExcluded.records,[{index:1,name:'顺延成功',id:'b',type:'conflict',message:'已参加促销'}]);
  assert.deepEqual(records.delayed.records,[{index:1,name:'顺延成功',start:200,end:300,delayCount:2,originalStart:100,originalEnd:200}]);
  assert.equal('productCount' in records.delayed.records[0],false);
  assert.equal(JSON.stringify(task),before);
});

test('only the four original flash record categories use recent fifty; other results and counts stay complete',()=>{
  assert.equal(PROMOTION_RESULT_DISPLAY_LIMIT,50);
  const task={total:180,results:Array.from({length:60},(_,index)=>({status:'created',name:`成功${index}`,delayCount:1,start:index+100,end:index+101,
    excluded:[{type:'price',id:`价格${index}`},{type:'conflict',id:`冲突${index}`}]}))};
  task.results.push(...Array.from({length:60},(_,index)=>({status:'failed',name:`失败${index}`})));
  task.results.push(...Array.from({length:60},(_,index)=>({status:'unknown',name:`待确认${index}`})));
  const record=promotionResultRecords(task),summary=summarizePromotionTask(task);
  for(const group of ['failed','priceExcluded','conflictExcluded','delayed']){
    assert.equal(record[group].count,60);assert.equal(record[group].records.length,50);assert.equal(record[group].truncated,true);
  }
  for(const group of ['created','uncertain']){assert.equal(record[group].records.length,60);assert.equal(record[group].truncated,false);}
  assert.equal(record.created.records[0].name,'成功0');assert.equal(record.created.records.at(-1).name,'成功59');
  const discounts=promotionResultRecords({...task,discount:true});
  for(const group of ['created','failed','uncertain'])assert.equal(discounts[group].records.length,60);
  assert.equal(record.priceExcluded.records[0].id,'价格10');
  assert.equal(summary.processed,180);assert.equal(summary.created,60);assert.equal(summary.failed,60);assert.equal(summary.unknown,60);
  assert.equal(task.results.length,180);
});

test('discount records expose their own successes IDs/errors/uncertainties without flash recovery categories',()=>{
  const records=promotionResultRecords({discount:true,results:[{status:'created',id:'9007199254740993002',name:'折扣',delayCount:2,
    excluded:[{type:'price',id:'a'}]},{status:'failed',message:'错误'},{status:'unknown',message:'须核验'}]});
  assert.equal(records.kind,'discount');assert.equal(records.created.count,1);assert.equal(records.failed.count,1);assert.equal(records.uncertain.count,1);
  assert.equal(records.created.records[0].id,'9007199254740993002');
  assert.equal('priceExcluded' in records,false);assert.equal('conflictExcluded' in records,false);assert.equal('delayed' in records,false);
});

test('unknown/failed stopped task remains an unknown/failed task with unsubmitted remainder',()=>{
  const task={total:10,running:false,stop:true,results:[{status:'created'},{status:'unknown',stop:true,pending:{name:'核验'}}]};
  const summary=summarizePromotionTask(task);
  assert.equal(summary.unknown,1);assert.equal(summary.failed,0);assert.equal(summary.unsubmitted,8);
  assert.equal(promotionResultRecords(task).uncertain.records[0].pending.name,'核验');
  assert.deepEqual(summarizePromotionTask({total:0,results:[]}),{created:0,failed:0,unknown:0,stopped:0,total:0,
    processed:0,current:0,unsubmitted:0,percent:0,running:false,currentActivityName:''});
});
