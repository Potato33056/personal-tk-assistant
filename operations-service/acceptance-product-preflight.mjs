// Local-only check for the 60-second seller-page delay. Uses the real timer and
// a transient service, without connecting a browser, a seller or a provider.
import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from './acceptance-fixture.mjs';
import {operationsShopKey} from '../src/operations-model.js';
import {scheduleProductSync,checkProductPreflight,uploadCatalog} from '../src/operations-product-sync.js';

test('156,158: simultaneous timers release one authorized simulated read after 60 seconds', {timeout:115000}, async t=>{
  const f=await fixture(t,{fixtureMode:false,now:Date.now});
  const site={origin:'https://seller-th.tiktok.com',region:'TH',sellerId:'9007199254740993201',
    name:'模拟泰国店',bindingKey:'9007199254740993301TH'};
  const other={...site,origin:'https://seller-my.tiktok.com',region:'MY',name:'模拟马来店'};
  const account=['https://operations.invalid','local-fixture'];
  const headers=await f.device();
  const session={origin:account[0],username:account[1],credential:headers.authorization.slice(7)};
  const key=operationsShopKey(site), bindingKey=site.bindingKey;
  const calls=[],storage={},results=[],loads=[],errors=[];
  const request=async (user,path,body)=>{
    assert.equal(user.credential,session.credential);
    calls.push({path,at:Date.now(),key:body?.key});
    return (await f.request('device/'+path,headers,body)).data;
  };
  const send=(path,body)=>request(session,path,body);
  const local={get:async k=>({[k]:structuredClone(storage[k])}),set:async data=>Object.assign(storage,structuredClone(data))};
  for(const shop of [site,other])await send('shops/bind',{shop});
  await send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const enabled=async()=>(await send('product-flags')).product_auto_sync_enabled;
  const check=shop=>checkProductPreflight({shop,local,storedSession:async()=>session,request});
  // One manual pagination pass is deliberately still pending on the other site.
  const pendingKey='operationsProductSync:'+JSON.stringify([...account,bindingKey,operationsShopKey(other)]);
  storage[pendingKey]={pending:'previous-receipt',sequence:1,until:Date.now()-1};
  const before=structuredClone(storage[pendingKey]);
  const baseline=calls.length;
  const record=fn=>async(...args)=>{try{return await fn(...args);}catch(error){errors.push(error);throw error;}};
  const launch=(name,shop,opts={})=>new Promise(resolve=>{
    const start=Date.now();
    scheduleProductSync({
      schedule:(fn,ms)=>setTimeout(async()=>{await fn();resolve();},ms),
      authorized:async()=>true,isSellerPage:()=>true,scope:async()=>shop,cached:async()=>null,enabled:record(enabled),
      preflight:record(async current=>{
        const result=await check(current);
        results.push([name,result.skip??'run',Date.now()-start]);
        return result;
      }),
      load:record(async (current,options)=>{
        loads.push({name,at:Date.now()});
        assert.deepEqual(current,site);
        assert.deepEqual(options,{silent:true});
        const observedAt=Date.now();
        const {sequence,productVersion}=await send('summary/start',{shop:current,observedAt,productVersion:1});
        assert.equal(productVersion,1);
        const scope={key,bindingKey,sequence};
        const count=await send('summary/finish',{key,sequence,group:'count',observedAt,value:{count:1}});
        assert.equal(count.saved,true);
        const receipt=await uploadCatalog({account,scope,items:[{product_id:'200',title:'模拟商品'}],total:1,
          local,request:send,assertPage:async()=>{},silent:options.silent});
        assert.equal(receipt.status,'completed');
      }),
      ...opts
    });
  });
  const began=Date.now();
  const abort=new AbortController();
  const pending=Promise.all([launch('first',site),launch('second',site),launch('MY',other),
    launch('cached',site,{cached:async()=>({updatedAt:Date.now(),complete:true})}),
    launch('left',site,{signal:abort.signal}),launch('unauthorized',site,{authorized:async()=>false})]);
  abort.abort();
  await pending;
  assert.deepEqual(errors,[]);
  assert.ok(calls.slice(baseline).every(c=>c.at-began>=60000));
  assert.deepEqual(calls.filter(c=>c.path.startsWith('products/')).map(c=>c.path),
    ['products/preflight','products/begin','products/upload','products/complete']);
  assert.equal(loads.length,1);
  assert.ok(['first','second'].includes(loads[0].name));
  assert.equal(results.length,3);
  assert.ok(results.every(([, ,elapsed])=>elapsed>=60000));
  assert.ok(results.some(([label,reason])=>label==='MY'&&reason==='unconfirmed'));
  assert.deepEqual(storage[pendingKey],before);
  const confirmed=calls.length;
  assert.equal((await check(site)).skip,'synced_recently');
  assert.equal(calls.length,confirmed);
  const rows=(await f.db.query('SELECT shop_key, silent, completed_at FROM operations_product_runs')).rows;
  assert.equal(rows.length,1);
  assert.ok(rows[0].silent&&rows[0].completed_at&&rows[0].shop_key===key);
  assert.ok(!JSON.stringify(storage).includes(session.credential));
  t.diagnostic(JSON.stringify({timers:results,elapsedMs:loads[0].at-began,completed:rows.length,retainedOther:true}));
});
