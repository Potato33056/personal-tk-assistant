// Only an explicit loopback simulation receipt can start a read. A seller
// page, website form or product ID on a violation is not a missing list.
import {createPenaltyRunner} from './operations-penalty-runner.js';
import {operationsShopKey} from './operations-model.js';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function site(connection,shop) {
  if(!['127.0.0.1','localhost','[::1]'].includes(new URL(connection.origin).hostname))return null;
  return {user_id:JSON.stringify([connection.origin,connection.username,shop.origin]),
    seller_key:shop.bindingKey,shop_id:shop.sellerId,region_code:shop.region};
}
const id=scope=>JSON.stringify([scope.user_id,scope.seller_key,scope.shop_id,scope.region_code.replace(/^LOCAL-/,'')]);

export function createPenaltyFlow({local,storedSession,request,now=Date.now,sleep=pause}) {
  const active=new Map();
  async function before(connection,shop) {
    if(!active.size)return;
    const scope=site(connection,shop);
    const job=scope&&active.get(id(scope));
    if(!job)return;
    if(await job.runner.yieldToHealth(scope))await sleep(1000);
  }
  async function after(connection,bound,{key,sequence,job,saved,rateLimited}) {
    if(!saved||rateLimited||typeof job!=='string'||!/^[a-f0-9]{48}$/.test(job))return;
    const scope=site(connection,bound.shop);
    if(!scope||operationsShopKey(bound.shop)!==key||!scope.seller_key||!scope.region_code)return;
    const token=id(scope);
    if(active.has(token))return active.get(token).work;
    const isCurrent=async()=>{
      const current=await storedSession();
      if(!current||current.credential!==connection.credential||current.origin!==connection.origin||
          current.username!==connection.username)return false;
      // The primary read already checked seller identity at both ends.
      // Keep checking its page epoch and the local session, without a
      // merchant identity request for every test response.
      try {await bound.assertPage();return true;}
      catch {return false;}
    };
    const query={seller_key:scope.seller_key,shop_id:scope.shop_id,region_code:scope.region_code.replace(/^LOCAL-/,'')};
    const params=new URLSearchParams({...query,job,sequence:String(sequence)});
    const runner=createPenaltyRunner({
      storageGet:async k=>(await local.get(k))[k],
      storageSet:(k,v)=>local.set({[k]:v}),now,sleep,isCurrent,
      // The test endpoint only returns preconfigured fixtures. No request
      // goes to a merchant, partner, image server or external authorization.
      fetchMissing:async()=>request(connection,'penalty/missing?'+params),
      readDetail:async({body})=>{
        const reply=await request(connection,'penalty/query',{job,sequence,...body});
        return reply.text;
      },
      upload:({query,body})=>request(connection,'penalty/details',{job,sequence,...query,...body}),
      pace:async()=>{}
    });
    const work=runner.run({scope,primary:{saved:true,ignored:false,rateLimited:false}})
      .finally(()=>{if(active.get(token)?.runner===runner)active.delete(token);});
    active.set(token,{runner,work});
    return work;
  }
  return {before,after};
}
