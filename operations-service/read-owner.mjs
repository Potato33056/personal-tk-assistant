// The owner explicitly shares a read key with a local stdio client. The
// browser, extension and fixture credentials are never accepted on this route.
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {ReadFailure,readTools,validateRead} from './read-contract.mjs';
import {ownerResult} from './read-sample.mjs';
import {ownerCatalog} from './product-risk.mjs';
import {financeDetails} from './finance-summary.mjs';

export const readLoopback=host=>['127.0.0.1','localhost','[::1]','::1','::ffff:127.0.0.1'].includes(host);
export async function newReadKey(file){
  await writeFile(file,randomBytes(32).toString('base64url')+'\n',{mode:0o600,flag:'wx'});
}
export async function readKey(file){
  if(!file)return null;
  try{
    const value=(await readFile(file,'utf8')).trim();
    return /^[\w-]{43}$/.test(value)?value:null;
  }catch{return null;}
}
const unavailable=()=>{throw new ReadFailure(401,'read_unauthorized','本机只读授权未开启或已撤销。');};

export function ownerQueries({db,origin,file,now,overview,source,revision}){
  const {host,hostname}=new URL(origin);
  if(!file||!readLoopback(hostname))return null;
  return async function request(req,url,json){
    const request_id=randomUUID();
    try{
      if(req.method!=='GET')throw new ReadFailure(405,'read_only','只允许查询。');
      if(req.headers.host!==host||req.headers.origin||req.headers.cookie||!readLoopback(req.socket?.remoteAddress))unavailable();
      const key=await readKey(file);
      const token=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization||'')?.[1];
      if(!key||!token||!timingSafeEqual(Buffer.from(token),Buffer.from(key)))unavailable();
      const tool=readTools.find(t=>t.path===url.pathname);
      if(!tool)throw new ReadFailure(404,'unknown_query','未知查询。');
      const query=validateRead(tool,url.searchParams),route=tool.route;
      const before=revision(),at=now(),snapshot=await overview(at);
      const bound=new Set((snapshot.bindings||[]).flatMap(g=>g.siteKeys));
      const shops=snapshot.shops.filter(s=>bound.has(s.key));
      const catalog=await ownerCatalog(db,route,source);
      if(query.shop_id&&['deposits','funds'].includes(route)){
        const matches=shops.filter(s=>s.sellerId===query.shop_id&&s.region===query.region_code&&!s.shelved);
        if(matches.length!==1)throw new ReadFailure(404,'site_unavailable','没有匹配的在用店铺。');
        const [shop]=matches,group=route==='deposits'?'deposit':'funds',entry=shop.summary?.[group];
        if(entry?.value&&entry.observedAt){
          const result=await financeDetails(db,{key:shop.key,group,observedAt:entry.observedAt,readRevision:entry.readRevision});
          shop.summary[group]=result.entry;
        }
      }
      const data=ownerResult(route,{shops,now:at,catalog,health:snapshot.healthEnabled},query);
      if(await readKey(file)!==key)unavailable();
      if(before!==revision())throw new ReadFailure(409,'scope_changed','店铺授权已变化，请重新查询。');
      return json(200,{request_id,data});
    }catch(err){
      const problem=err instanceof ReadFailure?err:new ReadFailure(err.status||500,'read_failed','未能读取当前数据，请重试。');
      return json(problem.status,{request_id,error:{code:problem.code,message:problem.message}});
    }
  };
}
