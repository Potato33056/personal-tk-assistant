import {operationsEscape as e} from '../src/operations-ui.js';
import {table,when,sortButton} from './web-table.js';
import {adMetrics,states,stateLabels,adReport,comparison,identity,orderAds,visibleAds,metricText} from './web-ad-model.js';
import {dailyGraph,graphCursor} from './web-ad-chart.js';
import {batchTools,pageCheck,planCheck,planToggle,startBatch} from './web-ad-batch.js';
import {startStudio,createButtons,planButtons} from './web-ad-studio.js';
import {pageUrl} from './web-filters.js';
import {assignFromAds} from './web-rules.js';
import {adConnectionButtons,bindAdConnections,checkAdScope,noAdvertisers} from './web-ad-connections.js';

const selected=(a,b)=>a===b?' selected':'';
const labels=(data,key,match)=>data[key].find(s=>s.id===match)?.name||'—';
const matchAccount=(data,account)=>data.accounts.filter(a=>!account||a.id===account);
const lastLocal=(data,account)=>matchAccount(data,account).map(a=>a.today).sort()[0];
const shiftDay=(d,i)=>new Date(Date.parse(d)+i*86400000).toISOString().slice(0,10);
const flag=bool=>bool?' checked':'';
const sortHead=(key,label,scope,s)=>sortButton(key,label,s[scope]?.key,s[scope]?.direction,scope);
const num=(key,value,currency)=>`<td class="ad-num">${e(metricText(key,value,currency))}</td>`;
const note='<p>本机模拟数据 · 未连接 TikTok，操作不会影响投放。</p>';

function controls(data,s) {
  const stores=data.shops.map(shop=>`<label><input type="checkbox" value="${e(shop.id)}" data-ad-shop${flag(s.stores.includes(shop.id))}>${e(shop.name)}</label>`).join('');
  const opts=data.accounts.map(a=>`<option value="${e(a.id)}"${selected(a.id,s.account)}>${e(a.name)} · ${e(a.currency)}</option>`);
  return `<header class="web-between">${note}<div class="ad-wrap">
      <button type="button" data-ad-history>修改记录</button>
      ${adConnectionButtons(s.account)}
    </div></header>
    <div class="ad-wrap ad-filter">
      <select name="adAccount" aria-label="选择广告账户"><option value="">全部广告户（${data.accounts.length}）</option>${opts.join('')}</select>
      <details class="ad-shops"><summary aria-label="按店铺筛选">${shopCaption(s,data)}</summary>
        <div><label><input type="checkbox" data-ad-all-stores${flag(!s.stores.length)}>全部店铺</label>${stores}</div>
      </details>
      <input type="search" name="adQuery" placeholder="搜计划名或计划 ID" value="${e(s.query)}" aria-label="搜计划名或计划 ID">
      <select name="adPeriod" aria-label="时间范围">${[['7','近 7 天'],['14','近 14 天'],['custom','自定义']].map(([value,label])=>
        `<option value="${value}"${selected(value,s.period)}>${label}</option>`).join('')}</select>
      <button type="button" data-ad-reload>刷新</button>
    </div>
    <form class="ad-wrap" data-ad-range aria-label="自定义时间范围"${s.period==='custom'?'':' hidden'}>
      <input type="date" aria-label="开始日期" name="start" value="${e(s.start)}" max="${lastLocal(data,s.account)}" required> 至
      <input type="date" aria-label="结束日期" name="end" value="${e(s.end)}" max="${lastLocal(data,s.account)}" required>
      ${[30,90,180,365].map(n=>`<button type="button" data-ad-span="${n}">${n===365?'近一年':'近 '+n+' 天'}</button>`).join('')}
      <button class="primary" type="submit">确定</button>
    </form>
    <p role="alert" class="ad-error" data-ad-error></p>
    <div class="ad-content"></div>`;
}
function shopCaption(s,data) {
  return s.stores.length===1?e(labels(data,'shops',s.stores[0])):
    s.stores.length?'已选 '+s.stores.length+' 家店':'全部店铺（'+data.shops.length+'）';
}
function periodText(data,s) {
  const spans=Object.values(data.periods);
  const range=p=>`<span class="ad-interval">${p.start} 至 ${p.end}</span>`;
  const intervals=[...new Set(spans.map(range))];
  return (s.account?'按广告账户时区 · '+e(matchAccount(data,s.account)[0].zone):'按各广告户时区')+' · '+
    (intervals.length===1?intervals[0]:matchAccount(data,s.account).map(a=>{
      const p=data.periods[a.id];
      return e(a.zone)+' '+range(p);
    }).join('，'));
}

function daily(data,s) {
  if(!data.days.length)return '<p>该时段暂无 GMV Max 数据。</p>';
  const head=[['date','日期'],...adMetrics].map(([key,label])=>sortHead(key,label,'daily',s));
  const rows=orderAds(data.days,s.daily).map(day=>`<tr><td>${e(day.date)}</td>${adMetrics.map(([key])=>num(key,day[key])).join('')}</tr>`);
  return table(head,rows,'GMV Max 每天的数','ad-days');
}

function overview(data,s) {
  const cards=adMetrics.map(([key,label])=>{
    const value=data.summary[key];
    const denied=data.mixed&&key!=='orders';
    const compare=denied?'币种不同，不合计':comparison(value,data.previous[key],Object.values(data.periods)[0].length);
    const content=`<span>${label}</span><strong>${e(metricText(key,value))}</strong><small>${compare||'　'}</small>`;
    if(s.tab==='daily')return `<div class="ad-card" data-ad-value="${key}">${content}</div>`;
    return `<button type="button" class="ad-card ad-line-${key}" data-ad-value="${key}" aria-label="每天的走势 · ${label}"
      aria-pressed="${s.lines.includes(key)}"${denied?' disabled':''}>${content}</button>`;
  });
  return `<div class="web-between"><h3>GMV Max 概览${data.currency?' · '+e(data.currency):''}</h3>
     <div class="product-pair web-ads-tabs" role="group" aria-label="查看每天的数据">
       <button type="button" data-ad-tab="chart" aria-pressed="${s.tab==='chart'}">走势图</button>
       <button type="button" data-ad-tab="daily" aria-pressed="${s.tab==='daily'}">每天明细</button>
     </div></div>
     ${data.partial?'<p role="status" class="ad-caution">部分计划的数据未读到，概览只统计已读部分。</p>':''}
     <div class="ad-cards">${cards.join('')}</div>
     ${s.tab==='daily'?daily(data,s):dailyGraph(data,s.lines)}`;
}

function otherAds(data,s) {
  const {other}=data;
  if(!other.length)return '<p>该时段暂无其他广告数据。</p>';
  const amount=new Set(other.map(item=>item.currency)).size===1;
  const total=key=>other.every(item=>Number.isFinite(item[key]))?other.reduce((sum,item)=>sum+item[key],0):null;
  const spend=amount?total('spend'):null,impressions=total('impressions'),clicks=total('clicks'),conversion=total('conversion');
  const summary={spend,impressions,clicks,conversion,ctr:impressions>0&&clicks!=null?clicks/impressions:null,
    cpa:conversion>0&&spend!=null?spend/conversion:null};
  const cols=[['spend','花费'],['impressions','展示'],['clicks','点击'],['ctr','点击率'],['conversion','转化'],['cpa','单次转化成本']];
  const cards=cols.map(([k,title])=>`<span>${title} <b>${e(metricText(k,summary[k],other[0].currency))}</b></span>`).join('');
  const body=orderAds(other,s.other).map(r=>`<tr><td>${e(r.name)}<small>${e(labels(data,'accounts',r.account))}</small></td>
    ${num('spend',r.spend,r.currency)}${num('clicks',r.clicks)}${num('conversion',r.conversion)}</tr>`);
  const head=['广告计划',...[cols[0],cols[2],cols[4]].map(([key,title])=>sortHead(key,title,'other',s))];
  return `<div class="ad-wrap ad-totals">${cards}</div>${table(head,body,'其他广告计划','ad-other')}`;
}

const planMetrics=[['budget','日预算'],['target','ROI 目标'],...adMetrics.filter(([k])=>k!=='costPerOrder')];
function planTable(data,s,view) {
  const multi=!s.account;
  const head=[pageCheck(view,s),'计划','店铺',...multi?['广告户']:[],'状态','规则组',
    ...planMetrics.map(([key,label])=>sortHead(key,label,'plans',s)),'同步时间','操作'];
  const body=view.current.map(p=>{
    const sub=p.detail?p.editable?'':' · 只能开关':' · 详情未读到';
    const money=data.mixed?p.currency:'';
    return `<tr data-ad-plan="${e(identity(p))}"><td>${planCheck(p,s)}</td><td><b>${e(p.name)}</b><small>${e(p.id)}${sub}</small></td>
      <td>${e(labels(data,'shops',p.shop))}</td>${multi?'<td>'+e(labels(data,'accounts',p.account))+'</td>':''}
      <td><span class="ad-status ad-${p.state}">${stateLabels[p.state]}</span></td><td>${p.ruleGroups?.length?p.ruleGroups.map(e).join('<br>'):'—'}</td>
      ${planMetrics.map(([key])=>num(key,p[key],money)).join('')}
      <td>${p.syncedAt?e(when(p.syncedAt)):'还没同步过'}</td><td><div class="ad-wrap">${planToggle(p)}${planButtons(p,data)}</div></td></tr>`;
  });
  const sizes=[10,20,50,100].map(n=>`<option value="${n}"${selected(n,s.size)}>${n} 个/页</option>`).join('');
  const pager=`<div class="web-pages"><span>共 ${view.rows.length} 个</span>
    <select name="adSize" aria-label="每页计划数">${sizes}</select>
    <button type="button" data-ad-page="${view.page-1}"${view.page===1?' disabled':''}>上一页</button>
    <span>${view.page} / ${view.pages}</span>
    <button type="button" data-ad-page="${view.page+1}"${view.page===view.pages?' disabled':''}>下一页</button></div>`;
  return table(head,body,'GMV Max 计划列表','ad-plans')+pager;
}

function planList(data,s) {
  const view=visibleAds(data,s);
  const filters=Object.entries(states).filter(([k])=>k!=='moved'||view.counts[k]||s.status===k)
    .map(([k,label])=>`<button type="button" data-ad-status="${k}" aria-pressed="${s.status===k}">${label} ${view.counts[k]}</button>`);
  return `<header class="web-between"><h3>GMV Max 计划${data.currency?' · '+e(data.currency):''}</h3>
    <div class="ad-wrap" role="group" aria-label="按状态看">${filters.join('')}</div></header>
    <p>默认开着的在前。成本和订单按所选时间统计，未读到的数值显示 —。同步时间为北京时间。</p>
    <div class="web-between">${batchTools(view,s)}${createButtons}</div>
    ${view.current.length?planTable(data,s,view):`<div class="ad-wrap">没有符合条件的计划<button type="button" data-ad-reset>看全部</button></div>`}
    ${view.hidden?`<div class="ad-wrap"><p>${view.hidden} 个已关闭的旧计划不在商务中心，且没有支出。</p>
      <button type="button" data-ad-old>${s.showOld?'隐藏':'显示'}</button></div>`:''}`;
}

export async function mountAdvertising(root,state,{request,expired,openDialog,syncedScope},account='',hang='') {
  if(state.filters?.account!==account)state.filters=null;
  const s=state.filters??={account,query:'',period:'14',start:'',end:'',status:'all',stores:[],
    showOld:false,page:1,size:20,tab:'chart',lines:['cost','orders']};
  const at=selector=>root.querySelector(selector);
  let data,scope,version=0;
  const events=new AbortController();
  state.dispose=()=>{version++;events.abort();};
  const listen=(type,listener)=>root.addEventListener(type,listener,{signal:events.signal});
  const warn=message=>{at('[data-ad-error]').textContent=message;};
  const delayFocus=(button,selector,fn)=>{
    const left=button.closest('.operations-scroll')?.scrollLeft||0;
    const top=button.closest('.operations-scroll')?.scrollTop||0;
    fn();
    const next=at(selector);
    next?.focus({preventScroll:true});
    next?.closest('.operations-scroll')?.scrollTo({left,top});
  };
  const clear=()=>{
    s.chosen.clear();
    Object.assign(s,{query:'',status:'all',stores:[],showOld:false,page:1,plans:null});
  };
  function drawSummary() {
    const container=at('[data-ad-overview]');
    if(!container)return;
    container.innerHTML=overview(data,s);
    graphCursor(container,data,s.lines);
  }
  function drawList() {
    const container=at('[data-ad-list]');
    if(container)container.innerHTML=planList(data,s);
    syncBatch();
  }
  function drawOther() {
    const container=at('[data-ad-other]');
    if(container)container.innerHTML=otherAds(data,s);
  }
  function paint() {
    root.innerHTML=controls(data,s);
    const available=data.plans.length>0;
    at('.ad-content').innerHTML=`<p>${periodText(data,s)}</p><div data-ad-receipt role="status"></div><div data-studio-result role="status"></div>`+
      (available?`<div class="ops-panel ad-section" data-ad-overview></div>
        <div class="ops-panel ad-section" data-ad-list></div>`:
        `<div class="ops-panel ad-section"><h3>暂无 GMV Max 计划</h3>
        <p>${data.shops.length?'当前广告户可见的店铺未独占授权给它，请选择店铺实际授权的广告户。':'该广告户下没有店铺。'}</p></div>`)+
      `<details class="ops-panel ad-extra"${s.extra?' open':''}><summary>其他广告（非 GMV Max）</summary><div data-ad-other></div></details>`;
    drawSummary();
    drawList();
    drawOther();
    const extra=at('.ad-extra');
    extra.addEventListener('toggle',()=>{if(extra.isConnected)s.extra=extra.open;});
  }
  async function refresh(verifiedReport) {
    const cycle=++version;
    const input={account:s.account,period:s.period};
    if(s.period==='custom')Object.assign(input,{start:s.start,end:s.end});
    root.setAttribute('aria-busy','true');
    if(at('.ad-content')){
      warn('');
      at('.ad-content').innerHTML='<p role="status">正在读取广告计划…</p>';
    }
    try {
      const result=verifiedReport??await request('advertising/report',input);
      if(cycle!==version||!root.isConnected)return;
      const fresh=checkAdScope(result);
      if(result.disconnected){
        if(input.account)throw new Error('该广告户未连接。');
        data=undefined;
        scope=fresh;clear();
        syncedScope?.(fresh);
        root.innerHTML=noAdvertisers();
        return;
      }
      data=adReport(result,input);
      if(scope&&scope.revision!==fresh.revision)s.chosen.clear();
      scope=fresh;
      syncedScope?.(scope);
      if(s.period!=='custom'){
        s.end=lastLocal(data,s.account);
        s.start=shiftDay(s.end,1-Number(s.period));
      }
      s.stores=s.stores.filter(id=>data.shops.some(shop=>shop.id===id));
      paint();
    } catch(error) {
      if(cycle!==version||!root.isConnected)return;
      if(verifiedReport)throw error;
      if(error.status===401)return expired();
      if(!at('.ad-content'))root.innerHTML=note+'<p role="alert" class="ad-error" data-ad-error></p><div class="ad-wrap"><button type="button" data-ad-reload>刷新</button><a href="/tk/ads">全部广告户</a></div>';
      else at('.ad-content').replaceChildren();
      warn(error.message);
    } finally {
      if(cycle===version)root.removeAttribute('aria-busy');
    }
  }
  listen('input',({target})=>{
    if(target.name==='adQuery'){s.query=target.value;s.page=1;drawList();}
  });
  listen('change',({target})=>{
    if(target.name==='adAccount'){
      clear();
      s.account=target.value;
      history.replaceState(history.state,'',pageUrl('ads',{advertiser:s.account}));
      if(s.period==='custom'&&s.end>lastLocal(data,s.account)){
        const length=Date.parse(s.end)-Date.parse(s.start);
        s.end=lastLocal(data,s.account);s.start=shiftDay(s.end,-length/86400000);
      }
      void refresh();
    }else if(target.name==='adPeriod'){
      if(target.value==='custom'){
        at('[data-ad-range]').hidden=false;
        at('[name=start]').focus();
      }else{
        s.period=target.value;s.page=1;
        at('[data-ad-range]').hidden=true;
        void refresh();
      }
    }else if(target.matches('[data-ad-all-stores],[data-ad-shop]')){
      if(target.hasAttribute('data-ad-all-stores'))for(const shop of root.querySelectorAll('[data-ad-shop]'))shop.checked=false;
      s.stores=[...root.querySelectorAll('[data-ad-shop]:checked')].map(el=>el.value);
      at('[data-ad-all-stores]').checked=!s.stores.length;
      at('.ad-shops summary').innerHTML=shopCaption(s,data);
      s.page=1;
      drawList();
    }else if(target.name==='adSize'){
      s.size=Number(target.value);s.page=1;
      drawList();
      at('[name=adSize]')?.focus({preventScroll:true});
    }
  });
  listen('submit',event=>{
    if(!event.target.matches('[data-ad-range]'))return;
    event.preventDefault();
    const start=at('[name=start]').value,end=at('[name=end]').value;
    if(!start||!end||start>end)return warn('开始日期不能晚于结束日期。');
    if((Date.parse(end)-Date.parse(start))/86400000>=365)return warn('最多选择 365 天。');
    Object.assign(s,{period:'custom',start,end,page:1});
    void refresh();
  });
  listen('click',event=>{
    const panel=at('.ad-shops');
    if(panel?.open&&!panel.contains(event.target))panel.open=false;
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    const {adSpan,adTab,adValue,adStatus,adPage,sort,table:group,direction}=button.dataset;
    if(button.hasAttribute('data-ad-reload'))return void refresh();
    if(adSpan){
      const end=lastLocal(data,s.account);
      Object.assign(s,{period:'custom',start:shiftDay(end,1-Number(adSpan)),end,page:1});
      return void refresh();
    }
    if(adTab){
      s.tab=adTab;
      return delayFocus(button,'[data-ad-tab="'+adTab+'"]',drawSummary);
    }
    if(adValue){
      s.lines=s.lines.includes(adValue)?s.lines.filter(key=>key!==adValue):[...s.lines,adValue];
      return delayFocus(button,'[data-ad-value="'+adValue+'"]',drawSummary);
    }
    if(adStatus){
      s.status=adStatus;s.page=1;
      return delayFocus(button,'[data-ad-status="'+adStatus+'"]',drawList);
    }
    if(adPage){
      s.page=Number(adPage);
      drawList();
      at('.ad-plans')?.focus({preventScroll:true});
      return;
    }
    if(button.hasAttribute('data-ad-old')){
      s.showOld=!s.showOld;s.page=1;
      return delayFocus(button,'[data-ad-old]',drawList);
    }
    if(button.hasAttribute('data-ad-reset')){
      clear();paint();
      at('[name=adQuery]').focus({preventScroll:true});
      return;
    }
    if(sort&&['plans','daily','other'].includes(group)){
      s[group]=s[group]?.key===sort&&s[group].direction==='asc'?null:{key:sort,direction};
      if(group==='plans')s.page=1;
      delayFocus(button,'[data-sort="'+sort+'"][data-table="'+group+'"]',
        group==='plans'?drawList:group==='daily'?drawSummary:drawOther);
    }
  });
  listen('keydown',event=>{
    if(event.key==='Escape'&&at('.ad-shops')?.open){
      at('.ad-shops').open=false;
      at('.ad-shops summary').focus();
    }
  });
  const service={openDialog,request,expired,refresh,listen};
  bindAdConnections(root,state,{...service,
    read:()=>({scope,account:s.account,selected:data?.accounts.find(a=>a.id===s.account)}),
    reset:async(report,notice)=>{
      clear();
      Object.assign(s,{account:'',period:'14',start:'',end:''});
      history.replaceState(history.state,'',pageUrl('ads'));
      await refresh(report);
      if(!root.isConnected||scope?.revision!==report.sampleAdScope.revision)return;
      const header=at('header')||at('.web-ads-empty');
      if(header){
        const label=document.createElement('p');
        label.setAttribute('role','status');
        label.className='ad-connection-result';
        label.textContent=notice;
        header.after(label);
      }
    }
  });
  listen('click',event=>{
    const button=event.target.closest('[data-ad-assign]');
    if(!button||button.disabled)return;
    const notice=msg=>{
      const panel=at('[data-ad-receipt]');
      if(panel)panel.textContent=msg;
    };
    void assignFromAds(root,state,button,[...s.chosen],service,notice);
  });
  const syncBatch=startBatch(root,state,s,()=>data,{...service,onSync:()=>syncStudio()});
  const syncStudio=startStudio(root,state,()=>data,{...service,batchSync:syncBatch,hang});
  await refresh();
  if(hang&&root.isConnected&&data){
    const launch=at('[data-studio="create"]');
    if(hang==='invalid'||!launch)return warn('请从已发布的视频重新打开新建计划。');
    if(launch.disabled)return warn('请先核对上一次操作，再从发布记录打开视频。');
    history.replaceState(history.state,'',pageUrl('ads'));
    launch.click();
  }
}
