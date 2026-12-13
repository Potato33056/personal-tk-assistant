import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchProductState,workbenchProductPage,workbenchPublishableIds,workbenchRunProgress,workbenchRunDisplay} from '../src/workbench-workspace.js';
import {runSummary,queryWorkbenchSummaries,workbenchQueryKey} from '../src/workbench-query.js';

test('workbench filters match verified models and ERP IDs across pages without changing selection scope',()=>{
  const products=Array.from({length:42},(_,i)=>({id:String(i),sid:String(9000+i),accountId:'a',erpId:'ERP-'+i,status:'collected',updatedAt:i}));
  Object.assign(products[0],{status:'saved_verified',verified:true,latestVerifiedModels:['iPhone 17 Pro','iPhone 17']});
  Object.assign(products[1],{status:'saved_verified',verified:true,publishPreparation:true,editModelEvidence:{latest:['iPhone 17 Pro Max']}});
  Object.assign(products[2],{status:'needs_review',pending:{kind:'save'},issue:{kind:'known_failure',retryable:true}});
  const other={...products[0],id:'other',accountId:'b'};
  const input={keyword:'erp-0',model:' IPHONE 17 PRO ',page:3};
  const result=queryWorkbenchSummaries([...products,other],[],'a',input,['0','1','2','other']);
  assert.deepEqual(result.products,[products[0]]);
  assert.deepEqual(result.selection,{ids:['0','1','2'],readyIds:['0'],pendingIds:[],issueIds:[]});
  assert.equal(result.pageInfo.page,1);
  assert.deepEqual(workbenchProductPage(products,{model:'iPhone 17 Pro'}).rows,result.products);
  assert.equal(workbenchProductPage(products,{model:'未识别'}).matches.length,40);
  assert.deepEqual(workbenchProductPage(products,{issueKind:'failure'}).rows,[products[2]]);
  assert.notEqual(workbenchQueryKey(input),workbenchQueryKey({...input,model:''}));
});

test('closed collection with a delayed receipt stays pending across summaries and resolves in the original batch',()=>{
  const start=1700000000000;
  const run={workflow:'collect',quantity:3,status:'incomplete',collectionClosed:true,collectionGoal:true,
    note:'已结束，已确认入箱 1 / 3 件。2 件由后台继续核验。',
    items:{a:{collectionSlot:'success',collectionStartedAt:start-600000},
      b:{collectionSlot:'allocating',collectionStartedAt:start,clickReadback:true},
      c:{collectionSlot:'allocating',collectionStartedAt:start+180000,submissionVerified:true}}};
  const summary=runSummary(runSummary(run));
  assert.equal(summary.collectionAwaitingSince,start);
  assert.equal(summary.collectionQuota.available,0);
  assert.equal(Object.hasOwn(summary,'items'),false);
  const current=workbenchRunDisplay(summary,start+299999);
  assert.equal(current.label,'等待入箱核验');
  assert.match(current.note,/1 \/ 3 件。2 件仍由后台核验/);
  assert.doesNotMatch(current.note,/已结束|未达目标/);
  const late=workbenchRunDisplay(summary,start+300000);
  assert.equal(late.label,'待核对');
  assert.match(late.note,/后台核验/);
  assert.equal(summary.status,'incomplete');
  assert.equal(summary.collectionQuota.available,0);
  run.items.b.collectionSlot='success';
  assert.equal(workbenchRunDisplay(runSummary(run),start+300001).label,'等待入箱核验');
  run.items.c.collectionSlot='success';
  run.status='finished';
  assert.equal(runSummary(run).collectionAwaitingSince,undefined);
  const done=workbenchRunDisplay(runSummary(run));
  assert.equal(done.label,'采集完成');
  assert.match(done.note,/3 \/ 3/);
  assert.doesNotMatch(done.note,/继续核验/);
});

test('collection status distinguishes live actions, verification, manual review and explicit failure',()=>{
  const run={workflow:'collect',quantity:1,status:'running',collectionGoal:true,items:{a:{collectionSlot:'active'}}};
  const display=(fields={})=>workbenchRunDisplay(runSummary({...run,...fields})).label;
  assert.equal(display({stageKey:'discovery'}),'正在选款');
  assert.equal(display({stageKey:'collect_submit_wait'}),'正在提交');
  assert.equal(display({stageKey:'collect_wait'}),'等待入箱核验');
  assert.equal(display({stageKey:'collect_wait',waiting:{automatic:true}}),'等待安全验证');
  run.items.a={collectionSlot:'allocating',clickReadback:true};
  assert.equal(display({status:'stopped'}),'已停止');
  assert.equal(display({status:'waiting_verification'}),'等待安全验证');
  assert.equal(display({status:'incomplete',collectionClosed:true}),'等待入箱核验');
  run.status='incomplete';run.collectionClosed=true;
  run.items.a={collectionSlot:'unknown',awaitingSubmissionResponse:true};
  assert.equal(display(),'待核对');
  run.items.a={collectionSlot:'failed'};
  assert.equal(display(),'已结束 · 未达目标');
  run.items.a.collectionCheck='failed_current';
  assert.equal(workbenchRunDisplay(runSummary(runSummary(run))).label,'采集失败');
  run.items.a={collectionSlot:'success'};
  assert.equal(display({status:'finished',workflow:'collect_edit',issues:1}),'采集已达标 · 改品待复核');
});

test('workbench UI distinguishes verified saves, live writes and uncertain publications',()=>{
  assert.equal(workbenchProductState({status:'candidate'}).label,'待采集');
  assert.equal(workbenchProductPage([{id:'source',status:'candidate'}]).counts.candidate,1);
  assert.equal(workbenchProductState({status:'collected'}).key,'collected');
  assert.equal(workbenchProductState({status:'saved_verified'}).label,'待上架');
  assert.equal(workbenchProductState({status:'saving',pending:{kind:'save'}}).label,'保存核验中');
  assert.equal(workbenchProductState({status:'needs_review',pending:{kind:'ai'}}).key,'review');
  assert.equal(workbenchProductState({status:'submitted'}).key,'pending');
  assert.equal(workbenchProductState({status:'publish_unknown'}).label,'上架待核对');
  assert.equal(workbenchProductState({status:'publish_failed'}).label,'上架失败');
  assert.equal(workbenchProductState({status:'published',removed:true}).key,'removed');
});

test('workbench filtering, sorting and pagination include real loaded records without invented samples',()=>{
  assert.equal(workbenchProductPage([]).rows.length,0);
  const rows=Array.from({length:42},(_,i)=>({id:String(i),sid:String(1000+i),title:'Case '+i,status:i%2?'collected':'saved_verified',updatedAt:i}));
  rows.push({id:'removed',status:'published',removed:true,updatedAt:100});
  const page=workbenchProductPage(rows,{page:2,pageSize:20});
  assert.equal(page.counts.all,42);assert.equal(page.counts.removed,1);assert.equal(page.pages,3);assert.equal(page.rows.length,20);
  assert.equal(page.rows[0].id,'21');
  assert.equal(workbenchProductPage(rows,{filter:'ready'}).matches.length,21);
  assert.equal(workbenchProductPage(rows,{keyword:'1041'}).rows[0].id,'41');
  assert.equal(workbenchProductPage(rows,{sort:'oldest'}).rows[0].id,'0');
  assert.deepEqual(workbenchProductPage(rows,{recycle:true}).rows.map(row=>row.id),['removed']);
});

test('publication selection excludes missing proofs, removed products and uncertain operations',()=>{
  const rows=[{id:'ready',status:'saved_verified',verified:{title:'valid'}},{id:'no-proof',status:'saved_verified'},
    {id:'old',status:'saved_verified',verified:{},removed:true},{id:'pending',status:'saved_verified',verified:{},pending:{id:'new-claim'}},
    {id:'unknown',status:'publish_unknown',verified:{}},{id:'draft',status:'collected'},
    {id:'preparation',status:'saved_verified',verified:{},publishPreparation:{phase:'save'}}];
  assert.deepEqual(workbenchPublishableIds(rows,rows.map(row=>row.id)),['ready']);
  assert.deepEqual(workbenchPublishableIds(rows,['no-such-record']),[]);
});
test('workbench progress keeps processed, successful, review and skipped outcomes distinct',()=>{
  const progress=workbenchRunProgress({quantity:20,done:Array.from({length:12},(_,i)=>String(i)),succeeded:7,issues:3,progress:{processed:12,succeeded:7,review:3,skipped:2,discovery:{scanned:40,eligible:20,duplicate:8,skipped:12}}});
  assert.deepEqual(progress,{processed:12,succeeded:7,review:3,skipped:2,discovery:{scanned:40,eligible:20,duplicate:8,skipped:12}});
  assert.equal(workbenchRunProgress({done:['failed'],succeeded:0,issues:1}).succeeded,0);
});
test('workbench issue filtering preserves unknowns and never changes publication eligibility',()=>{
  const rows=Array.from({length:10000},(_,i)=>({id:String(i),sid:String(i+1),status:'needs_review',updatedAt:i,issue:{kind:i%2?'unknown':'review',retryable:i%2===0}}));
  const result=workbenchProductPage(rows,{issueKind:'unknown',page:2,pageSize:20});
  assert.equal(result.matches.length,5000);assert.equal(result.rows.length,20);assert.ok(result.rows.every(row=>row.issue.kind==='unknown'));
  assert.deepEqual(workbenchPublishableIds(result.rows,result.rows.map(row=>row.id)),[]);
});
