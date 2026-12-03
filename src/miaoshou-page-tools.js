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
  return {total,products:data[key].map(raw=>source==='store'?{id:string(raw.platformItemId),shopId:raw.shopId,itemUrl:raw.itemUrl,currency:raw.currency,title:raw.title,price:raw.originalPrice,image:raw.listThumbnail,stock:raw.sellCnt,source:raw.shopInfo?.platformShopName,listingTime:raw.gmtPlatformCreate,platformItemId:raw.platformItemId}:
    {id:string(source==='public'?raw.commonCollectBoxDetailId:raw.collectBoxDetailId),shopId:raw.authShopId,itemUrl:raw.sourceItemUrl,currency:'',title:raw.title,price:raw.price,image:raw.listThumbnail,stock:raw.stock,source:source==='public'?raw.sourceShopName:raw.source,listingTime:raw.gmtCreate||'',...(source==='tiktok'?{titleSites:miaoshouTitleSites(raw),imageTargets:miaoshouImageTargets(raw)}:{})})};
}
const titleKey=row=>string(row.title).trim();
export function miaoshouDuplicateGroups(rows){const groups=new Map();for(const row of rows){const key=titleKey(row);if(key)groups.set(key,[...(groups.get(key)||[]),row]);}return [...groups.values()].filter(group=>group.length>1);}
export const miaoshouDuplicateRows=rows=>{const matches=new Set(miaoshouDuplicateGroups(rows).flat());return rows.filter(row=>matches.has(row));};
export function miaoshouDuplicateTargets(rows,{mode='delete',strategy='keep-one-per-shop'}={}){const result=[],sold=row=>{if(typeof row.stock==='number')return Number.isFinite(row.stock)&&row.stock>0;return Number(string(row.stock).replaceAll(',','').match(/-?\d+(\.\d+)?/)?.[0]||0)>0;};for(const group of miaoshouDuplicateGroups(rows)){const valid=group.filter(row=>string(row.shopId).trim()),buckets=strategy==='keep-one'?[valid]:[...Map.groupBy(valid,row=>string(row.shopId).trim()).values()];for(const bucket of buckets){if(bucket.length<2)continue;if(mode==='delete')result.push(...bucket.slice(1));else{const noSales=bucket.filter(row=>!sold(row));result.push(...(bucket.some(sold)?noSales:noSales.slice(1)));}}}return result;}
export const miaoshouRowKey=row=>JSON.stringify([row.id,string(row.shopId)]);
export function resolveMiaoshouSelectedScopes(items,selectedScopes){if(!Array.isArray(selectedScopes))throw new Error('请选择实际目标店铺');const result=[],seen=new Set();for(const selected of selectedScopes){const row=items.find(item=>item.id===selected?.id);if(!row||seen.has(row.id))throw new Error('每件商品只能选择一个实际写入店铺');const target=row.imageTargets?.find(scope=>scope.site===selected.site&&(scope.shopId||'')===(selected.shopId||''));if(!target)throw new Error('妙手图片目标店铺已变化，请重新读取');seen.add(row.id);result.push({id:row.id,...target});}return result;}
export function miaoshouPaginationPages(current,total){return total<=5?Array.from({length:total},(_,index)=>index+1):current<=3?[1,2,3,4,0,total]:current>=total-2?[1,0,total-3,total-2,total-1,total]:[1,0,current-1,current,current+1,0,total];}
export function miaoshouMutationSuccess(payload){const data=payload?.data?.data??payload?.data??payload;return payload?.code===0&&(data?.code===undefined||data.code===0)&&data?.success!==false&&(data?.result===undefined||data.result==='success')&&!Object.values(data?.errorMap||{}).some(Boolean)&&!(data?.failedPlatformItemIds||[]).filter(id=>id!=null&&id!=='').length;}
export const MIAOSHOU_EXPORT_FIELDS=['id','platformItemId','title','shopId','itemUrl','currency','price','image','stock','source','listingTime','originalTitle','optimizedTitle','titleOptimized','InfringementInfo.titleInfringement','InfringementInfo.imageInfringement','InfringementInfo.infringementProbabilityText','InfringementInfo.titleReason','InfringementInfo.imageReason'];
export const MIAOSHOU_EXPORT_HEADERS=['ID','店铺产品ID','商品标题','店铺ID','商品链接','货币','价格','图片地址','销量','数据源','发布时间','原始标题','AI优化标题','是否已优化','文本是否侵权','图片是否侵权','侵权概率','文本侵权原因','图片侵权原因'];
export function miaoshouExportWorkbook(rows){return shopHealthWorkbook([{name:'商品数据',fields:MIAOSHOU_EXPORT_HEADERS,data:rows.map(row=>Object.fromEntries(MIAOSHOU_EXPORT_HEADERS.map((label,index)=>[label,MIAOSHOU_EXPORT_FIELDS[index].split('.').reduce((value,key)=>value?.[key],row)??''])))}]);}
export async function readAllMiaoshouPages(read,options,{isCurrent=()=>true,onProgress=()=>{}}={}){const first=await read({...options,page:1,pageSize:1000});if(!isCurrent())throw new Error('妙手页面已切换');const rows=[...first.products],total=first.total,pages=Math.ceil(total/1000);onProgress(rows.length,total);for(let page=2;page<=pages;page+=2){if(!isCurrent())throw new Error('妙手页面已切换');const batch=await Promise.all([page,page+1].filter(value=>value<=pages).map(page=>read({...options,page,pageSize:1000})));if(!isCurrent())throw new Error('妙手页面已切换');for(const result of batch)rows.push(...result.products);onProgress(rows.length,total);}return {products:rows,total};}

const esc=value=>string(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safe=value=>{try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}};
export function mountMiaoshouPageTools(host,{request,pageUrl=host.ownerDocument.location.href,isCurrent=()=>host.isConnected,onBusy=()=>{},openAi,requestPermission,externalTabs=false,initialSource=detectMiaoshouPageSource(pageUrl)||'public'}={}){
  const doc=host.ownerDocument,controller=new AbortController(),signal=controller.signal,style=doc.createElement('style'),body=doc.createElement('section'),dialog=doc.createElement('dialog');let source=initialSource,page=1,pageSize=100,total=null,products=[],allRows=null,selected=new Set(),groups=[],shops=[],chosenGroups=[],chosenShops=[],productName='',productId='',duplicates=false,busy=false,message='',pending=null,account=null,disposed=false,revision=0,aiUi,aiDefaults={},generationPending=[];
  let loadedSource='';
  style.textContent=nativeDialogCSS;host.append(style,body,dialog);
  const current=()=>!disposed&&isCurrent(),options=()=>({source,page,pageSize,productName,productId,groups:chosenGroups,shops:chosenShops,expected:account}),shown=()=>duplicates?miaoshouDuplicateRows(products):products,targets=()=>selected.size?shown().filter(row=>selected.has(miaoshouRowKey(row))):shown();
  body.classList.add('ms-collection-workspace');
  const display=value=>esc(value==null||value===''?'—':value);
  const isStore=()=>source==='store';
  const price=row=>row.price==null||row.price===''?'':[(isStore()?row.currency:'¥'),row.price].filter(value=>value!=null&&value!=='').join(' ');
  const stockLabel=()=>isStore()?'销量':'库存';
  const timeLabel=()=>isStore()?'发布时间':'采集时间';
  const shownTitle=row=>row.title||'未读取商品标题';
  const sites=row=>row.titleSites?.join('、')||(isStore()?shops.find(shop=>string(shop.shopId)===string(row.shopId))?.siteName:'')||'';
  function shopName(row){
    if(isStore())return row.source||'';
    const targets=row.imageTargets?.filter(target=>string(target.shopId)===string(row.shopId))||[];
    const names=[...new Set(targets.map(target=>target.shopName).filter(Boolean))];
    return names.length===1?names[0]:'';
  }
  function renderProduct(row, blocked) {
    const key = esc(miaoshouRowKey(row));
    const action = (code, label) => `<button type="button" data-ms-single="${code}" data-ms-key="${key}" ${blocked && code !== 'detail' ? 'disabled' : ''}>${label}</button>`;
    const image = safe(row.image), url = safe(row.itemUrl);
    const idLabel=isStore()?'店铺产品 ID':'商品 ID',name=shownTitle(row),shop=shopName(row),site=sites(row);
    return `<tr class="ms-personal-row">
      <td><input type="checkbox" data-ms-row="${key}" aria-label="选择商品 ${esc(row.id)}" ${selected.has(miaoshouRowKey(row))?'checked':''}></td>
      <td><div class="ms-personal-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'<span class="ms-no-image" aria-label="无商品图">—</span>'}
        <div><strong class="ms-product-title" title="${esc(name)}">${esc(name)}</strong><small>${idLabel}　${display(row.platformItemId||row.id)}</small></div></div></td>
      <td>${isStore()?(url?'店铺商品':'—'):display(row.source)}${url?`<small><a href="${esc(url)}" target="_blank" rel="noreferrer">${isStore()?'查看商品':'查看货源'} ↗</a></small>`:''}</td>
      <td><span>${display(shop||site||row.shopId)}</span>${shop&&site?`<small>${esc(site)}</small>`:''}${(shop||site)&&row.shopId?`<small>店铺 ID　${esc(row.shopId)}</small>`:''}</td>
      <td class="ms-number">${display(price(row))}</td><td class="ms-number">${display(row.stock)}</td><td class="ms-number">${display(row.listingTime)}</td>
      <td><div class="ms-row-actions">${action('detail',isStore()?'商品详情':'改品预览')}
        ${isStore()?action('offsale','下架产品'):action('ai-title','改标题')+action('ai-image','修图')+action('delete','删除')}</div></td></tr>`;
  }
  function singleProduct(key) {
    const matches = shown().filter(row => miaoshouRowKey(row) === key);
    return matches.length === 1 ? matches[0] : null;
  }
  function showProduct(row) {
    const image = safe(row.image), key = esc(miaoshouRowKey(row));
    const fields = [['商品名称',row.title],[isStore()?'店铺产品 ID':'商品 ID',row.platformItemId||row.id],['来源',row.source],
      ['店铺名称',shopName(row)],['店铺 ID',row.shopId],['目标站点',sites(row)],['价格',price(row)],[stockLabel(),row.stock],[timeLabel(),row.listingTime]];
    const url=safe(row.itemUrl);
    modal(`<h3>${source === 'store' ? '商品详情' : '改品预览'}</h3>
      ${image ? `<img class="ms-detail-image" src="${esc(image)}" alt="${esc(row.title || '商品原图')}" referrerpolicy="no-referrer">` : '<p>当前商品暂无原图。</p>'}
      <dl class="ms-detail-values">${fields.map(([label,value])=>`<dt>${label}</dt><dd>${display(value)}</dd>`).join('')}${url?`<dt>${isStore()?'商品链接':'货源链接'}</dt><dd><a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(url)}</a></dd>`:''}</dl>
      <footer><button type="button" data-ms-action="cancel">关闭</button>${source !== 'store' ? ['ai-image','ai-title'].map(action=>`<button type="button" data-ms-detail-edit="${action}" data-ms-key="${key}" ${busy || pending ? 'disabled' : ''}>${action==='ai-image'?'修图':'改标题'}</button>`).join('') : ''}</footer>`);
  }
  function paint(){if(!current())return;const rows=shown(),pages=Math.max(1,Math.ceil((total??0)/pageSize)),blocked=busy||!!pending;
    const list=body.querySelector('.ms-table-wrap'),scrollTop=list?.scrollTop||0,scrollLeft=list?.scrollLeft||0;
    const checked=rows.filter(row=>selected.has(miaoshouRowKey(row))).length;
    body.innerHTML=`${externalTabs?'':`<div class="ms-personal-toolbar">${Object.entries(MIAOSHOU_PAGE_SOURCES).map(([value,label])=>`<button type="button" data-ms-source="${value}" aria-pressed="${source===value}" ${busy?'disabled':''}>${label}</button>`).join('')}</div>`}
      ${pending?'<div class="ms-status"><p role="alert">妙手操作结果待核对，请先查看对应商品。</p><button type="button" data-ms-action="ack">我已核对妙手商品</button></div>':''}
      ${generationPending.map((entry,index)=>entry.source===source?`<div class="ms-status"><p role="alert">商品 ${esc(entry.productId)} 的本人服务任务结果待核对 ${esc((entry.taskIds||[]).join('、'))}</p><button type="button" data-ms-generation-ack="${index}">已核对服务商任务</button></div>`:'').join('')}
      <div class="ms-personal-filters">${source==='public'?`<label>分组筛选<select data-ms-groups multiple ${busy?'disabled':''}>${groups.map(group=>`<option value="${esc(group.commonCollectBoxGroupId)}" ${chosenGroups.includes(string(group.commonCollectBoxGroupId))?'selected':''}>${esc(group.name)}</option>`).join('')}</select></label>`:''}${source==='store'?`<label>请选择店铺<select data-ms-shops multiple ${busy?'disabled':''}>${shops.map(shop=>`<option value="${esc(shop.shopId)}" ${chosenShops.includes(string(shop.shopId))?'selected':''}>${esc(shop.platformShopName)} · ${esc(shop.siteName)}</option>`).join('')}</select></label><input data-ms-name placeholder="产品名称" value="${esc(productName)}"><input data-ms-id placeholder="产品ID（逗号/空格分隔）" value="${esc(productId)}"><button type="button" data-ms-action="query" ${busy?'disabled':''}>查询</button>`:''}
      <span>侵权筛选</span><select aria-label="侵权筛选" disabled title="原作者检测数据待接入"><option>全部</option><option>侵权</option><option>安全</option></select><select aria-label="侵权概率" disabled title="原作者检测数据待接入">${[0,40,50,60,70,80,90].map(value=>`<option>${value?'≥ '+value+'%':'概率不限'}</option>`).join('')}</select><label><input type="checkbox" data-ms-duplicates ${duplicates?'checked':''}>只看本页重复</label><label><input type="checkbox" data-ms-all ${allRows?'checked':''} ${busy?'disabled':''}>查全部</label>
      <div class="ms-list-tools">${account?.accountName?`<small>${esc(account.accountName)}</small>`:''}<button type="button" data-ms-action="export" ${busy||!rows.length?'disabled':''}>导出 Excel</button><button type="button" data-ms-action="refresh" ${busy?'disabled':''}>刷新</button></div></div>
      <div class="ms-personal-toolbar"><span>${checked?'本页已选 '+checked+' 件':isStore()?'本页未选择商品':'未勾选时，AI 改标题和修图处理本页商品'}</span>
      <button type="button" data-ms-action="ai-title" ${isStore()||blocked||!rows.length?'disabled':''}>AI改标题</button><button type="button" data-ms-action="ai-image" ${isStore()||blocked?'disabled':''}>AI修图</button><button type="button" disabled title="原作者侵权检测服务待接入">AI检测侵权</button>
      <button type="button" data-ms-action="duplicate-mutation" ${blocked||!miaoshouDuplicateRows(rows).length?'disabled':''}>${isStore()?'下架重复':'删除重复'}</button><button class="ms-danger" type="button" data-ms-action="${isStore()?'offsale':'delete'}" ${blocked||!checked?'disabled':''}>${isStore()?'下架所选':'删除所选'}</button></div>
      ${rows.length&&message?`<p class="ms-status" role="status">${esc(message)}</p>`:''}
      <div class="ms-table-wrap" tabindex="0" role="region" aria-label="妙手商品列表"><table class="ms-table">
      <colgroup><col class="ms-select-col"><col><col class="ms-source-col"><col class="ms-shop-col"><col class="ms-price-col"><col class="ms-stock-col"><col class="ms-time-col"><col class="ms-actions-col"></colgroup>
      <thead><tr><th scope="col"><input type="checkbox" data-ms-select-all aria-label="全选当前页" ${rows.length&&checked===rows.length?'checked':''} ${!rows.length||busy?'disabled':''}></th><th scope="col">商品信息</th><th scope="col">${isStore()?'商品链接':'货源'}</th><th scope="col">店铺 / 站点</th><th scope="col">价格</th><th scope="col">${stockLabel()}</th><th scope="col">${timeLabel()}</th><th scope="col">操作</th></tr></thead>
      <tbody>${rows.length?rows.map(row=>renderProduct(row,blocked)).join(''):`<tr><td colspan="8" class="ms-empty"><p role="status">${esc(message||(duplicates?'本页没有重复商品':'当前列表暂无商品'))}</p></td></tr>`}</tbody></table></div>
      <div class="ms-personal-pager"><span>${total===null?'尚未读取总数':'共 '+total+' 件'}${allRows?' · 显示 '+rows.length+' 件重复商品':''}</span><div><button type="button" data-ms-page="${page-1}" ${page<=1||busy||allRows?'disabled':''}>上一页</button>${miaoshouPaginationPages(page,pages).map(value=>value?`<button type="button" data-ms-page="${value}" ${busy||allRows?'disabled':''} aria-current="${value===page?'page':'false'}">${value}</button>`:'<span>…</span>').join('')}<button type="button" data-ms-page="${page+1}" ${page>=pages||busy||allRows?'disabled':''}>下一页</button><select aria-label="每页数量" data-ms-size ${busy?'disabled':''}>${MIAOSHOU_PAGE_SIZES.map(size=>`<option value="${size}" ${pageSize===size?'selected':''}>${size} 条/页</option>`).join('')}</select>${pages>5?'<input data-ms-jump inputmode="numeric" placeholder="跳至" aria-label="跳至页码">':''}</div></div>`;
    body.querySelector('[data-ms-select-all]').indeterminate=checked>0&&checked<rows.length;
    const nextList=body.querySelector('.ms-table-wrap');nextList.scrollTop=scrollTop;nextList.scrollLeft=scrollLeft;
  }
  async function call(action,extra={}){return request({action,...options(),...extra});}
  async function load({refreshState=false}={}){
    const run=++revision;
    busy=true;onBusy(true);selected.clear();products=[];total=null;allRows=null;
    if(dialog.open&&dialog.querySelector('.ms-detail-values'))dialog.close();
    message='正在读取妙手商品';paint();
    try{
      if(refreshState||loadedSource!==source){
        loadedSource='';
        const state=await call('state');
        if(!current()||run!==revision)return;
        account=state.account;pending=state.pending;generationPending=state.generationPending||[];aiDefaults=state.aiDefaults||{};
        groups=state.groups||[];
        const availableShops=(state.shops||[]).map(shop=>string(shop.shopId));
        chosenShops=shops.length?availableShops.filter(id=>chosenShops.includes(id)):availableShops;
        shops=state.shops||[];
        loadedSource=source;
      }
      const result=await call('list');
      if(!current()||run!==revision)return;
      products=result.products;total=result.total;message='';
    }catch(error){
      if(current()&&run===revision)message=error.message;
    }finally{
      if(current()&&run===revision){busy=false;onBusy(false);paint();}
    }
  }
  async function all(){busy=true;onBusy(true);paint();try{const result=await readAllMiaoshouPages(value=>request({action:'list',...value}),options(),{isCurrent:current,onProgress:(count,total)=>{message=`正在加载 ${count}/${total}`;paint();}});allRows=result.products;products=miaoshouDuplicateRows(allRows).sort((a,b)=>titleKey(a).localeCompare(titleKey(b)));selected.clear();message='全部重复商品 '+products.length+' 件';}catch(error){message=error.message;}finally{busy=false;onBusy(false);paint();}}
  function modal(html){dialog.className='ms-personal-modal tk-native-dialog';dialog.innerHTML=html;nativeDialogLayout(dialog);const initialFocus=dialog.querySelector('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)'),heading=dialog.querySelector('.native-dialog-head');if(heading){const close=doc.createElement('button');close.type='button';close.className='native-dialog-close';close.setAttribute('aria-label','关闭弹框');close.setAttribute('data-ms-dialog-close','');close.tabIndex=-1;close.textContent='×';heading.append(close);}if(!dialog.open){dialog.showModal();initialFocus?.focus({preventScroll:true});}}
  let mutationRows=[],mutationAction='';
  function confirmMutation(action,rows){mutationAction=action;mutationRows=rows;if(!rows.length){message='请先勾选要'+(action==='offsale'?'下架':'删除')+'的商品';paint();return;}modal(`<h3>${action==='offsale'?'下架产品':'确认删除商品'}</h3><p class="native-dialog-warning">${action==='offsale'?'将下架选中的店铺产品':'将从'+MIAOSHOU_PAGE_SOURCES[source]+'删除，删除后会刷新当前列表'}</p><p class="ms-mutation-count">待处理商品 ${rows.length}</p><footer><button type="button" data-ms-action="cancel">取消</button><button type="button" class="native-dialog-danger" data-ms-action="confirm-mutation">确认${action==='offsale'?'下架':'删除'}</button></footer>`);}
  async function mutate(){busy=true;onBusy(true);dialog.querySelectorAll('button').forEach(button=>button.disabled=true);paint();try{const result=await call(mutationAction,{items:mutationRows.map(row=>({id:row.id,shopId:row.shopId,platformItemId:row.platformItemId}))});if(result.pending)pending=result.pending;if(result.status==='unknown'){message=result.message||'妙手操作结果待核对';return;}if(result.pending){await call('ack',{pendingToken:JSON.stringify(result.pending)});pending=null;}if(result.status!=='success')throw new Error(result.message||'妙手操作失败');dialog.close();await load();}catch(error){message=error.message;}finally{busy=false;onBusy(false);dialog.querySelectorAll('button').forEach(button=>button.disabled=false);paint();}}
  let editAttempt = 0;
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
        kind: action === 'ai-title' ? 'title' : 'image', source, items: rows, account, aiDefaults, request, requestPermission,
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
            await load();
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
    source=next;page=1;pageSize=100;groups=[];shops=[];chosenGroups=[];chosenShops=[];
    void load({refreshState:true});
    return true;
  }
  body.addEventListener('click',async event=>{const button=event.target.closest('button');if(!current()||!button||button.disabled)return;if(button.dataset.msSource){selectSource(button.dataset.msSource);return;}if(button.dataset.msPage){page=Number(button.dataset.msPage);await load();return;}if(button.dataset.msSingle){const row=singleProduct(button.dataset.msKey),action=button.dataset.msSingle;if(!row)return;if(action==='detail')showProduct(row);else if(action.startsWith('ai-'))await ai(action,[row]);else confirmMutation(action,[row]);return;}
    const action=button.dataset.msAction;if(['refresh','query'].includes(action))await load({refreshState:action==='refresh'});if(['ai-title','ai-image'].includes(action))await ai(action,targets());if(['delete','offsale'].includes(action))confirmMutation(action,shown().filter(row=>selected.has(miaoshouRowKey(row))));if(action==='duplicate-mutation')modal(`<h3>${source==='store'?'下架重复商品':'删除重复商品'}</h3><p>${source==='store'?'仅处理无销量的重复商品，已有销量的保留不动':'每组重复商品至少保留 1 个'}</p><label>策略<select data-ms-strategy><option value="keep-one-per-shop">同1个店铺只保留1个商品（默认）</option><option value="keep-one">随机只保留1个商品</option></select></label><footer><button type="button" data-ms-action="cancel">取消</button><button type="button" class="native-dialog-danger" data-ms-action="duplicate-confirm">确认${source==='store'?'下架':'删除'}</button></footer>`);
    if(action==='export')modal(`<h3>导出 Excel</h3><p>包含商品信息、AI 标题和侵权检测结果</p><div class="ms-export-options"><button type="button" class="native-dialog-primary" data-ms-action="export-current">${selected.size?'导出已勾选（'+selected.size+' 条）':'导出当前页（'+products.length+' 条）'}</button><button type="button" data-ms-action="export-all">导出${MIAOSHOU_PAGE_SOURCES[source]}全部数据</button></div><footer><button type="button" data-ms-action="cancel">取消</button></footer>`);
  },{signal});
  dialog.addEventListener('click',async event=>{
    const control=event.target.closest('[data-ms-detail-edit]');
    if(!control || control.disabled || !current() || busy || pending || source==='store')return;
    const row=singleProduct(control.dataset.msKey);
    if(!row)return;
    dialog.close();
    await ai(control.dataset.msDetailEdit,[row]);
  },{signal});
  dialog.addEventListener('click',async event=>{const button=event.target.closest('button');if(button?.disabled)return;const action=button?.hasAttribute('data-ms-dialog-close')?'cancel':button?.dataset.msAction;if(action==='cancel')dialog.close();if(action==='confirm-mutation')await mutate();if(action==='duplicate-confirm'){const strategy=dialog.querySelector('[data-ms-strategy]').value;mutationAction=source==='store'?'offsale':'delete';mutationRows=miaoshouDuplicateTargets(shown(),{mode:mutationAction,strategy});if(!mutationRows.length){message='当前策略下暂无可处理的重复商品';dialog.close();paint();}else await mutate();}if(action==='export-current'||action==='export-all'){try{const rows=action==='export-current'?targets():(await readAllMiaoshouPages(value=>request({action:'list',...value}),options(),{isCurrent:current})).products;const blob=miaoshouExportWorkbook(rows),url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download={public:'公共采集箱.xlsx',tiktok:'TikTok采集箱.xlsx',store:'店铺产品.xlsx'}[source];a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);dialog.close();}catch(error){message=error.message;paint();}}},{signal});
  body.addEventListener('change',async event=>{const input=event.target;if(input.dataset.msRow){input.checked?selected.add(input.dataset.msRow):selected.delete(input.dataset.msRow);paint();}if(input.hasAttribute('data-ms-select-all')){input.checked?shown().forEach(row=>selected.add(miaoshouRowKey(row))):selected.clear();paint();}if(input.hasAttribute('data-ms-duplicates')){duplicates=input.checked;selected.clear();paint();}if(input.hasAttribute('data-ms-all')){if(input.checked)await all();else await load();}if(input.hasAttribute('data-ms-size')){pageSize=Number(input.value);page=1;await load();}if(input.hasAttribute('data-ms-name'))productName=input.value;if(input.hasAttribute('data-ms-id'))productId=input.value;if(input.hasAttribute('data-ms-groups')){chosenGroups=[...input.selectedOptions].map(option=>option.value);page=1;await load();}if(input.hasAttribute('data-ms-shops'))chosenShops=[...input.selectedOptions].map(option=>option.value);},{signal});
  body.addEventListener('keydown',async event=>{if(event.key!=='Enter')return;if(event.target.hasAttribute('data-ms-jump')){page=Math.min(Math.max(1,parseInt(event.target.value,10)||1),Math.max(1,Math.ceil(total/pageSize)));await load();}if(event.target.hasAttribute('data-ms-name')||event.target.hasAttribute('data-ms-id')){productName=body.querySelector('[data-ms-name]').value;productId=body.querySelector('[data-ms-id]').value;await load();}},{signal});
  body.addEventListener('click',async event=>{if(event.target.closest('[data-ms-action=ack]'))try{await call('ack',{pendingToken:JSON.stringify(pending)});pending=null;await load();}catch(error){message=error.message;paint();}},{signal});
  body.addEventListener('click',async event=>{const button=event.target.closest('[data-ms-generation-ack]');if(!button)return;const entry=generationPending[Number(button.dataset.msGenerationAck)];if(!entry)return;const {storageKey,...marker}=entry;try{await call('ackGeneration',{storageKey,pendingToken:JSON.stringify(marker)});generationPending=generationPending.filter(item=>item!==entry);paint();}catch(error){message=error.message;paint();}},{signal});
  void load();
  return {refresh:load,selectSource,get busy(){return busy;},destroy(){disposed=true;revision++;controller.abort();aiUi?.destroy();if(dialog.open)dialog.close();body.remove();dialog.remove();style.remove();}};
}
