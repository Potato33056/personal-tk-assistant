import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {titlePromptFingerprint,sortTitleWorkspaceProducts,restoreTitleWorkspaceRow,normalizeTitleWorkspaceResult,
  titleGenerationTargets,titleApplicationTargets,createTitleWorkspaceRunner} from '../src/title-workspace.js';

const title='A real optimized product title with original attributes preserved';
const products=Array.from({length:5},(_,index)=>({id:String(9007199254740993123n+BigInt(index)),title:'Actual original '+index,order_30d:5-index,pv_30d:index}));
const plain=value=>JSON.parse(JSON.stringify(value));
function sourceExports(file){
  const output={},helpers={defineInteropFlag(){},export:(object,key,get)=>Object.defineProperty(object,key,{get})};
  const factory=vm.runInNewContext(readSourceReference(file),{a3_0x147ff1(){},Date},{timeout:1000});
  factory(name=>name.endsWith('esmodule-helpers.js')?helpers:{},{},output);return output;
}
const completed=product=>({...restoreTitleWorkspaceRow(product),optimizedTitle:title+' '+product.id,titleZh:'真实中文释义',status:'ready'});
const readyRows=()=>Object.fromEntries(products.map(product=>[product.id,completed(product)]));
const wait=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}

test('sorting, prompt fingerprint and restored cached rows match recovered original pure helpers',sourceOnly,()=>{
  const task=sourceExports('project/common/titleOptimizePreviewTask__chance__btnci.js'),cache=sourceExports('project/common/titleOptimizeResultCache__chance__1VWzG.js');
  const rows=[...products,{id:'missing',title:'Missing'},{id:'string',title:'String',order_30d:'99',pv_30d:999}];
  assert.deepEqual(sortTitleWorkspaceProducts(rows).map(product=>product.id),plain(task.sortTitleOptimizeProducts(rows)).map(product=>product.id));
  for(const config of [{enableCustomPrompt:false,customPrompt:'ignored',removeBrand:true},{enableCustomPrompt:true,customPrompt:' 专业的本人指令 ',removeBrand:false}])
    assert.equal(titlePromptFingerprint(config),task.createTitlePromptFingerprint(config));
  for(const cached of [undefined,{optimizedTitle:title,titleZh:' 中文 ',generateStatus:'failed',applyStatus:'success'},
    {generateStatus:'previewing',previewRequestId:'actual-paid-task',originalTitle:'Earlier original'},
    {generateStatus:'ready'},{generateStatus:'previewing'},{generateStatus:'failed',error:'实际失败'}]){
    const actual=plain(restoreTitleWorkspaceRow(products[0],cached)),original=plain(cache.restoreTitleOptimizeRow({productId:products[0].id,currentTitle:products[0].title,cached}));
    assert.deepEqual(actual,original);
  }
});

test('255-character truncation keeps the original word-boundary/comma rule and workspace t/zh schema',sourceOnly,()=>{
  const source=readSourceReference('project/common/methods__chance__6AR8E.js');
  const start=source.indexOf('function _0x2dfc6a('),end=source.indexOf('function _0x4b8ab3(',start);
  const original=vm.runInNewContext('('+source.slice(start,end).trim()+')',{_0x3aa030(){}},{timeout:1000});
  for(const t of [title,'very long original attributes '.repeat(20),'a'.repeat(260),'a'.repeat(253)+',,,long'])
    assert.equal(normalizeTitleWorkspaceResult({t,zh:'  中文说明  '}).t,original(t.trim()));
  assert.deepEqual(normalizeTitleWorkspaceResult({t:title,zh:' 中文 '}),{t:title,zh:'中文'});
  for(const value of [null,[],{t:''},{t:'short'}])assert.throws(()=>normalizeTitleWorkspaceResult(value));
});

test('generation targets prioritize missing previews, selection is cross-page, apply targets skip already applied until all ready',()=>{
  const rows=readyRows();rows[products[1].id].status='failed';rows[products[1].id].optimizedTitle='';
  const state={ids:products.map(product=>product.id),rows,selected:new Set([products[0].id,products[1].id])};
  assert.deepEqual(titleGenerationTargets(state),[products[1].id]);
  rows[products[0].id].applyStatus='success';assert.deepEqual(titleApplicationTargets(state),[products[0].id]);
  rows[products[1].id]=completed(products[1]);assert.deepEqual(titleApplicationTargets(state),[products[1].id]);
  rows[products[1].id].applyStatus='success';assert.deepEqual(titleApplicationTargets(state),[products[0].id,products[1].id]);
  state.result={phase:'apply',status:'completed'};assert.deepEqual(titleApplicationTargets(state),[]);
  state.result=null;rows[products[1].id].applyStatus='pending';assert.deepEqual(titleApplicationTargets(state),[]);
});

test('generation persists claims before calls, uses original concurrency two, and Stop lets current requests finish',async()=>{
  const waiting=[],started=[],saves=[];let running=0,max=0;
  const runner=createTitleWorkspaceRunner({products,saveRows:async rows=>saves.push(plain(rows)),generate:async request=>{
    assert.equal(saves.at(-1)[request.product.id].previewRequestId,request.requestId);started.push(request.product.id);
    running++;max=Math.max(max,running);const item=deferred();waiting.push(item);await item.promise;running--;return {t:title,zh:'中文'};
  }});
  await runner.ready;const task=runner.generate();await wait();assert.equal(started.length,2);runner.stop();
  waiting.forEach(item=>item.resolve());await task;
  assert.equal(max,2);assert.equal(started.length,2);assert.equal(runner.state.result.status,'stopped');assert.equal(runner.state.progress.success,2);
  assert.ok(started.every(id=>runner.state.rows[id].status==='ready'));assert.ok(products.slice(2).every(product=>runner.state.rows[product.id].status==='idle'));
});

test('unknown own-provider result persists its original request and never automatically pays for a second call',async()=>{
  let cached={},calls=0;
  const opts={products:products.slice(0,1),saveRows:async rows=>{cached=plain(rows);},generate:async()=>{calls++;throw Object.assign(new Error('response lost'),{code:'NETWORK_ERROR',status:0});}};
  const runner=createTitleWorkspaceRunner(opts);await runner.ready;await runner.generate();
  const row=runner.state.rows[products[0].id];assert.equal(row.status,'stale');assert.ok(row.previewRequestId);assert.equal(runner.state.progress.pending,1);
  await runner.generate();assert.equal(calls,1);assert.equal(runner.preferences({enableCustomPrompt:true}),false);
  const restored=createTitleWorkspaceRunner({...opts,loadRows:async()=>cached,autoGenerate:true});await restored.ready;
  assert.equal(calls,1);assert.equal(restored.state.rows[products[0].id].previewRequestId,row.previewRequestId);
  assert.deepEqual(restored.clearable(),[]);
});

test('storage/preflight failure prevents provider and merchant writes; known failed output can be explicitly regenerated',async()=>{
  let calls=0,current=true;
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),saveRows:async()=>{throw new Error('storage failed');},generate:async()=>{calls++;return {t:title};}});
  await runner.ready;await runner.generate();assert.equal(calls,0);
  const changed=createTitleWorkspaceRunner({products:products.slice(0,1),isCurrent:()=>current,saveRows:async()=>{current=false;},generate:async()=>{calls++;return {t:title};}});
  await changed.ready;await changed.generate();assert.equal(calls,0);
  const known=createTitleWorkspaceRunner({products:products.slice(0,1),generate:async()=>{calls++;return calls===1?{t:'short'}:{t:title,zh:'中文'};}});
  await known.ready;await known.generate();assert.equal(known.state.rows[products[0].id].status,'failed');
  await known.generate();assert.equal(known.state.rows[products[0].id].status,'ready');assert.equal(calls,2);
});

test('two-stage apply uses saved previews without regeneration, persists before write, and unknown stops remaining targets',async()=>{
  const writes=[],saves=[];let aiCalls=0;
  const runner=createTitleWorkspaceRunner({products,loadRows:async()=>readyRows(),saveRows:async rows=>saves.push(plain(rows)),generate:async()=>{aiCalls++;},
    apply:async request=>{writes.push(request);assert.equal(saves.at(-1)[request.productId].applyStatus,'applying');
      return writes.length===1?{status:'updated',succeeded:[request.productId],unknown:[],failed:[]}:{status:'unknown',unknown:[request.productId],reason:'真实待核验'};}});
  await runner.ready;await runner.apply();assert.equal(aiCalls,0);assert.equal(writes.length,2);
  assert.equal(writes[0].title,readyRows()[products[0].id].optimizedTitle);assert.equal(writes[0].previousTitle,products[0].title);
  assert.equal(runner.state.rows[products[0].id].originalTitle,writes[0].title);
  assert.equal(runner.state.rows[products[1].id].applyStatus,'pending');assert.ok(runner.state.rows[products[1].id].applyRequestId);
  assert.equal(runner.state.result.success,1);assert.equal(runner.state.result.pending,1);assert.deepEqual(runner.state.result.remainingIds,products.slice(2).map(product=>product.id));
});

test('Stop during apply is sequential, and explicit rejection can continue without resubmitting completed products',async()=>{
  const gate=deferred(),started=deferred();let count=0;
  const runner=createTitleWorkspaceRunner({products,loadRows:async()=>readyRows(),apply:async request=>{count++;started.resolve();await gate.promise;return {status:'updated',succeeded:[request.productId]};}});
  await runner.ready;const applying=runner.apply();await started.promise;runner.stop();gate.resolve();await applying;
  assert.equal(count,1);assert.equal(runner.state.result.remainingIds.length,4);
  await runner.apply();assert.equal(count,5);assert.equal(runner.state.progress.success,4);
});

test('cached successes outside the current selection survive saves and removal only changes the workspace list',async()=>{
  let saved;
  const existing={outside:{productId:'outside',optimizedTitle:'Previously generated elsewhere',status:'ready'}};
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>existing,saveRows:async rows=>{saved=plain(rows);},generate:async()=>({t:title,zh:'中文'})});
  await runner.ready;await runner.generate();assert.deepEqual(saved.outside,existing.outside);
  runner.select([products[0].id]);runner.remove();assert.equal(runner.state.ids.length,0);assert.equal(saved[products[0].id].optimizedTitle,title);
  const next=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>saved});await next.ready;
  assert.equal(next.state.rows[products[0].id].optimizedTitle,title);
});

test('cache read failure does not auto-generate and interrupted merchant apply restores as pending',async()=>{
  let calls=0;
  const fail=createTitleWorkspaceRunner({products,autoGenerate:true,loadRows:async()=>{throw new Error('read failed');},generate:async()=>{calls++;}});
  await fail.ready;assert.equal(calls,0);assert.equal(fail.state.loaded,false);assert.match(fail.state.error,/无法读取原任务/);
  const restored=restoreTitleWorkspaceRow(products[0],{...completed(products[0]),applyStatus:'applying',applyRequestId:'saved-write'});
  assert.equal(restored.applyStatus,'pending');assert.equal(restored.applyRequestId,'saved-write');
});

test('manual own-service acknowledgement releases only the original claim, preserves unknown audit and never generates automatically',async()=>{
  const id=products[0].id,requestId='title-preview-paid-unknown';let saved={},calls=0;const acknowledgements=[];
  const original={...restoreTitleWorkspaceRow(products[0]),status:'stale',previewRequestId:requestId,error:'actual timeout'};
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>({[id]:original}),autoGenerate:true,
    now:()=>1700000000123,saveRows:async rows=>{saved=plain(rows);},generate:async()=>{calls++;return {t:title,zh:'中文'};},
    acknowledgeUncertain:async request=>acknowledgements.push(request)});
  await runner.ready;assert.equal(calls,0);
  assert.equal(await runner.ack('preview',id,'old-request'),false);assert.equal(acknowledgements.length,0);
  assert.equal(await runner.ack('preview',id,requestId),true);assert.equal(calls,0);
  assert.deepEqual(acknowledgements,[{productId:id,kind:'preview',requestId}]);
  assert.equal(saved[id].previewRequestId,undefined);assert.equal(saved[id].status,'failed');assert.equal(saved[id].optimizedTitle,'');
  assert.deepEqual(saved[id].uncertainAcknowledgements,[{kind:'preview',requestId,acknowledgedAt:1700000000123,outcome:'unknown'}]);
  const reopened=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>saved,autoGenerate:true,generate:async()=>{calls++;}});
  await reopened.ready;assert.equal(calls,0,'acknowledgement must not become an automatic new payment when reopening');
  await runner.clear([id]);assert.equal(saved[id].uncertainAcknowledgements.length,1,'normal clear must retain the manual-review audit');
  const reloaded=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>saved});await reloaded.ready;
  assert.deepEqual(reloaded.state.rows[id].uncertainAcknowledgements,saved[id].uncertainAcknowledgements);assert.equal(calls,0);
  await runner.generate();assert.equal(calls,1,'a later explicit click is a new request, never part of ACK');
});

test('an uncertain regenerated preview with an older valid result prevents automatic calls for other rows when reopening',async()=>{
  let calls=0;
  const id=products[0].id;
  const runner=createTitleWorkspaceRunner({products:products.slice(0,2),autoGenerate:true,
    loadRows:async()=>({[id]:{...completed(products[0]),previewRequestId:'uncertain-regeneration'}}),generate:async()=>{calls++;return {t:title};}});
  await runner.ready;assert.equal(calls,0);assert.equal(runner.state.rows[products[1].id].status,'idle');
});

test('unknown native apply retains its actual worker marker through reload and acknowledgement does not invent successful edits',async()=>{
  const id=products[0].id,worker={operationId:'actual-native-operation',productId:id,kind:'update'};let saved={},calls=0,ai=0,ack;
  const options={products:products.slice(0,1),loadRows:async()=>Object.keys(saved).length?saved:{[id]:completed(products[0])},
    saveRows:async rows=>{saved=plain(rows);},generate:async()=>{ai++;},
    apply:async request=>{calls++;return {status:'unknown',unknown:[id],pending:{...worker,callerRequestId:request.requestId}};},
    acknowledgeUncertain:async request=>{ack=plain(request);}};
  const first=createTitleWorkspaceRunner(options);await first.ready;await first.apply();
  const requestId=first.state.rows[id].applyRequestId;assert.equal(saved[id].applyPending.callerRequestId,requestId);
  const restored=createTitleWorkspaceRunner({...options,autoGenerate:true});await restored.ready;
  assert.deepEqual(restored.state.rows[id].applyPending,saved[id].applyPending);assert.equal(calls,1);assert.equal(ai,0);
  assert.equal(await restored.ack('apply',id,requestId),true);
  assert.deepEqual(ack,{productId:id,kind:'apply',requestId,workerPendingToken:{...worker,callerRequestId:requestId}});
  assert.equal(calls,1);assert.equal(ai,0);assert.equal(saved[id].applyStatus,'failed');assert.equal(saved[id].originalTitle,products[0].title);
  assert.equal(saved[id].optimizedTitle,completed(products[0]).optimizedTitle);assert.equal(saved[id].applyRequestId,undefined);assert.equal(saved[id].applyPending,undefined);
  assert.equal(saved[id].uncertainAcknowledgements[0].outcome,'unknown');assert.equal(titleApplicationTargets(restored.state).length,1);
});

test('rejected review, cache persistence failure and scope retirement keep the pending row without retries',async()=>{
  const id=products[0].id,requestId='actual-uncertain-claim',pending={...completed(products[0]),applyStatus:'pending',applyRequestId:requestId,
    applyPending:{operationId:'real-marker',productId:id,callerRequestId:requestId}};let durable={[id]:plain(pending)},calls=0,failSave=true,allow=false,current=true;
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>durable,isCurrent:()=>current,
    saveRows:async rows=>{if(failSave)throw new Error('cache unavailable');durable=plain(rows);},
    acknowledgeUncertain:async()=>{calls++;if(!allow)throw new Error('stale worker token');}});
  await runner.ready;assert.equal(await runner.ack('apply',id,requestId),false);assert.equal(runner.state.rows[id].applyRequestId,requestId);
  allow=true;assert.equal(await runner.ack('apply',id,requestId),false);assert.match(runner.state.error,/cache unavailable/);
  assert.equal(runner.state.rows[id].applyStatus,'pending');assert.equal(durable[id].applyRequestId,requestId);
  failSave=false;assert.equal(await runner.ack('apply',id,requestId),true);assert.equal(calls,3);
  assert.equal(durable[id].uncertainAcknowledgements.length,1,'failed saves must not append fake completed reviews');
  const retiring=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>({[id]:pending}),isCurrent:()=>current,
    acknowledgeUncertain:async()=>{current=false;},saveRows:async()=>{throw new Error('must not persist after retirement');}});
  await retiring.ready;assert.equal(await retiring.ack('apply',id,requestId),false);assert.equal(retiring.state.rows[id].applyRequestId,requestId);
});

test('acknowledgement does not overwrite a newer in-memory request established while its callback waits',async()=>{
  const id=products[0].id,requestId='original-paid-request',gate=deferred();let saves=0;
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>({[id]:{status:'stale',previewRequestId:requestId}}),
    acknowledgeUncertain:async()=>gate.promise,saveRows:async()=>{saves++;}});
  await runner.ready;const operation=runner.ack('preview',id,requestId);await wait();
  runner.state.rows[id].previewRequestId='newer-paid-request';gate.resolve();
  assert.equal(await operation,false);assert.equal(saves,0);assert.equal(runner.state.rows[id].previewRequestId,'newer-paid-request');
});

test('manual preview review can restore a verified actual completed AI response without another paid generation or applying it',async()=>{
  const id=products[0].id,requestId='real-task-completed-before-cache-save';let calls=0,writes=0,saved;
  const runner=createTitleWorkspaceRunner({products:products.slice(0,1),loadRows:async()=>({[id]:{status:'stale',previewRequestId:requestId}}),
    generate:async()=>{calls++;},apply:async()=>{writes++;},saveRows:async rows=>{saved=plain(rows);},
    acknowledgeUncertain:async()=>({preview:{t:title,zh:'来自真实已完成任务的中文'}})});
  await runner.ready;assert.equal(await runner.ack('preview',id,requestId),true);
  assert.equal(saved[id].status,'ready');assert.equal(saved[id].optimizedTitle,title);assert.equal(saved[id].titleZh,'来自真实已完成任务的中文');
  assert.equal(saved[id].uncertainAcknowledgements[0].recoveredPreview,true);assert.equal(calls,0);assert.equal(writes,0);
});
