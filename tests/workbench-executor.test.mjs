import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readWorkbenchPageContext} from '../src/workbench-page-context.js';
import {erpPage} from '../src/workbench-page-erp.js';
import {createWorkbenchExecutor,workbenchSourceId,screenWorkbenchSource,
  WORKBENCH_TIKTOK,WORKBENCH_COMMON,WORKBENCH_HISTORY} from '../src/workbench-executor.js';

const proof={sourceId:'123456',title:'Funda de TPU para iPhone 16',category:'Accesorios / Fundas para móviles',
  image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda para iPhone',features:'TPU flexible',collectionDetailsReady:true};
const catalog={entries:[{name:'大孔仿液态TPU'},{name:'透明亚克力磁吸壳'}]};
function browserEvent(){
  const listeners=new Set();
  return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),emit:(...args)=>{
    for(const fn of listeners)fn(...args);
  },get count(){return listeners.size;}};
}
function fixture(options={}){
  const events=[],marks=[],tabs=new Map([[1,{id:1,url:WORKBENCH_TIKTOK,status:'complete',doc:'user-erp'}],
    [2,{id:2,url:'https://www.shein.com.mx/p-p-123456.html',status:'complete',doc:'user-source'}]]);
  let counter=100,clock=options.startTime??0,account='account-A',shopId='shop-1',clickedAt,readyToLookup=false,claimed=false,observation=0;
  let captchaStarted=-Infinity,captchaTab,busyUntil=0,busyDispatches=0;
  let claimedAt;
  const challengeUrl='https://www.shein.com.mx/risk/challenge';
  const redirectedUrl='https://www.shein.com.mx/Funda-p-123456.html?ref=fixture';
  const showCaptcha=tab=>{
    captchaStarted=clock;
    if(options.redirectAfterCaptcha){captchaTab=tab;tab.url=challengeUrl;tab.doc+='-captcha';}
  };
  const getTab=id=>{
    const tab=tabs.get(id);
    if(tab)options.onTabRead?.(tab,clock);
    if(tab&&tab===captchaTab&&clock-captchaStarted>=2000&&tab.url===challengeUrl){
      if(clock-captchaStarted<2500&&!options.skipPendingNavigation)tab.pendingUrl=redirectedUrl;
      else{delete tab.pendingUrl;Object.assign(tab,{url:redirectedUrl,status:'loading',doc:tab.doc+'-product'});}
    }
    return tab;
  };
  const statuses=options.statuses??['collectionLoading','collectionSubmitted'];
  const navigation={tab:browserEvent(),request:browserEvent(),redirect:browserEvent(),begin:browserEvent(),commit:browserEvent(),history:browserEvent()};
  const chromeApi={runtime:{id:'extension-fixture',getURL:path=>'chrome-extension://extension-fixture/'+path},
    webRequest:{onBeforeRequest:navigation.request,onBeforeRedirect:navigation.redirect},
    webNavigation:{onBeforeNavigate:navigation.begin,onCommitted:navigation.commit,onHistoryStateUpdated:navigation.history},
    tabs:{
      onUpdated:navigation.tab,
      async query(){events.push(['query']);return [...tabs.values()].map(tab=>({...tab}));},
      async get(id){if(!tabs.has(id))throw Error('closed');return {...getTab(id)};},
      async create(details){events.push(['create',details]);const tab={id:counter++,url:details.url,status:'complete',doc:'doc-'+counter};tabs.set(tab.id,tab);return {...tab};},
      async update(id,details){events.push(['update',id,details]);const tab=tabs.get(id);Object.assign(tab,details,{doc:tab.doc+'-next'});return {...tab};}
    },
    scripting:{async executeScript({target,func,args,world}){
      assert.equal(world,'ISOLATED');assert.ok(args.every(arg=>arg!==undefined));
      assert.ok(!JSON.stringify(args).includes('undefined'));
      const tab=tabs.get(target.tabId);if(!tab)throw Error('closed');
      if(target.documentIds&&!target.documentIds.includes(tab.doc))throw Error('document gone');
      const respond=result=>[{frameId:0,documentId:tab.doc,result}];
      events.push(['script',func.name,args,target,clock]);
      if(func.name==='readWorkbenchPageContext'){
        if(options.unreadableRestoredPage&&tab.url===redirectedUrl)throw Error('rendering context is not available yet');
        if(args[0].expectedUrl!==tab.url||args[0].expectedAccountId&&args[0].expectedAccountId!==account)
          return respond({error:'account or document changed',scopeChanged:true,requestNotSent:true});
        const erp=tab.url.startsWith('https://erp.91miaoshou.com');
        const elapsed=clock-captchaStarted;
        if(!erp&&(tab.url===challengeUrl||elapsed<2000||options.flicker&&elapsed>=3000&&elapsed<4000))return respond({connected:false,verification:true});
        return respond(erp?{href:tab.url,kind:'erp',connected:true,accountId:account,shops:[{id:shopId,name:'MX test shop',site:'MX'}]}
          :{href:tab.url,kind:'source',connected:true,readyState:tab.status,
            sourceReady:tab.url!==redirectedUrl||elapsed>=(options.coreReadyAfterMs??3300)});
      }
      if(func.name==='readWorkbenchListing')return respond({cards:options.cards||[],signature:'fixture-list',next:false});
      if(func.name==='checkWorkbenchListingBadges'){
        const [{expectedUrl,items}]=args;
        assert.equal(expectedUrl,tab.url);
        return respond({cards:items.map(({sid})=>({sid,collected:options.isCollected?.(sid)??false}))});
      }
      if(func.name==='readSupplierProduct'){
        options.onSourceRead?.(args[1],tab);
        const features=options.featuresAtTime?options.featuresAtTime(clock):options.sourceFeatures??proof.features;
        return respond({...proof,...options.proofAtTime?.(clock),sourceId:args[0],features});
      }
      if(func.name==='inspectPage'){
        if(args[0]===null){
          const status=clock<(options.pluginAt??0)?'collectorMissing':clock<busyUntil?'collectionLoading':'collectReady';
          return respond({sourceId:'123456',status});
        }
        if(!args[1]){
          if(options.captchaBeforeDispatch&&captchaStarted===-Infinity){showCaptcha(tab);return respond({status:'verification',requestNotSent:true});}
          if(options.wrongBeforeClick)return respond({sourceId:'999',status:'sourceChanged',requestNotSent:true,scopeChanged:true});
          if(options.busyOnDispatch&&busyDispatches++===0){
            events.push(['busy-at-dispatch',clock]);
            busyUntil=clock+500;
            return respond({sourceId:'123456',status:'collectionLoading',requestNotSent:true});
          }
          if(options.alreadyDispatched)return respond({sourceId:'123456',status:'collectionAlreadyDispatched',clickedAt:clock-1});
          if(options.loseTrigger)throw Error('response lost');
          clickedAt=clock;events.push(['trigger',clock]);
          if(options.submitOnClick)readyToLookup=true;
          if(options.captchaAfterClick)showCaptcha(tab);
          if(options.variantAfterClick){tab.url='https://www.shein.com.mx/p-p-'+options.variantAfterClick+'.html';tab.doc+='-changed';}
          options.browserNavigation?.(navigation,tab,clock);
          if(options.loseTriggerAfterClick)throw Error('click result lost');
          return respond({sourceId:'123456',status:'collectionTriggered',clickedAt,
            ...(options.submitOnClick?{submittedAt:clock,submissionId:'fixture-submission'}:{})});
        }
        if(options.loseObservation)throw Error('read failed after trigger');
        if(clickedAt===undefined)return respond({sourceId:'123456',status:'collectionUnavailable'});
        const status=statuses[Math.min(observation++,statuses.length-1)];
        if(status==='collectionSubmitted'){
          readyToLookup=true;
          events.push(['submission',clock]);
          return respond({sourceId:'123456',status,clickedAt,submittedAt:clock,submissionId:'fixture-submission'});
        }
        return respond({sourceId:'123456',status,
          ...(status==='collectionLoading'&&options.noticeDuringLoading?{submissionNoticeSeen:true}:{})});
      }
      if(func.name==='claimProduct'){
        if(options.loseClaim)throw Error('lost claim');
        assert.ok(readyToLookup||options.existingCommon);claimed=true;claimedAt=clock;events.push(['claim']);return respond({status:'claimTriggered'});
      }
      if(func.name==='readWorkbenchNativePage'&&options.nativeTikTokRows&&tab.url===WORKBENCH_TIKTOK&&args[0].status==='notPublished'){
        const rows=options.nativeTikTokRows({triggered:clickedAt!==undefined,clock});
        return respond({total:rows.length,ids:rows.map(row=>row.id),
          matches:rows.filter(row=>args[0].items.some(item=>item.sid===row.sid)),
          ...(args[0].captureSourceIds?{sourceIds:rows.map(row=>row.sid)}:{})});
      }
      if(func.name==='readWorkbenchNativePage'&&options.nativeFailures&&tab.url===WORKBENCH_COMMON&&args[0].status==='collectFail'){
        const rows=options.nativeFailures;
        return respond({total:rows.length,ids:rows.map(row=>row.id),matches:rows.filter(row=>args[0].items.some(item=>item.sid===row.sid))});
      }
      if(func.name==='readWorkbenchNativePage'&&(clickedAt!==undefined||claimed)){
        const [query]=args;
        if(query.status==='notPublished'){
          events.push(['receipt',clock,query.items[0].sid]);
          if(options.nativeTikTokPage)return respond(options.nativeTikTokPage(query));
          if(options.failedPostClickList)return respond({error:'fixture list failed',requestNotSent:true});
          const found=claimed?clock-claimedAt>=(options.delayAfterClaim??0):options.directReceipt;
          const records=found?[{id:'551',sid:proof.sourceId}]:[];
          return respond({total:records.length,ids:records.map(row=>row.id),matches:records});
        }
        if(query.status==='noClaimed'){
          const found=readyToLookup&&!options.noReceipt&&clock>=(options.commonAt??0);
          const records=found?[{id:'552',sid:proof.sourceId}]:[];
          return respond({total:records.length,ids:records.map(row=>row.id),matches:records});
        }
        if(query.status==='claimed'){
          const records=readyToLookup&&options.autoClaimed?[{id:'552',sid:proof.sourceId,tiktok:true}]:[];
          return respond({total:records.length,ids:records.map(row=>row.id),matches:records});
        }
      }
      if(func.name==='erpPage'){
        const payload=args[0];assert.equal(payload.scope.accountId,'account-A');assert.equal(payload.scope.url,tab.url);
        if(payload.action==='lookup'){
          if(options.variantReadback&&payload.sourceId===options.variantReadback&&tab.url===WORKBENCH_COMMON&&payload.status==='noClaimed')
            return respond({found:true,erpId:'59217',recordAt:'2026-12-05 09:50:00'});
          const common=tab.url===WORKBENCH_COMMON;
          if(common&&payload.status==='claimed'&&options.previouslyClaimed)return respond({found:true,tiktok:true});
          if(common&&payload.status==='collectFail'&&options.historyFailure)return respond({found:true,erpId:'801',recordAt:'2026-12-01 09:00:00'});
          if(clickedAt!==undefined&&payload.status==='notPublished')events.push(['receipt',clock,payload.sourceId]);
          const found=common&&payload.status==='noClaimed'?options.existingCommon||readyToLookup&&!options.noReceipt&&clock>=(options.commonAt??0):
            tab.url===WORKBENCH_TIKTOK&&payload.status==='notPublished'?
              claimed&&clock-claimedAt>=(options.delayAfterClaim??0)||options.existingBefore||options.directReceipt&&clickedAt!==undefined||options.existingAfterCaptcha&&captchaStarted!==-Infinity:false;
          return respond({found,tiktok:false});
        }
        if(options.switchOnWrite){account='account-B';return respond({});}
        if(payload.action==='source')return respond({sku:options.currentSku});
        if(payload.action==='fill')return respond({title:payload.draft.title,description:payload.draft.description,images:payload.expected.urls,sku:payload.expected.sku});
        if(payload.action==='save'&&options.loseSave)return respond({error:'save receipt lost',outcomeUnknown:true});
        if(payload.action==='verifySaved'||payload.action==='save')return respond(payload.expected);
        if(payload.action==='publishDialog'){if(options.replaceShopOnDialog)shopId='replacement-shop';return respond({});}
        if(payload.action==='publishSubmit'){
          assert.ok(marks.some(mark=>mark.status==='publish_unknown'),'must durably mark uncertainty before submit');
          events.push(['submit']);return respond({submitted:true});
        }
        if(payload.action==='publishResult'){assert.equal(tab.url,WORKBENCH_HISTORY);return respond({status:'published'});}
        return respond({});
      }
      throw Error('unexpected '+func.name);
    }}
  };
  const create=context=>createWorkbenchExecutor({chromeApi,context:context??{accountId:'account-A'},catalog,
    fetchImpl:options.fetchImpl,checkpoint:async()=>{},now:()=>clock,sleep:async ms=>{clock+=ms;},
    onProgress:async value=>{for(const message of value.collectionEvents||[])events.push(['diagnostic',message,clock]);},
    onAttention:async message=>events.push(['attention',message]),
    onCaptcha:async waiting=>{
      events.push(['captcha',Boolean(waiting),clock]);
      if(waiting&&options.switchAccountOnCaptcha)account='account-B';
    }});
  return {events,marks,tabs,chromeApi,navigation,create,mark:async changes=>marks.push(structuredClone(changes)),
    get clock(){return clock;},setAccount(value){account=value;}};
}

test('a page-proven mismatch before the click clears only the unsent collection intent',async()=>{
  const f=fixture({wrongBeforeClick:true});
  await assert.rejects(()=>f.create().collect({sid:proof.sourceId,url:'https://www.shein.com.mx/p-p-123456.html'},f.mark),
    error=>error.requestNotSent===true&&!error.outcomeUnknown);
  assert.ok(f.marks.some(mark=>mark.collectIntent===true));
  assert.deepEqual(f.marks.at(-1),{collectIntent:false,pending:null});
  assert.ok(!f.events.some(([event])=>event==='trigger'||event==='claim'));
});

test('a source URL change after the click still confirms the original TikTok receipt',async()=>{
  const f=fixture({variantAfterClick:'372815',directReceipt:true,submitOnClick:true});
  delete f.chromeApi.webRequest;
  delete f.chromeApi.webNavigation;
  const receipt=await f.create().collect({sid:proof.sourceId,url:'https://www.shein.com.mx/p-p-123456.html'},f.mark);
  assert.equal(receipt.sourceId,proof.sourceId);
  assert.equal(receipt.collectionCheck,'tiktok_pending');
  assert.ok(f.marks.some(mark=>mark.collectionTrace?.clickedAt!==undefined));
  const {navigation}=f.marks.find(mark=>mark.collectionTrace?.navigation).collectionTrace;
  assert.deepEqual([navigation.from,navigation.to,navigation.observer],['123456','372815','tabs.get']);
  const {hops}=f.marks.find(mark=>mark.collectionTrace?.navigationDiagnostics).collectionTrace.navigationDiagnostics;
  assert.deepEqual(hops.map(hop=>[hop.observer,hop.url]),[['tabs.get','https://www.shein.com.mx/p-p-372815.html']]);
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
  assert.equal(f.marks.at(-1).pending,null);
  assert.deepEqual(f.events.filter(([kind])=>kind==='receipt').map(event=>event[2]),[proof.sourceId]);
});

test('collection diagnostics correlate main-frame redirect hops and retain browser attribution without URL secrets',async()=>{
  const host='https://www.shein.com.mx';
  const variant=host+'/Funda-p-372815.html?session=private#fragment';
  const challenge=host+'/risk/challenge?risk-id=private';
  const landing=host+'/p-p-881234.html?token=private';
  const f=fixture({browserNavigation(events,tab,time){
    const details={tabId:tab.id,frameId:0,type:'main_frame',requestId:'nav-1',timeStamp:time+1,
      url:variant,initiator:'chrome-extension://cccccccccccccccccccccccccccccccc/hidden.js?token=private'};
    events.request.emit({...details,tabId:tab.id+20,requestId:'other-tab'});
    events.request.emit({...details,frameId:7,requestId:'sub-frame'});
    events.request.emit({...details,type:'xmlhttprequest',requestId:'background-request'});
    events.begin.emit(details);
    events.request.emit(details);
    events.redirect.emit({...details,redirectUrl:challenge,statusCode:302});
    events.redirect.emit({...details,url:challenge,redirectUrl:landing,statusCode:307});
    events.commit.emit({...details,url:landing,transitionType:'link',transitionQualifiers:['server_redirect']});
    events.tab.emit(tab.id,{url:landing});
    tab.url=landing;
  }});
  await assert.rejects(()=>f.create().collect({sid:proof.sourceId,url:host+'/p-p-123456.html'},f.mark),
    error=>error.outcomeUnknown===true&&error.requestNotSent===false);
  const trace=f.marks.find(mark=>mark.collectionTrace?.navigationDiagnostics).collectionTrace;
  assert.equal(trace.dispatchAt,0);
  assert.equal(f.marks.find(mark=>mark.collectionTrace?.clickedAt!==undefined).collectionTrace.clickedAt,0);
  assert.deepEqual([trace.navigation.to,trace.navigation.observer],['881234','tabs.onUpdated']);
  const {from,hops,omitted}=trace.navigationDiagnostics;
  assert.equal(from,host+'/p-p-123456.html');
  assert.equal(omitted,0);
  assert.deepEqual(hops.map(hop=>hop.observer),['webNavigation.onBeforeNavigate','webRequest.onBeforeRequest','webRequest.onBeforeRedirect',
    'webRequest.onBeforeRedirect','webNavigation.onCommitted','tabs.onUpdated']);
  assert.deepEqual(hops.slice(1,4).map(hop=>hop.requestId),['nav-1','nav-1','nav-1']);
  assert.equal(hops[1].initiator,'chrome-extension://cccccccccccccccccccccccccccccccc');
  assert.deepEqual(hops.slice(2,4).map(hop=>[hop.url,hop.httpStatus,hop.redirectTo]),[
    [host+'/p-p-372815.html',302,host+'/risk/challenge'],[host+'/risk/challenge',307,host+'/p-p-881234.html']
  ]);
  assert.deepEqual(hops[4].transitionQualifiers,['server_redirect']);
  assert.doesNotMatch(JSON.stringify(trace),/private|hidden\.js|fragment|other-tab|sub-frame|background-request/);
  assert.equal(f.events.filter(([event])=>event==='trigger').length,1);
  assert.ok(!f.marks.some(mark=>mark.pending===null));
  assert.ok(Object.values(f.navigation).every(event=>event.count===0));
});

test('a legacy pending click without a baseline only verifies the original ID',async()=>{
  const f=fixture({variantReadback:'372815'});
  const row={sid:proof.sourceId,accountId:'account-A',pending:{kind:'collect',id:'click-1',clicked:true},
    collectionTrace:{actionId:'click-1',navigation:{from:proof.sourceId,to:'372815'}}};
  const result=await f.create().verifyCollection(row);
  assert.equal(result.collectionCheck,'missing');
  const lookups=f.events.filter(x=>x[0]==='script'&&x[1]==='erpPage').map(x=>x[2][0]);
  assert.ok(lookups.length>0&&lookups.every(call=>call.sourceId===proof.sourceId));
  assert.ok(!f.events.some(([kind])=>['trigger','claim','submit'].includes(kind)));
});
test('a same-product URL parameter change during preparation does not delay or repeat clicking',async()=>{
  const f=fixture({directReceipt:true,onSourceRead:(_opts,tab)=>{
    const u=new URL(tab.url);u.searchParams.set('src_module','rewritten');tab.url=u.href;
  }});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collectionCheck,'tiktok_pending');
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',0]]);
});
test('a pending same-product query settles before preparation or dispatch without a second click',async()=>{
  for(const phase of ['read','ready','binding','intent']){
    let rewrites=0;
    const rewrite=tab=>{if(!rewrites++)tab.pendingUrl=tab.url+'?ref=updated';};
    let bindingReads=0,checkingTab;
    const f=fixture({directReceipt:true,onSourceRead:(_opts,tab)=>{if(phase==='read')rewrite(tab);},
      onTabRead(tab,clock){
        if(phase==='binding'&&tab===checkingTab&&++bindingReads===2)rewrite(tab);
        if(clock>=200&&tab.pendingUrl){tab.url=tab.pendingUrl;delete tab.pendingUrl;}
      }});
    const exec=f.create(),prepared=await exec.prepareCollection(sourceRow);
    const target=f.tabs.get(prepared.bound.tabId);
    checkingTab=target;
    if(phase==='ready')rewrite(target);
    const result=await exec.collect(sourceRow,async state=>{
      await f.mark(state);
      if(phase==='intent'&&state.collectIntent)rewrite(target);
    },prepared);
    assert.equal(result.collectionCheck,'tiktok_pending');
    const triggers=f.events.filter(([kind])=>kind==='trigger');
    assert.equal(triggers.length,1);
    assert.ok(triggers[0][1]>=200&&triggers[0][1]<400,phase);
  }
});
test('a pending query cannot replace a prepared document or move it to another window before a click',async()=>{
  for(const change of ['document','window']){
    const f=fixture({onTabRead(tab,clock){
      if(clock>=100&&tab.pendingUrl){
        tab.url=tab.pendingUrl;delete tab.pendingUrl;
        if(change==='window')tab.windowId=8;
        else tab.doc+='-replaced';
      }
    }});
    const exec=f.create(),prepared=await exec.prepareCollection(sourceRow);
    const tab=f.tabs.get(prepared.bound.tabId);
    if(change==='window'){exec.runtime.windowId=7;tab.windowId=7;}
    tab.pendingUrl=tab.url+'?offer=new';
    await assert.rejects(()=>exec.collect(sourceRow,f.mark,prepared),error=>error.scopeChanged&&error.requestNotSent);
    assert.ok(f.clock>0&&f.clock<400);
    assert.ok(!f.events.some(([kind])=>kind==='trigger'));
  }
});
test('a query rewrite during final screening cannot carry the stale material proof into a click',async()=>{
  let reads=0;
  const f=fixture({onSourceRead:(_opts,tab)=>{if(++reads===2)tab.pendingUrl=tab.url+'?color=new';},
    onTabRead(tab,clock){if(clock>=100&&tab.pendingUrl){tab.url=tab.pendingUrl;delete tab.pendingUrl;}},
    featuresAtTime:clock=>clock?'liquid glitter':'TPU'});
  await assert.rejects(()=>f.create().collect(sourceRow,f.mark),error=>error.code==='WORKBENCH_SOURCE_REVIEW'&&error.requestNotSent);
  assert.equal(reads,3);
  assert.ok(!f.events.some(([kind])=>kind==='trigger'));
});
test('a pre-dispatch parameter rewrite rechecks the ERP account and clears an unsent intent',async()=>{
  const f=fixture({onTabRead(tab,clock){
    if(clock>=100&&tab.pendingUrl){tab.url=tab.pendingUrl;delete tab.pendingUrl;f.setAccount('account-B');}
  }});
  await assert.rejects(()=>f.create().collect(sourceRow,async value=>{
    await f.mark(value);
    if(value.collectIntent){
      const tab=f.tabs.get(value.pending.tabId);
      tab.pendingUrl=tab.url+'?variant=2';
    }
  }),error=>error.scopeChanged&&error.requestNotSent);
  assert.ok(f.marks.some(mark=>mark.collectIntent===false&&mark.pending===null));
  assert.ok(!f.events.some(([kind])=>kind==='trigger'));
});
test('a query navigation after the click stays on the receipt-only path',async()=>{
  const f=fixture({browserNavigation(_events,tab){tab.pendingUrl=tab.url+'?after=click';}});
  await assert.rejects(()=>f.create().collect(sourceRow,f.mark),error=>error.outcomeUnknown&&!error.requestNotSent);
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
  assert.equal(f.marks.filter(mark=>mark.collectionClick==='collect').length,1);
  assert.equal(f.clock,0);
});
test('a new pending-box receipt for the clicked tab’s redirect counts once, preferring the original when both exist',async()=>{
  const redirect={id:'8201',sid:'372815'},original={id:'8202',sid:proof.sourceId};
  for(const includeOriginal of [false,true]){
    const f=fixture({variantAfterClick:redirect.sid,submitOnClick:true,nativeTikTokRows:({triggered})=>
      triggered?[redirect,...(includeOriginal?[original]:[])]:[]});
    const result=await f.create().collect(sourceRow,f.mark);
    assert.equal(result.sourceId,proof.sourceId);
    assert.equal(result.erpId,includeOriginal?original.id:redirect.id);
    assert.equal(result.collectionReceiptSourceId,includeOriginal?undefined:redirect.sid);
    const query=f.events.find(([kind,fn,args])=>kind==='script'&&fn==='readWorkbenchNativePage'&&args[0].items.length===2);
    assert.deepEqual(query[2][0].items.map(item=>item.sid),[proof.sourceId,redirect.sid]);
    assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
  }
});
test('a redirect already in the pending box before clicking cannot settle the current intent',async()=>{
  const redirect={id:'8201',sid:'372815'};
  const f=fixture({variantAfterClick:redirect.sid,submitOnClick:true,nativeTikTokRows:()=>[redirect],noReceipt:true});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionCheck,'common_allocating');
  assert.equal(result.allocation.sourceId,proof.sourceId);
  assert.equal(f.marks.some(mark=>mark.collected||mark.collectionTrace?.redirectReceiptCandidate),false);
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
});
test('an ambiguous click acknowledgement cannot attribute a receipt from another source',async()=>{
  const redirect={id:'8201',sid:'372815'};
  const f=fixture({variantAfterClick:redirect.sid,loseTriggerAfterClick:true,noReceipt:true,
    nativeTikTokRows:({triggered})=>triggered?[redirect]:[]});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.outcomeUnknown===true);
  assert.equal(f.marks.some(mark=>mark.collected||mark.collectionTrace?.redirectReceiptCandidate),false);
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
});
test('a delayed redirect receipt remains associated with the original click',async()=>{
  const redirect={id:'8201',sid:'372815'};
  let visible=false;
  const f=fixture({variantAfterClick:redirect.sid,submitOnClick:true,nativeTikTokRows:()=>visible?[redirect]:[],noReceipt:true});
  const waiting=await f.create().collect(sourceRow,f.mark);
  assert.equal(waiting.collectionCheck,'common_allocating');
  assert.equal(waiting.allocation.sourceId,redirect.sid);
  const row={...sourceRow,accountId:'account-A',pending:{kind:'collect',sid:sourceRow.sid,clicked:true},
    collectionTrace:Object.assign({},...f.marks.map(entry=>entry.collectionTrace||{}))};
  assert.equal(row.collectionTrace.redirectReceiptCandidate.sid,redirect.sid);
  visible=true;
  const result=await f.create().verifyCollection(row);
  assert.deepEqual([result.sourceId,result.collectionReceiptSourceId,result.erpId],[proof.sourceId,redirect.sid,redirect.id]);
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
});

test('source identity rejects wrong country, credentials, ports and look-alike hosts',()=>{
  assert.equal(workbenchSourceId('https://www.shein.com.mx/Funda-p-123456.html?q=a'),'123456');
  for(const url of ['https://www.shein.com/Funda-p-123456.html','https://www.shein.com.mx.evil.test/Funda-p-123456.html',
    'https://name:secret@www.shein.com.mx/p-p-123456.html','http://www.shein.com.mx/p-p-123456.html',
    'https://www.shein.com.mx:444/p-p-123456.html'])assert.throws(()=>workbenchSourceId(url));
});
test('a missing main image or category does not veto an eligible listing product',async()=>{
  const f=fixture({proofAtTime:()=>({image:'https://localhost/case.jpg',category:''}),directReceipt:true});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collectionCheck,'tiktok_pending');
  assert.equal(f.marks.find(mark=>mark.collectIntent).sourceProof.image,'');
});
test('material exclusions apply to titles and attributes without inferring a positive match',()=>{
  for(const term of ['', 'Liquid Silicone','SILICONA LÍQUIDA','Tipo de Estampado:\nLiso','patrón','PC']){
    const result=screenWorkbenchSource({...proof,title:'Funda para iPhone',features:term});
    assert.equal(result.accepted,true,term);
    assert.equal(result.matchedTerm,'');
  }
  assert.equal(screenWorkbenchSource({...proof,title:'Funda clear 3D para iPhone',features:'TPU'}).matchedTerm,'3d');
  assert.equal(screenWorkbenchSource({...proof,title:'Funda de teléfono con diseño de patrón de lunares',features:''}).accepted,true);
  for(const term of ['3D','relieve','quicksand','LIQUID GLITTER','arena movediza','mirror','espejo','rhinestones','strass','pedrería']){
    const result=screenWorkbenchSource({...proof,title:'Funda Clear para iPhone',features:'Silicona líquida '+term});
    assert.equal(result.accepted,false,term);
    assert.ok(result.matchedTerm,result.reason);
  }
  assert.equal(screenWorkbenchSource({...proof,title:'Funda TPU para iPhone',features:'compatible con AirTag'}).accepted,true);
});
test('Step A skips non-phone cases and accessories before opening a collection intent',async()=>{
  const rows=[
    {title:'Funda para auriculares color vino tinto compatible con Air P Ods',category:'Móviles & Accesorios / Fundas para Auriculares Bluetooth'},
    {title:'Funda protectora',category:'Fundas para tablets'},
    {title:'Funda para Samsung Galaxy Tab S9',category:'Carcasas para Móvil'},
    {title:'Funda para AirTag',category:'Carcasas para Móvil'},
    {title:'Soporte para funda de iPhone',category:'Carcasas para Móvil'},
    {title:'Screen protector for iPhone, case friendly',category:'Accesorios'},
    {title:'Protector de lente para iPhone',category:'Accesorios'},
    {title:'Gadget para iPhone',category:'Accesorios'}
  ];
  for(const item of rows)assert.equal(screenWorkbenchSource({...proof,...item}).accepted,false,item.title);
  const f=fixture({proofAtTime:()=>rows[0],directReceipt:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent&&/品类/.test(error.message));
  assert.equal(f.events.some(([kind])=>kind==='trigger'||kind==='claim'),false);
  assert.equal(f.marks.some(mark=>mark.collectIntent),false);
});
test('Step A excludes included straps and ornaments and allows integrated stands and airbags',()=>{
  for(const term of ['correa de mano','colgante','borla','cordón','lanyard','cadena','wrist strap','tassel']){
    const result=screenWorkbenchSource({...proof,title:'Funda para iPhone con '+term});
    assert.equal(result.accepted,false,term);
    assert.match(result.reason,/随附配件/);
  }
  for(const features of ['Accesorios:\nCorrea corta de TPU para teléfono','Componentes incluidos: Tira']){
    assert.equal(screenWorkbenchSource({...proof,features}).accepted,false,features);
  }
  for(const title of ['Funda para iPhone con orificio para correa','Funda para iPhone sin correa','Funda para iPhone compatible con AirTag',
    'iPhone case with lanyard hole','Funda con soporte para iPhone','Phone case with kickstand for iPhone 16']){
    assert.equal(screenWorkbenchSource({...proof,title,features:'airbag / bracket / holder'}).accepted,true,title);
  }
});
test('Step A uses explicit material and composition fields to exclude textile cases',()=>{
  for(const [features,term] of [
    ['Accesorios:\nNinguno\nMaterial:\nSilicona\nRecubrimiento:\n100% Poliuretano\nComposición:\n100% Cachemira','cachemira'],
    ['Material exterior: algodón','algodon'],
    ['Material:\n100% lana','lana'],
    ['Composition: 100% wool','wool'],
    ['Outer Material: Plush','plush']
  ]){
    const result=screenWorkbenchSource({...proof,features});
    assert.equal(result.accepted,false,features);
    assert.equal(result.matchedTerm,term);
    assert.match(result.reason,/材质或成分/);
  }
  for(const features of ['Composición:\n','Material: Silicona\nTacto de cachemira','Material: TPU, tacto de cachemira','Suave como el algodón']){
    assert.equal(screenWorkbenchSource({...proof,features}).accepted,true,features);
  }
});
test('Step A excludes explicit unusual shapes and raised decorations while retaining planar motifs',async()=>{
  for(const [evidence,reason] of [
    [{title:'Funda de TPU para iPhone estilo chaqueta acolchada con estampado'},/特殊壳型/],
    [{features:'Material: TPU\nDiseño: Cremallera funcional'},/特殊壳型/],
    [{title:'Funda para iPhone con cremallera'},/特殊壳型/],
    [{title:'Funda para iPhone con forma de muñeco'},/特殊壳型/],
    [{title:'Hamburger-shaped phone case for iPhone'},/特殊壳型/],
    [{features:'Diseño: Forma de bolso\nMaterial: TPU'},/特殊壳型/],
    [{features:'Material: TPU\nAccesorios: Ninguno',imageLabel:'Raised gold bow decoration'},/立体装饰/],
    [{features:'Accesorios: No incluidos\nDiseño: Lazo dorado sobresaliente'},/立体装饰/]
  ]){
    const result=screenWorkbenchSource({...proof,...evidence});
    assert.equal(result.accepted,false,JSON.stringify(evidence));
    assert.match(result.reason,reason);
    assert.ok(result.matchedTerm);
  }
  for(const text of ['estampado de estrellas','estampado de flores','dibujo de un perrito','estampado de un muñeco','estampado de lazo dorado','cremallera dibujada','zipper print']){
    const result=screenWorkbenchSource({...proof,title:'Funda para iPhone con '+text,features:'Material: TPU',imageLabel:text});
    assert.equal(result.accepted,true,text);
  }
  for(const blockedRead of [1,2]){
    let reads=0;
    const f=fixture({onSourceRead:()=>reads++,featuresAtTime:()=>reads<blockedRead?proof.features:
      'Material: TPU\nAccesorios: Ninguno\nDiseño: Lazo dorado adherido',directReceipt:true});
    await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent&&/立体装饰/.test(error.message));
    assert.equal(f.events.some(([kind])=>kind==='trigger'||kind==='claim'),false);
    assert.equal(f.marks.some(mark=>mark.collectIntent),false);
  }
});
const sourceRow={sid:proof.sourceId,url:'https://www.shein.com.mx/p-p-123456.html'};
const listingUrl='https://www.shein.com.mx/Cases-c-3340.html?sort=8';
const listedAt=Date.parse('2026-12-01T09:00:00+08:00');
const freshRecord={id:'881',sid:proof.sourceId,recordAt:'2026-12-01 09:00:05'};
const boxRead=([kind,func,args])=>kind==='script'&&(func==='readWorkbenchNativePage'||func==='erpPage'&&args[0].action==='lookup');
const badgeCheck=([kind,func])=>kind==='script'&&func==='checkWorkbenchListingBadges';

test('a badge appearing after discovery skips the exact listing item without arming a click or reading any box',async()=>{
  let marked=false;
  const f=fixture({cards:[{...sourceRow,collected:false}],isCollected:()=>marked}),exec=f.create();
  const [candidate]=await exec.discover('collect',1);
  assert.equal(candidate.listingUrl,listingUrl);
  const prepared=await exec.prepareCollection(sourceRow,{listingUrl:candidate.listingUrl});
  marked=true;
  await assert.rejects(exec.collect(sourceRow,f.mark,prepared),error=>
    error.requestNotSent===true&&error.code==='WORKBENCH_SOURCE_REVIEW'&&/已采集/.test(error.message));
  assert.deepEqual(f.events.filter(badgeCheck).map(event=>event[2][0].items),[[{sid:proof.sourceId}],[{sid:proof.sourceId}]]);
  assert.ok(!f.events.some(boxRead));
  assert.ok(!f.events.some(([kind])=>kind==='trigger'||kind==='claim'));
  assert.ok(!f.marks.some(mark=>mark.collectIntent||mark.pending));
});
test('listing preparation checks the ERP identity and reads the TikTok box only after submission',async()=>{
  const oldRecord={...freshRecord,id:'880',recordAt:'2026-12-01 08:59:59'};
  const f=fixture({startTime:listedAt,nativeTikTokRows:({triggered})=>triggered?[oldRecord,freshRecord]:[oldRecord]}),exec=f.create();
  const prepared=await exec.prepareCollection(sourceRow,{listingUrl});
  assert.ok(!f.events.some(boxRead));
  assert.ok(f.events.some(([kind,fn,args])=>kind==='script'&&fn==='readWorkbenchPageContext'&&
    args[0].expectedUrl===WORKBENCH_TIKTOK&&args[0].expectedAccountId==='account-A'));
  const result=await exec.collect(sourceRow,f.mark,prepared);
  const check=f.events.findIndex(badgeCheck),click=f.events.findIndex(([kind])=>kind==='trigger');
  const submitted=f.events.findIndex(([kind])=>kind==='submission');
  assert.ok(check>=0&&check<click&&click<submitted&&submitted<f.events.findIndex(boxRead));
  assert.equal(f.events.filter(badgeCheck).length,1);
  const intent=f.marks.find(mark=>mark.collectIntent);
  assert.equal(intent.pending.listingChecked,true);
  assert.equal(intent.collectionAbsentBefore,false);
  assert.deepEqual([result.collectionOrigin,result.erpId,result.collectionRecordAt],['new',freshRecord.id,freshRecord.recordAt]);
});
test('a submitted listing click discards partial matches on a changing box total but still stops on an account switch',async()=>{
  for(const switchAccount of [true,false]){
    const pages=[];
    const f=fixture({startTime:listedAt,nativeTikTokPage({pageNo}){
      pages.push(pageNo);
      if(switchAccount)f.setAccount('account-B');
      return pageNo===1?{total:2,ids:[freshRecord.id],matches:[freshRecord]}:{total:3,ids:['882','883'],matches:[]};
    }});
    const exec=f.create(),prepared=await exec.prepareCollection(sourceRow,{listingUrl});
    const attempt=exec.collect(sourceRow,f.mark,prepared);
    if(switchAccount){
      await assert.rejects(attempt,error=>error.scopeChanged&&error.outcomeUnknown);
      assert.deepEqual(pages,[1]);
    }else{
      const result=await attempt;
      assert.deepEqual(pages.slice(0,2),[1,2]);
      assert.equal(result.collectionCheck,'common_allocating');
      assert.equal(result.allocation.sourceId,proof.sourceId);
      assert.equal(result.erpId,undefined);
    }
    assert.deepEqual(f.events.map(([kind])=>kind).filter(kind=>['trigger','submission','claim'].includes(kind)),['trigger','submission']);
    assert.ok(!f.marks.some(mark=>mark.collected||mark.pending===null));
  }
});
test('an old or undated TikTok receipt cannot confirm a listing click',async()=>{
  for(const recordAt of ['2026-12-01 08:59:59',undefined]){
    const f=fixture({startTime:listedAt,noReceipt:true,nativeTikTokRows:()=>[{...freshRecord,recordAt}]}),exec=f.create();
    const prepared=await exec.prepareCollection(sourceRow,{listingUrl});
    const result=await exec.collect(sourceRow,f.mark,prepared);
    assert.equal(result.collectionCheck,'common_allocating');
    assert.equal(result.allocation.sourceId,proof.sourceId);
    assert.ok(!f.marks.some(mark=>mark.collected||mark.pending===null));
    assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
  }
});
test('an acknowledged listing click without a submission response keeps its intent for original-source readback',async()=>{
  const f=fixture({startTime:listedAt,statuses:['collectionUnavailable']}),exec=f.create();
  const prepared=await exec.prepareCollection(sourceRow,{listingUrl});
  await assert.rejects(exec.collect(sourceRow,f.mark,prepared),error=>error.outcomeUnknown&&error.requestNotSent===false);
  const {pending}=f.marks.find(mark=>mark.collectIntent);
  assert.equal(pending.listingChecked,true);
  assert.equal(pending.awaitingSubmissionNotice,true);
  assert.equal(f.marks.find(mark=>mark.collectionClick==='collect').collectionTrace.clickedAt,listedAt);
  assert.ok(!f.marks.some(mark=>mark.pending===null||mark.collected));
  assert.equal(f.events.filter(([kind])=>kind==='trigger').length,1);
  assert.ok(!f.events.some(boxRead));
});
test('an unsent listing click rechecks the badge after verification without scanning the boxes',async()=>{
  for(const markedAfterCaptcha of [false,true]){
    const f=fixture({startTime:listedAt,captchaBeforeDispatch:true,redirectAfterCaptcha:true,
      isCollected:()=>markedAfterCaptcha&&f.events.some(([kind,waiting])=>kind==='captcha'&&!waiting),
      nativeTikTokRows:()=>[freshRecord]});
    const exec=f.create(),prepared=await exec.prepareCollection(sourceRow,{listingUrl});
    const attempt=exec.collect(sourceRow,f.mark,prepared);
    if(markedAfterCaptcha)await assert.rejects(attempt,error=>error.requestNotSent&&error.code==='WORKBENCH_SOURCE_REVIEW');
    else assert.equal((await attempt).erpId,freshRecord.id);
    const resumed=f.events.findIndex(([kind,waiting])=>kind==='captcha'&&!waiting);
    const click=f.events.findIndex(([kind])=>kind==='trigger');
    const beforeClick=click<0?f.events:f.events.slice(0,click);
    assert.ok(resumed>=0&&beforeClick.slice(resumed+1).some(badgeCheck));
    assert.equal(f.events.filter(([kind])=>kind==='trigger').length,markedAfterCaptcha?0:1);
    assert.ok(!beforeClick.some(boxRead));
  }
});
test('background allocation checks listing submission timestamps without changing legacy readback',async()=>{
  const records=[freshRecord,{id:'882',sid:'123457',recordAt:'2026-12-01 08:59:59'},
    {id:'883',sid:'123458'},{id:'884',sid:'123459'}];
  const f=fixture({nativeTikTokRows:()=>records});
  const rows=records.map(({sid,id})=>({sid,id,accountId:'account-A',pending:{kind:'collect',sid,
    submissionId:'submitted-'+sid,allocation:{sourceId:sid},clickedAt:listedAt,...(sid==='123459'?{}:{listingChecked:true})}}));
  const receipts=await f.create().verifyAllocations(rows);
  assert.deepEqual(receipts.map(row=>[row.sourceId,row.erpId]),[['123456','881'],['123459','884']]);
  assert.ok(!f.events.some(([kind])=>kind==='trigger'||kind==='claim'));
});
test('an available button clicks immediately and a late button clicks when ready even with an old failure',async()=>{
  for(const pluginAt of [0,9000]){
    const f=fixture({pluginAt,directReceipt:true,historyFailure:true});
    assert.equal((await f.create().collect(sourceRow,f.mark)).collected,true);
    assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',pluginAt]]);
    assert.equal(f.marks.find(mark=>mark.collectIntent).pending.failureBaseline,'801 2026-12-01 09:00:00');
  }
});
test('an exact existing receipt ends preparation without reserving a click or waiting for a missing widget',async()=>{
  const f=fixture({existingBefore:true,pluginAt:Infinity});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionOrigin,'existing');
  assert.equal(f.marks.length,0);
  assert.ok(f.clock<3000);
  assert.ok(!f.events.some(([kind])=>kind==='trigger'||kind==='claim'));
});
test('a missing widget has a deadline and never arms a collection intent',async()=>{
  const f=fixture({pluginAt:Infinity});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent&&error.collectorState==='collectorMissing');
  assert.equal(f.clock,15000);
  assert.ok(!f.marks.some(mark=>mark.collectIntent));
});
test('an excluded detail cancels the plugin wait and keeps its material reason',async()=>{
  const f=fixture({pluginAt:Infinity,sourceFeatures:'strass'});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent&&/strass/.test(error.message));
  assert.ok(f.clock<3000);
  assert.ok(!f.marks.some(mark=>mark.collectIntent));
});
test('the original document and account are still checked before dispatch',async()=>{
  let documentReads=0,accountReads=0;
  const changedDocument=fixture({onSourceRead:(_options,tab)=>{
    if(++documentReads===2)tab.doc+='-reloaded';
  }});
  const changedAccount=fixture({onSourceRead:()=>{if(++accountReads===2)changedAccount.setAccount('account-B');}});
  for(const f of [changedDocument,changedAccount]){
    await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent===true&&!error.outcomeUnknown);
    assert.ok(!f.events.some(([kind])=>kind==='trigger'));
    assert.ok(!f.marks.some(mark=>mark.collectIntent)||f.marks.at(-1).collectIntent===false);
  }
});
test('missing detail attributes stop both initial and final screening without a click or pending intent',async()=>{
  for(const failedRead of [1,2]){
    let reads=0;
    const f=fixture({directReceipt:true,onSourceRead:()=>reads++,proofAtTime:()=>({collectionDetailsReady:reads!==failedRead})});
    await assert.rejects(f.create().collect(sourceRow,f.mark),error=>
      error.code==='WORKBENCH_SOURCE_REVIEW'&&error.requestNotSent===true&&/详情属性/.test(error.message));
    assert.equal(reads,failedRead);
    assert.equal(f.events.some(([kind])=>kind==='trigger'||kind==='claim'),false);
    assert.equal(f.marks.some(mark=>mark.collectIntent||mark.pending),false);
  }
  assert.equal(screenWorkbenchSource({...proof,collectionDetailsReady:false}).accepted,false);
});
test('late attributes are screened before dispatch without invalidating the original document',async()=>{
  for(const [features,excluded] of [['TPU con soporte',''],['Composición: 100% Cachemira','cachemira'],['Accesorios: Correa de mano','correa']]){
    const f=fixture({directReceipt:true,pluginAt:1000,featuresAtTime:clock=>clock>=1000?features:'',
      proofAtTime:clock=>clock>=1000?{title:'Funda azul',image:'https://img.ltwebstatic.com/new.jpg'}:{}});
    if(!excluded){
      const result=await f.create().collect(sourceRow,f.mark);
      assert.equal(result.sourceId,proof.sourceId);
      assert.equal(f.marks.find(mark=>mark.collectIntent).sourceProof.features,features);
      assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',1000]]);
    }else{
      await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.requestNotSent&&error.message.includes(excluded));
      assert.ok(!f.events.some(([kind])=>kind==='trigger'));
      assert.ok(!f.marks.some(mark=>mark.collectIntent));
    }
  }
});
test('dispatch-time busy is proved unsent, then current readiness allows one click',async()=>{
  const f=fixture({busyOnDispatch:true,directReceipt:true});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collected,true);
  assert.deepEqual(f.events.filter(([kind])=>kind==='busy-at-dispatch'||kind==='trigger'),[['busy-at-dispatch',0],['trigger',500]]);
  assert.ok(f.marks.some(mark=>mark.pending===null&&mark.collectIntent===false));
  assert.ok(f.events.some(([kind,message])=>kind==='diagnostic'&&message.includes('派发瞬间收住点击')));
});
test('a dispatch-time existing click has an unknown outcome and is never clicked again',async()=>{
  const f=fixture({alreadyDispatched:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.outcomeUnknown===true);
  assert.ok(f.marks.some(mark=>mark.pending?.kind==='collect'));
  assert.ok(!f.marks.some(mark=>mark.pending===null));
  assert.ok(!f.events.some(([kind])=>kind==='trigger'));
});
test('a matched submission checks at 0, 5, 20 and 60 seconds and keeps its slot when both lists are empty',async()=>{
  const f=fixture({noReceipt:true});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionCheck,'common_allocating');
  assert.equal(result.allocation.receivedAt,undefined);
  assert.equal(result.allocation.nextCheckAt,660500);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',0]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='receipt').map(([,at,sid])=>[at,sid]),
    [500,5500,20500,60500].map(at=>[at,proof.sourceId]));
  assert.ok(f.marks.some(mark=>mark.pending?.kind==='collect'));
  assert.ok(!f.marks.some(mark=>mark.pending===null));
});
test('a public receipt found on the second check waits for automatic distribution',async()=>{
  const f=fixture({commonAt:5500});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionCheck,'common_allocating');
  assert.equal(result.allocation.erpId,'552');
  assert.deepEqual(f.events.filter(([kind])=>kind==='receipt').map(([,at])=>at),
    [500,5500,20500,60500]);
  assert.ok(!f.events.some(([kind])=>kind==='claim'));
});
test('a public receipt already claimed by Miaoshou is still waiting for distribution',async()=>{
  const f=fixture({noReceipt:true,autoClaimed:true});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionCheck,'common_allocating');
  assert.equal(result.allocation.erpId,'552');
  assert.equal(f.clock,60500);
  assert.ok(!f.events.some(([kind])=>kind==='claim'));
});
test('a failed list request preserves the sent operation and does not report a confirmed miss',async()=>{
  const f=fixture({failedPostClickList:true});
  const result=await f.create().collect(sourceRow,f.mark);
  assert.equal(result.collectionCheck,'common_allocating');
  assert.equal(result.allocation.receivedAt,undefined);
  assert.ok(!f.marks.some(mark=>mark.pending===null));
  assert.equal(f.events.filter(([kind])=>kind==='receipt').length,4);
});
test('a preexisting TikTok claim skips the candidate without creating a pending operation',async()=>{
  const f=fixture({previouslyClaimed:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),
    error=>error.code==='WORKBENCH_SOURCE_REVIEW'&&error.requestNotSent===true&&/已有该货源/.test(error.message));
  assert.ok(!f.marks.some(mark=>mark.pending||mark.collectIntent||mark.claimIntent));
  assert.ok(!f.events.some(([kind])=>kind==='trigger'||kind==='claim'));
});
test('loading, generic success and the end of loading leave the click pending without looking up a receipt',async()=>{
  for(const statuses of [['collectionLoading'],['collectionLoading','collectionSucceeded'],['collectionLoading','collectionQuiet']]){
    const f=fixture({statuses,directReceipt:true});
    await assert.rejects(f.create().collect(sourceRow,f.mark),
      error=>error.outcomeUnknown===true&&error.requestNotSent===false&&/后台将按原货源核验入箱/.test(error.message));
    assert.equal(f.clock,120000);
    assert.deepEqual(f.events.filter(([kind])=>['trigger','receipt','claim'].includes(kind)),[['trigger',0]]);
    const dispatched=f.events.findIndex(([kind])=>kind==='trigger');
    assert.ok(!f.events.slice(dispatched+1).some(([kind,func,args])=>kind==='script'&&func==='erpPage'&&args[0].action==='lookup'));
    assert.ok(f.marks.some(mark=>mark.pending?.awaitingSubmissionNotice===true));
    assert.ok(!f.marks.some(mark=>mark.pending===null||mark.collectionTrace?.submittedAt!==undefined));
  }
});
test('a submission response can arrive after a minute of plugin loading',async()=>{
  const f=fixture({statuses:[...Array(122).fill('collectionLoading'),'collectionSubmitted'],directReceipt:true});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collected,true);
  assert.deepEqual(f.events.filter(([kind])=>['trigger','submission','receipt'].includes(kind)),
    [['trigger',0],['submission',61000],['receipt',61000,proof.sourceId]]);
});
test('a submission notice with a persistent loading mask leaves the intent pending',async()=>{
  const f=fixture({statuses:['collectionLoading'],noticeDuringLoading:true,directReceipt:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),
    error=>error.outcomeUnknown===true&&/后台将按原货源核验入箱/.test(error.message));
  assert.equal(f.clock,120000);
  assert.ok(f.marks.some(mark=>mark.collectionTrace?.pluginStatus==='submissionLoading'));
  assert.ok(f.marks.some(mark=>mark.pending?.awaitingSubmissionNotice));
  assert.ok(!f.marks.some(mark=>mark.pending===null||mark.collectionTrace?.submittedAt!==undefined));
  assert.deepEqual(f.events.filter(([kind])=>['trigger','receipt','claim'].includes(kind)),[['trigger',0]]);
});
test('a lost click response can be confirmed by the same document submission notice',async()=>{
  const f=fixture({loseTriggerAfterClick:true,directReceipt:true});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collected,true);
  assert.deepEqual(f.events.filter(([kind])=>['trigger','submission','receipt'].includes(kind)),
    [['trigger',0],['submission',500],['receipt',500,proof.sourceId]]);
  assert.ok(f.marks.some(mark=>mark.collectionTrace?.submittedAt===500));
});
test('challenge after a click waits for a stable document and only reads receipts for the original source',async()=>{
  const f=fixture({captchaAfterClick:true,flicker:true,directReceipt:true});
  assert.equal((await f.create().collect(sourceRow,f.mark)).collected,true);
  assert.deepEqual(f.events.filter(([kind])=>kind==='captcha'),[['captcha',true,0],['captcha',false,5500]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',0]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='receipt'),[['receipt',6000,proof.sourceId]]);
});
test('a proved unsent captcha-blocked click can retry only after a fresh negative lookup',async()=>{
  for(const existingAfterCaptcha of [false,true]){
    const f=fixture({captchaBeforeDispatch:true,directReceipt:true,existingAfterCaptcha});
    const receipt=await f.create().collect(sourceRow,f.mark);
    assert.equal(receipt.collectionOrigin,existingAfterCaptcha?'existing':'new');
    assert.equal(f.events.filter(([kind])=>kind==='trigger').length,existingAfterCaptcha?0:1);
    const resumed=f.events.findIndex(event=>event[0]==='captcha'&&event[1]===false);
    const lookup=f.events.findIndex((event,index)=>index>resumed&&event[1]==='erpPage'&&event[2][0].status==='notPublished');
    assert.ok(lookup>resumed);
    if(!existingAfterCaptcha)assert.ok(lookup<f.events.findIndex(event=>event[0]==='trigger'));
  }
});
test('a changed ERP account after verification cannot check the old receipt or retry the click',async()=>{
  const f=fixture({captchaAfterClick:true,switchAccountOnCaptcha:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.scopeChanged&&error.outcomeUnknown);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'||kind==='receipt'),[['trigger',0]]);
  assert.ok(!f.marks.some(mark=>mark.pending===null));
});
test('verification redirects to the original product but does not check the inbox without the original document notice',async()=>{
  const f=fixture({captchaAfterClick:true,redirectAfterCaptcha:true,directReceipt:true,coreReadyAfterMs:4250});
  const exec=f.create();
  await assert.rejects(exec.collect(sourceRow,f.mark),error=>error.outcomeUnknown===true);
  assert.deepEqual(f.events.filter(([kind])=>kind==='captcha'),[['captcha',true,0],['captcha',false,4250]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'||kind==='receipt'),[['trigger',0]]);
  const tab=f.tabs.get(exec.runtime.tabs.shein);
  assert.equal(tab.status,'loading');
  assert.equal(exec.runtime.documents.shein.documentId,tab.doc);
  assert.ok(tab.doc.endsWith('-captcha-product'));
});
test('a proved unsent click recovers on the verified product document while Chrome is still loading',async()=>{
  const f=fixture({captchaBeforeDispatch:true,redirectAfterCaptcha:true,directReceipt:true});
  const exec=f.create();
  assert.equal((await exec.collect(sourceRow,f.mark)).collected,true);
  assert.deepEqual(f.events.filter(([kind])=>kind==='captcha'),[['captcha',true,0],['captcha',false,3500]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'),[['trigger',3500]]);
  assert.equal(f.tabs.get(exec.runtime.tabs.shein).status,'loading');
});
test('verification stops after a three-second settle window if the original product DOM never appears',async()=>{
  const f=fixture({captchaAfterClick:true,redirectAfterCaptcha:true,directReceipt:true,coreReadyAfterMs:Infinity});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.outcomeUnknown===true&&/3 秒/.test(error.message));
  assert.deepEqual(f.events.filter(([kind])=>kind==='captcha'),[['captcha',true,0],['captcha',false,5000]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'||kind==='receipt'),[['trigger',0]]);
  assert.ok(!f.marks.some(mark=>mark.pending===null));
});
test('a committed redirect still has a bounded wait if the new renderer cannot be inspected',async()=>{
  const f=fixture({captchaAfterClick:true,redirectAfterCaptcha:true,skipPendingNavigation:true,unreadableRestoredPage:true});
  await assert.rejects(f.create().collect(sourceRow,f.mark),error=>error.outcomeUnknown===true&&/3 秒/.test(error.message));
  assert.deepEqual(f.events.filter(([kind])=>kind==='captcha'),[['captcha',true,0],['captcha',false,5000]]);
  assert.deepEqual(f.events.filter(([kind])=>kind==='trigger'||kind==='receipt'),[['trigger',0]]);
});
test('connection reads existing documents and genuine account/shop fields without creating or navigating',async()=>{
  const f=fixture(),state=await f.create({}).context();
  assert.equal(state.erp.accountId,'account-A');assert.deepEqual(state.erp.shops,[{id:'shop-1',name:'MX test shop',site:'MX'}]);
  assert.equal(state.source.connected,true);assert.equal(f.events.filter(event=>['create','update'].includes(event[0])).length,0);
});
test('serialized context resolves actual API identity and blocks a changed account before ERP DOM access',async()=>{
  const calls=[],url=WORKBENCH_TIKTOK;
  const globals={location:{href:url,origin:'https://erp.91miaoshou.com',pathname:'/tiktok/collect_box/items'},
    document:{querySelectorAll:()=>[]},fetch:async path=>{calls.push(path);return {ok:true,json:async()=>path.endsWith('getAccountInfo')
      ? {result:'success',accountId:'actual-account'}:{shopList:[{shopId:42,platformShopName:'MX one',site:'MX'},
        {shopId:43,platformShopName:'Other',site:'US'},{shopId:44,platformShopName:'Unknown',siteName:'unknown'}]}};}};
  const read=vm.runInNewContext('('+readWorkbenchPageContext.toString()+')',globals);
  const state=await read({expectedUrl:url,includeShops:true});
  assert.equal(state.accountId,'actual-account');assert.equal(state.shops.length,1);assert.equal(state.shops[0].id,'42');
  assert.deepEqual(calls,['/api/auth/account/getAccountInfo','/api/platform/tiktok/move/collect_box/getAccountShopList','/api/auth/account/getAccountInfo']);
  const execute=vm.runInNewContext('('+erpPage.toString()+')',globals);
  const result=await execute({action:'save',scope:{url,accountId:'previous-account'}});
  assert.equal(result.scopeChanged,true);assert.equal(result.requestNotSent,true);
});
test('an explicitly continued legacy claim still checks TikTok after one claim',async()=>{
  const f=fixture({existingCommon:true,delayAfterClaim:5000});
  const result=await f.create().collect({...sourceRow,collectorConfirmed:true},f.mark,undefined,{claim:true});
  assert.equal(result.collected,true);assert.equal(result.accountId,'account-A');assert.equal(f.clock,5000);
  assert.equal(f.events.filter(([kind])=>kind==='claim').length,1);
  assert.ok(!f.events.some(([kind])=>kind==='trigger'));
  assert.ok(f.marks.some(mark=>mark.claimIntent===true));
  assert.ok(f.marks.some(mark=>mark.collectionVerified===true));assert.equal(f.marks.at(-1).pending,null);
  assert.ok(f.events.filter(event=>event[0]==='create').every(event=>event[1].active===false));
  assert.ok(f.events.filter(event=>event[0]==='update').every(event=>!Object.hasOwn(event[2],'active')));
});
test('unknown collector intent remains query-only after worker restart',async()=>{
  const f=fixture();await assert.rejects(()=>f.create().collect({sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html',collectIntent:true},f.mark),error=>error.outcomeUnknown===true);
  assert.equal(f.events.length,0);
  const query=await f.create().verifyCollection({sid:'123456',accountId:'account-A'});
  assert.equal(query.found,false);assert.equal(f.events.filter(event=>event[0]==='trigger'||event[0]==='claim').length,0);
});
test('lost trigger and claim receipts preserve durable intent instead of automatic resubmission',async()=>{
  for(const type of ['loseTrigger','loseClaim']){
    const f=fixture({[type]:true,existingCommon:type==='loseClaim'}),row={sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html'};
    await assert.rejects(()=>f.create().collect(row,async patch=>{Object.assign(row,patch);await f.mark(patch);},undefined,{claim:type==='loseClaim'}),error=>error.outcomeUnknown===true);
    assert.ok(row.pending);assert.equal(row.pending.kind,type==='loseTrigger'?'collect':'claim');
    if(type==='loseTrigger'){
      assert.equal(row.collectionTrace.dispatchAt,0);
      assert.equal(row.collectionTrace.clickedAt,undefined);
    }
    const before=f.events.filter(event=>event[0]==='script'&&['claimProduct','inspectPage'].includes(event[1])).length;
    await assert.rejects(()=>f.create().collect(row,f.mark),error=>error.outcomeUnknown===true);
    const after=f.events.filter(event=>event[0]==='script'&&['claimProduct','inspectPage'].includes(event[1])).length;
    assert.equal(after,before);
  }
});
test('one fresh TikTok list matches multiple public receipts and keeps account scope',async()=>{
  const nativeRows=[{id:'882',sid:'123456'},{id:'883',sid:'123457'}];
  const f=fixture({nativeTikTokRows:()=>nativeRows}),exec=f.create();
  const rows=nativeRows.map(({id,sid})=>({id,sid,accountId:'account-A',pending:{allocation:{sourceId:sid}}}));
  const result=await exec.verifyAllocations(rows);
  assert.deepEqual(result.map(row=>[row.erpId,row.sourceId]),[['882','123456'],['883','123457']]);
  const lookups=f.events.filter(([kind,func])=>kind==='script'&&func==='readWorkbenchNativePage');
  assert.equal(lookups.length,1);
  assert.deepEqual(lookups[0][2][0].items.map(item=>item.sid),['123456','123457']);
  f.setAccount('account-B');
  await assert.rejects(exec.verifyAllocations(rows),error=>error.scopeChanged===true);
});
test('background allocation only settles failure for fresh records without a TikTok match',async()=>{
  const before='2026-12-01 08:59:59',after='2026-12-01 09:00:01';
  const nativeFailures=[
    {id:'881',sid:'123456',recordAt:after},
    {id:'882',sid:'123457',recordAt:before},
    {id:'883',sid:'123458',recordAt:after}
  ];
  const f=fixture({nativeFailures,nativeTikTokRows:()=>[{id:'884',sid:'123458'},{id:'885',sid:'123458'}]});
  const rows=nativeFailures.map(({id,sid})=>({id,sid,accountId:'account-A',pending:{
    allocation:{sourceId:sid},clickedAt:Date.parse('2026-12-01T09:00:00+08:00'),failureBaseline:'',submissionId:'test-'+sid
  }}));
  const receipts=await f.create().verifyAllocations(rows);
  assert.deepEqual(receipts.map(({sourceId,collectionCheck})=>[sourceId,collectionCheck]),[['123456','failed_current']]);
});
test('a missing submission response accepts a fresh original TikTok record only',async()=>{
  const clickedAt=Date.parse('2026-12-01T09:00:00+08:00');
  const f=fixture({nativeTikTokRows:()=>[
    {id:'881',sid:'123456',recordAt:'2026-12-01 09:00:45'},
    {id:'882',sid:'123457',recordAt:'2026-12-01 08:59:59'},
    {id:'883',sid:'123459',recordAt:'2026-12-01 09:00:22'}
  ]});
  const rows=['123456','123457','123458'].map(sid=>({id:sid,sid,accountId:'account-A',
    pending:{allocation:{sourceId:sid==='123458'?'123459':sid,confirmedClickAt:clickedAt}}}));
  const receipts=await f.create().verifyAllocations(rows);
  assert.deepEqual(receipts.map(({sourceId,erpId})=>[sourceId,erpId]),[['123456','881']]);
});
test('a later read failure cannot erase a collector request already sent',async()=>{
  const f=fixture({loseObservation:true}),row={sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html'};
  await assert.rejects(()=>f.create().collect(row,async patch=>{Object.assign(row,patch);await f.mark(patch);}),
    error=>error.outcomeUnknown===true&&error.requestNotSent===false);
  assert.equal(row.collectIntent,true);assert.equal(row.pending.kind,'collect');
  assert.equal(f.events.filter(event=>event[0]==='trigger').length,1);
  await assert.rejects(()=>f.create().collect(row,f.mark),error=>error.outcomeUnknown===true);
  assert.equal(f.events.filter(event=>event[0]==='trigger').length,1);
});
test('changed ERP account blocks an old product before DOM mutations',async()=>{
  const f=fixture();f.setAccount('account-B');
  await assert.rejects(()=>f.create({}).collect({sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html',accountId:'account-A'},f.mark),error=>error.scopeChanged===true&&error.requestNotSent===true);
  assert.equal(f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').length,0);
});
test('account switch after a write remains an unknown outcome',async()=>{
  const f=fixture({switchOnWrite:true});
  await assert.rejects(()=>f.create().erp('save',{sourceId:'123456',shop:'MX test shop',expected:{title:'x',description:'y',images:[],sku:[]}}),
    error=>error.scopeChanged===true&&error.outcomeUnknown===true&&error.requestNotSent===false);
  assert.equal(f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').length,1);
});
test('publishing verifies saved values, persists the submit claim and reads actual publication state',async()=>{
  const f=fixture(),executor=f.create(),verified={title:'Funda',description:'TPU',images:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16']};
  const row={sid:'123456',accountId:'account-A',approvedShopId:'shop-1',temporaryShop:'MX test shop',template:'大孔仿液态TPU',sourceImages:verified.images,verified};
  const result=await executor.publish(row,'MX test shop',f.mark);
  assert.equal(result.status,'submitted');assert.equal(f.events.filter(event=>event[0]==='submit').length,1);
  const actions=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0].action);
  assert.deepEqual(actions,['verifySaved','publishDialog','publishSubmit']);
  assert.equal((await executor.publication({...row,finalShop:'MX test shop'})).status,'published');
  assert.ok(f.events.filter(event=>event[0]==='update').every(event=>!Object.hasOwn(event[2],'active')));
});
test('unconfirmed shops and undefined scripting arguments are rejected before mutations',async()=>{
  const f=fixture();
  await assert.rejects(()=>f.create().erp('prepareShop',{sourceId:'123456',shop:''}),error=>error.requestNotSent===true);
  await assert.rejects(()=>f.create().erp('fill',{sourceId:'123456',shop:'MX test shop',draft:undefined}),error=>error.requestNotSent===true);
  assert.equal(f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').length,0);
});
test('publishing rechecks the actual approved shop ID immediately before submission',async()=>{
  const f=fixture({replaceShopOnDialog:true}),verified={title:'Funda',description:'TPU',images:[],sku:[]};
  const row={sid:'123456',accountId:'account-A',approvedShopId:'shop-1',temporaryShop:'MX test shop',verified};
  await assert.rejects(()=>f.create().publish(row,'MX test shop',f.mark),error=>error.requestNotSent===true);
  assert.equal(f.events.filter(event=>event[0]==='submit').length,0);
  assert.equal(f.marks.some(mark=>mark.status==='publish_unknown'),false);
});
test('executor keeps a store-specific four-field snapshot when cross-store save loses its receipt',async()=>{
  const verified={title:'Funda',description:'TPU',images:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16']};
  const f=fixture({currentSku:verified.sku,loseSave:true});
  const row={sid:'123456',accountId:'account-A',approvedShopId:'shop-1',temporaryShop:'Old shop',
    verifiedShopId:'old-shop',template:'大孔仿液态TPU',sourceImages:verified.images,verified};
  await assert.rejects(()=>f.create().publish(row,'MX test shop',f.mark),error=>error.outcomeUnknown);
  const calls=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0]);
  assert.deepEqual(calls.map(call=>call.action),['prepareShop','source','fill','save']);
  assert.ok(calls.every(call=>call.expectedShopId==='shop-1'));
  assert.equal(f.marks.at(-1).pending.kind,'save');
  assert.deepEqual(f.marks.at(-1).publishPreparation,{shop:'MX test shop',shopId:'shop-1',phase:'save',expected:verified});
  assert.equal(f.events.filter(event=>event[0]==='submit').length,0);
});
test('executor refuses already-published items before touching the browser',async()=>{
  const f=fixture();
  await assert.rejects(()=>f.create().publish({status:'published'},'MX test shop',f.mark),error=>error.requestNotSent);
  assert.equal(f.events.length,0);
});
test('cross-store failure re-verification saves and reads the approved shop without opening the publish dialog',async()=>{
  const verified={title:'Funda',description:'TPU',images:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16']};
  const f=fixture({currentSku:verified.sku});
  const row={status:'publish_failed',sid:'123456',accountId:'account-A',approvedShopId:'shop-1',
    temporaryShop:'Old shop',verifiedShopId:'old-shop',template:'大孔仿液态TPU',sourceImages:verified.images,verified};
  assert.deepEqual(await f.create().preparePublication(row,'MX test shop',f.mark),verified);
  const calls=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0]);
  assert.deepEqual(calls.map(call=>call.action),['prepareShop','source','fill','save']);
  assert.ok(calls.every(call=>call.expectedShopId==='shop-1'));
});
test('cross-store preparation stops if the current SKU order differs from the verified order',async()=>{
  const verified={title:'Funda',description:'TPU',images:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16 Plus','iPhone 16']};
  const f=fixture({currentSku:['iPhone 16','iPhone 16 Plus']});
  const row={sid:'123456',accountId:'account-A',approvedShopId:'shop-1',temporaryShop:'Old shop',
    verifiedShopId:'old-shop',sourceImages:verified.images,verified};
  await assert.rejects(()=>f.create().preparePublication(row,'MX test shop',f.mark),error=>error.requestNotSent&&/SKU 名称或顺序/.test(error.message));
  const calls=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0].action);
  assert.deepEqual(calls,['prepareShop','source']);
  assert.equal(f.marks.at(-1).publishPreparation.phase,'prepare');
});
test('preview reads only assigned MX titles with a matching ID, store and account, rejecting duplicate records',async()=>{
  const target={accountId:'account-A',shopId:'shop-1'},ids=['880001','880002'];
  const item={detailId:ids[0],site:'MX',shopId:target.shopId,title:' Funda '};
  let calls=0,duplicate=false;
  const f=fixture({fetchImpl:async(url,options)=>{
    calls++;
    assert.equal(url,'https://erp.91miaoshou.com/api/platform/tiktok/move/collect_box/getCollectItemInfoList');
    const body=new URLSearchParams(options.body);
    assert.equal(body.get('siteList[0]'),'MX');
    assert.equal(body.get('detailIds[1]'),ids[1]);assert.equal(body.get('fields[0]'),'title');
    return Response.json({result:'success',collectItemInfoList:[
      {...item,shopId:'other-shop'},{...item,detailId:'unknown'},{...item,site:'US'},
      {...item,detailId:ids[1],shopId:null},item,...(duplicate?[item]:[])
    ]});
  }});
  const executor=f.create();
  assert.deepEqual(await executor.readPublicationTitles(ids,target),new Map([[ids[0],'Funda']]));
  duplicate=true;
  await assert.rejects(executor.readPublicationTitles(ids,target),/重复/);
  await assert.rejects(executor.readPublicationTitles(ids,{...target,accountId:'other'}),/账号/);
  assert.equal(calls,2);
});
test('shortcut readback compares the exact site, store and selected image position',async()=>{
  let paths=[],images=['https://images.test/old.png','https://images.test/current.png'];
  const title='Funda para teléfono con protección de TPU',scope={accountId:'account-A',erpId:'880001',site:'MX',shopId:'shop-1'};
  const f=fixture({fetchImpl:async(url,options)=>{
    paths.push(url);
    assert.equal(options.credentials,'include');assert.equal(options.redirect,'error');
    const body=new URLSearchParams(options.body);
    assert.equal(body.get('siteList[0]'),'MX');assert.equal(body.get('detailIds[0]'),'880001');
    const row={detailId:scope.erpId,site:scope.site,shopId:scope.shopId,title,imgUrls:images};
    return Response.json({result:'success',collectItemInfoList:[{...row,shopId:'unrelated-shop',imgUrls:[images[1]]},row]});
  }});
  const executor=f.create();
  const image={position:'main',index:1,url:images[1]};
  await executor.verifyShortcutContent(scope,{title,images:[image]});
  images.reverse();
  await assert.rejects(()=>executor.verifyShortcutContent(scope,{title,images:[image]}),error=>error.code==='WORKBENCH_SHORTCUT_REVIEW');
  await assert.rejects(()=>executor.verifyShortcutContent({...scope,accountId:'other-account'},{title,images:[image]}),/账号/);
  assert.equal(paths.length,4);
  assert.ok(paths.every(url=>url==='https://erp.91miaoshou.com/api/platform/tiktok/move/collect_box/getCollectItemInfoList'));
});
