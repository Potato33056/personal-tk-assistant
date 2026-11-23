import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runFlashSaleBatch} from '../src/flash-sale-task.js';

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

test('all-product conflicts shift the full interval by configured hours without changing payloads',async()=>{
  const {calls,result}=await sequence([overlap(),overlap(),created]);
  assert.deepEqual(calls.map(call=>call.start),[options.start,options.start+14400,options.start+28800]);
  assert.deepEqual(calls.map(call=>call.end),[options.end,options.end+14400,options.end+28800]);
  assert.ok(calls.every(call=>JSON.stringify(call.products)===JSON.stringify(products)));
  assert.equal(result.start,options.start+28800);assert.equal(result.end,options.end+28800);
  assert.deepEqual(calls.map(call=>call.name),[options.name,`${options.name} · 顺延1`,`${options.name} · 顺延2`]);
  assert.equal(result.name,calls.at(-1).name);
  assert.equal(result.delayCount,2);assert.equal(result.excluded.length,0);assert.equal(result.status,'created');
});

test('a shift resets the price retry flag and keeps already excluded products excluded',async()=>{
  const {calls,result}=await sequence([failed('product abnormal',[ids[0]]),overlap(ids.slice(1)),failed('product abnormal',[ids[1]]),created]);
  assert.equal(calls.length,4);assert.equal(calls[2].start,options.start+14400);
  assert.deepEqual(calls[3].products.map(product=>product.product_id),[ids[2]]);
  assert.deepEqual(result.excluded.map(item=>item.id),ids.slice(0,2));
});

test('automatic delay has a five-shift cap and preserves the last platform failure',async()=>{
  const {calls,result}=await sequence(Array.from({length:6},()=>overlap()));
  assert.equal(calls.length,6);assert.equal(result.delayCount,5);assert.equal(result.code,17003212);
  assert.equal(result.status,'failed');assert.match(result.message,/已顺延5次/);
  assert.equal(result.start,options.start+5*14400);
});

test('custom windows exclude partial conflicts but never shift all-conflict remainders',async()=>{
  const {calls,result}=await sequence([overlap([ids[0]]),overlap(ids.slice(1))],{settings:{timeType:'custom',hours:4}});
  assert.equal(calls.length,2);assert.ok(calls.every(call=>call.start===options.start));
  assert.match(result.message,/指定时间模式不支持顺延/);assert.equal(result.delayCount,0);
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
  const second=await sequence([overlap(),created],{shouldStop:()=>stop,wait:async()=>{stop=true;}});
  assert.equal(second.calls.length,1);assert.equal(second.result.status,'stopped');assert.equal(second.result.stop,true);
  assert.equal(second.result.start,options.start);assert.equal(second.result.delayCount,0);
});

test('request exceptions propagate so the caller retains existing unknown/pending handling',async()=>{
  const error=Object.assign(new Error('RPC closed'),{outcomeUnknown:true});
  await assert.rejects(runFlashSaleBatch(options,config,{create:async()=>{throw error;}}),value=>value===error);
});

test('RPC failure after exclusion and delay retains recovery history on the same error',async()=>{
  const error=Object.assign(new Error('RPC closed'),{outcomeUnknown:true});
  let count=0;
  await assert.rejects(runFlashSaleBatch(options,config,{wait:async()=>{},create:async()=>{
    count++;
    if(count===1)return failed('product abnormal',[ids[0]]);
    if(count===2)return overlap(ids.slice(1));
    throw error;
  }}),value=>{
    assert.equal(value,error);
    const recovery=value.flashSaleRecovery;
    assert.deepEqual(recovery.excluded,[{id:ids[0],type:'price',message:`明细 ${ids[0]}`}]);
    assert.equal(recovery.delayCount,1);
    assert.equal(recovery.start,options.start+14400);
    assert.equal(recovery.end,options.end+14400);
    assert.equal(recovery.attempts.length,3);
    assert.equal(recovery.attempts.at(-1).status,'unknown');
    assert.match(recovery.name,/顺延1/);
    return true;
  });
  assert.equal(count,3);
});

test('shifted activity name uses the new actual window through the caller formatter',async()=>{
  const {calls,result}=await sequence([overlap(),created],{nameForWindow:({start})=>`活动-${start}`});
  assert.equal(calls[0].name,options.name);
  assert.equal(calls[1].name,`活动-${options.start+14400}`);
  assert.equal(result.name,calls[1].name);
});
