// Shared by the list projection and the web detail views. Keep unknown codes
// distinct from zero and from old snapshots containing literal labels.
const types = new Map([['1','充值'],['2','冻结/扣款'],['4','提现'],['5','充值/提现']]);
const states = new Map([['2','待处理'],['3','成功'],['4','失败']]);
const code = value => typeof value==='string' || Number.isSafeInteger(value) ? String(value) : '';

export const withdrawalType = row => code(row.flow_type)==='4';
export const flowType = row => types.get(code(row.flow_type)) ?? (row.flow_type==null ? '—' : '类型 '+row.flow_type);
export const flowStatus = row => states.get(code(row.status)) ?? (row.status ?? '—');
export const withdrawalSucceeded = row => withdrawalType(row) && flowStatus(row)==='成功';

// Only accept a known step/reason consistent with the device's error category.
export function statementIssue(issue,error) {
  if(typeof issue!=='string')return false;
  const match=/^(settled|adjustment|paid|unsettled)_(request|missing|format|currency_missing|currency_invalid|currency_mismatch|denied|limited)$/.exec(issue);
  if(!match)return false;
  const reason=match[2];
  if(reason==='denied'||reason==='limited')return error===reason;
  return error===(reason==='missing'?'incomplete':'failed');
}

export function statementNotice(funds) {
  const issue=funds?.statement_issue;
  if(!issue&&funds?.statement_error==='limited')return '资金摘要读取受平台限流，稍后自动重试';
  if(!issue&&funds?.statement_error==='incomplete')return '资金摘要缺少完整数据';
  if(!statementIssue(issue,funds?.statement_error))return '';
  const split=issue.indexOf('_');
  const field={settled:'已结算',adjustment:'调整',paid:'已付款',unsettled:'未结算'}[issue.slice(0,split)];
  const reason={request:'金额读取失败',missing:'金额未返回',format:'金额格式异常',
    currency_missing:'金额缺少币种',currency_invalid:'币种格式异常',currency_mismatch:'币种与其他项不一致',
    denied:'金额无读取权限',limited:'金额读取受平台限流，稍后自动重试'}[issue.slice(split+1)];
  return field+reason;
}

// Existing snapshots are identified by their observation time alone.
export function financeReadRef({observedAt,readRevision}) {
  return readRevision===undefined ? {observedAt} : {observedAt,readRevision};
}
export function sameFinanceRead(a,b) {
  return !!a && !!b && a.observedAt===b.observedAt && a.readRevision===b.readRevision;
}

// Older list projections only carry the payment success timestamp. Explicit
// status, including a null/invalid code in a full record, takes precedence.
export function hasPaymentTime(row) {
  return Number.isSafeInteger(row.paid_at) && row.paid_at>0 &&
    (!Object.hasOwn(row,'payment_status') || row.payment_status===20);
}
export function paymentLabel(row,now) {
  if (row.payment_status!=null && row.payment_status!==20) return '未确认付款';
  return hasPaymentTime(row) && row.paid_at<=now ? '付款成功' : '待核对';
}
