import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {installProductRankingBridge,productRankingCaptureKey} from '../src/product-ranking-bridge.js';

const pageUrl='https://seller-th.tiktok.com/compass/marketing/product-rankings?shop_region=TH';
const originalContext={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
const now=Date.parse('2026-11-25T00:00:00Z');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const pendingMatches=(value,token)=>{try{return JSON.parse(token)?.operationId===value?.operationId;}catch{return false;}};
function fixture(){
  const data={},listeners=[],changes=[];let operation=0;
  const f={data,listeners,changes,context:{...originalContext},valid:true,failSet:false,readCalls:[],searchCalls:[],accountCalls:0,syncCalls:[],accountError:null,syncMode:'synced',asserts:0,verifications:0,epoch:7};
  f.scope={tabId:1,documentId:'document-a',epoch:7,pageUrl,origin:originalContext.origin,apiOrigin:originalContext.origin};
  f.live={url:originalContext.origin+'/api/v1/pop/product_growth/top_selling/product/overall?oec_seller_id='+originalContext.sellerId+'&X-Bogus=remove&opaque=keep',method:'POST',bodyText:JSON.stringify({opaque:{category:'source'},pagination:{page_no:4,page_size:20,keep:true}}),capturedAt:now,pageUrl,sellerId:originalContext.sellerId,region:'TH',origin:originalContext.origin};
  const emit=patch=>{for(const handler of changes)handler(patch,'local');};
  f.storage={get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]])),
    set:async patch=>{if(f.failSet)throw new Error('storage failed');const updates={};for(const [key,value] of Object.entries(patch)){updates[key]={oldValue:data[key],newValue:value};data[key]=value;}emit(updates);},
    remove:async key=>{const oldValue=data[key];delete data[key];emit({[key]:{oldValue}});}};
  f.chrome={runtime:{id:'ranking-fixture',onMessage:{addListener:listener=>listeners.push(listener),removeListener:listener=>listeners.splice(listeners.indexOf(listener),1)}},
    storage:{local:f.storage,onChanged:{addListener:listener=>changes.push(listener),removeListener:listener=>changes.splice(changes.indexOf(listener),1)}},
    scripting:{executeScript:async({target,world,func,args})=>{
      assert.equal(world,'MAIN');assert.deepEqual(target,{tabId:1,documentIds:['document-a']});
      if(func.name==='readProductRankingCaptureInPage')return [{result:f.live}];
      assert.equal(func.name,'fetchProductRankingPageInPage');f.readCalls.push(args);
      const number=JSON.parse(args[2]).pagination.page_no;
      return [{result:{ok:true,status:200,text:JSON.stringify({code:0,data:{rows:Array.from({length:50},(_,index)=>({product_meta:{product_id:String((number-1)*50+index+1),product_name:'原榜单商品'},product_rank:{rank_number:(number-1)*50+index+1}})),pagination:{has_more:true,total_count:200}}})}}];
    }}};
  const scopeError=()=>Object.assign(new Error('scope invalid'),{scopeChanged:true,requestNotSent:true});
  const bindTool=async(sender,epoch,tool,expected)=>{
    assert.equal(tool,'rankings');
    if(sender.frameId!==0||sender.url!==pageUrl||epoch!==f.epoch)throw scopeError();
    const context={...f.context};if(expected&&JSON.stringify(expected)!==JSON.stringify(context))throw scopeError();
    const assertCurrent=async()=>{f.asserts++;if(!f.valid||f.epoch!==epoch)throw scopeError();};
    const verifyCurrent=async()=>{await assertCurrent();f.verifications++;if(JSON.stringify(context)!==JSON.stringify(f.context))throw scopeError();};
    return {context,scope:{...f.scope,epoch},target:{tabId:1,documentIds:['document-a']},assertCurrent,verifyCurrent};
  };
  f.key=()=>`miaoshou-sync-pending:${f.context.region}:${f.context.sellerId}`;
  const runMiaoshouSync=async(options,verify)=>{
    assert.equal(options.verifyCurrent,verify);await verify();
    const existing=data[f.key()];if(existing)return {status:'unknown',stop:true,pending:existing};
    f.syncCalls.push(options);
    if(f.syncMode==='login')throw Object.assign(new Error('not logged in'),{code:'miaoshou-login',requestNotSent:true});
    const marker={operationId:'operation-'+(++operation),runId:options.runId,count:options.urls.length};
    const pending=f.syncMode==='synced'?{...marker,status:'synced',syncedCount:options.urls.length}:marker;
    await f.storage.set({[f.key()]:pending});return {status:f.syncMode,pending,...(f.syncMode==='unknown'?{stop:true}:{})};
  };
  const ackMiaoshouSync=async(context,token,verify)=>{await verify();const key=`miaoshou-sync-pending:${context.region}:${context.sellerId}`,pending=data[key];if(pending&&!pendingMatches(pending,token))throw new Error('同步核对记录已更新');await f.storage.remove(key);};
  f.dispose=installProductRankingBridge({bindTool,runMiaoshouSync,ackMiaoshouSync,pendingMatches,chromeApi:f.chrome,now:()=>now,
    readAccount:async({assertCurrent})=>{f.accountCalls++;await assertCurrent();if(f.accountError)throw f.accountError;},
    searchRaw:async(options)=>{f.searchCalls.push(options);if(f.searchHold)await f.searchHold;return f.raw??[{offerId:'1',promotionURL:'https://detail.1688.com/offer/1.html',priceInfo:{price:5}},{offerId:'2',promotionURL:'https://detail.1688.com/offer/2.html',priceInfo:{price:20}},{offerId:'3',promotionURL:'https://detail.1688.com/offer/3.html',priceInfo:{price:30}}];}});
  f.rpc=(type,options={},extra={})=>new Promise(resolve=>{assert.equal(listeners[0]({type,options,contextEpoch:7,...extra},{id:f.chrome.runtime.id,frameId:0,url:pageUrl,...extra.sender},resolve),true);});
  return f;
}

test('ranking state validates real live capture first and restores12h only within full tab/shop/region/origin/page scope',async()=>{
  const f=fixture();try{
    let result=await f.rpc('RANKING_STATE');assert.equal(result.ok,true);assert.equal(result.data.capture.kind,'overall');assert.equal(new URL(result.data.capture.url).searchParams.has('X-Bogus'),false);
    const key=productRankingCaptureKey(f.context,f.scope);assert.ok(f.data[key]);f.live=null;
    result=await f.rpc('RANKING_STATE');assert.equal(result.ok,true);assert.equal(result.data.capture.body.opaque.category,'source');
    f.context={...f.context,sellerId:'7496314056348436618'};result=await f.rpc('RANKING_STATE');assert.equal(result.data.capture,null,'new seller must never inherit old body');
    f.context={...originalContext};f.live={...f.data[key],sellerId:'different'};result=await f.rpc('RANKING_STATE');assert.equal(result.ok,false);assert.equal(result.scopeChanged,true,'invalid live capture cannot fall back to valid old storage');
    f.live={...f.data[key],bodyText:'[]'};assert.equal((await f.rpc('RANKING_STATE')).ok,false);
    f.live=null;f.data[key].capturedAt=now-43200001;result=await f.rpc('RANKING_STATE');assert.match(result.error,/过期/);
    result=await f.rpc('RANKING_STATE',{}, {contextEpoch:6});assert.equal(result.ok,false);assert.equal((await f.rpc('RANKING_STATE',{}, {sender:{frameId:1}})).ok,false);
  }finally{f.dispose();}
});

test('ranking READ wires real adapter into MAIN replay, preserves opaque selectors, and surfaces storage failure',async t=>{
  t.mock.method(Date,'now',()=>now);
  const f=fixture();t.mock.method(globalThis,'fetch',async url=>{assert.equal(new URL(url).pathname,'/api/v3/seller/common/get');return new Response(`{"code":0,"data":{"seller":{"seller_id":${originalContext.sellerId},"shop_region":"TH","seller_type":2}}}`);});
  try{
    const result=await f.rpc('RANKING_READ',{start:49,end:52,expected:originalContext});assert.equal(result.ok,true);assert.deepEqual(result.data.items.map(item=>item.rank),[49,50,51,52]);assert.equal(f.readCalls.length,2);
    for(const [index,args] of f.readCalls.entries()){assert.equal(args[0],pageUrl);const url=new URL(args[1]);assert.equal(url.searchParams.get('opaque'),'keep');assert.equal(url.searchParams.has('X-Bogus'),false);assert.deepEqual(JSON.parse(args[2]),{opaque:{category:'source'},pagination:{page_no:index+1,page_size:50,keep:true}});}
    f.failSet=true;const failed=await f.rpc('RANKING_READ',{start:1,end:50});assert.equal(failed.ok,false);assert.match(failed.error,/storage failed/);assert.equal(f.readCalls.length,2,'failed capture persistence is visible before read, never a false success');
  }finally{f.dispose();}
});

test('global source preferences validate original fields and serialize merging partial changes',async()=>{
  const f=fixture();try{
    const [a,b]=await Promise.all([f.rpc('RANKING_PREFS',{range:{start:2000,end:-5}}),f.rpc('RANKING_PREFS',{mode:'miaoshou_link',speed:3,gatherConfig:{imageGatherCount:5,priceMin:10}})]);assert.equal(a.ok,true);assert.equal(b.ok,true);
    const result=await f.rpc('RANKING_STATE');assert.deepEqual(result.data.range,{start:1,end:200});assert.equal(result.data.gatherConfig.imageGatherCount,5);assert.equal(result.data.gatherConfig.imageMax,100);assert.equal(result.data.mode,'miaoshou_link');assert.equal(result.data.speed,3);
    for(const invalid of [{speed:4},{mode:'invented'},{gatherConfig:'bad'},{gatherConfig:{imageGatherCount:21}},{gatherConfig:{priceMax:-1}}])assert.equal((await f.rpc('RANKING_PREFS',invalid)).ok,false);
  }finally{f.dispose();}
});

test('image collection checks ERP login before public search and filters original prices before count, success receipt waits ACK',async()=>{
  const f=fixture();try{
    for(const uploadConfirmed of [undefined,false,'true']){
      const blocked=await f.rpc('RANKING_COLLECT',{mode:'image_1688',image:'https://example.test/a.jpg',uploadConfirmed});
      assert.equal(blocked.ok,false);assert.equal(blocked.requestNotSent,true);assert.match(blocked.error,/确认本次图搜/);
    }
    assert.equal(f.accountCalls,0);assert.equal(f.searchCalls.length,0);assert.equal(f.syncCalls.length,0);
    f.accountError=Object.assign(new Error('please login'),{code:'miaoshou-login',requestNotSent:true});let result=await f.rpc('RANKING_COLLECT',{mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg'});assert.equal(result.data.code,'miaoshou-login');assert.equal(f.searchCalls.length,0);assert.equal(f.syncCalls.length,0);
    f.accountError=null;result=await f.rpc('RANKING_COLLECT',{mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg',gatherConfig:{imageGatherCount:1,priceMin:10,priceMax:25},runId:'r'});
    assert.equal(result.data.status,'synced');assert.deepEqual(f.syncCalls[0].urls,['https://detail.1688.com/offer/2.html']);assert.equal(result.data.matches[0].offerId,'2');assert.equal(f.searchCalls[0].maxResults,50);assert.equal(f.data[f.key()].status,'synced','reply must not clear durable receipt');
    assert.equal(f.searchCalls[0].uploadConfirmed,true);
    const wrong=await f.rpc('RANKING_ACK',{pendingToken:'{"operationId":"old"}'});assert.equal(wrong.ok,false);assert.ok(f.data[f.key()]);
    assert.equal((await f.rpc('RANKING_ACK',{pendingToken:JSON.stringify(result.data.pending)})).ok,true);assert.equal(f.data[f.key()],undefined);assert.equal((await f.rpc('RANKING_ACK',{})).ok,true);
    f.raw=[];result=await f.rpc('RANKING_COLLECT',{mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg'});assert.equal(result.data.status,'empty');assert.equal(f.syncCalls.length,1);
  }finally{f.dispose();}
});

test('image readonly stages remain concurrent but ERP queues until content or external ACK, unknown is never retried',async()=>{
  const f=fixture();try{
    let releaseSearch;f.searchHold=new Promise(resolve=>releaseSearch=resolve);
    const options={mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg',runId:'parallel'};
    const first=f.rpc('RANKING_COLLECT',options),second=f.rpc('RANKING_COLLECT',options);while(f.searchCalls.length<2)await tick();assert.equal(f.accountCalls,2);releaseSearch();
    const a=await first;await tick();assert.equal(f.syncCalls.length,1);let secondDone=false;void second.then(()=>secondDone=true);assert.equal(secondDone,false);
    await f.rpc('RANKING_ACK',{pendingToken:JSON.stringify(a.data.pending)});const b=await second;assert.equal(f.syncCalls.length,2);assert.equal(b.data.status,'synced');
    await f.storage.remove(f.key());await tick();f.syncMode='unknown';const unknown=await f.rpc('RANKING_COLLECT',{mode:'miaoshou_link',urls:['https://www.tiktok.com/view/product/1']});assert.equal(unknown.data.status,'unknown');
    const count=f.syncCalls.length,blocked=await f.rpc('RANKING_COLLECT',options);assert.equal(blocked.data.status,'unknown');assert.equal(f.syncCalls.length,count);assert.equal(f.searchCalls.length,2,'pending blocks even preliminary search');
  }finally{f.dispose();}
});

test('queued ERP work observes document invalidation every500ms and leaves confirmed receipt for recovery',async()=>{
  const f=fixture();try{
    let releaseSearch;f.searchHold=new Promise(resolve=>releaseSearch=resolve);const options={mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg'};
    const first=f.rpc('RANKING_COLLECT',options),second=f.rpc('RANKING_COLLECT',options);while(f.searchCalls.length<2)await tick();releaseSearch();assert.equal((await first).data.status,'synced');
    const before=f.verifications;f.valid=false;const result=await second;assert.equal(result.ok,false);assert.equal(result.scopeChanged,true);assert.equal(f.syncCalls.length,1);assert.ok(f.data[f.key()],'invalidated page must not clear durable successful receipt');assert.equal(f.verifications,before,'waiting poll must not fetch common identity');
  }finally{f.dispose();}
});

test('late same-run worker may search while first receipt awaits content ACK; other run is blocked and unknown never posts again',async()=>{
  const f=fixture();try{
    const options={mode:'image_1688',uploadConfirmed:true,image:'https://example.test/a.jpg',runId:'same-run'};
    const first=await f.rpc('RANKING_COLLECT',options);assert.equal(first.data.status,'synced');
    const late=f.rpc('RANKING_COLLECT',options);while(f.searchCalls.length<2)await tick();await tick();assert.equal(f.syncCalls.length,1,'late worker performs only readonly work before first receipt ACK');
    const different=await f.rpc('RANKING_COLLECT',{...options,runId:'different-run'});assert.equal(different.data.status,'unknown');assert.equal(f.searchCalls.length,2);
    await f.rpc('RANKING_ACK',{pendingToken:JSON.stringify(first.data.pending)});const second=await late;assert.equal(second.data.status,'synced');assert.equal(f.syncCalls.length,2);
    await f.rpc('RANKING_ACK',{pendingToken:JSON.stringify(second.data.pending)});f.syncMode='unknown';
    const unknown=await f.rpc('RANKING_COLLECT',options);assert.equal(unknown.data.status,'unknown');const count=f.syncCalls.length,searches=f.searchCalls.length;
    const retry=await f.rpc('RANKING_COLLECT',options);assert.equal(retry.data.status,'unknown');assert.equal(f.syncCalls.length,count);assert.equal(f.searchCalls.length,searches);
  }finally{f.dispose();}
});

test('worker50-link validation follows original aYxvh constant and function rather than inventing an ERP API cap',sourceOnly,async()=>{
  const source=readSourceReference('project/background/productRankings__background__aYxvh.js'),start=source.indexOf('async function _0x2212ac('),end=source.indexOf('let _0x5f261b',start);const originalCalls=[];
  const original=vm.runInNewContext('('+source.slice(start,end).trim()+')',{a14_0x38d6(){},_0x19a0c3(){},_0x5d9587:50,_0x4303ed:value=>{try{const url=new URL(value);return url.protocol==='https:'&&/(^|\.)tiktok\.com$/i.test(url.hostname);}catch{return false;}},_0x382f31:async()=>async urls=>originalCalls.push(urls),_0x1711bb:error=>({status:'failed',message:error.message})});
  const f=fixture();try{
    const urls=Array.from({length:51},(_,index)=>'https://www.tiktok.com/view/product/'+index);
    const expected=await original({urls,runId:'cap'}),actual=await f.rpc('RANKING_COLLECT',{mode:'miaoshou_link',urls,runId:'cap'});assert.deepEqual(actual.data,JSON.parse(JSON.stringify(expected)));assert.equal(f.syncCalls.length,0);assert.equal(originalCalls.length,0);
    assert.equal((await original({urls:urls.slice(0,50)})).status,'success');const accepted=await f.rpc('RANKING_COLLECT',{mode:'miaoshou_link',urls:urls.slice(0,50),runId:'cap'});assert.equal(accepted.data.status,'synced');assert.equal(f.syncCalls[0].urls.length,50);assert.deepEqual(f.syncCalls[0].urls,originalCalls[0]);
  }finally{f.dispose();}
});
