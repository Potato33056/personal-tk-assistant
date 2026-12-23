import {operationsEscape as e, sectionStatus, recordCount, shopState, states} from '../src/operations-ui.js';
import {healthSyncTime} from '../src/shop-health-model.js';
import {appealCoverage, completeViolations, hasHealthRecords, hasOperatingLabels, healthScore, lastHealthSync, shopSyncTimes, linkCount, linkTotals, operatingStatus, orderLimits, reviewReplyState, reviewRow, shopBoard, storeLabels, violationRead} from './web-metrics.js';
import {pages, pageUrl, listSizes, regionName, shopName, appealFilterLabel, appealOptions, latestViolation, isSevere,
  punishments, matchesPenalty, violationReasons, knownAppeal, severityKnown,customerUnreadCount} from './web-filters.js';
import {penaltyOrder,violationCategory,violationTypeText} from './web-violation-groups.js';
import {when, whenWithSeconds, label, badge, shopButton, shopCell, table, sortButton, pageButtons} from './web-table.js';
import {shopPicker} from './web-shop-picker.js';
import {csvButton} from './web-csv.js';
import {financePage} from './web-finance.js';
import {depositRow, denomination, currencyName, money} from './web-money.js';
import {overview,reviewOverview,tile} from './web-overview.js';
import {deadlineStamp, deadlineText} from './web-charts.js';
import {firstUse} from './web-shell.js';
import {introduction} from './web-intro.js';
export {when};
const link = (page, params = {}) => e(pageUrl(page,params));
const display = n => e(n ?? '—');

const coverage = (stores, type) => stores.filter(s => Array.isArray(s.snapshot?.[type]?.records)).length;
const countOf = (stores, count, now, check=completeViolations) => count || (stores.length && stores.every(s=>check(s,now)) ? 0 : null);
const eligible = stores => stores.filter(shop => !shop.ignored && !shop.shelved);

function metricsBar(scope) {
  const {view:v,allMetrics:m}=scope;
  const health=v.page==='health';
  const stores=health ? scope.stores : scope.active;
  const emptyDemo=scope.demo && !stores.length;
  const value=n=>emptyDemo?0:n;
  const source = eligible(stores);
  // A group of stores with severe tickets can also have ordinary tickets.
  // Carry the store constraints separately from the destination record filter.
  const sites={shop:v.shop,region:v.region,status:v.status,unreplied:v.unreplied,storeKind:health?v.kind:v.storeKind};
  const shopFilters={...sites,keyword:v.keyword,shelved:scope.history?'1':v.shelved};
  const toViolations={...sites,storeQuery:health?v.keyword:v.storeQuery};
  const due = n => link('violations', {...toViolations, dueDays:n, sort:'deadline'});
  const actionable=n=>countOf(source,n,scope.now,appealCoverage);
  const n3 = actionable(m.due3.length);
  const {unread,rate}=reviewOverview(scope);
  const confirmed=n=>countOf(stores,n,scope.now);
  const total = confirmed(m.violations.length);
  const incomplete = source.some(shop => !appealCoverage(shop,scope.now));
  const violationMetrics = () =>
    tile('违规记录',value(total),(health?'已读':'在用店铺')+' · 覆盖 '+coverage(stores,'violations')+' 家',
      link('violations',toViolations),'violations','warning') +
    tile('待处理违规',value(actionable(m.pending.length)),
      incomplete ? '部分记录或申诉状态待核对' : '可申诉且未过期，不含申诉中',
      link('violations',{...toViolations,appeal:'pending'}),'pending','danger') +
    tile('严重违规',value(countOf(stores,m.violations.filter(row=>isSevere(row.record)).length,scope.now,severityKnown)),'已读记录',
      link('violations',{...toViolations,kind:'severe'}),'violations','danger') +
    tile('临期申诉',value(n3),'可申诉且 3 天内截止',due(3),'deadline','danger',3);
  let html;
  if (v.page === 'shops') {
    const b=shopBoard(scope.shops,scope.demo,scope.now);
    html=tile('在用店铺',b.active,'已绑定 '+scope.shops.length+' 家 · 搁置 '+b.shelved+' 家','','shops')+
      tile('链接总数',b.links.total,'已读 '+b.links.known+' 家','','products','neutral')+
      tile('有同步记录',b.synced,'已读违规或评价 '+m.withHealth+' 家 · 仅在用','','sync','neutral')+
      tile('需关注店铺',b.attention,'限单提示、二审或封店',
        link('shops',{...shopFilters,tag:'attention'}),'violations','warning');
  } else if(v.page==='violations') {
    html=violationMetrics();
  } else {
    html=violationMetrics()+tile('未回复差评',value(unread),'近 30 天可回复 · 差评率 '+(rate||'—'),
      link('health',{...v,index:1,unreplied:1}),'reviews','warning')+
      tile('已封店',value(m.closed || (stores.length && stores.every(s=>operatingStatus(s)===2)?0:null)),'按经营状态',
        link('shops',{...shopFilters,tag:'banned'}),'closed','danger');
  }
  const title=health?(scope.history?'搁置店铺历史记录':'当前店铺范围概况'):v.page==='shops'?'全部店铺概况':'全部店铺违规概况';
  return `<section class="overview-cards ops-metrics metrics-${v.page}" aria-label="${title}">${html}</section>`;
}

function groupTabs({view:v,metrics:m,allMetrics,healthGroups,active,stores,now}) {
  if(!['health','violations'].includes(v.page)) return '';
  const health=v.page==='health';
  const tab=(key,text,value,pressed)=>`<button type="button" data-quick-filter="${key}" value="${value}" aria-pressed="${pressed}">${text}</button>`;
  const all=health?healthGroups.all:countOf(active,allMetrics.violations.length,now);
  const severe=health?healthGroups.severe:countOf(active,allMetrics.violations.filter(row=>isSevere(row.record)).length,now,severityKnown);
  const due=`<label class="web-check"><input type="checkbox" data-only-due ${v.dueDays||v.dueSoon?'checked':''}>
    ${v.dueDays?'只看 '+e(v.dueDays)+' 天内要截止的':'只看临期'}</label>`;
  const alternate=v.dueDays==='30'?tab('dueDays','只看临期','3',false):
    tab('dueDays','30 天内到期 '+display(countOf(eligible(stores),m.due30.length,now,appealCoverage)),'30',false);
  return `<div class="operations-controls web-shelf-tabs" role="group" aria-label="快捷筛选">
    ${tab('kind',(health?'全部店铺 ':'全部 ')+display(all),'',!v.kind)}
    ${tab('kind',(health?'有严重违规 ':'严重违规 ')+display(severe),'severe',v.kind==='severe')}
    ${health?'':due+alternate}</div>`;
}

function filters(scope) {
  const {view:v, shops, active, metrics, demo}=scope;
  const isRecord = v.page === 'violations';
  const select = (name, title, choices) => {
    const options = new Map(choices);
    if (v[name] && !options.has(v[name])) options.set(v[name], '当前条件已不可用');
    return `<select name="${name}" aria-label="${title}"><option value="">${title}</option>${Array.from(options, ([key,text]) =>
      `<option value="${e(key)}" ${v[name] === key ? 'selected' : ''}>${e(text)}</option>`).join('')}</select>`;
  };
  const shopSelect = () => shopPicker(shops,v.shop);
  const terms = values => values.filter(Boolean).map(value => [value,value]);
  const searchLabel = isRecord ? '类型、原因、店名、备注、店铺 ID、商品 ID 或记录 ID' : '备注、店名、店码、站点或 ID';
  const placeholder = isRecord ? '类型/原因/店名/备注/ID' : '备注/店名/店码/站点/ID';
  const chosen = v.page==='shops' && v.shop && shops.find(shop=>shop.key===v.shop);
  const pin=chosen?`<label class="web-check web-pinned"><input type="checkbox" checked data-shop-pin>只看 ${e(shopName(chosen))} · ${e(chosen.region)}</label>`:'';
  const status = select('status','违规与差评同步',Object.entries(states));
  // The demo lists the seven countries with tickets. Keep every authorized
  // site in the account picker even if its snapshot is missing or empty.
  const regionSites = v.page==='shops' ? shops.filter(s=>!!s.shelved===(v.shelved==='1'))
    .sort((a,b)=>String(a.region).localeCompare(String(b.region))) :
    demo && isRecord ? shops.filter(s=>s.snapshot?.violations?.records?.length)
    .sort((a,b)=>a.region.localeCompare(b.region)) : shops;
  const regions = select('region',isRecord||v.page==='shops'?'全部国家':'全部站点',regionSites.map(s => [s.region,regionName(s)+' · '+s.region]));
  const search=`<input type="search" name="keyword" placeholder="${placeholder}" aria-label="${searchLabel}" title="${searchLabel}" value="${e(v.keyword)}">`;
  const actions='<div class="web-filter-actions"><button type="submit" class="primary">筛选</button><button type="button" data-ops-reset>重置</button></div>';
  if(v.page==='health'){
    const activeCount=[v.keyword,v.region,v.status].filter(Boolean).length;
    const expanded=scope.healthMore??(activeCount>0);
    const sort=select('sort','健康分从高到低',[['health_asc','健康分从低到高'],
      ['health','健康分按表头'],['violations','按违规数'],['reviews','按差评数'],['latest','按最近违规']]);
    return `<form data-ops-filter-form class="web-filters web-health-controls">
      <div class="web-health-main">${groupTabs(scope)}
        <label class="web-check"><input type="checkbox" value="1" name="unreplied" ${v.unreplied==='1'?'checked':''}>只看有待回复差评的店</label>
        ${shopSelect()}
        <button type="button" data-health-more aria-controls="health-options" aria-expanded="${expanded}">更多筛选${activeCount?' ('+activeCount+')':''}</button>
      </div>
      <div class="ops-filters" id="health-options"${expanded?'':' hidden'}>
        ${search}${regions}${status}${sort}${select('kind','全部店铺',[['severe','有严重违规的店'],['low','泰国站 AHR 低于 200']])}${actions}
      </div>
    </form>`;
  }
  let extra = '';
  if (v.page === 'shops') {
    const tagged=hasOperatingLabels(v.shelved?shops:active);
    extra = select('tag','全部标签',[...(scope.customer&&!v.shelved?[['customer_unread','有未读客户消息']]:[]),['normal','正常经营'],
      ...(tagged?[['graduated','已出村'],['novice','未出村']]:[]),['order_limited',tagged?'限单':'每日上限或限单记录'],
      ...(!demo && tagged?[['limit_records','每日上限或限单记录']]:[]),
      ['second_review','二审提示'],['banned','封店'],...(demo?[['accu','ACCU']]:[]),['attention','需关注']])+
      status+select('sync','最近同步',[['stale','超过 30 天没更新'],['never','还没同步过']]);
  }
  if (isRecord) {
    const appeals = [['pending','待处理'], ...terms(appealOptions)];
    for (const {record} of metrics.violations) {
      const value = appealFilterLabel(record);
      if (value !== '—') appeals.push([value,value]);
    }
    const penalties=[...penaltyOrder];
    // An older chart may have linked here with a literal description.
    if(v.punishment && !penalties.includes(v.punishment) &&
        metrics.violations.some(({record})=>matchesPenalty(record,v.punishment)))penalties.push(v.punishment);
    const deadlines=[...new Set(['3','30',v.dueDays].filter(Boolean))].map(n=>[n,n+' 天内截止']);
    extra = shopSelect() + select('period','全部时间',['7','30','90'].map(n=>[n,'近 '+n+' 天'])) +
      select('appeal','全部申诉状态',appeals) + select('punishment','全部处罚类型',terms(penalties)) +
      select('reason','全部违规原因',violationReasons(metrics.violations)) + select('dueDays','全部申诉期限',deadlines) +
      select('sort','违规时间从新到旧',[['deadline',v.sort==='deadline' && v.direction==='desc'?'申诉截止从远到近':'申诉截止从近到远'],
        ['created',v.sort==='created' && v.direction==='asc'?'违规时间从旧到新':'按违规时间']]);
  }
  if (isRecord) extra += select('kind','全部违规',[['severe','严重违规']]);
  return `<form data-ops-filter-form class="ops-filters web-filters">
    ${pin}${search}${regions}${v.page==='shops'?'':status}${extra}${actions}
  </form>`;
}

const extraReadings=[['score','健康分'],['stats','商责差评率']];
function stateBadge(shop) {
  const state = shopState(shop);
  const warnings = extraReadings.filter(([field]) => ['failed','partial'].includes(shop.snapshot?.[field]?.attempt));
  return `<span class="ops-state" data-state="${state}">${states[state]}</span>
    ${warnings.map(([field,title])=>`<small class="ops-warning">${title} · ${sectionStatus(shop.snapshot[field],when)}</small>`).join('')}`;
}
// Keep failures visible when the six diagnostic columns are collapsed.
function compactStatus(shop) {
  const state=shopState(shop);
  const failed=[],partial=[];
  for(const [field,name] of [['violations','违规'],['reviews','差评'],...extraReadings]){
    const attempt=shop.snapshot?.[field]?.attempt;
    if(attempt==='failed')failed.push(name);
    if(attempt==='partial')partial.push(name);
  }
  if(shop.summary?.growth?.failedAt)failed.push('成长');
  if(shop.summary?.violations?.failedAt)failed.push('限单记录');
  const warning=failed.length || partial.length;
  const notes=[
    state!=='ready' && (state!=='partial' || !warning) && states[state],
    failed.length && failed.join('、')+'读取失败',
    partial.length && partial.join('、')+'读取不完整'
  ].filter(Boolean);
  return notes.length?`<small class="web-short-status${warning || state==='partial'?' ops-warning':''}">${notes.join(' · ')}</small>`:'';
}
function syncLabel(shop,now) {
  const {latest,product,metrics} = shopSyncTimes(shop);
  const time = healthSyncTime(latest,now);
  const exact = value => value ? whenWithSeconds(value) : '未同步';
  const tip = ['北京时间','最近同步：'+exact(latest),'商品同步：'+exact(product),
    '指标同步：'+exact(metrics)].join('\n');
  const label = time ? `<time datetime="${time.iso}">${time.relative}</time>` : '未同步';
  return `<span tabindex="0" data-sync-tip="${e(tip)}">${label}</span>`;
}
function shelfTabs({view,metrics,shops,allMetrics}) {
  const current = view.shelved === '1';
  return `<div class="operations-controls web-shelf-tabs" role="group" aria-label="店铺使用状态">
    <button type="button" data-shelf-tab="" aria-pressed="${!current}">在用店铺${current?'':' ('+metrics.active+')'}</button>
    <button type="button" data-shelf-tab="1" aria-pressed="${current}">已搁置 (${shops.length - allMetrics.active})</button></div>`;
}
function shelfControl(shop, target) {
  if (!target) return '<small>授权待核对</small>';
  const action = shop.shelved ? '还原' : '搁置';
  return `<button type="button" aria-haspopup="dialog" aria-label="${action} ${e(label(shop))}" data-shelf-site="${e(shop.key)}">${action}</button>
    ${target.sites.length > 1 ? `<small>涉及 ${target.sites.length} 个站点</small>` : ''}`;
}

function storeAction(shop,scope,targets) {
  if(!scope.demo)return shelfControl(shop,targets?.get(shop.key));
  const action=shop.shelved?'还原':'搁置';
  return `<button type="button" aria-haspopup="dialog" data-demo-shelf aria-label="${action}店铺 ${e(label(shop))}">${action}</button>`;
}

function linkOverview(rows) {
  const {total, known, retained} = linkTotals(rows);
  return `<span class="web-links-total">商品链接 <b>${display(total)}</b> · 本列表覆盖 ${known} / ${rows.length} 家${retained ? ' · '+retained+' 家沿用上次' : ''}</span>`;
}
function readWarning(entry, previous = entry?.observedAt, failure = '') {
  if (entry?.failedAt) {
    return `<small class="ops-warning" title="${when(entry.failedAt)}">${failure||'读取失败'}${previous ? ' · 沿用上次' : ''}</small>`;
  }
  return '';
}
function currentQuota(shop) {
  const entry=shop.summary?.growth;
  if(![2,4].includes(entry?.value?.novice_status) || entry.failedAt ||
      entry.fieldObservedAt?.novice_status || entry.fieldObservedAt?.order_limit)return null;
  return orderLimits(shop).quota;
}
function growthInfo(shop) {
  const {growth,violations} = shop.summary || {};
  const novice = growth?.value?.novice_status;
  const {quota,hasRecord} = orderLimits(shop);
  const old = key => growth?.fieldObservedAt?.[key] ? '（上次）' : '';
  const limit = quota !== null && currentQuota(shop)===null ? '每日上限 '+quota+' 单' :
    growth?.value?.order_limit === -1 && novice!==4 ? '上限代码 -1 待核' : hasRecord ? '' : '—';
  return `<td>${limit}${old('order_limit')}
    ${Number.isSafeInteger(novice) && (![2,4].includes(novice) || old('novice_status') || growth.failedAt) ? '<small>新手期代码 '+novice+old('novice_status')+'</small>' : ''}
    ${hasRecord ? '<small class="ops-warning">有限单记录</small>' : ''}
    ${readWarning(growth)}${violations?.failedAt ? '<small class="ops-warning">限单记录读取失败</small>' : ''}</td>`;
}
function shopBadge(label,tone,detail) {
  const pill=badge(label,tone);
  return detail ? `<span tabindex="0" data-shop-tip="${e(detail)}">${pill}</span>` : pill;
}
function operatingBadges(shop,tags) {
  const shelf=shop.shelved && Number.isSafeInteger(shop.shelvedAt) && shop.shelvedAt>0
    ? whenWithSeconds(shop.shelvedAt) : '—';
  const cases=tags.cases?.map(row=>row.record_id+' · '+appealFilterLabel(row)) || [];
  const quota=currentQuota(shop);
  const limits=[];
  if(quota!==null)limits.push('成长额度 · 每日上限 '+quota+' 单');
  return [
    shop.shelved ? shopBadge('已搁置','neutral',shelf!=='—'?'搁置于 '+shelf+'（北京时间）':'') : '',
    tags.novice===true?badge('未出村','warning'):tags.novice===false?badge('已出村','good'):'',
    tags.second ? shopBadge('二审提示','danger',cases.join('\n')) : '',
    limits.length ? shopBadge('每日上限 '+quota,'neutral',limits.join('\n')) : '',
    tags.limited ? shopBadge('限单记录','warning',tags.cases.filter(r=>r.order_limited===true).map(r=>r.record_id+' · '+appealFilterLabel(r)).join('\n')) : '',
    tags.banned ? badge('封店','danger') : '',
    tags.accu ? badge('ACCU','info') : ''
  ].join('');
}
function shopIndicators(shop,demo,now) {
  const {count,identity,sps} = shop.summary || {};
  const score = sps?.value?.sps_score;
  const state = operatingStatus(shop);
  const tags=storeLabels(shop,demo,now);
  const status = tags.normal===true?'<span class="web-store-normal">正常</span>':
    state===2 && tags.novice===null && !tags.attention?'营业中':state!==2 && state!==3?'—':'';
  const badges=operatingBadges(shop,tags);
  const rating = Number.isFinite(score) && score >= 0 && score <= 5 ? score : null;
  const tone=rating===null?'':rating<=3.5?'danger':rating>=4.5?'good':'';
  return `<td><div class="web-store-badges">${status}${badges}</div>
      ${identity?.fieldObservedAt?.shop_status && state === identity.value?.shop_status ? '<small>沿用上次</small>' : ''}${readWarning(identity)}</td>
    <td>${display(linkCount(shop))}${readWarning(count)}</td>
    <td${tone?' data-sps="'+tone+'"':''}>${display(rating)}${score === null ? '<small>暂无评分</small>' : ''}${readWarning(sps)}</td>`;
}
function balanceCell(shop) {
  const {entry,balance,currency,depositNote,failure}=depositRow(shop);
  if(depositNote)return `<td><small>${depositNote}</small></td>`;
  const amount=balance!=null && currency?money(balance,denomination(currency))+' '+currencyName(currency):'—';
  const tip=entry?.value && entry.observedAt ? '可用余额 · '+whenWithSeconds(entry.observedAt)+'（北京时间）' :
    entry?.failedAt?failure||'保证金读取失败':'保证金尚未同步';
  return `<td><a href="${link('deposits',{shop:shop.key,withdraw:'all'})}" data-money-tip="${e(tip)}">${e(amount)}</a>${readWarning(entry,entry?.observedAt,failure)}</td>`;
}
function header(scope,cols,base='') {
  let {sort,direction}=scope.view;
  if (sort==='health_asc') {sort='health';direction='asc';}
  if (sort==='deadline' && !direction) direction='asc';
  const group=scope.view.page==='violations'?'violations':'list';
  return cols.map(v=>Array.isArray(v)?sortButton(v[0],v[1],sort||base,direction,group):v);
}
function scoreCell(shop,empty='—') {
  const score = healthScore(shop);
  const summary = shop.summary?.health;
  const warning = summary?.failedAt >= (score?.observedAt || 0) ? readWarning(summary,score?.observedAt) : '';
  return `<td><b>${display(score?.value??empty)}</b>${warning}</td>`;
}
export function customerCell(shop,customer){
  const item=shop.customerUnread;
  const count=customerUnreadCount(shop,customer);
  if(count!==null)return (count?badge(String(count),'warning'):'0')+'<small>'+when(item.observedAt)+'</small>';
  const reason=customer.offline?'更新中断':!item?'待同步':item.status==='ok'&&item.expiresAt<=customer.now?'已过期':({
    login:'需登录商家后台',denied:'查看权限不足',limited:'平台限流',blocked:'需人工验证',failed:'读取失败',
    unknown:'统计范围未确认',stale:'已过期'
  })[item.status]||(item.scope==='unknown'?'统计范围未确认':'待更新');
  const last=item?.scope==='shop'&&Number.isSafeInteger(item.count)&&item.count>=0&&item.observedAt>0&&item.observedAt<=customer.now
    ?'<small>上次成功 '+item.count+' · '+when(item.observedAt)+'</small>':'';
  return '— <small class="ops-warning">'+reason+'</small>'+last;
}

function shopsTable(scope, targets) {
  const management = scope.view.page === 'shops';
  const customer=management&&!scope.view.shelved&&scope.customer;
  const extra=['违规记录','已读差评','违规最近同步','差评最近同步','违规与差评同步'];
  const head = management?['店铺','状态',['links','链接数量'],['sps','SPS'],['health','健康分'],['sync','最近同步'],
    ['deposit','保证金'],...(customer?['客户消息未读']:[]),'成长与限单',...extra,'操作']:['店铺 / 站点','健康分',...extra];
  const rows = scope.visible.map(shop=>{
    const violations=violationRead(shop),reviews=shop.snapshot?.reviews;
    const edit=management && (scope.demo||targets?.has(shop.key)) && shop.sellerId
      ? `<button type="button" data-remark-site="${e(shop.key)}" aria-haspopup="dialog" title="编辑店铺备注"
          aria-label="编辑店铺备注 ${e(label(shop))}">${navIcon('edit',16)}</button>`:'';
    return `<tr><td>${shopCell(shop,{edit,management})}</td>
      ${management ? shopIndicators(shop,scope.demo,scope.now) : ''}
      ${scoreCell(shop)}
      ${management ? '<td>'+syncLabel(shop,scope.now)+compactStatus(shop)+'</td>'+balanceCell(shop) : ''}
      ${customer?`<td data-customer-site="${e(shop.key)}">${customerCell(shop,customer)}</td>`:''}
      ${management?growthInfo(shop):''}
      <td>${recordCount(violations)}</td>
      <td>${display(reviews?.records?.length)}</td>
      <td>${sectionStatus(violations,when)}</td><td>${sectionStatus(reviews,when)}</td><td>${stateBadge(shop)}</td>
      ${management?'<td>'+storeAction(shop,scope,targets)+'</td>':''}</tr>`;
  });
  return table(header(scope,head),rows,'店铺与同步状态','web-records');
}

function violationSummary(violations,urgent,complete,pending) {
  const records = violations?.records;
  if (!records?.length) return '';
  const severe = records.filter(isSevere).length;
  const parts = [];
  if (severe) parts.push(badge('严重 ' + severe,'danger'));
  if (pending) parts.push(badge((complete ? '待处理 ' : '已知待处理 ') + pending,'warning'));
  else if (complete) parts.push('无待处理');
  if(urgent)parts.push(urgent);
  return parts.length ? '<small class="web-health-badges">' + parts.join(' ') + '</small>' : '';
}

function healthTable(scope) {
  return table(header(scope,['店铺','国家',['health','健康分'],['violations','违规'],['reviews','差评（近 30 天）'],['latest','最近违规'],'操作'],'health'), scope.visible.map(shop=>{
    const violations=violationRead(shop);
    const list = scope.byStore.get(shop.key);
    const count = list.reviews.length || (reviewReplyState(shop,scope.now)==='none' ? 0 : null);
    const row = reviewRow(shop,count,scope.demo);
    const due = scope.metrics.due3.filter(row=>row.shop===shop).length;
    const urgent=due?`<a class="web-urgent" href="${link('violations',{shop:shop.key,dueDays:3,sort:'deadline'})}">${badge('临期申诉 '+due,'danger')}</a>`:'';
    const synced=lastHealthSync(shop);
    const rateLabel=row.source==='商责差评率'?'商责差评率':row.source==='普通差评率'?'普通差评率':'差评率';
    const tickets=recordCount(violations);
    return `<tr><td><div class="web-health-store">${shopCell(shop)}${operatingStatus(shop)===3?badge('已封店','danger'):''}
        <small>${synced?'同步于 '+when(synced):'未同步'}</small></div></td>
      <td>${e(regionName(shop))}</td>${scoreCell(shop,scope.demo?'暂无':'—')}
      <td><a href="${link('violations',{shop:shop.key})}">${tickets}${tickets==='—'?'':' 条'}</a>${violationSummary(violations,urgent,!shop.ignored&&!shop.shelved&&appealCoverage(shop,scope.now),scope.metrics.pending.filter(row=>row.shop===shop).length)}</td>
      <td><button type="button" class="web-text" data-shop-reviews="${e(shop.key)}" title="差评数 / 最近完整同步的评价数">${display(count)} / ${display(row.total)}</button>
        <small${row.source?` title="${e(row.source)}"`:''}>${rateLabel} ${e(row.rate??'—')}${list.unreplied.length?' · 待回复 '+list.unreplied.length:''}</small>
        ${row.staleCount||row.staleRate?`<small class="ops-warning">${[row.staleCount&&'评价数',row.staleRate&&'商责差评率'].filter(Boolean).join('、')}沿用上次数据</small>`:''}</td>
      <td>${whenWithSeconds(latestViolation(shop))}</td>
      <td><button type="button" aria-haspopup="dialog" aria-label="查看${e(label(shop))}的违规和差评详情" data-ops-health="${e(shop.key)}">详情</button></td></tr>`;
  }),'健康与评价','web-records');
}

function penaltyCell(record) {
  const labels=punishments(record);
  if (!labels.length) return '—';
  return `<button type="button" data-penalty-tip="${e(record.punishment)}" aria-label="${e('处罚原文，'+record.punishment)}">
    ${labels.map(t=>`<span class="web-pill">${e(t)}</span>`).join('')}</button>`;
}
function appealCell(record) {
  const label=appealFilterLabel(record);
  if(label==='申诉失败（可再申诉）')return '申诉失败<small>可以再次申诉</small>';
  if(label==='申诉失败（不可再申诉）')return '申诉失败<small>无法再次申诉</small>';
  return e(label);
}
function deadlineCell(record,{now,demo}) {
  const stamp=deadlineStamp(record,demo);
  if(stamp==='—')return stamp;
  return `<time title="${stamp}" aria-label="${stamp}">${stamp.slice(0,10)}</time><small>${deadlineText(record,now,{wholeDays:true})}</small>`;
}
function violationTable(scope) {
  const urgent = new Set(scope.metrics.due3.map(row => row.record));
  return table(header(scope,[['created','违规时间'],'店铺','违规类型与原因','处罚','申诉状态',['deadline','申诉截止'],'操作'],'created'),scope.visible.map(({shop,record:r})=>
    `<tr><td>${when(r.create_time)}</td><td>${shopButton(shop)}<small>${e(regionName(shop))}</small></td>
      <td class="web-reason"><b class="web-pill" data-tone="${isSevere(r)?'danger':'info'}">${e(violationCategory(r))}</b>${violationTypeText(r)?` <span>${e(violationTypeText(r))}</span>`:''}<small>${e(r.reason || '—')}</small></td>
      <td class="web-penalty">${penaltyCell(r)}</td><td>${appealCell(r)}</td>
      <td class="${urgent.has(r) ? 'web-urgent' : ''}">${deadlineCell(r,scope)}</td>
      <td><button type="button" aria-haspopup="dialog" data-ops-record="${e(r.record_id)}" data-ops-store="${e(shop.key)}">查看详情</button></td></tr>`),'违规记录','web-records');
}
function footer(scope,summary='') {
  const {view:v,total,pageCount,size,demo}=scope;
  const unit = v.page === 'violations' ? '条' : '家';
  const csv=demo?'<button type="button" data-violation-export aria-haspopup="dialog">导出 CSV</button>':
    csvButton(scope)||'<button type="button" disabled>导出 CSV</button> 导出范围待核实';
  const picker = v.page==='home'?'':`<select name="size" aria-label="每页条数" data-list-size>
    ${listSizes.map(n=>`<option value="${n}" ${n===size?'selected':''}>${n} ${unit}/页</option>`).join('')}</select>`;
  const buttons=picker?pageButtons(v.index,pageCount):`<button type="button" data-page-prev ${v.index<=1?'disabled':''}>上一页</button>${v.index} / ${pageCount}
    <button type="button" data-page-next ${v.index>=pageCount?'disabled':''}>下一页</button>`;
  return `<footer class="web-pages">
    ${summary}
    ${v.page === 'violations' ? '<span>'+csv+'</span>' : ''}
    <span>共 ${total} ${unit}${picker?'':' · '+size+' '+unit+'/页'}</span>${buttons}${picker}</footer>`;
}

function emptyShopList(scope) {
  const {view,shops,stores,matched,now}=scope;
  if(view.shop&&!shops.some(s=>s.key===view.shop))return '该店铺已不在当前范围内。';
  if(view.page==='shops'&&view.shelved){
    if(shops.some(s=>s.shelved))return '没有符合筛选条件的已搁置店铺，请调整筛选条件。';
    return '还没有已搁置的店铺。在「在用店铺」中搁置后，可在这里查看和还原。';
  }
  if(view.page==='shops'&&view.tag==='customer_unread')return scope.customer.offline?'客户消息更新中断，正在等待重连。':'当前筛选范围内暂无已核实的未读客户消息。';
  if(view.page==='shops'&&stores.length)return '当前范围内的店铺均已搁置。';
  if(view.page==='violations')return '已读取的数据中暂无符合条件的记录。';
  if(view.page==='health'&&scope.demo)return '没有符合条件的店铺。换个筛选条件试试。';
  if(view.page==='health'&&view.unreplied==='1'&&view.kind!=='severe') {
    const sources=matched.filter(shop=>!shop.shelved&&!shop.ignored);
    if(sources.length) {
      const states=sources.map(shop=>reviewReplyState(shop,now));
      if(states.every(s=>s==='none'))return '近 30 天没有差评。';
      if(states.every(s=>s==='none'||s==='replied'))return '差评都回复过了。取消「只看有待回复差评的店」可查看其他店铺。';
      if(states.every(s=>s==='missing'))return '尚无可查看的同步记录。';
      if(states.every(s=>['none','blocked','replied'].includes(s)))return '未回复的差评目前均不可回复。';
      return '暂时无法确认是否还有未回复的差评。请核对最近同步情况。';
    }
  }
  return '没有符合条件的店铺，请重置筛选。';
}

export function list(scope, targets) {
  const {view:v, metrics:m, stores, total} = scope;
  const health = v.page === 'health', violations = v.page === 'violations';
  const header = {home:'店铺概览',shops:'已绑定店铺',health:'按店铺查看',violations:'违规明细'}[v.page];
  const notes = [];
  if (!health && v.unreplied === '1') notes.push('只看有待回复差评的店');
  if (v.storeQuery) notes.push('店铺搜索「'+v.storeQuery+'」');
  if (v.storeKind === 'severe') notes.push('只看有严重违规的店');
  if (v.dueDays) notes.push('可申诉且 '+v.dueDays+' 天内截止'+(v.sort==='deadline' && v.direction!=='desc'?'，按截止时间从近到远排列':''));
  if (violations) notes.push('顶部四项和全部、严重违规按全部在用店铺统计。筛选条件只影响明细');
  if (scope.history) notes.push('该店已搁置，当前查看历史记录，不计入在用店铺统计');
  if (v.appeal === 'pending' && m.violations.some(({record}) => !knownAppeal(record))) {
    notes.push('待处理只列出仍可发起申诉且未截止的记录，申诉中和其他记录可在全部申诉状态下查看');
  }
  if (v.sync) notes.push(v.sync==='stale'?'只看超过 30 天没更新的店铺':'只看还没同步过的店铺');
  if (v.tag === 'order_limited' || v.tag === 'limit_records') notes.push(
    v.tag==='order_limited' && hasOperatingLabels(v.shelved?scope.shops:scope.active) ? '仅列出未忽略且有限单提示的店铺。每日上限与限单标签分开显示' :
      '仅列出未忽略且有每日上限或限单记录的店铺。历史记录不能确认当前仍在限单');
  if (!scope.demo && ['normal','second_review'].includes(v.tag)) notes.push('仅列出已确认的店铺。二审提示按本站点的关联审核记录判断');
  if (v.sort==='deposit') notes.push('保证金按原币数值排序，不代表折算金额');
  if (v.page === 'home') {
    const source = eligible(stores);
    notes.push('申诉待办可核实 '+source.filter(s=>appealCoverage(s,scope.now)).length+' 家，差评待办可核实 '+source.filter(s=>!['missing','unknown'].includes(reviewReplyState(s,scope.now))).length+' 家');
  }
  // Product-page metrics can supply a score before either detail list has
  // been read. Count actual scores (including 0) separately on the same scope.
  const listed = v.page==='shops' ? scope.rows : stores;
  const withScore = listed.filter(shop => Number.isFinite(healthScore(shop)?.value)).length;
  const withHealth = v.page==='shops' ? listed.filter(hasHealthRecords).length : m.withHealth;
  const partial = listed.some(shop => ['reviews','violations'].some(t=>{
    const section = shop.snapshot?.[t];
    return section?.complete === false || ['failed','partial'].includes(section?.attempt);
  }));
  const management=v.page==='shops';
  const detailSwitch=management?`<label class="web-check web-store-switch"><input type="checkbox" data-store-details${scope.storeDetails?' checked':''}>显示成长和同步明细</label>`:'';
  const summary=`<span>${listed.length} 家${v.shelved || scope.history?'已搁置':'已绑定'} · ${withScore} 家有健康分 · ${withHealth} 家已读违规或评价</span>`;
  const toolbar=management?
    `<div class="web-store-toolbar"><div class="web-store-options">${shelfTabs(scope)}${detailSwitch}</div>${filters(scope)}</div>`:
    health?filters(scope):`<div class="ops-section-head"><div class="ops-heading"><h3>${header}</h3>${summary}</div>
      ${v.page==='home'?'<a href="/tk/shops">店铺管理 →</a>':groupTabs(scope)}</div>${filters(scope)}`;
  const coverageNote=management||health?`<div class="web-store-coverage">${summary}${management?linkOverview(scope.rows):''}</div>`:'';
  return `<section class="ops-panel web-list${management?' web-store-list':health?' web-health-list':''}" aria-label="${header}">
    ${toolbar}
    ${notes.length ? `<p class="ops-foot">${e(notes.join('。'))}。</p>` : ''}
    ${partial?'<p class="ops-notice">部分数据读取失败或不完整，已保留上次可用记录。请核对各店同步时间。</p>':''}
    <div class="${v.page==='home'?'web-overview-table':'web-paged-table'}">
      ${total ? violations ? violationTable(scope) : health ? healthTable(scope) : shopsTable(scope, targets) :
        `<p class="ops-empty" role="status">${emptyShopList(scope)}</p>`}
      ${footer(scope,coverageNote)}
    </div>
  </section>`;
}
function healthHelp(scope) {
  const v=scope.view;
  const order=!v.sort?'按健康分从高到低排列。':v.sort==='health_asc'?'按健康分从低到高排列，未同步的店铺排在最后。':'';
  const help=v.unreplied==='1'?'只看近 30 天有未回复且可回复差评的店，点「详情」查看评价。':order+'点数字查看明细，点店名查看其他记录。';
  const rate=scope.demo?'顶部差评率按所选店铺汇总，表内显示各店演示值。':'待办只计可回复的差评。顶部差评率按一至二星评价数除以评价总数计算，表内优先显示平台商责差评率。';
  return `<p class="web-store-about">${help}${rate}</p>`;
}
import {productMarkup} from './web-products.js';
import {restrictedPages} from './web-filters.js';
import {icon as navIcon} from './web-shell.js';
import {selectionMarkup} from './web-selection.js';
import {adsMarkup} from './web-ads.js';

function restrictedPage(view,guest,publishingSample,advertisingSample,adDetached) {
  const {page}=view;
  const content=guest?`${page==='selection'?'<p class="ops-foot">登录后可筛选当前账号的自备选品清单，查看已提供的货源报价。</p>':''}
    <section class="ops-panel web-auth-required">${navIcon(page,30)}
      <h3>请先登录</h3><p>登录星轨后可查看此页面。</p>
      <button type="button" class="primary" data-login>立即登录</button>
    </section>`:page==='selection'?selectionMarkup():adsMarkup(view,publishingSample,advertisingSample,adDetached);
  return `<div class="operations-results"><div class="web-title"><h2 tabindex="-1">${pages[page]}</h2></div>${content}</div>`;
}
export function renderWebsite(scope,{demo,empty,targets,guest=false,hasPluginSite=false,publishingSample=false,advertisingSample=false,adDetached=false}) {
  const page = scope.view.page;
  if(restrictedPages.has(page))return restrictedPage(scope.view,guest,publishingSample,advertisingSample,adDetached);
  if(page==='intro')return `<div class="operations-results intro-page">
    ${introduction(guest)}
    ${empty ? firstUse(demo,guest,hasPluginSite) : ''}
  </div>`;
  return `<div class="operations-results">
    ${empty ? firstUse(demo,guest,hasPluginSite) : ''}
    <div class="web-title"><h2 tabindex="-1">${page==='products'&&scope.view.tab==='all'?'店铺商品':pages[page]}</h2>${demo?'<span>演示数据</span>':''}
      ${page==='shops'&&scope.shops.length?'<p class="web-store-about">点击店名可查看各项记录。顶部四项按在用店铺统计。搁置后保留绑定和历史，暂停自动同步，可在「已搁置」中还原。</p>':''}
      ${page==='health'&&scope.shops.length?healthHelp(scope):''}
      ${scope.view.shop ? '<a href="/tk/shops" data-ops-all>返回店铺列表</a>' : ''}</div>
    ${empty && !scope.shops.length ? '' : ['products','keywords','penalty-library'].includes(page)?productMarkup(scope):['deposits','funds'].includes(page) && scope.shops.length ? financePage(scope) :
      scope.shops.length ? (page==='home' ? overview(scope) : metricsBar(scope)) +
      list(scope, page === 'shops' && !demo && !empty ? targets : null) +
      '<p class="ops-foot">时间均为北京时间。忽略健康提醒不影响保证金补缴。未确认的数值显示 —，未更新的店铺保留上次数据。</p>' : ''}
  </div>`;
}
