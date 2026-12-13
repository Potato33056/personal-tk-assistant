import {shopHealthWorkbook} from './shop-health-export.js';
import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const MIAOSHOU_PAGE_SOURCES={public:'公用采集箱',tiktok:'TikTok采集箱',store:'店铺产品'};
export const MIAOSHOU_PAGE_SIZES=[100,300,500,1000];
export const MIAOSHOU_PAGE_PATHS={public:'/move/common_collect_box/searchDetailList',tiktok:'/platform/tiktok/move/collect_box/searchCollectBoxDetail',store:'/platform/tiktok/item/item/searchItemList'};
const string=value=>String(value??'');
export function detectMiaoshouPageSource(address){try{const url=new URL(address);if(!/(^|\.)91miaoshou\.com$/.test(url.hostname))return null;for(const path of [url.pathname,url.hash.replace(/^#/,'').split('?')[0]]){if(/^\/common_collect_box(\/|$)/.test(path))return 'public';if(/^\/tiktok\/collect_box(\/|$)/.test(path))return 'tiktok';if(/^\/tiktok\/item(\/|$)/.test(path))return 'store';}return null;}catch{return null;}}
export function buildMiaoshouPageList({source,page=1,pageSize=100,productName='',productId='',groups=[],shops=[]}){
  let body;
  if(source==='public'){body=new URLSearchParams({pageNo:page,pageSize});body.append('filter[tabPaneName]','noClaimed');groups.forEach((id,index)=>body.append(`filter[groupIds][${index}]`,String(id)));}
  else if(source==='tiktok')body=new URLSearchParams({claimPublishShopStatus:'published',titleType:'multi',remarkType:'multi',status:'notPublished',pageNo:page,pageSize,filterCidSite:'TIKTOKGLOBAL'});
  else if(source==='store'){body=new URLSearchParams({status:'onsale',skuNumRp:'eq',title:productName,platformItemId:productId,publishShopStatus:'published',pageNo:page,pageSize});shops.forEach((id,index)=>body.append(`shopId[${index}]`,String(id)));}
  else throw new Error('当前数据源不支持');return {path:MIAOSHOU_PAGE_PATHS[source],body:body.toString()};
}
export function miaoshouTitleSites(raw){const shops=Array.isArray(raw.collectBoxDetailShopList)?raw.collectBoxDetailShopList:[],normalize=value=>value.trim().toUpperCase()==='UK'?'GB':value.trim().toUpperCase(),sites=[...new Set(shops.flatMap(item=>typeof item?.site==='string'&&item.site.trim()?[normalize(item.site)]:[]))];return sites.length?sites:raw.editModel==='shop'||shops.length?[]:[typeof raw.site==='string'&&raw.site.trim()?normalize(raw.site):'TIKTOKGLOBAL'];}
export function miaoshouImageTargets(raw){const shops=Array.isArray(raw.collectBoxDetailShopList)?raw.collectBoxDetailShopList:[],result=[];for(const shop of shops){let site=typeof shop?.site==='string'?shop.site.trim().toUpperCase():'',shopId=string(shop?.shopId).trim();if(!site||!shopId)continue;if(site==='UK')site='GB';if(!result.some(item=>item.site===site&&item.shopId===shopId))result.push({site,shopId,shopName:typeof shop.shopName==='string'?shop.shopName:undefined});}if(result.length||raw.editModel==='shop'||shops.length)return result;let site=typeof raw.site==='string'&&raw.site.trim()?raw.site.trim().toUpperCase():'TIKTOKGLOBAL';return [{site:site==='UK'?'GB':site}];}
export function normalizeMiaoshouPageList(payload,source){const outer=payload?.data??payload,data=outer?.data??outer,key=source==='store'?'itemList':'detailList';if(payload?.result&&payload.result!=='success'||outer?.result&&outer.result!=='success')throw new Error(payload.reason||outer.reason||'妙手列表读取失败');if(!Array.isArray(data?.[key]))throw new Error('妙手列表缺少真实商品数组，不能作为空列表');const count=outer?.total??data?.total,total=Number(count);if(count===null||count===undefined||!Number.isSafeInteger(total)||total<0)throw new Error('妙手列表缺少真实总数，请刷新后重试');
  return {total,products:data[key].map(raw=>{
    const common={title:raw.title,image:raw.listThumbnail,currency:raw.currency??raw.currencyCode,
      originalTitle:raw.originalTitle||undefined,optimizedTitle:raw.optimizedTitle||undefined,titleOptimized:raw.titleOptimized,
      InfringementInfo:normalizeMiaoshouInfringement(raw.InfringementInfo),sourceId:string(raw.sourceItemId),shopName:raw.shopName||(raw.shopInfo?.shopNick||raw.shopInfo?.platformShopName)};
    if(source==='store')return {...common,id:string(raw.platformItemId),platformItemId:raw.platformItemId,shopId:raw.shopId,
      itemUrl:raw.itemUrl,price:raw.originalPrice,sales:raw.sellCnt,stock:raw.stock,source:(raw.shopInfo?.shopNick||raw.shopInfo?.platformShopName),site:raw.site||raw.shopInfo?.site,listingTime:raw.gmtPlatformCreate,updatedAt:raw.gmtModify||raw.gmtPlatformUpdate};
    return {...common,id:string(source==='public'?raw.commonCollectBoxDetailId:raw.collectBoxDetailId),shopId:raw.authShopId,
      itemUrl:raw.sourceItemUrl,price:raw.price,stock:raw.stock,source:source==='public'?raw.sourceShopName:raw.source,
      listingTime:raw.gmtCreate,site:raw.site,...(source==='tiktok'?{titleSites:miaoshouTitleSites(raw),imageTargets:miaoshouImageTargets(raw)}:{})};
  })};
}
export function miaoshouSelectedItem(row,account){
  const sourceUrl=string(row.itemUrl).trim(),accountId=string(account?.accountId);
  let sid='',reason='';
  try{
    const url=new URL(sourceUrl);
    if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&['www.shein.com.mx','shein.com.mx'].includes(url.hostname))
      sid=url.pathname.match(/(?:-p-|\/p-p-)([0-9]{1,20})\.html$/)?.[1]||'';
  }catch{}
  if(!sid)reason=sourceUrl?'货源链接不是可核对的希音墨西哥商品详情链接':'缺少货源链接';
  if(sid&&row.sourceId&&sid!==string(row.sourceId)){sid='';reason='货源 ID 与链接不一致';}
  if(!row.id)reason='缺少妙手商品 ID';
  const targets=row.imageTargets||[],scope=targets.length===1?targets[0]:null;
  if(targets.length>1)reason=reason||'商品对应多个店铺，请先核对目标店铺';
  if(!targets.length)reason=reason||'未读取到妙手编辑范围，请重新读取商品';
  return {id:string(row.id),sid,sourceId:string(row.sourceId||sid),sourceUrl,shopId:string(scope?.shopId),shopName:string(scope?.shopName),
    site:scope?.site==='TIKTOKGLOBAL'?'':string(scope?.site),accountId,title:string(row.title),image:string(row.image),reason};
}
const titleKey=row=>string(row.title).trim();
export function miaoshouDuplicateGroups(rows){const groups=new Map();for(const row of rows){const key=titleKey(row);if(key)groups.set(key,[...(groups.get(key)||[]),row]);}return [...groups.values()].filter(group=>group.length>1);}
export const miaoshouDuplicateRows=rows=>{const matches=new Set(miaoshouDuplicateGroups(rows).flat());return rows.filter(row=>matches.has(row));};
export function miaoshouDuplicateTargets(rows,{mode='delete',strategy='keep-one-per-shop'}={}){
  const result=[];
  for(const group of miaoshouDuplicateGroups(rows)){
    const buckets=new Map();
    for(const row of group){
      const shop=string(row.shopId||((row.imageTargets?.length===1&&row.imageTargets[0].shopId)||''));
      if(mode==='offsale'&&!shop)continue;
      if(strategy!=='keep-one'&&!shop&&!(row.imageTargets?.length===1&&row.imageTargets[0].site==='TIKTOKGLOBAL'))continue;
      const key=strategy==='keep-one'?'all':shop;
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(row);
    }
    for(const bucket of buckets.values()){
      if(bucket.length<2)continue;
      if(bucket.every(row=>Number.isFinite(Date.parse(row.listingTime))))bucket.sort((a,b)=>Date.parse(b.listingTime)-Date.parse(a.listingTime));
      if(mode==='delete'){result.push(...bucket.slice(1));continue;}
      const sales=row=>Number(string(Object.hasOwn(row,'sales')?row.sales:row.stock).trim().replaceAll(',','')||NaN);
      const noSales=bucket.filter(row=>sales(row)===0);
      result.push(...(bucket.some(row=>sales(row)>0)?noSales:noSales.slice(1)));
    }
  }
  return result;
}
export const miaoshouRowKey=row=>JSON.stringify([row.id,string(row.shopId)]);
export function resolveMiaoshouSelectedScopes(items,selectedScopes){if(!Array.isArray(selectedScopes))throw new Error('请选择实际目标店铺');const result=[],seen=new Set();for(const selected of selectedScopes){const row=items.find(item=>item.id===selected?.id);if(!row||seen.has(row.id))throw new Error('每件商品只能选择一个实际写入店铺');const target=row.imageTargets?.find(scope=>scope.site===selected.site&&(scope.shopId||'')===(selected.shopId||''));if(!target)throw new Error('妙手图片目标店铺已变化，请重新读取');seen.add(row.id);result.push({id:row.id,...target});}return result;}
export function miaoshouPaginationPages(current,total){return total<=5?Array.from({length:total},(_,index)=>index+1):current<=3?[1,2,3,4,0,total]:current>=total-2?[1,0,total-3,total-2,total-1,total]:[1,0,current-1,current,current+1,0,total];}
export function miaoshouMutationSuccess(payload){const data=payload?.data?.data??payload?.data??payload;return payload?.code===0&&(data?.code===undefined||data.code===0)&&data?.success!==false&&(data?.result===undefined||data.result==='success')&&!Object.values(data?.errorMap||{}).some(Boolean)&&!(data?.failedPlatformItemIds||[]).filter(id=>id!=null&&id!=='').length;}
// Aurora v3.3.2 lCpjs. Ignore the retired title-only判罚库 result and
// retain an independently detected main-image risk.
export function normalizeMiaoshouInfringement(info){
  if(!info||!String(info.titleReason||'').trimStart().startsWith('标题含判罚库品牌词'))return info;
  return info.imageInfringement?{...info,titleInfringement:false,titleReason:'',titleChecked:false,titleVoided:true,infringementProbabilityText:''}:null;
}
const infringementTime=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
export const MIAOSHOU_EXPORT_FIELDS=['id','platformItemId','title','shopId','itemUrl','currency','price','image','stock','source','listingTime','originalTitle','optimizedTitle','titleOptimized','InfringementInfo.titleInfringement','InfringementInfo.imageInfringement','InfringementInfo.infringementProbabilityText','InfringementInfo.titleReason','InfringementInfo.imageReason'];
export const MIAOSHOU_EXPORT_HEADERS=['ID','店铺产品ID','商品标题','店铺ID','商品链接','货币','价格','图片地址','销量','数据源','发布时间','原始标题','AI优化标题','是否已优化','文本是否侵权','图片是否侵权','侵权概率','文本侵权原因','图片侵权原因'];
export function miaoshouExportSheet(rows,source='tiktok'){
  const store=source==='store',fields=[...MIAOSHOU_EXPORT_HEADERS],keys=[...MIAOSHOU_EXPORT_FIELDS];
  fields[0]=store?'店铺商品 ID':'妙手商品 ID';fields[1]='货源 ID';keys[1]='sourceId';
  fields[8]=store?'销量':'库存';keys[8]=store?'sales':'stock';fields[10]=store?'发布时间':'采集时间';
  fields.push('店铺名称','站点');keys.push('shopName','site');
  if(store){fields.push('库存','更新时间');keys.push('stock','updatedAt');}
  const data=rows.map(row=>{
    const item=miaoshouSelectedItem(row),scopes=row.imageTargets||[];
    const enriched={...row,InfringementInfo:normalizeMiaoshouInfringement(row.InfringementInfo),sourceId:item.sourceId,shopName:row.shopName||scopes.map(scope=>scope.shopName).filter(Boolean).join('、'),
      site:row.site||row.titleSites?.join('、'),shopId:row.shopId||scopes.map(scope=>scope.shopId).filter(Boolean).join('、')};
    return Object.fromEntries(fields.map((label,index)=>[label,keys[index].split('.').reduce((value,key)=>value?.[key],enriched)??'']));
  });
  return {name:'商品数据',fields,data};
}
export function miaoshouExportWorkbook(rows,source){return shopHealthWorkbook([miaoshouExportSheet(rows,source)]);}
export async function readAllMiaoshouPages(read,options,{isCurrent=()=>true,onProgress=()=>{}}={}){const first=await read({...options,page:1,pageSize:1000});if(!isCurrent())throw new Error('妙手页面已切换');const rows=[...first.products],total=first.total,pages=Math.ceil(total/1000);onProgress(rows.length,total);for(let page=2;page<=pages;page+=2){if(!isCurrent())throw new Error('妙手页面已切换');const batch=await Promise.all([page,page+1].filter(value=>value<=pages).map(page=>read({...options,page,pageSize:1000})));if(!isCurrent())throw new Error('妙手页面已切换');for(const result of batch){if(result.total!==total)throw new Error('采集箱分页期间总数已变化，请刷新后重试');rows.push(...result.products);}onProgress(rows.length,total);}return {products:rows,total};}

const esc=value=>string(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safe=value=>{try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}};
export function mountMiaoshouPageTools(host,{request,pageUrl=host.ownerDocument.location.href,isCurrent=()=>host.isConnected,onBusy=()=>{},onSelectionChange=()=>{},onSourceCount=()=>{},onEditSelection,targetMarket=()=>'',openAi,externalTabs=false,initialSource=detectMiaoshouPageSource(pageUrl)||'public'}={}){
  const doc=host.ownerDocument,controller=new AbortController(),signal=controller.signal,style=doc.createElement('style'),body=doc.createElement('section'),dialog=doc.createElement('dialog');let source=initialSource,page=1,pageSize=100,total=null,products=[],allRows=null,selected=new Set(),groups=[],shops=[],chosenGroups=[],chosenShops=[],productName='',productId='',duplicates=false,busy=false,message='',pending=null,account=null,disposed=false,revision=0,aiUi,aiDefaults={},generationPending=[];
  let loadedSource='',search='',lastSelection='',lastAccountScope='',selectionIssue='';
  const titleCache=new Map();
  // Standalone shadow tools have no app stylesheet. Contain wide rows in the table
  // while keeping dialogs outside its scroller and leaving the host page untouched.
  style.textContent=nativeDialogCSS+`
    :host :is(.ms-table-wrap,.ms-preview-wrap){min-width:0;max-width:100%;overflow-x:auto;overscroll-behavior-inline:contain}
    :host .ms-preview-wrap{max-height:40dvh;margin-block:10px;overscroll-behavior:contain}
    :host .ms-preview-table{width:100%;border-collapse:collapse;font-size:12px}
    :host .ms-preview-table :is(th,td){padding:8px;text-align:start;white-space:nowrap;border-bottom:1px solid var(--native-line)}
    :host .ms-preview-table th{position:sticky;top:0;background:var(--native-soft)}
    :host .ms-preview-table td:first-child{min-width:150px;max-width:220px;white-space:normal;overflow-wrap:anywhere}
  `;
  host.append(style,body,dialog);
  const current=()=>!disposed&&isCurrent(),options=()=>({source,page,pageSize,productName,productId,groups:chosenGroups,shops:chosenShops,expected:account});
  const shown=()=>{
    const rows=duplicates?miaoshouDuplicateRows(products):products;
    if(!search||source!=='tiktok')return rows;
    const words=search.trim().toLocaleLowerCase().split(/\s+/);
    return rows.filter(row=>{
      const text=[row.title,row.id,row.sourceId,row.itemUrl,shopName(row),sites(row)].join(' ').toLocaleLowerCase();
      return words.every(word=>text.includes(word));
    });
  };
  const checkedRows=()=>shown().filter(row=>selected.has(miaoshouRowKey(row)));
  const targets=()=>selectionIssue?[]:selected.size?checkedRows():shown();
  function getSelection(){
    const items=checkedRows().map(row=>miaoshouSelectedItem(row,account));
    const reason=!current()?'页面已关闭':source!=='tiktok'?'请在 TikTok 采集箱选择商品':busy?'正在读取或处理商品，请稍候':
      selectionIssue?selectionIssue:pending?'上次写入结果待核对':total===null?'列表尚未成功载入':!account?.accountId||account.identityKnown===false?'当前妙手账号未核对':'';
    const issue=reason||items.find(item=>item.reason)?.reason||'';
    return {source,page,pageSize,total,accountId:string(account?.accountId),items,count:items.length,ready:!issue,reason:issue,blockReason:reason};
  }
  function notifySelection(){
    const snapshot=getSelection(),key=JSON.stringify(snapshot);
    if(key!==lastSelection){lastSelection=key;onSelectionChange(snapshot);}
  }
  body.classList.add('ms-collection-workspace');
  if(externalTabs)body.classList.add('ms-embedded');
  const display=value=>esc(value==null||value===''?'—':value);
  const isStore=()=>source==='store';
  const price=row=>row.price==null||row.price===''?'':[row.currency,row.price].filter(value=>value!=null&&value!=='').join(' ');
  const quantity=row=>isStore()?row.sales:row.stock;
  const stockLabel=()=>isStore()?'销量':'库存';
  const timeLabel=()=>isStore()?'发布时间':'采集时间';
  const shownTitle=row=>row.title||'未读取商品标题';
  function clearCounts(){
    onSourceCount('tiktok',null);
    onSourceCount('store',null);
  }
  function publishCount(){
    // Never pass a shop query's subtotal off as the source's full inventory.
    const scoped=isStore()&&(productId||productName||shops.length!==chosenShops.length);
    onSourceCount(source,!scoped&&lastAccountScope&&Number.isSafeInteger(total)&&total>=0?total:null);
  }
  const sites=row=>row.titleSites?.join('、')||(isStore()?shops.find(shop=>string(shop.shopId)===string(row.shopId))?.siteName:'')||'';
  function shopName(row){
    if(isStore())return row.shopName||row.source||'';
    const targets=row.imageTargets?.filter(target=>string(target.shopId)===string(row.shopId))||[];
    const names=[...new Set(targets.map(target=>target.shopName).filter(Boolean))];
    return row.shopName||names.join('、')||row.imageTargets?.map(target=>target.shopName).filter(Boolean).join('、')||'';
  }
  function renderProduct(row, blocked) {
    const key = esc(miaoshouRowKey(row));
    const action = (code, label) => `<button type="button" data-ms-single="${code}" data-ms-key="${key}" ${blocked && code !== 'detail' ? 'disabled' : ''}>${label}</button>`;
    const image = safe(row.image), url = safe(row.itemUrl);
    const infringement=row.InfringementInfo,checkedAt=infringement?.checkedAt;
    const idLabel=isStore()?'店铺产品 ID':'妙手 ID',name=shownTitle(row),shop=shopName(row),site=sites(row)||(externalTabs?row.site:''),sid=miaoshouSelectedItem(row,account).sourceId;
    const ids=externalTabs
      ? `<small class="ms-identifiers"><span>${idLabel} ${display(row.platformItemId||row.id)}</span>${sid?`<span>货源 ID ${esc(sid)}</span>`:''}</small>`
      : `<small>${idLabel}　${display(row.platformItemId||row.id)}${sid?'　·　货源 ID　'+esc(sid):''}</small>`;
    const link=url?`<a href="${esc(url)}" target="_blank" rel="noreferrer">${isStore()?'查看商品':'查看货源'} ↗</a>`:'';
    const shopInfo=`<span>${display(shop||site||row.shopId)}</span>${shop&&site?`<small>${esc(site)}</small>`:''}${(shop||site)&&row.shopId?`<small>店铺 ID　${esc(row.shopId)}</small>`:''}`;
    const sourceCells=externalTabs
      ? `<td data-field="${isStore()?'店铺 / 站点':'货源 / 站点'}" class="ms-origin">
           ${isStore()?shopInfo:`<span>${display(row.source)}</span>${shop||site||row.shopId?`<small>${[shop,site,(!shop&&!site)?row.shopId:''].filter(Boolean).map(value=>'<span>'+esc(value)+'</span>').join(' · ')}</small>`:''}`}
         </td>`
      : `<td data-field="来源">${isStore()?(url?'店铺商品':'—'):display(row.source)}${link?`<small>${link}</small>`:''}</td><td data-field="店铺 / 站点">${shopInfo}</td>`;
    // These are the actual list query scopes. Task progress is only available on workbench records.
    const status=externalTabs?`<td data-field="状态"><span class="ms-list-state${isStore()?' ms-listed':''}">${isStore()?'在售':'未发布'}</span></td>`:'';
    const canEdit=source==='tiktok'&&onEditSelection;
    const secondary=isStore()?action('offsale','下架产品'):action('ai-title',externalTabs?'AI 改标题':'改标题')+action('ai-image',externalTabs?'AI 修图':'修图')+action('delete',externalTabs?'从妙手删除':'删除');
    const title=externalTabs&&canEdit
      ? `<button type="button" data-ms-single="detail" data-ms-key="${key}" class="ms-product-title" title="${esc(name)}">${esc(name)}</button>`
      : `<strong class="ms-product-title" title="${esc(name)}">${esc(name)}</strong>`;
    const actions=externalTabs
      ? `${canEdit?action('workbench','改品'):action('detail','查看详情')}
        <button type="button" data-ms-row-more aria-expanded="false" aria-label="商品 ${esc(row.id)} 的更多操作" title="更多操作">···</button>
        <div class="ms-popover" data-ms-panel="row" role="group" aria-label="商品操作" popover="manual" hidden>
          ${canEdit?`<button type="button" data-ms-menu-action="detail" data-ms-key="${key}">商品详情</button>`:''}
          ${link}${canEdit?action('promote','复用快捷结果'):''}${secondary}
        </div>`
      : action('detail',isStore()?'商品详情':'改品预览')+secondary;
    return `<tr class="ms-personal-row">
      <td><input type="checkbox" data-ms-row="${key}" ${blocked?'disabled':''} aria-label="选择商品 ${esc(row.id)}" ${selected.has(miaoshouRowKey(row))?'checked':''}></td>
      <td><div class="ms-personal-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'<span class="ms-no-image" aria-label="无商品图">—</span>'}
        <div>${title}${ids}
        ${infringement?.titleVoided?'<small title="这次检测的标题结论因品牌词误判已作废，只保留了主图结论">标题需重新检测 · 主图风险</small>':''}
        ${Number.isFinite(checkedAt)?`<small>检测时间：${esc(infringementTime.format(checkedAt))}</small>`:''}</div></div></td>
      ${sourceCells}
      <td class="ms-number" data-field="货币 / 价格">${display(price(row))}</td><td class="ms-number" data-field="${stockLabel()}">${display(quantity(row))}${isStore()?`<small>库存　${display(row.stock)}</small>`:''}</td>${status}<td class="ms-list-time" data-field="${timeLabel()}">${display(row.listingTime)}${isStore()?`<small>更新　${display(row.updatedAt)}</small>`:''}</td>
      <td><div class="ms-row-actions">${actions}</div></td></tr>`;
  }
  function singleProduct(key) {
    const matches = shown().filter(row => miaoshouRowKey(row) === key);
    return matches.length === 1 ? matches[0] : null;
  }
  function showProduct(row) {
    const image = safe(row.image), key = esc(miaoshouRowKey(row));
    const fields = [[isStore()?'店铺产品 ID':'妙手 ID',row.platformItemId||row.id],['货源 ID',miaoshouSelectedItem(row,account).sourceId],['来源',row.source],
      ['店铺名称',shopName(row)],['店铺 ID',row.imageTargets?.map(scope=>scope.shopId).filter(Boolean).join('、')||row.shopId],['目标站点',sites(row)||(externalTabs?row.site:'')],['币种',row.currency],['价格',row.price],[stockLabel(),quantity(row)],[timeLabel(),row.listingTime]];
    if(!externalTabs)fields.unshift(['商品名称',row.title]);
    if(isStore())fields.push(['库存',row.stock],['更新时间',row.updatedAt]);
    fields.push(['原始标题',row.originalTitle],['AI 优化标题',row.optimizedTitle]);
    const url=safe(row.itemUrl);
    const picture=image?`<img class="ms-detail-image" src="${esc(image)}" alt="${esc(row.title || '商品原图')}" referrerpolicy="no-referrer">`:'<p>当前商品暂无原图。</p>';
    const hero=externalTabs?`<div class="ms-detail-summary">${picture}<div><strong>${esc(shownTitle(row))}</strong>
      ${url?`<a href="${esc(url)}" target="_blank" rel="noreferrer">${isStore()?'查看商品':'查看货源'} ↗</a>`:''}</div></div>`:picture;
    modal(`<h3>${isStore()||externalTabs?'商品详情':'改品预览'}</h3>
      <div class="ms-detail-values">${hero}
      <dl>${fields.map(([label,value])=>`<dt>${label}</dt><dd>${display(label==='AI 优化标题'&&row.titleOptimized===false&&!value?'尚未生成':value==null||value===''?'来源未提供':value)}</dd>`).join('')}${url?`<dt>${isStore()?'商品链接':'货源链接'}</dt><dd><a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(url)}</a></dd>`:''}</dl></div>
      <footer><button type="button" data-ms-action="cancel">关闭</button>${source==='tiktok'&&onEditSelection?`<button type="button" class="native-dialog-primary" data-ms-detail-edit="workbench" data-ms-key="${key}" ${busy||pending?'disabled':''}>改这件商品</button><button type="button" data-ms-detail-edit="promote" data-ms-key="${key}" ${busy||pending?'disabled':''}>复用快捷结果</button>`:''}${source !== 'store' ? ['ai-image','ai-title'].map(action=>`<button type="button" data-ms-detail-edit="${action}" data-ms-key="${key}" ${busy || pending ? 'disabled' : ''}>${action==='ai-image'?'修图':'改标题'}</button>`).join('') : ''}</footer>`);
  }
  // The embedded ERP view owns only verified list scopes. Keep native page tools and
  // their no-selection AI range separate from explicit workbench edits.
  function embeddedTools(rows,checked,blocked){
    const selection=getSelection(),invalid=selection.items.filter(item=>item.reason);
    const canEdit=source==='tiktok'&&onEditSelection;
    const reason=!canEdit||!checked?'':selection.blockReason||
      (invalid.length?`${invalid.length===checked?'所选商品暂不可改品':'将跳过 '+invalid.length+' 件'} · 妙手 ID ${invalid[0].id}，${invalid[0].reason}`:'');
    const editable=selection.blockReason?0:checked-invalid.length;
    const scope=allRows?'全箱查重结果':search||duplicates?'本页筛选结果':'本页';
    const disabled=busy?'disabled':'';
    const icon=path=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const controls=isStore()
      ? `<label>店铺<select data-ms-shops multiple ${disabled}>${shops.map(item=>`<option value="${esc(item.shopId)}" ${chosenShops.includes(string(item.shopId))?'selected':''}>${esc(item.shopNick||item.platformShopName)} · ${esc(item.siteName)}</option>`).join('')}</select></label>
         <input data-ms-name aria-label="产品名称" placeholder="产品名称" value="${esc(productName)}" ${disabled}>
         <input data-ms-id aria-label="产品 ID" placeholder="产品 ID（逗号或空格分隔）" value="${esc(productId)}" ${disabled}>
         <button type="button" data-ms-action="query" ${disabled}>查询</button>`
      : `<div class="ms-native-search">
           <input type="search" data-ms-search aria-label="筛选商品" placeholder="${allRows?'查重结果':'本页'}商品标题、货源 ID 或妙手 ID" value="${esc(search)}" ${disabled}>
           <button type="button" data-ms-action="filter" aria-label="筛选" title="筛选" ${disabled}>${icon('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>')}</button>
         </div>`;
    const refresh=`<button type="button" data-ms-action="refresh" aria-label="刷新" title="刷新" ${disabled}>${icon('<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>')}${checked?'刷新列表':'刷新'}</button>`;
    const shortcutIcons={
      'ai-title':icon('<path d="M5 7V4h14v3M12 4v16m-4 0h8"/>'),
      'ai-image':icon('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-5 5 6"/>')
    };
    const shortcuts=isStore()?'':['ai-title','ai-image'].map(code=>
      `<button type="button" data-ms-action="${code}" ${blocked||!rows.length?'disabled':''}>${shortcutIcons[code]}${code==='ai-title'?'AI 改标题':'AI 修图'}${checked?'':' · '+rows.length+' 件'}</button>`
    ).join('');
    const selectionAction=`<button class="ms-danger" type="button" data-ms-action="${isStore()?'offsale':'delete'}" ${blocked||!checked?'disabled':''}>${isStore()?'下架所选':'删除所选'}</button>`;
    return `<div class="ms-personal-filters${checked?' ms-has-selection':''}">
      ${checked?`<div class="ms-selection"><strong role="status">${scope}已选 ${checked} 件</strong><span>${allRows?'退出查重后清空':'翻页后清空'}</span>
        <button type="button" class="ms-text-button" data-ms-action="clear-selection" ${disabled}>取消选择</button></div>`
        :`${controls}
        <button type="button" data-ms-action="duplicate-filters" aria-expanded="false" aria-pressed="${!!allRows||duplicates}" ${disabled}>${icon('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v1"/>')}${allRows?'全箱重复':duplicates?'本页重复':'查重筛选'} ${icon('<path d="m6 9 6 6 6-6"/>')}</button>
        <button type="button" data-ms-action="reset" class="ms-text-button" ${disabled}>重置</button>`}
      <div class="ms-list-tools">
        ${canEdit?`<button type="button" data-ms-action="workbench" ${checked?'':'hidden'} ${editable?'class="primary"':'disabled'}>批量改品${checked?' · '+editable+' 件':''}</button>`:''}
        ${checked?shortcuts:''}
        <button type="button" data-ms-action="export" ${busy||!total?'disabled':''} title="导出 Excel">${icon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>')}${checked?'导出所选':'导出'}</button>
        ${checked?(isStore()?selectionAction:''):refresh}
        <button type="button" data-ms-action="more" aria-label="更多操作" title="更多操作" aria-expanded="false">更多 ${icon('<path d="m6 9 6 6 6-6"/>')}</button>
      </div>
    </div>
    ${reason&&!selectionIssue?`<p class="ms-status ms-edit-reason" role="status">${esc(reason)}</p>`:''}
    <div data-ms-panel="duplicate-filters" class="ms-popover" role="group" aria-label="查重筛选" popover="manual" hidden>
      <span>按相同商品标题查重</span>
      <label><input type="checkbox" data-ms-duplicates ${duplicates?'checked':''} ${busy||allRows?'disabled':''}>只看本页重复</label>
      <label><input type="checkbox" data-ms-all ${allRows?'checked':''} ${busy||!total?'disabled':''}>查全箱重复</label>
    </div>
    <div data-ms-panel="more" class="ms-popover" role="group" aria-label="更多操作" popover="manual" hidden>
      <span>${checked?scope+'已选 '+checked+' 件':'未勾选 · '+scope+' '+rows.length+' 件'}</span>
      ${checked?refresh:shortcuts}
      ${isStore()?'':`<button type="button" data-ms-action="image-history" ${blocked||!account?'disabled':''}>修图记录</button>`}
      <span class="ms-capability">侵权检测暂未接入</span>
      <button type="button" class="ms-danger" data-ms-action="duplicate-mutation" ${blocked||!miaoshouDuplicateRows(rows).length?'disabled':''}>${isStore()?'下架重复':'删除重复'}</button>
      ${checked&&isStore()?'':selectionAction}
    </div>`;
  }
  function embeddedHeader(){
    return `<colgroup><col class="ms-select-col"><col><col class="ms-source-col"><col class="ms-price-col"><col class="ms-stock-col"><col class="ms-state-col"><col class="ms-time-col"><col class="ms-actions-col"></colgroup>
      <thead><tr><th scope="col"><input type="checkbox" data-ms-select-all aria-label="${allRows?'全选查重结果':'全选当前页'}"></th><th scope="col">商品信息</th>
      <th scope="col">${isStore()?'店铺':'货源'} / 站点</th><th scope="col" class="ms-number">价格</th><th scope="col" class="ms-number">${stockLabel()}</th>
      <th scope="col">状态</th><th scope="col">${timeLabel()}</th><th scope="col">操作</th></tr></thead>`;
  }
  function paint(){if(!current())return;const rows=shown(),pages=Math.max(1,Math.ceil((total??0)/pageSize)),blocked=busy||!!pending||!!selectionIssue;
    closePanel();
    const list=body.querySelector('.ms-table-wrap'),scrollTop=list?.scrollTop||0,scrollLeft=list?.scrollLeft||0;
    const checked=rows.filter(row=>selected.has(miaoshouRowKey(row))).length;
    body.innerHTML=`${externalTabs?'':`<div class="ms-personal-toolbar">${Object.entries(MIAOSHOU_PAGE_SOURCES).map(([value,label])=>`<button type="button" data-ms-source="${value}" aria-pressed="${source===value}" ${busy?'disabled':''}>${label}</button>`).join('')}</div>`}
      ${pending?'<div class="ms-status"><p role="alert">妙手操作结果待核对，请先查看对应商品。</p><button type="button" data-ms-action="ack">我已核对妙手商品</button></div>':''}
      ${pending?.source==='tiktok'&&source==='tiktok'&&pending.action==='delete'?`<div class="ms-status"><p>待核对妙手 ID　${esc((pending.productIds||[]).join('、'))}</p><button type="button" data-ms-action="verify-removal" ${busy?'disabled':''}>查询删除结果</button></div>`:''}
      ${generationPending.map((entry,index)=>entry.source===source?`<div class="ms-status"><p role="alert">商品 ${esc(entry.productId)} 的本人服务任务结果待核对 ${esc((entry.taskIds||[]).join('、'))}</p><button type="button" data-ms-generation-ack="${index}">已核对服务商任务</button></div>`:'').join('')}
      ${externalTabs?`<div data-ms-embedded-tools>${embeddedTools(rows,checked,blocked)}</div>
      ${selectionIssue?`<p class="ms-status ms-edit-reason" role="alert">${esc(selectionIssue)}</p>`:''}`:`<div class="ms-personal-filters">${source==='public'?`<label>分组筛选<select data-ms-groups multiple ${busy?'disabled':''}>${groups.map(group=>`<option value="${esc(group.commonCollectBoxGroupId)}" ${chosenGroups.includes(string(group.commonCollectBoxGroupId))?'selected':''}>${esc(group.name)}</option>`).join('')}</select></label>`:''}${source==='store'?`<label>请选择店铺<select data-ms-shops multiple ${busy?'disabled':''}>${shops.map(shop=>`<option value="${esc(shop.shopId)}" ${chosenShops.includes(string(shop.shopId))?'selected':''}>${esc(shop.shopNick||shop.platformShopName)} · ${esc(shop.siteName)}</option>`).join('')}</select></label><input data-ms-name placeholder="产品名称" value="${esc(productName)}"><input data-ms-id placeholder="产品ID（逗号/空格分隔）" value="${esc(productId)}"><button type="button" data-ms-action="query" ${busy?'disabled':''}>查询</button>`:''}
      ${source==='tiktok'?`<label class="ms-native-search"><input type="search" data-ms-search aria-label="筛选商品" placeholder="本页商品标题、货源 ID 或妙手 ID" value="${esc(search)}" ${busy?'disabled':''}></label><button type="button" data-ms-action="filter" ${busy?'disabled':''}>筛选</button>${search?'<button type="button" data-ms-action="clear-filter">清除筛选</button>':''}`:''}<label><input type="checkbox" data-ms-duplicates ${duplicates?'checked':''} ${busy||allRows?'disabled':''}>只看本页重复</label><label><input type="checkbox" data-ms-all ${allRows?'checked':''} ${busy||!total?'disabled':''}>查全箱重复</label>
      <div class="ms-list-tools">${account?.accountName?`<small>${esc(account.accountName)}</small>`:''}<button type="button" data-ms-action="export" ${busy||!total?'disabled':''}>导出 Excel</button><button type="button" data-ms-action="refresh" ${busy?'disabled':''}>刷新</button></div></div>
      ${selectionIssue?`<p role="alert">${esc(selectionIssue)}</p>`:''}<div class="ms-personal-toolbar"><span>${checked?'已勾选 '+checked+' 件':'未勾选商品'} · ${allRows?'全箱查重结果':search||duplicates?'本页筛选结果':'当前页'} ${rows.length} 件</span>
      <button type="button" data-ms-action="ai-title" ${isStore()||blocked||!rows.length?'disabled':''}>AI改标题 · ${checked||rows.length} 件</button><button type="button" data-ms-action="ai-image" ${isStore()||blocked?'disabled':''}>${rows.length?'AI修图 · '+(checked||rows.length)+' 件':'修图记录'}</button><span class="ms-capability">侵权检测暂未接入</span>
      <button type="button" data-ms-action="duplicate-mutation" ${blocked||!miaoshouDuplicateRows(rows).length?'disabled':''}>${isStore()?'下架重复':'删除重复'}</button><button class="ms-danger" type="button" data-ms-action="${isStore()?'offsale':'delete'}" ${blocked||!checked?'disabled':''}>${isStore()?'下架所选':'删除所选'}</button></div>`}
      ${rows.length&&message?`<p class="ms-status" role="status">${esc(message)}</p>`:''}
      <div class="ms-table-wrap" tabindex="0" role="region" aria-label="妙手商品列表"><table class="ms-table">
      ${externalTabs?embeddedHeader():`<colgroup><col class="ms-select-col"><col><col class="ms-source-col"><col class="ms-shop-col"><col class="ms-price-col"><col class="ms-stock-col"><col class="ms-time-col"><col class="ms-actions-col"></colgroup>
      <thead><tr><th scope="col"><input type="checkbox" data-ms-select-all aria-label="全选当前页"></th><th scope="col">商品信息</th><th scope="col">${isStore()?'商品链接':'货源'}</th><th scope="col">店铺 / 站点</th><th scope="col">价格</th><th scope="col">${stockLabel()}</th><th scope="col">操作</th></tr></thead>`}
      <tbody>${rows.length?rows.map(row=>renderProduct(row,blocked)).join(''):`<tr><td colspan="8" class="ms-empty"><p role="status">${esc(message||(externalTabs&&(search||productName||productId)?'没有匹配的商品，请调整条件或重置筛选':duplicates?'本页没有重复商品':'当前列表暂无商品'))}</p></td></tr>`}</tbody></table></div>
      <div class="ms-personal-pager"><span>${total===null?'尚未读取总数':'共 '+total+' 件'}${allRows?' · 显示 '+rows.length+' 件重复商品':''}</span><div><button type="button" data-ms-page="${page-1}" ${page<=1||busy||allRows?'disabled':''}>上一页</button>${miaoshouPaginationPages(page,pages).map(value=>value?`<button type="button" data-ms-page="${value}" ${busy||allRows?'disabled':''} aria-current="${value===page?'page':'false'}">${value}</button>`:'<span>…</span>').join('')}<button type="button" data-ms-page="${page+1}" ${page>=pages||busy||allRows?'disabled':''}>下一页</button><select aria-label="每页数量" data-ms-size ${busy?'disabled':''}>${MIAOSHOU_PAGE_SIZES.map(size=>`<option value="${size}" ${pageSize===size?'selected':''}>${size} 条/页</option>`).join('')}</select>${pages>5?'<input data-ms-jump inputmode="numeric" placeholder="跳至" aria-label="跳至页码">':''}</div></div>`;
    const master=body.querySelector('[data-ms-select-all]');
    master.checked=rows.length>0&&checked===rows.length;
    master.disabled=!rows.length||busy;
    master.indeterminate=checked>0&&checked<rows.length;
    if(externalTabs){
      const pager=body.querySelector('.ms-personal-pager span');
      if((search||duplicates)&&!allRows)pager.append(' · 本页匹配 '+rows.length+' 件');
      if(source==='tiktok'&&onEditSelection&&rows.length){
        const hint=doc.createElement('span');
        hint.className='ms-select-hint';
        hint.textContent='勾选商品后可批量改品';
        hint.hidden=!!checked;
        pager.append(hint);
      }
      if(account?.accountName){
        const accountName=doc.createElement('small');
        accountName.textContent=account.accountName;
        pager.after(accountName);
      }
    }
    const nextList=body.querySelector('.ms-table-wrap');nextList.scrollTop=scrollTop;nextList.scrollLeft=scrollLeft;
    notifySelection();
  }
  function paintSelection(){
    if(!externalTabs||selectionIssue||body.querySelector('.ms-status[role=alert]'))return paint();
    closePanel();
    const rows=shown(),checked=rows.filter(row=>selected.has(miaoshouRowKey(row))).length;
    // Only the contextual toolbar changes. Keep the triggering row and its focus in place.
    body.querySelector('[data-ms-embedded-tools]').innerHTML=embeddedTools(rows,checked,busy||!!pending);
    const hint=body.querySelector('.ms-select-hint');
    if(hint)hint.hidden=!!checked;
    const master=body.querySelector('[data-ms-select-all]');
    master.checked=rows.length>0&&checked===rows.length;
    master.indeterminate=checked>0&&checked<rows.length;
    for(const checkbox of body.querySelectorAll('[data-ms-row]'))checkbox.checked=selected.has(checkbox.dataset.msRow);
    notifySelection();
  }
  function editSelected(row,reuseShortcuts=false){
    if(!externalTabs||source!=='tiktok'||!onEditSelection||busy||pending||selectionIssue)return;
    if(row){
      selected=new Set([miaoshouRowKey(row)]);
      paintSelection();
    }
    const selection=getSelection();
    if(!selection.blockReason&&selection.items.some(item=>!item.reason))onEditSelection(selection,{reuseShortcuts});
  }
  async function call(action,extra={}){return request({action,...options(),...extra});}
  async function load({refreshState=false,preserveSelection=false}={}){
    const previousSelection=preserveSelection?new Set(selected):new Set(),previousScope=lastAccountScope,previousSource=source;
    selectionIssue='';
    const run=++revision;
    busy=true;onBusy(true);selected.clear();products=[];total=null;allRows=null;
    onSourceCount(source,null);
    if(dialog.open)dialog.close();
    if(refreshState){aiUi?.destroy();aiUi=null;account=null;pending=null;generationPending=[];}
    message='正在读取妙手商品';paint();
    try{
      if(refreshState||loadedSource!==source){
        loadedSource='';
        const state=await call('state',{expected:undefined});
        if(!current()||run!==revision)return;
        const nextScope=state.account?.accountScope||state.account?.accountId||'';
        if(!nextScope||lastAccountScope!==nextScope)clearCounts();
        if(lastAccountScope&&lastAccountScope!==nextScope){
          page=1;chosenGroups=[];chosenShops=[];groups=[];shops=[];productName='';productId='';search='';duplicates=false;
        }
        lastAccountScope=nextScope;account=state.account;pending=state.pending;generationPending=state.generationPending||[];aiDefaults=state.aiDefaults||{};
        groups=state.groups||[];
        const availableShops=(state.shops||[]).map(shop=>string(shop.shopId));
        chosenShops=shops.length?availableShops.filter(id=>chosenShops.includes(id)):availableShops;
        shops=state.shops||[];
        loadedSource=source;
      }
      if(source==='store'&&shops.length&&!chosenShops.length){total=0;message='请选择要查看的店铺';return;}
      const result=await call('list');
      if(!current()||run!==revision)return;
      products=result.products;total=result.total;message='';
      publishCount();
      if(lastAccountScope===previousScope&&source===previousSource&&previousSelection.size){
        const valid=new Set(shown().map(miaoshouRowKey));
        selected=new Set([...previousSelection].filter(key=>valid.has(key)));
        if(selected.size!==previousSelection.size)selectionIssue='原选商品已变化，请重新勾选并核对处理范围。';
      }
      if(source==='tiktok')for(const row of products)titleCache.set(lastAccountScope+'|'+row.id+'|'+row.sourceId,row.title);
    }catch(error){
      if(current()&&run===revision){clearCounts();message=error.message;if(previousSelection.size)selectionIssue='商品刷新失败，请重新勾选并核对处理范围。';}
    }finally{
      if(current()&&run===revision){busy=false;onBusy(false);paint();}
    }
  }
  async function all(){const run=++revision;selected.clear();busy=true;onBusy(true);paint();try{const result=await readAllMiaoshouPages(value=>request({action:'list',...value}),options(),{isCurrent:()=>current()&&run===revision,onProgress:(count,total)=>{message=`正在加载 ${count}/${total}`;paint();}});if(result.products.length!==result.total||new Set(result.products.map(miaoshouRowKey)).size!==result.total)throw new Error('分页数量或商品 ID 已变化，请刷新重查');total=result.total;allRows=result.products;products=miaoshouDuplicateRows(allRows).sort((a,b)=>titleKey(a).localeCompare(titleKey(b)));selected.clear();message='全部重复商品 '+products.length+' 件';}catch(error){if(run===revision)message=error.message;}finally{if(run===revision){busy=false;onBusy(false);paint();}}}
  function modal(html){
    dialog.className='ms-personal-modal tk-native-dialog';
    dialog.innerHTML=html;
    nativeDialogLayout(dialog);
    const initialFocus=dialog.querySelector('[autofocus]:enabled')||
      dialog.querySelector('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)');
    const heading=dialog.querySelector('.native-dialog-head');
    if(heading){
      const close=doc.createElement('button');
      close.type='button';close.className='native-dialog-close';close.setAttribute('aria-label','关闭弹框');
      close.setAttribute('data-ms-dialog-close','');close.tabIndex=-1;close.textContent='×';heading.append(close);
    }
    if(!dialog.open){dialog.showModal();initialFocus?.focus({preventScroll:true});}
  }
  let mutationRows=[],mutationAction='',mutationRevision=0,exportScope='page',exportRows=null,exportRevision=0;
  function accountLabel(){return account?.accountName||account?.accountId||'未核对';}
  function previewTable(rows,columns){
    return '<div class="ms-preview-wrap" role="region" aria-label="商品清单预览" tabindex="0"><table class="ms-preview-table"><thead><tr>'+columns.map(([label])=>'<th>'+esc(label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+columns.map(([,read])=>{const value=read(row);return '<td title="'+esc(value)+'">'+display(value)+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  const identityColumns=[['商品标题',row=>row.title],['妙手 / 店铺商品 ID',row=>row.id],['货源 ID',row=>miaoshouSelectedItem(row,account).sourceId],['店铺 / 站点',row=>[shopName(row),sites(row)].filter(Boolean).join(' · ')]];
  function showMutation(action,rows,{duplicatesList=null,strategy='keep-one-per-shop'}={}){
    mutationRevision=revision;mutationAction=action;mutationRows=rows.slice();
    const verb=action==='offsale'?'下架':'删除',all=duplicatesList||rows,keys=new Set(rows.map(miaoshouRowKey));
    const picker=duplicatesList?'<label>重复处理策略<select data-ms-strategy><option value="keep-one-per-shop" '+(strategy==='keep-one-per-shop'?'selected':'')+'>同一店铺保留最近采集的一件</option><option value="keep-one" '+(strategy==='keep-one'?'selected':'')+'>跨店保留最近采集的一件</option></select></label>':'';
    const retained=duplicatesList?all.filter(row=>!keys.has(miaoshouRowKey(row))).length:0;
    modal('<h3>'+(duplicatesList?'重复商品与'+verb+'确认':'确认'+verb+'商品')+'</h3><div class="ms-review-grid"><section><h4>本次商品清单</h4>'+picker+
      previewTable(all,[...identityColumns,[timeLabel(),row=>row.listingTime],['处理',row=>keys.has(miaoshouRowKey(row))?'将'+verb:'保留']])+
      '</section><section><h4>妙手 ERP · 远端'+verb+'</h4><p>账号　'+esc(accountLabel())+'</p><p>范围　'+esc(MIAOSHOU_PAGE_SOURCES[source])+'</p><p>待'+verb+' '+rows.length+' 件'+(duplicatesList?' · 同组保留 '+retained+' 件':'')+'</p>'+
      '<p class="native-dialog-warning">'+(action==='delete'?'确认后会从妙手采集箱删除表中标记的商品。本机回收站无法恢复此次删除。':'确认后会下架清单中的店铺产品。')+'</p></section></div>'+
      '<footer><button type="button" data-ms-action="cancel">取消</button><button type="button" class="native-dialog-danger" data-ms-action="confirm-mutation" '+(!rows.length?'disabled':'')+'>'+verb+'所列 '+rows.length+' 件</button></footer>');
    dialog.classList.add('ms-review-dialog');
  }
  function showDuplicates(strategy='keep-one-per-shop'){
    const rows=miaoshouDuplicateRows(shown()),mode=isStore()?'offsale':'delete';
    const planned=miaoshouDuplicateTargets(rows,{mode,strategy}).filter(row=>!selected.size||selected.has(miaoshouRowKey(row)));
    showMutation(mode,planned,{duplicatesList:rows,strategy});
  }
  function showExport(){
    const scopeLabels={page:(allRows?'全箱查重结果':duplicates||search?'当前筛选结果':'当前页'),checked:'已勾选',all:'全部商品'};
    const count={page:shown().length,checked:checkedRows().length,all:total};
    const rows=exportScope==='all'?exportRows:exportScope==='checked'?checkedRows():shown();
    const filename=MIAOSHOU_PAGE_SOURCES[source]+'_'+scopeLabels[exportScope]+'_'+count[exportScope]+'件.xlsx';
    const choices=Object.keys(scopeLabels).map(key=>'<label><input type="radio" name="ms-export-range" data-ms-export-range value="'+key+'" '+(key===exportScope?'checked':'')+' '+(!count[key]||busy?'disabled':'')+'>'+scopeLabels[key]+' · '+count[key]+' 件</label>').join('');
    const fields=[...identityColumns.slice(0,3),['价格',row=>row.price],['币种',row=>row.currency],[stockLabel(),quantity],[timeLabel(),row=>row.listingTime],['AI 标题状态',row=>row.titleOptimized===true?'已优化':row.titleOptimized===false?'尚未优化':row.titleOptimized]];
    modal('<h3>导出 Excel</h3><div class="ms-review-grid"><section><h4>选择导出范围</h4><div class="ms-export-options">'+choices+'</div></section>'+
      '<section><h4>文件设置</h4><p>数据源　'+esc(MIAOSHOU_PAGE_SOURCES[source])+'</p><p>账号　'+esc(accountLabel())+'</p><p>文件名　'+esc(filename)+'</p><p>导出实际读取的商品、AI 标题及侵权字段。缺失字段留空。</p></section></div>'+
      '<section class="ms-export-preview"><h4>导出行预览 · '+count[exportScope]+' 行</h4>'+(rows?previewTable(rows.slice(0,20),fields)+(rows.length>20?'<p>预览前 20 行，文件包含所选范围全部行。</p>':''):'<p>确认后读取当前账号全部分页，并核对实际行数。</p>')+'</section>'+
      '<footer><button type="button" data-ms-action="cancel">取消</button><button type="button" data-ms-action="export-current" class="native-dialog-primary" '+(!count[exportScope]||busy?'disabled':dialog.open?'':'autofocus')+'>导出 '+count[exportScope]+' 件</button></footer>');
    dialog.classList.add('ms-review-dialog');
  }
  async function exportData(){
    if(busy||exportRevision!==revision||!current())return;
    busy=true;onBusy(true);paint();dialog.querySelectorAll('input,button').forEach(node=>node.disabled=true);
    try{
      const rows=exportScope==='all'?(exportRows||(await readAllMiaoshouPages(value=>request({action:'list',...value}),options(),{isCurrent:()=>current()&&exportRevision===revision})).products):exportScope==='checked'?checkedRows():shown();
      if(!current()||exportRevision!==revision)return;
      if(!rows.length||exportScope==='all'&&rows.length!==total||new Set(rows.map(miaoshouRowKey)).size!==rows.length)throw new Error('列表数量或商品 ID 已变化，请刷新后重新导出');
      const fileScope={page:allRows?'全箱查重结果':duplicates||search?'当前筛选结果':'当前页',checked:'已勾选',all:'全部商品'}[exportScope];
      const url=URL.createObjectURL(miaoshouExportWorkbook(rows,source)),a=doc.createElement('a');a.href=url;a.download=MIAOSHOU_PAGE_SOURCES[source]+'_'+fileScope+'_'+rows.length+'件.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message='已导出 '+rows.length+' 行';
    }catch(error){message=error.message;}finally{if(current()&&exportRevision===revision){dialog.close();busy=false;onBusy(false);paint();}}
  }
  function confirmMutation(action,rows){if(rows.length)showMutation(action,rows);}
  async function mutate(){
    const run=revision,active=()=>current()&&run===revision;
    if(busy||pending||!active()||mutationRevision!==run||!mutationRows.length)return;
    busy=true;onBusy(true);dialog.querySelectorAll('button').forEach(button=>button.disabled=true);paint();
    try{
      const result=await call(mutationAction,{items:mutationRows.map(row=>({id:row.id,shopId:row.shopId,platformItemId:row.platformItemId}))});
      if(!active())return;
      if(result.pending)pending=result.pending;
      if(result.status==='unknown'){message=result.message||'妙手操作结果待核对';dialog.close();return;}
      if(result.pending){await call('ack',{pendingToken:JSON.stringify(result.pending)});if(!active())return;pending=null;}
      if(result.status!=='success')throw new Error(result.message||'妙手操作失败');
      dialog.close();await load();
    }catch(error){if(active()){message=error.message;dialog.close();}}
    finally{if(active()){busy=false;onBusy(false);dialog.querySelectorAll('button').forEach(button=>button.disabled=false);paint();}}
  }
  let editAttempt = 0;
  async function checkRemoval(){
    if(!pending||busy)return;
    busy=true;onBusy(true);paint();
    try{
      const token=JSON.stringify(pending),result=await call('verifyRemoval',{pendingToken:token});
      if(result.verified){await call('ack',{pendingToken:token});pending=null;await load();}
      message=result.message;
    }catch(error){message=error.message;}finally{busy=false;onBusy(false);paint();}
  }
  async function ai(action, rows) {
    if (!rows.length && action !== 'ai-image') return;
    const attempt = ++editAttempt, listRevision = revision;
    const editingCurrent = () => current() && attempt === editAttempt && listRevision === revision;
    try {
      aiUi?.destroy();
      aiUi = null;
      if (openAi) {
        await openAi({action, source, items: rows, expected: account});
        return;
      }
      const {mountMiaoshouAiTools} = await import('./miaoshou-page-tools-ai.js');
      if (!editingCurrent()) return;
      const ui = await mountMiaoshouAiTools(host, {
        kind: action === 'ai-title' ? 'title' : 'image', source, items: rows, account, aiDefaults:{...aiDefaults,targetMarket:targetMarket()}, request,
        isCurrent: editingCurrent,
        onBusy(value) {
          if (editingCurrent()) { busy = value; onBusy(value); paint(); }
        },
        async onClose() {
          if (!editingCurrent()) return;
          try {
            const state = await call('state');
            if (!editingCurrent()) return;
            pending = state.pending;
            generationPending = state.generationPending || [];
            await load({preserveSelection:true});
          } catch (error) { if (editingCurrent()) { message = error.message; paint(); } }
        }
      });
      if (editingCurrent()) aiUi = ui;
      else ui.destroy();
    } catch (error) {
      if (editingCurrent()) { message = error.message; paint(); }
    }
  }
  function selectSource(next){
    if(!current()||!Object.hasOwn(MIAOSHOU_PAGE_SOURCES,next))return false;
    if(source===next)return true;
    if(busy)return false;
    source=next;page=1;pageSize=100;groups=[];shops=[];chosenGroups=[];chosenShops=[];search='';productName='';productId='';duplicates=false;
    void load({refreshState:true});
    return true;
  }
  // Keep the list stationary, even for the last row of a scrolled table. Native
  // popovers render above the scroller but still inherit this workbench's theme.
  let openPanel=null;
  function closePanel(returnFocus=false){
    if(!openPanel)return;
    const {panel,trigger}=openPanel;
    openPanel=null;
    if(panel.isConnected&&panel.hidePopover)panel.hidePopover();
    panel.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    if(returnFocus)trigger.focus({preventScroll:true});
  }
  function togglePanel(trigger,panel){
    const wasOpen=openPanel?.panel===panel;
    closePanel();
    if(!panel||wasOpen)return;
    const anchor=trigger.getBoundingClientRect();
    openPanel={panel,trigger,anchor};
    trigger.setAttribute('aria-expanded','true');
    panel.hidden=false;
    panel.showPopover?.();
    const {clientWidth:width,clientHeight:height}=doc.documentElement;
    const below=height-anchor.bottom-14,above=anchor.top-14;
    panel.style.maxHeight=Math.max(above,below,64)+'px';
    const top=panel.offsetHeight>below&&above>below?anchor.top-panel.offsetHeight-6:anchor.bottom+6;
    const left=panel.dataset.msPanel==='duplicate-filters'?anchor.left:anchor.right-panel.offsetWidth;
    panel.style.top=Math.max(8,top)+'px';
    panel.style.left=Math.max(8,Math.min(left,width-panel.offsetWidth-8))+'px';
    panel.querySelector('button:enabled,a[href],input:enabled')?.focus({preventScroll:true});
  }
  if(externalTabs){
    function dismissOutside(event){
      if(!openPanel)return;
      const path=event.composedPath();
      if(!path.includes(openPanel.trigger)&&!path.includes(openPanel.panel))closePanel();
    }
    doc.addEventListener('pointerdown',dismissOutside,{signal,capture:true});
    doc.addEventListener('focusin',dismissOutside,{signal,capture:true});
    doc.addEventListener('scroll',()=>{
      // Focusing a row can queue a scroll event before the menu opens.
      if(!openPanel)return;
      const {trigger,anchor}=openPanel,now=trigger.getBoundingClientRect();
      if(now.x!==anchor.x||now.y!==anchor.y)closePanel();
    },{signal,capture:true});
    doc.defaultView.addEventListener('resize',()=>closePanel(),{signal});
    doc.addEventListener('keydown',event=>{
      if(!openPanel||event.key!=='Escape')return;
      event.preventDefault();
      event.stopPropagation();
      closePanel(true);
    },{signal,capture:true});
  }
  body.addEventListener('click',async event=>{
    const button=event.target.closest('button');
    if(externalTabs&&event.target.closest('[data-ms-panel] a'))closePanel(true);
    if(!current()||!button||button.disabled)return;
    if(externalTabs&&button.closest('[data-ms-panel]'))closePanel(true);
    if(button.dataset.msSource){selectSource(button.dataset.msSource);return;}
    if(button.dataset.msPage){page=Number(button.dataset.msPage);await load();return;}
    if(button.dataset.msSingle||button.dataset.msMenuAction){
      const row=singleProduct(button.dataset.msKey),action=button.dataset.msSingle||button.dataset.msMenuAction;
      if(!row)return;
      if(action==='detail'){
        showProduct(row);
        if(externalTabs)dialog.classList.add('ms-detail-drawer');
      }
      else if(action==='workbench'||action==='promote')editSelected(row,action==='promote');
      else if(action.startsWith('ai-'))await ai(action,[row]);
      else if(action==='delete'||action==='offsale')confirmMutation(action,[row]);
      return;
    }
    if(externalTabs){
      const name=button.dataset.msAction;
      if(button.hasAttribute('data-ms-row-more')){
        togglePanel(button,button.nextElementSibling);
        return;
      }
      if(name==='duplicate-filters'||name==='more'){
        togglePanel(button,body.querySelector('[data-ms-panel="'+name+'"]'));
        return;
      }
      if(name==='image-history'){await ai('ai-image',[]);return;}
      if(name==='workbench'){editSelected();return;}
      if(name==='clear-selection'){
        selected.clear();selectionIssue='';paintSelection();
        body.querySelector('[data-ms-search],[data-ms-shops]')?.focus({preventScroll:true});
        return;
      }
      if(name==='reset'){
        selected.clear();search='';productName='';productId='';duplicates=false;
        if(isStore()){
          chosenShops=shops.map(item=>string(item.shopId));page=1;
          await load();
        }else if(allRows)await load();
        else paint();
        return;
      }
    }
    const action=button.dataset.msAction;if(['refresh','query'].includes(action))await load({refreshState:action==='refresh'});if(['ai-title','ai-image'].includes(action))await ai(action,targets());if(['delete','offsale'].includes(action))confirmMutation(action,shown().filter(row=>selected.has(miaoshouRowKey(row))));if(action==='duplicate-mutation')showDuplicates();
    if(action==='verify-removal')await checkRemoval();
    if(action==='filter'||action==='clear-filter'){search=action==='filter'?body.querySelector('[data-ms-search]').value.trim():'';selected.clear();message='';paint();}
    if(action==='export'){exportRevision=revision;exportScope=selected.size?'checked':shown().length?'page':'all';exportRows=allRows||(!chosenGroups.length&&!allRows&&products.length===total?products:null);showExport();}
  },{signal});
  dialog.addEventListener('click',async event=>{
    const control=event.target.closest('[data-ms-detail-edit]');
    if(!control || control.disabled || !current() || busy || pending || source==='store')return;
    const row=singleProduct(control.dataset.msKey);
    if(!row)return;
    dialog.close();
    if(['workbench','promote'].includes(control.dataset.msDetailEdit)){selected=new Set([miaoshouRowKey(row)]);paint();onEditSelection?.(getSelection(),{reuseShortcuts:control.dataset.msDetailEdit==='promote'});return;}
    await ai(control.dataset.msDetailEdit,[row]);
  },{signal});
  dialog.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button||button.disabled||!current())return;
    const action=button.hasAttribute('data-ms-dialog-close')?'cancel':button.dataset.msAction;
    if(action==='cancel')dialog.close();
    if(action==='confirm-mutation')await mutate();
    if(action==='export-current')await exportData();
  },{signal});
  dialog.addEventListener('change',event=>{if(busy)return;const input=event.target;if(input.hasAttribute('data-ms-row')||input.hasAttribute('data-ms-select-all'))selectionIssue='';if(input.hasAttribute('data-ms-strategy'))showDuplicates(input.value);if(input.hasAttribute('data-ms-export-range')){exportScope=input.value;showExport();}},{signal});
  body.addEventListener('change',async event=>{
    const input=event.target;
    if(input.hasAttribute('data-ms-row')||input.hasAttribute('data-ms-select-all')){
      selectionIssue='';
      if(input.dataset.msRow)input.checked?selected.add(input.dataset.msRow):selected.delete(input.dataset.msRow);
      else input.checked?shown().forEach(row=>selected.add(miaoshouRowKey(row))):selected.clear();
      paintSelection();
      return;
    }
    if(input.hasAttribute('data-ms-duplicates')||input.hasAttribute('data-ms-all')){
      if(input.hasAttribute('data-ms-duplicates')){duplicates=input.checked;selected.clear();paint();}
      else if(input.checked)await all();
      else await load();
      if(externalTabs&&current())body.querySelector('[data-ms-action=duplicate-filters]')?.focus({preventScroll:true});
    }
    if(input.hasAttribute('data-ms-size')){pageSize=Number(input.value);page=1;await load();}
    if(input.hasAttribute('data-ms-name'))productName=input.value;
    if(input.hasAttribute('data-ms-id'))productId=input.value;
    if(input.hasAttribute('data-ms-groups')){chosenGroups=[...input.selectedOptions].map(option=>option.value);page=1;await load();}
    if(input.hasAttribute('data-ms-shops')){chosenShops=[...input.selectedOptions].map(option=>option.value);page=1;await load();}
  },{signal});
  body.addEventListener('keydown',async event=>{if(event.key!=='Enter')return;if(event.target.hasAttribute('data-ms-search')){search=event.target.value.trim();selected.clear();message='';paint();return;}if(event.target.hasAttribute('data-ms-jump')){page=Math.min(Math.max(1,parseInt(event.target.value,10)||1),Math.max(1,Math.ceil(total/pageSize)));await load();}if(event.target.hasAttribute('data-ms-name')||event.target.hasAttribute('data-ms-id')){productName=body.querySelector('[data-ms-name]').value;productId=body.querySelector('[data-ms-id]').value;await load();}},{signal});
  body.addEventListener('click',async event=>{if(event.target.closest('[data-ms-action=ack]'))try{await call('ack',{pendingToken:JSON.stringify(pending)});pending=null;await load();}catch(error){message=error.message;paint();}},{signal});
  body.addEventListener('click',async event=>{const button=event.target.closest('[data-ms-generation-ack]');if(!button)return;const entry=generationPending[Number(button.dataset.msGenerationAck)];if(!entry)return;const {storageKey,...marker}=entry;try{await call('ackGeneration',{storageKey,pendingToken:JSON.stringify(marker)});generationPending=generationPending.filter(item=>item!==entry);paint();}catch(error){message=error.message;paint();}},{signal});
  void load();
  return {refresh:load,selectSource,getSelection,getProductTitle(row){if(source!=='tiktok'||loadedSource!==source||!account||String(account.accountId)!==String(row.accountId))return '';const matches=products.filter(item=>String(item.sourceId)===String(row.sid)&&(!row.erpId||String(item.id)===String(row.erpId)));if(matches.length===1)return matches[0].title||'';if(row.erpId)return titleCache.get(lastAccountScope+'|'+row.erpId+'|'+row.sid)||'';const cached=[...titleCache].filter(([key])=>key.startsWith(lastAccountScope+'|')&&key.endsWith('|'+row.sid));return cached.length===1?cached[0][1]:'';},clearSelection(){selected.clear();paint();},get busy(){return busy;},destroy(){disposed=true;revision++;controller.abort();aiUi?.destroy();if(dialog.open)dialog.close();body.remove();dialog.remove();style.remove();}};
}
