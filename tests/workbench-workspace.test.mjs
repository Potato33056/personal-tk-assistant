import test from 'node:test';
import assert from 'node:assert/strict';
import {workbenchProductState,workbenchProductPage,workbenchPublishableIds} from '../src/workbench-workspace.js';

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
    {id:'unknown',status:'publish_unknown',verified:{}},{id:'draft',status:'collected'}];
  assert.deepEqual(workbenchPublishableIds(rows,rows.map(row=>row.id)),['ready']);
  assert.deepEqual(workbenchPublishableIds(rows,['no-such-record']),[]);
});
