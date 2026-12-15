import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationsBridge} from '../src/operations-bridge.js';

const origin = 'https://operations.invalid';
const app = {url:'chrome-extension://' + 'a'.repeat(32) + '/app.html?view=account'};
const login = {type:'OPERATIONS_OPEN_LOGIN',origin};
const handoff = {type:'OPERATIONS_WEBSITE_HANDOFF',handoff:'A'.repeat(43)};
const url = origin + '/?auth=login&from=tk-plugin';

function fixture(t) {
  const local = {}, session = {}, requests = [], injections = [];
  const storage = values => ({
    get:async key=>({[key]:values[key]}), set:async patch=>Object.assign(values,patch),
    remove:async key=>{delete values[key];}
  });
  let tabId = 0, ready, removed, queue = Promise.resolve();
  const state = {local,session,requests,injections,permitted:true,frame:{url,documentId:'doc'}};
  const original = Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_,fn)=>{
    const work = queue.then(fn);
    queue = work.catch(()=>{});
    return work;
  }}});
  t.after(()=>{if (original) Object.defineProperty(navigator,'locks',original); else delete navigator.locks;});
  t.mock.method(globalThis,'fetch',async (address,options)=>{
    requests.push({address,options});
    return Response.json({credential:'fixture-device',username:'模拟账号'});
  });
  const chrome = {
    runtime:{getURL:path=>new URL(path,app.url).href},
    storage:{local:storage(local), session:storage(session)},
    permissions:{contains:async ({origins})=>state.permitted && origins[0]===origin+'/*'},
    alarms:{create:async()=>{},clear:async()=>{}},
    tabs:{create:async()=>({id:++tabId}),update:async (id,info)=>assert.equal(info.url,url),
      onRemoved:{addListener:fn=>{removed=fn;}}},
    webNavigation:{getFrame:async()=>state.frame,onDOMContentLoaded:{addListener:fn=>{ready=fn;}}},
    scripting:{executeScript:async injection=>injections.push(injection)}
  };
  const send = createOperationsBridge({chrome});
  const sender = () => ({tab:{id:tabId},url,frameId:0,documentId:'doc'});
  const navigate = async patch => {
    ready({...sender(),tabId,...patch});
    await queue;
  };
  return Object.assign(state,{send,sender,navigate,close:async()=>{removed(tabId);await queue;}});
}

test('only an explicitly opened, permitted, current top document can hand off to the plugin',async t=>{
  const f=fixture(t);
  await assert.rejects(f.send(login,f.sender()));
  f.permitted=false;
  await assert.rejects(f.send(login,app));
  f.permitted=true;
  await f.send(login,app);
  for(const patch of [{frameId:1},{tabId:9},{url:origin+'/tk'},{url:url+'#fragment'}]) await f.navigate(patch);
  assert.equal(f.injections.length,0);
  await f.navigate();
  await f.navigate({documentId:'next'});
  assert.equal(f.injections.length,1);
  assert.deepEqual(f.injections[0].target,{tabId:1,documentIds:['doc']});
  assert.equal(f.injections[0].world,'ISOLATED');
  for(const patch of [{frameId:1},{tab:{id:8}},{url:origin+'/'},{documentId:'next'}])
    await assert.rejects(f.send(handoff,{...f.sender(),...patch}));
  await assert.rejects(f.send({...handoff,handoff:'bad'},f.sender()));
  f.frame.documentId='new';
  await assert.rejects(f.send(handoff,f.sender()));
  f.frame.documentId='doc';
  f.permitted=false;
  await assert.rejects(f.send(handoff,f.sender()));
  assert.equal(f.requests.length,0);
  f.permitted=true;
  const results=await Promise.allSettled([f.send(handoff,f.sender()),f.send(handoff,f.sender())]);
  assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
  assert.equal(results[0].value,null);
  assert.equal(f.requests.length,1);
  assert.equal(f.requests[0].address,origin+'/api/v1/device/handoff');
  assert.equal(f.requests[0].options.credentials,'omit');
  assert.equal(f.requests[0].options.redirect,'error');
  assert.equal(JSON.stringify([f.local,f.session]).includes(handoff.handoff),false);
  assert.deepEqual(await f.send({type:'OPERATIONS_CONNECTION'},app),{authenticated:true,origin,username:'模拟账号'});
});

test('a replaced or closed login tab cannot sign in and a pending page cannot replace an active account',async t=>{
  const f=fixture(t);
  await f.send(login,app);
  await f.navigate();
  const first=f.sender();
  await f.send(login,app);
  await f.navigate();
  await assert.rejects(f.send(handoff,first));
  await f.close();
  await assert.rejects(f.send(handoff,f.sender()));
  await f.send(login,app);
  await f.navigate();
  const existing={origin,username:'已有账号',credential:'keep'};
  f.local.operationsAccountSession=existing;
  await assert.rejects(f.send(handoff,f.sender()));
  await assert.rejects(f.send(login,app));
  assert.equal(f.local.operationsAccountSession,existing);
  assert.equal(f.requests.length,0);
  await f.send({type:'OPERATIONS_LOGOUT',accountOrigin:origin,accountUsername:existing.username},app);
  await assert.rejects(f.send(handoff,f.sender()));
  assert.equal(f.requests.length,1);
  assert.equal(f.requests[0].address,origin+'/api/v1/device/logout');
  assert.equal(f.local.operationsAccountSession,undefined);
});
