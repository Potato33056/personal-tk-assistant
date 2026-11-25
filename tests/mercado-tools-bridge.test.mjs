import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {installMercadoToolsBridge,requestMercadoInPage} from '../src/mercado-tools-bridge.js';
import {MERCADO_PATHS} from '../src/mercado-tools-model.js';
const id='9007199254740993001',accountId='9007199254740993999',origin='https://erp.91miaoshou.com',pageUrl=origin+'/mercadolibre/collect_box/items';
const clone=value=>structuredClone(value);
// executeScript uses Chrome's JSON-value ABI; calling funcs directly would silently accept undefined.
function assertScriptArgs(args){
  if(args===undefined)return;
  args.forEach((value,index)=>{if(value===undefined)throw new TypeError('scripting.executeScript args '+index+' is unserializable (undefined)');});
  return JSON.parse(JSON.stringify(args));
}
function fixture({missingAccount=false,write='success',aiError,onAi,boundPage=pageUrl}={}){
  const listeners=new Set(),storage={},calls={ai:[],writes:[],operations:[],progress:[]};let actualAccount=missingAccount?undefined:accountId,valid=true,sequence=0;
  const sender={id:'extension',frameId:0,documentId:'erp-doc',tab:{id:1,url:pageUrl},url:pageUrl},scope={tabId:1,documentId:'erp-doc',epoch:3,pageUrl:boundPage,origin};
  const capture={url:origin+MERCADO_PATHS.list,method:'POST',capturedAt:1000,pageUrl,headers:{accept:'application/json','x-requested-with':'XMLHttpRequest'},body:{kind:'urlsearchparams',text:'pageNo=5&pageSize=50&status=native-filter'}};
  const info={collectBoxDetailId:id,sourceItemId:'source-real',title:'Original actual title',notes:'Actual notes',saleAttributes:[],skuMap:{key:{skuId:'9007199254740993888'}},attributes:[],opaque:'keep'};
  const bound={scope,target:{tabId:1,documentIds:['erp-doc']},assertCurrent:async()=>{if(!valid)throw Object.assign(new Error('document changed'),{scopeChanged:true});},verifyCurrent:async()=>{if(!valid)throw Object.assign(new Error('document changed'),{scopeChanged:true});}};
  const chrome={runtime:{id:'extension',onMessage:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}},storage:{local:{get:async key=>({[key]:clone(storage[key])}),set:async value=>Object.assign(storage,clone(value))}},tabs:{sendMessage:async(...args)=>calls.progress.push(args)},scripting:{executeScript:async options=>{
    options={...options,args:assertScriptArgs(options.args)};
    let result;if(options.func.name==='readMercadoCaptureInPage')result=capture;else if(options.func.name==='requestMercadoInPage'){
      const [operation,body,actualPage]=options.args;assert.equal(actualPage,pageUrl);calls.operations.push({operation,body});let payload;
      if(operation==='account')payload={result:'success',...(actualAccount?{accountId:actualAccount}:{})};
      else if(operation==='list'){const params=new URLSearchParams(body);assert.equal(params.get('status'),'native-filter');payload={result:'success',total:1,detailList:params.get('pageNo')==='1'||params.get('pageNo')==='5'?[{collectBoxDetailId:id}]:[]};}
      else if(operation==='detail'){assert.equal(new URLSearchParams(body).get('detailId'),id);payload={result:'success',siteCollectItemInfo:clone(info),productAttributeRules:{brand:{name:'Brand'}}};}
      else if(operation==='save'){
        const states=Object.entries(storage).filter(([key])=>key.startsWith('mercado-tools-state:')).map(([,value])=>value);assert.ok(states.some(state=>Object.values(state.pending).some(marker=>marker.kind==='save')));calls.writes.push(JSON.parse(new URLSearchParams(body).get('siteCollectItemInfo')));
        if(write==='throw')throw new Error('save network unknown');if(write==='switch')actualAccount='other-actual-account';payload=write==='deny'?{result:'fail',reason:'denied'}:{result:'success'};
      }else assert.fail('unexpected operation');result={ok:true,status:200,text:JSON.stringify(payload).replaceAll('"'+accountId+'"',accountId).replaceAll('"'+id+'"',id)};
    }else assert.fail('unexpected MAIN helper');return [{frameId:0,documentId:'erp-doc',result}];}}};
  const dispose=installMercadoToolsBridge({chrome,bindPublicTool:async(source,epoch,tool)=>{if(source.id!==sender.id||epoch!==3||tool!=='mercado')throw new Error('scope');return bound;},getAiDefaults:async()=>({textModel:'own-model',apiKey:'PRIVATE-KEY'}),createId:()=> 'operation-'+(++sequence),now:()=>1000,
    generateText:async(input,paidBound)=>{calls.ai.push(input);assert.ok(paidBound.scope.accountScope.startsWith('mercado:'));assert.notEqual(paidBound.scope.accountScope,accountId);await paidBound.verifyCurrent();if(onAi)await onAi(input);if(aiError)throw Object.assign(new Error('provider unknown'),{outcomeUnknown:true,taskId:'actual-own-task'});return {text:input.product.field==='title'?'New Actual English Title':'New Actual English Description',taskId:'own-task-'+calls.ai.length};}});
  const send=(action,options={},overrides={},source=sender)=>new Promise(resolve=>{const handled=[...listeners][0]({type:'MERCADO_TOOL_REQUEST',contextEpoch:3,options:{action,...options},...overrides},source,resolve);if(!handled)resolve(null);});
  return {send,storage,calls,sender,dispose,setAccount:value=>actualAccount=value,invalidate:()=>valid=false};
}
test('fakeChrome rejects undefined MAIN args and serializes nested optional fields like actual Chrome',()=>{
  assert.doesNotThrow(()=>assertScriptArgs(['account',null,pageUrl,null]));
  assert.doesNotThrow(()=>assertScriptArgs(['list','pageNo=1',pageUrl,{accept:'application/json'}]));
  assert.throws(()=>assertScriptArgs(['account',undefined,pageUrl,undefined]),/args 1 is unserializable/);
  assert.deepEqual(assertScriptArgs(['list','pageNo=1',pageUrl,{accept:undefined}]),['list','pageNo=1',pageUrl,{}]);
});
test('native bridge uses actual top-level accountId and private-key-free scoped AI input, durably marks native save and sends exact raw payload',async()=>{
  const data=fixture(),state=await data.send('state');assert.equal(state.data.accountVerified,true);assert.ok(state.data.accountScope.startsWith('mercado:'));assert.equal(state.data.ai.model,'own-model');assert.equal(JSON.stringify(state).includes('PRIVATE-KEY'),false);
  const result=await data.send('start',{runId:'run'});assert.equal(result.ok,true);assert.equal(result.data.progress.success,1);assert.equal(data.calls.ai.length,2);assert.equal(data.calls.ai[0].product.id,id);assert.equal(data.calls.ai[0].product.source,'mercadolibre');assert.equal(data.calls.writes[0].collectBoxDetailId,id);assert.equal(data.calls.writes[0].opaque,'keep');assert.equal(data.calls.writes[0].skuMap.key.skuId,'9007199254740993888');assert.equal(data.calls.writes[0].attributes[0].values[0].name,'无');assert.deepEqual(result.data.pending,[]);
  assert.ok(data.calls.progress.every(([tab,message,target])=>tab===1&&message.contextEpoch===3&&target.documentId==='erp-doc'));data.dispose();
});
test('missing actual accountId allows captured list refresh but refuses paid generation and native save',async()=>{
  const data=fixture({missingAccount:true});assert.equal((await data.send('state')).data.accountVerified,false);const refresh=await data.send('refresh');assert.equal(refresh.ok,true);assert.equal(refresh.data.total,1);assert.equal(refresh.data.accountVerified,false);const result=await data.send('start');assert.equal(result.ok,false);assert.match(result.error,/accountId/);assert.equal(data.calls.ai.length,0);assert.equal(data.calls.writes.length,0);data.dispose();
});
test('ERP save unknown persists across runs, blocks automatic save retry, exact manual ACK only removes marker and retains unknown status',async()=>{
  const data=fixture({write:'throw'}),first=await data.send('start');assert.equal(first.data.pending[0].kind,'save');const token=first.data.pending[0];assert.equal(data.calls.writes.length,1);await data.send('start');assert.equal(data.calls.writes.length,1);assert.equal(data.calls.ai.length,2);
  assert.equal((await data.send('ack',{pendingToken:{...token,startedAt:9}})).ok,false);assert.equal((await data.send('ack',{pendingToken:token})).ok,true);const saved=Object.values(data.storage).find(value=>value?.cache);assert.equal(saved.cache[id].saveStatus,'unknown');data.dispose();
});
test('account switch after native save leaves old-account unknown pending and drops old result; account caches are isolated',async()=>{
  const data=fixture({write:'switch'}),result=await data.send('start');assert.equal(result.ok,false);assert.equal(result.scopeChanged,true);assert.equal(data.calls.writes.length,1);const old=Object.values(data.storage).find(value=>value?.pending&&Object.keys(value.pending).length);assert.equal(Object.values(old.pending)[0].status,'unknown');
  const state=await data.send('state');assert.deepEqual(state.data.pending,[]);assert.equal(state.data.counts.title,0);data.dispose();
});
test('unknown own AI is referenced by actual local task ID; cache clearing does not clear pending or trigger a second paid call',async()=>{
  const data=fixture({aiError:true}),result=await data.send('start');assert.equal(result.data.pending[0].taskId,'actual-own-task');await data.send('clearCache');const state=await data.send('state');assert.equal(state.data.pending.length,1);await data.send('start');assert.equal(data.calls.ai.length,1);assert.equal(data.calls.writes.length,0);data.dispose();
});
test('source config saves/restores without credentials; malicious source/operation/epoch and stale document cannot trigger requests',async()=>{
  const data=fixture(),config=await data.send('saveConfig',{config:{mercadoBrandName:'  ',mercadoForceBrand:true,customPrompt:'Custom title',customDescPrompt:'Custom description',apiKey:'DO-NOT-PERSIST'}});assert.equal(config.data.mercadoBrandName,'无');assert.equal((await data.send('getConfig')).data.customPrompt,'Custom title');assert.equal(JSON.stringify(data.storage).includes('DO-NOT-PERSIST'),false);
  for(const source of [{...data.sender,id:'other'},{...data.sender,frameId:1},{...data.sender,url:'https://evil.invalid/mercadolibre/collect_box/items'}])assert.equal((await data.send('start',{}, {},source)).ok,false);assert.equal((await data.send('start',{}, {contextEpoch:99})).ok,false);assert.equal((await data.send('fetch',{url:'https://evil.invalid'})).ok,false);data.invalidate();assert.equal((await data.send('start')).ok,false);assert.equal(data.calls.writes.length,0);data.dispose();
});
test('SPA initial sender URL is accepted only when the actual bound current ERP document is Mercado',async()=>{
  const data=fixture(),oldSender={...data.sender,url:origin+'/common_collect_box/items'};
  assert.equal((await data.send('state',{}, {},oldSender)).ok,true);data.dispose();
  const wrongRoute=fixture({boundPage:origin+'/tiktok/collect_box/items'}),denied=await wrongRoute.send('state');
  assert.equal(denied.ok,false);assert.match(denied.error,/美客多采集箱/);assert.equal(wrongRoute.calls.operations.length,0);assert.equal(wrongRoute.calls.ai.length,0);wrongRoute.dispose();
});
test('MAIN request helper fixes paths/method/form headers and keeps cookies while suppressing only synchronous self-capture',async()=>{
  const cache={suppressCapture:0};let seen;const context={location:new URL(pageUrl),window:{__TK_PERSONAL_MERCADO_CONTEXT_V1__:cache,fetch:(url,options)=>{seen={url,options,suppressed:cache.suppressCapture};return Promise.resolve({ok:true,status:200,text:async()=>'{}'});}},AbortSignal};
  const request=vm.runInNewContext('('+requestMercadoInPage.toString()+')',context);await request('list','pageNo=1&pageSize=20',pageUrl,{Authorization:'secret',Cookie:'secret','x-requested-with':'XMLHttpRequest'});
  assert.equal(seen.url,origin+MERCADO_PATHS.list);assert.equal(seen.options.credentials,'include');assert.equal(seen.options.headers.Authorization,undefined);assert.equal(seen.options.headers.Cookie,undefined);assert.equal(seen.options.headers['content-type'],'application/x-www-form-urlencoded; charset=UTF-8');assert.equal(seen.suppressed,1);assert.equal(cache.suppressCapture,0);await assert.rejects(()=>request('arbitrary','x',pageUrl),/操作已变化/);
});
