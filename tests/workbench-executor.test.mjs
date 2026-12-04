import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readWorkbenchPageContext} from '../src/workbench-page-context.js';
import {erpPage} from '../src/workbench-page-erp.js';
import {createWorkbenchExecutor,workbenchSourceId,workbenchSalesValue,screenWorkbenchSource,waitForWorkbenchCollection,
  WORKBENCH_TIKTOK,WORKBENCH_COMMON,WORKBENCH_HISTORY} from '../src/workbench-executor.js';

const proof={sourceId:'123456',title:'Funda de TPU para iPhone 16',category:'Accesorios / Fundas para móviles',
  image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda para iPhone',features:'TPU flexible'};
const catalog={entries:[{name:'大孔仿液态TPU'},{name:'透明亚克力磁吸壳'}]};
function fixture(options={}){
  const events=[],marks=[],tabs=new Map([[1,{id:1,url:WORKBENCH_TIKTOK,status:'complete',doc:'user-erp'}],
    [2,{id:2,url:'https://www.shein.com.mx/p-p-123456.html',status:'complete',doc:'user-source'}]]);
  let counter=100,clock=0,account='account-A',shopId='shop-1',triggered=false,readyToLookup=false,claimed=false,observation=0;
  const statuses=options.statuses??['collectionLoading',...Array(12).fill('collectionAwaitingResult'),'collectionQuiet'];
  const chromeApi={runtime:{id:'extension-fixture',getURL:path=>'chrome-extension://extension-fixture/'+path},
    tabs:{
      async query(){events.push(['query']);return [...tabs.values()].map(tab=>({...tab}));},
      async get(id){if(!tabs.has(id))throw Error('closed');return {...tabs.get(id)};},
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
        if(args[0].expectedUrl!==tab.url||args[0].expectedAccountId&&args[0].expectedAccountId!==account)
          return respond({error:'account or document changed',scopeChanged:true,requestNotSent:true});
        const erp=tab.url.startsWith('https://erp.91miaoshou.com');
        return respond(erp?{href:tab.url,kind:'erp',connected:true,accountId:account,shops:[{id:shopId,name:'MX test shop',site:'MX'}]}
          :{href:tab.url,kind:'source',connected:true});
      }
      if(func.name==='readSupplierProduct')return respond({...proof});
      if(func.name==='inspectPage'){
        if(args[0]===null)return respond({sourceId:'123456',status:'collectReady'});
        if(!args[1]){
          if(options.wrongBeforeClick)return respond({sourceId:'999',status:'sourceChanged',requestNotSent:true,scopeChanged:true});
          if(options.loseTrigger)throw Error('response lost');
          triggered=true;events.push(['trigger']);return respond({sourceId:'123456',status:'collectionTriggered'});
        }
        if(options.loseObservation)throw Error('read failed after trigger');
        const status=statuses[Math.min(observation++,statuses.length-1)];
        if(['collectionSucceeded','collectionDuplicate','collectionQuiet'].includes(status))readyToLookup=true;
        return respond({sourceId:'123456',status});
      }
      if(func.name==='claimProduct'){
        if(options.loseClaim)throw Error('lost claim');
        assert.equal(readyToLookup,true);claimed=true;events.push(['claim']);return respond({status:'claimTriggered'});
      }
      if(func.name==='erpPage'){
        const payload=args[0];assert.equal(payload.scope.accountId,'account-A');assert.equal(payload.scope.url,tab.url);
        if(payload.action==='lookup'){
          if(triggered&&!readyToLookup)assert.fail('ERP queried before collector completed');
          const common=tab.url===WORKBENCH_COMMON;
          const found=common&&payload.status==='noClaimed'?readyToLookup:
            tab.url===WORKBENCH_TIKTOK&&payload.status==='notPublished'?claimed:false;
          return respond({found,tiktok:false});
        }
        if(options.switchOnWrite){account='account-B';return respond({});}
        if(payload.action==='template')return respond({sku:options.templateSku});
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
    fetchImpl:options.fetchImpl,checkpoint:async()=>{},now:()=>clock,sleep:async ms=>{clock+=ms;},onAttention:async message=>events.push(['attention',message])});
  return {events,marks,tabs,chromeApi,create,mark:async changes=>marks.push(structuredClone(changes)),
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

test('source identity rejects wrong country, credentials, ports and look-alike hosts',()=>{
  assert.equal(workbenchSourceId('https://www.shein.com.mx/Funda-p-123456.html?q=a'),'123456');
  for(const url of ['https://www.shein.com/Funda-p-123456.html','https://www.shein.com.mx.evil.test/Funda-p-123456.html',
    'https://name:secret@www.shein.com.mx/p-p-123456.html','http://www.shein.com.mx/p-p-123456.html',
    'https://www.shein.com.mx:444/p-p-123456.html'])assert.throws(()=>workbenchSourceId(url));
});
test('screen source requires a phone case, safe image and actual catalog material family',()=>{
  assert.equal(screenWorkbenchSource(proof,catalog).accepted,true);
  assert.equal(screenWorkbenchSource({...proof,title:'Funda para iPad de TPU'},catalog).accepted,false);
  assert.equal(screenWorkbenchSource({...proof,title:'Protector de pantalla para iPhone',category:'screen protector'},catalog).accepted,false);
  assert.equal(screenWorkbenchSource({...proof,title:'Funda para iPhone',features:'Silicona'},catalog).accepted,false);
  assert.equal(screenWorkbenchSource({...proof,image:'https://another-cdn.test/case.jpg'},catalog).accepted,true);
  assert.equal(screenWorkbenchSource({...proof,image:'https://localhost/case.jpg'},catalog).accepted,false);
  assert.equal(screenWorkbenchSource(proof,{entries:[{name:'平板TPU'}]}).accepted,false);
  assert.equal(screenWorkbenchSource({...proof,title:'Funda TPU para iPhone con protector de cámara'},catalog).accepted,true);
});
test('visible sales parse does not treat prices or ambiguous decimal counts as sales',()=>{
  assert.equal(workbenchSalesValue('12k+ sold'),12000);assert.equal(workbenchSalesValue('1,2k vendidos'),1200);
  assert.equal(workbenchSalesValue('已售 2万+'),20000);assert.equal(workbenchSalesValue('$ 19.99'),null);
  assert.equal(workbenchSalesValue('1,2 sold'),null);
  assert.equal(workbenchSalesValue('库存 500 件'),null);
});
test('collector has separate start and result deadlines and clears attention',async()=>{
  let clock=0,index=0;const attention=[];
  const states=[...Array(75).fill('collectionWaiting'),...Array(35).fill('collectionLoading'),'collectionSucceeded'];
  const result=await waitForWorkbenchCollection(async()=>({status:states[index++]}),
    {now:()=>clock,sleep:async ms=>clock+=ms,onAttention:message=>attention.push(message)});
  assert.equal(result,'collectionSucceeded');assert.equal(clock,110000);assert.equal(attention.at(-1),'');
});
test('unobserved start and non-ending loading never authorize an ERP lookup',async()=>{
  for(const startsAt of [Infinity,0,89000]){
    let clock=0;const attention=[];
    await assert.rejects(()=>waitForWorkbenchCollection(async()=>({
      status:clock<startsAt?'collectionWaiting':'collectionLoading'
    }),{now:()=>clock,sleep:async ms=>clock+=ms,onAttention:message=>attention.push(message)}),
    error=>error.outcomeUnknown===true);
    assert.equal(clock,(Number.isFinite(startsAt)?startsAt:0)+90000);
    assert.equal(attention.at(-1),'');
  }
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
test('0.9.4 waits for quiet result before one box verification and then claims by source ID',async()=>{
  const f=fixture(),result=await f.create().collect({sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html'},f.mark);
  assert.equal(result.collected,true);assert.equal(result.accountId,'account-A');assert.equal(f.clock,14200);
  const triggered=f.events.findIndex(event=>event[0]==='trigger'),claim=f.events.findIndex(event=>event[0]==='claim');
  assert.ok(triggered>=0&&claim>triggered);assert.ok(f.marks.some(mark=>mark.collectIntent===true));
  assert.ok(f.marks.some(mark=>mark.collectorConfirmed===true));assert.ok(f.marks.some(mark=>mark.claimIntent===true));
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
    const f=fixture({[type]:true}),row={sid:'123456',url:'https://www.shein.com.mx/p-p-123456.html'};
    await assert.rejects(()=>f.create().collect(row,async patch=>{Object.assign(row,patch);await f.mark(patch);}),error=>error.outcomeUnknown===true);
    assert.ok(row.pending);assert.equal(row.pending.kind,type==='loseTrigger'?'collect':'claim');
    const before=f.events.filter(event=>event[0]==='script'&&['claimProduct','inspectPage'].includes(event[1])).length;
    await assert.rejects(()=>f.create().collect(row,f.mark),error=>error.outcomeUnknown===true);
    const after=f.events.filter(event=>event[0]==='script'&&['claimProduct','inspectPage'].includes(event[1])).length;
    assert.equal(after,before);
  }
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
  const f=fixture({templateSku:verified.sku,loseSave:true});
  const row={sid:'123456',accountId:'account-A',approvedShopId:'shop-1',temporaryShop:'Old shop',
    verifiedShopId:'old-shop',template:'大孔仿液态TPU',sourceImages:verified.images,verified};
  await assert.rejects(()=>f.create().publish(row,'MX test shop',f.mark),error=>error.outcomeUnknown);
  const calls=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0]);
  assert.deepEqual(calls.map(call=>call.action),['prepareShop','template','fill','save']);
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
  const f=fixture({templateSku:verified.sku});
  const row={status:'publish_failed',sid:'123456',accountId:'account-A',approvedShopId:'shop-1',
    temporaryShop:'Old shop',verifiedShopId:'old-shop',template:'大孔仿液态TPU',sourceImages:verified.images,verified};
  assert.deepEqual(await f.create().preparePublication(row,'MX test shop',f.mark),verified);
  const calls=f.events.filter(event=>event[0]==='script'&&event[1]==='erpPage').map(event=>event[2][0]);
  assert.deepEqual(calls.map(call=>call.action),['prepareShop','template','fill','save']);
  assert.ok(calls.every(call=>call.expectedShopId==='shop-1'));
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
