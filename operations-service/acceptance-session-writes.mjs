import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fixture} from './acceptance-fixture.mjs';
import {HEALTH_BATCH_SIZE,operationsShopKey} from '../src/operations-model.js';
import {depositRow,markRequest} from './web-money.js';

const day=86_400_000;
const shop={bindingKey:'9007199254740994134SG',sellerId:'9007199254740993234',name:'模拟延时店',
  region:'SG',origin:'https://seller-sg.tiktok.com'};
const key=operationsShopKey(shop);
const observedAt=Date.UTC(2026,11,15);

async function setup(t,options={}){
  let clock=observedAt;
  const f=await fixture(t,{...options,now:()=>clock});
  const id=randomUUID(),web=await f.website(),device=await f.device(id);
  const tx=f.db.transaction.bind(f.db);
  const query=f.db.query.bind(f.db);
  let duringRequest,expiring;
  // Pause only the initial login lookup. The delayed body reaches the
  // service after another request has already changed the login.
  t.mock.method(f.db,'query',async (...args)=>{
    const result=await query(...args);
    if(duringRequest&&/FROM operations_(sessions|devices) WHERE digest/.test(args[0])){
      const run=duringRequest;
      duringRequest=null;
      await run();
    }
    return result;
  });
  t.mock.method(f.db,'transaction',fn=>tx(scope=>fn({
    async query(...args){
      const result=await scope.query(...args);
      if(expiring&&args[0].includes(expiring.sql)&&--expiring.remaining===0){
        expiring=null;
        clock+=8*day;
      }
      return result;
    }
  })));
  const late=async(route,headers,input,change)=>{
    duringRequest=change;
    const result=await f.request(route,headers,input,[200,401]);
    assert.equal(duringRequest,null,route);
    assert.equal(result.status,401,route);
    assert.deepEqual(Object.keys(result.data),['error']);
  };
  // Roll the test clock back only after the transaction has settled so an
  // independent control read can inspect the database with the same fixture.
  const expires=async(route,headers,input,sql,remaining=1)=>{
    expiring={sql,remaining};
    try{
      const result=await f.request(route,headers,input,[200,401]);
      assert.equal(expiring,null,route+' did not reach its write');
      assert.equal(result.status,401,route);
      assert.deepEqual(Object.keys(result.data),['error']);
    } finally {
      clock=observedAt;
      expiring=null;
    }
  };
  const send=async(route,input)=>(await f.request('device/'+route,device,input)).data;
  const overview=async()=>(await f.request('overview',web)).data;
  const state=async sql=>(await query(sql)).rows;
  return {...f,id,web,original:device,send,overview,late,expires,state};
}

test('03/04/85: a new login cannot inherit a delayed binding from the previous device session',async t=>{
  const f=await setup(t);
  let current;
  await f.late('device/shops/bind',f.original,{shop},async()=>{current=await f.device(f.id);});
  assert.deepEqual((await f.overview()).shops,[]);
  assert.equal((await f.request('device/shops/bind',current,{shop})).data.shop.key,key);
  assert.equal((await f.overview()).shops.length,1);
});

test('38/83: neither website nor plugin can turn off statistics after logout',async t=>{
  const f=await setup(t);
  const other=await f.website();
  await f.send('health',{enabled:true});
  await f.late('health',f.web,{enabled:false},()=>f.request('logout',f.web,{}));
  assert.deepEqual(await f.send('health'),{healthEnabled:true,autoSyncVersion:1});
  await f.late('device/health',f.original,{enabled:false},()=>f.request('device/logout',f.original,{}));
  assert.equal((await f.request('overview',other)).data.healthEnabled,true);
  assert.equal((await f.request('health',other,{enabled:false})).data.healthEnabled,false);
});

test('04/84/85: an expired bind or rename leaves the grant, site and name untouched',async t=>{
  const f=await setup(t);
  const bind=data=>f.expires('device/shops/bind',f.original,{shop:data},'INSERT INTO operations_shops');
  await bind(shop);
  assert.deepEqual(await f.state('SELECT binding_key FROM operations_bindings'),[]);
  assert.deepEqual((await f.overview()).shops,[]);
  await f.send('shops/bind',{shop});
  const before=await f.overview();
  await bind({...shop,name:'过期改名'});
  assert.deepEqual(await f.overview(),before);
});

test('38/43/155: expiring switches cannot cancel existing work or flip the current settings',async t=>{
  const f=await setup(t);
  await f.send('shops/bind',{shop});
  await f.send('health',{enabled:true});
  await f.send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const before=await f.send('product-flags');
  const started=await f.send('sync/start',{shop,force:true,batchSize:HEALTH_BATCH_SIZE});
  assert.ok(started.batchId);
  const health=()=>f.state('SELECT sync_device,sync_batch,sync_sequence FROM operations_shops');
  const pending=await health();
  assert.ok(pending[0].sync_device);
  for(const [route,user] of [['health',f.web],['device/health',f.original]]){
    await f.expires(route,user,{enabled:false},'UPDATE operations_shops SET sync_device');
    assert.deepEqual(await f.send('health'),{healthEnabled:true,autoSyncVersion:1});
    assert.deepEqual(await health(),pending);
  }
  for(const name of ['risk_badges_enabled','product_auto_sync_enabled']){
    await f.expires('device/product-flags',f.original,{name,enabled:!before[name]},'UPDATE operations_owner SET');
    assert.deepEqual(await f.send('product-flags'),before);
  }
});

test('84/169/170: late word imports, additions and removals cannot alter the personal library',async t=>{
  const f=await setup(t);
  const term={keyword:'模拟旧词'};
  const read=async()=>(await f.request('products',f.web,{page:'keywords',audience:'self'})).data;
  await f.expires('keywords/add',f.web,term,'INSERT INTO operations_keywords');
  await f.expires('keywords/import',f.web,{rows:[term,{keyword:'模拟新词'}]},'INSERT INTO operations_keywords');
  assert.equal((await read()).total,0);
  await f.request('keywords/add',f.web,term);
  const before=await read();
  assert.equal(before.total,1);
  await f.expires('keywords/remove',f.web,{id:before.visible[0].id},'UPDATE operations_keywords');
  assert.deepEqual(await read(),before);
});

test('176: expiry during a selection favorite write leaves both sites at the old revision',async t=>{
  const f=await setup(t,{origin:'http://127.0.0.1:18442',selectionSamples:true});
  const first={site:'TH',id:'demo-03',marked:true,revision:0};
  const route='selection/favorite';
  const list=()=>f.state('SELECT site,item,marked,revision FROM operations_sample_favorites ORDER BY site');
  await f.request(route,f.web,{...first,site:'US'});
  const before=await list();
  for(const sql of ['INSERT INTO operations_sample_favorites','UPDATE operations_sample_favorites']){
    await f.expires(route,f.web,first,sql);
    assert.deepEqual(await list(),before);
  }
  await f.request(route,f.web,first);
  const marked=await list();
  const undo={...first,marked:false,revision:1};
  await f.expires(route,f.web,undo,'UPDATE operations_sample_favorites');
  await f.late(route,f.web,undo,()=>f.request('logout',f.web,{}));
  assert.deepEqual(await list(),marked);
  const fresh=await f.website();
  const result=await f.request(route,fresh,undo);
  assert.equal(result.data.revision,2);
  assert.deepEqual(await list(),[{site:'TH',item:first.id,marked:false,revision:2},...before]);
});

test('85/175/176: a replaced or expired plugin session cannot change a website favorite',async t=>{
  const f=await setup(t,{origin:'http://127.0.0.1:18442',selectionSamples:true,selectionEmbed:true});
  const before={site:'JP',id:'demo-08',revision:0,marked:true};
  const route='device/selection/favorite';
  const read=async()=>(await f.request('selection/list',f.web,{site:before.site})).data.items.find(r=>r.id===before.id);
  for(const sql of ['INSERT INTO operations_sample_favorites','UPDATE operations_sample_favorites']){
    await f.expires(route,f.original,before,sql);
    assert.equal((await read()).revision,0);
  }
  await f.request('selection/favorite',f.web,before);
  const after={...before,revision:1,marked:false};
  await f.request(route,f.original,before,409);
  await f.expires(route,f.original,after,'UPDATE operations_sample_favorites');
  await f.late(route,f.original,after,()=>f.device(f.id));
  assert.equal((await read()).marked,true);
  assert.equal((await read()).revision,1);
  const fresh=await f.device(f.id);
  await f.request(route,fresh,after);
  assert.equal((await read()).marked,false);
  assert.equal((await read()).revision,2);
});

test('128/129/156/158: late product batches preserve count, sequence and the pending reservation',async t=>{
  const f=await setup(t);
  await f.send('shops/bind',{shop});
  const expires=(route,input,sql)=>f.expires('device/'+route,f.original,input,sql);
  const start={shop,observedAt,productVersion:1};
  const summary=()=>f.state('SELECT summary,summary_request FROM operations_shops');
  const initial=await summary();
  await expires('summary/start',start,'UPDATE operations_shops SET summary_request');
  assert.deepEqual(await summary(),initial);
  const {sequence}=await f.send('summary/start',start);
  const count={key,sequence,observedAt,group:'count',value:{count:1}};
  const reserved=await summary();
  await expires('summary/finish',count,'UPDATE operations_shops SET summary =');
  assert.deepEqual(await summary(),reserved);
  assert.deepEqual(await f.send('summary/finish',count),{saved:true});
  await f.send('product-flags',{name:'product_auto_sync_enabled',enabled:true});
  const task={key,bindingKey:shop.bindingKey,sequence,total:1,supports_incremental:true,silent:true};
  const runs=()=>f.state('SELECT * FROM operations_product_runs');
  const batches=()=>f.state('SELECT * FROM operations_product_batches');
  await expires('products/begin',task,'INSERT INTO operations_product_runs');
  assert.deepEqual(await runs(),[]);
  const run={...task,...await f.send('products/begin',task)};
  const active=await runs();
  await expires('product-flags',{name:'product_auto_sync_enabled',enabled:false},'UPDATE operations_product_runs SET cancelled');
  assert.deepEqual(await runs(),active);
  const item={product_id:'9007199254740993129',title:'模拟商品',sku_count:1,category_id:'123456',
    category_name:'示例',min_price:'8',max_price:'10',product_status:1,create_time:100,update_time:101};
  const batch={...run,items:[item],batch_no:1};
  await expires('products/upload',batch,'INSERT INTO operations_product_batches');
  assert.deepEqual(await batches(),[]);
  assert.equal((await f.send('products/upload',batch)).written,1);
  const finish={...run,product_ids:[item.product_id]};
  const previous=[await runs(),await batches()];
  await expires('products/complete',finish,'UPDATE operations_product_runs SET');
  assert.deepEqual([await runs(),await batches()],previous);
  assert.deepEqual(await f.state('SELECT product_id FROM operations_products'),[]);
  assert.equal((await f.send('products/status',run)).status,'incomplete');
  const receipt=await f.send('products/complete',finish);
  assert.equal(receipt.status,'completed');
  assert.deepEqual(await f.send('products/status',run),receipt);
});

test('84/141: expiry after a mark or undo leaves its version, ledger and the other site intact',async t=>{
  const f=await setup(t,{origin:'http://127.0.0.1:18461'});
  const other={...shop,bindingKey:'9007199254740994199MY',region:'MY',origin:'https://seller-my.tiktok.com'};
  const web=await f.website();
  const ledger={deposit:{observedAt,value:{deposit_currency:'USD',deposit_balance:'15.0000',
    deposit_account:{opened:true,available_balance:'15.0000'},deposit_flows:[],deposit_refunds:[]}}};
  for(const site of [shop,other]){
    await f.send('shops/bind',{shop:site});
    await f.db.query('UPDATE operations_shops SET summary=$1 WHERE shop_key=$2',[JSON.stringify(ledger),operationsShopKey(site)]);
  }
  const state=()=>f.state('SELECT shop_key,summary,deposit_mark_revision,deposit_mark_at FROM operations_shops ORDER BY shop_key');
  const initial=await state();
  for(const marked of [true,false]){
    const before=await state();
    const shops=(await f.overview()).shops;
    const edit=markRequest(depositRow(shops.find(s=>s.key===key)));
    assert.equal(edit.marked,marked);
    await f.expires('finance/mark',f.web,edit,'UPDATE operations_shops SET deposit_mark_at');
    assert.deepEqual(await state(),before);
    assert.deepEqual((await f.request('overview',web)).data.shops,shops);
    const result=(await f.request('finance/mark',web,edit)).data;
    assert.equal(result.revision,marked?1:2);
    assert.equal(result.markedAt,marked?observedAt:null);
  }
  for(const entry of await state()){
    assert.deepEqual(entry.summary,ledger);
    if(entry.shop_key!==key)assert.deepEqual(entry,initial.find(row=>row.shop_key===entry.shop_key));
  }
});

test('84/194/198: expiry during a single edit or the last profile in a batch leaves all revisions unchanged',async t=>{
  const f=await setup(t,{origin:'http://127.0.0.1:18440',publishSamples:true});
  const web=await f.website();
  const list=async()=> (await f.request('publishing/accounts',web)).data;
  const before=await list();
  const targets=before.accounts.slice(0,3).map(({key,revision})=>({key,revision}));
  const single={action:'edit',targets:targets.slice(0,1),country:'JP',tags:['本机'],note:'测试备注'};
  const batch={action:'tags',targets,tags:['复核']};
  for(const input of [single,batch,{action:'country',targets,country:'JP'}]){
    await f.expires('publishing/labels',f.web,input,'UPDATE operations_publish_samples SET label',input.targets.length);
    assert.deepEqual(await list(),before);
  }
  const result=(await f.request('publishing/labels',web,batch)).data;
  assert.deepEqual(result.saved,targets.map(({key,revision})=>({key,revision:revision+1})));
  const after=await list();
  assert.ok(after.accounts.slice(0,3).every(row=>row.tags.includes('复核')));
  assert.deepEqual(after.accounts.slice(3),before.accounts.slice(3));
  assert.deepEqual(after.available,before.available);
});

test('84/194/197/203: a late publishing operation preserves the original schedule, post and connection',async t=>{
  const f=await setup(t,{origin:'http://127.0.0.1:18440',publishSamples:true});
  const other=await f.website();
  const send=async (route,input)=>(await f.request('publishing/'+route,other,input)).data;
  const expires=(route,input,sql)=>f.expires('publishing/'+route,f.web,input,sql);
  const before=await send('accounts');
  const account='sample-orbit-th',revision=0,durationMs=4000;
  // expires() advances eight days. Keep the schedule in the future so the
  // in-transaction expiry check runs before the separate due-time conflict.
  const schedule={key:randomUUID(),account,revision,durationMs,zone:'TH',
    value:'2026-12-24T07:00',instant:observedAt+9*day};
  await expires('times',schedule,'INSERT INTO operations_publish_time_samples');
  assert.deepEqual((await send('times')).items,[]);
  assert.equal((await send('times',{key:schedule.key,id:schedule.key,review:true})).state,'notApplied');
  const created=await send('times',{...schedule,key:randomUUID()});
  const cancel={key:created.key,id:randomUUID(),cancel:true};
  await expires('times',cancel,'INSERT INTO operations_publish_time_checks');
  assert.equal((await send('times',{key:cancel.key,id:cancel.id,review:true})).state,'notApplied');
  const times=await send('times');
  assert.deepEqual(times.items.map(row=>row.key),[created.key]);
  const direct={id:randomUUID(),action:'direct',account,revision,source:'generated',item:'g-bag',durationMs,ai:true};
  for(const input of [direct,{...direct,id:randomUUID(),action:'inbox',ai:null}]){
    await expires('receipts',input,"SET state='recorded'");
    assert.equal((await send('receipts',{action:'review',id:input.id})).state,'notApplied');
  }
  assert.deepEqual((await send('records')).local,[]);
  const {post}=await send('receipts',{...direct,id:randomUUID()});
  const remove={action:'remove',id:randomUUID(),target:post.id,publishId:post.publishId};
  await expires('receipts',remove,"SET state='removed'");
  assert.equal((await send('receipts',{action:'review',id:remove.id})).state,'notApplied');
  await expires('connection',{key:account,action:'disconnect',revision},'SET connected=');
  assert.deepEqual(await send('accounts'),before);
  assert.deepEqual(await send('times'),times);
  assert.deepEqual((await send('records')).local,[post]);
});

test('04/41/45: expiry rolls back a site link even when an ignored shop skips the read',async t=>{
  const f=await setup(t);
  const other={...shop,bindingKey:'9007199254740994199MY',region:'MY',origin:'https://seller-my.tiktok.com'};
  await f.send('shops/bind',{shop});
  await f.send('shops/bind',{shop:other});
  await f.send('health',{enabled:true});
  await f.send('shops/ignore',{keys:[key],ignored:true});
  const before=await f.overview();
  const input={shop:{...shop,bindingKey:other.bindingKey}};
  await f.expires('device/sync/start',f.original,input,'UPDATE operations_bindings SET revision');
  assert.deepEqual(await f.overview(),before);
  assert.deepEqual(await f.send('sync/start',{shop}),{skipped:'ignored'});
});
