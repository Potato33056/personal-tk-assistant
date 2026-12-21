import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {createSampleReader} from '../operations-service/read-grants.mjs';
import {openSampleTools} from '../operations-service/read-mcp.mjs';
import {readTools} from '../operations-service/read-contract.mjs';
import {readSample,sampleResult} from '../operations-service/read-sample.mjs';
import {websiteScope} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';
import {lastHealthSync} from '../operations-service/web-metrics.js';

const now=Date.parse('2026-12-16T12:00:00Z');
const make=()=>createSampleReader({clock:()=>now});
const get=(service,grant,path)=>service.request('/api/v1/tk/'+path,grant);
function reader(opts) {
  const service=make(),grant=service.owner(opts).grant();
  return (path,status=200)=>{
    const result=get(service,grant,path);
    assert.equal(result.status,status,path);
    assert.ok(result.body.request_id);
    if(status===200)assert.equal(result.body.data.sample,true);
    return result.body.data??result.body.error;
  };
}
const init={protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'local-test',version:'1'}};
const message=(id,method,params)=>({jsonrpc:'2.0',id,method,params});
const names=['tk_get_overview','tk_list_shops','tk_list_shop_health','tk_list_violations',
  'tk_list_risk_products','tk_list_deposits','tk_list_funds','tk_list_brand_words'];
const command=fileURLToPath(new URL('../operations-service/read-mcp.mjs',import.meta.url));

test('read grants only serve the eight public GET routes and can be revoked independently',()=>{
  const service=make(),account=service.owner(),a=account.grant(),b=account.grant();
  assert.notEqual(a.authorization,b.authorization);
  assert.equal(get(service,{},'shops').status,401);
  assert.equal(get(service,{authorization:'Bearer example'},'shops').status,401);
  assert.equal(get(service,{...a,method:'POST'},'shops').status,405);
  for(const path of ['shop','../shops','shops#other','%73hops','brand-words/delete','export','authorize'])
    assert.equal(get(service,a,path).status,404);
  assert.equal(get(service,a,'shops').status,200);
  assert.ok(a.revoke());
  assert.equal(get(service,a,'shops').status,401);
  assert.equal(get(service,b,'shops').status,200);
  assert.equal(get(make(),b,'shops').status,401);
  const denied=reader({enabled:false});
  for(const t of readTools)assert.equal(denied(t.route,403).code,'tk_access_denied');
});
test('204: personal samples have no read allowance, counting headers or purchase step',()=>{
  const service=make(),account=service.owner({siteKeys:['demo-US']});
  const a=account.grant(),b=account.grant();
  const client=openSampleTools();
  client.handle(message(1,'initialize',init));
  client.handle(message(undefined,'notifications/initialized'));
  for(let i=0;i<605;i++){
    const response=get(service,i%2?a:b,'shops?page_size=1');
    assert.equal(response.status,200);
    assert.deepEqual(response.headers,{});
    assert.equal(response.body.data.total,1);
    const call=client.handle(message(i+2,'tools/call',{name:'tk_list_brand_words',arguments:{page_size:1}}));
    assert.equal(call.result.isError,false);
    assert.equal(call.result.structuredContent.data.sample,true);
  }
  a.revoke();
  assert.equal(get(service,a,'shops').status,401);
  assert.equal(get(service,b,'shops').status,200);
  client.close();
});
test('an explicit upstream simulation enforces the rolling account limit across keys',()=>{
  let time=now;
  const service=createSampleReader({clock:()=>time,simulateUpstreamLimit:true}),account=service.owner();
  const a=account.grant(),b=account.grant();
  assert.deepEqual(get(service,{},'shops').headers,{});
  assert.deepEqual(get(service,service.owner({enabled:false}).grant(),'shops').headers,{});
  const reset=String(Math.ceil((now+60000)/1000));
  for(let i=0;i<600;i++) {
    const reply=get(service,i%2?a:b,'brand-words?page_size=1');
    assert.equal(reply.status,200);
    assert.deepEqual(reply.headers,{'X-RateLimit-Limit':'600','X-RateLimit-Remaining':String(599-i),'X-RateLimit-Reset':reset});
    assert.ok(!reply.body.headers);
  }
  assert.equal(get(service,a,'shops').headers['Retry-After'],'60');
  time+=59999;
  const limited=get(service,a,'shops');
  assert.equal(limited.status,429);
  assert.equal(limited.headers['Retry-After'],'1');
  assert.equal(limited.headers['X-RateLimit-Reset'],reset);
  assert.equal(get(service,account.grant(),'shops').status,429);
  assert.equal(get(service,service.owner().grant(),'shops').status,200);
  time++;
  const resumed=get(service,b,'shops');
  assert.equal(resumed.status,200);
  assert.equal(resumed.headers['X-RateLimit-Remaining'],'599');
  assert.equal(resumed.headers['Retry-After'],undefined);
});
test('ownership applies before filters, totals and detail lookups, shared words are independent',()=>{
  const us=reader({siteKeys:['demo-US']}),none=reader({siteKeys:[]});
  assert.equal(us('overview').shops.bound,1);
  assert.equal(us('shops?shelved=all').total,1);
  assert.equal(us('deposits?shop_id=DEMO-SG&region_code=SG',404).code,'sample_site_unavailable');
  assert.equal(us('funds?shop_id=DEMO-US&region_code=SG',404).code,'sample_site_unavailable');
  assert.equal(us('products?shop_id=DEMO-TH').total,0);
  for(const route of ['shops','shop-health','violations','products','deposits','funds']) {
    const data=us(route);
    assert.ok(data.items.length);
    assert.ok(data.items.every(s=>s.shop_id==='DEMO-US'));
    assert.equal(none(route).total,0);
  }
  assert.equal(none('overview').shops.bound,0);
  assert.equal(none('brand-words').total,us('brand-words').total);
});
test('health opt-out prevents detail and dashboard disclosures',()=>{
  const ask=reader({health:false});
  for(const route of ['violations','shop-health'])assert.equal(ask(route,409).code,'tk_shop_health_disabled');
  const home=ask('overview');
  assert.ok(!home.reviews&&!home.violations&&!Object.hasOwn(home.pending,'unreplied'));
  assert.ok(ask('shops').items.every(r=>r.health===null));
  assert.equal(ask('funds').total,8);
});
test('dashboard trends and reminders agree with list filters and the demo page',()=>{
  const ask=reader(),home=ask('overview');
  assert.deepEqual([home.shops.active,home.shops.shelved,home.shops.closed,home.shops.limited,home.shops.low,home.shops.knownScores],[7,1,1,1,1,1]);
  assert.equal(home.violations.total,42);
  assert.equal(home.violations.trend.length,30);
  assert.equal(home.violations.recent.length,6);
  assert.deepEqual(home.reviews,{unread:18,count:40,total:1183,rate:'3.4%'});
  assert.equal(home.pending.deposit_due,ask('deposits?issue=due').total);
  for(const n of [3,30])assert.equal(home.pending['due_'+n],ask('violations?due_days='+n).total);
  assert.equal(home.pending.unreplied,ask('shop-health').items.reduce((n,s)=>n+s.unreplied,0));
  assert.ok(home.deposits.some(r=>r.currency==='USD'));
});
test('204: overview exposes todo and the legacy pending for this grant only',()=>{
  for(const opts of [{},{siteKeys:[]},{siteKeys:['demo-US']},{siteKeys:['demo-GB']},{health:false}]) {
    const ask=reader(opts),home=ask('overview');
    assert.deepEqual(home.todo,home.pending);
    const {todo}=home;
    for(const sync of ['never','stale'])assert.equal(todo[sync],ask('shops?sync='+sync).total);
    assert.equal(todo.deposit_due,ask('deposits?issue=due').total);
    if(opts.health===false) {
      assert.deepEqual(Object.keys(todo).sort(),['deposit_due','never','stale']);
    } else {
      for(const n of [3,30])assert.equal(todo['due_'+n],ask('violations?due_days='+n).total);
      const selected=ask('shop-health').items;
      assert.equal(todo.unreplied,selected.length?selected.reduce((n,s)=>n+s.unreplied,0):null);
    }
    todo.stale=777;
    assert.notEqual(ask('overview').todo.stale,777);
  }
});
test('204: timestamps use the source section even if a newer partial attempt retained old details',()=>{
  const ctx={now,health:true,...readSample(now)};
  const s=ctx.shops.find(s=>s.region==='SG');
  ctx.shops=[s];
  const pick=(route,q={})=>sampleResult(route,ctx,{page:1,page_size:100,recent_limit:3,...q});
  const recent=now-15*60*1000,earlier=now-36*3600000;
  s.snapshot.violations.observedAt=earlier;
  s.snapshot.reviews.observedAt=recent;
  const health=pick('shop-health').items[0];
  assert.equal(health.synced_at,lastHealthSync(s));
  assert.equal(health.recent[0].synced_at,earlier);
  assert.equal(pick('violations').items[0].synced_at,earlier);
  const all=pick('products',{view:'all'}).items;
  assert.ok(all.length>0);
  const catalogTime=ctx.catalog.sites.find(site=>site.key===s.key).completedAt;
  assert.notEqual(catalogTime,s.productSyncedAt);
  assert.ok(all.every(item=>item.synced_at===catalogTime));
  const penalties=reader({siteKeys:['demo-VN']})('products?penalized=true');
  assert.ok(penalties.items.length);
  assert.ok(penalties.items.every(item=>item.synced_at===null));
  for(const [route,field,section] of [['deposits','deposit_flows','deposit'],['funds','payouts','funds']]) {
    const entry=s.summary[section];
    entry.observedAt=recent;
    entry.fieldObservedAt={[field]:earlier};
    const row=pick(route).items[0];
    const detail=pick(route,{shop_id:row.shop_id,region_code:row.region_code,limit:1});
    assert.equal(row.synced_at,recent);
    assert.equal(detail.synced_at,earlier);
    assert.equal(detail.items.length,1);
    delete entry.fieldObservedAt;
    assert.equal(pick(route,{shop_id:row.shop_id,region_code:row.region_code,limit:1}).synced_at,recent);
  }
});
test('204: the same website scope drives due deadlines and prioritized top-ups',()=>{
  const ctx={now,health:true,...readSample(now)};
  const ask=(route,q)=>sampleResult(route,ctx,{page:1,page_size:100,...q});
  const web=q=>websiteScope(ctx.shops,q,now,{demo:true});
  for (const days of [1,3,7,30,60,90]) {
    const expected=web({page:'violations',dueDays:String(days),sort:'deadline',direction:'asc'});
    assert.deepEqual(ask('violations',{due_days:days,sort:'deadline'}).items.map(r=>r.record_id),
      expected.rows.map(r=>r.record.record_id));
  }
  for(const issue of ['not_enough','payable','due']) {
    for(const direction of ['asc','desc']) {
      const expected=web({page:'deposits',sort:'balance',direction,issue});
      assert.deepEqual(ask('deposits',{issue,sort:'balance_'+direction}).items.map(r=>r.shop_id),
        expected.rows.map(r=>r.shop.sellerId));
    }
  }
  assert.equal(ask('deposits',{keyword:'DEMO-GB'}).items[0].withdrawn_at>0,true);
});
test('204: incorrect combinations name the known argument without echoing private values',()=>{
  const ask=reader();
  for(const [input,field] of [['funds?shop_id=private','region_code'],['deposits?region_code=TH','shop_id'],
    ['shops?tag=private&tag=private','tag'],['funds?shop_id=private&region_code=US&page=1','page'],
    ['products?view=all&level=high','level'],['products?state=removed','state'],['products?sort=price_desc','sort']]) {
    const {message}=ask(input,400);
    assert.ok(message.includes(field),message);
    assert.doesNotMatch(message,/private/);
  }
  assert.doesNotMatch(JSON.stringify(ask('shops?private=value',400)),/private|value/);
});
test('shop tags, name, code, sync, shelf and health filters preserve missing and zero values',()=>{
  const ask=reader();
  assert.equal(ask('shops?shelved=all').total,8);
  assert.equal(ask('shops?shelved=only').items[0].region_code,'GB');
  assert.equal(ask('shops?keyword=ex-us&region=us').items[0].remark,'北美家居店');
  assert.equal(ask('shops?keyword=北美家居店').items[0].shop_id,'DEMO-US');
  assert.deepEqual(ask('shops?tag=order_limited').items.map(s=>s.region_code),['PH']);
  assert.equal(ask('shops?sync=never').total,0);
  assert.equal(ask('shops?sync=stale').total,0);
  assert.deepEqual(ask('shops').items.map(s=>s.region_code),['US','SG','TH','MY','PH','VN','ID']);
  assert.equal(ask('shops?sort=count_desc').items[0].count,64);
  assert.equal(ask('shops?sort=health_asc').items.at(-1).health,null);
  const result=ask('shop-health?severe=true&unreplied=true&recent_limit=1&sort=reviews_desc');
  assert.deepEqual(result.items.map(s=>s.reviews),[11,8,4]);
  assert.ok(result.items.every(s=>s.recent.length===1&&s.severe>0&&s.unreplied>0));
});
test('violations accept documented filters, exact returned reasons and only eligible deadlines',()=>{
  const ask=reader(),rows=ask('violations?page_size=100').items;
  assert.equal(rows.filter(r=>r.products.length>0).length,9);
  assert.equal(ask('violations?keyword=P-US-0').items[0].products[0].product_id,'P-US-0');
  assert.equal(ask('violations?keyword=北美家居店').total,6);
  assert.equal(ask('violations?country=US&keyword=V-US-0').total,1);
  assert.equal(ask('violations?kind=service').total,8);
  assert.equal(ask('violations?punishment=withdraw_freeze').total,2);
  const pending=ask('violations?appeal=pending');
  assert.equal(pending.total,12);
  assert.ok(pending.items.every(r=>r.appeal_deadline>now&&r.appeal!=='申诉中'));
  assert.equal(ask('violations?appeal=appealing').total,3);
  assert.equal(ask('violations?appeal=unappealed').total,9);
  const reason=ask('violations').reasons[0];
  assert.equal(ask('violations?reason='+encodeURIComponent(reason)).total,rows.filter(r=>r.reason===reason).length);
  const due=ask('violations?due_days=30&sort=deadline').items;
  assert.equal(due.length,12);
  assert.ok(due.every((r,i)=>r.appeal_deadline>now&&(!i||r.appeal_deadline>=due[i-1].appeal_deadline)));
  const ctx={now,health:true,...readSample(now)};
  const r=ctx.shops[0].snapshot.violations.records[0];
  Object.assign(r,{appeal_status:1,can_appeal:true,appeal_deadline:now+60*86400000});
  const find=days=>sampleResult('violations',ctx,{keyword:r.record_id,due_days:days,page:1,page_size:1}).total;
  assert.equal(find(59),0);
  assert.equal(find(60),1);
  r.can_appeal=false;
  assert.equal(find(90),0);
});
test('73/93/125/172/204: read-only searches and recent tickets only use evidence for the current shop and product',()=>{
  const ctx={now,health:true,...readSample(now)};
  const shop=ctx.shops.find(s=>s.region==='US');
  const id='V-US-0',product='P-US-0';
  const record=shop.snapshot.violations.records.find(r=>r.record_id===id);
  record.product_id=product;
  record.create_time=now-1000;
  const linked={record_id:id,product_id:product,key:shop.key,title:'本单标题',image_url:'https://sample.tiktokcdn.com/path/main.jpg'};
  const conflict={...linked,product_id:'wrong-product',title:'冲突的标题'};
  const other={...linked,key:'demo-TH',title:'别店的标题'};
  shop.penaltyProducts=[other,conflict,linked];
  const read=(route,args={})=>sampleResult(route,ctx,{page:1,page_size:100,recent_limit:20,...args});
  const ticket=()=>read('violations',{keyword:id}).items.find(r=>r.record_id===id);
  const expected=[{product_id:product,title:linked.title,image_url:linked.image_url}];
  assert.deepEqual(ticket().products,expected);
  assert.equal(read('violations',{keyword:conflict.product_id}).total,0);
  const row=read('shop-health').items.find(s=>s.shop_id===shop.sellerId);
  assert.deepEqual(row.recent.find(r=>r.record_id===id).products,expected);
  assert.deepEqual(read('overview').violations.recent.find(r=>r.record_id===id).products,expected);
  for(const image_url of [null,'https://example.invalid/main.jpg',linked.image_url+'?sign=private',linked.image_url+'#extra']){
    linked.image_url=image_url;
    assert.deepEqual(ticket().products,[{product_id:product,title:linked.title}]);
  }
  shop.snapshot.violations.records.push({...record});
  assert.deepEqual(ticket().products,[{product_id:product}]);
});

test('73/163/172/204: reverse search includes direct IDs without media and supplemental IDs on unique tickets only',()=>{
  const ctx={now,health:true,...readSample(now)};
  const s=ctx.shops.find(shop=>shop.region==='US'),product_id='P-US-0';
  const lookup=()=>sampleResult('products',ctx,{page:1,page_size:100,penalized:true})
    .items.find(p=>p.product_id===product_id).penalty.tickets;
  const original=s.snapshot.violations.records.find(r=>r.product_id===product_id);
  assert.ok(original);
  const direct={...original,record_id:'new-order'},supplement={...original,record_id:'supplement',product_id:null};
  s.snapshot.violations.records=[direct,supplement];
  const link={product_id,record_id:'supplement',title:'留存标题'};
  s.penaltyProducts=[...s.penaltyProducts,link,{...link},{...link,record_id:'expired'}];
  assert.deepEqual(lookup().sort(),['new-order','supplement']);
  s.penaltyProducts=[{...link,key:'demo-VN'}];
  assert.deepEqual(lookup(),['new-order']);
  s.snapshot.violations.records.push({...direct});
  assert.deepEqual(lookup(),[]);
});

test('93/125/204: duplicate ticket numbers do not inflate health badges or reorder the same published list',()=>{
  const ctx={now,health:true,...readSample(now)};
  const [a,b]=['US','TH'].map(region=>ctx.shops.find(shop=>shop.region===region));
  ctx.shops=[a,b];
  const first={...a.snapshot.violations.records[0],create_time:now-30000};
  const second={...first,record_id:'B1',create_time:now-20000};
  a.snapshot.violations.records=[first,{...first,create_time:now-1000},{...first}];
  a.snapshot.violations.total=3;
  b.snapshot.violations.records=[second,{...second,record_id:'B2'}];
  b.snapshot.violations.total=2;
  for(const sort of ['violations','latest']){
    const scope=websiteScope(ctx.shops,{page:'health',sort,direction:'desc'},now,{demo:true});
    assert.deepEqual(scope.stores.map(s=>s.region),['TH','US']);
    const html=renderWebsite(scope,{demo:true});
    assert.match(html,/已读 1 条/);
    const result=sampleResult('shop-health',ctx,{sort:sort+'_desc',page:1,page_size:10,recent_limit:3});
    assert.deepEqual(result.items.map(s=>[s.region_code,s.violations,s.recent.length]),[['TH',2,2],['US',1,1]]);
  }
  assert.equal(a.snapshot.violations.records.length,3);
  assert.equal(a.snapshot.violations.total,3);
});

test('89/90/92/204: read-only reminders and shop filters stay aligned across midnight, ignore, shelf and restore',()=>{
  const ctx={now:Date.parse('2026-12-16T16:00:00.450Z'),health:true,...readSample(now)};
  const sample=ctx.shops.find(s=>s.region==='US');
  ctx.shops=[sample];
  const cutoff=ctx.now-30*86400000;
  sample.snapshot.reviews.records=[{review_id:'edge',review_time:cutoff,is_replied:false,can_reply:true,star_level:1},
    {review_id:'old',review_time:cutoff-1,is_replied:false,can_reply:true,star_level:1}];
  const ask=(route,args={})=>sampleResult(route,ctx,{page:1,page_size:20,...args});
  const check=()=>{
    const expected=websiteScope(ctx.shops,{page:'health',unreplied:'1'},ctx.now,{demo:true});
    const items=ask('shop-health',{unreplied:true}).items;
    assert.deepEqual(items.map(r=>r.shop_id),expected.stores.map(s=>s.sellerId));
    assert.equal(items.reduce((n,r)=>n+r.unreplied,0),ask('overview').todo.unreplied??0);
    for(const sync of ['stale','never'])assert.equal(ask('shops',{sync}).total,ask('overview').todo[sync]);
  };
  sample.productSyncedAt=0;sample.metricsSyncedAt=Math.floor(cutoff/1000)*1000;
  check();
  assert.equal(ask('overview').todo.unreplied,1);
  assert.equal(ask('shops',{sync:'stale'}).total,0);
  sample.metricsSyncedAt--;
  assert.equal(ask('shops',{sync:'stale'}).total,1);
  sample.ignored=true;check();
  sample.shelved=true;check();
  sample.shelved=false;sample.ignored=false;sample.metricsSyncedAt=0;check();
  assert.equal(ask('shops',{sync:'never'}).total,1);
  ctx.now+=1;check();
  assert.equal(ask('shop-health',{unreplied:true}).total,0);
});

test('204: status filters preserve history while reminders require a current actionable record',()=>{
  const ctx={now,health:true,...readSample(now)};
  const sample=ctx.shops.find(s=>s.region==='TH');
  ctx.shops=[sample];
  const ask=(route,args={})=>sampleResult(route,ctx,{page:1,page_size:20,...args});
  const record={record_id:'one',appeal_status:1,can_appeal:true,appeal_deadline:now};
  const review={review_id:'one',review_time:now-1,is_replied:false,star_level:2};
  Object.assign(sample.snapshot.violations,{records:[record],total:1});
  Object.assign(sample.snapshot.reviews,{records:[review],total:1});
  assert.equal(ask('violations',{appeal:'pending'}).total,0);
  assert.equal(ask('violations',{appeal:'unappealed'}).total,1);
  assert.equal(ask('overview').todo.unreplied,null);
  assert.equal(ask('shop-health').items[0].unreplied,null);
  review.can_reply=false;
  assert.equal(ask('overview').todo.unreplied,0);
  review.can_reply=true;
  assert.equal(ask('overview').todo.unreplied,1);
  record.appeal_deadline++;
  assert.equal(ask('violations',{appeal:'pending'}).total,1);
  assert.equal(ask('overview').todo.due_3,1);
  sample.snapshot.violations.attempt='failed';
  assert.equal(ask('overview').todo.due_3,null);
  assert.equal(ask('violations',{appeal:'pending'}).total,0);
  assert.equal(ask('violations',{appeal:'unappealed'}).total,1);
  sample.snapshot.score.value=200;
  assert.equal(ask('overview').shops.low,0);
  sample.snapshot.score.value=199;
  assert.equal(ask('overview').shops.low,1);
});

test('catalog supports both penalty branches, all-products state, brand status and pagination',()=>{
  const ask=reader();
  assert.equal(ask('products').total,12);
  assert.equal(ask('products?penalized=false').total,5);
  assert.equal(ask('products?penalized=true').total,7);
  assert.equal(ask('products?include_resolved=true').total,16);
  assert.equal(ask('products?view=all').total,208);
  assert.equal(ask('products?view=all&state=removed').total,11);
  const high=ask('products?level=high').items;
  assert.ok(high.every(p=>p.level==='high'&&(p.comparison_samples.length||p.penalty?.record_id)));
  assert.equal(high.filter(p=>!p.comparison_samples.length&&p.penalty?.record_id).length,3);
  const tickets=ask('products?penalized=true').items.flatMap(p=>p.penalty.tickets);
  assert.equal(new Set(tickets).size,9);
  const first=ask('products?view=all&sort=price_desc&page_size=3'),next=ask('products?view=all&sort=price_desc&page_size=3&page=2');
  assert.equal(next.items.length,3);
  assert.equal(new Set([...first.items,...next.items].map(p=>p.product_id)).size,6);
  assert.ok(Number(first.items[2].min_price)>=Number(next.items[0].min_price));
  assert.equal(ask('brand-words').page_size,50);
  assert.equal(ask('brand-words?status=ignored').total,3);
  assert.equal(ask('brand-words?status=active').total,27);
  assert.ok(ask('brand-words?sort=hits_asc').items[0].hits<=ask('brand-words?sort=hits_desc').items[0].hits);
  assert.equal(ask('violations?page=100000').items.length,0);
});
test('finance lists keep decimal precision and require exact site pairs for details',()=>{
  const ask=reader();
  assert.equal(ask('deposits?issue=due').total,2);
  assert.equal(ask('deposits?issue=not_enough').items[0].shop_id,'DEMO-MY');
  assert.equal(ask('deposits?issue=payable').total,2);
  assert.equal(ask('deposits?keyword=DEMO-TH').items[0].balance,'0.0000');
  assert.equal(ask('funds?keyword=DEMO-VN').items[0].transit,'110041316.8400');
  assert.equal(ask('funds?keyword=EX-US').items[0].current.amounts[0].currency,'CNY');
  for(const [route,field] of [['deposits','flow_id'],['funds','payment_id']]) {
    const {shop_id,region_code}=ask(route+'?keyword=DEMO-SG').items[0];
    const result=ask(route+'?'+new URLSearchParams({shop_id,region_code,limit:1}));
    assert.equal(result.items.length,1);
    assert.ok(result.items[0][field]);
    assert.ok(result.total>1);
    ask(route+'?shop_id='+shop_id+'&region_code=sg',404);
  }
});
test('204: explicit empty filters never widen a sample read, omitted fields still list the same shops',()=>{
  const ask=reader();
  const filters={shops:['keyword','region','tag'],'shop-health':['keyword'],
    violations:['keyword','country','reason'],products:['keyword'],deposits:['keyword'],
    funds:['keyword'],'brand-words':['country','keyword']};
  const client=openSampleTools();
  client.handle(message(1,'initialize',init));
  client.handle(message(undefined,'notifications/initialized'));
  for(const {route,definition:{name,inputSchema:{properties}}} of readTools){
    assert.ok(ask(route).sample);
    for(const field of filters[route]||[]){
      const error=ask(route+'?'+field+'=',400);
      assert.ok(error.message.includes(field));
      const result=client.handle(message(2,'tools/call',{name,arguments:{[field]:''}})).result;
      assert.equal(result.isError,true);
      assert.equal(result.structuredContent.status,400);
      assert.ok(!result.structuredContent.data);
      assert.equal(properties[field].minLength,1);
      // String limits use Unicode code points, not UTF-16 code units.
      if(field==='keyword')assert.equal(ask(route+'?'+new URLSearchParams({keyword:'𠀀'.repeat(properties[field].maxLength)})).total,0);
    }
  }
  client.close();
});

test('204: IDs stay strings, valid numeric forms and existing DEMO pairs survive the public format checks',()=>{
  const ask=reader();
  for(const route of ['products','deposits','funds']){
    const suffix=route==='products'?'':'&region_code=US';
    for(const raw of ['secret-test','9'.repeat(21),'12.5','1e3','DEMO-US-1','-1','123\n']){
      const error=ask(route+'?'+new URLSearchParams({shop_id:raw})+suffix,400);
      assert.match(error.message,/shop_id/);
      assert.doesNotMatch(error.message,/secret-test|DEMO-US-1/);
    }
    for(const raw of ['1','0'.repeat(20),'9'.repeat(20)]) {
      const result=ask(route+'?shop_id='+raw+suffix,route==='products'?200:404);
      if(route==='products')assert.equal(result.total,0);
    }
    const {properties}=readTools.find(t=>t.route===route).definition.inputSchema;
    const sampleIds=ask('shops?shelved=all').items.map(row=>row.shop_id);
    assert.equal(sampleIds.length,8);
    assert.ok(sampleIds.every(id=>new RegExp(properties.shop_id.pattern).test(id)));
    if(route==='products')continue;
    for(const region of ['S','SG2','US_TH','A'.repeat(13),'SG\n','星轨']){
      const error=ask(route+'?'+new URLSearchParams({shop_id:'DEMO-SG',region_code:region}),400);
      assert.match(error.message,/region_code/);
    }
    ask(route+'?shop_id=DEMO-SG&region_code=LOCAL-SG',404);
    assert.ok(ask(route+'?shop_id=DEMO-SG&region_code=SG&limit=1').items.length);
  }
});

test('204: a sorted list retains the same items across pages for every declared sort',()=>{
  const ask=reader();
  for (const {route,definition:{inputSchema:{properties}}} of readTools) {
    if(!properties.sort)continue;
    for(const sort of properties.sort.enum) {
      const extra=route==='products'&&!sort.startsWith('level_')?'&view=all':'';
      const path=route+'?sort='+sort+extra;
      const collect=size=>{
        const first=ask(path+'&page_size='+size);
        const rows=[...first.items];
        for(let page=2;page<=Math.ceil(first.total/size);page++){
          const part=ask(path+'&page='+page+'&page_size='+size);
          assert.equal(part.total,first.total);
          assert.equal(part.page,page);
          rows.push(...part.items);
        }
        assert.equal(rows.length,first.total);
        return rows;
      };
      assert.deepEqual(collect(route==='products'?40:5),collect(100),path);
    }
  }
});

test('malformed and unknown arguments fail closed and never echo private inputs',()=>{
  const ask=reader();
  for(const path of ['overview?page=1','shops?page=0','shops?page=100001','shops?page=NaN','shops?page_size=101',
    'shops?tag=a&tag=b','shops?__proto__=secret','shops?sort=secret','shop-health?severe=1','shop-health?recent_limit=21',
    'violations?days=60','violations?due_days=0','violations?due_days=91','violations?keyword='+'界'.repeat(81),
    'products?view=all&sort=level_asc','products?state=active','products?sort=price_asc','deposits?limit=3',
    'funds?shop_id=test','deposits?region_code=SG','deposits?shop_id=test&region_code=SG&limit=2001',
    'funds?shop_id=test&region_code=SG&page=1','brand-words?status=secret']) {
    assert.doesNotMatch(JSON.stringify(ask(path,400)),/secret/);
  }
  for(const t of readTools)assert.doesNotMatch(JSON.stringify(ask(t.route)),
    /"(?:snapshot|summary|origin|key|token|buyer|order_id|review_text|review_image_urls|payouts|deposit_account|created_by|device|request_headers)"\s*:/);
});
test('204: the assistant can explain a 429 without exposing transport headers or a token',()=>{
  const client=openSampleTools({simulateUpstreamLimit:true});
  client.handle(message(1,'initialize',init));
  client.handle(message(undefined,'notifications/initialized'));
  const ask=i=>client.handle(message(i,'tools/call',{name:'tk_list_brand_words',arguments:{page_size:1}})).result;
  for(let i=2;i<602;i++)assert.equal(ask(i).isError,false);
  const limited=ask(602);
  assert.equal(limited.isError,true);
  assert.equal(limited.structuredContent.status,429);
  assert.match(limited.structuredContent.error.message,/请在 \d+ 秒后重试/);
  assert.doesNotMatch(JSON.stringify(limited),/Bearer|X-RateLimit|Retry-After|authorization/i);
  client.close();
});
test('MCP initialization, typed input, errors, tool results and closing',()=>{
  const client=openSampleTools();
  const run=(method,params={})=>client.handle(message(1,method,params));
  assert.ok(run('tools/list').error);
  assert.equal(run('initialize',init).result.protocolVersion,init.protocolVersion);
  client.handle(message(undefined,'notifications/initialized'));
  assert.deepEqual(run('tools/list').result.tools.map(t=>t.name),names);
  assert.ok(run('tools/list').result.tools.every(t=>t.annotations.readOnlyHint&&t.inputSchema.additionalProperties===false));
  assert.equal(run('tools/call',{name:'tk_delete_shop'}).error.code,-32602);
  assert.equal(run('tools/write').error.code,-32601);
  for(const args of [{page:'1'},{shop_id:123},{access_token:'never-echo'},null,[]]) {
    const value=run('tools/call',{name:'tk_list_funds',arguments:args});
    assert.equal(value.result.isError,true);
    assert.doesNotMatch(JSON.stringify(value),/never-echo/);
  }
  for(const name of names) {
    const {result}=run('tools/call',{name});
    assert.equal(result.isError,false);
    assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent);
    assert.ok(result.structuredContent.data.sample);
    if(name==='tk_get_overview')assert.equal(result.structuredContent.data.todo.unreplied,18);
  }
  client.close();
  assert.ok(run('tools/list').error);
});
test('standalone MCP sample uses stdio only and recovers after oversized or malformed lines',()=>{
  const start=(argv,input='')=>spawnSync(process.execPath,[command,...argv],{input,encoding:'utf8',windowsHide:true,timeout:15000});
  assert.equal(start([]).status,2);
  const lines=[message(1,'initialize',init),message(undefined,'notifications/initialized'),message(2,'tools/list'),
    message(3,'tools/call',{name:'tk_list_deposits',arguments:{shop_id:'DEMO-SG',region_code:'SG',limit:1}})];
  const child=start(['--sample'],'{\n'+'x'.repeat(70000)+'\n'+lines.map(x=>JSON.stringify(x)).join('\r\n')+'\n');
  assert.equal(child.status,0,child.stderr);
  assert.equal(child.stderr,'');
  const [bad,long,ready,tools,answer]=child.stdout.trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(bad.error.code,-32700);
  assert.equal(long.error.code,-32600);
  assert.equal(ready.id,1);
  assert.deepEqual(tools.result.tools.map(t=>t.name),names);
  assert.equal(answer.result.structuredContent.data.items[0].quote_amount,'-90.0000');
  assert.doesNotMatch(child.stdout,/Bearer |access_token|authorization/);
});
