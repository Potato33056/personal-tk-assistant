import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {MIAOSHOU_API_ORIGIN,readMiaoshouAccount,createMiaoshouCollector,syncMiaoshouRecords,selectMiaoshouSyncRecords} from '../src/miaoshou-collection.js';

const urls=['https://detail.1688.com/offer/9007199254740993001.html','https://www.amazon.com/dp/ASIN1'];
const settings={result:'success',actualPlatformSetting:{opaque:'from-erp'},isAutoPublish:'1'};
const stepResponse=path=>path.endsWith('getAccountInfo')?{result:'success'}:
  path.endsWith('getFinishDataMigratePlatformList')?{platformList:['actual-market-A','actual-market-B']}:
  path.endsWith('initCollectBoxSetting')?settings:{result:'success'};
function capturedBody(body){return body instanceof FormData?Object.fromEntries(body.entries()):body;}

test('the full get/migrate/init/collect protocol matches the isolated original collector',sourceOnly,async()=>{
  const originalCalls=[],calls=[];
  const exports={},helpers={defineInteropFlag(){},export:(object,key,get)=>Object.defineProperty(object,key,{get})};
  const axios={get:async path=>{originalCalls.push({path,method:'GET'});return {data:stepResponse(path)};},
    post:async(path,body,options)=>{originalCalls.push({path,method:'POST',body:capturedBody(body),headers:options?.headers});return {data:stepResponse(path)};}};
  const factory=vm.runInNewContext(readSourceReference('project/background/miaoshouCollection__background__4tqKY.js'),
    {_0x61643e(){},_0x18aadf(){},FormData,URLSearchParams},{timeout:1000});
  factory(name=>name.endsWith('esmodule-helpers.js')?helpers:{misoshouAxios:axios},{},exports);
  await (await exports.createMiaoshouCollector())(urls);
  const result=await syncMiaoshouRecords({urls},{fetchImpl:async(url,options)=>{
    const path=new URL(url).pathname.slice('/api'.length);
    calls.push({path,method:options.method,...(options.method==='POST'?{body:capturedBody(options.body),headers:options.headers}:{} )});
    assert.equal(new URL(url).origin,'https://erp.91miaoshou.com');assert.equal(options.credentials,'include');
    return Response.json(stepResponse(path));
  }});
  // The recovered factory creates its header object in a separate VM realm.
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),JSON.parse(JSON.stringify(originalCalls)));
  assert.deepEqual(result,{status:'synced',syncedCount:2});
  const form=calls.at(-1).body;
  assert.deepEqual(JSON.parse(form.collectBoxSetting),{...settings,isAutoPublish:'0'});
  assert.equal(form['fetchInfo[collectLinks]'],urls.join('\n'));
  assert.equal(form['fetchInfo[fetchType]'],'userDefinedLinksCopy');
  assert.equal(form['autoClaimedConfig[claimedPlatforms][0]'],'tiktok');
  assert.equal(form['autoClaimedConfig[isAutoClaimed]'],'1');
});

test('ERP login is checked without requiring a fabricated account-id or an author token',async()=>{
  assert.deepEqual(await readMiaoshouAccount({fetchImpl:async()=>Response.json({result:'success'})}),{connected:true});
  await assert.rejects(readMiaoshouAccount({fetchImpl:async()=>Response.json({result:'fail'})}),error=>error.code==='miaoshou-login'&&error.requestNotSent===true);
  const calls=[];
  await assert.rejects(syncMiaoshouRecords({urls},{fetchImpl:async url=>{calls.push(url);return Response.json({result:'login'});}}),error=>error.code==='miaoshou-login');
  assert.equal(calls.length,1);
});

test('real migration values are encoded unchanged, and absent values are not guessed',async()=>{
  for(const migrations of [{platformList:['market + one','二']},{}]){
    const calls=[];
    await syncMiaoshouRecords({urls},{fetchImpl:async(url,init)=>{
      calls.push({url,init});return Response.json(url.endsWith('getFinishDataMigratePlatformList')?migrations:stepResponse(url));
    }});
    const body=calls.find(call=>call.url.endsWith('initCollectBoxSetting')).init.body;
    assert.equal(body,migrations.platformList?'finishDataMigratePlatformList%5B0%5D=market+%2B+one&finishDataMigratePlatformList%5B1%5D=%E4%BA%8C':undefined);
  }
});

test('one initialized collector can submit owner-defined groups without adding an adapter URL cap',async()=>{
  const paths=[],collector=await createMiaoshouCollector({fetchImpl:async(url)=>{paths.push(url);return Response.json(stepResponse(url));}});
  assert.equal((await collector(urls)).status,'synced');
  assert.equal((await collector(Array.from({length:25},(_,i)=>`https://source.test/${i}`))).syncedCount,25);
  assert.equal(paths.filter(path=>path.endsWith('getAccountInfo')).length,1);
  assert.equal(paths.filter(path=>path.endsWith('fetchItem')).length,2);
});

test('scope changes or pending storage failures before the final request do not send fetchItem',async()=>{
  let current=true,posts=0;
  const deps={assertCurrent:async()=>{if(!current)throw Object.assign(new Error('店铺切换'),{scopeChanged:true});},
    fetchImpl:async url=>{if(url.endsWith('fetchItem'))posts++;return Response.json(stepResponse(url));},
    markPending:async()=>{current=false;}};
  await assert.rejects(syncMiaoshouRecords({urls},deps),error=>error.scopeChanged===true&&error.requestNotSent===true);
  assert.equal(posts,0);current=true;
  await assert.rejects(syncMiaoshouRecords({urls},{...deps,markPending:async()=>{throw new Error('无法保存pending');}}),error=>error.requestNotSent===true);
  assert.equal(posts,0);
});

test('failed preparations are known unsent and never continue to the final ERP upload',async()=>{
  const calls=[];
  await assert.rejects(syncMiaoshouRecords({urls},{fetchImpl:async url=>{
    calls.push(url);return Response.json(url.endsWith('initCollectBoxSetting')?{result:'failed'}:stepResponse(url));
  }}),error=>error.requestNotSent===true);
  assert.equal(calls.length,3);assert.ok(calls.every(url=>!url.endsWith('fetchItem')));
});

test('unknown, malformed, HTTP failure or post-send scope changes stop without an automatic retry',async()=>{
  for(const final of [()=>{throw new Error('network');},()=>new Response('bad JSON'),()=>new Response('down',{status:502}),()=>Response.json({})]){
    let calls=0;
    const result=await syncMiaoshouRecords({urls},{fetchImpl:async url=>{
      if(url.endsWith('fetchItem')){calls++;return final();}return Response.json(stepResponse(url));
    }});
    assert.equal(result.status,'unknown');assert.equal(result.stop,true);assert.equal(calls,1);
  }
  let sent=false;
  const result=await syncMiaoshouRecords({urls},{assertCurrent:async()=>{if(sent)throw Object.assign(new Error('已切换'),{scopeChanged:true});},
    fetchImpl:async url=>{if(url.endsWith('fetchItem'))sent=true;return Response.json(stepResponse(url));}});
  assert.equal(result.status,'unknown');assert.match(result.message,/已切换/);
});

test('an explicit ERP rejection is not counted as a successful collection',async()=>{
  const result=await syncMiaoshouRecords({urls},{fetchImpl:async url=>Response.json(url.endsWith('fetchItem')?
    {result:'failed',reason:'真实采集拒绝'}:stepResponse(url))});
  assert.deepEqual(result,{status:'failed',message:'真实采集拒绝'});
});

test('source/search/unsynced/selection scope includes all matching pages and only actually sent links',()=>{
  const records=[{id:'a',platform:'1688',product_name:'Rattan A',product_link:urls[0]},
    {id:'b',platform:'1688',product_name:'Rattan B',product_link:urls[1]},
    {id:'c',platform:'1688',product_name:'Rattan C',product_link:' ',sync_to_miaoshou:false},
    {id:'d',platform:'1688',product_name:'Rattan D',product_link:'already',sync_to_miaoshou:true},
    {id:'e',platform:'amazon',product_name:'Rattan E',product_link:'wrong-source'}];
  const all=selectMiaoshouSyncRecords(records,{platform:'1688',keyword:'rattan'});
  assert.deepEqual(all.records.map(record=>record.id),['a','b']);assert.deepEqual(all.urls,urls);assert.equal(all.missingLinks,1);
  assert.deepEqual(selectMiaoshouSyncRecords(records,{platform:'1688',selected:new Set(['b','d'])}).records.map(record=>record.id),['b']);
  assert.deepEqual(selectMiaoshouSyncRecords(records,{platform:'1688',id:'a'}).urls,[urls[0]]);
});

test('invalid URL arrays fail before marking a final upload and preserve the original nonempty-string rule',async()=>{
  let marks=0,uploads=0;
  const collect=await createMiaoshouCollector({fetchImpl:async url=>{if(url.endsWith('fetchItem'))uploads++;return Response.json(stepResponse(url));},markPending:async()=>{marks++;}});
  for(const value of [[],null,[''],['  '],[1]])await assert.rejects(collect(value),error=>error.requestNotSent===true);
  assert.equal(marks,0);assert.equal(uploads,0);
  assert.equal(MIAOSHOU_API_ORIGIN,'https://erp.91miaoshou.com/api');
});
