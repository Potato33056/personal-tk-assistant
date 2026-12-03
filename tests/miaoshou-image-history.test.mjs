import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {createMiaoshouImageHistory,miaoshouHistoryPlans,miaoshouHistoryStatus,filterMiaoshouHistory} from '../src/miaoshou-page-tools-history.js';
import {createMiaoshouPageClient} from '../src/miaoshou-page-tools-adapter.js';
import {installMiaoshouPageToolsBridge} from '../src/miaoshou-page-tools-bridge.js';

const productId='9007199254740993456',account={accountScope:'actual-account-a-hash',accountId:'account-a',accountName:'Acc***nt'};
const original=['https://erp-images.fixture/a.jpg','https://erp-images.fixture/b.jpg'];
const generated=index=>'https://own-images.fixture/generated-'+index+'.jpg',uploaded=index=>'https://erp-images.fixture/uploaded-'+index+'.jpg';
const clone=value=>structuredClone(value);
function store(){
  const values={},listeners=new Set();
  const storage={async get(keys){return keys===null?clone(values):Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,clone(values[key])]));},async set(items){for(const [key,value]of Object.entries(items)){const oldValue=values[key];values[key]=clone(value);for(const notify of listeners)notify({[key]:{oldValue,newValue:clone(value)}},'local');}},async remove(keys){for(const key of Array.isArray(keys)?keys:[keys]){const oldValue=values[key];delete values[key];for(const notify of listeners)notify({[key]:{oldValue}},'local');}}};
  return {values,storage,onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}};
}
function historyFixture(){const memory=store(),tasks=new Map(),active=new Set(),history=createMiaoshouImageHistory({storage:memory.storage,readTask:async id=>clone(tasks.get(id)),isActive:key=>active.has(key)});return {...memory,tasks,active,history};}
const task=(id,images,context={},current=account)=>({id,status:'已完成',erpScope:current.accountScope,erpProduct:{source:context.source||'public',id:context.productId||productId,...context.scope},images});
const studio=(extra={})=>({job:'studio',source:'public',productId,title:'Original actual product',kind:'main',placement:'append',originals:original,...extra});
const edit=(extra={})=>({job:'edit',source:'public',productId,title:'Original actual product',kind:'main',index:0,originalUrl:original[0],...extra});
async function record(f,key,context,taskIds,current=account,more={}){return f.history.record({key,account:current,context,taskIds,outcome:'completed',...more});}

// The fixture simulates actual native ERP GET/upload/save/GET; it never fabricates a history receipt.
test('studio choices persist a different placement per original image and lock it after verified write',async()=>{
  const f=historyFixture(),context=studio();
  f.tasks.set('set',task('set',[generated(0),generated(1),generated(2)],context));
  const entry=await record(f,'slot-modes',context,['set']);
  await f.history.choose(entry.key,'studio:0',{mode:'replace'});
  await f.history.choose(entry.key,'studio:2',{selected:false});
  await assert.rejects(f.history.choose(entry.key,'studio:2',{mode:'replace'}),/位置/);
  const draft=await f.history.prepareWrite(entry.key,entry.slots.map(slot=>slot.key),false,account);
  assert.deepEqual(draft.replacements.map(edit=>[edit.mode,edit.sourceUrl]),[['replace',original[0]],['append',undefined]]);
  await f.history.applyWrite(draft,{results:draft.replacements.map((edit,index)=>({kind:edit.kind,index:edit.index,mode:edit.mode,ok:true,url:uploaded(index),targetIndex:index}))},false);
  await assert.rejects(f.history.choose(entry.key,'studio:0',{mode:'append'}),/位置/);
  const undo=await f.history.prepareWrite(entry.key,['studio:0','studio:1'],true,account);
  assert.deepEqual(undo.replacements.map(edit=>[edit.mode,edit.resultUrl]),[['replace',original[0]],['remove','']]);
});
function erpFixture({images=original,source='public',scope,transfer,id=productId}={}){
  const state={raw:{...(source==='public'?{commonCollectBoxDetailId:id}:{detailId:id,...scope}),title:'Original actual product',imgUrls:[...images],notes:images.map(url=>'<p><img src="'+url+'" /></p>').join(''),opaque:{retain:'native raw field'}},calls:[],saves:[],uploads:[],loseSave:false};
  const request=async(path,body,flags={})=>{
    const params=new URLSearchParams(body);state.calls.push({path,body,write:!!flags.write});
    if(path==='/picture/picture/uploadPictureLink'){const url=params.get('imgUrl'),value=transfer?.(url)??uploaded(state.uploads.length);state.uploads.push({url,value});return {result:'success',picturePath:value};}
    if(path.endsWith('/getCommonCollectBoxDetailList'))return {result:'success',commonCollectItemInfoList:[clone(state.raw)]};
    if(path.endsWith('/getCollectItemInfoList'))return {result:'success',collectItemInfoList:[clone(state.raw)]};
    if(path.endsWith('/saveCommonCollectBoxDetailList')||path.endsWith('/saveCollectItemInfoList')){const rows=JSON.parse(params.get(source==='public'?'commonCollectItemInfoList':'collectItemInfoList'));state.raw=rows[0];state.saves.push(clone(state.raw));if(state.loseSave)throw Object.assign(new Error('native save response lost'),{outcomeUnknown:true});return {result:'success',successNum:1,failNum:0,errorMap:{}};}
    throw new Error('Unexpected offline ERP operation '+path);
  };
  return {state,request,client:createMiaoshouPageClient({request})};
}
async function write(f,erp,key,slotKeys,restore=false,current=account){const prepared=await f.history.prepareWrite(key,slotKeys,restore,current),context=prepared.entry.context,result=await erp.client.replaceImages(context.source,context.productId,prepared.replacements,context.scope);await f.history.applyWrite(prepared,result,restore);return {prepared,result,entry:await f.history.get(key)};}

test('studio replace/append slot layout agrees with the recovered fnH1N owner, independent of provider task grouping',sourceOnly,async()=>{
  const source=readSourceReference('project/components/imageTasks__chance__fnH1N.js');
  const body=source.slice(source.indexOf('function _0x5b02c1('),source.indexOf('let _0x134ca4'));
  const oracle=vm.runInNewContext('('+body.trim()+')',{_0x4c97ba:()=>'',_0x2082dc:{main:'主图',detail:'详情图'}});
  const fields=plans=>Array.from(plans,({key,kind,index,mode,originalUrl})=>({key,kind,index,mode,originalUrl}));
  for(const kind of ['main','detail'])for(const placement of ['replace','append'])for(const count of [1,2,4]){
    const refs=Array.from({length:count},(_,index)=>({ref:'actual-task:'+index}));
    assert.deepEqual(fields(miaoshouHistoryPlans(studio({kind,placement}),refs)),fields(oracle({main:original,detail:original},kind,placement,count)));
  }
});

test('compact IDB task references freeze original slots: deleting first task cannot move the second image onto the first product slot',async()=>{
  const f=historyFixture(),context=studio({placement:'replace',source:'tiktok',scope:{site:'TH',shopId:'native-shop'}}),bitmap='data:image/png;base64,'+'A'.repeat(2048);
  f.tasks.set('first',task('first',[bitmap],context));f.tasks.set('second',task('second',[generated(1)],context));
  const entry=await record(f,'two-provider-tasks',context,['first','second']);
  const serialized=JSON.stringify(f.values);assert.equal(serialized.includes(bitmap),false);assert.equal(serialized.includes(generated(1)),false);assert.deepEqual(f.values[entry.key].plans.map(plan=>plan.candidates[0].ref),['first:0','second:0']);
  assert.equal(entry.slots[0].candidates[0].url,undefined);assert.equal((await f.history.image(entry.key,'studio:0')).url,bitmap);
  await assert.rejects(()=>f.history.prepareWrite(entry.key,['studio:0'],false,account),/本机位图/);
  f.tasks.delete('first');const restored=await f.history.get(entry.key);assert.deepEqual(restored.slots.map(slot=>[slot.key,slot.index,slot.available]),[['studio:0',0,false],['studio:1',1,true]]);assert.equal(restored.slots[1].candidates[0].outputIndex,1);
  const prepared=await f.history.prepareWrite(entry.key,['studio:0','studio:1'],false,account);assert.equal(prepared.replacements.length,1);assert.equal(prepared.replacements[0].index,1);assert.equal(prepared.replacements[0].sourceUrl,original[1]);assert.equal(prepared.replacements[0].resultUrl,generated(1));
  await assert.rejects(()=>f.history.image(entry.key,'studio:0'),/实际图片/);assert.deepEqual(await f.history.image(entry.key,'studio:1'),{url:generated(1),taskId:'second',imageIndex:0});
  await assert.rejects(()=>f.history.prepareWrite(entry.key,['studio:1'],false,{...account,accountScope:'other-account'}),/账号/);
});

test('history never materializes another account/product/source/shop task or invents a missing initial layout',async()=>{
  const f=historyFixture(),context=edit({source:'tiktok',scope:{site:'TH',shopId:'shop-a'}}),valid=task('actual',[generated(0)],context);f.tasks.set('actual',valid);
  const entry=await record(f,'identity',context,['actual']);
  for(const changed of [{...valid,id:'different-id'},{...valid,erpScope:'different-account'},{...valid,erpProduct:{...valid.erpProduct,id:'different-product'}},{...valid,erpProduct:{...valid.erpProduct,source:'public'}},{...valid,erpProduct:{...valid.erpProduct,site:'US'}},{...valid,erpProduct:{...valid.erpProduct,shopId:'shop-b'}}]){
    f.tasks.set('actual',changed);assert.equal((await f.history.get(entry.key)).slots[0].available,false);await assert.rejects(()=>f.history.image(entry.key,'main:0'),/实际图片/);
  }
  f.tasks.set('actual',valid);f.tasks.set('good-public',task('good-public',[generated(5)]));const missing=await record(f,'initial-missing',studio(),['missing','good-public']);assert.equal(missing.failed,true);assert.deepEqual(missing.slots,[]);await assert.rejects(()=>f.history.prepareWrite(missing.key,['studio:0'],false,account),/位置/);
});

test('real ERP write/update/restore receipts follow the selected candidate and do not overwrite a later user choice',async()=>{
  const f=historyFixture(),context=edit(),erp=erpFixture();f.tasks.set('choices',task('choices',[generated(0),generated(1)]));const entry=await record(f,'choices',context,['choices']);
  const first=await f.history.prepareWrite(entry.key,['main:0'],false,account);await f.history.choose(entry.key,'main:0',{pick:1});const actual=await erp.client.replaceImages('public',productId,first.replacements);await f.history.applyWrite(first,actual,false);
  let current=await f.history.get(entry.key);assert.equal(current.slots[0].pick,1);assert.equal(current.slots[0].pending,true);assert.equal(current.slots[0].receipt.candidateRef,'choices:0');assert.equal(current.slots[0].receipt.targetIndex,0);assert.equal(current.slots[0].currentUrl,uploaded(0));
  await f.history.choose(entry.key,'main:0',{selected:false});assert.deepEqual((await f.history.prepareWrite(entry.key,['main:0'],false,account)).replacements,[]);await f.history.choose(entry.key,'main:0',{selected:true});
  const next=await write(f,erp,entry.key,['main:0']);assert.equal(next.prepared.replacements[0].sourceUrl,uploaded(0));assert.equal(next.prepared.replacements[0].mode,'replace');assert.equal(next.entry.slots[0].pending,false);assert.equal(miaoshouHistoryStatus(next.entry),'written');assert.deepEqual(erp.state.raw.imgUrls,[uploaded(1),original[1]]);assert.deepEqual(erp.state.raw.opaque,{retain:'native raw field'});
  await assert.rejects(()=>f.history.choose(entry.key,'main:0',{pick:99}),/方案/);
  const restored=await write(f,erp,entry.key,['main:0'],true);assert.equal(restored.entry.slots[0].written,false);assert.equal(restored.entry.slots[0].pending,true);assert.deepEqual(erp.state.raw.imgUrls,original);assert.equal(erp.state.uploads.length,2,'restore does not upload the original image again');
});

test('two separate appended history records use actual target indexes; restoring the first shifts the later receipt before its own restore',async()=>{
  const f=historyFixture(),erp=erpFixture();f.tasks.set('append-a',task('append-a',[generated(0)]));f.tasks.set('append-b',task('append-b',[generated(1)]));
  const a=await record(f,'append-a',studio(),['append-a']),b=await record(f,'append-b',studio(),['append-b']);
  assert.equal((await write(f,erp,a.key,['studio:0'])).entry.slots[0].receipt.targetIndex,2);assert.equal((await write(f,erp,b.key,['studio:0'])).entry.slots[0].receipt.targetIndex,3);
  assert.deepEqual(erp.state.raw.imgUrls,[...original,uploaded(0),uploaded(1)]);
  await write(f,erp,a.key,['studio:0'],true);assert.deepEqual(erp.state.raw.imgUrls,[...original,uploaded(1)]);assert.equal((await f.history.get(b.key)).slots[0].receipt.targetIndex,2);
  const last=await write(f,erp,b.key,['studio:0'],true);assert.equal(last.prepared.replacements[0].index,2);assert.equal(last.result.results[0].removedIndex,2);assert.deepEqual(erp.state.raw.imgUrls,original);
});

test('ambiguous duplicate URLs never select a guessed restore target; the original unique-URL fallback remains usable',async()=>{
  const f=historyFixture(),erp=erpFixture({images:[original[0]],transfer:()=>uploaded(0)});f.tasks.set('append',task('append',[generated(0)]));const entry=await record(f,'ambiguous',studio(),['append']);
  await write(f,erp,entry.key,['studio:0']);erp.state.raw.imgUrls=[uploaded(0),original[1],uploaded(0)];const saves=erp.state.saves.length;
  const denied=await write(f,erp,entry.key,['studio:0'],true);assert.equal(denied.result.results[0].ok,false);assert.match(denied.result.results[0].message,/重复图片/);assert.equal(erp.state.saves.length,saves);assert.deepEqual(erp.state.raw.imgUrls,[uploaded(0),original[1],uploaded(0)]);assert.equal(denied.entry.slots[0].written,true);
  erp.state.raw.imgUrls=[original[1],original[0],uploaded(0)];const allowed=await write(f,erp,entry.key,['studio:0'],true);assert.equal(allowed.result.results[0].ok,true);assert.equal(allowed.result.results[0].removedIndex,2);assert.deepEqual(erp.state.raw.imgUrls,[original[1],original[0]]);
});

test('known removal shifts only the same account/product/source/site/shop and image kind receipts',async()=>{
  const f=historyFixture(),scope={site:'TH',shopId:'shop-a'},context=studio({source:'tiktok',scope}),erp=erpFixture({source:'tiktok',scope});
  for(const key of ['base-a','base-b'])f.tasks.set(key,task(key,[generated(key)],context));
  const a=await record(f,'base-a',context,['base-a']),b=await record(f,'base-b',context,['base-b']);await write(f,erp,a.key,['studio:0']);await write(f,erp,b.key,['studio:0']);
  const otherAccount={...account,accountScope:'actual-account-b-hash',accountId:'account-b'},controls=[];
  for(const [name,changed,current]of [['account',context,otherAccount],['product',{...context,productId:'9007199254740993555'},account],['source',studio(),account],['shop',{...context,scope:{site:'TH',shopId:'shop-b'}},account],['site',{...context,scope:{site:'US',shopId:'shop-a'}},account],['kind',{...context,kind:'detail'},account]]){
    f.tasks.set(name,task(name,[generated(name)],changed,current));const entry=await record(f,'control-'+name,changed,[name],current),separateERP=erpFixture({source:changed.source,scope:changed.scope,id:changed.productId,images:[...original,'https://erp-images.fixture/third.jpg']});
    const written=await write(f,separateERP,entry.key,['studio:0'],false,current);assert.equal(written.entry.slots[0].receipt.targetIndex,3);controls.push(entry.key);
  }
  await write(f,erp,a.key,['studio:0'],true);assert.equal((await f.history.get(b.key)).slots[0].receipt.targetIndex,2);
  for(const key of controls)assert.equal((await f.history.get(key)).slots[0].receipt.targetIndex,3,key);
});

function bridgeFixture(){
  const memory=store(),tasks=new Map(),erp=erpFixture(),listeners=new Set(),bound={scope:{tabId:1,documentId:'actual-erp-document',epoch:2,pageUrl:'https://erp.91miaoshou.com/common_collect_box/items'},assertCurrent:async()=>{}};
  const chromeApi={runtime:{id:'history-fixture',onMessage:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}},storage:{local:memory.storage,onChanged:memory.onChanged}};
  const fetchImpl=async(address,options={})=>{const path=new URL(address).pathname.replace(/^\/api/,'');const payload=path==='/auth/account/getAccountInfo'?{result:'success',accountId:'actual-native-account',accountName:'Actual Account'}:await erp.request(path,options.body);return {ok:true,status:200,text:async()=>JSON.stringify(payload)};};
  const dispose=installMiaoshouPageToolsBridge({chromeApi,fetchImpl,getAiTask:async id=>clone(tasks.get(id)),bindPublicTool:async()=>bound});
  const request=options=>new Promise(resolve=>{const handled=[...listeners][0]({type:'MIAOSHOU_PAGE_REQUEST',contextEpoch:2,options:{source:'public',...options}},{id:chromeApi.runtime.id},resolve);assert.equal(handled,true);});
  const history=createMiaoshouImageHistory({storage:memory.storage,readTask:async id=>clone(tasks.get(id))});
  return {...memory,tasks,erp,history,request,dispose};
}

test('actual writeHistory RPC records verified target receipts; an unknown restore survives clearCompleted and cannot replay before ACK',async()=>{
  const f=bridgeFixture();try{
    const account=(await f.request({action:'history'})).data.account;f.tasks.set('actual-idb-task',task('actual-idb-task',[generated(0)],{},account));
    const entry=await record(f,'rpc',studio(),['actual-idb-task'],account);
    const rejected=await f.request({action:'writeHistory',expected:account,historyKey:entry.key,slotKeys:['studio:0'],expectedRefs:{'studio:0':'stale-other-task:0'}});assert.equal(rejected.ok,false);assert.equal(f.erp.state.uploads.length,0);assert.equal(f.erp.state.saves.length,0);
    const first=await f.request({action:'writeHistory',expected:account,historyKey:entry.key,slotKeys:['studio:0'],expectedRefs:{'studio:0':'actual-idb-task:0'}});
    assert.equal(first.ok,true);assert.equal(first.data.status,'success');assert.equal(first.data.history.slots[0].receipt.targetIndex,2);assert.equal(first.data.history.slots[0].receipt.currentUrl,uploaded(0));
    assert.equal((await f.request({action:'ack',expected:account,pendingToken:JSON.stringify(first.data.pending)})).ok,true);
    f.erp.state.loseSave=true;const unknown=await f.request({action:'writeHistory',restore:true,expected:account,historyKey:entry.key,slotKeys:['studio:0']});assert.equal(unknown.data.status,'unknown');assert.ok(unknown.data.pending);assert.equal((await f.history.get(entry.key)).slots[0].written,true);
    const saves=f.erp.state.saves.length;const cleared=await f.request({action:'clearHistory'});assert.equal(cleared.ok,true);assert.equal(cleared.data.removed,0);assert.equal((await f.history.list()).some(item=>item.key===entry.key),true);assert.ok(f.values['miaoshou-page-pending:'+account.accountScope]);
    const again=await f.request({action:'writeHistory',restore:true,expected:account,historyKey:entry.key,slotKeys:['studio:0']});assert.equal(again.data.status,'unknown');assert.equal(f.erp.state.saves.length,saves);assert.equal(f.tasks.has('actual-idb-task'),true);
  }finally{f.dispose();}
});

test('clear completed hides only settled metadata while keeping active/unknown generation entries and their durable markers',async()=>{
  const f=historyFixture();f.tasks.set('done',task('done',[generated(0)]));f.tasks.set('unknown',task('unknown',[generated(1)]));f.tasks.set('active',task('active',[generated(2)]));
  const done=await record(f,'done',edit(),['done']),unknown=await record(f,'unknown',edit(),['unknown'],account,{generationKey:'gen-unknown'}),active=await record(f,'active',edit(),['active'],account,{generationKey:'gen-active'});
  await f.storage.set({'gen-unknown':{operationId:'unknown-real',status:'unknown'},'gen-active':{operationId:'active-real',status:'claimed'}});f.active.add('gen-active');
  await f.history.choose(done.key,'main:0',{selected:false});await f.history.choose(unknown.key,'main:0',{selected:false});await f.history.choose(active.key,'main:0',{selected:false});
  await f.storage.set({['miaoshou-page-pending:'+account.accountScope]:{operationId:'legacy-unknown-write',action:'replaceImages'}});assert.equal((await f.history.clearCompleted()).removed,0);assert.equal((await f.history.list()).length,3);assert.equal(f.values['miaoshou-page-pending:'+account.accountScope].operationId,'legacy-unknown-write');await f.storage.remove('miaoshou-page-pending:'+account.accountScope);
  assert.equal((await f.history.clearCompleted()).removed,1);assert.deepEqual((await f.history.list()).map(entry=>entry.key).sort(),[unknown.key,active.key].sort());assert.equal(f.tasks.size,3);assert.equal(f.values['gen-unknown'].operationId,'unknown-real');assert.equal(f.values['gen-active'].operationId,'active-real');
  const entries=await f.history.list();assert.equal(filterMiaoshouHistory(entries,{source:'public',accountId:account.accountId,keyword:productId}).length,2);await assert.rejects(()=>f.history.prepareWrite(unknown.key,['main:0'],false,account),/待核对/);
});
