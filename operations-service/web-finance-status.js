// Shared by the list projection and the web detail views. Keep unknown codes
// distinct from zero and from old snapshots containing literal labels.
const types = new Map([['1','充值'],['2','冻结/扣款'],['4','提现'],['5','充值/提现']]);
const states = new Map([['2','待处理'],['3','成功'],['4','失败']]);
const code = value => typeof value==='string' || Number.isSafeInteger(value) ? String(value) : '';

export const withdrawalType = row => code(row.flow_type)==='4';
export const flowType = row => types.get(code(row.flow_type)) ?? (row.flow_type==null ? '—' : '类型 '+row.flow_type);
export const flowStatus = row => states.get(code(row.status)) ?? (row.status ?? '—');
export const withdrawalSucceeded = row => withdrawalType(row) && flowStatus(row)==='成功';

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
