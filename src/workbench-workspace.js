const escapeHtml=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
import {sourceId} from './workbench-model.js';
import {usableModelSources} from './workbench-phone-models.js';
import {resolveWorkbenchShop,workbenchShopValue,workbenchShopLabel} from './workbench-shops.js';
import {workbenchWaitingForSource,workbenchDisplayTitle,workbenchRecordItemPending,normalizeWorkbenchQuery,matchesWorkbenchFields} from './workbench-query.js';
const terminalRuns=new Set(['finished','completed','stopped','blocked','failed','interrupted','incomplete']);
function linkedProducts(input){
  const unique=new Map(),invalid=[];
  let duplicates=0;
  for(const [index,line] of String(input).split(/\r?\n/).entries()){
    const url=line.trim();if(!url)continue;
    try{const sid=sourceId(url);if(unique.has(sid))duplicates++;else unique.set(sid,url);}
    catch{invalid.push(index+1);}
  }
  return {urls:[...unique.values()],duplicates,invalid};
}
function setMarkup(node,markup){
  if(!node||node._workbenchMarkup===markup)return;
  node.innerHTML=markup;
  node._workbenchMarkup=markup;
}
const readyStatuses=new Set(['saved_verified']);
const uncertainStatuses=new Set(['submitted','publish_unknown']);
const modeNames={collect_edit:'采集并改品',collect:'仅采集',edit:'仅改品',publish:'上架',publish_reverify:'发布失败重整',probe:'AI 能力测试'};
const taskOperationNames={pause:'已请求暂停',resume:'已请求继续',stop:'已请求停止',retry:'已请求重新核对'};
function taskEventMessage(event){
  const message=event.message??event.text??event.note??event.type??'已记录步骤';
  const action=String(message).replace(/^执行\s+/, '');
  const diagnostic=String(message).match(/预期为希音货源 (\d+)，实际为希音货源 (\d+)/);
  if(diagnostic&&diagnostic[1]===diagnostic[2])return message+'（历史记录无法判定页面变化，请结合原任务核对。）';
  return taskOperationNames[action]||({collect:'执行采集',edit:'执行改品',collect_edit:'执行采集并改品'}[action])||message;
}
const issueNames={skip:'已跳过',review:'待人工复核',permission:'待授权',verification:'待安全验证',failure:'处理失败',known_failure:'处理失败',unknown:'结果待核对'};
const stages=[['discovery','选款'],['source','来源核对'],['collect','采集'],['box','入箱核验'],['sku','核对 SKU'],['copy','文案'],['fill','填写'],['save','保存核验']];
const phaseLabel=value=>stages.find(([id])=>id===value)?.[1]||({collect_start:'等待采集开始',collect_result:'等待采集结果',claim:'认领入箱',verifySaved:'保存重开核验',publication:'上架结果回查',publish:'提交上架',prepareShop:'核对改品店铺',template:'SKU 模板'}[value])||String(value||'');
const viewDrafts=new Map();
const toId=row=>String(row?.id??row?.sid??'');
const updatedAt=row=>Number(row?.updatedAt??row?.updated??row?.createdAt??0)||0;
function workbenchProductState(row={}){
  if(row.removed)return {key:'removed',label:'回收站',tone:'muted'};
  if(readyStatuses.has(row.status))return {key:'ready',label:'待上架',tone:'good'};
  if(row.status==='published')return {key:'published',label:'已上架',tone:'good'};
  if(uncertainStatuses.has(row.status))return {key:'pending',label:row.status==='submitted'?'上架处理中':'上架待核对',tone:'warning'};
  if(['collecting','saving','processing','publishing','running'].includes(row.status))return {key:'running',label:row.status==='saving'?'保存核验中':row.status==='publishing'?'提交上架中':'处理中',tone:'active'};
  if(['common_allocating','allocation_pending'].includes(row.collectionCheck))return {key:'review',label:'等待入箱核验',tone:'active'};
  if(row.collectionCheck==='failed_current'&&!row.collected)return {key:'review',label:'采集失败',tone:'warning'};
  if(row.collectionCheck==='not_in_box'&&!row.collected)return {key:'review',label:'本轮未入箱',tone:'muted'};
  if(['needs_review','publish_failed','review','failed'].includes(row.status)||row.pending)return {key:'review',label:row.status==='publish_failed'?'上架失败':'待复核',tone:'warning'};
  if(row.status==='candidate')return {key:'candidate',label:'待采集',tone:'muted'};
  return {key:'collected',label:'待改品',tone:'muted'};
}
function workbenchProductPage(products,input={}){
  const query=normalizeWorkbenchQuery(input);
  const {filter,sort,page,pageSize,recycle}=query;
  const counts={all:0,candidate:0,collected:0,ready:0,review:0,published:0,pending:0,running:0,removed:0};
  for(const row of products){const state=workbenchProductState(row);counts[state.key]++;if(!row.removed)counts.all++;}
  const matches=products.filter(row=>{
    const state=workbenchProductState(row);
    return Boolean(row.removed)===recycle&&(filter==='all'||state.key===filter)&&matchesWorkbenchFields(row,query);
  }).sort((a,b)=>(sort==='oldest'?1:-1)*(updatedAt(a)-updatedAt(b))||toId(a).localeCompare(toId(b)));
  const size=[20,50,100].includes(Number(pageSize))?Number(pageSize):20;
  const pages=Math.max(1,Math.ceil(matches.length/size));
  const current=Math.max(1,Math.min(Number(page)||1,pages));
  return {counts,matches,rows:matches.slice((current-1)*size,current*size),page:current,pages,pageSize:size};
}
function workbenchPublishableIds(products,ids){
  const wanted=new Set(ids.map(String));
  return products.filter(row=>wanted.has(toId(row))&&!row.removed&&readyStatuses.has(row.status)&&row.verified&&!row.pending&&!row.publishPreparation).map(toId);
}
function imageSource(value){
  if(typeof value!=='string'||!value)return '';
  try{const url=new URL(value,globalThis.location?.href??'https://invalid.example/');
    if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
    if(url.protocol==='chrome-extension:'&&url.hostname===globalThis.location?.hostname)return url.href;
    if(url.protocol==='data:'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;
  }catch{}
  return '';
}
function productImage(row){return imageSource(row.image||row.imageUrl||row.sourceImages?.[0]||row.source?.urls?.[0]||row.source?.image||'');}
function timestamp(value){if(!value)return '—';const date=new Date(value);return Number.isNaN(date.getTime())?'—':date.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});}
function button(label,action,extra=''){return `<button type="button" data-wb-action="${action}" ${extra}>${escapeHtml(label)}</button>`;}
function runState(run){
  if(['finished','completed'].includes(run.status)){
    const p=workbenchRunProgress(run);
    if(p.review)return '需复核 '+p.review+' 件';
    if(!p.succeeded)return p.skipped?'本批已跳过':'本批未处理商品';
    return p.succeeded<Number(run.quantity)?'部分完成':'已完成';
  }
  return {queued:'等待处理',running:'处理中',pausing:'正在暂停',paused:'已暂停',waiting_verification:'等待安全验证',stopping:'正在停止',stopped:'已停止',blocked:'已阻塞',failed:'处理失败',interrupted:'已中断',incomplete:'目标未完成'}[run.status]||String(run.status||'等待处理');
}
// Closing the foreground worker stops replenishment. It does not settle
// pending clicks. Derive all task labels from the same, read-only summary.
const longInboxWait=(start,now)=>start>0&&now-start>=5*60*1000;
export function workbenchRunDisplay(run,now=Date.now()){
  const q=run.collectionQuota;
  const display=(label,tone,note=run.note)=>({label,tone,note:note||''});
  if(q){
    const progress='已确认入箱 '+q.success+' / '+q.target+' 件。';
    if(run.status==='finished'&&!q.shortfall){
      if(run.workflow==='collect')return display('采集完成','good',progress);
      if(run.workflow==='collect_edit'&&run.issues)return display('采集已达标 · 改品待复核','warning');
      return display('已完成','good');
    }
    if(run.status==='incomplete'||run.status==='blocked'){
      if(q.allocating){
        const late=longInboxWait(run.collectionAwaitingSince,now);
        return display(late?'待核对':'等待入箱核验',late?'warning':'active',
          progress+q.allocating+' 件仍由后台核验，请勿重复采集。'+(q.unknown?'另有 '+q.unknown+' 件提交结果待核对。':''));
      }
      if(q.unknown)return display('待核对','warning',run.collectionClosed?progress+q.unknown+' 件提交结果未确认，已保留名额。':run.note);
      if(q.claim)return display('等待认领','warning');
      if(run.status==='incomplete'){
        if(run.collectionFailureConfirmed&&!q.success)return display('采集失败','warning',progress+'妙手已确认采集失败。');
        return display(run.collectionClosed?'已结束 · 未达目标':'候选不足','warning');
      }
    }
    if(run.status==='running'){
      if(run.waiting?.automatic)return display('等待安全验证','warning');
      if(!q.shortfall&&run.workflow==='collect_edit')return display('采集已达标 · 改品处理中','active');
      if(run.stageKey==='discovery')return display('正在选款','active');
      if(run.stageKey==='collect_submit_wait')return display('正在提交','active');
      if(run.stageKey==='collect_wait')return display('等待入箱核验','active');
    }
  }
  const label=runState(run);
  return display(label,label==='已完成'?'good':run.status==='waiting_verification'||Number(run.progress?.review??run.issues)?'warning':'active');
}
function countDone(run){return Array.isArray(run.done)?run.done.length:Number(run.completed??run.succeeded??0)||0;}
function workbenchRunProgress(run={}){const p=run.progress||{};return {processed:Number(p.processed??countDone(run))||0,succeeded:Number(p.succeeded??run.succeeded)||0,review:Number(p.review??run.issues)||0,skipped:Number(p.skipped??run.skipped)||0,discovery:p.discovery||run.discovery||{}};}
function stageKey(run={}){const text=String(run.waiting?.phase||run.stageKey||run.phase||run.stage||'').toLowerCase();if(/选款|discov/.test(text))return 'discovery';if(run.workflow==='publish'&&/结果|回查|publication|成功|失败/.test(text))return 'publication';if(run.workflow==='publish'&&/提交|publish/.test(text))return 'publish';if(/重新打开|保存|核验通过|verify|save/.test(text))return 'save';if(/填写|fill/.test(text))return 'fill';if(/sku|模板|template/.test(text))return 'sku';if(/文案|copy/.test(text))return 'copy';if(/工艺|识图|分析|analy/.test(text))return 'analysis';if(/入箱|认领|claim|box/.test(text))return 'box';if(/采集|collect/.test(text))return 'collect';return 'source';}
function elapsed(value){const seconds=Math.max(0,Math.floor((Date.now()-Number(value))/1000));return seconds>=60?`${Math.floor(seconds/60)} 分 ${seconds%60} 秒`:`${seconds} 秒`;}
function collectionSummary(counts){
  if(!counts)return '';
  const parts=[['new','新采入箱'],['claimed','认领入箱'],['existing','原已在箱']].map(([key,label])=>label+' '+(Number(counts[key])||0));
  return '<p class="wb-discovery">'+parts.join(' · ')+' ｜ 核验方式中，经回查 '+(Number(counts.verified)||0)+' 件</p>';
}
function collectionCheckProgress(row){
  if(row.awaitingAllocation||row.collectionSlot==='allocating'||['common_allocating','allocation_pending'].includes(row.collectionCheck))
    return (row.collectionCheck==='common_allocating'?'已进入公用采集箱。':'')+'后台核实进入 TikTok 未发布箱后自动计入本批。';
  if(row.awaitingSubmissionResponse||row.pending?.awaitingSubmissionResponse)return '本次提交成功响应尚未确认，保留名额。';
  if(!row.collectionPending&&!['collect','claim'].includes(row.pending?.kind))return '';
  if(row.awaitingSubmissionNotice||row.pending?.awaitingSubmissionNotice)return '采集尚未确认提交完成。插件处理完后可手动核验入箱。';
  if(row.collectionReadbackExhausted||row.pending?.readbackExhausted)return '本轮自动核验已结束，结果仍未确认。可手动核验入箱。';
  const started=Number(row.collectionStartedAt||row.pending?.startedAt||0);
  const deadline=started+5*60*1000,checked=Number(row.collectionCheckedAt)||0;
  const next=Math.min(deadline,Math.max(checked,started)+30000);
  const status=!started?'等待手动核验':Date.now()>=deadline?'自动核验已结束，结果仍未确认':'自动核验窗口至 '+timestamp(deadline)+' · 下次预计 '+timestamp(next);
  return status+' · 已查 '+(Number(row.collectionQueryCount)||0)+' 次';
}
function recordEventsMarkup(events){
  const groups=[];
  for(const event of events){
    const last=groups.at(-1);
    if(event.stage==='入箱结果核验'&&last?.event.stage===event.stage&&last.event.productId===event.productId&&last.event.message===event.message)last.entries.push(event);
    else groups.push({event,entries:[event]});
  }
  return groups.map(({event,entries})=>{
    const at=timestamp(event.at??event.time??event.createdAt),stage=phaseLabel(event.stage||'').replace(/^执行\s+(collect_edit|collect|edit)$/,(_,mode)=>'执行'+modeNames[mode]);
    const message=escapeHtml(taskEventMessage(event));
    if(entries.length===1)return `<li><small>${escapeHtml(at)}${stage?' · '+escapeHtml(stage):''}</small><p>${message}</p></li>`;
    return `<li><details><summary>连续核验 ${entries.length} 次 · ${message}</summary><small>${escapeHtml(timestamp(entries.at(-1).at))} 至 ${escapeHtml(at)}</small><ul>${entries.map(entry=>`<li>${escapeHtml(timestamp(entry.at))} · ${escapeHtml(taskEventMessage(entry))}</li>`).join('')}</ul></details></li>`;
  }).join('');
}
function safeFilename(){return `商品工作台记录_${new Date().toISOString().slice(0,10)}.json`;}
function mountProductWorkbench(host,{view='workbench',request,onNavigate=()=>{},onOpenAiSettings=()=>{},modal:sharedModal,notify=()=>{},collection}={}){
  if(!host)return {destroy(){}};
  if(typeof request!=='function')throw new TypeError('商品工作台缺少请求接口。');
  const document=host.ownerDocument,win=document.defaultView;
  const controller=new AbortController(),signal=controller.signal;
  const memo=viewDrafts.get(view)||{};
  let snapshot={settings:{},products:[],runs:[],connection:{}},account='',accountVersion=0,received=false,disposed=false,busy=0,loading=false,refreshAgain=false,error='',page=memo.page||1;
  const publication=view==='workbench-publish',defaultFilter=publication?'ready':'all';
  let filter=memo.filter||defaultFilter,issueKind=memo.issueKind||'all',keyword=memo.keyword||'',sort=memo.sort||'newest',pageSize=memo.pageSize||20,recycle=false;
  let collectMode=memo.workflow==='collect_edit'?'collect_edit':'collect';
  let workflow=collectMode,quantity=memo.quantity||'',sourceMode=memo.sourceMode||'auto',urls=memo.urls||'',shop=memo.shop||'';
  let linkQuantity=memo.linkQuantity||'';
  let singleEditId='',confirmedRange='',submitting=false;
  let selected=new Set(),pointerDown=false,pendingPaint=false,lastListSignature='',lastTaskSignature='',dialogAbort=null,dialogToken='',ownModal=false;
  let refreshOpenCollection=null;
  let lastQueryKey='',queryLoading=false,searchTimer,detailSerial=0,refreshConnectionPending=false;
  let collectionController,sessionScope,activeCollection=collection?.source,recordScope=false,commandError='';
  let model=memo.model||'';
  const sourceCounts=new Map(),modelNames=new Set();
  const sources=[['tiktok','妙手采集箱','妙手 TikTok 未发布箱','M4 5h16l2 10v5H2v-5zM2 14h6l2 3h4l2-3h6'],
    ['records','工作台商品','星轨处理进度与历史','m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5'],
    ['store','店铺商品','当前妙手账号的店铺商品','M4 10v11h16V10M2 10l3-7h14l3 7q-3 5-7 0-3 5-6 0-4 5-7 0M10 21v-6h4v6']];
  const icon=path=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const displayTitle=row=>collectionController?.getProductTitle?.(row)||workbenchDisplayTitle(row);
  function taskEditReason(row){
    if(!row||row.removed||row.accountId&&String(row.accountId)!==account)return '商品已移出或账号已变化';
    if(row.status==='published')return '已上架';
    if(row.pending||row.publishPreparation||['submitted','publish_unknown','publishing','publish_failed'].includes(row.status))return '请先核对上架或其他操作结果';
    if(row.status==='candidate'||!(row.collected||row.collectionVerified||row.verified||['collected','saved_verified'].includes(row.status)))return '尚未核实入箱';
    return '';
  }
  function editSelection(){
    if(!collection||recordScope){
      const keys=singleEditId?[singleEditId]:[...selected];
      const current=new Map((singleEditId?allProducts():selectedProducts()).map(row=>[toId(row),row]));
      const entries=keys.map(id=>{const row=current.get(id);return {row:row||{id},skip:taskEditReason(row)};});
      const rows=entries.filter(item=>!item.skip).map(item=>item.row),ids=rows.map(toId);
      const reason=recycle?'请先恢复回收站记录。':!ids.length?'没有可改品的任务商品，请核对商品状态。':'';
      return {ids,count:ids.length,ready:!reason,reason,entries,manual:rows.length>0&&rows.every(row=>row.hasManualDraft)};
    }
    const native=collectionController?.getSelection?.();
    const entries=(native?.items||[]).map(row=>({row,skip:row.reason||''}));
    const items=entries.filter(item=>!item.skip).map(item=>item.row),count=items.length;
    const blocked=native?.blockReason??(!native?.ready?native?.reason||'请核对所选商品的来源。':'');
    const reason=activeCollection!=='tiktok'?'请在 TikTok 采集箱勾选商品。':!account||String(native?.accountId)!==account?'请刷新并核对妙手账号。':blocked||(!count?'没有可改品的在箱商品。':'');
    return {nativeItems:items,count,ready:!reason,reason,entries};
  }
  function rangeKey(range){
    return JSON.stringify([accountVersion,Boolean(range.nativeItems),range.manual,range.entries.map(({row,skip})=>
      [toId(row),row.erpId,row.sid,row.accountId,row.shopId,row.sourceUrl,row.version,row.status,row.title,skip])]);
  }
  function selectEditMode(selection,options){
    if(options?.reuseShortcuts){void showShortcutPromotion(selection);return;}
    openCreate(options?.id||'',true);
  }
  function editReviewRow(row,native,skip='',single=false){
    const erpId=row.erpId||(native?row.id:'');
    const repeat=row.status==='saved_verified';
    const state=skip?'跳过 · '+skip:repeat?(single?'待上架':'再次改品'):'待改品';
    const tone=skip?'warning':repeat?(single?'good':'active'):'muted';
    const title=displayTitle(row)||row.sid||row.id;
    return `<li>${pickImage(row)}<div><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong>
      <small>妙手 ID ${escapeHtml(erpId||'待核对')} · 货源 ID ${escapeHtml(row.sid||row.sourceId||'—')}</small></div>
      <span class="wb-state wb-state--${tone}">${escapeHtml(state)}</span></li>`;
  }
  function openCreate(id='',editing=false){
    const panel=get('create');
    if(!panel||panel.open||busy||modal.open)return;
    singleEditId=id;
    workflow=editing?'edit':collectMode;
    const range=editing?editSelection():null;
    confirmedRange=range?rangeKey(range):'';
    get('create-error').hidden=true;
    const single=range?.entries.length===1;
    const title=editing?(!single?'确认批量改品':range.entries[0].row.status==='saved_verified'?'再次改品':'确认改品'):'新建采集';
    get('create-title').innerHTML=icon(editing?'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4M12 20h9':sources[0][3])+title;
    panel.classList.toggle('wb-edit-dialog',editing);
    get('create-fields').hidden=editing;
    get('edit-review').hidden=!editing;
    if(range){
      const skipped=range.entries.length-range.count;
      const rows=range.entries.map(({row,skip})=>editReviewRow(row,range.nativeItems,skip,single)).join('');
      get('edit-review').innerHTML=`<div class="wb-review-title"><strong>已选 ${range.entries.length} 件</strong><span class="wb-state wb-state--active">实际处理 ${range.count} 件</span>${skipped?`<span class="wb-state wb-state--warning">跳过 ${skipped} 件</span>`:''}</div>
        <ul class="wb-review-list">${rows}</ul><p>${range.nativeItems?'妙手采集箱':'工作台商品'} · 妙手账号 ${escapeHtml(snapshot.connection?.erp?.accountName||account||'待核对')}</p>`;
    }else get('edit-review').replaceChildren();
    updateShops();updateMode();updateActions();panel.showModal();
    (editing?get('shop'):get('start-form').elements[sourceMode==='links'?'urls':'quantity']).focus({preventScroll:true});
  }
  function resetCreate(){
    singleEditId='';confirmedRange='';workflow=collectMode;
    get('edit-review')?.replaceChildren();
    if(localActive()){updateMode();updateActions();}
  }
  async function showShortcutPromotion(selection){
    const nativeItem=selection?.items?.[0],scopeVersion=accountVersion;
    if(!nativeItem||selection.items.length!==1||!selection.ready||String(selection.accountId)!==account)
      return alert(selection?.reason||'请选择同一账号的一件在箱商品。');
    const loading=openModal('复用快捷结果','<p role="status">正在读取该商品已保存的快捷结果…</p>',button('取消','close-dialog'));
    let result;
    try{result=await request('shortcutChoices',{nativeItem});}catch(error){
      if(dialogActive(loading)){closeModal();alert(error.message);}
      return;
    }
    if(!dialogActive(loading)||scopeVersion!==accountVersion)return;
    closeModal();
    const choices=result.choices||[];
    if(!choices.length)return alert('这件商品没有在当前店铺或站点保存并核验过的快捷标题、修图或套图。');
    const liveShops=shops().filter(item=>String(item.site).toUpperCase()==='MX'&&(!nativeItem.shopId||workbenchShopValue(item)===String(nativeItem.shopId)));
    const target=resolveWorkbenchShop(liveShops,nativeItem.shopId||shop);
    const labels={main:'主图',sku:'SKU 图',detail:'详情图'};
    const context=openModal('复用快捷结果并完整改品',`<ul class="wb-review-list">${editReviewRow(nativeItem,true)}</ul>
      <p>选择已写回的标题或图片。选中的图片会附加到来源图之后并再次核验。完整改品会核对货源机型和当前 SKU，不自动上架。</p>
      <label>改品店铺<select data-wb-shortcut-shop><option value="">请选择墨西哥店铺</option>${liveShops.map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${item===target?'selected':''}>${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label>
      <fieldset class="wb-shortcut-choice"><legend>已保存的快捷结果</legend>${choices.map((item,index)=>{
        const label=item.kind==='title'?item.title||'空标题，需复核':(item.job==='studio'?'套图':'修图')+' · '+(labels[item.position]||item.position)+' '+(item.index+1);
        const url=item.kind==='image'&&imageSource(item.url);
        return `<div><label><input type="checkbox" value="${index}" data-wb-shortcut-ref>${escapeHtml(label)}</label>${url?`<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">查看图</a>`:''}</div>`;
      }).join('')}</fieldset>
      <p class="wb-cost-note">可能调用本人 AI 服务生成文案，费用以服务商账单为准。</p>`,
      button('取消','close-dialog')+button('开始完整改品','confirm-shortcuts','class="primary"'),{wide:true});
    context?.node.querySelector('[data-wb-action=confirm-shortcuts]').addEventListener('click',async event=>{
      const trigger=event.currentTarget,temporaryShop=context.node.querySelector('[data-wb-shortcut-shop]').value;
      const shortcutRefs=[...context.node.querySelectorAll('[data-wb-shortcut-ref]:checked')].map(input=>choices[Number(input.value)].ref);
      if(scopeVersion!==accountVersion||busy||!temporaryShop||!shortcutRefs.length)return alert('请核对当前账号、改品店铺和所选结果。');
      trigger.disabled=true;
      try{await command('start',{workflow:'edit',quantity:1,nativeItems:[nativeItem],temporaryShop,shortcutRefs},'已创建完整改品任务。');if(dialogActive(context))closeModal();}
      catch{if(dialogActive(context))trigger.disabled=false;}
    },{signal:context.signal});
  }
  function editGaps(){
    return shop?[]:['选择已授权的墨西哥改品店铺'];
  }
  let inspectedRun='',batchFilter='all';
  const selectionRows=new Map();
  const modal=sharedModal||document.createElement('dialog');
  if(!sharedModal){ownModal=true;document.body.append(modal);}
  const localActive=()=>!disposed&&host.isConnected;
  const allProducts=()=>Array.isArray(snapshot.products)?snapshot.products:[];
  const allRuns=()=>Array.isArray(snapshot.runs)?snapshot.runs:[];
  const shops=()=>Array.isArray(snapshot.connection?.erp?.shops)?snapshot.connection.erp.shops:[];
  const shopLabel=value=>{const selected=resolveWorkbenchShop(shops(),value);return selected?workbenchShopLabel(selected):String(value||'');};
  const catalog=()=>Array.isArray(snapshot.catalog?.entries)?snapshot.catalog.entries:Array.isArray(snapshot.catalog)?snapshot.catalog:[];
  const selectedProducts=()=>[...new Map([...selectionRows.values(),...allProducts()].filter(row=>selected.has(toId(row))).map(row=>[toId(row),row])).values()];
  const currentRun=()=>snapshot.currentRun||allRuns().find(run=>!terminalRuns.has(run.status))||allRuns()[0];
  const get=id=>host.querySelector(`[data-wb="${id}"]`);
  const query=()=>({view,filter,issueKind,keyword,model,sort,page,pageSize,recycle});
  const queryKey=()=>JSON.stringify([query(),[...selected].sort()]);
  const isPaged=()=>Boolean(snapshot.pageInfo||snapshot.runPageInfo);
  function selectionIds(kind){const current=snapshot.selection;if(current&&Array.isArray(current.ids)&&current.ids.length===selected.size&&current.ids.every(id=>selected.has(String(id)))&&Array.isArray(current[kind]))return current[kind].map(String).filter(id=>selected.has(id));const rows=selectedProducts();return kind==='readyIds'?workbenchPublishableIds(rows,[...selected]):kind==='pendingIds'?rows.filter(row=>uncertainStatuses.has(row.status)).map(toId):rows.filter(row=>row.issue?.retryable&&!row.pending).map(toId);}
  function productPage(){if(snapshot.pageInfo){const info=snapshot.pageInfo,total=Math.max(0,Number(info.total)||0);return {rows:allProducts(),counts:snapshot.counts||workbenchProductPage(allProducts()).counts,total,page:Number(info.page)||page,pageSize:Number(info.pageSize)||pageSize,pages:Math.max(1,Number(info.pages)||Math.ceil(total/pageSize))};}const result=workbenchProductPage(allProducts(),query());return {...result,total:result.matches.length};}
  function remember(){viewDrafts.set(view,{workflow:collectMode,quantity,linkQuantity,sourceMode,urls,shop,filter,issueKind,keyword,model,sort,page,pageSize});}
  function requestPage({delay=0}={}){remember();clearTimeout(searchTimer);if(!isPaged())updateProducts();queryLoading=true;updateProducts();const load=()=>{queryLoading=true;if(isPaged()){updateProducts();updateTasks();}void refresh();};if(delay)searchTimer=setTimeout(load,delay);else load();}
  function alert(message){notify(String(message||''));}
  function setBusy(delta){busy=Math.max(0,busy+delta);if(localActive())updateActions();}
  async function command(action,payload={},success=''){
    commandError='';setBusy(1);
    try{const result=await request(action,payload);if(!localActive())return result;if(success)alert(success);await refresh();return result;}
    catch(cause){if(localActive()){const message=cause?.message||'操作未完成，请重试。';if(!['verifyCollection','verifyCollectionBatch','retryIssues','control'].includes(action)){commandError=error=message;paintError();}alert(message);}throw cause;}
    finally{setBusy(-1);}
  }
  function paintError(){if(!localActive())return;get('error').textContent=error;get('error').hidden=!error;}
  function field(name,value,extra=''){return `<input name="${name}" value="${escapeHtml(value??'')}" ${extra}>`;}
  function pickImage(row,extra=''){const src=productImage(row);return src?`<img src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${extra}>`:'<span class="wb-no-image" aria-label="尚未读取图片">—</span>';}
  function formMarkup(){
    return `<dialog class="wb-modal wb-create-dialog" data-wb="create" aria-labelledby="wb-create-title">
      <form data-wb="start-form" class="modal-layout modal-layout--compact wb-dialog">
        <header class="modal-head"><h2 id="wb-create-title" data-wb="create-title">新建采集</h2>
          ${button('×','close-create','class="modal-close" aria-label="关闭并保留填写内容"')}</header>
        <div class="modal-body">
          <div data-wb="edit-review" hidden></div>
          <div data-wb="create-fields">
            <div class="wb-source-picker"><strong>采集方式</strong>
              <div class="wb-source-options" role="group" aria-label="采集方式">
                ${button('自动选款','auto-source','aria-pressed="true"')}${button('粘贴商品链接','links','aria-pressed="false"')}
              </div>
            </div>
            <div class="wb-source-description" data-wb="auto-field">
              <strong>采集来源</strong><span>希音墨西哥站 · 手机壳</span><p>从热销榜开始，按需继续浏览新品榜。</p>
            </div>
            <label class="wb-urls" data-wb="url-field" hidden>希音墨西哥站商品链接<textarea name="urls" rows="4" aria-describedby="wb-link-summary" placeholder="每行一条商品详情链接">${escapeHtml(urls)}</textarea>
              <span id="wb-link-summary" data-wb="link-summary" role="status"></span>
            </label>
            <label class="wb-quantity">目标入箱数量
              <span>${field('quantity',quantity,'type="number" min="1" step="1" required placeholder="填写件数" inputmode="numeric" aria-label="目标入箱数量" aria-describedby="wb-quantity-help"')}<span>件</span></span>
              <small id="wb-quantity-help" data-wb="quantity-help">以妙手 TikTok 未发布箱核验入箱的件数为准。</small>
            </label>
            <label class="wb-auto-edit"><span>入箱后自动改品<small id="wb-mode-help" data-wb="mode-help"></small></span>
              <input type="checkbox" data-wb="auto-edit" role="switch" aria-label="入箱后自动改品" aria-controls="wb-edit-options" aria-describedby="wb-mode-help">
            </label>
          </div>
          <p data-wb="edit-scope" hidden></p>
          <div class="wb-edit-options" id="wb-edit-options" data-wb="edit-options" hidden>
            <label>改品店铺<select name="shop" data-wb="shop"><option value="">正在读取店铺…</option></select></label>
            <div class="wb-setup-gaps" data-wb="setup-gaps" hidden><strong>改品准备</strong><span></span></div>
            <div class="wb-option-line"><span>保留当前 SKU，工艺模板仅供参考</span><button type="button" data-wb-action="create-templates" class="wb-link" aria-haspopup="dialog">${icon('M10 4H4v16h16v-6M13 3h8v8M21 3L10 14')}查看模板</button></div>
            <div class="wb-option-line"><span data-wb="ai-limits"></span><button type="button" data-wb-action="prepare-settings" class="wb-link" aria-haspopup="dialog">${icon('M2 7h4m6 0h10M2 17h10m6 0h4M6 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0')}工作台设置</button></div>
          </div>
          <div class="wb-repeat-note" data-wb="repeat-note" hidden><strong>重新保存后会发生什么？</strong><p>旧的保存核验和上架确认失效。核对新内容后，可再次预览上架。</p></div>
          <p class="wb-cost-note" data-wb="cost" hidden></p>
          <p role="alert" class="wb-error" data-wb="create-error" hidden></p>
          <p role="status" data-wb-start-blocker hidden></p>
        </div>
        <footer class="modal-foot">${button('取消','cancel-create')}<button class="primary" type="submit" data-wb="start">开始采集</button></footer>
      </form></dialog>`;
  }
  function integrateCollection(){
    const workspace=host.querySelector('.wb-workspace');
    workspace.classList.add('wb-unified');
    const records=workspace.querySelector('.wb-products');
    const panel=document.createElement('section');
    panel.className='surface wb-products wb-unified-products';
    panel.innerHTML=`<div class="wb-collection-tabs wb-tabs" role="tablist" aria-label="商品来源">${sources.map(([id,label,hint,path])=>
      `<button type="button" class="wb-tab" role="tab" data-wb-collection="${id}" title="${hint}" ${id==='tiktok'?'data-wb-in-box':''} ${id!=='records'?'data-ms-source="'+id+'"':''} aria-selected="${id===activeCollection}" aria-controls="${id==='records'?'wb-records':'wb-collection'}">${icon(path)}${label}<small></small></button>`).join('')}</div><div id="wb-collection" role="tabpanel" data-wb="collection"></div>`;
    records.before(panel);
    records.classList.remove('surface');
    records.dataset.wb='records-panel';
    records.id='wb-records';
    records.setAttribute('aria-label','工作台商品');
    records.hidden=true;
    panel.append(records);
    records.append(workspace.querySelector('.wb-note'));
    const recordTools=records.querySelector('.wb-product-head');
    recordTools.dataset.wb='tk-filters';
    const sourceHead=document.createElement('div');
    sourceHead.className='wb-source-head';
    const sourceTabs=panel.querySelector('.wb-collection-tabs');
    sourceTabs.before(sourceHead);sourceHead.append(sourceTabs);
    sourceHead.insertAdjacentHTML('beforeend','<small class="muted" data-wb="source-hint"></small>');
    records.setAttribute('role','tabpanel');
    get('stats').remove();
    const toolbar=workspace.querySelector('.wb-toolbar');
    const heading=host.closest('.main')?.querySelector('.collection-heading');
    if(heading){heading.querySelector('.connection')?.remove();host.prepend(heading);heading.querySelector('.heading-title')?.append(get('scope'));heading.append(toolbar);}
    const scope=get('scope'),bar=host.closest('.shell')?.querySelector('.erp-drawer-bar');
    sessionScope=scope;
    const connection=document.createElement('div');
    connection.className='wb-session';
    scope.before(connection);connection.append(scope);
    connection.insertAdjacentHTML('beforeend',button('刷新连接','refresh','class="wb-link wb-connection-refresh"'));
    if(bar){
      bar.append(connection);
      connection.querySelector('button').addEventListener('click',()=>void refresh({refreshConnection:true}),{signal});
      signal.addEventListener('abort',()=>connection.remove(),{once:true});
    }
    collectionController=collection.mount(get('collection'),()=>{if(localActive()){updateMode();updateActions();updateBoxCount();}},selectEditMode,()=>shops().some(item=>workbenchShopValue(item)===shop&&String(item.site).toUpperCase()==='MX')?'MX':'',
      (source,total)=>{if(localActive()){sourceCounts.set(source,total);updateBoxCount();}});
  }
  function updateBoxCount(){
    if(!collection)return;
    const selection=collectionController?.getSelection?.();
    const scope=sources.find(([id])=>id===(recordScope?'records':activeCollection))?.[2]||'';
    const inbox=!recordScope&&activeCollection==='tiktok'&&selection?.source==='tiktok'&&selection.ready&&!selection.count;
    const tip=inbox&&selection.total>0?'已有商品可直接点「改品」':
      inbox&&selection.total===0&&received&&!currentRun()?'点「新建采集」添加商品':'';
    get('source-hint').textContent=tip?scope+' · '+tip:scope;
    for(const tab of host.querySelectorAll('[data-wb-collection]')){
      const key=tab.dataset.wbCollection;
      const total=key==='records'?(received?(snapshot.counts||productPage().counts).all:null):sourceCounts.has(key)?sourceCounts.get(key):selection?.source===key?selection.total:null;
      tab.querySelector('small').textContent=Number.isInteger(total)?String(total):'';
    }
  }
  function selectCollection(source){
    if(!collectionController)return;
    const records=source==='records',nativeSource=records?'tiktok':source;
    if(records===recordScope&&nativeSource===activeCollection)return;
    if(!records&&!collectionController.selectSource(nativeSource))return;
    if(recordScope!==records||nativeSource!==activeCollection){selected.clear();selectionRows.clear();collectionController.clearSelection?.();}
    if(!records&&recordScope&&nativeSource===activeCollection&&!collectionController.busy)void collectionController.refresh({refreshState:true});
    activeCollection=nativeSource;recordScope=records;
    get('collection').hidden=records;
    get('records-panel').hidden=!records;
    for(const tab of host.querySelectorAll('[data-wb-collection]')){
      tab.setAttribute('aria-selected',String(tab.dataset.wbCollection===source));
    }
    updateMode();updateProducts();
  }
  function arrangeProductTools(){
    const filters=host.querySelector('.wb-list-actions'),search=get('search');
    get('issue-kind').insertAdjacentHTML('afterend',button('重置','reset-filters','class="wb-link"'));
    search.placeholder='商品标题、货源 ID、妙手 ID 或模板';
    search.insertAdjacentHTML('afterend',`<input type="search" data-wb="model" aria-label="按最新机型筛选" list="wb-models-${view}" placeholder="全部机型" value="${escapeHtml(model)}" maxlength="100"><datalist id="wb-models-${view}" data-wb="model-list"></datalist>`);
    const selection=document.createElement('div');
    selection.className='wb-selection';selection.hidden=true;selection.append(get('selected'),get('bulk'));filters.after(selection);
    const actions=document.createElement('div');
    actions.className='wb-record-actions';actions.dataset.wb='record-actions';
    actions.append(get('recycle'));
    actions.insertAdjacentHTML('beforeend',button('刷新','refresh-list')+button('更多','more-tools','aria-expanded="false"')+'<div popover="auto" class="wb-more-menu" aria-label="更多商品工具"></div>');
    for(const key of ['templates','import','export']){
      const control=host.querySelector('[data-wb-action="'+key+'"]');
      if(control)actions.lastElementChild.append(control);
    }
    filters.append(actions);
    if(view==='workbench'){
      const toolbar=host.querySelector('.wb-toolbar');
      toolbar.querySelector('[data-wb-action=settings]').insertAdjacentHTML('afterbegin',icon('M9 4l1-2h4l1 2 2 1 2-.2 2 3.6-1 2v3l1 2-2 3.6-2-.2-2 1-1 2h-4l-1-2-2-1-2 .2-2-3.6 1-2v-3l-1-2L5 5l2 .2zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0'));
      toolbar.querySelector('[data-wb-action=new-collection]').insertAdjacentHTML('afterbegin',icon('M12 5v14M5 12h14'));
    }
  }
  // Use the top layer so the last row's menu is not clipped by the scrolling table.
  function openProductMenu(trigger){
    const menu=trigger.nextElementSibling;
    if(menu.matches(':popover-open')){menu.hidePopover();return;}
    trigger.setAttribute('aria-expanded','true');
    const cleanup=new AbortController();
    const close=()=>{if(menu.matches(':popover-open'))menu.hidePopover();};
    menu.addEventListener('beforetoggle',event=>{
      if(event.newState==='closed'){trigger.setAttribute('aria-expanded','false');cleanup.abort();}
    },{signal:cleanup.signal});
    menu.showPopover({source:trigger});
    const rect=trigger.getBoundingClientRect();
    menu.style.left=Math.max(6,Math.min(win.innerWidth-6,rect.right)-menu.offsetWidth)+'px';
    menu.style.top=Math.max(6,rect.bottom+menu.offsetHeight+10>win.innerHeight?rect.top-menu.offsetHeight-4:rect.bottom+4)+'px';
    win.addEventListener('resize',close,{signal:cleanup.signal});
    win.addEventListener('scroll',event=>{if(!menu.contains(event.target))close();},{signal:cleanup.signal,capture:true});
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  function skeleton(){
    host.innerHTML=`<section class="wb-workspace" aria-label="商品工作台"><div class="wb-toolbar"><p data-wb="scope" class="muted">希音墨西哥站 · 妙手 TikTok 采集箱</p><div>${button('导入商品记录','import','class="wb-link"')}${button('导出商品记录','export','class="wb-link"')}${button('工作台设置','settings')}</div><input data-wb="import-file" type="file" accept=".json,application/json" hidden></div><p class="notice error wb-error" role="alert" data-wb="error" hidden></p>
    <div data-wb="verification-attention"></div><div class="surface wb-stats" data-wb="stats" aria-label="商品统计"></div>${view==='workbench'?formMarkup():''}
    ${view!=='workbench-tasks'?'<div data-wb="current-task"></div>':''}
    ${view==='workbench-tasks'?'<div data-wb="current-task"></div><section class="surface wb-history"><div class="wb-section-head"><h2>任务记录</h2>'+button('刷新记录','refresh')+'</div><div data-wb="tasks"></div><footer class="wb-pagination"><span data-wb="task-range"></span><div>'+button('上一页','task-previous','data-wb="task-previous"')+'<span data-wb="task-page"></span>'+button('下一页','task-next','data-wb="task-next"')+'</div></footer></section>':`<section class="surface wb-products"><div class="wb-product-head"><div class="wb-tabs" data-wb="tabs" role="tablist" aria-label="商品状态"></div>${button('回收站','recycle','class="wb-link" data-wb="recycle"')}</div>
    <div class="wb-list-actions"><label class="sr-only" for="wb-search-${view}">搜索商品</label><input id="wb-search-${view}" data-wb="search" type="search" placeholder="搜索商品标题、货源 ID 或模板" value="${escapeHtml(keyword)}"><select data-wb="sort" aria-label="按更新时间排序"><option value="newest" ${sort==='newest'?'selected':''}>最近更新优先</option><option value="oldest" ${sort==='oldest'?'selected':''}>最早更新优先</option></select><select data-wb="issue-kind" aria-label="按问题类型筛选"><option value="all">全部问题类型</option>${Object.entries(issueNames).filter(([id])=>id!=='known_failure').map(([id,label])=>`<option value="${id}" ${id===issueKind?'selected':''}>${label}</option>`).join('')}</select><span data-wb="selected" class="muted"></span><div class="wb-bulk" data-wb="bulk"></div></div><p class="wb-query-status" data-wb="query-status" role="status" hidden></p>
    <div class="wb-table-wrap" data-wb="table" tabindex="0" role="region" aria-label="工作台商品列表"><table class="wb-table"><colgroup><col class="wb-col-select"><col class="wb-col-product"><col class="wb-col-source"><col class="wb-col-template"><col class="wb-col-status"><col class="wb-col-time"><col class="wb-col-actions"></colgroup><thead><tr><th><input type="checkbox" data-wb="select-all" aria-label="选择当前页商品"></th><th>商品信息</th><th>来源</th><th>最新机型</th><th>当前状态</th><th>更新时间</th><th>操作</th></tr></thead><tbody data-wb="rows"></tbody></table></div><footer class="wb-pagination"><span data-wb="range"></span><div>${button('上一页','previous','data-wb="previous"')}<span data-wb="page"></span>${button('下一页','next','data-wb="next"')}<select data-wb="page-size" aria-label="每页数量">${[20,50,100].map(n=>`<option value="${n}" ${pageSize===n?'selected':''}>${n} 条/页</option>`).join('')}</select></div></footer></section><p class="wb-note">待上架商品已通过保存核验；点击「预览上架」选择店铺并确认提交。</p>`}</section>`;
    if(view==='workbench-tasks'){
      const workspace=host.querySelector('.wb-workspace'),history=workspace.querySelector('.wb-history'),current=get('current-task');
      workspace.classList.add('wb-records');
      const split=document.createElement('div');split.className='wb-task-split';history.before(split);split.append(history,current);
      history.querySelector('h2').textContent='任务批次';
      history.querySelector('.wb-section-head').insertAdjacentHTML('afterend',
        '<label class="wb-history-filter">本页批次<select data-wb="batch-filter"><option value="all">全部流程</option><option value="collect">仅采集</option><option value="collect_edit">采集并改品</option><option value="edit">仅改品</option><option value="publish">上架</option></select></label>');
      current.tabIndex=-1;
    }
    if(view!=='workbench'){
      host.querySelector('.wb-workspace').classList.add('wb-secondary');
      host.querySelector('[data-wb-action=settings]').insertAdjacentHTML('beforebegin',button('刷新连接','refresh'));
      // The extension has a live session. Keep the separate local trial notice outside it.
      const heading=host.hasAttribute('data-wb-extension')&&host.closest('.main')?.querySelector(':scope > .heading');
      if(heading){
        heading.querySelector('.connection')?.replaceWith(get('scope'));
        host.querySelector('.wb-toolbar').prepend(heading);
      }
    }
    if(publication){
      // Reuse the product list. Its status filters already carry the account totals.
      host.querySelector('.wb-workspace').classList.add('wb-goods','wb-publication');
      const products=host.querySelector('.wb-products');
      products.prepend(host.querySelector('.wb-note'));
      const tabs=get('tabs');
      tabs.setAttribute('role','group');
      tabs.setAttribute('aria-label','按当前账号的商品状态筛选');
    }
    if(view==='workbench'){
      host.querySelector('.wb-workspace').classList.add('wb-goods');
      host.querySelector('.wb-toolbar>div').insertAdjacentHTML('beforeend',
        button('工艺模板','templates','class="wb-link"')+button('新建采集','new-collection','class="primary" aria-haspopup="dialog"'));
      get('create').addEventListener('close',()=>{if(!get('create').open)resetCreate();},{signal});
    }
    if(view!=='workbench-tasks')arrangeProductTools();
    if(collection)integrateCollection();
    if(view==='workbench'){updateMode();updateShops();}
    paint();
  }
  function updateMode(){
    const form=get('start-form');if(!form)return;
    const mode=workflow;
    if(sessionScope){
      sessionScope.dataset.connected=String(Boolean(snapshot.connection?.erp?.connected));
      sessionScope.textContent=[connectionText(),snapshot.connection?.erp?.accountName||account].filter(Boolean).join(' · ');
    }
    const fromLinks=sourceMode==='links';
    const range=mode==='edit'?editSelection():null;
    const repeat=range?.entries.some(({row,skip})=>!skip&&row.status==='saved_verified');
    get('auto-field').hidden=fromLinks;
    get('url-field').hidden=!fromLinks;
    form.querySelector('[data-wb-action=links]').setAttribute('aria-pressed',String(fromLinks));
    form.querySelector('[data-wb-action=auto-source]').setAttribute('aria-pressed',String(!fromLinks));
    get('auto-edit').checked=collectMode==='collect_edit';
    get('shop').disabled=get('edit-options').hidden=mode==='collect';
    const parsed=!range&&fromLinks?linkedProducts(urls):null;
    const quantityInput=form.elements.quantity,value=range?String(range.count):fromLinks?linkQuantity:quantity;
    quantityInput.readOnly=Boolean(range);
    quantityInput.required=!parsed&&!range;
    quantityInput.placeholder=parsed?`自动 · ${parsed.urls.length}`:'填写件数';
    get('quantity-help').textContent=parsed?'默认按去重后的有效链接数采集。可填写件数，清空后恢复自动。':'以妙手 TikTok 未发布箱核验入箱的件数为准。';
    if(quantityInput.value!==value)quantityInput.value=value;
    const count=Number(value||parsed?.urls.length),suffix=Number.isSafeInteger(count)&&count>0?` · ${count} 件`:'';
    get('start').textContent=({collect_edit:'采集并改品',collect:'开始采集',edit:repeat&&range.entries.length===1?'再次改品':'开始改品'}[mode])+suffix;
    get('mode-help').textContent=mode==='collect'?`只采集，本次不调用 AI。入箱后可在「${collection?'工作台商品':'待改品'}」点「改品」。`:'逐件改品并保存到妙手，不自动上架。';
    get('edit-scope').hidden=!range;
    if(range)get('edit-scope').textContent=range.reason||`只修改${range.count===1?'这条':'可处理的'}妙手记录，不重新采集，也不会自动上架。`;
    get('repeat-note').hidden=!repeat;
    get('ai-limits').textContent=range?.manual?'使用已保存的手工文案，不调用 AI。':`AI 调用上限　每批 ${snapshot.settings?.maxApiCalls??30} 次，每件 ${snapshot.settings?.maxCallsPerProduct??4} 次`;
    get('cost').hidden=mode==='collect'||Boolean(range?.manual);
    get('cost').textContent=get('cost').hidden?'':'可能调用本人 AI 服务生成文案，费用以服务商账单为准。';
    if(parsed){
      const summary=get('link-summary');
      summary.textContent=`有效货源 ${parsed.urls.length} 件 · 重复 ${parsed.duplicates} 条 · 无效 ${parsed.invalid.length} 条`+
        (parsed.invalid.length?`，请核对第 ${parsed.invalid.slice(0,5).join('、')}${parsed.invalid.length>5?' 等':''} 行。`:'。只从指定链接采集。');
      form.elements.urls.setAttribute('aria-invalid',String(Boolean(parsed.invalid.length)));
    }
    const gaps=get('setup-gaps');
    if(gaps){
      const messages=mode!=='collect'&&received?editGaps():[];
      gaps.hidden=!messages.length;
      gaps.querySelector('span').textContent=messages.join(' · ');
    }
    remember();
  }
  function updateShops(){
    const select=get('shop');if(!select)return;
    if(document.activeElement===select||pointerDown)return;
    const list=shops().filter(item=>!item.site||String(item.site).toUpperCase()==='MX');
    const selected=resolveWorkbenchShop(list,shop||snapshot.settings?.temporaryShop);
    shop=selected?workbenchShopValue(selected):'';
    const html='<option value="">选择改品店铺</option>'+list.map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${workbenchShopValue(item)===shop?'selected':''}>${escapeHtml(workbenchShopLabel(item))}${item.site?' · '+escapeHtml(item.site):''}</option>`).join('');
    setMarkup(select,html);select.value=shop;
    const text=get('connection');if(text)text.textContent=connectionText();
  }
  function connectionText(){
    const connection=snapshot.connection||{};
    if(workflow==='edit')return connection.erp?.connected?'妙手会话已核对':connection.message||'请登录妙手并刷新连接';
    if(connection.erp?.connected&&connection.source?.connected)return '希音、妙手会话已核对';
    if(connection.message)return String(connection.message);
    if(connection.erp?.connected)return '妙手会话已核对；采集时将检查希音';
    return received?'请先在当前浏览器登录妙手和希音':'正在核对希音与妙手会话…';
  }
  function updateStats(counts){
    const el=get('stats');if(!el)return;
    if(publication){el.hidden=!recycle;if(!recycle)return;}
    const markup=[['全部商品',counts.all],['待改品',counts.collected],['待上架',counts.ready],['待复核',counts.review],['已上架',counts.published]].map(([label,count])=>`<div><small>${label}</small><strong>${received?count??'—':'—'}</strong></div>`).join('')+
      (view==='workbench'?button('刷新列表','refresh','class="wb-link"'):'');
    if(el.innerHTML!==markup)el.innerHTML=markup;
  }
  function publishSelectionHint(ready,pending){
    const excluded=selected.size-ready.length;
    if(!excluded)return '';
    const counts=new Map(),eligible=new Set(ready),toCheck=new Set(pending);
    const rows=new Map(selectedProducts().map(row=>[toId(row),row]));
    for(const id of selected){
      if(eligible.has(id))continue;
      const row=rows.get(id);
      const reason=toCheck.has(id)?'待查结果':!row?'状态待确认':row.publishPreparation?'上架准备待核对':
        row.pending?'操作待核对':row.status==='saved_verified'?'需重新核验':workbenchProductState(row).label;
      counts.set(reason,(counts.get(reason)||0)+1);
    }
    return ' · 跳过 '+excluded+' 件（'+[...counts].map(([reason,count])=>reason+' '+count).join('、')+'）';
  }
  function updateActions(){
    if(!localActive())return;
    for(const control of host.querySelectorAll('[data-wb-action="settings"],[data-wb-action="prepare-settings"]'))control.disabled=!received;
    const ids=[...selected],ready=selectionIds('readyIds'),pending=selectionIds('pendingIds'),retryable=selectionIds('issueIds');
    if(get('selected')){
      get('selected').textContent=`已选 ${selected.size} 件`;
      get('selected').hidden=!ids.length;
      get('selected').parentElement.hidden=!ids.length;
    }
    const container=get('bulk');if(container){
      const editable=publication?0:selectedProducts().filter(row=>!taskEditReason(row)).length;
      const rangeHint=recycle?'':publication?' · 可预览 '+ready.length+' 件'+publishSelectionHint(ready,pending):
        editable<ids.length?' · 可改品 '+editable+' 件 · 跳过 '+(ids.length-editable)+' 件':'';
      const cancel=ids.length?`<span class="muted">跨页保留${escapeHtml(rangeHint)}</span>${button('取消选择','clear-selection','class="wb-link"')}`:'';
      const markup=cancel+(recycle?`${button('恢复所选','restore',`data-wb-busy ${!ids.length||busy?'disabled':''}`)}${button('彻底删除','purge',`class="secondary-danger" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`:
      `${view==='workbench'?button('批量改品'+(ids.length?' · '+editable+' 件':''),'edit-selected',`class="${editable?'primary':''}" data-wb-busy ${!editable||busy?'disabled':''}`):''}${retryable.length?button('处理所选问题 '+retryable.length+' 件','retry-selected',`data-wb-busy ${busy?'disabled':''}`):''}${button(`预览上架${ready.length?' '+ready.length+' 件':''}`,'preview-publish',`class="wb-accent" data-wb-busy ${!ready.length||busy?'disabled':''}`)}${pending.length?button('查询上架结果','check-publish',`data-wb-busy ${busy?'disabled':''}`):''}${button('移入回收站','remove',`class="wb-link" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`);
      if(!pointerDown)setMarkup(container,markup);
    }
    const submit=get('start');
    if(submit){
      const run=allRuns().find(run=>!terminalRuns.has(run.status)&&!(workflow==='edit'&&workbenchWaitingForSource(run))),active=Boolean(run);
      const range=workflow==='edit'?editSelection():null;
      const changed=range&&rangeKey(range)!==confirmedRange;
      const reason=changed?'商品范围或状态已变化，请关闭后重新核对。':range?.reason||(workflow!=='collect'?editGaps().join(' · '):'');
      submit.disabled=Boolean(submitting||busy||!received||active||reason);
      const status=active&&workbenchRunDisplay(run);
      submit.title=active?`${modeNames[run.workflow]||'任务'} · ${run.id} · ${status.label} · ${status.note||run.stage||'请先核对对应批次。'}`:reason;
      const note=get('start-form').querySelector('[data-wb-start-blocker]');
      note.hidden=!active&&!changed;note.textContent=active||changed?submit.title:'';
    }
  }
  function rowActions(row,status,action){
    const attr=`data-id="${escapeHtml(toId(row))}"`;
    const history=button('处理记录','product-records',attr);
    const canEdit=view==='workbench'&&['collected','ready'].includes(status.key)&&!taskEditReason(row);
    const primary=canEdit?button(status.key==='ready'?'再次改品':'改品','edit-row',attr):'';
    const preview=workbenchPublishableIds([row],[toId(row)]).length?button('预览上架','preview-row',attr):'';
    const main=recycle?button('恢复','restore-one',attr):preview+primary||button(action,'open-detail',attr);
    const more=button('···','more-row','aria-label="更多商品操作" aria-expanded="false"');
    return main+more+`<div class="wb-more-menu" popover="auto">${button('查看详情','open-detail',attr)}${history}${recycle?'':button('移入本机回收站','remove-one',attr)}</div>`;
  }
  function productRows(rows){
    return rows.map(row=>{
      const id=toId(row),status=workbenchProductState(row),title=displayTitle(row);
      const action=({review:'处理问题',published:'查看上架结果',pending:'核对结果',running:'查看进度'})[status.key]||'查看详情';
      const blocked=publication&&status.key==='ready'&&!workbenchPublishableIds([row],[id]).length;
      const note=row.issue?.message||row.error||(blocked?(row.publishPreparation?'上架准备待核对':row.pending?'操作待核对':'需重新核验'):row.stage)||(status.key==='ready'?'保存核验通过':'');
      return `<tr data-wb-row="${escapeHtml(id)}" class="${selected.has(id)?'wb-selected-row':''}"><td><input type="checkbox" data-wb-select="${escapeHtml(id)}" aria-label="选择商品 ${escapeHtml(row.sid||title)}" ${selected.has(id)?'checked':''}></td>
        <td><div class="wb-product">${pickImage(row)}<div><strong title="${escapeHtml(title)}">${button(title,'detail',`class="wb-title-link" data-id="${escapeHtml(id)}"`)}</strong><small>${row.erpId?'妙手 ID '+escapeHtml(row.erpId)+'　·　':''}货源 ID：${escapeHtml(row.sid||'—')}</small></div></div></td>
        <td><span>SHEIN<small>墨西哥站 · MX</small></span></td><td>${escapeHtml(row.latestVerifiedModels?.join(' / ')||row.editModelEvidence?.latest?.join(' / ')||'—')}</td><td><span class="wb-state wb-state--${status.tone}">${escapeHtml(row.issue?.kind==='skip'?'已跳过':status.label)}</span>${row.issue?.kind&&row.issue.kind!=='skip'?`<small class="wb-issue-label">${escapeHtml(issueNames[row.issue.kind]||'待核对')}</small>`:''}${note?`<small class="wb-row-note" title="${escapeHtml(note)}">${escapeHtml(note)}</small>`:''}</td>
        <td>${escapeHtml(timestamp(updatedAt(row)))}<small>${escapeHtml(shopLabel(row.temporaryShop)||'')}</small></td><td><div class="wb-row-actions">${rowActions(row,status,action)}</div></td></tr>`;
    }).join('');
  }
  function productListHint(){
    if(recycle)return '这里只管理本机记录。恢复和彻底删除均不会改变妙手或店铺中的商品。';
    if(publication){
      if(filter==='pending')return '已提交或结果不明的商品，请勾选后查询上架结果，勿重复发布。';
      if(filter==='published')return '已确认上架的商品可在行内查看上架结果。';
      return '点「预览上架」选择目标店铺，核对商品后再确认提交。可勾选多件一起预览。';
    }
    switch(filter){
      case 'collected':return '点「改品」只处理这一件。要处理多件，勾选商品后点「批量改品」。';
      case 'ready':return '保存核验通过后，可点「再次改品」继续修改，或点「预览上架」选择店铺并确认提交。';
      case 'review':return '点「处理问题」查看原因。入箱核验中的商品请勿重复采集。';
      case 'pending':return '点「核对结果」查看上架进度，请勿重复发布。';
      case 'published':return '点「查看上架结果」核对已上架商品。';
      case 'running':return '点「查看进度」了解这件商品正在处理的步骤。';
      case 'candidate':return '这些商品尚未确认入箱。点商品标题查看详情。';
      default:return '在「待改品」中点「改品」，可直接处理已有商品。在「待上架」中可再次改品或预览上架。';
    }
  }
  function updateProducts(force=false){
    if(view==='workbench-tasks')return;
    const result=productPage();if(!queryLoading)page=result.page;
    for(const row of allProducts())for(const name of row.latestVerifiedModels||row.editModelEvidence?.latest||[])modelNames.add(name);
    setMarkup(get('model-list'),['未识别',...[...modelNames].sort()].map(name=>`<option value="${escapeHtml(name)}"></option>`).join(''));
    const tabs=[['all',recycle?'回收站':'全部',recycle?result.counts.removed:result.counts.all]];
    if(!recycle)for(const [id,label] of [['candidate','待采集'],['collected','待改品'],['running','处理中'],['ready','待上架'],['review','待复核'],['pending','上架待核对'],['published','已上架']]){
      if(result.counts[id]||filter===id||!['candidate','running','pending'].includes(id))tabs.push([id,label,result.counts[id]||0]);
    }
    const tabHtml=tabs.map(([id,label,count])=>{
      if(publication){
        return `<button type="button" class="wb-tab" data-wb-filter="${id}" aria-pressed="${filter===id}">${label} <small>${received?count??'—':'—'}</small></button>`;
      }
      return `<button type="button" class="wb-tab" role="tab" data-wb-filter="${id}" aria-selected="${filter===id}">${collection&&id==='all'&&!recycle?'全部状态':label} <small>${count}</small></button>`;
    }).join('');
    const tabHost=get('tabs');setMarkup(tabHost,tabHtml);updateBoxCount();
    const recycleButton=get('recycle');recycleButton.textContent=recycle?'返回商品':'回收站';
    const hint=host.querySelector('.wb-note');
    if(hint){
      hint.hidden=!publication&&!recycle&&!result.rows.length;
      hint.textContent=productListHint();
    }
    const rows=get('rows'),table=get('table'),signature=JSON.stringify([result.rows,[...selected],recycle,received,keyword,filter,issueKind,queryLoading]);
    if(force||signature!==lastListSignature){
      const focused=document.activeElement,selectionId=focused?.dataset?.wbSelect;
      const top=table.scrollTop,left=table.scrollLeft;
      const filtered=keyword.trim()||model.trim()||issueKind!=='all';
      const emptyTitle=!received?'正在读取工作台…':filtered?'没有找到匹配的商品':recycle?'回收站暂无商品':filter==='ready'?'暂无待上架商品':'暂无商品记录';
      const explanation=!received?'请稍候。':filtered?'请调整搜索条件或重置筛选。':recycle?'移入回收站的记录会显示在这里。':filter==='ready'?'商品保存并重开核验通过后，将显示在这里。':
        !publication&&filter!=='all'?'切换到「'+(collection?'全部状态':'全部')+'」查看其他商品。':
        !publication?'点「新建采集」添加商品，或从「更多」导入星轨导出的商品记录。':'创建采集任务，或导入本扩展此前导出的商品记录。';
      rows.innerHTML=queryLoading?'<tr><td colspan="7" class="wb-empty" role="status">正在读取所选范围…</td></tr>':result.rows.length?productRows(result.rows):`<tr><td colspan="7" class="wb-empty"><strong>${emptyTitle}</strong><p>${explanation}</p></td></tr>`;
      table.scrollTop=top;table.scrollLeft=left;lastListSignature=signature;
      if(selectionId)Array.from(rows.querySelectorAll('[data-wb-select]')).find(el=>el.dataset.wbSelect===selectionId)?.focus({preventScroll:true});
    }
    get('range').textContent=result.total?`显示第 ${(result.page-1)*result.pageSize+1}–${Math.min(result.page*result.pageSize,result.total)} 项，共 ${result.total} 项`:'共 0 项';
    get('page').textContent=`第 ${result.page} / ${result.pages} 页`;
    get('previous').disabled=queryLoading||result.page<=1;get('next').disabled=queryLoading||result.page>=result.pages;
    const status=get('query-status');status.hidden=!queryLoading;status.textContent=queryLoading?'正在读取所选范围…':'';
    const ids=result.rows.map(toId),selectAll=get('select-all');selectAll.checked=ids.length>0&&ids.every(id=>selected.has(id));selectAll.indeterminate=ids.some(id=>selected.has(id))&&!selectAll.checked;selectAll.disabled=!ids.length;
    updateStats(result.counts);updateActions();remember();
  }
  function runActions(run){
    const id=escapeHtml(run.id),actions=[];
    if(run.collectionClosed)return actions;
    const add=(label,action,attrs='',cardLabel='',detailLabel=label)=>actions.push({label,action,attrs:`data-id="${id}" ${attrs}`,cardLabel,detailLabel});
    const control=(command,label,primaryLabel)=>add(label,'run-control',`data-command="${command}"`,primaryLabel);
    const stop=()=>control('stop','停止任务');
    const blocker=run.collectionBlock?.runId;
    const showBlocker=()=>{
      if(blocker&&blocker!==run.id)actions.push({label:'查看阻塞批次',detailLabel:'查看阻塞批次',action:'run-detail',attrs:`data-id="${escapeHtml(blocker)}"`});
    };
    const collect=['collect','collect_edit'].includes(run.workflow);
    const review=Number(run.progress?.review??run.issues);
    const canRetryIssues=!collect&&!['publish','publish_reverify'].includes(run.workflow)&&(run.collectionActions?.retry??review);
    if(run.status==='waiting_verification'||run.status==='running'&&run.waiting?.automatic){
      add('去验证','open-verification','','去验证');
      if(run.status==='waiting_verification')add('验证完成，继续','resume-verification');
      stop();
    }else if(run.pending?.kind==='ai'){
      add('核对 AI 请求','ack-run-ai',`data-pending-id="${escapeHtml(run.pending.id||'')}"`);
    }else if(['queued','running','pausing','paused'].includes(run.status)){
      if(run.status==='paused')control('resume','继续','继续');
      else if(run.status!=='pausing')control('pause','暂停','暂停');
      stop();
    }else if(run.status==='stopping'){
      return actions;
    }else if(run.collectionQuota||run.collectionActions&&collect){
      const q=run.collectionQuota,actions=run.collectionActions||{};
      const hasUntouched=run.remaining>0&&(!q||q.available||run.workflow==='collect_edit'&&!q.shortfall);
      const canReplenish=q?.available&&!run.selectionExhausted&&!run.collectionFixed;
      if(actions.verify)add('核验入箱','verify-run-collection','','核验入箱');
      if(hasUntouched||canReplenish||!q&&run.stageKey==='discovery'&&!run.progress?.selected){
        const label=canReplenish&&!hasUntouched?'继续补采':'继续';
        add('继续','run-control','data-command="resume"','继续',label);
      }
      if(actions.claim)add('继续认领','claim-run-collection');
      if(actions.retry&&(run.workflow==='collect_edit'||!q||q.available))add('重试问题商品','retry-run-issues');
      showBlocker();
      if(['blocked','interrupted'].includes(run.status))stop();
    }else if(['blocked','interrupted','stopped','failed'].includes(run.status)){
      const resumable=Number(run.remaining)>0&&(run.status==='interrupted'||collect&&run.status==='blocked');
      const selecting=collect&&run.stageKey==='discovery'&&!run.progress?.selected;
      if(resumable||selecting)control(resumable?'resume':'retry','继续','继续');
      else if(!canRetryIssues&&(!collect||!review))control('retry','重新核对未完成步骤');
      if(canRetryIssues)add('重试问题商品','retry-run-issues');
      showBlocker();
    }else if(['finished','completed'].includes(run.status)&&(run.collectionActions?.retry??canRetryIssues)){
      add('重试问题商品','retry-run-issues');
    }
    return actions;
  }
  function runButtons(run,{card=false}={}){
    const actions=runActions(run);
    if(!card)return actions.map(({label,action,attrs})=>button(label,action,attrs)).join('');
    const primary=actions.find(action=>action.cardLabel);
    return primary?button(primary.cardLabel,primary.action,`class="primary" ${primary.attrs}`):'';
  }
  function taskHeaderActions(actions){
    const primary=actions.find(action=>action.cardLabel)||actions[0];
    if(!primary)return '';
    const more=actions.filter(action=>action!==primary);
    return (more.length?`<details class="wb-task-more"><summary>更多操作</summary><ul>${more.map(action=>`<li>${button(action.detailLabel,action.action,action.attrs)}</li>`).join('')}</ul></details>`:'')+
      button(primary.detailLabel,primary.action,`class="primary" ${primary.attrs}`);
  }
  function runProgressMarkup(run){
    const p=workbenchRunProgress(run),d=p.discovery,target=Number(run.quantity)||0;
    const remaining=Number(run.remaining??Math.max(0,target-p.processed)),selected=run.progress?.selected??p.processed+remaining;
    const collecting=['collect','collect_edit'].includes(run.workflow);
    const shortage=Math.max(0,target-selected);
    const selection=collecting?`<span>目标 <strong>${target}</strong></span><span>已选 <strong>${selected}</strong></span>${shortage?`<span>${['finished','completed'].includes(run.status)?'候选不足':'尚缺'} <strong>${shortage}</strong></span>`:''}`:'';
    const checked=run.collectionBlock?.checkedAt;
    const q=run.collectionQuota;
    if(q){
      const readback=run.collectionReadback;
      return `<div class="wb-progress-counts"><span>确认入箱 <strong>${q.success} / ${q.target}</strong> 件</span><span>还差 <strong>${q.shortfall}</strong> 件</span><span>进行中 ${q.active}</span><span>待核对 ${q.unknown}</span><span>待认领 ${q.claim}</span>${q.allocating?`<span>核验中 ${q.allocating}</span>`:''}<span>可补采 ${q.available}</span></div><p class="wb-discovery">本批商品 ${selected} · 已处理 ${p.processed} · 明确失败 ${q.failed} · 执行跳过 ${p.skipped} · 已选未处理 ${remaining}${run.workflow==='collect_edit'?` ｜ 改品完成 ${p.succeeded} · 待复核 ${p.review}`:''}</p>${collectionSummary(run.progress?.collection||{})}${Object.keys(d).length?`<p class="wb-discovery" data-wb-discovery>榜单已读 ${Number(d.scanned)||0} 张 · 重复或已采集 ${Number(d.duplicate)||0} · 无效卡片 ${Number(d.skipped)||0}</p>`:''}${readback?`<p class="wb-discovery">最近核验 · ${escapeHtml(timestamp(readback.at))} · 货源 ${escapeHtml(readback.sid)} · ${escapeHtml(readback.message)}</p>`:''}`;
    }
    return `<div class="wb-progress-counts">${selection}<span>已尝试 <strong>${p.processed}</strong> 件</span><span>成功 <strong>${p.succeeded}</strong></span><span>待复核 <strong>${p.review}</strong></span><span>执行跳过 <strong>${p.skipped}</strong></span><span>${collecting?'已选未处理':'未处理'} <strong>${remaining}</strong></span></div>${collectionSummary(run.progress?.collection||(collecting?{}:null))}${Object.keys(d).length?`<p class="wb-discovery" data-wb-discovery>选款 · 已扫描 ${Number(d.scanned)||0} · 符合 ${Number(d.eligible)||0} · 重复 ${Number(d.duplicate)||0} · 选款跳过 ${Number(d.skipped)||0}</p>`:''}${checked?`<p class="wb-discovery">阻塞货源最近核验 ${escapeHtml(timestamp(checked))}</p>`:''}`;
  }
  function collectionReceiptLabel(row){
    const presence={existing:row.stage==='原已在箱'?'':'原已在箱',appeared:'本轮首次查到',unknown:'入箱时间关系待确认'}[row.collectionPresence];
    const method={precheck:'采集前核验',direct:'执行后核验',readback:'通过回查确认'}[row.collectionMethod];
    return [row.erpId?'妙手 ID '+row.erpId:'',row.collectionReceiptSourceId?'入箱货源 '+row.collectionReceiptSourceId:'',row.collectionRecordAt?'箱内记录 '+row.collectionRecordAt:'',presence,row.collectionCheck==='tiktok_pending'?method:null,row.collectionCheckedAt?'最近核验 '+timestamp(row.collectionCheckedAt):''].filter(Boolean).join(' · ');
  }
  function runTimeline(run){
    const awaitingBox=run.stageKey==='collect_wait'||(run.collectionClosed&&run.collectionQuota?.allocating>0&&run.status==='incomplete');
    const key=awaitingBox&&!run.waiting?.phase?'box':stageKey(run);
    const list=run.workflow==='collect'?stages.slice(0,4):run.workflow==='publish'?[['source','商品核对'],['save','保存核验'],['publish','提交上架'],['publication','结果回查']]:run.workflow==='probe'?[['analysis','看图测试']]:stages;
    const at=list.findIndex(([id])=>id===key);
    return `<ol class="wb-stage-timeline" aria-label="任务处理阶段">${list.map(([id,label],index)=>`<li ${id===key?'aria-current="step"':''} class="${index<at?'wb-stage-done':''}"><span>${index+1}</span>${label}</li>`).join('')}</ol>`;
  }
  function waitingMarkup(run){
    const w=run.waiting||{};
    if(run.status!=='waiting_verification'&&!(run.status==='running'&&w.automatic))return '';
    let site=w.site||'当前网页';try{site=new URL(w.url).hostname;}catch{}
    const text=w.automatic?'请在原网页完成登录或安全验证。任务会自动核对账号、页面和采集结果。':'完成对应网页的验证后，在任务详情点击「验证完成，继续」。已发出的采集或写入会先核对结果。';
    return `<div class="wb-waiting" role="status"><strong>等待你完成安全验证</strong><p>${escapeHtml(site)}${w.sourceId?' · 当前验证页面货源 '+escapeHtml(w.sourceId):''}${w.phase?' · '+escapeHtml(phaseLabel(w.phase)):''}</p><p>${text}</p>${w.startedAt?`<small>已等待 <span data-wb-clock="${Number(w.startedAt)}">${elapsed(w.startedAt)}</span></small>`:''}</div>`;
  }
  function compactProgress(run,display){
    const q=run.collectionQuota,p=workbenchRunProgress(run);
    const total=Number(q?.target??run.quantity)||0,value=Number(q?.success??p.processed)||0;
    const closedShortfall=run.status==='incomplete'&&run.collectionClosed&&q?.shortfall>0&&!q.active&&!q.allocating&&!q.unknown&&!q.claim;
    const summary=q?[q.allocating?'核验中 '+q.allocating+' 件，后台继续查询，请勿重复采集':'',
      q.unknown?'待核对 '+q.unknown+' 件，名额已保留':'',q.claim?'待认领 '+q.claim+' 件':'',
      closedShortfall?'距入箱目标还差 '+q.shortfall+' 件':'',
      run.workflow==='collect_edit'?'已改品 '+p.succeeded+' 件':''].filter(Boolean).join(' · '):
      '成功 '+p.succeeded+' 件'+(p.review?' · 待复核 '+p.review+' 件':'')+(p.skipped?' · 跳过 '+p.skipped+' 件':'');
    const resultHint=collection&&run.workflow==='collect'&&run.status==='finished'?'到「工作台商品」查看入箱结果，按需点「改品」。':'可在工作台商品中查看入箱结果。';
    const detail=summary||(q&&!q.shortfall?resultHint:run.stage||display?.note||(display?'打开任务详情查看处理记录。':''));
    const caption=(q?'已入箱':'已处理')+' '+value+(total?' / '+total:'')+' 件';
    const name=['collect','collect_edit'].includes(run.workflow)?'希音墨西哥站':modeNames[run.workflow]||'商品处理';
    const percent=total?Math.min(100,Math.round(value/total*100)):0;
    if(!display)return `<div class="wb-progress-counts"><strong>${caption}</strong><span>${escapeHtml(detail)}</span></div>
      ${total?`<progress max="${total}" value="${value}" aria-label="${q?'入箱核验进度':'任务进度'}"></progress>`:''}`;
    return `<div class="wb-goods-batch wb-progress-counts">
        <span class="wb-goods-symbol wb-state--${display.tone}">${icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2')}</span>
        <div><div class="wb-current-title"><strong>${caption}</strong><span class="wb-state wb-state--${display.tone}">${escapeHtml(display.label)}</span></div>
        <p>${escapeHtml(detail)}</p></div>
      </div><div class="wb-goods-progress">
        <span class="wb-batch-name" title="${escapeHtml(run.id)}">${escapeHtml(name)} · 批次 ${escapeHtml(run.id)}</span>
        ${total?`<span>${percent}%</span><progress max="${total}" value="${value}" aria-label="${q?'入箱核验进度':'任务进度'}"></progress>`:''}
      </div>`;
  }
  function goodsTask(run,display){
    return `<section class="surface wb-current-task wb-goods-task">
      ${compactProgress(run,display)}
      <div class="wb-task-actions">${runButtons(run,{card:true})}${button('任务详情','run-detail',`class="wb-link" data-id="${escapeHtml(run.id)}"`)}</div>
      ${waitingMarkup(run)}
    </section>`;
  }
  function batchStatus(run,display){
    const tone=run.status==='stopped'?'muted':run.status==='failed'||display.label==='采集失败'?'danger':display.tone;
    return `<span class="wb-state wb-state--${tone}">${escapeHtml(display.label)}</span>`;
  }
  function batchCount(run){
    const q=run.collectionQuota,total=Number(q?.target??run.quantity)||0;
    const value=Number(q?.success??workbenchRunProgress(run).processed)||0;
    return {total,value,label:q?'确认入箱':'已处理',count:value+(total?' / '+total:'')+' 件'};
  }
  function batchList(rows,displays,run){
    if(!received)return '<p class="wb-empty" role="status">'+(error?'任务记录读取失败，请刷新记录。':'正在读取任务记录…')+'</p>';
    if(!rows.length){
      if(batchFilter!=='all')return '<div class="wb-empty"><strong>本页没有匹配的批次</strong><p>可切换到全部流程或翻页查看。</p></div>';
      return '<div class="wb-empty"><strong>暂无任务记录</strong><p>采集、改品和上架任务会在这里保留步骤与实际结果。</p>'+button('创建处理任务','navigate-workbench','class="primary"')+'</div>';
    }
    return `<table class="wb-runs-table" aria-label="本页任务批次"><tbody>${rows.map((item,index)=>{
      const id=escapeHtml(item.id),type=escapeHtml(modeNames[item.workflow]||'商品处理');
      const {label,count}=batchCount(item),selected=run?.id===item.id;
      return `<tr class="${selected?'wb-selected-row':''}">
        <td><button type="button" class="wb-batch-id" data-wb-action="inspect-run" data-id="${id}" aria-pressed="${selected}"><strong>${type}</strong><span>${id}</span></button></td>
        <td>${batchStatus(item,displays[index])}</td>
        <td><span>${label} ${count}</span><span>更新 ${escapeHtml(timestamp(updatedAt(item)))}</span></td>
        <td><div class="wb-row-actions">${runButtons(item)}${button('查看记录','run-detail',`data-id="${id}"`)}</div></td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function batchPanel(run,display){
    const {total,value,label,count}=batchCount(run);
    const q=run.collectionQuota,p=workbenchRunProgress(run),latest=run.collectionReadback;
    const source=run.sourceId||run.current;
    const wait=run.stageKey==='collect_wait'&&!terminalRuns.has(run.status);
    const note=wait?'正在核对妙手 TikTok 未发布箱，请勿重复采集。':display.note||run.stage||'任务记录已保存';
    const prefix='已确认入箱 '+count+'。';
    const guidance=q&&note.startsWith(prefix)?note.slice(prefix.length):note;
    const results=q?[['还差',q.shortfall],['核验中',q.allocating],['待核对',q.unknown],['待认领',q.claim],
      ['明确失败',q.failed],['已跳过',p.skipped],['改品完成',run.workflow==='collect_edit'?p.succeeded:0]]:
      [['成功',p.succeeded],['待复核',p.review],['已跳过',p.skipped],['未处理',run.remaining]];
    const counts=results.filter(([,n])=>Number(n)>0).map(([key,n])=>`<span>${key} <strong>${Number(n)}</strong> 件</span>`).join('');
    const expanded=get('current-task').querySelector('.wb-batch-summary details[open]')?.dataset.id===run.id;
    const stage=[
      wait?escapeHtml(run.attention||run.stage):'',
      source?(run.status==='waiting_verification'?'上一处理货源 ':'货源 ')+escapeHtml(source):'',
      run.stageStartedAt&&!terminalRuns.has(run.status)?`本阶段 <span data-wb-clock="${Number(run.stageStartedAt)}">${elapsed(run.stageStartedAt)}</span>`:''
    ].filter(Boolean).join(' · ');
    return `<section class="surface wb-current-task" aria-label="批次详情">
      ${button('返回批次列表','back-to-batches','class="wb-link"')}
      <div class="wb-current-title"><strong>${escapeHtml(modeNames[run.workflow]||'商品处理')}</strong>${batchStatus(run,display)}
        <span class="wb-task-actions">${runButtons(run,{card:true})}${button('任务详情','run-detail',`data-id="${escapeHtml(run.id)}"`)}</span></div>
      <p class="muted">批次 ${escapeHtml(run.id)} · 更新 ${escapeHtml(timestamp(updatedAt(run)))}</p>
      <div class="wb-batch-progress"><div><strong>${label}</strong><strong>${count}</strong></div>
        ${total?`<progress max="${total}" value="${value}" aria-label="${label}进度"></progress>`:''}
        ${guidance?`<p role="status">${escapeHtml(guidance)}</p>`:''}</div>
      ${runTimeline(run)}${stage?`<p class="muted">${stage}</p>`:''}${waitingMarkup(run)}
      <div class="wb-batch-summary">
        <h3>处理结果</h3>
        ${counts?`<div class="wb-batch-counts">${counts}</div>`:''}
        ${latest?`<p>最近核验 · ${escapeHtml(timestamp(latest.at))} · 货源 ${escapeHtml(latest.sid)} · ${escapeHtml(latest.message)}</p>`:''}
        <p class="muted">逐件结果和执行日志可在「任务详情」查看。</p>
        <details data-id="${escapeHtml(run.id)}" ${expanded?'open':''}><summary>查看全部统计</summary>${runProgressMarkup(run)}</details>
      </div>
    </section>`;
  }
  function updateTasks(){
    const attention=snapshot.verificationAttention,current=get('current-task'),history=get('tasks');
    const info=snapshot.runPageInfo||{page,pages:Math.max(1,Math.ceil(allRuns().length/pageSize)),pageSize,total:allRuns().length};
    const batchPage=snapshot.runPageInfo?allRuns():[...allRuns()].sort((a,b)=>updatedAt(b)-updatedAt(a)).slice((page-1)*pageSize,page*pageSize);
    const historyRows=batchFilter==='all'?batchPage:batchPage.filter(item=>item.workflow===batchFilter);
    // Both panes follow this page and filter. currentRun can belong to a different page.
    const active=currentRun();
    const rawRun=history?historyRows.find(item=>item.id===inspectedRun)||historyRows.find(item=>item.id===active?.id)||historyRows[0]:active;
    const run=attention&&!snapshot.connection?.erp?.connected&&String(rawRun?.id)===String(attention.runId||attention.id)?null:rawRun;
    const display=run&&workbenchRunDisplay(run);
    const historyDisplay=historyRows.map(item=>item===run?display:workbenchRunDisplay(item));
    refreshOpenCollection?.();
    const signature=JSON.stringify([run,display?.label,attention,history?[received,error,historyRows,historyDisplay.map(item=>item.label)]:[],info,queryLoading]);if(signature===lastTaskSignature)return;lastTaskSignature=signature;
    const attentionNode=get('verification-attention');if(attentionNode){const id=attention?.runId||attention?.id;attentionNode.innerHTML=attention&&id?`<section class="surface wb-verification-attention" role="status"><div><strong>当前任务等待登录或安全验证</strong><p>${escapeHtml(attention.site||'对应网页')}${attention.phase?' · '+escapeHtml(phaseLabel(attention.phase)):''}</p><p>${attention.canContinue===false?'请在原网页完成验证，任务会自动核对原账号和商品。':'请先完成对应网页的验证。继续时会重新核对原账号和商品，账号未确认前不展示历史商品。'}</p></div><div class="wb-task-actions">${button('前往验证页面','open-verification',`data-id="${escapeHtml(id)}"`)}${attention.canContinue===false?'':button('验证完成，继续','resume-verification',`class="primary" data-id="${escapeHtml(id)}"`)}</div></section>`:'';}
    if(current&&(collection||publication)){
      current.innerHTML=run?goodsTask(run,display):'';
    }else if(history){
      const split=history.closest('.wb-task-split');
      const focused=split.contains(document.activeElement)?document.activeElement.dataset:null;
      if(!run)split.classList.remove('wb-reading-batch');
      setMarkup(current,run?batchPanel(run,display):'');
      setMarkup(history,batchList(historyRows,historyDisplay,run));
      if(focused?.wbAction&&!split.contains(document.activeElement)){
        const control=Array.from(split.querySelectorAll('[data-wb-action]')).find(({dataset:d})=>
          d.wbAction===focused.wbAction&&d.id===focused.id&&d.command===focused.command);
        control?.focus({preventScroll:true});
      }
    }else if(current){
      const recent=collection&&run&&terminalRuns.has(run.status);
      const title=run?`<div class="wb-current-title"><strong>${view==='workbench-tasks'?'批次详情':recent?'最近任务':'当前任务'} · ${escapeHtml(modeNames[run.workflow]||'商品处理')}</strong><span class="wb-state wb-state--${display.tone}">${escapeHtml(display.label)}</span></div>`:'';
      const note=display?.note&&!(run.collectionReadback&&run.collectionIssue===display.note)?`<p class="muted wb-run-note">${escapeHtml(display.note)}</p>`:'';
      current.innerHTML=run?`<section class="surface wb-current-task${recent?' wb-recent-task':''}"><div>${title}${runProgressMarkup(run)}${recent?note:`<progress max="${Math.max(1,Number(run.quantity)||1)}" value="${run.collectionQuota?.success??workbenchRunProgress(run).processed}" aria-label="当前任务进度"></progress>${runTimeline(run)}${run.stageKey==='collect_wait'&&!terminalRuns.has(run.status)?`<div class="wb-waiting" role="status"><strong>${escapeHtml(run.attention||run.stage)}</strong><p>正在核对妙手 TikTok 未发布箱，请勿重复采集。</p></div>`:''}<p class="muted">${escapeHtml(display.note||run.stage||'任务记录已保存')}${run.sourceId||run.current?(run.status==='waiting_verification'?' · 上一处理货源 ':' · 货源 ')+escapeHtml(run.sourceId||run.current):''}${run.stageStartedAt&&!terminalRuns.has(run.status)?` · 本阶段 <span data-wb-clock="${Number(run.stageStartedAt)}">${elapsed(run.stageStartedAt)}</span>`:''}</p>${waitingMarkup(run)}`}</div><div class="wb-task-actions">${runButtons(run,{card:true})}${button('任务详情','run-detail',`class="wb-link" data-id="${escapeHtml(run.id)}"`)}</div></section>`:'';
    }
    if(!history)return;
    if(!queryLoading)page=Number(info.page)||1;
    history.setAttribute('aria-busy',String(queryLoading));
    get('task-range').textContent=`共 ${Number(info.total)||0} 批任务`;get('task-page').textContent=`第 ${Number(info.page)||1} / ${Number(info.pages)||1} 页`;get('task-previous').disabled=queryLoading||Number(info.page)<=1;get('task-next').disabled=queryLoading||Number(info.page)>=Number(info.pages);
  }
  function paint(){
    if(!localActive())return;
    if(pointerDown){pendingPaint=true;return;}
    pendingPaint=false;paintError();
    if(!collection){
      const erp=snapshot.connection?.erp;
      get('scope').dataset.connected=String(Boolean(erp?.connected));
      get('scope').textContent=['希音墨西哥站',erp?.connected?'妙手会话已核对':'妙手会话待核对',
        view!=='workbench'&&erp?.connected&&(erp.accountName||account),snapshot.settings?.temporaryShop&&'改品店铺：'+shopLabel(snapshot.settings.temporaryShop)].filter(Boolean).join(' · ');
    }
    updateShops();updateMode();updateProducts();updateTasks();
    if(view==='workbench-tasks')updateStats(snapshot.counts||workbenchProductPage(allProducts()).counts);
  }
  async function refresh({refreshConnection=false}={}){
    if(!localActive())return;
    if(refreshConnection)refreshConnectionPending=true;
    if(loading){refreshAgain=true;return;}
    loading=true;
    const requestConnection=refreshConnectionPending;refreshConnectionPending=false;
    const requestedKey=queryKey();
    try{
      const next=await request('state',{query:query(),selectedIds:[...selected],...(requestConnection?{refreshConnection:true}:{}),...(requestedKey===lastQueryKey?{knownRevision:snapshot.revision,knownQueryKey:snapshot.queryKey}:{})});
      if(!localActive())return;
      if(requestedKey!==queryKey()){refreshAgain=true;return;}
      const nextAccount=String(next?.connection?.erp?.accountId||'');
      const accountChanged=received&&account!==nextAccount;
      if(accountChanged){accountVersion++;selected.clear();selectionRows.clear();modelNames.clear();sourceCounts.clear();void collectionController?.refresh?.({refreshState:true});shop='';page=1;detailSerial++;invalidateModal();}
      if(received&&!accountChanged&&activeCollection==='tiktok'&&Array.isArray(next.runs)){
        const previous=new Map(allRuns().map(run=>[run.id,run.progress?.collection]));
        if(next.runs.some(run=>{
          const counts=run.progress?.collection||{},before=previous.get(run.id)||{};
          return ['new','claimed','verified'].some(key=>(counts[key]||0)>(before[key]||0));
        }))void collectionController?.refresh?.({refreshState:true});
      }
      account=nextAccount;snapshot=next?.unchanged&&!accountChanged?{...snapshot,...next}:{settings:{},products:[],runs:[],connection:{},...(snapshot.catalog?{catalog:snapshot.catalog}:{}),...next};
      const restartPage=accountChanged&&(next?.unchanged||Number(next?.pageInfo?.page)>1||Number(next?.runPageInfo?.page)>1);
      if(restartPage){snapshot.products=[];snapshot.runs=[];if(snapshot.pageInfo)snapshot.pageInfo={...snapshot.pageInfo,page:1};if(snapshot.runPageInfo)snapshot.runPageInfo={...snapshot.runPageInfo,page:1};refreshAgain=true;}
      if(!Array.isArray(snapshot.products))snapshot.products=[];
      if(!Array.isArray(snapshot.runs))snapshot.runs=[];
      const valid=snapshot.selection?.ids?new Set(snapshot.selection.ids.map(String)):snapshot.pageInfo?null:new Set(allProducts().map(toId));if(valid)selected=new Set([...selected].filter(id=>valid.has(id)));
      for(const row of allProducts())if(selected.has(toId(row)))selectionRows.set(toId(row),row);
      for(const id of selectionRows.keys())if(!selected.has(id))selectionRows.delete(id);
      if(!received&&!shop)shop=snapshot.settings.temporaryShop||'';
      if(accountChanged){
        commandError='';
        if(view==='workbench-tasks'){
          inspectedRun='';batchFilter='all';get('batch-filter').value='all';
          get('tasks').closest('.wb-task-split').classList.remove('wb-reading-batch');
        }
        if(get('create')?.open)get('create').close();
        if(view==='workbench'){resetCreate();quantity='';linkQuantity='';urls='';get('start-form').elements.urls.value='';}
      }
      received=true;error=commandError;queryLoading=restartPage;lastQueryKey=restartPage?'':queryKey();paint();
    }catch(cause){if(localActive()){queryLoading=false;error=cause?.message||'读取工作台失败，请重试。';paintError();updateProducts();updateTasks();}}
    finally{loading=false;if(refreshAgain){refreshAgain=false;queueMicrotask(()=>void refresh());}}
  }
  function closeModal(){if(dialogToken&&modal.dataset.workbenchOwner===dialogToken&&modal.open)modal.close();}
  function invalidateModal(){
    if(!dialogToken||modal.dataset.workbenchOwner!==dialogToken)return;
    dialogAbort?.abort();if(modal.open)modal.close();
    modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;modal.innerHTML='';dialogToken='';
  }
  function openModal(title,body,footer='',{wide=false,drawer=false,taskHeader}={}){
    if(!localActive())return null;
    if(modal.open&&modal.dataset.workbenchOwner!==dialogToken){alert('请先关闭当前弹窗。');return null;}
    dialogAbort?.abort();dialogAbort=new AbortController();const dialogSignal=dialogAbort.signal;
    dialogToken=globalThis.crypto?.randomUUID?.()||String(Date.now());modal.dataset.workbenchOwner=dialogToken;
    const owner=dialogToken;
    modal.classList.add('wb-modal');modal.classList.toggle('wb-modal-drawer',drawer);
    const close=button('×','close-dialog','class="modal-close" aria-label="关闭弹窗"');
    const header=taskHeader?`<div><h2>${escapeHtml(title)}</h2>${taskHeader.status}</div><div class="wb-task-detail-actions">${taskHeader.actions}${close}</div>`:`<div><h2>${escapeHtml(title)}</h2></div>${close}`;
    modal.innerHTML=`<section class="modal-layout ${wide?'modal-layout--wide':'modal-layout--compact'} wb-dialog${taskHeader?' wb-task-dialog':''}"><header class="modal-head">${header}</header><div class="modal-body" data-wb-dialog-body>${body}</div>${footer?`<footer class="modal-foot">${footer}</footer>`:''}</section>`;
    modal.addEventListener('click',event=>{const target=event.target.closest('[data-wb-action]');if(target?.dataset.wbAction==='close-dialog')closeModal();},{signal:dialogSignal});
    modal.addEventListener('close',()=>{if(!modal.open&&modal.dataset.workbenchOwner===owner){modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;}},{signal:dialogSignal});
    if(!modal.open)modal.showModal();return {node:modal,signal:dialogSignal,owner};
  }
  const dialogActive=context=>localActive()&&!context.signal.aborted&&context.node.open&&context.node.dataset.workbenchOwner===context.owner;
  async function confirmDialog(title,message,label='确认'){
    const context=openModal(title,`<p class="wb-confirm-text">${escapeHtml(message)}</p>`,button('取消','close-dialog')+button(label,'confirm','class="primary"'));
    if(!context)return false;
    return new Promise(resolve=>{
      let accepted=false;
      context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=confirm]')){accepted=true;closeModal();}},{signal:context.signal});
      context.node.addEventListener('close',()=>{if(!context.node.open)resolve(accepted);},{signal:context.signal});
      context.signal.addEventListener('abort',()=>resolve(false),{once:true});
      signal.addEventListener('abort',()=>resolve(false),{once:true});
    });
  }
  function renderConnectionNotice(){return snapshot.connection?.erp?.connected?'':`<p class="notice">尚未确认妙手登录会话。请在当前浏览器登录妙手后刷新工作台；店铺选项来自实际授权会话。</p>`;}

  function renderModelSettings(settings){
    const mode=settings.modelsMode||(settings.latestModels?.length?'manual':'auto');
    const sources=snapshot.modelCatalog?.sources||[],usable=usableModelSources(snapshot.modelCatalog);
    const names=new Set(usable.flatMap(source=>source.models));
    return `<section><div class="wb-section-head"><h3>机型资料</h3>${button('更新资料','refresh-models','class="wb-link"')}</div>
      <label>机型获取方式<select name="modelsMode"><option value="auto" ${mode==='auto'?'selected':''}>自动获取</option><option value="manual" ${mode==='manual'?'selected':''}>人工指定</option></select></label>
      <p class="muted">${names.size?'已读取 '+names.size+' 个官方机型。':'官方机型资料暂不可用。'}改品以来源规格和妙手 SKU 共同支持的机型为准。</p>
      <details><summary>查看机型与核对来源</summary>${sources.map(source=>`<article class="wb-model-source"><a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.name)}</a><p>${usable.includes(source)?'已核对 '+source.models.length+' 个':'资料待核对'} · ${source.checkedAt?escapeHtml(new Date(source.checkedAt).toLocaleString('zh-CN',{hour12:false})):'尚无成功记录'}${source.error?' · 本次更新失败，保留上次成功资料':''}</p><p class="muted">${escapeHtml((source.models||[]).join('、'))}</p></article>`).join('')}</details>
      <fieldset data-wb-manual-models ${mode==='manual'?'':'hidden disabled'}><label>优先处理的机型<textarea name="latestModels" rows="3" placeholder="每行一个完整机型名称">${escapeHtml((settings.latestModels||[]).join('\n'))}</textarea></label></fieldset>
      <label>默认改品店铺<select name="temporaryShop"><option value="">选择店铺</option>${shops().filter(item=>String(item.site||'MX').toUpperCase()==='MX').map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${resolveWorkbenchShop(shops(),settings.temporaryShop)?.id===item.id?'selected':''}>${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label>
    </section>`;
  }
  function settingsDraft(form){
    const values=Object.fromEntries(new FormData(form));
    return {...snapshot.settings,...values,
      latestModels:form.elements.latestModels.value.split(/[\n,，]+/).map(value=>value.trim()).filter(Boolean),
      maxApiCalls:Number(values.maxApiCalls),maxCallsPerProduct:Number(values.maxCallsPerProduct)};
  }
  function showSettings(draftSettings){
    if(!received)return alert('正在读取工作台设置，请稍候。');
    const settings=draftSettings||snapshot.settings||{};
    const context=openModal('工作台设置',`${renderConnectionNotice()}<form data-wb-settings class="wb-settings-form"><section><div class="wb-section-head"><h3>本人 AI</h3>${button('打开 AI 配置','ai-settings','class="wb-link"')}</div><p class="muted">沿用插件配置中的服务地址、模型与本次会话密钥。</p><div class="wb-settings-actions">${button('测试文字与结构化输出','probe')}${snapshot.readiness?.capabilityReady?'<span>当前服务和模型已通过能力测试。</span>':snapshot.readiness?.message?`<span>${escapeHtml(snapshot.readiness.message)}</span>`:''}</div></section>
    ${renderModelSettings(settings)}
    <section><details><summary>AI 调用额度</summary><div class="wb-two-fields"><label>每批最多调用次数${field('maxApiCalls',settings.maxApiCalls??30,'type="number" min="1" max="1000" step="1" required')}</label><label>每件最多调用次数${field('maxCallsPerProduct',settings.maxCallsPerProduct??4,'type="number" min="1" max="10" step="1" required')}</label></div><p class="muted">调用次数会持久保存；未知结果不自动重发。费用以本人服务商的实际账单为准。</p></details></section></form>`,button('取消','close-dialog')+button('保存设置','save-settings','class="primary"'),{wide:true});
    if(!context)return;
    context.node.addEventListener('change',event=>{if(event.target.name==='modelsMode'){const manual=context.node.querySelector('[data-wb-manual-models]');manual.hidden=manual.disabled=event.target.value!=='manual';}},{signal:context.signal});
    context.node.addEventListener('click',event=>{const action=event.target.closest('[data-wb-action]')?.dataset.wbAction;
      if(action==='ai-settings'){closeModal();onOpenAiSettings();}
      if(action==='probe')void probe();
      if(action==='refresh-models'){
        const draft=settingsDraft(context.node.querySelector('[data-wb-settings]'));
        const button=event.target.closest('button');button.disabled=true;button.textContent='更新中…';
        void command('refreshModels',{},'机型资料读取已完成。').then(()=>{if(dialogActive(context))showSettings(draft);}).catch(()=>{}).finally(()=>{if(dialogActive(context)){button.disabled=false;button.textContent='更新资料';}});
      }
      if(action==='save-settings')void (async()=>{
        const form=context.node.querySelector('[data-wb-settings]');if(!form.reportValidity())return;
        const next=settingsDraft(form);
        try{await command('settings',{settings:next},'工作台设置已保存。');if(dialogActive(context)){shop=next.temporaryShop;closeModal();updateShops();updateMode();updateActions();}}catch{}
      })();
    },{signal:context.signal});
  }
  async function probe(){
    closeModal();
    if(!await confirmDialog('测试本人 AI','将向插件配置中的 AI 服务发送一次文字与结构化输出测试，按该服务商规则计费。测试不会处理商品。','开始测试'))return;
    try{await command('probe',{},'当前模型已通过能力测试。');showSettings();}catch{}
  }
  async function ensureCatalog(){if(catalog().length)return catalog();const data=await request('catalog',{});if(!localActive())return [];snapshot.catalog=Array.isArray(data)?{entries:data}:data;return catalog();}
  async function showTemplates(){
    if(!catalog().length){const loadingDialog=openModal('工艺模板','<p class="wb-loading" role="status">正在读取工艺目录…</p>',button('返回工作台','close-dialog'));if(!loadingDialog)return;try{await ensureCatalog();if(!dialogActive(loadingDialog))return;}catch(cause){if(dialogActive(loadingDialog)){alert(cause?.message||'工艺目录读取失败。');closeModal();}return;}}
    const list=catalog();
    const context=openModal('工艺模板',`<p class="muted">按工艺目录查看名称与参考图。改品沿用妙手商品当前的 SKU。</p><label class="wb-template-search">搜索工艺模板<input type="search" data-wb-template-search placeholder="输入工艺或模板名称"></label><div class="wb-template-grid" data-wb-template-grid></div>`,button('返回工作台','close-dialog'),{wide:true});
    if(!context)return;
    const draw=needle=>context.node.querySelector('[data-wb-template-grid]').innerHTML=list.filter(entry=>String(entry.name||entry).includes(needle)).map(entry=>{const name=entry.name||entry;const image=imageSource(entry.image?.startsWith('references/')?'workbench-assets/'+entry.image.replace(/^references\//,''):entry.image||'');return `<article>${image?`<img alt="" loading="lazy" src="${escapeHtml(image)}">`:''}<strong>${escapeHtml(name)}</strong></article>`;}).join('')||(catalog().length?'<p class="wb-empty">没有匹配该关键词的工艺模板。</p>':'<p class="wb-empty">工艺目录为空。</p>');
    draw('');context.node.querySelector('[data-wb-template-search]').addEventListener('input',event=>draw(event.target.value.trim()),{signal:context.signal});
  }
  function batchItemMarkup(rows,run,canRetry){
    const collecting=['collect','collect_edit'].includes(run.workflow);
    return `<ul class="wb-batch-items">${rows.map(row=>{
      const attrs=`data-id="${escapeHtml(row.id)}"`;
      const allocating=row.awaitingAllocation||row.collectionSlot==='allocating';
      const verify=collecting&&!allocating&&!row.awaitingSubmissionResponse&&(row.collectionPending||row.collectionSlot==='unknown')&&workbenchRecordItemPending(row);
      const retry=canRetry&&row.retryable&&row.outcome==='review'&&row.collectionSlot!=='claim'&&
        (!run.collectionQuota||run.collectionQuota.available>0||row.collectionSlot==='success');
      const failed=row.collectionSlot==='failed'&&row.outcome==='review';
      const outcome=allocating?(longInboxWait(row.collectionStartedAt,Date.now())?'待核对':'等待入箱核验'):row.awaitingSubmissionResponse?'提交结果未确认':row.collectionCheck==='not_in_box'?'本轮未入箱':verify?'入箱回执待核对':row.collectionSlot==='claim'?'已在公用采集箱':failed?(row.collectionCheck==='failed_current'?'采集失败':'采集流程失败'):
        ({success:'成功',review:'待复核',skip:'已跳过',skipped:'已跳过',pending:'待处理'}[row.outcome]||workbenchProductState(row).label);
      const notes=[...new Set([phaseLabel(row.stage),row.error,collectionReceiptLabel(row)].filter(value=>value&&value!==outcome))];
      const title=escapeHtml(row.title&&!/^[-+−]?\s*\d[\d.,]*\s*%$/.test(row.title)?row.title:'待获取商品名');
      const titleMarkup=row.title?.length>90?`<details class="wb-batch-title"><summary><span>${title}</span></summary><p>${title}</p></details>`:`<strong>${title}</strong>`;
      const check=verify||allocating||row.awaitingSubmissionResponse?collectionCheckProgress(row):'';
      return `<li><div>${titleMarkup}<small>货源 ${escapeHtml(row.sid||row.id)}</small>${notes.length?`<small>${escapeHtml(notes.join(' · '))}</small>`:''}
        ${check?`<small>${escapeHtml(check)}</small>`:''}</div><span class="wb-batch-item-status${failed&&!verify?' wb-batch-item-status--failed':''}">${escapeHtml(outcome)}</span>
        ${verify?button('核验这件','verify-batch-item',attrs):retry?button('重试这件','retry-batch-item',attrs):''}</li>`;
    }).join('')}</ul>`;
  }
  function recordPager(info,label,action,total=info?.total){
    if(!info||Number(info.pages)<=1)return '';
    const page=Number(info.page)||1,pages=Number(info.pages)||1;
    return `<div class="wb-task-record-pager">${button('上一页'+label,action+'-previous',`data-page="${page-1}" ${page<=1?'disabled':''}`)}<span class="wb-record-page">第 ${page} / ${pages} 页 · 共 ${Number(total)||0} 条</span>${button('下一页'+label,action+'-next',`data-page="${page+1}" ${page>=pages?'disabled':''}`)}</div>`;
  }
  function callRecordsMarkup(calls){
    return `<div class="wb-call-records">${calls.map(call=>{
      const kind={analysis:'工艺分析',copy:'西语文案',probe:'能力测试'}[call.kind]||'AI 请求';
      const status={completed:'已返回',failed:'明确失败',unknown:'结果待核对',sending:'请求中',acknowledged:'已登记核对'}[call.status]||call.status||'已记录';
      const diagnostic=call.diagnostic;
      const stage={STAGE_BUILD_PAYLOAD:'组包阶段',STAGE_DISPATCH_FETCH:'发送请求阶段',STAGE_RECEIVE_RESPONSE:'接收响应阶段'}[diagnostic?.stage];
      const http=Number.isInteger(diagnostic?.httpStatus)?'HTTP '+diagnostic.httpStatus:'';
      const meta=[call.startedAt?timestamp(call.startedAt):'',stage,http,call.receipt?.id||call.id,Number.isFinite(call.receipt?.usage?.total_tokens)?call.receipt.usage.total_tokens+' tokens':''].filter(Boolean);
      return `<p><strong>${escapeHtml(kind)}</strong> · ${escapeHtml(call.model||call.receipt?.model||'已配置模型')} · ${escapeHtml(status)}${meta.length?`<small>${escapeHtml(meta.join(' · '))}</small>`:''}</p>`;
    }).join('')||'<p>本页暂无 AI 调用记录。</p>'}</div>`;
  }
  function taskRecords(data,run,opened){
    const actions=runActions(run),rows=data.items||[],pending=rows.filter(workbenchRecordItemPending),processed=rows.filter(row=>!workbenchRecordItemPending(row));
    const section=(name,label,body)=>`<details class="wb-task-record-section" data-wb-section="${name}" ${opened.includes(name)?'open':''}><summary>${label}</summary>${body}</details>`;
    const display=workbenchRunDisplay(run);
    const drawer=Boolean(collection||publication);
    const duplicateSummary=drawer&&run.collectionQuota&&display.note.startsWith('已确认入箱 ')&&
      (run.collectionQuota.allocating||display.label==='采集完成');
    const waiting=waitingMarkup(run),note=display.note&&!duplicateSummary?`<p class="wb-task-detail-note muted">${escapeHtml(display.note)}</p>`:'';
    const status=waiting?'等待验证':!run.collectionQuota&&run.collectionActions?.claim&&!run.collectionActions?.verify&&terminalRuns.has(run.status)?'待认领':display.label;
    const tone=run.collectionQuota?display.tone:status==='已完成'?'good':['queued','running'].includes(run.status)&&!run.waiting?'active':'warning';
    const header={status:`<p class="wb-task-dialog-state">${escapeHtml(modeNames[run.workflow]||'商品处理')} <span class="wb-state wb-state--${tone}">${escapeHtml(status)}</span></p>`,actions:taskHeaderActions(actions)};
    const pendingMarkup=pending.length?`<section class="wb-task-pending"><h3>待处理商品</h3>${batchItemMarkup(pending,run,actions.some(action=>action.action==='retry-run-issues'))}</section>`:
      waiting?'':`<p class="wb-task-detail-empty">${data.itemPageInfo?.pendingTotal?'本页':'本批'}无待处理事项。</p>`;
    const progress=`<div class="wb-task-log-summary">${runProgressMarkup(run)}</div>`;
    const events=`<ol class="wb-events">${recordEventsMarkup(data.events)||'<li>本页暂无步骤记录。</li>'}</ol>`;
    const callTotal=data.callTotal??run.callCount??data.calls.length;
    const ai=callTotal||data.calls.length?section('ai','AI 调用记录',callRecordsMarkup(data.calls)+recordPager(data.pageInfo,' AI 记录','records',callTotal)):'';
    const history=section('processed','已处理商品',processed.length?batchItemMarkup(processed,run,false):'<p class="muted">本页暂无已处理商品。</p>')+
      section('logs','执行日志',progress+events+recordPager(data.pageInfo,'日志','records'))+ai;
    const stage=drawer&&!terminalRuns.has(run.status)?[
      escapeHtml(run.attention||run.stage||''),
      run.sourceId||run.current?(run.status==='waiting_verification'?'上一处理货源 ':'货源 ')+escapeHtml(run.sourceId||run.current):'',
      run.stageStartedAt?`本阶段 <span data-wb-clock="${Number(run.stageStartedAt)}">${elapsed(run.stageStartedAt)}</span>`:''
    ].filter(Boolean).join(' · '):'';
    const summary=drawer?`<div class="wb-task-summary">${compactProgress(run)}${runTimeline(run)}${stage?`<p class="muted">${stage}</p>`:''}</div>`:'';
    return openModal('任务详情',`${summary}${waiting}${note}${pendingMarkup}${recordPager(data.itemPageInfo,'商品','item')}<div class="wb-task-records">${history}</div>`,'',{taskHeader:header,drawer});
  }
  function runRecordAction(clicked,run,refreshRecords){
    if(!run||busy)return;
    const action=clicked.dataset.wbAction,runId=run.id;
    if(action==='verify-run-collection')void verifyBatchCollection(runId).then(refreshRecords).catch(()=>{});
    if(action==='claim-run-collection')void command('retryIssues',{runId,claim:true},'已继续核对认领。').then(refreshRecords).catch(()=>{});
    if(action==='retry-run-issues')void retryIssues([],runId,run.workflow);
    if(action==='run-control')void command('control',{runId,command:clicked.dataset.command}).then(refreshRecords).catch(()=>{});
    if(action==='open-verification'||action==='resume-verification')void command(action==='open-verification'?'openVerification':'resumeVerification',{runId}).then(refreshRecords).catch(()=>{});
    if(action==='run-detail')void showRecords(null,clicked.dataset.id);
    if(action==='ack-run-ai')void acknowledgeRunAi(runId,clicked.dataset.pendingId);
  }
  async function showRecords(id,runId,recordPage=1,itemPage=1,opened=[],liveDialog=null){
    const row=allProducts().find(item=>toId(item)===String(id)),run=allRuns().find(item=>String(item.id)===String(runId));
    let data={run,events:[],calls:[],items:[]};
    if(isPaged()){
      const scopeVersion=accountVersion,loadingDialog=liveDialog||openModal(runId?'任务详情':'商品处理记录','<p class="wb-loading" role="status">正在读取本页记录…</p>',button('关闭记录','close-dialog'),{wide:true});if(!loadingDialog)return;
      try{
        data=await request('records',{...(runId?{runId}:{id}),page:recordPage,pageSize:20,itemPage})||{};
        if(!dialogActive(loadingDialog)||scopeVersion!==accountVersion)return;
      }catch(cause){if(!liveDialog&&dialogActive(loadingDialog)){alert(cause?.message||'记录读取失败。');closeModal();}return;}
    }else{
      data.events=run?.events||allRuns().flatMap(item=>(item.events||[]).filter(event=>String(event.productId??event.id??event.sid??'')===String(id)||Boolean(row?.sid)&&String(event.sid??'')===String(row.sid)));
      data.calls=run?.calls||[];data.items=Object.values(run?.items||{});
    }
    const recordRun=runId?data.run:null;
    if(liveDialog&&(!recordRun||recordRun.id!==runId||pointerDown||busy))return;
    const scrollTop=liveDialog?.node.querySelector('[data-wb-dialog-body]')?.scrollTop;
    if(liveDialog)opened=Array.from(liveDialog.node.querySelectorAll('[data-wb-section][open]'),node=>node.dataset.wbSection);
    if(runId&&!recordRun){alert('任务记录已变化，请刷新后重试。');closeModal();return;}
    data.events=Array.isArray(data.events)?data.events:[];data.calls=Array.isArray(data.calls)?data.calls:[];
    const context=recordRun?taskRecords(data,recordRun,opened):openModal('商品处理记录',
      `<p class="muted">货源 ${escapeHtml(row?.sid||id)}</p><ol class="wb-events">${recordEventsMarkup(data.events)||'<li>本页暂无步骤记录。</li>'}</ol>${data.calls.length?'<h3>本页 AI 调用记录</h3>'+callRecordsMarkup(data.calls):''}`,
      recordPager(data.pageInfo,'记录','records')+button('关闭记录','close-dialog'),{wide:true});
    if(!context)return;
    if(scrollTop)context.node.querySelector('[data-wb-dialog-body]').scrollTop=scrollTop;
    // Reuse state polling. Only re-read this local page when this batch's
    // collection result changes, including the long-wait label transition.
    if(recordRun?.collectionQuota&&(recordRun.collectionQuota.allocating||!terminalRuns.has(recordRun.status))){
      const stamp=item=>JSON.stringify([item.status,workbenchRunDisplay(item).label,item.collectionQuota]);
      const previous=stamp(recordRun);
      let refreshing=false;
      refreshOpenCollection=()=>{
        if(!dialogActive(context)){refreshOpenCollection=null;return;}
        if(refreshing||busy||pointerDown)return;
        const latest=snapshot.currentRun?.id===runId?snapshot.currentRun:allRuns().find(item=>item.id===runId);
        if(!latest?.collectionQuota||updatedAt(latest)<updatedAt(recordRun)||stamp(latest)===previous)return;
        refreshing=true;
        void showRecords(id,runId,recordPage,itemPage,[],context).finally(()=>{refreshing=false;});
      };
      context.signal.addEventListener('abort',()=>{refreshOpenCollection=null;},{once:true});
    }
    const reload=(eventsPage=recordPage,productsPage=itemPage)=>{
      if(!dialogActive(context))return;
      const sections=Array.from(context.node.querySelectorAll('[data-wb-section][open]'),node=>node.dataset.wbSection);
      return showRecords(id,runId,eventsPage,productsPage,sections);
    };
    context.node.addEventListener('click',event=>{
      const menu=context.node.querySelector('.wb-task-more[open]');
      if(menu&&!event.target.closest('.wb-task-more summary'))menu.open=false;
      const clicked=event.target.closest('[data-wb-action]'),action=clicked?.dataset.wbAction;
      if(!action||clicked.disabled||busy)return;
      if(action==='records-previous'||action==='records-next')void reload(Number(clicked.dataset.page));
      if(action==='item-previous'||action==='item-next')void reload(recordPage,Number(clicked.dataset.page));
      if(action==='verify-batch-item')void command('verifyCollection',{id:clicked.dataset.id,runId},'已更新这件商品的核验结果。').then(()=>reload()).catch(()=>{});
      if(action==='retry-batch-item')void retryIssues([clicked.dataset.id],runId,recordRun.workflow);
      runRecordAction(clicked,recordRun,()=>reload());
    },{signal:context.signal});
    context.node.addEventListener('keydown',event=>{
      const menu=context.node.querySelector('.wb-task-more[open]');
      if(event.key==='Escape'&&menu){event.preventDefault();event.stopPropagation();menu.open=false;menu.querySelector('summary').focus();}
    },{signal:context.signal});
  }
  function pendingIdentifier(row){return row.pending?.id||row.pending?.operationId||'';}
  function reuseMarkup(row){const reuse=row.reuse;if(!reuse)return '<p class="wb-note">处理前会重新核对来源、图片和 AI 配置；符合条件的已有结果可复用。</p>';const statuses={reused:'已复用',compatible:'可复用',valid:'可复用',invalidated:'需重新处理',missing:'尚无结果',unavailable:'待核对',manual:'保留手工文案',manual_basis:'保留手工保存依据',generated:'已有生成结果',unknown:'待重新核对'};const parts=['analysis','copy'].map(key=>{const item=reuse[key];if(!item)return '';const status=typeof item==='string'?item:item.status;return `<div><strong>${key==='analysis'?'工艺分析':'文案'}：${escapeHtml(statuses[status]||status||'待核对')}</strong>${item.reason?`<p>${escapeHtml(item.reason)}</p>`:''}</div>`;}).join('');return `<section class="wb-reuse" data-wb-reuse><h3>AI 结果复用</h3>${parts||`<p>${escapeHtml(reuse.reason||'执行前仍需核对当前来源及配置。')}</p>`}${Number.isFinite(reuse.nextCalls)?`<p class="wb-note">继续处理预计调用 ${reuse.nextCalls} 次 AI，以实际核验后的执行记录为准。</p>`:''}</section>`;}
  function mismatchMarkup(row){
    const values=row.verificationDifferences||row.saveDifferences||row.issue?.differences||[];
    if(!Array.isArray(values)||!values.length)return '';
    const labels={title:'标题',description:'描述',images:'描述图片',sku:'SKU'};
    const display=value=>typeof value==='string'?value:JSON.stringify(value,null,2);
    const items=values.map(value=>{
      const field=typeof value==='string'?value:value.field;
      const expected=(row.publishPreparation?.expected||row.saveExpected)?.[field],actual=row.saveActual?.[field];
      const compare=expected!==undefined||actual!==undefined?'<div class="wb-two-fields"><div><small>预期内容</small><pre>'+escapeHtml(display(expected)??'尚未取得')+'</pre></div><div><small>重开实读</small><pre>'+escapeHtml(display(actual)??'尚未取得')+'</pre></div></div>':'';
      return '<li><strong>'+escapeHtml(labels[field]||field||'内容')+'</strong>：'+escapeHtml(value.message||'与预期内容不一致，请在妙手核对。')+compare+'</li>';
    });
    return '<section class="wb-mismatches" data-wb-mismatches><h3>保存核验差异</h3><ul>'+items.join('')+'</ul></section>';
  }
  async function showDetail(id){
    let row=allProducts().find(item=>toId(item)===String(id))||selectionRows.get(String(id));
    if(isPaged()){
      const scopeVersion=accountVersion,serial=++detailSerial,loadingDialog=openModal('改品详情','<p class="wb-loading" role="status">正在读取商品详情…</p>',button('返回列表','close-dialog'),{wide:true,drawer:true});if(!loadingDialog)return;
      try{const data=await request('detail',{id:String(id)});if(!dialogActive(loadingDialog)||scopeVersion!==accountVersion||serial!==detailSerial)return;row=data?.product||data;if(toId(row)!==String(id))throw Error('商品详情与所选记录不一致，请刷新。');}catch(cause){if(dialogActive(loadingDialog)){alert(cause?.message||'商品详情读取失败。');closeModal();}return;}
    }
    if(!row)return alert('商品记录已变化，请刷新后重试。');
    const status=workbenchProductState(row),draft=row.manualDraft||row.draft||row.verified||{},historicalDraft=row.historicalDraft;
    const modelEvidence=row.editModelEvidence;
    const images=Array.isArray(row.sourceImages)?row.sourceImages:Array.isArray(row.source?.urls)?row.source.urls:[];
    const preparation=row.publishPreparation;
    const canReverify=!row.removed&&!row.pending&&row.verified&&(preparation?preparation.phase==='prepare'&&preparation.acknowledgedAt:row.status==='publish_failed');
    const locked=Boolean(row.removed||row.pending||preparation||uncertainStatuses.has(row.status)||['published','publish_failed','publishing','processing','collecting','saving'].includes(row.status));
    const pendingKind=row.pending?.kind||'';
    const canVerifyCollection=!row.removed&&!preparation&&!row.pending?.awaitingAllocation&&!row.pending?.awaitingSubmissionResponse&&
      !(row.pending?.responseRequired&&row.pending?.awaitingSubmissionNotice)&&!['not_in_box','common_allocating','allocation_pending'].includes(row.collectionCheck)&&
      (['collect','claim'].includes(pendingKind)||!row.pending&&['needs_review','collected'].includes(row.status));
    const recoveryActions=[
      canVerifyCollection?button('核验入箱','verify-collection'):'',
      !row.removed&&(preparation?.phase==='save'||row.saveExpected&&['save','fill'].includes(pendingKind))?button(preparation?'核验发布店铺保存结果':'核验保存结果','detail-check-save'):'',
      !row.removed&&!preparation&&(uncertainStatuses.has(row.status)||row.status==='publish_failed')?button('查询上架结果','detail-check-publish'):'',
      pendingKind==='ai'?button('核对 AI 请求','ack-ai'):'',
      ['prepareShop','template','fill'].includes(pendingKind)||preparation&&pendingKind==='save'?button(preparation?'登记发布准备核对':'登记妙手核对','ack-erp'):'',
      canReverify?button(preparation?'重新核验发布准备':'失败重整','detail-reverify-publish'):'',
      row.issue?.retryable&&!row.pending&&!preparation&&row.status!=='publish_failed'?button('处理这件问题','retry-detail'):''
    ].join('');
    // A pending AI/save operation owns its recovery controls, even on legacy rows
    // without a separate collected flag. Only collection issues use this short view.
    if(!preparation&&!row.verified&&!row.collected&&!row.collectionVerified&&(['collect','claim'].includes(pendingKind)||!row.pending&&['candidate','needs_review'].includes(row.status))&&!row.analysis&&!row.draft&&!row.historicalDraft){
      const context=openModal('采集核验',`<div class="wb-detail-product">${pickImage(row)}<div><h3>${escapeHtml(displayTitle(row))}</h3><p>货源 ID ${escapeHtml(row.sid||'—')} · 妙手 ID ${escapeHtml(row.erpId||'待核对')}</p></div></div><p>${escapeHtml(row.error||row.stage||'等待确认入箱。')}</p><p class="muted">${escapeHtml(collectionCheckProgress(row))}</p><p class="muted">确认进入 TK 采集箱后可改品。</p>`,button('返回列表','close-dialog')+(canVerifyCollection?button('核验入箱','verify-collection'):''),{wide:true,drawer:true});
      context?.node.addEventListener('click',event=>{
        if(event.target.closest('[data-wb-action=verify-collection]')&&!busy)void command('verifyCollection',{id:toId(row)},'已查询当前入箱状态。').then(()=>showDetail(toId(row))).catch(()=>{});
      },{signal:context.signal});
      return;
    }
    const saveReason=locked?'请先处理当前操作或待核对回执。':row.manualSaveReason??'';
    let sourceLink='';
    try{const url=row.sourceUrl||row.url;if(sourceId(url)===String(row.sid))sourceLink='<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(url)+'">查看货源 ↗</a>';}catch{}
    const context=openModal('改品详情',`<div class="wb-detail-product">${pickImage(row)}<div><h3>${escapeHtml(displayTitle(row))}</h3><p>妙手 ID：${escapeHtml(row.erpId||'尚未核对')} · 货源 ID：${escapeHtml(row.sid||'—')} ${sourceLink}</p><span class="wb-state wb-state--${status.tone}">${escapeHtml(status.label)}</span></div></div>
      ${row.collectionCheckedAt?`<p class="muted">${escapeHtml(collectionReceiptLabel(row))}</p>`:''}
      ${row.error?`<p class="notice error">${escapeHtml(row.error)}</p>`:''}${row.pending?`<p class="notice">上次${{ai:' AI 请求',collect:'采集',claim:'认领',save:'保存',publish:'发布'}[pendingKind]||'操作'}结果需要核对，请先处理下方核验操作。</p>`:''}
      ${preparation?`<p class="notice">发布准备核对店铺：${escapeHtml(preparation.shop||preparation.shopId)}。核验通过后需重新预览并确认上架。</p>`:''}
      <section class="wb-detail-section"><h3>机型核对</h3><dl>${[['货源规格',modelEvidence?.sourceModels],['妙手 SKU',modelEvidence?.sku],['共同支持',modelEvidence?.supported],['最新机型',modelEvidence?.latest]].map(([label,values])=>`<dt>${label}</dt><dd>${escapeHtml(values?.join(' / ')||'待核对')}</dd>`).join('')}</dl><p class="muted">改品店铺 ${escapeHtml(shopLabel(row.temporaryShop)||'尚未选择')}</p></section>
      <section class="wb-copy-comparison"><section class="wb-detail-section wb-original-copy"><h3>来源商品</h3>${imageSource(images[0]||productImage(row))?`<img class="wb-source-hero" src="${escapeHtml(imageSource(images[0]||productImage(row)))}" alt="来源商品主图" referrerpolicy="no-referrer">`:''}<small>完整原标题</small><strong>${escapeHtml(row.sourceTitle||row.source?.title||'尚未读取来源标题')}</strong><pre>${escapeHtml(row.source?.text||row.sourceProof?.features||'尚未取得可核对的来源原文。')}</pre>${row.editOriginal?.description?`<small>妙手原描述</small><pre>${escapeHtml(row.editOriginal.description)}</pre>`:''}</section><form data-wb-detail-form><section class="wb-detail-section"><h3>西班牙语文案</h3><label>西语标题 · 上限 300 字符<textarea name="title" maxlength="300" rows="2" required ${locked?'disabled':''}>${escapeHtml(draft.title||(historicalDraft?'':row.title)||'')}</textarea></label><label>西语描述 · 上限 6000 字符<textarea name="description" maxlength="6000" rows="5" required ${locked?'disabled':''}>${escapeHtml(draft.description||'')}</textarea></label></section></form></section>
      ${reuseMarkup(row)}${mismatchMarkup(row)}
      ${historicalDraft?`<section class="wb-detail-section" data-wb-historical-draft><h3>导入的历史文案（仅供参考）</h3><p class="muted">历史内容未应用到当前商品，也不代表本次已保存或通过核验。</p><label>历史西语标题<textarea rows="2" readonly>${escapeHtml(historicalDraft.title||'')}</textarea></label><label>历史西语描述<textarea rows="5" readonly>${escapeHtml(historicalDraft.description||'')}</textarea></label></section>`:''}
      <section class="wb-detail-section"><div class="wb-section-head"><h3>描述图片</h3><small>来源产品图 · ${images.length} 张</small></div><div class="wb-source-images">${images.map((url,index)=>{const safe=imageSource(url);return safe?`<img src="${escapeHtml(safe)}" alt="来源产品图 ${index+1}" loading="lazy" referrerpolicy="no-referrer">`:'';}).join('')||'<p class="muted">尚未读取来源产品图。</p>'}</div></section>
      ${status.key==='ready'&&row.verified?'<div class="wb-verified"><strong>保存核验通过</strong><p>已重新打开同一商品，内容与 SKU 应用结果已核对。</p></div>':''}
      <div class="wb-detail-recovery">${recoveryActions}</div>
      <p class="wb-note">${escapeHtml(saveReason||'手工文案保存并重开核验，本次不调用 AI。')}</p>`,
      button('返回列表','close-dialog')+button('保存并核验','save-detail',`class="primary" title="${escapeHtml(saveReason)}" ${saveReason?'disabled':''}`),{wide:true,drawer:true});
    if(!context)return;
    const detailAccount=accountVersion,reopen=()=>{if(dialogActive(context)&&detailAccount===accountVersion){closeModal();void showDetail(id);}};
    context.node.addEventListener('click',event=>{
      const action=event.target.closest('[data-wb-action]')?.dataset.wbAction;
      if(action==='retry-detail'){closeModal();void retryIssues([toId(row)],row.issue?.runId||row.runId||row.lastRunId);}
      if(action==='verify-collection')void command('verifyCollection',{id:toId(row)},'已查询当前入箱状态。').then(reopen).catch(()=>{});
      if(action==='detail-check-publish')void command('checkPublish',{ids:[toId(row)]},'已查询上架结果。').then(reopen).catch(()=>{});
      if(action==='detail-check-save')void command('checkSave',{id:toId(row)},'已重新打开并查询保存结果。').then(reopen).catch(()=>{});
      if(action==='detail-reverify-publish'&&canReverify){closeModal();showPublishReverification(row);}
      if(action==='ack-ai')void (async()=>{closeModal();if(await confirmDialog('核对 AI 请求','请先在本人 AI 服务后台核对本次请求与费用。确认后只解除这条未知请求的阻断，不会自动重新生成。','我已核对服务记录'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row),...(row.version!==undefined?{version:row.version}:{})},'核对已记录。请自行决定是否重新生成。');}catch{}})();
      if(action==='ack-erp')void (async()=>{closeModal();if(await confirmDialog('登记妙手核对',preparation?'请在本次发布准备的目标店铺核对实际内容。登记只解除本次操作锁，保存结果仍需核验。':'请先在妙手核对该货源的改品店铺、SKU 模板和编辑内容。登记后不会自动保存或发布，重新处理需手动发起。','我已核对妙手商品'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row),...(row.version!==undefined?{version:row.version}:{})},'妙手核对已记录。');if(preparation)await showDetail(id);}catch{}})();
      if(action==='save-detail')void (async()=>{const form=context.node.querySelector('[data-wb-detail-form]');if(!form.reportValidity())return;const values=Object.fromEntries(new FormData(form)),saveButton=context.node.querySelector('[data-wb-action=save-detail]');saveButton.disabled=true;try{await command('saveDraft',{id:toId(row),title:values.title,description:values.description});if(detailAccount!==accountVersion)return;await command('start',{workflow:'edit',quantity:1,urls:[],ids:[toId(row)],manualOnly:true},'已创建保存核验任务。');if(dialogActive(context))closeModal();}catch{if(dialogActive(context))saveButton.disabled=false;}})();
    },{signal:context.signal});
  }
  function publishShopOptions(list,selected){
    const counts=new Map();
    for(const item of list){
      const label=workbenchShopLabel(item);
      counts.set(label,(counts.get(label)||0)+1);
    }
    return list.map(item=>{
      const label=workbenchShopLabel(item);
      const suffix=counts.get(label)>1?' · 店铺 ID '+workbenchShopValue(item):'';
      return `<option value="${escapeHtml(workbenchShopValue(item))}" ${item===selected?'selected':''}>${escapeHtml(label+suffix)}</option>`;
    }).join('');
  }
  function publishItems(products){
    return `<div class="wb-publish-products">${products.map(row=>{
      const title=row.verified?.title||displayTitle(row)||row.sid;
      const fields=[row.erpId&&'妙手 ID '+row.erpId,'货源 '+(row.collectionReceiptSourceId||row.sid||'—'),row.template];
      const prices=[row.price!=null&&row.price!==''&&'价格 '+row.price,row.stock!=null&&row.stock!==''&&'库存 '+row.stock].filter(Boolean);
      return `<div>${pickImage(row)}<span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(fields.filter(Boolean).join(' · '))}</small>${prices.length?'<small>'+escapeHtml(prices.join(' · '))+'</small>':''}</span></div>`;
    }).join('')}</div>`;
  }
  function publishEditShop(row){
    const id=row.editShopId||row.temporaryShop||row.verifiedShopId;
    const saved=resolveWorkbenchShop(shops(),id);
    return saved?workbenchShopLabel(saved)+' · '+workbenchShopValue(saved):String(id||'未记录');
  }
  function publishShopSummary(preview){
    const edits=[...new Set(preview.products.map(publishEditShop))];
    return `<div class="wb-publish-shop">
      <div><span class="wb-publish-icon" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5 4h14l3 6a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 10zM4 13v7h16v-7M10 20v-5h4v5"/></svg></span>
        <div><strong>${escapeHtml(preview.shop)}</strong><small>墨西哥站 MX · 店铺 ID ${escapeHtml(preview.shopId||'—')}</small></div>
        <span class="wb-state wb-state--active">上架店铺</span>
      </div>
      <div><span>改品时使用的店铺</span><span>${escapeHtml(edits.join('、'))}</span></div>
    </div>`;
  }
  function showPublishReverification(row){
    const preparation=row.publishPreparation,preferred=preparation?.shopId||row.finalShopId||row.publicationReceipt?.shopId||row.finalShop||row.verifiedShopId||row.temporaryShop;
    const list=shops().filter(item=>(!item.site||String(item.site).toUpperCase()==='MX')&&(!preparation||String(workbenchShopValue(item))===String(preparation.shopId)));
    const selected=resolveWorkbenchShop(list,preferred);
    const context=openModal(preparation?'重新核验发布准备':'失败重整',`<div class="wb-publish-view">
      ${publishItems([row])}
      <label>核验店铺<select data-wb-reverify-shop><option value="">请选择授权的墨西哥店铺</option>${publishShopOptions(list,selected)}</select></label>
      <div class="wb-publish-message">请先在妙手排查原问题。重整会核对标题、描述、描述图和 SKU，换店时会重新关联并保存。核验后仍需重新预览并确认上架。</div>
    </div>`,button('取消','close-dialog')+button('开始重整核验','confirm-reverify','class="primary"'));
    const scopeVersion=accountVersion;
    context?.node.querySelector('[data-wb-action=confirm-reverify]').addEventListener('click',async event=>{
      const shop=context.node.querySelector('[data-wb-reverify-shop]').value;
      if(!shop||scopeVersion!==accountVersion)return alert('请选择当前账号实际授权的墨西哥店铺。');
      const trigger=event.currentTarget;trigger.disabled=true;
      try{await command('reverifyPublish',{id:toId(row),shop,version:row.version},'已创建发布店铺重整核验任务。');if(dialogActive(context))closeModal();}
      catch{if(dialogActive(context))trigger.disabled=false;}
    },{signal:context.signal});
  }
  async function previewPublish(rowId){
    const ids=rowId?workbenchPublishableIds(productPage().rows,[rowId]):selectionIds('readyIds');
    if(!ids.length)return alert('请先选择已通过保存核验的商品。');
    selectPublishShop(ids);
  }
  function selectPublishShop(ids,previous=''){
    const list=shops().filter(item=>!item.site||String(item.site).toUpperCase()==='MX');
    const single=ids.length===1&&productPage().rows.find(row=>toId(row)===ids[0]);
    const selected=resolveWorkbenchShop(list,previous);
    const context=openModal('选择上架店铺',`<div class="wb-publish-view">
      ${renderConnectionNotice()}
      ${single?publishItems([single]):'<strong>本次预览 '+ids.length+' 件商品</strong>'}
      ${list.length?`<label>当前账号已授权的墨西哥站店铺
        <select data-wb-publish-shop size="${Math.min(5,Math.max(2,list.length))}">
          <option value="" hidden ${selected?'':'selected'}>请选择上架店铺</option>${publishShopOptions(list,selected)}
        </select></label>
        <div class="wb-publish-message" data-wb-publish-hint role="status"></div>`:
        '<div class="wb-publish-message is-warning">未读取到已授权的墨西哥站店铺，请刷新连接后重试。</div>'}
    </div>`,button('取消','close-dialog')+button(`预览上架 · ${ids.length} 件`,'load-publish','class="primary" disabled'));
    if(!context||!list.length)return;
    const picker=context.node.querySelector('[data-wb-publish-shop]'),trigger=context.node.querySelector('[data-wb-action=load-publish]');
    const hint=context.node.querySelector('[data-wb-publish-hint]');
    const sync=()=>{
      trigger.disabled=!picker.value||picker.disabled;
      const picked=resolveWorkbenchShop(list,picker.value);
      hint.textContent=(picked?.id?'墨西哥站 MX · 店铺 ID '+picked.id+'。':'上架店铺由你单独选择。')+'预览只核对商品，不会提交上架。';
      context.node.querySelector('[data-wb-preview-error]')?.remove();
    };
    picker.addEventListener('change',sync,{signal:context.signal});sync();
    trigger.addEventListener('click',()=>void loadPublishPreview(context,ids,picker.value,trigger),{signal:context.signal});
  }
  async function loadPublishPreview(context,ids,value,trigger){
    if(!dialogActive(context)||trigger.disabled||!value)return;
    const scopeVersion=accountVersion,caption=trigger.textContent,picker=context.node.querySelector('[data-wb-publish-shop]');
    trigger.disabled=true;trigger.textContent='正在核对…';if(picker)picker.disabled=true;
    context.node.querySelector('[data-wb-preview-error]')?.remove();
    try{
      const preview=await command('previewPublish',{ids,shop:value});
      if(!dialogActive(context)||scopeVersion!==accountVersion)return;
      const rows=preview?.products;
      if(!preview?.shop||!Array.isArray(rows)||rows.length!==ids.length||rows.some((row,index)=>toId(row)!==ids[index])||
        (preview.shopId&&String(preview.shopId)!==value)||(preview.site&&preview.site!=='MX')){
        throw new Error('上架预览与所选商品或店铺不一致，请重新读取。');
      }
      const data={...preview,shopId:preview.shopId||value};
      if(rows.some(row=>row.targetCheck==='different'))showPublishDifferences(data,ids);
      else showPublishConfirmation(data,ids);
    }catch(error){
      if(!dialogActive(context))return;
      const note=document.createElement('div');
      note.dataset.wbPreviewError='';note.className='wb-publish-message is-warning';note.setAttribute('role','alert');
      note.textContent=error?.message||'暂时无法核对商品，请重试。';
      context.node.querySelector('.wb-publish-view').append(note);
    }
    finally{if(dialogActive(context)){trigger.disabled=false;trigger.textContent=caption;if(picker)picker.disabled=false;}}
  }
  function bindPublishNavigation(context,preview,ids){
    const options={signal:context.signal};
    context.node.querySelector('[data-wb-action=publish-back]').addEventListener('click',()=>selectPublishShop(ids,preview.shopId),options);
    context.node.querySelector('[data-wb-action=publish-again]').addEventListener('click',event=>void loadPublishPreview(context,ids,preview.shopId,event.currentTarget),options);
  }
  function showPublishDifferences(preview,ids){
    const conflicts=preview.products.filter(row=>row.targetCheck==='different');
    const context=openModal('核对目标店铺的商品',`<div class="wb-publish-view">
      ${publishShopSummary(preview)}
      <div class="wb-publish-message is-warning" role="alert">${conflicts.length} 件商品的目标店标题与上次核验不同，整批尚未提交。</div>
      ${conflicts.map(row=>`<div class="wb-publish-compare">
        <div class="wb-publish-count"><strong>标题对照</strong><small>妙手 ID ${escapeHtml(row.erpId||'—')}</small></div>
        <div><span class="wb-state wb-state--good">已核验</span><b>上次保存的标题</b><p>${escapeHtml(row.verified?.title)}</p></div>
        <div><span class="wb-state wb-state--warn">不一致</span><b>${escapeHtml(preview.shop)} · 当前标题</b><p>${escapeHtml(row.targetTitle||'（空标题）')}</p></div>
      </div>`).join('')}
      <small>请先在妙手核对目标店商品，再重新读取标题。此处不会覆盖商品内容。</small>
    </div>`,button('返回选店','publish-back')+button('重新核验发布准备','publish-again','class="primary"'));
    if(context)bindPublishNavigation(context,preview,ids);
  }
  function showPublishConfirmation(preview,ids){
    const {products,shop:name,token}=preview,expires=Number(preview.expiresAt??(Date.now()+600000));
    if(!token||!Number.isFinite(expires))return alert('上架预览未返回有效确认，请重新读取。');
    const count=products.length,matched=products.filter(row=>row.targetCheck==='matched').length;
    const models=count===1&&Array.isArray(products[0].draft?.models)?products[0].draft.models.join('、'):'';
    const changeShop=products.some(row=>String(row.verifiedShopId||row.editShopId||'')!==String(preview.shopId));
    const context=openModal('上架预览',`<div class="wb-publish-view">
      ${publishShopSummary(preview)}
      <div class="wb-publish-count"><strong>确认上架 ${count} 件商品</strong>
        <span class="wb-state wb-state--${matched===count?'good':'warn'}">${matched===count?'目标店标题一致':(count-matched)+' 件目标店标题待核验'}</span>
      </div>
      ${publishItems(products)}
      <div class="wb-publish-checks">
        ${models?`<div><span>适配机型</span><span>${escapeHtml(models)}</span></div>`:''}
        ${matched!==count?'<div>未读取到部分商品在目标店的标题，暂以已保存内容预览。</div>':''}
        <div>确认后${changeShop?'，换店商品会重新关联并保存，':''}核对标题、描述、描述图和 SKU，通过后才提交上架。</div>
      </div>
      <label>请输入「发布到 ${escapeHtml(name)}」<input data-wb-confirm-text autocomplete="off" placeholder="发布到 ${escapeHtml(name)}"></label>
      <small data-wb-publish-notice role="status">本次确认有效至 ${escapeHtml(timestamp(expires))}，仅可提交一次。</small>
    </div>`,button('返回选店','publish-back')+button('取消','close-dialog')+button('重新预览','publish-again','class="primary" hidden')+button(`确认上架 · ${count} 件`,'confirm-publish','class="primary" disabled'));
    if(!context)return;
    bindPublishNavigation(context,preview,ids);
    const input=context.node.querySelector('[data-wb-confirm-text]'),submit=context.node.querySelector('[data-wb-action=confirm-publish]');
    const note=context.node.querySelector('[data-wb-publish-notice]'),back=context.node.querySelector('[data-wb-action=publish-back]');
    const expired=()=>{
      if(!dialogActive(context))return;
      submit.disabled=input.disabled=submit.hidden=true;
      context.node.querySelector('[data-wb-action=publish-again]').hidden=false;
      note.className='wb-publish-message is-warning';note.textContent='上架预览已过期，尚未提交。请重新预览并输入确认文字。';
    };
    const timer=setTimeout(expired,Math.max(0,expires-Date.now()));
    context.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
    context.node.addEventListener('close',()=>{if(!context.node.open)clearTimeout(timer);},{signal:context.signal});
    input.addEventListener('input',()=>{submit.disabled=input.disabled||input.value!=='发布到 '+name||Date.now()>=expires;},{signal:context.signal});
    submit.addEventListener('click',async()=>{
      if(!dialogActive(context)||submit.disabled||input.disabled||input.value!=='发布到 '+name)return;
      if(Date.now()>=expires)return expired();
      clearTimeout(timer);submit.disabled=input.disabled=back.disabled=true;
      submit.textContent='正在提交…';
      try{
        await command('confirmPublish',{token,typed:input.value},'上架任务已提交，请在任务记录查看实际结果。');
        if(dialogActive(context))closeModal();
      }catch(error){
        if(!dialogActive(context))return;
        note.className='wb-publish-message is-warning';
        note.textContent=(error?.message||'未收到确认结果。')+' 请先查看任务记录，避免重复提交。';
        submit.textContent='请核对任务记录';
      }
    },{signal:context.signal});
  }
  async function mutation(action,ids){
    if(!ids.length)return;
    const labels={remove:['移入回收站',`将所选 ${ids.length} 件本机商品记录移入回收站？这不会删除妙手或店铺中的商品。`,'移入回收站'],restore:['恢复记录',`恢复所选 ${ids.length} 件本机商品记录？`,'恢复所选'],purge:['彻底删除记录',`将彻底删除所选 ${ids.length} 件本机记录，无法从回收站恢复。`,'彻底删除']};
    const [title,message,label]=labels[action];if(!await confirmDialog(title,message,label))return;
    try{await command(action,{ids},'本机记录已更新。');selected.clear();updateProducts(true);}catch{}
  }
  async function verifyBatchCollection(runId){
    const result=await command('verifyCollectionBatch',{runId});
    const results=result?.results||[],confirmed=results.filter(row=>row.collectionCheck==='tiktok_pending').length,errors=results.filter(row=>row.collectionCheck==='query_error').length;
    alert(`已核验 ${results.length} 件 · 确认在箱 ${confirmed} 件${errors?' · 查询异常 '+errors+' 件':''}`);
  }
  async function acknowledgeRunAi(runId,pendingId){
    if(!await confirmDialog('核对 AI 测试请求','请先在本人 AI 服务后台核对这次测试请求与费用。登记后不会自动重新测试。','我已核对服务记录'))return;
    try{await command('acknowledge',{runId,pendingId},'测试请求核对已记录，可自行决定是否重新测试。');}catch{}
  }
  async function retryIssues(ids=[],runId,mode){
    if(!runId){const groups=new Map();for(const row of selectedProducts().filter(row=>ids.includes(toId(row)))){const sourceRun=row.issue?.runId||row.runId||row.lastRunId;if(!sourceRun)continue;if(!groups.has(sourceRun))groups.set(sourceRun,[]);groups.get(sourceRun).push(toId(row));}
      if(groups.size===1){[runId,ids]=groups.entries().next().value;}
      else if(groups.size>1){const context=openModal('按原任务处理问题','<p>所选问题来自不同任务。每次选择一批处理，其他勾选记录继续保留。</p><label>原处理任务<select data-wb-retry-run>'+[...groups].map(([id,items])=>`<option value="${escapeHtml(id)}">${escapeHtml(id)} · ${items.length} 件</option>`).join('')+'</select></label>',button('返回列表','close-dialog')+button('处理这一批所选','retry-group','class="primary"'));if(context)context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=retry-group]')){const id=context.node.querySelector('[data-wb-retry-run]').value;closeModal();void retryIssues(groups.get(id),id);}},{signal:context.signal});return;}
      else return alert('请从原任务的「处理本批问题」入口继续，以保留调用记录与额度。');
    }
    const run=allRuns().find(row=>row.id===runId);
    const billing=(mode||run?.workflow)==='collect'?'此次仅采集。':'涉及改品时，后续步骤可能调用本人 AI 并计费。';
    if(!await confirmDialog('重试问题商品',`仅重试${ids.length?'所选 '+ids.length+' 件':'本批符合条件的'}商品。保留成功结果及已有调用记录。${billing}`,'重试问题商品'))return;
    try{await command('retryIssues',{runId,...(ids.length?{ids}:{})},'已按原任务继续处理符合条件的问题。');}catch{}
  }
  async function exportRecords(){
    const scopeVersion=accountVersion;
    if(!await confirmDialog('导出商品记录','导出当前妙手账号 '+account+' 的商品和可参考文案。完整任务日志、AI 密钥和上架资格不在文件中。','导出 JSON')||scopeVersion!==accountVersion)return;
    try{const data=await command('export');if(!localActive()||scopeVersion!==accountVersion)return;const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=safeFilename();link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch{}
  }
  host.addEventListener('submit',event=>{
    if(event.target!==get('start-form'))return;event.preventDefault();
    void(async()=>{
      const form=event.target;if(!get('create').open||submitting||busy||get('start').disabled||!form.reportValidity())return;
      const mode=workflow,scopeVersion=accountVersion,targetShop=shop;
      const range=mode==='edit'?editSelection():null;
      if(range&&(!range.ready||rangeKey(range)!==confirmedRange))return alert(range.reason||'商品范围已变化，请重新核对。');
      const parsed=linkedProducts(!range&&sourceMode==='links'?form.elements.urls.value:'');
      if(!range&&sourceMode==='links'&&(parsed.invalid.length||!parsed.urls.length))return alert('请核对指定链接，每行填写一条有效的希音墨西哥站商品详情链接。');
      const count=range?range.count:Number(form.elements.quantity.value||parsed.urls.length);
      if(!Number.isSafeInteger(count)||count<1)return alert('请输入大于 0 的整数件数。');
      if(mode!=='collect'&&!targetShop)return alert('请选择改品使用的实际店铺。');
      const payload={workflow:mode,quantity:count,urls:parsed.urls,...(mode!=='collect'?{temporaryShop:targetShop}:{})};
      if(range?.nativeItems)payload.nativeItems=range.nativeItems;
      if(range?.ids){payload.ids=range.ids;if(range.manual)payload.manualOnly=true;}
      try{
        if(mode!=='collect'&&editGaps().length)return alert(editGaps().join(' · '));
        if(!localActive()||scopeVersion!==accountVersion||mode!==workflow||targetShop!==shop||(range&&JSON.stringify(range)!==JSON.stringify(editSelection())))return alert('当前账号或商品选择已变化，请重新核对。');
        submitting=true;
        await command('start',payload,'处理任务已创建，进度会在面板内更新。');
        if(!localActive()||scopeVersion!==accountVersion)return;
        get('create').close();
        remember();
      }catch(cause){
        if(localActive()&&scopeVersion===accountVersion){
          const message=get('create-error');message.hidden=false;message.textContent=cause.message||'未能确认任务，请核对任务记录。';
        }
      }finally{submitting=false;if(localActive())updateActions();}
    })();
  },{signal});
  host.addEventListener('input',event=>{
    if(event.target===get('search')){keyword=event.target.value;page=1;requestPage({delay:180});}
    if(event.target===get('model')){model=event.target.value;page=1;requestPage({delay:180});}
    const el=event.target;
    if(get('start-form')?.contains(el)&&['quantity','urls'].includes(el.name)){
      if(el.name==='urls')urls=el.value;
      else if(sourceMode==='links')linkQuantity=el.value;
      else quantity=el.value;
      updateMode();
    }
  },{signal});
  host.addEventListener('change',event=>{
    const el=event.target;
    if(el.dataset.wbSelect){const id=el.dataset.wbSelect;el.checked?selected.add(id):selected.delete(id);if(el.checked){const row=allProducts().find(row=>toId(row)===id);if(row)selectionRows.set(id,row);}else selectionRows.delete(id);el.closest('tr').classList.toggle('wb-selected-row',el.checked);const ids=productPage().rows.map(toId),selectAll=get('select-all');selectAll.checked=ids.length>0&&ids.every(id=>selected.has(id));selectAll.indeterminate=ids.some(id=>selected.has(id))&&!selectAll.checked;updateActions();updateMode();if(isPaged())void refresh();return;}
    if(el===get('select-all')){const rows=productPage().rows;rows.forEach(row=>{const id=toId(row);if(el.checked){selected.add(id);selectionRows.set(id,row);}else{selected.delete(id);selectionRows.delete(id);}});updateProducts(true);updateMode();if(isPaged())void refresh();return;}
    if(el===get('batch-filter')){batchFilter=el.value;lastTaskSignature='';updateTasks();}
    if(el===get('sort')){sort=el.value;page=1;requestPage();}
    if(el===get('page-size')){pageSize=Number(el.value);page=1;requestPage();}
    if(el===get('issue-kind')){issueKind=el.value;page=1;requestPage();}
    if(el===get('auto-edit')){workflow=collectMode=el.checked?'collect_edit':'collect';updateMode();updateActions();}
    if(el===get('shop')){shop=el.value;updateMode();updateActions();}
    if(el===get('import-file'))void(async()=>{
      const file=el.files?.[0];el.value='';if(!file)return;
      let data;try{data=JSON.parse(await file.text());}catch{return alert('商品记录不是有效的 JSON 文件。');}
      const scopeVersion=accountVersion;
      let preview;
      try{preview=await command('importPreview',{data});}catch{return;}
      if(scopeVersion!==accountVersion||!localActive())return;
      if(!await confirmDialog('导入商品记录','当前妙手账号 '+account+' · 共 '+preview.total+' 件，可导入 '+preview.importable+' 件，重复 '+preview.duplicates+' 件。历史文案仅供参考，商品需要重新核验。','导入商品记录')||scopeVersion!==accountVersion)return;
      try{await command('import',{data,accountId:preview.accountId},'商品记录已导入，请重新核对商品和店铺。');}catch{}
    })();
  },{signal});
  host.addEventListener('click',event=>{
    const collectionTab=event.target.closest('[data-wb-collection]');
    if(collectionTab){selectCollection(collectionTab.dataset.wbCollection);return;}
    if(event.target.closest('[data-wb-in-box]')){selectCollection('tiktok');return;}
    const target=event.target.closest('[data-wb-action],[data-wb-filter]');if(!target||!host.contains(target)||target.disabled)return;
    if(target.dataset.wbFilter){filter=target.dataset.wbFilter;if(collection)selectCollection('records');page=1;requestPage();return;}
    const action=target.dataset.wbAction,id=target.dataset.id;
    if(action==='more-row'||action==='more-tools'){openProductMenu(target);return;}
    const menu=target.closest('.wb-more-menu');
    if(menu){menu.hidePopover();menu.previousElementSibling?.focus({preventScroll:true});}
    if(action==='refresh-list')void refresh();
    if(action==='remove-one'&&id&&!busy)void mutation('remove',[id]);
    if(action==='new-collection')openCreate();
    if(action==='close-create'||action==='cancel-create')get('create').close();
    if(action==='reset-filters'){
      keyword='';model='';get('model').value='';sort='newest';filter=recycle?'all':defaultFilter;issueKind='all';page=1;
      get('search').value='';get('sort').value=sort;get('issue-kind').value=issueKind;
      selected.clear();selectionRows.clear();requestPage();
    }
    if(action==='clear-selection'){selected.clear();selectionRows.clear();updateProducts();updateMode();}
    if(action==='refresh')void refresh({refreshConnection:true});if(['settings','prepare-settings'].includes(action))showSettings();if(['templates','create-templates'].includes(action))showTemplates();
    if(action==='links'||action==='auto-source'){
      sourceMode=action==='links'?'links':'auto';updateMode();
      get('start-form').elements[sourceMode==='links'?'urls':'quantity'].focus();
    }
    if(action==='recycle'){recycle=!recycle;selected.clear();selectionRows.clear();filter='all';if(collection)selectCollection('records');issueKind='all';page=1;get('issue-kind').value='all';requestPage();}
    if(action==='previous'||action==='task-previous'){page--;requestPage();}if(action==='next'||action==='task-next'){page++;requestPage();}
    if(action==='detail'||action==='open-detail')void showDetail(id);if(action==='product-records')showRecords(id);
    if(action==='inspect-run'){
      inspectedRun=id;lastTaskSignature='';updateTasks();
      const current=get('current-task');
      if(current.firstElementChild){
        current.closest('.wb-task-split').classList.add('wb-reading-batch');
        if(!get('tasks').getClientRects().length)current.focus();
      }
    }
    if(action==='back-to-batches'){
      const history=get('tasks');
      history.closest('.wb-task-split').classList.remove('wb-reading-batch');
      history.querySelector('[aria-pressed=true]')?.focus();
    }
    if(action==='run-detail')showRecords(null,id);if(action==='run-control')void command('control',{runId:id,command:target.dataset.command}).catch(()=>{});
    if(action==='open-verification'||action==='resume-verification'){if(busy)return;target.disabled=true;void command(action==='open-verification'?'openVerification':'resumeVerification',{runId:id},action==='resume-verification'?'验证页面已核对，按已记录结果继续。':'已定位本次任务的验证页面。').catch(()=>{}).finally(()=>{if(target.isConnected)target.disabled=false;});}
    if(action==='retry-run-issues')void retryIssues([],id);if(action==='retry-selected')void retryIssues(selectionIds('issueIds'));
    if(action==='verify-run-collection'&&!busy)void verifyBatchCollection(id).catch(()=>{});
    if(action==='claim-run-collection'&&!busy)void command('retryIssues',{runId:id,claim:true},'已继续核对认领。').catch(()=>{});
    if(action==='ack-run-ai')void acknowledgeRunAi(id,target.dataset.pendingId);
    if(action==='preview-publish')void previewPublish();
    if(action==='preview-row'&&id&&!busy)void previewPublish(id);
    if(action==='check-publish')void command('checkPublish',{ids:selectionIds('pendingIds')},'已查询上架结果。').catch(()=>{});
    if(action==='edit-row'&&id)selectEditMode(null,{id});
    if(action==='edit-selected'&&selected.size)selectEditMode();
    if(['remove','restore','purge'].includes(action))void mutation(action,[...selected]);
    if(action==='restore-one')void mutation('restore',[id]);
    if(action==='export')void exportRecords();if(action==='import')get('import-file').click();
    if(action==='navigate-workbench')onNavigate('workbench');
  },{signal});
  host.addEventListener('pointerdown',()=>{pointerDown=true;},{capture:true,signal});
  const release=()=>{if(!pointerDown)return;pointerDown=false;setTimeout(()=>{if(pendingPaint)paint();else if(localActive())updateActions();},0);};
  win.addEventListener('pointerup',release,{capture:true,signal});win.addEventListener('pointercancel',release,{capture:true,signal});
  win.addEventListener('blur',release,{signal});win.addEventListener('pointermove',event=>{if(!event.buttons)release();},{capture:true,signal});
  document.addEventListener('visibilitychange',release,{signal});
  skeleton();void refresh();
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    void refresh();
    if(activeCollection==='tiktok'&&!recordScope&&!modal.open&&!collectionController?.busy)
      void collectionController?.refresh?.({refreshState:true});
  },{signal});
  const interval=setInterval(()=>{if(!document.hidden)void refresh();},2500);
  const clockInterval=setInterval(()=>{
    if(!localActive())return;
    const roots=modal.open&&dialogToken&&modal.dataset.workbenchOwner===dialogToken?[host,modal]:[host];
    for(const root of roots)for(const node of root.querySelectorAll('[data-wb-clock]'))node.textContent=elapsed(node.dataset.wbClock);
  },1000);
  return {refresh,destroy(){if(disposed)return;remember();disposed=true;collectionController?.destroy();detailSerial++;clearTimeout(searchTimer);clearInterval(interval);clearInterval(clockInterval);controller.abort();dialogAbort?.abort();closeModal();if(modal.dataset.workbenchOwner===dialogToken){modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;}if(ownModal)modal.remove();}};
}

export {mountProductWorkbench,workbenchProductState,workbenchProductPage,workbenchPublishableIds,workbenchRunProgress};
