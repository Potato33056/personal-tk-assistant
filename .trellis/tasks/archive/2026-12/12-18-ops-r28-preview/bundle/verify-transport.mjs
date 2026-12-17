import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const root=fileURLToPath(new URL('./check/Xinggui-R28/',import.meta.url));
const executable=path.join(root,'preview/node/node.exe');
const command=path.join(root,'preview/operations-service/read-mcp.mjs');
const names=['tk_get_overview','tk_list_shops','tk_list_shop_health','tk_list_violations',
  'tk_list_risk_products','tk_list_deposits','tk_list_funds','tk_list_brand_words'];
const send=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params});
const input=[send(0,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'R28-smoke',version:'1'}}),
  send(undefined,'notifications/initialized'),send(1,'tools/list'),
  ...names.map((name,i)=>send(i+2,'tools/call',{name})),
  send(10,'tools/call',{name:names[5],arguments:{shop_id:'DEMO-SG',region_code:'SG',limit:1}}),
  send(11,'tools/call',{name:names[6],arguments:{shop_id:'DEMO-SG',region_code:'US'}}),
  send(12,'tools/call',{name:names[4],arguments:{penalized:true}}),
  send(13,'tools/call',{name:names[3],arguments:{due_days:3}}),
  send(14,'tools/call',{name:names[5],arguments:{issue:'due',sort:'balance_asc'}}),
  send(15,'tools/call',{name:names[6],arguments:{shop_id:'DEMO-GB',region_code:'GB'}}),
  send(16,'tools/call',{name:names[1],arguments:{keyword:''}}),
  send(17,'tools/call',{name:names[4],arguments:{shop_id:'1'.repeat(21)}}),
  send(18,'tools/call',{name:names[5],arguments:{shop_id:'DEMO-SG',region_code:'SG2'}}),
  send(19,'tools/call',{name:names[6],arguments:{shop_id:'DEMO-SG',region_code:'SG',limit:1}})].join('\n')+'\n';
const child=spawnSync(executable,[command,'--sample'],{input,encoding:'utf8',windowsHide:true,timeout:25000});
assert.equal(child.status,0,child.stderr);
assert.equal(child.stderr,'');
const rows=child.stdout.trim().split('\n').map(s=>JSON.parse(s));
assert.equal(rows.length,20);
assert.deepEqual(rows[1].result.tools.map(t=>t.name),names);
const data=i=>rows[i].result.structuredContent.data;
for(let i=2;i<10;i++){
  assert.equal(data(i).sample,true);
  assert.equal(rows[i].result.isError,false);
  assert.deepEqual(rows[i].result.structuredContent,JSON.parse(rows[i].result.content[0].text));
}
assert.equal(data(2).shops.bound,8);
assert.deepEqual(rows.slice(3,10).map(r=>r.result.structuredContent.data.total),[7,7,42,12,8,8,30]);
assert.equal(data(10).items[0].quote_amount,'-90.0000');
assert.equal(rows[11].result.isError,true);
assert.equal(data(12).total,7);
assert.equal(data(12).items.flatMap(row=>row.penalty.tickets).length,9);
assert.equal(data(13).total,4);
assert.deepEqual(data(2).todo,data(2).pending);
assert.equal(data(2).todo.due_3,data(13).total);
assert.equal(data(2).todo.unreplied,18);
assert.deepEqual(data(14).items.map(site=>site.region_code),['MY','TH']);
assert.equal(data(15).total,11);
assert.ok(data(15).synced_at>0 && data(10).synced_at>0);
assert.equal(data(15).items[0].exchange_rate,'8.940000');
for(const [i,key] of [[16,'keyword'],[17,'shop_id'],[18,'region_code']]) {
  assert.equal(rows[i].result.isError,true);
  assert.equal(rows[i].result.structuredContent.status,400);
  assert.ok(rows[i].result.structuredContent.error.message.includes(key));
  assert.equal(data(i),undefined);
}
assert.equal(data(19).items.length,1);
assert.equal(data(19).shop_id,'DEMO-SG');
assert.equal(data(19).region_code,'SG');
assert.doesNotMatch(child.stdout,/Bearer |access_token|authorization|request_headers/);
console.log('Bundled Node, 8 tools, one exact and one cross-region query, 7 items with 9 tickets and 4 upcoming deadlines OK.');
