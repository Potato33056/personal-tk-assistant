import {adActions,actionField,editValue,skipPlan,batchLimit} from './web-ad-batch-model.js';
import {identity} from './web-ad-model.js';

function exact(obj,keys) {
  return obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&
    keys.every(key=>Object.hasOwn(obj,key));
}
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
function validToken(value) {
  return typeof value==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
}
function checked(input) {
  if(!exact(input,['id','action','rows'])||!validToken(input.id)||typeof input.action!=='string'||
     !Object.hasOwn(adActions,input.action)||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>batchLimit)
    throw bad('模拟调整的范围不正确。');
  const {action}=input,seen=new Set();
  for(const row of input.rows) {
    if(!exact(row,['account','id','revision','value'])||typeof row.id!=='string'||typeof row.account!=='string'||
       !/^\d+$/.test(row.account)||!/^\d+$/.test(row.id)||!Number.isSafeInteger(row.revision)||row.revision<1||
       row.value===null||editValue(action,row.value)!==row.value||seen.has(identity(row)))
      throw bad('请核对计划、当前版本和调整值。');
    seen.add(identity(row));
  }
  // Build an unambiguous key independent of JSON property order.
  return JSON.stringify([action,input.rows.map(row=>[row.account,row.id,row.revision,row.value])]);
}

// Local samples only. These receipts describe this in-memory service. They
// do not represent a platform result, financial transaction or live ad task.
export function mockAdChanges(campaigns) {
  const receipts=new Map();
  function review(input) {
    if(!exact(input,['id'])||!validToken(input.id))throw bad('没有有效的本机调整编号。');
    if(!receipts.has(input.id)){
      // Fence out a delayed request before reporting that nothing ran.
      receipts.set(input.id,{reply:{sample:true,id:input.id,state:'notApplied',rows:[]}});
    }
    return receipts.get(input.id).reply;
  }

  function apply(input,now) {
    const signature=checked(input);
    const {action,id}=input,field=actionField(action);
    const prior=receipts.get(id);
    if(prior) {
      if(prior.signature!==signature)throw bad('此调整编号已处理或已停止，请先核对。',409);
      return prior.reply;
    }
    const available=new Map(campaigns.map(p=>[identity(p),p]));
    const changes=[];
    const rows=input.rows.map(row=>{
      const plan=available.get(identity(row));
      const report={account:row.account,id:row.id,name:plan?.name??'未找到计划',value:row.value};
      if(!plan)return {...report,outcome:'failed',reason:'未找到这个广告户的计划。'};
      if(plan.revision!==row.revision)return {...report,outcome:'failed',reason:'计划已有变更，请刷新核对。'};
      const reason=skipPlan(plan,action);
      if(reason||row.value===plan[field])return {...report,outcome:'skipped',reason:reason||'与当前值相同'};
      changes.push([plan,row.value]);
      return {...report,outcome:'changed',reason:''};
    });
    // No await between revision checks, the local effects and the receipt.
    for(const [plan,value] of changes){
      plan[field]=value;
      plan.revision++;
      plan.syncedAt=now;
    }
    const reply={id,sample:true,state:'recorded',action,rows};
    receipts.set(id,{signature,reply});
    return reply;
  }
  return {apply,review};
}
