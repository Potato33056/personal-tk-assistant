const escapeHtml=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
import {collectionSourceId,resolveCatalogEntry,sourceId,validateEditSettings} from './workbench-model.js';
import {effectiveModelSettings,usableModelSources} from './workbench-phone-models.js';
import {resolveWorkbenchShop,workbenchShopValue,workbenchShopLabel} from './workbench-shops.js';
import {workbenchWaitingForSource,workbenchDisplayTitle,workbenchRecordItemPending} from './workbench-query.js';
const terminalRuns=new Set(['finished','completed','stopped','blocked','failed','interrupted','incomplete']);
function linkedProducts(input){
  const unique=new Map(),invalid=[];
  let duplicates=0;
  for(const url of String(input).split(/\r?\n/).map(value=>value.trim()).filter(Boolean)){
    try{const sid=sourceId(url);if(unique.has(sid))duplicates++;else unique.set(sid,url);}
    catch{invalid.push(url);}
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
const stages=[['discovery','选款'],['source','来源核对'],['collect','采集'],['box','入箱核验'],['analysis','工艺分析'],['sku','核对 SKU'],['copy','文案'],['fill','填写'],['save','保存核验']];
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
  if(['needs_review','publish_failed','review','failed'].includes(row.status)||row.pending)return {key:'review',label:row.status==='publish_failed'?'上架失败':'待复核',tone:'warning'};
  if(row.status==='candidate')return {key:'candidate',label:'待采集',tone:'muted'};
  return {key:'collected',label:'待改品',tone:'muted'};
}
function workbenchProductPage(products,{filter='all',issueKind='all',keyword='',sort='newest',page=1,pageSize=20,recycle=false}={}){
  const needle=String(keyword).trim().toLocaleLowerCase();
  const counts={all:0,candidate:0,collected:0,ready:0,review:0,published:0,pending:0,running:0,removed:0};
  for(const row of products){const state=workbenchProductState(row);counts[state.key]++;if(!row.removed)counts.all++;}
  const matches=products.filter(row=>{
    const state=workbenchProductState(row);
    return Boolean(row.removed)===recycle&&(filter==='all'||state.key===filter)&&(issueKind==='all'||row.issue?.kind===issueKind)&&(!needle||[row.title,row.sourceTitle,row.sid,row.template,row.error].some(value=>String(value??'').toLocaleLowerCase().includes(needle)));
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
  if(run.collectionQuota){
    const q=run.collectionQuota;
    if(run.status==='finished'&&!q.shortfall)return run.workflow==='collect_edit'&&run.issues?'采集已达标 · 改品待复核':'已完成';
    if(run.status==='incomplete')return '候选不足';
    if(run.status==='blocked'&&(q.unknown||q.claim))return q.unknown?'等待入箱核验':'等待认领';
    if(run.status==='running'&&!q.shortfall&&run.workflow==='collect_edit')return '采集已达标 · 改品处理中';
  }
  if(['finished','completed'].includes(run.status)){
    const p=workbenchRunProgress(run);
    if(p.review)return '需复核 '+p.review+' 件';
    if(!p.succeeded)return p.skipped?'本批已跳过':'本批未处理商品';
    return p.succeeded<Number(run.quantity)?'部分完成':'已完成';
  }
  return {queued:'等待处理',running:'处理中',pausing:'正在暂停',paused:'已暂停',waiting_verification:'等待安全验证',stopping:'正在停止',stopped:'已停止',blocked:'已阻塞',failed:'处理失败',interrupted:'已中断',incomplete:'目标未完成'}[run.status]||String(run.status||'等待处理');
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
  if(!row.collectionPending&&!['collect','claim'].includes(row.pending?.kind))return '';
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
  let filter=memo.filter||(view==='workbench-publish'?'ready':'all'),issueKind=memo.issueKind||'all',keyword=memo.keyword||'',sort=memo.sort||'newest',pageSize=memo.pageSize||20,recycle=false;
  let workflow=memo.workflow||'collect_edit',quantity=memo.quantity||'',sourceMode=memo.sourceMode||'auto',urls=memo.urls||'',shop=memo.shop||'';
  let selected=new Set(),pointerDown=false,pendingPaint=false,lastListSignature='',lastTaskSignature='',dialogAbort=null,dialogToken='',ownModal=false;
  let lastQueryKey='',queryLoading=false,searchTimer,detailSerial=0,refreshConnectionPending=false;
  let collectionController,activeCollection=collection?.source,recordScope=false,commandError='';
  const displayTitle=row=>collectionController?.getProductTitle?.(row)||workbenchDisplayTitle(row);
  function editSelection(){
    if(!collection||recordScope){
      const ids=[...selected],rows=selectedProducts();
      const invalid=rows.find(row=>row.pending||row.removed||['candidate','published','submitted','publish_unknown','publishing','publish_failed'].includes(row.status));
      const reason=recycle?'请先恢复回收站记录。':!ids.length?'请勾选需要改品的任务商品。':invalid?'请先核对货源 '+(invalid.sid||toId(invalid))+' 的商品状态。':'';
      return {ids,count:ids.length,ready:!reason,reason,names:rows.map(row=>row.title||row.sourceTitle||row.sid)};
    }
    const native=collectionController?.getSelection?.();
    const items=native?.items||[],count=items.length;
    const reason=activeCollection!=='tiktok'?'请在 TikTok 采集箱勾选商品。':!count?'请勾选需要改品的在箱商品。':!account||String(native.accountId)!==account?'请刷新并核对妙手账号。':items.find(item=>item.reason)?.reason||(!native.ready?native.reason||'请核对所选商品的来源。':'');
    return {nativeItems:items,count,ready:!reason,reason,names:items.map(item=>item.title||item.sid||item.id)};
  }
  function selectEditMode(selection,options){
    if(options?.reuseShortcuts){void showShortcutPromotion(selection);return;}
    const radio=host.querySelector('[name=workflow][value=edit]');
    if(!radio)return;
    radio.checked=true;workflow='edit';updateMode();updateActions();
    get('start-form').scrollIntoView({block:'nearest'});radio.focus({preventScroll:true});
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
    const context=openModal('复用快捷结果并完整改品',`<p>货源 ${escapeHtml(nativeItem.sid)}。请选择已写回的标题或图片。选中的图片会附加到来源图之后并再次核验，完整改品仍会检查工艺和 SKU，并可能调用本人 AI。</p><label>改品店铺<select data-wb-shortcut-shop><option value="">请选择墨西哥店铺</option>${liveShops.map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${item===target?'selected':''}>${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label><fieldset><legend>已保存的快捷结果</legend>${choices.map((item,index)=>`<label><input type="checkbox" value="${index}" data-wb-shortcut-ref> ${item.kind==='title'?escapeHtml(item.title||'空标题，需复核'):escapeHtml((item.job==='studio'?'套图':'修图')+' · '+(labels[item.position]||item.position)+' '+(item.index+1))}${item.kind==='image'&&imageSource(item.url)?` <a href="${escapeHtml(imageSource(item.url))}" target="_blank" rel="noopener noreferrer">查看图</a>`:''}</label>`).join('')}</fieldset>`,button('取消','close-dialog')+button('开始完整改品','confirm-shortcuts','class="primary"'),{wide:true});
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
    const native=collection&&!recordScope?collectionController?.getSelection?.().items:undefined;
    const chosen=native?native.map(item=>allProducts().find(row=>String(row.erpId)===String(item.id)&&collectionSourceId(row)===String(item.sid))):selectedProducts();
    const manualOnly=workflow==='edit'&&chosen.length>0&&chosen.every(row=>row?.hasManualDraft);
    const gaps=[],readiness=manualOnly?null:snapshot.readiness;
    if(!shop)gaps.push('选择已授权的墨西哥改品店铺');
    if(readiness&&!readiness.providerReady)gaps.push(readiness.message||'配置本人 AI 服务、模型与会话密钥');
    else if(readiness&&!readiness.capabilityReady)gaps.push('测试当前模型的看图与结构化输出能力');
    if(snapshot.settings){try{const settings=snapshot.modelCatalog?effectiveModelSettings(snapshot.settings,snapshot.modelCatalog):snapshot.settings;validateEditSettings({...settings,temporaryShop:shop||'MX'});}catch(cause){gaps.push(cause.message);}}
    return gaps;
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
  const query=()=>({view,filter,issueKind,keyword,sort,page,pageSize,recycle});
  const queryKey=()=>JSON.stringify([query(),[...selected].sort()]);
  const isPaged=()=>Boolean(snapshot.pageInfo||snapshot.runPageInfo);
  function selectionIds(kind){const current=snapshot.selection;if(current&&Array.isArray(current.ids)&&current.ids.length===selected.size&&current.ids.every(id=>selected.has(String(id)))&&Array.isArray(current[kind]))return current[kind].map(String).filter(id=>selected.has(id));const rows=selectedProducts();return kind==='readyIds'?workbenchPublishableIds(rows,[...selected]):kind==='pendingIds'?rows.filter(row=>uncertainStatuses.has(row.status)).map(toId):rows.filter(row=>row.issue?.retryable&&!row.pending).map(toId);}
  function productPage(){if(snapshot.pageInfo){const info=snapshot.pageInfo,total=Math.max(0,Number(info.total)||0);return {rows:allProducts(),counts:snapshot.counts||workbenchProductPage(allProducts()).counts,total,page:Number(info.page)||page,pageSize:Number(info.pageSize)||pageSize,pages:Math.max(1,Number(info.pages)||Math.ceil(total/pageSize))};}const result=workbenchProductPage(allProducts(),{filter,issueKind,keyword,sort,page,pageSize,recycle});return {...result,total:result.matches.length};}
  function remember(){viewDrafts.set(view,{workflow,quantity,sourceMode,urls,shop,filter,issueKind,keyword,sort,page,pageSize});}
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
    const modes=`<fieldset class="wb-modes"><legend class="sr-only">处理方式</legend>${[['collect_edit','采集并改品','采集入箱 → AI 改品 → 保存待上架'],['collect','仅采集','采集到妙手，之后再改品'],['edit','仅改品','优化已采集商品，保存后待上架']].map(([id,title,help])=>`<label class="wb-mode"><input type="radio" name="workflow" value="${id}" ${workflow===id?'checked':''}><span><strong>${title}</strong><small>${help}</small></span></label>`).join('')}</fieldset>`;
    const start='<button class="primary" type="submit" data-wb="start">开始处理</button>';
    const links=button('粘贴商品链接','links',collection?'':'class="wb-link"');
    const templates=button('查看工艺模板','templates','class="wb-link"');
    return `<section class="surface wb-create">${collection?'':'<div class="wb-section-head"><h2>创建任务</h2><span data-wb="connection" class="muted" role="status">正在核对希音与妙手会话…</span></div>'}
    <form data-wb="start-form">${collection?`<div class="wb-unified-create-head"><h2>创建采集改品任务</h2>${modes}${templates}</div>`:modes}
    <div class="wb-run-fields"><label><span data-wb="source-label">采集来源</span><select name="sourceMode" data-wb="source-mode"><option value="auto" ${sourceMode==='auto'?'selected':''}>希音墨西哥站 · 自动选款</option><option value="links" ${sourceMode==='links'?'selected':''}>指定商品链接</option></select></label><label>本次数量${field('quantity',quantity,'type="number" min="1" step="1" required placeholder="填写件数" inputmode="numeric"')}</label><label>改品使用店铺<select name="shop" data-wb="shop"><option value="">正在读取店铺…</option></select></label>${collection?`<div class="wb-start-actions">${links}${start}</div>`:start}</div>
    <div class="wb-form-foot"><p data-wb="mode-help"></p>${collection?'':`<div>${links}${templates}</div>`}</div>
    <div class="wb-setup-gaps" data-wb="setup-gaps" hidden><strong>改品准备</strong><span></span><button type="button" class="wb-link" data-wb-action="prepare-settings">去设置</button></div><label class="wb-urls" data-wb="url-field" ${sourceMode==='links'?'':'hidden'}>希音墨西哥站商品链接<textarea name="urls" rows="3" placeholder="粘贴商品详情链接，每行一条">${escapeHtml(urls)}</textarea></label></form></section>`;}
  function integrateCollection(){
    const workspace=host.querySelector('.wb-workspace');
    workspace.classList.add('wb-unified');
    const records=workspace.querySelector('.wb-products');
    const panel=document.createElement('section');
    panel.className='surface wb-products wb-unified-products';
    panel.innerHTML=`<div class="wb-collection-tabs wb-tabs" role="tablist" aria-label="商品来源">${Object.entries(collection.sources).map(([id,label])=>
      `<button type="button" class="wb-tab" role="tab" data-wb-collection="${id}" data-ms-source="${id}" aria-selected="${id===activeCollection}" aria-controls="wb-collection">${escapeHtml(label)}</button>`).join('')}</div><div id="wb-collection" data-wb="collection"></div>`;
    records.before(panel);
    records.classList.remove('surface');
    records.dataset.wb='records-panel';
    records.id='wb-records';
    records.setAttribute('aria-label','TikTok 采集箱任务商品');
    records.hidden=true;
    panel.append(records);
    records.append(workspace.querySelector('.wb-note'));
    const actions=document.createElement('div');
    actions.className='wb-record-actions';
    for(const action of ['import','export','recycle'])actions.append(workspace.querySelector('[data-wb-action="'+action+'"]'));
    actions.insertAdjacentHTML('beforeend',button('刷新任务商品','refresh','class="wb-link"'));
    const recordTools=records.querySelector('.wb-product-head');
    recordTools.dataset.wb='tk-filters';
    recordTools.hidden=activeCollection!=='tiktok';
    const sourceHead=document.createElement('div');
    sourceHead.className='wb-source-head';
    const sourceTabs=panel.querySelector('.wb-collection-tabs');
    sourceTabs.before(sourceHead);sourceHead.append(sourceTabs,actions);
    actions.dataset.wb='record-actions';actions.hidden=activeCollection!=='tiktok';
    get('collection').before(recordTools);
    get('stats').remove();
    const toolbar=workspace.querySelector('.wb-toolbar');
    const heading=host.closest('.main')?.querySelector('.collection-heading');
    if(heading){heading.querySelector('.connection')?.remove();host.prepend(heading);heading.append(toolbar);}
    toolbar.querySelector('div').insertAdjacentHTML('afterbegin',button('刷新连接','refresh'));
    collectionController=collection.mount(get('collection'),()=>{if(localActive()){updateMode();updateActions();updateBoxCount();}},selectEditMode,()=>shops().some(item=>workbenchShopValue(item)===shop&&String(item.site).toUpperCase()==='MX')?'MX':'');
  }
  function updateBoxCount(){
    const button=host.querySelector('[data-wb-in-box]'),selection=collectionController?.getSelection?.();
    if(button)button.textContent='妙手在箱商品'+(selection?.source==='tiktok'&&Number.isInteger(selection.total)?' '+selection.total:selection?.source==='tiktok'&&collectionController.busy?' · 读取中':'');
  }
  function selectCollection(source){
    if(!collectionController)return;
    const records=source==='records',nativeSource=records?'tiktok':source;
    if(!records&&!collectionController.selectSource(nativeSource))return;
    if(recordScope!==records||nativeSource!==activeCollection){selected.clear();selectionRows.clear();collectionController.clearSelection?.();}
    if(!records&&recordScope&&nativeSource===activeCollection&&!collectionController.busy)void collectionController.refresh({refreshState:true});
    activeCollection=nativeSource;recordScope=records;
    get('collection').hidden=records;
    get('records-panel').hidden=!records;
    get('tk-filters').hidden=nativeSource!=='tiktok';get('record-actions').hidden=nativeSource!=='tiktok';
    for(const tab of host.querySelectorAll('[data-wb-collection]')){
      tab.setAttribute('aria-selected',String(tab.dataset.wbCollection===nativeSource));
    }
    for(const tab of get('tabs').querySelectorAll('[role=tab]'))tab.setAttribute('aria-selected',String(records?tab.dataset.wbFilter===filter:tab.hasAttribute('data-wb-in-box')));
    updateMode();updateActions();
  }
  function skeleton(){
    host.innerHTML=`<section class="wb-workspace" aria-label="商品工作台"><div class="wb-toolbar"><p data-wb="scope" class="muted">希音墨西哥站 · 妙手 TikTok 采集箱</p><div>${button('导入商品记录','import','class="wb-link"')}${button('导出商品记录','export','class="wb-link"')}${button('工作台设置','settings')}</div><input data-wb="import-file" type="file" accept=".json,application/json" hidden></div><p class="notice error wb-error" role="alert" data-wb="error" hidden></p>
    <div data-wb="verification-attention"></div><div class="surface wb-stats" data-wb="stats" aria-label="商品统计"></div>${view==='workbench'?formMarkup():''}
    ${view!=='workbench-tasks'?'<div data-wb="current-task"></div>':''}
    ${view==='workbench-tasks'?'<div data-wb="current-task"></div><section class="surface wb-history"><div class="wb-section-head"><h2>任务记录</h2>'+button('刷新记录','refresh')+'</div><div data-wb="tasks"></div><footer class="wb-pagination"><span data-wb="task-range"></span><div>'+button('上一页','task-previous','data-wb="task-previous"')+'<span data-wb="task-page"></span>'+button('下一页','task-next','data-wb="task-next"')+'</div></footer></section>':`<section class="surface wb-products"><div class="wb-product-head"><div class="wb-tabs" data-wb="tabs" role="tablist" aria-label="商品状态"></div>${button('回收站','recycle','class="wb-link" data-wb="recycle"')}</div>
    <div class="wb-list-actions"><label class="sr-only" for="wb-search-${view}">搜索商品</label><input id="wb-search-${view}" data-wb="search" type="search" placeholder="搜索商品标题、货源 ID 或模板" value="${escapeHtml(keyword)}"><select data-wb="sort" aria-label="按更新时间排序"><option value="newest" ${sort==='newest'?'selected':''}>最近更新优先</option><option value="oldest" ${sort==='oldest'?'selected':''}>最早更新优先</option></select><select data-wb="issue-kind" aria-label="按问题类型筛选"><option value="all">全部问题类型</option>${Object.entries(issueNames).filter(([id])=>id!=='known_failure').map(([id,label])=>`<option value="${id}" ${id===issueKind?'selected':''}>${label}</option>`).join('')}</select><span data-wb="selected" class="muted"></span><div class="wb-bulk" data-wb="bulk"></div></div><p class="wb-query-status" data-wb="query-status" role="status" hidden></p>
    <div class="wb-table-wrap" data-wb="table" tabindex="0" role="region" aria-label="工作台商品列表"><table class="wb-table"><colgroup><col class="wb-col-select"><col class="wb-col-product"><col class="wb-col-source"><col class="wb-col-template"><col class="wb-col-status"><col class="wb-col-time"><col class="wb-col-actions"></colgroup><thead><tr><th><input type="checkbox" data-wb="select-all" aria-label="选择当前页商品"></th><th>商品信息</th><th>来源</th><th>工艺模板</th><th>当前状态</th><th>更新时间</th><th>操作</th></tr></thead><tbody data-wb="rows"></tbody></table></div><footer class="wb-pagination"><span data-wb="range"></span><div>${button('上一页','previous','data-wb="previous"')}<span data-wb="page"></span>${button('下一页','next','data-wb="next"')}<select data-wb="page-size" aria-label="每页数量">${[20,50,100].map(n=>`<option value="${n}" ${pageSize===n?'selected':''}>${n} 条/页</option>`).join('')}</select></div></footer></section><p class="wb-note">待上架商品已通过保存核验；点击「预览上架」选择店铺并确认提交。</p>`}</section>`;
    if(view==='workbench-tasks'){
      const workspace=host.querySelector('.wb-workspace'),history=workspace.querySelector('.wb-history'),current=get('current-task');
      const split=document.createElement('div');split.className='wb-task-split';history.before(split);split.append(history,current);
      history.querySelector('.wb-section-head').insertAdjacentHTML('beforeend','<label>本页批次<select data-wb="batch-filter"><option value="all">全部流程</option><option value="collect">仅采集</option><option value="collect_edit">采集并改品</option><option value="edit">仅改品</option><option value="publish">上架</option></select></label>');
    }
    if(collection)integrateCollection();
    if(view==='workbench'){updateMode();updateShops();}
    paint();
  }
  function updateMode(){
    const form=get('start-form');if(!form)return;
    const mode=form.querySelector('[name=workflow]:checked')?.value||workflow;workflow=mode;
    if(collection)get('scope').textContent=[connectionText(),snapshot.connection?.erp?.accountName||account].filter(Boolean).join(' · ');
    const source=get('source-mode'),label=get('source-label'),shopSelect=get('shop');
    const range=mode==='edit'?editSelection():null;
    if(range){source.disabled=true;source.value='auto';label.textContent='商品来源';source.options[0].textContent=range.nativeItems?'在箱商品 · 当前勾选':'任务商品 · 当前勾选';get('url-field').hidden=true;}
    else{source.disabled=false;label.textContent='采集来源';source.options[0].textContent='希音墨西哥站 · 自动选款';source.value=sourceMode;get('url-field').hidden=sourceMode!=='links';}
    shopSelect.disabled=mode==='collect';
    shopSelect.closest('label').hidden=mode==='collect';
    get('start-form').querySelector('[data-wb-action=links]').disabled=mode==='edit';
    const quantityInput=form.elements.quantity;
    quantityInput.closest('label').firstChild.textContent=range?'本次改品数量':'目标入箱数量';
    quantityInput.readOnly=Boolean(range);
    if(range)quantityInput.value=String(range.count);else if(quantityInput.value!==String(quantity))quantityInput.value=quantity;
    const count=range?range.count:Number(quantity),suffix=Number.isSafeInteger(count)&&count>0?` ${count} 件`:'';
    get('start').textContent=({collect_edit:'开始处理',collect:'开始采集',edit:'开始改品'}[mode])+suffix;
    get('mode-help').textContent={collect_edit:'按确认入箱件数补足采集目标，改品结果另计。保存核验后进入待上架。',collect:'按确认入箱件数补足目标。入箱后进入待改品，本次不调用 AI。',edit:'从已采集商品生成文案、应用模板，保存核验后进入「待上架」。'}[mode];
    const help=get('mode-help');
    if(range){help.textContent=range.reason||('本次仅处理已选 '+range.count+' 件 · '+range.names.slice(0,2).join('、')+(range.count>2?' 等':''));help.title=range.names.join('、');help.classList.add('wb-selection-summary');}
    if(!range&&sourceMode==='links'){
      const parsed=linkedProducts(urls);
      help.textContent='只从指定货源补足目标 · 有效 '+parsed.urls.length+' 件 · 重复 '+parsed.duplicates+' 条 · 无效 '+parsed.invalid.length+' 条';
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
    const markup=[['全部商品',counts.all],['待改品',counts.collected],['待上架',counts.ready],['待复核',counts.review],['已上架',counts.published]].map(([label,count])=>`<div><small>${label}</small><strong>${count}</strong></div>`).join('')+button('刷新列表','refresh','class="wb-link"');
    if(el.innerHTML!==markup)el.innerHTML=markup;
  }
  function updateActions(){
    if(!localActive())return;
    for(const control of host.querySelectorAll('[data-wb-action="settings"],[data-wb-action="prepare-settings"]'))control.disabled=!received;
    const ids=[...selected],ready=selectionIds('readyIds'),pending=selectionIds('pendingIds'),retryable=selectionIds('issueIds');
    if(get('selected'))get('selected').textContent=`已选 ${selected.size} 件`;
    const container=get('bulk');if(container){
      const markup=recycle?`${button('恢复所选','restore',`data-wb-busy ${!ids.length||busy?'disabled':''}`)}${button('彻底删除','purge',`class="secondary-danger" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`:
      `${view==='workbench'?button('改品所选','edit-selected',`data-wb-busy ${!ids.length||busy?'disabled':''}`):''}${retryable.length?button('处理所选问题 '+retryable.length+' 件','retry-selected',`data-wb-busy ${busy?'disabled':''}`):''}${button(`预览上架${ready.length?' '+ready.length+' 件':''}`,'preview-publish',`class="wb-accent" data-wb-busy ${!ready.length||busy?'disabled':''}`)}${pending.length?button('查询上架结果','check-publish',`data-wb-busy ${busy?'disabled':''}`):''}${button('移入回收站','remove',`class="wb-link" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`;
      if(!pointerDown)setMarkup(container,markup);
    }
    const submit=get('start');
    if(submit){
      const run=allRuns().find(run=>!terminalRuns.has(run.status)&&!(workflow==='edit'&&workbenchWaitingForSource(run))),active=Boolean(run);
      const reason=(workflow==='edit'?editSelection().reason:'')||(workflow!=='collect'?editGaps().join(' · '):'');
      submit.disabled=Boolean(busy||!received||active||reason);
      submit.title=active?`${modeNames[run.workflow]||'任务'} · ${run.id} · ${runState(run)}：${run.note||run.stage||'请先核对对应批次。'}`:reason;
      let note=submit.parentElement.querySelector('[data-wb-start-blocker]');
      if(!note){note=document.createElement('p');note.dataset.wbStartBlocker='';note.setAttribute('role','status');submit.parentElement.append(note);}
      note.hidden=!active;note.textContent=active?submit.title:'';
    }
  }
  function productRows(rows){
    return rows.map(row=>{
      const id=toId(row),status=workbenchProductState(row),title=displayTitle(row);
      const action=status.key==='review'?'查看问题':status.key==='published'?'查看上架结果':status.key==='collected'?'开始改品':'查看改品';
      const note=row.issue?.message||row.error||row.stage|| (status.key==='ready'?'保存核验通过':'');
      return `<tr data-wb-row="${escapeHtml(id)}" class="${selected.has(id)?'wb-selected-row':''}"><td><input type="checkbox" data-wb-select="${escapeHtml(id)}" aria-label="选择商品 ${escapeHtml(row.sid||title)}" ${selected.has(id)?'checked':''}></td>
        <td><div class="wb-product">${pickImage(row)}<div><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><small>货源 ID：${escapeHtml(row.sid||'—')}</small></div></div></td>
        <td><span>SHEIN<small>墨西哥站 · MX</small></span></td><td>${escapeHtml(row.template||'待匹配')}<small>${escapeHtml(row.evidence||'')}</small></td><td><span class="wb-state wb-state--${status.tone}">${escapeHtml(row.issue?.kind==='skip'?'已跳过':status.label)}</span>${row.issue?.kind&&row.issue.kind!=='skip'?`<small class="wb-issue-label">${escapeHtml(issueNames[row.issue.kind]||'待核对')}</small>`:''}${note?`<small class="wb-row-note" title="${escapeHtml(note)}">${escapeHtml(note)}</small>`:''}</td>
        <td>${escapeHtml(timestamp(updatedAt(row)))}<small>${escapeHtml(shopLabel(row.temporaryShop)||'')}</small></td><td><div class="wb-row-actions">${button(recycle?'查看详情':action,'detail',`data-id="${escapeHtml(id)}"`)}${button('处理记录','product-records',`data-id="${escapeHtml(id)}"`)}${recycle?button('恢复','restore-one',`data-id="${escapeHtml(id)}"`):''}</div></td></tr>`;
    }).join('');
  }
  function updateProducts(force=false){
    if(view==='workbench-tasks')return;
    const result=productPage();if(!queryLoading)page=result.page;
    const tabs=[['all',recycle?'回收站':collection?'全部任务商品':'全部',recycle?result.counts.removed:result.counts.all],...(!recycle?[...(result.counts.candidate?[['candidate','待采集',result.counts.candidate]]:[]),['collected','待改品',result.counts.collected],['ready','待上架',result.counts.ready],['review','待复核',result.counts.review],['published','已上架',result.counts.published],...(result.counts.pending?[['pending','上架待回查',result.counts.pending]]:[])]:[])];
    const inBox=collection?`<button type="button" class="wb-tab" role="tab" data-wb-in-box aria-selected="${!recordScope}">在箱商品</button>`:'';
    const tabHtml=inBox+tabs.map(([id,label,count])=>`<button type="button" class="wb-tab" role="tab" data-wb-filter="${id}" aria-selected="${(!collection||recordScope)&&filter===id}">${label} <small>${count}</small></button>`).join('');
    const tabHost=get('tabs');setMarkup(tabHost,tabHtml);updateBoxCount();
    const recycleButton=get('recycle');recycleButton.textContent=recycle?'返回商品':'回收站';
    const rows=get('rows'),table=get('table'),signature=JSON.stringify([result.rows,[...selected],recycle,received,keyword,filter,issueKind,queryLoading]);
    if(force||signature!==lastListSignature){
      const focused=document.activeElement,selectionId=focused?.dataset?.wbSelect;
      const top=table.scrollTop,left=table.scrollLeft;
      rows.innerHTML=queryLoading?'<tr><td colspan="7" class="wb-empty" role="status">正在读取所选范围…</td></tr>':result.rows.length?productRows(result.rows):`<tr><td colspan="7" class="wb-empty"><strong>${!received?'正在读取工作台…':recycle?'回收站暂无商品':keyword?'没有找到匹配的商品':filter==='ready'?'暂无待上架商品':'暂无商品记录'}</strong><p>${!received?'请稍候。':recycle?'移入回收站的记录会显示在这里。':filter==='ready'?'商品保存并重开核验通过后，将显示在这里。':'创建采集任务，或导入本扩展此前导出的商品记录。'}</p></td></tr>`;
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
      return `<div class="wb-progress-counts"><span>确认入箱 <strong>${q.success} / ${q.target}</strong> 件</span><span>还差 <strong>${q.shortfall}</strong> 件</span><span>进行中 ${q.active}</span><span>待核验 ${q.unknown}</span><span>待认领 ${q.claim}</span><span>可补采 ${q.available}</span></div><p class="wb-discovery">本批商品 ${selected} · 已处理 ${p.processed} · 明确失败 ${q.failed} · 执行跳过 ${p.skipped} · 已选未处理 ${remaining}${run.workflow==='collect_edit'?` ｜ 改品完成 ${p.succeeded} · 待复核 ${p.review}`:''}</p>${collectionSummary(run.progress?.collection||{})}${Object.keys(d).length?`<p class="wb-discovery" data-wb-discovery>榜单已读 ${Number(d.scanned)||0} 张 · 重复或已采集 ${Number(d.duplicate)||0} · 无效卡片 ${Number(d.skipped)||0}</p>`:''}${readback?`<p class="wb-discovery">最近核验 · ${escapeHtml(timestamp(readback.at))} · 货源 ${escapeHtml(readback.sid)} · ${escapeHtml(readback.message)}</p>`:''}`;
    }
    return `<div class="wb-progress-counts">${selection}<span>已尝试 <strong>${p.processed}</strong> 件</span><span>成功 <strong>${p.succeeded}</strong></span><span>待复核 <strong>${p.review}</strong></span><span>执行跳过 <strong>${p.skipped}</strong></span><span>${collecting?'已选未处理':'未处理'} <strong>${remaining}</strong></span></div>${collectionSummary(run.progress?.collection||(collecting?{}:null))}${Object.keys(d).length?`<p class="wb-discovery" data-wb-discovery>选款 · 已扫描 ${Number(d.scanned)||0} · 符合 ${Number(d.eligible)||0} · 重复 ${Number(d.duplicate)||0} · 选款跳过 ${Number(d.skipped)||0}</p>`:''}${checked?`<p class="wb-discovery">阻塞货源最近核验 ${escapeHtml(timestamp(checked))}</p>`:''}`;
  }
  function collectionReceiptLabel(row){
    const presence={existing:row.stage==='原已在箱'?'':'原已在箱',appeared:'本轮首次查到',unknown:'入箱时间关系待确认'}[row.collectionPresence];
    const method={precheck:'采集前核验',direct:'执行后核验',readback:'通过回查确认'}[row.collectionMethod];
    return [row.erpId?'妙手 ID '+row.erpId:'',row.collectionReceiptSourceId?'入箱货源 '+row.collectionReceiptSourceId:'',row.collectionRecordAt?'箱内记录 '+row.collectionRecordAt:'',presence,row.collectionCheck==='tiktok_pending'?method:null,row.collectionCheckedAt?'最近核验 '+timestamp(row.collectionCheckedAt):''].filter(Boolean).join(' · ');
  }
  function runTimeline(run){const key=stageKey(run),list=run.workflow==='collect'?stages.slice(0,4):run.workflow==='publish'?[['source','商品核对'],['save','保存核验'],['publish','提交上架'],['publication','结果回查']]:run.workflow==='probe'?[['analysis','看图测试']]:stages;const at=list.findIndex(([id])=>id===key);return `<ol class="wb-stage-timeline" aria-label="任务处理阶段">${list.map(([id,label],index)=>`<li ${id===key?'aria-current="step"':''} class="${index<at?'wb-stage-done':''}"><span>${index+1}</span>${label}</li>`).join('')}</ol>`;}
  function waitingMarkup(run){
    const w=run.waiting||{};
    if(run.status!=='waiting_verification'&&!(run.status==='running'&&w.automatic))return '';
    let site=w.site||'当前网页';try{site=new URL(w.url).hostname;}catch{}
    const text=w.automatic?'请在原网页完成登录或安全验证。任务会自动核对账号、页面和采集结果。':'完成对应网页的验证后，在任务详情点击「验证完成，继续」。已发出的采集或写入会先核对结果。';
    return `<div class="wb-waiting" role="status"><strong>等待你完成安全验证</strong><p>${escapeHtml(site)}${w.sourceId?' · 当前验证页面货源 '+escapeHtml(w.sourceId):''}${w.phase?' · '+escapeHtml(phaseLabel(w.phase)):''}</p><p>${text}</p>${w.startedAt?`<small>已等待 <span data-wb-clock="${Number(w.startedAt)}">${elapsed(w.startedAt)}</span></small>`:''}</div>`;
  }
  function updateTasks(){
    const attention=snapshot.verificationAttention,current=get('current-task');
    const rawRun=view==='workbench-tasks'&&inspectedRun?allRuns().find(item=>item.id===inspectedRun)||currentRun():currentRun();
    const run=attention&&!snapshot.connection?.erp?.connected&&String(rawRun?.id)===String(attention.runId||attention.id)?null:rawRun;
    const info=snapshot.runPageInfo||{page,pages:Math.max(1,Math.ceil(allRuns().length/pageSize)),pageSize,total:allRuns().length};
    const batchPage=snapshot.runPageInfo?allRuns():[...allRuns()].sort((a,b)=>updatedAt(b)-updatedAt(a)).slice((page-1)*pageSize,page*pageSize);
    const historyRows=batchFilter==='all'?batchPage:batchPage.filter(item=>item.workflow===batchFilter);
    const signature=JSON.stringify([run,attention,view==='workbench-tasks'?historyRows:[],info,queryLoading]);if(signature===lastTaskSignature)return;lastTaskSignature=signature;
    const attentionNode=get('verification-attention');if(attentionNode){const id=attention?.runId||attention?.id;attentionNode.innerHTML=attention&&id?`<section class="surface wb-verification-attention" role="status"><div><strong>当前任务等待登录或安全验证</strong><p>${escapeHtml(attention.site||'对应网页')}${attention.phase?' · '+escapeHtml(phaseLabel(attention.phase)):''}</p><p>${attention.canContinue===false?'请在原网页完成验证，任务会自动核对原账号和商品。':'请先完成对应网页的验证。继续时会重新核对原账号和商品，账号未确认前不展示历史商品。'}</p></div><div class="wb-task-actions">${button('前往验证页面','open-verification',`data-id="${escapeHtml(id)}"`)}${attention.canContinue===false?'':button('验证完成，继续','resume-verification',`class="primary" data-id="${escapeHtml(id)}"`)}</div></section>`:'';}
    if(current){
      const recent=collection&&run&&terminalRuns.has(run.status);
      const title=run?`<div class="wb-current-title"><strong>${view==='workbench-tasks'?'批次详情':recent?'最近任务':'当前任务'} · ${escapeHtml(modeNames[run.workflow]||'商品处理')}</strong><span class="wb-state wb-state--${run.status==='waiting_verification'||Number(run.progress?.review??run.issues)?'warning':runState(run)==='已完成'?'good':'active'}">${escapeHtml(runState(run))}</span></div>`:'';
      const note=run?.note&&!(run.collectionReadback&&run.collectionIssue===run.note)?`<p class="muted wb-run-note">${escapeHtml(run.note)}</p>`:'';
      current.innerHTML=run?`<section class="surface wb-current-task${recent?' wb-recent-task':''}"><div>${title}${runProgressMarkup(run)}${recent?note:`<progress max="${Math.max(1,Number(run.quantity)||1)}" value="${run.collectionQuota?.success??workbenchRunProgress(run).processed}" aria-label="当前任务进度"></progress>${runTimeline(run)}${run.stageKey==='collect_wait'&&!terminalRuns.has(run.status)?`<div class="wb-waiting" role="status"><strong>${escapeHtml(run.attention||run.stage)}</strong><p>每隔 2 秒按货源 ID 核验，最多 6 次。</p></div>`:''}<p class="muted">${escapeHtml(run.note||run.stage||'任务记录已保存')}${run.sourceId||run.current?(run.status==='waiting_verification'?' · 上一处理货源 ':' · 货源 ')+escapeHtml(run.sourceId||run.current):''}${run.stageStartedAt&&!terminalRuns.has(run.status)?` · 本阶段 <span data-wb-clock="${Number(run.stageStartedAt)}">${elapsed(run.stageStartedAt)}</span>`:''}</p>${waitingMarkup(run)}`}</div><div class="wb-task-actions">${runButtons(run,{card:true})}${button('任务详情','run-detail',`class="wb-link" data-id="${escapeHtml(run.id)}"`)}</div></section>`:'';
    }
    const history=get('tasks');if(!history)return;
    history.innerHTML=historyRows.length?`<div class="wb-table-wrap"><table class="wb-runs-table"><thead><tr><th>任务</th><th>状态</th><th>处理结果</th><th>更新时间</th><th>操作</th></tr></thead><tbody>${historyRows.map(item=>`<tr><td><strong>${escapeHtml(modeNames[item.workflow]||'商品处理')}</strong>${button(item.id,'inspect-run',`class="wb-batch-id" data-id="${escapeHtml(item.id)}" aria-pressed="${rawRun?.id===item.id}"`)}${item.note?`<small>${escapeHtml(item.note)}</small>`:''}</td><td>${escapeHtml(runState(item))}</td><td>${runProgressMarkup(item)}</td><td>${escapeHtml(timestamp(updatedAt(item)))}</td><td><div class="wb-row-actions">${runButtons(item)}${button('查看记录','run-detail',`data-id="${escapeHtml(item.id)}"`)}</div></td></tr>`).join('')}</tbody></table></div>`:'<div class="wb-empty"><strong>暂无任务记录</strong><p>采集、改品和上架任务会在这里保留步骤与实际结果。</p>'+button('创建处理任务','navigate-workbench','class="primary"')+'</div>';
    get('task-range').textContent=`共 ${Number(info.total)||0} 批任务`;get('task-page').textContent=`第 ${Number(info.page)||1} / ${Number(info.pages)||1} 页`;get('task-previous').disabled=queryLoading||Number(info.page)<=1;get('task-next').disabled=queryLoading||Number(info.page)>=Number(info.pages);
  }
  function paint(){
    if(!localActive())return;
    if(pointerDown){pendingPaint=true;return;}
    pendingPaint=false;paintError();
    const scope=get('scope');scope.textContent=collection?[connectionText(),snapshot.connection?.erp?.accountName||account].filter(Boolean).join(' · '):`希音墨西哥站 · ${snapshot.connection?.erp?.connected?'妙手会话已核对':'妙手会话待核对'}${snapshot.settings?.temporaryShop?' · 改品店铺：'+shopLabel(snapshot.settings.temporaryShop):''}`;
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
      if(accountChanged){accountVersion++;selected.clear();selectionRows.clear();void collectionController?.refresh?.({refreshState:true});shop='';page=1;detailSerial++;invalidateModal();}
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
      if(accountChanged)commandError='';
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
      <p class="muted">${names.size?'已核对 '+names.size+' 个官方机型；每件商品按来源规格和妙手 SKU 共同支持的机型处理。':'正在读取官方机型资料，可点击更新资料重试。'}</p>
      <details><summary>查看机型与核对来源</summary>${sources.map(source=>`<article class="wb-model-source"><a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.name)}</a><p>${usable.includes(source)?'已核对 '+source.models.length+' 个':'资料待核对'} · ${source.checkedAt?escapeHtml(new Date(source.checkedAt).toLocaleString('zh-CN',{hour12:false})):'尚无成功记录'}${source.error?' · 本次更新失败，保留上次成功资料':''}</p><p class="muted">${escapeHtml((source.models||[]).join('、'))}</p></article>`).join('')}</details>
      <fieldset data-wb-manual-models ${mode==='manual'?'':'hidden disabled'}><label>优先处理的机型<textarea name="latestModels" rows="3" placeholder="每行一个完整机型名称">${escapeHtml((settings.latestModels||[]).join('\n'))}</textarea></label><div class="wb-two-fields"><label>机型核对来源${field('modelsReferenceUrl',settings.modelsReferenceUrl,'type="url" placeholder="https://"')}</label><label>最近核对日期${field('modelsReviewedOn',settings.modelsReviewedOn,'type="date"')}</label></div></fieldset>
      <label>默认改品店铺<select name="temporaryShop"><option value="">选择店铺</option>${shops().filter(item=>String(item.site||'MX').toUpperCase()==='MX').map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${resolveWorkbenchShop(shops(),settings.temporaryShop)?.id===item.id?'selected':''}>${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label>
      <details><summary>高级设置</summary><label>图片匹配置信度${field('minimumConfidence',settings.minimumConfidence??.9,'type="number" min="0.9" max="1" step="0.01" required')}</label></details>
    </section>`;
  }
  function settingsDraft(form){
    const values=Object.fromEntries(new FormData(form));
    return {...snapshot.settings,...values,
      latestModels:form.elements.latestModels.value.split(/[\n,，]+/).map(value=>value.trim()).filter(Boolean),
      modelsReferenceUrl:form.elements.modelsReferenceUrl.value,modelsReviewedOn:form.elements.modelsReviewedOn.value,
      minimumConfidence:Number(values.minimumConfidence),maxApiCalls:Number(values.maxApiCalls),maxCallsPerProduct:Number(values.maxCallsPerProduct)};
  }
  function showSettings(draftSettings){
    if(!received)return alert('正在读取工作台设置，请稍候。');
    const settings=draftSettings||snapshot.settings||{};
    const context=openModal('工作台设置',`${renderConnectionNotice()}<form data-wb-settings class="wb-settings-form"><section><div class="wb-section-head"><h3>本人 AI</h3>${button('打开 AI 配置','ai-settings','class="wb-link"')}</div><p class="muted">沿用插件配置中的服务地址、模型与本次会话密钥。</p><div class="wb-settings-actions">${button('测试看图与结构化输出','probe')}<span>${snapshot.readiness?.capabilityReady?'当前服务和模型已通过能力测试。':escapeHtml(snapshot.readiness?.message||'尚未完成当前配置的能力测试。')}</span></div></section>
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
        try{await command('settings',{settings:next},'工作台设置已保存。');if(dialogActive(context)){shop=next.temporaryShop;closeModal();updateShops();}}catch{}
      })();
    },{signal:context.signal});
  }
  async function probe(){
    closeModal();
    if(!await confirmDialog('测试本人 AI','将向插件配置中的 AI 服务发送一次看图与结构化输出测试，按该服务商规则计费。测试不会处理商品。','开始测试'))return;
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
      const verify=collecting&&(row.collectionPending||row.collectionSlot==='unknown')&&workbenchRecordItemPending(row);
      const retry=canRetry&&row.retryable&&row.outcome==='review'&&row.collectionSlot!=='claim'&&
        (!run.collectionQuota||run.collectionQuota.available>0||row.collectionSlot==='success');
      const failed=row.collectionSlot==='failed'&&row.outcome==='review';
      const outcome=verify?'入箱回执待核对':row.collectionSlot==='claim'?'已在公用采集箱':failed?'采集明确失败':
        ({success:'成功',review:'待复核',skip:'已跳过',skipped:'已跳过',pending:'待处理'}[row.outcome]||workbenchProductState(row).label);
      const notes=[...new Set([phaseLabel(row.stage),row.error,collectionReceiptLabel(row)].filter(value=>value&&value!==outcome))];
      const title=escapeHtml(row.title&&!/^[-+−]?\s*\d[\d.,]*\s*%$/.test(row.title)?row.title:'待获取商品名');
      const titleMarkup=row.title?.length>90?`<details class="wb-batch-title"><summary><span>${title}</span></summary><p>${title}</p></details>`:`<strong>${title}</strong>`;
      const check=verify?collectionCheckProgress(row):'';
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
    const waiting=waitingMarkup(run),note=run.note?`<p class="wb-task-detail-note muted">${escapeHtml(run.note)}</p>`:'';
    const status=waiting?'等待验证':run.collectionActions?.claim&&!run.collectionActions?.verify&&terminalRuns.has(run.status)?'待认领':runState(run);
    const tone=status==='已完成'?'good':['queued','running'].includes(run.status)&&!run.waiting?'active':'warning';
    const header={status:`<p class="wb-task-dialog-state">${escapeHtml(modeNames[run.workflow]||'商品处理')} <span class="wb-state wb-state--${tone}">${escapeHtml(status)}</span></p>`,actions:taskHeaderActions(actions)};
    const pendingMarkup=pending.length?`<section class="wb-task-pending"><h3>待处理商品</h3>${batchItemMarkup(pending,run,actions.some(action=>action.action==='retry-run-issues'))}</section>`:
      waiting?'':`<p class="wb-task-detail-empty">${data.itemPageInfo?.pendingTotal?'本页':'本批'}无待处理事项。</p>`;
    const progress=`<div class="wb-task-log-summary">${runProgressMarkup(run)}</div>`;
    const events=`<ol class="wb-events">${recordEventsMarkup(data.events)||'<li>本页暂无步骤记录。</li>'}</ol>`;
    const callTotal=data.callTotal??run.callCount??data.calls.length;
    const ai=callTotal||data.calls.length?section('ai','AI 调用记录',callRecordsMarkup(data.calls)+recordPager(data.pageInfo,' AI 记录','records',callTotal)):'';
    const history=section('processed','已处理商品',processed.length?batchItemMarkup(processed,run,false):'<p class="muted">本页暂无已处理商品。</p>')+
      section('logs','执行日志',progress+events+recordPager(data.pageInfo,'日志','records'))+ai;
    return openModal('任务详情',`${waiting}${note}${pendingMarkup}${recordPager(data.itemPageInfo,'商品','item')}<div class="wb-task-records">${history}</div>`,'',{taskHeader:header});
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
  async function showRecords(id,runId,recordPage=1,itemPage=1,opened=[]){
    const row=allProducts().find(item=>toId(item)===String(id)),run=allRuns().find(item=>String(item.id)===String(runId));
    let data={run,events:[],calls:[],items:[]};
    if(isPaged()){
      const scopeVersion=accountVersion,loadingDialog=openModal(runId?'任务详情':'商品处理记录','<p class="wb-loading" role="status">正在读取本页记录…</p>',button('关闭记录','close-dialog'),{wide:true});if(!loadingDialog)return;
      try{
        data=await request('records',{...(runId?{runId}:{id}),page:recordPage,pageSize:20,itemPage})||{};
        if(!dialogActive(loadingDialog)||scopeVersion!==accountVersion)return;
      }catch(cause){if(dialogActive(loadingDialog)){alert(cause?.message||'记录读取失败。');closeModal();}return;}
    }else{
      data.events=run?.events||allRuns().flatMap(item=>(item.events||[]).filter(event=>String(event.productId??event.id??event.sid??'')===String(id)||Boolean(row?.sid)&&String(event.sid??'')===String(row.sid)));
      data.calls=run?.calls||[];data.items=Object.values(run?.items||{});
    }
    const recordRun=runId?data.run:null;
    if(runId&&!recordRun){alert('任务记录已变化，请刷新后重试。');closeModal();return;}
    data.events=Array.isArray(data.events)?data.events:[];data.calls=Array.isArray(data.calls)?data.calls:[];
    const context=recordRun?taskRecords(data,recordRun,opened):openModal('商品处理记录',
      `<p class="muted">货源 ${escapeHtml(row?.sid||id)}</p><ol class="wb-events">${recordEventsMarkup(data.events)||'<li>本页暂无步骤记录。</li>'}</ol>${data.calls.length?'<h3>本页 AI 调用记录</h3>'+callRecordsMarkup(data.calls):''}`,
      recordPager(data.pageInfo,'记录','records')+button('关闭记录','close-dialog'),{wide:true});
    if(!context)return;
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
    const analysis=row.analysis||{},issues=analysis.imageIssues||analysis.image_issues||[];
    const canReview=Boolean(row.analysis&&row.source&&!analysis.needs_review&&!issues.length);
    const images=Array.isArray(row.sourceImages)?row.sourceImages:Array.isArray(row.source?.urls)?row.source.urls:[];
    const preparation=row.publishPreparation;
    const canReverify=!row.removed&&!row.pending&&row.verified&&(preparation?preparation.phase==='prepare'&&preparation.acknowledgedAt:row.status==='publish_failed');
    const locked=Boolean(row.removed||row.pending||preparation||uncertainStatuses.has(row.status)||['published','publish_failed','publishing','processing','collecting','saving'].includes(row.status));
    const pendingKind=row.pending?.kind||'';
    const recoveryActions=[
      !row.removed&&!preparation&&(['collect','claim'].includes(pendingKind)||!row.pending&&['needs_review','collected'].includes(row.status))?button('核验入箱','verify-collection'):'',
      !row.removed&&(preparation?.phase==='save'||row.saveExpected&&['save','fill'].includes(pendingKind))?button(preparation?'核验发布店铺保存结果':'核验保存结果','detail-check-save'):'',
      !row.removed&&!preparation&&(uncertainStatuses.has(row.status)||row.status==='publish_failed')?button('查询上架结果','detail-check-publish'):'',
      pendingKind==='ai'?button('核对 AI 请求','ack-ai'):'',
      ['prepareShop','template','fill'].includes(pendingKind)||preparation&&pendingKind==='save'?button(preparation?'登记发布准备核对':'登记妙手核对','ack-erp'):'',
      canReverify?button(preparation?'重新核验发布准备':'失败重整','detail-reverify-publish'):'',
      row.status==='needs_review'&&!row.pending&&!preparation&&canReview?button('复核工艺匹配','review-template'):'',
      row.issue?.retryable&&!row.pending&&!preparation&&row.status!=='publish_failed'?button('处理这件问题','retry-detail'):''
    ].join('');
    if(!preparation&&!row.verified&&!row.collected&&!row.collectionVerified&&(['collect','claim'].includes(pendingKind)||['candidate','needs_review'].includes(row.status))&&!row.analysis&&!row.draft&&!row.historicalDraft){
      const context=openModal('采集核验',`<div class="wb-detail-product">${pickImage(row)}<div><h3>${escapeHtml(displayTitle(row))}</h3><p>货源 ID ${escapeHtml(row.sid||'—')} · 妙手 ID ${escapeHtml(row.erpId||'待核对')}</p></div></div><p>${escapeHtml(row.error||row.stage||'等待确认入箱。')}</p><p class="muted">${escapeHtml(collectionCheckProgress(row))}</p><p class="muted">确认进入 TK 采集箱后可改品。</p>`,button('返回列表','close-dialog')+button('核验入箱','verify-collection'),{wide:true,drawer:true});
      context?.node.addEventListener('click',event=>{
        if(event.target.closest('[data-wb-action=verify-collection]')&&!busy)void command('verifyCollection',{id:toId(row)},'已查询当前入箱状态。').then(()=>showDetail(toId(row))).catch(()=>{});
      },{signal:context.signal});
      return;
    }
    const saveReason=locked?'请先处理当前操作或待核对回执。':row.manualSaveReason??(row.verified||row.analysis&&row.source&&row.draft?'':'请先核对当前商品、来源图片和现有 SKU。');
    let sourceLink='';
    try{const url=row.sourceUrl||row.url;if(sourceId(url)===String(row.sid))sourceLink='<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(url)+'">查看货源 ↗</a>';}catch{}
    const context=openModal('改品详情',`<div class="wb-detail-product">${pickImage(row)}<div><h3>${escapeHtml(displayTitle(row))}</h3><p>妙手 ID：${escapeHtml(row.erpId||'尚未核对')} · 货源 ID：${escapeHtml(row.sid||'—')} ${sourceLink}</p><span class="wb-state wb-state--${status.tone}">${escapeHtml(status.label)}</span></div></div>
      ${row.collectionCheckedAt?`<p class="muted">${escapeHtml(collectionReceiptLabel(row))}</p>`:''}
      ${row.error?`<p class="notice error">${escapeHtml(row.error)}</p>`:''}${row.pending?`<p class="notice">上次${{ai:' AI 请求',collect:'采集',claim:'认领',save:'保存',publish:'发布'}[pendingKind]||'操作'}结果需要核对，请先处理下方核验操作。</p>`:''}
      ${preparation?`<p class="notice">发布准备核对店铺：${escapeHtml(preparation.shop||preparation.shopId)}。核验通过后需重新预览并确认上架。</p>`:''}
      <section class="wb-detail-section"><div class="wb-section-head"><h3>工艺与当前 SKU</h3>${button('查看匹配依据','detail-basis','class="wb-link"')}</div><strong>${escapeHtml(row.template||analysis.template||analysis.template_name||'待匹配')}</strong><p class="muted">${escapeHtml(row.evidence||analysis.evidence||analysis.material_evidence||'尚未取得工艺判断依据。')}</p><div class="wb-two-fields"><div><small>改品使用店铺</small><p>${escapeHtml(shopLabel(row.temporaryShop)||'尚未选择')}</p></div><div><small>已核对适配机型</small><p>${escapeHtml((analysis.models||analysis.supported_models||[]).map(item=>typeof item==='string'?item:item.name).join(' / ')||'尚未核对')}</p></div></div>${Array.isArray(analysis.supported_models)&&analysis.supported_models.some(item=>item.evidence)?`<ul class="wb-model-evidence">${analysis.supported_models.filter(item=>item.evidence).map(item=>`<li><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.evidence)}</span></li>`).join('')}</ul>`:''}${issues.length?`<p class="notice error">来源图片问题：${escapeHtml(issues.map(item=>typeof item==='string'?item:item.message||item.type||'待核对').join('；'))}</p>`:''}</section>
      <section class="wb-copy-comparison"><section class="wb-detail-section wb-original-copy"><h3>来源商品</h3>${imageSource(images[0]||productImage(row))?`<img class="wb-source-hero" src="${escapeHtml(imageSource(images[0]||productImage(row)))}" alt="来源商品主图" referrerpolicy="no-referrer">`:''}<small>完整原标题</small><strong>${escapeHtml(row.sourceTitle||row.source?.title||'尚未读取来源标题')}</strong><pre>${escapeHtml(row.source?.text||row.sourceProof?.features||'尚未取得可核对的来源原文。')}</pre></section><form data-wb-detail-form><section class="wb-detail-section"><h3>西班牙语文案</h3><label>西语标题 · 上限 300 字符<textarea name="title" maxlength="300" rows="2" required ${locked?'disabled':''}>${escapeHtml(draft.title||(historicalDraft?'':row.title)||'')}</textarea></label><label>西语描述 · 上限 6000 字符<textarea name="description" maxlength="6000" rows="5" required ${locked?'disabled':''}>${escapeHtml(draft.description||'')}</textarea></label></section></form></section>
      ${reuseMarkup(row)}${mismatchMarkup(row)}
      ${historicalDraft?`<section class="wb-detail-section" data-wb-historical-draft><h3>导入的历史文案（仅供参考）</h3><p class="muted">历史内容未应用到当前商品，也不代表本次已保存或通过核验。</p><label>历史西语标题<textarea rows="2" readonly>${escapeHtml(historicalDraft.title||'')}</textarea></label><label>历史西语描述<textarea rows="5" readonly>${escapeHtml(historicalDraft.description||'')}</textarea></label></section>`:''}
      <section class="wb-detail-section"><div class="wb-section-head"><h3>描述图片</h3><small>来源产品图 · ${images.length} 张</small></div><div class="wb-source-images">${images.map((url,index)=>{const safe=imageSource(url);return safe?`<img src="${escapeHtml(safe)}" alt="来源产品图 ${index+1}" loading="lazy" referrerpolicy="no-referrer">`:'';}).join('')||'<p class="muted">尚未读取来源产品图。</p>'}</div></section>
      ${status.key==='ready'&&row.verified?'<div class="wb-verified"><strong>保存核验通过</strong><p>已重新打开同一商品，内容与 SKU 应用结果已核对。</p></div>':''}
      <div class="wb-detail-recovery">${recoveryActions}</div>
      <p class="wb-note">${escapeHtml(saveReason||'手工文案保存并重开核验，本次不调用 AI。')}</p>`,
      button('返回列表','close-dialog')+button('重新生成','regenerate',locked?'disabled':'')+button('保存并核验','save-detail',`class="primary" title="${escapeHtml(saveReason)}" ${saveReason?'disabled':''}`),{wide:true,drawer:true});
    if(!context)return;
    const editor=context.node.querySelector('[data-wb-detail-form] .wb-detail-section');
    const templateSection=context.node.querySelector('[data-wb-action=detail-basis]').closest('.wb-detail-section');
    templateSection.classList.add('wb-editor-template');editor.querySelector('h3').after(templateSection);
    const detailAccount=accountVersion,reopen=()=>{if(dialogActive(context)&&detailAccount===accountVersion){closeModal();void showDetail(id);}};
    context.node.addEventListener('click',event=>{
      const action=event.target.closest('[data-wb-action]')?.dataset.wbAction;
      if(action==='detail-basis')void(async()=>{
        let basis=templateSection.querySelector('[data-wb-template-basis]');
        if(basis){basis.hidden=!basis.hidden;return;}
        const trigger=event.target.closest('button');trigger.disabled=true;
        try{
          const list=await ensureCatalog();if(!dialogActive(context))return;
          const name=row.template||analysis.template_name||analysis.template;
          const entry=resolveCatalogEntry(list,name);
          const url=imageSource(entry?.image?.replace(/^references\//,'workbench-assets/')||'');
          basis=document.createElement('div');basis.dataset.wbTemplateBasis='';basis.className='wb-template-basis';
          basis.innerHTML=(url?'<img alt="同名模板参考图" src="'+escapeHtml(url)+'">':'')+'<p>'+escapeHtml(entry?'目录同名模板 · '+entry.name:'尚未核对到同名模板')+'</p><p>'+escapeHtml(analysis.material_evidence||row.evidence||'尚未取得来源证据。')+'</p>';
          templateSection.append(basis);
        }catch(cause){if(dialogActive(context))alert(cause.message);}finally{trigger.disabled=false;}
      })();
      if(action==='retry-detail'){closeModal();void retryIssues([toId(row)],row.issue?.runId||row.runId||row.lastRunId);}
      if(action==='review-template'){closeModal();showReview(row);}
      if(action==='verify-collection')void command('verifyCollection',{id:toId(row)},'已查询当前入箱状态。').then(reopen).catch(()=>{});
      if(action==='detail-check-publish')void command('checkPublish',{ids:[toId(row)]},'已查询上架结果。').then(reopen).catch(()=>{});
      if(action==='detail-check-save')void command('checkSave',{id:toId(row)},'已重新打开并查询保存结果。').then(reopen).catch(()=>{});
      if(action==='detail-reverify-publish'&&canReverify){closeModal();showPublishReverification(row);}
      if(action==='ack-ai')void (async()=>{closeModal();if(await confirmDialog('核对 AI 请求','请先在本人 AI 服务后台核对本次请求与费用。确认后只解除这条未知请求的阻断，不会自动重新生成。','我已核对服务记录'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row),...(row.version!==undefined?{version:row.version}:{})},'核对已记录。请自行决定是否重新生成。');}catch{}})();
      if(action==='ack-erp')void (async()=>{closeModal();if(await confirmDialog('登记妙手核对',preparation?'请在本次发布准备的目标店铺核对实际内容。登记只解除本次操作锁，保存结果仍需核验。':'请先在妙手核对该货源的改品店铺、SKU 模板和编辑内容。登记后不会自动保存或发布，重新处理需手动发起。','我已核对妙手商品'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row),...(row.version!==undefined?{version:row.version}:{})},'妙手核对已记录。');if(preparation)await showDetail(id);}catch{}})();
      if(action==='regenerate')void (async()=>{closeModal();if(await confirmDialog('重新生成文案','将使用本人 AI 重新处理这件商品并保存核验，服务可能产生费用。','重新生成'))try{await command('start',{workflow:'edit',quantity:1,urls:[],ids:[toId(row)],regenerate:true},'已创建重新生成任务。');}catch{}})();
      if(action==='save-detail')void (async()=>{const form=context.node.querySelector('[data-wb-detail-form]');if(!form.reportValidity())return;const values=Object.fromEntries(new FormData(form)),saveButton=context.node.querySelector('[data-wb-action=save-detail]');saveButton.disabled=true;try{await command('saveDraft',{id:toId(row),title:values.title,description:values.description});if(detailAccount!==accountVersion)return;await command('start',{workflow:'edit',quantity:1,urls:[],ids:[toId(row)],manualOnly:true},'已创建保存核验任务。');if(dialogActive(context))closeModal();}catch{if(dialogActive(context))saveButton.disabled=false;}})();
    },{signal:context.signal});
  }
  function showPublishReverification(row){
    const preparation=row.publishPreparation,preferred=preparation?.shopId||row.finalShopId||row.publicationReceipt?.shopId||row.finalShop||row.verifiedShopId||row.temporaryShop;
    const list=shops().filter(item=>(!item.site||String(item.site).toUpperCase()==='MX')&&(!preparation||String(workbenchShopValue(item))===String(preparation.shopId)));
    const selected=resolveWorkbenchShop(list,preferred);
    const context=openModal(preparation?'重新核验发布准备':'失败重整',`<p>确认已在妙手排查原问题。系统将在所选店铺核对标题、描述、描述图和 SKU。换店时会重新关联并保存，核验通过后可重新预览上架。</p><label>核验店铺<select data-wb-reverify-shop><option value="">请选择授权的墨西哥店铺</option>${list.map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}" ${item===selected?'selected':''}>${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label>`,button('取消','close-dialog')+button('开始重整核验','confirm-reverify','class="primary"'));
    const scopeVersion=accountVersion;
    context?.node.querySelector('[data-wb-action=confirm-reverify]').addEventListener('click',async event=>{
      const shop=context.node.querySelector('[data-wb-reverify-shop]').value;
      if(!shop||scopeVersion!==accountVersion)return alert('请选择当前账号实际授权的墨西哥店铺。');
      const trigger=event.currentTarget;trigger.disabled=true;
      try{await command('reverifyPublish',{id:toId(row),shop,version:row.version},'已创建发布店铺重整核验任务。');if(dialogActive(context))closeModal();}
      catch{if(dialogActive(context))trigger.disabled=false;}
    },{signal:context.signal});
  }
  async function showReview(row){
    if(!catalog().length){const scopeVersion=accountVersion,loadingDialog=openModal('复核工艺匹配','<p class="wb-loading" role="status">正在读取工艺目录…</p>',button('取消','close-dialog'));if(!loadingDialog)return;try{await ensureCatalog();if(!dialogActive(loadingDialog)||scopeVersion!==accountVersion)return;}catch(cause){if(dialogActive(loadingDialog)){alert(cause?.message||'工艺目录读取失败。');closeModal();}return;}}
    const template=resolveCatalogEntry(catalog(),row.analysis?.template_name||row.template)?.name;
    const context=openModal('复核工艺匹配',`<p>货源 ${escapeHtml(row.sid)} · ${escapeHtml(row.sourceTitle||row.title||'')}</p><p class="muted">仅在来源与参考图能核实同名模板时填写。复核不会清除图片风险。</p><form data-wb-review><label>同名工艺模板<select name="template" required><option value="">选择模板</option>${catalog().map(entry=>{const name=entry.name||entry;return `<option value="${escapeHtml(name)}" ${name===template?'selected':''}>${escapeHtml(name)}</option>`;}).join('')}</select></label><label>复核人${field('reviewer','','required')}</label><label>复核依据<textarea name="evidence" rows="4" required></textarea></label></form>`,button('取消','close-dialog')+button('保存复核','submit-review','class="primary"'),{wide:true});
    if(context)context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=submit-review]'))void(async()=>{const form=context.node.querySelector('[data-wb-review]');if(!form.reportValidity())return;try{await command('review',{id:toId(row),...Object.fromEntries(new FormData(form))},'工艺复核已保存。');closeModal();}catch{}})();},{signal:context.signal});
  }
  async function previewPublish(){
    const ids=selectionIds('readyIds');if(!ids.length)return alert('请先选择已通过保存核验的商品。');
    const list=shops().filter(item=>!item.site||String(item.site).toUpperCase()==='MX');
    const context=openModal('选择上架店铺',`${renderConnectionNotice()}<p>本次预览 ${ids.length} 件商品。</p><label>上架店铺<select data-wb-publish-shop><option value="">请选择上架店铺</option>${list.map(item=>`<option value="${escapeHtml(workbenchShopValue(item))}">${escapeHtml(workbenchShopLabel(item))}</option>`).join('')}</select></label>`,button('返回列表','close-dialog')+button('核对上架清单','load-publish','class="primary"'));
    if(!context)return;
    context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=load-publish]'))void(async()=>{
      const value=context.node.querySelector('[data-wb-publish-shop]').value;if(!value)return alert('请选择实际授权的上架店铺。');
      const scopeVersion=accountVersion;
      try{const preview=await command('previewPublish',{ids,shop:value});if(dialogActive(context)&&scopeVersion===accountVersion){closeModal();showPublishConfirmation(preview);}}catch{}
    })();},{signal:context.signal});
  }
  function showPublishConfirmation(preview){
    const products=Array.isArray(preview?.products)?preview.products:[],name=String(preview?.shop||'');
    if(!preview?.token||!name||!products.length)return alert('上架预览未返回完整清单，请重新读取。');
    const expires=Number(preview.expiresAt)||Date.now()+600000;
    const context=openModal('上架预览',`<div class="wb-publish-count"><strong>本次上架 ${products.length} 件商品</strong><span class="wb-state wb-state--active">待提交</span></div><p class="muted">商品已通过保存核验</p><div class="wb-two-fields wb-publish-scope"><div><small>上架店铺</small><strong>${escapeHtml(name)}</strong></div><div><small>销售站点</small><strong>${escapeHtml(preview.site||'MX')}</strong></div></div><div class="wb-publish-products">${products.map(row=>`<div>${pickImage(row)}<span><strong>${escapeHtml(row.title||row.sourceTitle||row.sid)}</strong><small>货源 ${escapeHtml(row.sid||'—')} · ${escapeHtml(row.template||'')}</small></span><span class="wb-state wb-state--good">核验通过</span></div>`).join('')}</div><p class="notice">将以上商品提交到所选店铺，上架结果会显示在任务记录中。</p><label>输入「发布到 ${escapeHtml(name)}」确认店铺<input data-wb-confirm-text autocomplete="off" placeholder="发布到 ${escapeHtml(name)}"></label><p class="wb-note">本次确认有效至 ${escapeHtml(timestamp(expires))}，商品内容发生变化后需重新预览。</p>`,button('返回列表','close-dialog')+button(`提交上架 ${products.length} 件`,'confirm-publish','class="primary" disabled'),{wide:true});
    if(!context)return;
    const input=context.node.querySelector('[data-wb-confirm-text]'),submit=context.node.querySelector('[data-wb-action=confirm-publish]');
    const timer=setInterval(()=>{if(!modal.open||disposed)return clearInterval(timer);if(Date.now()>=expires){submit.disabled=true;input.disabled=true;alert('上架预览已过期，请重新核对。');clearInterval(timer);}},1000);
    context.node.addEventListener('close',()=>{if(!context.node.open)clearInterval(timer);},{signal:context.signal});
    context.signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
    input.addEventListener('input',()=>{submit.disabled=input.value!=='发布到 '+name||Date.now()>=expires;},{signal:context.signal});
    submit.addEventListener('click',()=>void(async()=>{if(submit.disabled)return;submit.disabled=true;try{await command('confirmPublish',{token:preview.token,typed:input.value},'上架任务已提交，请在任务记录查看实际结果。');closeModal();}catch{submit.disabled=true;}})(),{signal:context.signal});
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
      const form=event.target;if(busy||!form.reportValidity())return;
      const mode=workflow,scopeVersion=accountVersion,targetShop=shop;
      const range=mode==='edit'?editSelection():null;
      if(range&&!range.ready)return alert(range.reason);
      const count=range?range.count:Number(form.elements.quantity.value);
      if(!Number.isSafeInteger(count)||count<1)return alert('请输入大于 0 的整数件数。');
      const parsed=linkedProducts(!range&&sourceMode==='links'?form.elements.urls.value:'');
      if(!range&&sourceMode==='links'&&(parsed.invalid.length||!parsed.urls.length))return alert('请核对指定链接，每行填写一条有效的希音墨西哥站商品详情链接。');
      if(mode!=='collect'&&!targetShop)return alert('请选择改品使用的实际店铺。');
      const payload={workflow:mode,quantity:count,urls:parsed.urls,...(mode!=='collect'?{temporaryShop:targetShop}:{})};
      if(range?.nativeItems)payload.nativeItems=range.nativeItems;
      if(range?.ids){payload.ids=range.ids;const rows=selectedProducts();if(rows.length===range.count&&rows.every(row=>row.hasManualDraft))payload.manualOnly=true;}
      try{
        if(mode!=='collect'&&editGaps().length)return alert(editGaps().join(' · '));
        if(!localActive()||scopeVersion!==accountVersion||mode!==workflow||targetShop!==shop||(range&&JSON.stringify(range)!==JSON.stringify(editSelection())))return alert('当前账号或商品选择已变化，请重新核对。');
        await command('start',payload,'处理任务已创建，进度会在面板内更新。');
        remember();
      }catch{}
    })();
  },{signal});
  host.addEventListener('input',event=>{
    if(event.target===get('search')){keyword=event.target.value;page=1;requestPage({delay:180});}
    const el=event.target;if(get('start-form')?.contains(el)&&['quantity','urls'].includes(el.name)){if(el.name==='quantity')quantity=el.value;else urls=el.value;updateMode();}
  },{signal});
  host.addEventListener('change',event=>{
    const el=event.target;
    if(el.dataset.wbSelect){const id=el.dataset.wbSelect;el.checked?selected.add(id):selected.delete(id);if(el.checked){const row=allProducts().find(row=>toId(row)===id);if(row)selectionRows.set(id,row);}else selectionRows.delete(id);el.closest('tr').classList.toggle('wb-selected-row',el.checked);const ids=productPage().rows.map(toId),selectAll=get('select-all');selectAll.checked=ids.length>0&&ids.every(id=>selected.has(id));selectAll.indeterminate=ids.some(id=>selected.has(id))&&!selectAll.checked;updateActions();updateMode();if(isPaged())void refresh();return;}
    if(el===get('select-all')){const rows=productPage().rows;rows.forEach(row=>{const id=toId(row);if(el.checked){selected.add(id);selectionRows.set(id,row);}else{selected.delete(id);selectionRows.delete(id);}});updateProducts(true);updateMode();if(isPaged())void refresh();return;}
    if(el===get('batch-filter')){batchFilter=el.value;lastTaskSignature='';updateTasks();}
    if(el===get('sort')){sort=el.value;page=1;requestPage();}
    if(el===get('page-size')){pageSize=Number(el.value);page=1;requestPage();}
    if(el===get('issue-kind')){issueKind=el.value;page=1;requestPage();}
    if(el.name==='workflow'){workflow=el.value;updateMode();updateActions();}
    if(el===get('source-mode')){sourceMode=el.value;updateMode();}
    if(el===get('shop')){shop=el.value;updateMode();}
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
    if(action==='refresh')void refresh({refreshConnection:true});if(['settings','prepare-settings'].includes(action))showSettings();if(action==='templates')showTemplates();
    if(action==='links'){sourceMode=sourceMode==='links'?'auto':'links';updateMode();if(sourceMode==='links')get('url-field').querySelector('textarea').focus();}
    if(action==='recycle'){recycle=!recycle;selected.clear();selectionRows.clear();filter='all';if(collection)selectCollection('records');issueKind='all';page=1;get('issue-kind').value='all';requestPage();}
    if(action==='previous'||action==='task-previous'){page--;requestPage();}if(action==='next'||action==='task-next'){page++;requestPage();}
    if(action==='detail')showDetail(id);if(action==='product-records')showRecords(id);
    if(action==='inspect-run'){inspectedRun=id;lastTaskSignature='';updateTasks();}
    if(action==='run-detail')showRecords(null,id);if(action==='run-control')void command('control',{runId:id,command:target.dataset.command}).catch(()=>{});
    if(action==='open-verification'||action==='resume-verification'){if(busy)return;target.disabled=true;void command(action==='open-verification'?'openVerification':'resumeVerification',{runId:id},action==='resume-verification'?'验证页面已核对，按已记录结果继续。':'已定位本次任务的验证页面。').catch(()=>{}).finally(()=>{if(target.isConnected)target.disabled=false;});}
    if(action==='retry-run-issues')void retryIssues([],id);if(action==='retry-selected')void retryIssues(selectionIds('issueIds'));
    if(action==='verify-run-collection'&&!busy)void verifyBatchCollection(id).catch(()=>{});
    if(action==='claim-run-collection'&&!busy)void command('retryIssues',{runId:id,claim:true},'已继续核对认领。').catch(()=>{});
    if(action==='ack-run-ai')void acknowledgeRunAi(id,target.dataset.pendingId);
    if(action==='preview-publish')void previewPublish();
    if(action==='check-publish')void command('checkPublish',{ids:selectionIds('pendingIds')},'已查询上架结果。').catch(()=>{});
    if(action==='edit-selected'&&selected.size){selectEditMode();if(!get('start').disabled)get('start-form').requestSubmit();else alert(get('start').title);}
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
  const clockInterval=setInterval(()=>{if(localActive())for(const node of host.querySelectorAll('[data-wb-clock]'))node.textContent=elapsed(node.dataset.wbClock);},1000);
  return {refresh,destroy(){if(disposed)return;remember();disposed=true;collectionController?.destroy();detailSerial++;clearTimeout(searchTimer);clearInterval(interval);clearInterval(clockInterval);controller.abort();dialogAbort?.abort();closeModal();if(modal.dataset.workbenchOwner===dialogToken){modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;}if(ownModal)modal.remove();}};
}

export {mountProductWorkbench,workbenchProductState,workbenchProductPage,workbenchPublishableIds,workbenchRunProgress};
