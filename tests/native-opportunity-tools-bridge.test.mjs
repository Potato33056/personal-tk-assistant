import test from 'node:test';
import assert from 'node:assert/strict';
import {installNativeOpportunityToolsBridge,nativeOpportunityPendingKey} from '../src/native-opportunity-tools-bridge.js';
import {NATIVE_OPPORTUNITY_DEFAULTS} from '../src/native-opportunity-tools.js';
const context={sellerId:'9007199254740993123',region:'TH',origin:'https://api16-normal-sg.tiktokshopglobalselling.com'},url='https://seller.tiktokglobalshop.com/product/opportunity';
const target={title:'real opportunity title',image:'https://fixture.example/actual.jpg',index:0},key=nativeOpportunityPendingKey(context);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t,patch={}){
  const local={},session={},listeners=new Set(),state={valid:true,lock:0,paid:0,opened:[],collected:[],acks:[],snapshot:{targets:[target],titles:[target.title],modal:false,submit:false,errors:[],modalTitles:['Actual selected product'],rows:['Actual selected product'],hot:false}};
  const storage=(data,area)=>({get:async key=>key in data?{[key]:structuredClone(data[key])}:{},set:async values=>{await state.beforeSet?.(area,values);Object.assign(data,structuredClone(values));await state.afterSet?.(area,values);},remove:async key=>{await state.beforeRemove?.(area,key);delete data[key];}});
  const chromeApi={runtime:{id:'native-opportunity-fixture',onMessage:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}},storage:{local:storage(local,'local'),session:storage(session,'session')},
    scripting:{executeScript:async({func,args,target:actualTarget,world})=>{assert.equal(func.name,'nativeOpportunityDom');assert.equal(world,'MAIN');assert.equal(args[1].expectedUrl,url);assert.deepEqual(actualTarget,{tabId:1,documentIds:['document-1']});return [{result:structuredClone(state.snapshot)}];}}};
  const sender={id:chromeApi.runtime.id,url,frameId:0,documentId:'document-1',tab:{id:1,url}},bound={context,target:{tabId:1,documentIds:['document-1']},scope:{tabId:1,documentId:'document-1',epoch:4,pageUrl:url},
    assertCurrent:async()=>{if(!state.valid)throw Object.assign(new Error('document changed'),{scopeChanged:true});}};bound.verifyCurrent=bound.assertCurrent;
  let sequence=0;
  const options={chromeApi,createId:()=> 'operation-'+(++sequence),bindMerchantTool:async(from,epoch,tool,expected)=>{assert.equal(from,sender);assert.equal(epoch,4);assert.equal(tool,'opportunities');if(expected)assert.deepEqual(expected,context);return bound;},
    withMerchantWrite:async(_context,operation)=>{state.lock++;try{return await operation();}finally{state.lock--;}},openWorkspace:async(_sender,_bound,input)=>{state.opened.push(input);return {opened:true};},
    detectBannedWords:async input=>{state.paid++;state.lastBrand=input;return ['Brand'];},collectSimilar:async input=>{state.collected.push(input);return {status:'synced',syncedCount:3,pending:null};},acknowledgeCollection:async pending=>state.acks.push(pending),...patch};
  let bridge=installNativeOpportunityToolsBridge(options);t.after(()=>bridge.dispose());
  const rpc=options=>new Promise(resolve=>{assert.equal([...listeners].some(listener=>listener({type:'NATIVE_OPPORTUNITY_REQUEST',contextEpoch:4,options},sender,resolve)===true),true);});
  const begin=async()=>{const reply=await rpc({action:'begin'});assert.equal(reply.ok,true,reply.error);return reply.data.token;};
  const finish=token=>rpc({action:'finish',token});
  return {local,session,state,bridge,rpc,begin,finish,restart(){bridge.dispose();bridge=installNativeOpportunityToolsBridge(options);}};
}

test('real bridge defaults and original config save remain separate from main-panel collection navigation',async t=>{
  const f=fixture(t),initial=await f.rpc({action:'state'});assert.deepEqual(initial.data.config,NATIVE_OPPORTUNITY_DEFAULTS);assert.deepEqual(initial.data.context,context);
  await f.rpc({action:'save',config:{count:2.5,qps:true,startNum:undefined,ai:'false',invented:true}});
  assert.equal(f.local['tk-cfg'].count,2.5);assert.equal(f.local['tk-cfg'].qps,true);assert.equal(f.local['tk-cfg'].ai,true);assert.equal(f.local['tk-cfg'].startNum,undefined);assert.equal('invented'in f.local['tk-cfg'],false);
  assert.equal((await f.rpc({action:'openCollect'})).data.opened,true);assert.deepEqual(f.state.opened,[{view:'opportunities',highlightCollect:true}]);assert.equal(f.state.collected.length,0);assert.equal(f.state.paid,0);
});

test('typed source run holds a merchant write lock; actual Submit claim precedes authorization and terminal DOM decides success',async t=>{
  const f=fixture(t),token=await f.begin();assert.equal(f.state.lock,1);assert.equal((await f.rpc({action:'begin'})).ok,false);
  assert.equal((await f.rpc({action:'mark',token,target})).ok,false,'no native final drawer, no Update authorization');assert.equal(key in f.local,false);
  f.state.snapshot.modal=true;f.state.snapshot.submit=true;
  const marker=(await f.rpc({action:'mark',token,target})).data;assert.equal(marker.kind,'submit');assert.deepEqual(marker.modalTitles,['Actual selected product']);assert.equal(f.local[key].operationId,marker.operationId);
  f.state.snapshot.modal=false;const result=await f.rpc({action:'result',token,status:'success',submitted:true});assert.equal(result.data.status,'success');assert.equal(key in f.local,false);
  await f.finish(token);await tick();assert.equal(f.state.lock,0);
});

test('same-page forged target/query or old run cannot authorize native writes or paid detection',async t=>{
  const f=fixture(t),token=await f.begin();f.state.snapshot.modal=true;f.state.snapshot.submit=true;
  assert.equal((await f.rpc({action:'mark',token,target:{...target,title:'not on the source page'}})).ok,false);assert.equal(key in f.local,false);
  await f.rpc({action:'save',config:{keyword:true}});
  assert.equal((await f.rpc({action:'brand',token,target,titles:['invented title']})).ok,false);assert.equal(f.state.paid,0);
  assert.equal((await f.rpc({action:'verify',token:'stale-run'})).ok,false);await f.finish(token);
});

test('source brand detection validates exact actual titles, caches real lists and skips paid work for matching cached titles',async t=>{
  const f=fixture(t);await f.rpc({action:'save',config:{keyword:true}});const token=await f.begin();
  const request={action:'brand',token,target,titles:[target.title]};assert.deepEqual((await f.rpc(request)).data.bans,['Brand']);assert.equal(f.state.paid,1);assert.deepEqual(f.state.lastBrand,{titles:[target.title],query:target.title,type:'2'});assert.equal(key in f.local,false);
  assert.deepEqual((await f.rpc(request)).data.bans,['Brand']);assert.equal(f.state.paid,1);await f.finish(token);
});

test('known own-AI preflight failure uses only existing real ban cache while unknown paid output stays pending across reopening',async t=>{
  let unknown=false;const f=fixture(t,{detectBannedWords:async()=>{throw Object.assign(new Error(unknown?'lost paid response':'missing own key'),unknown?{outcomeUnknown:true}:{requestNotSent:true});}});
  await f.rpc({action:'save',config:{keyword:true}});let token=await f.begin();let reply=await f.rpc({action:'brand',token,target,titles:[target.title]});assert.equal(reply.ok,true);assert.deepEqual(reply.data.bans,[]);assert.match(reply.data.warning,/missing/);assert.equal(key in f.local,false);await f.finish(token);
  unknown=true;token=await f.begin();reply=await f.rpc({action:'brand',token,target,titles:[target.title]});assert.equal(reply.outcomeUnknown,true);assert.equal(f.local[key].kind,'brand');await f.finish(token);await tick();f.restart();
  const state=(await f.rpc({action:'state'})).data;assert.equal(state.pending.kind,'brand');assert.equal((await f.rpc({action:'begin'})).data.pending.operationId,state.pending.operationId);
  assert.equal((await f.rpc({action:'ack',pendingToken:{operationId:'stale'}})).ok,false);assert.ok(f.local[key]);
  assert.equal((await f.rpc({action:'ack',pendingToken:Object.fromEntries(Object.entries(state.pending).reverse())})).ok,true);assert.equal(key in f.local,false);
});

test('native response absence stays pending; source error DOM allows known failure, and success cannot be fabricated with an open drawer',async t=>{
  const f=fixture(t),token=await f.begin();f.state.snapshot.modal=true;f.state.snapshot.submit=true;await f.rpc({action:'mark',token,target});
  const unknown=await f.rpc({action:'result',token,status:'success',submitted:true});assert.equal(unknown.data.status,'pending');assert.ok(f.local[key]);await f.finish(token);await tick();await f.rpc({action:'ack',pendingToken:f.local[key]});
  const second=await f.begin();await f.rpc({action:'mark',token:second,target});f.state.snapshot.errors=['Real merchant validation error'];const failed=await f.rpc({action:'result',token:second,status:'failure',submitted:true});assert.equal(failed.data.status,'failure');assert.match(failed.data.message,/Real merchant/);assert.equal(key in f.local,false);await f.finish(second);
});

test('failed durable claim and scope change during claim never authorize the native Submit',async t=>{
  const f=fixture(t),token=await f.begin();f.state.snapshot.modal=true;f.state.snapshot.submit=true;
  f.state.beforeSet=(area,values)=>{if(area==='local'&&key in values)throw new Error('disk full');};assert.equal((await f.rpc({action:'mark',token,target})).ok,false);assert.equal(key in f.local,false);
  f.state.beforeSet=null;f.state.afterSet=(area,values)=>{if(area==='local'&&key in values)f.state.valid=false;};const changed=await f.rpc({action:'mark',token,target});assert.equal(changed.scopeChanged,true);assert.equal(changed.requestNotSent,true);assert.equal(key in f.local,false);
});

test('Stop invalidates further Submit authorization; finish releases the whole-run lock rather than trying to acquire it again',async t=>{
  const f=fixture(t),token=await f.begin();f.state.snapshot.modal=true;f.state.snapshot.submit=true;
  await f.rpc({action:'stop',token});assert.equal((await f.rpc({action:'verify',token})).ok,false);assert.equal((await f.rpc({action:'mark',token,target})).ok,false);assert.equal(key in f.local,false);
  assert.equal((await f.finish(token)).ok,true);await tick();assert.equal(f.state.lock,0);
});

test('原生商机旧消息和非布尔确认不能上传，确认仅限当前一条',async t=>{
  const f=fixture(t);
  for(const uploadConfirmed of [undefined,false,'true',1]){
    const reply=await f.rpc({action:'collect',target,uploadConfirmed});
    assert.equal(reply.ok,false);assert.equal(reply.requestNotSent,true);
  }
  assert.deepEqual(f.state.collected,[]);
  assert.equal((await f.rpc({action:'collect',target,uploadConfirmed:true})).ok,true);
  assert.equal((await f.rpc({action:'collect',target})).ok,false);
  assert.deepEqual(f.state.collected,[{image:target.image,target,uploadConfirmed:true}]);
});

test('row collection uses the actual page image and durable ERP pending wrapper requires ERP acknowledgement',async t=>{
  const actualPending={operationId:'erp-upload',status:'unknown'};const f=fixture(t,{collectSimilar:async()=>({status:'unknown',pending:actualPending,message:'ERP response lost'})});
  assert.equal((await f.rpc({action:'collect',uploadConfirmed:true,target:{...target,image:'https://forged.example/x.png'}})).ok,false);
  const result=await f.rpc({action:'collect',target,uploadConfirmed:true});assert.equal(result.data.pending.kind,'collect');assert.deepEqual(result.data.pending.actualPending,actualPending);f.restart();
  const state=(await f.rpc({action:'state'})).data;assert.equal(state.pending.kind,'collect');await f.rpc({action:'ack',pendingToken:state.pending});assert.deepEqual(f.state.acks,[actualPending]);assert.equal(key in f.local,false);
});

test('row collector Stop is visible in the callback bound guard and no later ERP upload is authorized',async t=>{
  let started=false,release,uploads=0;const hold=new Promise(resolve=>release=resolve);const f=fixture(t,{collectSimilar:async(_input,bound)=>{started=true;await hold;await bound.verifyCurrent();uploads++;return {status:'synced',pending:null};}});
  const work=f.rpc({action:'collect',target,uploadConfirmed:true});while(!started)await tick();assert.equal((await f.rpc({action:'begin'})).ok,false);assert.equal((await f.rpc({action:'ack',pendingToken:{operationId:'old'}})).ok,false);
  await f.rpc({action:'stopCollect'});release();const result=await work;assert.equal(result.ok,false);assert.equal(result.requestNotSent,true);assert.equal(uploads,0);assert.equal(key in f.local,false);
  const token=await f.begin();await f.finish(token);
});

test('Stop during the durable brand claim prevents a paid call; changed native form during Submit claim is known unsent',async t=>{
  const f=fixture(t);await f.rpc({action:'save',config:{keyword:true}});const token=await f.begin();
  f.state.afterSet=async(area,values)=>{if(area==='local'&&values[key]?.kind==='brand')await f.rpc({action:'stop',token});};
  const reply=await f.rpc({action:'brand',token,target,titles:[target.title]});assert.equal(reply.ok,true);assert.match(reply.data.warning,/结束/);assert.equal(f.state.paid,0);assert.equal(key in f.local,false);await f.finish(token);
  f.state.afterSet=null;const second=await f.begin();f.state.snapshot.modal=true;f.state.snapshot.submit=true;f.state.afterSet=(area,values)=>{if(area==='local'&&values[key]?.kind==='submit')f.state.snapshot.modalTitles=['different actual merchant title'];};
  const mark=await f.rpc({action:'mark',token:second,target});assert.equal(mark.ok,false);assert.equal(mark.requestNotSent,true);assert.equal(key in f.local,false);await f.finish(second);
});
