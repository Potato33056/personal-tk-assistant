import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {hasSourceReference,readSourceReference as text,sourceOnly} from './source-reference.mjs';

const schema=JSON.parse(fs.readFileSync(new URL('../src/original-ui.json',import.meta.url),'utf8'));

test('保留14个原业务菜单和分组',()=>{
  assert.equal(schema.menu.length,14);
  assert.equal(new Set(schema.menu.map(item=>item.id)).size,14);
  assert.deepEqual(schema.menu.map(item=>item.label),['商品管理','商品机会','采集管理','AI智能体','秒杀管理','商品折扣','扣分违规','差评管理','跨境热卖','销量榜单','汇率计算','跨境资源','插件配置','更新动态']);
  assert.deepEqual([...new Set(schema.menu.map(item=>item.group))],['核心功能','店铺管理','货盘中心','工具资源','配置信息']);
});

test('默认四指标顺序、23项选择和分组计数与原版一致',()=>{
  const page=schema.pages.products;
  assert.equal(page.metrics.length,23);
  assert.equal(new Set(page.metrics.map(item=>item.key)).size,23);
  assert.deepEqual(page.defaultMetrics,['impression_cnt','product_card_ctr','pv','unit_sold_cnt']);
  assert.deepEqual(page.defaultMetrics.map(key=>page.metrics.find(item=>item.key===key).label),['总曝光','商品卡点击率','浏览次数','销量']);
  assert.deepEqual(['basic','video','card'].map(category=>page.metrics.filter(item=>item.category===category).length),[5,8,10]);
  assert.equal(page.picker.minimum,4);
});

test('20曝光筛选保留独立字段和原映射，不能拿23表格字段替代',()=>{
  const page=schema.pages.products;
  assert.equal(page.exposureFields.length,20);
  assert.deepEqual(page.exposureGroups.map(group=>[group.title,group.items.length]),[['基础指标',3],['商品卡',8],['视频指标',9]]);
  assert.deepEqual(page.exposureOperators.map(item=>[item.value,item.label]),[['gt','大于'],['lt','小于'],['eq','等于']]);
  assert.equal(page.exposureDefaultOperator,'lt');
  if(hasSourceReference){
    const recovered=text('modules/f3ea79755fcd1e6e5929.js');
    const block=recovered.match(/_0x3649c6 = \{([\s\S]*?)\n    \}/)?.[1];
    assert.ok(block);
    const mapping=Object.fromEntries([...block.matchAll(/(\w+): "(\w+)"/g)].map(match=>[match[1],match[2]]));
    assert.equal(Object.keys(mapping).length,20);
    assert.deepEqual(new Set(page.exposureFields.map(item=>item.valueKey)),new Set(Object.keys(mapping)));
    assert.equal(mapping.videoOrderCount,'video_order_cnt');
  }
  assert.ok(!page.metrics.some(item=>item.key==='video_order_cnt'));
  for(const field of page.exposureFields){assert.equal(field.key,field.valueKey);assert.equal(field.operatorKey,field.valueKey+'Operator');}
});

test('创作类型、生成方式和任务过滤对象不混用',()=>{
  const page=schema.pages.studio,feature=page.fields.find(item=>item.key==='feature');
  assert.equal(feature.options.length,10);
  assert.deepEqual(feature.options[0].value,'free');
  assert.equal(Object.keys(page.studioFeatures).length,9);
  assert.deepEqual(page.generationModes.map(item=>item.value),['separate','single']);
  assert.deepEqual(page.tabs.map(item=>item.label),['图片创作','视频创作']);
  assert.deepEqual(page.taskFilters.map(item=>item.value),['all','unreplaced','replaced']);
  assert.deepEqual(page.studioFeatures['product-set'].counts,[3,5,7]);
  assert.equal(page.studioFeatures['product-set'].defaultCount,5);
  assert.ok(page.buttons.includes('提交任务'));
  assert.ok(!page.buttons.includes('开始生成'));
});

test('商品折扣保留独立条件，不能把秒杀顺延和立减放入折扣',()=>{
  const sale=schema.pages.flashsales,discount=schema.pages.discounts;
  assert.equal(discount.promotionKind,'productDiscount');
  assert.equal(sale.fields.find(item=>item.key==='timeType').default,'hours');
  for(const key of ['timeType','hours','extensionCount','mode','lowestSkuReduction','otherSkuReduction'])assert.ok(!discount.fields.some(item=>item.key===key));
  for(const key of ['timeRange','lowestSkuDiscount','otherSkuDiscount','limitTotal','limitUser'])assert.ok(discount.fields.some(item=>item.key===key));
});

test('普通字段default全为标量，选项对象必须包含独立label/value',()=>{
  for(const page of Object.values(schema.pages))for(const field of page.fields){
    assert.ok(field.default===null||typeof field.default!=='object',page.id+'.'+field.key);
    for(const item of field.options||[]){assert.equal(typeof item,'object');assert.equal(typeof item.label,'string');assert.ok(Object.hasOwn(item,'value'));}
  }
});

test('标题指令无占位符，真实原标题独立传query；采用原长度限制',()=>{
  const w=schema.titleWorkspace;
  assert.equal(w.defaultPrompt.length,985);
  assert.deepEqual(w.placeholders,[]);
  assert.ok(!/\{\{[^}]+\}\}|\$\{[^}]+\}/.test(w.defaultPrompt));
  assert.equal(w.originalResponse.optimizedTitle,'data.t');
  assert.equal(w.originalResponse.translation,'data.zh');
  assert.equal(w.titleMaxLength,255);assert.equal(w.titleMinLength,30);
});

test('记录的业务文案能在指定原模块中逐条找到',sourceOnly,()=>{
  const cache=new Map();
  for(const ref of [...schema.sourceReferences,...schema.titleWorkspace.provenance]){
    if(!cache.has(ref.file))cache.set(ref.file,text(ref.file));
    assert.ok(cache.get(ref.file).includes(JSON.stringify(ref.value)),ref.file+':'+ref.line+' '+ref.value);
  }
});
