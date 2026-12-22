import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {normalizeOperationsOrigin} from '../src/operations-model.js';

const origin = 'https://operations.invalid';
const app = {url:'chrome-extension://' + 'a'.repeat(32) + '/app.html?view=account'};
const login = {type:'OPERATIONS_OPEN_LOGIN',origin};
const handoff = {type:'OPERATIONS_WEBSITE_HANDOFF',handoff:'A'.repeat(43)};
const url = origin + '/?auth=login&from=tk-plugin';

function fixture(t, {bindSeller, respond} = {}) {
  const local = {}, session = {}, requests = [], injections = [];
  const storage = values => ({
    get:async key=>key===null?{...values}:{[key]:values[key]}, set:async patch=>Object.assign(values,patch),
    remove:async key=>{delete values[key];}
  });
  let tabId = 0, ready, removed, queue = Promise.resolve();
  const state = {local,session,requests,injections,cleared:[],permitted:true,frame:{url,documentId:'doc'}};
  const original = Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:(_,fn)=>{
    const work = queue.then(fn);
    queue = work.catch(()=>{});
    return work;
  }}});
  t.after(()=>{if (original) Object.defineProperty(navigator,'locks',original); else delete navigator.locks;});
  t.mock.method(globalThis,'fetch',async (address,options)=>{
    requests.push({address,options});
    if (respond) return respond(address, options);
    return Response.json({credential:'fixture-device',username:'模拟账号'});
  });
  const chrome = {
    runtime:{getURL:path=>new URL(path,app.url).href},
    storage:{local:storage(local), session:storage(session)},
    permissions:{contains:async ({origins})=>state.permitted && origins[0]===origin+'/*'},
    alarms:{create:async()=>{},clear:async name=>{state.cleared.push(name);}},
    tabs:{create:async()=>({id:++tabId}),update:async (id,info)=>assert.equal(info.url,url),
      onRemoved:{addListener:fn=>{removed=fn;}}},
    webNavigation:{getFrame:async()=>state.frame,onDOMContentLoaded:{addListener:fn=>{ready=fn;}}},
    scripting:{executeScript:async injection=>injections.push(injection)}
  };
  const send = createOperationsBridge({chrome, bindSeller});
  const sender = () => ({tab:{id:tabId},url,frameId:0,documentId:'doc'});
  const navigate = async patch => {
    ready({...sender(),tabId,...patch});
    await queue;
  };
  return Object.assign(state,{send,sender,navigate,close:async()=>{removed(tabId);await queue;}});
}

test('运营地址拒绝旧服务及其子域和尾点，不误伤其他自建地址',async t=>{
  const f=fixture(t);
  for(const address of ['https://91jiguang.com','https://VI.91JIGUANG.COM./','https://a.b.91jiguang.com..:8443']){
    for(const type of ['OPERATIONS_OPEN_LOGIN','OPERATIONS_LOGIN'])
      await assert.rejects(f.send({type,origin:address},app),/自己的星轨运营中心地址/);
  }
  for(const address of [origin,'https://91jiguang.com.example.invalid','https://my91jiguang.com','https://192.0.2.1','http://localhost:18441'])
    assert.equal(normalizeOperationsOrigin(address+'/'),address);
  assert.deepEqual(f.requests,[]);
});

test('旧站会话、登录偏好、网页授权不再启用，原记录保持不变',async t=>{
  const f=fixture(t),old='https://vi.91jiguang.com.',oldUrl=old+'/?auth=login&from=tk-plugin';
  const profile={origin:old,username:'旧账户'};
  f.local.operationsLoginPreferences=profile;
  f.local.operationsAccountSession={...profile,credential:'fixture'};
  f.session.operationsWebsiteLogin={origin:old,tabId:1};
  const before=structuredClone([f.local,f.session]);
  assert.deepEqual(await f.send({type:'OPERATIONS_CONNECTION'},app),{authenticated:false,origin:'',username:''});
  await assert.rejects(f.send({type:'OPERATIONS_OVERVIEW',accountOrigin:old,accountUsername:profile.username},app),{status:401});
  await f.navigate({tabId:1,url:oldUrl});
  assert.deepEqual(f.injections,[]);
  assert.deepEqual(f.requests,[]);
  assert.deepEqual([f.local,f.session],before);
});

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

test('82/83/86: a queued sign-in from a previously empty plugin must not replace an account',async t=>{
  const f=fixture(t);
  const direct={type:'OPERATIONS_LOGIN',origin,username:'店员甲',password:'fixture',onlyWhenSignedOut:true};
  const active={origin,username:'另一页登录',credential:'keep'};
  f.local.operationsAccountSession=active;
  await assert.rejects(f.send(direct,app),{status:409});
  assert.equal(f.local.operationsAccountSession,active);
  assert.deepEqual(f.requests,[]);
  await f.send({type:'OPERATIONS_LOGOUT',accountOrigin:origin,accountUsername:active.username},app);
  const attempts=await Promise.allSettled([f.send(direct,app),f.send({...direct,username:'店员乙'},app)]);
  assert.deepEqual(attempts.map(x=>x.status),['fulfilled','rejected']);
  assert.equal(attempts[1].reason.status,409);
  assert.equal(f.requests.length,2);
  assert.equal(f.requests[1].address,origin+'/api/v1/device/login');
  const body=JSON.parse(f.requests[1].options.body);
  assert.equal(body.username,'店员甲');
  assert.equal(Object.hasOwn(body,'onlyWhenSignedOut'),false);
  assert.equal(f.local.operationsAccountSession.username,'模拟账号');
});

async function grantFixture(t) {
  const current='授权甲', other='授权乙';
  const sender={...app,tab:{id:42,url:'https://seller.invalid/products'}};
  const account={origin,username:'模拟账号',credential:'fixture-device'};
  const scope={accountOrigin:origin,accountUsername:account.username,contextEpoch:17};
  const steps=[];
  const f=fixture(t,{
    async bindSeller(source,epoch){
      assert.equal(source,sender);
      assert.equal(epoch,scope.contextEpoch);
      steps.push('identify');
      const bindingKey=f.seller;
      return {shop:{bindingKey},assertPage:async()=>{steps.push('page');},assertCurrent:async()=>{
        steps.push('recheck');
        if(f.seller!==bindingKey)throw new Error('模拟切店');
      }};
    },
    respond(address,options){
      const route=address.slice((origin+'/api/v1/device/').length);
      steps.push(route);
      if(route==='overview')return Response.json({bindings:[{bindingKey:current},{bindingKey:other}]});
      if(route==='shops/unbind')return f.onUnbind(JSON.parse(options.body));
      if(route==='shops/unbind-receipt')return f.onReceipt(JSON.parse(options.body));
      if(route==='logout')return f.onLogout();
      throw new Error('意外请求 '+route);
    }
  });
  // Keep a previously opened website grant in flight as another tab finishes signing in.
  await f.send(login,app);
  await f.navigate();
  f.local.operationsAccountSession=account;
  f.local.operationsObservedSeller={shop:{bindingKey:current}};
  f.local.operationsLoginPreferences={origin,username:account.username};
  Object.assign(f.session,{operationsSellerTab:sender.tab,'operationsCurrentShop:42':'a','operationsCurrentShop:43':'b',keep:true});
  const ok=()=>Response.json({ok:true});
  const unbind=patch=>f.send({...scope,type:'OPERATIONS_UNBIND',bindingKey:current,currentBindingKey:current,revision:3,...patch},sender);
  const intact=(expected=account)=>{
    assert.equal(f.local.operationsAccountSession,expected);
    assert.equal(f.local.operationsObservedSeller.shop.bindingKey,current);
    assert.equal(f.session.operationsSellerTab.id,42);
    assert.equal(f.session['operationsCurrentShop:42'],'a');
    assert.equal(f.session['operationsCurrentShop:43'],'b');
    assert.deepEqual(f.cleared,[]);
  };
  return Object.assign(f,{steps,current,other,seller:current,unbind,intact,onUnbind:ok,onLogout:ok,
    overview:()=>f.send({...scope,type:'OPERATIONS_OVERVIEW',includeCurrentBinding:true},sender)});
}

test('confirmed removal of the current grant checks the seller on both sides of the write and prevents website sign-in replay',async t=>{
  const f=await grantFixture(t);
  assert.equal((await f.overview()).currentBindingKey,f.current);
  assert.deepEqual(await f.unbind(),{unbound:true,signedOut:true});
  assert.deepEqual(f.steps,['overview','identify','page','identify','recheck','shops/unbind','recheck','logout']);
  assert.deepEqual(JSON.parse(f.requests[1].options.body),{bindingKey:f.current,revision:3});
  assert.equal(f.local.operationsObservedSeller,undefined);
  assert.equal(f.local.operationsAccountSession,undefined);
  assert.deepEqual(f.session,{keep:true});
  assert.deepEqual(f.cleared,['operations-health-sync']);
  await assert.rejects(f.send(handoff,f.sender()),/网站登录已失效/);
  assert.equal(f.requests.length,3);
  assert.deepEqual(await f.send({type:'OPERATIONS_CONNECTION'},app),{authenticated:false,origin,username:'模拟账号'});
});

test('removing a different grant keeps this seller, account and alarm',async t=>{
  const f=await grantFixture(t);
  assert.deepEqual(await f.unbind({bindingKey:f.other}),{unbound:true});
  assert.deepEqual(f.steps,['identify','recheck','shops/unbind']);
  assert.deepEqual(JSON.parse(f.requests[0].options.body),{bindingKey:f.other,revision:3});
  f.intact();
});

test('stale account, missing revision or changed seller cannot submit removal',async t=>{
  const f=await grantFixture(t);
  await assert.rejects(f.unbind({accountUsername:'另一账号'}),{status:409});
  await assert.rejects(f.unbind({revision:undefined}),/核对店铺授权/);
  await assert.rejects(f.unbind({currentBindingKey:''}),/核对店铺授权/);
  f.seller=f.other;
  await assert.rejects(f.unbind(),{status:409});
  assert.deepEqual(f.steps,['identify']);
  f.intact();
});

test('a seller switch during removal prevents logout after the write',async t=>{
  const f=await grantFixture(t);
  f.onUnbind=()=>{f.seller=f.other;return Response.json({ok:true});};
  assert.deepEqual(await f.unbind(),{unbound:true,logoutUnconfirmed:true});
  assert.deepEqual(f.steps,['identify','recheck','shops/unbind','recheck']);
  f.intact();
});

test('a replacement plugin session is not logged out by a previous account removal receipt',async t=>{
  const f=await grantFixture(t);
  const next={origin,credential:'next-device',username:'另一账号'};
  f.onUnbind=()=>{f.local.operationsAccountSession=next;return Response.json({ok:true});};
  assert.deepEqual(await f.unbind(),{unbound:true,accountChanged:true});
  assert.deepEqual(f.steps,['identify','recheck','shops/unbind']);
  f.intact(next);
});

for(const [reason,reply,error] of [
  ['conflict',()=>Response.json({error:'授权有变'},{status:409}),{status:409}],
  ['missing receipt',()=>Response.json({}),/解绑结果待核对/],
  ['timeout',()=>{throw new Error('signal timed out');},/signal timed out/]
]){
  test('grant removal '+reason+' leaves local state intact without retrying the write',async t=>{
    const f=await grantFixture(t);
    f.onUnbind=reply;
    await assert.rejects(f.unbind(),error);
    assert.deepEqual(f.steps,['identify','recheck','shops/unbind']);
    f.intact();
  });
}

test('an unconfirmed logout after successful removal preserves identity pending verification',async t=>{
  const f=await grantFixture(t);
  f.onLogout=()=>Response.json({ok:false});
  assert.deepEqual(await f.unbind(),{unbound:true,logoutUnconfirmed:true});
  assert.deepEqual(f.steps,['identify','recheck','shops/unbind','recheck','logout']);
  f.intact();
});

test('80/83: a lost response can only be confirmed by reading the exact original removal once',async t=>{
  const f=await grantFixture(t);
  const unbindSession=f.local.operationsAccountSession.unbindSession=crypto.randomUUID();
  const view=await f.overview();
  assert.equal(view.unbindSession,unbindSession);
  assert.ok(!JSON.stringify(view).includes('fixture-device'));
  let submitted;
  f.onUnbind=body=>{submitted=body;throw new Error('signal timed out');};
  f.onReceipt=body=>{
    assert.deepEqual(body,submitted);
    assert.deepEqual(Object.keys(body).sort(),['bindingKey','requestId','revision']);
    return Response.json({...body,ok:true});
  };
  assert.deepEqual(await f.unbind({unbindSession}),{unbound:true,signedOut:true});
  assert.deepEqual(f.steps.slice(3),['identify','recheck','shops/unbind','shops/unbind-receipt','recheck','logout']);
  assert.equal(f.local.operationsAccountSession,undefined);
});

test('80/83: same-name replacement invalidates a pending confirmation before submitting',async t=>{
  const f=await grantFixture(t);
  f.local.operationsAccountSession.unbindSession=crypto.randomUUID();
  await assert.rejects(f.unbind({unbindSession:crypto.randomUUID()}),{status:409});
  await assert.rejects(f.unbind(),{status:409});
  assert.deepEqual(f.steps,[]);
  f.intact();
});

test('80: an ambiguous removal never retries the write or logs out for an unrelated receipt',async t=>{
  const f=await grantFixture(t);
  const unbindSession=f.local.operationsAccountSession.unbindSession=crypto.randomUUID();
  f.onUnbind=()=>Response.json({ok:true});
  for(const patch of [{ok:false},{requestId:crypto.randomUUID()},{revision:6},{bindingKey:f.other}]){
    f.onReceipt=body=>Response.json({ok:true,...body,...patch});
    await assert.rejects(f.unbind({unbindSession}),/解绑结果待核对/);
    f.intact();
  }
  assert.equal(f.steps.filter(step=>step==='shops/unbind').length,4);
  assert.equal(f.steps.filter(step=>step==='shops/unbind-receipt').length,4);
  f.onUnbind=()=>Response.json({error:'授权有变'},{status:409});
  await assert.rejects(f.unbind({unbindSession}),{status:409});
  assert.equal(f.steps.at(-1),'shops/unbind');
  f.intact();
});

test('80: switching seller while checking the receipt keeps both the new identity and the login',async t=>{
  const f=await grantFixture(t);
  const unbindSession=f.local.operationsAccountSession.unbindSession=crypto.randomUUID();
  f.onUnbind=()=>Response.json({},{status:502});
  f.onReceipt=body=>{f.seller=f.other;return Response.json({ok:true,...body});};
  assert.deepEqual(await f.unbind({unbindSession}),{unbound:true,logoutUnconfirmed:true});
  f.intact();
});
