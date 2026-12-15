import {operationsEscape as e, sectionStatus, recordCount, shopState, states} from '../src/operations-ui.js';
import {operationsTimestamp} from '../src/operations-model.js';
import {healthSyncTime} from '../src/shop-health-model.js';
import {healthScore, lastHealthSync, lastSync, linkCount, linkTotals, operatingStatus, orderLimits} from './web-metrics.js';
import {pages, pathFor, pageUrl, pageSize, shopName, officialName, shopCode, regionName, appealLabel, appealOptions, latestViolation, isPending, isSevere} from './web-filters.js';

const chinaTime = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit',
  day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
export function when(value) {
  const stamp = operationsTimestamp(value);
  return stamp && Number.isFinite(new Date(stamp).getTime()) ? chinaTime.format(stamp).replaceAll('/','-') : '—';
}
const link = (page, params = {}) => e(pageUrl(page,params));
const label = shop => shopName(shop) + ' · ' + shop.region;
const display = n => e(n ?? '—');
function shopButton(shop) {
  return `<button type="button" aria-haspopup="dialog" data-ops-shop="${e(shop.key)}">${e(label(shop))}</button>`;
}
function shopCell(shop) {
  const code = shopCode(shop);
  return `${shopButton(shop)}<small>${shop.remark ? e(officialName(shop))+' · ' : ''}${e(code || shop.sellerId)}${shop.shelved === true ? ' · 已搁置' : ''}</small>`;
}

function navigation(page) {
  const anchor = (key,icon) => `<a href="${pathFor(key)}" ${key === page ? 'aria-current="page"' : ''}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icon}"/></svg>${pages[key]}</a>`;
  return `<nav class="web-nav" aria-label="TK运营中心">
    <strong>星轨</strong>
    ${anchor('home','M3 3h7v9H3z M14 3h7v5h-7z M3 16h7v5H3z M14 12h7v9h-7z')}
    ${anchor('intro','M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3z M12 7v14')}
    <small>店铺</small>
    ${anchor('shops','M4 11v10h16V11 M2 10l2-7h16l2 7q-3 4-5 0-3 4-5 0-3 4-5 0-3 4-5 0 M9 21v-6h6v6')}
    ${anchor('health','M3 12h5l3-8 3 16 3-8h4')}
    <small>风控</small>
    ${anchor('violations','M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M12 7v6 M12 16v.1')}
  </nav>`;
}

function firstUse(demo) {
  return `<section class="ops-panel web-first" data-demo-guide>
    <div><h3>${demo ? '正在查看演示数据' : '还没有绑定店铺'}</h3>
    <p>${demo ? '演示店铺与账号数据分开显示。' : ''}在星轨插件登录同一账号，打开商家后台，进入「扣分违规」或「差评管理」，点「同步当前店铺」并确认绑定。</p>
    <small>请使用配套的星轨验收包，当前未提供配套下载地址。</small></div>
    <div class="operations-controls"><button type="button" disabled>下载插件</button>
    <button type="button" class="primary" data-demo-refresh>已登录插件，刷新</button>
    <a href="/tk/intro">看功能介绍</a>
    <button type="button" data-demo-toggle>${demo ? '查看我的店铺' : '查看演示数据'}</button></div></section>`;
}

function introduction() {
  return `<section class="ops-panel web-intro">
    <h3>从绑定店铺到查看待办</h3>
    <ol>
      <li><strong>登录星轨插件</strong><p>在各店铺的浏览器使用同一个星轨账号。首次使用请在「健康与评价」开启健康统计。</p></li>
      <li><strong>打开商家后台并确认绑定</strong><p>进入「扣分违规」或「差评管理」，选择「同步当前店铺」，核对店名和站点再确认。后续在商家后台使用插件时，符合条件的店铺会自动同步。</p></li>
      <li><strong>在网页查看最近一次同步</strong><p>刷新列表只读取已有记录。尚未更新的店铺保留上次结果，读取失败时请核对各项时间。</p></li>
    </ol>
    <div class="operations-controls"><a href="/tk/health">健康与评价</a>查看健康分、近 30 天差评和回复情况。</div>
    <div class="operations-controls"><a href="/tk/violations">违规记录</a>查看申诉截止时间、处罚和已有的处理建议。3 天内到期的可申诉记录标红。</div>
  </section>`;
}

function metric(title, value, caption, href = '', attrs = '') {
  const content = `<span>${title}</span><strong>${display(value)}</strong><small>${caption}</small>`;
  return href ? `<a class="ops-stat" href="${href}" ${attrs}>${content}</a>` : `<div class="ops-stat">${content}</div>`;
}
const coverage = (stores, type) => stores.filter(s => Array.isArray(s.snapshot?.[type]?.records)).length;
const countOf = (stores, type, count) => coverage(stores,type) ? count : null;
const eligible = stores => stores.filter(shop => !shop.ignored && !shop.shelved);
const knownAppeal = record => appealOptions.includes(record.appeal_status_label) || isPending(record);
function hasCompleteAppeals(section) {
  return Array.isArray(section?.records) && section.complete !== false &&
    !(section.total > section.records.length) && section.records.every(knownAppeal);
}

function metricsBar({view:v, stores, metrics:m}) {
  const source = eligible(stores);
  const shopFilters = {region:v.region, status:v.status, keyword:v.keyword};
  const toViolations = {shop:v.shop, region:v.region, status:v.status, unreplied:v.unreplied,
    storeQuery:v.page === 'violations' ? v.storeQuery : v.keyword, storeKind:v.page === 'health' ? v.kind : v.storeKind};
  const due = n => link('violations', {...toViolations, dueDays:n, sort:'deadline'});
  const n30 = countOf(source,'violations',m.due30.length);
  const n3 = countOf(source,'violations',m.due3.length);
  const unread = countOf(source,'reviews',m.unreplied.length);
  const impacted = unread == null ? '—' : m.reviewStores.size;
  const total = countOf(stores,'violations',m.violations.length);
  const pending = m.violations.filter(row => isPending(row.record)).length;
  const incomplete = stores.some(shop => !hasCompleteAppeals(shop.snapshot?.violations));
  const violationMetrics = () =>
    metric('违规记录', total, '已读 · 覆盖 ' + coverage(stores,'violations') + ' 家', link('violations',toViolations)) +
    metric('待处理违规', incomplete || total == null ? null : pending,
      incomplete ? '部分记录或申诉状态待核对' : '未申诉、申诉中或可再次申诉', link('violations',{...toViolations, appeal:'pending'})) +
    metric('临期申诉', n3, '可申诉且 3 天内截止', due(3),'data-ops-due="3"');
  let html;
  if (v.page === 'shops') {
    html = metric('已绑定店铺',m.bound,'按店铺站点统计') + metric('在用店铺',m.active,'已绑定且未搁置') +
      metric('已同步店铺',m.synced,'至少一项有同步时间') + metric('有健康数据',m.withHealth,'已取得违规或评价记录');
  } else if (v.page === 'violations') {
    html = violationMetrics() + metric('30 天内到期',n30,'可申诉 · 含 3 天临期',due(30));
  } else if (v.page === 'health') {
    html = violationMetrics() + metric('未回复差评',unread,'涉及 '+impacted+' 家店',link('health',{...v,index:1,unreplied:1}));
  } else {
    html = `<div class="ops-stat web-due">
      <a data-ops-pending="violations" href="${due(30)}"><span>30 天内到期的申诉</span><strong>${display(n30)}</strong></a>
      <a data-ops-due="3" href="${due(3)}">其中 3 天内截止 ${display(n3)} 条</a></div>` +
      metric('已绑定店铺',m.bound,'在用 '+m.active+' 家 · 已同步 '+m.synced+' 家',link('shops',shopFilters)) +
      metric('未回复差评',unread,'近 30 天 · 涉及 '+impacted+' 家',link('health',{...shopFilters,unreplied:1}),'data-ops-pending="reviews"') +
      metric('违规记录',total,'已读 · 覆盖 '+coverage(stores,'violations')+' 家',link('violations',toViolations));
  }
  return `<section class="ops-panel ops-metrics" aria-label="当前店铺范围概况">${html}</section>`;
}

function shortcuts({view,stores,metrics}) {
  const {keyword,region,status} = view;
  const storeFilters = {keyword,region,status};
  const violationFilters = {storeQuery:keyword,region,status};
  const scores = stores.map(shop => healthScore(shop)?.value).filter(Number.isFinite);
  const low = scores.length ? scores.filter(score => score < 90).length : '—';
  const closed = stores.some(shop => [2,3].includes(operatingStatus(shop))) ? metrics.closed : '—';
  const limited = eligible(stores).filter(shop => orderLimits(shop).relevant).length;
  return `<div class="web-shortcuts">
    <a href="${link('health',{...storeFilters,sort:'health_asc'})}">健康分低于 90 · ${low} 家</a>
    <a href="${link('shops',{...storeFilters,tag:'banned'})}">封店 · ${closed} 家</a>
    <a href="${link('shops',{...storeFilters,tag:'order_limited'})}">每日上限或限单记录${limited ? ' · '+limited+' 家' : ''}</a>
    <a href="${link('violations',{...violationFilters,appeal:'pending'})}">待处理违规</a>
    <a href="${link('violations',{...violationFilters,kind:'severe'})}">严重违规</a>
    <a href="${link('violations',{...violationFilters,period:7})}">近 7 天新增违规</a></div>`;
}

function filters({view:v, shops, metrics}) {
  const isRecord = v.page === 'violations';
  const select = (name, title, choices) => {
    const options = new Map(choices);
    if (v[name] && !options.has(v[name])) options.set(v[name], '当前条件已不可用');
    return `<select name="${name}" aria-label="${title}"><option value="">${title}</option>${Array.from(options, ([key,text]) =>
      `<option value="${e(key)}" ${v[name] === key ? 'selected' : ''}>${e(text)}</option>`).join('')}</select>`;
  };
  const shopSelect = () => select('shop','全部店铺',shops.map(s => [s.key,label(s)]));
  const terms = values => values.filter(Boolean).map(value => [value,value]);
  const placeholder = isRecord ? '类型 / 原因 / 记录 ID' : '备注、店名、店码、站点或 ID';
  const status = select('status','全部同步状态',Object.entries(states));
  const regions = select('region','全部站点',shops.map(s => [s.region,regionName(s)+' · '+s.region]));
  let extra = '';
  if (v.page === 'shops') extra = select('tag','全部标签',[['banned','封店'],['order_limited','每日上限或限单记录']]);
  if (v.page === 'health') extra = shopSelect() + select('sort','健康分从高到低',[['health_asc','健康分从低到高']]) +
    `<label class="web-check"><input type="checkbox" value="1" name="unreplied" ${v.unreplied==='1'?'checked':''}>只看有未回复差评的店</label>`;
  if (isRecord) {
    const values = key => terms(metrics.violations.map(({record}) => record[key]));
    const appeals = [['pending','待处理'], ...terms(appealOptions)];
    for (const {record} of metrics.violations) {
      const value = appealLabel(record);
      if (value !== '—') appeals.push([value,value]);
    }
    extra = shopSelect() + select('period','全部时间',['7','30','90'].map(n=>[n,'近 '+n+' 天'])) +
      select('appeal','全部申诉状态',appeals) + select('punishment','全部处罚类型',values('punishment')) +
      select('reason','全部违规原因',values('reason')) + select('dueDays','全部申诉期限',[['3','3 天内截止'],['30','30 天内截止']]) +
      select('sort','违规时间从新到旧',[['deadline','申诉截止从近到远']]);
  }
  if (isRecord || v.page === 'health') extra += select('kind','全部违规',[['severe',isRecord ? '严重违规' : '有严重违规的店']]);
  return `<form data-ops-filter-form class="ops-filters web-filters">
    <input type="search" name="keyword" placeholder="${placeholder}" aria-label="${placeholder}" value="${e(v.keyword)}">
    ${regions}${status}${extra}
    <button type="submit" class="primary">筛选</button><button type="button" data-ops-reset>重置</button>
  </form>`;
}

function stateBadge(shop) {
  const state = shopState(shop);
  const warnings = [['score','健康分'],['stats','商责差评率']].filter(([field]) => ['failed','partial'].includes(shop.snapshot?.[field]?.attempt));
  return `<span class="ops-state" data-state="${state}">${states[state]}</span>
    ${warnings.map(([field,title])=>`<small class="ops-warning">${title} · ${sectionStatus(shop.snapshot[field],when)}</small>`).join('')}`;
}
function syncLabel(shop,now) {
  const stamp = lastSync(shop);
  const text = healthSyncTime(stamp,now);
  return stamp ? `<time title="${when(stamp)}">${text?.relative || when(stamp)}</time>` : '未同步';
}
function shelfTabs({view,metrics}) {
  const current = view.shelved === '1';
  return `<div class="operations-controls web-shelf-tabs" role="group" aria-label="店铺使用状态">
    <button type="button" data-shelf-tab="" aria-pressed="${!current}">在用 (${metrics.active})</button>
    <button type="button" data-shelf-tab="1" aria-pressed="${current}">已搁置 (${metrics.bound - metrics.active})</button></div>`;
}
function shelfControl(shop, target) {
  if (!target) return '<small>授权待核对</small>';
  const action = shop.shelved ? '还原' : '搁置';
  return `<button type="button" aria-haspopup="dialog" aria-label="${action} ${e(label(shop))}" data-shelf-site="${e(shop.key)}">${action}</button>
    ${target.sites.length > 1 ? `<small>涉及 ${target.sites.length} 个站点</small>` : ''}`;
}

function linkOverview(rows) {
  const {total, known, retained} = linkTotals(rows);
  return `<span class="web-links-total">商品链接 <b>${display(total)}</b> · 本列表覆盖 ${known} / ${rows.length} 家${retained ? ' · '+retained+' 家沿用上次' : ''}</span>`;
}
function readWarning(entry, previous = entry?.observedAt) {
  if (entry?.failedAt) {
    return `<small class="ops-warning" title="${when(entry.failedAt)}">读取失败${previous ? ' · 沿用上次' : ''}</small>`;
  }
  return '';
}
function growthInfo(shop) {
  const {growth,violations} = shop.summary || {};
  const novice = growth?.value?.novice_status;
  const {quota,hasRecord} = orderLimits(shop);
  const old = key => growth?.fieldObservedAt?.[key] ? '（上次）' : '';
  const limit = quota !== null ? '每日上限 '+quota+' 单' : growth?.value?.order_limit === -1 ? '上限代码 -1 待核' : '—';
  return `<td>${limit}${old('order_limit')}
    ${Number.isSafeInteger(novice) ? '<small>新手期代码 '+novice+old('novice_status')+'</small>' : ''}
    ${hasRecord ? '<small class="ops-warning">有限单记录</small>' : ''}
    ${readWarning(growth)}${violations?.failedAt ? '<small class="ops-warning">限单记录读取失败</small>' : ''}</td>`;
}
function shopIndicators(shop) {
  const {count,identity,sps} = shop.summary || {};
  const score = sps?.value?.sps_score;
  const state = operatingStatus(shop);
  const status = state === 3 ? '封店' : state === 2 ? '正常' : '—';
  const rating = Number.isFinite(score) && score >= 0 && score <= 5 ? score : null;
  return `<td>${status}${identity?.fieldObservedAt?.shop_status && state === identity.value?.shop_status ? '<small>沿用上次</small>' : ''}${readWarning(identity)}</td>
    <td>${display(linkCount(shop))}${readWarning(count)}</td>
    <td>${display(rating)}${score === null ? '<small>暂无评分</small>' : ''}${readWarning(sps)}</td>`;
}
function scoreCell(shop) {
  const score = healthScore(shop);
  const summary = shop.summary?.health;
  const warning = summary?.failedAt >= (score?.observedAt || 0) ? readWarning(summary,score?.observedAt) : '';
  return `<td><b>${display(score?.value)}</b>${warning}</td>`;
}
function shopsTable(scope, targets) {
  const management = scope.view.page === 'shops';
  const head = ['店铺 / 站点', ...(targets ? ['授权操作'] : []), ...(management ? ['经营状态','链接数','SPS'] : []),
    '健康分', ...(management ? ['成长与限单','最近同步'] : []),'违规记录','已读差评','违规最近同步','差评最近同步','违规与差评同步'];
  const rows = scope.visible.map(shop=>{
    const {violations,reviews} = shop.snapshot || {};
    return `<tr><td>${shopCell(shop)}</td>
      ${targets ? `<td>${shelfControl(shop, targets.get(shop.key))}</td>` : ''}
      ${management ? shopIndicators(shop) : ''}
      ${scoreCell(shop)}
      ${management ? growthInfo(shop)+'<td>'+syncLabel(shop,scope.now)+'</td>' : ''}
      <td>${recordCount(violations)}</td>
      <td>${display(reviews?.records?.length)}</td>
      <td>${sectionStatus(violations,when)}</td><td>${sectionStatus(reviews,when)}</td><td>${stateBadge(shop)}</td></tr>`;
  });
  return table(head,rows);
}

function violationSummary(violations) {
  const records = violations?.records;
  if (!records?.length) return '';
  const severe = records.filter(isSevere).length;
  const pending = records.filter(isPending).length;
  const complete = hasCompleteAppeals(violations);
  const parts = [];
  if (severe) parts.push('严重 ' + severe);
  if (pending) parts.push((complete ? '待处理 ' : '已知待处理 ') + pending);
  else if (complete) parts.push('无待处理');
  return parts.length ? '<small>' + parts.join(' · ') + '</small>' : '';
}

function healthTable(scope) {
  return table(['店铺','国家 / 地区','健康分','违规','差评（近 30 天）','最近违规','操作'], scope.visible.map(shop=>{
    const {violations,reviews} = shop.snapshot || {};
    const list = scope.byStore.get(shop.key);
    const count = Array.isArray(reviews?.records) ? list.reviews.length : null;
    return `<tr><td>${shopCell(shop)}<small>${lastHealthSync(shop) ? '同步于 '+when(lastHealthSync(shop)) : '未同步'}</small></td>
      <td>${e(regionName(shop))}</td>${scoreCell(shop)}
      <td><a href="${link('violations',{shop:shop.key})}">${recordCount(violations)}</a>${violationSummary(violations)}</td>
      <td><button type="button" class="web-text" data-shop-reviews="${e(shop.key)}">${display(count)}</button>
        ${list.unreplied.length ? `<small>未回复 ${list.unreplied.length}</small>` : ''}</td>
      <td>${when(latestViolation(shop))}</td>
      <td><button type="button" aria-haspopup="dialog" data-ops-health="${e(shop.key)}">详情</button></td></tr>`;
  }));
}

function violationTable(scope) {
  const urgent = new Set(scope.metrics.due3.map(row => row.record));
  return table(['违规时间','店铺','违规类型与原因','处罚','申诉状态','申诉截止','操作'],scope.visible.map(({shop,record:r})=>
    `<tr><td>${when(r.create_time)}</td><td>${shopButton(shop)}</td>
      <td class="web-reason"><b>${e(r.type || '违规记录')}</b><small>${e(r.reason || '—')}</small></td>
      <td class="web-penalty" title="${e(r.punishment)}">${e(r.punishment || '—')}</td><td>${e(appealLabel(r))}</td>
      <td class="${urgent.has(r) ? 'web-urgent' : ''}">${when(r.appeal_deadline)}${urgent.has(r)?'<small>3 天内截止</small>':''}</td>
      <td><button type="button" aria-haspopup="dialog" data-ops-record="${e(r.record_id)}" data-ops-store="${e(shop.key)}">查看详情</button></td></tr>`));
}
function table(head,rows) {
  return `<div class="operations-scroll" tabindex="0"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`;
}
function footer({view:v,total,pageCount}) {
  const unit = v.page === 'violations' ? '条' : '家';
  return `<footer class="web-pages">
    ${v.page === 'violations' ? '<span><button type="button" disabled>导出 CSV</button> 导出范围待核实</span>' : ''}
    <span>共 ${total} ${unit} · ${pageSize} ${unit}/页</span>
    <button type="button" data-page-prev ${v.index<=1?'disabled':''}>上一页</button>${v.index} / ${pageCount}
    <button type="button" data-page-next ${v.index>=pageCount?'disabled':''}>下一页</button></footer>`;
}

function list(scope, targets) {
  const {view:v, metrics:m, stores, total} = scope;
  const health = v.page === 'health', violations = v.page === 'violations';
  const header = {home:'店铺概览',shops:'已绑定店铺',health:'按店铺查看',violations:'违规明细'}[v.page];
  const notes = [];
  if (v.unreplied === '1') notes.push('只看有未回复差评的店');
  if (v.storeQuery) notes.push('店铺搜索「'+v.storeQuery+'」');
  if (v.storeKind === 'severe') notes.push('只看有严重违规的店');
  if (v.dueDays) notes.push('可申诉且 '+v.dueDays+' 天内截止，按截止时间从近到远排列');
  if (violations) notes.push('上方统计按店铺范围，下方列表按记录筛选');
  if (v.appeal === 'pending' && m.violations.some(({record}) => !knownAppeal(record))) {
    notes.push('待处理仅列出已确认的申诉状态，未确认的记录可在全部申诉状态下查看');
  }
  if (health && !v.sort) notes.push('按健康分从高到低排列');
  if (health && v.sort === 'health_asc') notes.push('按健康分从低到高排列，未同步的店铺排在最后');
  if (v.page === 'shops') notes.push('统计按绑定站点计算。搁置会停止同一授权下所有站点的待办提醒，可在「已搁置」中还原。各站点的忽略设置和健康同步规则不变');
  if (v.tag === 'order_limited') notes.push('仅列出未忽略且有每日上限或限单记录的店铺。历史记录不能确认当前仍在限单');
  if (v.page === 'home') {
    const source = eligible(stores);
    notes.push('申诉待办覆盖 '+coverage(source,'violations')+' 家，差评待办覆盖 '+coverage(source,'reviews')+' 家');
  }
  const partial = stores.some(shop => ['reviews','violations'].some(t=>{
    const section = shop.snapshot?.[t];
    return section?.complete === false || ['failed','partial'].includes(section?.attempt);
  }));
  return `<section class="ops-panel web-list">
    <div class="ops-section-head"><div class="ops-heading"><h3>${header}</h3>
      <span>${m.bound} 家已绑定 · ${m.withHealth} 家有健康数据</span>${v.page === 'shops' ? linkOverview(scope.rows) : ''}</div>
      ${v.page==='home'?'<a href="/tk/shops">店铺管理 →</a>':v.page==='shops'?shelfTabs(scope):''}</div>
    ${filters(scope)}
    ${notes.length ? `<p class="ops-foot">${e(notes.join('。'))}。</p>` : ''}
    ${partial?'<p class="ops-notice">部分数据读取失败或不完整，已保留上次可用记录。请核对各店同步时间。</p>':''}
    ${total ? violations ? violationTable(scope) : health ? healthTable(scope) : shopsTable(scope, targets) :
      `<p class="ops-empty">${v.page === 'shops' && stores.length ? (v.shelved ? '当前范围内没有已搁置的店铺。' : '当前范围内的店铺均已搁置。') :
        v.shop && !stores.length ? '该店铺已不在当前范围内。' : violations ? '已读取的数据中暂无符合条件的记录。' : '没有符合条件的店铺，请重置筛选。'}</p>`}
    ${footer(scope)}
  </section>`;
}
export function renderWebsite(scope,{demo,empty,targets}) {
  const page = scope.view.page;
  return `${navigation(page)}<div class="operations-results">
    <div class="web-title"><h2 tabindex="-1">${pages[page]}</h2>${demo?'<span>演示数据</span>':''}
      ${scope.view.shop ? '<a href="/tk/shops" data-ops-all>返回店铺列表</a>' : ''}</div>
    ${empty ? firstUse(demo) : ''}
    ${page==='intro' ? introduction() : scope.shops.length ? metricsBar(scope) + (page==='home' ? shortcuts(scope) : '') +
      list(scope, page === 'shops' && !demo && !empty ? targets : null) +
      '<p class="ops-foot">时间均为北京时间。待办仅计在用且未忽略店铺的已读记录。未同步的数值显示 —，未更新的店铺保留上次数据。</p>' : ''}
  </div>`;
}
