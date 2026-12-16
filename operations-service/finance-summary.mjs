import {hasPaymentTime, withdrawalType} from './web-finance-status.js';
import {depositRow} from './web-money.js';

// Trust only normalized financial values, even for an authenticated device.
// Reject conflicting records before replacing any part of a retained snapshot.
const record = raw => raw && typeof raw === 'object' && !Array.isArray(raw);
const code = raw => typeof raw === 'string' && /^[A-Z]{3}$/.test(raw);
const amount = raw => typeof raw === 'string' && /^-?\d{1,16}\.\d{4}$/.test(raw);
const stamp = raw => Number.isSafeInteger(raw) && raw > 0 && Number.isFinite(new Date(raw).getTime());
const rate = raw => typeof raw === 'string' && /^\d{1,16}(?:\.\d{1,15})?$/.test(raw);
const identifier = raw => typeof raw === 'string' && raw.length <= 96 && !!raw.trim() && !/[\x00-\x1f]/.test(raw);
const attribute = raw => identifier(raw) || Number.isSafeInteger(raw);
const problems = ['limited', 'failed', 'incomplete', 'skipped'];

function check(valid) {
  if (!valid) throw Object.assign(new Error('资金指标字段无效，本次未保存。'), {status:400});
}

function fields(raw, schema) {
  const result = {};
  for (const [key, validate] of Object.entries(schema)) {
    if (!Object.hasOwn(raw, key)) continue;
    check(raw[key] === null || validate(raw[key]));
    result[key] = raw[key];
  }
  return result;
}

function details(rows, key, max, schema) {
  check(Array.isArray(rows) && rows.length <= max);
  const ids = new Set();
  return rows.map(row => {
    check(record(row) && identifier(row[key]) && !ids.has(row[key]));
    ids.add(row[key]);
    return {[key]:row[key], ...fields(row,schema)};
  });
}

function failure(raw, target, name, hasData) {
  if (raw[name] === undefined) return;
  check(!hasData && problems.includes(raw[name]));
  target[name] = raw[name];
}

function deposit(value) {
  const {deposit_balance:balance, deposit_currency:currency, deposit_account:account,
    deposit_flows:flows, deposit_refunds:refunds} = value;
  check(record(account) && typeof account.opened === 'boolean');
  check(account.opened ? amount(balance) && code(currency) : balance === '0' && (currency === undefined || code(currency)));
  check(account.currency === undefined || (account.currency === currency && code(account.currency)));
  const clean = {opened:account.opened, ...fields(account,{
    currency:code, sale_type:n => n === 1 || n === 2, enough:n => typeof n === 'boolean',
    margin_amount:amount, available_balance:amount, margin_payable_amount:amount, margin_freeze_amount:amount,
    margin_normal_amount:amount, margin_withdrawable_amount:amount, margin_debt_freeze_amount:amount,
    margin_withdraw_freeze_amount:amount
  })};
  const result = {deposit_balance:balance, ...(currency ? {deposit_currency:currency} : {}), deposit_account:clean};
  failure(account,clean,'flows_error',flows !== undefined);
  failure(account,clean,'refunds_error',refunds !== undefined);
  if (flows !== undefined) {
    result.deposit_flows = details(flows,'flow_id',1000,{
      currency:code, statement_id:identifier, flow_type:attribute, flow_sub_type:attribute, status:attribute,
      payment_method_code:attribute, region:attribute, create_time:stamp, update_time:stamp, quote_amount:amount,
      payment_amount:amount, fee:amount, payment_fee:amount, exchange_rate:rate
    });
    check(result.deposit_flows.every(row => account.opened && row.currency === currency));
    if (value.flows_capped === true) result.flows_capped = true;
  }
  if (refunds !== undefined) {
    result.deposit_refunds = details(refunds,'refund_id',200,{currency:code, amount, create_time:stamp, update_time:stamp});
    check(account.opened || !refunds.length);
    if (value.refunds_capped === true) result.refunds_capped = true;
  }
  return result;
}

function funds(raw) {
  check(record(raw));
  const {statement, payouts, payouts_since:since} = raw;
  const result = {};
  if (statement !== undefined) {
    check(record(statement) && (statement.currency === null || code(statement.currency)));
    result.statement = {currency:statement.currency};
    for (const field of ['settled_amount','adjustment_amount','paid_amount','unsettled_amount']) {
      check(amount(statement[field]) && (statement.currency || !/[1-9]/.test(statement[field])));
      result.statement[field] = statement[field];
    }
  }
  if (payouts !== undefined || since !== undefined) {
    check(stamp(since));
    result.payouts = details(payouts,'payment_id',500,{
      currency:code, amount, settle_currency:code, settle_amount:amount, exchange_rate:rate,
      payment_status:Number.isSafeInteger, started_at:stamp, paid_at:stamp
    });
    check(result.payouts.every(row => /^[\w-]{1,64}$/.test(row.payment_id)));
    result.payouts_since = since;
    if (raw.payouts_capped === true) result.payouts_capped = true;
  }
  failure(raw,result,'statement_error',statement !== undefined);
  failure(raw,result,'payouts_error',payouts !== undefined);
  check(result.statement || result.payouts);
  return {funds:result};
}

export function cleanFinance(group, value) {
  return group === 'deposit' ? deposit(value) : funds(value.funds);
}

export function mergeFinance(previous, group, observedAt, value) {
  const result = {value, observedAt};
  const old = previous?.value;
  if (!old) return result;
  const keep = (source, target, field, related = []) => {
    if (target[field] !== undefined || source?.[field] === undefined) return;
    result.fieldObservedAt ??= {};
    result.fieldObservedAt[field] = previous.fieldObservedAt?.[field] ?? previous.observedAt;
    target[field] = source[field];
    for (const extra of related) if (source[extra] !== undefined) target[extra] = source[extra];
  };
  if (group === 'funds') {
    const next = {...value.funds};
    keep(old.funds,next,'statement');
    keep(old.funds,next,'payouts',['payouts_since','payouts_capped']);
    result.value = {funds:next};
  } else if (value.deposit_account.opened && old.deposit_account?.opened &&
             old.deposit_currency === value.deposit_currency &&
             old.deposit_account.sale_type === value.deposit_account.sale_type) {
    const next = {...value};
    keep(old,next,'deposit_flows',['flows_capped']);
    keep(old,next,'deposit_refunds',['refunds_capped']);
    result.value = next;
  }
  return result;
}

// Web lists only require withdrawal indicators and the amounts/dates of paid
// records. Identifiers, statement references and other rows are loaded on demand.
export function publicShopSummary(summary, web, now=Date.now()) {
  if (!summary) return;
  const {deposit, funds, ...result} = summary;
  if (!web) return result;
  if (deposit?.value) {
    const {deposit_flows, deposit_refunds, ...value} = deposit.value;
    if (deposit_flows) value.withdrawals = deposit_flows.filter(withdrawalType)
      .map(({status,create_time,quote_amount}) => ({status,create_time,quote_amount}));
    result.deposit = {...deposit, value};
  } else if (deposit) result.deposit = deposit;
  if (funds?.value) {
    const value = {...funds.value.funds};
    if (value.payouts) value.payouts = value.payouts.filter(row=>hasPaymentTime(row) && row.paid_at<=now)
      .map(({paid_at, amount, currency}) => ({paid_at, amount, currency}));
    result.funds = {...funds, value:{funds:value}};
  } else if (funds) result.funds = funds;
  return result;
}

export async function financeDetails(db, input) {
  const {key,group,observedAt} = input || {};
  check(typeof key === 'string' && ['deposit','funds'].includes(group) && stamp(observedAt));
  const {rows:[row]} = await db.query(
    "SELECT summary -> ($2::text) AS entry FROM operations_shops AS s WHERE shop_key=$1 AND EXISTS (" +
    "SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key) " +
    "WHERE l.shop_key=s.shop_key AND NOT b.revoked)", [key,group]);
  if (!row?.entry?.value || row.entry.observedAt !== observedAt) {
    throw Object.assign(new Error('店铺授权或资金记录已更新，请刷新列表。'), {status:409});
  }
  return {key,group,entry:row.entry};
}

// Owner annotations belong to the isolated local fixture. Never include them
// in seller snapshots, device responses or financial ledger records.
export const markerSchema=`
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS deposit_mark_at bigint;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS deposit_mark_revision integer NOT NULL DEFAULT 0;
`;

export function depositMarker(shop,binding) {
  if(!binding?.manageable || !stamp(shop.summary?.deposit?.observedAt) || !shop.summary.deposit.value ||
      !Number.isSafeInteger(shop.deposit_mark_revision))return;
  return {bindingKey:binding.bindingKey,bindingRevision:binding.revision,
    revision:shop.deposit_mark_revision,markedAt:shop.deposit_mark_at??null};
}

export async function changeDepositMarker(tx,input,lockSites) {
  const {key,bindingKey,bindingRevision,revision,observedAt,marked}=input||{};
  const version=n=>Number.isSafeInteger(n)&&n>=0;
  if(!record(input)||Object.keys(input).length!==6||!identifier(bindingKey)||
      typeof key!=='string'||!key||key.length>512||!version(bindingRevision)||!version(revision)||
      !stamp(observedAt)||typeof marked!=='boolean') {
    throw Object.assign(new Error('请核对店铺和提取标记。'),{status:400});
  }
  const conflict=()=>Object.assign(new Error('店铺授权、保证金或提取标记已变化，请刷新列表核对。'),{status:409});
  // The same authorization as the binding controls locks all linked sites.
  // A second grant on another site of this binding also makes it read-only.
  const {keys,at}=await lockSites(bindingKey,bindingRevision);
  if(!keys.includes(key))throw conflict();
  const {rows:[shop]}=await tx.query(`SELECT summary->'deposit' AS entry, deposit_mark_at,deposit_mark_revision
    FROM operations_shops WHERE shop_key=$1`,[key]);
  if(!shop?.entry?.value||shop.entry.observedAt!==observedAt||shop.deposit_mark_revision!==revision||
      marked===(shop.deposit_mark_at!=null))throw conflict();
  if(marked&&!['none','part'].includes(depositRow({summary:{deposit:shop.entry}}).state))throw conflict();
  const markedAt=marked?at:null;
  if(marked&&!stamp(markedAt))throw conflict();
  await tx.query(`UPDATE operations_shops SET deposit_mark_at=$2,deposit_mark_revision=deposit_mark_revision+1
    WHERE shop_key=$1`,[key,markedAt]);
  return {key,revision:revision+1,markedAt};
}
