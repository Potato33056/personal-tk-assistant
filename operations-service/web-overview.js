import {operationsEscape as e} from '../src/operations-ui.js';
import {pageUrl, isSevere, severityKnown,customerUnreadCount} from './web-filters.js';
import {accountReviewHealth, currentReading, operationsTimestamp} from '../src/operations-model.js';
import {appealCoverage, completeViolations, formatReviewRate, lastSync, operatingStatus, replyCoverage, reviewReplyState, shopBoard, windowReviewCount} from './web-metrics.js';
import {when} from './web-table.js';
import {homeDeposits} from './web-finance.js';
import {financeSyncInfo,depositNote} from './web-money.js';
import {charts, deadlineText, riskSeries} from './web-charts.js';
import {icon} from './web-shell.js';
import {demoReviewRate} from './web-demo.js';

const val=n=>e(n??'—');
const link=(page,fields)=>e(pageUrl(page,fields));
const sectionHead=(title,href,action)=>`<div class="ops-section-head"><h3>${title}</h3><a href="${href}">${action} →</a></div>`;
const known=(n,complete)=>n || (complete?0:null);

// Use the server's time, counting time spent in transit against freshness.
export function customerClock(data){
  if(!data?.guest&&Number.isSafeInteger(data?.customerUnreadAt)&&data.customerUnreadAt>0)
    return {now:data.customerUnreadAt+Math.max(0,Date.now()-data.customerStarted),offline:data.customerOffline};
}

// Each watcher owns a single visible signed-in page. Disposing it invalidates
// in-flight responses, including errors, before another view can use them.
export function watchCustomerUnread(data,request,{paint,refresh,expired},immediate=false){
  let stopped=false,pollTimer,expiryTimer,nextExpiry;
  function scheduleExpiry(){
    clearTimeout(expiryTimer);
    const clock=customerClock(data);
    nextExpiry=Infinity;
    for(const shop of data.shops)if(customerUnreadCount(shop,clock)!==null)
      nextExpiry=Math.min(nextExpiry,shop.customerUnread.expiresAt);
    if(Number.isFinite(nextExpiry))expiryTimer=setTimeout(()=>{
      paint();
      scheduleExpiry();
    },nextExpiry-clock.now);
  }
  async function poll(){
    const started=Date.now();
    data.customerNext=started+60_000;
    const version=data.customerUnreadVersion;
    let response;
    try{
      response=await request('overview?view=customerUnread'+(version?'&version='+encodeURIComponent(version):''));
      if(stopped)return;
      if(!Number.isSafeInteger(response?.now)||response.now<=0||typeof response.version!=='string'||!response.version||
        (response.unchanged===true?response.version!==version:!Array.isArray(response.shops)))throw new Error();
      if(!response.unchanged){
        const rows=new Map(response.shops.map(row=>[row.key,row.customerUnread]));
        if(rows.size!==response.shops.length)throw new Error();
        if(version&&response.version.split('.')[0]!==version.split('.')[0]){
          for(const shop of data.shops)delete shop.customerUnread;
          paint();
          refresh();
          return;
        }
        for(const shop of data.shops)shop.customerUnread=rows.get(shop.key);
      }
    }catch(error){
      if(stopped)return;
      if(error.status===401){expired();return;}
      if(!data.customerOffline){data.customerOffline=true;paint();}
      pollTimer=setTimeout(poll,60_000);
      return;
    }
    const changed=data.customerOffline||!response.unchanged;
    data.customerOffline=false;
    data.customerUnreadAt=response.now;
    data.customerStarted=started;
    data.customerUnreadVersion=response.version;
    if(changed||nextExpiry<=customerClock(data).now)paint();
    scheduleExpiry();
    pollTimer=setTimeout(poll,Math.max(0,data.customerNext-Date.now()));
  }
  scheduleExpiry();
  pollTimer=setTimeout(poll,immediate?0:Math.max(0,(data.customerNext??data.customerStarted+60_000)-Date.now()));
  return ()=>{stopped=true;clearTimeout(pollTimer);clearTimeout(expiryTimer);};
}

// Recheck only at a boundary, using the saved readings. No merchant request.
export function nextOverviewChange({metrics,stores,now}) {
  const day=86400000;
  let next=Infinity;
  const consider=t=>{if(t>now && t<next)next=t;};
  for(const {record} of metrics.pending){
    const at=operationsTimestamp(record.appeal_deadline);
    for(const days of [30,3,0])consider(at-days*day);
  }
  for(const {record} of metrics.negative)consider(operationsTimestamp(record.review_time)+30*day+1);
  for(const s of stores){
    // The store list compares its latest product/metric sync in whole seconds.
    const latest=lastSync(s);
    if(latest)consider((Math.floor(latest/1000)+1)*1000+30*day);
    for(const entry of [...Object.values(s.snapshot??{}),...Object.values(s.summary??{})]){
      if(entry?.observedAt)consider(operationsTimestamp(entry.observedAt)+30*day+1);
      for(const at of Object.values(entry?.fieldObservedAt??{}))consider(operationsTimestamp(at)+30*day+1);
    }
  }
  return next;
}
export function tile(title,value,caption,href,symbol,tone='info',dueDays=0) {
  const tag=href?'a':'div';
  return `<${tag} class="ops-panel ops-stat overview-tile" data-tone="${tone}" ${href?'href="'+href+'"':''}${dueDays?' data-ops-due="'+e(dueDays)+'"':''}>
    <span>${icon(symbol)}<span>${title}</span>${href?'<i aria-hidden="true">→</i>':''}</span>
    <strong>${val(value)}</strong><small>${caption}</small></${tag}>`;
}

const task=(href,title,caption,extra='',urgent=false)=>`<div class="overview-task${urgent?' urgent':''}">
  <a href="${href}" ${extra}><b>${title}</b><span>去处理 <i aria-hidden="true">→</i></span></a><div>${caption}</div></div>`;

export function customerReminder({stores,customer,view},empty=''){
  const active=new Map(stores.filter(shop=>!shop.shelved).map(shop=>[shop.key,shop]));
  if(customer.offline)return '<p role="status">客户消息更新中断，正在等待重连。</p>';
  let total=0,affected=0,missing=0;
  for(const shop of active.values()){
    const count=customerUnreadCount(shop,customer);
    if(count===null)missing++;
    else if(count>0){total+=count;affected++;}
  }
  const {keyword,region,status}=view;
  const gap=missing?missing+' 家店的客户未读数待核对':'';
  if(total && Number.isSafeInteger(total))return task(link('shops',{keyword,region,status,tag:'customer_unread'}),
    '<strong>'+total+'</strong> 条客户消息未读','涉及 '+affected+' 家店'+(gap?' · '+gap:'')+'，请到商家后台查看',
    'data-ops-pending="customer"');
  const note=gap||(!Number.isSafeInteger(total)?'客户未读数待核对':empty);
  return note?'<p>'+e(note)+'</p>':'';
}

function reminders(scope,board,funds,stores,records,unread) {
  const {metrics:m,now}=scope;
  const active=scope.stores.filter(s=>!s.shelved);
  const checked=active.filter(s=>!s.ignored);
  const appeals=checked.filter(s=>!appealCoverage(s,now)).length;
  const replies=checked.filter(s=>!replyCoverage(s,now)).length;
  const n30=m.due30.length,n3=m.due3.length;
  const due = n=>link('violations',{...records,dueDays:n,sort:'deadline'});
  const pending=link('violations',{...records,appeal:'pending',sort:'deadline'});
  const first = m.due30[0]?.record;
  const tasks=[];
  if(n30)tasks.push(task(due(30),`<strong>${n30}</strong> 条可申诉违规在 30 天内截止`,
    (n3?`<a data-ops-due="3" href="${due(3)}">其中 3 天内截止 ${n3} 条</a>，`:'')+
      '最近一条'+deadlineText(first,now)+(m.pending.length>n30?` · <a href="${pending}">全部可申诉 ${m.pending.length} 条</a>`:''),
    'data-ops-pending="violations"',n3>0));
  if(!n30 && m.pending.length)tasks.push(task(pending,
    `${m.pending.length} 条违规可申诉`,'截止时间在 30 天以后'));
  if(funds.due)tasks.push(task(link('deposits',{...stores,issue:'due'}),`${funds.due} 家店保证金要补缴`,
    funds.shortage?'其中 '+funds.shortage+' 家平台已判定不足额，建议优先核对':'请核对平台应缴金额','class="money-due"'));
  if(unread)tasks.push(task(link('health',{...stores,unreplied:1}),`<strong>${unread}</strong> 条差评待回复`,
    `涉及 ${m.reviewStores.size} 家店，点「详情」查看评价和回复`,'data-ops-pending="reviews"'));

  const gaps=[appeals&&'申诉 '+appeals+' 家',replies&&'评价 '+replies+' 家',funds.unknownDue&&'保证金 '+funds.unknownDue+' 家'].filter(Boolean);
  const empty=!active.length?'当前范围没有在用店铺':gaps.length?'已核实的记录中暂无待办，部分数据待核对':'暂无待处理事项';
  const shops=opts=>link('shops',{...stores,...opts});
  const failed=active.filter(incompleteAttempt).length;
  const latest=active.reduce((t,s)=>Math.max(t,lastSync(s),depositNote(s)?0:s.summary?.deposit?.observedAt||0,s.summary?.funds?.observedAt||0),0);
  const status=[scope.healthEnabled===false&&'健康统计未开启，已有数据按上次读取时间展示',
    gaps.length&&'待核对 · '+gaps.join('、'),failed&&failed+' 家最近读取失败或不完整',
    board.stale&&`<a href="${shops({sync:'stale'})}">${board.stale} 家店超过 30 天没更新数据</a>`,
    board.never&&`<a href="${shops({sync:'never'})}">${board.never} 家店还没同步过经营或健康数据</a>`,
    active.length>checked.length&&'已忽略 '+(active.length-checked.length)+' 家的健康提醒'].filter(Boolean);
  const closed=active.filter(s=>operatingStatus(s)===3).length;
  const labels=[['novice',board.novice,'处于新手期'],['order_limited',board.limited,'有二审限单记录'],['banned',closed,'已封店']]
    .filter(([,n])=>n).map(([tag,n,name])=>`<a href="${shops({tag})}">${n} 家店${name}</a>`);
  const fallback=tasks.length?'':empty;
  const messages=scope.customer?`<div data-customer-reminder="${e(fallback)}" aria-live="polite">${customerReminder(scope,fallback)}</div>`:'';
  return `<section class="ops-panel overview-tasks"><h3>需要你处理</h3>
    ${tasks.join('')+messages||'<p>'+empty+'</p>'}</section>
    ${status.length||labels.length?`<div class="overview-sync">${status.join(' · ')}
      ${status.length&&latest?' · 最近成功读取 '+when(latest):''}
      ${labels.length?`<div>店铺状态 · ${labels.join(' · ')}</div>`:''}</div>`:''}`;
}

function incompleteAttempt(shop) {
  const {deposit:stored,funds,...other}=shop.summary??{};
  const deposit=depositNote(shop)?undefined:stored;
  return Object.values(other).some(x=>x?.failedAt || Object.keys(x?.fieldObservedAt??{}).length) ||
    Object.values(shop.snapshot??{}).some(x=>['partial','failed'].includes(x?.attempt)) ||
    [deposit,funds].some(entry=>financeSyncInfo({entry,account:entry?.value?.deposit_account}).notices.length) ||
    deposit?.value?.flows_capped || deposit?.value?.refunds_capped || funds?.value?.funds?.payouts_capped;
}

export function reviewOverview(scope) {
  const active=scope.stores.filter(s=>!s.shelved);
  const shops=active.filter(s=>!s.ignored);
  const count=scope.metrics.negative.filter(({shop})=>!shop.shelved).length ||
    (active.length && active.every(s=>reviewReplyState(s,scope.now)==='none') ? 0 : null);
  const unread=known(scope.metrics.unreplied.length,shops.length && shops.every(s=>replyCoverage(s,scope.now)));
  // Scope the ordinary rate to all selected shops, before pagination.
  const sample=scope.demo && active.length>0 && active.every(s=>s.sample);
  const totals=active.map(s=>{
    if(sample)return s.sample.total;
    const reviews=s.snapshot?.reviews;
    if(!reviews?.observedAt||!currentReading(reviews,scope.now)||['failed','partial'].includes(reviews.attempt))return null;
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
  const coverage=stores.map(s=>s.productRisk?.coverage).filter(Boolean);
  const checked=coverage.reduce((n,c)=>n+c.checked,0),total=coverage.reduce((n,c)=>n+c.total,0);
  const partial=coverage.length!==stores.length||coverage.some(c=>!c.complete)||checked<total;
  const progress=coverage.length?`在售已检 ${checked}/${total} 件${total>checked?' · 未检 '+(total-checked)+' 件':''}`:'';
  const caption=[progress||detail,label,partial&&coverage.length?'仅计已知范围':''].filter(Boolean).join(' · ')||'暂无已核实的检测结果';
  return tile('在售风险商品',live,caption,link('products',{shop:stores.length===1?stores[0].key:'',
    penalized:live && live===penalized?'1':''}),'products','warning');
}

export function overview(scope) {
  const {view:{keyword,region,status},stores,metrics:m}=scope;
  const board=shopBoard(scope.matched,scope.demo,scope.now);
  const finance=homeDeposits(scope.matched,scope.view,scope.now);
  const series=riskSeries(scope);
  const storeParams={keyword,region,status};
  const recParams={storeQuery:keyword,region,status};
  const shops=options=>link('shops',{...storeParams,...options});
  const violations=options=>link('violations',{...recParams,...options});
  const health=options=>link('health',{...storeParams,...options});
  const review=reviewOverview(scope);
  const complete=stores.length && stores.every(s=>completeViolations(s,scope.now));
  const classified=complete && stores.every(s=>severityKnown(s,scope.now));
  const all=known(m.violations.length,complete);
  const eligible=stores.filter(s=>!s.ignored&&!s.shelved);
  const pending=known(m.pending.length,eligible.length && eligible.every(s=>appealCoverage(s,scope.now)));
  const severe=rows=>rows.filter(({record})=>isSevere(record)).length;
  const partial=stores.filter(s=>lastSync(s) && (incompleteAttempt(s)||!appealCoverage(s,scope.now)||!replyCoverage(s,scope.now)||
    ['growth','deposit','funds'].some(key=>{
      if(key==='deposit'&&depositNote(s))return false;
      const entry=s.summary?.[key];
      return !entry?.observedAt || !currentReading(entry,scope.now) ||
        Object.values(entry.fieldObservedAt??{}).some(observedAt=>!currentReading({observedAt},scope.now));
    }))).length;
  return `<div class="overview web-shortcuts">
    ${reminders(scope,board,finance,storeParams,recParams,review.unread)}
    <section>${sectionHead('店铺盘面',shops(),'店铺管理')}
      <div class="overview-cards">
        ${tile('在用店铺',board.active,`有同步记录 ${board.synced} 家 · 部分同步 ${partial} 家 · 搁置 ${board.shelved} 家`,shops(),'shops')}
        ${tile('正常经营',board.normal,board.normal==null?'经营标签待核对':'按已核实的经营状态及二审记录',shops({tag:'normal'}),'shield','good')}
        ${tile('二审提示',board.second,board.second==null?'二审状态待核对':'仅计已确认的未结二审记录',shops({tag:'second_review'}),'violations','warning')}
        ${tile('健康分偏低',board.low,`泰国站 AHR 低于 200 · 可判定 ${board.knownScores}/${board.active} 家`,health({kind:'low',sort:'health_asc'}),'health','warning')}
      </div>
    </section>
    <div class="overview-pair">${finance.html}
      <section class="ops-panel overview-reviews">${sectionHead('差评',health(),'健康与评价')}
        <div>${tile('待回复差评',review.unread,'近 30 天可回复 · 涉及 '+val(review.unread==null ? null:m.reviewStores.size)+' 家',health({unreplied:1}),'reviews','warning')}
          ${tile('近 30 天差评占比',review.rate,`差评 ${val(review.count)} / 评价 ${review.total?.toLocaleString('en-US')??'—'}`,'','rate','info')}</div>
      </section>
    </div>
    <section>${sectionHead('风险',violations(),'违规记录')}
      <div class="overview-cards">
        ${tile('待处理违规',pending,`${complete?'违规共':'已读违规 '}${val(all)} 条 · 仅计可申诉`,violations({appeal:'pending'}),'pending','warning')}
        ${tile('严重违规',known(severe(m.violations),classified),'近 30 天 '+val(known(severe(series.month),classified&&series.complete))+' 条',violations({kind:'severe'}),'violations','danger')}
        ${tile('近 7 天新增违规',known(series.week.length,series.complete),series.complete?'按违规时间统计':'仅含已读记录',violations({period:7}),'rate')}
        ${overviewRisk(stores)}
      </div>
    </section>
    ${charts(scope,series,recParams)}
  </div>`;
}
