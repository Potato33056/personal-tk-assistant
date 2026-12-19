import assert from 'node:assert/strict';
import test from 'node:test';
import {generateText} from '../src/providers.js';
import {createOwnChecks,ownCheckPrompt,parseOwnFinding,readCheckPhoto} from '../src/tk-own-check.js';
import {tkCheckLookup} from '../src/tk-infringement.js';

const context={region:'SG',origin:'https://seller-sg.tiktok.com',sellerId:'9007199254740993123'};
const product={id:'9234567890123456789',title:'测试水杯',image:'https://p.tiktokcdn.com/test/item.png?secret=omit'};
const provider={type:'compatible',textModel:'my-test-model',baseUrl:'https://ai.example.invalid/v1',apiKey:'my-test-secret'};
const decision={title_checked:true,image_checked:true,title_infringement:false,image_infringement:true,
  title_reason:'',image_reason:'模拟图样，需人工核对',infringement_probability:82};
const text=JSON.stringify(decision);
const blob=new Blob([Uint8Array.of(1,2,3)],{type:'image/png'});
const at=Date.UTC(2026,11,16);
const img='data:image/png;base64,AQID';
function bench(extra={}){
  const data={},calls=[],published=[],held=new Set();
  const storage={getKeys:async()=>Object.keys(data),get:async k=>k===null?structuredClone(data):structuredClone(Object.fromEntries(
    (Array.isArray(k)?k:[k]).map(name=>[name,data[name]]))),set:async obj=>Object.assign(data,structuredClone(obj))};
  const locks={async request(key,opts,run){
    if(held.has(key))return run(null);
    held.add(key);try{return await run({name:key});}finally{held.delete(key);}
  }};
  const config={account:'demo',provider};
  const methods={...config,storage,locks,context,verify:async()=>{},photo:async()=>blob,now:()=>at,
    generate:async (p,input)=>{calls.push(input);return {text};},settings:async()=>config,
    share:async (revision,row)=>{published.push(row);return {saved:true,matched:true};},...extra};
  const engine=createOwnChecks(methods),controller=new AbortController();
  const options={signal:controller.signal,live:()=>true,provider,revision:0};
  const run=(args={},p=product)=>engine.run(p,{...options,...args});
  return {get:()=>tkCheckLookup(context,engine.snapshot,at).get(product),run,config,calls,published,engine,methods,data,controller};
}

test('166: one image + prompt in each configured protocol and unmodified text-only calls',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  const sent=[];
  globalThis.fetch=async (url,options)=>{
    sent.push([url,JSON.parse(options.body)]);
    return Response.json({output_text:text,choices:[{message:{content:text}}],content:[{type:'text',text}],
      candidates:[{content:{parts:[{text}]}}]});
  };
  for(const type of ['openai','compatible','anthropic','gemini']){
    const input=ownCheckPrompt(product,'SG',true);
    const response=await generateText({...provider,type},{...input,visionImage:blob});
    assert.equal(response.text,text);
    const [url,body]=sent.at(-1);
    assert.ok(url.startsWith(provider.baseUrl+'/'));
    assert.doesNotMatch(JSON.stringify(body),/secret|sellerId|9234567890123456789|tiktokcdn/);
    if(type==='openai')assert.equal(body.input[0].content[1].image_url,img);
    if(type==='compatible')assert.equal(body.messages.at(-1).content[1].image_url.url,img);
    if(type==='anthropic')assert.deepEqual(body.messages[0].content[0].source,{type:'base64',media_type:'image/png',data:'AQID'});
    if(type==='gemini')assert.deepEqual(body.contents[0].parts[1].inlineData,{mimeType:'image/png',data:'AQID'});
  }
  await generateText(provider,{prompt:'旧配置'});
  assert.equal(sent.at(-1)[1].messages[0].content,'旧配置');
  await assert.rejects(generateText(provider,{prompt:'测试',visionImage:product.image}));
  await assert.rejects(readCheckPhoto('https://private.example.invalid/test',new AbortController().signal));
  assert.equal(sent.length,5);
});
test('166: malformed, partial or unreadable findings never become clean scans',()=>{
  for(const value of [{},{...decision,uncertain:true},{...decision,image_checked:false},{...decision,image_reason:''},
    {...decision,title_infringement:'false'},{...decision,infringement_probability:null},{...decision,infringement_probability:101}])
    assert.throws(()=>parseOwnFinding(JSON.stringify(value),{withImage:true}));
  assert.equal(parseOwnFinding('\x60\x60\x60json\n'+text+'\n\x60\x60\x60',{withImage:true}).imageInfringement,true);
  const result=parseOwnFinding(text,{withImage:false});
  assert.equal(result.imageChecked,false);assert.equal(result.imageInfringement,false);
});
test('159/166: restores per shop, drops changed content and day 15, no model calls on resend',async()=>{
  const f=bench();
  assert.deepEqual(await f.run(),{status:'hit',delivery:'matched'});
  assert.equal(f.get().current,true);
  assert.equal((await f.run()).status,'cached');
  assert.equal((await f.run({action:'share'})).status,'shared');
  assert.equal(f.calls.length,1);
  assert.equal(f.published.length,3);
  assert.deepEqual(f.published[2],f.published[0]);
  assert.equal(f.published[0].signature.length,64);
  assert.doesNotMatch(JSON.stringify(f.published),/secret|水杯|tiktokcdn|模拟图样/);
  assert.doesNotMatch(JSON.stringify(f.data),/my-test-secret/);
  const reload=createOwnChecks(f.methods);await reload.restore();
  const lookup=tkCheckLookup(context,reload.snapshot,at+100);
  assert.equal(lookup.get(product).current,false);
  assert.equal(lookup.get({...product,title:'改款'}),null);
  assert.equal(lookup.get({...product,image:product.image+'x'}),null);
  assert.equal(tkCheckLookup(context,reload.snapshot,at+15*86400000).get(product),null);
  for(const extra of [{context:{...context,region:'MY'}},{account:'other'}]){
    const e=createOwnChecks({...f.methods,...extra});await e.restore();assert.equal(e.snapshot.cache.size,0);
  }
  assert.equal((await f.run({force:true})).status,'hit');assert.equal(f.calls.length,2);
});
test('159: storage without getKeys and a newer receipt in a second window keep the last result',async()=>{
  const f=bench();await f.run();
  delete f.methods.storage.getKeys;
  f.data.unrelated={entry:{productId:'unrelated'}};
  const other=createOwnChecks({...f.methods,now:()=>at+1,
    generate:async()=>({text:JSON.stringify({...decision,image_infringement:false,infringement_probability:1})})});
  await other.restore();
  assert.deepEqual([...other.snapshot.cache.keys()],[product.id]);
  await other.run(product,{provider,force:true,live:()=>true,signal:f.controller.signal});
  assert.equal((await f.run({action:'share'})).status,'shared');
  assert.equal(f.published.at(-1).score,1);
  assert.equal(f.get().result.imageInfringement,false);
  assert.equal(f.calls.length,1);
});
test('166: title-only and image failure never claim vision or send an image assessment',async()=>{
  const f=bench({photo:async()=>{throw Error('gone');}});
  assert.equal((await f.run()).status,'failed');
  assert.equal((await f.run({withImage:false})).status,'clear');
  assert.equal(f.get().result.imageChecked,false);
  assert.equal((await f.run()).status,'failed');
  assert.equal(f.calls.length,1);assert.equal(f.published.length,0);
  const missing={...product,id:'9234567890123456799',image:''};
  const g=bench();
  assert.equal((await g.run({withImage:false},missing)).status,'clear');
  assert.equal(tkCheckLookup(context,g.engine.snapshot,at).get(missing).result.imageChecked,false);
  assert.equal(g.published.length,0);
});
test('166: uncertain outcomes survive restart, manual review keeps history, concurrent run skips',async()=>{
  let release;
  const f=bench({generate:()=>new Promise((resolve,reject)=>{release=()=>reject(Error('断线'));})});
  const first=f.run();
  while(!release)await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await f.run()).status,'skipped');release();
  assert.equal((await first).status,'pending');
  const restart=createOwnChecks(f.methods);await restart.restore();
  const id=restart.snapshot.unresolved.get(product.id).id;
  assert.equal((await f.run({force:true})).status,'pending');
  assert.equal((await f.run({action:'review',reviewId:'unrelated'})).status,'skipped');
  assert.equal((await f.run({action:'review',reviewId:id})).status,'reviewed');
  assert.equal(Object.values(f.data)[0].reviewed[0].id,id);
  assert.equal(f.get(),null);
});
test('159: failed checks retain known evidence, account and configuration changes stop the queue',async()=>{
  const denied=bench({generate:async()=>{throw Object.assign(new Error('refused'),{status:403});}});
  const refusal=await denied.run();
  assert.equal(refusal.status,'failed');assert.equal(refusal.stop,true);
  assert.equal(denied.engine.snapshot.unresolved.size,0);assert.equal(denied.get(),null);
  let fail=false;
  const f=bench({generate:async()=>({text:fail?'{}':text})});
  await f.run();fail=true;
  assert.equal((await f.run({force:true})).status,'failed');
  assert.equal(f.get().result.infringementProbability,82);
  f.config.provider={...provider,textModel:'other'};
  await assert.rejects(f.run({force:true}),/配置/);
  f.config.account='other';await assert.rejects(f.run({force:true}),/账号/);
  f.controller.abort();await assert.rejects(f.run(),/停止/);
});
test('159: receipt survives unavailable operations website and is not replayed at the AI provider',async()=>{
  const f=bench({share:async()=>{throw Error('offline');}});
  assert.equal((await f.run()).delivery,'local');
  assert.equal((await f.run({action:'share'})).delivery,'local');
  assert.equal(f.calls.length,1);
});
