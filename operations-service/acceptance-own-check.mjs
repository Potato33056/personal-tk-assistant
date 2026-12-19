import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './acceptance-fixture.mjs';
import {operationsShopKey} from '../src/operations-model.js';
import {createOperationsBridge} from '../src/operations-bridge.js';
import {ownCheckSummary} from '../src/tk-own-check.js';

const shop={name:'本机甲店',bindingKey:'9007199254740994123SG',sellerId:'9007199254740993234',region:'SG',origin:'https://seller-sg.tiktok.com'};
const key=operationsShopKey(shop),id='9234567890123456789',at=Date.UTC(2026,11,15);
const product={id,title:'模拟水杯',image:'https://p.tiktokcdn.com/check/item.jpg'};
const item={product_id:id,title:product.title,image_url:product.image};
const entry={requestId:'local-model-0001',checkedAt:at,info:{imageInfringement:true,titleInfringement:false,infringementProbability:85}};
async function setup(t){
  const f=await fixture(t,{fixtureMode:false,origin:'http://127.0.0.1:18040'});
  const device=await f.device(),web=await f.website();
  const call=async(route,body,code=200)=> (await f.request('device/'+route,device,body,code)).data;
  await call('shops/bind',{shop});
  const {checkRevision:revision}=await call('shops/status',{ownCheck:true,shop});
  const grant={key,bindingKey:shop.bindingKey,revision};
  const receipt=await ownCheckSummary(product,entry);
  const save=(patch,code)=>call('products/own-check',{...grant,...receipt,...patch},code);
  const view=async()=> (await f.request('products',web,{page:'products'})).data.visible;
  const overview=async()=> (await f.request('overview',web)).data.shops.find(s=>s.key===key);
  const list=async()=>f.db.query('INSERT INTO operations_products(shop_key,product_id,item) VALUES ($1,$2,$3)',[key,id,JSON.stringify(item)]);
  return {...f,device,web,call,grant,receipt,save,view,overview,list};
}
test('159/167: pre-catalog assessments wait for an on-sale matching listing and expire without modifying platform evidence',async t=>{
  const {db,call,grant,save,list,view,overview,request,website,advance,restart}=await setup(t);
  assert.deepEqual(await save({prompt:'discard',apiKey:'discard',penalty:'discard'}),{requestId:entry.requestId,matched:false,saved:true});
  assert.deepEqual(await view(),[]);
  await list();await restart();
  const [hit]=await view();
  assert.equal(hit.level,'high');assert.deepEqual(hit.reasons,['AI检测']);
  assert.deepEqual(hit.pluginCheck,{image:true,title:false,score:85});
  assert.equal(hit.penalty,null);
  assert.equal((await overview()).productRisk.live,1);
  await call('product-flags',{name:'risk_badges_enabled',enabled:true});
  const badges=async()=>(await call('products/risks',grant)).products;
  assert.deepEqual((await badges())[0].reasons,['AI检测']);
  assert.doesNotMatch(JSON.stringify(await badges()),/requestId|signature|discard/);
  const stored=(await db.query('SELECT receipt FROM operations_own_checks')).rows;
  assert.doesNotMatch(JSON.stringify(stored),/discard|tiktokcdn|模拟水杯|penalty/);
  assert.equal((await db.query('SELECT * FROM operations_product_evidence')).rows.length,0);
  for(const patch of [{title:'更新标题'},{image_url:'https://p.tiktokcdn.com/changed.png'}]){
    await db.query('UPDATE operations_products SET item=$1',[JSON.stringify({...item,...patch})]);
    assert.deepEqual(await badges(),[]);assert.deepEqual(await view(),[]);
  }
  await db.query('UPDATE operations_products SET item=$1, removed=true',[JSON.stringify(item)]);
  assert.deepEqual(await badges(),[]);assert.deepEqual(await view(),[]);
  await db.exec('UPDATE operations_products SET removed=false');
  const fresh=async()=> (await request('products',await website(),{page:'products'})).data.visible;
  advance(15*86400000-1);
  assert.equal((await fresh()).length,1);
  advance(1);
  assert.deepEqual(await fresh(),[]);
});
test('159/166/167: replays only accept identical summaries, stale devices and unexpected targets cannot displace findings',async t=>{
  const {db,web,request,grant,save,list,view,advance,overview}=await setup(t);
  await list();
  assert.equal((await save()).matched,true);assert.equal((await save()).matched,true);
  await save({imageHit:false},409);
  await save({score:101},400);await save({titleHit:1},400);
  await save({bindingKey:'wrong'},409);await save({key:'wrong'},409);await save({revision:grant.revision+1},409);
  await save({checkedAt:at-15*86400000},400);
  await save({checkedAt:at+61000},400);
  await request('device/products/own-check',web,{},401);
  assert.equal((await view()).length,1);
  advance(100);
  await save({imageHit:false,score:0,checkedAt:at+100,requestId:'local-model-0002'});
  await save({},409);
  assert.deepEqual(await view(),[]);
  assert.equal((await overview()).productRisk.detected,1);
  await db.exec('UPDATE operations_bindings SET revoked=true,revision=revision+1');
  await save({},409);assert.deepEqual(await view(),[]);
});
test('159/167: only the merchant extension page can send summaries, and refreshed badges follow the receipt',async t=>{
  const {device,call,receipt,list,view}=await setup(t);await list();
  await call('product-flags',{name:'risk_badges_enabled',enabled:true});
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  const origin='http://127.0.0.1:18040',username='local-fixture';
  const store={operationsAccountSession:{origin,username,credential:device.authorization.slice(7)}};
  const chrome={runtime:{id:'a'.repeat(32),getURL:path=>'chrome-extension://'+'a'.repeat(32)+'/'+path},storage:{
    local:{get:async k=>({[k]:store[k]}),set:async v=>Object.assign(store,v)},session:{get:async()=>({})}}};
  const sent=[];
  globalThis.fetch=async(url,options)=>{
    assert.ok(url.startsWith(origin+'/api/v1/device/'));
    const route=url.slice((origin+'/api/v1/device/').length);
    const body=options.body?JSON.parse(options.body):undefined;
    sent.push([route,body]);return Response.json(await call(route,body));
  };
  const bound={shop,assertPage:async()=>{},assertCurrent:async()=>{}};
  const bridge=createOperationsBridge({chrome,bindSeller:async()=>bound,now:()=>at});
  const sender={url:chrome.runtime.getURL('app.html'),id:chrome.runtime.id};
  const msg={type:'OPERATIONS_OWN_CHECK',key,accountOrigin:origin,accountUsername:username,action:'prepare'};
  await assert.rejects(bridge(msg,{...sender,url:shop.origin}));
  await assert.rejects(bridge({...msg,accountUsername:'other'},sender));
  await assert.rejects(bridge({...msg,key:'other'},sender));
  assert.equal(sent.length,0);
  const {revision}=await bridge(msg,sender);
  const result=await bridge({...msg,action:'save',revision,receipt:{...receipt,prompt:'private',key:'private'}},sender);
  assert.deepEqual(result,{matched:true,saved:true});
  assert.doesNotMatch(JSON.stringify(sent),/private/);
  assert.ok(Object.keys(store).some(s=>s.startsWith('operationsProductRisks:')));
  assert.equal((await view()).length,1);
});
