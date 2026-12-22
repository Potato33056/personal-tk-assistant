import test from 'node:test';
import assert from 'node:assert/strict';
import {runFlashSaleEnd} from '../src/flash-sale-end.js';

const sellerId='7496314056348436617',promotionId='1737520807745127561';
const page='https://seller-th.tiktok.com/promotion/marketing-tools/management?tab=3';
const expected={sellerId,region:'TH',origin:'https://seller-th.tiktok.com'};
const pendingKey=`flash-sale-pending:TH:${sellerId}`;

test('actual flash-end worker RPC enforces frame0/source route/epoch and shares create/end lock and durable pending',async t=>{
  const prior={chrome:globalThis.chrome,location:globalThis.location,window:globalThis.window,policy:globalThis.TKPagePolicy};
  const data={},listeners=[];let tabUrl=page,native='success',destroyCalls=0,listCalls=0,failSet=false,failRemove=false,resolveNative,holdNextPendingRead=false,releasePendingRead;
  const get=async keys=>{if(holdNextPendingRead&&keys===pendingKey){holdNextPendingRead=false;await new Promise(resolve=>{releasePendingRead=resolve;});}return Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]));};
  const chrome={runtime:{id:'flash-end-fixture',getURL:path=>`chrome-extension://flash-end-fixture/${path}`,onInstalled:{addListener(){}},onMessage:{addListener:listener=>listeners.push(listener)}},
    storage:{local:{get,set:async values=>{if(failSet&&pendingKey in values)throw new Error('pending storage failed');Object.assign(data,values);},
      remove:async keys=>{if(failRemove)throw new Error('pending removal failed');for(const key of Array.isArray(keys)?keys:[keys])delete data[key];},setAccessLevel(){}},
      session:{get:async()=>({pageEpochs:{1:7}}),set:async()=>{},remove:async()=>{},setAccessLevel(){}},onChanged:{addListener(){}}},
    tabs:{onRemoved:{addListener(){}},get:async()=>({id:1,url:tabUrl}),query:async()=>[],sendMessage:async()=>{}},action:{onClicked:{addListener(){}}},
    scripting:{executeScript:async({func,args})=>[{result:func.name==='readSellerPageQuery'?{sellerId,origin:expected.origin,query:{timezone_name:'Asia/Bangkok'}}:await func(...args)}]}};
  globalThis.chrome=chrome;globalThis.location={href:page};globalThis.window={fetch:(...args)=>fetch(...args)};
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const path=new URL(url).pathname;
    if(path==='/api/v3/seller/common/get')return new Response(`{"code":0,"data":{"seller":{"seller_id":${sellerId},"shop_region":"TH","seller_type":2}}}`);
    if(path==='/api/v1/promotion/list'){listCalls++;return Response.json({code:0,data:{promotions:[{id:promotionId,name:'极光秒杀',status:3}],total_count:1}});}
    assert.equal(path,'/api/v1/promotion/destroy');assert.equal(JSON.parse(init.body).promotion_id,promotionId);
    assert.equal(data[pendingKey]?.kind,'end','durable same-scope intent precedes every native write');destroyCalls++;
    if(native==='unknown')throw new Error('transport lost');
    if(native==='deferred')return new Promise(resolve=>{resolveNative=()=>resolve(Response.json({code:0}));});
    if(native==='reject')return Response.json({code:170123,message:'platform rejected'});
    if(native==='nested-reject')return Response.json({code:0,data:{code:170124,message:'nested rejected'}});
    return Response.json({code:0});
  });
  try{
    await import('../src/background.js?flash-end-rpc-fixture');assert.ok(listeners.length>0);
    const sender=overrides=>({id:chrome.runtime.id,url:tabUrl,tab:{id:1,url:tabUrl},frameId:0,...overrides});
    const rpc=(type,options={},extra={},sentBy=sender())=>new Promise(resolve=>{assert.equal(listeners.some(listener=>listener({type,options,contextEpoch:7,...extra},sentBy,resolve)===true),true);});
    const end=()=>rpc('FLASH_END_ONE',{promotionId,name:'极光秒杀',expected});
    const acknowledge=()=>rpc('FLASH_END_ACK',{expected,...(data[pendingKey]?{pendingToken:JSON.stringify(data[pendingKey])}:{})});

    let result=await rpc('FLASH_END_LIST',{}, {},sender({frameId:1}));assert.equal(result.ok,false);assert.equal(listCalls,0);
    result=await rpc('FLASH_END_LIST',{}, {contextEpoch:6});assert.equal(result.ok,false);assert.equal(listCalls,0);
    result=await rpc('FLASH_END_LIST',{}, {},sender({url:'https://evil.invalid/promotion/marketing-tools/management?tab=3'}));assert.equal(result.ok,false);
    tabUrl='https://seller-th.tiktok.com/product/manage';result=await rpc('FLASH_END_LIST');assert.equal(result.ok,false);assert.equal(listCalls,0);tabUrl=page;
    result=await rpc('FLASH_END_LIST',{expected:{...expected,sellerId:'2'}});assert.equal(result.ok,false);assert.equal(listCalls,0);

    result=await rpc('FLASH_END_LIST');assert.equal(result.ok,true);assert.equal(result.data.promotions[0].id,promotionId);assert.equal(listCalls,1);
    result=await rpc('FLASH_END_PENDING',{}, {},sender({url:'https://seller-th.tiktok.com/product/manage'}));assert.equal(result.ok,true,'Chrome initial document sender URL remains valid after a verified same-origin SPA navigation');
    data.jg_flash_sale_end_title_keyword='仅处理五月旧活动';
    assert.equal((await rpc('FLASH_END_PENDING')).data.keyword,'仅处理五月旧活动');
    result=await rpc('FLASH_END_SAVE_KEYWORD',{}, {keyword:'极光秒杀'});assert.equal(result.ok,true);assert.equal(data.xg_flash_sale_end_title_keyword,'极光秒杀');
    assert.equal(data.jg_flash_sale_end_title_keyword,'仅处理五月旧活动');
    result=await rpc('FLASH_END_SAVE_KEYWORD',{}, {keyword:'x'.repeat(31)});assert.equal(result.ok,false);
    result=await end();assert.equal(result.data.status,'ended');assert.equal(pendingKey in data,false);
    native='reject';result=await end();assert.equal(result.data.status,'failed');assert.equal(pendingKey in data,false);
    native='nested-reject';result=await end();assert.equal(result.data.status,'failed');assert.equal(pendingKey in data,false);

    native='unknown';result=await end();assert.equal(result.data.status,'unknown');assert.equal(data[pendingKey].kind,'end');
    const count=destroyCalls;
    result=await end();assert.equal(result.data.status,'unknown');assert.equal(destroyCalls,count,'unknown blocks retry');
    result=await rpc('FLASH_END_LIST');assert.equal(result.data.pending.kind,'end');assert.deepEqual(result.data.promotions,[]);assert.equal(listCalls,1);
    const panelSender=sender({url:chrome.runtime.getURL('app.html'),frameId:1});
    result=await rpc('CREATE_FLASH_SALE_BATCH',{}, {expected},panelSender);assert.equal(result.data.status,'unknown');assert.equal(destroyCalls,count,'create observes the same pending key');
    result=await rpc('FLASH_END_PENDING');assert.equal(result.data.pending.kind,'end');assert.equal(result.data.keyword,'极光秒杀');
    result=await acknowledge();assert.equal(result.ok,true);assert.equal(pendingKey in data,false);

    data[pendingKey]={name:'previous create',start:100,end:200};
    result=await end();assert.equal(result.data.status,'unknown');assert.equal(result.data.pending.name,'previous create');assert.equal(destroyCalls,count);
    result=await acknowledge();assert.equal(result.ok,true);

    failSet=true;native='success';result=await end();assert.equal(result.ok,false);assert.equal(result.outcomeUnknown,false);assert.equal(destroyCalls,count);failSet=false;
    native='deferred';const inFlight=end();
    while(!resolveNative)await new Promise(resolve=>setImmediate(resolve));
    result=await end();assert.equal(result.ok,false);assert.match(result.error,/正在进行/);
    result=await rpc('CREATE_FLASH_SALE_BATCH',{}, {expected},panelSender);assert.equal(result.ok,false);assert.match(result.error,/仍在处理/);
    result=await acknowledge();assert.equal(result.ok,false);assert.match(result.error,/等待/);
    resolveNative();assert.equal((await inFlight).data.status,'ended');assert.equal(pendingKey in data,false);

    failRemove=true;native='success';result=await end();assert.equal(result.data.status,'ended');assert.equal(result.data.stop,true);assert.ok(result.data.pending);assert.ok(data[pendingKey]);
    failRemove=false;result=await acknowledge();assert.equal(result.ok,true);
    result=await acknowledge();assert.equal(result.ok,true,'ACK is idempotent with no pending operation');
    data[pendingKey]={kind:'end',id:promotionId,name:'new operation',startedAt:200};
    result=await rpc('FLASH_END_ACK',{expected,pendingToken:JSON.stringify({kind:'end',id:promotionId,name:'old operation',startedAt:100})});
    assert.equal(result.ok,false);assert.match(result.error,/核对记录已更新/);assert.equal(data[pendingKey].startedAt,200);
    result=await rpc('FLASH_END_ACK',{expected});assert.equal(result.ok,false,'missing token cannot clear a current pending marker');
    result=await acknowledge();assert.equal(result.ok,true);
    data[pendingKey]={kind:'end',id:promotionId,name:'needs ACK',startedAt:300};holdNextPendingRead=true;
    const ackInFlight=acknowledge();while(!releasePendingRead)await new Promise(resolve=>setImmediate(resolve));
    result=await end();assert.equal(result.ok,false);assert.match(result.error,/正在进行/,'ACK owns the same promotion lock while awaiting storage');
    result=await rpc('CREATE_FLASH_SALE_BATCH',{}, {expected},panelSender);assert.equal(result.ok,false);assert.match(result.error,/仍在处理/);
    releasePendingRead();assert.equal((await ackInFlight).ok,true);
    result=await rpc('GET_PAGE_TOOLS');assert.equal(result.epoch,7);
    result=await rpc('PAGE_CONTEXT_CHANGED');assert.equal(result.epoch,8);
    result=await rpc('FLASH_END_LIST');assert.equal(result.ok,false,'old content-script epoch cannot list after context change');
    result=await rpc('GET_PAGE_TOOLS');assert.equal(result.epoch,8,'content reload can recover the worker epoch');
    result=await rpc('FLASH_END_PENDING',{}, {contextEpoch:8});assert.equal(result.ok,true);
  }finally{
    for(const [key,value] of Object.entries(prior)){const globalKey=key==='policy'?'TKPagePolicy':key;if(value===undefined)delete globalThis[globalKey];else globalThis[globalKey]=value;}
  }
});

test('shared pending records remain generic and a confirmed end with pending-cleanup failure stays blocked in the runner',async()=>{
  const pending={name:'previous create',start:100,end:200};
  let result=await runFlashSaleEnd({closeAll:true,list:async()=>({context:expected,promotions:[],total:0,pending}),end:async()=>{throw new Error('must not write');}});
  assert.match(result.summary,/活动操作结果待确认/);assert.doesNotMatch(result.summary,/上一笔结束结果/);
  result=await runFlashSaleEnd({closeAll:true,list:async()=>({context:expected,promotions:[{id:promotionId,name:'极光秒杀',status:3}],total:1}),end:async()=>({status:'ended',pending:{kind:'end',id:promotionId},stop:true})});
  assert.equal(result.success,1);assert.equal(result.pending.id,promotionId);assert.equal(result.current,1);
});
