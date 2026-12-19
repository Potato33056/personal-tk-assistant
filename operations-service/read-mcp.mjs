// Two explicit sources. The sample never opens a file or connection for data.
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {ReadFailure,readTools,validateRead} from './read-contract.mjs';
import {createSampleReader} from './read-grants.mjs';

const protocolVersion='2025-11-25';
const failure=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function content(result,isError=false) {
  return {content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result,isError};
}
export function openSampleTools({simulateUpstreamLimit=false}={}) {
  const service=createSampleReader({simulateUpstreamLimit});
  const grant=service.owner().grant();
  return openTools({read:path=>service.request(path,grant),close:grant.revoke});
}

export async function openLocalTools({origin,file}){
  const {readKey,readLoopback}=await import('./read-owner.mjs');
  const url=new URL(origin);
  if(!readLoopback(url.hostname)||!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
    throw new Error('请指定本机星轨服务地址。');
  const key=await readKey(file);
  if(!key)throw new Error('缺少本机只读授权。');
  return openTools({owner:true,async read(path){
    const response=await fetch(url.origin+path,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(30000)});
    return {status:response.status,body:await response.json(),headers:{}};
  }});
}

function openTools({read,close,owner=false}){
  let stage='start';
  function call({name,arguments:args={}},id) {
    const tool=readTools.find(t=>t.definition.name===name);
    if(!tool)return failure(id,-32602,'未知工具。');
    try {
      // Check JSON types before encoding. Numeric shop IDs must never be
      // rounded. GET defaults are applied only after decoding the query.
      validateRead(tool,args);
      const path=tool.path+'?'+new URLSearchParams(args);
      const answer=({status,body,headers})=>{
        if(stage!=='ready')return failure(id,-32600,'只读连接已关闭。');
        if(status===429&&headers['Retry-After'])body.error.message+='请在 '+headers['Retry-After']+' 秒后重试。';
        if(owner&&status===200&&body?.data?.source!=='xinggui-owner')return failure(id,-32603,'未收到本机服务的查询结果。');
        return {jsonrpc:'2.0',id,result:status===200?content(body):content({...body,status},true)};
      };
      if(owner)return read(path).then(answer).catch(()=>failure(id,-32603,'本机读取失败。'));
      return answer(read(path));
    } catch(e) {
      if(e instanceof ReadFailure)return {jsonrpc:'2.0',id,result:content({status:e.status,error:{code:e.code,message:e.message}},true)};
      return failure(id,-32603,'本机读取失败。');
    }
  }
  function handle(message) {
    if(!object(message)||message.jsonrpc!=='2.0'||typeof message.method!=='string')return failure(null,-32600,'无效请求。');
    const {id,method,params={}}=message;
    if(id===undefined) {
      if(method==='notifications/initialized'&&stage==='negotiated')stage='ready';
      return;
    }
    if(typeof id!=='string'&&!Number.isSafeInteger(id))return failure(null,-32600,'无效请求 ID。');
    if(!object(params))return failure(id,-32602,'参数需要对象。');
    const ok=result=>({jsonrpc:'2.0',id,result});
    if(method==='ping')return ok({});
    if(method==='initialize'&&stage==='start') {
      if(typeof params.protocolVersion!=='string'||!object(params.capabilities)||!object(params.clientInfo))
        return failure(id,-32602,'初始化参数不全。');
      stage='negotiated';
      if(owner)return ok({protocolVersion,serverInfo:{name:'xinggui-tk-local',version:'0.2.118'},capabilities:{tools:{}},
        instructions:'只读本机星轨账号的已绑定店铺。只返回已同步的信息，金额为十进制字符串，时间为毫秒。'});
      return ok({protocolVersion,serverInfo:{name:'xinggui-tk-sample',version:'0.2.118'},capabilities:{tools:{}},
        instructions:'只提供星轨内置模拟数据。返回字段为星轨本地格式，金额使用十进制字符串，时间为毫秒。不得据此判断真实店铺状态。'});
    }
    if(stage!=='ready')return failure(id,-32600,'请先初始化。');
    if(method==='tools/list'){
      const tools=structuredClone(readTools.map(t=>t.definition));
      if(owner)for(const tool of tools)tool.description=tool.description.replace('星轨本机模拟','星轨本机自用');
      return ok({tools});
    }
    if(method==='tools/call')return call(params,id);
    return failure(id,-32601,'不支持此方法。');
  }
  return {handle,close:()=>{stage='closed';close?.();}};
}

// Discard an oversized line through its newline, then allow the next request.
// Only JSON-RPC output goes to stdout, including on malformed input.
async function run(input,output,client) {
  const limit=64*1024;
  let line='',discard=false;
  input.setEncoding('utf8');
  try {
    for await(const chunk of input) {
      const parts=chunk.split('\n');
      for(let i=0;i<parts.length;i++) {
        const part=parts[i];
        if(line.length+part.length>limit)discard=true;
        if(!discard)line+=part;
        if(i===parts.length-1)break;
        let response;
        try {
          if(discard)response=failure(null,-32600,'请求过长。');
          else if(line.trim())response=await client.handle(JSON.parse(line));
        } catch {response=failure(null,-32700,'请求格式无效。');}
        line='';
        discard=false;
        if(response&&!output.write(JSON.stringify(response)+'\n'))await once(output,'drain');
      }
    }
  } finally {client.close();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const mode=process.argv.length===3?process.argv[2]:'';
  if(mode==='--new-key'||mode==='--local'){
    const file=process.env.XINGGUI_OPERATIONS_READ_KEY_FILE;
    try{
      if(!file)throw new Error();
      if(mode==='--new-key'){
        const {newReadKey}=await import('./read-owner.mjs');
        await newReadKey(file);
        console.error('本机只读授权文件已创建。请妥善保管，移走文件即可撤销。');
      }else{
        const origin=process.env.XINGGUI_OPERATIONS_ORIGIN||'http://127.0.0.1:'+(process.env.XINGGUI_OPERATIONS_PORT||4336);
        await run(process.stdin,process.stdout,await openLocalTools({origin,file}));
      }
    }catch{
      console.error('请核对本机服务地址和 XINGGUI_OPERATIONS_READ_KEY_FILE。新建授权时保留已有文件。');
      process.exitCode=2;
    }
  }else if(mode!=='--sample') {
    console.error('本机只读模拟需要显式传入 --sample，无需账号或密钥。');
    process.exitCode=2;
  } else await run(process.stdin,process.stdout,openSampleTools());
}
