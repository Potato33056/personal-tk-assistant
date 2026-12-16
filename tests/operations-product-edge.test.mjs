import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import test from 'node:test';
import {operationsShopKey} from '../src/operations-model.js';
import {uploadCatalog} from '../src/operations-product-sync.js';

const requires=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try {for (const name of ['pg','@electric-sql/pglite'])requires.resolve(name);}
catch (error) {if (error.code!=='MODULE_NOT_FOUND')throw error;skip='requires operations-service dependencies';}

const shop={origin:'https://seller-th.tiktok.com',sellerId:'9007199254740993211',
  bindingKey:'9007199254740993222TH',region:'TH',name:'模拟测试店'};
const site={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
const hour=3600000;
const item=(id,updated)=>({product_id:String(9007199254740993400n+BigInt(id)),title:'模拟商品 '+id,update_time:updated});

// Run the actual worker uploader against the authenticated PGlite service listener.
// Each browser gets independent storage, while clock and database are shared.
async function setup(t) {
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t);
  let now=Date.UTC(2026,11,15);
  const advance=ms=>{now+=ms;f.advance(ms);};
  const snapshot=async()=>(await f.db.query('SELECT product_id,removed FROM operations_products ORDER BY product_id')).rows;
  async function browser() {
    const id=randomUUID(),storage={},calls=[];
    let auth=await f.device(id);
    const local={
      get:async k=>({[k]:structuredClone(storage[k])}),
      set:async values=>Object.assign(storage,structuredClone(values)),
      remove:async k=>{delete storage[k];}
    };
    const send=async(path,input)=>{
      const {data,status}=await f.request('device/'+path,auth,input,[200,400,401,403,409]);
      if(status!==200)throw Object.assign(Error(data.error),{status});
      return data;
    };
    const firstPage=async total=>{
      const {sequence,productVersion}=await send('summary/start',{shop,observedAt:now,productVersion:1});
      assert.equal(productVersion,1);
      const scope={...site,sequence};
      assert.equal((await send('summary/finish',{...scope,group:'count',observedAt:now,value:{count:total}})).saved,true);
      return scope;
    };
    const sync=async(items,after=async()=>{})=>{
      const scope=await firstPage(items.length);
      return uploadCatalog({items,total:items.length,scope,local,
        account:['https://operations.invalid','local-fixture'],assertPage:async()=>{},now:()=>now,
        request:async (path,body)=>{
          calls.push({path,body});
          const result=await send(path,body);
          await after(path,body,result);
          return result;
        }});
    };
    return {sync,calls,firstPage,send,storage,login:async()=>{auth=await f.device(id);}};
  }
  const a=await browser(),b=await browser();
  await a.send('shops/bind',{shop});
  const catalog=async()=>(await f.request('products',await f.website(),{page:'products',tab:'all'})).data;
  return {a,b,advance,snapshot,catalog,restart:f.restart};
}

test('158: a second device opening a count-only round does not steal an in-flight product run or an old receipt',{skip},async t=>{
  const {a,b,advance,snapshot,restart}=await setup(t);
  const rows=[item(1,100),item(2,200)];
  const result=await a.sync(rows,async path=>{
    if(path==='products/upload') {
      const scope=await b.firstPage(2);
      const waiting=await b.send('products/begin',{...scope,total:2,supports_incremental:true});
      assert.equal(waiting.skip,'recent');
    }
  });
  assert.equal(result.status,'completed');
  const old=a.calls.find(call=>call.path==='products/complete').body;
  advance(20*hour+1);
  assert.equal((await b.sync([rows[1]])).status,'completed');
  await restart();
  assert.equal((await a.send('products/status',old)).status,'completed');
  await assert.rejects(b.send('products/status',old),{status:409});
  await assert.rejects(a.send('products/complete',old),{status:409});
  assert.deepEqual(await snapshot(),rows.map((p,i)=>({product_id:p.product_id,removed:i===0})));
});

test('158: lost final reply and a new credential cannot permanently strand a local pending receipt',{skip},async t=>{
  const {a,advance,snapshot,restart}=await setup(t);
  const rows=[item(1,100),item(2,200)];
  await assert.rejects(a.sync(rows,async path=>{
    if(path==='products/complete')throw Error('lost reply');
  }),/lost reply/);
  const old=a.calls.find(c=>c.path==='products/complete').body;
  assert.equal((await snapshot()).length,2);
  await restart();
  await assert.rejects(a.sync(rows,async path=>{
    if(path==='products/status')throw Error('lost receipt lookup');
  }),/lost receipt lookup/);
  assert.ok(JSON.stringify(a.storage).includes(old.sync_key),'retryable receipt lookup must preserve the original pending key');
  await a.login();
  await assert.rejects(a.send('products/status',old),{status:409});
  advance(20*hour+1);
  assert.equal((await a.sync([rows[1]])).status,'completed');
  const writes=a.calls.filter(c=>c.path==='products/complete');
  assert.equal(writes.length,2);
  assert.notEqual(writes[0].body.sync_key,writes[1].body.sync_key);
  assert.ok(JSON.stringify(a.storage).includes(old.sync_key),'old unconfirmed receipt remains available for review');
  assert.deepEqual(await snapshot(),rows.map((p,i)=>({product_id:p.product_id,removed:i===0})));
});

test('158: a new full read at the original deadline reconciles a lost receipt and publishes only its own changes',{skip},async t=>{
  const {a,advance,snapshot,restart}=await setup(t);
  const rows=[item(1,100),item(2,200)],next=[rows[0],item(3,300)];
  await assert.rejects(a.sync(rows,async path=>{
    if(path==='products/complete')throw Error('lost reply');
  }),/lost reply/);
  const previous=a.calls.at(-1).body;
  await restart();
  advance(20*hour);
  a.calls.length=0;
  const result=await a.sync(next);
  assert.deepEqual(a.calls.map(c=>c.path),['products/status','products/begin','products/upload','products/complete']);
  const [lookup,begin,upload,complete]=a.calls.map(c=>c.body);
  assert.equal(lookup.sync_key,previous.sync_key);
  assert.ok(begin.sequence>previous.sequence);
  assert.notEqual(upload.sync_key,previous.sync_key);
  assert.equal(upload.sync_key,complete.sync_key);
  assert.deepEqual(upload.items,[next[1]]);
  assert.deepEqual(complete.product_ids,next.map(p=>p.product_id));
  assert.deepEqual(result,{status:'completed',written:1,removed:1});
  assert.deepEqual(await snapshot(),[...rows,next[1]].map((p,i)=>({product_id:p.product_id,removed:i===1})));
  a.calls.length=0;
  assert.equal((await a.sync(next)).skip,'local_recent');
  assert.deepEqual(a.calls,[]);
});

test('158: recovering an archived receipt respects another device’s current interval',{skip},async t=>{
  const {a,b,advance,snapshot}=await setup(t);
  const rows=[item(1,100),item(2,200)];
  await assert.rejects(a.sync(rows,async path=>{
    if(path==='products/complete')throw Error('lost reply');
  }),/lost reply/);
  advance(20*hour);
  const next=[item(1,300)];
  await b.sync(next);
  advance(20*hour-1);
  a.calls.length=0;
  assert.equal((await a.sync(rows)).status,'completed');
  assert.deepEqual(a.calls.map(c=>c.path),['products/status']);
  assert.deepEqual(await snapshot(),rows.map((p,i)=>({product_id:p.product_id,removed:i===1})));
  advance(1);
  const latest=[item(2,400)];
  assert.equal((await a.sync(latest)).status,'completed');
  assert.deepEqual(await snapshot(),rows.map((p,i)=>({product_id:p.product_id,removed:i===0})));
});

test('158: losing batch one never publishes a partial catalog or replays its token after the one-hour wait',{skip},async t=>{
  const {a,advance,snapshot,restart,catalog}=await setup(t);
  const initial=[item(1,100),item(2,200)];
  await a.sync(initial);
  const before=await snapshot();
  advance(20*hour);
  const next=Array.from({length:201},(_,i)=>item(3+i,300+i));
  a.calls.length=0;
  await assert.rejects(a.sync(next,async path=>{
    if(path==='products/upload')throw Error('lost first batch');
  }),/lost first batch/);
  assert.deepEqual(a.calls.map(c=>c.path),['products/begin','products/upload']);
  const lost=a.calls[1].body;
  assert.equal(lost.items.length,200);
  await restart();
  assert.equal((await catalog()).sites[0].incomplete,true);
  assert.deepEqual(await snapshot(),before);
  a.calls.length=0;
  advance(hour-1);
  assert.equal((await a.sync(next)).skip,'local_recent');
  assert.deepEqual(a.calls.map(c=>c.path),['products/status']);
  assert.deepEqual(await snapshot(),before);
  a.calls.length=0;
  advance(1);
  next[0]={...next[0],title:'重新读取后的商品'};
  const ack=await a.sync(next);
  assert.deepEqual(ack,{status:'completed',written:201,removed:2});
  assert.deepEqual(a.calls.map(c=>c.path),['products/status','products/begin','products/upload','products/upload','products/complete']);
  const [lookup,begin,first,second,complete]=a.calls.map(c=>c.body);
  assert.equal(lookup.sync_key,lost.sync_key);
  assert.ok(begin.sequence>lost.sequence);
  assert.notEqual(first.sync_key,lost.sync_key);
  assert.equal(second.sync_key,first.sync_key);
  assert.equal(complete.sync_key,first.sync_key);
  assert.deepEqual([...first.items,...second.items],next);
  assert.deepEqual((await snapshot()).filter(x=>!x.removed).map(x=>x.product_id),next.map(p=>p.product_id));
  assert.equal((await catalog()).sites[0].incomplete,false);
});

test('158: a summary-only browser cannot use its count receipt to open a catalog upload',{skip},async t=>{
  const {a,snapshot}=await setup(t);
  const observedAt=Date.UTC(2026,11,15);
  for(const productVersion of [undefined,0,2,'1']){
    const start=await a.send('summary/start',{shop,observedAt,productVersion,financeVersion:1});
    assert.ok(start.sequence);
    assert.equal(start.productVersion,undefined);
    const scope={...site,sequence:start.sequence};
    const result=await a.send('summary/finish',{...scope,group:'count',observedAt,value:{count:2}});
    assert.equal(result.saved,true);
    await assert.rejects(a.send('products/begin',{...scope,total:2,productVersion:1}),{status:409});
  }
  assert.deepEqual(await snapshot(),[]);
});

test('158: a previously unseen ID older than the update watermark cannot falsely mark other rows removed',{skip},async t=>{
  const {a,advance,snapshot}=await setup(t);
  const rows=[item(1,100),item(2,200)];
  assert.equal((await a.sync(rows)).status,'completed');
  const before=await snapshot();
  advance(20*hour+1);
  const changed=[rows[1],item(3,50)];
  await assert.rejects(a.sync(changed),{status:400});
  assert.deepEqual(await snapshot(),before);
  advance(hour+1);
  assert.equal((await a.sync(changed)).status,'completed');
  assert.deepEqual(await snapshot(),[rows[0],...changed].map((p,i)=>({product_id:p.product_id,removed:i===0})));
});

test('159: cached badge check requires one exact site grant without affecting normal binding checks',{skip},async t=>{
  const {a,b}=await setup(t);
  const status=async(current=shop)=>a.send('shops/status',{shop:current,productSite:true});
  assert.deepEqual(await a.send('shops/status',{shop}),{bound:true});
  assert.deepEqual(await status(),{bound:true,productSite:false});
  await a.send('product-flags',{name:'risk_badges_enabled',enabled:true});
  assert.deepEqual(await status(),{bound:true,productSite:true});
  for(const patch of [{origin:'https://seller.tiktok.com'},{region:'US'},{sellerId:'111'}]){
    assert.deepEqual(await status({...shop,...patch}),{bound:true,productSite:false});
  }
  const second={...shop,bindingKey:'999TH'};
  await b.send('shops/bind',{shop:second});
  for(const current of [shop,second]){
    assert.deepEqual(await a.send('shops/status',{shop:current}),{bound:true});
    assert.deepEqual(await status(current),{bound:true,productSite:false});
    assert.equal((await a.send('products/risks',{key:site.key,bindingKey:current.bindingKey})).enabled,false);
  }
});

test('155/158: turning automatic sync off between upload and complete blocks the silent run even without another flag',{skip},async t=>{
  const {a,b,snapshot,catalog,advance}=await setup(t);
  const settings=enabled=>b.send('product-flags',{name:'product_auto_sync_enabled',enabled});
  await settings(true);
  const scope=await a.firstPage(1);
  const {sync_key}=await a.send('products/begin',{...scope,total:1,silent:true});
  assert.ok(sync_key);
  const product=item(1,100);
  await a.send('products/upload',{...scope,sync_key,silent:true,batch_no:1,items:[product]});
  assert.equal((await catalog()).sites[0].incomplete,true);
  await settings(false);
  const cancelled=await catalog();
  assert.equal(cancelled.sites[0].incomplete,false);
  assert.equal(cancelled.sites[0].completedAt,null);
  assert.equal(cancelled.synced,0);
  const response=await a.send('products/complete',{...scope,sync_key,product_ids:[product.product_id]})
    .catch(error=>{assert.ok([403,409].includes(error.status));return {};});
  assert.notEqual(response.status,'completed');
  assert.deepEqual(await snapshot(),[]);
  await settings(true);
  await assert.rejects(a.send('products/complete',{...scope,sync_key,silent:true,product_ids:[product.product_id]}),{status:409});
  await settings(false);
  assert.equal((await a.sync([product])).status,'completed');
  assert.deepEqual(await snapshot(),[{product_id:product.product_id,removed:false}]);
  const before=await catalog();
  advance(20*hour+1);
  await settings(true);
  const next=await a.firstPage(1);
  const started=await a.send('products/begin',{...next,total:1,silent:true});
  assert.ok(started.sync_key);
  assert.equal((await catalog()).sites[0].incomplete,true);
  await settings(false);
  assert.deepEqual(await catalog(),before);
});

test('157/158: real catalog service commits all 9,999 IDs and the next 10,000-count read leaves them intact',{skip},async t=>{
  const {a,advance,snapshot}=await setup(t);
  const rows=Array.from({length:9999},(_,i)=>item(i,100+i));
  const result=await a.sync(rows);
  assert.equal(result.status,'completed');
  assert.equal(result.written,9999);
  assert.equal(a.calls.filter(call=>call.path==='products/upload').length,50);
  const before=await snapshot();
  assert.deepEqual(before.map(row=>row.product_id),rows.map(row=>row.product_id));
  advance(20*hour+1);
  a.calls.length=0;
  assert.equal((await a.sync([...rows,item(9999,12100)])).skip,'too_many');
  assert.deepEqual(a.calls,[]);
  assert.deepEqual(await snapshot(),before);
});
