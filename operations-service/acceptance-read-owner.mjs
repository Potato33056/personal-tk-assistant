import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {unlink} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService} from './server.mjs';
import {openLocalTools} from './read-mcp.mjs';
import {newReadKey,readKey} from './read-owner.mjs';
import {operationsShopKey} from '../src/operations-model.js';

test('204 local stdio client reads eight owner views, distinguishes health state, revocation and financial detail',async t=>{
  let service;
  const server=createServer((req,res)=>service.emit('request',req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const file=join(tmpdir(),'ops-read-'+randomUUID()+'.key');
  const db=new PGlite();
  t.after(async()=>{
    server.close();
    await db.close();
    await unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
  });
  const options={db,webOrigin:origin,username:'read-owner',password:randomUUID()};
  await newReadKey(file);
  await assert.rejects(()=>newReadKey(file),{code:'EEXIST'});
  const headers={Authorization:'Bearer '+await readKey(file)};
  const status=async opts=>(await fetch(origin+'/api/v1/tk/overview',opts)).status;
  service=await createOperationsService(options);
  assert.equal(await status({headers}),401);
  service=await createOperationsService({...options,readKeyFile:file});
  assert.equal(await status(),401);
  assert.equal(await status({headers,method:'POST'}),405);
  assert.equal(await status({headers:{...headers,Origin:origin}}),401);
  assert.equal(await status({headers:{...headers,Cookie:'xinggui_session=a'}}),401);
  await assert.rejects(()=>openLocalTools({origin:'https://example.invalid',file}));
  const client=await openLocalTools({origin,file});
  const invoke=(method,params={})=>client.handle({jsonrpc:'2.0',id:1,method,params});
  const init=invoke('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{}});
  assert.equal(init.result.serverInfo.name,'xinggui-tk-local');
  client.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const list=invoke('tools/list').result.tools;
  assert.equal(list.length,8);
  assert.ok(list.every(r=>!r.description.includes('模拟')));
  const query=async(name,args={})=>(await invoke('tools/call',{name,arguments:args})).result.structuredContent;
  assert.equal((await query('tk_list_shop_health')).status,409);
  const shop={sellerId:'9007199254740993123',origin:'https://seller-sg.tiktok.com',region:'SG'};
  const key=operationsShopKey(shop),at=Date.now();
  const summary={deposit:{observedAt:at,value:{deposit_flows:[{flow_id:'FLOW-9007199254740993100',
    currency:'USD',quote_amount:'22.0000',create_time:at,flow_type:5,status:3,token:'private'}]}},
    funds:{observedAt:at,value:{funds:{payouts:[{payment_id:'P-9007199254740993100',amount:'7.0001',
      currency:'USD',payment_status:20,paid_at:at,secret:'private'}]}}}};
  await db.exec('UPDATE operations_owner SET health_enabled=true');
  await db.query('INSERT INTO operations_shops(shop_key,seller_id,region,origin,name,bound_at,summary) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [key,shop.sellerId,shop.region,shop.origin,'自用测试店',at,JSON.stringify(summary)]);
  assert.equal((await query('tk_list_shops')).data.total,0);
  await db.query('INSERT INTO operations_bindings (binding_key,bound_at) VALUES ($1,$2)',['3302SG',at]);
  await db.query('INSERT INTO operations_binding_sites VALUES ($1,$2)',['3302SG',key]);
  for(const {name} of list){
    const result=await query(name);
    assert.equal(result.data?.source,'xinggui-owner',name+' '+JSON.stringify(result.error));
    assert.doesNotMatch(JSON.stringify(result),/private|FLOW-900|P-900|sample|xinggui_session/);
  }
  const args={shop_id:shop.sellerId,region_code:shop.region};
  assert.equal((await query('tk_list_shops')).data.items[0].shop_id,shop.sellerId);
  const deposit=await query('tk_list_deposits',args),funds=await query('tk_list_funds',args);
  assert.equal(deposit.data?.items[0]?.flow_id,'FLOW-9007199254740993100');
  assert.equal(funds.data?.items[0]?.amount,'7.0001');
  assert.doesNotMatch(JSON.stringify([deposit,funds]),/private/);
  await db.exec('UPDATE operations_bindings SET revoked=true');
  assert.equal((await query('tk_list_funds',args)).status,404);
  assert.equal((await query('tk_list_shops')).data.total,0);
  await unlink(file);
  assert.equal((await query('tk_get_overview')).status,401);
  await newReadKey(file);
  assert.equal((await query('tk_get_overview')).status,401);
  client.close();
});
