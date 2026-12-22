import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import '../src/page-policy.js';
import {discoverSellerPages} from '../src/operations-seller-pages.js';

const seller='https://seller-th.tiktok.com/home';
const other='https://seller-vn.tiktok.com/home';
const merchant=url=>TKPagePolicy.resolve(url).canReadProducts;

test('automatic discovery sees every usable top seller document in this profile only',async()=>{
  const epochs=new Map([[1,7],[11,1]]);
  const pages=[{id:1,url:seller},{id:2,url:other,active:true},{id:3,url:seller},
    {id:4,url:'https://seller-th.tiktok.com/affiliate'},{id:5,url:'https://erp.91miaoshou.com/tiktok/collect_box'},
    {id:6,url:seller,discarded:true},{id:7,url:seller,frozen:true},{id:8,url:seller,pendingUrl:other},
    {id:9,url:seller,incognito:true},{id:10},{id:11,url:seller},{id:12,url:seller},
    {id:13,url:seller},{id:14,url:seller},{id:15,url:seller}];
  const inspected=[];
  const chrome={
    tabs:{query:async options=>{
      assert.deepEqual(options,{status:'complete',discarded:false});
      return pages;
    }},
    webNavigation:{getFrame:async({tabId,frameId})=>{
      assert.equal(frameId,0);
      inspected.push(tabId);
      if(tabId===11)epochs.set(11,2);
      if(tabId===12)throw Error('closed tab');
      if(tabId===13)return null;
      return {url:[2,14].includes(tabId)?other:seller,documentId:'doc'+tabId,
        documentLifecycle:tabId===15?'cached':'active'};
    }}
  };
  const result=await discoverSellerPages(chrome,epochs,merchant);
  assert.deepEqual(inspected,[2,1,3,11,12,13,14,15]);
  assert.deepEqual(result.map(({sender,epoch})=>[sender.tab.id,sender.url,sender.frameId,sender.documentId,epoch]),
    [[2,other,0,'doc2',0],[1,seller,0,'doc1',7],[3,seller,0,'doc3',0]]);
  chrome.extension={inIncognitoContext:true};
  const privatePages=await discoverSellerPages(chrome,epochs,merchant);
  assert.deepEqual(privatePages.map(p=>p.sender.tab.id),[9]);
});

const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('seller page resumes after offline, freeze and history restoration with the current epoch, without a workspace',async()=>{
  const messages=[],events=new Map(),timers=new Set(),dom=[];
  let epoch=7;
  const addEventListener=(name,listener)=>events.set(name,listener);
  const emit=(name,detail)=>events.get(name)({detail:JSON.stringify(detail)});
  const platform={onLine:false};
  const location=new URL(seller);
  const document={addEventListener,documentElement:{append(){}},createElement(tag){
    dom.push(tag);
    return {isConnected:true,attachShadow:()=>({append(){}}),remove(){}};
  }};
  const runtime={onMessage:{addListener(){}},getURL:()=>'',sendMessage:async message=>{
    messages.push(message);
    if(message.type==='GET_PAGE_TOOLS')return {epoch,flags:{showTikTokSellerBtn:false}};
    if(message.type==='PAGE_CONTEXT_CHANGED')return {epoch:++epoch};
  }};
  const source=await readFile(new URL('../src/page-entry.js',import.meta.url),'utf8');
  runInNewContext(source,{chrome:{runtime},window:{addEventListener},document,navigator:platform,
    location,TKPagePolicy,URL,URLSearchParams,setInterval:fn=>{timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn)});
  const observations=()=>messages.filter(m=>m.type==='OPERATIONS_AUTO').map(m=>m.contextEpoch);
  await flush();
  assert.deepEqual(observations(),[]);
  platform.onLine=true;
  emit('online');
  emit('resume');
  await flush();
  assert.deepEqual(observations(),[7]);
  const identity={sellerId:'100',region:'TH',origin:location.origin};
  emit('tk-personal-seller-context',identity);
  emit('tk-personal-seller-context',identity);
  await flush();
  emit('tk-personal-seller-context',{...identity,sellerId:'101'});
  await flush();
  assert.deepEqual(observations(),[7,7,8]);
  emit('pagehide');
  emit('online');
  emit('resume');
  await flush();
  assert.equal(timers.size,0);
  epoch=14;
  emit('pageshow');
  emit('pageshow');
  await flush();
  assert.deepEqual(observations(),[7,7,8,14]);
  assert.equal(timers.size,1);
  location.href='https://example.invalid/';
  emit('popstate');
  emit('online');
  await flush();
  assert.deepEqual(observations(),[7,7,8,14]);
  assert.ok(!dom.includes('iframe'));
  assert.equal(messages.filter(m=>m.type==='OPERATIONS_AUTO'&&m.resumeMetrics).length,1);
  assert.deepEqual([...new Set(messages.map(m=>m.type))],['GET_PAGE_TOOLS','OPERATIONS_AUTO','PAGE_CONTEXT_CHANGED']);
});
