"""Build the local pair from the same merchant, HTTPS pairing and browser test code."""
from pathlib import Path
import json,hashlib
here=Path(__file__).resolve().parent
root=here.parents[1]
before=root/'.trellis/tasks/archive/2026-12/12-18-ops-lan-pair/lan'
def one(s,a,b):
    assert s.count(a)==1,a
    return s.replace(a,b)
def cut(s,a,b,c):
    i=s.index(a)
    j=s.index(b,i+len(a))
    return s[:i]+c+s[j:]
def write(name,s):
    (here/name).write_text(s,encoding='utf8',newline='\n')
def prior(name):
    return (before/name).read_text('utf8').replace('44337','44338').replace('r29-lan-test','r31-metrics-test').replace('x-r29-peer','x-metrics-peer').replace('preflight2','rehearsal')
write('tls.ps1',prior('tls.ps1').replace('R29 Local Pair','Metrics local pair').replace('AddHours(21)','AddHours(8)'))
write('dial.mjs',prior('dial.mjs'))
write('seller.mjs',(root/'tests/operations-commerce-seller.mjs').read_text('utf8'))
gateway=prior('gateway.mjs')
gateway=cut(gateway,'const privateFile=',"assert.ok(/^http:", """const {openMetrics}=await import('./host.mjs');
const {origin,username,password,observe,close}=await openMetrics();
""")
gateway=cut(gateway,'const runtime=','let connected=',"const lifetime=4*3600_000;\n")
gateway=one(gateway,'assert.equal(state.fixtures,true);','assert.equal(state.fixtures,undefined);')
gateway=one(gateway,"      if(!local)await writeFile(path.join(folder,'observe'),'paired\\n');","")
gateway=cut(gateway,"      if(step!=='wait_home'","    const headers=", """      const stats=await observe(step,ms,values);
      await log(step,{peerTime:ms,values,...stats});
      reply(200,{at:Date.now()});
      if(['done','preview_done','failed'].includes(step))setTimeout(stop,1800).unref();
      return;
    }
""")
gateway=one(gateway,'}catch{if(!res.headersSent)reply(502);else res.destroy();}',""" }catch(error){
    await log('check_failed',{kind:error.name,line:(error.stack||'').match(/host\\.mjs:(\\d+)/)?.[1]||''});
    if(!res.headersSent)reply(502);else res.destroy();
  }""")
gateway=one(gateway,"server.maxConnections=24;", """server.once('close',()=>void close().catch(()=>{process.exitCode=1;}));
server.maxConnections=24;""")
write('gateway.mjs',gateway)
s=(root/'operations-service/acceptance-commerce.mjs').read_text('utf8')
s=s[s.index('import assert '):s.index('async function read(site,')]
s=cut(s,"import {PGlite}","async function until(", """import {pair} from './dial.mjs';
import {sites,merchantResponse,installCommerceTransport} from './seller.mjs';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {allowed} from './routes.mjs';
import {createHash} from 'node:crypto';

const here=fileURLToPath(new URL('.',import.meta.url));
const check=process.argv[2]==='check';
assert.ok(check||process.argv.length===2);
const pack=check?path.join(here,'../ops-1218-r29/lan'):path.resolve(process.execPath,'../..');
const root=path.join(pack,'runner');
const {chromium}=await import(pathToFileURL(check?path.join(here,'../../node_modules/playwright-core/index.mjs'):
  path.join(pack,'node_modules/playwright-core/index.mjs')));
const chrome=check?path.resolve(here,'../tooling/chrome-win64/chrome.exe'):path.join(root,'reports/tooling/chrome-win64/chrome.exe');
await fs.access(chrome);
const version=JSON.parse(await fs.readFile(path.join(root,'src/manifest.json'),'utf8')).version;
assert.equal(version,'0.2.118.29');
const checks=JSON.parse(await fs.readFile(path.join(here,'modules.json'),'utf8'));
for(const [name,hash] of Object.entries(checks)){
  assert.ok(/^[a-z0-9-]+\\.js$/.test(name));
  const value=await fs.readFile(path.join(root,'src',name));
  assert.equal(createHash('sha256').update(value).digest('hex'),hash);
}
const directory=await fs.mkdtemp(path.join(tmpdir(),'XG-merchant-'));
const {account,stage,forward}=await pair(check);
const minute=60000,hour=60*minute,partial=false,limits=true,badges=false;
const report={reads:[],calls:[],errors:[]};
let origin,context,control;
""")
s=one(s,"  if (!service) {res.writeHead(503); res.end(); return;}","  if(req.headers.host!==new URL(origin).host){res.writeHead(421);res.end();return;}")
s=one(s,"  service.emit('request', req,res);","  if(!allowed(req.method,req.url))report.errors.push('unknown local fixture route');\\n  return forward(req,res);".replace('\\n','\n'))
s=cut(s,"  // Only short isolated tests","  const dir = path.join(directory,", "")
s=one(s,"  await fs.copyFile(path.join(root,'CHANGELOG.md'),path.join(dir,'CHANGELOG.md'));","")
s=one(s,'testChromeExecutable(reports)','chrome')
s=one(s,'  return post;','')
s=one(s,"import {randomUUID} from 'node:crypto';\n","")
s=cut(s,'async function saved(site)','const actions =','')
s=one(s,"  manifest.name = '星轨 · 本机商品和资金模拟';","  manifest.name='星轨 · 独立分项模拟';")
s=one(s,"context.setDefaultTimeout(18_000);","context.setDefaultTimeout(55000);")
write('peer.mjs',s+(here/'scenario.mjs').read_text('utf8'))
modules={}
fixture=here.parent/'ops-1218-r29/lan/runner/src'
for p in sorted(fixture.glob('*.js')):
    if p.name.startswith(('operations-','background.js')):
        if p.name=='operations-workspace.js':
            continue
        assert p.read_bytes()==(root/'src'/p.name).read_bytes(),p.name
        modules[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
assert len(modules)>10
write('modules.json',json.dumps(modules,indent=2)+'\n')
print('Compared',len(modules),'business modules, including metric and account handling.')
