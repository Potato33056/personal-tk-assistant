import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4399';
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext();
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    return url.pathname==='/ai-history.js'?route.fulfill({path:path.resolve('src/ai-history.js'),contentType:'text/javascript'}):route.fulfill({contentType:'text/html',body:'<!doctype html><title>AI lock race fixtures</title>'});
  });
  const [owner,reader]=await Promise.all([context.newPage(),context.newPage()]);
  await Promise.all([owner.goto(origin),reader.goto(origin)]);
  await Promise.all([owner,reader].map(page=>page.evaluate(async()=>{await (await import('/ai-history.js')).loadAiHistoryPage([]);})));
  await reader.exposeFunction('commitFixture',task=>owner.evaluate(async task=>{await (await import('/ai-history.js')).putAiTask(task);},task));
  const raced=await reader.evaluate(async()=>{
    const history=await import('/ai-history.js'),query=navigator.locks.query.bind(navigator.locks);let once=true;
    navigator.locks.query=async()=>{const snapshot=await query();if(once){once=false;await window.commitFixture({id:'new-running',kind:'image',status:'生成中',createdAt:2});}return snapshot;};
    try{return await history.loadAiHistoryPage();}finally{navigator.locks.query=query;}
  });
  assert.equal(raced.tasks.some(task=>task.id==='new-running'&&task.status==='待核对'),false,'a task committed after the lock snapshot must not receive an interruption warning');
  const active=await reader.evaluate(async()=>await (await import('/ai-history.js')).loadAiHistoryPage(undefined,{status:'生成中'}));
  assert.deepEqual(active.tasks.map(task=>[task.id,task.status]),[['new-running','生成中']]);assert.equal(active.total,1);
  const completion=await reader.evaluate(async()=>{
    const history=await import('/ai-history.js'),query=navigator.locks.query.bind(navigator.locks);let once=true;
    navigator.locks.query=async()=>{const snapshot=await query();if(once){once=false;await window.commitFixture({id:'new-running',kind:'image',status:'已完成',createdAt:2,images:[{url:'fixture-result'}]});}return snapshot;};
    try{return await history.loadAiHistoryPage(undefined,{status:'生成中'});}finally{navigator.locks.query=query;}
  });
  assert.deepEqual(completion.tasks,[]);assert.equal(completion.total,0);assert.equal(completion.hasMore,false);
  assert.equal((await reader.evaluate(async()=>await (await import('/ai-history.js')).readAiHistoryTask('new-running'))).status,'已完成','history recovery is readonly');
  await owner.evaluate(async()=>await (await import('/ai-history.js')).putAiTask({id:'closed-owner',kind:'image',status:'生成中',createdAt:3}));
  await owner.close();
  await reader.waitForFunction(async()=>{const page=await (await import('/ai-history.js')).loadAiHistoryPage(undefined,{status:'待核对'});return page.total===1&&page.tasks[0]?.id==='closed-owner';});
  assert.equal((await reader.evaluate(async()=>await (await import('/ai-history.js')).readAiHistoryTask('closed-owner'))).status,'生成中');
  console.log('AI history lock-race smoke passed: concurrent start/completion, filtered totals, closed-owner readonly recovery.');
}finally{await browser.close();}
