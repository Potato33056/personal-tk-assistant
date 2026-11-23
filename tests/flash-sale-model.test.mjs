import assert from 'node:assert/strict';
import {test} from 'node:test';
import {flashSaleSchedule} from '../src/flash-sale-model.js';

test('custom flash sale windows use the shop timezone and split after 72 hours',()=>{
  const now=Date.parse('2026-03-20T00:00:00Z')/1000;
  const schedule=flashSaleSchedule({timeType:'custom',start:'2026-03-27T10:00',end:'2026-03-31T10:00'},'Europe/Berlin',now);
  assert.equal(schedule.length,2);
  assert.equal(schedule[0].start,Date.parse('2026-03-27T09:00:00Z')/1000);
  assert.equal(schedule[1].start-schedule[0].start,259200);
  assert.equal(schedule[1].start-schedule[0].end,60);
  assert.equal(schedule[1].end,Date.parse('2026-03-31T08:00:00Z')/1000);
  assert.throws(()=>flashSaleSchedule({timeType:'custom',start:'2026-03-29T02:30',end:'2026-03-30T10:00'},'Europe/Berlin',now),/时区中无效/);
});
