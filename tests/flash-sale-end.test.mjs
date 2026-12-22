import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {FLASH_END_DEFAULT_KEYWORD,flashSaleEndSelection,collectUnstartedFlashSales,runFlashSaleEnd} from '../src/flash-sale-end.js';
import {buildFlashSaleEndRequest,listFlashSalesPage,destroyFlashSale} from '../src/flash-sale-end-adapter.js';

const context={sellerId:'7496314056348436617',region:'TH',origin:'https://api16-normal-sg.tiktokshopglobalselling.com'};
const pageUrl='https://seller-th.tiktok.com/promotion/flash_sale';
const promotion=(id,name=FLASH_END_DEFAULT_KEYWORD+'-'+id,status=3)=>({id:String(id),name,status});
const identities={readIdentity:async()=>({sellerId:context.sellerId,region:'TH',local:false})};
const response=payload=>({ok:true,status:200,text:JSON.stringify(payload)});
const sourceClone=value=>JSON.parse(JSON.stringify(value));

test('selection retains original numeric unstarted status and case-sensitive title inclusion',()=>{
  const rows=[promotion(1),promotion(2,'其他活动'),promotion(3,'星轨秒杀',2),promotion(4,'星轨秒杀','3'),promotion(5,'prefix星轨秒杀suffix')];
  assert.deepEqual(flashSaleEndSelection(rows,{keyword:'星轨秒杀'}).map(row=>row.id),['1','5']);
  assert.deepEqual(flashSaleEndSelection(rows,{closeAll:true}).map(row=>row.id),['1','2','5']);
  assert.deepEqual(flashSaleEndSelection([promotion(6,'Aurora')],{keyword:'aurora'}),[]);
});

test('the new default cannot also end legacy or custom promotions, and empty input never implies close-all',()=>{
  const rows=[promotion(1),promotion(2,'极光秒杀-旧活动'),promotion(3,'五一专场')];
  const ids=options=>flashSaleEndSelection(rows,options).map(row=>row.id);
  assert.equal(FLASH_END_DEFAULT_KEYWORD,'星轨秒杀');
  assert.deepEqual(ids({keyword:FLASH_END_DEFAULT_KEYWORD}),['1']);
  assert.deepEqual(ids({keyword:'极光秒杀'}),['2']);
  assert.deepEqual(ids({keyword:'五一'}),['3']);
  for(const options of [{},{keyword:' '},{keyword:''},{closeAll:'false'}])assert.deepEqual(ids(options),[]);
});

test('list pagination starts at index0 and stops only at empty page, total reached or stop',async()=>{
  const calls=[];
  const rows=await collectUnstartedFlashSales(async({index,expected})=>{calls.push(index);if(index)assert.deepEqual(expected,context);return {context,promotions:index===0?[promotion(1),promotion(2,'running',2)]:[promotion(3)],total:3};});
  assert.deepEqual(calls,[0,1]);assert.deepEqual(rows.promotions.map(row=>row.id),['1','3']);
  let indexCalls=0;
  await collectUnstartedFlashSales(async()=>({context,promotions:++indexCalls===1?[promotion(1)]:[],total:null}));
  assert.equal(indexCalls,2);
  const pending=await collectUnstartedFlashSales(async()=>({context,promotions:[promotion(1)],pending:{id:'unknown'}}));
  assert.equal(pending.pending.id,'unknown');assert.deepEqual(pending.promotions,[]);
});

test('listing output agrees with the isolated original page helper and exact page bodies',sourceOnly,async()=>{
  const source=readSourceReference('project/pages/flashSaleEndTools__chance__4jn1G.js');
  const start=source.indexOf('async _0x16c69b => {'),end=source.indexOf('}, []),',start)+1;
  const pages=[[promotion(1),promotion(2,'running',2)],[promotion(3),promotion(4,'typed status','3')]],calls=[];
  const original=vm.runInNewContext('('+source.slice(start,end)+')',{_0x1b2d37(){},_0x2142cf:{current:false},_0x3aea6c:{listPromotionsAPI:async body=>{calls.push(sourceClone(body));return {code:0,data:{promotions:pages[body.index],total_count:4}};}}},{timeout:1000});
  const expected=await original('basic');
  const actual=await collectUnstartedFlashSales(async({index})=>({context,promotions:pages[index],total:4}));
  assert.deepEqual(sourceClone(actual.promotions),sourceClone(expected));
  assert.deepEqual(calls,[{index:0,size:50,status:3,promotion_type:1},{index:1,size:50,status:3,promotion_type:1}]);
});

test('runner ends sequentially, sleeps200 between attempts and preserves original successful summary',async()=>{
  const order=[],waits=[],progress=[];
  const result=await runFlashSaleEnd({keyword:'星轨秒杀',list:async()=>({context,promotions:[promotion(1),promotion(2),promotion(3,'其他')],total:3}),
    end:async({promotionId,expected})=>{assert.deepEqual(expected,context);order.push(promotionId);return {status:promotionId==='1'?'ended':'failed',message:'platform message'};},sleep:async ms=>waits.push(ms),onProgress:state=>progress.push(state)});
  assert.deepEqual(order,['1','2']);assert.deepEqual(waits,[200]);assert.equal(result.phase,'done');assert.equal(result.success,1);assert.equal(result.failed,1);
  assert.equal(result.summary,'共结束 2 个活动，成功 1，失败 1');assert.equal(progress[0].phase,'listing');assert.equal(progress.at(-1).phase,'done');
});

test('normal success and known-failure execution agrees with isolated original page task',sourceOnly,async()=>{
  const source=readSourceReference('project/pages/flashSaleEndTools__chance__4jn1G.js');
  const start=source.indexOf('async _0x537e21 => {'),end=source.indexOf('}, [_0x29e202',start)+1;
  const rows=[promotion(1),promotion(2),promotion(3,'其他')],originalCalls=[],waits=[];
  let originalState={};
  const initial={phase:'idle',total:0,current:0,success:0,failed:0,currentActivityName:'',summary:''};
  const original=vm.runInNewContext('('+source.slice(start,end)+')',{_0x1b2d37(){},_0x2142cf:{current:false},_0x207823:initial,_0x424718(){},
    _0x523be3:value=>{originalState=typeof value==='function'?value(originalState):value;},_0x29e202:async()=>rows,_0xd15926(){},
    _0x3933c4:{Message:{warning(){},error(message){throw new Error(message);}}},_0x5943fe:{sleep:async ms=>waits.push(ms)},
    _0x3aea6c:{getProductDataLoadMode:async()=>'basic',destroyPromotionAPI:async({promotion_id})=>{originalCalls.push(promotion_id);return {code:promotion_id==='1'?0:-1};}}},{timeout:1000});
  await original({keyword:'星轨秒杀'});
  const actualCalls=[],actualWaits=[];
  const actual=await runFlashSaleEnd({keyword:'星轨秒杀',list:async()=>({context,promotions:rows,total:3}),end:async({promotionId})=>{actualCalls.push(promotionId);return {status:promotionId==='1'?'ended':'failed'};},sleep:async ms=>actualWaits.push(ms)});
  assert.deepEqual(actualCalls,originalCalls);assert.deepEqual(actualWaits,waits);
  for(const key of ['phase','total','current','success','failed','summary'])assert.equal(actual[key],originalState[key]);
});

test('stop during a list or an in-flight end permits that request to finish and sends no next request',async()=>{
  let stopped=false,ends=0,lists=0;
  const duringList=await runFlashSaleEnd({closeAll:true,shouldStop:()=>stopped,list:async()=>{lists++;stopped=true;return {context,promotions:[promotion(1)],total:2};},end:async()=>{ends++;}});
  assert.equal(lists,1);assert.equal(ends,0);assert.equal(duringList.summary,'已停止：列表拉取阶段中断');
  stopped=false;
  const duringEnd=await runFlashSaleEnd({closeAll:true,shouldStop:()=>stopped,list:async()=>({context,promotions:[promotion(1),promotion(2)],total:2}),end:async()=>{ends++;stopped=true;return {status:'ended'};},sleep:async()=>{throw new Error('must not wait after stop');}});
  assert.equal(ends,1);assert.equal(duringEnd.success,1);assert.equal(duringEnd.current,1);assert.match(duringEnd.summary,/已停止：已处理 1 \/ 2/);
});

test('unknown results, lost replies, pending state and platform stop flags never issue the next destroy',async()=>{
  for(const behavior of [async()=>({status:'unknown',message:'unknown server outcome'}),async()=>{throw new Error('lost reply');},async()=>undefined]){
    let ends=0;
    const result=await runFlashSaleEnd({closeAll:true,list:async()=>({context,promotions:[promotion(1),promotion(2)],total:2}),end:async options=>{ends++;return behavior(options);},sleep:async()=>{throw new Error('must not retry unknown');}});
    assert.equal(ends,1);assert.equal(result.unknown,1);assert.equal(result.pending.id,'1');assert.equal(result.current,1);
  }
  let ends=0;
  const result=await runFlashSaleEnd({closeAll:true,list:async()=>({context,promotions:[promotion(1)],total:1,pending:{id:'prior'}}),end:async()=>{ends++;}});
  assert.equal(ends,0);assert.equal(result.pending.id,'prior');
  const verification=await runFlashSaleEnd({closeAll:true,list:async()=>({context,promotions:[promotion(1),promotion(2)],total:2}),end:async()=>({status:'failed',stop:true,manualVerification:true})});
  assert.equal(verification.current,1);assert.equal(verification.failed,1);assert.equal(verification.unknown,0);
});

test('request builders agree with original promotion body builders and use only source query keys',sourceOnly,()=>{
  const exported={};
  const factory=vm.runInNewContext(readSourceReference('project/common/tiktokProductData__background__2HZsl.js'),{_0x61643e(){},_0x18aadf(){},a14_0x38d6(){},a0_0x59b2(){}},{timeout:1000});
  factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exported);
  const list=buildFlashSaleEndRequest(context,'list',{index:2,query:{fp:'observed','X-Bogus':'stale',oec_seller_id:'wrong'}});
  assert.equal(new URL(list.url).pathname,'/api/v1/promotion/list');assert.equal(list.body,JSON.stringify(exported.buildListPromotionsRequestBody({index:2,size:50,status:3,promotion_type:1})));
  const end=buildFlashSaleEndRequest(context,'end',{promotionId:'1737520807745127561'});
  assert.equal(new URL(end.url).pathname,'/api/v1/promotion/destroy');assert.equal(end.body,JSON.stringify(exported.buildDestroyPromotionRequestBody({promotion_id:'1737520807745127561'})));
  assert.equal(end.headers['agw-js-conv'],'str');assert.equal(end.headers['x-tt-oec-region'],'TH');
  assert.equal(new URL(list.url).searchParams.get('oec_seller_id'),context.sellerId);assert.equal(new URL(list.url).searchParams.has('X-Bogus'),false);
});

test('merchant list binds seller before and after reading, preserves long IDs and never accepts a fake empty response',async()=>{
  let identityReads=0,body;
  const result=await listFlashSalesPage({index:0},pageUrl,null,async()=>{},async(_,url,region,text)=>{body=JSON.parse(text);assert.equal(region,'TH');return response({code:0,data:{promotions:[promotion('1737520807745127561')],total_count:1}});},
    {readIdentity:async()=>{identityReads++;return {sellerId:context.sellerId,region:'TH',local:false};}});
  assert.equal(identityReads,2);assert.equal(result.promotions[0].id,'1737520807745127561');assert.deepEqual(body,{index:0,size:50,status:3,promotion_type:1});
  await assert.rejects(()=>listFlashSalesPage({},pageUrl,null,async()=>{},async()=>response({code:0,data:{}}),identities),/缺少活动数据/);
  await assert.rejects(()=>listFlashSalesPage({},pageUrl,null,async()=>{},async()=>({ok:false,status:200,text:'<html>',headerChallenge:true}),identities),error=>error.manualVerification===true);
});

test('destroy distinguishes confirmed success/failure, verification and every uncertain transport outcome',async()=>{
  const args={promotionId:'1737520807745127561',expected:context};
  const execute=transport=>destroyFlashSale(args,pageUrl,null,async()=>{},transport,identities);
  assert.equal((await execute(async()=>response({code:0}))).status,'ended');
  const failure=await execute(async()=>response({code:10,message:'platform rejection'}));assert.equal(failure.status,'failed');assert.equal(failure.message,'platform rejection');
  const verify=await execute(async()=>response({code:10000}));assert.equal(verify.status,'failed');assert.equal(verify.stop,true);assert.equal(verify.manualVerification,true);
  for(const transport of [async()=>null,async()=>{throw new Error('network');},async()=>({ok:true,status:200,text:'bad-json'}),async()=>({ok:false,status:503,text:'{"code":0}'}),async()=>({...response({code:0}),headerChallenge:true})]){
    const unknown=await execute(transport);assert.equal(unknown.status,'unknown');assert.equal(unknown.stop,true);
  }
});

test('nested platform rejection and malformed codes cannot be reported as successful ends or lists',async()=>{
  const args={promotionId:'1',expected:context};
  for(const payload of [{code:0,data:{code:170123,message:'nested rejection'}},{code:0,base_resp:{code:170124,message:'base rejection'}}]){
    const result=await destroyFlashSale(args,pageUrl,null,async()=>{},async()=>response(payload),identities);
    assert.equal(result.status,'failed');assert.match(result.message,/rejection/);
    await assert.rejects(()=>listFlashSalesPage({},pageUrl,null,async()=>{},async()=>response({...payload,data:{...payload.data,promotions:[]}}),identities),/rejection/);
  }
  for(const payload of [{code:false},{code:null},{code:{}},{code:0,data:{code:false}},{code:0,base_resp:{code:null}},{code:0,data:{code:'bad'}}]){
    const result=await destroyFlashSale(args,pageUrl,null,async()=>{},async()=>response(payload),identities);
    assert.equal(result.status,'unknown',JSON.stringify(payload));assert.equal(result.stop,true);
  }
  assert.equal((await destroyFlashSale(args,pageUrl,null,async()=>{},async()=>response({code:'0',data:{code:'0'},base_resp:{code:0}}),identities)).status,'ended');
});

test('pre-send scope failures cannot write and post-send scope changes stop with an uncertain result',async()=>{
  let requests=0;
  await assert.rejects(()=>destroyFlashSale({promotionId:'1',expected:{...context,sellerId:'other'}},pageUrl,null,async()=>{},async()=>{requests++;},identities),error=>error.outcomeUnknown===false);
  assert.equal(requests,0);
  let sent=false;
  const result=await destroyFlashSale({promotionId:'1',expected:context},pageUrl,null,async()=>{if(sent)throw Object.assign(new Error('changed'),{scopeChanged:true});},async()=>{sent=true;return response({code:0});},identities);
  assert.equal(result.status,'unknown');assert.equal(result.scopeChanged,true);assert.equal(result.stop,true);
});
