import assert from 'node:assert/strict';
import vm from 'node:vm';
import {test} from 'node:test';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {renderPromotionCategory,renderPromotionExclusions} from '../src/promotion-filter-controls.js';
test('exclusion choices and selected types match the recovered original two-option normalizer',sourceOnly,()=>{
  const source=readSourceReference('modules/a5515a6e7f731bed0e9e.js'),start=source.indexOf('_0x3016cd = {'),end=source.indexOf('_0x28bed6 =',start);
  const original=vm.runInNewContext('(()=>{const _0x2abdbd=()=>{};let '+source.slice(start,end).trim().replace(/,$/,'')+';return {choices:_0x7d4970,normalize:_0x28414c};})()',{},{timeout:1000});
  assert.deepEqual(JSON.parse(JSON.stringify(original.choices)),[{value:11,label:'排除折扣活动'},{value:9,label:'排除秒杀活动'}]);
  for(const value of [[],[9,11],[11,11,'9',20,'invalid'],undefined]){
    const html=renderPromotionExclusions({value});
    const checked=[...html.matchAll(/value="(\d+)" data-promotion-exclusion-type checked/g)].map(match=>Number(match[1]));
    assert.deepEqual(checked,[11,9].filter(type=>JSON.parse(JSON.stringify(original.normalize(value))).includes(type)));
    assert.equal((html.match(/data-promotion-exclusion-type/g)||[]).length,2);
    assert.doesNotMatch(html,/不限|排除折扣和秒杀|完成|确认/);
  }
});
test('inline category is searchable and directly selectable with source changeOnSelect and clear semantics',sourceOnly,()=>{
  const source=readSourceReference('modules/a5515a6e7f731bed0e9e.js');
  const cascader=source.slice(source.indexOf('"aria-label": "商品类目"'),source.indexOf('value: _0x508285'));
  for(const property of ['showSearch: !0','changeOnSelect: !0','allowClear: !0'])assert.ok(cascader.includes(property));
  const html=renderPromotionCategory({categories:[{id:'1',label:'玩具',path:['1']},{id:'2',label:'玩具 / 模型',path:['1','2']}],value:'1'});
  assert.ok(html.includes('data-promotion-category-id="1"'));assert.ok(html.includes('data-promotion-category-id="2"'));
  assert.ok(html.includes('data-promotion-category-search'));assert.ok(html.includes('data-promotion-category-clear'));
  assert.doesNotMatch(html,/dialog|完成|确认/);assert.ok(html.includes('aria-selected="true"'));
});
