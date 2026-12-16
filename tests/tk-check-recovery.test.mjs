import test from 'node:test';
import assert from 'node:assert/strict';
import {infringementKey,parseInfringementReceipt} from '../src/operations-infringement-result.js';
import {tkCheckLookup} from '../src/tk-infringement.js';
import {recoverTkChecks} from '../src/tk-check-recovery.js';

const context={sellerId:'test-shop',origin:'https://seller.example.invalid',region:'TH'};
const now=Date.UTC(2026,11,17);
function setup(n=7){
  const products=Array.from({length:n},(_,i)=>({id:String(9007199254740993n+BigInt(i)),title:'样本 '+i,image:'mock-'+i}));
  const snapshot={...context,account:'fixture',pending:new Map(),current:new Map(),cache:new Map()};
  const {pending,account}=snapshot;
  for(const [i,p] of products.entries())pending.set(p.id,{
    requestId:'request_'+i,userScope:account,createdAt:now-3600000,
    key:infringementKey({title:p.title,imageUrl:p.image,country:context.region},account)
  });
  const calls=[],progress=[];
  const options={snapshot,context,targets:products,getProduct:id=>products.find(p=>p.id===id),
    live:()=>true,now:()=>now,onProgress:state=>progress.push(state)};
  snapshot.queryReceipt=async input=>{
    calls.push(input);
    return success(input.requestId);
  };
  return {options,snapshot,products,calls,progress};
}
function success(requestId,hit=true){
  return {status:200,body:{requestId,status:'SUCCESS',result:{
    title_infringement:false,image_infringement:hit,infringement_probability:hit?80:0,
    infringement_probability_text:hit?'80%':'0%',image_reason:'已核对样本'
  }}};
}
function response(requestId,status,fields={}){
  return {status,body:{requestId,...fields}};
}

test('166 three lookups at most, one read per existing request, scope excludes unselected products',async()=>{
  const {options,snapshot,products,calls,progress}=setup();
  const waiters=[];
  let active=0,peak=0;
  snapshot.queryReceipt=async input=>{
    active++;peak=Math.max(peak,active);calls.push(input);
    await new Promise(resolve=>waiters.push(resolve));
    active--;
    return success(input.requestId,input.requestId!=='request_0');
  };
  options.targets=products.slice(0,5);
  const running=recoverTkChecks(options);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(waiters.length,3);
  assert.equal(await recoverTkChecks(options),null);
  waiters.splice(0).forEach(release=>release());
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(waiters.length,2);
  waiters.splice(0).forEach(release=>release());
  const end=await running;
  assert.equal(peak,3);
  assert.deepEqual(progress.map(x=>x.current),[0,1,2,3,4,5]);
  assert.equal(end.safe,1);assert.equal(end.hit,4);assert.equal(end.pending,0);
  assert.deepEqual(calls.map(item=>item.requestId),['request_0','request_1','request_2','request_3','request_4']);
  for(const input of calls)assert.deepEqual(input,{requestId:input.requestId,queryOnly:true,timeout:30000,signal:undefined});
  const lookup=tkCheckLookup(context,snapshot,now);
  assert.ok(lookup.get(products[0]).current);
  assert.equal(lookup.get(products[4]).result.infringementProbability,80);
  assert.equal(lookup.get(products[5]),null);
  assert.equal(await recoverTkChecks(options),null);
  assert.equal(calls.length,5);
});

test('166 the same task on two identical products is read once, conflicting identity is not inherited',async()=>{
  const {options,snapshot,products,calls}=setup(5);
  products[1]={...products[0],id:products[1].id};
  snapshot.pending.set(products[1].id,{...snapshot.pending.get(products[0].id)});
  snapshot.pending.get(products[3].id).requestId='request_2';
  options.targets=[...products,products[0]];
  const end=await recoverTkChecks(options);
  assert.deepEqual(calls.map(x=>x.requestId),['request_0','request_4']);
  assert.equal(end.hit,3);
  assert.equal(end.pending,2);
  assert.equal(snapshot.current.size,3);
  for(const product of products.slice(2,4))assert.equal(tkCheckLookup(context,snapshot,now).get(product),null);
});

test('166 processing, not found, lost reply and a missing task ID never cause submission or old record deletion',async()=>{
  const {options,snapshot,products,calls}=setup(6);
  const before=structuredClone(snapshot.pending);
  snapshot.queryReceipt=async({requestId,queryOnly})=>{
    calls.push(queryOnly);
    if(requestId==='request_0')return response(requestId,202,{status:'PROCESSING'});
    if(requestId==='request_1')return response(requestId,404,{code:'REQUEST_NOT_FOUND'});
    if(requestId==='request_2')throw new Error('lost');
    if(requestId==='request_3')return response(requestId,400,{status:'FAILED',code:'data_inspection_failed'});
    if(requestId==='request_4')return success('wrong_id');
    return response(undefined,404);
  };
  const end=await recoverTkChecks(options);
  assert.equal(end.failed,1);assert.equal(end.pending,5);assert.equal(end.hit,0);
  assert.deepEqual(calls,new Array(6).fill(true));
  assert.deepEqual(snapshot.pending,before);
  assert.equal(snapshot.current.size,0);
  const old=products[3].id;
  await recoverTkChecks(options);
  assert.equal(calls.length,11);
  assert.deepEqual(snapshot.pending.get(old),before.get(old));
});

test('166 confirmed service refusal pauses queue, preserves undispatched tasks and accepts other in-flight replies',async()=>{
  for(const [http,code,type] of [[401,'','auth_expired'],[403,'INFRINGEMENT_DISABLED','detection_disabled'],[403,'','quota_exceeded']]){
    const {options,snapshot,calls}=setup(10);
    const base=snapshot.queryReceipt;
    snapshot.queryReceipt=async input=>{
      if(input.requestId!=='request_0'){await new Promise(resolve=>setImmediate(resolve));return base(input);}
      calls.push(input);return response(input.requestId,http,{status:'FAILED',code});
    };
    const end=await recoverTkChecks(options);
    assert.equal(end.stopReason,type);
    assert.equal(end.pending,7);assert.equal(end.hit,2);assert.equal(end.failed,1);
    assert.equal(calls.length,3);
    assert.equal(snapshot.pending.size,10);
  }
});

test('166 bare authentication failures stop dispatch without resolving an unrelated receipt',async()=>{
  for(const [http,code,expected] of [[401,'','auth_expired'],[403,'INFRINGEMENT_DISABLED','detection_disabled']]){
    const {options,snapshot,calls}=setup(7);
    snapshot.queryReceipt=async input=>{
      calls.push(input);
      return {status:http,body:{code}};
    };
    const end=await recoverTkChecks(options);
    assert.equal(end.stopReason,expected);
    assert.equal(end.failed,0);
    assert.equal(end.pending,7);
    assert.equal(calls.length,3);
    snapshot.queryReceipt=async input=>success(input.requestId);
    assert.equal((await recoverTkChecks(options)).hit,7);
  }
});

test('166 an old pending item cannot borrow a receipt for a different product number or a replacement request',async()=>{
  const {options,snapshot,products,calls}=setup(3);
  const [one,two,three]=[...snapshot.pending.values()];
  one.productId=products[1].id;
  products[2]={...products[1],id:products[2].id};
  three.requestId=two.requestId;three.key=two.key;three.createdAt+=1;
  await recoverTkChecks(options);
  assert.equal(calls.length,0);
  assert.equal(snapshot.current.size,0);
});

test('166 closing the panel while the first requests are pending retains all tasks for a later explicit check',async()=>{
  const {options,snapshot,calls}=setup(8);
  const controller=new AbortController();
  options.signal=controller.signal;
  snapshot.queryReceipt=async input=>{
    calls.push(input);
    await new Promise(resolve=>input.signal.addEventListener('abort',resolve,{once:true}));
    return success(input.requestId);
  };
  const run=recoverTkChecks(options);
  await new Promise(resolve=>setImmediate(resolve));
  controller.abort();
  const end=await run;
  assert.equal(end.pending,8);assert.equal(calls.length,3);
  assert.equal(snapshot.current.size,0);
  assert.equal(snapshot.pending.size,8);
});

test('166 stop, page move, account change, product edit or replaced receipt cannot adopt a late success',async()=>{
  for(const action of ['stop','page','account','shop','title','image','replace','renew','time']){
    const {options,snapshot,products,calls}=setup(1);
    const stop=new AbortController();
    options.signal=stop.signal;
    const product=products[0],task=snapshot.pending.get(product.id);
    snapshot.queryReceipt=async input=>{
      calls.push(input);
      if(action==='stop')stop.abort();
      if(action==='page')options.live=()=>false;
      if(action==='account')snapshot.account='other';
      if(action==='shop')snapshot.sellerId='other';
      if(action==='replace')snapshot.pending.set(product.id,{...task,requestId:'changed_id'});
      if(action==='renew')task.requestId='changed_id';
      if(action==='time')task.createdAt++;
      if(action==='title'||action==='image')product[action]='changed';
      return success(input.requestId);
    };
    const end=await recoverTkChecks({...options,live:()=>options.live()});
    assert.equal(end?.hit||0,0,action);
    assert.equal(snapshot.current.size,0,action);
    assert.equal(snapshot.pending.size,1,action);
    assert.equal(calls.length,1,action);
  }
});

test('166 malformed and unscoped records stay intact, request identity is checked before access',async()=>{
  const {options,snapshot,calls,products}=setup(6);
  const tasks=[...snapshot.pending.values()];
  tasks[0].userScope='';
  tasks[1].userScope='somebody else';
  tasks[2].requestId='';
  tasks[3].key='from a previous photo';
  tasks[4].createdAt=NaN;
  products[5].image='';
  const copy=structuredClone(snapshot.pending);
  await recoverTkChecks(options);
  assert.deepEqual(calls,[]);
  assert.deepEqual(snapshot.pending,copy);
  assert.equal(parseInfringementReceipt(tasks[3],snapshot.account,400,{requestId:tasks[3].requestId,status:'FAILED',code:'data_inspection_failed'}).errorType,'content_inspection_failed');
});

test('166 recovered results cannot follow a reused snapshot into a different seller, site or origin',async()=>{
  const {options,snapshot,products}=setup(1);
  await recoverTkChecks(options);
  for(const change of [{sellerId:'other'},{region:'US'},{origin:'https://other.example.invalid'}]){
    const switched={...context,...change};
    assert.equal(tkCheckLookup(switched,{...snapshot,...change},now).get(products[0]),null);
  }
  assert.ok(tkCheckLookup(context,snapshot,now).get(products[0]));
});

test('166 a pending reference with contradictory seller identity is not looked up even if its image matches',async()=>{
  const {options,snapshot,calls}=setup(3);
  const [one,two,three]=[...snapshot.pending.values()];
  one.sellerId='other';
  two.region='MX';
  three.origin='https://other.example.invalid';
  await recoverTkChecks(options);
  assert.deepEqual(calls,[]);
  assert.equal(snapshot.pending.size,3);
});
