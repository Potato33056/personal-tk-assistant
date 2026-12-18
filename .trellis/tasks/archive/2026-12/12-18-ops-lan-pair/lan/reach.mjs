// No files, passwords or operations here. Only the named peer may read the readiness text.
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const [, , address,peer]=process.argv;
const local=/^192\.168\.110\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/;
assert.ok(local.test(address)&&local.test(peer)&&address!==peer);
const server=createServer({maxHeaderSize:4096,requestTimeout:5000,headersTimeout:5000},(req,res)=>{
  if(req.socket.remoteAddress!==peer||req.method!=='GET'||req.headers.host!==address+':44337'||req.url!=='/r29'){
    res.writeHead(404);res.end();return;
  }
  console.log('Peer GET received',new Date().toISOString());
  res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Connection':'close','X-Content-Type-Options':'nosniff'});
  res.end('星轨 R29 局域网连接成功。可以关闭本页，无需登录。');
  setTimeout(stop,2000).unref();
});
server.on('connection',socket=>{if(socket.remoteAddress!==peer)socket.destroy();else {console.log('Peer connected',new Date().toISOString());socket.setTimeout(6000,()=>socket.destroy());}});
function stop(){server.closeAllConnections();server.close();}
server.maxConnections=6;
server.listen(44337,address,()=>console.log('Waiting for the named peer only (10 min).'));
setTimeout(stop,600000).unref();
