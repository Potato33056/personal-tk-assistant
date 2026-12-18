// Run the unpacked Windows client with a separate loopback-only fixture.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
import {request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {open} from '../service.mjs';
const root=process.argv[2];
const {openFixture}=await import(pathToFileURL(join(root,'fixture.mjs')));
const {allowed}=await import(pathToFileURL(join(root,'routes.mjs')));
const {origin,username,password,close}=await open(true,root);
assert.ok(origin.startsWith('http://127.0.0.1:'));
const forward=async(req,res)=>{
  assert.ok(allowed(req.method,req.url));
  const out=request(new URL(req.url,origin),{method:req.method,headers:{...req.headers,host:new URL(origin).host}},r=>{
    res.writeHead(r.statusCode,r.headers);
    r.pipe(res);
  });
  out.on('error',()=>res.destroy());
  req.pipe(out);
  await once(res,'finish');
};
const devices=[{region:'TH',score:205,id:'9007199254740993002'},{region:'PH',score:207,id:'9007199254740993003'},
  {region:'MY',score:206,id:'9007199254740993002',home:'TH'}];
for(const d of devices){d.origin='https://seller-'+d.region.toLowerCase()+'.tiktok.com';d.remote=true}
const kit=await openFixture({account:{username,password},devices,forward});
try{
  let last;
  for(const d of devices){
    last=await kit.setup(d);
    await wait(3200);
    await kit.resume(last);
    assert.equal(last.initial.period,900);
    for(let i=0;i<4;i++)assert.equal(kit.count('read-'+i,d.region),1);
    console.log(d.region,'ready and resumed with actual packaged browser, Node and extension');
  }
  const view=await last.send('OVERVIEW');
  assert.equal(view.bindings.length,2);
  assert.deepEqual(view.shops.map(s=>[s.region,s.snapshot.score.value]).sort(),[['MY',206],['PH',207],['TH',205]]);
  assert.equal(kit.count('unexpected'),0);
  console.log('Standalone client OK. This is local rehearsal only.');
}finally{
  await kit.close();
  await close();
}
