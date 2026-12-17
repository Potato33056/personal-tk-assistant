import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {createSampleReader} from '../operations-service/read-grants.mjs';
import {openSampleTools} from '../operations-service/read-mcp.mjs';
import {readTools} from '../operations-service/read-contract.mjs';
import {readSample,sampleResult} from '../operations-service/read-sample.mjs';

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
test('read grants enforce a rolling account limit across keys',()=>{
  let time=now;
  const service=createSampleReader({clock:()=>time}),account=service.owner();
  const a=account.grant(),b=account.grant();
  for(let i=0;i<600;i++)assert.equal(get(service,i%2?a:b,'brand-words?page_size=1').status,200);
  time+=59999;
  assert.equal(get(service,a,'shops').status,429);
  assert.equal(get(service,account.grant(),'shops').status,429);
  assert.equal(get(service,service.owner().grant(),'shops').status,200);
  time++;
  assert.equal(get(service,b,'shops').status,200);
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
  assert.deepEqual([home.shops.active,home.shops.shelved,home.shops.closed,home.shops.limited,home.shops.low],[7,1,1,2,3]);
  assert.equal(home.violations.total,42);
  assert.equal(home.violations.trend.length,30);
  assert.equal(home.violations.recent.length,6);
  assert.deepEqual(home.reviews,{unread:18,count:40,total:1183,rate:'3.4%'});
  assert.equal(home.pending.deposit_due,ask('deposits?issue=due').total);
  for(const n of [3,30])assert.equal(home.pending['due_'+n],ask('violations?due_days='+n).total);
  assert.equal(home.pending.unreplied,ask('shop-health').items.reduce((n,s)=>n+s.unreplied,0));
  assert.ok(home.deposits.some(r=>r.currency==='USD'));
});
test('shop tags, name, code, sync, shelf and health filters preserve missing and zero values',()=>{
  const ask=reader();
  assert.equal(ask('shops?shelved=all').total,8);
  assert.equal(ask('shops?shelved=only').items[0].region_code,'GB');
  assert.equal(ask('shops?keyword=ex-us&region=us').items[0].remark,'北美家居店');
  assert.equal(ask('shops?keyword=北美家居店').items[0].shop_id,'DEMO-US');
  assert.equal(ask('shops?tag=order_limited').total,2);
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
  assert.equal(ask('violations?appeal=pending').total,15);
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
