import {filterHealthShops,sortHealthShops,shopHealthKey,shopHealthName,healthScoreDistribution,healthRegionLabel,healthSyncTime,formatHealthRate,healthExportSheets,sharedHealthShop,sharedHealthSummary} from './shop-health-model.js';
import {openHealthSuggestion,violationTitle} from './shop-health-suggestion.js';
import {shopHealthWorkbook} from './shop-health-export.js';
import {appealStatusText,canStartAppeal,operationsTimestamp,reviewReplyText} from './operations-model.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safeImage=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:'';}catch{return '';}};
const display=value=>value==null?'—':String(value);
const dateLabel=value=>{if(!value)return '-';const date=new Date(typeof value==='number'&&value<1e12?value*1000:value);return Number.isFinite(date.getTime())?date.toLocaleString():'-';};
const shownDate=value=>{const label=dateLabel(value);return label==='-'?'—':label;};
function syncTime(value){
  const time=healthSyncTime(value);
  return time?`<time datetime="${time.iso}" title="${time.exact}">${time.relative}</time>`:'—';
}
const scoreLabels={normal:'≥180 分',warning:'>80 且 <180 分',danger:'>0 且 ≤80 分',zero:'0 分',unknown:'分数未知'};
const sortLabels={health_score:'健康分',basic_negative_review_rate:'差评率',negative_review_rate:'商责差评率',negative_review_count:'差评数'};
const categories=[['service','服务问题'],['product','商品问题'],['other','其他问题']];
const disabled=label=>`<button type="button" disabled title="仅在已绑定店铺中可用">${esc(label)}</button>`;
const defaults=mode=>({mode,country:'',ignoreStatus:'active',shopStatus:'all',replyStatus:'all',keyword:'',sortBy:mode==='negativeReviews'?'basic_negative_review_rate':'health_score',direction:'desc'});
let workspace;

export function mountShopHealthWorkspace(host,{mode='violations',read,canRead=false,sharedHealth=false,epoch=0,download,onBusy=()=>{}}={}){
  const previous=workspace;previous?.controller.abort();
  if(!host)return;
  const initial=()=>({data:null,error:'',loading:false,filters:{},selected:new Set(),selectedShop:''});
  const local=previous?.epoch===epoch&&canRead?previous.state:initial();
  let state=local,shared=null;
  // Opening either view loads the shared list and the current seller key only.
  let localCollapsed=sharedHealth,localRequested=false;
  if(!local.filters[mode])local.filters[mode]=defaults(mode);
  const controller=new AbortController(),signal=controller.signal;
  workspace={state:local,epoch,controller,render:options=>{if(current())render(state===local?options:{});}};
  const reviews=mode==='negativeReviews';
  const current=()=>!signal.aborted&&host.isConnected;
  const scopeCurrent=()=>workspace?.state===local&&workspace.epoch===epoch;
  const isShared=()=>state!==local;
  const source=()=>isShared()?state.shops:(local.data?[local.data.shop]:[]);
  const currentKey=()=>isShared()?shared.currentShopKey:local.selectedShop;
  // Aurora exports the filtered source order. Sorting and pinning only affect the screen.
  const filteredRows=()=>filterHealthShops(source(),state.filters[mode]);
  const rows=()=>sortHealthShops(filteredRows(),{...state.filters[mode],currentKey:currentKey()});
  function select(key,label,options,unavailable=''){
    const selected=state.filters[mode][key];
    return `<label class="field">${esc(label)}<select data-health-filter="${key}" ${unavailable?'disabled title="'+esc(unavailable)+'"':''}>${options.map(([value,name,disabled])=>
      `<option value="${esc(value)}" ${value===selected?'selected':''}${disabled?' disabled':''}>${esc(name)}</option>`).join('')}</select></label>`;
  }
  const invalidSelection=()=>state.selected.size>0&&chosen().length!==state.selected.size;
  const exportDisabled=all=>state.loading||invalidSelection()||(!all.length&&!state.selected.size);
  let keywordDraft=state.filters[mode].keyword,drawnResults='';
  function commitKeyword(){
    clearTimeout(debounce);
    if(state.filters[mode].keyword===keywordDraft)return false;
    state.filters[mode].keyword=keywordDraft;
    return true;
  }
  function switchSource(next){
    commitKeyword();
    state=next;
    keywordDraft=state.filters[mode].keyword;
    render();
  }
  function setShared(data,actions){
    if(!current()||!sharedHealth)return;
    if(!actions?.scope||data?.healthEnabled!==true||!Array.isArray(data.shops)){
      shared=null;
      local.sharedFilters=null;
      // Only a completed signed-out check may restore an explicit local read on remount.
      const signedOut=actions?.scope===''&&data==null;
      if(!actions?.scope)localRequested=false;
      localCollapsed=!localRequested&&!(signedOut&&(local.data||local.loading));
      switchSource(local);
      return;
    }
    localCollapsed=false;
    localRequested=false;
    const changed=shared?.actions.scope!==actions.scope;
    if(changed){
      if(local.sharedFilters?.scope!==actions.scope)local.sharedFilters={scope:actions.scope,filters:{}};
      shared={...initial(),filters:local.sharedFilters.filters};
      shared.filters[mode]??=defaults(mode);
    }
    shared.actions=actions;
    shared.currentShopKey=data.currentShopKey||'';
    shared.summary=data.summary;
    shared.shops=data.shops.filter(shop=>shop?.key).map(sharedHealthShop);
    // Preserve absent keys and countries until the user changes the range.
    // Emptying either here would silently turn a narrow export into an all-shop export.
    if(changed)switchSource(shared);
    else render();
  }
  const chosen=()=>source().filter(shop=>state.selected.has(shopHealthKey(shop)));
  const needsIgnoreCheck=shop=>isShared()&&shared?.actions.needsRefresh?.(shopHealthKey(shop));
  function ignoreTargets(){
    const targets=chosen();
    const pending=targets.some(needsIgnoreCheck);
    return {restore:targets.every(shop=>shop.ignored),targets,pending};
  }
  function ignoreControl(){
    if(!isShared())return disabled('忽略')+disabled('移除忽略')+(sharedHealth?'':disabled('开启店铺健康统计'));
    if(!state.selected.size||invalidSelection())return '';
    const {restore,targets,pending}=ignoreTargets();
    return `<button type="button" data-health-action="${restore?'restore':'ignore'}" ${state.loading||pending?'disabled':''}
      ${pending?'title="忽略状态待核对，请先刷新列表"':''}>${restore?'移除忽略':'忽略'} (${targets.length})</button>`;
  }
  function shopLabel(row,sortBy){
    const name=`<strong>${esc(shopHealthName(row))}</strong>`;
    if(!isShared())return name+`<span>当前店铺 · ${esc(healthRegionLabel(row))}</span>`;
    const metric=sortBy==='negative_review_count'?
      (row.negative_review_count===0?'好评 '+display(row.positive_review_count):'差评 '+display(row.negative_review_count)):
      sortLabels[sortBy]+' '+(reviews?formatHealthRate(row[sortBy]):display(row.health_score));
    const counts=reviews?`差评 ${display(row.negative_review_count)} · 中评 ${display(row.neutral_review_count)} · 好评 ${display(row.positive_review_count)}`:
      `违规 ${display(row.violation_count)} · 跟进中 ${display(row.actionable_record_count)}`;
    const ignoreFlag=needsIgnoreCheck(row)?'忽略状态待核对':row.ignored?'已忽略':'';
    const flags=[shopHealthKey(row)===currentKey()?'当前店铺':'',ignoreFlag,row.shop_status===3?'关店':row.shop_status==null?'状态未知':''].filter(Boolean);
    return `<span class="health-shop-title">${name}<b>${esc(metric)}</b></span>
      <span>${esc(healthRegionLabel(row))} · 同步 ${syncTime(row.latest_sync_time)}</span>
      <span>${esc(counts)}</span>${flags.length?`<span class="health-shop-flags">${flags.join(' · ')}</span>`:''}`;
  }
  function resultsMarkup(all){
    const filter=state.filters[mode],sortBy=filter.sortBy,shop=all.find(shop=>shopHealthKey(shop)===state.selectedShop)||all[0];
    if(shop)state.selectedShop=shopHealthKey(shop);
    const tools=isShared()&&state.selected.size
      ? ignoreControl()+'<button type="button" data-health-action="clear">取消选择</button>'
      : `<button type="button" data-health-action="sort">${esc(sortLabels[sortBy]+' '+(filter.direction==='desc'?'高→低':'低→高'))}</button>`;
    return `<section class="surface health-shops" aria-label="店铺列表"><div class="toolbar health-shop-head"><label class="check"><input type="checkbox" data-health-select-all ${all.length&&all.every(shop=>state.selected.has(shopHealthKey(shop)))?'checked':''} ${!all.length?'disabled':''}>全选</label>
      ${tools}</div>
      ${all.length?all.map(row=>`<div class="toolbar health-shop-row">
        <input type="checkbox" data-health-select="${esc(shopHealthKey(row))}" aria-label="选择${isShared()?esc(shopHealthName(row)+' '+healthRegionLabel(row)):'当前店铺'}" ${state.selected.has(shopHealthKey(row))?'checked':''}>
        <button type="button" data-health-shop="${esc(shopHealthKey(row))}" aria-current="${row===shop}">
          ${shopLabel(row,sortBy)}
        </button></div>`).join(''):`<p class="secondary-empty">${isShared()&&!state.shops.length?'请在商家后台同步当前店铺完成首次绑定':isShared()||state.data?'没有符合条件的店铺':'尚未读取店铺列表'}</p>`}
      ${isShared()?'':`<div class="toolbar health-shop-actions">${ignoreControl()}</div>`}</section>
      <section class="surface health-details" aria-label="${reviews?'差评':'违规'}明细">${shop?details(shop):'<p class="secondary-empty">选择一个店铺查看健康明细</p>'}</section>`;
  }
  function refreshResults(){
    if(isShared()||!reviews){render({preserveFilters:true});return;}
    const all=rows(),results=host.querySelector('.health-master-detail');
    const markup=resultsMarkup(all);
    if(drawnResults!==markup){results.innerHTML=markup;drawnResults=markup;}
    host.querySelector('[data-health-action="export"]').disabled=exportDisabled(all);
  }
  let rendering=false,pendingFocus=null;
  function sourceControls(){
    if(!shared)return '';
    return `<div class="toolbar health-sources" data-health-sources role="group" aria-label="数据来源">
      <button type="button" data-health-action="shared" aria-pressed="${isShared()}">已绑定店铺 (${shared.shops.length})</button>
      <button type="button" data-health-action="current" aria-pressed="${!isShared()}">当前店铺</button>
      <span class="muted">${isShared()?'查看已同步的数据，手动同步只处理当前商家后台。':'本次读取只查看当前店铺，不上传数据。'}</span>
    </div>`;
  }
  function sharedStatus(all,summary){
    const hidden=state.selected.size-all.filter(shop=>state.selected.has(shopHealthKey(shop))).length;
    const range=`全部已绑定店铺 · ${summary.coverage} 家有${reviews?'差评':'违规'}数据 · 列表筛选出 ${all.length} 家`;
    const selection=invalidSelection()?'部分已选店铺已不在列表，请取消选择后重新勾选':
      state.selected.size?`已选 ${state.selected.size} 家${hidden?'（含筛选外 '+hidden+' 家）':''}`:'';
    return [range,selection,state.loading?'正在更新…':''].filter(Boolean).join(' · ');
  }
  function render({preserveFilters=false}={}){
    if(rendering)return;
    if(!preserveFilters)host.querySelector?.('dialog.health-suggestion[open]')?.close();
    if(localCollapsed){
      host.innerHTML=`<div class="health-workspace"><div class="health-line">
        <button type="button" data-health-action="read" ${!canRead||local.loading?'disabled':''}>仅读取当前店铺</button>
        <span>${canRead?'仅在本地查看，不上传数据。':'请在已登录的商家后台打开此页。'}</span>
      </div></div>`;
      return;
    }
    const focused=host.ownerDocument?.activeElement;
    const focusAttribute=focused&&host.contains(focused)&&['data-health-filter','data-health-action','data-health-select-all','data-health-select','data-health-shop'].find(attribute=>focused.hasAttribute(attribute));
    const focus=focusAttribute?{attribute:focusAttribute,value:focused.getAttribute(focusAttribute),index:[...host.querySelectorAll(`[${focusAttribute}]`)].filter(node=>node.getAttribute(focusAttribute)===focused.getAttribute(focusAttribute)).indexOf(focused),start:focused.selectionStart,end:focused.selectionEnd,
      draft:focused.matches('input[type=search]')?focused.value:null}:focused&&focused===host.ownerDocument?.body?pendingFocus:null;
    pendingFocus=null;
    const all=rows(),filter=state.filters[mode];
    drawnResults=resultsMarkup(all);
    const loaded=state.data?.shop;
    const count=reviews?loaded?.negative_review_count:loaded?.violation_count;
    const affected=count==null?null:Number(count>0);
    // Aurora v3.3.2 computes the distribution before keyword and score filtering.
    // The product-issue tile belongs to that distribution, the other tiles to all bound shops.
    const distributionRows=filterHealthShops(source(),{...filter,keyword:'',minHealthScore:undefined});
    const summary=isShared()?sharedHealthSummary(source(),mode,distributionRows,shared.summary):null;
    const statusKnown=summary?summary.statusCoverage>0:[2,3].includes(loaded?.shop_status);
    const statusHint=filter.shopStatus==='normal'?'，正常筛选仅排除关店':reviews?'':'，关店数只统计已知状态';
    const statusNote=summary&&summary.statusCoverage<source().length?`${source().length-summary.statusCoverage} 家店铺状态未知${statusHint}。`:'';
    const scopeNote=summary?(reviews?'商品问题与分布同范围，搜索只筛选列表。':'搜索和健康分门槛只筛选列表。'):'';
    const note=[scopeNote,statusNote,summary?.incomplete?'数据不完整，仅统计已取得的内容。':'',
      sharedHealth&&!isShared()?'仅显示当前店铺。':'缺失值显示 —。',
      reviews?'近 30 天差评只计 1–2 星，问题分布取自 TikTok 商责数据，回复状态按店铺筛选。':'跟进中含正在审核的申诉。申诉资格和期限以每条违规的明细为准。'].join('');
    const countries=[...new Map(source().map(shop=>[shop.seller_shop_region||shop.region_code||'-',healthRegionLabel(shop)]))].filter(([code])=>code!=='-').sort();
    if(filter.country&&!countries.some(([code])=>code===filter.country))countries.push([filter.country,filter.country+'（暂无店铺）']);
    const stats=summary?summary.stats:reviews?[
      ['近30天差评',count],['商责差评率',formatHealthRate(loaded?.negative_review_rate)],['商品问题',loaded?.negative_review_stats?.product_count],
      ['有差评店铺',affected],['差评率',formatHealthRate(loaded?.basic_negative_review_rate)],['已绑定店铺',null]
    ]:[
      ['健康分',loaded?.health_score],['违规记录',count],['有违规店铺',affected],
      ['跟进中',loaded?.actionable_record_count],['关店',statusKnown?Number(loaded.shop_status===3):null],['已绑定店铺',null]
    ];
    rendering=true;
    try{
      const markup=`<div class="workspace-stack secondary-workspace health-workspace">${shared?sourceControls():`<p class="notice">${sharedHealth?'当前店铺数据来自已登录的商家后台。已同步的多店数据可在 TK运营中心查看。':'当前仅能读取已登录的商家店铺。请在星轨插件登录并确认绑定后，在 TK运营中心查看多店数据。'}</p>`}
      ${!canRead&&!isShared()?'<p role="status">请在已登录的商家后台打开此页。</p>':''}
      <div data-health-notices>${state.error?`<p class="notice error" role="alert">${esc(state.error)}</p>`:''}${(state.data?.warnings||[]).map(warning=>`<p class="notice error" role="alert">${esc(warning)}</p>`).join('')}</div>
      <section class="surface health-summary">
      <div class="health-command-head"><p class="health-read-status" role="status">${summary?sharedStatus(all,summary):state.loading?'正在加载店铺健康数据…':state.data?'当前店铺 ID '+esc(loaded.shop_id)+' · 最近读取 '+esc(dateLabel(state.data.finishedAt)):'尚未读取店铺健康数据'}</p>
      <div class="toolbar"><button type="button" data-health-action="export" title="导出已选店铺，未勾选时导出筛选结果" ${exportDisabled(all)?'disabled':''}>${state.selected.size?'导出 ('+state.selected.size+')':'导出'}</button>
      ${sharedHealth?'':`<button type="button" class="primary" data-health-action="read" ${!canRead||state.loading?'disabled':''}>同步当前店铺</button>`}${isShared()?`<button type="button" data-health-action="refresh-shared" ${state.loading?'disabled':''}>刷新列表</button>`:`<button type="button" data-health-action="read" ${!canRead||state.loading?'disabled':''}>${shared?'刷新当前店数据':'刷新'}</button>`}</div>
      </div>
      <dl class="health-stat-grid ${summary?'health-stat-shared':''}">${stats.map(([label,value])=>`<div class="health-stat"><dt>${esc(label)}</dt><dd>${esc(display(value))}</dd></div>`).join('')}</dl>
      <div class="health-distribution"><h2>${reviews?'差评问题分布':'健康分分布'}${summary?(reviews?' · '+distributionRows.length+' 家 · 共 '+esc(display(summary.issues.total))+' 条':' · 共 '+distributionRows.length+' 店'):''}</h2><div class="health-distribution-items">${distribution(loaded,distributionRows,summary)}</div></div>
      <p class="muted health-metric-note">${esc(note)}</p>
      </section>
      <section class="surface health-filters" aria-label="筛选店铺"><div class="fields">
      <label class="field health-search">搜索店铺<input type="search" data-health-filter="keyword" value="${esc(keywordDraft)}" placeholder="店铺名称、地区或 ID"></label>
      ${select('country','国家 / 地区',[['','全部国家'],...countries])}
      ${select('ignoreStatus','忽略状态',[['active','未忽略'],['ignored','已忽略'],['all','忽略:全部']],!isShared()?'仅已绑定店铺支持忽略筛选':'')}
      ${select('shopStatus','店铺状态',[['all','全部状态'],['normal','正常'],['banned','关店']],!statusKnown&&filter.shopStatus==='all'?'暂无店铺状态数据':'')}
      ${reviews?select('replyStatus','回复状态',[['all','回复:全部'],['unreplied','有未回复'],['replied','已全回复']])+select('sortBy','排序字段',[['basic_negative_review_rate','差评率'],['negative_review_rate','商责差评率'],['negative_review_count','差评数排序']]):''}
      <label class="field">${reviews?'差评数 ≥':'健康分 >'}<input type="number" step="any" min="0" placeholder="不限" data-health-filter="${reviews?'minNegativeReviewCount':'minHealthScore'}" value="${esc(filter[reviews?'minNegativeReviewCount':'minHealthScore']??'')}"></label>
      </div></section>
      <div class="split health-master-detail">${drawnResults}</div></div>`;
      if(preserveFilters&&host.querySelector?.('.health-filters')){
        const next=host.ownerDocument.createElement('template');next.innerHTML=markup;
        for(const selector of ['[data-health-notices]','.health-read-status','.health-stat-grid','.health-summary .health-distribution','.health-metric-note',
          '.health-master-detail','[data-health-action="export"]','[data-health-filter="country"]',...(reviews?['[data-health-filter="sortBy"]']:[])]){
          const control=host.querySelector(selector),fresh=next.content.querySelector(selector);
          if(control.innerHTML!==fresh.innerHTML)control.innerHTML=fresh.innerHTML;
        }
        const buttons=host.querySelectorAll('[data-health-action="read"],[data-health-action="export"],[data-health-filter="shopStatus"]');
        const updated=next.content.querySelectorAll('[data-health-action="read"],[data-health-action="export"],[data-health-filter="shopStatus"]');
        for(const [index,control] of buttons.entries()){
          control.disabled=updated[index].disabled;
          if(control.title!==updated[index].title)control.title=updated[index].title;
        }
      }else host.innerHTML=markup;
      const allBox=host.querySelector?.('[data-health-select-all]');
      if(allBox)allBox.indeterminate=state.selected.size>0&&!allBox.checked;
    }finally{rendering=false;}
    if(focus){
      const control=[...host.querySelectorAll(`[${focus.attribute}]`)].filter(node=>node.getAttribute(focus.attribute)===focus.value)[focus.index];
      if(control?.disabled)pendingFocus=focus;
      else if(control){
        if(focus.draft!==null)control.value=focus.draft;
        control.focus({preventScroll:true});
        if(typeof focus.start==='number')try{control.setSelectionRange(focus.start,focus.end);}catch{}
      }
    }
  }
  function issueRatio(count,total){
    return Number.isFinite(count)&&Number.isFinite(total)&&total>0&&count>=0&&count<=total?count/total:null;
  }
  function issueMetric(key,label,count,rate,aggregate=false,source=''){
    const bar=Number.isFinite(rate)&&rate>=0&&rate<=1?`<progress aria-hidden="true" max="1" value="${aggregate?Math.round(rate*100)/100:rate}"></progress>`:'';
    return `<span class="health-issue health-issue-${key}">${label} <b>${esc(display(count))}</b> · ${esc(formatHealthRate(rate))}${source}${bar}</span>`;
  }
  function shopIssues(shop){
    const stats=shop.negative_review_stats;
    if(!stats)return '<p>尚未取得差评率表现数据</p>';
    return categories.map(([key,label])=>{
      const count=stats[key+'_count'];
      const rate=stats[key+'_rate'],ratio=issueRatio(count,stats.total_count);
      return issueMetric(key,label,count,rate??ratio,false,rate!=null?'（平台比率）':ratio!=null?'（商责差评占比）':'');
    }).join('');
  }
  function distribution(shop,all,summary){
    if(!shop&&!summary)return '<p>尚未读取统计</p>';
    if(reviews){
      if(!summary)return shopIssues(shop);
      const {issues}=summary;
      return categories.map(([key,label])=>{
        // Do not divide counts from one set of shops by a total from a different set.
        const comparable=all.every(row=>{
          const stats=row.negative_review_stats;
          return Number.isFinite(stats?.[key+'_count'])===Number.isFinite(stats?.total_count);
        });
        const rate=issueRatio(issues[key],issues.total);
        return issueMetric(key,label,issues[key],comparable?rate:null,true);
      }).join('');
    }
    return `<div class="health-score-bars">${healthScoreDistribution(all).map(({key,count,width})=>
      `<div class="health-score-${key}">${esc(scoreLabels[key])} <b>${count}</b><progress aria-hidden="true" max="100" value="${width}"></progress></div>`).join('')}</div>`;
  }
  function image(value,label){const url=safeImage(value);return url?`<button type="button" data-action="preview-product-image" data-image="${esc(url)}" aria-label="预览${esc(label)}"><img src="${esc(url)}" alt="${esc(label)}" loading="lazy" referrerpolicy="no-referrer" width="72" height="72"></button>`:'';}
  function reviewItem(review){
    const status=reviewReplyText(review);
    return `<article>
      <div class="health-line"><h3>${esc(review.star_level)} 星差评</h3>
        <span class="health-state ${status==='已回复'?'health-normal':status==='未回复'?'health-warning':''}">${status}</span>
        <span>${esc(dateLabel(review.review_time))} · 买家 ${esc(review.user_name||'—')}</span></div>
      <p class="health-comment">${esc(review.review_text||'暂无评价内容')}</p>
      <div class="health-media">${review.review_image_urls.map(url=>image(url,'买家评论图片')).join('')}</div>
      ${review.reply_text?`<p class="health-reply">店铺回复　${esc(review.reply_text)}</p>`:''}
      <div class="health-item">${image(review.product_image_url,'商品图片')}<div>
        <p>${esc(review.product_name)} · SKU ${esc(review.sku_specification||review.sku_id)}</p>
        <div class="health-line"><span>订单 ID ${esc(review.order_id)}</span><span>评价 ID ${esc(review.review_id)}</span></div>
      </div></div>
    </article>`;
  }
  function violationItem(record,index){
    const status=appealStatusText(record),deadline=operationsTimestamp(record.appeal_deadline);
    const eligible=deadline&&deadline<=Date.now()?false:canStartAppeal(record);
    return `<article>
      <div class="health-line"><h3>${esc(violationTitle(record))}</h3>
        ${typeof eligible==='boolean'?`<span class="health-state ${eligible?'health-warning':''}">${eligible?'可申诉':'不可申诉'}</span>`:''}
        <span>${esc(dateLabel(record.violation_create_time))}</span></div>
      <p>原因　${esc(record.reason||'—')}</p><p>处罚　${esc(record.punishment||'—')}</p>
      <div class="health-line"><span>申诉期限 ${record.appeal_deadline?esc(dateLabel(record.appeal_deadline)):'—'}</span>
        ${status?`<span>申诉状态 ${esc(status)}</span>`:record.appeal_status!=null?`<span>申诉状态代码 ${esc(record.appeal_status)}</span>`:''}</div>
      <div class="health-line"><span>记录 ID ${esc(record.record_id||'—')}</span><span>执法 ID ${esc(record.enforcement_plan_id||'—')}</span></div>
      ${record.suggestion?`<button type="button" data-health-suggestion="${index}" aria-haspopup="dialog">查看官方建议</button>`:''}
    </article>`;
  }
  function healthBadge(shop){
    if(shop.shop_status===3)return '<span class="health-state health-danger">关店</span>';
    if(reviews)return '';
    switch(shop.health_status){
      case 'healthy':return '<span class="health-state health-normal">暂无违规</span>';
      case 'watch':return '<span class="health-state health-warning">需关注</span>';
      case 'action_required':return '<span class="health-state health-warning">跟进中</span>';
      default:return '';
    }
  }
  function details(shop){
    const list=reviews?shop.recent_negative_reviews:shop.recent_records;
    const complete=reviews?shop.reviews_complete:shop.violations_complete;
    const observed=reviews?shop.reviewUpdated:shop.violationUpdated;
    const stale=reviews?shop.reviewStale:shop.violationStale;
    const section=reviews?'差评':'违规';
    const ignoreNote=needsIgnoreCheck(shop)?'上次为'+(shop.ignored?'已忽略':'未忽略')+'，请刷新核对':shop.ignored?'已忽略，暂停同步':'';
    const syncInfo=['最近同步 '+syncTime(shop.latest_sync_time),
      !observed?section+'暂无已同步数据':observed!==shop.latest_sync_time?section+'数据时间 '+esc(shownDate(observed)):'',
      stale?section+'最近读取失败或未读完':'',ignoreNote].filter(Boolean).join(' · ');
    const stats=shop.negative_review_stats;
    const period=reviews&&stats?.stats_start_time>0&&stats.stats_end_time>0?
      ` · 商责统计 ${esc(shownDate(stats.stats_start_time))} 至 ${esc(shownDate(stats.stats_end_time))}`:'';
    const summary=reviews?
      `近30天差评 ${esc(display(shop.negative_review_count))} · 中评 ${esc(display(shop.neutral_review_count))} · 好评 ${esc(display(shop.positive_review_count))} · 差评率 ${esc(formatHealthRate(shop.basic_negative_review_rate))} · 商责差评率 ${esc(formatHealthRate(shop.negative_review_rate))} · 最近差评 ${esc(shownDate(shop.latest_negative_review_time))}`:
      `违规记录 ${esc(display(shop.violation_count))} · 跟进中 ${esc(display(shop.actionable_record_count))} · 最近违规 ${esc(shownDate(shop.latest_violation_time))}`;
    const name=shopHealthName(shop);
    const head=`<div class="health-detail-head">
      <div class="health-line"><h2>${esc(name)}</h2>${shop.shop_name&&shop.shop_name!==name?`<span>${esc(shop.shop_name)}</span>`:''}<span>店铺 ID ${esc(shop.shop_id)} · ${esc(healthRegionLabel(shop))}</span><span>健康分 ${esc(display(shop.health_score))}</span>${healthBadge(shop)}</div>
      <p>${summary}${period}</p>
      ${isShared()?`<p class="${stale?'health-incomplete':''}">${syncInfo}</p>`:''}
      ${list&&!complete?'<p class="health-incomplete">记录未读完，仅展示已读取的明细。</p>':''}
      ${isShared()&&reviews?`<div class="health-distribution health-shop-issues"><h3>差评问题拆分 · 商责差评 ${esc(display(shop.negative_review_stats?.total_count))}</h3><div class="health-distribution-items">${shopIssues(shop)}</div></div>`:''}
    </div>`;
    if(!list)return head+`<p class="secondary-empty">尚未读取${reviews?'差评':'违规'}明细</p>`;
    if(!list.length)return head+`<p class="secondary-empty">${complete?'该店铺':'已读取部分中'}暂无${reviews?'近30天 1–2 星差评':'违规记录'}</p>`;
    return head+list.map(reviews?reviewItem:violationItem).join('');
  }
  async function load(){
    if(!canRead||local.loading||isShared())return;
    local.loading=true;local.error='';onBusy(true);render({preserveFilters:true});
    try{const data=await read({expected:local.data?.context});if(!scopeCurrent())return;local.data=data;local.selected.clear();local.selectedShop=shopHealthKey(data.shop);}
    catch(error){if(scopeCurrent()){local.data=null;local.selected.clear();local.error=error.message;}}
    finally{local.loading=false;onBusy(false);if(scopeCurrent())workspace.render({preserveFilters:true});}
  }
  async function updateShared(action){
    const active=shared;
    if(!active||!isShared()||active.loading)return;
    const {restore,targets,pending}=ignoreTargets();
    const refresh=action==='refresh-shared';
    if(!refresh&&(pending||invalidSelection()||!targets.length||(action==='restore')!==restore))return;
    active.loading=true;active.error='';render();
    try{
      if(refresh)await active.actions.refresh();
      else{
        await active.actions.ignore(targets.map(shopHealthKey),action==='ignore');
        active.selected.clear();
      }
    }catch(error){active.error=error.message;}
    finally{
      active.loading=false;
      if(current()&&active===shared&&isShared())render();
    }
  }
  host.addEventListener('click',async event=>{
    const target=event.target.closest('button');if(!target)return;
    if(target.dataset.healthSuggestion!==undefined&&!reviews){
      const shop=source().find(row=>shopHealthKey(row)===state.selectedShop);
      openHealthSuggestion(host,target,shop?.recent_records?.[target.dataset.healthSuggestion],signal);
      return;
    }
    const action=target.dataset.healthAction;
    if(action==='current'||action==='shared'){
      if(!shared)return;
      switchSource(action==='current'?local:shared);
      if(action==='current'&&!local.data)await load();
      return;
    }
    if(['refresh-shared','ignore','restore'].includes(action)){await updateShared(action);return;}
    if(action==='clear'){state.selected.clear();render();return;}
    if(action==='read'&&canRead&&!local.loading){
      if(localCollapsed){localRequested=true;localCollapsed=false;}
      await load();
    }
    if(target.dataset.healthAction==='sort'){state.filters[mode].direction=state.filters[mode].direction==='desc'?'asc':'desc';render();}
    if(target.dataset.healthShop){state.selectedShop=target.dataset.healthShop;render();}
    if(target.dataset.healthAction==='export'){
      if(commitKeyword())render({preserveFilters:true});
      const shops=state.selected.size?chosen():filteredRows();
      if(!shops.length||state.loading||invalidSelection())return;
      const sheets=healthExportSheets(shops,mode,{selected:state.selected,formatDate:dateLabel});
      download(shopHealthWorkbook(sheets),`店铺健康_${shops.length}店_${new Date().toISOString().replace(/\D/g,'').slice(0,12)}.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
  },{signal});
  host.addEventListener('change',event=>{
    const target=event.target,key=target.dataset.healthFilter;
    if(key&&target.matches('select')){state.filters[mode][key]=target.value;refreshResults();}
    if(key&&target.matches('input[type="number"]'))target.value=state.filters[mode][key]??'';
    if(target.hasAttribute('data-health-select-all')){commitKeyword();state.selected=target.checked?new Set(filteredRows().map(shopHealthKey)):new Set();render();}
    if(target.dataset.healthSelect){if(target.checked)state.selected.add(target.dataset.healthSelect);else state.selected.delete(target.dataset.healthSelect);render();}
  },{signal});
  let debounce;
  host.addEventListener('input',event=>{
    const input=event.target,key=input.dataset.healthFilter;
    if(key==='keyword'){
      keywordDraft=input.value;
      clearTimeout(debounce);
      debounce=setTimeout(()=>{if(current()&&commitKeyword())refreshResults();},300);
    }else if(key&&input.matches('input[type="number"]')&&!input.validity.badInput){
      state.filters[mode][key]=input.value===''?undefined:Math.max(0,input.valueAsNumber);
      refreshResults();
    }
  },{signal});
  signal.addEventListener('abort',()=>clearTimeout(debounce),{once:true});
  render();
  return {setShared};
}
