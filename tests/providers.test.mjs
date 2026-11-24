import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {presets,ProviderError,normalizeBaseUrl,redactKey,listModels,generateText,generateImage} from '../src/providers.js';

// All network calls are replaced per test; no fixture uses an actual API key.
const key='offline-contract-fixture-credential';
const base={type:'openai',baseUrl:'https://offline.example/proxy/version/',apiKey:key,model:'chosen-model'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
function stub(t,handler){
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(new URL(url).hostname,'offline.example','tests must never contact a real provider');
    calls.push({url,options,body:options.body?JSON.parse(options.body):null});
    return handler(url,options,calls);
  });
  return calls;
}

test('four text protocols use their own endpoint and parse meaningful output',async t=>{
  const cases=[
    {type:'openai',endpoint:'responses',response:{id:'r1',output:[{type:'message',content:[{type:'output_text',text:'openai output'}]}]},expected:'openai output'},
    {type:'compatible',endpoint:'chat/completions',response:{choices:[{message:{content:'compatible output'}}]},expected:'compatible output'},
    {type:'anthropic',endpoint:'messages',response:{content:[{type:'text',text:'claude output'}]},expected:'claude output'},
    {type:'gemini',endpoint:'models/chosen-model:generateContent',response:{candidates:[{content:{parts:[{thought:true,text:'hidden thought'},{text:'gemini output'}]}}]},expected:'gemini output'}
  ];
  for(const item of cases)await t.test(item.type,async t=>{
    const calls=stub(t,()=>json(item.response));
    const result=await generateText({...base,type:item.type},{prompt:'actual input',system:'system instruction'});
    assert.equal(result.text,item.expected);
    assert.equal(calls.length,1);
    assert.equal(calls[0].url,'https://offline.example/proxy/version/'+item.endpoint);
    assert.equal(calls[0].options.redirect,'error');
    assert.equal(calls[0].options.credentials,'omit');
    assert.equal(calls[0].options.cache,'no-store');
    assert.ok(!calls[0].url.includes(key));
    assert.ok(!JSON.stringify(result).includes(key));
    if(item.type==='gemini')assert.equal(calls[0].options.headers['x-goog-api-key'],key);
    else assert.equal(calls[0].options.headers.Authorization,'Bearer '+key);
    if(item.type==='openai'){assert.equal(calls[0].body.store,false);assert.equal(calls[0].body.instructions,'system instruction');}
    if(item.type==='anthropic'){assert.equal(calls[0].options.headers['anthropic-version'],'2026-10-21');assert.equal(calls[0].body.temperature,undefined);}
  });
});

test('base URL retains proxy prefixes and refuses embedded credentials or unsafe transport',()=>{
  assert.equal(normalizeBaseUrl('https://offline.example/proxy/version///'),'https://offline.example/proxy/version');
  assert.equal(normalizeBaseUrl('http://localhost:1234/v1/'),'http://localhost:1234/v1');
  for(const url of ['http://offline.example/v1','https://name:secret@offline.example/v1','https://offline.example/v1?api_key=secret','https://offline.example/v1#secret','not a URL'])assert.throws(()=>normalizeBaseUrl(url),error=>error instanceof ProviderError&&error.code==='INVALID_URL');
});

test('per-capability model is explicit and caller can override without changing saved defaults',async t=>{
  const calls=stub(t,()=>json({output_text:'text output',data:[{b64_json:'aGVsbG8='}]}));
  const saved={...base,textModel:'default-text',imageModel:'default-image'};
  await generateText(saved,{prompt:'input'});
  assert.equal(calls.at(-1).body.model,'default-text');
  await generateImage(saved,{prompt:'input'});
  assert.equal(calls.at(-1).body.model,'default-image');
  await generateImage({...saved,model:'temporary',imageModel:'temporary'},{prompt:'input'});
  assert.equal(calls.at(-1).body.model,'temporary');
  assert.equal(saved.imageModel,'default-image');
});

test('OpenAI Images generates once and edits with current JSON image references',async t=>{
  const calls=stub(t,()=>json({data:[{b64_json:'aGVsbG8=',revised_prompt:'provider wording'}],output_format:'webp',usage:{total_tokens:5}}));
  const generated=await generateImage(base,{prompt:'make image',size:'1024x1024'});
  assert.equal(generated.images[0].url,'data:image/webp;base64,aGVsbG8=');
  assert.equal(generated.images[0].mimeType,'image/webp');
  assert.equal(calls.at(-1).url,'https://offline.example/proxy/version/images/generations');
  assert.equal(calls.at(-1).body.n,1);
  assert.equal(calls.at(-1).body.response_format,undefined);
  await generateImage(base,{prompt:'edit image',image:new Blob(['hello'],{type:'image/png'})});
  assert.equal(calls.at(-1).url,'https://offline.example/proxy/version/images/edits');
  assert.deepEqual(calls.at(-1).body.images,[{image_url:'data:image/png;base64,aGVsbG8='}]);
  assert.equal(calls.length,2);
});

test('explicitly enabled compatible Images uses its gateway without changing provider',async t=>{
  const calls=stub(t,()=>json({data:[{url:'https://offline.example/output.png'}]}));
  const result=await generateImage({...base,type:'compatible',imageProtocol:'openai-images'},{prompt:'input'});
  assert.equal(result.images[0].url,'https://offline.example/output.png');
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://offline.example/proxy/version/images/generations');
});

test('image count is forwarded once to the implemented Images protocol instead of fixed to one',async t=>{
  const calls=stub(t,()=>json({data:[{b64_json:'aA=='},{b64_json:'aQ=='}]}));
  const result=await generateImage(base,{prompt:'input',count:2});
  assert.equal(calls.length,1);assert.equal(calls[0].body.n,2);assert.equal(result.images.length,2);
  await assert.rejects(generateImage({...base,type:'gemini'},{prompt:'input',count:2}),error=>error.code==='UNSUPPORTED_CAPABILITY');
  for(const count of [0,1.5,-1])await assert.rejects(generateImage(base,{prompt:'input',count}),error=>error.code==='INVALID_COUNT');
  assert.equal(calls.length,1);
});

test('unsupported image protocols and unsafe reference inputs never send requests',async t=>{
  const calls=stub(t,()=>assert.fail('unsupported capability must not contact any service'));
  for(const type of ['compatible','anthropic'])await assert.rejects(generateImage({...base,type},{prompt:'input'}),error=>error.code==='UNSUPPORTED_CAPABILITY');
  await assert.rejects(generateImage(base,{prompt:'input',image:'javascript:alert(1)'}),error=>error.code==='INVALID_IMAGE');
  await assert.rejects(generateImage(base,{prompt:'input',image:'data:image/svg+xml;base64,aGVsbG8='}),error=>error.code==='INVALID_IMAGE');
  await assert.rejects(generateImage({...base,type:'gemini'},{prompt:'input',image:'https://offline.example/input.png'}),error=>error.code==='INVALID_IMAGE');
  assert.equal(calls.length,0);
});

test('Gemini Interactions parses final model images and ignores thought images',async t=>{
  const calls=stub(t,()=>json({id:'interaction1',steps:[{type:'thought',content:[{type:'image',data:'dGhvdWdodA=='}]},{type:'model_output',content:[{type:'text',text:'final description'},{type:'image',mime_type:'image/png',data:'aGVsbG8='}]}]}));
  const result=await generateImage({...base,type:'gemini'},{prompt:'input',image:'data:image/png;base64,aGVsbG8=',size:'1536x1024'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://offline.example/proxy/version/interactions');
  assert.equal(calls[0].options.headers['Api-Revision'],'2026-05-20');
  assert.equal(calls[0].body.response_format.aspect_ratio,'3:2');
  assert.equal(calls[0].body.input[1].mime_type,'image/png');
  assert.equal(result.images.length,1);
  assert.equal(result.images[0].url,'data:image/png;base64,aGVsbG8=');
  assert.equal(result.text,'final description');
});

test('model lookup paginates Gemini and Claude and does not imply image support',async t=>{
  for(const type of ['gemini','anthropic'])await t.test(type,async t=>{
    let page=0;
    const calls=stub(t,()=>{
      page++;
      if(type==='gemini')return json(page===1?{models:[{name:'models/first',displayName:'First',supportedGenerationMethods:['generateContent']}],nextPageToken:'next'}:{models:[{name:'models/second'}]});
      return json(page===1?{data:[{id:'first',display_name:'First'}],has_more:true,last_id:'first'}:{data:[{id:'second'}],has_more:false});
    });
    const result=await listModels({...base,type});
    assert.deepEqual(result.models.map(model=>model.id),['first','second']);
    assert.equal(result.hasMore,false);
    assert.equal(calls.length,2);
    assert.ok(calls[1].url.includes(type==='gemini'?'pageToken=next':'after_id=first'));
    assert.ok(calls.every(call=>call.options.method==='GET'&&call.body===null));
    assert.ok(result.models.every(model=>model.capabilities===undefined));
  });
});

test('model lookup follows more than ten real pages and rejects repeated cursors',async t=>{
  let page=0;
  const calls=stub(t,()=>json({models:[{name:`models/page-${++page}`}],...(page<12?{nextPageToken:`cursor-${page}`}:{})}));
  const result=await listModels({...base,type:'gemini'});
  assert.equal(result.models.length,12);assert.equal(result.hasMore,false);assert.equal(calls.length,12);
  t.mock.restoreAll();
  const repeated=stub(t,()=>json({data:[{id:'same'}],has_more:true,last_id:'same'}));
  await assert.rejects(listModels({...base,type:'anthropic'}),error=>error.code==='INVALID_RESPONSE'&&error.message.includes('游标重复'));
  assert.equal(repeated.length,2);
});

test('explicit model and token budget are not silently truncated by personal caps',async t=>{
  const calls=stub(t,()=>json({content:[{type:'text',text:'output'}]}));
  const model='configured-model-'+ 'x'.repeat(250);
  await generateText({...base,type:'anthropic',model,maxTokens:65536},{prompt:'input'});
  assert.equal(calls[0].body.model,model);assert.equal(calls[0].body.max_tokens,65536);
});

test('image reference Blob and data URL share format support without a personal file-size gate',async t=>{
  const calls=stub(t,()=>json({data:[{b64_json:'aGVsbG8='}]}));
  const image=new Blob([new Uint8Array(21*1024*1024)],{type:'image/png'});
  await generateImage(base,{prompt:'input',image,size:'auto'});
  assert.ok(calls[0].body.images[0].image_url.startsWith('data:image/png;base64,'));
  assert.equal(calls[0].body.size,'auto');
  await generateImage(base,{prompt:'input',image:'data:image/gif;base64,aGVsbG8=',size:'768x1024'});
  assert.equal(calls[1].body.images[0].image_url,'data:image/gif;base64,aGVsbG8=');
  assert.equal(calls[1].body.size,'768x1024');
});

test('HTTP errors redact the supplied Key, encoded Key, and bearer values without retries',async t=>{
  const credential='fixture-private+value/?';
  const calls=stub(t,()=>json({error:{message:credential+' '+encodeURIComponent(credential)+' Authorization: Bearer some-other-secret sk-other-exampletoken123'}},401));
  await assert.rejects(generateText({...base,apiKey:credential},{prompt:'input'}),error=>error.status===401&&error.code==='HTTP_ERROR'&&!error.message.includes(credential)&&!error.message.includes(encodeURIComponent(credential))&&!error.message.includes('some-other-secret')&&!error.message.includes('sk-other-exampletoken123'));
  assert.equal(calls.length,1);
  assert.ok(!redactKey('key='+credential,credential).includes(credential));
});

test('network failures do not echo request URL, service secret, or raw transport error',async t=>{
  const calls=stub(t,()=>{throw new Error('transport echoed '+key+' https://offline.example/private?secret=server-secret-fixture');});
  await assert.rejects(generateText(base,{prompt:'input'}),error=>error.code==='NETWORK_ERROR'&&!error.message.includes(key)&&!error.message.includes('server-secret-fixture')&&!error.message.includes('https://'));
  assert.equal(calls.length,1);
});

test('cancel stops local waiting without claiming service-side cancellation',async t=>{
  const calls=stub(t,(_,options)=>new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true});}));
  const controller=new AbortController();
  const pending=generateText(base,{prompt:'input',signal:controller.signal});controller.abort();
  await assert.rejects(pending,error=>error.code==='ABORTED'&&error.message.includes('不一定已取消'));
  assert.equal(calls.length,1);
});

test('request timeout keeps submission uncertainty and never resubmits',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const calls=stub(t,(_,options)=>new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(new DOMException('timeout','AbortError')),{once:true});}));
  const pending=generateText({...base,timeoutMs:1000},{prompt:'input'});
  t.mock.timers.tick(1000);
  await assert.rejects(pending,error=>error.code==='TIMEOUT'&&error.message.includes('提交结果可能已在服务端产生'));
  assert.equal(calls.length,1);
});

test('malformed and empty responses are visible errors, not fake success or retry triggers',async t=>{
  const calls=stub(t,()=>new Response('<html>error</html>',{status:502}));
  await assert.rejects(generateText(base,{prompt:'input'}),error=>error.code==='INVALID_RESPONSE');
  assert.equal(calls.length,1);
  calls.length=0;
  t.mock.restoreAll();
  const empty=stub(t,()=>json({output:[]}));
  await assert.rejects(generateText(base,{prompt:'input'}),error=>error.code==='EMPTY_OUTPUT');
  assert.equal(empty.length,1);
});

test('provider defaults contain no embedded account keys or original-author backend',async()=>{
  assert.equal(presets.length,8);
  assert.ok(presets.every(preset=>!preset.apiKey&&!preset.key&&!preset.token));
  const source=await fs.readFile(new URL('../src/providers.js',import.meta.url),'utf8');
  assert.ok(!/\bsk-[A-Za-z0-9_-]{20,}/.test(source),'no fixed provider secret may be bundled');
  assert.ok(!/console\.(?:log|info|debug|warn|error)\(/.test(source),'adapter must not log credentials or responses');
  const knownHosts=new Set(['api.openai.com','api.anthropic.com','generativelanguage.googleapis.com','api.deepseek.com','dashscope.aliyuncs.com','api.moonshot.cn','api.z.ai']);
  for(const preset of presets)if(preset.baseUrl)assert.ok(knownHosts.has(new URL(preset.baseUrl).hostname));
  assert.ok(presets.filter(preset=>preset.type==='compatible').every(preset=>!preset.capabilities.includes('image')));
});
