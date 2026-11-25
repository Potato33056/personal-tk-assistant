import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizePromotionNumber,stepPromotionNumber} from '../src/promotion-number.js';

test('manual decimal values are not forced onto a step grid or an implicit precision',()=>{
  assert.equal(normalizePromotionNumber('0.25',{min:0,max:89,step:0.1}),0.25);
  assert.equal(normalizePromotionNumber('0.005',{step:0.01}),0.005);
  assert.equal(normalizePromotionNumber('123456789012345.67'),123456789012345.67);
  assert.equal(normalizePromotionNumber('1.2345678901234567'),1.2345678901234567);
});

test('arrows add to the current value with exact decimal arithmetic rather than aligning to a grid',()=>{
  assert.equal(stepPromotionNumber('0.25',{step:0.1},1),0.35);
  assert.equal(stepPromotionNumber('0.005',{step:0.01},1),0.015);
  assert.equal(stepPromotionNumber('0.25',{step:0.1},-1),0.15);
  assert.equal(stepPromotionNumber('0.005',{step:0.01},'minus'),-0.005);
  assert.equal(stepPromotionNumber('0.3',{step:0.1},'ArrowDown'),0.2);
  let value=0;
  for(let index=0;index<100;index++)value=stepPromotionNumber(value,{step:0.01},1);
  assert.equal(value,1);
});

test('empty inputs remain empty until either arrow initializes at zero or the positive minimum',()=>{
  for(const value of ['', '   ',null,undefined]){
    assert.equal(normalizePromotionNumber(value,{min:10,max:2000,precision:0}),'');
    for(const direction of [1,-1]){
      assert.equal(stepPromotionNumber(value,{min:10,max:2000,precision:0},direction),10);
      assert.equal(stepPromotionNumber(value,{min:0,max:999},direction),0);
      assert.equal(stepPromotionNumber(value,{min:-5,max:5},direction),0);
    }
  }
  assert.equal(stepPromotionNumber('',{min:-10,max:-1}),-10);
  assert.equal(stepPromotionNumber('',{max:-1}),-1);
});

test('blur and step use configured bounds without inventing a number cap',()=>{
  assert.equal(normalizePromotionNumber(-1,{min:0,max:999}),0);
  assert.equal(normalizePromotionNumber(1001,{min:0,max:999}),999);
  assert.equal(stepPromotionNumber(998.8,{min:0,max:999,step:0.5}),999);
  assert.equal(stepPromotionNumber(0.2,{min:0,step:0.5},-1),0);
  assert.equal(stepPromotionNumber(100,{max:20,step:1},-1),20);
  assert.equal(normalizePromotionNumber('1e100'),1e100);
  assert.equal(stepPromotionNumber(1e100,{step:1e100}),2e100);
});

test('explicit precision zero rounds group size and discount purchase limits like the original decimal helper',()=>{
  assert.equal(normalizePromotionNumber('70.49',{min:10,max:2000,precision:0}),70);
  assert.equal(normalizePromotionNumber('70.5',{min:10,max:2000,precision:0}),71);
  assert.equal(normalizePromotionNumber('998.5',{min:0,max:999,precision:0}),999);
  assert.equal(normalizePromotionNumber('-2.5',{precision:0}),-3);
  assert.equal(normalizePromotionNumber('1.005',{precision:2}),1.01);
  assert.equal(normalizePromotionNumber('-1.005',{precision:2}),-1.01);
  assert.equal(normalizePromotionNumber('1.234999999999999999999',{precision:2}),1.23);
  assert.equal(normalizePromotionNumber('-1.234999999999999999999',{precision:2}),-1.23);
});

test('only explicit precision enables rounding and its effective width includes the literal step decimals',()=>{
  assert.equal(normalizePromotionNumber('0.125',{step:0.1}),0.125);
  assert.equal(normalizePromotionNumber('0.125',{step:0.1,precision:0}),0.1);
  assert.equal(normalizePromotionNumber('0.125',{step:0.01,precision:0}),0.13);
  assert.equal(stepPromotionNumber('0.25',{step:0.1,precision:0}),0.4);
  assert.equal(normalizePromotionNumber('1.125',{precision:2}),1.13);
});

test('finite number conversions include scientific notation without imposing a character whitelist',()=>{
  assert.equal(normalizePromotionNumber(' 1e-3 '),0.001);
  assert.equal(normalizePromotionNumber('+2.5'),2.5);
  assert.equal(normalizePromotionNumber('0x10'),16);
  assert.equal(stepPromotionNumber('5e-3',{step:1e-3}),0.006);
  for(const value of ['-', '.', 'not a number',NaN,Infinity,-Infinity,'1e999']){
    assert.equal(normalizePromotionNumber(value),'');
    assert.equal(stepPromotionNumber(value,{min:1,max:89}),1);
  }
});
