// Materialize the known local alarm test with the same unmodified R29 business modules.
// Listening on loopback only. The separately paired transport supplies synthetic requests.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const pair=process.argv[2];
assert.match(pair,/^pair-r29-[a-zA-Z0-9]{6}$/);
const dir=path.resolve(fileURLToPath(new URL('..',import.meta.url)),pair,'operations-service');
let source=await readFile(path.join(dir,'acceptance-natural.mjs'),'utf8');
function change(s,r){
  assert.equal(source.split(s).length,2,s);
  source=source.replace(s,()=>r);
}
change('const natural=process.argv.includes(\'--natural\');','const natural=true;');
change("const five=process.argv.includes('--five');","const five=false;");
change("const accountUI=process.argv.includes('--account-ui');","const accountUI=true;");
change("username:'local-clock'","username:'r29-lan-test'");
change('Date.now()+30_000','Date.now()+100_000');
change('context.setDefaultTimeout(20_000);','context.setDefaultTimeout(90_000);');
change("  service.emit('request',req,res);",`  if(req.headers.host!==new URL(origin).host){res.writeHead(400);return res.end();}
  service.emit('request',req,res);`);
change("  return Object.fromEntries(rows.map", "  return Object.fromEntries(rows.filter(row=>devices.some(d=>d.region===row.region)).map");
change("  const stations=[];",`  const work=path.join(root,'../lan');
  await fs.writeFile(path.join(work,'private-host.json'),JSON.stringify({origin,...account,directory}),{flag:'wx'});
  const stations=[];`);
change("assert.equal((await send('OVERVIEW')).shops.length,devices.length);","assert.equal((await send('OVERVIEW')).shops.filter(s=>devices.some(x=>x.region===s.region)).length,devices.length);");
change("  if(natural)await naturalChecks(stations,before);",`  // Leave the alarm profiles idle. Only read the fixture DB when a separate peer connects.
  let watching=true;
  const monitor=(async()=>{
    let previous='';
    while(watching){
      try{
        const request=await fs.stat(path.join(work,'observe'));
        if(Date.now()-request.mtimeMs<60*60*1000){
          const {rows}=await db.query('SELECT region,ignored,sync_sequence,finished_at FROM operations_shops ORDER BY region');
          const value=JSON.stringify(rows);
          if(value!==previous){
            await fs.appendFile(path.join(work,'host-observed.jsonl'),JSON.stringify({at:Date.now(),rows})+'\\n');
            previous=value;
          }
        }
      }catch(e){if(e.code!=='ENOENT')return;}
      await wait(4000);
    }
  })();
  try{if(natural)await naturalChecks(stations,before);}
  finally{watching=false;await monitor;}`);
change("    assert.equal(attempts.length,2*devices.length+(five?1:0));","    assert.ok(attempts.length>=2*devices.length);");
change("    await checkpoint('Account UI: '+attempts.length+' expected sign-ins, no extra sign-ins or failed submissions');","    await checkpoint('Successful sign-ins accepted by this local service: '+attempts.length);");
await writeFile(path.join(dir,'acceptance-lan-host.mjs'),source,{flag:'wx'});
