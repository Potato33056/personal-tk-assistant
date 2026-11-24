import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {hasSourceReference,readSourceReference as source,sourceOnly} from './source-reference.mjs';
import {buildOpportunityListRequest, convertSEAOpportunityData, opportunityColumns,
  readOpportunityListPayload, resolveOpportunityType, opportunityCsv, opportunityCategorySelection, opportunityVerificationRequired, OPPORTUNITIES_PAGE_SIZE,
  OPPORTUNITY_PAGE_SIZE_OPTIONS} from '../src/opportunity-model.js';
import {readOpportunities} from '../src/opportunity-adapter.js';

const helpers = {
  defineInteropFlag() {}, interopDefault: value => ({default: value}),
  export: (target, key, getter) => Object.defineProperty(target, key, {get: getter})
};
// Isolated source factories. Imports are stubs; no browser, storage or network.
function originalExports(file) {
  const factory = vm.runInNewContext(source(file), {a3_0x147ff1() {}}, {timeout: 1000});
  const exports = {};
  factory(name => name.endsWith('esmodule-helpers.js') ? helpers : {}, {}, exports);
  return exports;
}
const copy = value => structuredClone(value);
const syntheticConfig = {op: {list: [
  {name: '离线测试类型', val: 'fixture-type', extraGet: {opportunity_type: 2, fixture_only: true}}
]}};

// Isolate the original list builder by its two source function boundaries.
async function originalRequest(options, config) {
  const apiText = source('modules/e7d15fa7a53b53e1121f.js');
  const originalListFunction = apiText.match(/_0x4a8dc3 = (async[\s\S]*?),\r?\n    _0xc79405 =/)?.[1];
  assert.ok(originalListFunction, 'Source function boundaries must remain identifiable');
  let captured;
  const run = vm.runInNewContext('(' + originalListFunction + ')', {
    _0x4a5dbf() {},
    _0x44b310: {getSellerUserStore: async () => ({region: 'OFFLINE'})},
    _0x111cbb: async ({endpoint}) => endpoint,
    _0x393221: {getGlobalConfig: async () => config},
    _0x3a0db6: () => ({}),
    _0x3117eb: async request => {captured = request.pageRequest;},
    _0x394891: [], _0x4003db: []
  }, {timeout: 1000});
  await run(options);
  return {path: captured.url, method: captured.method, body: JSON.parse(captured.bodyText)};
}

test('商机默认100条和分页选项直接核对原常量', sourceOnly, () => {
  const constants = originalExports('modules/d1730740928a73a92bf3.js');
  assert.equal(OPPORTUNITIES_PAGE_SIZE, constants.OPPORTUNITIES_PAGE_SIZE);
  assert.deepEqual(OPPORTUNITY_PAGE_SIZE_OPTIONS, copy(constants.BASE_PAGINATION_CONFIG.sizeOptions));
});

test('请求体与原列表函数一致：分页、搜索、类目和配置覆盖顺序', sourceOnly, async () => {
  for (const keyword of [undefined, '', 'null', 'linen shirt', '  保留原始空格  ']) {
    for (const categoryInfos of [undefined, [], [{cate_id: 123, level: 3}]]) {
      const options = {page: 2, pageSize: 50, keyword, categoryInfos, opportunityType: 'fixture-type'};
      assert.deepEqual(buildOpportunityListRequest(options, syntheticConfig), await originalRequest(options, syntheticConfig));
    }
  }
  const overrideConfig = {op: {list: [{val: 7, extraGet: {page_size: 20, search_text: 'source override'}}]}};
  const options = {opportunityType: 7, keyword: 'input'};
  assert.deepEqual(buildOpportunityListRequest(options, overrideConfig), await originalRequest(options, overrideConfig));
});

test('商机请求保留已核对的默认分页、配置覆盖和原始关键词',()=>{
  assert.equal(OPPORTUNITIES_PAGE_SIZE,100);
  assert.deepEqual(OPPORTUNITY_PAGE_SIZE_OPTIONS,[20,50,100]);
  const request=buildOpportunityListRequest({opportunityType:'fixture-type',keyword:'  linen shirt  '},syntheticConfig);
  assert.deepEqual(request,{path:'/v1/product/oc/seller_product_opportunity/seller/lead/list',method:'POST',body:{
    use_like:false,sort_field:1,page_number:1,page_size:100,traffic_source:'seller_organic',search_text:'  linen shirt  ',opportunity_type:2,fixture_only:true}});
});

test('配置缺失或类型不匹配沿用原版基础请求，不猜类型编号', () => {
  for (const config of [null, {}, {op: {list: {}}}, {op: {list: []}}]) {
    const request=buildOpportunityListRequest({opportunityType: 1}, config);
    assert.deepEqual(request.body,{use_like:false,sort_field:1,page_number:1,page_size:100,traffic_source:'seller_organic'});
  }
  assert.equal(resolveOpportunityType({op: {list: [{val: 2}]}}, '2'),undefined);
  assert.equal(resolveOpportunityType({op: {list: [{val:0,extraGet:{opportunity_type:2}}]}},0).extraGet.opportunity_type,2);
  for (const options of [{page: 0}, {page: 1.5}, {pageSize: 0}, {pageSize: 1.5}, {keyword: {}}, {categoryInfos: {}}]) {
    assert.throws(() => buildOpportunityListRequest({...options, opportunityType: 'fixture-type'}, syntheticConfig));
  }
});

test('原版可选配置和请求分页不受菜单选项门槛限制',sourceOnly,async()=>{
  for(const config of [null,{}, {op:{list:[]}},syntheticConfig,{op:{list:[{val:0,extraGet:{opportunity_type:2}}]}}]){
    for(const options of [{pageSize:1},{pageSize:25,opportunityType:'missing-type'},{pageSize:500,opportunityType:0}])
      assert.deepEqual(buildOpportunityListRequest(options,config),await originalRequest(options,config));
  }
});

test('构造请求不会改变调用者的类目或地区配置', () => {
  const categories = [{cate_id: 123, level: 2}];
  const config = copy(syntheticConfig);
  config.op.list[0].extraGet.extra = ['original'];
  const request = buildOpportunityListRequest({opportunityType: 'fixture-type', categoryInfos: categories}, config);
  request.body.category_infos[0].cate_id = 456;
  request.body.extra.push('modified');
  assert.equal(categories[0].cate_id, 123);
  assert.deepEqual(config.op.list[0].extraGet.extra, ['original']);
});

test('字段转换保留长 ID、原始指标和标签，并在有参考源码时逐项核对', () => {
  const cases = [
    {lead_id: '9007199254740993124', lead_name: '离线测试', level1_cate_name_key: '1', level1_cate_name: '一级',
      level2_cate_name_key: '2', level2_cate_name: '二级', level3_cate_name_key: '3', level3_cate_name: '三级',
      recommend_price_low: '1.25', recommend_price_high: '2.50', order: '12', online_products: '1,234',
      search_volume: '0', l30d_sales_volume: '0', opportunity_type: 2, search_volume_ring_ratio: '-0.25',
      lead_tag: [{tag_code: 'fixture', desc: '测试标签', explain: '测试说明'}], collect: true},
    {lead_id: 'second', online_products: '0', search_volume: 0, level2_cate_name_key: '22', lead_tag: [{tag_code: 'empty'}]},
    {lead_id: 'missing-fields'},
    {lead_id: 'invalid-price', recommend_price_low: 'not-a-price', recommend_price_high: 'not-a-price'}
  ];
  const before = copy(cases);
  if(hasSourceReference){
    const api = originalExports('modules/674531149c1e1a07518b.js');
    assert.deepEqual(convertSEAOpportunityData(cases), copy(api.convertSEAOpportunityData(cases)));
  }
  assert.deepEqual(cases, before);
  assert.equal(convertSEAOpportunityData(cases)[0].lead_id, cases[0].lead_id);
  assert.equal(convertSEAOpportunityData(cases)[0].online_product_30d, 1234);
  assert.equal(Number.isNaN(convertSEAOpportunityData(cases)[3].suggested_price_range.min), true);
});

test('表头随原 opportunity_type=2 条件变化，不能始终显示搜索及在售列', () => {
  if(hasSourceReference){
    const table = source('modules/5e30d95c411f1cc8af7c.js');
    for (const label of opportunityColumns(syntheticConfig.op.list[0])) assert.ok(table.includes('title: "' + label + '"'));
  }
  assert.deepEqual(opportunityColumns({extraGet: {opportunity_type: 1}}, [{opportunity_type: 2}]),
    ['商品信息', '指标数据', '已采集平台', '采集同款']);
  assert.equal(opportunityColumns(null, [{opportunity_type: '2'}]).length, 6);
  assert.equal(opportunityColumns().length, 4);
});

test('按原 data数组、total_product_count 和 lead_id 去重；不补造提报或采集状态', () => {
  const id = '9007199254740993124';
  const result = readOpportunityListPayload({code: 0, data: [{lead_id: id}, {lead_id: id, lead_name: 'duplicate'}], total_product_count: 3});
  assert.equal(result.total, 3);
  assert.equal(result.opportunities.length, 1);
  assert.equal(result.opportunities[0].lead_id, id);
  assert.equal(result.opportunities[0].lead_name, undefined);
  assert.equal(result.opportunities[0].submit_status, undefined);
  assert.equal(result.opportunities[0].collected_platforms, undefined);
  assert.deepEqual(readOpportunityListPayload({code: 0, data: [], total_product_count: 0}), {opportunities: [], total: 0, receivedCount: 0});
  assert.equal(readOpportunityListPayload({code: 0, data: []}).total, null);
});

test('导出直接使用分批返回的数据，提报状态按原字段映射',()=>{
  const data=[{lead_id:'1',lead_name:'已报',submit_status:'submitted'},{lead_id:'1',lead_name:'未报'}];
  const {opportunities}=readOpportunityListPayload({code:0,data},{deduplicate:false});
  assert.equal(opportunities.length,2);
  assert.match(opportunityCsv(opportunities),/"1","已报"[^\r\n]*"已提报"\r\n"1","未报"[^\r\n]*"未提报"$/);
});

test('多选支持撤销父类目中的一部分，全部选中时按原策略合并',()=>{
  const categories=[{id:'1',path:['1'],level:1},{id:'2',path:['1','2'],level:2},{id:'3',path:['1','3'],level:2}];
  const parent=[{cate_id:1,level:1}];
  assert.equal(opportunityCategorySelection(categories,parent).get('2'),'checked');
  const remainder=opportunityCategorySelection(categories,parent,{id:'2',checked:false});
  assert.deepEqual(remainder,[{cate_id:3,level:2}]);
  assert.equal(opportunityCategorySelection(categories,remainder).get('1'),'partial');
  assert.deepEqual(opportunityCategorySelection(categories,remainder,{id:'2',checked:true}),parent);
});

test('失败、消息包装层、无成功标记的缺失列表与精度已丢失的ID不得伪装为空列表', () => {
  for (const payload of [null, {code: 1, data: []}, {code: 0},
    {code: 0, data: {code: 0, data: []}}, {code: 0, data: [null]},
    {code: 0, data: [{}]}, {code: 0, data: [{lead_id: 9007199254740993124}]}]) {
    assert.throws(() => readOpportunityListPayload(payload));
  }
});

test('识别字符串成功码和原版明确成功的空列表', () => {
  assert.equal(readOpportunityListPayload({code:'0',data:[{lead_id:'1'}],total_product_count:'101'}).total,101);
  assert.deepEqual(readOpportunityListPayload({code:0,message:'success'}),{opportunities:[],total:0,receivedCount:0});
  assert.deepEqual(readOpportunityListPayload({code:'0',message:'success',data:null,total_product_count:'0'}),{opportunities:[],total:0,receivedCount:0});
  for (const payload of [{code:0,message:'success',total_product_count:1},
    {code:0,message:'success', data:{items:[]}}, {code:314159,message:'success'}]) {
    assert.throws(()=>readOpportunityListPayload(payload));
  }
});

test('人工验证、拒绝和列表异常分别提示，服务端原始文本不进入提示', () => {
  for (const payload of [{code:'10000'}, {code:0,data:{code:10000}}, {base_resp:{code:' 10000 '}}]) {
    assert.throws(()=>readOpportunityListPayload(payload),/人工验证.*10000/);
  }
  assert.throws(()=>readOpportunityListPayload({code:10000,data:{code:314159}}),/错误码 314159/);
  assert.throws(()=>readOpportunityListPayload({code:314159,message:'不应显示的文字'}),
    error=>error.message.includes('错误码 314159')&&!error.message.includes('不应显示的文字'));
  assert.throws(()=>readOpportunityListPayload({code:0,data:{items:[]}}),/data 为 object/);
  assert.throws(()=>readOpportunityListPayload({code:0}),/缺少 data/);
});

test('商机验证信号与原识别函数一致', sourceOnly, () => {
  const text=source('modules/e7d15fa7a53b53e1121f.js');
  const verificationSource=text.match(/function _0x2aa8bd[\s\S]*?(?=async function _0x305395)/)?.[0];
  assert.ok(verificationSource);
  const original=vm.runInNewContext(verificationSource+'\n_0x41448e',{_0x4a5dbf(){}},{timeout:1000});
  for(const [payload,headers] of [
    [{code:0,data:[]},new Headers({'x-tt-verify-id':'trace','x-ware-csrf-token':'required','bdturing-verify':''})],
    [{code:0,data:{code:' 10000 '}},new Headers()],
    [{code:10000,base_resp:{code:99}},new Headers()],
    [null,new Headers({'x-vc-bdturing-parameters':'challenge'})]
  ]) assert.equal(opportunityVerificationRequired(payload,headers),original(payload,headers).challengeRequired);
});

test('读取商机按真实挑战信号判断，允许成功响应的普通响应头', async t => {
  const page='https://seller-th.tiktok.com/product/manage';
  const seller='9012345678901234567';
  const success={code:0,data:[],total_product_count:0};
  let opportunityResponse=()=>Response.json(success,{headers:{
    'x-tt-verify-id':'trace','x-ware-csrf-token':'required','bdturing-verify':''
  }});
  t.mock.method(globalThis,'fetch',async url=>new URL(url).pathname.endsWith('/seller/common/get')?
    Response.json({code:0,data:{seller:{seller_id:seller,shop_region:'TH',seller_type:2}}}):opportunityResponse());
  assert.equal((await readOpportunities({},page)).ok,true);
  opportunityResponse=()=>Response.json({code:0,base_resp:{code:'10000'}},{status:403});
  assert.match((await readOpportunities({},page)).error,/完成人工验证/);
  opportunityResponse=()=>new Response('challenge',{status:403,headers:{'bdturing-verify':'challenge'}});
  assert.match((await readOpportunities({},page)).error,/完成人工验证/);
  opportunityResponse=()=>Response.json({code:403},{status:403,headers:{'x-tt-verify-id':'trace'}});
  assert.match((await readOpportunities({},page)).error,/HTTP 403/);
});

test('商机及类目查询保留原地区参数范围，忽略其他店铺参数', async t => {
  const page='https://seller.tiktokshopglobalselling.com/product/manage',origin=new URL(page).origin,seller='123';
  const scoped={sellerId:seller,origin,query:{app_name:'other-app',device_platform:'other-platform',screen_width:'1920',browser_version:'A (B)',
    timezone_name:'Asia/Bangkok',timezone_offset:'420',fp:'native-fingerprint',msToken:'fixture'}};
  let identity={seller_id:seller,shop_region:'DE',seller_type:1};
  let request;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const target=new URL(url);
    if(target.pathname.endsWith('/seller/common/get'))return Response.json({code:0,data:{seller:identity}});
    request={query:target.searchParams,headers:options.headers,method:options.method};
    return Response.json({code:0,data:[]});
  });
  assert.equal((await readOpportunities({},page,scoped)).ok,true);
  assert.equal(request.query.get('app_name'),'i18n_ecom_shop');
  assert.equal(request.query.get('device_platform'),'web');
  assert.equal(request.query.get('timezone_offset'),'420');
  assert.equal(request.query.get('fp'),'native-fingerprint');
  assert.equal(request.query.get('browser_version'),null);
  assert.equal(request.query.get('msToken'),null);
  assert.equal(request.headers['accept-language'],'zh-CN,zh;q=0.9');
  identity={...identity,shop_region:'TH'};
  assert.equal((await readOpportunities({categories:true},page,scoped)).ok,true);
  assert.equal(request.method,'GET');
  assert.equal(request.query.get('timezone_name'),'Asia/Bangkok');
  assert.equal(request.query.get('browser_version'),null);
  assert.equal(request.query.get('require_image'),'true');
  assert.equal((await readOpportunities({},page,scoped)).ok,true);
  assert.equal(request.query.get('browser_version'),'A (B)');
  identity={...identity,shop_region:'US'};
  assert.equal((await readOpportunities({},page,scoped)).ok,true);
  assert.equal(request.query.get('timezone_offset'),null);
  assert.equal((await readOpportunities({},page,{...scoped,sellerId:'another'})).ok,true);
  assert.equal(request.query.get('fp'),null);
});
