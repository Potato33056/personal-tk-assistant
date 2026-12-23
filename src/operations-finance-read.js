import {depositAccount, depositFlow, depositRefund, millisecond, payoutRecord, statementAmounts} from './operations-finance-values.js';

// Each query goes through the same document, account, timeout and pacing checks
// as the other shop metrics. The only POST is a read-only order search.
const margin = '/api/v1/seller/governance_margin/';
const refundList = '/api/v1/finance/acquiring/security_deposit_refund/order/list';
const pay = '/api/v1/pay/';
const day = 86_400_000;
const denied = error => error.merchantDenied && error.merchantStatus === 403;
const interrupted = error => error.scopeChanged || error.manualVerification || (error.productReadMessage && !denied(error));
const failureCode = error => denied(error) ? 'denied' : error.rateLimited ? 'limited' : error.incomplete ? 'incomplete' : 'failed';
const stopped = error => !error.scopeChanged && (error.rateLimited || error.manualVerification || error.merchantStatus === 401);
function incomplete() {
  throw Object.assign(new Error('记录不完整或单号重复，请保留上次数据。'), {incomplete:true});
}

function append(rows, records, normalize, key) {
  if (!Array.isArray(records)) incomplete();
  for (const record of records) {
    const item = normalize(record);
    if (!item) incomplete();
    if (rows.has(item[key])) {
      if (JSON.stringify(item) !== JSON.stringify(rows.get(item[key]))) incomplete();
    } else rows.set(item[key], item);
  }
}

function total(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) incomplete();
  return n;
}

async function readFlows(request, saleType, region, currency, elapsed) {
  const rows = new Map();
  let pages = 0, limited = false;
  for (const type of [5, 2]) {
    let count = null, read = 0;
    const previous = rows.size;
    for (let page = 1; ; page++) {
      if (pages === 50) {limited = true; break;}
      if (elapsed() > 110000) incomplete();
      const data = await request(margin + 'flow/list', {
        page, page_size:20, flow_type:type, flow_status:0, region, sale_type:saleType
      });
      pages++;
      count = total(data.count) ?? count;
      const records = data.records ?? (count === 0 ? [] : null);
      append(rows, records, raw => depositFlow(raw,currency), 'flow_id');
      read += records.length;
      if (rows.size - previous !== read) incomplete();
      if (records.length < 20 || (count !== null && read >= count)) {
        if (count !== null && rows.size - previous !== count) incomplete();
        break;
      }
    }
  }
  return {deposit_flows:[...rows.values()], ...(limited ? {flows_capped:true} : {})};
}

const refundLists = ['list','records','orders','order_list','refund_orders','items','data'];
function refundRows(data, count) {
  for (const name of refundLists) {
    if (Object.hasOwn(data,name) && Array.isArray(data[name])) return {list:data[name],fallback:false};
  }
  // The original also accepts the first array of objects. When the container
  // name is unknown, do not turn an unrelated list (or empty metadata) into
  // refunds. Require a refund-specific field before projecting its records.
  const rows = Object.values(data).find(list => Array.isArray(list) &&
    list.every(item => item && typeof item === 'object' && !Array.isArray(item)));
  if (!rows?.length && count!==0) incomplete();
  return {list:rows??[],fallback:true};
}

async function readRefunds(request, elapsed) {
  const rows = new Map();
  let count = null, read = 0;
  for (let page = 1; page <= 10; page++) {
    if (elapsed() > 150000) incomplete();
    const data = await request(refundList, {}, {biz_scenario:2, statuses:[0], pagination:{page, size:20}});
    count = total(data.total ?? data.count) ?? count;
    const {list,fallback} = refundRows(data,count);
    append(rows, list, raw=>depositRefund(raw,fallback), 'refund_id');
    // The seller total counts returned rows. A repeated ID may make the
    // snapshot incomplete, but it must not cause extra POSTs past that total.
    read += list.length;
    if (list.length < 20 || (count !== null && read >= count)) {
      if (rows.size !== read || (count !== null && read !== count)) incomplete();
      return {deposit_refunds:[...rows.values()]};
    }
  }
  if (rows.size !== read) incomplete();
  return {deposit_refunds:[...rows.values()], refunds_capped:true};
}

export async function readDeposit({request, passport, saleType, region, elapsed, parts}) {
  if (saleType === 2) return null;
  if (saleType !== 1) throw Object.assign(new Error('保证金账户类型未确认。'), {depositIssue:'seller_type'});
  const id = await passport();
  if (typeof id !== 'string' || !/^\d+$/.test(id)) throw new Error('保证金账户主体未确认。');
  const data = await request(margin + 'account/get', {shop_id:id, sale_type:saleType});
  const result = depositAccount(data, saleType);
  if (!data.opened) return {...result, deposit_flows:[], deposit_refunds:[]};
  const account = result.deposit_account;
  const refunds = !parts || parts.includes('deposit_refunds');
  if (!parts || parts.includes('deposit_flows')) {
    try {
      Object.assign(result, await readFlows(request, saleType, region, account.currency, elapsed));
    } catch (error) {
      account.flows_error = failureCode(error);
      if (parts && stopped(error)) {
        if (refunds) account.refunds_error = 'skipped';
        throw Object.assign(error, {partialValue:result});
      }
      if (interrupted(error)) throw error;
      if (error.rateLimited) { account.refunds_error = 'skipped'; return result; }
    }
  }
  if (!refunds) return result;
  try {
    Object.assign(result, await readRefunds(request, elapsed));
  } catch (error) {
    account.refunds_error = failureCode(error);
    if (parts && stopped(error)) throw Object.assign(error, {partialValue:result});
    if (interrupted(error)) throw error;
  }
  return result;
}

// The first adjustment page can omit its sum when there are no records.
// Missing money, an empty object or a last-page flag alone cannot establish that.
function emptyAdjustments(data) {
  if (Object.hasOwn(data,'sum_settlement_amount')) return false;
  if (Object.hasOwn(data,'search_next_has_more') && data.search_next_has_more !== false) return false;
  const empty = Array.isArray(data.order_records) && !data.order_records.length;
  if (Object.hasOwn(data,'order_records') && !empty) return false;
  if (Object.hasOwn(data,'total_record')) return [0,'0'].includes(data.total_record);
  return empty && data.search_next_has_more === false;
}

async function readStatement(request, sellerId) {
  const base = {seller_id:sellerId, statement_version:'0'};
  const list = {...base, pagination_type:'1', need_total_amount:'true', from:'0', size:'1'};
  async function read(part, path, params) {
    try {
      return await request(pay + 'statement/' + path, params);
    } catch (error) {
      if (interrupted(error)) throw error;
      const reason = denied(error) ? 'denied' : error.rateLimited ? 'limited' : error.incomplete ? 'missing' : 'request';
      throw Object.assign(error, {statementIssue:part+'_'+reason});
    }
  }
  const order = (part, tradeType) => read(part, 'order/list', {
    ...list, tradeType, terminal_type:'1', page_type:'6', settlement_status:'2', no_need_sku_record:'false'
  });
  const settled = await order('settled','1');
  const adjustment = await order('adjustment','2');
  const paid = await read('paid','list/detail', {...list, payment_status:'20', page_type:'5'});
  const stat = await read('unsettled','stat/info', {...base, amount_stat_type:'1'});
  const values = {settled:settled.sum_settlement_amount, adjustment:adjustment.sum_settlement_amount,
    paid:paid.sum_payable_amount, unsettled:stat.to_settle_amount_stat};
  const statement = statementAmounts(values);
  if (emptyAdjustments(adjustment)) statement.adjustment_amount = '0.0000';
  // Version 1 stores a statement as a single dated value. A partial set
  // must not refresh the clock or mix old and new amounts in one estimate.
  const missing = Object.keys(values).find(part => statement[part+'_amount'] === null);
  if (missing) throw Object.assign(new Error('资金金额未返回。'), {incomplete:true, statementIssue:missing+'_missing'});
  return statement;
}

export function payoutCutoff(now) {
  const local = new Date(now + 8 * 3600000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1) - 8 * 3600000 - 7 * day;
}

async function readPayouts(request, now, elapsed, payoutRateChars) {
  const cutoff = payoutCutoff(now());
  const rows = new Map();
  let oldest;
  for (let from = 0; from < 500; from += 50) {
    if (elapsed() > 140000) incomplete();
    const data = await request(pay + 'payout/seller/payment/list', {
      pagination_type:'1', from:String(from), size:'50', need_total_amount:'true', page_type:'2'
    });
    const {payment_records:list, search_next_has_more:more} = data;
    // The verified reader advances by 50. A short page that promises
    // another page gives no safe offset, so keep the previous snapshot.
    if ((more !== undefined && typeof more !== 'boolean') || (more && list?.length < 50)) incomplete();
    append(rows, list, raw=>payoutRecord(raw,payoutRateChars), 'payment_id');
    if (list.length > 50 || rows.size !== from + list.length) incomplete();
    // At the page cap the original reader keeps the last dated page end.
    // An undated page cannot move that boundary or end the search by date.
    const boundary = millisecond(list.at(-1)?.payment_start_time);
    if (boundary) oldest = boundary;
    if (list.length < 50 || more === false || (boundary && boundary < cutoff)) {
      return {payouts:[...rows.values()], payouts_since:cutoff};
    }
  }
  if (!oldest) incomplete();
  return {payouts:[...rows.values()], payouts_since:oldest, payouts_capped:true};
}

export async function readFunds({request, sellerId, now = Date.now, elapsed, payoutRateChars, parts}) {
  const funds = {};
  let problem;
  const payouts = !parts || parts.includes('payouts');
  if (!parts || parts.includes('statement')) {
    try {
      funds.statement = await readStatement(request, sellerId);
    } catch (error) {
      if (interrupted(error)) throw error;
      problem = error;
      funds.statement_error = failureCode(error);
      funds.statement_issue = error.statementIssue;
      if (error.rateLimited) {
        if (!parts) throw error;
        if (payouts) funds.payouts_error = 'skipped';
        throw Object.assign(error, {partialValue:{funds}});
      }
    }
  }
  if (!payouts) return {funds};
  try {
    Object.assign(funds, await readPayouts(request, now, elapsed,payoutRateChars));
  } catch (error) {
    // Independent reads can retain both errors even without a successful part.
    // The legacy paired route still needs one confirmed value.
    const retain = funds.statement || (parts && funds.statement_error);
    if (parts && retain && stopped(error)) {
      funds.payouts_error = failureCode(error);
      throw Object.assign(error, {partialValue:{funds}});
    }
    if (interrupted(error) || error.rateLimited) throw error;
    if (!retain && !denied(error)) throw problem || error;
    funds.payouts_error = failureCode(error);
  }
  return {funds};
}
