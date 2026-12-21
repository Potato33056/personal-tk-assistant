import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {normalizeViolationRecord,normalizeViolationResponse,normalizeReviewRecord,normalizeReviewResponse,normalizeNegativeReviewStats,normalizeHealthScore,currentHealthShop,
  filterHealthShops,sortHealthShops,shopHealthKey,healthScoreGroup,healthExportSheets,formatHealthRate,healthRegionLabel,healthSyncTime,healthScoreDistribution,lowHealthScore} from '../src/shop-health-model.js';
import {buildShopHealthRequest,collectShopReviews,collectShopViolations,readShopHealth} from '../src/shop-health-adapter.js';
import {shopHealthWorkbook} from '../src/shop-health-export.js';
import {mountShopHealthWorkspace} from '../src/shop-health-workspace.js';
import {operationsPending,operationsSnapshot,mergeOperationsSnapshot} from '../src/operations-model.js';

const context={sellerId:'7496314056348436617',region:'TH',origin:'https://api16-normal-sg.tiktokshopglobalselling.com'};
const now=Date.parse('2026-11-25T08:00:00Z');
const violation={record_id:'1737520807745127561',create_time:1700000000,strategy_information:{enforcement_plan_id:'1737520807745127562',object_id:'1737520807745127563',object_type:'2',affected_countries:['th','TH'],label_code:'risk'},
  static_expression:{type:'商品违规',reason:'来源原因',SuggestionWithoutSor:'<b>原官方建议</b>',enforcement_expression:{enforcement_descriptions:['原处罚','原处罚'],action_informations:[{action_title:'每日订单创建数量已受限',action_id:'a'}],punishment_types:['2',2,3]}},
  state:{appeal_state:{appeal_status:'1',can_appeal:true,appeal_deadline:'1765000000'}}};
const review={main_review_id:'1737520807745127564',star_level:2,review_text:'Not as described',review_time:now-1000,is_replied:'false',reply_count:'1',order_id:'1737520807745127565',
  product_info:{product_id:'1737520807745127566',product_name:'商品',sku_id:'1737520807745127567',sku_specification:'Blue',img:{thumb_url_list:['https://example.test/product.png']}},
  review_image_list:[{url_list:['https://example.test/review.png','https://example.test/review.png']}],user_name:'buyer'};
const stats=Object.fromEntries(['total','service','product','other'].flatMap((key,index)=>[[`negative_review_core_${key}_cnt`,index],[`negative_review_core_${key}_rate`,index/100]]));
stats.negative_review_core_violation_cnt=0;
const statsPayload={code:0,data:{segments:[{timed_stats:[{start_timestamp:now-30*86400000,end_timestamp:now,stats}]}]}};
const serialize=value=>JSON.parse(JSON.stringify(value));

function sourceUtils(path){
  const exported={};
  const factory=vm.runInNewContext(readSourceReference(path),{_0x61643e(){},_0x18aadf(){},a14_0x38d6(){},a0_0x59b2(){}},{timeout:1000});
  factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exported);
  return exported;
}

test('real-response normalizers preserve long IDs, record details, reply states and nested review images',()=>{
  const record=normalizeViolationRecord(violation),item=normalizeReviewRecord(review);
  assert.equal(record.record_id,violation.record_id);assert.equal(record.suggestion,'<b>原官方建议</b>');
  assert.equal(record.punishment,'原处罚');assert.equal(record.can_appeal,true);
  assert.deepEqual(record.affected_countries,['TH']);assert.deepEqual(record.punishment_types,[2,3]);
  assert.equal(item.review_id,review.main_review_id);assert.equal(item.order_id,review.order_id);
  assert.equal(item.is_replied,true);assert.equal(item.rating_level,'negative');
  assert.deepEqual(item.review_image_urls,['https://example.test/review.png']);
  assert.equal(normalizeViolationRecord({}),null);assert.equal(normalizeReviewRecord({}),null);
});

test('normalizers agree with isolated original v3.2.2 owners on real populated fields',sourceOnly,()=>{
  const originalViolations=sourceUtils('modules/7a470c5927eeb4149628.js');
  const originalReviews=sourceUtils('modules/cb034e41e25b654bda31.js');
  for(const fixture of [violation,{record_id:'1',state:{appeal_state:{appeal_status:0}},static_expression:{reason:['a','b']}}]){
    assert.deepEqual(serialize(normalizeViolationRecord(fixture)),serialize(originalViolations.normalizeTikTokViolationRecord(fixture)));
  }
  for(const fixture of [review,{review_id:'1',star_level:5,is_replied:false},{review_id:'2',star_level:3,reply_text:'reply',attachments:{image_info:{url:'https://example.test/a'}}}]){
    const populated={can_reply:true,reply_count:0,review_time:now,...fixture};
    assert.deepEqual(serialize(normalizeReviewRecord(populated)),serialize(originalReviews.normalizeTikTokShopReviewRecord(populated)));
  }
  assert.deepEqual(serialize(normalizeNegativeReviewStats(statsPayload)),serialize(originalReviews.normalizeTikTokNegativeReviewStatsResponse(statsPayload)));
});

test('missing metric fields remain unknown while actual zero scores and counts remain zero',()=>{
  const missing=normalizeNegativeReviewStats({data:{segments:[{timed_stats:[{stats:{negative_review_core_total_cnt:0}}]}]}});
  assert.equal(missing.negative_review_core_total_cnt,0);
  assert.equal(missing.negative_review_core_total_rate,null);assert.equal(missing.negative_review_core_product_cnt,null);
  assert.equal(normalizeNegativeReviewStats({data:{segments:[]}}),null);
  assert.deepEqual(normalizeHealthScore({data:{score:'0'}}),{score:0});
  assert.deepEqual(normalizeHealthScore({data:{score:'--'}}),{score:null});
  assert.throws(()=>normalizeHealthScore({data:{}}),/响应缺失/);
  assert.throws(()=>normalizeHealthScore({data:{score:-1}}),/格式无效/);
});

test('health thresholds only apply to the confirmed site and merchant statistics retain their own period',()=>{
  assert.deepEqual([null,'',false,-1,0,120,199,200,1000,1001].map(n=>lowHealthScore('TH',n)),
    [null,null,null,null,true,true,true,false,false,null]);
  assert.equal(lowHealthScore('LOCAL-TH','200'),false);
  assert.equal(lowHealthScore('XX',120),null);
  assert.deepEqual(normalizeHealthScore({data:{score:'  '}}),{score:null});
  assert.equal(normalizeNegativeReviewStats({data:{segments:[{timed_stats:[{stats:{negative_review_core_total_rate:' '}}]}]}}),null);
  const shop=currentHealthShop(context,{score:{score:0},stats:normalizeNegativeReviewStats(statsPayload)},now);
  const readStatus={reviews:{complete:false},violations:{complete:false},score:true,stats:true};
  const first=operationsSnapshot({shop,readStatus,finishedAt:now});
  assert.equal(first.score.complete,true);
  assert.equal(first.stats.value.stats_start_time,now-30*86400000);
  assert.equal(first.stats.value.stats_end_time,now);
  assert.equal(first.stats.value.violation_count,0);
  const missing=operationsSnapshot({shop:{health_score:null,negative_review_stats:{total_rate:null}},readStatus,finishedAt:now+1});
  const merged=mergeOperationsSnapshot(mergeOperationsSnapshot({},first),missing);
  assert.equal(merged.score.value,0);
  for(const section of [merged.stats,merged.score]){
    assert.equal(section.attempt,'failed');
    assert.equal(section.observedAt,now);
  }
});

test('T05–06: negative review status, permission and successful replies independently control reminders',()=>{
  const base={review_id:'r',review_time:now,star_level:1};
  const pending=(fields,shop={})=>{
    const row=normalizeReviewRecord({...base,...fields});
    return operationsPending([{...shop,snapshot:{reviews:{records:[row],observedAt:now}}}],'reviews',now).length;
  };
  assert.equal(normalizeReviewRecord(base).is_replied,null);
  assert.equal(normalizeReviewRecord(base).can_reply,null);
  const allowed={is_replied:false,can_reply:true};
  assert.equal(pending(allowed),1);
  assert.equal(pending({is_replied:'false',can_reply:'1'}),1);
  for(const override of [{is_replied:undefined},{is_replied:true},{can_reply:null},{can_reply:false},{can_reply:'denied'},
    {reply_text:'答复'},{reply_count:1},{star_level:3},{star_level:1.5},{review_time:now+1},{review_time:now-30*86400000-1}]){
    assert.equal(pending({...allowed,...override}),0);
  }
  for(const flag of ['ignored','shelved'])assert.equal(pending(allowed,{[flag]:true}),0);
});

test('T07: read raw 50-row pages before ID cleanup, normalize seconds and refuse incomplete totals',async()=>{
  for(const seconds of [false,true]){
    const rows=Array.from({length:51},(_,i)=>({review_id:String(i),star_level:2,review_time:seconds?now/1000-1:now-1000}));
    const run=()=>collectShopReviews(async({page})=>normalizeReviewResponse({data:{total:51,list:rows.slice((page-1)*50,page*50)}}),{now});
    const full=await run();
    assert.deepEqual([full.pages,full.reviews.length,full.complete],[2,51,true]);
    delete rows[0].review_id;
    const partial=await run();
    assert.deepEqual([partial.pages,partial.reviews.length,partial.complete],[2,50,false]);
    const shop=currentHealthShop(context,{reviews:partial},now);
    assert.equal(shop.review_count,null);
  }
  const row={review_id:'r',star_level:1,review_time:now};
  for(const data of [{list:[row],total:2},{list:[row],total:0},{list:[row],total:null},
    {list:[{...row,star_level:6}],total:1},{list:[{...row,review_time:null}],total:1}]){
    assert.equal((await collectShopReviews(async()=>normalizeReviewResponse({data}),{now})).complete,false);
  }
  const old=await collectShopReviews(async()=>({reviews:[{...row,review_time:(now-30*86400000)/1000-1}],total:2}),{now});
  assert.equal(old.complete,true);
  assert.equal(old.reviews.length,0);
  const records=Array.from({length:21},(_,i)=>i?{record_id:String(i)}:{});
  const tickets=await collectShopViolations(async({offset})=>normalizeViolationResponse({data:{records:records.slice(offset,offset+20),total:21}}));
  assert.deepEqual([tickets.pages,tickets.records.length,tickets.complete],[2,20,false]);
});

test('T08: only current eligible records enter deadline windows, without counting retained older values',()=>{
  const day=86400000;
  const violations={complete:true,observedAt:now,records:[0,day,3*day,30*day,30*day+1].map((delta,i)=>
    ({record_id:String(i),appeal_status:1,can_appeal:true,appeal_deadline:now+delta}))};
  violations.records.push({...violations.records[1],record_id:'appealing',appeal_status:2},
    {...violations.records[1],record_id:'denied',can_appeal:false},{...violations.records[1],record_id:'invalid',appeal_deadline:Infinity});
  const reviews={complete:true,observedAt:now,records:[{review_id:'r',is_replied:false,can_reply:true,star_level:2,review_time:now}]};
  const shops=[{snapshot:{violations,reviews}}];
  for(const [days,n] of [[undefined,3],[3,2],[Infinity,4]]){
    assert.equal(operationsPending(shops,'violations',now,days).length,n);
  }
  for(const type of ['violations','reviews']){
    const section=shops[0].snapshot[type];
    for(const fields of [{attempt:'failed'},{attempt:'partial'},{requestFailed:true},{observedAt:now-30*day-1},{observedAt:now+1}]){
      assert.equal(operationsPending([{snapshot:{[type]:{...section,...fields}}}],type,now).length,0);
    }
    assert.ok(operationsPending([{snapshot:{[type]:{...section,attempt:'partial',complete:false}}}],type,now).length);
  }
});

test('request builder retains original endpoints, bodies and region parameters without stale signatures',()=>{
  const query={fp:'real-page-fp',locale:'th-TH',msToken:'old-token','X-Bogus':'old-signature','X-Gnarly':'old-signature',oec_seller_id:'untrusted'};
  const records=buildShopHealthRequest(context,'violations',{offset:20,query});
  assert.equal(new URL(records.url).pathname,'/api/v1/seller/growth_center/shop/violation/records/list');
  assert.deepEqual(JSON.parse(records.body),{limit:20,offset:20,view_source:0});
  assert.equal(records.headers['x-tt-oec-region'],'TH');assert.equal(records.headers['agw-js-conv'],undefined);
  const score=buildShopHealthRequest({...context,region:'LOCAL-TH'},'score',{query});
  assert.equal(score.method,'GET');assert.equal(score.body,undefined);
  assert.equal(new URL(score.url).searchParams.get('country_code'),'TH');assert.equal(new URL(score.url).searchParams.get('account_type'),'2');
  assert.deepEqual(JSON.parse(buildShopHealthRequest(context,'reviews',{page:3}).body),{page:3,size:50});
  const insight=buildShopHealthRequest(context,'stats',{query,now});
  assert.deepEqual(JSON.parse(insight.body),{request:{params:[{time_selector:{period:40,granularity:40,base_timestamp:Math.floor(now/1000)},stats_types:[10,11,12,13,14,15,16,17,50]}]}});
  const params=new URL(insight.url).searchParams;
  assert.equal(params.get('oec_seller_id'),context.sellerId);assert.equal(params.get('fp'),'real-page-fp');
  for(const key of ['msToken','X-Bogus','X-Gnarly'])assert.equal(params.has(key),false);
});

test('four merchant request bodies and headers agree with the isolated original API owner',sourceOnly,async()=>{
  const calls=[],exported={};
  const factory=vm.runInNewContext(readSourceReference('project/common/tiktokApi__background__cp2NQ.js'),{
    _0x61643e(){},_0x18aadf(){},a14_0x38d6(){},a0_0x59b2(){},URL,URLSearchParams,setTimeout:()=>({unref(){}}),
    fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({code:0,data:{records:[],list:[],total:0,score:180,segments:[]}})};}
  },{timeout:1000});
  factory(name=>{
    if(name.includes('esmodule-helpers'))return {defineInteropFlag(){},interopDefault:value=>({default:value}),export(target,key,getter){Object.defineProperty(target,key,{get:getter});}};
    if(name==='~common/utils')return {storageLocalGet:async()=>({aid:'6556',locale:'zh-CN',language:'zh-CN'})};
    if(name==='~common/constant')return {DNY_REGIONS_POP:['TH']};
    if(name==='~common/backgroundMethods')return {getSellerUserStore:async()=>({region:'TH'})};
    if(name==='~lib/regionUtils')return {getBaseUrl:async()=>context.origin+'/api'};
    if(name==='./constantRegion')return {resolveTikTokSellerApiBaseUrl:()=>context.origin+'/api'};
    if(name==='./tiktokRequestParams')return {TIKTOK_XMS_QUERY_KEYS:['msToken','X-Bogus','X-Gnarly'],omitTikTokDynamicQueryParams:value=>value};
    if(name==='./tiktokShopViolationUtils')return {normalizeTikTokViolationResponse:normalizeViolationResponse};
    if(name==='./tiktokShopReviewUtils')return {normalizeTikTokShopReviewResponse:normalizeReviewResponse,normalizeTikTokNegativeReviewStatsResponse:normalizeNegativeReviewStats};
    return {};
  },{},exported);
  const args={shopId:context.sellerId,regionCode:'TH',offset:20,page:3,baseTimestamp:Math.floor(now/1000)};
  await exported.fetchShopViolationRecordsPage(args);await exported.fetchShopHealthScore(args);await exported.fetchShopReviewRecordsPage(args);await exported.fetchShopNegativeReviewStats(args);
  for(const [index,kind] of ['violations','score','reviews','stats'].entries()){
    const actual=buildShopHealthRequest(context,kind,{offset:20,page:3,now}),original=calls[index];
    assert.equal(new URL(actual.url).pathname,new URL(original.url).pathname);
    assert.equal(actual.method,original.options.method);
    assert.equal(actual.body,original.options.body);
    assert.equal(actual.headers['x-tt-oec-region'],original.options.headers['x-tt-oec-region']);
    assert.equal(actual.headers['content-type'],original.options.headers['content-type']);
    for(const key of ['oec_seller_id','account_type','account_level','country_code','use_content_type_definition'])assert.equal(new URL(actual.url).searchParams.get(key),new URL(original.url).searchParams.get(key));
  }
});

test('violations paginate in original groups of 20, deduplicate and preserve successful pages on a later failure',async()=>{
  const calls=[],page=Array.from({length:20},(_,index)=>({record_id:String(index+1)}));
  const data=await collectShopViolations(async({offset})=>{calls.push(offset);if(offset===0)return {records:page,total:21};throw new Error('second page failed');});
  assert.deepEqual(calls,[0,20]);assert.equal(data.records.length,20);assert.equal(data.total,21);assert.equal(data.complete,false);assert.match(data.error,/second page failed/);
  const repeated=await collectShopViolations(async()=>({records:page,total:30}));
  assert.equal(repeated.pages,2);assert.equal(repeated.records.length,20);assert.equal(repeated.complete,false);
  const failed=await collectShopViolations(async()=>{throw new Error('first page failed');});
  assert.equal(failed.records,null);assert.equal(failed.total,null);
});

test('review pagination follows original 30-day cutoff, ID dedupe and maximum 20 pages',async()=>{
  const cutoff=now-30*86400000,calls=[];
  const first=Array.from({length:50},(_,index)=>({review_id:String(index),review_time:now-index}));
  const result=await collectShopReviews(async({page})=>{calls.push(page);return {reviews:page===1?first:[first[0],{review_id:'boundary',review_time:cutoff},{review_id:'old',review_time:cutoff-1}],total:80};},{now});
  assert.deepEqual(calls,[1,2]);assert.equal(result.reviews.length,51);assert.equal(result.complete,false);assert.equal(result.reviews.at(-1).review_id,'boundary');
  const bounded=await collectShopReviews(async({page})=>({reviews:Array.from({length:50},(_,index)=>({review_id:String(page*50+index),review_time:now})),total:2000}),{now});
  assert.equal(bounded.pages,20);assert.equal(bounded.reviews.length,1000);assert.equal(bounded.complete,false);assert.match(bounded.error,/20页/);
});

test('the original millisecond cutoff is retained and second-based timestamps are compared in the same units',sourceOnly,async()=>{
  const source=readSourceReference('project/background/shopHealth__background__TBfBl.js');
  const start=source.indexOf('async function _0x513f9f('),end=source.indexOf('async function _0x1d4842(',start);
  for(const scale of [1,1000]){
    const fixtures=[{review_id:'recent',review_time:Math.floor(now/scale)-1000},{review_id:'duplicate',review_time:0},{review_id:'duplicate',review_time:0}];
    const original=vm.runInNewContext('('+source.slice(start,end).trim()+')',{_0x9847a7(){},_0x2b7f26(){},a14_0x38d6(){},a0_0x59b2(){},_0x2c5cbf:50,_0x595ae5:20,
      _0x1872b5:{createRequestPacer:()=>async()=>{}},_0x5dee21:()=>now-30*86400000,_0xa117e2:{fetchShopReviewRecordsPage:async()=>({reviews:fixtures,total:3})}},{timeout:1000});
    const expected=await original({shopId:context.sellerId,regionCode:'TH'});
    const actual=await collectShopReviews(async()=>({reviews:fixtures,total:3}),{now});
    if(scale===1)assert.deepEqual(serialize(actual.reviews),serialize(expected.reviews));
    assert.equal(expected.reviews.some(review=>review.review_id==='recent'),scale===1);
    assert.equal(actual.cutoffTime,expected.cutoffTime);
    assert.equal(actual.reviews.some(review=>review.review_id==='recent'),true);
    assert.equal(actual.complete,false);
  }
});

test('current shop uses verified pending codes while leaving missing bound status and ordinary rate unknown',()=>{
  const raw={violations:{records:[normalizeViolationRecord(violation)],total:1,complete:true},reviews:{reviews:[normalizeReviewRecord(review)],complete:true},score:{score:180},stats:normalizeNegativeReviewStats(statsPayload)};
  const shop=currentHealthShop(context,raw,now);
  assert.equal(shop.recent_records[0].violation_type,'商品违规');assert.equal(shop.recent_records[0].violation_create_time,violation.create_time);
  assert.equal(shop.negative_review_count,1);assert.equal(shop.basic_negative_review_rate,null);assert.equal(shop.actionable_record_count,1);
  assert.equal(shop.health_status,'action_required');
  assert.equal(shop.shop_status,null);assert.equal(shop.negative_review_rate,0);assert.equal(shop.negative_review_stats.product_count,2);
  const unknown=currentHealthShop(context,{},now);
  assert.equal(unknown.actionable_record_count,null);assert.equal(unknown.health_status,undefined);
  assert.equal(unknown.recent_records,null);assert.equal(unknown.recent_negative_reviews,null);assert.equal(unknown.negative_review_count,null);
});

test('filters and sorting preserve source strict score, inclusive count, null-last, reply and current-shop order',()=>{
  const a={shop_id:'1',region_code:'TH',health_score:80,negative_review_count:2,basic_negative_review_rate:.1,unreplied_negative_review_count:1};
  const b={shop_id:'2',region_code:'TH',health_score:180,negative_review_count:3,basic_negative_review_rate:null,all_negative_reviews_replied:true};
  assert.deepEqual(filterHealthShops([a,b],{minHealthScore:80}),[b]);
  assert.deepEqual(filterHealthShops([a,b],{mode:'negativeReviews',minNegativeReviewCount:2,replyStatus:'unreplied'}),[a]);
  assert.deepEqual(filterHealthShops([a,b],{mode:'negativeReviews',replyStatus:'replied'}),[b]);
  assert.deepEqual(sortHealthShops([b,a],{mode:'negativeReviews',direction:'asc'}),[a,b]);
  assert.deepEqual(sortHealthShops([a,b],{currentKey:shopHealthKey(a)}),[a,b]);
  assert.deepEqual([null,0,1,80,81,179,180].map(healthScoreGroup),['unknown','zero','danger','danger','warning','warning','normal']);
  assert.equal(formatHealthRate(.001),'0.10%');assert.equal(formatHealthRate(null),'—');
});

test('47: normalize the five score bars by the largest count, retaining zero and missing groups',()=>{
  const rows=[180,181,182,81,179,80,0,null,NaN].map(health_score=>({health_score}));
  const bars=healthScoreDistribution(rows);
  assert.deepEqual(bars.map(bar=>bar.key),['normal','warning','danger','zero','unknown']);
  assert.deepEqual(bars.map(bar=>bar.count),[3,2,1,1,2]);
  assert.deepEqual(bars.map(bar=>bar.width),[100,67,33,33,67]);
  assert.deepEqual(healthScoreDistribution([]).map(bar=>bar.width),[0,0,0,0,0]);
});

test('48: seller region precedes region code and unknown regions stay searchable',()=>{
  const local={seller_shop_region:'LOCAL-MY',region_code:'MY'},unknown={region_code:'XX'};
  assert.equal(healthRegionLabel(local),'马来西亚本地');
  assert.equal(healthRegionLabel({region_code:'ID'}),'印度尼西亚');
  assert.equal(healthRegionLabel(unknown),'XX');
  assert.equal(healthRegionLabel({}),'-');
  for(const keyword of ['马来西亚','LOCAL-MY'])assert.deepEqual(filterHealthShops([unknown,local],{keyword}),[local]);
  assert.deepEqual(filterHealthShops([unknown,local],{keyword:'xx'}),[unknown]);
});

test('49: Aurora minute, hour, day, 30-day month and 365-day year boundaries and local hover time',()=>{
  const day=86400000;
  for(const [age,expected] of [[-1,'刚刚'],[59999,'刚刚'],[60000,'1分钟前'],[3599999,'59分钟前'],[3600000,'1小时前'],
    [day-1,'23小时前'],[day,'1天前'],[30*day-1,'29天前'],[30*day,'1个月前'],[365*day-1,'12个月前'],[365*day,'1年前']]){
    assert.equal(healthSyncTime(now-age,now).relative,expected);
  }
  assert.deepEqual(healthSyncTime(now/1000,now),healthSyncTime(now,now));
  assert.equal(healthSyncTime('2026-01-02 03:04:05',now).exact,'2026-01-02 03:04');
  assert.equal(healthSyncTime(new Date(now).toISOString(),now).relative,'刚刚');
  for(const value of [0,null,undefined,'','invalid'])assert.equal(healthSyncTime(value,now),null);
});

test('merchant orchestration binds identity twice, reads only four source endpoints, and preserves unknown optional data',async()=>{
  const requests=[];let identityReads=0;
  const data=await readShopHealth({},'https://seller-th.tiktok.com/product/manage',null,async()=>{},async(_,request)=>{
    requests.push(request);
    const payload=request.kind==='violations'?{code:0,data:{records:[violation],total:1}}:request.kind==='reviews'?{code:0,data:{list:[review],total:1}}:request.kind==='score'?{code:0,data:{score:200}}:statsPayload;
    return {ok:true,status:200,text:JSON.stringify(payload)};
  },{readIdentity:async(_url,_parse,options)=>{
    identityReads++;
    return {sellerId:context.sellerId,region:'TH',local:false,
      ...(options?.includeShopName?{shopStatus:3,name:'模拟关店',bindingKey:'private-grant'}:{})};
  },pace:async()=>{},now:()=>now});
  assert.equal(identityReads,2);assert.deepEqual(requests.map(item=>item.kind),['violations','score','reviews','stats']);
  assert.equal(data.context.sellerId,context.sellerId);assert.equal(data.shop.health_score,200);assert.equal(data.shop.negative_review_count,1);
  assert.equal(data.shop.shop_status,3);assert.equal(data.shop.shop_name,'模拟关店');
  assert.doesNotMatch(JSON.stringify(data),/private-grant/);
  assert.equal(data.shop.basic_negative_review_rate,null);assert.equal(data.warnings.length,0);
});

test('scope switches, verification and malformed first responses cannot become a successful empty shop',async()=>{
  const page='https://seller-th.tiktok.com/product/manage',dependencies={readIdentity:async()=>({sellerId:context.sellerId,region:'TH',local:false}),pace:async()=>{},now:()=>now};
  await assert.rejects(()=>readShopHealth({expected:{...context,sellerId:'different'}},page,null,async()=>{},async()=>{},dependencies),error=>error.scopeChanged===true);
  await assert.rejects(()=>readShopHealth({},page,null,async()=>{},async()=>({ok:false,status:200,text:'<html>verify</html>',challenge:true}),dependencies),error=>error.manualVerification===true);
  await assert.rejects(()=>readShopHealth({},page,null,async()=>{},async()=>({ok:false,status:429,text:'{"code":1}'}),dependencies),error=>error.rateLimited===true);
  const unknown=await readShopHealth({},page,null,async()=>{},async()=>({ok:true,status:200,text:'{"code":0,"data":{}}'}),dependencies);
  assert.equal(unknown.shop.recent_records,null);assert.equal(unknown.shop.recent_negative_reviews,null);assert.equal(unknown.shop.health_score,null);
  assert.equal(unknown.readStatus.violations.requestFailed,true);
  assert.deepEqual(unknown.warnings,['店铺违规记录响应缺少记录列表。']);
  assert.equal(unknown.readStatus.reviews.pages,0);
  let identityReads=0;
  await assert.rejects(()=>readShopHealth({},page,null,async()=>{},async(_,request)=>({ok:true,status:200,text:JSON.stringify(request.kind==='violations'?{code:0,data:{records:[],total:0}}:request.kind==='reviews'?{code:0,data:{list:[],total:0}}:request.kind==='score'?{code:0,data:{score:200}}:statsPayload)}),
    {...dependencies,readIdentity:async()=>({sellerId:++identityReads===1?context.sellerId:'999',region:'TH',local:false})}),error=>error.scopeChanged===true);
});

test('original two-sheet XLSX exports long IDs as text, escapes content and exports selected shops',async()=>{
  const shop=currentHealthShop(context,{violations:{records:[normalizeViolationRecord(violation)],total:1,complete:true},reviews:{reviews:[normalizeReviewRecord({...review,review_text:'=1+1 <script>'})],complete:true}},now);
  const sheets=healthExportSheets([shop], 'negativeReviews',{selected:new Set([shopHealthKey(shop)]),formatDate:value=>value||'-'});
  assert.deepEqual(sheets.map(sheet=>sheet.name),['店铺汇总','差评明细']);assert.equal(sheets[1].data[0]['评价ID'],review.main_review_id);
  assert.equal(sheets[0].data[0]['绑定时间'],'-');assert.equal(sheets[0].data[0]['差评率'],'—');
  const workbook=shopHealthWorkbook(sheets,new Date(now)),bytes=new Uint8Array(await workbook.arrayBuffer()),text=new TextDecoder().decode(bytes);
  assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);
  assert.match(text,/xl\/worksheets\/sheet2.xml/);assert.match(text,/t="inlineStr"/);assert.match(text,/=1\+1 &lt;script&gt;/);
  assert.ok(text.includes(review.main_review_id));assert.doesNotMatch(text,/<f>/);
});

test('health workspace shares in-flight manual reads across host remounts and drops older-epoch results',async()=>{
  const host=()=>({innerHTML:'',isConnected:true,addEventListener(type,handler){
    if(type==='click')this.read=()=>handler({target:{closest:()=>({dataset:{healthAction:'read'}})}});
  }});
  const data={context,shop:currentHealthShop(context,{score:{score:200}},now),finishedAt:now,warnings:[]};
  let resolveRead,calls=0;
  const first=host();
  mountShopHealthWorkspace(first,{canRead:true,epoch:81001,read:()=>{calls++;return new Promise(resolve=>{resolveRead=resolve;});}});
  assert.equal(calls,0);
  const pending=first.read();
  const replacement=host();
  mountShopHealthWorkspace(replacement,{canRead:true,epoch:81001,mode:'negativeReviews',read:async()=>{throw new Error('must reuse pending read');}});
  await replacement.read();
  resolveRead(data);await pending;
  assert.equal(calls,1);assert.ok(replacement.innerHTML.includes(context.sellerId));assert.doesNotMatch(replacement.innerHTML,/正在加载店铺健康数据/);
  let resolveStale;
  const previous=host();
  mountShopHealthWorkspace(previous,{canRead:true,epoch:81002,read:()=>new Promise(resolve=>{resolveStale=resolve;})});
  const stale=previous.read();
  const next=host();
  mountShopHealthWorkspace(next,{canRead:true,epoch:81003,read:async()=>({...data,shop:{...data.shop,shop_id:'999',seller_key:'999'}})});
  await next.read();resolveStale(data);await stale;
  assert.match(next.innerHTML,/当前店铺 ID 999/);assert.ok(!next.innerHTML.includes(context.sellerId));
  const disconnected=host();mountShopHealthWorkspace(disconnected,{canRead:false,epoch:81003});
  assert.doesNotMatch(disconnected.innerHTML,/当前店铺 ID 999/);assert.match(disconnected.innerHTML,/请在已登录的商家后台/);
});
