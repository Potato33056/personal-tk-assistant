import {randomUUID} from 'node:crypto';
import {advertisers} from './advertising-samples.mjs';

// Only the loopback ad exercise uses this fixed roster. No provider code,
// redirect, real advertiser ID or secret is accepted by this state machine.
const roster=[...advertisers,{id:'8201',name:'模拟北美 · 待连接',currency:'USD',zone:'America/New_York'}];
const ids=roster.map(r=>r.id);
const known=list=>Array.isArray(list)&&list.length<=ids.length&&new Set(list).size===list.length&&list.every(id=>ids.includes(id));
const fields=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const changed=()=>fail(409,'广告账户连接已变化，请刷新列表再核对。');

export async function createAdConnections(db,now) {
  await db.exec(`CREATE TABLE IF NOT EXISTS operations_ad_sample_scope (
    singleton integer PRIMARY KEY CHECK(singleton=1), revision integer NOT NULL DEFAULT 0, active text[] NOT NULL
  )`);
  await db.query('INSERT INTO operations_ad_sample_scope (singleton,active) VALUES(1,$1) ON CONFLICT DO NOTHING',
    [advertisers.map(a=>a.id)]);
  const {rows:[current]}=await db.query('SELECT revision,active FROM operations_ad_sample_scope WHERE singleton=1');
  if(!current||!known(current.active))throw new Error('无法核对本机样例的广告账户。');
  const pending=new Map();
  const has=id=>current.active.includes(id);
  const active=()=>roster.filter(a=>has(a.id));
  const scope=()=>({revision:current.revision,ids:active().map(a=>a.id)});
  function checkRevision(v) {
    if(v!==current.revision)changed();
  }
  function authorize(revision,rows) {
    if(revision!==String(current.revision)&&!(revision===undefined&&current.revision===0))changed();
    if(!current.active.length||Array.isArray(rows)&&rows.some(r=>!has(r?.account)))
      fail(403,'广告账户未连接，请核对本次操作范围。');
  }
  async function change(input,session) {
    const {action,revision,id,accounts,account}=input||{};
    const started=now();
    for(const [key,item] of pending)if(started>=item.expires)pending.delete(key);
    if(!Number.isSafeInteger(revision)||revision<0)fail(400,'缺少广告账户的连接版本。');
    checkRevision(revision);
    if(action==='begin'&&fields(input,['action','revision'])){
      const key=randomUUID(),expires=started+3600000;
      pending.set(key,{session,revision,expires});
      return {sample:true,id:key,expires,...scope(),choices:roster.map(({id,name,currency})=>({id,name,currency}))};
    }
    let next,deadline;
    if(action==='disconnect'&&fields(input,['action','account','revision'])){
      if(!has(account))changed();
      next=current.active.filter(k=>k!==account);
    }else if((action==='confirm'||action==='cancel')&&
       fields(input,action==='confirm'?['action','id','accounts','revision']:['action','id','revision'])) {
      const job=pending.get(id);
      if(!job)fail(409,'模拟连接已结束或超过一小时，请重新连接。');
      if(job.session!==session)fail(403,'请回到发起连接的本机登录窗口。');
      if(job.revision!==revision)changed();
      deadline=job.expires;
      pending.delete(id);
      if(action==='cancel')return {sample:true,canceled:true,...scope()};
      if(!known(accounts)||!accounts.length)fail(400,'请选择本次要连接的广告账户。');
      // The website advises selecting prior grants as well. An omission
      // must never be interpreted as consent to revoke an existing account.
      next=ids.filter(k=>has(k)||accounts.includes(k));
    }else fail(400,'请核对模拟广告账户。');
    const update=await db.transaction(async tx=>{
      const {rows:[auth]}=await tx.query('SELECT expires_at FROM operations_sessions WHERE digest=$1 FOR SHARE',[session]);
      const checkAccess=()=>{
        const stamp=now();
        if(!(auth?.expires_at>stamp))fail(401,'请重新登录星轨。');
        if(deadline!==undefined&&stamp>=deadline)fail(409,'模拟连接已结束或超过一小时，请重新连接。');
      };
      checkAccess();
      const {rows:[item]}=await tx.query(`UPDATE operations_ad_sample_scope SET revision=revision+1,active=$1
        WHERE singleton=1 AND revision=$2 RETURNING revision,active`,[next,revision]);
      // Waiting for the account row can outlast either the login or the consent.
      checkAccess();
      if(!item)changed();
      return item;
    });
    Object.assign(current,update);
    pending.clear();
    return {sample:true,action,...scope()};
  }
  return {scope,active,has,authorize,change};
}
