import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from './acceptance-fixture.mjs';

const sellerId='9007199254740993123', bindingKey=sellerId+'-DEFT';
const merchant=region=>({sellerId,bindingKey,region,origin:'https://seller-'+region.toLowerCase()+'.tiktok.com',name:'模拟 '+region+' 店'});
const path='shops/remark';
const byRegion=(shops,region)=>shops.find(s=>s.region===region);

test('116: website-only labels are independent by site, survive a restart and do not overwrite an overlapping edit', async t=>{
  const a=await fixture(t,{fixtureMode:false}),device=await a.device(),web=await a.website(),other=await a.website();
  for(const region of ['SG','TH'])await a.request('device/shops/bind',device,{shop:merchant(region)});
  const read=async()=> (await a.request('overview',web)).data;
  const saved=await read(),[grant]=saved.bindings;
  const key=byRegion(saved.shops,'SG').key,second=byRegion(saved.shops,'TH').key;
  const input={bindingKey,revision:grant.revision,key,remarkRevision:0,remark:' 货架 <北> & "1" '};
  const original=await a.request('device/overview',device);
  await a.request(path,{origin:web.origin},input,401);
  await a.request(path,{...device,origin:web.origin},input,401);
  await a.request(path,{...web,origin:'https://other.invalid'},input,403);
  await a.request('device/'+path,device,input,404);
  for(const patch of [{remark:'字'.repeat(51)},{remark:23},{remark:'一\n二'},{remark:'\ud800'},{remark:'\x00'},
    {remarkRevision:'0'},{revision:-1},{key:123},{avatar_url:'https://example.invalid/x'}])
    await a.request(path,web,{...input,...patch},400);
  for(const patch of [{key:'other'},{bindingKey:'222US'},{revision:0},{remarkRevision:1}])
    await a.request(path,web,{...input,...patch},409);
  assert.deepEqual(await read(),saved);
  const receipt=(await a.request(path,web,input)).data;
  assert.deepEqual(receipt,{ok:true,key,remarkRevision:1});
  await a.request(path,other,{...input,remark:'过时的备注'},409);
  await a.request(path,other,{...input,key:second,remark:'字'.repeat(50)});
  await a.restart();
  const changed=await read();
  assert.deepEqual(changed.bindings,saved.bindings);
  assert.deepEqual(byRegion(changed.shops,'SG'),{...byRegion(saved.shops,'SG'),remark:input.remark.trim(),remarkRevision:1});
  assert.equal(byRegion(changed.shops,'TH').remark.length,50);
  assert.deepEqual(await a.request('device/overview',device),original);
  const concurrent=await Promise.all([web,other].map((w,i)=>a.request(path,w,{...input,remarkRevision:1,remark:'并发'+i},[200,409])));
  assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
  assert.equal(byRegion((await read()).shops,'SG').remark,'并发'+concurrent.findIndex(x=>x.status===200));
  await a.request(path,web,{...input,remarkRevision:2,remark:'  '});
  await a.request(path,other,input,409);
  const clear=byRegion((await read()).shops,'SG');
  assert.deepEqual(clear,{...byRegion(saved.shops,'SG'),remarkRevision:3});
  await a.request('device/shops/bind',device,{shop:{...merchant('TH'),name:'换店名',remark:'改写',avatar_url:'https://p.tiktokcdn.com/a'}});
  const th=byRegion((await read()).shops,'TH');
  assert.equal(th.name,'换店名');
  assert.equal(th.remark.length,50);
  assert.equal(th.avatar_url,undefined);
  const products=(await a.request('products',web,{page:'products',tab:'all'})).data;
  assert.equal(products.sites.find(s=>s.key===second).remark,th.remark);
  await a.request('logout',web,{});
  await a.request(path,web,{...input,remarkRevision:3},401);
});

test('116: changing grants, stale links and duplicate owners cannot redirect a remark',async t=>{
  const a=await fixture(t),device=await a.device(),web=await a.website();
  const {data:{shop:{key}}}=await a.request('device/shops/bind',device,{shop:merchant('SG')});
  const input={bindingKey,revision:1,key,remarkRevision:0,remark:'保留'};
  await a.request('device/shops/ignore',device,{keys:[key],ignored:true});
  await a.request('shops/shelve',web,{bindingKey,revision:1,shelved:true});
  await a.request(path,web,input,409);
  await a.request(path,web,{...input,revision:2});
  const read=async()=> (await a.request('overview',web)).data.shops;
  const [shop]=await read();
  assert.ok(shop.shelved&&shop.ignored&&shop.remark===input.remark);
  await a.request('shops/shelve',web,{bindingKey,revision:2,shelved:false});
  await a.request('device/shops/unbind',device,{bindingKey,revision:3});
  await a.request(path,web,{...input,revision:4,remarkRevision:1},409);
  assert.deepEqual(await read(),[]);
  for(const grant of ['111TH','222TH'])await a.request('device/shops/bind',device,{shop:{...merchant('TH'),bindingKey:grant}});
  const [ambiguous]=await read();
  await a.request(path,web,{...input,bindingKey:'111TH',key:ambiguous.key},409);
  assert.deepEqual(await read(),[ambiguous]);
});
