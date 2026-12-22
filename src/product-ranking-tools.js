import {shopHealthWorkbook} from './shop-health-export.js';
import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const PRODUCT_RANKING_PREFIX='/api/v1/pop/product_growth/top_selling/product/';
export const PRODUCT_RANKING_PAGE_SIZE=50,PRODUCT_RANKING_MAX_RANK=200;
export const PRODUCT_RANKING_KIND_LABELS={overall:'总榜',live:'直播榜',video:'短视频榜',prod_card:'商品卡',content:'达人榜',new:'新品榜'};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=value=>value==null?'':String(value).trim();
export function productRankingKind(address){try{const path=new URL(address).pathname;if(!path.startsWith(PRODUCT_RANKING_PREFIX))return '';const kind=path.slice(PRODUCT_RANKING_PREFIX.length).replace(/\/+$/,'');return /^[a-z0-9_]+$/i.test(kind)?kind:'';}catch{return '';}}
export function isProductRankingUrl(address){try{const url=new URL(address);return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&(url.hostname.endsWith('.tiktok.com')||url.hostname.endsWith('.tiktokshopglobalselling.com'))&&!!productRankingKind(address);}catch{return false;}}
export const rankingKindLabel=kind=>PRODUCT_RANKING_KIND_LABELS[kind]||'榜单';
export const rankingRegion=value=>/^[A-Z]{2}$/.test(text(value).toUpperCase())?text(value).toUpperCase():'';
export function rankingProductUrl(id,region){
  const country=rankingRegion(region);
  if(!country||!/^\d+$/.test(id))return '';
  return country==='US'?'https://www.tiktok.com/view/product/'+id:'https://shop.tiktok.com/'+country.toLowerCase()+'/pdp/'+id;
}
export function rankingTimeRange(body){const selector=record(body)&&record(body.time_selector)?body.time_selector:null;if(!selector)return '';const date=value=>Number.isFinite(Number(value))&&Number(value)>0?new Date(Number(value)).toISOString().slice(0,10):'';const begin=date(selector.begin_time),end=date(selector.end_time);return begin&&end?begin+' ~ '+end:begin||end;}
export function clampRankingRange(start,end){const clamp=(value,fallback)=>{const number=Math.floor(Number(value));return Number.isFinite(number)?Math.min(200,Math.max(1,number)):fallback;};const first=clamp(start,1),last=clamp(end,200);return first<=last?{start:first,end:last}:{start:last,end:first};}
export function rankingPages(start,end,size=50){const range=clampRankingRange(start,end);return Array.from({length:Math.ceil(range.end/size)-Math.ceil(range.start/size)+1},(_,index)=>Math.ceil(range.start/size)+index);}
export function rankingPageBody(body,page,size=50){const source=record(body)?body:{};return {...source,pagination:{...(record(source.pagination)?source.pagination:{}),page_no:page,page_size:size}};}
function image(value,key){return text((record(value)&&Array.isArray(value[key])?value[key]:[]).find(url=>typeof url==='string'&&/^https?:\/\//.test(url)));}
function metric(value){if(!record(value))return text(value);const min=text(value.min_value?.display??value.min_value?.value),max=text(value.max_value?.display??value.max_value?.value);return min&&max?min===max?min:min+' ~ '+max:min||max||text(value.display??value.value);}
export function normalizeRankingRow(raw,fallbackRank,region){
  if(!record(raw))return null;
  const product=record(raw.product_meta)?raw.product_meta:{},shop=record(raw.shop_meta)?raw.shop_meta:{},id=text(product.product_id||raw.unique_id);if(!id)return null;
  const rank=Number(raw.product_rank?.rank_number);
  return {rank:Number.isFinite(rank)&&rank>0?rank:fallbackRank,rankChange:text(raw.product_rank?.rank_change),productId:id,productName:text(product.product_name),productUrl:rankingProductUrl(id,region),
    imageUrl:image(product.product_image,'url_list'),thumbUrl:image(product.product_image,'thumb_url_list'),priceMin:text(raw.product_price?.min_value?.display),priceMax:text(raw.product_price?.max_value?.display),
    score:text(raw.product_score),reviewCount:text(raw.product_review_cnt),gmv:metric(raw.transac_amt),clicks:metric(raw.click_cnt),ctr:metric(raw.ctr),similarCount:text(raw.on_site_similar_cnt?.display??raw.on_site_similar_cnt?.value),
    shopName:text(shop.shop_name),shopId:text(shop.shop_id),creators:Array.isArray(raw.creator_meta_list)?raw.creator_meta_list.map(creator=>text(creator?.creator_name)).filter(Boolean).join(' / '):''};
}
export const rankingSearchImage=item=>item.thumbUrl||item.imageUrl;
export function pickRanking1688Matches(list,{count=1,priceMin=0,priceMax=0}={}){
  const limit=Math.max(1,Math.floor(Number(count)||1)),min=Number(priceMin)||0,max=Number(priceMax)||0;
  return (Array.isArray(list)?list:[]).filter(item=>record(item)&&text(item.promotionURL)&&(!min||Number(item.priceInfo?.price)>=min)&&(!max||Number(item.priceInfo?.price)<=max)).slice(0,limit)
    .map(item=>({offerId:text(item.offerId),title:text(item.subjectTrans||item.subject),imageUrl:text(item.imageUrl),price:text(item.priceInfo?.price),url:text(item.promotionURL),monthSold:Number.isFinite(Number(item.monthSold))?Number(item.monthSold):undefined}));
}
export function rankingExportRows(items,metadata){return [['排名','排名变化','商品ID','商品名称','商品链接','商品主图','最低价','最高价','商品评分','评价数','GMV','点击次数','点击率','同款商品数','店铺名称','店铺ID','关联达人','榜单','时间范围'],
  ...items.map(item=>[String(item.rank),item.rankChange,item.productId,item.productName,item.productUrl,item.imageUrl,item.priceMin,item.priceMax,item.score,item.reviewCount,item.gmv,item.clicks,item.ctr,item.similarCount,item.shopName,item.shopId,item.creators,metadata.kindLabel,metadata.timeRange])];}

export async function collectRankingRange({start=1,end=50,region,capture,readPage,isCurrent=()=>true}){
  const range=clampRankingRange(start,end),items=[],ids=new Set();let total;
  for(const page of rankingPages(range.start,range.end)){
    if(!isCurrent())throw Object.assign(new Error('榜单页面已切换。'),{scopeChanged:true});
    const data=await readPage(page);if(!isCurrent())throw Object.assign(new Error('榜单页面已切换。'),{scopeChanged:true});
    total=data.total??total;
    data.rows.forEach((raw,index)=>{const row=normalizeRankingRow(raw,(page-1)*50+index+1,region);if(row&&!ids.has(row.productId)&&row.rank>=range.start&&row.rank<=range.end){ids.add(row.productId);items.push(row);}});
    if(!data.hasMore||!data.rows.length)break;
  }
  return {items,total,kind:capture.kind,kindLabel:rankingKindLabel(capture.kind),timeRange:rankingTimeRange(capture.body),capturedAt:capture.capturedAt};
}

export async function runRankingCollection({items,mode,uploadConfirmed=false,speed=2,gatherConfig={},runId=crypto.randomUUID(),context,collect,shouldStop=()=>false,isCurrent=()=>true,onProgress=()=>{}}){
  if(mode!=='miaoshou_link'&&(mode!=='image_1688'||uploadConfirmed!==true))throw new Error('请先确认本次图搜的图片上传去向。');
  const task={mode,stage:'running',rows:items.map(item=>({productId:item.productId,rank:item.rank,title:item.productName,image:rankingSearchImage(item),productUrl:item.productUrl,status:'pending'}))};
  let stop=false,reason='';
  const update=()=>onProgress({...task,rows:task.rows.map(row=>({...row}))});
  const apply=(indices,result)=>{const status=result?.status==='synced'?'success':result?.status;
    for(const index of indices)Object.assign(task.rows[index],{status:['success','empty','failed','unknown'].includes(status)?status:'failed',matches:result?.matches,message:result?.message});
    if(result?.code==='miaoshou-login'||status==='unknown'||result?.stop){stop=true;reason=result?.code==='miaoshou-login'?'妙手未登录，已停止':result?.message||'采集结果待确认，已停止';if(result?.code==='miaoshou-login')task.loginRequired=true;if(result?.pending||status==='unknown')task.pending=result?.pending||{runId};}
    update();};
  const active=()=>!stop&&!shouldStop()&&isCurrent();update();
  if(mode==='image_1688'){
    let cursor=0;
    const worker=async()=>{while(active()){const index=cursor++;if(index>=task.rows.length)return;task.rows[index].status='running';update();let result;
      try{result=await collect({mode,runId,uploadConfirmed,image:task.rows[index].image,gatherConfig,expected:context});}catch(error){result={status:error.outcomeUnknown===false||error.requestNotSent?'failed':'unknown',message:error.message,code:error.code,stop:error.scopeChanged===true};}
      apply([index],result);
    }};
    await Promise.all(Array.from({length:Math.min(3,Math.max(1,Number(speed)||1),task.rows.length)},worker));
  }else{
    const valid=[];
    task.rows.forEach((row,i)=>{
      if(row.productUrl)valid.push(i);
      else Object.assign(row,{status:'failed',message:'地区或商品 ID 未确认，未提交链接。'});
    });
    for(let index=0;index<valid.length&&active();index+=10){const indices=valid.slice(index,index+10);for(const i of indices)task.rows[i].status='running';update();let result;
      try{result=await collect({mode:'miaoshou_link',runId,urls:indices.map(i=>task.rows[i].productUrl),expected:context});}catch(error){result={status:error.outcomeUnknown===false||error.requestNotSent?'failed':'unknown',message:error.message,code:error.code,stop:error.scopeChanged===true};}
      apply(indices,result);
    }
  }
  task.stage='done';task.message=reason||(!isCurrent()||shouldStop()?'已手动停止':'');for(const row of task.rows)if(['pending','running'].includes(row.status))row.status='skipped';update();return task;
}

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const safeUrl=value=>{try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}};
const collectLabels={pending:'等待中',running:'采集中',success:'已提交妙手',empty:'无同款',failed:'失败',skipped:'已停止',unknown:'待确认'};
export function mountProductRankingTools(host,{bridge,isCurrent=()=>true,onBusy=()=>{}}={}){
  const document=host.ownerDocument,controller=new AbortController(),signal=controller.signal,section=document.createElement('div'),dialog=document.createElement('dialog'),progress=document.createElement('div');
  let state=null,range={start:1,end:50},gather={imageGatherCount:3,priceMin:0,priceMax:0},speed=2,mode='image_1688',busy='',message='',task=null,stopped=false,disposed=false,minimized=false;
  dialog.className='tk-ranking-dialog';dialog.setAttribute('aria-label','选择采集方式');
  const style=document.createElement('style');style.textContent='.tk-ranking-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.tk-ranking-toolbar input{width:62px}.tk-ranking-dialog{box-sizing:border-box;width:min(660px,calc(100vw - 40px));max-height:85vh;overflow:auto;padding:22px;border:1px solid var(--line,#dce3ed);border-radius:12px;background:var(--surface,#fff);color:var(--ink,#142236);font:inherit}.tk-ranking-dialog label{display:flex;gap:8px;align-items:center;margin:12px 0}.tk-ranking-dialog input{width:70px}.tk-ranking-dialog footer{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:18px}.tk-ranking-dialog footer span{margin-right:auto}.tk-ranking-dialog button{white-space:nowrap}.tk-ranking-results{max-height:45vh;overflow:auto;width:min(680px,calc(100vw - 80px))}.tk-ranking-results article{padding:10px 0;border-top:1px solid var(--line,#dce3ed)}.tk-ranking-results img{width:56px;height:56px;object-fit:contain}.tk-ranking-results p{margin:6px 0}.tk-ranking-options{display:flex;gap:10px;flex-wrap:wrap}.tk-ranking-options button[aria-pressed=true]{border-color:var(--accent,#1954c9)}';
  style.textContent+=nativeDialogCSS+'dialog.tk-ranking-dialog{--native-dialog-width:680px}.tk-native-dialog .tk-ranking-options{display:flex;gap:6px;flex-wrap:wrap}.tk-native-dialog .tk-ranking-options button{font-size:12px}.tk-native-dialog :is(.tk-ranking-options button,[data-ranking-speed])[aria-pressed=true]{border-color:var(--native-accent);background:var(--native-selected);color:var(--native-accent)}.tk-ranking-speed{display:flex;flex-wrap:wrap;gap:7px}.tk-native-dialog .tk-ranking-gather-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}';
  host.append(style,section,dialog,progress);const active=()=>!disposed&&host.isConnected&&isCurrent();
  function render(){if(!active())return;const capture=state?.capture,available=!!capture&&!busy&&!task?.pending&&!state?.pending;
    section.innerHTML=`<p role="status">${esc(capture?rankingKindLabel(capture.kind)+(capture.timeRange?' · '+capture.timeRange:''):'等待识别榜单：切换一次榜单或翻页即可')}</p><div class="tk-ranking-toolbar">
      <label>名次<input type="number" min="1" max="200" data-ranking-start value="${range.start}" ${busy?'disabled':''}> - <input type="number" min="1" max="200" data-ranking-end value="${range.end}" ${busy?'disabled':''}></label>
      <button type="button" data-ranking-action="collect" ${task?'':!available?'disabled':''}>${task?task.stage==='done'?'采集结果 '+task.rows.filter(row=>row.status==='success').length+'/'+task.rows.length:'采集中 '+task.rows.filter(row=>!['pending','running'].includes(row.status)).length+'/'+(task.rows.length||'-'):'采集到妙手'}</button>
      <button type="button" data-ranking-action="export" ${!available?'disabled':''}>${busy==='export'?'导出中...':'导出Excel'}</button></div>${message?`<p role="status">${esc(message)}</p>`:''}`;
    renderProgress();
  }
  function renderProgress(){if(!task){progress.innerHTML='';return;}const done=task.stage==='done';
    progress.innerHTML=`<div><strong>${task.mode==='image_1688'?'1688 图搜同款 → 妙手':'妙手采集 TikTok 链接'}</strong> ${done?'<button type="button" data-ranking-action="close-progress">关闭</button>':'<button type="button" data-ranking-action="stop">停止</button>'} <button type="button" data-ranking-action="minimize">${minimized?'展开':'最小化'}</button></div>
      <p>已提交 ${task.rows.filter(row=>row.status==='success').length} · 无同款 ${task.rows.filter(row=>row.status==='empty').length} · 失败 ${task.rows.filter(row=>row.status==='failed').length} · 已停止 ${task.rows.filter(row=>row.status==='skipped').length}${task.pending?' · 待确认':''}</p>${task.message?`<p role="alert">${esc(task.message)}</p>`:''}
      ${task.pending?'<p>采集结果待确认，请先在妙手核对采集记录。</p><button type="button" data-ranking-action="ack">我已核对采集记录</button>':''}
      ${minimized?'':`<div class="tk-ranking-results">${task.rows.map(row=>`<article><a ${safeUrl(row.productUrl)?`href="${esc(safeUrl(row.productUrl))}" target="_blank" rel="noopener noreferrer"`:''}>#${esc(row.rank)} ${esc(row.title||row.productId)}</a> · ${esc(collectLabels[row.status])}<p>${esc(row.message||'')}</p>${[row.image,...(row.matches||[]).map(match=>match.imageUrl)].filter(safeUrl).map(url=>`<button type="button" data-ranking-image="${esc(url)}" aria-label="预览商品图片"><img src="${esc(url)}" alt="商品图片" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}${(row.matches||[]).map(match=>`<p><a href="${esc(safeUrl(match.url))}" target="_blank" rel="noopener noreferrer">${esc(match.title||match.offerId)} · ¥${esc(match.price)}</a></p>`).join('')}</article>`).join('')}</div>`}`;
  }
  async function refresh(){try{const next=await bridge.getState();if(!active())return;state=next;if(next.range)range=clampRankingRange(next.range.start,next.range.end);if(next.gatherConfig)gather={...gather,...next.gatherConfig};if(next.speed)speed=next.speed;if(['image_1688','miaoshou_link'].includes(next.mode))mode=next.mode;if(next.pending)task={...(task||{mode,rows:[]}),stage:'done',pending:next.pending,message:'采集结果待确认，请先在妙手核对采集记录。'};render();}catch(error){if(active()){message=error.message;render();}}}
  async function savePreferences(value){try{await bridge.savePreferences?.(value);}catch(error){if(active()){message='设置保存失败：'+error.message;render();}}}
  function commitRange(){const start=section.querySelector('[data-ranking-start]'),end=section.querySelector('[data-ranking-end]');range=clampRankingRange(start?.value===''?range.start:start?.value,end?.value===''?range.end:end?.value);if(start)start.value=range.start;if(end)end.value=range.end;void savePreferences({range});}
  async function fetchRows(){const result=await bridge.fetch({...range,expected:state.context});if(!active())throw new Error('榜单页面已切换。');if(!result.items.length)throw new Error('当前名次范围没有商品');return result;}
  async function exportRows(){if(busy||!state?.capture)return;commitRange();busy='export';onBusy(true);message='';render();try{const result=await fetchRows(),matrix=rankingExportRows(result.items,result);const data=matrix.slice(1).map(row=>Object.fromEntries(matrix[0].map((key,index)=>[key,row[index]])));
      const blob=shopHealthWorkbook([{name:result.kindLabel,fields:matrix[0],data}]),filename=`TikTok热卖榜_${result.kindLabel}_${result.timeRange.replace(/\s*~\s*/,'_')||'当前'}_第${range.start}-${range.end}名.xlsx`;
      if(bridge.download)await bridge.download(blob,filename);else{const anchor=document.createElement('a'),url=URL.createObjectURL(blob);anchor.href=url;anchor.download=filename;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}message='已导出 '+result.items.length+' 个商品';
    }catch(error){message=error.message;}finally{busy='';onBusy(false);render();}}
  function showDialog(){commitRange();dialog.setAttribute('aria-label','选择采集方式');dialog.innerHTML=`<header><h3>选择采集方式</h3><button type="button" class="native-dialog-close" tabindex="-1" aria-label="关闭" data-ranking-action="close-dialog">×</button></header><div class="tk-ranking-options"><button type="button" autofocus data-ranking-mode="miaoshou_link" aria-pressed="${mode==='miaoshou_link'}">妙手采集 TikTok 商品链接</button><button type="button" data-ranking-mode="image_1688" aria-pressed="${mode==='image_1688'}">1688 图搜同款</button></div>
      <p>${mode==='image_1688'?'确认后，星轨会把本次范围内的商品主图上传到第三方 www.temaishuju.com 搜索 1688 同款，并将匹配结果提交到妙手采集箱。':'直接把榜单商品链接提交到妙手采集箱，采集原商品的标题、图片和 SKU'}</p>
      ${mode==='image_1688'?`<div class="native-dialog-grid tk-ranking-gather-grid"><label>每图同款<input type="number" min="1" max="20" data-ranking-count value="${gather.imageGatherCount}"></label><label>最低价格（¥）<input type="number" min="0" placeholder="不限" data-ranking-price-min value="${gather.priceMin||''}"></label><label>最高价格（¥）<input type="number" min="0" placeholder="不限" data-ranking-price-max value="${gather.priceMax||''}"></label></div><h4>速度</h4><div class="tk-ranking-speed">${[['正常',1],['快速',2],['加速',3]].map(([label,value])=>`<button type="button" data-ranking-speed="${value}" aria-pressed="${speed===value}">${label}</button>`).join('')}</div>`:''}
      <footer><span>将采集第 ${range.start}-${range.end} 名，最多 ${range.end-range.start+1} 个商品</span><button type="button" data-ranking-action="cancel">取消</button><button type="button" class="native-dialog-primary" data-ranking-action="start" data-confirm-mode="${mode}">${mode==='image_1688'?'确认上传并采集':'开始采集'}</button></footer>`;nativeDialogLayout(dialog);if(!dialog.open)dialog.showModal();}
  function showLogin(){dialog.setAttribute('aria-label','请先登录妙手ERP');dialog.innerHTML='<header><h3>请先登录妙手ERP</h3><button type="button" class="native-dialog-close" tabindex="-1" aria-label="关闭" data-ranking-action="close-dialog">×</button></header><p>采集需要在当前浏览器登录妙手ERP，登录后重新开始采集即可。</p><footer><button type="button" autofocus data-ranking-action="cancel">取消</button><button type="button" class="native-dialog-primary" data-ranking-action="login">去登录</button></footer>';nativeDialogLayout(dialog);if(!dialog.open)dialog.showModal();}
  async function start(confirmedMode){
    if(busy||task||state?.pending||!dialog.open||confirmedMode!==mode)return;
    dialog.close();stopped=false;busy='gather';onBusy(true);message='';task={mode,stage:'loading',rows:[]};render();
    try{
      const result=await fetchRows();
      task=await runRankingCollection({items:result.items,context:result.context,mode:confirmedMode,uploadConfirmed:confirmedMode==='image_1688',
        speed,gatherConfig:gather,collect:bridge.collect,shouldStop:()=>stopped,isCurrent:active,onProgress:value=>{task=value;render();}});
    }catch(error){message=error.message;task={...task,stage:'done',message:error.message};}
    finally{busy='';onBusy(false);render();if(active()&&task?.loginRequired)showLogin();}
  }
  host.addEventListener('click',async event=>{const target=event.target.closest('button');if(!target)return;
    if(target.hasAttribute('data-ranking-image')){
      const url=safeUrl(target.dataset.rankingImage);
      if(!url)return;
      dialog.setAttribute('aria-label','商品图片');
      dialog.innerHTML=`<header><h3>商品图片</h3><button type="button" autofocus class="native-dialog-close" aria-label="关闭图片预览" data-ranking-action="close-dialog">×</button></header><img src="${esc(url)}" alt="商品图片" referrerpolicy="no-referrer" style="display:block;max-width:100%;max-height:70vh;object-fit:contain;margin:auto">`;
      nativeDialogLayout(dialog);
      dialog.showModal();
      return;
    }
    if(target.dataset.rankingMode){mode=target.dataset.rankingMode;void savePreferences({mode});showDialog();}
    if(target.dataset.rankingSpeed){speed=Number(target.dataset.rankingSpeed);void savePreferences({speed});showDialog();}
    const action=target.dataset.rankingAction;
    if(action==='export')await exportRows();if(action==='collect'){if(task){minimized=false;renderProgress();}else showDialog();}if(action==='cancel'||action==='close-dialog')dialog.close();if(action==='start')await start(target.dataset.confirmMode);
    if(action==='login'){dialog.close();window.open('https://erp.91miaoshou.com','_blank','noopener,noreferrer');}
    if(action==='stop'){stopped=true;task.message='停止中...';renderProgress();}if(action==='minimize'){minimized=!minimized;renderProgress();}if(action==='close-progress'&&!busy&&!task?.pending){task=null;render();}
    if(action==='ack'&&!busy&&bridge.ackPending){try{await bridge.ackPending({expected:state.context,pendingToken:JSON.stringify(task.pending)});task.pending=null;state.pending=null;await refresh();}catch(error){message=error.message;await refresh();}}
  },{signal});
  section.addEventListener('change',commitRange,{signal});section.addEventListener('keydown',event=>{if(event.key==='Enter')commitRange();},{signal});
  dialog.addEventListener('change',event=>{const input=event.target;const n=(value,min,max)=>value===''?0:Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):0;
    if(input.hasAttribute('data-ranking-count'))gather.imageGatherCount=n(input.value,1,20)||1;if(input.hasAttribute('data-ranking-price-min'))gather.priceMin=n(input.value,0,100000);if(input.hasAttribute('data-ranking-price-max'))gather.priceMax=n(input.value,0,100000);void savePreferences({gatherConfig:gather});},{signal});
  const captureChanged=()=>{if(!busy)void refresh();};window.addEventListener('tk-personal-ranking-context',captureChanged,{signal});render();void refresh();
  window.addEventListener('beforeunload',event=>{if(busy==='gather'){event.preventDefault();event.returnValue='正在采集热卖榜商品，确认离开？';}},{signal});
  return {refresh,stop(){stopped=true;},get busy(){return !!busy;},destroy(){disposed=true;stopped=true;controller.abort();if(dialog.open)dialog.close();style.remove();section.remove();dialog.remove();progress.remove();}};
}
