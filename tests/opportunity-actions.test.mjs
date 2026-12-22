import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readSourceReference as source,sourceOnly} from './source-reference.mjs';
import {opportunityTypesForRegion} from '../src/opportunity-types.js';
import {buildOpportunityRelationRequest,matchOpportunityProducts,groupOpportunityProducts,runOpportunitySubmission,
  opportunitySubmissionStorageKeys,readOpportunitySubmissionState,saveOpportunitySubmittedIds,saveOpportunitySubmissionRecord,
  applyOpportunitySubmissionRecords,recentOpportunitySubmissionRecords,searchOpportunityCollection,normalizeAmazonCollectionProducts,
  opportunityCollectionRecords,collectOpportunityProducts,runOpportunityCollection,renderOpportunityActions,
  buildOpportunitySubmitStatusRequests} from '../src/opportunity-actions.js';

const scope={origin:'https://seller.example.test',region:'LOCAL-TH',sellerId:'9007199254740993001'};
const lead=(id,category)=>({lead_id:id,lead_name:`机会${id}`,level3_cate_name_key:`magellan_${category}`,pic_url:['https://image.test/one.jpg']});
const product=(id,category,stock=1)=>({product_id:id,product_name:`商品${id}`,category_id:category,category_name:category,
  second_category_id:`parent-${category}`,second_category_name:'父类目',leaf_level:3,total_stock:stock});
const helpers={defineInteropFlag(){},interopDefault:value=>({default:value}),
  export:(target,key,get)=>Object.defineProperty(target,key,{get})};
function originalExports(path){
  const factory=vm.runInNewContext(source(path),{a3_0x147ff1(){},_0x61643e(){},_0x18aadf(){}},{timeout:1000});
  const exports={};factory(name=>name.endsWith('esmodule-helpers.js')?helpers:{},{},exports);return exports;
}
async function originalRelation(options,config){
  const text=source('modules/e7d15fa7a53b53e1121f.js');
  const fn=text.match(/_0xc79405 = (async[\s\S]*?);\r?\n  function _0x3f1021/)?.[1];
  assert.ok(fn,'original relate function boundary');let request;
  const run=vm.runInNewContext(`(${fn})`,{_0x4a5dbf(){},_0x44b310:{getSellerUserStore:async()=>({region:'OFFLINE'})},
    _0x111cbb:async({endpoint})=>endpoint,_0x394891:[],_0x4003db:[],_0x393221:{getGlobalConfig:async()=>config},
    _0x4f7ad7:{DNY_REGIONS_POP:[]},_0x3a0db6:()=>({}),fetch:async(url,init)=>{request={path:url,method:init.method,body:JSON.parse(init.body)};return {ok:true};},
    _0x305395:async()=>({value:{code:0,message:'success'},challenge:{}}),_0x2aa8bd:Number,_0x3a93fd:()=>true,_0x38040d:async()=>{}},{timeout:1000});
  await run(options);return request;
}

test('relate requests compare with the isolated original including strict type and update-title behavior',sourceOnly,async()=>{
  const base={clueId:'9007199254740993123',productItems:[{product_id:'9007199254740993456',title:'จริง Original',update_title:false}],optionPpportunityType:0};
  for(const config of [undefined,{op:{list:[{val:'0',extraPost:{opportunity_type:2}}]}},
    {op:{list:[{val:0,extraPost:{opportunity_type:2,source:3,tour_id:'original-override',relate_product_items:['ignored']}}]}}]){
    assert.deepEqual(buildOpportunityRelationRequest(base,config),await originalRelation(base,config));
  }
  const request=buildOpportunityRelationRequest(base,{op:{list:[{val:0,extraPost:{opportunity_type:2}}]}});
  assert.equal(request.body.relate_product_items[0].update_title,true);
  assert.equal(request.body.relate_product_items[0].title,'จริง Original');
});

const configSnapshot=new URL('../.trellis/tasks/11-24-business-parity-audit/research/0.2.37-opportunity-config.json',import.meta.url);
test('all 54 deployed full type configs exactly match the tracked public response and its SHA256',()=>{
    const snapshot=JSON.parse(readFileSync(configSnapshot,'utf8'));
    assert.equal(Object.keys(snapshot.regions).length,54);
    for(const [region,record] of Object.entries(snapshot.regions)){
      assert.equal(record.status,200);
      assert.equal(createHash('sha256').update(JSON.stringify(record.list)).digest('hex'),record.sha256);
      assert.deepEqual(opportunityTypesForRegion(region),record.list,region);
    }
  });
test('LOCAL-US actual extraPost omits opportunity_type even where its read config uses type 2',()=>{
  const types=opportunityTypesForRegion('LOCAL-US');
  assert.deepEqual(types.map(item=>item.extraPost),[{user_action:'most_wanted'},{user_action:'search_keyword'},
    {user_action:'trending_hashtags'},{user_action:'potential_opportunity'}]);
  const request=buildOpportunityRelationRequest({clueId:'L',productItems:[{product_id:'P',title:'original'}],optionPpportunityType:222222},{op:{list:types}});
  assert.equal(request.body.opportunity_type,null);assert.equal(request.body.user_action,'search_keyword');
  assert.deepEqual(request.body.relate_product_items,[{tts_product_id:'P'}]);
  const thai=opportunityTypesForRegion('LOCAL-TH');
  assert.deepEqual(thai[0].extraPost,{opportunity_type:2,user_action:'trending_keywords'});
  assert.equal(thai[0].isUpdateTitle,true);assert.deepEqual(opportunityTypesForRegion('UNKNOWN'),[]);
});

test('matching compares original category-first fallback and zero-stock behavior',sourceOnly,()=>{
  const original=originalExports('modules/f3ea79755fcd1e6e5929.js').smartMatchProductsForCategory;
  const products=[product('a','A',0),product('b','B'),product('c','A',2)];
  for(const opportunity of [lead('1','A'),lead('2','missing'),{lead_id:'3'}])
    assert.deepEqual(matchOpportunityProducts(opportunity,products),structuredClone(original(opportunity,products)));
  assert.deepEqual(matchOpportunityProducts(lead('a','A'),[product('a','A',0),product('b','B',2)]),[]);
});

test('groups preserve actual leaf and parent metadata and process largest category first',()=>{
  const products=[product('1','small'),product('2','big'),product('3','big'),{product_id:'no-category'}];
  const groups=groupOpportunityProducts(products);
  assert.deepEqual(groups.map(group=>[group.categoryId,group.productCount]),[['big',2],['small',1]]);
  assert.equal(groups[0].leafLevel,3);assert.equal(groups[0].secondCategoryId,'parent-big');
  assert.deepEqual(groups[0].products.map(item=>item.product_id),['2','3']);
});

test('all-shop submission queries each real group, falls back to real parent, skips repeats and batches five',async()=>{
  const products=[...Array.from({length:7},(_,i)=>product(`a${i}`,'11')),...Array.from({length:2},(_,i)=>product(`b${i}`,'22'))];
  const lists=[],submits=[],ids=[],records=[],progress=[];let counts=0;
  const result=await runOpportunitySubmission({opportunityType:7,skipRepeat:true,submittedIds:{LA:['a0']},
    nativeCategories:[{id:'22',parent_id:'2',level:3}]},{loadProducts:async()=>products,
    listOpportunities:async query=>{lists.push(query);return {items:query.categoryInfos[0].cate_id===11?[lead('LA','11')]:query.categoryInfos[0].cate_id===2?[lead('LB','22')]:[]};},
    submit:async params=>{submits.push(params);return {status:'submitted'};},saveSubmittedIds:async(...args)=>ids.push(args),
    saveRecord:async record=>records.push(record),onProgress:value=>progress.push(value),wait:async()=>{},random:()=>0,
    readSubmitCounts:async()=>++counts===1?{passed_count:4,pending_count:3}:{passed_count:5,pending_count:4}});
  assert.deepEqual(lists.map(query=>query.categoryInfos[0]),[{cate_id:11,level:3},{cate_id:22,level:3},{cate_id:2,level:2}]);
  assert.ok(lists.every(query=>query.page===1&&query.pageSize===100&&query.opportunityType===7));
  assert.deepEqual(submits.map(request=>request.productItems.map(item=>item.product_id)),[['a1','a2','a3','a4','a5'],['a6'],['b0','b1']]);
  assert.equal(result.progress.successCount,2);assert.equal(result.progress.totalSubmittedProducts,8);assert.equal(result.progress.processedOpportunities,2);
  assert.equal(records[0].product_count,6);assert.equal(ids.length,3);assert.equal(progress.at(-1).isRunning,false);
  assert.deepEqual(result.statusDiff,{passedDiff:1,pendingDiff:1});
});

test('unknown submission stops immediately without retries, forged failure metadata or later writes',async()=>{
  let requests=0,saves=0;
  const result=await runOpportunitySubmission({opportunityType:1},{loadProducts:async()=>Array.from({length:12},(_,i)=>product(String(i),'11')),
    listOpportunities:async()=>({items:[lead('L','11')]}),submit:async()=>{requests++;return {status:'unknown',pending:{clueId:'L',productIds:['0']},message:'须核验'};},
    saveRecord:async()=>{saves++;},wait:async()=>{}});
  assert.equal(requests,1);assert.equal(saves,0);assert.equal(result.results[0].status,'unknown');
  assert.equal(result.results[0].unknownProducts,5);assert.equal(result.progress.totalSubmittedProducts,0);
  assert.equal(result.stopped,true);assert.equal(result.pending.clueId,'L');
});

test('stopping during a batch delay retains the earlier confirmed receipt without sending the next batch',async()=>{
  const products=Array.from({length:7},(_,index)=>product(String(index),'11'));
  const writes=[],records=[];let waits=0,stop=false;
  const result=await runOpportunitySubmission({}, {
    loadProducts:()=>products,listOpportunities:()=>[lead('L','11'),lead('next','11')],
    submit:({productItems})=>{writes.push(productItems.map(item=>item.product_id));return {status:'submitted'};},
    saveRecord:record=>records.push(record),shouldStop:()=>stop,wait:()=>{stop=++waits===2;}
  });
  assert.deepEqual(writes,[['0','1','2','3','4']]);
  assert.equal(result.stopped,true);
  assert.deepEqual(result.results.map(({opportunityId,status,productCount})=>[opportunityId,status,productCount]),[['L','submitted',5]]);
  assert.deepEqual(records.map(({opportunity_id,status,product_count})=>[opportunity_id,status,product_count]),[['L','submitted',5]]);
});

test('known rejection remains failure and scope invalidation stops before merchant or local writes',async()=>{
  let current=true,calls=0;
  await assert.rejects(runOpportunitySubmission({}, {loadProducts:async()=>[product('p','11')],
    listOpportunities:async()=>{current=false;return [lead('L','11')];},
    assertCurrent:()=>{if(!current)throw Object.assign(new Error('店铺已切换'),{scopeChanged:true});},
    submit:async()=>{calls++;},wait:async()=>{}}),/店铺已切换/);
  assert.equal(calls,0);
  const failure=await runOpportunitySubmission({}, {loadProducts:async()=>[product('p','11')],listOpportunities:async()=>[lead('L','11')],
    submit:async()=>({status:'failed',message:'平台拒绝'}),wait:async()=>{}});
  assert.equal(failure.results[0].status,'failed');assert.equal(failure.progress.successCount,0);
});

test('saved IDs from both generations prevent a repeated submission and remain scoped to the original shop',async()=>{
  const suffix=JSON.stringify([scope.origin,scope.region,scope.sellerId]);
  const legacy='jg_submit_records:'+suffix,key='xg_submit_records:'+suffix;
  const data={[legacy]:{L:['a','b']},jg_skip_submit_repeat:false};
  const storage={get:async()=>data,set:async values=>Object.assign(data,values)};
  assert.equal((await readOpportunitySubmissionState(scope,storage)).skipRepeat,false);
  data.xg_skip_submit_repeat=true;
  await saveOpportunitySubmittedIds(scope,'L',['b','c'],storage);
  const state=await readOpportunitySubmissionState(scope,storage);
  assert.equal(state.skipRepeat,true);
  assert.deepEqual(state.submittedIds,{L:['a','b','c']});
  assert.deepEqual(data[legacy],{L:['a','b']});
  assert.deepEqual(data[key],{L:['b','c']});
  assert.deepEqual((await readOpportunitySubmissionState({...scope,sellerId:'other'},storage)).submittedIds,{});
});

test('corrupt deduplication data cannot be split into characters or overwritten as a valid list',async()=>{
  const {legacyIds,submittedIds}=opportunitySubmissionStorageKeys(scope);
  for(const key of [legacyIds,submittedIds])for(const invalid of [null,[],{L:'123'},{L:[123]},{L:['']},{L:{}}]){
    const storage={get:async()=>({[key]:invalid})};
    await assert.rejects(readOpportunitySubmissionState(scope,storage),/去重记录格式异常/);
  }
  const storage={get:async()=>({[submittedIds]:{L:'123'}}),set:async()=>assert.fail('corrupt ledger must stay untouched')};
  await assert.rejects(saveOpportunitySubmittedIds(scope,'L',['456'],storage),/去重记录格式异常/);
});

test('local metadata expires at seven days and cannot replace author cloud submission history',async()=>{
  const now=Date.now(),data={};const storage={get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,data[key]])),set:async values=>Object.assign(data,values)};
  await Promise.all([saveOpportunitySubmittedIds(scope,'L',['a'],storage),saveOpportunitySubmittedIds(scope,'L',['b'],storage)]);
  await saveOpportunitySubmissionRecord(scope,{opportunity_id:'L',submit_time:now,product_count:2,status:'submitted'},storage);
  const state=await readOpportunitySubmissionState(scope,storage);
  assert.deepEqual(state.submittedIds.L,['a','b']);assert.equal(state.skipRepeat,true);
  assert.equal(applyOpportunitySubmissionRecords([lead('L','x')],state.records,now)[0].submit_status,'submitted');
  assert.deepEqual(recentOpportunitySubmissionRecords({old:{submit_time:now-604800000}},now),{});
  assert.notDeepEqual(opportunitySubmissionStorageKeys(scope),opportunitySubmissionStorageKeys({...scope,sellerId:'2'}));
  assert.deepEqual((await readOpportunitySubmissionState({...scope,sellerId:'2'},storage)).submittedIds,{});
});

test('Amazon real token/upload request and normalized products follow the original fields',async()=>{
  const calls=[];
  const products=await searchOpportunityCollection({platform:'amazon',imageUrl:'https://image.test/a.jpg',maxResults:1},{fetchImpl:async(url,init={})=>{
    calls.push({url,init});
    if(url.includes('shopthelook'))return new Response('<input name="stylesnap" value="token+/=">');
    if(url.startsWith('https://image.test'))return new Response(new Blob(['image'],{type:'image/jpeg'}));
    return Response.json({searchResults:[{bbxAsinMetadataList:[{asin:'B123',title:'真实标题',price:'$1,234.50',listPrice:'$1,300.00',totalReviewCount:'1,234'}]}]});
  }});
  assert.equal(calls[2].url,'https://www.amazon.com/stylesnap/upload?stylesnapToken=token%2B%2F%3D');
  assert.equal(calls[2].init.body.get('token'),'token%2B%2F%3D');
  assert.ok(calls[2].init.body.get('explore-looks.jpg') instanceof Blob);
  assert.equal(products[0].product_id,'B123');assert.equal(products[0].min_price,1234.5);assert.equal(products[0].max_price,1300);assert.equal(products[0].review_count,1234);
});

test('Amazon conversion directly compares the recovered original helper',sourceOnly,()=>{
  const original=originalExports('project/common/amazonImageSearchUtil__background__bHBj4.js').convertAmazonProductData;
  const items=[{asin:'A',title:'Title',price:'$2,999.00',imageUrl:'x',averageOverallRating:4.5,totalReviewCount:'1,234'},{}];
  for(const max of [1,1.5,2,50])assert.deepEqual(normalizeAmazonCollectionProducts(items,max),structuredClone(original(items,max)));
});

test('1688 rejects stale and unconfirmed requests before downloading, processing or sending images',async()=>{
  let calls=0;
  for(const uploadConfirmed of [undefined,null,false,1,'true']){
    await assert.rejects(searchOpportunityCollection({platform:'1688',uploadConfirmed,imageUrl:'https://image.test/a.jpg'},
      {fetchImpl:async()=>{calls++;},imageToBase64:async()=>{calls++;}}),/尚未确认.*www\.temaishuju\.com/);
  }
  assert.equal(calls,0);
});

test('1688 sends a confirmed image and uses the returned image ID to look for matches',async()=>{
  const calls=[];
  const products=await searchOpportunityCollection({platform:'1688',uploadConfirmed:true,imageUrl:'https://image.test/a.jpg',maxResults:1.5},{imageToBase64:async()=>'+/image==',fetchImpl:async(url,init)=>{
    calls.push({url,init});
    return calls.length===1?Response.json({data:{imageId:'image-actual'}}):Response.json({data:{list:[{offerId:'9007199254740993001',subject:'原货源',priceInfo:{price:'2.5'},monthSold:'3'}]}});
  }});
  assert.equal(calls[0].url,'https://www.temaishuju.com/api/v1/union/search-image/1688-kuajing/upload-image');
  assert.equal(calls[0].init.body,'base64=%2B%2Fimage%3D%3D');
  assert.equal(calls[1].init.body,'imageId=image-actual&page=1&size=50');
  assert.equal(calls[1].init.headers.Authorization,undefined);
  assert.equal(products[0].product_id,'9007199254740993001');assert.equal(products[0].min_price,2.5);
});

test('1688 image preprocessing preserves original width scaling, JPEG quality and raw base64',async()=>{
  const previousBitmap=globalThis.createImageBitmap,previousCanvas=globalThis.OffscreenCanvas;
  let dimensions,quality,closed=false,uploaded;
  globalThis.createImageBitmap=async()=>({width:3000,height:5000,close(){closed=true;}});
  globalThis.OffscreenCanvas=class{
    constructor(width,height){dimensions=[width,height];}
    getContext(){return {drawImage(){}};}
    async convertToBlob(options){quality=options;return new Blob([new Uint8Array([251,255])]);}
  };
  try{
    await searchOpportunityCollection({platform:'1688',uploadConfirmed:true,imageUrl:'https://image.test/a.jpg',maxResults:1},{fetchImpl:async(url,init)=>{
      if(url.startsWith('https://image.test'))return new Response(new Blob(['image']));
      if(url.endsWith('/upload-image')){uploaded=new URLSearchParams(init.body).get('base64');return Response.json({data:{imageId:'id'}});}
      return Response.json({data:{list:[]}});
    }});
    assert.deepEqual(dimensions,[1920,3200]);assert.deepEqual(quality,{type:'image/jpeg',quality:0.8});
    assert.equal(uploaded,'+/8=');assert.equal(closed,true);
  }finally{
    if(previousBitmap===undefined)delete globalThis.createImageBitmap;else globalThis.createImageBitmap=previousBitmap;
    if(previousCanvas===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=previousCanvas;
  }
});

test('collection converts only actual search results and writes the scoped collection before success',async()=>{
  const opportunity=lead('L','11'),writes=[];
  const result=await collectOpportunityProducts({scope,platform:'amazon',opportunity,maxResults:2},{
    search:async()=>[{product_id:'ASIN',product_name:'source',product_images:['image']}],saveRecords:async(...args)=>writes.push(args)});
  assert.equal(result.success,true);assert.equal(result.productCount,1);assert.equal(writes.length,1);assert.deepEqual(writes[0][0],scope);
  assert.equal(writes[0][1][0].platform,'amazon');assert.equal(writes[0][1][0].source_opportunity_id,'L');
  const records=opportunityCollectionRecords('1688',opportunity,[{product_id:'long'}],{now:123,id:()=> 'fixed'});
  assert.equal(records[0].id,'collect_123_fixed');assert.equal(records[0].country,'CN');assert.equal(records[0].sync_to_miaoshou,false);
  await assert.rejects(collectOpportunityProducts({scope,platform:'amazon',opportunity},{search:async()=>[{product_id:'a'}],saveRecords:async()=>{throw new Error('存储失败');}}),/存储失败/);
});

test('collection failure or scope change never fabricates records or successful badge updates',async()=>{
  let writes=0,current=true;
  const empty=await collectOpportunityProducts({scope,platform:'amazon',opportunity:lead('L','11')},{search:async()=>[],saveRecords:async()=>writes++});
  assert.equal(empty.success,false);assert.equal(writes,0);
  await assert.rejects(collectOpportunityProducts({scope,platform:'amazon',opportunity:lead('L','11')},{
    search:async()=>{current=false;return [{product_id:'a'}];},assertCurrent:()=>{if(!current)throw new Error('已切换');},saveRecords:async()=>writes++}),/已切换/);
  assert.equal(writes,0);
  await assert.rejects(searchOpportunityCollection({platform:'amazon',imageUrl:'x'},{fetchImpl:async()=>new Response('captcha')}),/Token/);
});

test('batch collection traverses all hundred-row pages with source result counts and explicit stop',async()=>{
  const pages=[],saved=[],badges=[];
  const result=await runOpportunityCollection({scope,platform:'amazon',total:101,keyword:'query',maxResults:1,collectedIds:new Set(['old'])},{
    listOpportunities:async query=>{pages.push(query);return query.page===1?[lead('old','11'),lead('first','11')]:[lead('last','22')];},
    search:async()=>[{product_id:'ASIN'}],saveRecords:async(_scope,records)=>saved.push(records),onCollected:async id=>badges.push(id),wait:async()=>{}});
  assert.deepEqual(pages.map(page=>[page.page,page.pageSize,page.keyword]),[[1,100,'query'],[2,100,'query']]);
  assert.equal(result.progress.current,3);assert.equal(result.progress.success,2);assert.equal(result.progress.totalProducts,2);
  assert.equal(saved.length,2);assert.deepEqual(badges.sort(),['first','last']);
});

test('stopping batch collection prevents later pages and unstarted local writes',async()=>{
  let stop=false,pages=0,writes=0;
  const result=await runOpportunityCollection({scope,platform:'amazon',total:201},{
    listOpportunities:async()=>{pages++;return Array.from({length:10},(_,i)=>lead(String(i),'11'));},
    search:async()=>[{product_id:'ASIN'}],saveRecords:async()=>{writes++;stop=true;},shouldStop:()=>stop,wait:async()=>{}});
  assert.equal(result.stopped,true);assert.equal(pages,1);assert.equal(writes,1);
  assert.equal(result.progress.success,1);assert.equal(result.progress.isRunning,false);
});

test('an unavailable optional statistics read adds no new submission prerequisite',async()=>{
  let calls=0;
  const result=await runOpportunitySubmission({}, {loadProducts:async()=>[product('p','11')],listOpportunities:async()=>[lead('L','11')],
    submit:async()=>{calls++;return {status:'submitted'};},readSubmitCounts:async()=>{throw new Error('未读到');},wait:async()=>{}});
  assert.equal(calls,1);assert.equal(result.progress.totalSubmittedProducts,1);assert.equal(result.statusDiff,null);
});

test('original visible actions stay free of invented selection columns, price config or extra confirmation',()=>{
  const html=renderOpportunityActions();
  assert.match(html,/一键提报全店商品/);assert.match(html,/采集国内货源 \(1688\)/);assert.match(html,/采集亚马逊货源 \(Amazon\)/);
  assert.match(html,/不重复提报/);assert.match(html,/本机记录近 7 天的提报结果/);
  assert.doesNotMatch(html,/全选|data-select|最低价|最高价|确认提报|已在商家后台核对/);
  assert.match(renderOpportunityActions({pending:true}),/已在商家后台核对/);
  assert.match(renderOpportunityActions({collectionRunning:true}),/data-op-action="submit"[^>]*disabled/);
  const submitting=renderOpportunityActions({submissionRunning:true});
  assert.match(submitting,/结束提报/);assert.match(submitting,/<summary aria-disabled="true" tabindex="-1">批量采集/);
  assert.match(submitting,/data-op-action="collect-1688" disabled/);assert.match(submitting,/data-op-action="collect-amazon" disabled/);
  assert.deepEqual(buildOpportunitySubmitStatusRequests('LOCAL-TH'),[]);
  assert.deepEqual(buildOpportunitySubmitStatusRequests('MX').map(request=>request.body.clue_submit_audit_status),[1,3]);
});
test('selected inventory is rechecked before category pagination and never submits other products',async()=>{
  const products=[
    {product_id:'100001',product_name:'A',category_id:'1',leaf_level:3,total_stock:1},
    {product_id:'100002',product_name:'B',category_id:'1',leaf_level:3,total_stock:1},
    {product_id:'100003',product_name:'C',category_id:'2',leaf_level:3,total_stock:1}
  ];
  const writes=[],logs=[],pages=[];
  const run=(selectedProductIds,categoryLimit)=>runOpportunitySubmission({selectedProductIds,categoryLimit},{
    loadProducts:()=>products,wait:()=>{},onLog:(_type,message)=>logs.push(message),
    listOpportunities:({page,categoryInfos:[category]})=>{
      pages.push([category.cate_id,page]);
      if(page===2)throw Error('page unavailable');
      const count=category.cate_id===1?100:1;
      return {items:Array.from({length:count},(_,index)=>({lead_id:`${category.cate_id}-${index}`,lead_name:String(index)})),receivedCount:count};
    },
    submit:({productItems})=>{writes.push(productItems.map(item=>item.product_id));return {status:'submitted'};}
  });
  await run(['100001','100003','999999'],500);
  assert.deepEqual(pages,[[1,1],[1,2],[2,1]]);
  assert.equal(writes.length,101);
  assert.deepEqual([...new Set(writes.flat())],['100001','100003']);
  assert.ok(logs.some(message=>message.includes('page unavailable')));
  assert.ok(logs.some(message=>message.includes('在当前商品数据里找不到')));
  writes.length=0;
  await run(['999999'],100);
  assert.deepEqual(writes,[]);
  await run([],1);
  assert.deepEqual(writes,[['100001','100002'],['100003']]);
});

test('selected leads only dispatch selected products from their own category',async()=>{
  const writes=[];
  const result=await runOpportunitySubmission({selectedIds:['L1','L3'],opportunities:[lead('L1','11'),lead('L3','33')],
    selectedProductIds:[' 1 ','3','missing']},{
    loadProducts:()=>[product('1','11'),product('2','11'),product('3','22'),product('4','33')],wait:()=>{},
    submit:({clueId,productItems})=>{writes.push([clueId,productItems.map(item=>item.product_id)]);return {status:'submitted'};}
  });
  assert.deepEqual(writes,[['L1',['1']]]);
  assert.deepEqual(result.results.map(item=>item.opportunityId),['L1']);
});
