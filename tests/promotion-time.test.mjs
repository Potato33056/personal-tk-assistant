import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {createFlashSaleTimeline,flashSaleTimelineWindow,prepareDiscountConfirmation,discountSchedule,validateDiscountPeriod} from '../src/flash-sale-model.js';

const instant=value=>Date.parse(value)/1000;
const zone='Asia/Bangkok';

test('custom flash periods resolve after a long confirmation wait, then stay fixed for the task',()=>{
  let now=instant('2026-11-25T03:00:00Z');
  const config={timeType:'custom',start:'2026-11-25T10:05:00',end:'2026-11-29T10:00:00'};
  const preview=createFlashSaleTimeline(config,zone,now);
  now+=3600; // User spends an hour in the original confirmation modal.
  const task=createFlashSaleTimeline(config,zone,now);
  assert.equal(flashSaleTimelineWindow(preview,0,now).start,instant('2026-11-25T03:05:00Z'));
  const first=flashSaleTimelineWindow(task,0,now);
  assert.equal(first.start,now+60);
  now+=7200; // Product batches and their pacing do not rebase custom windows.
  assert.deepEqual(flashSaleTimelineWindow(task,0,now),first);
  const second=flashSaleTimelineWindow(task,1,now);
  assert.equal(second.start-first.start,259200);
  assert.equal(second.start-first.end,60);
  assert.equal(second.end,instant('2026-11-29T03:00:00Z'));
  assert.equal(config.start,'2026-11-25T10:05:00');
  assert.equal(flashSaleTimelineWindow(createFlashSaleTimeline(config,zone,now+.75),0).start,Math.floor(now)+60);
});

test('hour extensions sample each outer activity clock and share one period across its batches',()=>{
  let now=instant('2026-11-25T03:00:00Z');
  const timeline=createFlashSaleTimeline({timeType:'hours',hours:1,extensionCount:2},zone,now);
  now+=5400;
  const first=flashSaleTimelineWindow(timeline,0,now);
  assert.equal(first.start,now+600);
  const batchPeriods=Array.from({length:3},()=>first); // The outer loop owns its window.
  now+=1200;
  const second=flashSaleTimelineWindow(timeline,1,now);
  assert.equal(second.start,now+600+3600);
  assert.equal(second.start-first.start,4800);
  assert.equal(second.end-second.start,3540);
  assert.ok(batchPeriods.every(slot=>slot.start===first.start));
  now+=1800;
  assert.equal(flashSaleTimelineWindow(timeline,2,now).start,now+600+7200);
});

test('discount normalizes expired start before confirmation and resolves again at each send without mutating the confirmed draft',()=>{
  let now=instant('2026-11-25T03:00:00Z');
  const initial={start:'2026-11-25T09:00:00',end:'2026-11-26T10:00:00',lowestSkuDiscount:20};
  const prepared=prepareDiscountConfirmation(initial,zone,now);
  assert.equal(prepared.config.start,'2026-11-25T10:01:00');
  assert.deepEqual(discountSchedule(prepared.config,zone,now),prepared.schedule);
  assert.equal(prepared.config.lowestSkuDiscount,20);
  assert.equal(initial.start,'2026-11-25T09:00:00');
  now+=3600;
  const first=discountSchedule(prepared.config,zone,now)[0];
  assert.equal(first.start,now+60);
  now+=900;
  const next=discountSchedule(prepared.config,zone,now)[0];
  assert.equal(next.start,now+60);
  assert.equal(next.end,prepared.schedule[0].end);
  assert.equal(prepared.config.start,'2026-11-25T10:01:00');
});

test('periods retain original expiry boundaries when confirmation outlasts the end',()=>{
  const start=instant('2026-11-25T03:00:00Z');
  const period={start:'2026-11-25T10:05:00',end:'2026-11-25T11:00:00'};
  assert.throws(()=>createFlashSaleTimeline({...period,timeType:'custom'},zone,start+7200),/结束时间应晚于开始时间/);
  const confirmed=prepareDiscountConfirmation(period,zone,start);
  assert.throws(()=>discountSchedule(confirmed.config,zone,start+3540),/长于 10 分钟/);
  assert.equal(discountSchedule({...period,start:'2026-11-25T10:00:00'},zone,start+.75)[0].start,start+60);
});

test('discount time resolution agrees with the isolated original owner before and after confirmation waits',sourceOnly,()=>{
  const original={};
  const factory=vm.runInNewContext(readSourceReference('modules/6b8a6eb7e306ce97f7f7.js'),{a3_0x147ff1(){}},{timeout:1000});
  factory(name=>{
    if(name.includes('esmodule-helpers'))return {defineInteropFlag(){},interopDefault:value=>({default:value}),export(target,key,getter){Object.defineProperty(target,key,{get:getter});}};
    if(name==='~common/promotionTime')return {normalizePromotionTimezoneName:value=>value,parsePromotionTime:value=>({unix:()=>instant(value+'Z')})};
    if(name==='~common/tiktokProductData')return {validateProductDiscountPeriod:validateDiscountPeriod};
    return {};
  },{},original);
  const period={start:'2026-11-25T03:05:00',end:'2026-11-26T03:00:00'};
  for(const now of [instant('2026-11-25T03:00:00Z'),instant('2026-11-25T03:05:00Z'),instant('2026-11-25T04:00:00Z')+.75]){
    const actual=discountSchedule(period,'UTC',now)[0];
    const expected=original.resolveProductDiscountPeriod([period.start,period.end],'UTC',now);
    assert.equal(actual.start,expected.startTime);
    assert.equal(actual.end,expected.endTime);
  }
});
