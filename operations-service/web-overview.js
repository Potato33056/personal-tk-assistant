import {operationsEscape as e} from '../src/operations-ui.js';
import {pageUrl, completeAppeals, isPending, isSevere} from './web-filters.js';
import {accountReviewHealth} from '../src/operations-model.js';
import {formatReviewRate, hasOperatingLabels, orderLimits, operatingStatus, shopBoard, windowReviewCount} from './web-metrics.js';
import {homeDeposits} from './web-finance.js';
import {charts, deadlineText, riskSeries} from './web-charts.js';
import {icon} from './web-shell.js';
import {demoReviewRate} from './web-demo.js';

const val=n=>e(n??'—');
const link=(page,fields)=>e(pageUrl(page,fields));
const sectionHead=(title,href,action)=>`<div class="ops-section-head"><h3>${title}</h3><a href="${href}">${action} →</a></div>`;
const covered=(shops,type)=>shops.some(s=>Array.isArray(s.snapshot?.[type]?.records));
export function tile(title,value,caption,href,symbol,tone='info',dueDays=0) {
  const tag=href?'a':'div';
  return `<${tag} class="ops-panel ops-stat overview-tile" data-tone="${tone}" ${href?'href="'+href+'"':''}${dueDays?' data-ops-due="'+e(dueDays)+'"':''}>
    <span>${icon(symbol)}<span>${title}</span>${href?'<i aria-hidden="true">→</i>':''}</span>
    <strong>${val(value)}</strong><small>${caption}</small></${tag}>`;
}

const task=(href,title,caption,extra='')=>`<div class="overview-task">
  <a href="${href}" ${extra}><b>${title}</b><span>去处理 <i aria-hidden="true">→</i></span></a><div>${caption}</div></div>`;

function reminders(scope,board,funds,stores,records,unread) {
  const {metrics:m,now}=scope;
  const active=scope.stores.filter(s=>!s.shelved);
  const closed=active.some(s=>[2,3].includes(operatingStatus(s))) ? active.filter(s=>operatingStatus(s)===3).length : null;
  const violations = covered(active.filter(s=>!s.ignored),'violations');
  const n30 = violations?m.due30.length:null;
  const n3 = violations?m.due3.length:null;
  const due = n=>link('violations',{...records,dueDays:n,sort:'deadline'});
  const first = m.due30[0]?.record;
  const until=first?'，最近一条'+deadlineText(first,now):'';
  const tagged=hasOperatingLabels(scope.active);
  const historical=tagged ? 0 : active.filter(s=>!s.ignored && orderLimits(s).relevant).length;
  return `<section class="ops-panel overview-tasks"><h3>需要你处理</h3>
    ${task(due(30),`<strong>${val(n30)}</strong> 条可申诉违规在 30 天内截止`,
      `<a data-ops-due="3" href="${due(3)}">其中 3 天内截止 ${val(n3)} 条</a>${until}`,'data-ops-pending="violations"')}
    ${task(link('shops',{...stores,tag:'banned'}),`${val(closed)} 家店已封店`,'请核对保证金是否已取回，停止经营的店可搁置')}
    ${funds.due?task('/tk/deposits?issue=due',`${funds.due} 家店保证金要补缴`,
      funds.shortage?'其中 '+funds.shortage+' 家平台已判定不足额，建议优先核对':'请核对平台应缴金额','class="money-due"'):''}
    ${task(link('health',{...stores,unreplied:1}),`<strong>${val(unread)}</strong> 条差评还没回复`,
      unread==null?'尚无可核对的评价明细':`涉及 ${m.reviewStores.size} 家店，点「详情」查看评价和回复`,'data-ops-pending="reviews"')}
    ${board.stale?task(link('shops',{...stores,sync:'stale'}),`${board.stale} 家店超过 30 天没更新数据`,'请在装有插件的浏览器中打开相应店铺的卖家中心'):''}
    ${board.never?task(link('shops',{...stores,sync:'never'}),`${board.never} 家店还没同步过数据`,'请在装有插件的浏览器中登录相应店铺的卖家中心'):''}
    ${task(link('shops',{...stores,tag:'order_limited'}),tagged?
      `${val(board.limited)} 家店有限单提示，${val(board.novice)} 家处于新手期`:'每日上限或限单记录'+(historical?' · '+historical+' 家':''),
      !tagged?'按已读额度和记录列出，新手期状态待核对':board.limited==null || board.novice==null?
        '部分店铺信息不完整，仅列出已确认的限单提示':'每日上限和新手期可同时存在')}
  </section>`;
}

export function reviewOverview(scope) {
  const active=scope.stores.filter(s=>!s.shelved);
  const shops=active.filter(s=>!s.ignored);
  const count=covered(active,'reviews')?scope.metrics.negative.filter(({shop})=>!shop.shelved).length:null;
  const unread=covered(shops,'reviews')?scope.metrics.unreplied.length:null;
  // Scope the ordinary rate to all selected shops, before pagination.
  const sample=scope.demo && active.length>0 && active.every(s=>s.sample);
  const totals=active.map(s=>{
    if(sample)return s.sample.total;
    const reviews=s.snapshot?.reviews;
    if(!reviews||['failed','partial'].includes(reviews.attempt))return null;
    return windowReviewCount(reviews,scope.byStore.get(s.key)?.reviews.length);
  });
  const total=totals.length&&totals.every(Number.isSafeInteger)?totals.reduce((n,x)=>n+x,0):null;
  const rate=sample ? demoReviewRate(active,scope.metrics,scope.view.page) :
    total>0 && count!=null ? formatReviewRate(accountReviewHealth(active,scope.now)?.basic_negative_review_rate) : null;
  return {unread,count,total,rate};
}

// Website summaries only contain per-site counts. Earlier services sent
// just the two live counts. Never infer a scan from a penalty or a listing.
function overviewRisk(stores) {
  const totals={};
  for(const key of ['live','penalized','removed','detected']){
    const counts=stores.map(shop=>shop.productRisk?.[key]).filter(n=>Number.isSafeInteger(n)&&n>=0);
    const sum=counts.reduce((n,value)=>n+value,0);
    totals[key]=counts.length&&Number.isSafeInteger(sum)?sum:null;
  }
  const {live,penalized,removed,detected}=totals;
  const detail=removed==null&&detected==null?'':'已下架 '+val(removed)+' 件 · 已检测 '+val(detected)+' 件';
  const label=penalized==null?'':(detail?'在售中已判罚 ':'其中已被平台判罚 ')+penalized+' 件';
  const caption=[detail,label].filter(Boolean).join(' · ')||'暂无已核实的检测结果';
  return tile('侵权商品在售',live,caption,link('products',stores.length===1?{shop:stores[0].key}:{}),'products','warning');
}

export function overview(scope) {
  const {view:{keyword,region,status},stores,metrics:m}=scope;
  const board=shopBoard(scope.matched,scope.demo,scope.now);
  const finance=homeDeposits(scope.shops,scope.view);
  const series=riskSeries(scope);
  const storeParams={keyword,region,status};
  const recParams={storeQuery:keyword,region,status};
  const shops=options=>link('shops',{...storeParams,...options});
  const violations=options=>link('violations',{...recParams,...options});
  const health=options=>link('health',{...storeParams,...options});
  const review=reviewOverview(scope);
  const all=covered(stores,'violations')?m.violations.length:null;
  const pending=all!=null && stores.every(s=>completeAppeals(s.snapshot?.violations))?m.violations.filter(({record})=>isPending(record)).length:null;
  const severe=rows=>rows.filter(({record})=>isSevere(record)).length;
  const known=rows=>series.complete||rows.length?rows.length:null;
  return `<div class="overview web-shortcuts">
    ${reminders(scope,board,finance,storeParams,recParams,review.unread)}
    <section>${sectionHead('店铺盘面',shops(),'店铺管理')}
      <div class="overview-cards">
        ${tile('在用店铺',board.active,`已同步 ${board.synced} 家 · 搁置 ${board.shelved} 家`,shops(),'shops')}
        ${tile('正常经营',board.normal,board.normal==null?'经营标签待核对':'无限单提示、二审或封店',shops({tag:'normal'}),'shield','good')}
        ${tile('二审中',board.second,board.second==null?'二审状态待核对':'查看相关店铺',shops({tag:'second_review'}),'violations','danger')}
        ${tile('健康分偏低',board.low,'健康分低于 90 · '+val(board.low)+' 家',health({sort:'health_asc'}),'health','warning')}
      </div>
    </section>
    <div class="overview-pair">${finance.html}
      <section class="ops-panel overview-reviews">${sectionHead('差评',health(),'健康与评价')}
        <div>${tile('未回复差评',review.unread,'近 30 天 · 涉及 '+val(review.unread==null ? null:m.reviewStores.size)+' 家',health({unreplied:1}),'reviews','warning')}
          ${tile('近 30 天差评率',review.rate,`差评 ${val(review.count)} / 评价 ${review.total?.toLocaleString('en-US')??'—'}`,'','rate','info')}</div>
      </section>
    </div>
    <section>${sectionHead('风险',violations(),'违规记录')}
      <div class="overview-cards">
        ${tile('待处理违规',pending,`违规共 ${val(all)} 条`,violations({appeal:'pending'}),'pending','warning')}
        ${tile('严重违规',all==null?null:severe(m.violations),'近 30 天 '+val(known(series.month)==null?null:severe(series.month))+' 条',violations({kind:'severe'}),'violations','danger')}
        ${tile('近 7 天新增违规',known(series.week),series.complete?'按违规时间统计':'仅含已读记录',violations({period:7}),'rate')}
        ${overviewRisk(stores)}
      </div>
    </section>
    ${charts(scope,series,recParams)}
  </div>`;
}
