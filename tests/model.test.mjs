import test from 'node:test';
import assert from 'node:assert/strict';
import {formatMetric,metricNumber,filterProducts,selectMetric} from '../src/model.js';

const mapping={exposureCount:'impression_cnt',viewCount:'pv',salesCount:'unit_sold_cnt',videoExposureCount:'video_listing_impression_cnt',videoViewCount:'video_pv',videoUniqueViewCount:'video_uv',videoCustomerCount:'video_buyer_cnt',videoOrderCount:'video_order_cnt',videoClickRate:'video_ctr',videoConversionRate:'video_cvr',videoGMV:'video_gmv',videoSalesCount:'video_unit_sold_cnt',cardExposureCount:'product_card_listing_impression_cnt',cardViewCount:'product_card_pv',cardUniqueViewCount:'product_card_uv',cardCustomerCount:'product_card_buyer_cnt',cardClickRate:'product_card_ctr',cardConversionRate:'product_card_cvr',cardGMV:'product_card_gmv',cardSalesCount:'product_card_unit_sold_cnt'};
const rates=new Set(['videoClickRate','videoConversionRate','cardClickRate','cardConversionRate']);
const product=(id,stats={},extra={})=>({id,title:'实际测试商品 '+id,gmvInfos:{stats},...extra});

test('原格式：缺失值、零、百分比、金额与数量缩写',()=>{
  for(const value of [null,undefined,''])assert.equal(formatMetric(value,'总曝光'),'-');
  assert.equal(formatMetric(0,'总曝光'),'0');
  assert.equal(formatMetric(0,'商品卡点击率'),'0.00%');
  assert.equal(formatMetric('0.012345','商品卡点击率'),'1.23%');
  assert.equal(formatMetric({amount:'1234.5',amount_formatted:'$1,234.50'},'交易总额'),'$1,234.50');
  assert.equal(formatMetric(1000,'总曝光'),'1.00K');
  assert.equal(formatMetric(1250000,'总曝光'),'1.25M');
  assert.equal(formatMetric(1000,'总曝光',false),'1000');
});

test('曝光数值解析不能把空白、布尔或数组当成零',()=>{
  for(const value of [null,undefined,'','   ',false,true,[],{},'abc',Infinity])assert.equal(metricNumber(value),null,String(value));
  assert.equal(metricNumber(' 12.5 '),12.5);
  assert.equal(metricNumber({amount:'12.5'}),12.5);
  assert.equal(metricNumber(0),0);
});

for(const [key,statsKey] of Object.entries(mapping))test('曝光筛选使用原映射 '+key+' → '+statsKey,()=>{
  const value=rates.has(key)?0.052:5.2;
  const row=product('mapped',{[statsKey]:value});
  const filters={exposure:[{key,operator:'gt',value:5}]};
  assert.deepEqual(filterProducts([row],filters).map(p=>p.id),['mapped']);
  assert.deepEqual(filterProducts([row],{exposure:[{key,operator:'lt',value:5}]}),[]);
});

test('四项率按百分比先四舍五入两位再比较，金额读取amount',()=>{
  for(const key of rates){
    const row=product(key,{[mapping[key]]:'0.012349'});
    assert.equal(filterProducts([row],{exposure:[{key,operator:'eq',value:'1.23'}]}).length,1);
    assert.equal(filterProducts([row],{exposure:[{key,operator:'eq',value:'0.012349'}]}).length,0);
  }
  assert.equal(filterProducts([product('money',{product_card_gmv:{amount:'6.50',amount_formatted:'¥6.50'}})],{exposure:[{key:'cardGMV',operator:'gt',value:6}]}).length,1);
});

test('空条件不生效；缺失指标、未知键和未知比较符不匹配',()=>{
  const row=product('zero',{impression_cnt:0});
  assert.equal(filterProducts([row],{exposure:[{key:'exposureCount',operator:'eq',value:''}]}).length,1);
  assert.equal(filterProducts([row],{exposure:[{key:'exposureCount',operator:'eq',value:'0'}]}).length,1);
  assert.equal(filterProducts([product('missing')],{exposure:[{key:'exposureCount',operator:'eq',value:'0'}]}).length,0);
  assert.equal(filterProducts([row],{exposure:[{key:'unknown',operator:'eq',value:'0'}]}).length,0);
  assert.equal(filterProducts([row],{exposure:[{key:'exposureCount',operator:'unknown',value:'0'}]}).length,0);
});

test('重复标题忽略空标题；类目多选与天数边界保持原行为',()=>{
  const now=Date.UTC(2026,10,21),day=86400000;
  const data=[product('a',{}, {title:' same ',categoryId:'1',create_time:(now-7*day)/1000}),product('b',{}, {title:'same',categoryId:'2',create_time:(now-8*day)/1000}),product('empty1',{}, {title:''}),product('empty2',{}, {title:'   '})];
  assert.deepEqual(filterProducts(data,{duplicateTitleOnly:true},now).map(p=>p.id),['a','b']);
  assert.deepEqual(filterProducts(data,{categoryIds:['1','2']},now).map(p=>p.id),['a','b']);
  assert.deepEqual(filterProducts(data,{categoryIds:['1'],days:7},now).map(p=>p.id),['a']);
  assert.deepEqual(filterProducts(data,{categoryIds:['1'],days:8},now),[]);
});

test('列至少四项，增加第五项后可以替换原默认项，重复添加不重复',()=>{
  const initial=['impression_cnt','product_card_ctr','pv','unit_sold_cnt'];
  assert.throws(()=>selectMetric(initial,'pv',false),/至少需要选择 4 个字段/);
  const withOrder=selectMetric(initial,'order_cnt',true);
  assert.equal(selectMetric(withOrder,'pv',false).length,4);
  assert.deepEqual(selectMetric(withOrder,'order_cnt',true),withOrder);
  assert.deepEqual(initial,['impression_cnt','product_card_ctr','pv','unit_sold_cnt']);
});
