"""Use the previous audited pairing transport and merchant simulation, never the active services."""
from pathlib import Path
here=Path(__file__).resolve().parent
lab=here.parent/'ops-1218-r29/lan'
base=here.parents[1]/'.trellis/tasks/archive/2026-12/12-18-ops-lan-pair/lan'
def source(file):
    return (base/file).read_text('utf8').replace('44337','44339').replace('preflight2','rehearsal').replace('r29-lan-test','r32-clock-test').replace('x-r29-peer','x-r32-clocks')
def write(name,s):
    (here/name).write_text(s,encoding='utf8',newline='\n')
def one(s,a,b):
    assert s.count(a)==1,a
    return s.replace(a,b)
def cut(s,a,b,v):
    i=s.index(a)
    return s[:i]+v+s[s.index(b,i+len(a)):]
write('tls.ps1',source('tls.ps1').replace('R29 Local Pair','R32 Clock Pair'))
write('dial.mjs',source('dial.mjs'))
write('routes.mjs',source('routes.mjs').replace('R29','R32').replace(",'shops/ignore'",""))
s=source('gateway.mjs')
s=cut(s,'const privateFile=',"assert.ok(/^http:", """const {open}=await import('./service.mjs');
const {origin,username,password,begin,observe,close}=await open(local,root);
""")
s=cut(s,'const runtime=','let connected=',"const lifetime=17*3600000;\n")
s=one(s,"      if(!local)await writeFile(path.join(folder,'observe'),'paired\\n');","      begin();")
s=cut(s,"      if(step!=='wait_home'","    const headers=", """      const result=await observe('peer',step,ms,values);
      reply(200,{at:Date.now(),...result});
      if(['finished','preview_done','failed'].includes(step))setTimeout(stop,2500).unref();
      return;
    }
""")
s=one(s,'}catch{if(!res.headersSent)reply(502);else res.destroy();}',""" }catch(e){
    await log('invalid',{kind:e.name,line:(e.stack||'').match(/service\\.mjs:(\\d+)/)?.[1]||''});
    if(local)console.error(e.name,e.stack?.split('\\n').filter(line=>line.includes('service.mjs')).slice(0,1));
    if(!res.headersSent)reply(502);else res.destroy();
  }""")
s=one(s,'server.maxConnections=24;',"""server.once('close',()=>void close().catch(()=>{process.exitCode=1;}));
server.maxConnections=24;""")
write('gateway.mjs',s)
s=(lab/'runner/operations-service/fixture.mjs').read_text('utf8')
s=cut(s,"import {chromium","export async function openFixture", """import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
const here=fileURLToPath(new URL('.',import.meta.url));
""")
s=cut(s,'const accountUI=true;', 'const report={events:', """const accountUI=true;
const minute=60_000;
const pack=devices[0].remote?path.resolve(process.execPath,'../..'):path.resolve(here,'../ops-1218-r29/lan');
const chromeModule=devices[0].remote?path.join(pack,'node_modules/playwright-core/index.mjs'):path.join(here,'../../node_modules/playwright-core/index.mjs');
const {chromium}=await import(pathToFileURL(chromeModule));
const executablePath=devices[0].remote?path.join(pack,'runner/reports/tooling/chrome-win64/chrome.exe'):path.resolve(here,'../tooling/chrome-win64/chrome.exe');
await fs.access(executablePath);
const directory=await fs.mkdtemp(path.join(tmpdir(),'XG32-clock-'));
const modules=JSON.parse(await fs.readFile(path.join(here,'modules.json'),'utf8'));
assert.equal(modules.length,310);
""")
s=one(s,"  await fs.cp(path.join(root,'src'),dir,{recursive:true});","""  await fs.mkdir(dir,{recursive:false});
  const names=new Set();
  for(const [name,hash,changed] of modules){
    assert.ok(name&&!names.has(name)&&!name.includes('\\\\')&&!name.includes(':')&&name.split('/').every(p=>p&&p!=='.'&&p!=='..'));
    names.add(name);
    const data=await fs.readFile(path.join(changed?path.join(here,'changed'):path.join(pack,'runner/src'),name));
    assert.equal(createHash('sha256').update(data).digest('hex'),hash);
    const out=path.resolve(dir,name);
    assert.ok(out.startsWith(dir+path.sep));
    await fs.mkdir(path.dirname(out),{recursive:true});
    await fs.writeFile(out,data,{flag:'wx'});
  }
  const {HEALTH_SYNC_INTERVAL}=await import(pathToFileURL(path.join(dir,'operations-model.js')));
  assert.equal(HEALTH_SYNC_INTERVAL,900*minute);""")
s=one(s,"  manifest.name='星轨 · R29 独立模拟 '+d.region;", """  assert.equal(manifest.version,'0.2.118.32');
  manifest.name='星轨 · R32 独立模拟 '+d.region;""")
write('fixture.mjs',s)
