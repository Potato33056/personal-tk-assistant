import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {operationsShopKey} from '../src/operations-model.js';
import {selectionReading,selectionSheet} from '../operations-service/web-selection-model.js';
import {sourceDetails} from '../operations-service/web-selection-source-model.js';
import {ownerPenalties,ownerEvidence,loadOwnerData,ownerSelection} from '../operations-service/owner-data.mjs';

const require=createRequire(new URL('../operations-service/package.json',import.meta.url));
let skip=false;
try{for(const pkg of ['pg','@electric-sql/pglite'])require.resolve(pkg);}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;skip='requires operations-service dependencies';}
const shop={name:'本机甲店',bindingKey:'9007199254740994123SG',sellerId:'9007199254740993234',region:'SG',origin:'https://seller-sg.tiktok.com'};
const key=operationsShopKey(shop),record_id='7234567890123456789',product_id='9234567890123456789';
const ref={...shop,record_id,product_id};
const username='local-fixture';
async function open(t,ownerData){
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{origin:'http://127.0.0.1:18040',fixtureMode:false,ownerData});
  const web=await f.website(),device=await f.device();
  const request=async(route,input,status=200)=>(await f.request(route,route.startsWith('device/')?device:web,input,status)).data;
  return {...f,request,web};
}

test('175/179: the distributed JSON example yields three suppliers and 25 yuan profit without any external calls',async()=>{
  const data=await loadOwnerData(new URL('../operations-service/owner-data.example.json',import.meta.url));
  const source=await ownerSelection({exec:async()=>{},query:async()=>({rows:[]})},data.selection);
  const {rows:[item]}=selectionReading(await source.read({site:'TH'}),'TH');
  assert.deepEqual(item.quote,{count:3,medianTwice:5800,profit:2500,marginBps:2500});
  assert.equal(item.supply,'available');
});

test('179/181: total cost alone is enough for profit, never invent suppliers or availability',async()=>{
  const data=await loadOwnerData(new URL('../operations-service/owner-data.example.json',import.meta.url));
  const [a]=data.selection;
  delete a.offers;
  const db={exec:async()=>{},query:async()=>({rows:[]})};
  const source=await ownerSelection(db,[a,{...a,id:'two',cost:11000},{...a,id:'three',cost:null}]);
  const {rows}=selectionReading(await source.read({site:a.site}),a.site);
  assert.deepEqual(rows.map(r=>r.estimate?.profit),[2500,-1000,undefined]);
  assert.ok(rows.every(r=>r.quote===null&&r.supply===null));
  const csv=await selectionSheet(rows,a.site).text();
  assert.deepEqual(csv.trim().split('\r\n').slice(1).map(s=>s.split(',').slice(-4).join(',')),
    ['"","","25","25"','"","","-10","-10"','"","","",""']);
});

test('73/125/163/172: owner references use a unique current ticket and the same authorized site',async t=>{
  const rows=[ref,{...ref,product_id:product_id+'1'},{...ref,product_id:1234567890},{...ref,product_id:'123456',region:'TH'},
    {...ref,bindingKey:'other',product_id:'333333'},{...ref,record_id:'9876'}];
  const read=tickets=>ownerPenalties(rows).references({query:async()=>({rows:[{key,binding_key:shop.bindingKey,
    seller_id:shop.sellerId,region:shop.region,tickets}]})});
  assert.deepEqual((await read([{record_id}])).map(p=>p.product_id),[product_id,product_id+'1']);
  assert.deepEqual(await read([{record_id},{record_id}]),[]);
  assert.deepEqual(await read([{record_id,product_id:'000000'}]),[]);
  assert.equal(await loadOwnerData(),null);
});

test('73/163/172: offline batches use only listed ticket products, retaining exact long IDs and partial results',async t=>{
  const second='9234567890123456790',outside='9234567890123456791';
  const reply=(record_id,code=0)=>({code,data:{detail:{record_id,dynamic_expression:{product_modules:[
    {product_expressions:[{product_id,product_name:'原  标题',private:'不得带出'},
      {product_id:outside,product_name:'未列入的商品'}]}]}}}});
  const records=[{record_id,product_id},{record_id,product_id:second},{record_id,object_id:outside},
    {record_id,product_id},{record_id:'711',product_id}];
  const batch={...shop,missing:{records,query_limit:1},replies:[reply('711',1),reply('712'),null,reply(record_id)]};
  const data={username,penaltyBatches:[batch,{...batch,region:'TH'},{...batch,bindingKey:'other'},null,
    {...batch,missing:{enabled:false,records:[{record_id,product_id:outside}]}}]};
  const temp=await mkdtemp(join(tmpdir(),'xg-evidence-'));
  const file=join(temp,'group.json');
  await writeFile(file,'\ufeff'+JSON.stringify(data).replace(/"(\d{19})"/g,'$1'));
  t.after(async()=>{await unlink(file);await rmdir(temp);});
  const source=ownerEvidence(await loadOwnerData(file));
  const read=region=>source.references({query:async()=>({rows:[{key,binding_key:shop.bindingKey,
    seller_id:shop.sellerId,region,tickets:[{record_id},{record_id:'711'},{record_id:'712'}]}]})});
  const matches=await read('SG');
  assert.deepEqual(matches.map(p=>[p.record_id,p.product_id,p.title]),
    [[record_id,product_id,'原 标题'],[record_id,second,''],['711',product_id,'']]);
  assert.doesNotMatch(JSON.stringify(matches),/不得带出|未列入的商品|private/);
  assert.deepEqual(await read('MY'),[]);
});

test('73/163/172: the documented batch can be used as-is against an authorized site',async()=>{
  const doc=await readFile(new URL('../notes/operations-owner-data.md',import.meta.url),'utf8');
  const example=doc.split('```json').slice(1).map(block=>JSON.parse(block.split('```')[0]))
    .find(data=>data.penaltyBatches);
  const source=ownerEvidence(example);
  const links=await source.references({query:async()=>({rows:[{key,binding_key:shop.bindingKey,
    seller_id:shop.sellerId,region:shop.region,tickets:[{record_id}]}]})});
  assert.deepEqual(links.map(l=>[l.product_id,l.title]),[[product_id,'模拟工单当时的商品']]);
});

test('73/125/163/172/206: owner catalog lookup supplements only verified pairs and retracts on removal', {skip},async t=>{
  const ownerData={username,penalties:[ref,{...ref,product_id:product_id+'1',title:'当时标题',image_url:'javascript:bad'}]};
  const {request,db,restart}=await open(t,ownerData);
  await request('device/shops/bind',{shop});
  const overview=async()=> (await request('overview')).shops[0];
  const catalog=async()=> (await request('products',{page:'products',penalized:'1',include:'1'})).visible;
  assert.deepEqual(await catalog(),[]);
  await db.query('UPDATE operations_shops SET snapshot=$1 WHERE shop_key=$2',[JSON.stringify({
    violations:{complete:true,records:[{record_id,reason:'商品说明'}]}}),key]);
  await db.query('INSERT INTO operations_products(shop_key,product_id,item) VALUES ($1,$2,$3)',
    [key,product_id,JSON.stringify({product_id,title:'当前标题',seller_sku:'private'})]);
  const data=await overview(),links=data.penaltyProducts;
  assert.equal(links.length,2);
  const original=links.find(p=>p.product_id===product_id);
  assert.equal(original.title,null);
  assert.deepEqual(original.listing,{title:'当前标题',image_url:null});
  assert.ok(links.every(p=>p.owner&&!p.image_url));
  assert.equal(links.find(p=>p.product_id!==product_id).title,'当时标题');
  assert.doesNotMatch(JSON.stringify(data),/private|javascript:/);
  assert.doesNotMatch(JSON.stringify(await request('device/overview')),/penaltyProducts|当前标题|当时标题/);
  const picks=await catalog();
  assert.equal(picks.length,2);
  assert.ok(picks.every(r=>r.penalty.owner&&!r.reasons.includes('AI检测')));
  assert.equal((await db.query('SELECT * FROM operations_product_evidence')).rows.length,0);
  ownerData.penalties=[];
  await restart();
  assert.equal((await overview()).penaltyProducts,undefined);
  assert.deepEqual(await catalog(),[]);
  assert.equal((await db.query('SELECT * FROM operations_products')).rows.length,1);
});

test('159/167: on-sale results follow the actual receipt time, title, site, image, task and active grant', {skip},async t=>{
  const checkedAt=Date.UTC(2026,11,15),requestId='task_local_001',title='模拟水杯';
  const reply={requestId,status:'SUCCESS',result:{title_infringement:true,image_infringement:false,
    infringement_probability:76,title_reason:'模拟解释，不向外展示'}};
  const receipt={...ref,title,checkedAt,requestId,reply,http:200};
  const {request,db,advance,web,website}=await open(t,{username,checks:[receipt,{...receipt,region:'US'},
    {...receipt,checkedAt:checkedAt+5000,title:'已更换'},{...receipt,requestId:'unrelated'},
    {...receipt,image_url:'https://p.tiktokcdn.com/a/old.png'}]});
  await request('device/shops/bind',{shop});
  await request('device/product-flags',{name:'risk_badges_enabled',enabled:true});
  await db.query('INSERT INTO operations_products(shop_key,product_id,item) VALUES ($1,$2,$3)',
    [key,product_id,JSON.stringify({product_id,title})]);
  const query=async()=> (await request('products',{page:'products'})).visible;
  const badges=()=>request('device/products/risks',{key,bindingKey:shop.bindingKey});
  const [p]=await query();
  assert.deepEqual(p.reasons,['AI检测']);
  assert.equal(p.detected_at,checkedAt);
  assert.equal(p.ownerCheck,true);
  assert.doesNotMatch(JSON.stringify([p,await badges()]),/模拟解释|task_local/);
  assert.equal((await request('overview')).shops[0].productRisk.live,1);
  await db.exec('UPDATE operations_products SET removed=true');
  assert.equal((await badges()).products.length,0);
  await db.exec('UPDATE operations_products SET removed=false');
  await db.query('UPDATE operations_products SET item=$1',[JSON.stringify({product_id,title:'新标题'})]);
  assert.equal((await query()).length,0);
  await db.query('UPDATE operations_products SET item=$1',[JSON.stringify({product_id,title})]);
  advance(15*86400000-1);
  Object.assign(web,await website());
  assert.equal((await query()).length,1);
  advance(1);
  assert.equal((await query()).length,0);
  assert.equal((await request('overview')).shops[0].productRisk,undefined);
  assert.equal((await db.query('SELECT * FROM operations_product_evidence')).rows.length,0);
});

test('175/176/179/181: self-supplied list, per-site favorites, profitable offers, gaps and safe export', {skip},async t=>{
  const offers=[1000,3000,2000,4001].map((buy,i)=>({name:'报价'+i,match:true,buy,cost:i===1?10000:null}));
  const first={site:'SG',id:product_id,shop:'甲',title:'=原标题',price:20,sales:11,previous:10,yuan:160,cost:12000,offers,extra:'private'};
  const data={username,selection:[first,first,{...first,id:'2',cost:null,offers:[{match:true,buy:-1}]},
    {...first,id:'3',currency:'THB'},{...first,id:'4',price:null},{...first,site:'TH'}]};
  const {request,restart}=await open(t,data);
  const list=(site='SG')=>request('selection/list',{site});
  assert.equal((await request('overview')).selectionOwner,true);
  const result=await list();
  assert.doesNotMatch(JSON.stringify(result),/private|报价/);
  const {rows,skipped}=selectionReading(result,'SG');
  assert.equal(skipped,3);
  assert.equal(rows.length,2);
  assert.equal(rows[0].supply,'available');
  assert.deepEqual(rows[0].quote,{count:4,medianTwice:5000,profit:4000,marginBps:2500});
  assert.equal(rows[1].quote.profit,null);
  assert.equal(rows[1].supply,'unknown');
  const pick={site:'SG',id:product_id};
  const detail=sourceDetails(await request('selection/sources',pick),rows[0]);
  assert.deepEqual(detail.offers.map(o=>o.profit),[null,6000,null,null]);
  const draft={...pick,marked:true,revision:0};
  await request('device/selection/favorite',draft);
  await request('selection/favorite',draft,409);
  await restart();
  assert.equal((await list()).items[0].marked,true);
  assert.equal((await list('TH')).items[0].marked,false);
  const csv=await selectionSheet(rows,'SG').text();
  assert.match(csv,/星轨选品 · 自备清单/);
  assert.match(csv,/'9234567890123456789/);
  assert.match(csv,/'=原标题/);
  assert.doesNotMatch(csv,/模拟|样表|private|undefined/);
  data.username='other';
  await restart();
  assert.equal((await request('overview')).selectionOwner,undefined);
  await request('selection/list',{site:'SG'},404);
});
