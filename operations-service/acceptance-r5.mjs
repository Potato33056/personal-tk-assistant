// Local only. Never takes a database path, login, or remote URL as input.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID, createHash} from 'node:crypto';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService,lockDatabaseDirectory} from './server.mjs';

const base=fileURLToPath(new URL('.',import.meta.url));
const revision='12c0e7e42ad78e00209df4608fcd8d78fb978517';
const origin='https://r5-upgrade.invalid', owner={username:'r5-synthetic',password:randomUUID()};
const extension={origin:'chrome-extension://'+'a'.repeat(32)}, browserId=randomUUID();
const start=Date.UTC(2026,11,15), report={revision,local:true,checks:[]};
let now=start, db, app, unlock;
mkdirSync(join(base,'reports'),{recursive:true});
const dir=mkdtempSync(join(base,'reports','r5-'));
const at=name=>join(dir,name);
const hash=data=>createHash('sha256').update(data).digest('hex');
const files=root=>readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>join(e.parentPath,e.name)).sort().map(file=>[file.slice(root.length+1),hash(readFileSync(file))]);
function copy(from,to){
  assert.ok(!db);
  cpSync(at(from),at(to),{recursive:true,errorOnExist:true,force:false});
  const expected=files(at(from));
  assert.deepEqual(files(at(to)),expected);
  return expected;
}
async function close(){
  if(db)await db.close();
  db=app=null;
  await unlock?.();
  unlock=null;
}
async function open(folder,create,seed=false){
  assert.ok(!db);
  unlock=await lockDatabaseDirectory(at(folder));
  db=new PGlite(at(folder));
  app=await create({db,webOrigin:origin,requireOwner:true,fixtureMode:create!==createOperationsService,
    now:()=>now,...(seed?owner:{})});
  assert.equal(app.listening,false);
}
async function send(path,headers={},input,status=200){
  const req=Readable.from(input===undefined?[]:[Buffer.from(JSON.stringify(input))]);
  Object.assign(req,{method:input===undefined?'GET':'POST',headers,
    url:path.startsWith('/')?path:'/api/v1/'+path});
  const reply=await new Promise(resolve=>{
    let code,meta;
    app.emit('request',req,{
      writeHead(s,h){code=s;meta=new Headers(h);},
      end(data){resolve({code,meta,data:meta.get('content-type')?.includes('application/json')?JSON.parse(data):String(data)});}
    });
  });
  assert.equal(reply.code,status,path);
  return reply;
}
const login=async()=>({origin,cookie:(await send('login',{origin},owner)).meta.get('set-cookie').split(';')[0]});
const device=async()=>({...extension,authorization:'Bearer '+(await send('device/login',extension,{...owner,browserId})).data.credential});
const call=async(auth,path,input,status)=>(await send('device/'+path,auth,input,status)).data;
const rows=async sql=>(await db.query(sql)).rows;
const clocks=()=>rows('SELECT * FROM operations_grant_clocks ORDER BY seller_id');
const oldFields=()=>rows('SELECT shop_key,bound_at,ignored,snapshot,sync_sequence,started_at,finished_at FROM operations_shops ORDER BY shop_key');
const shops=['US','TH','US','TH'].map((region,i)=>({name:'模拟 '+String.fromCharCode(67+i)+' 店',region,
  sellerId:'900719925474099312'+i,bindingKey:'800719925474099312'+i+region,origin:'https://seller-'+region.toLowerCase()+'.tiktok.com'}));
const snapshot=i=>({shop_status:2,score:{complete:true,value:i===0?0:202+i},stats:{complete:true,value:{total_count:1}},
  violations:{complete:true,total:1,records:[{record_id:'same-case',reason:shops[i].name,can_appeal:true,appeal_deadline:start+86400000}]},
  reviews:{complete:true,records:[{review_id:'same-review',star_level:2,review_text:shops[i].name,is_replied:false,review_time:start-1000}]}});
try {
  // Load the historical program from the pinned Git tree, using the same locked dependency versions.
  const archive=execFileSync('git',['-c','core.autocrlf=false','archive','--format=tar',revision,'operations-service','src/operations-model.js',
    'src/operations-ui.js','src/shop-health-model.js','src/shop-health-suggestion.js','src/ui-appearance.js',
    'src/ui-theme.css','src/operations-workspace.css'],{cwd:base,windowsHide:true,maxBuffer:8*1024*1024});
  mkdirSync(at('r5'));
  execFileSync('tar',['-xf','-','-C',at('r5')],{input:archive,windowsHide:true});
  const old=name=>at('r5/operations-service/'+name);
  assert.equal(hash(readFileSync(old('server.mjs'))),'43090edeeb5de1b3921b21eb8afc8b189c51e0e81de6ea6c50b292aeb7dfae1e');
  const lock=JSON.parse(readFileSync(old('package-lock.json')));
  assert.deepEqual(JSON.parse(readFileSync(join(base,'package-lock.json'))),lock);
  for(const pkg of ['@electric-sql/pglite','pg']){
    const version=JSON.parse(readFileSync(join(base,'node_modules',pkg,'package.json'))).version;
    assert.equal(lock.packages['node_modules/'+pkg].version,version);
    report[pkg]=version;
  }
  const r5=(await import(pathToFileURL(old('server.mjs')))).createOperationsService;
  await open('original',r5,true);
  const web=await login(), client=await device(), keys=[];
  await call(client,'health',{enabled:true});
  for(const [i,shop] of shops.entries()){
    const {key}=(await call(client,'shops/bind',{shop})).shop;
    keys.push(key);
    const {sequence}=await call(client,'sync/start',{shop});
    assert.deepEqual(await call(client,'sync/finish',{key,sequence,snapshot:snapshot(i)}),{saved:true});
  }
  await call(client,'shops/ignore',{keys:[keys[3]],ignored:true});
  await call(client,'health',{enabled:false});
  const before=await oldFields(), intervals=await clocks(), legacy=(await send('overview',web)).data;
  assert.equal(before.length,4);
  assert.equal(intervals.length,4);
  assert.equal(legacy.shops.filter(s=>s.ignored).length,1);
  assert.deepEqual(await rows("SELECT 1 FROM pg_tables WHERE tablename='operations_binding_sites'"),[]);
  const ticket=(await send('handoff',web,{})).data.handoff;
  await close();
  const saved=copy('original','backup');
  report.backupFiles=saved.length;
  report.backupDigest=hash(JSON.stringify(saved));
  copy('backup','trial');
  report.checks.push('Generated four R5 sites with distinct long IDs, shared case IDs, disabled health and an ignored site. Cold copy matches every file.');
  now+=1000;
  await open('trial',createOperationsService);
  await assert.rejects(lockDatabaseDirectory(at('trial')),/另一个/);
  assert.deepEqual((await send('/api/health')).data,{ok:true});
  const routes=['/tk','/tk/intro','/tk/shops','/tk/health','/tk/violations','/tk/deposits','/tk/funds',
    '/tk/products','/tk/keywords','/tk/penalty-library','/tk/selection','/tk/ads','/tk/ads/rules','/tk/ads/publish','/tk/ads/bc'];
  const home=(await send('/')).data;
  for(const route of routes)assert.equal((await send(route)).data,home,route);
  for(const file of ['/app.js','/web-local-mix.js','/web-products.js','/web-finance.js','/ui-appearance.js','/operations-workspace.css']){
    const asset=await send(file);
    assert.match(asset.meta.get('content-type'),/javascript|css/);
    assert.ok(asset.data.length>100,file);
  }
  await send('login',{origin:'https://other.invalid'},owner,403);
  await send('/embed/tiktok-selection?country=US&scroll=inner',web,undefined,404);
  report.checks.push('All 15 /tk pages and key assets are served. A foreign login origin and local-only selection embed are rejected.');
  assert.deepEqual(await oldFields(),before);
  assert.deepEqual(await clocks(),intervals);
  const oldView=await call(client,'overview');
  assert.equal(oldView.bindings.length,4);
  assert.ok(oldView.bindings.every(b=>!b.manageable && !b.siteKeys.length));
  assert.deepEqual(oldView.shops.map(s=>s.snapshot),legacy.shops.map(s=>s.snapshot));
  const shop=shops[0], key=keys[0];
  assert.equal((await call(client,'shops/status',{shop})).bound,true);
  assert.deepEqual(await call(client,'sync/start',{shop}),{skipped:'disabled'});
  assert.deepEqual(await call(client,'summary/start',{shop,observedAt:now}),{skipped:'unbound'});
  assert.deepEqual(await rows('SELECT * FROM operations_binding_sites'),[]);
  report.checks.push('Normal mode preserves raw snapshots, ignored status, intervals and legacy grants without guessing links. Second opener refused.');
  // A copied database still accepts unexpired old credentials. Rehearse logout on this synthetic copy only.
  await call(client,'logout',{});
  await send('logout',web,{});
  await send('overview',web,undefined,401);
  await call(client,'overview',undefined,401);
  await send('device/handoff',extension,{browserId,handoff:ticket},401);
  const current=await device(), browser=await login();
  await call(current,'health',{enabled:true});
  assert.deepEqual(await call(current,'sync/start',{shop}),{skipped:'interval'});
  assert.deepEqual(await call(current,'sync/start',{shop:shops[3]}),{skipped:'ignored'});
  const links=(await call(current,'overview')).bindings.filter(b=>b.manageable);
  assert.deepEqual(links.flatMap(b=>b.siteKeys).sort(),[key,keys[3]].sort());
  assert.deepEqual(await clocks(),intervals);
  assert.deepEqual(await oldFields(),before);
  report.checks.push('Old login worked before explicit logout. Old cookie, device and handoff rejected after logout. Re-login preserved timers. Only verified sites linked.');
  const {sequence}=await call(current,'summary/start',{shop,observedAt:now,financeVersion:1});
  const money={deposit_balance:'9.1234',deposit_currency:'USD',deposit_account:{opened:true,currency:'USD',sale_type:1},
    deposit_flows:[],deposit_refunds:[]};
  for(const [group,value] of [['count',{count:8}],['deposit',money]]){
    assert.deepEqual(await call(current,'summary/finish',{sequence,key,group,value,observedAt:now}),{saved:true});
  }
  const checkMoney=async()=>{
    const view=(await send('overview',browser)).data;
    const stored=(await db.query('SELECT summary FROM operations_shops WHERE shop_key=$1',[key])).rows[0].summary;
    assert.deepEqual(stored.deposit.value,money);
    assert.equal(stored.deposit.observedAt,now);
    assert.deepEqual(view.shops.find(s=>s.key===key).summary.deposit.value,{
      deposit_balance:'9.1234',deposit_currency:'USD',deposit_account:money.deposit_account,withdrawals:[]});
    assert.ok(view.shops.filter(s=>s.key!==key).every(s=>!s.summary?.deposit));
    assert.equal((await call(current,'overview')).shops.find(s=>s.key===key).summary?.deposit,undefined);
    assert.deepEqual(await clocks(),intervals);
  };
  await close();
  await open('trial',createOperationsService);
  await checkMoney();
  await close();
  copy('trial','retained-new');
  report.checks.push('Restart retained exact decimal deposit and currency on the authorized website only. Saved post-cutover database independently.');
  copy('backup','restore-r5');
  await open('restore-r5',r5);
  assert.deepEqual(await oldFields(),before);
  assert.deepEqual(await clocks(),intervals);
  assert.deepEqual(await rows("SELECT 1 FROM pg_tables WHERE tablename='operations_binding_sites'"),[]);
  assert.deepEqual((await send('overview',web)).data,legacy);
  await send('logout',web,{});
  await call(client,'logout',{});
  await call(client,'overview',undefined,401);
  await send('overview',web,undefined,401);
  assert.deepEqual((await send('overview',await login())).data,legacy);
  await close();
  report.checks.push('Restored R5 program and R5 schema, all sections, timers and original login. Rechecked restored sessions and logged them out.');
  copy('retained-new','readback');
  await open('readback',createOperationsService);
  await checkMoney();
  await close();
  assert.deepEqual(files(at('original')),saved);
  assert.deepEqual(files(at('backup')),saved);
  report.checks.push('Verified new writes can be read from a separate retained copy after R5 rollback. Original and backup still byte-identical.');
  report.passed=true;
} finally {
  await close();
  writeFileSync(at('result.json'),JSON.stringify(report,null,2)+'\n');
  console.log(dir,report);
}
