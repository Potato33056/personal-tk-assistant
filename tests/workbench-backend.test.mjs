import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';
import {WORKBENCH_DEFAULTS,sourceId,screenPhoneCase,hasModel,validateDraft,validateAnalysis,validateEditSettings,analysisFingerprint,initialWorkbenchState} from '../src/workbench-model.js';
import {buildWorkbenchRequest,parseWorkbenchResponse,COPY_SCHEMA,ANALYSIS_SCHEMA,aiSignature,readWorkbenchProvider,createWorkbenchAi} from '../src/workbench-ai.js';
import {trustedWorkbenchSender,installWorkbenchBridge} from '../src/workbench-bridge.js';

const NOW=Date.parse('2026-11-27T12:00:00Z');
const settings={...WORKBENCH_DEFAULTS,temporaryShop:'MX Test',latestModels:['iPhone 16 Pro'],modelsReferenceUrl:'https://example.test/models',modelsReviewedOn:'2026-11-27'};
const resources={catalog:{entries:[{name:'大孔仿液态TPU',image:'references/images/image3.jpeg',sha256:'fixture-reference'}]},rules:{title_max_characters:300,forbidden_terms:['Marvel','Hello Kitty']},sheets:[]};
const source={text:'Funda de TPU para iPhone 16 Pro',urls:['https://img.ltwebstatic.com/case.jpg'],sku:['iPhone 16 Pro']};
const analysis={template_name:'大孔仿液态TPU',confidence:.99,material_evidence:'TPU',case_type:'Funda TPU',image_issues:[],needs_review:false,supported_models:[{name:'iPhone 16 Pro',evidence:'iPhone 16 Pro'}]};
const draft={title:'Funda TPU para iPhone 16 Pro',description:'TPU flexible.',models:['iPhone 16 Pro']};
const proof={sourceId:'10001',title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda'};
const connection={erp:{connected:true,accountId:'account-A',shops:[{id:'shop-A',name:'MX Test',site:'MX'}]},source:{connected:false},runtime:{accountId:'account-A'}};
async function fixture(overrides={}){
 const store=createMemoryWorkbenchStore();let account='account-A',signature='signature-A';let count=0;
 const calls=[];const exec={
  runtime:{accountId:account},context:async()=>({...structuredClone(connection),erp:{...connection.erp,accountId:account}}),
  discover:async(w,q)=>Array.from({length:q},(_,i)=>({sid:String(10001+i),url:'https://www.shein.com.mx/Case-p-'+(10001+i)+'.html'})),
  sourceDetails:async row=>({...proof,sourceId:row.sid}),
  collect:async(row,mark)=>{calls.push('collect');const p=(await store.read()).products.find(p=>p.id===row.id);assert.equal(p.pending.kind,'collect');await mark({collectIntent:true});return {collected:true,accountId:account}},
  erp:async(action,args)=>{calls.push(action);if(['prepareShop','template','fill','save'].includes(action)){const p=(await store.read()).products.find(p=>p.sid===args.sourceId);assert.equal(p.pending.kind,action)}if(action==='prepareShop')return {shop:args.shop};if(action==='source')return structuredClone(source);if(action==='template')return {sku:source.sku};if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:source.urls,sku:source.sku};if(['save','verifySaved'].includes(action))return structuredClone(args.expected);return {}},
  publish:async(row,shop,mark)=>{calls.push('publish');assert.equal((await store.read()).products.find(p=>p.id===row.id).pending.kind,'publish');await mark({finalShop:shop,status:'publishing'});return {status:'submitted'}},
  publication:async()=>({status:'published'}),
  verifyCollection:async()=>({found:true,collected:true,status:'collected',collectionCheck:'tiktok_pending'}),
  ...overrides.executor
 };
 const model={
  signature:async()=>signature,
  analyze:async(s,c,before)=>{await before({signature});calls.push('analyze');return structuredClone(analysis)},
  copy:async(a,s,sku,c,before)=>{await before({signature});calls.push('copy');return structuredClone(draft)},
  probe:async(c,before)=>{await before({signature});return {passed:true,signature,testedAt:NOW}},
  ...overrides.model
 };
 const engine=createWorkbenchEngine({store,createExecutor:options=>{overrides.onCreateExecutor?.(options);return exec;},createModel:()=>model,loadResources:async()=>resources,now:()=>NOW,id:()=>String(++count)});
 await engine.ready();await engine.dispatch('settings',{settings});await store.change(s=>{s.capability={passed:true,signature}});
 return {engine,store,exec,model,calls,setAccount:a=>{account=a},setSignature:s=>{signature=s}};
}
test('rules keep source identity anchored, phone-case material evidence and model suffixes',()=>{
 assert.equal(sourceId('https://www.shein.com.mx/Case-p-123456.html'),'123456');
 for(const url of ['https://www.shein.com.mx/Case-p-123456.html/evil','https://www.shein.com.mx/Case-p-123456.htmlspoof','https://www.shein.com.mx:444/Case-p-123456.html','https://evil.test/Case-p-123456.html','https://user@www.shein.com.mx/Case-p-123456.html'])assert.throws(()=>sourceId(url));
 assert.equal(screenPhoneCase(proof,resources.catalog).accepted,true);
 assert.equal(screenPhoneCase({...proof,title:'Camiseta para mujer',category:'Ropa'},resources.catalog).accepted,false);
 assert.equal(screenPhoneCase({...proof,features:'Silicona',title:'Funda para iPhone 16 Pro'},resources.catalog).accepted,false);
 assert.equal(hasModel('iPhone 16 Pro Max','iPhone 16 Pro'),false);
 assert.throws(()=>validateDraft({...draft,title:'Funda Marvel iPhone 16 Pro'},['iPhone 16 Pro'],source.sku,settings,resources.rules));
 assert.throws(()=>validateDraft({...draft,description:'iPhone 18 Pro'},['iPhone 16 Pro'],source.sku,settings,resources.rules));
});
test('independent low-confidence review binds source, hashes and actual assessment, not metadata',()=>{
 const a={...analysis,confidence:.86},s={...source,imageHashes:['first']};
 assert.throws(()=>validateAnalysis(a,s,resources.catalog,settings));
 const review={confirmed:true,fingerprint:analysisFingerprint(a,s,resources.catalog)};
 assert.deepEqual(validateAnalysis({...a,_review:review,_receipt:{id:'receipt'}},s,resources.catalog,settings,review),['iPhone 16 Pro']);
 assert.throws(()=>validateAnalysis(a,{...s,imageHashes:['changed']},resources.catalog,settings,review));
 assert.throws(()=>validateAnalysis({...a,image_issues:['watermark']},s,resources.catalog,settings,review));
});
test('collect-only uses no paid model, preserves intent before external trigger and stores only verified collection',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();
 const state=await f.engine.state();assert.equal(state.products[0].status,'collected');assert.equal(state.runs[0].status,'finished');assert.equal(state.runs[0].calls.length,0);assert.deepEqual(f.calls,['collect']);assert.equal(state.products[0].pending,null);
});
test('retry before discovery finishes drops only the run’s read-only source bindings',async()=>{
 const stale={accountId:'account-A',tabs:{listing:11,shein:12,erp:13},documents:{listing:{url:'old-listing'},shein:{url:'old-source'},erp:{url:'bound-erp'}}};
 const inputs=[];let attempts=0;
 const f=await fixture({onCreateExecutor:options=>inputs.push(structuredClone(options.context)),executor:{
  runtime:structuredClone(stale),
  discover:async()=>{
   if(++attempts===1)throw Error('执行标签已被手动切换，请核对任务后重试。');
   return [{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html'}];
  }
 }});
 const {runId}=await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let state=await f.store.read();assert.equal(state.runs[0].status,'blocked');assert.deepEqual(state.runs[0].productIds,[]);
 await f.engine.control({runId,command:'retry'});await f.engine.drain();
 state=await f.store.read();
 assert.deepEqual(inputs.at(-1),{accountId:'account-A',tabs:{erp:13},documents:{erp:{url:'bound-erp'}}});
 assert.equal(state.products[0].status,'collected');assert.deepEqual(f.calls,['collect']);
});
test('full edit saves and reopens actual expected content before allowing ten-minute one-use publishing',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let s=await f.engine.state();const p=s.products[0];assert.equal(p.status,'saved_verified');assert.equal(p.verified.title,draft.title);assert.equal(s.runs[0].calls.length,2);assert.ok(s.runs[0].calls.every(x=>x.status==='completed'));assert.deepEqual(f.calls,['collect','prepareShop','source','analyze','template','copy','fill','save']);
 const preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});assert.equal(preview.expiresAt,NOW+600000);
 await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 Wrong'}));
 await f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'});await f.engine.drain();
 s=await f.engine.state();assert.equal(s.products[0].status,'published');await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'}));
});
test('save uncertainty survives reconstruction, recovery verifies instead of sending save again',async()=>{
 const f=await fixture({executor:{erp:undefined}});
 // Install a save failure around the fixture's normal ERP contract.
 f.exec.erp=async(action,args)=>{f.calls.push(action);if(action==='prepareShop')return {shop:args.shop};if(action==='source')return structuredClone(source);if(action==='template')return {sku:source.sku};if(action==='fill')return {title:args.draft.title,description:args.draft.description,images:source.urls,sku:source.sku};if(action==='save')throw Object.assign(new Error('lost save response'),{outcomeUnknown:true});if(action==='verifySaved')return structuredClone(args.expected);return {}};
 const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();
 let raw=await f.store.read();assert.equal(raw.products[0].pending.kind,'save');assert.equal(raw.products[0].status,'needs_review');
 const restarted=createWorkbenchEngine({store:f.store,createExecutor:()=>f.exec,createModel:()=>f.model,loadResources:async()=>resources,now:()=>NOW});await restarted.ready();
 await restarted.control({runId,command:'retry'});await restarted.drain();
 assert.equal((await restarted.state()).products[0].status,'saved_verified');assert.equal(f.calls.filter(x=>x==='save').length,1);assert.equal(f.calls.filter(x=>x==='verifySaved').length,1);
});
test('unknown AI never automatically retries, exact acknowledgement preserves paid call audit',async()=>{
 const f=await fixture({model:{analyze:async(s,c,before)=>{await before({signature:'signature-A'});throw Object.assign(new Error('network lost'),{outcomeUnknown:true})}}});
 const {runId}=await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();let s=await f.engine.state(),p=s.products[0];assert.equal(p.pending.kind,'ai');assert.equal(s.runs[0].calls[0].status,'unknown');assert.equal(s.runs[0].status,'blocked');
 await assert.rejects(()=>f.engine.dispatch('acknowledge',{id:p.id,pendingId:'stale'}));
 await f.engine.control({runId,command:'retry'});await f.engine.drain();s=await f.engine.state();assert.equal(s.runs[0].calls.length,1);
 await f.engine.dispatch('acknowledge',{id:p.id,pendingId:p.pending.id});s=await f.engine.state();assert.equal(s.products[0].pending,null);assert.equal(s.runs[0].calls[0].status,'acknowledged');
});
test('per-call signature change stops before a second paid send',async()=>{
 let f;f=await fixture({model:{copy:async(a,s,sku,c,before)=>{await before({signature:'different'});throw new Error('must not send')}}});await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const s=await f.engine.state();assert.equal(s.runs[0].calls.length,1);assert.match(s.products[0].error,/配置已变化/);assert.equal(s.products[0].pending,null);
});
test('published receipt is not inferred from a successful submission',async()=>{
 const f=await fixture({executor:{publication:async()=>({status:'submitted'})}});await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0],preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});await f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'});await f.engine.drain();assert.equal((await f.engine.state()).products[0].status,'submitted');
});
test('unknown claim stays unresolved when only the common box is found',async()=>{
 const f=await fixture({executor:{collect:async(row,mark)=>{await mark({collectIntent:true,claimIntent:true,pending:{kind:'claim'}});throw Object.assign(new Error('unknown claim'),{outcomeUnknown:true})},verifyCollection:async()=>({found:true,collectionCheck:'common_unclaimed',status:'needs_review'})}});
 await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0];await f.engine.dispatch('verifyCollection',{id:p.id});const current=(await f.engine.state()).products[0];assert.equal(current.pending.kind,'claim');assert.notEqual(current.status,'collected');assert.notEqual(current.collectionVerified,true);
});
test('common-box proof resolves only collection and does not pretend TikTok claim succeeded',async()=>{
 const f=await fixture({executor:{collect:async(row,mark)=>{await mark({collectIntent:true,pending:{kind:'collect'}});throw Object.assign(new Error('unknown collection'),{outcomeUnknown:true})},verifyCollection:async()=>({found:true,collectionCheck:'common_unclaimed',status:'needs_review'})}});
 await f.engine.start({workflow:'collect',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0];await f.engine.dispatch('verifyCollection',{id:p.id});const current=(await f.engine.state()).products[0];assert.equal(current.pending,null);assert.equal(current.collectorConfirmed,true);assert.equal(current.status,'needs_review');assert.notEqual(current.collected,true);
});
test('publish preview binds content version and current real account; imports never inherit saved verification',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();const p=(await f.engine.state()).products[0],preview=await f.engine.previewPublish({ids:[p.id],shop:'MX Test'});await f.store.change(s=>s.products[0].version++);await assert.rejects(()=>f.engine.confirmPublish({token:preview.token,typed:'发布到 MX Test'}),/变化/);
 f.setAccount('account-B');assert.equal((await f.engine.state()).products.length,0);await assert.rejects(()=>f.engine.dispatch('saveDraft',{id:p.id,title:draft.title,description:draft.description}),/当前妙手账号/);
 const imported=await f.engine.dispatch('import',{data:{format:'personal-tk-workbench',version:1,products:[{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html',title:'Imported',status:'saved_verified'}]}});assert.equal(imported.imported,1);const q=(await f.engine.state()).products[0];assert.equal(q.status,'needs_review');assert.equal(q.verified,undefined);
 await assert.rejects(()=>f.engine.previewPublish({ids:[q.id],shop:'MX Test'}),/保存核验/);
});
test('manual local draft is preserved through edit and must be saved/reopened before publish',async()=>{
 const f=await fixture();await f.engine.start({workflow:'collect_edit',quantity:1,urls:[],ids:[]});await f.engine.drain();let p=(await f.engine.state()).products[0];const title='Funda ligera TPU para iPhone 16 Pro';await f.engine.dispatch('saveDraft',{id:p.id,title,description:draft.description});p=(await f.engine.state()).products[0];assert.equal(p.status,'collected');assert.equal(p.verified,null);
 await f.engine.start({workflow:'edit',quantity:1,urls:[],ids:[p.id]});await f.engine.drain();p=(await f.engine.state()).products[0];assert.equal(p.status,'saved_verified');assert.equal(p.title,title);assert.equal(f.calls.filter(x=>x==='copy').length,1);
});
test('provider key is taken only from exact scoped session credential',async()=>{
 const settings={type:'compatible',baseUrl:'https://api.example.test/v1',textModel:'vision'};
 const chrome={storage:{local:{get:async()=>({settings})},session:{get:async()=>({aiCredential:{scope:JSON.stringify(['compatible','https://other.example/v1']),key:'not-for-this-provider'}})}}};
 await assert.rejects(()=>readWorkbenchProvider(chrome),/当前服务/);
 chrome.storage.session.get=async()=>({aiCredential:{scope:JSON.stringify(['compatible',settings.baseUrl]),key:'fixture-only'}});
 assert.equal((await readWorkbenchProvider(chrome)).apiKey,'fixture-only');
});
test('structured response parsing rejects truncation and malformed fields',()=>{
 const config={type:'openai',baseUrl:'https://api.example.test',textModel:'vision',apiKey:'fixture-only'},request=buildWorkbenchRequest(config,{system:'test',details:{},images:['data:image/png;base64,AA=='],spec:COPY_SCHEMA});
 assert.equal(request.path,'responses');assert.equal(request.body.text.format.strict,true);
 assert.throws(()=>parseWorkbenchResponse({status:'incomplete',output_text:JSON.stringify(draft)},'openai',COPY_SCHEMA));
 assert.deepEqual(parseWorkbenchResponse({status:'completed',output_text:JSON.stringify(draft)},'openai',COPY_SCHEMA),draft);
 assert.throws(()=>parseWorkbenchResponse({choices:[{finish_reason:'length',message:{content:JSON.stringify(draft)}}]},'compatible',COPY_SCHEMA));
 assert.throws(()=>parseWorkbenchResponse({status:'completed',output_text:JSON.stringify({...draft,extra:'untrusted'})},'openai',COPY_SCHEMA));
});
test('trusted bridge rejects content scripts and pathname-prefix impersonation',()=>{
 const chrome={runtime:{id:'extension-id',getURL:path=>'chrome-extension://extension-id/'+path}};
 assert.equal(trustedWorkbenchSender(chrome,{id:'extension-id',url:'chrome-extension://extension-id/app.html?panel=x'}),true);
 for(const url of ['https://erp.91miaoshou.com/app.html','chrome-extension://extension-id/app.html.evil','chrome-extension://other/app.html'])assert.equal(trustedWorkbenchSender(chrome,{id:'extension-id',url}),false);
});
test('memory transactions roll back a rejected batch instead of partially mutating',async()=>{
 const store=createMemoryWorkbenchStore();await assert.rejects(()=>store.change(s=>{s.products.push({id:'should-not-stay'});throw new Error('rejected')}));assert.equal((await store.read()).products.length,0);
});

test('latest-model review dates use the browser local calendar across UTC midnight',()=>{
 const previous=process.env.TZ;process.env.TZ='Asia/Shanghai';try{assert.doesNotThrow(()=>validateEditSettings(settings,Date.parse('2026-11-26T17:00:00Z')));assert.throws(()=>validateEditSettings({...settings,modelsReviewedOn:'2026-11-28'},Date.parse('2026-11-26T17:00:00Z')));}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test('a source image download failure stops before any paid request without asking for origin access',async()=>{
 let claimed=0;const requests=[],url='https://cdn.another-image-source.test/original.png';
 const config={type:'compatible',baseUrl:'https://api.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 const ai=createWorkbenchAi({resources,providerLoader:async()=>config,chromeApi:{},fetcher:async(address,args)=>{requests.push({address,args});return new Response(null,{status:403});}});
 await assert.rejects(ai.analyze({...source,urls:[url]},settings,async()=>claimed++),e=>e.code==='WORKBENCH_IMAGE_READ'&&e.message.includes('403')&&!e.origins);
 assert.equal(claimed,0);
 assert.equal(requests.length,1);assert.equal(requests[0].address,url);
 assert.equal(requests[0].args.credentials,'omit');assert.equal(requests[0].args.redirect,'error');
});
test('the source read does not send image credentials or request protected local addresses',async()=>{
 const requested=[];
 const ai=createWorkbenchAi({resources,providerLoader:async()=>({}),chromeApi:{},fetcher:async url=>{
   requested.push(url);return new Response(new Blob(['fixture'],{type:'image/png'}));
 }});
 const url='https://another-cdn.test/image.png';
 assert.equal((await ai.verifySource({urls:[url]})).length,1);
 for(const unsafe of ['https://user:password@another-cdn.test/image.png','http://another-cdn.test/image.png','https://127.0.0.1/image.png','https://files.local/image.png']){
  await assert.rejects(ai.verifySource({urls:[unsafe]}),/公开 HTTPS/);
 }
 assert.deepEqual(requested,[url]);
});
test('actual sent AI validation failure retains a receipt and never claims request-not-sent',async()=>{
 let claimed=0,posted=0;const config={type:'compatible',baseUrl:'https://api.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 const ai=createWorkbenchAi({resources,providerLoader:async()=>config,chromeApi:{permissions:{contains:async()=>true}},fetcher:async(url,options)=>{assert.equal(options.credentials,'omit');posted++;return new Response(JSON.stringify({id:'paid-fixture-receipt',usage:{total_tokens:17},choices:[{finish_reason:'stop',message:{content:JSON.stringify({...draft,models:['iPhone 18 Pro']})}}]}),{headers:{'Content-Type':'application/json'}})}});
 await assert.rejects(ai.copy(analysis,source,source.sku,settings,async()=>claimed++),e=>e.requestNotSent===false&&e.responseKnown===true&&e.receipt.id==='paid-fixture-receipt');assert.equal(claimed,1);assert.equal(posted,1);
});
test('actual AI adapter rechecks provider signature immediately before claiming and sending',async()=>{
 let loaded=0,claimed=0,posted=0;const config={type:'compatible',baseUrl:'https://api.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 const ai=createWorkbenchAi({resources,providerLoader:async()=>({...config,textModel:++loaded===1?'vision':'changed'}),chromeApi:{permissions:{contains:async()=>true}},fetcher:async()=>{posted++;throw new Error('must not send')}});
 await assert.rejects(ai.copy(analysis,source,source.sku,settings,async()=>claimed++),/已变化/);assert.equal(claimed,0);assert.equal(posted,0);
});
test('Anthropic and Gemini keep provider-specific native image and structured-result contracts',()=>{
 const config={type:'anthropic',baseUrl:'https://api.fixture.test',textModel:'vision',apiKey:'fixture-key'},args={system:'test',details:{},images:['data:image/png;base64,AA=='],spec:COPY_SCHEMA};
 const anthropic=buildWorkbenchRequest(config,args);assert.equal(anthropic.headers['x-api-key'],'fixture-key');assert.equal(anthropic.body.messages[0].content[1].source.media_type,'image/png');assert.deepEqual(parseWorkbenchResponse({stop_reason:'tool_use',content:[{type:'tool_use',name:'workbench_result',input:draft}]},'anthropic',COPY_SCHEMA),draft);
 const gemini=buildWorkbenchRequest({...config,type:'gemini'},args);assert.equal(gemini.headers['x-goog-api-key'],'fixture-key');assert.equal(gemini.body.contents[0].parts[1].inlineData.mimeType,'image/png');assert.deepEqual(parseWorkbenchResponse({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(draft)}]}}]},'gemini',COPY_SCHEMA),draft);
});
test('import preserves historical copy as reference without restoring verification or applying settings',async()=>{
 const f=await fixture(),result=await f.engine.dispatch('import',{data:{format:'personal-tk-workbench',version:1,settings:{temporaryShop:'untrusted'},products:[{sid:'10001',url:'https://www.shein.com.mx/Case-p-10001.html',title:draft.title,draft,status:'saved_verified'}]}});
 const s=await f.engine.state();assert.deepEqual(s.products[0].historicalDraft,draft);assert.equal(s.products[0].draft,undefined);assert.equal(s.products[0].verified,undefined);assert.equal(s.settings.temporaryShop,'MX Test');assert.equal(result.settingsApplied,false);const exported=await f.engine.dispatch('export');assert.deepEqual(exported.products[0].draft,draft);
});
test('AI source evidence binds actual downloaded bytes and receipts exclude arbitrary provider fields',async()=>{
 let bytes='fixture-image';const config={type:'compatible',baseUrl:'https://api.fixture.test/v1',textModel:'vision',apiKey:'fixture-key'};
 const ai=createWorkbenchAi({resources,providerLoader:async()=>config,chromeApi:{permissions:{contains:async()=>true}},fetcher:async(url,options)=>options.method==='POST'?new Response(JSON.stringify({id:'fixture-key',usage:{total_tokens:17,apiKey:'fixture-key',nested:{secret:'fixture-key'}},choices:[{finish_reason:'stop',message:{content:JSON.stringify(analysis)}}]}),{headers:{'Content-Type':'application/json'}}):new Response(new Blob([bytes],{type:'image/png'}))});
 const result=await ai.analyze(source,settings,async()=>{});assert.equal(result._imageHashes.length,1);assert.equal(result._receipt.usage.total_tokens,17);assert.equal(JSON.stringify(result._receipt).includes('fixture-key'),false);assert.deepEqual(await ai.verifySource(source,result._imageHashes),result._imageHashes);bytes='changed-image';await assert.rejects(ai.verifySource(source,result._imageHashes),/图片内容已变化/);
});
test('new account publication commands use fresh ownership while old run runtime stays bound',async()=>{
 const initial=initialWorkbenchState(),oldRuntime={accountId:'account-A',tabs:{erp:1},documents:{erp:{documentId:'owned-A'}}};initial.runtime=oldRuntime;
 initial.products=[{id:'old-A',sid:'90001',url:'https://www.shein.com.mx/p-p-90001.html',accountId:'account-A',pending:{id:'old-save',kind:'save'},status:'needs_review',version:1},{id:'new-B',sid:'90002',url:'https://www.shein.com.mx/p-p-90002.html',accountId:'account-B',status:'saved_verified',version:1,verified:{title:draft.title,description:draft.description,images:source.urls,sku:source.sku},draft}];
 initial.runs=[{id:'old-run',accountId:'account-A',workflow:'collect',status:'interrupted',productIds:['old-A'],done:[],quantity:1,urls:[],settings:initial.settings,events:[],calls:[]}];
 const store=createMemoryWorkbenchStore(initial);let count=0,writes=0,queries=0;
 const createExecutor=({context})=>{const runtime=structuredClone(context);return {runtime,context:async()=>({erp:{connected:true,accountId:'account-B',shops:[{id:'shop-B',name:'MX B',site:'MX'}]},runtime}),publish:async()=>{assert.deepEqual(runtime,{accountId:'account-B',tabs:{},documents:{}});writes++;return {status:'submitted'}},publication:async()=>{assert.equal(runtime.accountId,'account-B');assert.equal(runtime.tabs.erp,undefined);queries++;return {status:'published'}}};};
 const engine=createWorkbenchEngine({store,createExecutor,createModel:()=>({}),loadResources:async()=>resources,id:()=>String(++count),now:()=>NOW});
 const preview=await engine.previewPublish({ids:['new-B'],shop:'MX B'});await engine.confirmPublish({token:preview.token,typed:'发布到 MX B'});await engine.drain();assert.equal(writes,1);assert.equal(queries,1);
 let raw=await store.read();assert.deepEqual(raw.runs.find(r=>r.id==='old-run').runtime,oldRuntime);assert.equal(raw.products.find(p=>p.id==='old-A').pending.id,'old-save');assert.equal(raw.runs.find(r=>r.workflow==='publish').runtime.accountId,'account-B');
 await store.change(s=>{s.runtime=structuredClone(oldRuntime);s.products.find(p=>p.id==='new-B').status='submitted'});await engine.dispatch('checkPublish',{ids:['new-B']});raw=await store.read();assert.equal(queries,2);assert.equal(raw.runtime.accountId,'account-B');assert.deepEqual(raw.runs.find(r=>r.id==='old-run').runtime,oldRuntime);
});
