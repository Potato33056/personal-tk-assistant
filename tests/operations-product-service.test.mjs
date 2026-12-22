import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {operationsShopKey} from '../src/operations-model.js';
import {infringementKey} from '../src/operations-infringement-result.js';
import {cleanProduct} from '../operations-service/product-sync.mjs';
import {PRODUCT_FP_ALGO} from '../src/operations-product-fingerprint.js';

const origin='https://seller-sg.tiktok.com';
const shop={bindingKey:'9007199254740994123SG',sellerId:'9007199254740993234',name:'模拟 A 店',region:'SG',origin};
const scope={key:operationsShopKey(shop),bindingKey:shop.bindingKey};
const startTime=Date.UTC(2026,11,15), hour=3600000;
const product=i=>({product_id:String(9007199254740994137n+BigInt(i)),title:'模拟商品 '+i,sku_count:2,seller_sku:'private '+i,
  category_id:'123456789',category_name:'演示类目',min_price:'9.00',max_price:'22.50',product_status:1,create_time:100,update_time:1000+i});
const requires=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try {for(const lib of ['pg','@electric-sql/pglite'])requires.resolve(lib);}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;skip='requires operations-service dependencies';}
async function setup(t) {
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t);
  const web=await f.website();
  const [a,b]=await Promise.all([f.device(),f.device()]);
  const send=async(route,input,status=200,device=a)=>(await f.request('device/'+route,device,input,status)).data;
  let stamp=startTime;
  const advance=ms=>{f.advance(ms);stamp+=ms;};
  const start=async(total,device=a,site=shop)=>{
    const s={key:operationsShopKey(site),bindingKey:site.bindingKey};
    const {sequence,productVersion}=await send('summary/start',{shop:site,observedAt:stamp,productVersion:1},200,device);
    assert.equal(productVersion,1);
    assert.deepEqual(await send('summary/finish',{key:s.key,sequence,group:'count',observedAt:stamp,value:{count:total}},200,device),{saved:true});
    const task={...s,sequence,total,supports_incremental:true};
    const info=await send('products/begin',task,200,device);
    return {...task,...info};
  };
  const upload=(task,items,batch_no=1,status=200,device=a)=>send('products/upload',{...task,items,batch_no},status,device);
  const complete=(task,items,status=200,device=a)=>send('products/complete',{...task,product_ids:items.map(x=>x.product_id)},status,device);
  const stored=async()=>(await f.db.query('SELECT * FROM operations_products ORDER BY product_id')).rows;
  await send('shops/bind',{shop});
  return {...f,a,b,send,web,start,advance,upload,complete,stored};
}
test('158 only the product contract crosses the device boundary',()=>{
  const item=product(0);
  assert.deepEqual(cleanProduct({...item,raw:'secret',risk:{level:'high'},creator:'private',image_url:'https://example.invalid/a'}),{...item,image_url:null});
  for(const extra of [{product_id:9007199254740995},{sku_count:'2'},{max_price:'bad'},{product_id:''},{product_id:'9x'},
    {image_fp:'f'.repeat(16)},{update_time:-1},{title:[]},{title:'x\0'}])assert.throws(()=>cleanProduct({...item,...extra}),{status:400});
});
test('158/161/162 owner page reports current, earlier, low information and missing without sharing hashes',{skip},async t=>{
  const {db,web,start,advance,upload,complete,request,send}=await setup(t);
  const fp={image_url:'https://p.tiktokcdn.com/demo/fp.png',image_fp:'a'.repeat(16),
    fp_algo:PRODUCT_FP_ALGO,image_low_info:false,image_fp_trim:'b'.repeat(16)};
  const items=[{...product(0),...fp},{...product(1),...fp},{...product(2),...fp,image_low_info:true},
    {...product(3),fingerprint:'current',low_information:true},{...product(4),...fp}];
  assert.throws(()=>cleanProduct({...items[0],fp_algo:'fixture-previous'}),{status:400});
  const task=await start(items.length);
  await upload(task,items);
  await complete(task,items);
  const page=async()=> (await request('products',web,{page:'products',tab:'all'})).data;
  const read=async()=>{
    const result=await page();
    assert.doesNotMatch(JSON.stringify(result),/aaaaaaaaaaaaaaaa|bbbbbbbbbbbbbbbb|image_fp|fp_algo|image_low_info|fixture-previous/);
    return result.visible.sort((a,b)=>a.product_id.localeCompare(b.product_id)).map(p=>[p.fingerprint,p.low_information]);
  };
  const inputs=[['current',false],['current',false],['current',true],['missing',false],['current',false]];
  assert.deepEqual(await read(),inputs);
  // Simulate a saved catalog from before the current algorithm. Device writes
  // still require the current version and a complete fingerprint object.
  await db.query("UPDATE operations_products SET item=item || $1::jsonb WHERE product_id=$2",
    [JSON.stringify({fp_algo:'fixture-previous'}),items[1].product_id]);
  await db.query("UPDATE operations_products SET item=item - 'fp_algo' WHERE product_id=$1",[items[4].product_id]);
  assert.deepEqual(await read(),[inputs[0],['outdated',false],inputs[2],inputs[3],[null,false]]);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/fingerprint|low_information|image_fp|fp_algo/);
  advance(20*hour+1);
  const delta=await start(items.length);
  assert.equal(delta.mode,'incremental');
  await upload(delta,[items[1],items[4]]);
  await complete(delta,items);
  assert.deepEqual(await read(),inputs);
});

test('155/156 three independent account switches, preflight requires a matching active grant',{skip},async t=>{
  const {send,web,b,restart}=await setup(t);
  const flags={risk_badges_enabled:false,product_auto_sync_enabled:false};
  assert.deepEqual(await send('product-flags'),flags);
  assert.deepEqual(await send('products/preflight',scope),{skip:'disabled'});
  await send('health',{enabled:true});
  assert.deepEqual(await send('product-flags'),flags);
  await send('product-flags',{name:'risk_badges_enabled',enabled:true},401,web);
  for(const name of ['health_enabled','__proto__','constructor',['product_auto_sync_enabled']])await send('product-flags',{name,enabled:true},400);
  for(const name of Object.keys(flags)){
    flags[name]=true;
    assert.deepEqual(await send('product-flags',{name,enabled:true}),flags);
    assert.deepEqual(await send('product-flags',undefined,200,b),flags);
  }
  await restart();
  await send('health',{enabled:false});
  assert.deepEqual(await send('product-flags'),flags);
  assert.deepEqual(await send('products/preflight',scope),{run:true,shop_id:shop.sellerId});
  assert.deepEqual(await send('products/preflight',{...scope,bindingKey:'987SG'}),{skip:'unbound'});
});
test('157–159 short, duplicate, incomplete, stale, oversized and cross-device uploads cannot publish',{skip},async t=>{
  const {start,stored,b,upload,complete,advance,send,web,restart}=await setup(t);
  assert.equal((await start(0)).skip,'empty');
  assert.equal((await start(10000)).skip,'too_many');
  const old=await start(9999);
  await upload(old,[product(0)],1,409,b);
  await upload(old,[product(0)],1,401,web);
  await upload(old,[product(0)]);
  assert.equal((await start(1,b)).skip,'recent');
  await upload(old,[product(1)],2);
  assert.equal((await send('products/status',old)).status,'incomplete');
  assert.deepEqual(await stored(),[]);
  advance(hour);
  const items=Array.from({length:201},(_,i)=>product(i));
  const task=await start(items.length);
  await upload(old,[product(2)],3,409);
  assert.equal(task.mode,'full');
  assert.equal(task.batch_size,200);
  await upload(task,items,1,400);
  await upload(task,[items[0],items[0]],1,400);
  await upload(task,[items[0]],2,400);
  assert.equal((await upload(task,items.slice(0,200))).written,200);
  assert.equal((await upload(task,items.slice(0,200))).written,200);
  await upload(task,[items[0]],1,409);
  await complete(task,items,400);
  await complete(task,items.slice(1),400);
  await upload(task,items.slice(200),2);
  await complete(task,[items[0],...items.slice(0,200)],400);
  await complete(task,[product(222),...items.slice(1)],400);
  assert.deepEqual(await stored(),[]);
  const expected={status:'completed',written:201,removed:0};
  assert.deepEqual(await complete(task,items),expected);
  assert.deepEqual(await complete(task,items),expected);
  await complete(task,items.slice().reverse(),409);
  await restart();
  assert.deepEqual(await send('products/status',task),expected);
  assert.equal((await send('products/status',{...task,includeNext:true})).next_sync_at,startTime+21*hour);
  assert.equal((await stored()).length,201);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/private|模拟商品|sync_key/);
  assert.equal((await start(2)).skip,'recent');
  advance(20*hour);
  const next=await start(2,b);
  assert.equal(next.mode,'incremental');
  assert.equal(next.since_update_time,1200);
  await complete(next,[product(201),items[0]],400,b);
  await upload(next,[product(201)],1,200,b);
  assert.deepEqual(await complete(next,[product(201),items[0]],200,b),{status:'completed',written:1,removed:200});
  assert.deepEqual((await stored()).filter(x=>!x.removed).map(x=>x.product_id),[items[0].product_id,product(201).product_id]);
  const snapshot=await stored();
  await start(0);await start(10000);
  assert.deepEqual(await stored(),snapshot);
});

test('206 shelving preserves data, revocation hides finance and catalog and stops unfinished batches',{skip},async t=>{
  const {send,start,upload,complete,advance,web,request,db,stored}=await setup(t);
  const first=await start(1);
  await upload(first,[product(1)]);
  await complete(first,[product(1)]);
  const value={currency:'SGD',available_balance:'9'};
  const entry={observedAt:startTime,value};
  const storedEntry={...entry,value:{...value,recipient:'legacy-private'}};
  await db.query("UPDATE operations_shops SET summary=jsonb_set(summary,'{deposit}',$1::jsonb) WHERE shop_key=$2",
    [JSON.stringify(storedEntry),scope.key]);
  const details=status=>request('finance/details',web,{group:'deposit',observedAt:startTime,key:scope.key},status);
  const page=async(shop='')=>(await request('products',web,{page:'products',tab:'all',shop})).data;
  const grant=async()=>({bindingKey:scope.bindingKey,revision:(await send('overview')).bindings[0].revision});
  for(const shelved of [true,false]){
    await request('shops/shelve',web,{...await grant(),shelved});
    assert.deepEqual((await details(200)).data.entry,entry);
    const list=await page();
    assert.deepEqual([list.total,list.synced,list.sites.length,list.active],shelved?[0,0,0,null]:[1,1,1,1]);
    const historical=await page(scope.key);
    assert.equal(!!historical.history,shelved);
    assert.equal(historical.visible[0].product_id,product(1).product_id);
    assert.equal((await stored()).length,1);
    const overview=(await request('overview',web)).data;
    assert.doesNotMatch(JSON.stringify(overview),/legacy-private|available_balance/);
    assert.equal(overview.shops[0].productSyncedAt,historical.sites[0].completedAt);
    assert.ok(overview.shops[0].productSyncedAt>0);
    assert.equal((await send('overview')).shops[0].productSyncedAt,undefined);
  }
  advance(20*hour);
  const next=await start(1);
  await upload(next,[product(2)]);
  await send('shops/unbind',await grant());
  await details(409);
  assert.equal((await page()).total,0);
  assert.equal((await page(scope.key)).total,0);
  assert.equal((await complete(next,[product(2)])).skip,'unbound');
  assert.equal((await db.query('SELECT cancelled FROM operations_product_runs')).rows[0].cancelled,true);
  assert.deepEqual((await stored()).map(r=>r.product_id),[product(1).product_id]);
  assert.deepEqual((await db.query('SELECT summary FROM operations_shops')).rows[0].summary.deposit,storedEntry);
});

test('169/170 owner imports valid rows independently and keeps service words separate from external approvals',{skip},async t=>{
  const {request,web,a}=await setup(t);
  const batch=(rows,status=200,auth=web)=>request('keywords/import',auth,{rows},status);
  const list=async()=>(await request('products',web,{page:'keywords',audience:'self'})).data;
  const word={keyword:'Orchid',violationReason:'示例'};
  await batch([word],403,a);
  await batch([],400);
  await batch([word,{keyword:'禁止',audience:'global'}],400);
  const service={audience:'service',rows:[word,{keyword:'坏行\n内容'},{keyword:'orchid'}]};
  const imported=(await request('keywords/import',web,service)).data;
  assert.deepEqual([imported.saved,imported.duplicates,imported.rejected.length],[1,1,1]);
  const globalWords=async()=>(await request('products',web,{page:'keywords',audience:'global'})).data.visible;
  const [saved]=await globalWords();
  assert.equal(saved.audience,'service');
  assert.equal(saved.can_delete,true);
  assert.equal(saved.audit,'effective');
  await request('keywords/remove',web,{id:saved.id});
  assert.deepEqual(await globalWords(),[]);
  await batch(Array(1001).fill(word),400);
  assert.equal((await list()).total,0);
  assert.deepEqual((await batch([word,{keyword:'orchid',violationReason:'不替换'}])).data,{saved:1,duplicates:1});
  assert.equal((await list()).visible[0].reason,'示例');
  assert.deepEqual((await batch(Array.from({length:1000},(_,i)=>({keyword:'测试词'+i})))).data,{saved:1000,duplicates:0});
  assert.equal((await list()).total,1001);
});
test('125/163/172 owner sees only verified products per site and ticket before sync, after changes and until revocation',{skip},async t=>{
  const {db,send,web,request,start,upload,complete}=await setup(t);
  const other={...shop,bindingKey:'9007199254740994123TH',name:'模拟 B 店',region:'TH',origin:'https://seller-th.tiktok.com'};
  const otherKey=operationsShopKey(other);
  await send('shops/bind',{shop:other});
  const record_id='9007199254740994222',image_url='https://p.tiktokcdn.com/verified/item123.png';
  const ids=[1,2,3,4,5,6,7].map(i=>product(i).product_id);
  const snapshot={violations:{records:[{record_id,type:'模拟违规',object_id:ids[4]}]}};
  await db.query('UPDATE operations_shops SET snapshot=$1',[JSON.stringify(snapshot)]);
  const put=async(key,i,media,identity={})=>{
    const product_id=ids[i];
    const data={...media,penalty:{record_id,key,product_id,...identity},samples:[{title:'他店样本',category:'知识产权'}]};
    await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',[key,product_id,JSON.stringify(data)]);
  };
  await put(scope.key,0,{title:'  原题   \n  A ',image_url,secret:'无关信息'});
  await put(scope.key,1,{title:'仅标题',image_url:'https://example.invalid/private'});
  await put(scope.key,2,{image_url});
  await put(scope.key,3,{title:'混站'},{key:otherKey});
  await put(scope.key,4,{title:'同对象号'},{record_id:'1'});
  await put(scope.key,5,{title:'商品冲突'},{product_id:ids[0]});
  await put(scope.key,6,{image_url:'http://p.tiktokcdn.com/item.png'});
  await put(otherKey,0,{title:'泰国店同号',ai:true});
  const sites=async()=>(await request('overview',web)).data.shops;
  const current=async()=>(await sites()).find(s=>s.key===scope.key);
  const expected=[{record_id,product_id:ids[0],title:'原题 A',image_url},
    {record_id,product_id:ids[1],title:'仅标题',image_url:null},
    {record_id,product_id:ids[2],title:null,image_url}];
  const before=await current();
  assert.deepEqual(before.penaltyProducts,expected);
  // No usable photo or title on this confirmed pair. The number is
  // available to the website but cannot be replaced by a catalog photo.
  assert.deepEqual(before.penaltyReferences,[{record_id,product_id:ids[6]}]);
  assert.doesNotMatch(JSON.stringify(before),/http:\/\/p\.tiktokcdn/);
  assert.equal(before.productRisk,undefined);
  assert.deepEqual(before.snapshot,snapshot);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/penaltyProducts|penaltyReferences|原题|同号|他店样本/);
  const task=await start(1),items=[{...product(1),title:'改名后的新标题'}];
  await upload(task,items);
  await complete(task,items);
  assert.deepEqual((await current()).penaltyProducts,expected);
  assert.deepEqual((await current()).productRisk,{live:1,penalized:1,removed:0,detected:null,coverage:{checked:0,total:1,complete:false}});
  const page=(await request('products',web,{page:'products',shop:scope.key,tab:'all'})).data;
  assert.equal(page.visible[0].title,items[0].title);
  assert.doesNotMatch(JSON.stringify(page),/原题|无关信息|混站|商品冲突/);
  const link=(await send('overview')).bindings.find(g=>g.bindingKey===scope.bindingKey);
  await send('shops/unbind',{bindingKey:scope.bindingKey,revision:link.revision});
  assert.equal(await current(),undefined);
  assert.deepEqual((await sites())[0].penaltyProducts,[{record_id,product_id:ids[0],title:'泰国店同号',image_url:null}]);
  assert.equal((await db.query('SELECT 1 FROM operations_product_evidence')).rows.length,8);
});

test('105/159/163: website risk counters follow complete lists, retained detections and a later title change',{skip},async t=>{
  const {start,db,send,web,website,request,upload,complete,advance}=await setup(t);
  const items=[product(1),product(2)];
  const check=async(expected,session=web)=>{
    const summary=(await request('overview',session)).data.shops[0].productRisk;
    const page=(await request('products',session,{page:'products',shop:scope.key,include:'1'})).data;
    const {live,penalized,removed,detected,coverage}=page.totals;
    assert.deepEqual(summary,{live,penalized,removed,detected,coverage});
    assert.deepEqual(summary,expected);
    assert.doesNotMatch(JSON.stringify(await send('overview')),/productRisk|detected_at|模拟商品/);
  };
  const initial=await start(2);
  await upload(initial,items);
  await complete(initial,items);
  await check({live:null,penalized:null,removed:null,detected:null,coverage:{checked:0,total:2,complete:true}});
  for(const [i,{product_id,title}] of items.entries()){
    await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',
      [scope.key,product_id,JSON.stringify({title,detected_at:startTime,...(i?{}:{penalty:{key:scope.key,record_id:'11001',product_id}})})]);
    await check({live:1,penalized:1,removed:0,detected:i+1,coverage:{checked:i+1,total:2,complete:true}});
  }
  advance(20*hour);
  const shorter=await start(1);
  await check({live:1,penalized:1,removed:0,detected:2,coverage:{checked:2,total:2,complete:false}});
  await complete(shorter,[items[1]]);
  await check({live:0,penalized:0,removed:1,detected:2,coverage:{checked:1,total:1,complete:true}});
  advance(20*hour);
  const changed=await start(1),update={...items[1],title:'新标题',update_time:9000};
  await upload(changed,[update]);
  await complete(changed,[update]);
  await request('overview',web,undefined,401);
  await check({live:null,penalized:null,removed:1,detected:1,coverage:{checked:0,total:1,complete:true}},await website());
});

test('166–168 verified receipts, stale results and cross-site warnings agree on the dashboard, list and badges',{skip},async t=>{
  const {start,db,send,web,request,upload,complete,advance,restart}=await setup(t);
  const other={...shop,bindingKey:'9007199254740994123TH',name:'模拟 B 店',region:'TH',origin:'https://seller-th.tiktok.com'};
  const peer={key:operationsShopKey(other),bindingKey:other.bindingKey};
  await send('shops/bind',{shop:other});
  await send('product-flags',{name:'risk_badges_enabled',enabled:true});
  const items=[1,2,3,4].map(i=>({...product(i),image_url:'https://p.tiktokcdn.com/fixture/'+i+'.png'}));
  const put=async(index,media,delta={})=>{
    const {product_id}=items[index],requestId='test_receipt_'+index;
    const account='local-check-only';
    const result={title_infringement:true,title_reason:'标题含判罚库品牌词 X',image_infringement:true,
      image_reason:'仅本机核对',infringement_probability:83,infringement_probability_text:'83%',...delta};
    const check={key:scope.key,product_id,account,http:200,task:{userScope:account,requestId,createdAt:startTime},
      reply:{requestId,status:'SUCCESS',result}};
    await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',
      [scope.key,product_id,JSON.stringify({...media,check,removed:false})]);
  };
  await put(0,items[0]);
  await put(1,items[1],{image_infringement:false});
  await put(2,items[2],{image_checked:false});
  await put(3,{});
  const review=async(expected)=>{
    const overview=(await request('overview',web)).data.shops;
    const page=(await request('products',web,{page:'products'})).data;
    assert.equal(page.total,expected?2:0);
    for(const grant of [scope,peer]){
      const site=overview.find(s=>s.key===grant.key);
      const badges=await send('products/risks',grant);
      const rows=page.visible.filter(p=>p.key===grant.key);
      assert.equal(badges.enabled,true);
      const known=expected?{live:1,penalized:0,removed:0}:{live:null,penalized:null,removed:null};
      assert.deepEqual(site.productRisk,site.productSyncedAt?
        {...known,detected:null,coverage:{checked:0,total:4,complete:true}}:undefined);
      const reason=grant===scope?'AI检测':'其他店铺同款 AI 检出';
      const picks=list=>list.map(({product_id,reasons})=>[product_id,reasons]);
      assert.deepEqual(picks(rows),expected?[[items[0].product_id,[reason]]]:[]);
      assert.deepEqual(picks(badges.products),picks(rows));
      assert.doesNotMatch(JSON.stringify([badges,site,rows]),/test_receipt_|local-check-only|仅本机核对|判罚库品牌词|83%/);
    }
  };
  await review(false);
  for(const site of [shop,other]){
    const batch=await start(items.length,undefined,site);
    await upload(batch,items);
    await complete(batch,items);
  }
  await review(true);
  await restart();
  await review(true);
  // A published flag and a valid receipt must not override conflicting
  // listing identity. Recompute the dashboard, website and device together.
  const replace=async value=>db.query('UPDATE operations_product_evidence SET evidence=$3 WHERE shop_key=$1 AND product_id=$2',
    [scope.key,items[0].product_id,JSON.stringify(value)]);
  const {rows:[{evidence}]}=await db.query('SELECT evidence FROM operations_product_evidence WHERE shop_key=$1 AND product_id=$2',
    [scope.key,items[0].product_id]);
  for(const bad of [{key:peer.key},{product_id:items[2].product_id}]) {
    await replace({...evidence,...bad,ai:true,detected_at:startTime});
    await review(false);
  }
  const {title,image_url:imageUrl,product_id:productId}=items[0];
  const scoped={...evidence.check.task,productId,sellerId:shop.sellerId,region:shop.region,origin,
    key:infringementKey({title,imageUrl,country:shop.region},evidence.check.account)};
  const setTask=async task=>replace({...evidence,check:{...evidence.check,task}});
  await setTask(scoped);
  await review(true);
  for(const change of [{origin:other.origin},{sellerId:'9007199254740993235'},{region:other.region},
      {productId:items[1].product_id},{key:infringementKey({title,imageUrl,country:other.region},evidence.check.account)}]){
    await setTask({...scoped,...change});
    await review(false);
  }
  await replace(evidence);
  await review(true);
  advance(20*hour);
  const next=await start(items.length);
  const replacement={...items[0],title:'已修改标题',update_time:2000};
  await upload(next,[replacement]);
  await complete(next,[replacement,...items.slice(1)]);
  await review(false);
  assert.equal((await db.query('SELECT 1 FROM operations_product_evidence')).rows.length,4);
});

test('159–174 owner keywords, risk signals, read scopes and revocation use separate authenticated views',{skip},async t=>{
  const {start,db,a,b,send,web,request,upload,complete}=await setup(t);
  const task=await start(2),items=[product(1),product(2)];
  await upload(task,items);
  await complete(task,items);
  const page=async v=>(await request('products',web,{page:'products',...v})).data;
  const add=async(input,status)=>(await request('keywords/add',web,input,status)).data;
  await request('products',a,{page:'products'},403);
  await request('products',{origin:web.origin},{page:'products'},401);
  await send('products/risks',scope,401,web);
  const all=await page({tab:'all'});
  assert.equal(all.total,2);assert.equal(all.sites[0].completedAt,startTime);
  assert.doesNotMatch(JSON.stringify(all),/private|seller_sku|device_digest/);
  assert.equal((await page({})).totals.live,null);
  await add({keyword:'  '},400);
  await add({keyword:'全局',audience:'global'},400);
  assert.equal((await add({keyword:' 模拟商品 1 ',violationReason:'演示原因'})).saved,true);
  assert.equal((await add({keyword:'模拟商品 1'})).duplicate,true);
  const word=(await page({page:'keywords',audience:'self'})).visible[0];
  assert.equal(word.reason,'演示原因');
  assert.equal(word.audit,'effective');
  assert.equal(word.is_mine,true);
  assert.equal(word.can_delete,true);
  assert.equal((await page({})).visible[0].product_id,items[0].product_id);
  assert.equal((await page({})).totals.detected,null);
  const risks=async(extra={})=>send('products/risks',{...scope,...extra},200,b);
  assert.equal((await risks()).enabled,false);
  await send('product-flags',{name:'risk_badges_enabled',enabled:true});
  assert.equal((await risks()).products.length,1);
  assert.equal((await risks({bindingKey:'777SG'})).enabled,false);
  assert.deepEqual((await request('overview',web)).data.shops[0].productRisk,{live:1,penalized:0,removed:0,detected:null,
    coverage:{checked:0,total:2,complete:true}});
  assert.doesNotMatch(JSON.stringify(await send('overview')),/productRisk|private|模拟商品/);
  await db.query(`INSERT INTO operations_keywords (keyword,reason,audience,audit,created_by,updated_at)
    VALUES ('模拟商品 2','审核','global','pending','local-fixture',1),('私有','X','self','effective','other',1)`);
  const words=await page({page:'keywords'});
  assert.equal(words.total,2);
  const globalId=words.visible.find(k=>k.audience==='global').id;
  assert.equal(words.visible.find(k=>k.id===globalId).is_mine,true);
  assert.equal(words.visible.find(k=>k.id===globalId).can_delete,false);
  await db.query(`INSERT INTO operations_keywords (keyword,reason,audience,audit,created_by,updated_at)
    VALUES ('其他账号公开示例','审核','global','approved','other',2)`);
  const shared=(await page({page:'keywords',keyword:'other',is_mine:true})).visible;
  assert.deepEqual(shared.map(k=>[k.keyword,k.is_mine,k.can_delete]),[['其他账号公开示例',false,false]]);
  await request('keywords/remove',web,{id:shared[0].id,is_mine:true,can_delete:true},409);
  await request('keywords/remove',web,{id:globalId,can_delete:true,audience:'self'},409);
  await request('keywords/remove',web,{id:globalId},409);
  await request('keywords/remove',web,{id:word.id});
  await request('keywords/remove',web,{id:word.id},409);
  assert.equal((await page({})).total,0);
  await db.query("UPDATE operations_keywords SET audit='approved' WHERE audience='global'");
  assert.equal((await page({})).total,1);
  await db.query(`INSERT INTO operations_brands (keyword,region,source,occurrences,reason,evidence,ignored)
    VALUES ('模拟商品 1','TH','手工',15,'x','x',false),('模拟商品 1',null,'手工',5,'x','x',true)`);
  assert.equal((await page({})).total,1);
  await db.query("UPDATE operations_brands SET region='SG' WHERE NOT ignored");
  assert.equal((await page({level:'medium'})).total,1);
  assert.equal((await page({page:'penalty-library',region:'SG'})).total,1);
  const sample={brand:items[0].title,category:'知识产权',title:'境外判罚',region:'MY',seller_id:'foreign',brand_scope:'TH'};
  await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',
    [scope.key,items[0].product_id,JSON.stringify({title:items[0].title,samples:[sample]})]);
  const source=async()=> (await page({level:'medium'})).visible[0].samples[0];
  assert.equal((await source()).brand_scope,'SG');
  assert.equal((await source()).region,'MY');
  assert.equal((await source()).seller_id,undefined);
  assert.doesNotMatch(JSON.stringify(await risks()),/brand_scope|境外判罚|foreign/);
  // Changing active scope hides a country row, but never removes its
  // original ticket, nor allows the ignored global to shadow it later.
  await db.query('UPDATE operations_brands SET ignored=false WHERE region IS NULL');
  const library=fields=>page({page:'penalty-library',...fields});
  const covered=await library({});
  assert.equal(covered.total,1);
  assert.equal(covered.visible[0].region,null);
  assert.match(covered.visible[0].id,/^\d+$/);
  assert.equal((await library({region:'SG'})).total,0);
  assert.equal((await source()).brand_scope,undefined);
  await db.query("UPDATE operations_brands SET ignored=true WHERE region='SG'");
  assert.equal((await source()).brand_scope,'global');
  await db.query("UPDATE operations_brands SET region='*' WHERE region IS NULL");
  assert.equal((await library({region:'global'})).total,1);
  assert.equal((await source()).brand_scope,'global');
  assert.equal((await source()).region,'MY');
  assert.deepEqual((await risks()).products.filter(p=>p.level==='medium').map(p=>p.product_id),[items[0].product_id]);
  await db.query("UPDATE operations_brands SET region=null WHERE region='*'");
  await db.query("UPDATE operations_brands SET ignored=false WHERE region='SG'");
  await db.query('UPDATE operations_brands SET ignored=true WHERE region IS NULL');
  assert.equal((await source()).brand_scope,'SG');
  assert.equal((await library({status:'active',region:'SG'})).visible[0].occurrences,15);
  assert.equal((await library({status:'ignored',region:'global'})).total,1);
  assert.equal((await page({level:'medium'})).total,1);
  const evidence={title:items[1].title,penalty:{key:scope.key,record_id:'111111',product_id:items[1].product_id,reason:'演示'},
    level:'high',ai:true,detected_at:startTime,samples:[{title:'公开标题',category:'知识产权',secret:'secret',seller_id:'foreign'}]};
  await db.query('INSERT INTO operations_product_evidence VALUES ($1,$2,$3)',[scope.key,items[1].product_id,JSON.stringify(evidence)]);
  const hit=await page({penalized:'1'});
  assert.deepEqual(hit.counts,[1,1,1,1]);
  assert.equal(hit.totals.detected,1);
  assert.equal(hit.totals.penalized,1);
  assert.doesNotMatch(JSON.stringify(hit),/secret|foreign/);
  const {bindings:[link]}=await send('overview');
  await send('shops/unbind',{bindingKey:scope.bindingKey,revision:link.revision});
  assert.equal((await page({tab:'all'})).total,0);
  assert.equal((await risks()).enabled,false);
  assert.equal((await db.query('SELECT * FROM operations_products')).rows.length,2);
});

async function analytics(t) {
  const f=await setup(t);
  const products=[product(0),product(1)];
  const enable=enabled=>f.send('product-flags',{name:'product_auto_sync_enabled',enabled});
  await enable(true);
  let at=startTime;
  const advance=ms=>{f.advance(ms);at+=ms;};
  const catalog=async(items=products)=>{
    const task=await f.start(items.length);
    await f.upload(task,items);
    await f.complete(task,items);
    return task.sequence;
  };
  const begin=(device,options)=>f.send('auto/start',{shop,performanceVersion:1,...options},200,device);
  const ids=(grant,device,status=200)=>f.send('products/performance-ids',{...scope,autoId:grant.autoId},status,device);
  const submit=(packet,status=200,device)=>f.send('products/performance',packet,status,device);
  const release=(grant,device)=>f.send('auto/finish',{key:scope.key,autoId:grant.autoId},200,device);
  const receipt=({autoId,sequence},device)=>f.send('products/performance-status',{...scope,autoId,sequence},200,device);
  const ticket=async(grant,device)=>{
    const {sequence,product_ids}=await ids(grant,device);
    assert.deepEqual(product_ids,products.map(p=>p.product_id));
    const dateRange=[at-7*24*hour,at].map(stamp=>new Date(stamp).toISOString().slice(0,10));
    return {...scope,autoId:grant.autoId,sequence,observedAt:at,timeZone:'UTC',dateRange};
  };
  return {...f,products,enable,advance,catalog,begin,ids,submit,release,receipt,ticket};
}

test('product insights backfill an existing catalog during its 20-hour window and survive a lost write receipt',{skip},async t=>{
  const {products,send,b,stored,catalog,begin,ticket,receipt,submit,release,restart}=await analytics(t);
  const offer={stock:0,currency:'USD',min_promotion_price:'0.0000',max_promotion_price:'7.10',
    promotions:[{promotion_id:'987',promotion_name:'活动'}]};
  const sequence=await catalog([{...products[0],offer:{...offer,secret:'hidden'},offerObservedAt:123},products[1]]);
  assert.equal((await send('auto/start',{shop})).skipped,'interval');
  const grant=await begin();
  assert.equal(grant.productEnabled,false);
  assert.equal(grant.performanceEnabled,true);
  const details=await ticket(grant);
  assert.equal(details.sequence,sequence);
  const stats={pv:0,order_cnt:3,gmv:{amount:'19.0000',currency:'USD'},product_card_ctr:0.125};
  const items=[{product_id:products[0].product_id,stats:{...stats,secret:'hidden'}},{product_id:products[1].product_id,stats:{}}];
  const input={...details,items};
  assert.deepEqual(await receipt(details),{saved:false});
  const result={saved:true,partial:true,nextSyncAt:startTime+20*hour};
  assert.deepEqual(await submit(input),result);
  assert.deepEqual(await submit(input),result);
  await submit({...input,items:items.toReversed()},409);
  const [first,second]=await stored();
  assert.deepEqual(first.item.offer,offer);
  assert.equal(first.item.offerObservedAt,startTime);
  assert.equal(second.item.offer,undefined);
  assert.deepEqual(first.performance,{bindingKey:scope.bindingKey,dateRange:details.dateRange,timeZone:'UTC',observedAt:startTime,stats});
  assert.deepEqual(second.performance.stats,{});
  assert.equal((await release(grant)).nextSyncAt,startTime+20*hour);
  await restart();
  assert.deepEqual(await receipt(details),result);
  assert.deepEqual(await receipt(details,b),{saved:false});
  assert.equal((await begin(b)).skipped,'interval');
  assert.doesNotMatch(JSON.stringify(await send('overview')),/timeZone|secret|performance|autoId|deviceDigest/);
});

test('product insight writes require an exact current inventory, browser calendar and live device grant',{skip},async t=>{
  const {products,send,b,web,stored,catalog,begin,ids,ticket,submit,enable,request}=await analytics(t);
  await catalog();
  const grant=await begin();
  await ids(grant,b,409);
  const details=await ticket(grant);
  const items=products.map(({product_id})=>({product_id,stats:{unit_sold_cnt:1}}));
  const body={...details,items};
  for(const invalid of [
    {sequence:body.sequence+1},{timeZone:'unknown'},{dateRange:['2026-12-07','2026-12-15']},
    {timeZone:'America/Los_Angeles'},{dateRange:['2026-12-07','2026-12-14']},{items:[items[0]]},
    {items:[items[0],items[0]]},{items:[items[0],{...items[1],product_id:'345'}]},
    {items:[items[0],{product_id:items[1].product_id}]},{failed:true},{retry:'limited'}
  ])await submit({...body,...invalid},400);
  await submit(body,409,b);
  assert.equal((await submit({...body,bindingKey:'123MY'})).skip,'unbound');
  assert.ok((await stored()).every(row=>row.performance===null));
  await enable(false);
  assert.equal((await submit(body)).skip,'disabled');
  await enable(true);
  await submit(body,409);
  const active=await begin();
  const refreshed=await ticket(active);
  const {bindingKey,revision}=(await send('overview')).bindings[0];
  await request('shops/shelve',web,{bindingKey,revision,shelved:true});
  await submit({...refreshed,items},409);
  assert.equal((await begin()).skipped,'shelved');
});

test('retry only product insights after errors, retain the old period on failure or a valid empty result',{skip},async t=>{
  const {products,b,stored,advance,catalog,begin,ticket,submit,release,restart}=await analytics(t);
  await catalog();
  const initial=await begin();
  const details=await ticket(initial);
  const items=products.map(({product_id})=>({product_id,stats:{pv:0}}));
  assert.equal((await submit({...details,items})).saved,true);
  await release(initial);
  const first=await stored();
  advance(20*hour);
  await catalog();
  let at=startTime+20*hour;
  for(const wait of [5,15,30,60,60]){
    const grant=await begin(b);
    assert.equal(grant.productEnabled,false);
    const task=await ticket(grant,b);
    const result=await submit({...task,failed:true},200,b);
    at+=wait*60000;
    assert.deepEqual(result,{saved:true,partial:true,nextSyncAt:at});
    assert.equal((await release(grant,b)).nextSyncAt,at);
    advance(wait*60000-1);
    assert.equal((await begin()).skipped,'interval');
    advance(1);
  }
  await restart();
  const retry=await begin();
  const packet=await ticket(retry);
  assert.equal((await submit({...packet,items:items.map(row=>({...row,stats:{}}))})).partial,true);
  await release(retry);
  const last=await stored();
  assert.deepEqual(last.map(row=>row.performance),first.map(row=>row.performance));
  assert.equal((await begin()).skipped,'interval');
});

test('empty and oversized shops cannot backfill a stale catalog or schedule five-minute insight loops',{skip},async t=>{
  const {begin,ids,release,send,advance}=await analytics(t);
  let at=startTime;
  for(const count of [0,10000]){
    const grant=await begin();
    const {autoId}=grant;
    assert.equal(grant.performanceEnabled,true);
    const {sequence}=await send('summary/start',{shop,autoId,observedAt:at,productVersion:1});
    await send('summary/finish',{key:scope.key,sequence,observedAt:at,group:'count',value:{count}});
    assert.equal((await ids(grant)).skip,count?'too_many':'empty');
    assert.equal((await release(grant)).nextSyncAt,at+6*hour);
    advance(5*60000);
    assert.equal((await begin()).skipped,'interval');
    advance(6*hour-5*60000);
    at+=6*hour;
  }
});

test('insight throttling and merchant challenges survive restarts, and date validation uses the observed local day',{skip},async t=>{
  const {advance,catalog,begin,ticket,submit,release,products,b,restart}=await analytics(t);
  await catalog();
  const first=await begin();
  const limited=await submit({...await ticket(first),failed:true,retry:'limited'});
  assert.equal(limited.nextSyncAt,startTime+hour);
  await release(first);
  advance(hour-1);
  await restart();
  assert.equal((await begin(b,{resumeMetrics:true})).skipped,'limited');
  advance(1);
  const active=await begin(b);
  const blocked=await submit({...await ticket(active,b),failed:true,retry:'blocked'},200,b);
  assert.equal(blocked.nextSyncAt,undefined);
  assert.equal((await release(active,b)).blocked,true);
  advance(hour);
  assert.equal((await begin()).skipped,'blocked');
  const restored=await begin(undefined,{resumeMetrics:true});
  const packet=await ticket(restored);
  const items=products.map(({product_id})=>({product_id,stats:{pv:0}}));
  const data={...packet,items,timeZone:'America/Los_Angeles',dateRange:['2026-12-07','2026-12-14']};
  assert.equal((await submit(data)).saved,true);
  assert.equal((await release(restored)).nextSyncAt,startTime+20*hour);
});

test('a revoked binding cannot consume insights or revive the old ticket through a later rebind',{skip},async t=>{
  const {catalog,begin,ticket,submit,send}=await analytics(t);
  await catalog();
  const grant=await begin();
  const packet=await ticket(grant);
  const {bindings:[{bindingKey,revision}]}=await send('overview');
  await send('shops/unbind',{bindingKey,revision});
  assert.equal((await submit({...packet,failed:true})).skip,'unbound');
  const newShop={...shop,bindingKey:'987654321SG'};
  await send('shops/bind',{shop:newShop},409);
  assert.equal((await begin()).skipped,'unbound');
  assert.equal((await begin(undefined,{shop:newShop})).skipped,'unbound');
  const {rebind}=await send('shops/status',{shop,reconnect:true});
  await send('shops/bind',{shop,rebindTicket:rebind.ticket});
  await submit({...packet,failed:true},409);
  assert.notEqual((await begin()).autoId,grant.autoId);
});
