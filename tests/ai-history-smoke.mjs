import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4393';
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext();
  await context.route('**/*',route=>{
    const target=new URL(route.request().url());
    if(target.origin!==origin)return route.abort();
    if(target.pathname==='/ai-history.js')return route.fulfill({
      path:path.resolve('src','ai-history.js'),contentType:'text/javascript; charset=utf-8'
    });
    if(target.pathname==='/')return route.fulfill({contentType:'text/html',body:'<title>AI 历史存储测试</title>'});
    return route.abort();
  });
  const [first,second]=await Promise.all([context.newPage(),context.newPage()]);
  await Promise.all([first.goto(origin),second.goto(origin)]);
  const legacy=[{id:'legacy-title',kind:'title',status:'已完成',createdAt:1,text:'历史标题',productId:'9007199254740993123'},
    {id:'legacy-interrupted',kind:'image',status:'生成中',createdAt:2,model:'mock'}];
  assert.deepEqual(await first.evaluate(async()=> (await import('/ai-history.js')).loadAiHistory()),[]);
  const snapshots=await Promise.all([first,second].map(page=>page.evaluate(async tasks=>{
    const history=await import('/ai-history.js');
    return history.loadAiHistory(tasks);
  },legacy)));
  for(const snapshot of snapshots){
    assert.deepEqual(snapshot.map(task=>task.id),['legacy-interrupted','legacy-title']);
    assert.equal(snapshot[0].status,'待核对');
    assert.deepEqual(snapshot[1],legacy[0]);
  }

  await first.evaluate(async()=>{
    const history=await import('/ai-history.js');
    await history.putAiTask({id:'actual-active',kind:'image',status:'生成中',createdAt:3});
  });
  const readInOtherTab=await second.evaluate(async()=>{
    const history=await import('/ai-history.js');
    const task=(await history.loadAiHistory())[0];
    try{await history.deleteAiTask(task.id);}
    catch(error){return {status:task.status,error:error.message};}
    return {status:task.status};
  });
  assert.deepEqual(readInOtherTab,{status:'生成中',error:'生成中的任务不能删除。'});

  const imageLength=11*1024*1024;
  await first.evaluate(async length=>{
    const history=await import('/ai-history.js');
    const image={url:'data:image/png;base64,'+'A'.repeat(length)};
    await history.putAiTask({id:'actual-active',kind:'image',status:'已完成',createdAt:3,
      remoteId:'mock-remote-id',images:[image]});
  },imageLength);
  const result=await second.evaluate(async()=>{
    const history=await import('/ai-history.js');
    const task=(await history.loadAiHistory())[0];
    return {status:task.status,remoteId:task.remoteId,imageLength:task.images[0].url.length};
  });
  assert.deepEqual(result,{status:'已完成',remoteId:'mock-remote-id',imageLength:imageLength+'data:image/png;base64,'.length});

  await first.evaluate(async()=>{
    const history=await import('/ai-history.js');
    await history.putAiTask({id:'tab-closed',kind:'image',status:'生成中',createdAt:4});
  });
  await first.close();
  await second.waitForFunction(async()=>{
    const history=await import('/ai-history.js');
    return (await history.loadAiHistory())[0]?.status==='待核对';
  });
  const remaining=await second.evaluate(async legacyTasks=>{
    const history=await import('/ai-history.js');
    await history.deleteAiTask('legacy-title');
    return (await history.loadAiHistory(legacyTasks)).map(task=>task.id);
  },legacy);
  assert.deepEqual(remaining,['tab-closed','actual-active','legacy-interrupted']);
  const filtered=await second.evaluate(async()=>{
    const {putAiTask,loadAiHistoryPage}=await import('/ai-history.js');
    await putAiTask({id:'shop-a',kind:'image',status:'已完成',createdAt:8,sourceImages:[{sellerId:'101',region:'MX'}]});
    await putAiTask({id:'shop-b',kind:'image',status:'已完成',createdAt:7,sellerId:'202',region:'MY'});
    await putAiTask({id:'erp',kind:'image',status:'已完成',createdAt:6,erpScope:'original-group',erpProduct:{source:'tiktok'}});
    const current=await loadAiHistoryPage(undefined,{shop:'101|MX',includeShops:true,limit:1});
    const untagged=await loadAiHistoryPage(undefined,{shop:'untagged'});
    return {current:current.tasks.map(task=>task.id),total:current.total,more:current.hasMore,directory:current.shops,
      untagged:untagged.tasks.map(task=>task.id)};
  });
  assert.deepEqual(filtered,{current:['shop-a'],total:1,more:false,directory:['101|MX','202|MY','miaoshou:original-group|miaoshou-tiktok'],
    untagged:['tab-closed','actual-active','legacy-interrupted']});
  console.log('AI history browser smoke: migration, preserved image bytes, live cross-tab status, interrupted status, delete');
}finally{await browser.close();}
