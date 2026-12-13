import {filterHealthShops,sortHealthShops,shopHealthKey,shopHealthName,healthScoreGroup,formatHealthRate,healthExportSheets} from './shop-health-model.js';
import {shopHealthWorkbook} from './shop-health-export.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safeImage=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:'';}catch{return '';}};
const display=value=>value==null?'—':String(value);
const dateLabel=value=>{if(!value)return '-';const date=new Date(typeof value==='number'&&value<1e12?value*1000:value);return Number.isFinite(date.getTime())?date.toLocaleString():'-';};
const disabled=label=>`<button type="button" disabled title="原作者跨店服务暂未接入">${esc(label)}</button>`;
const defaults=mode=>({mode,country:'',ignoreStatus:'active',shopStatus:'all',replyStatus:'all',keyword:'',sortBy:mode==='negativeReviews'?'basic_negative_review_rate':'health_score',direction:'desc'});
let workspace;

export function mountShopHealthWorkspace(host,{mode='violations',read,canRead=false,epoch=0,download,onBusy=()=>{}}={}){
  const previous=workspace;previous?.controller.abort();
  if(!host)return;
  const state=previous?.epoch===epoch&&canRead?previous.state:{data:null,error:'',loading:false,filters:{},selected:new Set(),selectedShop:''};
  if(!state.filters[mode])state.filters[mode]=defaults(mode);
  const controller=new AbortController(),signal=controller.signal;
  workspace={state,epoch,controller,render:options=>{if(current())render(options);}};
  const reviews=mode==='negativeReviews';
  const current=()=>!signal.aborted&&host.isConnected;
  const scopeCurrent=()=>workspace?.state===state&&workspace.epoch===epoch;
  const rows=()=>sortHealthShops(filterHealthShops(state.data?[state.data.shop]:[],state.filters[mode]),{...state.filters[mode],currentKey:state.data?shopHealthKey(state.data.shop):''});
  const choice=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
  const select=(key,label,options,{pending=false}={})=>`<label class="field">${esc(label)}<select data-health-filter="${key}" ${pending?'disabled title="原作者跨店服务暂未接入"':''}>${options.map(([value,label])=>choice(value,label,state.filters[mode][key])).join('')}</select></label>`;
  const exportDisabled=all=>state.loading||(!all.length&&!state.selected.size);
  let keywordDraft=state.filters[mode].keyword,drawnResults='';
  function resultsMarkup(all){
    const filter=state.filters[mode],shop=all.find(shop=>shopHealthKey(shop)===state.selectedShop)||all[0];
    if(shop)state.selectedShop=shopHealthKey(shop);
    return `<section class="surface health-shops" aria-label="店铺列表"><div class="toolbar health-shop-head"><label class="check"><input type="checkbox" data-health-select-all ${all.length&&all.every(shop=>state.selected.has(shopHealthKey(shop)))?'checked':''} ${!all.length?'disabled':''}>全选</label>
      <button type="button" data-health-action="sort">${esc((reviews?{basic_negative_review_rate:'差评率',negative_review_rate:'商责差评率',negative_review_count:'差评数'}[filter.sortBy]:'健康分')+' '+(filter.direction==='desc'?'高→低':'低→高'))}</button></div>
      ${all.length?all.map(row=>`<div class="toolbar health-shop-row">
        <input type="checkbox" data-health-select="${esc(shopHealthKey(row))}" aria-label="选择当前店铺" ${state.selected.has(shopHealthKey(row))?'checked':''}>
        <button type="button" data-health-shop="${esc(shopHealthKey(row))}" aria-current="${row===shop}">
          <strong>${esc(shopHealthName(row))}</strong><span>当前店铺 · ${esc(row.region_code)}</span>
        </button></div>`).join(''):`<p class="secondary-empty">${state.data?'没有符合条件的店铺':'尚未读取店铺列表'}</p>`}
      <div class="toolbar health-shop-actions">${disabled('忽略')}${disabled('移除忽略')}${disabled('开启店铺健康统计')}</div></section>
      <section class="surface health-details" aria-label="${reviews?'差评':'违规'}明细">${shop?details(shop):'<p class="secondary-empty">选择一个店铺查看健康明细</p>'}</section>`;
  }
  function refreshResults(){
    const all=rows(),results=host.querySelector('.health-master-detail');
    const markup=resultsMarkup(all);
    if(drawnResults!==markup){results.innerHTML=markup;drawnResults=markup;}
    host.querySelector('[data-health-action="export"]').disabled=exportDisabled(all);
  }
  let rendering=false,pendingFocus=null;
  function render({preserveFilters=false}={}){
    if(rendering)return;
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
    const stats=reviews?[
      ['近30天差评',count],['商责差评率',formatHealthRate(loaded?.negative_review_rate)],['商品问题',loaded?.negative_review_stats?.product_count],
      ['有差评店铺',affected],['差评率',null],['已绑定店铺',null]
    ]:[
      ['健康分',loaded?.health_score],['违规记录',count],['有违规店铺',affected],
      ['待处理/可申诉',null],['关店',null],['已绑定店铺',null]
    ];
    rendering=true;
    try{
      const markup=`<div class="workspace-stack secondary-workspace health-workspace"><p class="notice">当前店铺只读：从已登录商家会话读取。原作者跨店绑定、忽略和健康统计设置暂未接入。</p>
      ${!canRead?'<p role="status">请在已登录的商家后台打开此页。</p>':''}
      <div data-health-notices>${state.error?`<p class="notice error" role="alert">${esc(state.error)}</p>`:''}${(state.data?.warnings||[]).map(warning=>`<p class="notice error" role="alert">${esc(warning)}</p>`).join('')}</div>
      <section class="surface health-summary">
      <div class="health-command-head"><p class="health-read-status" role="status">${state.loading?'正在加载店铺健康数据…':state.data?'当前店铺 ID '+esc(loaded.shop_id)+' · 最近读取 '+esc(dateLabel(state.data.finishedAt)):'尚未读取店铺健康数据'}</p>
      <div class="toolbar"><button type="button" data-health-action="export" title="导出已选店铺，未勾选时导出筛选结果" ${exportDisabled(all)?'disabled':''}>${state.selected.size?'导出 ('+state.selected.size+')':'导出'}</button>
      <button type="button" class="primary" data-health-action="read" ${!canRead||state.loading?'disabled':''}>同步当前店铺</button><button type="button" data-health-action="read" ${!canRead||state.loading?'disabled':''}>刷新</button></div>
      </div>
      <dl class="health-stat-grid">${stats.map(([label,value])=>`<div class="health-stat"><dt>${esc(label)}</dt><dd>${esc(display(value))}</dd></div>`).join('')}</dl>
      <div class="health-distribution"><h2>${reviews?'差评问题分布':'健康分分布'}</h2><div class="health-distribution-items">${distribution(loaded)}</div></div>
      <p class="muted health-metric-note">未提供的指标显示 —。${reviews?'近 30 天差评只计已读取的 1–2 星评价。问题分布来自 TikTok 商责差评率表现。回复状态按店铺筛选。':'申诉资格和期限以每条违规的明细为准。'}</p>
      </section>
      <section class="surface health-filters" aria-label="筛选店铺"><div class="fields">
      <label class="field health-search">搜索店铺<input type="search" data-health-filter="keyword" value="${esc(keywordDraft)}" placeholder="店铺名称、地区或 ID"></label>
      ${select('country','国家 / 地区',[['','全部国家'],...(loaded?[[loaded.seller_shop_region,loaded.country_name||loaded.seller_shop_region]]:[])])}
      ${select('ignoreStatus','忽略状态',[['active','未忽略'],['ignored','已忽略'],['all','忽略:全部']],{pending:true})}
      ${select('shopStatus','店铺状态',[['all','全部状态'],['normal','正常'],['banned','关店']],{pending:loaded?.shop_status==null})}
      ${reviews?select('replyStatus','回复状态',[['all','回复:全部'],['unreplied','有未回复'],['replied','已全回复']])+select('sortBy','排序字段',[['basic_negative_review_rate','差评率'],['negative_review_rate','商责差评率'],['negative_review_count','差评数排序']]):''}
      <label class="field">${reviews?'差评数 ≥':'健康分 >'}<input type="number" step="any" min="0" placeholder="不限" data-health-filter="${reviews?'minNegativeReviewCount':'minHealthScore'}" value="${esc(filter[reviews?'minNegativeReviewCount':'minHealthScore']??'')}"></label>
      </div></section>
      <div class="split health-master-detail">${drawnResults}</div></div>`;
      if(preserveFilters&&host.querySelector?.('.health-filters')){
        const next=host.ownerDocument.createElement('template');next.innerHTML=markup;
        for(const selector of ['[data-health-notices]','.health-read-status','.health-stat-grid','.health-distribution-items',
          '.health-master-detail','[data-health-action="export"]','[data-health-filter="country"]']){
          const control=host.querySelector(selector),fresh=next.content.querySelector(selector);
          if(control.innerHTML!==fresh.innerHTML)control.innerHTML=fresh.innerHTML;
        }
        const buttons=host.querySelectorAll('[data-health-action="read"],[data-health-action="export"],[data-health-filter="shopStatus"]');
        const updated=next.content.querySelectorAll('[data-health-action="read"],[data-health-action="export"],[data-health-filter="shopStatus"]');
        for(const [index,control] of buttons.entries())control.disabled=updated[index].disabled;
      }else host.innerHTML=markup;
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
  function distribution(shop){
    if(!shop)return '<p>尚未读取统计</p>';
    if(reviews){
      const stats=shop.negative_review_stats;
      if(!stats)return '<p>尚未取得差评率表现数据</p>';
      return [['service','服务问题'],['product','商品问题'],['other','其他问题']].map(([key,label])=>
        `<span>${label} <b>${esc(display(stats[key+'_count']))}</b> · ${esc(formatHealthRate(stats[key+'_rate']))}</span>`).join('');
    }
    const group=healthScoreGroup(shop.health_score);
    return [['normal','正常 ≥180'],['warning','警告 >80 且 <180'],['danger','危险 1–80'],['zero','0 分'],['unknown','未同步']].map(([key,label])=>
      `<span class="${group===key?'health-'+key:''}">${esc(label)} <b>${Number(group===key)}</b></span>`).join('');
  }
  function image(value,label){const url=safeImage(value);return url?`<button type="button" data-action="preview-product-image" data-image="${esc(url)}" aria-label="预览${esc(label)}"><img src="${esc(url)}" alt="${esc(label)}" loading="lazy" referrerpolicy="no-referrer" width="72" height="72"></button>`:'';}
  function reviewItem(review){
    return `<article>
      <div class="health-line"><h3>${esc(review.star_level)} 星差评</h3>
        <span class="health-state ${review.is_replied?'health-normal':'health-warning'}">${review.is_replied?'已回复':'未回复'}</span>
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
  function violationItem(record){
    return `<article>
      <div class="health-line"><h3>${esc(record.violation_type||record.reason||record.record_id)}</h3>
        ${typeof record.can_appeal==='boolean'?`<span class="health-state ${record.can_appeal?'health-warning':''}">${record.can_appeal?'可申诉':'不可申诉'}</span>`:''}
        <span>${esc(dateLabel(record.violation_create_time))}</span></div>
      <p>原因　${esc(record.reason||'—')}</p><p>处罚　${esc(record.punishment||'—')}</p>
      <div class="health-line"><span>申诉期限 ${record.appeal_deadline?esc(dateLabel(record.appeal_deadline)):'—'}</span>
        ${record.appeal_status!=null?`<span>申诉状态代码 ${esc(record.appeal_status)}</span>`:''}</div>
      <div class="health-line"><span>记录 ID ${esc(record.record_id||'—')}</span><span>执法 ID ${esc(record.enforcement_plan_id||'—')}</span></div>
      ${record.suggestion?`<details><summary>查看官方建议</summary><p class="health-reply">${esc(record.suggestion)}</p></details>`:''}
    </article>`;
  }
  function details(shop){
    const list=reviews?shop.recent_negative_reviews:shop.recent_records;
    const complete=reviews?shop.reviews_complete:shop.violations_complete;
    const summary=reviews?
      `近30天差评 ${esc(display(shop.negative_review_count))} · 中评 ${esc(display(shop.neutral_review_count))} · 好评 ${esc(display(shop.positive_review_count))} · 差评率 — · 商责差评率 ${esc(formatHealthRate(shop.negative_review_rate))}`:
      `违规记录 ${esc(display(shop.violation_count))} · 待处理/可申诉 — · 最近违规 ${esc(dateLabel(shop.latest_violation_time))}`;
    const head=`<div class="health-detail-head">
      <div class="health-line"><h2>${esc(shopHealthName(shop))}</h2><span>店铺 ID ${esc(shop.shop_id)} · ${esc(shop.region_code)}</span><span>健康分 ${esc(display(shop.health_score))}</span></div>
      <p>${summary}</p>
      ${list&&!complete?'<p class="health-incomplete">记录未读完，仅展示已读取的明细。</p>':''}
    </div>`;
    if(!list)return head+`<p class="secondary-empty">尚未读取${reviews?'差评':'违规'}明细</p>`;
    if(!list.length)return head+`<p class="secondary-empty">${complete?'当前店铺':'已读取部分中'}暂无${reviews?'近30天 1–2 星差评':'违规记录'}</p>`;
    return head+list.map(reviews?reviewItem:violationItem).join('');
  }
  async function load(){
    if(!canRead||state.loading)return;
    state.loading=true;state.error='';onBusy(true);render({preserveFilters:true});
    try{const data=await read({expected:state.data?.context});if(!scopeCurrent())return;state.data=data;state.selected.clear();state.selectedShop=shopHealthKey(data.shop);}
    catch(error){if(scopeCurrent()){state.data=null;state.selected.clear();state.error=error.message;}}
    finally{state.loading=false;onBusy(false);if(scopeCurrent())workspace.render({preserveFilters:true});}
  }
  host.addEventListener('click',async event=>{
    const target=event.target.closest('button');if(!target)return;
    if(target.dataset.healthAction==='read')await load();
    if(target.dataset.healthAction==='sort'){state.filters[mode].direction=state.filters[mode].direction==='desc'?'asc':'desc';render();}
    if(target.dataset.healthShop){state.selectedShop=target.dataset.healthShop;render();}
    if(target.dataset.healthAction==='export'){
      const shops=state.selected.size?[state.data?.shop].filter(Boolean):rows();
      const sheets=healthExportSheets(shops,mode,{selected:state.selected,formatDate:dateLabel});
      download(shopHealthWorkbook(sheets),`店铺健康_${shops.length}店_${new Date().toISOString().replace(/\D/g,'').slice(0,12)}.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
  },{signal});
  host.addEventListener('change',event=>{
    const target=event.target,key=target.dataset.healthFilter;
    if(key&&target.matches('select')){state.filters[mode][key]=target.value;refreshResults();}
    if(key&&target.matches('input[type="number"]'))target.value=state.filters[mode][key]??'';
    if(target.hasAttribute('data-health-select-all')){state.selected=target.checked?new Set(rows().map(shopHealthKey)):new Set();render();}
    if(target.dataset.healthSelect){if(target.checked)state.selected.add(target.dataset.healthSelect);else state.selected.delete(target.dataset.healthSelect);render();}
  },{signal});
  let debounce;
  host.addEventListener('input',event=>{
    const input=event.target,key=input.dataset.healthFilter;
    if(key==='keyword'){
      keywordDraft=input.value;
      clearTimeout(debounce);
      debounce=setTimeout(()=>{if(current()){state.filters[mode].keyword=keywordDraft;refreshResults();}},300);
    }else if(key&&input.matches('input[type="number"]')&&!input.validity.badInput){
      state.filters[mode][key]=input.value===''?undefined:Math.max(0,input.valueAsNumber);
      refreshResults();
    }
  },{signal});
  signal.addEventListener('abort',()=>clearTimeout(debounce),{once:true});
  render();if(canRead&&!state.data&&!state.loading)void load();
}
