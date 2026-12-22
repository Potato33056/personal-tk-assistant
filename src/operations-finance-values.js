// Values sent to the paired service. Account balances have a stricter grammar
// than seller-formatted flow amounts. Never pass through a merchant response.
const symbols = {
  USD:['US$', '$'], CNY:['CN¥', '¥', '￥'], JPY:['JP¥', '¥', '￥'], SGD:['S$', '$'],
  MYR:['RM'], THB:['฿'], VND:['₫', 'đ'], IDR:['Rp'], GBP:['£'], EUR:['€'], BRL:['R$'], MXN:['MX$', '$']
};
const validCurrency = code => typeof code === 'string' && /^[A-Z]{3}$/.test(code);
const simpleId = value => typeof value === 'string' ? value.trim() : Number.isSafeInteger(value) ? String(value) : '';
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const optional = value => value == null || value === '';
// A single separator before three digits could mean either grouping or
// decimals in seller-formatted text. Machine decimal fields do not use this.
const ambiguous = text => /^-?\d{1,3}[.,]\d{3}$/.test(text) && /[1-9]/.test(text);

function fixed(text, digits = 16) {
  const [integer, fraction = ''] = text.replace(/^-/, '').split('.');
  const whole = (integer || '0').replace(/^0+(?=\d)/, '');
  if (whole.length > digits) return null;
  const value = whole + '.' + fraction.slice(0,4).padEnd(4, '0');
  if (!/[1-9]/.test(value) && /[1-9]/.test(fraction)) return null;
  return text.startsWith('-') && /[1-9]/.test(value) ? '-' + value : value;
}

export function balanceAmount(raw, currency) {
  if (!validCurrency(currency) || typeof raw !== 'string' || raw.length > 1000) throw new Error('保证金余额或币种缺失。');
  const parts = new Intl.NumberFormat('en', {style:'currency',currency}).formatToParts(1);
  const markers = [currency, ...(symbols[currency] || []), ...parts.filter(x => x.type === 'currency').map(x => x.value)];
  let amount = raw.trim().replace(/\u2212/g, '-');
  for (const marker of markers.sort((a,b) => b.length - a.length)) {
    if (amount.startsWith(marker)) amount = amount.slice(marker.length).trim();
    else if (amount.endsWith(marker)) amount = amount.slice(0, -marker.length).trim();
    else if (amount.startsWith('-' + marker)) amount = '-' + amount.slice(marker.length + 1).trim();
    else continue;
    break;
  }
  amount = amount.replace(/[\u00a0\u202f]/g, ' ');
  if (ambiguous(amount)) throw new Error('保证金余额的小数点与分组符待核对。');
  if (/^-?\d{1,3}(?:[, ]\d{3})+(?:\.\d{1,4})?$/.test(amount)) amount = amount.replace(/[, ]/g,'');
  else if (/^-?\d{1,3}(?:\.\d{3})+,\d{1,4}$/.test(amount)) amount = amount.replace(/\./g,'').replace(',','.');
  else if (/^-?\d+,\d{1,2}$/.test(amount)) amount = amount.replace(',','.');
  const value = /^-?\d+(?:\.\d{1,4})?$/.test(amount) && fixed(amount);
  if (!value) throw new Error('保证金余额格式或精度无效。');
  return value;
}

export function displayAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) >= 1e14) return null;
    const amount=value.toFixed(4);
    return value!==0 && Number(amount)===0 ? null : amount;
  }
  if (typeof value !== 'string' || value.length > 200) return null;
  let text = value.replace(/\s/g,'').replace(/\u2212/g, '-');
  let negative = text.startsWith('(') && text.endsWith(')');
  if (negative) text = text.slice(1,-1);
  if (text.startsWith('-')) {negative = true; text = text.slice(1);}
  else if (text.endsWith('-')) {negative = true; text = text.slice(0,-1);}
  else if (text.startsWith('+')) text = text.slice(1);
  text = text.replace(/^[^\d.,-]+/, '').replace(/[^\d.,]+$/, '');
  if (text.startsWith('-')) {negative = !negative; text = text.slice(1);}
  if (!/\d/.test(text) || /[^\d.,]/.test(text) || ambiguous(text)) return null;
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) text = text.replace(/,/g,'');
  else if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text)) text = text.replace(/\./g,'').replace(',','.');
  else if (/^\d+,\d{1,4}$/.test(text)) text = text.replace(',','.');
  return /^\d*(?:\.\d+)?$/.test(text) ? fixed((negative ? '-' : '') + text, 14) : null;
}

export function millisecond(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  const t = Math.floor(n < 1e11 ? n * 1000 : n);
  return t > 0 && Number.isSafeInteger(t) && Number.isFinite(new Date(t).getTime()) ? t : null;
}

export function depositAccount(data, saleType) {
  if (typeof data?.opened !== 'boolean') throw new Error('保证金开户状态缺失。');
  const currency = validCurrency(data.currency) ? data.currency : null;
  const balance = data.opened ? balanceAmount(data.available_balance, currency) : '0';
  const account = {opened:data.opened, sale_type:saleType};
  if (currency) account.currency = currency;
  if (typeof data.enough === 'boolean') account.enough = data.enough;
  account.available_balance = data.opened ? balance : null;
  for (const key of ['margin_amount','margin_payable_amount','margin_freeze_amount',
    'margin_normal_amount','margin_withdrawable_amount','margin_debt_freeze_amount','margin_withdraw_freeze_amount']) {
    // Optional account amounts share the account currency. An unrelated
    // symbol, unknown scale or malformed value affects only that field.
    const raw=data[key];
    try {
      account[key] = !currency || optional(raw) ? null : typeof raw==='number' ? displayAmount(raw) : balanceAmount(raw,currency);
    } catch {
      account[key] = null;
    }
  }
  return {deposit_balance:balance, ...(currency ? {deposit_currency:currency} : {}), deposit_account:account};
}

function attribute(value) {
  if (typeof value === 'string') return value.trim().slice(0,96) || null;
  return Number.isSafeInteger(value) ? value : null;
}
function rate(value, payoutRateChars) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const text = String(value).trim();
  if (/^\d{1,16}(?:\.\d{1,15})?$/.test(text)) return text;
  // Only a paired reader accepts high precision payout rates. Keep the
  // original digits, never use this receipt to price another transaction.
  if (payoutRateChars !== 32 || !/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text) ||
      !Number.isFinite(Number(text))) return null;
  if (text.length <= 32) return text;
  // Truncate fractional digits only. Never drop part of a whole number or
  // an exponent, which would change the scale of the recorded rate.
  return /^\d{1,30}\.\d+$/.test(text) ? text.slice(0,32) : null;
}

export function depositFlow(raw, currency) {
  const id = simpleId(raw?.flow_id);
  if (!id || id.length > 96) return null;
  return {flow_id:id, currency, statement_id: simpleId(raw.statement_id).slice(0,96) || null,
    flow_type:attribute(raw.flow_type), flow_sub_type:attribute(raw.flow_sub_type), status:attribute(raw.status),
    payment_method_code:attribute(raw.payment_method_code), region:attribute(raw.region),
    create_time:millisecond(raw.create_time), update_time:millisecond(raw.update_time),
    quote_amount:displayAmount(raw.quote_display), payment_amount:displayAmount(raw.payment_display),
    fee:displayAmount(raw.quote_fee_display), payment_fee:displayAmount(raw.payment_fee_display),
    exchange_rate:rate(raw.exchange_rate)};
}

const refundKeys = ['refund_order_id','refund_id','order_id','order_no','id','biz_order_id','trade_order_id','apply_id','statement_id'];

// The original reader flattens one level and stops at 60 scalars, even in the
// middle of a money object. Apply that same window to *all* displayed fields.
// Never copy the raw refund, buyer or bank details into a snapshot.
function refundWindow(raw) {
  const candidates = new Map();
  const clipped = new Set();
  const picked = Object.create(null);
  let remaining = 60, first, conflict = false, recognizable = false;
  function visit(key,value,parent) {
    if (!remaining || !(value === null || ['number','string','boolean'].includes(typeof value))) return;
    remaining--;
    const path = parent===undefined ? key : parent+'.'+key;
    if (/^(?:(?:refund_)?amount\.)?(?:amount|currency)$/.test(path) ||
        ['refund_amount','create_time','update_time'].includes(path)) {
      const text = typeof value === 'string' ? value.slice(0,300) : value;
      if (text !== value && text.trim() !== value.trim()) conflict = true;
      if(parent!==undefined) {
        picked[parent] ??= Object.create(null);
        picked[parent][key]=text;
      } else picked[key]=text;
      if(path==='refund_amount.amount' && decimalOrNull(text)!==null ||
         path==='refund_amount.currency' && validCurrency(text))recognizable=true;
      return;
    }
    key=path;
    const explicit = refundKeys.includes(key);
    if (!explicit && !/(^|[._])id$/i.test(key)) return;
    const id = simpleId(value);
    if(id && /^refund(?:_order)?[._]id$/i.test(key))recognizable=true;
    // Match the original candidate order without sending a buyer, bank or
    // unknown account identifier. The display-only refund_order_no stays out.
    if (!explicit && !refundKeys.includes(key.toLowerCase().replace(/\.id$/,'_id'))) {
      if (id && first === undefined) first = null;
      return;
    }
    // Only the selected identifier must survive the reader's 300-character
    // limit. A lower-priority order number cannot invalidate an explicit ID.
    if (typeof value === 'string' && value.length > 300 && value.slice(0,300).trim() !== id) clipped.add(key);
    if (candidates.has(key) && candidates.get(key) !== id) conflict = true;
    candidates.set(key,id);
    if (id && first === undefined) first = key;
  }
  for (const key of Object.keys(raw)) {
    if (!remaining) break;
    const value = raw[key];
    // A missing or malformed refund amount must not select the amount on
    // another transaction in the same envelope.
    if(key==='refund_amount'||key==='amount'&&typeof value==='object')picked[key]=Object.create(null);
    if (object(value)) {
      for (const sub of Object.keys(value)) {
        if (!remaining) break;
        visit(sub,value[sub],key);
      }
    } else visit(key,value);
  }
  const chosen = refundKeys.find(key => candidates.get(key)) || first;
  if (conflict || clipped.has(chosen)) return null;
  return {id:candidates.get(chosen), picked, recognizable};
}

export function depositRefund(record, requireRefundField=false) {
  if (!object(record)) return null;
  const result=refundWindow(record);
  if(!result || (requireRefundField && !result.recognizable))return null;
  const {id,picked:raw}=result;
  if (!id || id.length > 96 || /[\x00-\x1f]/.test(id)) return null;
  // Flattened "amount.amount" and "amount.currency" form the same pair as
  // their nested form. Never fill a missing member from the outer charge.
  const dotted = key => Object.hasOwn(raw,key+'.amount') || Object.hasOwn(raw,key+'.currency');
  const key = Object.hasOwn(raw,'refund_amount') || dotted('refund_amount') ? 'refund_amount' : 'amount';
  const flat = dotted(key);
  const nested = raw[key];
  const field = flat ? {amount:raw[key+'.amount'], currency:raw[key+'.currency']} :
    key==='amount' && !object(nested) ? raw : nested;
  const amount = decimalOrNull(field?.amount);
  const currency = validCurrency(field?.currency) ? field.currency : null;
  if (flat && Object.hasOwn(raw,key) && (amount !== decimalOrNull(nested?.amount) ||
    currency !== (validCurrency(nested?.currency) ? nested.currency : null))) return null;
  return {refund_id:id, amount, currency,
    create_time:millisecond(raw.create_time), update_time:millisecond(raw.update_time)};
}

function decimalOrNull(value) {
  if (!['number','string'].includes(typeof value) || (typeof value === 'number' && Math.abs(value) > Number.MAX_SAFE_INTEGER)) return null;
  const text = String(value).trim();
  return /^-?\d{1,16}(?:\.\d+)?$/.test(text) ? fixed(text) : null;
}

export function statementAmounts(values) {
  const statement = {currency:null};
  for (const name of ['settled','adjustment','paid','unsettled']) {
    const invalid = (reason, message) => {
      throw Object.assign(new Error(message), {statementIssue:name+'_'+reason});
    };
    let field = values[name];
    if (!optional(field) && !object(field)) invalid('format','资金金额结构无效。');
    // The stat container can be the money itself or wrap a complete money
    // object. Never borrow an outer currency to repair an incomplete pair.
    if (name === 'unsettled' && object(field?.amount)) {
      if (!optional(field.currency)) {
        if (!validCurrency(field.currency)) invalid('currency_invalid','资金币种格式无效。');
        if (validCurrency(field.amount.currency) && field.currency !== field.amount.currency)
          invalid('currency_mismatch','未结算金额币种不一致。');
      }
      field = field.amount;
    }
    const code = field?.currency;
    if (!optional(code)) {
      if (!validCurrency(code)) invalid('currency_invalid','资金币种格式无效。');
      if (statement.currency && statement.currency !== code) invalid('currency_mismatch','四项资金币种不一致。');
      statement.currency = code;
    }
    const missing = optional(field?.amount);
    const amount = missing ? null : decimalOrNull(field.amount);
    if (!missing && amount === null) invalid('format','资金金额格式无效。');
    if (!missing && !code) invalid('currency_missing','资金币种缺失。');
    statement[name + '_amount'] = amount;
  }
  return statement;
}

export function payoutRecord(item, payoutRateChars) {
  const id = simpleId(item?.payment_id);
  if (!/^[\w-]{1,64}$/.test(id)) return null;
  const {payment_status:status, payment_amount:money, settle_amount:settlement} = item;
  const code=typeof status==='string' && /^\d+$/.test(status.trim()) ? Number(status) : status;
  return {payment_id:id, payment_status:Number.isSafeInteger(code) ? code : null,
    amount:decimalOrNull(money?.amount), currency:validCurrency(money?.currency) ? money.currency : null,
    settle_amount:decimalOrNull(settlement?.amount), settle_currency:validCurrency(settlement?.currency) ? settlement.currency : null,
    exchange_rate:rate(item.payment_exchange_rate,payoutRateChars),
    started_at:millisecond(item.payment_start_time), paid_at:millisecond(item.payment_success_time)};
}
