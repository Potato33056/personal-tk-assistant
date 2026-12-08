import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {initialWorkbenchState} from '../src/workbench-model.js';
import {createWorkbenchExecutor,WORKBENCH_TIKTOK} from '../src/workbench-executor.js';

function setup({pending=null,status='saved_verified',publication=async()=>({status:'published'}),collection=async()=>({found:false}),publish}={}){
  const initial=initialWorkbenchState();
  const product={id:'review-product',sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',title:'fixture title',accountId:'real-account-fixture',temporaryShop:'MX fixture',template:'fixture template',sourceImages:[],version:1,status,pending,removed:false,verified:{title:'fixture title',description:'fixture description',images:[],sku:['fixture sku']},draft:{title:'fixture title',description:'fixture description'}};
  initial.products.push(product);
  const connection={erp:{connected:true,accountId:product.accountId,shops:[{id:'shop-original',name:'MX fixture',site:'MX'}]},source:{connected:true}};
  const executor={runtime:{},context:async()=>structuredClone(connection),verifyCollection:collection,publication,publish:publish||(async()=>({status:'submitted'})),erp:async()=>({})};
  const store=createMemoryWorkbenchStore(initial);
  let seq=0;
  const engine=createWorkbenchEngine({store,createExecutor:()=>executor,createModel:()=>({}),loadResources:async()=>({catalog:{entries:[]},rules:{}}),id:()=>String(++seq),now:()=>1000});
  return {engine,store,connection};
}

test('publication read failure after acknowledged submit stays protected from editing',async()=>{
  const {engine,store}=setup({publication:async()=>{throw Object.assign(new Error('fixture read failed'),{requestNotSent:true});}});
  const approval=await engine.previewPublish({ids:['review-product'],shop:'MX fixture'});
  await engine.confirmPublish({token:approval.token,typed:'发布到 MX fixture'});await engine.drain();
  const row=(await store.read()).products[0];
  assert.ok(['submitted','publish_unknown'].includes(row.status),'a failed result query cannot demote a sent publication to editable needs_review');
  assert.equal(row.finalShop,'MX fixture');
});

test('common-box evidence cannot be promoted to a confirmed TikTok claim',async()=>{
  const {engine,store}=setup({pending:{id:'collection-intent',kind:'claim'},status:'needs_review',collection:async()=>({found:true,collectionCheck:'common_unclaimed',status:'needs_review'})});
  await engine.dispatch('verifyCollection',{id:'review-product'});
  const row=(await store.read()).products[0];
  assert.notEqual(row.status,'collected');assert.notEqual(row.collectionVerified,true);
});

test('collection verification preserves a genuine already-published result',async()=>{
  const {engine,store}=setup({pending:{id:'collection-intent',kind:'collect'},status:'needs_review',collection:async()=>({found:true,collectionCheck:'tiktok_published',status:'published'})});
  await engine.dispatch('verifyCollection',{id:'review-product'});
  assert.equal((await store.read()).products[0].status,'published');
});

test('restarted publication receipt remains queryable',async()=>{
  const {engine,store}=setup({pending:{id:'publish-intent',kind:'publication'},status:'submitted'});
  await engine.dispatch('checkPublish',{ids:['review-product']});
  assert.equal((await store.read()).products[0].status,'published');
});

test('publication approval binds the actual shop ID, including same-name replacement',async()=>{
  const {engine,connection}=setup();
  const approval=await engine.previewPublish({ids:['review-product'],shop:'MX fixture'});
  connection.erp.shops[0].id='shop-replacement';
  await assert.rejects(engine.confirmPublish({token:approval.token,typed:'发布到 MX fixture'}),/店铺|shop/i);
});

test('manual save after an earlier verified save preserves the user draft without paid regeneration',async()=>{
  const initial=initialWorkbenchState();
  const settings={...initial.settings,temporaryShop:'MX fixture',modelsMode:'manual',latestModels:['iPhone 15'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'1970-01-01'};
  const source={text:'Original phone case compatible con iPhone 15',urls:['https://img.ltwebstatic.com/source.jpg'],sku:['iPhone 15'],imageHashes:['unchanged-image']};
  const analysis={template_name:'fixture template',confidence:1,material_evidence:'TPU',case_type:'phone case',image_issues:[],needs_review:false,supported_models:[{name:'iPhone 15',evidence:'iPhone 15'}]};
  const draft={title:'Funda iPhone 15',description:'Descripción anterior para iPhone 15',models:['iPhone 15']};
  const appliedSku=['iPhone 15','iPhone 14'];
  initial.settings=settings;initial.capability={passed:true,signature:'fixture-signature'};
  initial.products=[{id:'manual-product',sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',accountId:'fixture-account',temporaryShop:'MX fixture',source,analysis,draft,title:draft.title,template:analysis.template_name,sourceImages:source.urls,appliedSku,status:'saved_verified',verified:{...draft,images:source.urls,sku:appliedSku},version:1,removed:false,pending:null}];
  const store=createMemoryWorkbenchStore(initial);let paidCalls=0,seq=0;
  const executor={runtime:{},context:async()=>({erp:{connected:true,accountId:'fixture-account',shops:[{id:'fixture-shop',name:'MX fixture',site:'MX'}]},source:{connected:true}}),
   editSource:async()=>({sourceId:'12345',title:'Funda iPhone 15',description:'TPU flexible.',specifications:['iPhone 15']}),
   erp:async(action,details)=>{
    if(action==='source')return {...source,sku:appliedSku,title:draft.title,description:draft.description,text:[draft.title,draft.description,...appliedSku].join('\n')};
    if(action==='fill'){
      assert.deepEqual(details.expected.sku,appliedSku);
      return {title:details.draft.title,description:details.draft.description,images:source.urls,sku:appliedSku};
    }
    if(action==='save')return details.expected;
    return {};
  }};
  const model={signature:async()=> 'fixture-signature',verifySource:async()=>source.imageHashes,analyze:async()=>{paidCalls++;return analysis;},copy:async()=>{paidCalls++;return draft;}};
  const engine=createWorkbenchEngine({store,createExecutor:()=>executor,createModel:()=>model,loadResources:async()=>({catalog:{entries:[{name:'fixture template',sha256:'fixture'}]},rules:{forbidden_terms:[],title_max_characters:300}}),id:()=>String(++seq),now:()=>1000});
  const title='Título manual iPhone 15',description='Descripción manual para iPhone 15';
  await engine.dispatch('saveDraft',{id:'manual-product',title,description});
  await engine.start({workflow:'edit',quantity:1,ids:['manual-product'],urls:[]});await engine.drain();
  const row=(await store.read()).products[0];
  assert.equal(paidCalls,0,'ordinary manual save cannot silently regenerate over the user draft');
  assert.equal(row.status,'saved_verified');assert.equal(row.title,title);assert.equal(row.verified.description,description);
});

function accountSwitchFixture(){
  const initial=initialWorkbenchState(),tabs=new Map([[1,{id:1,url:WORKBENCH_TIKTOK,status:'complete',documentId:'old-owned-A'}]]);
  initial.runtime={accountId:'account-A',tabs:{erp:1},documents:{erp:{url:WORKBENCH_TIKTOK,documentId:'old-owned-A'}}};
  initial.products.push({id:'old-A-product',sid:'98765',url:'https://www.shein.com.mx/p-p-98765.html',accountId:'account-A',status:'needs_review',pending:{id:'old-A-save',kind:'save'},version:1});
  initial.runs.push({id:'old-A-run',accountId:'account-A',workflow:'collect',status:'interrupted',quantity:1,productIds:['old-A-product'],done:[],urls:[],settings:initial.settings,events:[],calls:[],issues:0,succeeded:0});
  const oldPending=structuredClone(initial.products[0].pending),events=[];let nextTab=10,seq=0;
  const catalog={entries:[{name:'大孔仿液态TPU'}]};
  const chromeApi={runtime:{getURL:name=>'chrome-extension://fixture/'+name},tabs:{
    query:async()=>[...tabs.values()].map(x=>({...x})),
    get:async id=>{if(!tabs.has(id))throw Error('closed');return {...tabs.get(id)};},
    create:async details=>{const tab={...details,id:nextTab++,status:'complete',documentId:'fresh-B-'+nextTab};tabs.set(tab.id,tab);events.push(['create',details]);return {...tab};},
    update:async(id,details)=>{Object.assign(tabs.get(id),details);events.push(['update',id,details]);return {...tabs.get(id)};}
  },scripting:{executeScript:async({target,func,args})=>{
    const tab=tabs.get(target.tabId);assert.ok(tab);
    if(target.documentIds&&!target.documentIds.includes(tab.documentId))throw Error('document changed');
    const answer=result=>[{frameId:0,documentId:tab.documentId,result}];
    if(func.name==='readWorkbenchPageContext'){
      const erp=tab.url.startsWith('https://erp.91miaoshou.com');
      if(args[0].expectedUrl!==tab.url||erp&&args[0].expectedAccountId&&args[0].expectedAccountId!=='account-B')return answer({error:'actual account changed',scopeChanged:true,requestNotSent:true});
      return answer(erp?{connected:true,accountId:'account-B',shops:[{id:'shop-B',name:'MX B',site:'MX'}]}:{connected:true});
    }
    if(func.name==='readSupplierProduct')return answer({sourceId:'12345',title:'Funda de TPU para iPhone 15',category:'Fundas para móviles',features:'TPU flexible',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda para iPhone',collectionDetailsReady:true});
    if(func.name==='erpPage'){
      const payload=args[0];events.push(['erp',payload.action,payload.scope.accountId,target.tabId]);assert.equal(payload.scope.accountId,'account-B');
      if(payload.action==='lookup')return answer({found:payload.status==='notPublished'});
      if(payload.action==='verifySaved')return answer(payload.expected);
      if(payload.action==='publishDialog')return answer({});
      if(payload.action==='publishSubmit')return answer({submitted:true});
      if(payload.action==='publishResult')return answer({status:'published'});
      assert.fail('Unexpected fixture ERP action '+payload.action);
    }
    assert.fail('Unexpected fixture function '+func.name);
  }}};
  const store=createMemoryWorkbenchStore(initial);
  const engine=createWorkbenchEngine({store,createExecutor:options=>createWorkbenchExecutor({...options,chromeApi,catalog}),createModel:()=>({}),loadResources:async()=>({catalog,rules:{}}),id:()=>String(++seq)});
  return {engine,store,events,oldPending};
}

test('a newly authorized task can use account B after persisted executor runtime belonged to A',async()=>{
  const {engine,store,events,oldPending}=accountSwitchFixture();
  await engine.start({workflow:'collect',quantity:1,urls:['https://www.shein.com.mx/p-p-12345.html'],ids:[]});await engine.drain();
  const state=await store.read(),row=state.products.find(p=>p.accountId==='account-B');
  assert.equal(row?.status,'collected',row?.error||'new B task must not inherit stale A runtime');
  assert.ok(events.some(x=>x[0]==='erp'&&x[2]==='account-B'));
  assert.ok(events.filter(x=>x[0]==='erp').every(x=>x[3]!==1),'new account cannot reuse the old account execution document');
  assert.deepEqual(state.products.find(p=>p.id==='old-A-product').pending,{...oldPending,unknown:true});
  const previous=state.runs.find(r=>r.id==='old-A-run');
  for(const command of ['retry','resume','pause','stop'])await assert.rejects(engine.control({runId:'old-A-run',command}),error=>error.code==='WORKBENCH_SCOPE');
  await engine.drain();
  const after=await store.read();assert.deepEqual(after.runs.find(r=>r.id==='old-A-run'),previous,'old account A task stays unchanged when controlled from B');
  assert.equal(events.filter(x=>x[0]==='erp').length,1,'old A retry cannot execute against B');
});

test('explicit collection verification of imported account B source uses fresh B scope',async()=>{
  const {engine,store,events}=accountSwitchFixture();
  await engine.dispatch('import',{data:{format:'personal-tk-workbench',version:1,products:[{sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',title:'B source'}]}});
  const imported=(await store.read()).products.find(p=>p.accountId==='account-B');assert.ok(imported);
  await engine.dispatch('verifyCollection',{id:imported.id});
  assert.equal((await store.read()).products.find(p=>p.id===imported.id).status,'collected');
  assert.ok(events.filter(x=>x[0]==='erp').every(x=>x[2]==='account-B'&&x[3]!==1));
});

test('a newly confirmed publication uses current B scope without rebinding the old A execution document',async()=>{
  const {engine,store,events}=accountSwitchFixture();
  await store.change(state=>state.products.push({id:'publish-B',sid:'54321',url:'https://www.shein.com.mx/p-p-54321.html',accountId:'account-B',temporaryShop:'MX B',status:'saved_verified',version:1,sourceImages:[],draft:{title:'Funda iPhone 15',description:'B fixture'},verified:{title:'Funda iPhone 15',description:'B fixture',sku:['iPhone 15'],images:[]}}));
  const approval=await engine.previewPublish({ids:['publish-B'],shop:'MX B'});
  await engine.confirmPublish({token:approval.token,typed:'发布到 MX B'});await engine.drain();
  const row=(await store.read()).products.find(p=>p.id==='publish-B');
  assert.equal(row.status,'published',row.error||'publication must bind current B scope');
  assert.equal(events.filter(x=>x[0]==='erp'&&x[1]==='publishSubmit').length,1);
  assert.ok(events.filter(x=>x[0]==='erp').every(x=>x[2]==='account-B'&&x[3]!==1));
});
