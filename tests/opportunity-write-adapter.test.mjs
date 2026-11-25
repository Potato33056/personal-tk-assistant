import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {submitOpportunityRelation,fetchOpportunityRelationInPage} from '../src/opportunity-write-adapter.js';
import {merchantApiOrigin} from '../src/product-adapter.js';
import {opportunitySubmissionStorageKeys,runOpportunitySubmission} from '../src/opportunity-actions.js';

const sellerId='9007199254740993123',productId='9007199254740993456',leadId='9007199254740993789';
const fixturePage='https://seller-th.tiktok.com/product/opportunity';
const expected={sellerId,region:'TH',origin:'https://seller-th.tiktok.com'};
const input=(overrides={})=>({expected,clueId:leadId,optionPpportunityType:111111,
  productItems:[{product_id:productId,title:'ชื่อจริง Original 👕',update_title:false}],...overrides});
const identity=(region='TH',local=true,id=sellerId)=>new Response(`{"code":0,"data":{"seller":{"seller_id":${id},"shop_region":${JSON.stringify(region)},"seller_type":${local?2:1}}}}`);
const successful={ok:true,status:200,text:'{"code":0,"message":"success"}'};

test('all 54 actual public configs reach the native write with their real extraPost, title policy and exact IDs',async t=>{
  const snapshot=JSON.parse(readFileSync(new URL('../.trellis/tasks/11-24-business-parity-audit/research/0.2.37-opportunity-config.json',import.meta.url),'utf8'));
  for(const [market,{list}] of Object.entries(snapshot.regions)){
    const local=market.startsWith('LOCAL-'),region=market.replace(/^LOCAL-/,''),origin=merchantApiOrigin({region,local});
    const page=local?origin+'/homepage':'https://seller.tiktokshopglobalselling.com/homepage';
    const mock=t.mock.method(globalThis,'fetch',async url=>{assert.equal(new URL(url).pathname,'/api/v3/seller/common/get');return identity(region,local);});
    for(const type of list){
      let captured,marked=0;
      const result=await submitOpportunityRelation(input({expected:{sellerId,region,origin},optionPpportunityType:type.val}),page,null,async()=>{},
        async(...args)=>{assert.equal(marked,1,'write follows durable mark');captured=args;return successful;},async()=>{marked++;});
      assert.equal(result.status,'submitted',market);
      const [requestPage,address,headerRegion,text]=captured,url=new URL(address),body=JSON.parse(text);
      assert.equal(requestPage,page);assert.equal(headerRegion,region);assert.equal(url.origin,origin);
      assert.equal(url.pathname,'/api/v1/product/oc/seller_product_opportunity/relate');
      assert.equal(url.searchParams.get('oec_seller_id'),sellerId);assert.equal(body.lead_id,leadId);
      assert.equal(body.user_action,type.extraPost.user_action);
      assert.equal(body.opportunity_type,type.extraPost.opportunity_type??null);
      assert.deepEqual(body.relate_product_items,type.extraPost.opportunity_type===2?
        [{tts_product_id:productId,title:'ชื่อจริง Original 👕',update_title:true}]:[{tts_product_id:productId}]);
    }
    mock.mock.restore();
  }
});

test('native MAIN request uses original relate headers, current merchant credentials and allowed query fields only',async t=>{
  const previousLocation=globalThis.location;globalThis.location={href:fixturePage};
  const calls=[];let marked=false;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(new URL(url).pathname==='/api/v3/seller/common/get')return identity();
    assert.equal(marked,true);calls.push({url:new URL(url),init});return Response.json({code:0,message:'success'});
  });
  try{
    const context={sellerId,origin:expected.origin,query:{locale:'th-TH',language:'th-TH',timezone_name:'Asia/Bangkok',
      timezone_offset:'-420',fp:'fixture-fingerprint',oec_seller_id:'foreign-id',csrfToken:'must-not-forward',Authorization:'must-not-forward'}};
    assert.equal((await submitOpportunityRelation(input(),fixturePage,context,async()=>{},fetchOpportunityRelationInPage,async()=>{marked=true;})).status,'submitted');
    assert.equal(calls.length,1);const {url,init}=calls[0];
    assert.equal(url.searchParams.get('oec_seller_id'),sellerId);assert.equal(url.searchParams.get('locale'),'th-TH');
    assert.equal(url.searchParams.get('timezone_name'),'Asia/Bangkok');assert.equal(url.searchParams.get('fp'),'fixture-fingerprint');
    assert.equal(url.searchParams.has('csrfToken'),false);assert.equal(url.searchParams.has('Authorization'),false);
    assert.equal(init.method,'POST');assert.equal(init.mode,'cors');assert.equal(init.credentials,'include');assert.equal(init.redirect,'error');
    assert.equal(init.headers['x-tt-oec-region'],'TH');assert.equal(init.headers['content-type'],'application/json');
    assert.equal(init.headers['agw-js-conv'],undefined);
    assert.equal(JSON.parse(init.body).relate_product_items[0].tts_product_id,productId);
  }finally{if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation;}
});

test('wrong-shop query context is ignored and missing optional type config keeps the original base request',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());let captured;
  const result=await submitOpportunityRelation(input({optionPpportunityType:'unknown-value'}),fixturePage,
    {sellerId:'foreign',origin:expected.origin,query:{locale:'wrong',fp:'wrong'}},async()=>{},async(...args)=>{captured=args;return successful;},async()=>{});
  assert.equal(result.status,'submitted');const url=new URL(captured[1]),body=JSON.parse(captured[3]);
  assert.equal(url.searchParams.get('locale'),'zh-CN');assert.equal(url.searchParams.has('fp'),false);
  assert.equal(body.opportunity_type,null);assert.deepEqual(body.relate_product_items,[{tts_product_id:productId}]);
});

test('invalid source IDs or missing type-2 original title never create a pending mark or native write',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());let marks=0,writes=0;
  for(const options of [input({clueId:''}),input({clueId:123}),input({productItems:[]}),
    input({productItems:[{product_id:123,title:'title'}]}),input({productItems:[{product_id:productId}]})]){
    await assert.rejects(submitOpportunityRelation(options,fixturePage,null,async()=>{},async()=>{writes++;return successful;},async()=>{marks++;}));
  }
  assert.equal(marks,0);assert.equal(writes,0);
});

test('preflight shop/region/origin or epoch changes reject before persistence and merchant writes',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());let marks=0,writes=0;
  for(const options of [input({expected:{...expected,sellerId:'2'}}),input({expected:{...expected,region:'US'}}),input({expected:{...expected,origin:'https://other.test'}})]){
    await assert.rejects(submitOpportunityRelation(options,fixturePage,null,async()=>{},async()=>{writes++;},async()=>{marks++;}),error=>error.scopeChanged===true);
  }
  await assert.rejects(submitOpportunityRelation(input(),fixturePage+'?oec_seller_id=2',null,async()=>{},async()=>{writes++;},async()=>{marks++;}),error=>error.scopeChanged===true);
  await assert.rejects(submitOpportunityRelation(input(),fixturePage,null,async()=>{throw Object.assign(new Error('epoch changed'),{scopeChanged:true});},async()=>{writes++;},async()=>{marks++;}),/epoch/);
  assert.equal(marks,0);assert.equal(writes,0);
});

test('pending persistence failure cannot fall through to a native request',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());let writes=0;
  await assert.rejects(submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>{writes++;},async()=>{throw new Error('storage failed');}),/storage/);
  assert.equal(writes,0);
});

test('mixed successful and rejected batches retain exact confirmed IDs and real partial-failure metadata',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());
  const confirmed=[],records=[],batches=[];
  const products=Array.from({length:7},(_,index)=>({product_id:productId+String(index),product_name:'实际原标题'+index,
    category_id:'77',category_name:'真实类目',leaf_level:3,total_stock:1}));
  const result=await runOpportunitySubmission({opportunityType:111111},{loadProducts:async()=>products,
    listOpportunities:async()=>[{lead_id:leadId,lead_name:'真实商机',level3_cate_name_key:'magellan_77'}],
    submit:options=>submitOpportunityRelation({...options,expected},fixturePage,null,async()=>{},async(_page,_url,_region,text)=>{
      const body=JSON.parse(text);batches.push(body);
      return batches.length===1?successful:{...successful,text:'{"code":170123,"message":"第二批明确拒绝"}'};
    },async()=>{}),saveSubmittedIds:async(_clue,ids)=>confirmed.push(...ids),saveRecord:async record=>records.push(record),wait:async()=>{}});
  assert.deepEqual(batches.map(batch=>batch.relate_product_items.length),[5,2]);
  assert.deepEqual(confirmed,products.slice(0,5).map(product=>product.product_id));
  assert.equal(result.progress.totalSubmittedProducts,5);assert.equal(result.results[0].failedProducts,2);
  assert.equal(records[0].status,'submitted');assert.equal(records[0].product_count,5);
  assert.equal(records[0].submit_result.success_count,5);assert.equal(records[0].submit_result.failed_count,2);
  assert.equal(records[0].submit_result.message,'第二批明确拒绝');
});

test('transport, malformed replies and incomplete success stay unknown with no adapter retry',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());
  for(const response of [null,{ok:false,status:502,text:'bad gateway'},
    {ok:true,status:200,text:'not json'},{ok:true,status:200,text:'{"code":0}'},
    {ok:true,status:200,text:'{"message":"success"}'},{ok:true,status:200,text:'{"code":false,"message":"success"}'},
    {ok:true,status:200,text:'{"code":{},"message":"success"}'},{ok:true,status:200,text:'{"code":[],"message":"success"}'},
    {ok:true,status:200,text:'{"code":0,"message":"success","data":{"code":false}}'}]){
    let writes=0,marks=0;
    const result=await submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>{writes++;return response;},async()=>{marks++;});
    assert.equal(result.status,'unknown',JSON.stringify(response));assert.equal(result.stop,true);assert.equal(writes,1);assert.equal(marks,1);
  }
  const result=await submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>{throw new TypeError('network failed');},async()=>{});
  assert.equal(result.status,'unknown');assert.equal(result.stop,true);
});

test('explicit platform rejection and verification remain distinct from transport ambiguity',async t=>{
  t.mock.method(globalThis,'fetch',async()=>identity());
  for(const [response,status] of [
    [{...successful,text:'{"code":170123,"message":"平台拒绝"}'},'failed'],
    [{...successful,text:'{"code":0,"message":"success","data":{"code":170123,"message":"内部业务拒绝"}}'},'failed'],
    [{...successful,text:'{"code":10000,"message":"verify"}'},'failed'],
    [{...successful,headerChallenge:true},'unknown'],
    [{...successful,text:'{"code":0,"message":"success","base_resp":{"code":"10000"}}'},'unknown']]){
    const result=await submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>response,async()=>{});
    assert.equal(result.status,status);
    if(response.text.includes('内部业务拒绝'))assert.equal(result.message,'内部业务拒绝');
    if(response.text.includes('10000')||response.headerChallenge)assert.equal(result.stop,true);
  }
});

test('after-send identity or page changes remain unknown while preflight is still strict',async t=>{
  let writes=0;
  t.mock.method(globalThis,'fetch',async()=>identity('TH',true,writes?'9007199254740993999':sellerId));
  const result=await submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>{writes++;return successful;},async()=>{});
  assert.equal(writes,1);assert.equal(result.status,'unknown');assert.equal(result.stop,true);
});

test('identity changes while the durable pending mark is being saved still prevent the native write',async t=>{
  let changed=false,writes=0;
  t.mock.method(globalThis,'fetch',async()=>identity('TH',true,changed?'9007199254740993999':sellerId));
  const result=await submitOpportunityRelation(input(),fixturePage,null,async()=>{},async()=>{writes++;return successful;},
    async()=>{await Promise.resolve();changed=true;});
  assert.equal(writes,0);assert.equal(result.status,'unknown');assert.equal(result.stop,true);
});

test('MAIN-world helper neither starts on another page nor returns a stale response after navigation',async t=>{
  const previousLocation=globalThis.location;let writes=0;
  t.mock.method(globalThis,'fetch',async()=>{writes++;globalThis.location.href='https://seller-th.tiktok.com/other';return Response.json({code:0,message:'success'});});
  try{
    globalThis.location={href:'https://seller-th.tiktok.com/other'};
    assert.equal(await fetchOpportunityRelationInPage(fixturePage,'https://seller-th.tiktok.com/api/test','TH','{}'),null);assert.equal(writes,0);
    globalThis.location.href=fixturePage;
    assert.equal(await fetchOpportunityRelationInPage(fixturePage,'https://seller-th.tiktok.com/api/test','TH','{}'),null);assert.equal(writes,1);
  }finally{if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation;}
});

test('actual background RPC persists pending before native write, records IDs atomically, and requires ACK for unknown',async t=>{
  const previousChrome=globalThis.chrome,previousLocation=globalThis.location,previousPolicy=globalThis.TKPagePolicy;
  const data={},listeners=[],pendingKey=`opportunity-pending:TH:${sellerId}`,idsKey=opportunitySubmissionStorageKeys(expected).submittedIds;
  let native='success',writes=0,failIds=false,holdRemove=false,removeStarted,releaseRemove;
  const get=async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in data).map(key=>[key,data[key]]));
  const chrome={runtime:{id:'opportunity-fixture',getURL:path=>`chrome-extension://opportunity-fixture/${path}`,
    onInstalled:{addListener(){}},onMessage:{addListener:listener=>listeners.push(listener)}},
    storage:{local:{get,set:async values=>{if(failIds&&idsKey in values)throw new Error('ID storage failed');Object.assign(data,values);},
      remove:async keys=>{
        if(holdRemove){holdRemove=false;removeStarted();await new Promise(resolve=>{releaseRemove=resolve;});}
        for(const key of Array.isArray(keys)?keys:[keys])delete data[key];
      },setAccessLevel(){}},
    session:{get:async()=>({}),set:async()=>{},remove:async()=>{},setAccessLevel(){}},onChanged:{addListener(){}}},
    tabs:{onRemoved:{addListener(){}},get:async()=>({id:1,url:fixturePage}),query:async()=>[],sendMessage:async()=>{}},action:{onClicked:{addListener(){}}},
    scripting:{executeScript:async({func,args})=>[{result:func.name==='readSellerPageQuery'?{sellerId,origin:expected.origin,query:{}}:await func(...args)}]}};
  globalThis.chrome=chrome;globalThis.location={href:fixturePage};
  t.mock.method(globalThis,'fetch',async url=>{
    if(new URL(url).pathname==='/api/v3/seller/common/get')return identity();
    assert.ok(data[pendingKey],'background mark is durable before native fetch');writes++;
    if(native==='throw')throw new Error('network failed');
    return Response.json({code:0,...(native==='incomplete'?{}:{message:'success'})});
  });
  try{
    await import('../src/background.js?opportunity-rpc-test');assert.ok(listeners.length>0);
    const sender={id:chrome.runtime.id,url:chrome.runtime.getURL('app.html'),tab:{id:1,url:fixturePage},frameId:1};
    const rpc=message=>new Promise(resolve=>{assert.equal(listeners.some(listener=>listener(message,sender,resolve)===true),true);});
    chrome.runtime.sendMessage=rpc;
    const platform=await import('../src/platform.js?opportunity-native-rpc-check');
    const submit=()=>rpc({type:'SUBMIT_OPPORTUNITY_RELATION',options:input(),contextEpoch:0});
    let result=await submit();assert.equal(result.ok,true);assert.equal(result.data.status,'submitted');
    assert.deepEqual(data[idsKey][leadId],[productId]);assert.equal(pendingKey in data,false);
    assert.equal((await platform.submitOpportunityRelation(input(),0)).status,'submitted');
    await platform.saveOpportunitySubmissionRecord(expected,{opportunity_id:leadId,submit_time:Date.now(),product_count:1,status:'submitted'},0);
    assert.equal(data[opportunitySubmissionStorageKeys(expected).records][leadId].product_count,1);
    native='incomplete';result=await submit();assert.equal(result.data.status,'unknown');assert.ok(data[pendingKey]);
    const firstPending=structuredClone(data[pendingKey]);assert.equal(typeof firstPending.operationId,'string');
    const count=writes;result=await submit();assert.equal(result.ok,false);assert.match(result.error,/待确认/);assert.equal(writes,count);
    await platform.acknowledgeOpportunityResult(expected,0,firstPending);assert.equal(pendingKey in data,false);
    native='success';failIds=true;result=await submit();assert.equal(result.data.status,'unknown');assert.match(result.data.message,/去重记录保存失败/);assert.ok(data[pendingKey]);
    const secondPending=structuredClone(data[pendingKey]);assert.notEqual(secondPending.operationId,firstPending.operationId);
    await assert.rejects(platform.acknowledgeOpportunityResult(expected,0,firstPending),/已更新/);
    assert.deepEqual(data[pendingKey],secondPending,'stale panel cannot erase the new pending marker');
    failIds=false;holdRemove=true;
    const started=new Promise(resolve=>{removeStarted=resolve;});
    const acknowledgment=platform.acknowledgeOpportunityResult(expected,0,secondPending);
    await started;
    result=await submit();assert.equal(result.ok,false);assert.match(result.error,/正在处理/);
    assert.deepEqual(data[pendingKey],secondPending,'ACK holds the same merchant lock until removal completes');
    releaseRemove();await acknowledgment;assert.equal(pendingKey in data,false);
    native='throw';result=await submit();assert.equal(result.data.status,'unknown');assert.ok(data[pendingKey]);
    // A changed epoch cannot clear an unknown result for another document.
    result=await rpc({type:'ACK_OPPORTUNITY_RESULT',expected,contextEpoch:1,pendingToken:JSON.stringify(data[pendingKey])});assert.equal(result.ok,false);assert.ok(data[pendingKey]);
    await assert.rejects(platform.submitOpportunityRelation(input(),1),error=>error.scopeChanged===true);
  }finally{
    if(previousChrome===undefined)delete globalThis.chrome;else globalThis.chrome=previousChrome;
    if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation;
    if(previousPolicy===undefined)delete globalThis.TKPagePolicy;else globalThis.TKPagePolicy=previousPolicy;
  }
});

test('platform transport loss returns an unknown stop result without an automatic second RPC',async()=>{
  const previousChrome=globalThis.chrome;let calls=0;
  globalThis.chrome={runtime:{id:'transport-fixture',sendMessage:async()=>{calls++;throw new Error('response channel closed');}}};
  try{
    const platform=await import('../src/platform.js?opportunity-lost-receipt-check');
    const result=await platform.submitOpportunityRelation(input(),0);
    assert.equal(result.status,'unknown');assert.equal(result.stop,true);assert.equal(calls,1);
  }finally{if(previousChrome===undefined)delete globalThis.chrome;else globalThis.chrome=previousChrome;}
});
