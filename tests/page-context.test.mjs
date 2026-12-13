import test from 'node:test';
import assert from 'node:assert/strict';
import {sendBackgroundMessage} from '../src/background-message-retry.js';
const listeners={storage:[]};let currentUrl='https://seller-us.tiktok.com/product/manage',runScript;
let session={pageEpochs:{42:7}},local={pageTools:{showTikTokSellerBtn:false,apiKey:'must-not-leave-private-settings'}};
const messages=[];
globalThis.chrome={runtime:{id:'test-extension',getURL:path=>'chrome-extension://test-extension/'+path,onInstalled:{addListener(){}},onMessage:{addListener:fn=>listeners.message=fn}},action:{onClicked:{addListener(){}}},tabs:{onRemoved:{addListener(){}},get:async id=>({id,url:currentUrl}),query:async()=>[{id:42}],sendMessage:async(...args)=>messages.push(args)},storage:{onChanged:{addListener:fn=>listeners.storage.push(fn)},local:{get:async()=>local,setAccessLevel:async()=>{}},session:{get:async()=>session,set:async value=>{session={...session,...value};},setAccessLevel:async()=>{}}},scripting:{executeScript:async()=>runScript()}};
await import('../src/background.js?context-tests');
const frame={id:'test-extension',url:'chrome-extension://test-extension/app.html?embedded=1',frameId:4,tab:{id:42}};
function message(input,sender=frame){return new Promise(resolve=>listeners.message(input,sender,resolve));}

test('后台休眠后从session恢复上下文代次；独立扩展页不会连到卖家',async()=>{
  const connected=await message({type:'CONTEXT'});assert.equal(connected.data.epoch,7);assert.equal(connected.data.canReadProducts,true);
  const standalone=await message({type:'CONTEXT'},{...frame,tab:undefined});assert.equal(standalone.data.connected,false);
});
test('后台启动重试只接受未投递错误，已投递但回信断开时不会重发',async()=>{
  const request={type:'READ_PRODUCTS'},waited=[];
  let attempts=0;
  const result=await sendBackgroundMessage(request,{
    send:async message=>{
      assert.equal(message,request);
      if(++attempts<3)throw Error('Could not establish connection. Receiving end does not exist.');
      return {ok:true};
    },
    wait:ms=>waited.push(ms)
  });
  assert.deepEqual(result,{ok:true});
  assert.deepEqual(waited,[250,500]);
  attempts=0;
  await assert.rejects(sendBackgroundMessage(request,{
    send:async()=>{attempts++;throw Error('The message port closed before a response was received.');},
    wait:()=>{throw Error('Unexpected retry');}
  }),/port closed/);
  assert.equal(attempts,1);
});
test('在途只读请求期间页面切换，旧返回被拒绝',async()=>{
  let release,started;const begun=new Promise(resolve=>started=resolve);
  runScript=()=>{started();return new Promise(resolve=>release=resolve);};
  const pending=message({type:'READ_PRODUCTS',options:{contextEpoch:7}});await begun;
  currentUrl='https://seller-us.tiktok.com/product/opportunity';release([{result:{products:[{id:'old-store'}]}}]);
  const response=await pending;assert.equal(response.ok,false);assert.match(response.error,/已切换/);currentUrl='https://seller-us.tiktok.com/product/manage';
});
test('页面主动失效使epoch递增，旧面板代次不能再读',async()=>{
  await message({type:'PAGE_CONTEXT_CHANGED'},{...frame,url:currentUrl,frameId:0});
  assert.equal(session.pageEpochs[42],8);
  const result=await message({type:'READ_PRODUCTS',options:{contextEpoch:7}});assert.equal(result.ok,false);assert.match(result.error,/重新打开/);
});
test('页面控制器仅能取得九个布尔开关与两项外观偏好，私有设置不外传',async()=>{
  local['xinggui.ui.theme']='dark';
  local['xinggui.ui.density']='compact';
  const result=await message({type:'GET_PAGE_TOOLS'},{...frame,url:currentUrl,frameId:0});
  assert.deepEqual(result.appearance,{theme:'dark',density:'compact'});
  assert.equal(Object.keys(result.flags).length,9);assert.equal(result.flags.showTikTokSellerBtn,false);assert.equal(JSON.stringify(result).includes('must-not'),false);
  for(const listener of listeners.storage)listener({pageTools:{newValue:local.pageTools}},'local');await new Promise(resolve=>setImmediate(resolve));
  const broadcast=messages.find(item=>item[1]?.type==='PAGE_TOOLS_CHANGED');assert.ok(broadcast);assert.equal(JSON.stringify(broadcast).includes('must-not'),false);
  const start=messages.length;
  local['xinggui.ui.theme']='system';
  local['xinggui.ui.density']='must-not-forward';
  for(const listener of listeners.storage)listener({'xinggui.ui.theme':{newValue:'system'}},'local');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(messages.slice(start),[[42,{type:'UI_APPEARANCE_CHANGED',appearance:{theme:'system',density:'standard'}},{frameId:0}]]);
  delete local['xinggui.ui.theme'];delete local['xinggui.ui.density'];
});

test('商家其他页面也能发起商机读取，公开页面和旧店铺结果仍被拒绝',async()=>{
  let calls=0;
  let started,release;
  const begun=new Promise(resolve=>started=resolve);
  runScript=()=>{calls++;started();return new Promise(resolve=>release=resolve);};
  const request={type:'READ_OPPORTUNITIES',options:{contextEpoch:8}};
  assert.equal((await message({type:'CONTEXT'})).data.canReadOpportunities,true);
  currentUrl='https://www.tiktok.com/';
  assert.equal((await message(request)).ok,false);
  assert.equal(calls,0);
  currentUrl='https://seller-us.tiktok.com/homepage?oec_seller_id=123';
  try{
    assert.equal((await message({type:'CONTEXT'})).data.canReadOpportunities,true);
    const pending=message(request);
    await begun;
    currentUrl='https://seller-us.tiktok.com/product/opportunity?oec_seller_id=456';
    release([{result:{ok:true,data:{payload:{code:0,data:[{lead_id:'123'}]}}}}]);
    const response=await pending;
    assert.equal(response.ok,false);
    assert.match(response.error,/旧商机结果已丢弃/);
  }finally{
    currentUrl='https://seller-us.tiktok.com/product/manage';
  }
});

test('曝光阶段使用本次列表凭据，旧页面或其他面板无法使用',async()=>{
  const product={id:'9007199254740993124'};
  const documentFrame={...frame,documentId:'current-panel'};
  runScript=async()=>[{result:{ok:true,data:{products:[product],dateRange:['2026-11-16','2026-11-23'],metricsRead:{productIds:[product.id]}}}}];
  const listing=await message({type:'READ_PRODUCTS',options:{contextEpoch:8}},documentFrame);
  assert.ok(listing.data.metricsToken);
  assert.equal(listing.data.metricsRead,undefined);
  const input={type:'READ_PRODUCT_METRICS',token:listing.data.metricsToken};
  assert.equal((await message(input,{...frame,documentId:'other-panel'})).ok,false);
  let release,started;
  const begun=new Promise(resolve=>started=resolve);
  runScript=()=>{started();return new Promise(resolve=>release=resolve);};
  const pending=message(input,documentFrame);
  await begun;
  try{
    currentUrl='https://seller-us.tiktok.com/product/manage?oec_seller_id=456';
    release([{result:{ok:true,data:{stats:[[product.id,{pv:3}]]}}}]);
    assert.equal((await pending).scopeChanged,true);
  }finally{currentUrl='https://seller-us.tiktok.com/product/manage';}
  assert.equal((await message(input,documentFrame)).ok,false);
});

test('progressive metric tickets bind loaded IDs and document, then consume after every full page',async()=>{
  const documentFrame={...frame,documentId:'progressive-panel'},id='9007199254740993124';let calls=0;
  runScript=async()=>[{result:{ok:true,data:{products:[{id}],dateRange:['2026-11-16','2026-11-23'],metricsRead:{sellerId:'123',productIds:[]}}}}];
  const listing=await message({type:'READ_PRODUCTS',options:{contextEpoch:8}},documentFrame),token=listing.data.metricsToken;
  runScript=async()=>{calls++;return [{result:{ok:true,data:{stats:[[id,{pv:0}]],totalPages:2}}}];};
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:0,productIds:['foreign']},documentFrame)).ok,false);
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:0},{...documentFrame,documentId:'other'})).ok,false);
  assert.equal(calls,0);
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:0,productIds:[id]},documentFrame)).ok,true);
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:0},documentFrame)).ok,true);
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:1},documentFrame)).ok,true);
  assert.equal((await message({type:'READ_PRODUCT_METRICS_PAGE',token,page:0},documentFrame)).ok,false);assert.equal(calls,3);
});
