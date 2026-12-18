import {request} from 'node:https';
import {networkInterfaces} from 'node:os';
import {createInterface} from 'node:readline/promises';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {allowed} from './routes.mjs';
const directory=fileURLToPath(new URL('.',import.meta.url));
export async function pair(check){
  const dir=check?path.join(directory,'preflight2'):directory;
  const {local:host,peer,port}=JSON.parse(await readFile(path.join(dir,'peers.json'),'utf8'));
  const cert=await readFile(path.join(dir,'pinned.pem'));
  assert.equal(port,44337);
  if(check)assert.ok(peer==='127.0.0.1'&&host===peer);
  else{
    const local=/^192\.168\.110\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/;
    assert.ok(local.test(host)&&local.test(peer)&&host!==peer);
    assert.ok(Object.values(networkInterfaces()).flat().some(a=>a.address===peer&&!a.internal),'请在指定的第二台电脑上运行，并核对局域网地址。');
  }
  const dial=(url,method,headers,body)=>new Promise((resolve,reject)=>{
    const q=request({host,localAddress:peer,port,method,path:url,ca:cert,agent:false,minVersion:'TLSv1.3',
      rejectUnauthorized:true,headers:{...headers,'content-type':'application/json'}},async r=>{
      try{
        const pieces=[];let size=0;
        for await (const p of r){size+=p.length;if(size>4000000)throw new Error('模拟响应超出预期');pieces.push(p);}
        resolve({status:r.statusCode,body:Buffer.concat(pieces)});
      }catch(e){reject(e);}
    });
    q.setTimeout(25000,()=>q.destroy(new Error('等待模拟主机超时。')));
    q.once('error',reject);q.end(body);
  });
  let code;
  if(check)code=(await readFile(path.join(dir,'联测码.txt'),'utf8')).trim();
  else {
    const reader=createInterface({input:process.stdin,output:process.stdout});
    try{code=(await reader.question('请输入主机的 12 位一次性联测码，按回车开始（无需输入账号或密码）\n> ')).trim().toLowerCase();}
    finally{reader.close();}
  }
  assert.match(code,/^[a-f0-9]{12}$/,'联测码应为 12 位。');
  const login=await dial('/pair','POST',{'x-pairing-code':code});
  assert.equal(login.status,200,'未能配对。请核对联测码、网络地址及主机窗口。');
  const {username,password,key,at}=JSON.parse(login.body);
  assert.equal(username,'r29-lan-test');
  assert.match(password,/^[a-f0-9-]{36}$/);
  const auth={'x-r29-peer':key};
  console.log('已连接独立模拟库。双方系统时间的近似差值为 '+(Date.now()-at)+' 毫秒。');
  async function stage(step,values=[]){
    const response=await dial('/stage','POST',auth,JSON.stringify({step,ms:Date.now(),values}));
    assert.equal(response.status,200,'主机未收到联测记录');
    return JSON.parse(response.body);
  }
  const forward=async(req,res)=>{
    const fail=status=>{res.writeHead(status);res.end();};
    try{
      if(!allowed(req.method,req.url))return fail(404);
      const header={...auth};
      if(req.headers.authorization)header.authorization=req.headers.authorization;
      const parts=[];let length=0;
      for await(const part of req){length+=part.length;if(length>1500000)return fail(413);parts.push(part);}
      const rx=await dial(req.url,req.method,header,Buffer.concat(parts));
      res.writeHead(rx.status,{'content-type':'application/json','cache-control':'no-store'});
      res.end(rx.body);
    }catch{if(!res.headersSent)fail(502);else res.destroy();}
  };
  return {account:{username,password},stage,forward};
}
