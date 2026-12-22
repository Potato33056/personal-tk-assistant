import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductPages,uploadCatalog,scheduleProductSync,preflightUntil} from '../src/operations-product-sync.js';
import {PRODUCT_FP_ALGO} from '../src/operations-product-fingerprint.js';

const hour=3600000;
const sender={tab:{id:5},frameId:2,documentId:'doc'};
const context={sellerId:'9007199254740993000',origin:'https://seller-us.tiktok.com',region:'LOCAL-US',bindingKey:'321US'};
const row=i=>({id:String(9007199254740994000n+BigInt(i)),title:'row '+i,categoryId:'22',categoryName:'演示',minPrice:'1.00',
  maxPrice:'2.50',sku_count:3,seller_sku:'abc',update_time:i+1,extra:'private'});
const items=n=>Array.from({length:n},(_,i)=>({product_id:row(i).id,title:row(i).title,update_time:i+1}));
const pg=(page,extra={})=>({context,page,pageSize:2,total:5,products:[row((page-1)*2),row((page-1)*2+1)].slice(0,page===3?1:2),...extra});
const scope={key:'opaque',bindingKey:context.bindingKey,sequence:1};
function mock(total=5,opts={}) {
  const store={},calls=[],checks=[];
  let time=100;
  const local={get:async key=>({[key]:structuredClone(store[key])}),set:async obj=>Object.assign(store,structuredClone(obj))};
  const args={total,items:items(total),local,scope,account:['https://example.invalid','test'],now:()=>time,assertPage:async()=>{checks.push('ok');},
    request:async(path,body)=>{
      calls.push([path,body]);
      if(path==='products/begin')return {sync_key:'test-key',batch_size:201,mode:'full',...opts};
      if(path==='products/upload')return {written:body.items.length};
      return {status:'completed'};
    }};
  return {store,local,calls,checks,args,tick:ms=>{time+=ms;}};
}
test('156 seller timer, authorization, 20h complete cache, shop and feature flag gate the silent path independently',async()=>{
  const observed=[];
  const trigger=opts=>scheduleProductSync({schedule:(f,ms)=>{assert.equal(ms,60000);return f();},now:()=>25*hour,
    isSellerPage:()=>true,authorized:async()=>true,scope:async()=>context,cached:async()=>null,enabled:async()=>true,
    preflight:async()=>({run:true,shop_id:context.sellerId}),load:async(...args)=>observed.push(args),...opts});
  for(const change of [{isSellerPage:()=>false},{authorized:async()=>false},{authorized:undefined},{authorized:async()=>'vip'},
    {scope:async()=>({...context,region:''})},{enabled:async()=>false},
    {cached:async()=>({complete:true,updatedAt:5*hour+1})},{preflight:async()=>({run:true,shop_id:'other'})},
    {preflight:async()=>({run:false})},{enabled:async()=>{throw Error('logout');}}])await trigger(change);
  assert.deepEqual(observed,[]);
  await trigger({cached:async()=>({complete:true,updatedAt:5*hour})});
  await trigger({cached:async()=>({complete:false,updatedAt:25*hour})});
  await trigger({cached:async()=>{throw Error('no metadata');}});
  assert.deepEqual(observed,Array.from({length:3},()=>[context,{silent:true}]));
  for(const [reason,hours] of [['recent',6],['preflight_failed',6],['owned_by_other',168],['disabled',20]]) {
    assert.equal(preflightUntil({reason},1),1+hours*hour);
    assert.equal(preflightUntil({reason,next_sync_at:200},1),200);
  }
});
test('157 only one verified fresh pagination generation and exact app frame can complete a list',()=>{
  for(const late of [true,false]){
    const capture=createProductPages({sender,epoch:7});
    const collected=[];
    const submit=async data=>collected.push(data);
    assert.equal(capture.matches(sender,7,capture.token),true);
    for(const s of [{...sender,documentId:'b'},{...sender,tab:{id:2}},{...sender,frameId:0}])assert.equal(capture.matches(s,7,capture.token),false);
    assert.equal(capture.matches(sender,8,capture.token),false);
    assert.equal(capture.matches(sender,7,'bad'),false);
    capture.accept(pg(1));
    if(!late)capture.enable(submit);
    capture.accept(pg(3));
    assert.equal(collected.length,0);
    capture.accept(pg(2,{context:{...context,region:'US'}}));
    if(late)capture.enable(submit);
    capture.accept(pg(2));
    assert.equal(collected.length,1);
    assert.deepEqual(collected[0].map(p=>p.product_id),items(5).map(p=>p.product_id));
    assert.equal(collected[0][0].seller_sku,'abc');
    assert.doesNotMatch(JSON.stringify(collected),/private/);
    assert.ok(capture.closed);
  }
});
test('157 duplicate ID, short page, wrong region, unverified total, empty and invalid IDs never publish',()=>{
  for(const bad of [pg(2,{products:[row(2)]}),pg(1),pg(2,{context:{...context,region:'SG'}}),pg(2,{total:6}),
    pg(2,{products:[row(2),row(0)]}),pg(2,{pageSize:3}),pg(2,{products:[row(2),{...row(3),id:9007199254740992}]})]) {
    const capture=createProductPages({sender,epoch:1});
    capture.enable(()=>assert.fail('published invalid list'));
    for(const p of [pg(1),bad,pg(3),pg(2)])capture.accept(p);
    assert.equal(capture.closed,true);
  }
  for(const total of [0,10000,-1,null]){
    const capture=createProductPages({sender,epoch:1});
    capture.accept(pg(1,{total}));
    assert.equal(capture.closed,true);
  }
});
test('157–158 product boundaries and 9,999 exact IDs finish in 50 ordered batches, no retry for 20 hours',async()=>{
  const {args,calls,tick}=mock(9999);
  assert.equal((await uploadCatalog(args)).status,'completed');
  assert.equal(calls.length,52);
  calls.slice(1,-1).forEach(([,b],i)=>{assert.equal(b.batch_no,i+1);assert.equal(b.items.length,i===49?199:200);});
  assert.deepEqual(calls.at(-1)[1].product_ids,args.items.map(i=>i.product_id));
  tick(20*hour-1);
  assert.equal((await uploadCatalog(args)).skip,'local_recent');
  assert.equal(calls.length,52);
  for(const total of [0,10000]){
    const f=mock(total);await uploadCatalog(f.args);assert.equal(f.calls.length,0);
  }
});
test('158 incremental includes changed, unknown dates and fresh fingerprints; cache keyed by algorithm, account and site',async()=>{
  const {args,calls,tick}=mock(12,{mode:'incremental',since_update_time:11,batch_size:2});
  let reads=0,busy=0,peak=0,refreshes=0;
  args.items[0].update_time=null;
  args.items[1].update_time=0;
  args.items.slice(3,10).forEach((item,i)=>item.image_url='https://p.tiktokcdn.com/img/'+(i%6)+'~tplv-m1-a.jpg?r='+i);
  args.read=async()=>{reads++;busy++;peak=Math.max(peak,busy);await new Promise(resolve=>setImmediate(resolve));busy--;
    return {algo:PRODUCT_FP_ALGO,hash:'a'.repeat(16),trimHash:null,lowInformation:false};};
  args.refresh=async()=>{refreshes++;};
  await uploadCatalog(args);
  assert.equal(reads,6);assert.equal(peak,4);
  assert.equal(refreshes,1);
  const uploaded=calls.filter(c=>c[0].endsWith('upload')).flatMap(c=>c[1].items);
  assert.equal(uploaded.length,11);assert.equal(uploaded.filter(x=>x.fp_algo).length,7);
  assert.equal(calls.at(-1)[1].product_ids.length,12);
  calls.length=0;tick(20*hour);
  await uploadCatalog(args);
  assert.equal(calls.filter(c=>c[0].endsWith('upload')).flatMap(c=>c[1].items).length,4);
  assert.equal(reads,6);
  await uploadCatalog({...args,account:['https://example.invalid','other']});
  assert.equal(reads,12);
});
test('158/162 a stale or incomplete photo is recalculated once per URI and cannot invalidate the whole upload',async()=>{
  const {args,calls,tick,store}=mock(7,{mode:'incremental',since_update_time:100});
  const good={algo:PRODUCT_FP_ALGO,hash:'a'.repeat(16),trimHash:null,lowInformation:false};
  const reads=[];
  args.items.forEach((item,i)=>{item.image_url='https://p.tiktokcdn.com/img/'+(i===6?1:i)+'~tplv-a-small.jpg?r='+i;});
  args.read=async()=>({...good});
  await uploadCatalog(args);
  const key=Object.keys(store).find(k=>k.startsWith('operationsProductImages:'));
  const cached=store[key];
  cached['img/1']={...good,lowInformation:0};
  cached['img/2']={...good,algo:'fixture-previous'};
  cached['img/3']={...good,trimHash:'bad'};
  delete cached['img/4'].lowInformation;
  const next=async()=>{
    tick(20*hour);
    calls.length=0;
    reads.length=0;
    await uploadCatalog(args);
    assert.equal(calls.at(-1)[1].product_ids.length,7);
    return calls.filter(c=>c[0].endsWith('upload')).flatMap(c=>c[1].items);
  };
  args.read=async url=>{
    const uri=new URL(url).pathname.split('~')[0];
    reads.push(uri);
    return uri==='/img/4'?{...good,hash:'bad'}:{...good,lowInformation:uri==='/img/2'};
  };
  const rows=await next();
  assert.deepEqual(reads.sort(),['/img/1','/img/2','/img/3','/img/4']);
  assert.deepEqual(rows.map(p=>p.product_id),[1,2,3,6].map(i=>args.items[i].product_id));
  assert.deepEqual(rows.map(p=>p.image_low_info),[false,true,false,false]);
  assert.ok(rows.every(p=>p.fp_algo===good.algo&&p.image_fp===good.hash&&p.image_fp_trim===null));
  assert.equal(Object.hasOwn(store[key],'img/4'),false);
  args.read=async url=>{reads.push(url);return good;};
  assert.deepEqual((await next()).map(p=>p.product_id),[args.items[4].product_id]);
  assert.equal(reads.length,1);
  assert.deepEqual(await next(),[]);
  assert.deepEqual(reads,[]);
});

test('158 late receipt lookup preserves the original window and does not replay a completed write',async()=>{
  const {args,calls,tick}=mock();
  const send=args.request;
  const next=args.now()+20*hour+500;
  args.request=async(path,b)=>{
    const result=await send(path,b);
    if(path.endsWith('complete'))throw Error('lost');
    if(path.endsWith('status')){assert.equal(b.includeNext,true);return {...result,next_sync_at:next};}
    return result;
  };
  await assert.rejects(uploadCatalog(args),/lost/);
  calls.length=0;
  tick(20*hour);
  assert.equal((await uploadCatalog(args)).status,'completed');
  args.request=send;
  tick(499);
  assert.equal((await uploadCatalog(args)).skip,'local_recent');
  assert.deepEqual(calls.map(c=>c[0]),['products/status']);
  tick(1);
  assert.equal((await uploadCatalog(args)).status,'completed');
});
test('158 a late result needs both a newer read and a confirmed due time before it can start a new round',async()=>{
  for(const {sequence,status,due,legacy} of [
    {sequence:1,status:'completed',due:true},
    {sequence:1,status:'incomplete',due:true},
    {sequence:2,status:'pending',due:true},
    {sequence:2,status:'completed',due:false},
    {sequence:2,status:'completed',due:true,legacy:true}
  ]) {
    const {args,calls,tick,store}=mock();
    const send=args.request;
    args.request=async(path,body)=>{
      const result=await send(path,body);
      if(path.endsWith('complete'))throw Error('lost');
      if(path.endsWith('status'))return {status,...(due?{next_sync_at:args.now()}:{})};
      return result;
    };
    await assert.rejects(uploadCatalog(args),/lost/);
    const clock=Object.values(store).find(s=>s.pending);
    if(legacy)delete clock.sequence;
    tick(20*hour+1);
    calls.length=0;
    const result=await uploadCatalog({...args,scope:{...scope,sequence}});
    assert.deepEqual(calls.map(c=>c[0]),['products/status']);
    if(status==='completed')assert.equal(result.status,'completed');
    else {
      assert.equal(result.skip,'unconfirmed');
      assert.ok(Object.values(store).some(s=>s.pending===clock.pending));
    }
  }
});
test('158 unconfirmed completion recovers by reading a receipt only, switched identities cannot send more',async()=>{
  const {args,calls}=mock(6,{batch_size:2});
  const send=args.request;
  args.request=async(path,b)=>{const result=await send(path,b);if(path.endsWith('complete'))throw Error('lost');return result;};
  await assert.rejects(uploadCatalog(args),/lost/);
  calls.length=0;
  assert.equal((await uploadCatalog(args)).status,'completed');
  assert.deepEqual(calls.map(c=>c[0]),['products/status']);
  const f=mock(5,{batch_size:2});
  f.args.assertPage=async()=>{if(f.calls.length===2)throw Object.assign(Error('changed'),{scopeChanged:true});};
  await assert.rejects(uploadCatalog(f.args),/changed/);
  assert.deepEqual(f.calls.map(c=>c[0]),['products/begin','products/upload']);
  const g=mock();
  assert.deepEqual(await Promise.all([uploadCatalog(g.args),uploadCatalog(g.args)]),[{status:'completed'},{skip:'running'}]);
});
