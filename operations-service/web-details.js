import {operationsEscape as e, sectionStatus, recordCount} from '../src/operations-ui.js';
import {operationsTimestamp, reviewReplyText, violationLabel} from '../src/operations-model.js';
import {violationAdvice} from './web-violation-advice.js';
import {suggestionContent} from '../src/shop-health-suggestion.js';
import {shopName, officialName, shopCode, regionName, appealLabel, isPending, isSevere, records, pageUrl, listSizes} from './web-filters.js';
import {healthScore,reviewReplyState,uniqueRecords,violationRead} from './web-metrics.js';
import {depositNote,depositFailure} from './web-money.js';
import {badge,when} from './web-table.js';
import {deadlineStamp, deadlineText} from './web-charts.js';
import {picture} from './web-products.js';
import {penaltyLookup} from './web-product-model.js';
import {violationCategory,violationTypeText} from './web-violation-groups.js';

const recent = (rows,key) => [...rows].sort((a,b) => operationsTimestamp(b[key]) - operationsTimestamp(a[key]));
const recentLimit = 5;
const isNegative = r => [1,2].includes(Number(r.star_level));
const shopLink = (shop,page) => e(pageUrl(page,{shop:shop.key}));
const field = (label,value) => `<dt>${label}</dt><dd>${e(value ?? '—')}</dd>`;
const reply = record => {
  const label=reviewReplyText(record);
  return badge(label,label==='已回复'?'good':label==='未回复'?'warning':'neutral');
};
const recordButton = (shop,record) => `<button type="button" class="web-text" aria-haspopup="dialog" data-ops-record="${e(record.record_id)}" data-ops-store="${e(shop.key)}">查看详情</button>`;
const noRecords = section => Array.isArray(section?.records) ? '已读取的数据中暂无符合条件的记录。' : '尚无可查看的同步记录。';

const syncGroups = {count:'商品链接', identity:'店铺信息', sps:'SPS', growth:'成长与限单',
  health:'健康分', violations:'违规摘要', deposit:'保证金', funds:'资金'};
const retainedLabels = {shop_name:'店名', shop_code:'店码', shop_status:'经营状态', novice_status:'新手期代码', order_limit:'每日上限',
  statement:'在途摘要', payouts:'回款', deposit_flows:'保证金流水', deposit_refunds:'保证金退款单'};
export function summaryTimes(shop) {
  const rows = [];
  for (const [group,label] of Object.entries(syncGroups)) {
    const note=group==='deposit'&&depositNote(shop);
    if(note){
      rows.push(field(label,note));
      continue;
    }
    const entry = shop.summary?.[group];
    if (!entry) continue;
    const ok = when(entry.observedAt);
    const failure=group==='deposit'&&depositFailure(shop);
    const warning = entry.failedAt ? `<small class="ops-warning">${when(entry.failedAt)} ${failure||'读取失败'}${entry.observedAt ? ' · 沿用上次' : ''}</small>` : '';
    rows.push(`<dt>${label}</dt><dd>${ok}${warning}</dd>`);
    for (const [key,name] of Object.entries(retainedLabels)) {
      const time = entry.fieldObservedAt?.[key];
      if (time) rows.push(field(name,when(time)+' · 沿用上次'));
    }
  }
  return rows.length ? `<h3>分项同步时间</h3><dl>${rows.join('')}</dl>` : '';
}
function menu(shop,current) {
  const destinations=[
    ['violations','违规记录'],['health','健康分与差评'],['deposits','保证金',{withdraw:'all'}],
    ['funds','在途资金与回款'],['products','侵权商品'],['shops','店铺管理',{shelved:shop.shelved?'1':''}]
  ];
  let same='';
  const links=[];
  for(const [page,label,options] of destinations){
    const href=e(pageUrl(page,{shop:shop.key,...options}));
    if(page===current)same=`<a class="web-shop-here" href="${href}">本页只看这家店</a>`;
    else links.push(`<a href="${href}">${label}</a>`);
  }
  return `<p>${e(officialName(shop))} · ${e(regionName(shop))} · ID ${e(shop.sellerId)}${shopCode(shop) ? ' · 店码 '+e(shopCode(shop)) : ''} ${same}</p>
    <div class="web-links">${links.join('')}</div>${summaryTimes(shop)}`;
}

function penaltyItems(products) {
  if(!products.length)return '';
  return `<div class="penalty-items">${products.map((p,i)=>{
    const image=picture(p);
    return `<article class="product-cell">
      ${image?`<button type="button" data-penalty-image="${i}" aria-label="放大主图 · ${e(p.title||p.product_id)}">${image}</button>`:''}
      <div>${p.title?`<b>${e(p.title)}</b>`:'<span>没有商品标题</span>'}<small>商品 ID ${e(p.product_id)}</small>
        ${image?'':'<span>没有主图</span>'}${p.owner?'<small>来自星轨自备清单</small>':''}
        ${p.owner&&p.listing?`<div class="product-cell">${picture(p.listing)}<div>
          <small>当前商品资料 · 仅供对照</small>${e(p.listing.title||'没有商品标题')}</div></div>`:''}</div>
      </article>`;
  }).join('')}</div>`;
}
function adviceSection(guide) {
  if(!guide)return '';
  return `<section class="violation-guide">
    <div><h3>处理建议</h3><span class="web-pill" data-tone="info">${e(guide.group)}</span></div>
    <strong>${e(guide.action)}</strong>
    <p>${e(guide.summary)}</p>
    <ul>${guide.materials.map(text=>`<li>${e(text)}</li>`).join('')}</ul>
  </section>`;
}

function violation(shop,r,scope,products) {
  const {now}=scope;
  // A true source flag can be shown during review. Starting another appeal
  // is a separate condition, used in the deadline and pending filters.
  const appeal = r.can_appeal === true ? '是' : r.can_appeal === false ? '否' : '—';
  const example=scope.demo||!!scope.sheetRevision;
  const guide=violationAdvice(r,now);
  const object=products.length||r.product_id ? '商品' : example?r.sampleObject:null;
  const subject=object==='店铺' && shop.sellerId ? '店铺 '+shop.sellerId : object;
  const countries=Array.isArray(r.affected_countries) ? r.affected_countries
    .filter(code=>typeof code==='string'&&code.trim()).map(code=>regionName({region:code})) : [];
  const code=violationLabel(r);
  return `<p>${e(shopName(shop))} · ${e(regionName(shop))} · ${when(r.create_time)}</p>
    <div class="violation-reason"><h3>${e(violationCategory(r))}</h3>${violationTypeText(r)?`<b>${e(violationTypeText(r))}</b>`:''}
    <p>${e(r.reason || '—')}</p></div>
    ${adviceSection(guide)}
    <h3>违规详情</h3>
    <dl>${field('违规对象',subject)}
      ${products.length?`<dt>被罚商品</dt><dd>${penaltyItems(products)}</dd>`:''}
      ${r.product_id && !products.length ? field('违规商品 ID',r.product_id) : ''}
      ${countries.length ? field('影响国家',countries.join('、')) : ''}
      ${field('申诉状态',appealLabel(r))}
      ${field('申诉截止',[deadlineStamp(r,scope.demo),deadlineText(r,now,{wholeDays:scope.demo})].filter(Boolean).join(' · '))}
      ${field('可申诉',appeal)}${field('处罚原文',r.punishment || '—')}
      <dt>官方建议</dt><dd class="web-advice"></dd>
      ${field('违规记录 ID',[r.record_id,code].filter(Boolean).join(' · ')||'—')}
      ${r.enforcement_plan_id ? field('执法 ID',r.enforcement_plan_id) : ''}</dl>
    <div class="web-note">违规最近同步 ${sectionStatus(shop.snapshot?.violations,when)}</div>`;
}
// The same host allowlist as product details controls all automatic loads.
// An HTTPS address outside that list stays an explicit, user-opened link.
function imageLink(url,label) {
  return `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)}</a>`;
}
function reviewImage(source,title,caption,label) {
  const media = typeof source === 'number' ? {illustration:source} : {image_url:source,title};
  const thumbnail = picture(media);
  if(!thumbnail) return imageLink(source,label);
  return `<button type="button" data-review-zoom="${e(title)}" data-caption="${e(caption)}"
    aria-label="放大${e(label)} · ${e(title)}">${thumbnail}</button>`;
}
function reviewItem(r,demo) {
  const valid = url => typeof url === 'string' && /^https:\/\//i.test(url);
  const sample = demo && r.sampleImages;
  const main = sample ? sample.main : valid(r.product_image_url) && r.product_image_url;
  const photos = sample ? sample.photos : Array.isArray(r.review_image_urls) ? r.review_image_urls.filter(valid) : [];
  const title = r.product_name || '商品主图';
  const id = r.product_id ? '商品 ID '+r.product_id : '';
  const sku = r.sku_specification || r.sku_id;
  const meta = [id,sku && 'SKU '+sku].filter(Boolean).join(' · ');
  const product = main || r.product_name || meta;
  return `<article class="web-item web-review">
    ${product ? `<div class="product-cell">
      ${main ? reviewImage(main,title,id,'商品图片') : ''}
      <div>${r.product_name ? `<b class="web-product">${e(r.product_name)}</b>` : ''}${meta ? `<small>${e(meta)}</small>` : ''}</div>
    </div>` : ''}
    <div class="web-between review-meta"><strong${isNegative(r)?' data-tone="warning"':''}>
      <svg aria-hidden="true" viewBox="0 0 20 20"><path fill="currentColor" d="M10 1 12.8 6.7 19 7.6 14.5 12 15.6 18.2 10 15.3 4.4 18.2 5.5 12 1 7.6 7.2 6.7Z"/></svg>
      ${e(r.star_level ?? '—')} 星${isNegative(r)?'差评':''}</strong>
      <span>${reply(r)} · ${when(r.review_time)}</span></div>
    <p class="web-original">${e(r.review_text || '暂无评价内容')}</p>
    ${photos.length ? `<div class="product-cell review-photos">${photos.map((photo,i)=>
      reviewImage(photo,`买家图片 ${i+1} / ${photos.length}`,r.product_name,'评价图片 '+(i+1))).join('')}</div>` : ''}
    ${r.reply_text ? `<p class="web-original review-reply"><b>店铺回复</b>　${e(r.reply_text)}</p>` : ''}
    <small>订单 ID ${e(r.order_id || '—')} · 评价 ID ${e(r.review_id)}</small></article>`;
}
function enableReviewImages(host,dialog) {
  // Delegation also covers newly painted review tabs and shop changes.
  dialog.addEventListener('error',event=>{
    const zoom = event.target.closest('[data-review-zoom]');
    if(zoom) zoom.outerHTML = imageLink(event.target.src,'图片未加载，查看原图');
  },true);
  dialog.addEventListener('click',event=>{
    const zoom = event.target.closest('[data-review-zoom]');
    if(!zoom) return;
    const image = zoom.querySelector('img,svg').cloneNode(true);
    const {reviewZoom,caption} = zoom.dataset;
    const viewer = openDialog(host,zoom,reviewZoom,
      `${caption?`<p>${e(caption)}</p>`:''}${image.src?imageLink(image.src,'查看原图'):''}`,'catalog-image');
    image.addEventListener('error',()=>image.replaceWith('图片未加载。'),{once:true});
    viewer.querySelector('.web-content').prepend(image);
  });
}
function unrepliedRows(scope,shop,all) {
  return scope.view.unreplied === '1' ? scope.byStore.get(shop.key).unreplied : all.filter(r=>isNegative(r) && r.is_replied === false);
}
function emptyReviews(tab,state) {
  if(state==='missing')return '尚无可查看的同步记录。';
  if(tab==='all')return '还没有同步到评价明细。';
  if(state==='none')return '近 30 天没有差评。';
  if(state==='replied'&&tab==='unreplied')return '差评都回复过了。';
  if(state==='blocked'&&tab==='unreplied')return '未回复的差评目前均不可回复。';
  if(state==='unknown')return tab==='unreplied'?'暂时无法确认是否还有未回复的差评。请核对最近同步情况。':'暂时无法确认差评数量。请核对最近同步情况。';
  return '已读取的数据中暂无符合条件的记录。';
}
function openReviews(host,button,shop,scope) {
  // Only the rating counts accompany non-negative reviews. Never generate
  // individual rows from the counts or silently discard older saved records.
  const section = shop.snapshot?.reviews;
  const sample=scope.demo?shop.sample:null;
  const all = recent(uniqueRecords(shop,'reviews'),'review_time');
  const state=reviewReplyState(shop,scope.now);
  const groups = {negative:all.filter(isNegative),unreplied:recent(unrepliedRows(scope,shop,all),'review_time'),all};
  const choices = {negative:'差评',unreplied:'未回复差评',all:'全部评价'};
  const count=tab=>groups[tab].length||(['missing','unknown'].includes(state)?'—':0);
  const body=`<p>${e(officialName(shop))} · ${e(regionName(shop))}</p>
    <div class="operations-controls" role="group" aria-label="评价范围">
    ${Object.entries(choices).map(([key,name])=>`<button type="button" data-review-tab="${key}">${name} ${count(key)}</button>`).join('')}</div>
    <p class="web-note">${scope.view.unreplied === '1' ? '未回复差评只计近 30 天待办。' : ''}按评价时间从新到旧。全部评价仅展示已同步的明细，中评和好评只同步数量。</p>
    <small>中评 ${e(sample?.neutral ?? section?.neutral_review_count ?? '—')} · 好评 ${e(sample?.positive ?? section?.positive_review_count ?? '—')} · 最近同步 ${sectionStatus(section,when)}</small>
    <div class="web-review-rows"></div>`;
  const dialog=openDialog(host,button,shopName(shop)+' 的评价',body,'reviews');
  enableReviewImages(host,dialog);
  const area=dialog.querySelector('.web-content'),rows=area.querySelector('.web-review-rows');
  const footer=document.createElement('footer');
  footer.className='web-review-pages';
  footer.innerHTML=`<span role="status"></span>
    <select data-review-size aria-label="评价每页条数">${listSizes.map(n=>`<option value="${n}">${n} 条/页</option>`).join('')}</select>
    <button type="button" data-review-prev>上一页</button><button type="button" data-review-next>下一页</button>`;
  dialog.append(footer);
  const prev=footer.querySelector('[data-review-prev]'),next=footer.querySelector('[data-review-next]');
  const sizeSelect=footer.querySelector('select');
  // Opening a different shop's reviews resets the choice. Visiting its
  // summary alone does not. A page change or a new snapshot drops it too.
  const previous=scope.view.page==='health'?scope.reviewChoice:null;
  let tab=previous && previous.shopKey===shop.key && Object.hasOwn(groups,previous.tab)?previous.tab:'negative';
  let page=1,size=listSizes[0];
  function paint(){
    if(scope.view.page==='health')scope.reviewChoice={shopKey:shop.key,tab};
    const list=groups[tab],pages=Math.max(1,Math.ceil(list.length/size));
    const start=(page-1)*size;
    for(const control of area.querySelectorAll('[data-review-tab]'))control.setAttribute('aria-pressed',String(control.dataset.reviewTab===tab));
    rows.innerHTML=list.length?list.slice(start,start+size).map(r=>reviewItem(r,scope.demo)).join(''):`<p class="ops-empty" role="status">${emptyReviews(tab,state)}</p>`;
    footer.hidden=!list.length;
    footer.querySelector('span').textContent=`共 ${list.length} 条 · ${page} / ${pages}`;
    prev.disabled=page<=1;
    next.disabled=page>=pages;
    area.scrollTop=0;
  }
  area.addEventListener('click',event=>{
    const control=event.target.closest('[data-review-tab]');
    if(!control||control.dataset.reviewTab===tab)return;
    tab=control.dataset.reviewTab;
    page=1;
    paint();
    control.focus({preventScroll:true});
  });
  sizeSelect.addEventListener('change',()=>{
    const value=Number(sizeSelect.value);
    if(!listSizes.includes(value))return;
    size=value;
    page=1;
    paint();
  });
  footer.addEventListener('click',event=>{
    const control=event.target.closest('button');
    if(!control||control.disabled)return;
    page+=control===next?1:-1;
    paint();
    if(control.disabled)(control===prev?next:prev).focus({preventScroll:true});
  });
  paint();
}
function recentTicket(shop,r) {
  const state=appealLabel(r);
  const tone=state==='申诉成功'?'good':isPending(r)?'warning':'neutral';
  const type=violationTypeText(r);
  return `<article class="web-item health-ticket">
    <div class="ticket-meta">${badge(violationCategory(r),isSevere(r)?'danger':'info')}
      ${type?`<b>${e(type)}</b>`:''}${badge(state,tone)}
      <span>${when(r.create_time)}</span></div>
    <p>${e(r.reason || '—')}</p><p class="web-note">处罚　${e(r.punishment || '—')}</p>
    ${recordButton(shop,r)}</article>`;
}

function healthDetail(shop,scope) {
  const {reviews,stats} = shop.snapshot || {};
  const violations=violationRead(shop);
  const score = healthScore(shop);
  const list = recent(violations?.records||[],'create_time').slice(0,recentLimit);
  const negative = recent(uniqueRecords(shop,'reviews').filter(isNegative),'review_time');
  const reviewState=reviewReplyState(shop,scope.now);
  const unread = unrepliedRows(scope,shop,negative).length;
  const rate = stats?.value?.total_rate;
  return `<div class="health-facts"><p>${e(officialName(shop))} · ${e(regionName(shop))} · <span>健康分 ${e(score?.value ?? '—')}</span>
    <span>· 商责差评率 ${Number.isFinite(rate) ? (100*rate).toFixed(2)+'%' : '—'}</span></p>
    <small>健康分 ${sectionStatus(score,when)} · 商责差评率 ${sectionStatus(stats,when)}
      ${stats?.value?.stats_start_time && stats.value.stats_end_time?' · 统计期 '+when(stats.value.stats_start_time)+' 至 '+when(stats.value.stats_end_time):''}</small></div>
    <div class="health-pair">
      <section aria-labelledby="recent-violations">
        <div class="web-between"><h3 id="recent-violations">最近违规</h3>
          <a href="${shopLink(shop,'violations')}">违规记录 ${recordCount(violations)} · 看全部 →</a></div>
        <small>最近同步 ${sectionStatus(violations,when)}</small>
        ${list.length ? list.map(r=>recentTicket(shop,r)).join('') : `<p>${noRecords(violations)}</p>`}
      </section>
      <section aria-labelledby="recent-reviews">
        <div class="web-between"><h3 id="recent-reviews">最近差评</h3>
          <button type="button" class="web-text" aria-haspopup="dialog" data-ops-reviews="${e(shop.key)}">${unread||!['missing','unknown'].includes(reviewState) ? '未回复 '+unread+' 条，' : ''}看全部评价 →</button></div>
        <small>最近同步 ${sectionStatus(reviews,when)}</small>
        ${negative.length ? negative.slice(0,recentLimit).map(r=>reviewItem(r,scope.demo)).join('') : `<p>${emptyReviews('negative',reviewState)}</p>`}
      </section>
    </div>`;
}

// Native nested dialogs keep Escape and focus local to the active level.
export function openDialog(host,button,title,body,kind) {
  const dialog = document.createElement('dialog');
  dialog.className = 'web-dialog web-' + kind;
  const heading = 'web-title-' + kind;
  dialog.setAttribute('aria-labelledby',heading);
  dialog.innerHTML = `<header><h2 id="${heading}">${e(title)}</h2>
    ${host.querySelector('.web-title span') ? '<span>演示数据</span>' : ''}
    <button type="button" data-close aria-label="关闭" autofocus>×</button></header>
    <div class="web-content">${body}</div>`;
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(button.isConnected) button.focus({preventScroll:true});
  },{once:true});
  dialog.addEventListener('click',event=>{
    if(event.target === dialog || event.target.closest('[data-close]')) dialog.close();
  });
  host.append(dialog);
  dialog.showModal();
  return dialog;
}

export function editShopRemark(host,button,shop,onSave) {
  const dialog=openDialog(host,button,'店铺备注',
    `<p>原店名　<strong>${e(officialName(shop))}</strong> · ${e(regionName(shop))}</p>
    <form id="web-remark-form" autocomplete="off">
      <label for="web-remark-field">备注 <output class="web-note"></output></label>
      <input type="text" id="web-remark-field" maxlength="50" aria-describedby="web-remark-help" value="${e(shop.remark||'')}">
      <p id="web-remark-help" class="web-note">备注会显示在运营中心的店铺列表和筛选器中。清空并保存即可恢复原店名。</p>
    </form>`,'remark');
  const footer=document.createElement('footer');
  footer.innerHTML=`<button type="button" data-close>取消</button>
    <button type="submit" class="primary" form="web-remark-form">保存</button>`;
  dialog.append(footer);
  const input=dialog.querySelector('input'),submit=footer.querySelector('[type=submit]');
  const update=()=>{
    dialog.querySelector('output').textContent=input.value.length+' / 50';
    submit.disabled=input.value.trim()===(shop.remark||'')||input.value.length>50;
  };
  input.addEventListener('input',update);
  input.form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!dialog.open||!dialog.isConnected||submit.disabled)return;
    dialog.close();
    onSave(input.value.trim());
  });
  update();
  input.focus();
  input.select();
}

export function confirmShelf(host, button, {binding, sites}, onConfirm) {
  const action = binding.shelved ? '还原' : '搁置';
  const impact = binding.shelved ? '还原后，这些站点重新计入店铺、违规、健康和商品统计。未忽略的站点将重新计入待办提醒。' :
    '搁置后，这些站点不计入店铺、违规、健康和商品统计，暂停自动同步和待办提醒。你可以在「已搁置」中还原。';
  const dialog = openDialog(host,button,action+'店铺',
    `<p>将一起${action}同一授权下的全部 ${sites.length} 个站点，不受当前筛选或分页限制。</p>
      <p>${impact}</p><p>保留绑定和已同步的记录，站点忽略设置和健康同步规则不变。</p>
      <ul>${sites.map(shop=>`<li>${e(shopName(shop))} · ${e(regionName(shop))}${shop.ignored ? ' · 已忽略' : ''}
        <small>ID ${e(shop.sellerId)} · ${e(shop.origin)}</small></li>`).join('')}</ul>`,'shelf');
  const footer = document.createElement('footer');
  footer.innerHTML = `<button type="button" data-cancel-shelf>取消</button>
    <button type="button" class="primary" data-confirm-shelf>确认${action}</button>`;
  dialog.append(footer);
  footer.querySelector('[data-cancel-shelf]').addEventListener('click', () => dialog.close());
  footer.querySelector('[data-confirm-shelf]').addEventListener('click', () => {
    if (!dialog.open || !dialog.isConnected) return;
    dialog.close();
    onConfirm();
  }, {once:true});
}

function openHealth(host,button,scope,shop) {
  const dialog = openDialog(host,button,shopName(shop),'','health');
  enableReviewImages(host,dialog);
  const footer = document.createElement('footer');
  footer.innerHTML = '<span></span><button type="button" data-step="-1">上一家</button><button type="button" data-step="1">下一家</button>';
  dialog.append(footer);
  let index = scope.stores.indexOf(shop);
  function paint() {
    const current = scope.stores[index];
    dialog.querySelector('h2').textContent = shopName(current);
    const area = dialog.querySelector('.web-content');
    area.innerHTML = healthDetail(current,scope);
    area.scrollTop = 0;
    footer.querySelector('span').textContent = `第 ${index+1} / ${scope.stores.length} 家`;
    for (const control of footer.querySelectorAll('button')) control.disabled = !scope.stores[index+Number(control.dataset.step)];
  }
  footer.addEventListener('click',event=>{
    const control = event.target.closest('button');
    if (!control || control.disabled) return;
    index += Number(control.dataset.step);
    paint();
    if (control.disabled) footer.querySelector('button:enabled')?.focus();
  });
  paint();
}
export function handleDetails(host,scope,button) {
  const {opsShop,opsRecord,opsStore,opsHealth,opsReviews,shopReviews} = button.dataset;
  const shop = scope.stores.find(s=>s.key === (opsShop || opsStore || opsHealth || opsReviews || shopReviews));
  if (!shop) return;
  if (opsShop) {
    const dialog=openDialog(host,button,shopName(shop)+' · 店铺详情',menu(shop,scope.view.page),'menu');
    dialog.id='web-dialog-menu';
    button.setAttribute('aria-controls',dialog.id);
    button.setAttribute('aria-expanded','true');
    dialog.addEventListener('close',()=>{
      button.setAttribute('aria-expanded','false');
      button.removeAttribute('aria-controls');
    },{once:true});
  }
  if (opsHealth) openHealth(host,button,scope,shop);
  if (opsRecord) {
    const record = records(shop,'violations').find(r=>String(r.record_id) === opsRecord);
    if (record) {
      const products=penaltyLookup(shop).byRecord.get(record.record_id)||[];
      const dialog = openDialog(host,button,'违规详情',violation(shop,record,scope,products),'violation');
      suggestionContent(dialog.querySelector('.web-advice'),record.suggestion || '');
      for(const zoom of dialog.querySelectorAll('[data-penalty-image]')) {
        const item=products[zoom.dataset.penaltyImage];
        zoom.addEventListener('click',()=>openDialog(host,zoom,'商品主图',picture(item),'catalog-image'));
      }
    }
  }
  if (opsReviews || shopReviews) openReviews(host,button,shop,scope);
}
