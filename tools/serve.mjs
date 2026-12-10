import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import * as providers from '../src/providers.js';
import {trialContentSecurityPolicy} from './trial-policy.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const {version}=JSON.parse(await fs.readFile(path.join(root,'../package.json'),'utf8'));
const token=crypto.randomBytes(32).toString('hex');
const port=Number(process.env.TK_TRIAL_PORT||4320);
const origin='http://127.0.0.1:'+port;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.md':'text/plain; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{
  const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  if(req.headers.host!=='127.0.0.1:'+port){send(403,{error:'访问地址不匹配'});return;}
  const url=new URL(req.url,origin);
  if(url.pathname==='/api/health'&&req.method==='GET'){send(200,{app:'personal-tk-assistant',version});return;}
  if(url.pathname==='/api/bootstrap'&&req.method==='GET'){if(req.headers['sec-fetch-site']==='cross-site'){send(403,{error:'拒绝跨站请求'});return;}send(200,{token});return;}
  if(url.pathname==='/api/ai'){
    if(req.method!=='POST'||req.headers['x-trial-token']!==token||req.headers.origin!==origin){send(403,{error:'请求校验失败，请重新打开试用页'});return;}
    const controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
    try{
      let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>25*1024*1024)throw new Error('图片或请求过大');chunks.push(chunk);}
      const {operation,config,input}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!['generateText','generateImage','listModels'].includes(operation))throw new Error('不支持的请求');
      const result=await providers[operation](config,{...input,signal:controller.signal});send(200,result);
    }catch(error){
      const {code,status}=error;
      send(400,{error:error.message,
        code:['TIMEOUT','NETWORK_ERROR','EMPTY_IMAGE','INVALID_RESPONSE'].includes(code)?code:undefined,
        upstreamStatus:Number.isInteger(status)&&status>=100&&status<=599?status:undefined});
    }return;
  }
  if(req.method!=='GET'){send(405,{error:'方法不支持'});return;}
  try{
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/app.html':url.pathname));
    if(!file.startsWith(root+path.sep))throw new Error('路径无效');
    const content=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':trialContentSecurityPolicy});res.end(content);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(port,'127.0.0.1',()=>{
  console.log('星轨个人版试用：'+origin);
  if(process.argv.includes('--open'))spawn('cmd.exe',['/c','start','',origin],{windowsHide:true,stdio:'ignore'}).unref();
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?'试用端口已被使用：'+origin:error.message);process.exitCode=1;});
