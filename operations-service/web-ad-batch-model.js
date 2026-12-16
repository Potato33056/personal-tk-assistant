import {identity} from './web-ad-model.js';

export const batchLimit=50;
export const adActions={enable:'开启',disable:'关闭',budget:'改日预算',target:'改 ROI 目标'};
export const withValue=action=>action==='budget'||action==='target';
export const actionField=action=>withValue(action)?action:'enabled';
export function skipPlan(p,action) {
  if(action==='enable')return p.enabled?'已经开着':'';
  if(action==='disable')return p.enabled?'':'已经关了';
  if(!p.detail)return '计划详情没读到';
  if(!p.editable)return '只能开关';
  if(action==='target'&&!p.roiBidding)return '不是按 ROI 出价';
  return '';
}

export function editValue(action,raw) {
  if(!withValue(action))return action==='enable';
  if(!['number','string'].includes(typeof raw))return null;
  const value=String(raw).trim();
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))return null;
  const digits=action==='budget'?2:1;
  const decimals=(value.split('.')[1]||'').replace(/0+$/,'');
  if(decimals.length>digits)return null;
  const parsed=Number(value);
  const scaled=(value.split('.')[0]||'0')+decimals.padEnd(digits,'0');
  return parsed>0&&Number.isSafeInteger(Number(scaled))&&Number(parsed.toFixed(digits))===parsed?parsed:null;
}

export function batchDraft(plans,action,values) {
  const rows=[],invalid=[],skips=new Map();
  for(const p of plans){
    const key=identity(p),reason=skipPlan(p,action);
    if(reason){skips.set(key,reason);continue;}
    const value=editValue(action,values.get(key));
    if(value===null){invalid.push(key);continue;}
    if(value===p[actionField(action)]){skips.set(key,'与当前值相同');continue;}
    rows.push({account:p.account,id:p.id,revision:p.revision,value});
  }
  const error=invalid.length?('请输入大于 0 的数，'+(action==='budget'?'日预算最多两位小数。':'ROI 目标最多一位小数。')):
    rows.length>batchLimit?'一次最多改 '+batchLimit+' 个计划。':!rows.length?'没有要修改的计划。':'';
  return {rows,skips,invalid,error};
}

export function readBatchResult(data,id,expected) {
  const bad=()=>{throw new Error('未能核对这次调整的结果。');};
  if(data?.sample!==true||data?.id!==id||!Array.isArray(data.rows))bad();
  if(!expected&&data.state==='notApplied'&&!data.rows.length)return data;
  if(data.state!=='recorded'||typeof data.action!=='string'||!Object.hasOwn(adActions,data.action)||!data.rows.length||data.rows.length>batchLimit)bad();
  if(expected&&(expected.action!==data.action||expected.rows.length!==data.rows.length))bad();
  const unique=new Set();
  for(const [i,row] of data.rows.entries()){
    if(!row||typeof row.name!=='string'||typeof row.account!=='string'||typeof row.id!=='string'||
      !/^[0-9]+$/.test(row.id)||!/^[0-9]+$/.test(row.account)||!['changed','failed','skipped'].includes(row.outcome)||
      typeof row.reason!=='string'||(row.outcome!=='changed'&&!row.reason)||unique.has(identity(row)))bad();
    const original=expected?.rows[i];
    if(original&&(identity(original)!==identity(row)||original.value!==row.value))bad();
    if(editValue(data.action,row.value)!==row.value)bad();
    unique.add(identity(row));
  }
  return data;
}
