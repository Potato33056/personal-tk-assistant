import {operatingStatus} from './web-metrics.js';
import {currentReading,isLocalShop,localDepositNote} from '../src/operations-model.js';
export {isLocalShop,localDepositNote};
import {financeReadRef, flowStatus, hasPaymentTime, sameFinanceRead, statementNotice, withdrawalType} from './web-finance-status.js';

// Money is a signed integer in 1/10000 of the original currency. Conversion is
// optional. A payment's historical exchange rate never prices today's balance.
const labels = {USD:'美金', CNY:'人民币', SGD:'新加坡元', THB:'泰铢', GBP:'英镑', IDR:'印尼盾',
  MYR:'马来西亚林吉特', PHP:'菲律宾比索', VND:'越南盾', EUR:'欧元', JPY:'日元', MXN:'墨西哥比索', BRL:'巴西雷亚尔'};
export const currencyName = code => Object.hasOwn(labels,code) ? labels[code] : /^[A-Z]{3}$/.test(code) ? code : '—';
export const stateLabel = {unknown:'待核对',none:'未提取',part:'部分提取',full:'已提取',manual:'人工标记已提取'};
export function units(value) {
  if (typeof value !== 'string' || !/^-?\d{1,16}(?:\.\d{1,4})?$/.test(value)) return null;
  const [whole, fraction=''] = value.split('.');
  return BigInt(whole + fraction.padEnd(4,'0'));
}
function round(value, divisor) {
  return (value + (value < 0n ? -divisor : divisor)/2n) / divisor;
}
export function money(value, digits = 2) {
  if (value == null) return '—';
  const base = 10n ** BigInt(digits);
  const scaled = round(value,10000n/base);
  if (!scaled && value && digits < 4) return money(value,4);
  const abs = scaled < 0n ? -scaled : scaled;
  return (scaled < 0n ? '−' : '') + (abs/base).toLocaleString('en-US') +
    (digits ? '.' + String(abs%base).padStart(digits,'0') : '');
}
export const denomination = code => ['VND','IDR','JPY'].includes(code) ? 0 : 2;
function quote(currency,rates) {
  if (currency==='CNY') return {numerator:1n,divisor:1n};
  if (!/^[A-Z]{3}$/.test(currency) || !rates || !Object.hasOwn(rates,currency)) return null;
  const rate = rates[currency];
  if (!['string','number'].includes(typeof rate) || !/^\d{1,8}(?:\.\d{1,12})?$/.test(rate)) return null;
  const [whole, part=''] = String(rate).split('.');
  const numerator = BigInt(whole+part);
  return numerator > 0n ? {numerator,divisor:10n ** BigInt(part.length)} : null;
}
export function toCny(value, currency, rates) {
  if (value == null || value === 0n) return value ?? null;
  const q=quote(currency,rates);
  return q ? round(value*q.numerator,q.divisor) : null;
}

// Convert one original-currency subtotal directly to cents. The public
// example rounds a halfway amount towards positive infinity. Avoid both
// binary floating point and rounding an intermediate four-place value.
function priced(value,currency,rates) {
  if (value==null) return null;
  const q=quote(currency,rates);
  if (!q) return null;
  const scaled=value*q.numerator, unit=q.divisor*100n;
  return ((scaled+unit/2n-(scaled<0n?unit-1n:0n))/unit)*100n;
}
// Match the currency subtotal even just below a half-cent. Preserve the
// known zero used by the fallback sort when a quote is unavailable.
export function transitEstimate(value,currency,rates) {
  return value===0n ? 0n : priced(value,currency,rates);
}
function valuation(items,rates) {
  const missing=new Set(), used=new Set();
  let sum=null;
  for(const [currency,amount] of items) {
    if (amount==null || !currency) continue;
    const value=priced(amount,currency,rates);
    if(value==null) {
      if(amount!==0n) missing.add(currency);
      continue;
    }
    if(currency!=='CNY') used.add(currency);
    sum=(sum??0n)+value;
  }
  return {sum,missing:[...missing].sort(),used:[...used].sort()};
}
function paymentValuation(rows,key,rates) {
  const values=rows.map(row=>row[key]).filter(month=>month.count!=null);
  // Quote each currency subtotal once, independent of the number of shops or payments.
  const totals=new Map();
  for(const {currencies} of values)for(const [currency,amount] of currencies) {
    totals.set(currency,(totals.get(currency)??0n)+amount);
  }
  const result=valuation(totals,rates);
  // An empty, covered month is genuine zero. An unpriced payment or
  // unavailable window must never turn into an apparent zero payment.
  if (values.some(month=>month.incomplete)) result.sum=null;
  else if(values.length && values.every(month=>!month.count) && values.length===rows.length) result.sum=0n;
  return result;
}
export function months(now) {
  const offset = 8 * 3600000;
  const local = new Date(now + offset);
  const month = local.getUTCMonth(), year = local.getUTCFullYear();
  return {now, thisMonth:Date.UTC(year,month,1)-offset, lastMonth:Date.UTC(year,month-1,1)-offset,
    current:(month+1)+' 月回款', previous:(month || 12)+' 月回款'};
}

function withdrawals(value,balance,retained) {
  if (!value) return {state:'unknown'};
  const account = value.deposit_account;
  const group = value.withdrawals ?? value.deposit_flows?.filter(withdrawalType);
  if (!account?.opened) return {state:account?.opened === false ? 'none' : 'unknown'};
  if (!group) return {state:'unknown'};
  // The list projection contains type 4 only. A refund or a negative amount
  // alone is never evidence of a withdrawal.
  const last = group.filter(r=>flowStatus(r)==='成功').sort((a,b)=>(b.create_time||0)-(a.create_time||0))[0];
  const amount = units(last?.quote_amount);
  const margin = units(account.margin_amount);
  // A retained flow can be displayed with its original date, but it cannot
  // establish the withdrawal state of a newer account balance.
  const state = retained || account.flows_error || group.some(r=>!['成功','失败'].includes(flowStatus(r))) || value.flows_capped ? 'unknown' :
    !last ? 'none' : balance === 0n && margin === 0n ? 'full' :
    balance > 0n || (balance === 0n && margin > 0n) ? 'part' : 'unknown';
  return {state, last, recent:amount == null ? null : amount < 0n ? -amount : amount};
}

export const depositNote=shop=>isLocalShop(shop)?localDepositNote:
  shop.depositIssue==='seller_type'?'店铺类型待确认':'';
export const depositFailure=shop=>shop.depositIssue==='denied'?'保证金权限不足':
  shop.depositIssue==='subject'?'保证金账户主体未确认':
  shop.depositIssue==='request'?'保证金请求失败':'';

function markerFor(shop) {
  if(depositNote(shop))return;
  const mark=shop.depositMark;
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const timestamp=n=>valid(n)&&n>0&&Number.isFinite(new Date(n).getTime());
  if(!mark || typeof mark.bindingKey!=='string'||!mark.bindingKey.trim()||
     !valid(mark.bindingRevision)||!valid(mark.revision)||
     !timestamp(shop.summary?.deposit?.observedAt)||!shop.summary.deposit.value||
     !(mark.markedAt===null||timestamp(mark.markedAt)))return;
  return mark;
}

export function markRequest(row) {
  if(!row?.shop?.key||!['none','part','manual'].includes(row.state))return;
  const marker=markerFor(row.shop);
  if(!marker || (row.state==='manual')!==(marker.markedAt!==null))return;
  const {bindingKey,bindingRevision,revision}=marker;
  return {key:row.shop.key,bindingKey,bindingRevision,revision,...financeReadRef(row.entry),marked:row.state!=='manual'};
}

export function markConfirmed(input,receipt,overview) {
  const matches=overview.shops.filter(s=>s.key===input.key);
  const marker=matches.length===1&&markerFor(matches[0]);
  return !!marker&&marker.bindingKey===input.bindingKey&&marker.bindingRevision===input.bindingRevision&&
    marker.revision===input.revision+1&&receipt?.key===input.key&&receipt.revision===marker.revision&&
    sameFinanceRead(matches[0].summary.deposit,input)&&
    (marker.markedAt!==null)===input.marked&&receipt.markedAt===marker.markedAt;
}

const withdrawn=row=>row.state==='full'||row.state==='manual';

// A successful read of one section says nothing about the age of the
// others. Both the money table and the opt-in sample file use these clocks.
export function financeSyncInfo(row) {
  const {entry,account}=row;
  const data=entry?.value;
  const notices=[],earlier=[];
  if(entry?.failedAt)notices.push((row.failure||'读取失败')+(data&&entry.observedAt?'，沿用上次':''));
  if(!data)return {notices,earlier};
  const observed=entry.fieldObservedAt||{};
  const synced=row.synced;
  const payoutAt=Array.isArray(data.funds?.payouts)?observed.payouts??entry.observedAt:null;
  // The website receives only withdrawal rows from the deposit ledger.
  const flowAt=Array.isArray(data.withdrawals??data.deposit_flows)?observed.deposit_flows??entry.observedAt:null;
  if(data.funds?.payout_dates_incomplete)notices.push('回款状态或时间待核对');
  for(const [value,key,field,label] of [[account,'flows_error','deposit_flows','流水'],[account,'refunds_error','deposit_refunds','退款'],
    [data.funds,'statement_error','statement','摘要'],[data.funds,'payouts_error','payouts','回款']]) {
    // A successful retry can leave a different, healthy section on its own clock.
    const retained=observed[field] || (value?.[key] && value[field]!=null);
    const issue=field==='statement' && statementNotice(value);
    if(issue)notices.push(issue+(retained?'，沿用上次摘要':''));
    else if(value?.[key]==='denied')notices.push(label+'无读取权限'+(retained?'，沿用上次':''));
    else if(retained)(value?.[key]?notices:earlier).push(label+'沿用上次');
    else if(value?.[key])notices.push(label+(value[key]==='skipped'?'已跳过':'未读全'));
  }
  return {synced,payoutAt,flowAt,notices,earlier};
}

export function depositRow(shop,rates,now) {
  const status = operatingStatus(shop);
  const note=depositNote(shop);
  if(note)return {shop,status,local:isLocalShop(shop),depositNote:note};
  const entry = shop.summary?.deposit, value = entry?.value;
  const account = value?.deposit_account;
  const balance = units(value?.deposit_balance), currency = value?.deposit_currency;
  const payable = units(account?.margin_payable_amount);
  // Keep old amounts visible but never treat a retained or stale balance as
  // current evidence for a payment request.
  const fresh = !!entry?.observedAt && !entry.failedAt && (now==null || currentReading(entry,now));
  const open = fresh && account?.opened===true;
  const shortage = open && account.enough === false;
  const due = open && currency && payable > 0n ? payable : null;
  const needsTopUp = shortage || due !== null;
  const dueKnown = needsTopUp || fresh && (account?.opened===false ||
    open && account.enough===true && payable!=null && payable<=0n);
  const hold = units(account?.margin_freeze_amount);
  const withdrawalHold = units(account?.margin_withdraw_freeze_amount);
  // A closed shop can still have a balance with no platform freeze.
  const frozen = hold!=null && withdrawalHold!=null ? hold + withdrawalHold : null;
  const automatic=withdrawals(value,balance,entry?.fieldObservedAt?.deposit_flows);
  const markedAt=markerFor(shop)?.markedAt;
  // First freeze is a separate read-only observation. A debit, a sync time
  // and a shop closure alone do not supply it. Keep the old example field.
  const first=entry && Object.hasOwn(entry,'first_frozen_at') ? entry.first_frozen_at : account?.frozen_at;
  const frozenAt=Number.isSafeInteger(first)&&first>0&&Number.isFinite(new Date(first).getTime())?first:null;
  return {shop, entry, failure:entry?.failedAt&&depositFailure(shop), account, balance, currency, payable, due, shortage, needsTopUp, dueKnown,
    hold, withdrawalHold, margin:units(account?.margin_amount),
    available:units(account?.margin_withdrawable_amount), frozen, frozenAt,
    estimate:toCny(balance,currency,rates), status, synced:entry?.observedAt,
    ...automatic,...(markedAt?{state:'manual',markedAt,automaticState:automatic.state}:{})};
}

function sum(list,key) {
  if (!list.length || list.some(row=>row[key] == null)) return null;
  return list.reduce((value,row)=>value+row[key],0n);
}

function paidDuring(list, start, end, rates, coverage) {
  if (!Array.isArray(list)) return {sum:null, count:null};
  const paid = list.filter(row=>hasPaymentTime(row) && row.paid_at >= start && row.paid_at < end);
  // The statement and the retained payouts can come from different months.
  // A positive observation is still useful even if the initiation window is
  // partial. No rows outside that window give no evidence for a zero.
  const {observedAt,since,capped,now,incomplete}=coverage;
  const partial=!!(capped || incomplete || !since || since > start || !observedAt ||
    observedAt < start || (end <= now && observedAt < end-1));
  if (!paid.length && partial) return {sum:null,count:null,partial:true};
  const currencies = new Map();
  let missing = false;
  for (const row of paid) {
    const amount = units(row.amount);
    if (amount==null || !row.currency) missing=true;
    else currencies.set(row.currency,(currencies.get(row.currency) ?? 0n)+amount);
  }
  let estimate = missing ? null : 0n;
  for (const [currency,amount] of currencies) {
    const cny = toCny(amount,currency,rates);
    estimate = estimate == null || cny == null ? null : estimate + cny;
  }
  return {sum:estimate, count:paid.length, currencies, partial, incomplete:missing};
}

export function fundsRow(shop, period, rates) {
  const entry = shop.summary?.funds;
  const {statement, payouts, payouts_since:since, payouts_capped:capped,
    payouts_error,payout_dates_incomplete} = entry?.value?.funds || {};
  const currency = statement?.currency;
  const values = ['settled','adjustment','paid','unsettled'].map(key=>units(statement?.[key+'_amount']));
  const [settled,adjustment,paid,unsettled] = values;
  const transit = !currency || values.includes(null) ? null : settled + adjustment - paid + unsettled;
  const retainedAt=entry?.fieldObservedAt?.payouts;
  const coverage={since,capped,now:period.now,observedAt:retainedAt ?? entry?.observedAt,
    incomplete:payout_dates_incomplete || (payouts_error && !retainedAt)};
  const current = paidDuring(payouts,period.thisMonth,period.now+1,rates,coverage);
  const previous = paidDuring(payouts,period.lastMonth,period.thisMonth,rates,coverage);
  const latest = payouts?.filter(row=>hasPaymentTime(row) && row.paid_at <= period.now).sort((a,b)=>b.paid_at-a.paid_at)[0];
  return {shop,entry,status:operatingStatus(shop),currency,transit,unsettled,estimate:transitEstimate(transit,currency,rates),
    current,previous,latest,since,capped, synced:entry?.fieldObservedAt?.statement ?? (statement ? entry.observedAt : null),
    currentSum:current.sum,previousSum:previous.sum,
    partial:!!(current.partial || previous.partial)};
}

export function compareNumber(key, ascending=false) {
  return (a,b) => {
    const x=a[key], y=b[key];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return x===y ? 0 : (x<y ? -1 : 1)*(ascending ? 1 : -1);
  };
}
export function currencyGroups(rows,rates) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.currency || '';
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups].sort(([a],[b])=>!a?1:!b?-1:a.localeCompare(b)).map(([currency, group])=>{
    const known = group.filter(r=>r.synced);
    const closed = known.filter(r=>r.status===3);
    const full=group.every(r=>r.state==='unknown') ? null : group.filter(withdrawn).length;
    // Never add amounts across shops without a known common currency.
    const amounts=currency ? known : [];
    const balance=sum(amounts,'balance'),transit=sum(amounts,'transit');
    const estimate=priced(balance??transit,currency,rates);
    return {currency,count:group.length,missing:group.length-known.length,full,
      balance,available:sum(amounts,'available'),frozen:sum(amounts,'frozen'),
      locked:!currency || known.some(r=>![2,3].includes(r.status)) ? null : closed.length ? sum(closed,'balance') : known.length ? 0n : null,
      transit,unsettled:sum(amounts,'unsettled'),estimate};
  });
}
// Use the actual payment currency, which can differ from the statement's.
// A mixed or incomplete payout with no valuation has no comparable amount.
function sortValue(row,current) {
  const estimate=current?row.currentSum:row.estimate;
  if (estimate!=null) return {currency:'',amount:estimate};
  if (!current) return row.currency && row.transit!=null ? {currency:row.currency,amount:row.transit} : null;
  const month=row.current;
  if (month.incomplete || month.currencies?.size!==1) return null;
  const [[currency,amount]]=month.currencies;
  return {currency,amount};
}
function sortFunds(rows,sort,rates) {
  const values=new Map(rows.map(row=>[row,sortValue(row,sort==='current')]));
  const amounts=new Map(rows.map(row=>[row,sort==='current' ?
    (row.current.count && row.currentSum!=null ? valuation(row.current.currencies,rates).sum : null) :
    priced(row.transit,row.currency,rates)]));
  const ascending=sort==='asc', order=compareNumber('amount',ascending);
  const sign=n=>n<0n?-1:n>0n?1:0;
  const identity=({shop})=>[shop.sellerId,shop.region].join('::');
  rows.sort((a,b)=>{
    const first=amounts.get(a),second=amounts.get(b);
    if(first!=null||second!=null) {
      if(first==null||second==null)return first==null?1:-1;
      if(first!==second)return (first<second?-1:1)*(ascending?1:-1);
      return identity(a).localeCompare(identity(b));
    }
    const x=values.get(a),y=values.get(b);
    if (!x || !y) return Number(!x)-Number(!y);
    // Zero has a valid estimate even when no rate is available. It must
    // still sit between positive and negative amounts in either direction.
    const side=sign(x.amount)-sign(y.amount);
    return side*(ascending?1:-1) || x.currency.localeCompare(y.currency) || order(x,y);
  });
}
// Sort comparable totals in yuan. Retain the existing face-value ordering
// when no quote is available and keep unpriced values after priced ones.
function moneyOrder(rows,key,ascending,rates) {
  const values=new Map(rows.map(row=>[row,priced(row[key],row.currency,rates)]));
  const raw=compareNumber(key,ascending);
  return (a,b)=>{
    const x=values.get(a),y=values.get(b);
    if(x==null||y==null) {
      if(x!==y)return x==null?1:-1;
      return raw(a,b);
    }
    return x===y?0:(x<y?-1:1)*(ascending?1:-1);
  };
}
const scoped = (shop,shelf) => shelf === 'active' ? !shop.shelved : shelf === 'only' ? !!shop.shelved : true;
export function financeScope(shops,input,now,rates,readFunds=fundsRow) {
  const view = {...input};
  const deposit = view.page==='deposits';
  const due = deposit && ['due','not_enough','payable'].includes(view.issue);
  if(deposit && !due) {
    view.issue='';
    if(view.withdraw==='open')view.withdraw='';
  }
  if (due) {view.shelf ||= 'active'; view.withdraw ||= 'all';}
  const size = ['50','100'].includes(view.size) ? Number(view.size) : 20;
  const period = months(now);
  const sites = shops.filter(shop=>scoped(shop,view.shelf)).map(shop=>deposit?depositRow(shop,rates,now):readFunds(shop,period,rates));
  // Keep local and unconfirmed shops selectable and exportable, outside deposit statistics.
  const base = deposit ? sites.filter(r=>!r.depositNote) : sites;
  const groups = currencyGroups(base,rates);
  const matching = sites.filter(r=>{
    if (view.shop && r.shop.key!==view.shop || view.currency && r.currency!==view.currency) return false;
    if (view.closed==='yes' && r.status!==3 || view.closed==='no' && r.status!==2) return false;
    if (!deposit) return true;
    if (view.issue==='due' && !r.needsTopUp || view.issue==='not_enough' && !r.shortage ||
        view.issue==='payable' && r.due==null) return false;
    return true;
  });
  const open=deposit&&(!view.withdraw||view.withdraw==='open');
  const rows = !deposit||view.withdraw==='all'?matching:
    matching.filter(r=>open?!withdrawn(r):view.withdraw===r.state);
  const hiddenWithdrawn=open?matching.length-rows.length:0;
  if (deposit) {
    const key = ['balance','frozen','available','recent','synced'].includes(view.sort) ? view.sort : 'balance';
    const asc=view.direction==='asc';
    const order = key==='synced' ? compareNumber(key,asc) : moneyOrder(rows,key,asc,rates);
    rows.sort((a,b)=>(due ? Number(b.shortage)-Number(a.shortage) : 0) || order(a,b));
    if (['count','balance','available','frozen','full','missing'].includes(view.groupSort)) {
      const groupKey=view.groupSort;
      const ascending=view.groupDirection==='asc';
      groups.sort(['frozen','balance','available'].includes(groupKey) ?
        moneyOrder(groups,groupKey,ascending,rates) : compareNumber(groupKey,ascending));
    }
  } else {
    sortFunds(rows,view.sort,rates);
  }
  const pageCount = Math.max(1,Math.ceil(rows.length/size));
  view.index = Math.min(Math.max(1,view.index||1),pageCount);
  const visible = rows.slice((view.index-1)*size,view.index*size);
  const known = base.filter(row=>row.synced);
  const payments = deposit?[]:base;
  const valuationByCard={
    estimate:valuation(groups.map(g=>[g.currency,deposit?g.balance:g.transit]),rates),
    current:paymentValuation(payments,'current',rates),previous:paymentValuation(payments,'previous',rates)
  };
  const summary = {count:base.length,known:known.length,closed:base.filter(r=>r.status===3).length,
    withdrawn:base.filter(withdrawn).length, estimate:valuationByCard.estimate.sum,
    current:valuationByCard.current.sum,previous:valuationByCard.previous.sum,
    paymentCoverage:payments.filter(r=>r.current.count!==null).length,
    previousPaymentCoverage:payments.filter(r=>r.previous.count!==null).length};
  return {view, shops, stores:rows.map(r=>r.shop), base, groups, rows, visible, total:rows.length, hiddenWithdrawn,
    size, pageCount, period, summary, deposit, due, now, rates, valuationByCard, excludedCount:sites.length-base.length};
}
