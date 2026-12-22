import {operationsEscape as e} from '../src/operations-ui.js';
import {pageUrl,regionName,shopName} from './web-filters.js';
import {table,sortButton,shopButton,when,pageButtons} from './web-table.js';
import {shopPicker} from './web-shop-picker.js';
import {tile} from './web-overview.js';
import {catalogPageSizes,keywordDraft,decodeKeywordFile,keywordStatus,importPersonalKeywords,keywordBatchSize,penaltyNavigation,
  manualBrand,brandCountry,brandStatus,globalBrand,identicalProductWarning} from './web-product-model.js';

const quick=(field,value,title,selected)=>`<button type="button" data-quick-filter="${field}" value="${value}" aria-pressed="${selected}">${title}</button>`;
const pair=(key,title,a,b,value)=>`<div class="product-pair" role="group" aria-label="${title}">${quick(key,'',a,value!=='1')}${quick(key,'1',b,value==='1')}</div>`;
const select=(name,title,choices,active)=>`<select name="${name}" aria-label="${title}">${choices.map(([value,text])=>
  `<option value="${e(value)}" ${value===active?'selected':''}>${e(text)}</option>`).join('')}</select>`;
const tag=(value,kind='')=>`<span class="web-pill" data-kind="${kind}">${e(value)}</span>`;
const state=p=>p.removed==null?'待核对':p.removed?'已下架':p.catalog?'在售':'未同步';
const link=(page,view)=>e(pageUrl(page,view));
const shopLink=(s,scope)=>{
  const selected=scope.view.shop===s.key;
  return `<a href="${link('products',{...scope.view,shop:selected?'':s.key,index:1})}">${selected?'看全部':'只看这家'}</a>`;
};
const rel=(at,now)=>!at?'—':now-at<60000?'刚刚':now-at<3600000?Math.floor((now-at)/60000)+' 分钟前':
  now-at<86400000?Math.floor((now-at)/3600000)+' 小时前':Math.floor((now-at)/86400000)+' 天前';

const art=[
  'M10 34V25a22 22 0 0 1 44 0v10 M18 28H9v17h9z M46 28h9v17h-9z M53 44q0 12-19 11h-5',
  'M21 13h22v10H21z M23 24q-6 4-6 9v21h30V33q0-5-6-9 M24 37h16 M27 43h10 M29 12V6h13',
  'M21 6h22a5 5 0 0 1 5 5v42a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5z M22 12h10v12H22z M28 52h8',
  'M11 22h42v31H11z M23 22v-9q9-5 18 0v9 M16 32h32 M19 31v8 M21 47h8',
  'M17 17h30l-4 39H21z M15 11h34v6H15z M25 34c0-9 14-9 14 0s-14 9-14 0 M32 11V5h12',
  'M8 23h48l-5 29H13z M18 33h28 M19 40h26 M24 22V12h16v10',
  'M14 9h36v46H14z M21 9v46 M28 21h15 M28 29h10 M9 18h8 M9 32h8 M9 45h8',
  'M16 24a16 16 0 0 1 32 0v16a16 16 0 0 1-32 0z M32 8v21 M16 30h32 M32 18v4',
  // Local review samples, lid from above and the cup on its side.
  'M6 32a26 26 0 1 0 52 0a26 26 0 1 0-52 0 M12 32a20 20 0 1 0 40 0a20 20 0 1 0-40 0 M31 18h8 M24 37l11-8-2 7 9-6',
  'M9 16h6v32H9z M15 17l40 4v22l-40 4 M9 32H4V18 M35 25a7 7 0 1 0 0 14a7 7 0 1 0 0-14'
];
export function picture(p) {
  if(Number.isInteger(p.illustration)&&art[p.illustration])return `<svg class="sample-product tone-${p.illustration%4}" viewBox="0 0 64 64" aria-hidden="true">
    <path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" d="${art[p.illustration]}"/></svg>`;
  if(p.image_url&&/^https:\/\/(?:[\w.-]+\.)?(?:tiktokcdn(?:-eu|-us)?\.com|ibyteimg\.com)\//i.test(p.image_url))
    return `<img src="${e(p.image_url)}" alt="${e(p.title)}" referrerpolicy="no-referrer" loading="lazy">`;
  return '';
}
function cell(p,i) {
  const image=picture(p);
  const source=!p.catalog&&p.penalty?
    (p.title?'商品尚未同步，当前显示违规记录中的商品信息':'商品尚未同步，违规记录中没有商品标题'):p.category_name;
  return `<div class="product-cell">${image?`<button type="button" aria-label="放大主图 · ${e(p.title)}" data-item="${i}" data-product="image">${image}</button>`:''}
    <div><b>${e(p.title||'—')}</b><small>${e(p.product_id)}</small>
    <small>${e(source||'—')}</small></div></div>`;
}
function filters(scope,placeholder,choices) {
  const v=scope.view;
  return `<form class="catalog-query" data-ops-filter-form data-catalog-query>
    <input type="search" name="keyword" placeholder="${placeholder}" aria-label="${placeholder}" value="${e(v.keyword)}"${v.page==='penalty-library'?' maxlength="80"':''}>
    ${choices}<button type="submit" class="primary">筛选</button><button type="button" data-ops-reset>重置</button>
    </form>`;
}
function footer({index,size,pageCount,total,unit},page) {
  return `<footer class="web-pages"><span>共 ${total} ${unit}</span>
    ${pageButtons(index,pageCount)}
    ${select('size','每页条数',catalogPageSizes(page,size).map(n=>[String(n),n+' '+unit+'/页']),String(size))}</footer>`;
}
function productEmpty({shops,view:v,catalog:c}) {
  if(!shops.length)return '还没有绑定店铺。请在卖家中心用星轨插件确认绑定。';
  if(c.history||v.keyword||v.level||v.shop||v.tab==='all')return '没有符合条件的商品。请调整筛选条件。';
  if(v.include!=='1'&&c.counts[3]>c.counts[2])
    return '当前没有确认在架的匹配商品。切换到「含已下架」可查看其他记录。';
  if(v.penalized==='1')return '当前范围内没有被平台判罚的商品。';
  return '当前范围内暂无疑似侵权商品。'+(c.counts[1]?'平台判罚可在「已违规」中查看。':'');
}
function panel(scope,controls,head,rows,label,note='') {
  return `<section class="ops-panel catalog-panel">${controls}
    ${rows.length?table(head,rows,label,'catalog-table'):'<p class="catalog-empty">'+(scope.view.page==='products'?productEmpty(scope):'暂无匹配记录')+'</p>'}
    ${note?'<p class="ops-foot">'+note+'</p>':''}${footer(scope.catalog,scope.view.page)}</section>`;
}
function sites(scope) {
  const {sites,active,synced,tooMany}=scope.catalog;
  return `<div class="overview-cards product-progress">
    ${tile('已同步店铺',synced,'共 '+sites.length+' 家绑定店铺','','shops')}
    ${tile('在架商品',active,'按最近完整列表统计，可能与首屏数量不同','','products','good')}
    ${tile('1 万件及以上',tooMany,'达到 10000 件时只登记数量','','pending','warning')}</div>
    <details open class="ops-panel catalog-sites"><summary>各店同步状态</summary><div>${sites.map(s=>{
      const shop=scope.shops.find(o=>o.key===s.key);
      if(!shop)return '';
      return `<section${scope.view.shop===shop.key?' class="catalog-current"':''}><div>${shopButton(shop)}${tag(s.tooMany?'仅数量':s.incomplete?'上次不完整':s.completedAt?'已同步':'未同步',
        s.incomplete?'warning':s.completedAt?'good':'')}</div><div><small title="${when(s.completedAt)}">在架 ${s.active??'—'} 件${s.completedAt?' · 最近完整同步 '+rel(s.completedAt,scope.now):''}</small>${shopLink(s,scope)}</div>
        ${!scope.demo&&s.completedAt?`<small>经营数据 · ${performanceStatus(s.performance)}</small>`:''}</section>`;
    }).join('')}</div></details>`;
}
function riskHead(scope) {
  const {live,penalized,removed,detected,onSale,last,coverage}=scope.catalog.totals;
  const partial=coverage&&(!coverage.complete||coverage.checked<coverage.total);
  const checked=coverage?[
    coverage.total?'在售已检 '+coverage.checked+'/'+coverage.total+' 件':'',
    coverage.total>coverage.checked?'未检 '+(coverage.total-coverage.checked)+' 件':'',
    coverage.complete?'':'目录或在售状态待核对'
  ].filter(Boolean).join(' · '):detected===0||detected!=null&&detected===onSale?'':'在架 '+(onSale??'—')+' 件';
  return `<div class="overview-cards">
    ${tile(coverage?'在售风险命中':'侵权在售',live,[partial?'仅计已知结果':'',penalized==null?'':'其中 '+penalized+' 件已被平台判罚'].filter(Boolean).join(' · '),'','products','danger')}
    ${tile(coverage?'已下架风险命中':'侵权已下架',removed,'整店完整同步后已找不到的商品','','shield','warning')}
    ${tile('已检测商品',detected,checked,'','pending')}
    ${tile('上次检测',rel(last,scope.now),when(last),'','sync','good')}</div>`;
}
const price=(p)=>priceRange(p.min_price,p.max_price,p.offer?.currency);
function priceRange(min,max,currency){
  if(min==null&&max==null)return '—';
  const range=min==null?'最高 '+max:max==null?'最低 '+min:min===max?min:min+' ~ '+max;
  return e(range)+(currency?' '+e(currency):'');
}
function performanceStatus(data){
  if(data?.failedAt||data?.emptyAt)return (data.failedAt?'最近读取失败':'最近未返回指标')+' · '+when(data.failedAt||data.emptyAt);
  if(!data?.observedAt)return '尚未同步';
  return (data.partial?'部分商品有数据 · ':'')+when(data.observedAt);
}
const metrics=[
  ['整体表现',{impression_cnt:'总曝光',pv:'浏览次数',add_to_cart_users_cnt:'加购用户数',unit_sold_cnt:'销量',order_cnt:'订单数',gmv:'交易总额'}],
  ['视频',{video_listing_impression_cnt:'曝光次数',video_pv:'浏览次数',video_uv:'去重访客数',video_buyer_cnt:'购买人数',
    video_ctr:'点击率',video_cvr:'转化率',video_gmv:'交易总额',video_unit_sold_cnt:'成交件数'}],
  ['商品卡',{product_card_listing_impression_cnt:'曝光次数',product_card_pv:'浏览次数',product_card_uv:'去重访客数',
    product_card_buyer_cnt:'购买人数',product_card_ctr:'点击率',product_card_cvr:'转化率',product_card_gmv:'交易总额',
    product_card_unit_sold_cnt:'成交件数',product_card_order_cnt:'订单数'}]
];
const rate=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:4});
function metricValue(key,value){
  if(value==null)return '—';
  if(key.endsWith('gmv'))return e(value.amount)+' '+e(value.currency||'币种待核');
  if(/_(ctr|cvr)$/.test(key))return rate.format(value);
  return e(value);
}
function discount(p,offer){
  const values=[p.min_price,p.max_price,offer.min_promotion_price,offer.max_promotion_price];
  if(!values.every(value=>/^\d+(?:\.\d+)?$/.test(value)))return '—';
  // Compare prices and calculate the reduction without rounding decimal
  // amounts to floats. A missing promotion cannot imply a free listing.
  const scale=Math.max(...values.map(n=>String(n).split('.')[1]?.length||0));
  const [lo,hi,a,b]=values.map(value=>{
    const [whole,frac='']=String(value).split('.');
    return BigInt(whole+frac.padEnd(scale,'0'));
  });
  if(!lo||hi<lo||a>lo||b>hi||a>b)return '—';
  const cut=(full,sale)=>{
    const points=Number(((full-sale)*10000n+full/2n)/full);
    return sale&&points===10000?'<100%':sale<full&&!points?'<0.01%':points/100+'%';
  };
  const min=cut(lo,a),max=cut(hi,b);
  return e(min===max?min:'最低价 '+min+' · 最高价 '+max);
}
function performanceDetails(p,shop,site){
  const {offer={},performance:data}=p,stats=data?.stats||{},prior=site?.performance;
  const group=(title,values)=>`<section><b>${title}</b><dl>${values.map(([label,value])=>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`;
  const promotions=offer.promotions?.map(row=>[row.promotion_name,row.promotion_id&&'#'+row.promotion_id].filter(Boolean).map(e).join(' ')).join('、');
  return `<p><b>${e(p.title||'—')}</b><br><span class="web-note">${e(shopName(shop))} · ${e(regionName(shop))} · 商品 ID ${e(p.product_id)}</span></p>
    ${group('库存与促销',[
      ['可售总库存',e(offer.stock??'—')],['售价',price(p)],
      ['促销价',priceRange(offer.min_promotion_price,offer.max_promotion_price,offer.currency)],['折扣比例',discount(p,offer)],
      ['关联促销',promotions||(offer.promotions?'无':'—')],['同步时间（北京时间）',when(p.offerObservedAt)]])}
    ${!offer.currency&&(p.min_price!=null||p.max_price!=null||offer.min_promotion_price!=null||offer.max_promotion_price!=null)?'<p class="web-note">售价与促销价的币种待核对。</p>':''}
    ${prior?.failedAt||prior?.emptyAt?`<p class="ops-notice">${performanceStatus(prior)}（北京时间）${data?'，以下保留上次结果。':'。'}</p>`:''}
    ${data?`<p><b>${e(data.dateRange[0])} 至 ${e(data.dateRange[1])}</b> · 取日时区 ${e(data.timeZone)}
      <br><span class="web-note">采集于 ${when(data.observedAt)}（北京时间） · 已读 ${Object.keys(stats).length} / 23 项 · — 表示未取得</span></p>
      ${metrics.map(([title,labels])=>group(title,Object.entries(labels).map(([key,label])=>[label,metricValue(key,stats[key])]))).join('')}`:
      '<p class="web-note">尚未取得该商品的经营指标。</p>'}`;
}
const fingerprints={
  current:['已算','good','主图指纹已生成，可用于侵权比对。'],
  outdated:['待重算','warning','指纹算法已更新。插件下次同步商品时会尝试重新计算。'],
  missing:['未算','','还没有主图指纹。可能使用了旧版插件，或未能下载主图。'],
  plain:['纯色图','','主图接近纯色，判断高风险时不采用这张图的指纹。']
};
function fingerprintBadge(p) {
  const status=p.low_information===true?'plain':p.fingerprint;
  // Old services return just the original computed flag, with no version.
  if(!Object.hasOwn(p,'fingerprint') && !status)return p.fingerprinted?'已算':'未算';
  if(!Object.hasOwn(fingerprints,status))return '—';
  const [text,tone,hint]=fingerprints[status];
  return `<span tabindex="0" data-sync-tip="${e(hint)}">${tag(text,tone)}</span>`;
}
function evidenceLabel(p) {
  const brand=p.samples.some(s=>s.brand);
  const ticket=p.samples.some(s=>!s.brand);
  if(ticket&&!(brand&&p.penalty)){
    const title=brand?'判罚库工单和品牌词来源':'判罚库工单';
    return {title,caption:'查看'+title};
  }
  const title=brand?(p.penalty?'判罚原因和品牌词来源':'品牌词来源'):'判罚原因';
  return {title,caption:'看'+title};
}
function reasons(p,i) {
  const labels=p.reasons.map(r=>r===identicalProductWarning?tag('AI检测')+'<small>其他店铺同款</small>':tag(r));
  if(p.pluginCheck){
    const {title,image,score}=p.pluginCheck;
    labels.push('<small>自用 AI 初筛 · '+[title?'标题':'',image?'主图':''].filter(Boolean).join('、')+' · '+e(score)+'%</small>');
  }else if(p.ownerCheck&&p.reasons.includes('AI检测'))labels.push('<small>来自自备检测回执</small>');
  const {caption}=evidenceLabel(p);
  return `<div class="product-reasons">${p.penalty?(p.penalty.owner?'<b>自备清单关联工单</b> ':'<b>已被平台判罚</b> ')+e(p.penalty.category):''}
    ${labels.length?'<div>'+(p.penalty?'比对还发现疑似侵权':'比对疑似侵权')+'</div>'+labels.join(' '):''}
    ${p.samples.length||p.penalty?`<button type="button" data-product="evidence" data-item="${i}">${caption}</button>`:''}</div>`;
}
function actions(p,shop,demo,lookups) {
  const sample=p.previewOnly===true;
  const edit=!demo && !sample && p.removed===false && /^\d+$/.test(p.product_id) && /^[A-Z]{2}$/.test(shop.region);
  const {record,searchable}=penaltyNavigation(shop,p,lookups);
  return `<div class="product-actions">${edit?`<a href="https://seller.tiktokshopglobalselling.com/product/edit/${p.product_id}?shop_region=${shop.region}" target="_blank" rel="noopener noreferrer">去 TikTok 处理 ↗</a>`:
    sample&&!p.removed?'<small>本机模拟商品</small>':demo&&!p.removed?'<button type="button" data-product="demo">去 TikTok 处理 ↗</button>':''}
    ${p.removed===true?'<small>已下架，无需处理</small>':''}
    ${searchable?`<a href="${link('violations',{shop:shop.key,keyword:p.product_id})}">看违规记录</a>`:''}
    ${record?`<button type="button" data-ops-record="${e(record)}" data-ops-store="${e(shop.key)}">${searchable?'查看详情':'看违规记录'}</button>`:''}</div>`;
}
function products(scope) {
  const {view:v,catalog:c,shops}=scope;
  const all=v.tab==='all';
  const tabs=`<div class="product-pair" role="group" aria-label="侵权商品或全部商品">${quick('tab','','侵权商品',!all)}${quick('tab','all','全部商品',all)}</div>`;
  const sort=(key,label)=>sortButton(key,label,v.sort,v.direction,'catalog');
  const heading=all?['商品','店铺',sort('price','售价'),'状态','主图指纹',sort('created','上架时间')]:
    ['商品','店铺 / 国家',sort('level','风险等级'),'原因','状态','操作'];
  if(all&&!scope.demo)heading.push('库存与经营');
  const counters=all?pair('removed','上架状态','在架','已下架',v.removed):
    pair('penalized','未违规或已违规','未违规 '+c.counts[0],'已违规 '+c.counts[1],v.penalized)+
    pair('include','是否包含已下架','仅看未下架 '+c.counts[2],'含已下架 '+c.counts[3],v.include);
  const controls=`<div class="catalog-toolbar">${counters}${filters(scope,'搜索标题 / 商品 ID / 备注',
    (all?'':select('level','按风险等级筛选',[['','全部等级'],['high','高风险'],['medium','中风险']],v.level))+
      shopPicker(scope.demo?shops.filter(s=>!s.shelved):shops,v.shop))}</div>`;
  const lookups=new Map();
  const rows=c.visible.flatMap((p,i)=>{
    const shop=shops.find(s=>s.key===p.key);
    if(!shop)return [];
    const status=tag(state(p),p.removed===false&&p.catalog?'good':'');
    const details=all&&!scope.demo?`<td>${p.previewOnly?'—':`<button type="button" data-product="performance" data-item="${i}">经营数据</button>
      <small>可售 ${e(p.offer?.stock??'—')}</small>`}</td>`:'';
    return [`<tr><td>${cell(p,i)}</td><td>${shopButton(shop)}<small>${e(regionName(shop))}</small></td>
      ${all?`<td>${price(p)}</td><td>${status}</td><td>${fingerprintBadge(p)}</td><td>${when(p.create_time)}</td>${details}`:
        `<td>${p.level==='high'?tag('高风险','danger'):p.level==='medium'?tag('中风险','warning'):'—'}</td><td>${reasons(p,i)}</td><td>${status}</td><td>${actions(p,shop,scope.demo,lookups)}</td>`}</tr>`];
  });
  return `<div class="catalog-title">${tabs}<span>${all?'开启商品自动同步后，插件会在商家后台按完整读取结果更新目录。':'平台判罚与比对提示分开显示。未取得检测结果的商品不计为已检测。'}</span></div>
    ${c.history?'<p class="ops-notice">该店已搁置，当前查看历史记录，不计入在用店铺统计。</p>':all?sites(scope):riskHead(scope)}
    ${panel(scope,controls,heading,rows,all?'全部商品':'侵权商品',all?'点击主图可放大。同步不完整时保留上次完整记录。':'')}`;
}

function keywordBadge(word) {
  const {text,tone,hint}=keywordStatus(word);
  return `<span tabindex="0" data-keyword-tip="${e(hint)}">${tag(text,tone)}</span>`;
}
const mayRemove=k=>k?.can_delete===true || (k?.can_delete===undefined && k?.audience==='self' && k.is_mine!==false);
function keywords(scope) {
  const {view:v,catalog:c}=scope;
  const controls=`<div class="catalog-toolbar"><b>我的词库</b>${filters(scope,'搜索侵权词 / 创建人',
    select('audience','按范围筛选',[['','全部范围'],['self','仅本人'],['global','全局']],v.audience)+
    select('audit','按审核状态筛选',[['','全部状态'],['pending','待审核'],['approved','已通过'],['rejected','已拒绝']],v.audit))}</div>`;
  const rows=c.visible.map((k,i)=>`<tr><td><b>${e(k.keyword)}</b> <small>#${e(k.id)}</small></td><td>${e(k.reason||'—')}</td>
    <td>${k.audience==='self'?'仅本人':k.audience==='service'?'星轨全局':k.audience==='global'?'全局':'—'}</td>
    <td>${keywordBadge(k)}</td>
    <td>${e(k.created_by)}${k.is_mine===true?' '+tag('我'):''}</td><td>${when(k.updated_at)}</td>
    <td>${mayRemove(k)?`<button type="button" data-product="remove" data-item="${i}" aria-label="删除 ${e(k.keyword)}">删除</button>`:'—'}</td></tr>`);
  return `<div class="catalog-title"><span>个人词与星轨全局词即时生效，标题命中后显示提示。</span>
    <button type="button" data-product="import">批量导入</button><button type="button" class="primary" data-product="add">新增词</button></div>
    ${panel(scope,controls,['侵权词','原因','范围','状态','创建人','更新时间','操作'],rows,'我的词库','星轨全局词只在本服务生效。外部全局词沿用已有审核结果。')}`;
}
function brandEvidence(b) {
  const {what,countries,note}=b.reason_tags||{};
  const names=codes=>Array.isArray(codes)?[...new Set(codes.filter(c=>typeof c==='string'&&/^[A-Z]{2}$/.test(c)))]
    .map(region=>regionName({region})):[];
  const tags=[];
  const label=typeof what==='string'&&what.trim()||b.reason;
  if(label)tags.push(tag(label));
  if(note?.kind==='only_in') {
    const limited=names(note.countries);
    if(limited.length)tags.push(tag('只在'+limited.join('、')+'生效'));
  } else {
    const evidence=names(countries);
    if(evidence.length>1)tags.push(`<span tabindex="0" data-brand-tip="${e(evidence.join('、')+'均有违规罚单')}">${tag(evidence.length+' 个国家有判罚','warning')}</span>`);
    else if(evidence.length&&globalBrand(b))tags.push(tag(evidence[0]+'有违规罚单','warning'));
    if(note?.kind==='rejected'&&typeof note.text==='string'&&note.text)tags.push(tag(note.text));
  }
  return `<div class="brand-evidence">${tags.join('')||'—'}</div>${typeof b.evidence==='string'&&b.evidence?`<small>${e(b.evidence)}</small>`:''}`;
}
function brands(scope) {
  const {view:v,catalog:c}=scope;
  const options=[['','全部国家']];
  if(c.hasGlobal!==false||v.region==='global')options.push(['global','全局']);
  for(const region of c.regions)options.push([region,regionName({region})]);
  if(v.region&&!options.some(([key])=>key===v.region))options.push([v.region,regionName(v)]);
  const controls=`<div class="catalog-toolbar"><div class="product-pair" role="group" aria-label="品牌词状态">${quick('status','','全部',!v.status)}
    ${quick('status','active','生效',v.status==='active')}${quick('status','ignored','已忽略',v.status==='ignored')}</div>
    ${filters(scope,'搜索品牌词',select('region','按国家筛选',options,v.region))}</div>`;
  const rows=c.visible.map(b=>`<tr><td><b>${e(b.keyword)}</b></td><td>${globalBrand(b)?'全局':brandCountry(b)?e(regionName(b)):'范围待核'}</td>
    <td>${tag(manualBrand(b)?'手工':b.source==='ai'?'AI 提炼':b.source||'—')}</td>
    <td class="brand-hits">${b.occurrences==null||manualBrand(b)&&b.occurrences===0?'—':e(b.occurrences)+' 次'}</td>
    <td>${brandEvidence(b)}</td><td>${brandStatus(b)==='active'?tag('生效','good'):tag(b.ignored?'已忽略':'—')}</td></tr>`);
  return `<p class="ops-foot">品牌词来自各国知识产权类判罚商品标题，标题命中生效词时显示中风险。补充或纠正请联系管理员。</p>
    ${panel(scope,controls,['品牌词','国家','来源',sortButton('occurrences','判罚标题出现',v.sort,v.direction,'catalog'),'原因与证据','状态'],rows,'判罚库与品牌词')}`;
}
export function productMarkup(scope) {
  const notice=scope.catalogMessage?`<p role="status" class="ops-notice">${e(scope.catalogMessage)}</p>`:'';
  if(scope.catalogError)return notice+'<p role="alert">'+e(scope.catalogError)+'</p><button type="button" data-product="reload">重新读取</button>';
  if(!scope.catalog)return notice+'<p role="status" class="ops-foot">正在读取…</p>';
  return `${notice}<div class="web-catalog">${scope.view.page==='products'?products(scope):scope.view.page==='keywords'?keywords(scope):brands(scope)}</div>`;
}

function sampleTitle(t) {
  if(!t.brand)return '判罚库里的商品';
  const scope=t.brand_scope==='global'?'全局':/^[A-Z]{2}$/.test(t.brand_scope)?regionName({region:t.brand_scope}):'范围待核';
  return '品牌词「'+e(t.brand)+'」（'+e(scope)+'）的来源';
}
function evidence(p,shop) {
  const own=p.penalty;
  const photo=t=>picture(t)||'<span class="catalog-no-image">没有主图</span>';
  const region=own?.region?'判罚国家 '+regionName(own):'店铺站点 '+regionName(shop);
  const ticket=t=>`<p>判罚类别　${e(t.category||'—')}<br>原因　${e(t.reason||'—')}</p>
    ${t.punishment?`<p>处罚　${e(t.punishment)}</p>`:''}`;
  const item=`<figure><b>${own?'我的商品 · 已被平台判罚':'我的商品'}</b>${photo(p)}
    <figcaption>${e(p.title||'—')}<small>${e(p.product_id)} · ${e(region)} · ${state(p)}</small></figcaption>
    ${own?ticket(own):''}</figure>`;
  return `<div class="catalog-evidence">${item}${p.samples.map(t=>`<figure>
    <b>${sampleTitle(t)}</b>
    ${photo(t)}<figcaption>${e(t.title)}<small>判罚国家 ${e(regionName(t))}</small></figcaption>
    ${ticket(t)}</figure>`).join('')}</div>`;
}
function previewKeywords(panel,draft) {
  const {rows,duplicates,skipped,batches}=draft;
  const summary=[`将导入 ${rows.length} 条`];
  if(duplicates)summary.push(`合并 ${duplicates} 行重复词`);
  if(skipped)summary.push(`跳过 ${skipped} 行`);
  if(batches>1)summary.push(`分 ${batches} 批提交`);
  panel.querySelector('[data-word-count]').textContent=summary.join(' · ');
  const list=panel.querySelector('ul');
  list.replaceChildren();
  const limit=50;
  for(const {keyword,violationReason} of rows.slice(0,limit)){
    const item=document.createElement('li'),word=document.createElement('b'),reason=document.createElement('span');
    word.textContent=keyword;
    reason.textContent=violationReason;
    item.append(word,reason);
    list.append(item);
  }
  list.hidden=!rows.length;
  list.scrollTop=0;
  panel.querySelector('[data-word-rest]').textContent=rows.length>limit?`另有 ${rows.length-limit} 条未展开`:'';
}

function keywordResult(panel,{saved,duplicates,failed,rejected}) {
  panel.hidden=false;
  panel.querySelector('p').textContent=[`成功 ${saved} 条`,duplicates?`跳过重复词 ${duplicates} 条`:'',
    failed?`失败 ${failed} 条`:''].filter(Boolean).join(' · ');
  const list=panel.querySelector('ul');
  list.replaceChildren();
  list.hidden=!rejected.length;
  for(const {keyword,reason} of rejected){
    const item=document.createElement('li'),word=document.createElement('b'),note=document.createElement('span');
    word.textContent=keyword;
    note.textContent=reason;
    item.append(word,note);
    list.append(item);
  }
  panel.querySelector('[data-word-retry]').textContent=!saved&&failed?'没有导入成功的词，请核对原因后再修改。':'';
}

export function productAction(host,scope,button,{openDialog,request,expire,refresh,login}) {
  const {product:action,item}=button.dataset;
  if(action==='reload')return refresh();
  const p=scope.catalog?.visible[Number(item)];
  if((action==='image'||action==='evidence')&&p){
    const shop=scope.shops.find(s=>s.key===p.key);
    if(!shop)return;
    if(action==='image')return openDialog(host,button,p.title||'商品主图',
      `<b>我的商品</b>${picture(p)}<p>${e(p.product_id)} · ${e(regionName(shop))}</p>`,'catalog-image');
    return openDialog(host,button,evidenceLabel(p).title,evidence(p,shop),'catalog-details');
  }
  if(scope.demo){
    const dialog=openDialog(host,button,'演示数据',`<p>演示中的商品和词条仅供查看。</p>
      <button type="button" data-close>先看看</button>${login?'<button type="button" class="primary" data-login>登录星轨</button>':''}`,'catalog-demo');
    dialog.querySelector('[data-login]')?.addEventListener('click',()=>dialog.close());
    return;
  }
  if(action==='performance'&&scope.view.page==='products'&&scope.view.tab==='all'&&p?.catalog&&!p.previewOnly){
    const shop=scope.shops.find(s=>s.key===p.key),site=scope.catalog.sites.find(s=>s.key===p.key);
    if(shop&&site)return openDialog(host,button,'商品经营数据',performanceDetails(p,shop,site),'catalog-performance');
    return;
  }
  if(scope.view.page!=='keywords'||!['add','import','remove'].includes(action))return;
  const remove=action==='remove',batch=action==='import';
  if(remove && (!['self','service'].includes(p?.audience)||!mayRemove(p)))return;
  const title=remove?(p.audience==='service'?'删除星轨全局词':'删除个人词'):batch?'批量导入个人词':'新增个人词';
  const dialog=openDialog(host,button,title,`<form class="word-form">
    ${batch?`<section class="word-preview" aria-label="导入结果" data-word-result hidden tabindex="-1">
      <p data-word-count aria-live="polite"></p><ul aria-label="失败明细" tabindex="0"></ul><p data-word-retry></p>
    </section>`:''}
    ${remove?`<p>确认删除「${e(p.keyword)}」？删除后此词在${p.audience==='service'?'本服务全部店铺':'当前账号'}将不再生效。</p>`:
      `${batch?`<p>每行一个词，可用「词｜原因」或「词,原因」。重复词保留第一条，超过 1000 条会自动分批。</p>
          <label>选择 .txt / .csv 文件（UTF-8 或 GBK）<input type="file" accept=".txt,.csv,text/plain,text/csv"></label>`:''}
        <label>${batch?'粘贴或编辑词条':'侵权词'}
        ${batch?'<textarea name="keyword" rows="5" required aria-label="批量导入内容" placeholder="关键词｜原因"></textarea>':'<input name="keyword" required>'}</label>
        <label>${batch?'默认原因':'原因'}<input name="reason" placeholder="选填"></label>
        ${batch?`<section class="word-preview" aria-label="导入预览" hidden>
          <p data-word-count aria-live="polite"></p>
          <ul aria-label="前 50 条预览" tabindex="0"></ul><p data-word-rest></p>
        </section>`:''}<label><input type="checkbox" name="serviceWord"> 星轨全局词（本服务全部店铺）</label>
        <p>默认仅本人，保存后即时生效。不会提交到外部平台。</p>`}
    <span role="status"></span><footer><button type="button" data-close>取消</button>
      <button class="primary" type="submit" ${batch?'disabled':''}>${remove?'确认删除':batch?'导入':'保存'}</button></footer></form>`,'catalog-word');
  const form=dialog.querySelector('form'),status=form.querySelector('[role=status]');
  form.elements.serviceWord?.addEventListener('change',event=>{
    dialog.querySelector('header h2').textContent=event.target.checked?title.replace('个人词','星轨全局词'):title;
  });
  let writing=false,reading=false,readFailed=false,afterClose='';
  if(batch)dialog.addEventListener('close',()=>{
    if(afterClose&&button.isConnected)refresh(afterClose);
  },{once:true});
  let updatePreview;
  if(batch){
    const source=form.querySelector('input[type=file]'),text=form.elements.keyword,submit=form.querySelector('[type=submit]');
    const preview=form.querySelector('.word-preview:not([data-word-result])'),reason=form.elements.reason;
    const update=()=>{
      const draft=keywordDraft(text.value,reason.value);
      const count=draft.rows.length;
      preview.hidden=readFailed||!text.value.trim();
      if(!preview.hidden)previewKeywords(preview,draft);
      submit.disabled=writing||reading||readFailed||!count;
      submit.textContent=count&&!readFailed?`导入 ${count} 条`:'导入';
    };
    updatePreview=update;
    const rejectFile=message=>{
      readFailed=true;
      source.value='';
      status.textContent=message+(text.value.trim()?' 下方保留了上次内容，请重新选择文件或编辑后再导入。':'');
      update();
    };
    text.addEventListener('input',()=>{readFailed=false;status.textContent='';update();});
    reason.addEventListener('input',update);
    source.addEventListener('change',async()=>{
      const file=source.files?.[0];
      if(!file||writing||reading)return;
      if(!/\.(txt|csv)$/i.test(file.name)){
        return rejectFile('请选择 .txt 或 .csv 文件。');
      }
      reading=source.disabled=text.readOnly=true;
      update();
      status.textContent='正在读取本地文件…';
      try{
        const contents=decodeKeywordFile(await file.arrayBuffer());
        if(!dialog.isConnected)return;
        readFailed=false;
        text.value=contents;
        status.textContent=contents.trim()?'文件已读入，确认内容后再导入。':'文件中没有词条。';
      }catch{
        rejectFile('文件无法读取，请使用 UTF-8 或 GBK 文本，也可以粘贴词条。');
      }finally{
        reading=source.disabled=text.readOnly=false;
        update();
      }
    });
  }
  dialog.addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  dialog.addEventListener('click',event=>{if(writing&&event.target===dialog)event.stopImmediatePropagation();},true);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(writing||reading||readFailed)return;
    const value=new FormData(form);
    const write=(path,input)=>request(path,value.has('serviceWord')?{...input,audience:'service'}:input);
    // Only deduplicate this draft. The page may be stale or filtered. The
    // database resolves duplicates against the owner's entire current list.
    const rows=remove?[{id:p.id}]:batch?keywordDraft(value.get('keyword'),value.get('reason')).rows:
      [{keyword:value.get('keyword').trim(),violationReason:value.get('reason').trim()}].filter(r=>r.keyword);
    if(!rows.length){status.textContent='请填写未重复的关键词。';return;}
    writing=true;
    for(const b of dialog.querySelectorAll('button,input,textarea'))b.disabled=true;
    let saved=0,duplicates=0,failed=0,confirmed=false;
    try {
      if(batch){
        status.textContent=`正在导入 0 / ${rows.length}`;
        form.querySelector('[data-word-result]').hidden=true;
        const result=await importPersonalKeywords(rows,write,(added,skipped,refused)=>{
          saved=added;
          duplicates=skipped;
          failed=refused;
          status.textContent=`已核对 ${saved+duplicates+failed} / ${rows.length} 条`;
        },()=>dialog.isConnected);
        if(!result||!dialog.isConnected)return;
        const details=form.querySelector('[data-word-result]');
        keywordResult(details,result);
        confirmed=true;
        afterClose=`已新增 ${saved} 条${duplicates?'，重复 '+duplicates+' 条已跳过':''}${failed?'，失败 '+failed+' 条':''}。`;
        form.querySelector('[data-close]').textContent='关闭';
        status.textContent='';
        if(saved||!failed)form.reset();
        details.focus();
        return;
      }else for(const row of rows){
        if(!dialog.isConnected)return;
        status.textContent=`正在处理 ${saved+duplicates+1} / ${rows.length}`;
        const result=await write(remove?'keywords/remove':'keywords/add',row);
        if(result?.saved===true)saved++;
        else if(result?.duplicate===true)duplicates++;
        else throw new Error('未收到保存确认。');
      }
      if(dialog.isConnected){dialog.close();refresh(`已${remove?'删除':'新增'} ${saved} 条${duplicates?'，重复 '+duplicates+' 条已跳过':''}。`);}
    }catch(error){
      if(!dialog.isConnected)return;
      if(error.status===401)return expire();
      const remaining=rows.length-saved-duplicates-failed;
      const pending=Math.min(keywordBatchSize,remaining);
      const summary=batch?`已新增 ${saved} 条，重复 ${duplicates} 条已跳过。${failed?'已确认失败 '+failed+' 条。':''}本批 ${pending} 条待核对，后续 ${remaining-pending} 条未发送。`:'操作结果待核对。';
      if(batch)afterClose='上次导入还有待核对的记录，请先检查词库。';
      status.textContent=`${summary}请关闭后刷新列表，勿重复提交。${error.message}`;
    }finally{
      writing=false;
      for(const b of dialog.querySelectorAll('[data-close]'))b.disabled=false;
      if(confirmed){
        for(const field of form.querySelectorAll('input,textarea'))field.disabled=false;
        updatePreview();
      }
    }
  });
}
