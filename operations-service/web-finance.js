import {operationsEscape as e} from '../src/operations-ui.js';
import {healthSyncTime} from '../src/shop-health-model.js';
import {shopName, officialName, regionName} from './web-filters.js';
import {shopCell, table, sortButton, when, pageButtons} from './web-table.js';
import {shopPicker} from './web-shop-picker.js';
import {csvButton} from './web-csv.js';
import {icon} from './web-shell.js';
import {currencyName, denomination, money, compareNumber, units, depositRow, currencyGroups, markRequest,
  stateLabel, financeSyncInfo, isLocalShop, localDepositNote, depositFailure} from './web-money.js';
import {financeReadRef, flowType, flowStatus, paymentLabel, sameFinanceRead, statementNotice, withdrawalSucceeded} from './web-finance-status.js';

const date = n=>n ? when(n) : '—';
const syncGuide = '请登录星轨插件，打开已绑定且在用的店铺后台并保持登录。插件会按权限定期同步经营数据、跨境店保证金和回款。';
const unit = (n,code) => n == null ? '—' : money(n,denomination(code))+' '+(code?currencyName(code):'币种待核对');
const yuan = n => n == null ? '—' : '¥'+money(n);
const warn = text => `<small class="ops-warning">${e(text)}</small>`;
const note = text => `<small>${e(text)}</small>`;
const stateTone = {unknown:'warning',none:'neutral',part:'warning',full:'good',manual:'neutral'};
const tag = (text,tone='neutral') => `<span class="web-pill" data-tone="${tone}">${e(text)}</span>`;
const flowTones = new Map([['待处理','warning'],['成功','good'],['失败','danger']]);
const paymentTones = new Map([['付款成功','good'],['未确认付款','warning']]);
const sortHeader = (v,group,cols,defaultKey='') => {
  const groupMode = group==='currency';
  return cols.map(x=>Array.isArray(x) ? sortButton(x[0],x[1],(groupMode?v.groupSort:v.sort)||defaultKey,
    groupMode?v.groupDirection:v.direction,group) : x);
};

function reasonCounts(labels) {
  const counts=new Map();
  for(const label of labels)counts.set(label,(counts.get(label)||0)+1);
  return [...counts].map(([label,count])=>`${count} 家${label}`).join('，');
}

export function homeDeposits(shops, view = {}, now) {
  const stores = shops.filter(s=>!s.shelved);
  const active = stores.filter(s=>!isLocalShop(s)).map(s=>depositRow(s,undefined,now));
  const groups = currencyGroups(active.filter(r=>r.currency));
  const key = ['balance','locked','count'].includes(view.groupSort)?view.groupSort:'balance';
  groups.sort(compareNumber(key,view.groupDirection==='asc'));
  const cols = sortHeader(view,'currency',['币种',['balance','保证金合计'],['locked','封店余额'],['count','店铺数']],'balance');
  const due = active.filter(r=>r.needsTopUp);
  const shortage = due.filter(r=>r.shortage).length;
  const reasons=active.filter(r=>!r.currency).map(r=>r.depositNote ||
    (r.synced ? r.account?.opened===false?'已同步但未开户':'缺少币种' :
      r.entry?.failedAt ? r.failure||'保证金读取失败' : '尚未同步'));
  const excluded=groups.length||reasons.some(reason=>reason!=='尚未同步')?reasonCounts(reasons):'';
  const retained=reasonCounts(active.filter(r=>r.synced&&r.entry?.failedAt)
    .map(r=>r.failure?r.failure+'，沿用上次余额':'保证金沿用上次余额'));
  const missingBalance=active.filter(r=>r.account?.opened && r.balance==null).length;
  const content = groups.length ? table(cols,groups.map(group=>{
    const digits = denomination(group.currency);
    return `<tr><td>${currencyName(group.currency)}</td><td><b>${money(group.balance,digits)}</b></td>
      <td>${money(group.locked,digits)}</td><td>${group.count}</td></tr>`;
  }),'在用店铺保证金','money-currencies') :
    excluded ? '' : active.length ? `<p class="ops-empty">尚未同步保证金。${syncGuide}</p>` :
    `<p class="ops-empty">${stores.length?localDepositNote:'当前范围没有在用店铺'}。</p>`;
  return {due:due.length, shortage, unknownDue:active.filter(r=>!r.dueKnown).length, html:`<section class="ops-panel web-list money-home">
    <div class="ops-section-head"><h3>资金</h3><a href="/tk/deposits">保证金管理 →</a></div>
    ${content}${excluded?`<p class="ops-foot">${excluded}，未计入合计。</p>`:''}
    ${missingBalance?`<p class="ops-warning">${missingBalance} 家保证金余额待核对，相关币种合计暂缺。</p>`:''}
    ${retained?`<p class="ops-warning">${retained}，请核对同步时间。</p>`:''}</section>`};
}

function card(symbol,label,value,caption,tip='',tone='info') {
  const text=`<span>${icon(symbol)}${e(label)}</span><strong>${e(value)}</strong><small>${e(caption)}</small>`;
  const attrs=`class="ops-panel ops-stat overview-tile" data-tone="${tone}"`;
  return tip ? `<button ${attrs} type="button" data-money-tip="${e(tip)}">${text}</button>` :
    `<div ${attrs}>${text}</div>`;
}
const quoteText=value=>Number(value).toLocaleString('en-US',{maximumSignificantDigits:8,useGrouping:false});
function rateHint(code,rates,quotes) {
  const rate=Number(rates[code]);
  const precision=rate>=1?2:rate>=0.01?4:6;
  return '1 '+currencyName(code)+' ≈ '+(quotes?quoteText(rate):rate.toFixed(precision))+' 元';
}
export function quoteCurrencies(scope) {
  const codes=Object.values(scope.valuationByCard).flatMap(item=>[...item.used,...item.missing]);
  return [...new Set(codes)].filter(code=>/^[A-Z]{3}$/.test(code)&&code!=='CNY').sort();
}

const quoteIssues={
  request_failed:'网页未能读取运营中心的汇率',
  missing_cache:'运营中心还没有汇率缓存',
  unreadable_cache:'运营中心无法读取汇率缓存',
  invalid_cache:'汇率缓存格式异常',
  timeout:'获取 fxapi.app 行情超时',
  network:'无法连接 fxapi.app',
  limited:'fxapi.app 暂时限制了请求频率',
  http:'fxapi.app 暂时无法提供行情',
  invalid:'fxapi.app 返回的行情格式异常',
  future:'行情时间晚于当前时间',
  expired:'参考汇率已过期',
  missing_currency:'部分币种缺少报价',
  worker_late:'独立取价任务未按时更新缓存',
  not_updated:'fxapi.app 尚未更新行情'
};
function referenceNote(scope) {
  const {quotes}=scope;
  if(!quotes)return '';
  const codes=quoteCurrencies(scope);
  if(!codes.length)return '';
  const lines=codes.filter(code=>quotes.rates?.[code]).map(code=>{
    const time=date(quotes.fetchedAt?.[code]);
    return '1 '+code+' ≈ '+quoteText(quotes.rates[code])+' 元（行情时间 '+time+(quotes.stale?.includes(code)?'，沿用上次报价':'')+'）';
  });
  if(scope.loadingRates&&!lines.length)return '正在读取 fxapi.app 参考汇率…';
  const reason=!scope.loadingRates&&Object.hasOwn(quoteIssues,quotes.issue)?quoteIssues[quotes.issue]:'';
  if(!lines.length)return (reason||'暂无可用参考汇率')+'，保留原币金额。页面将自动重试。';
  return (reason?reason+'，页面将自动重试。':'')+'fxapi.app 参考汇率（北京时间） '+lines.join('，')+'。仅用于人民币估值，实际到账请核对收款账户。';
}
function excluded({missing}) {
  return missing.length ? missing.map(currencyName).join('、')+' 没有汇率，未计入人民币合计' : '';
}
function overview(scope) {
  const {deposit,summary:s,period:p,base,rates,valuationByCard:values} = scope;
  const missing = excluded(values.estimate);
  const fx = values.estimate.used.map(code=>rateHint(code,rates,scope.quotes));
  const hasPayouts = !deposit && base.some(r=>Array.isArray(r.entry?.value?.funds?.payouts));
  const failed = base.filter(r=>r.entry?.failedAt && !r.entry.observedAt);
  const empty = hasPayouts?'暂无可用的在途摘要':failed.length?
    (deposit?reasonCounts(failed.map(r=>r.failure||'读取失败')):'读取失败')+'，暂无可用记录':'暂无同步数据';
  const caption = missing || (fx.length===1 ? fx[0] : fx.length ? (scope.demoRates?'按演示汇率估算':'按币种折算') :
    s.known ? s.estimate==null?'按原币汇总':'按人民币汇总' : empty);
  // The three public funds cards share one reference list in sample order.
  // A yuan payment is already priced. Keep actual card valuations independent.
  const reference=scope.demoRates&&!deposit ? Object.keys(rates).filter(code=>values.estimate.used.includes(code)) : [];
  const explain=(key,rule)=>{
    const details=values[key];
    const codes=reference.length?[...new Set([...reference,...details.used])]:details.used;
    const rateNote=codes.length ? (scope.demoRates?'仅按演示汇率估算':'按币种折算')+'，实际金额以 TikTok 结算为准。' :
      '缺少估算汇率时保留原币金额。单笔回款汇率仅适用于该笔回款。';
    return [rule,rateNote,...codes.map(code=>rateHint(code,rates,scope.quotes)),excluded(details)].filter(Boolean).join('\n');
  };
  const payoutTip=key=>explain(key,'按北京时间自然月统计，只计入平台记录的付款成功金额。银行到账请核对收款账户。');
  const unknownStatus = base.filter(r=>![2,3].includes(r.status)).length;
  const closure = s.closed || (base.length && !unknownStatus ? 0 : '—');
  const paymentNote = (key,count) => {
    if (!count) {
      if (base.some(r=>r[key].partial)) return '已有记录未覆盖该月';
      return failed.length || base.some(r=>r.entry?.value?.funds?.payouts_error)?'回款读取失败':'尚未同步回款';
    }
    const partial=count<s.count || base.some(r=>r[key].partial);
    const omitted=excluded(values[key]);
    if(base.some(r=>r[key].incomplete))return [partial?'仅部分记录':'','付款金额或币种不完整',omitted].filter(Boolean).join('，');
    if(omitted)return (partial?'仅部分记录，':'')+omitted;
    if(partial && s[key]===null) return '仅计已读的付款成功记录，部分店铺待核对';
    if(s[key]===null)return '按原币汇总';
    return partial?'仅计已读的付款成功记录':'仅计平台付款成功记录';
  };
  const title = '估算在途 = 已结算 + 调整 − 已付款 + 未结算';
  const closedCard=card('closed','封店店铺',closure,unknownStatus?`${unknownStatus} 家状态待核对`:
    deposit?'按经营状态统计':'封店期间在途款项可能暂停打款','',closure>0?'danger':'neutral');
  const withdrawn=base.some(r=>r.state && r.state!=='unknown')?s.withdrawn:'—';
  const cards = deposit ?
    card('deposits','人民币合计',yuan(s.estimate),caption,explain('estimate','')) +
    card('shops',scope.excludedCount?'计入保证金统计的店铺数':'店铺数',s.count,`已同步 ${s.known} 家`) + closedCard +
    card('funds','已提取店铺',withdrawn,base.some(r=>r.state==='manual')?'含人工标记 '+base.filter(r=>r.state==='manual').length+' 家':
      base.some(r=>r.state==='unknown')?'仅统计已确认状态':'不含部分提取','',withdrawn>0?'good':'neutral') :
    card('funds','在途资金（人民币）',yuan(s.estimate),`${s.known} / ${s.count} 家店已同步`,explain('estimate',title+'。金额来自卖家中心财务页。')) +
    card('paid',p.current,yuan(s.current),paymentNote('current',s.paymentCoverage),payoutTip('current'),s.current>0n?'good':'neutral') +
    card('month',p.previous,yuan(s.previous),paymentNote('previous',s.previousPaymentCoverage),payoutTip('previous')) + closedCard;
  const messages = [];
  const referenceInfo=referenceNote(scope);
  if(referenceInfo)messages.push(referenceInfo);
  const incomplete = base.filter(r=>r.synced && (deposit ? r.account?.opened && r.balance==null : r.transit==null)).length;
  if(incomplete) messages.push(`${incomplete} 家金额或币种待核对，相关币种不计入合计。`);
  if(deposit && missing) messages.push('金额优先按人民币估值排序。缺少汇率的店铺按表中原币数值排列。');
  if (!deposit) messages.push(title+'。'+(referenceInfo&&fx.length&&!missing?'':caption+'。'));
  if(!deposit && s.known<s.count && s.known)messages.push((s.count-s.known)+' 家店铺缺少摘要，未计入在途合计。');
  if (!deposit && (scope.view.sort==='current' ? base.some(r=>r.current.count && r.currentSum==null) : missing))
    messages.push('无法折算的金额仅在同币种内排序，金额不明或多币种无法合计的店铺列在最后。');
  if (base.some(r=>r.entry?.observedAt && (r.entry.failedAt || r.entry.fieldObservedAt))) messages.push('部分记录沿用上次结果，请核对各项同步时间。');
  if (!s.known && !hasPayouts && !failed.length && base.some(r=>!r.shop.shelved)) messages.push(syncGuide);
  return `<section class="overview-cards money-stats" aria-label="${deposit?'保证金概览':'在途与回款概览'}">${cards}</section>
    ${messages.length ? `<p class="money-note">${e(messages.join(' '))}</p>` : ''}`;
}

function frozenTotal(group) {
  const shown=money(group.frozen);
  if(group.locked==null || group.locked===group.frozen)return shown;
  const name=currencyName(group.currency);
  const detail=group.frozen==null?'部分店铺的冻结明细不完整。':`各店冻结明细合计 ${money(group.frozen)} ${name}。`;
  const tip=`封店余额 ${money(group.locked)} ${name}。${detail}`;
  return `<button type="button" data-money-tip="${e(tip)}" aria-label="${e(name)}冻结合计 ${shown}，查看计算说明"><b>${shown}</b></button>`;
}

function totals({deposit,view,groups}) {
  const cols = deposit ? sortHeader(view,'currency',['币种',['count','店铺数'],['balance','保证金余额合计'],['available','可提合计'],
    ['frozen','冻结合计'],['full','已提取店铺'],['missing','未同步店铺']]) : ['币种','店铺数','在途合计','其中未结算','折合人民币'];
  return `<section class="ops-panel web-list" aria-label="按币种汇总">${table(cols,groups.map(g=>`<tr>
    <td>${g.currency?currencyName(g.currency):'币种未知'}</td><td>${g.count}</td>
    ${deposit?`<td><b>${money(g.balance)}</b></td><td>${money(g.available)}</td><td${g.frozen>0n?' class="money-frozen"':''}>${frozenTotal(g)}</td>
      <td>${g.full??'—'}</td><td>${g.missing}</td>`:
      `<td><b>${money(g.transit)}</b></td><td>${money(g.unsettled)}</td><td>${g.currency && g.transit!=null && g.estimate==null?'没有汇率':yuan(g.estimate)}</td>`}</tr>`),
    '按币种汇总','money-currencies money-summary')}</section>`;
}

const depositIssues={
  due:['只看保证金要补缴的店','当前只看待补缴店铺，平台判定不足额的店铺优先显示。'],
  not_enough:['只看保证金不够的店','当前只看平台判定不足额的店铺。补足后请在卖家中心同步。'],
  payable:['只看有保证金待补缴的店','当前只看待补缴金额大于零的店铺，平台判定不足额的店铺优先显示。']
};
function filters({view:v,deposit,shops,base,due,excludedCount}) {
  const select = (name,label,choices) => {
    const items = new Map(choices);
    if (v[name] && !items.has(v[name])) items.set(v[name],'当前条件已不可用');
    return `<select name="${name}" aria-label="${label}">${[...items].map(([key,text])=>
      `<option value="${e(key)}" ${v[name]===key?'selected':''}>${e(text)}</option>`).join('')}</select>`;
  };
  const codes = [...new Set(base.map(row=>row.currency).filter(Boolean))].sort();
  return `<div class="ops-filters web-filters" data-money-filters>
    ${due?`<label class="web-check"><input type="checkbox" value="${e(v.issue)}" name="issue" checked>${depositIssues[v.issue][0]}</label>`:''}
    ${shopPicker(shops,v.shop)}
    ${select('currency','按币种筛选',[['','全部币种'],...codes.map(key=>[key,currencyName(key)])])}
    ${deposit?select('withdraw','按提取状态筛选',[[due?'open':'',excludedCount&&!due?'隐藏已提取店铺':'未提取 + 部分提取'],['none','未提取'],['part','部分提取'],['full','已提取'],
      ['manual','人工标记已提取'],['all','全部状态']]):''}
    ${select('closed','按是否封店筛选',[['','封店与未封店'],['yes','只看封店'],['no','只看未封店']])}
    ${select('shelf','按是否搁置筛选',[[due?'all':'','含搁置店铺'],['active','不含搁置店铺'],['only','只看搁置店铺']])}
    ${deposit?'':select('sort','排序',[['','在途从高到低'],['asc','在途从低到高'],['current','本月回款从高到低']])}
    <button type="button" data-ops-reset>重置</button>
  </div>`;
}

function sync(row,now) {
  const {synced,payoutAt,notices,earlier}=financeSyncInfo(row);
  const clock = at=>`<time title="${date(at)}">${healthSyncTime(at,now)?.relative || date(at)}</time>`;
  // A failed first statement has no timestamp. A successful payment list
  // still has its own, even when the two sections arrived in different rounds.
  let text = synced ? clock(synced) : '';
  if (payoutAt && payoutAt!==synced) text = (synced?'摘要 '+text+'<br>':'')+'回款 '+clock(payoutAt);
  return text+earlier.map(note).join('')+notices.map(warn).join('') || '未同步';
}

const flags = row => row.status===3 ? tag('封店','danger') : '';
function frozenDetail(row) {
  const {frozen,hold,withdrawalHold,frozenAt}=row;
  let text=money(frozen);
  if(frozen==null) {
    if(hold!=null)text+=note('保证金冻结 '+money(hold));
    if(withdrawalHold!=null)text+=note('提现冻结 '+money(withdrawalHold));
  }
  return text+(frozenAt?note('首次冻结于 '+date(frozenAt)):'');
}
function stateControls(row) {
  const {shop,state,markedAt}=row;
  const manual=state==='manual';
  const label=tag(stateLabel[state],stateTone[state]);
  if(!['none','part','manual'].includes(state))return label;
  const description=manual?'取消 '+officialName(shop)+' 的已提取标记':'标记 '+officialName(shop)+' 已提取保证金';
  return label+(manual?note('人工标记于 '+date(markedAt)):'')+
    `<button class="money-mark" type="button" data-money-mark="${e(shop.key)}" aria-haspopup="dialog"
      aria-label="${e(description)}">${manual?'取消标记':'标记已提取'}</button>`;
}

function depositList({view,visible,now}) {
  const cols = sortHeader(view,'list',['店铺','国家',['balance','保证金余额'],['available','可提金额'],['frozen','冻结金额 / 时间'],
    ['recent','最近提取流水'],'提取状态',['synced','最近同步'],'操作'],'balance');
  const rows = visible.map(r=>{
    const {shop, account, balance, currency, margin, due, shortage} = r;
    if(r.depositNote)return `<tr><td>${shopCell(shop)}${flags(r)}</td><td>${e(regionName(shop))}</td>
      <td colspan="${cols.length-2}"><div class="money-state">${r.depositNote}</div></td></tr>`;
    const recent=r.recent==null?'—':`<b class="money-withdrawn">${money(r.recent)}</b>`;
    return `<tr><td>${shopCell(shop)}${flags(r)}${account?.opened===false?tag('未开户'):''}
      ${shortage?tag('平台判定不足额','danger'):''}${due?tag('待补缴 '+unit(due,currency),'warning'):''}</td>
      <td>${e(regionName(shop))}</td><td><b>${unit(balance,currency)}</b>${due && margin!=null?note('应缴 '+money(margin)):''}</td>
      <td>${money(r.available)}</td><td>${frozenDetail(r)}</td>
      <td>${r.last?recent+note(date(r.last.create_time)):(r.automaticState||r.state)==='none'?'无提取流水':'—'}</td>
      <td><div class="money-state">${stateControls(r)}</div></td>
      <td>${sync(r,now)}</td><td><button type="button" aria-haspopup="dialog" data-money-detail="${e(shop.key)}"
      aria-label="查看 ${e(officialName(shop))} 的保证金流水和退款单">查看详情</button></td></tr>`;
  });
  return table(cols,rows,'店铺保证金','money-stores');
}

function monthCell(month) {
  if (month.count===null) return '—';
  if (!month.count) return '0.00';
  const values = [...month.currencies].map(([code,value])=>unit(value,code));
  if (month.incomplete) values.push('金额待核对');
  return values.join('<br>')+note((month.partial?'已读 ':'')+month.count+' 笔');
}
function transitCell(row) {
  const {currency,entry,transit,estimate,synced,shop}=row;
  const statement=entry?.value?.funds?.statement;
  const primary=unit(transit,currency);
  if(!statement)return primary;
  if(transit==null)return primary+warn('摘要待核对');
  const amount=key=>unit(units(statement[key+'_amount']),currency);
  const detail=[`已结算 ${amount('settled')}`,`调整 ${amount('adjustment')}`,`减去已付款 ${amount('paid')}`,
    `未结算 ${amount('unsettled')}`,`同步于 ${date(synced)}（北京时间）`];
  const issue=statementNotice(entry.value.funds);
  if(issue)detail.push(issue+'，沿用上次摘要。');
  else if(entry.value.funds.statement_error==='denied')detail.push('本次无读取权限，沿用上次摘要。');
  else if(entry.failedAt || entry.value.funds.statement_error)detail.push('本次未读全，沿用上次摘要。');
  const converted=estimate!=null && currency!=='CNY'?note('≈ '+yuan(estimate)):'';
  return `<button type="button" data-money-tip="${e(detail.join('\n'))}"
    aria-label="${e(shopName(shop))} 的在途资金明细，${e(primary)}"><b>${primary}</b>${converted}</button>`;
}
function payoutRow(columns,content='') {
  return `<tr class="money-inline"><td colspan="${columns}"><div class="money-payouts" aria-live="polite">${content}</div></td></tr>`;
}

function fundsList({period,visible,now,openPayouts}) {
  const columns=['店铺','国家','在途资金','其中未结算',period.current,period.previous,'最近一笔回款','最近同步'];
  const rows = visible.map(r=>{
    const {shop,latest} = r;
    const saved=openPayouts?.get(shop);
    const expanded=!!saved && saved.key===shop.key && sameFinanceRead(saved.entry,r.entry);
    const latestText = latest?unit(units(latest.amount),latest.currency)+note(date(latest.paid_at)):'—';
    return `<tr><td><div class="money-shop-head"><button type="button" class="web-text money-expand" aria-label="${expanded?'收起':'展开'} ${e(officialName(shop))} 的回款记录"
      data-money-detail="${e(shop.key)}" aria-expanded="${expanded}">›</button><div class="money-store">${shopCell(shop)}${flags(r)}</div></div></td>
      <td>${e(regionName(shop))}</td><td>${transitCell(r)}</td>
      <td>${unit(r.unsettled,r.currency)}</td><td>${monthCell(r.current)}</td><td>${monthCell(r.previous)}</td>
      <td>${latestText}</td><td>${sync(r,now)}${r.partial?warn('回款覆盖有限'):''}</td></tr>
      ${expanded?payoutRow(columns.length,payoutDetails(saved.entry,now)):''}`;
  });
  return table(columns,rows,'店铺在途与回款','money-stores money-funds');
}
function emptyFinance(scope) {
  if(scope.hiddenWithdrawn)return '符合其他条件的店铺均已提取或已人工标记。将「提取状态」切换到「全部状态」即可查看。';
  return '没有符合筛选条件的店铺。请尝试其他筛选条件。';
}
export function financePage(scope) {
  const {view,due,deposit,total,pageCount,size} = scope;
  const choices=[20,50,100].map(n=>`<option value="${n}" ${size===n?'selected':''}>${n} 家/页</option>`).join('');
  const unknown = deposit && !view.withdraw && scope.rows.some(r=>r.state==='unknown');
  return `${due?`<p class="money-note">${depositIssues[view.issue][1]}</p>`:''}
    ${scope.excludedCount && !scope.base.length?'':overview(scope)+totals(scope)}<section class="ops-panel web-list money-list">
    <div class="ops-section-head money-toolbar"><div class="ops-heading"><h3>${deposit?'店铺保证金':'店铺在途与回款'}</h3><span>${total} 家</span></div>
      ${filters(scope)}</div>
    ${unknown?'<p class="ops-foot">未同步或提取状态待核对的店铺也列在这里，未计入已提取。</p>':''}
    <div class="web-paged-table">
      ${total ? deposit ? depositList(scope) : fundsList(scope) : '<p class="ops-empty">'+emptyFinance(scope)+'</p>'}
      <footer class="web-pages"><span>${csvButton(scope)||'<button type="button" data-money-export aria-haspopup="dialog">导出 CSV</button>'}</span>共 ${total} 家
      ${pageButtons(view.index,pageCount)}
      <select aria-label="每页条数" name="size" data-money-size>${choices}</select></footer>
    </div></section>
    <p class="ops-foot">时间均为北京时间。未取得的金额显示 —。${deposit?'退款单不会自动计为已提取。':'回款按平台付款成功时间计入当月，银行实际到账请核对收款账户。'}</p>`;
}

const synchronized = (entry,key) => date(entry.fieldObservedAt?.[key] ?? entry.observedAt);
function subhead(entry,key,label,rows,problem,capped,unitName='条') {
  const recorded = Array.isArray(rows);
  const retained = recorded && (problem || entry.failedAt);
  const warning = problem==='denied'?'本次无读取权限'+(recorded?'，沿用上次记录':''):
    retained?'本次未读全，沿用上次记录':problem==='skipped'?'本次已跳过':problem || entry.failedAt?'本次未读全':'';
  return `<div class="money-detail-title"><h3>${label}</h3>
    ${recorded?note(`共 ${rows.length} ${unitName} · 同步于 ${synchronized(entry,key)}`):''}
    ${warning ? warn(warning) : ''}
    ${capped?warn('已达到读取页数上限'):''}</div>`;
}

function depositDetails(entry,shop,orders) {
  const {deposit_flows:flows,deposit_refunds:refunds,deposit_account:account,deposit_currency:currency} = entry.value;
  const cells = (key,items) => {
    const order = orders.get(key) || {};
    const rows = [...(items || [])].sort((a,b)=>(b.create_time||0)-(a.create_time||0));
    if (order.key) {
      const read = r=>order.key==='exchange_rate'? (r.exchange_rate==null?null:Number(r.exchange_rate)) : units(r[order.key]);
      const cmp=compareNumber('n',order.asc);
      rows.sort((a,b)=>cmp({n:read(a)},{n:read(b)}));
    }
    return {rows, header:(name,label)=>sortButton(name,label,order.key,order.asc?'asc':'desc',key)};
  };
  const f = cells('flows',flows), r = cells('refunds',refunds);
  const label = v=>e(v ?? '—');
  const signed = raw => {
    const v = units(raw);
    return (v>0n?'+':'')+money(v);
  };
  const flowLabel = row => {
    const status=flowStatus(row);
    return `<span class="money-kind">${label(flowType(row))}</span> · ${tag(status,flowTones.get(status))}`;
  };
  const flowTable = flows?.length ? table(['时间（北京）','流水号','类型 / 状态',f.header('quote_amount','保证金金额'),
    f.header('payment_amount','支付金额'),f.header('fee','保证金侧手续费'),f.header('exchange_rate','汇率'),'提取'],
    f.rows.map(row=>`<tr><td>${date(row.create_time)}</td><td>${label(row.flow_id)}${row.statement_id?note('对账单 '+row.statement_id):''}</td>
      <td>${flowLabel(row)}${row.payment_method_code!=null?note(row.payment_method_code):''}</td>
      <td${units(row.quote_amount)<0n?' class="money-negative"':''}>${signed(row.quote_amount)} ${row.currency?currencyName(row.currency):'币种待核对'}</td><td>${signed(row.payment_amount)}</td>
      <td>${money(units(row.fee))}${row.payment_fee!=null?note('支付侧手续费 '+money(units(row.payment_fee))):''}</td><td>${label(row.exchange_rate)}</td>
      <td>${withdrawalSucceeded(row)?'提取':'—'}</td></tr>`),'保证金流水','money-flows') :
    `<p class="web-note">${flows?'没有保证金流水。':'尚无可用的保证金流水。'}</p>`;
  const refundTable = refunds?.length ? table(['时间（北京）','退款单号',r.header('amount','金额'),'更新时间'],
    r.rows.map(row=>`<tr><td>${date(row.create_time)}</td><td>${label(row.refund_id)}</td>
      <td>${unit(units(row.amount),row.currency)}</td><td>${date(row.update_time)}</td></tr>`),'保证金退款订单','money-refunds') :
    `<p class="web-note">${refunds?'没有保证金退款单。':'尚无可用的退款记录。'}</p>`;
  return `<p>${e(regionName(shop))} · 余额 ${unit(units(entry.value.deposit_balance),currency)} · ${date(entry.observedAt)}${account?.opened===false?' · 未开户':''}</p>
    ${entry.failedAt&&depositFailure(shop)?warn(depositFailure(shop)+'，沿用上次余额'):''}
    ${subhead(entry,'deposit_flows','保证金流水',flows,account?.flows_error,entry.value.flows_capped)}${flowTable}
    ${subhead(entry,'deposit_refunds','保证金退款订单',refunds,account?.refunds_error,entry.value.refunds_capped)}
    <p class="web-note">退款单不会自动计为已提取。</p>${refundTable}`;
}

function payoutDetails(entry,now) {
  const {payouts,payouts_since:since,payouts_error,payouts_capped} = entry.value.funds;
  const list = [...(payouts||[])].sort((a,b)=>(b.paid_at||b.started_at||0)-(a.paid_at||a.started_at||0));
  const rows = list.map(r=>{
    const status=paymentLabel(r,now);
    return `<tr><td>${date(r.paid_at)}</td><td>${e(r.payment_id)}</td>
    <td>${tag(status,paymentTones.get(status))}${r.payment_status!=null && r.payment_status!==20?note('状态码 '+r.payment_status):''}</td>
    <td>${unit(units(r.amount),r.currency)}</td><td>${unit(units(r.settle_amount),r.settle_currency)}</td>
    <td>${e(r.exchange_rate ?? '—')}</td></tr>`;
  });
  return `${subhead(entry,'payouts','回款记录',payouts,payouts_error,payouts_capped,'笔')}
    <p class="web-note">状态和金额取自卖家中心「财务 → 付款」。银行实际到账请核对收款账户。</p>
    ${since?note('按发起时间回溯至 '+date(since)+'，按付款成功时间统计月回款。'):''}
    ${rows.length?table(['付款时间（北京）','付款单号','状态','付款金额','结算金额','汇率'],rows,'回款记录'):
      `<p>${payouts?'当前覆盖范围内没有回款记录。':'尚无可用的回款记录。'}</p>`}`;
}

// Local sample rows never use the authenticated endpoint. A late result must
// not re-open a closed drawer, change pages or populate another site's row.
export async function financeAction(host,scope,button,{request,openDialog,demo,expire,onMark}) {
  const {moneyDetail:key} = button.dataset;
  if (!key) {
    const mark = button.hasAttribute('data-money-mark');
    if(mark&&!demo&&scope.deposit&&onMark) {
      const row=scope.visible.find(r=>r.shop.key===button.dataset.moneyMark);
      const input=markRequest(row);
      if(input){
        const action=input.marked?'标记已提取':'取消标记';
        const dialog=openDialog(host,button,action,
          `<p><strong>${e(shopName(row.shop))}</strong> · ${e(regionName(row.shop))}</p>
          <p>店铺 ID ${e(row.shop.sellerId)}</p>
          <p>${input.marked?'确认已取回保证金后再标记。退款单不会自动计为已提取。':'取消后将按当前保证金余额和提取流水显示状态。'}只更新星轨标记，不会发起提现或更改流水。</p>`,'shelf');
        const footer=document.createElement('footer');
        footer.innerHTML=`<button type="button" data-dismiss-mark>返回</button>
          <button type="button" class="primary" data-confirm-mark>确认${action}</button>`;
        dialog.append(footer);
        footer.querySelector('[data-dismiss-mark]').addEventListener('click',()=>dialog.close());
        footer.querySelector('[data-confirm-mark]').addEventListener('click',()=>{
          if(!dialog.open||!dialog.isConnected)return;
          dialog.close();
          onMark(row);
        },{once:true});
        return;
      }
    }
    const message = demo ? '这是演示数据。请登录并绑定店铺后查看自己的资金记录。' :
      mark ? '人工标记的保存和撤销规则待核实。当前仅查看资金记录，不会发起提现。' :
        '导出字段和范围待核实，当前未生成文件。';
    openDialog(host,button,mark?'标记已提取':'导出 CSV',`<p>${message}</p>`,'menu');
    return;
  }
  const row = scope.visible.find(r=>r.shop.key===key);
  if (!row || row.depositNote) return;
  const {shop,entry}=row;
  const group = scope.deposit?'deposit':'funds';
  let target;
  if (scope.deposit) {
    const drawer = openDialog(host,button,shopName(shop)+' 的保证金','','money');
    target = drawer.querySelector('.web-content');
  } else {
    const tr=button.closest('tr');
    const expanded = button.getAttribute('aria-expanded')==='true';
    button.setAttribute('aria-expanded',String(!expanded));
    button.setAttribute('aria-label',(expanded?'展开 ':'收起 ')+officialName(shop)+' 的回款记录');
    if (expanded) {
      scope.openPayouts?.delete(shop);
      if(tr.nextElementSibling?.matches('.money-inline'))tr.nextElementSibling.remove();
      return;
    }
    tr.insertAdjacentHTML('afterend',payoutRow(tr.cells.length));
    target=tr.nextElementSibling.querySelector('.money-payouts');
  }
  if (!entry?.value || !entry.observedAt) {
    if(entry?.value && entry.failedAt){
      target.textContent=financeSyncInfo(row).notices.join('，');
      return;
    }
    target.textContent=entry?.failedAt?(row.failure||'本次读取失败')+'，暂无可查看的记录。':'这家店尚未同步该项数据。';
    return;
  }
  target.setAttribute('aria-live','polite');
  target.setAttribute('aria-busy','true');
  target.textContent='正在读取明细…';
  try {
    const data = demo ? {key,group,entry} : await request('finance/details',{key,group,...financeReadRef(entry)});
    if (!target.isConnected) return;
    if (data?.key!==key || data.group!==group || !data.entry?.value || !sameFinanceRead(data.entry,entry)) {
      throw new Error('明细和列表不一致，请刷新列表。');
    }
    const orders=new Map();
    target.innerHTML=scope.deposit ? depositDetails(data.entry,shop,orders) : payoutDetails(data.entry,scope.now);
    // Only remember a completed, matched read. An error, a retired table
    // or a request still in flight must not reopen a row on a later paint.
    if(!scope.deposit)scope.openPayouts?.set(shop,{key,entry:data.entry});
    if (scope.deposit) target.addEventListener('click',event=>{
      const control=event.target.closest('[data-sort]');
      if (!control) return;
      event.stopPropagation();
      const {sort:key,table,direction}=control.dataset;
      if(direction)orders.set(table,{key,asc:direction==='asc'});
      else orders.delete(table);
      const scroll=[...target.querySelectorAll('.operations-scroll')].map(n=>[n.scrollLeft,n.scrollTop]);
      const top = target.scrollTop;
      target.innerHTML=depositDetails(data.entry,shop,orders);
      target.querySelectorAll('.operations-scroll').forEach((n,i)=>n.scrollTo(...scroll[i]));
      const next = [...target.querySelectorAll('[data-sort]')].find(b=>b.dataset.sort===key && b.dataset.table===table);
      next?.focus({preventScroll:true});
      target.scrollTop=top;
    });
  } catch (error) {
    if (error.status===401) return expire();
    if (!target.isConnected) return;
    target.textContent=error.message || '未取得明细，请刷新后重试。';
  } finally {target.removeAttribute('aria-busy');}
}
