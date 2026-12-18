import assert from 'node:assert/strict';
import {readFile,writeFile,appendFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openFixture} from './runner/operations-service/fixture.mjs';
import {allowed} from './routes.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
const preflight=process.argv[2]==='check';
assert.ok(preflight||process.argv[2]==='pair');
const root=path.join(here,preflight?'preflight2':'pair');
const {origin,username,password}=JSON.parse(await readFile(path.join(here,preflight?'private-test2.json':'private-host.json'),'utf8'));
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d{4,5}$/);
const forward=async(req,res)=>{
  try{
    assert.ok(allowed(req.method,req.url),req.url);
    const parts=[];for await(const p of req)parts.push(p);
    const headers={'content-type':'application/json'};
    if(req.headers.authorization)headers.authorization=req.headers.authorization;
    const rx=await fetch(origin+req.url,{method:req.method,headers,redirect:'error',
      ...(req.method==='POST'?{body:Buffer.concat(parts)}:{})});
    res.writeHead(rx.status,{'content-type':'application/json'});
    res.end(Buffer.from(await rx.arrayBuffer()));
  }catch{res.writeHead(502);res.end();}
};
const regions=[...(preflight?['US','TH']:[]),'VN'];
const devices=regions.map(region=>({
  id:'900719925474099300'+({US:1,TH:2,VN:4}[region]),
  region,score:{US:204,TH:205,VN:208}[region],origin:'https://seller-'+region.toLowerCase()+'.tiktok.com'
}));
const kit=await openFixture({account:{username,password},devices,forward});
async function seen(stage,data){
  const text=JSON.stringify({at:Date.now(),stage,data});
  await appendFile(path.join(root,'primary.jsonl'),text+'\n');
  console.log(stage,JSON.stringify(data));
}
const stopAt=Date.now()+90*60_000;
async function marker(name){
  await kit.until(async()=> (await readFile(path.join(root,'observations.jsonl'),'utf8').catch(()=>'')).includes('"event":"'+name+'"'),stopAt);
}
try{
  const stations=[];
  for(const d of devices){
    const st=await kit.setup(d);await wait(3000);await kit.resume(st);
    stations.push(st);
    await seen('station',[d.region,st.initial.lastSentAt,st.initial.nextSyncAt,st.initial.period]);
  }
  const actor=stations.at(-1);
  const read=()=>actor.send('OVERVIEW');
  const rows=view=>view.shops.map(s=>[s.region,s.snapshot.score.value,s.snapshot.score.observedAt,s.ignored]).sort();
  const first=await read();
  assert.equal(first.shops.length,3);
  await seen('ready',rows(first));
  await marker('five');
  const original=await read();
  const base=rows(original);
  assert.equal(base.length,5);
  assert.deepEqual(base.map(s=>s[1]),[206,207,205,204,208]);
  const key=region=>original.shops.find(s=>s.region===region).key;
  const check=async(name,ignored,enabled=true)=>{
    const current=await read();
    assert.equal(current.healthEnabled,enabled);
    assert.deepEqual(rows(current),base.map(([r,score,at])=>[r,score,at,ignored.includes(r)]));
    await seen(name,{bindings:current.bindings.length,enabled,shops:rows(current)});
  };
  await check('five',[]);
  await marker('one');
  await check('one',['TH']);
  await actor.send('IGNORE',{keys:[key('TH'),key('PH')],ignored:true});
  await check('two',['TH','PH']);
  await marker('mixed');
  await check('mixed',['TH']);
  await actor.send('IGNORE',{keys:[key('TH'),key('US')],ignored:false});
  await check('restored',[]);
  await marker('off');
  await check('disabled',[],false);
  await actor.send('HEALTH',{enabled:true});
  await check('enabled',[]);
  await marker('one_out');
  await check('remote_logout',[]);
  await marker('short_pass');
  await check('short_pass',[]);
}finally{await kit.close();}
