import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendFlashSaleNameSuffix,flashSaleSplitRetry,loadFlashSaleOccupancy,planFlashSaleWindows,readFlashSaleOccupancy,runFlashSaleBatch} from '../src/flash-sale-task.js';
import {defaultFlashSchedule,flashRenewWindow,flashScheduleKeys,storedFlashSchedule,flashScheduleReminder,mergeCreatedFlashPeriods,readFlashSchedule,shouldRefreshFlashSchedule} from '../src/flash-sale-schedule.js';

test('keep a saved renewal in place and pause if a second record appears before the locked read',async()=>{
  const keys=flashScheduleKeys({sellerId:'123',region:'TH'}),[current,legacy]=keys;
  const data={},read=async()=>data;
  assert.equal((await storedFlashSchedule(keys,read)).key,'xg-flash-sale-schedule:v1:123|TH');
  data[legacy]={autoRenew:{enabled:true,config:{titlePrefix:'五月专场'}}};
  assert.deepEqual(await storedFlashSchedule(keys,read),{key:legacy,stored:data[legacy]});
  await assert.rejects(storedFlashSchedule(keys,read,current),/排期记录冲突/);
  data[current]={autoRenew:{enabled:true}};
  await assert.rejects(storedFlashSchedule(keys,read),/排期记录冲突/);
  await assert.rejects(storedFlashSchedule(keys,read,legacy),/排期记录冲突/);
});

test('confirmed creation extends a refreshed list that has not returned the new activity yet',async()=>{
  const schedule=await readFlashSchedule(async(_page,status)=>({
    promotions:status===2?[{id:'1',start:900,end:2000,status:2}]:[],total:status===2?1:0
  }),null,1000);
  const merged=mergeCreatedFlashPeriods(schedule,[[2060,3000],[2060,3000],[3900,3800]],1000);
  assert.deepEqual(merged.intervals,[[900,3000]]);
  assert.deepEqual(schedule.intervals,[[900,2000]]);
  assert.equal(merged.ongoingCount,1);
  assert.equal(merged.upcomingCount,0);
});

test('automatic schedule refresh follows the source time boundaries',()=>{
  const snapshot={syncedAt:1000,intervals:[[900,1500],[6001,9000]]};
  assert.equal(shouldRefreshFlashSchedule(snapshot,1599),false);
  assert.equal(shouldRefreshFlashSchedule(snapshot,1600),true);
  assert.equal(shouldRefreshFlashSchedule({...snapshot,syncedAt:1600},2200),false);
  assert.equal(shouldRefreshFlashSchedule({syncedAt:1000,intervals:[[900,6400]]},2200),true);
  assert.equal(shouldRefreshFlashSchedule({...snapshot,intervals:[]},22600),true);
});

const ids=['9007199254740993123','9007199254740993124','9007199254740993125'];
const products=ids.map((id,index)=>({product_id:id,flash_sale_price:'0',skus:[{sku_id:`${id}1`,product_id:id,
  flash_sale_price:`${index+1}.25`,total_purchase_limit:{limit_dimension:100,purchase_max_quantity:3}}]}));
const options={name:'模拟活动',start:1800000000,end:1800014340,products,expected:{sellerId:'123',region:'DE'}};
const config={timeType:'hours',hours:'4'};
const failed=(message,affected=ids,code=123)=>({status:'failed',code,message,details:affected.map(id=>({id,message:`明细 ${id}`}))});
const overlap=(affected=ids)=>failed('平台活动冲突',affected,17003212);
const created={status:'created',id:'9007199254740993999'};
async function sequence(responses,{settings=config,request=options,...hooks}={}){
  const calls=[];
  const result=await runFlashSaleBatch(request,settings,{wait:async()=>{},create:async value=>{
    calls.push(structuredClone(value));
    assert.ok(responses.length,'Unexpected retry');
    return responses.shift();
  },...hooks});
  return {calls,result};
}

test('price failure excludes whole products once and preserves exact SKU prices, limits and IDs',async()=>{
  const original=structuredClone(options),observed=[];
  const {calls,result}=await sequence([failed('product abnormal',[ids[0]]),created],{onAttempt:attempt=>observed.push(attempt)});
  assert.deepEqual(calls.map(call=>call.products.map(product=>product.product_id)),[ids,ids.slice(1)]);
  assert.deepEqual(calls[1],{...options,products:products.slice(1)});
  assert.deepEqual(result.excluded,[{id:ids[0],message:`明细 ${ids[0]}`,type:'price'}]);
  assert.equal(result.status,'created');assert.equal(result.id,created.id);
  assert.deepEqual(observed,result.attempts);assert.equal(observed.length,2);
  assert.deepEqual(options,original);
});

test('a second price failure does not discard more products or retry again',async()=>{
  const {calls,result}=await sequence([failed('product abnormal',[ids[0]]),failed('product abnormal',[ids[1]]),created]);
  assert.equal(calls.length,2);assert.equal(result.status,'failed');
  assert.deepEqual(result.excluded.map(item=>item.id),[ids[0]]);
});

test('all abnormal products finish without submitting an empty group',async()=>{
  const {calls,result}=await sequence([failed('product abnormal')]);
  assert.equal(calls.length,1);assert.equal(result.status,'failed');
  assert.equal(result.excluded.length,3);assert.match(result.message,/所有商品价格异常/);
});

test('incomplete, rounded and foreign failed IDs never drive automatic writes',async()=>{
  for(const details of [undefined,[],[{id:''}],[{id:Number(ids[0])}],[{id:'999'}],[{id:ids[0]},{id:'999'}]]){
    const response={...overlap(),details};
    const {calls,result}=await sequence([response]);
    assert.equal(calls.length,1);assert.equal(result.status,'failed');assert.equal(result.excluded.length,0);
    assert.match(result.recoveryMessage,/明细不完整/);
  }
});

test('repeated partial conflicts exclude only identified products until a successful remainder',async()=>{
  const {calls,result}=await sequence([overlap([ids[0]]),overlap([ids[1]]),created]);
  assert.deepEqual(calls.map(call=>call.products.map(product=>product.product_id)),[ids,ids.slice(1),ids.slice(2)]);
  assert.ok(calls.every(call=>call.start===options.start&&call.end===options.end));
  assert.deepEqual(result.excluded.map(item=>[item.id,item.type]),[[ids[0],'conflict'],[ids[1],'conflict']]);
  assert.equal(result.delayCount,0);
});

test('conflict exclusion sets the same retry flag as price exclusion in the original',async()=>{
  const {calls,result}=await sequence([overlap([ids[0]]),failed('product abnormal',[ids[1]]),created]);
  assert.equal(calls.length,2);assert.equal(result.status,'failed');
  assert.deepEqual(result.excluded.map(item=>item.id),[ids[0]]);
});

test('Aurora v3.3.2 skips all-product conflicts in the original interval',async()=>{
  const {calls,result}=await sequence([overlap()]);
  assert.deepEqual(calls,[options]);
  assert.equal(result.start,options.start);assert.equal(result.end,options.end);
  assert.equal(result.name,options.name);assert.equal(result.status,'skipped');assert.equal(result.code,17003212);
});

test('a price exclusion is retained when the remainder is skipped for a slot conflict',async()=>{
  const {calls,result}=await sequence([failed('product abnormal',[ids[0]]),overlap(ids.slice(1))]);
  assert.equal(calls.length,2);assert.equal(calls[1].start,options.start);
  assert.equal(result.status,'skipped');
  assert.deepEqual(result.excluded.map(item=>item.id),ids.slice(0,1));
});

test('custom windows exclude partial conflicts but never shift all-conflict remainders',async()=>{
  const {calls,result}=await sequence([overlap([ids[0]]),overlap(ids.slice(1))],{settings:{timeType:'custom',hours:4}});
  assert.equal(calls.length,2);assert.ok(calls.every(call=>call.start===options.start));
  assert.equal(result.status,'skipped');assert.equal(result.delayCount,0);
  assert.deepEqual(result.excluded.map(item=>item.id),[ids[0]]);
});

test('original Chinese conflict text triggers recovery and similar price text does not',async()=>{
  const {calls,result}=await sequence([failed('商品已在所选时段内报名参加其他促销活动',[ids[0]],999),created]);
  assert.equal(calls.length,2);assert.equal(result.status,'created');
  const price=await sequence([failed('product abnormal: details',[ids[0]])]);
  assert.equal(price.calls.length,1);
});

test('unknown outcomes, permission/verification stops and pending records are never retried',async()=>{
  for(const response of [{status:'unknown',message:'Bad Gateway',stop:true,pending:{name:'pending'}},
    {...overlap(),stop:true},{...failed('product abnormal',[ids[0]]),pending:{name:'pending'}},
    {status:'failed',code:17003134,message:'无创建新活动的权限',stop:true},
    {status:'failed',code:10000,message:'人工验证',stop:true}]){
    const {calls,result}=await sequence([response]);
    assert.equal(calls.length,1);assert.equal(result.status,response.status);
    assert.deepEqual(result.pending,response.pending);assert.equal(result.excluded.length,0);
  }
});

test('stop before a request or during retry wait never sends the next request',async()=>{
  let stop=true;
  const first=await sequence([],{shouldStop:()=>stop});
  assert.equal(first.calls.length,0);assert.equal(first.result.status,'stopped');assert.equal(first.result.attempts.length,0);
  stop=false;
  const second=await sequence([overlap([ids[0]]),created],{shouldStop:()=>stop,wait:async()=>{stop=true;}});
  assert.equal(second.calls.length,1);assert.equal(second.result.status,'stopped');assert.equal(second.result.stop,true);
  assert.equal(second.result.start,options.start);assert.equal(second.result.delayCount,0);
});

test('request exceptions propagate so the caller retains existing unknown/pending handling',async()=>{
  const error=Object.assign(new Error('RPC closed'),{outcomeUnknown:true});
  await assert.rejects(runFlashSaleBatch(options,config,{create:async()=>{throw error;}}),value=>value===error);
});

test('RPC failure after exclusion retains recovery history on the same error',async()=>{
  const error=Object.assign(new Error('RPC closed'),{outcomeUnknown:true});
  let count=0;
  await assert.rejects(runFlashSaleBatch(options,config,{wait:async()=>{},create:async()=>{
    count++;
    if(count===1)return failed('product abnormal',[ids[0]]);
    throw error;
  }}),value=>{
    assert.equal(value,error);
    const recovery=value.flashSaleRecovery;
    assert.deepEqual(recovery.excluded,[{id:ids[0],type:'price',message:`明细 ${ids[0]}`}]);
    assert.equal(recovery.delayCount,0);
    assert.equal(recovery.start,options.start);
    assert.equal(recovery.end,options.end);
    assert.equal(recovery.attempts.length,2);
    assert.equal(recovery.attempts.at(-1).status,'unknown');
    assert.equal(recovery.name,options.name);
    return true;
  });
  assert.equal(count,2);
});

test('only recognized transient or SKU-limit rejections split, never unknown writes',async()=>{
  const response={status:'failed',code:17003157,message:'line items maximum allowed is 2',details:[]};
  const {groups,afterTransientFailure}=flashSaleSplitRetry(response,products,0);
  assert.deepEqual(groups,[products.slice(0,2),products.slice(2)]);assert.equal(afterTransientFailure,false);
  assert.equal(flashSaleSplitRetry({...response,status:'unknown'},products,0),null);
  assert.equal(flashSaleSplitRetry(response,products,3),null);
  const {result}=await sequence([overlap()],{afterTransientFailure:true});
  assert.equal(result.status,'failed');assert.match(result.message,/可能已在上一次请求中创建成功/);
});

test('occupancy reads all abnormal records, normalizes millis and removes only slot conflicts',async()=>{
  const payload={[ids[0]]:{abnormal_infos:[{},{
    overlap_promotion_list:[{seller_promotion_infos:[
      {id:'10',name:'秒杀',promotion_detail_type:9,period:{start_time:options.start*1000,end_time:options.end*1000}},
      {id:'11',name:'折扣',promotion_detail_type:8,period:{start_time:options.start,end_time:options.end}}
    ]}]
  }]}};
  const requests=[];
  const readPage=async(page,window)=>{
    requests.push({page,window});
    if(page===2)throw new Error('第二页失败');
    return {total:2,occupancy:readFlashSaleOccupancy(payload)};
  };
  const {occupancy,error}=await loadFlashSaleOccupancy(options.start,options.end+30*86400,{readPage,pageSize:1});
  assert.equal(requests.length,4);assert.equal(error,'第二页失败');
  assert.equal(occupancy.get(ids[0]).length,1);
  const [busy,free]=planFlashSaleWindows([{start:options.start,end:options.end},{start:options.end+1,end:options.end+20}],products,2,occupancy);
  assert.deepEqual(busy.batches,[products.slice(1)]);assert.equal(busy.excluded[0].id,ids[0]);
  assert.deepEqual(free.batches,[products.slice(0,2),products.slice(2)]);
});

test('schedule reads ongoing and upcoming pages and reminds about continuous coverage',async()=>{
  const now=1800000000,requests=[];
  const snapshot=await readFlashSchedule(async(index,status)=>{
    requests.push([index,status]);
    return {total:1,promotions:[{id:String(status),status,promotionDetailType:9,
      start:status===2?now-3600:now+100,end:status===2?now+50:now+1800}]};
  },null,now);
  assert.deepEqual(requests,[[0,2],[0,3]]);
  assert.deepEqual(snapshot.intervals,[[now-3600,now+1800]]);
  const state={...defaultFlashSchedule,snapshot};
  assert.equal(flashScheduleReminder(state,now).kind,'ending');
  assert.equal(flashScheduleReminder({...state,dismissedEndAt:now+1800,dismissedAt:now},now),null);
  assert.equal(flashScheduleReminder({...state,dismissedEndAt:now+1800,dismissedAt:now},now+1199),null);
  assert.equal(flashScheduleReminder({...state,dismissedEndAt:now+1800,dismissedAt:now},now+1200).remaining,600);
  assert.equal(flashScheduleReminder(state,now+1801).kind,'ended');
});

test('automatic renewal waits for its trigger and models the 48-session capacity independently of the default hours',()=>{
  const now=1800000000,plan={enabled:true,renewHours:48,beforeHours:24,config:{hours:1}};
  assert.equal(flashRenewWindow(plan,{intervals:[[now-1,now+25*3600]]},now),null);
  assert.equal(flashRenewWindow(plan,{intervals:[[now-1,now+47*3600+600]]},now,{force:true}).count,0);
  assert.equal(flashRenewWindow(plan,{intervals:[]},now).count,48);
  assert.equal(flashRenewWindow({...plan,config:{hours:4}},{intervals:[]},now).count,12);
  assert.equal(flashRenewWindow({...plan,lastResult:'failed',lastAttemptAt:now-1799},{intervals:[]},now),null);
});

test('schedule reminders show the next activity and recent enabled renewal failures',()=>{
  const now=1800000000,end=now+1800,nextStart=now+3600;
  const autoRenew={enabled:true,lastResult:'failed',lastAttemptAt:now-300,lastMessage:'平台拒绝创建'};
  const state={...defaultFlashSchedule,autoRenew,snapshot:{intervals:[[now-100,end],[nextStart,nextStart+900]]}};
  assert.deepEqual(flashScheduleReminder(state,now),{kind:'ending',remaining:1800,end,nextStart,autoRenewFailure:'平台拒绝创建'});
  assert.deepEqual(flashScheduleReminder(state,end+1),{kind:'ended',remaining:0,end,nextStart,autoRenewFailure:'平台拒绝创建'});
  assert.equal(flashScheduleReminder({...state,autoRenew:{...autoRenew,enabled:false}},now).autoRenewFailure,undefined);
  assert.equal(flashScheduleReminder({...state,autoRenew:{...autoRenew,lastAttemptAt:now-21601}},now),null);
});

test('new promotion name suffix keeps UTF-16 title under 50 without cutting a surrogate pair',()=>{
  const title=appendFlashSaleNameSuffix('x'.repeat(43)+'🚀', 'abc12');
  assert.equal(title,'x'.repeat(43)+'-abc12');
  assert.equal(appendFlashSaleNameSuffix('准备 -（','abc12'),'准备-abc12');
});
