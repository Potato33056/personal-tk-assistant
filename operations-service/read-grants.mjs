// Fixture-only GET dispatcher. There is deliberately no network listener,
// stored secret, browser session, production endpoint or user-supplied host.
import {randomBytes,randomUUID} from 'node:crypto';
import {ReadFailure,readTools,validateRead} from './read-contract.mjs';
import {readSample,sampleResult} from './read-sample.mjs';

// Reproduce the documented upstream 429 only in explicit compatibility tests.
// A personal sample does not count requests or return allowance headers.
function simulateWindow(account,now,headers) {
  const maxReads=600,windowMs=60000;
  account.reads=account.reads.filter(t=>t>now-windowMs);
  const reset=(account.reads[0]??now)+windowMs;
  headers['X-RateLimit-Limit']=String(maxReads);
  headers['X-RateLimit-Remaining']=String(Math.max(0,maxReads-account.reads.length-1));
  headers['X-RateLimit-Reset']=String(Math.ceil(reset/1000));
  if(account.reads.length>=maxReads) {
    headers['Retry-After']=String(Math.max(1,Math.ceil((reset-now)/1000)));
    throw new ReadFailure(429,'sample_rate_limit','模拟上游请求过于频繁。');
  }
  account.reads.push(now);
}

export function createSampleReader({clock=Date.now,simulateUpstreamLimit=false}={}) {
  const source=readSample(clock());
  const grants=new Map();
  function owner({siteKeys=source.shops.map(s=>s.key),enabled=true,health=true}={}) {
    const allowed=new Set(siteKeys);
    const account={shops:source.shops.filter(s=>allowed.has(s.key)),enabled,health};
    if(simulateUpstreamLimit===true)account.reads=[];
    return {grant(){
      const token=randomBytes(32).toString('base64url');
      grants.set(token,account);
      return {authorization:'Bearer '+token,revoke:()=>grants.delete(token)};
    }};
  }
  function request(path,{authorization,method='GET'}={}) {
    const request_id=randomUUID();
    const headers={};
    try {
      if(method!=='GET')throw new ReadFailure(405,'read_only','仅允许读取。');
      const route=typeof path==='string'?path:'';
      const queryAt=route.indexOf('?');
      const name=queryAt<0?route:route.slice(0,queryAt);
      const tool=readTools.find(t=>t.path===name);
      if(!tool||route.includes('#'))throw new ReadFailure(404,'unknown_query','未知查询。');
      const token=typeof authorization==='string'&&/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization)?.[1];
      const account=grants.get(token);
      if(!account)throw new ReadFailure(401,'sample_unauthorized','需要有效的本机模拟授权。');
      if(!account.enabled)throw new ReadFailure(403,'tk_access_denied','此模拟账号未开通运营中心。');
      const now=clock();
      if(account.reads)simulateWindow(account,now,headers);
      const query=validateRead(tool,new URLSearchParams(queryAt<0?'':route.slice(queryAt+1)));
      const data=sampleResult(tool.route,{now,shops:account.shops,catalog:source.catalog,health:account.health},query);
      return {status:200,headers,body:{request_id,data:structuredClone(data)}};
    } catch(error) {
      if(!(error instanceof ReadFailure))throw error;
      return {status:error.status,headers,body:{request_id,error:{code:error.code,message:error.message}}};
    }
  }
  return {owner,request};
}
