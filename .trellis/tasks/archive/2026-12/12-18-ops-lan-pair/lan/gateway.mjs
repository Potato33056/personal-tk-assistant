// Dedicated, time-limited pair. The transport exposes only fixture routes.
// Neither peer accepts code, browser arguments, paths or external URLs.
import {createServer} from 'node:https';
import {readFile,writeFile,appendFile} from 'node:fs/promises';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {allowed} from './routes.mjs';
const folder=fileURLToPath(new URL('.',import.meta.url));
const local=process.argv[2]==='check';
assert.ok(local||process.argv[2]==='pair');
const root=path.join(folder,local?'preflight2':'pair');
const config=JSON.parse(await readFile(path.join(root,'peers.json'),'utf8'));
const {local:host,peer,port}=config;
const privateFile=path.join(folder,local?'private-test2.json':'private-host.json');
const {origin,username,password}=JSON.parse(await readFile(privateFile,'utf8'));
assert.ok(/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin));
assert.equal(username,'r29-lan-test');
assert.equal(port,44337);
assert.equal(local,(host==='127.0.0.1'&&peer===host));
if(!local){
  const subnet=/^192\.168\.110\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/;
  assert.ok(subnet.test(host)&&subnet.test(peer)&&host!==peer);
}
const state=await (await fetch(origin+'/api/health',{redirect:'error',signal:AbortSignal.timeout(8000)})).json();
assert.equal(state.ok,true); assert.equal(state.fixtures,true);
const code=randomBytes(6).toString('hex');
const key=randomBytes(32).toString('base64url');
const started=Date.now();
const runtime=JSON.parse(await readFile(privateFile,'utf8'));
let times=[];
if(!local){
  const proof=JSON.parse(await readFile(path.join(runtime.directory,'result.json'),'utf8'));
  times=proof.clocks.map(c=>Math.floor(c.alarmAt));
  assert.equal(times.length,2);
}
const lifetime=16*3600_000;
let connected=false,bad=0;
const valid=(text,expected)=>typeof text==='string'&&text.length===expected.length&&/^[\w-]+$/.test(text)&&
  timingSafeEqual(Buffer.from(text),Buffer.from(expected));
const log=async (event,info={})=>{
  const line=JSON.stringify({utc:new Date().toISOString(),event,...info});
  await appendFile(path.join(root,'observations.jsonl'),line+'\n',{encoding:'utf8'});
  if(event!=='device')console.log(line);
};
const opts={key:await readFile(path.join(root,'host.key')),cert:await readFile(path.join(root,'pinned.pem')),
  minVersion:'TLSv1.3',maxHeaderSize:8192,requestTimeout:20000,headersTimeout:8000};
const server=createServer(opts,async(req,res)=>{
  const reply=(status,value={})=>{
    res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
    res.end(JSON.stringify(value));
  };
  try{
    if(req.socket.remoteAddress!==peer||req.headers.host!==host+':'+port||Date.now()-started>lifetime)return reply(403);
    if(req.url==='/pair' && req.method==='POST'){
      if(connected||Date.now()-started>3600000||bad>=8||!valid(req.headers['x-pairing-code'],code)){bad++;return reply(403);}
      connected=true;
      if(!local)await writeFile(path.join(folder,'observe'),'paired\n');
      await log('connected',{mode:local?'loopback':'second-computer'});
      return reply(200,{username,password,key,at:Date.now()});
    }
    if(!connected||!valid(req.headers['x-r29-peer'],key))return reply(401);
    const isResult=req.method==='POST'&&req.url==='/stage';
    if(!isResult&&!allowed(req.method,req.url))return reply(404);
    let size=0;const chunks=[];
    for await(const part of req){size+=part.length;if(size>(isResult?2048:1_500_000))return reply(413);chunks.push(part);}
    const body=Buffer.concat(chunks);
    if(isResult){
      const {step,ms,values}=JSON.parse(body.toString('utf8'));
      if(!/^[a-z][a-z0-9_-]{0,30}$/.test(step)||!Number.isSafeInteger(ms)||!Array.isArray(values)||
         values.length>36||!values.every(v=>Number.isFinite(v)))return reply(400);
      if(step!=='wait_home')await log(step,{peerTime:ms,values});
      const events=await readFile(path.join(root,'primary.jsonl'),'utf8').catch(()=>'');
      const verified=events.split('\n').filter(line=>line.endsWith('}')).map(line=>JSON.parse(line).stage);
      return reply(200,{at:Date.now(),times,verified});
    }
    const headers={'content-type':'application/json'};
    const bearer=req.headers.authorization;
    if(bearer){if(!/^Bearer [\w-]{12,180}$/.test(bearer))return reply(400);headers.authorization=bearer;}
    const response=await fetch(origin+req.url,{
      method:req.method,headers,redirect:'error',signal:AbortSignal.timeout(20000),
      ...(req.method==='POST'?{body}:{})
    });
    const result=await response.json();
    await log('device',{path:req.url.split('?')[0],status:response.status});
    reply(response.status,result);
  }catch{if(!res.headersSent)reply(502);else res.destroy();}
});
server.prependListener('connection',socket=>{if(socket.remoteAddress!==peer)socket.destroy();});
server.maxConnections=24;
server.setTimeout(30000);
await new Promise((resolve,reject)=>server.once('error',reject).listen(port,host,resolve));
await writeFile(path.join(root,'联测码.txt'),code+'\r\n',{encoding:'utf8'});
await log('listening',{mode:local?'loopback':'second-computer'});
let closing=false;
function stop(){if(closing)return;closing=true;server.closeAllConnections();server.close();}
setTimeout(stop,lifetime).unref();
setTimeout(()=>{if(!connected)stop();},3600_000).unref();
process.once('SIGINT',stop);
const poll=setInterval(async()=>{
  if(!server.listening){clearInterval(poll);return;}
  if((await readFile(path.join(root,'finish.flag'),'utf8').catch(()=>'')).trim()==='finish')stop();
},4000);
poll.unref();
