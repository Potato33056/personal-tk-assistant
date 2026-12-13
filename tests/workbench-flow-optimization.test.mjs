import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {initialWorkbenchState,sourceUrl,WORKBENCH_DEFAULTS,verificationDifferences} from '../src/workbench-model.js';
import {createWorkbenchExecutor,WORKBENCH_TIKTOK} from '../src/workbench-executor.js';

const NOW=Date.parse('2026-11-27T12:00:00Z');
const resources={catalog:{entries:[{name:'大孔仿液态TPU',sha256:'reference-v1',image:'references/images/test.jpg'}]},rules:{forbidden_terms:[],title_max_characters:300},sheets:[]};
const proof={sourceId:'12345',title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda'};
const settings={...WORKBENCH_DEFAULTS,temporaryShop:'MX Test',modelsMode:'manual',latestModels:['iPhone 16 Pro'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-11-27'};
const source={text:'Funda TPU para iPhone 16 Pro',title:proof.title,description:'TPU flexible.',urls:[proof.image],sku:['iPhone 16 Pro']};
const analysis={template_name:'大孔仿液态TPU',confidence:.99,material_evidence:'TPU',case_type:'Funda TPU',image_issues:[],needs_review:false,supported_models:[{name:'iPhone 16 Pro',evidence:'iPhone 16 Pro'}]};
const draft={title:'Funda TPU para iPhone 16 Pro',description:'TPU flexible.',models:['iPhone 16 Pro']};
function fixture(initial=initialWorkbenchState()){
  const store=createMemoryWorkbenchStore(initial);let seq=0,account='A',connected=true,clock=NOW;
  const calls=[],exec={runtime:{accountId:'A',tabs:{shein:7},documents:{shein:{url:'https://www.shein.com.mx/p-p-12345.html',documentId:'before'}}},context:async options=>{calls.push(['context',options]);return {erp:{connected,accountId:connected?account:'',shops:[{id:'mx',name:'MX Test',site:'MX'}]},source:{connected:true}};},discover:async(_workflow,quantity,skip)=>['12345','12346','12347'].filter(sid=>!skip.has(sid)).slice(0,quantity).map(sid=>({sid,url:sourceUrl(sid)})),sourceDetails:async row=>({...proof,sourceId:row.sid}),collect:async row=>{calls.push(['collect']);return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending'};},verifyCollection:async()=>({found:true,collected:true,status:'collected',collectionCheck:'tiktok_pending'}),openVerification:async()=>({opened:true}),resumeVerification:async()=>({verified:true}),erp:async(action,args)=>{calls.push([action]);if(action==='source')return structuredClone(source);if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:source.urls,sku:source.sku};if(['save','verifySaved'].includes(action))return structuredClone(args.expected);return {};}};
  const model={signature:async()=> 'sig',verifySource:async()=>['image-v1'],analyze:async(s,c,before)=>{await before({signature:'sig'});calls.push(['analyze']);return {...structuredClone(analysis),_imageHashes:['image-v1']};},copy:async(a,s,sku,c,before)=>{await before({signature:'sig'});calls.push(['copy']);return structuredClone(draft);}};
  exec.editSource=async p=>({...proof,sourceId:p.sid,specifications:['iPhone 16 Pro']});
  model.polish=async(_input,before)=>model.copy(null,null,null,null,before);
  const engine=createWorkbenchEngine({store,createExecutor:()=>exec,createModel:()=>model,loadResources:async()=>resources,now:()=>clock,id:()=>String(++seq)});
  return {store,engine,exec,model,calls,setAccount:value=>{account=value;},setConnected:value=>{connected=value;},advance:ms=>{clock+=ms;}};
}
async function configured(){const f=fixture();await f.engine.ready();await f.engine.dispatch('settings',{settings});await f.store.change(s=>{s.capability={passed:true,signature:'sig'};});return f;}

test('paged state excludes heavy details for 10k rows, unchanged is query/account-bound and lazy detail is explicit',async()=>{
  const state=initialWorkbenchState(),marker='HEAVY_SOURCE_FIXTURE_'.repeat(500);
  state.products=Array.from({length:10000},(_,i)=>({id:'p'+i,sid:String(i+100),url:'https://www.shein.com.mx/p-p-'+(i+100)+'.html',accountId:'A',status:i%2?'saved_verified':'needs_review',verified:i%2?{title:'ok'}:null,issue:i%2?null:{kind:'failure',retryable:true,runId:'r'},source:{text:marker},draft:{title:'title',description:marker},title:'Product '+i,updatedAt:i,version:1}));
  const f=fixture(state),first=await f.engine.state({query:{page:2,pageSize:20},selectedIds:['p1','p2']});
  assert.equal(first.products.length,20);assert.equal(first.pageInfo.total,10000);assert.equal(first.counts.ready,5000);
  assert.ok(JSON.stringify(first).length<40000);assert.ok(!JSON.stringify(first).includes('HEAVY_SOURCE_FIXTURE_'));
  assert.deepEqual(first.selection.readyIds,['p1']);assert.deepEqual(first.selection.issueIds,['p2']);
  const unchanged=await f.engine.state({query:{page:2,pageSize:20},selectedIds:['p1','p2'],knownRevision:first.revision,knownQueryKey:first.queryKey});assert.equal(unchanged.unchanged,true);assert.equal(unchanged.products,undefined);
  const otherPage=await f.engine.state({query:{page:3,pageSize:20},selectedIds:['p1','p2'],knownRevision:first.revision,knownQueryKey:first.queryKey});assert.notEqual(otherPage.unchanged,true);assert.equal(otherPage.pageInfo.page,3);
  assert.equal((await f.engine.dispatch('detail',{id:'p1'})).source.text,marker);
  f.setAccount('B');const switched=await f.engine.state({query:{page:2,pageSize:20},knownRevision:first.revision,knownQueryKey:first.queryKey});assert.equal(switched.products.length,0);await assert.rejects(()=>f.engine.dispatch('detail',{id:'p1'}),/账号/);
});

test('verification persists across restart and manual continuation reconciles a sent collection without a second trigger',async()=>{
  const f=await configured();let collected=0;
  f.exec.collect=async(row,mark)=>{collected++;await mark({collectIntent:true});throw Object.assign(new Error('challenge fixture'),{verification:true,outcomeUnknown:true,waiting:{kind:'shein',tabId:7,url:'https://www.shein.com.mx/risk/challenge',expectedUrl:row.url,sourceId:row.sid,accountId:'A',site:'希音'}});};
  const {runId}=await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();
  let state=await f.store.read(),row=state.products[0];assert.equal(state.runs[0].status,'waiting_verification');assert.equal(row.pending.kind,'collect');assert.equal(state.runs[0].done.length,0);
  f.advance(1800000);f.setConnected(false);const disconnected=await f.engine.state({query:{}});assert.equal(disconnected.products.length,0);assert.equal(disconnected.currentRun,null);assert.equal(disconnected.verificationAttention.runId,runId);assert.equal(disconnected.verificationAttention.accountId,undefined);assert.equal(disconnected.verificationAttention.sourceId,undefined);
  f.setConnected(true);let restoredSeq=10000;
  const restored=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>resources,now:()=>NOW+1800000,id:()=>String(++restoredSeq)});
  await restored.ready();assert.equal((await f.store.read()).runs[0].status,'waiting_verification');
  await restored.dispatch('openVerification',{runId});
  await restored.dispatch('resumeVerification',{runId});await restored.drain();state=await f.store.read();
  assert.equal(collected,1);assert.equal(state.products[0].status,'collected');assert.equal(state.runs[0].status,'finished');assert.equal(state.runs[0].progress.processed,1);
});

test('selected issue retry preserves successes and original paid budget/audit',async()=>{
  const f=await configured();let failSecond=true;
  f.exec.collect=async row=>{f.calls.push(['collect',row.sid]);if(row.sid==='12346'&&failSecond)throw Object.assign(new Error('known unsent fixture'),{requestNotSent:true});return {sourceId:row.sid,collected:true,collectionCheck:'tiktok_pending'};};
  const {runId}=await f.engine.start({workflow:'collect',quantity:2,urls:['12345','12346'].map(sourceUrl),ids:[]});await f.engine.drain();
  let state=await f.store.read();const good=state.products.find(row=>row.sid==='12345'),bad=state.products.find(row=>row.sid==='12346');assert.equal(bad.issue.kind,'failure');assert.equal(bad.issue.runId,runId);assert.equal(bad.issue.retryable,true);
  await f.store.change(s=>{s.runs[0].calls.push({id:'prior-paid',productId:bad.id,status:'failed'});});failSecond=false;
  await f.engine.dispatch('retryIssues',{runId,ids:[bad.id]});await f.engine.drain();state=await f.store.read();
  assert.equal(f.calls.filter(call=>call[0]==='collect'&&call[1]==='12345').length,1);assert.equal(f.calls.filter(call=>call[0]==='collect'&&call[1]==='12346').length,2);
  assert.equal(state.runs[0].calls.length,1);assert.equal(state.runs[0].succeeded,2);assert.equal(state.runs[0].progress.processed,2);assert.equal(state.products.find(row=>row.id===good.id).status,'collected');
});

test('query-only save recovery records mismatch fields and never performs another save',async()=>{
  const f=await configured();const expected={title:'old',description:'body',images:[],sku:['iPhone 16 Pro']};
  await f.store.change(s=>{s.products.push({id:'saved',sid:'12345',url:'https://www.shein.com.mx/p-p-12345.html',accountId:'A',temporaryShop:'MX Test',status:'needs_review',pending:{id:'save-intent',kind:'save'},saveExpected:expected});});
  f.exec.erp=async(action,args)=>{f.calls.push([action]);return {...args.expected,title:'wrong'};};
  await assert.rejects(()=>f.engine.dispatch('checkSave',{id:'saved'}));assert.deepEqual((await f.store.read()).products[0].verificationDifferences,['title']);
  assert.deepEqual(f.calls.filter(call=>call[0]==='save'),[]);assert.equal((await f.store.read()).products[0].pending.id,'save-intent');
  f.exec.erp=async(action,args)=>structuredClone(args.expected);await f.engine.dispatch('checkSave',{id:'saved'});assert.equal((await f.store.read()).products[0].status,'saved_verified');
  assert.deepEqual(verificationDifferences({title:'x',images:[],sku:[]},{title:'y',description:'z',images:['a'],sku:['b']}),['title','description','images','sku']);
});

test('compatible copy is reused after a known-unsent save failure',async()=>{
  const f=await configured(),normal=f.exec.erp;let failSave=true;
  f.exec.erp=async(action,args)=>{if(action==='save'&&failSave)throw Object.assign(new Error('save not sent'),{requestNotSent:true});return normal(action,args);};
  const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();let state=await f.store.read();
  const row=state.products[0];assert.equal(row.issue.retryable,true);assert.equal(state.runs[0].calls.length,1);
  failSave=false;await f.engine.dispatch('retryIssues',{runId,ids:[row.id]});await f.engine.drain();state=await f.store.read();
  assert.equal(state.products[0].status,'saved_verified');assert.equal(state.runs[0].calls.length,1);assert.equal(state.products[0].reuse.copy.status,'reused');assert.equal(state.products[0].reuse.nextCalls,0);
});

test('a new account never inherits an overlapping poll from another window',async()=>{
  const state=initialWorkbenchState();
  state.products=[{id:'local-A',sid:'12345',accountId:'A',status:'collected',updatedAt:1}];
  const f=fixture(state);
  const before=await f.engine.state({query:{}},1);
  assert.equal(before.products.length,1);
  const context=f.exec.context;
  let started,release;
  const pending=new Promise(resolve=>{started=resolve;});
  const held=new Promise(resolve=>{release=resolve;});
  let first=true;
  f.exec.context=async options=>{
    const result=await context(options);
    if(first){first=false;started();await held;}
    return result;
  };
  const previous=f.engine.state({query:{}},1);
  await pending;
  f.setAccount('B');
  const next=f.engine.state({query:{},selectedIds:['local-A']},2);
  await new Promise(resolve=>setImmediate(resolve));
  release();
  const [oldPage,newPage]=await Promise.all([previous,next]);
  assert.equal(oldPage.connection.erp.accountId,'A');
  assert.equal(newPage.connection.erp.accountId,'B');
  assert.deepEqual(newPage.products,[]);
  assert.deepEqual(newPage.selection.ids,[]);
});

test('idle polling observes real identity but reuses shops only within that freshly observed account',async()=>{
  const f=fixture();await f.engine.state({query:{}});await f.engine.state({query:{}});assert.equal(f.calls.filter(call=>call[0]==='context'&&call[1]?.includeShops===true).length,0); // first fallback context() has undefined
  assert.equal(f.calls.filter(call=>call[0]==='context').length,3);
  f.setAccount('B');await f.engine.state({query:{}});assert.equal(f.calls.filter(call=>call[0]==='context').length,5);
  await f.engine.state({query:{},refreshConnection:true});assert.equal(f.calls.at(-1)[1].includeShops,true);
});
test('shared provider permission failure stops remaining items and keeps precise recovery cause',async()=>{
  const f=await configured();f.model.polish=async()=>{throw Object.assign(new Error('permission fixture'),{code:'WORKBENCH_PERMISSION',requestNotSent:true,origins:['https://ai.example.test/*']});};
  await f.engine.start({workflow:'collect_edit',quantity:3,urls:[],ids:[]});await f.engine.drain();const state=await f.store.read();
  assert.equal(state.runs[0].status,'blocked');assert.equal(state.runs[0].done.length,1);assert.equal(state.products[0].issue.kind,'permission');assert.equal(state.products.length,1);
});
test('lazy detail reads stored text-copy provenance without accessing the AI provider',async()=>{
  const f=await configured();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const row=(await f.store.read()).products[0],before=f.calls.filter(call=>['analyze','copy'].includes(call[0])).length;
  f.model.signature=async()=>{throw Error('detail must not call the provider');};const detail=await f.engine.dispatch('detail',{id:row.id});assert.equal(detail.reuse.copy.status,'compatible');assert.equal(detail.reuse.nextCalls,null);assert.equal(f.calls.filter(call=>['analyze','copy'].includes(call[0])).length,before);
});
