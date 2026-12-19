import assert from 'node:assert/strict';
import test from 'node:test';
import {healthSyncBatches, operationsShopKey} from '../src/operations-model.js';
import {createPenaltyFlow} from '../src/operations-penalty-flow.js';
import {fixture} from './acceptance-fixture.mjs';
import {productPage} from './product-risk.mjs';
import {penaltyLookup,penaltyNavigation} from './web-product-model.js';

const origin='http://127.0.0.1:18441';
const shop={sellerId:'9007199254740993101',bindingKey:'9007199254740994101SG',region:'SG',
  name:'模拟店',origin:'https://seller-sg.tiktok.com'};
const sister={...shop,region:'MY',origin:'https://seller-my.tiktok.com'};
const key=operationsShopKey(shop);
const [a,b,c]=['9007199254740993100','9007199254740993101','9007199254740993102'];
const [one,two,other]=['9800000000000000001','9800000000000000002','9800000000000000003'];
const row=(record_id,product_id)=>({record_id,product_id});
const product=(product_id,product_name)=>({product_id,product_name});
const reply=(record_id,...products)=>JSON.stringify({code:0,data:{detail:{record_id,
  dynamic_expression:{product_modules:[{product_expressions:products}]}}}});
const sample={key,bindingKey:shop.bindingKey,missing:{query_gap_ms:1000,
  records:[row(a,one),row(a,two),row(a,one),row(b,one),row(c,other)]},replies:{
    [a]:reply(a,product(one,'旧款 茶杯'),product(two,'托盘'),product(other,'未列出')),
    [b]:reply(b,product(one,'新款 茶杯')),[c]:reply(c,product(other,'缺少工单'))}};
const snapshot={violations:{complete:true,total:2,records:[{record_id:a,reason:'模拟一'},{record_id:b,reason:'模拟二'}]},
  reviews:{complete:true,total:0,records:[]},score:{complete:true,value:80},stats:{complete:true,value:{total_count:0}}};

async function setup(t,options={}) {
  const f=await fixture(t,{origin,penaltySamples:[sample],...options});
  const device=await f.device(),web=await f.website(),otherDevice=await f.device();
  const send=async(path,input,status=200,from=device)=>(await f.request('device/'+path,from,input,status)).data;
  await send('shops/bind',{shop});
  await send('shops/bind',{shop:sister});
  await send('health',{enabled:true});
  const save=async(s=shop,snap=snapshot)=>{
    f.advance(1000);
    const {sequence}=await send('sync/start',{shop:s,force:true});
    assert.ok(sequence);
    const input={key:operationsShopKey(s),sequence,snapshot:snap};
    const result=await send('sync/finish',input);
    assert.equal(result.saved,true);
    return {job:result.penaltySample,key:input.key,sequence,saved:true,rateLimited:false};
  };
  const website=async()=>(await f.request('overview',web)).data;
  const connection={origin,username:'local-fixture',credential:device.authorization.slice(7)};
  const calls=[],journal=new Map();
  const flow=({transport=send,storedSession=async()=>connection,sleep=async()=>{}}={})=>createPenaltyFlow({
    storedSession,sleep,now:()=>Date.UTC(2026,11,15),local:{get:async k=>({[k]:journal.get(k)}),set:async data=>{
      for(const [k,v] of Object.entries(data))journal.set(k,structuredClone(v));
    }},request:async(_,path,input)=>{
      calls.push(path.split('?')[0]);
      return transport(path,input);
    }
  });
  return {f,device,otherDevice,web,send,save,website,connection,calls,journal,flow};
}
const bound={shop,assertPage:async()=>{},assertCurrent:async()=>assert.fail('no new merchant requests')};
const scope={seller_key:shop.bindingKey,shop_id:shop.sellerId,region_code:shop.region};
const missing=({job,sequence},s=scope)=>'penalty/missing?'+new URLSearchParams({...s,job,sequence});
const query=({job,sequence},record_id=a)=>({job,sequence,record_id,view_source:0});
const upload=({job,sequence},items)=>({job,sequence,...scope,items});

function expireDuring(t,f,statement,after=1){
  const original=f.db.transaction.bind(f.db),jump=8*86400000;
  let advanced=false;
  t.mock.method(f.db,'transaction',fn=>original(tx=>fn({async query(...args){
    const result=await tx.query(...args);
    if(!advanced&&args[0].includes(statement)&&--after===0){advanced=true;f.advance(jump);}
    return result;
  }})));
  return ()=>{
    assert.equal(advanced,true);
    // Restore the fixture's clock only to observe state and try a valid control.
    f.advance(-jump);
  };
}

for(const stage of ['missing','query','details']){
  test('73/125/163/172: expired device during '+stage+' does not consume a ticket or commit partial media',async t=>{
    const {f,send,save,website}=await setup(t);
    const job=await save();
    const items=[{product_id:one,title:'旧款 茶杯',image_url:null},{product_id:two,title:'托盘',image_url:null}];
    if(stage!=='missing')await send(missing(job));
    if(stage==='details'){
      await send('penalty/query',query(job));
      await send('penalty/query',query(job,b));
    }
    const old={title:'既有比对',level:'medium',penalty_details:[{key,product_id:one,record_id:b,title:'既有单据'}]};
    await f.db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',[key,one,JSON.stringify(old)]);
    const next=stage==='details'?'INSERT INTO operations_product_evidence':'FOR UPDATE OF s,b';
    const route=stage==='missing'?missing(job):'penalty/'+stage;
    const input=stage==='details'?upload(job,items):stage==='query'?query(job):undefined;
    const restore=expireDuring(t,f,next);
    const out=await send(route,input,401);
    assert.deepEqual(Object.keys(out),['error']);
    restore();
    const stored=async()=>(await f.db.query('SELECT evidence FROM operations_product_evidence WHERE shop_key=$1 ORDER BY product_id',[key])).rows;
    assert.deepEqual(await stored(),[{evidence:old}]);
    if(stage==='missing')await send('penalty/query',query(job),409);
    const control=await send(route,input);
    if(stage==='details'){
      assert.equal(control.data.written,2);
      const records=await stored();
      assert.equal(records.length,2);
      assert.equal(records[0].evidence.title,old.title);
      assert.equal(records[0].evidence.penalty_details.length,2);
      await send(route,input,409);
    }
    const shops=(await website()).shops;
    assert.equal(shops.find(s=>s.key===key).snapshot.violations.records.length,2);
    assert.equal(shops.find(s=>s.key!==key).penaltyProducts,undefined);
  });
}

test('73: expiry at the end of a multi-product upload rolls back both items and keeps the original pending ID',async t=>{
  const {f,save,flow,send,connection,journal,calls}=await setup(t);
  const job=await save();
  const restore=expireDuring(t,f,'INSERT INTO operations_product_evidence',2);
  const p=flow({transport:async(path,input)=>{
    if(path!=='penalty/details')return send(path,input);
    const res=await f.request('device/'+path,{authorization:'Bearer '+connection.credential},input,[200,401]);
    if(res.status===401)throw Object.assign(new Error(res.data.error),{status:401});
    return res.data;
  }});
  const result=await p.after(connection,bound,job);
  restore();
  assert.equal(result.reason,'unconfirmed');
  const pending=[...journal.values()][0].pending;
  assert.ok(pending.id);
  assert.equal(result.pendingId,pending.id);
  assert.equal((await f.db.query('SELECT 1 FROM operations_product_evidence')).rows.length,0);
  const before=calls.length;
  const next=await flow().after(connection,bound,await save());
  assert.equal(next.reason,'unconfirmed');
  assert.equal(next.pendingId,pending.id);
  assert.equal(calls.length,before);
});

test('73/75: the completed last batch alone offers a penalty lookup exactly once',async t=>{
  const {send,connection,flow}=await setup(t);
  const {sequence,batchId}=await send('sync/start',{shop,force:true,batchSize:200});
  const data=structuredClone(snapshot);
  data.reviews.records=Array.from({length:200},(_,i)=>({review_id:'r-'+i,star_level:2}));
  data.reviews.total=200;
  const batches=healthSyncBatches(data);
  const submit=i=>send('sync/batch',{...batches[i],sequence,batchId,key});
  assert.deepEqual(await submit(0),{received:1,saved:false});
  assert.deepEqual(await submit(0),{received:1,saved:false});
  const result=await submit(1);
  assert.equal(result.saved,true);
  assert.ok(result.penaltySample);
  assert.deepEqual(await submit(1),{received:2,saved:true});
  const receipt=await flow().after(connection,bound,{job:result.penaltySample,key,sequence,saved:true,rateLimited:false});
  assert.equal(receipt.written,2);
});

test('73: confirmed list after a saved sync, one product under two tickets, no cross-site or device media',async t=>{
  const {f,send,save,website,connection,calls,journal,flow}=await setup(t);
  const p=flow();
  const second=await save(sister);
  assert.equal(second.job,undefined);
  const first=await save();
  assert.ok(first.job);
  const result=await p.after(connection,bound,first);
  assert.equal(result.status,'done');
  assert.deepEqual([result.queried,result.found,result.written,result.failed],[2,2,2,0]);
  assert.deepEqual(calls,['penalty/missing','penalty/query','penalty/query','penalty/details']);
  const web=await website();
  assert.equal(web.shops.find(s=>s.key!==key).penaltyProducts,undefined);
  const links=web.shops.find(s=>s.key===key).penaltyProducts;
  assert.deepEqual(links.map(p=>[p.record_id,p.product_id,p.title]).sort(),
    [[a,one,'旧款 茶杯'],[a,two,'托盘'],[b,one,'新款 茶杯']].sort());
  assert.doesNotMatch(JSON.stringify(web),/未列出|缺少工单/);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/旧款|托盘|新款|penaltyProducts|penaltySample/);
  const products=await productPage(f.db,{page:'products',penalized:'1',include:'1'});
  assert.equal(products.total,2);
  assert.ok(products.visible.every(p=>p.removed===null&&p.level===null&&!p.catalog));
  assert.equal((await productPage(f.db,{page:'products',penalized:'1'})).total,0);
  const repeated=await p.after(connection,bound,await save());
  assert.equal(repeated.reason,'all_recent');
  assert.equal(calls.at(-1),'penalty/missing');
  assert.equal(calls.filter(c=>c==='penalty/details').length,1);
  assert.doesNotMatch(JSON.stringify([...journal]),/旧款|托盘|新款|credential/);
  await f.restart();
  assert.deepEqual((await website()).shops.find(s=>s.key===key).penaltyProducts,links);
});

test('163: confirmed ticket and product pairs are visible before media or the first catalog, once per product',async t=>{
  const {f,save,website,web,send,connection,flow,calls}=await setup(t);
  const page=async(extra={})=>(await f.request('products',web,{page:'products',penalized:'1',include:'1',...extra})).data;
  assert.equal((await page()).total,0);
  await save(sister);
  const job=await save();
  const first=await page();
  assert.equal(first.total,2);
  assert.deepEqual(first.visible.map(p=>p.product_id).sort(),[one,two]);
  assert.equal((await page({shop:operationsShopKey(sister)})).total,0);
  assert.equal((await page({include:''})).total,0);
  assert.equal((await page({tab:'all'})).total,0);
  assert.ok(first.visible.every(p=>p.key===key && p.removed===null && !p.catalog && p.level===null &&
    p.detected_at===null && !p.title && !p.image_url && p.penalty.record_id===a && p.penalty.reason==='模拟一'));
  assert.deepEqual([first.totals.live,first.totals.removed,first.totals.detected],[null,null,null]);
  const site=async()=>(await website()).shops.find(s=>s.key===key);
  const before=await site();
  assert.deepEqual(penaltyNavigation(before,first.visible[0]),{record:a,searchable:true});
  const links=penaltyLookup(before).byRecord;
  assert.deepEqual(links.get(a).map(p=>p.product_id).sort(),[one,two]);
  assert.deepEqual(links.get(b).map(p=>p.product_id),[one]);
  assert.ok(!links.has(c));
  assert.doesNotMatch(JSON.stringify(await send('overview')),/penaltyReferences|penaltyProducts|9800000000000000001/);
  assert.deepEqual(calls,[]);
  await flow().after(connection,bound,job);
  const after=penaltyLookup(await site()).byRecord;
  assert.deepEqual(after.get(a).map(p=>p.title).sort(),['托盘','旧款 茶杯'].sort());
  assert.deepEqual(after.get(b).map(p=>p.title),['新款 茶杯']);
  assert.equal((await page()).total,2);
});

test('163: only the current verified grant and unique tickets can contribute references without media',async t=>{
  const {f,save,website,web,send}=await setup(t);
  const page=async()=>(await f.request('products',web,{page:'products',penalized:'1',include:'1'})).data;
  // The current device rejects duplicates. Reproduce an older stored snapshot.
  const legacy={violations:{attempt:'complete',complete:true,total:2,records:[{record_id:a},{record_id:a}]}};
  await f.db.query('UPDATE operations_shops SET snapshot=$1 WHERE shop_key=$2',[JSON.stringify(legacy),key]);
  assert.equal((await page()).total,0);
  await save();
  assert.equal((await page()).total,2);
  await f.restart();
  assert.equal((await page()).total,2);
  await save(shop,{...snapshot,violations:{complete:true,total:1,records:[{record_id:b}]}});
  const last=await page();
  assert.deepEqual(last.visible.map(p=>[p.product_id,p.penalty.record_id]),[[one,b]]);
  assert.equal(penaltyLookup((await website()).shops.find(s=>s.key===key)).byRecord.size,1);
  await send('shops/bind',{shop:{...shop,bindingKey:'9111111111111111111SG'}});
  assert.equal((await page()).total,0);
});

test('73: scope, payload, new sync, ignore and health changes fence delayed receipts',async t=>{
  const {f,otherDevice,send,save,website,web}=await setup(t);
  const job=await save();
  await send(missing(job),undefined,409,otherDevice);
  await send(missing(job,{...scope,region_code:'MY'}),undefined,409);
  await send(missing(job)+'&sequence=2',undefined,400);
  await send('penalty/query',query(job),409);
  const plan=await send(missing(job));
  assert.ok(plan.records.every(r=>r.record_id!==c));
  await send('penalty/query',query(job,c),409);
  await send('penalty/query',query(job));
  const item={product_id:one,title:'旧款 茶杯',image_url:null};
  await send('penalty/details',upload(job,[{...item,title:'冒用标题'}]),409);
  await send('penalty/details',upload(job,[{...item,product_id:other}]),409);
  await send('penalty/details',upload(job,[{...item,account:'x'}]),400);
  await send('penalty/details',upload(job,[item]),409,otherDevice);
  const fresh=await save();
  await send('penalty/details',upload(job,[item]),409);
  await send('shops/ignore',{keys:[key],ignored:true});
  await send('shops/ignore',{keys:[key],ignored:false});
  await send(missing(fresh),undefined,409);
  const changed=await save();
  await send('health',{enabled:false});
  await send('health',{enabled:true});
  await send(missing(changed),undefined,409);
  const shelved=await save();
  await send(missing(shelved));
  const {bindingKey,revision}=(await website()).bindings[0];
  await f.request('shops/shelve',web,{bindingKey,revision,shelved:true});
  await send('penalty/query',query(shelved),409);
  await f.request('shops/shelve',web,{bindingKey,revision:revision+1,shelved:false});
  const unopened=await save();
  await f.request('shops/shelve',web,{bindingKey,revision:revision+2,shelved:true});
  await f.request('shops/shelve',web,{bindingKey,revision:revision+3,shelved:false});
  await send(missing(unopened),undefined,409);
  assert.ok((await website()).shops.every(s=>!s.penaltyProducts));
});
test('73: accepted media belongs to the original ticket, no unsafe hosts or changed pages',async t=>{
  const link='https://p16.tiktokcdn.com/img/mock-cup.jpg';
  const unsafe='https://p16.tiktokcdn.com.invalid/tracking';
  const media=(id,name,url)=>({...product(id,name),product_image_urls:[url]});
  const records=[null,row(a,one),row(b,one),row(b,two)];
  const withImages={...sample,missing:{records},replies:{
    [a]:reply(a,media(one,'原商品',link)),
    [b]:reply(b,product(one,'改名后'),media(two,'其他商品',unsafe))}};
  const {calls,flow,save,connection,website,f}=await setup(t,{penaltySamples:[null,withImages]});
  const job=await save();
  const changed={...bound,assertPage:async()=>{throw new Error('changed page');}};
  assert.equal((await flow().after(connection,changed,job)).reason,'account_changed');
  assert.deepEqual(calls,[]);
  assert.equal((await flow().after(connection,bound,job)).written,2);
  const web=await website();
  const details=web.shops.find(s=>s.key===key).penaltyProducts;
  assert.deepEqual(details.map(p=>[p.record_id,p.product_id,p.title,p.image_url]).sort(),
    [[a,one,'原商品',link],[b,one,'改名后',null],[b,two,'其他商品',null]].sort());
  const {rows}=await f.db.query('SELECT evidence FROM operations_product_evidence WHERE shop_key=$1',[key]);
  assert.doesNotMatch(JSON.stringify([web,rows]),/tracking|\.com\.invalid/);
});
test('73: incomplete, over-limit, changed identity and missing receipts never trigger blind replay',async t=>{
  const {send,save,flow,connection,calls,journal}=await setup(t);
  const partial=await save(shop,{...snapshot,violations:{complete:false,records:[],error:'模拟截断'}});
  assert.equal(partial.job,undefined);
  const first=await save();
  await flow().after({...connection,origin:'https://operations.invalid'},bound,first);
  await flow().after(connection,bound,{...first,rateLimited:true});
  await flow().after(connection,bound,{...first,saved:false});
  await flow().after(connection,{...bound,shop:sister},first);
  assert.equal((await flow({storedSession:async()=>null}).after(connection,bound,first)).reason,'account_changed');
  assert.deepEqual(calls,[]);
  const p=flow({transport:async(path,input)=>{
    const result=await send(path,input);
    if(path==='penalty/details')throw new Error('模拟回执丢失');
    return result;
  }});
  assert.equal((await p.after(connection,bound,first)).reason,'unconfirmed');
  const before=calls.length;
  const retry=await flow().after(connection,bound,await save());
  assert.equal(retry.reason,'unconfirmed');
  assert.equal(calls.length,before);
  assert.ok([...journal.values()][0].pending.id);
});
test('73: skip recent items before applying the request limit, including on a later page',async t=>{
  const capped={...sample,missing:{records:[row(a,two),row(b,one)],query_limit:1}};
  const {flow,connection,save,send,website}=await setup(t,{penaltySamples:[capped]});
  const p=flow();
  const first=await p.after(connection,bound,await save());
  assert.equal(first.queried,1);
  assert.equal(first.written,1);
  const second=await p.after(connection,bound,await save());
  assert.equal(second.queried,1);
  assert.equal(second.written,1);
  assert.equal((await p.after(connection,bound,await save())).reason,'all_recent');
  const links=(await website()).shops.find(s=>s.key===key).penaltyProducts;
  assert.deepEqual(links.map(x=>[x.record_id,x.product_id]).sort(),[[a,two],[b,one]]);
  const fresh=await save();
  await send(missing(fresh));
  await send('penalty/query',query(fresh,b));
  await send('penalty/query',query(fresh,a),409);
});
test('73: a newer health read waits for the in-flight batch, yields before the next request and pauses one second',async t=>{
  const {flow,connection,save,calls}=await setup(t);
  const waiting=Promise.withResolvers(),release=Promise.withResolvers(),delays=[];
  const p=flow({sleep:async ms=>{
    delays.push(ms);
    if(delays.length===1){waiting.resolve();await release.promise;}
  }});
  const prior=p.after(connection,bound,await save());
  await waiting.promise;
  await p.before(connection,sister);
  assert.deepEqual(delays,[1000]);
  const health=p.before(connection,shop);
  release.resolve();
  await health;
  const result=await prior;
  assert.equal(result.reason,'yielded');
  assert.deepEqual(delays,[1000,1000]);
  assert.equal(result.written,2);
  assert.equal(calls.filter(c=>c==='penalty/query').length,1);
});
test('73: ordinary service does not issue a job or expose fixture routes',async t=>{
  const {save,send}=await setup(t,{fixtureMode:false});
  assert.equal((await save()).job,undefined);
  await send('penalty/missing',undefined,404);
  await send('penalty/details',{},404);
});
