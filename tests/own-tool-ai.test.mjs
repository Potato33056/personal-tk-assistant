import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnToolAi} from '../src/own-tool-ai.js';
import {generateText} from '../src/providers.js';
const settings={type:'openai',baseUrl:'https://own.example/v1',textModel:'actual-text',imageModel:'actual-image'};
const scope=JSON.stringify([settings.type,settings.baseUrl]);
function fixture(patch={}){
  const tasks=[],calls=[],state={key:'fixture-secret',credentialScope:scope,settings:{...settings}};
  const api={storage:{local:{get:async()=>({settings:state.settings})},session:{get:async()=>({aiCredential:{scope:state.credentialScope,key:state.key}})}}};
  const bound={scope:{accountScope:'actual-erp-account'},verifyCurrent:async()=>{}};
  const ai=createOwnToolAi({chromeApi:api,saveTask:async task=>tasks.push(structuredClone(task)),defaultTitlePrompt:async()=> '原默认提示词',createId:()=> 'actual-task',
    text:async(config,input)=>{calls.push({config,input});return {text:'{"t":"An actual descriptive product title","zh":"模拟中文"}'};},
    image:async(config,input)=>{calls.push({config,input});return {images:[{url:'https://own.example/result.png'}]};},...patch});
  return {ai,tasks,calls,state,bound};
}
test('verified ERP AI uses own scoped credentials; native text and image results remain actual history references',async()=>{
  const f=fixture();const result=await f.ai.generateTitle({title:'ERP实际原标题',region:'TH',removeBrand:true,product:{source:'tiktok',id:'9007199254740993123'}},f.bound);
  assert.deepEqual(result,{t:'An actual descriptive product title',zh:'模拟中文',taskId:'actual-task'});assert.equal(f.calls[0].config.apiKey,'fixture-secret');
  assert.match(f.calls[0].input.system,/25～255/);assert.match(f.calls[0].input.system,/原默认提示词/);assert.equal(f.calls[0].input.prompt,'ERP实际原标题');
  assert.equal(JSON.stringify(f.tasks).includes('fixture-secret'),false);assert.deepEqual(f.tasks.map(task=>task.status),['生成中','已完成']);
  const image=await f.ai.generateImage({prompt:'原选择的要求',images:['https://erp.91miaoshou.com/source.png'],count:1,aspectRatio:'1:1',sourceImages:[{source:'tiktok',productId:'9007199254740993123'}]},f.bound);
  assert.equal(image.images[0].url,'https://own.example/result.png');assert.equal(f.calls.at(-1).input.size,'1024x1024');assert.equal(f.tasks.at(-1).sourceImages[0].productId,'9007199254740993123');
});
test('missing credential or a scope change during durable claim makes zero paid calls',async()=>{
  for(const change of [f=>f.state.key='',f=>f.state.credentialScope='wrong-scope',f=>{f.bound.verifyCurrent=async()=>{throw Object.assign(new Error('account changed'),{scopeChanged:true});};}]){
    const f=fixture();change(f);await assert.rejects(()=>f.ai.generateTitle({title:'实际标题',region:'TH'},f.bound));assert.equal(f.calls.length,0);
  }
  let paid=0;const f=fixture({saveTask:async()=>{throw new Error('disk full');},text:async()=>{paid++;}});
  await assert.rejects(()=>f.ai.generateTitle({title:'实际标题',region:'TH'},f.bound),error=>error.requestNotSent===true);assert.equal(paid,0);
});
test('native Gemini reads a remote reference without an origin grant and stops when it cannot read it',async()=>{
  let requested=0;
  const f=fixture({fetchImpl:async()=>{if(++requested===2)throw new TypeError('fixture network failure');return new Response(new Blob(['source'],{type:'image/png'}));}});
  f.state.settings.type='gemini';f.state.credentialScope=JSON.stringify(['gemini',settings.baseUrl]);
  const input={prompt:'修图',images:['https://cdn.example.test/remote.png'],count:1};
  await f.ai.generateImage(input,f.bound);
  assert.match(f.calls[0].input.images[0],/^data:image\/png;base64,/);
  await assert.rejects(()=>f.ai.generateImage(input,f.bound),error=>error.requestNotSent===true&&/参考图读取失败/.test(error.message));
  assert.equal(f.calls.length,1);
});
test('unknown provider outcomes are durably marked, returned with taskId and never automatically resent',async()=>{
  let paid=0;const f=fixture({text:async()=>{paid++;throw Object.assign(new Error('timeout'),{code:'TIMEOUT'});}});
  await assert.rejects(()=>f.ai.generateTitle({title:'实际标题',region:'TH'},f.bound),error=>error.outcomeUnknown&&error.taskId==='actual-task');
  assert.equal(paid,1);assert.equal(f.tasks.at(-1).status,'待核对');assert.equal(JSON.stringify(f.tasks).includes('fixture-secret'),false);
});
test('quick image timeout starts after the task is saved and preserves a single unknown receipt',async t=>{
 const trace=[],product={source:'tiktok',id:'81327'};
 const timeout=new DOMException('fixture image timeout','TimeoutError');
 const signal=AbortSignal.abort(timeout);
 t.mock.method(AbortSignal,'timeout',ms=>{trace.push(ms);return signal;});
 const f=fixture({
  saveTask:async task=>trace.push(task.status),
  image:async(_config,input)=>{
   trace.push('image request');
   assert.equal(input.signal,signal);
   input.signal.throwIfAborted();
  }
 });
 f.bound.verifyCurrent=async()=>{trace.push('account checked');};
 await assert.rejects(f.ai.generateImage({prompt:'修图',images:['https://cdn.fixture.test/image.png'],count:1,product},f.bound),
  {taskId:'actual-task',requestNotSent:false,outcomeUnknown:true});
 assert.deepEqual(trace,['account checked','生成中',120000,'account checked','image request','待核对']);
});
test('actual ProviderError 401 is a known rejection; HTTP408 and malformed successful response retain unknown paid outcomes',async t=>{
  for(const [status,body,unknown] of [[401,'{"error":{"message":"fixture denied"}}',false],[408,'{"error":{"message":"request timeout"}}',true],[200,'not-json',true]]){
    let requests=0;const oldFetch=globalThis.fetch;
    try{
      globalThis.fetch=async()=>{requests++;return new Response(body,{status,headers:{'content-type':'application/json'}});};
      const f=fixture({text:generateText});
      await assert.rejects(()=>f.ai.generateText({prompt:'真实原标题',system:'仅输出原标题优化'},f.bound),error=>error.outcomeUnknown===unknown&&error.knownResult===!unknown&&error.requestNotSent===false);
      assert.equal(requests,1);assert.equal(f.tasks.at(-1).status,unknown?'待核对':'生成失败');
    }finally{globalThis.fetch=oldFetch;}
  }
});
