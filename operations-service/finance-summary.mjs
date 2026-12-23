import {hasPaymentTime, sameFinanceRead, statementIssue, withdrawalType} from './web-finance-status.js';
import {depositRow, units} from './web-money.js';
import {sharedShopMetrics} from '../src/operations-model.js';

// Trust only normalized financial values, even for an authenticated device.
// Reject conflicting records before replacing any part of a retained snapshot.
const record = raw => raw && typeof raw === 'object' && !Array.isArray(raw);
const code = raw => typeof raw === 'string' && /^[A-Z]{3}$/.test(raw);
const amount = raw => typeof raw === 'string' && /^-?\d{1,16}\.\d{4}$/.test(raw);
const stamp = raw => Number.isSafeInteger(raw) && raw > 0 && Number.isFinite(new Date(raw).getTime());
const revisionNumber = raw => Number.isSafeInteger(raw) && raw>0;
const rate = raw => typeof raw === 'string' && /^\d{1,16}(?:\.\d{1,15})?$/.test(raw);
const payoutRate = raw => typeof raw === 'string' && raw.length <= 32 &&
  /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw) && Number.isFinite(Number(raw));
const identifier = raw => typeof raw === 'string' && raw.length <= 96 && !!raw.trim() && !/[\x00-\x1f]/.test(raw);
const attribute = raw => identifier(raw) || Number.isSafeInteger(raw);
const problems = ['limited', 'failed', 'incomplete', 'skipped', 'denied'];
const flag=n=>typeof n==='boolean';
const problem=s=>problems.includes(s);
const accountFields={
  currency:code, sale_type:n=>n===1||n===2, enough:flag, margin_amount:amount, available_balance:amount,
  margin_payable_amount:amount, margin_freeze_amount:amount, margin_normal_amount:amount,
  margin_withdrawable_amount:amount, margin_debt_freeze_amount:amount, margin_withdraw_freeze_amount:amount
};
const flowFields={
  currency:code, statement_id:identifier, flow_type:attribute, flow_sub_type:attribute, status:attribute,
  payment_method_code:attribute, region:attribute, create_time:stamp, update_time:stamp, quote_amount:amount,
  payment_amount:amount, fee:amount, payment_fee:amount, exchange_rate:rate
};
const refundFields={currency:code, amount, create_time:stamp, update_time:stamp};
const payoutFields={
  currency:code, amount, settle_currency:code, settle_amount:amount, exchange_rate:payoutRate,
  payment_status:Number.isSafeInteger, started_at:stamp, paid_at:stamp
};
const statementFields={currency:code,settled_amount:amount,adjustment_amount:amount,paid_amount:amount,unsettled_amount:amount};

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
  check(!account.opened || account.available_balance == null || account.available_balance === balance);
  const clean = {opened:account.opened, ...fields(account,accountFields)};
  const result = {deposit_balance:balance, ...(currency ? {deposit_currency:currency} : {}), deposit_account:clean};
  failure(account,clean,'flows_error',flows !== undefined);
  failure(account,clean,'refunds_error',refunds !== undefined);
  if (flows !== undefined) {
    result.deposit_flows = details(flows,'flow_id',1000,flowFields);
    check(result.deposit_flows.every(row => account.opened && row.currency === currency));
    if (value.flows_capped === true) result.flows_capped = true;
  }
  if (refunds !== undefined) {
    result.deposit_refunds = details(refunds,'refund_id',200,refundFields);
    check(account.opened || !refunds.length);
    if (value.refunds_capped === true) result.refunds_capped = true;
  }
  return result;
}

function funds(raw, independent) {
  check(record(raw));
  const {statement, payouts, payouts_since:since} = raw;
  const result = {};
  if (statement !== undefined) {
    check(record(statement) && code(statement.currency));
    result.statement = {currency:statement.currency};
    for (const field of ['settled_amount','adjustment_amount','paid_amount','unsettled_amount']) {
      check(amount(statement[field]));
      result.statement[field] = statement[field];
    }
  }
  if (raw.payouts_capped !== undefined) check(flag(raw.payouts_capped) && payouts !== undefined);
  if (payouts !== undefined || since !== undefined) {
    check(stamp(since));
    result.payouts = details(payouts,'payment_id',500,payoutFields);
    check(result.payouts.every(row => /^[\w-]{1,64}$/.test(row.payment_id)));
    result.payouts_since = since;
    if (raw.payouts_capped === true) result.payouts_capped = true;
  }
  failure(raw,result,'statement_error',statement !== undefined);
  if (raw.statement_issue !== undefined) {
    check(statementIssue(raw.statement_issue,result.statement_error));
    result.statement_issue=raw.statement_issue;
  }
  failure(raw,result,'payouts_error',payouts !== undefined);
  check(result.statement || result.payouts || (independent && (result.statement_error || result.payouts_error)));
  return {funds:result};
}

export function cleanFinance(group, value, independent=false) {
  return group === 'deposit' ? deposit(value) : funds(value.funds,independent);
}

export function mergeFinance(previous, group, observedAt, value) {
  // A capped empty page never establishes a zero-payment window, even
  // when sent by an older device. Preserve the previous rows and clock.
  if (group === 'funds' && value.funds.payouts_capped && !value.funds.payouts?.length) {
    const {payouts,payouts_capped,payouts_since,...rest} = value.funds;
    value = {funds:{...rest,payouts_error:'incomplete'}};
  }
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
    for(const part of ['statement','payouts']){
      const error=part+'_error';
      if(next[part]!==undefined || next[error] || !old.funds?.[error])continue;
      next[error]=old.funds[error];
      if(part==='statement' && statementIssue(old.funds.statement_issue,next[error]))next.statement_issue=old.funds.statement_issue;
    }
    keep(old.funds,next,'statement');
    keep(old.funds,next,'payouts',['payouts_since','payouts_capped']);
    result.value = {funds:next};
  } else if (value.deposit_account.opened && old.deposit_account?.opened &&
             old.deposit_currency === value.deposit_currency &&
             old.deposit_account.sale_type === value.deposit_account.sale_type) {
    const next = {...value,deposit_account:{...value.deposit_account}};
    for(const part of ['flows','refunds']){
      const error=part+'_error';
      if(next['deposit_'+part]===undefined && !next.deposit_account[error] && old.deposit_account[error])
        next.deposit_account[error]=old.deposit_account[error];
    }
    keep(old,next,'deposit_flows',['flows_capped']);
    keep(old,next,'deposit_refunds',['refunds_capped']);
    result.value = next;
  }
  return result;
}

// Reading an older database is not the same as accepting a new submission.
// Preserve the original field clocks and explicit nulls on partial reads.
// In particular, an invalid payment status must not become a missing status
// (the historical paid-only projection legitimately omits this property).
function snapshot(raw,schema) {
  if(!record(raw))return {};
  const result={};
  for(const [key,validate] of Object.entries(schema)){
    if(!Object.hasOwn(raw,key))continue;
    const value=raw[key];
    const valid=validate===amount?typeof value==='string'&&/^-?\d{1,16}(?:\.\d{1,4})?$/.test(value):validate(value);
    result[key]=valid?value:null;
  }
  return result;
}
const oldAccount={...accountFields,opened:flag,flows_error:problem,refunds_error:problem,frozen_at:stamp};
const oldFlow={flow_id:identifier,...flowFields};
const oldRefund={refund_id:identifier,...refundFields};
const oldPayout={payment_id:identifier,...payoutFields};
const summaryPayout={paid_at:stamp,amount,currency:code};
const summaryWithdrawal={status:attribute,create_time:stamp,quote_amount:amount};
function projectedDeposit(source,detail){
  const data=snapshot(source,{deposit_balance:amount,deposit_currency:code,flows_capped:flag,refunds_capped:flag});
  if(record(source.deposit_account))data.deposit_account=snapshot(source.deposit_account,oldAccount);
  // Older devices parsed the same seller balance twice with different
  // separators. The original text was not stored, so neither scale is safe.
  const account=data.deposit_account;
  if (account?.currency && data.deposit_currency && account.currency!==data.deposit_currency) {
    data.deposit_currency=null;
    data.deposit_balance=null;
    account.currency=null;
    for (const [field,validate] of Object.entries(accountFields)) {
      if (validate===amount && Object.hasOwn(account,field)) account[field]=null;
    }
  } else if (account?.opened && data.deposit_balance!=null && account.available_balance!=null &&
      units(data.deposit_balance)!==units(account.available_balance)) {
    data.deposit_balance=null;
    account.available_balance=null;
  }
  // Old flat snapshots exposed only these two fields to the detail view.
  // Never merge them into a newer account or promote them to list balances.
  if(detail&&!['deposit_account','deposit_balance','deposit_currency'].some(key=>Object.hasOwn(source,key))){
    Object.assign(data,snapshot(source,{currency:code,available_balance:amount}));
  }
  const flows=source.deposit_flows;
  if(Array.isArray(flows)){
    if(detail)data.deposit_flows=flows.map(row=>snapshot(row,oldFlow));
    else data.withdrawals=flows.filter(row=>record(row)&&withdrawalType(row)).map(row=>snapshot(row,summaryWithdrawal));
  }
  if(detail&&Array.isArray(source.deposit_refunds))data.deposit_refunds=source.deposit_refunds.map(row=>snapshot(row,oldRefund));
  return data;
}
function projectedFunds(source,detail,now){
  const funds=snapshot(source,{payouts_since:stamp,payouts_capped:flag,statement_error:problem,payouts_error:problem});
  if(statementIssue(source?.statement_issue,funds.statement_error))funds.statement_issue=source.statement_issue;
  if(record(source?.statement))funds.statement=snapshot(source.statement,statementFields);
  if(Array.isArray(source?.payouts)){
    // Omitted status is valid on a legacy paid-only projection. A missing
    // success date or an unknown status cannot establish an empty month.
    if (source.payouts.some(row=>!record(row) || (!Number.isSafeInteger(row.payment_status) || row.payment_status===20) &&
        !(hasPaymentTime(row) && stamp(row.paid_at)))) funds.payout_dates_incomplete=true;
    funds.payouts=detail ? source.payouts.map(row=>snapshot(row,oldPayout)) :
      source.payouts.filter(row=>record(row)&&hasPaymentTime(row)&&row.paid_at<=now).map(row=>snapshot(row,summaryPayout));
  }
  return {funds};
}
function projectedEntry(group,entry,detail,now) {
  const deposit=group==='deposit';
  const result=snapshot(entry,deposit?{observedAt:stamp,failedAt:stamp,first_frozen_at:stamp}:{observedAt:stamp,failedAt:stamp});
  if(revisionNumber(entry.readRevision))result.readRevision=entry.readRevision;
  const clocks=snapshot(entry.fieldObservedAt,deposit?{deposit_flows:stamp,deposit_refunds:stamp}:{statement:stamp,payouts:stamp});
  if(Object.keys(clocks).length)result.fieldObservedAt=clocks;
  if(record(entry.value))result.value=deposit?projectedDeposit(entry.value,detail):projectedFunds(entry.value.funds,detail,now);
  return result;
}

// Web lists only require withdrawal indicators and the amounts/dates of paid
// records. Identifiers, statement references and other rows are loaded on demand.
export function publicShopSummary(summary, web, now=Date.now(), fixtureMode=false) {
  if (!summary) return;
  const {deposit, funds} = summary;
  const result=sharedShopMetrics(summary,fixtureMode);
  if (!web) return result;
  if(record(deposit))result.deposit=projectedEntry('deposit',deposit,false,now);
  if(record(funds))result.funds=projectedEntry('funds',funds,false,now);
  return result;
}

export async function financeDetails(db, input) {
  const {key,group,observedAt} = input || {};
  check(typeof key === 'string' && ['deposit','funds'].includes(group) && stamp(observedAt));
  check(input.readRevision===undefined||revisionNumber(input.readRevision));
  const {rows:[row]} = await db.query(
    "SELECT summary -> ($2::text) AS entry FROM operations_shops AS s WHERE shop_key=$1 " +
    "AND ($2::text <> 'deposit' OR (metric_sync->>'sellerType' IS DISTINCT FROM '2' " +
    "AND metric_sync->>'depositIssue' IS DISTINCT FROM 'seller_type')) AND EXISTS (" +
    "SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key) " +
    "WHERE l.shop_key=s.shop_key AND NOT b.revoked)", [key,group]);
  if (!row?.entry?.value || !sameFinanceRead(row.entry,input)) {
    throw Object.assign(new Error('店铺授权或资金记录已更新，请刷新列表。'), {status:409});
  }
  return {key,group,entry:projectedEntry(group,row.entry,true)};
}

// Owner annotations belong to the website. Never include them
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
  if(!record(input)||Object.keys(input).length!==(input.readRevision===undefined?6:7)||
      (input.readRevision!==undefined&&!revisionNumber(input.readRevision))||!identifier(bindingKey)||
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
    FROM operations_shops WHERE shop_key=$1 AND metric_sync->>'sellerType' IS DISTINCT FROM '2'
      AND metric_sync->>'depositIssue' IS DISTINCT FROM 'seller_type'`,[key]);
  if(!shop?.entry?.value||!sameFinanceRead(shop.entry,input)||shop.deposit_mark_revision!==revision||
      marked===(shop.deposit_mark_at!=null))throw conflict();
  if(marked&&!['none','part'].includes(depositRow({summary:{deposit:shop.entry}}).state))throw conflict();
  const markedAt=marked?at:null;
  if(marked&&!stamp(markedAt))throw conflict();
  await tx.query(`UPDATE operations_shops SET deposit_mark_at=$2,deposit_mark_revision=deposit_mark_revision+1
    WHERE shop_key=$1`,[key,markedAt]);
  return {key,revision:revision+1,markedAt};
}
