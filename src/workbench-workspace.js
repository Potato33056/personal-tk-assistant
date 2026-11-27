const escapeHtml=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const terminalRuns=new Set(['finished','completed','stopped','blocked','failed','interrupted']);
const readyStatuses=new Set(['saved_verified']);
const uncertainStatuses=new Set(['submitted','publish_unknown']);
const modeNames={collect_edit:'采集并改品',collect:'仅采集',edit:'仅改品',publish:'上架',probe:'AI 能力测试'};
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
function workbenchProductPage(products,{filter='all',keyword='',sort='newest',page=1,pageSize=20,recycle=false}={}){
  const needle=String(keyword).trim().toLocaleLowerCase();
  const counts={all:0,candidate:0,collected:0,ready:0,review:0,published:0,pending:0,running:0,removed:0};
  for(const row of products){const state=workbenchProductState(row);counts[state.key]++;if(!row.removed)counts.all++;}
  const matches=products.filter(row=>{
    const state=workbenchProductState(row);
    return Boolean(row.removed)===recycle&&(filter==='all'||state.key===filter)&&(!needle||[row.title,row.sourceTitle,row.sid,row.template,row.error].some(value=>String(value??'').toLocaleLowerCase().includes(needle)));
  }).sort((a,b)=>(sort==='oldest'?1:-1)*(updatedAt(a)-updatedAt(b))||toId(a).localeCompare(toId(b)));
  const size=[20,50,100].includes(Number(pageSize))?Number(pageSize):20;
  const pages=Math.max(1,Math.ceil(matches.length/size));
  const current=Math.max(1,Math.min(Number(page)||1,pages));
  return {counts,matches,rows:matches.slice((current-1)*size,current*size),page:current,pages,pageSize:size};
}
function workbenchPublishableIds(products,ids){
  const wanted=new Set(ids.map(String));
  return products.filter(row=>wanted.has(toId(row))&&!row.removed&&readyStatuses.has(row.status)&&row.verified&&!row.pending).map(toId);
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
function runState(run){return {queued:'等待处理',running:'处理中',pausing:'正在暂停',paused:'已暂停',stopping:'正在停止',stopped:'已停止',finished:'已完成',completed:'已完成',blocked:'待处理',failed:'处理失败',interrupted:'已中断'}[run.status]||String(run.status||'等待处理');}
function countDone(run){return Array.isArray(run.done)?run.done.length:Number(run.completed??run.succeeded??0)||0;}
function safeFilename(){return `商品工作台记录_${new Date().toISOString().slice(0,10)}.json`;}
function mountProductWorkbench(host,{view='workbench',request,onNavigate=()=>{},onOpenAiSettings=()=>{},onGrantPermissions,modal:sharedModal,notify=()=>{}}={}){
  if(!host)return {destroy(){}};
  if(typeof request!=='function')throw new TypeError('商品工作台缺少请求接口。');
  const document=host.ownerDocument,win=document.defaultView;
  const controller=new AbortController(),signal=controller.signal;
  const memo=viewDrafts.get(view)||{};
  let snapshot={settings:{},products:[],runs:[],connection:{}},account='',accountVersion=0,received=false,disposed=false,busy=0,loading=false,refreshAgain=false,error='',page=memo.page||1;
  let filter=memo.filter||(view==='workbench-publish'?'ready':'all'),keyword=memo.keyword||'',sort=memo.sort||'newest',pageSize=memo.pageSize||20,recycle=false;
  let workflow=memo.workflow||'collect_edit',quantity=memo.quantity||'',sourceMode=memo.sourceMode||'auto',urls=memo.urls||'',shop=memo.shop||'';
  let selected=new Set(),pointerDown=false,pendingPaint=false,lastListSignature='',lastTaskSignature='',dialogAbort=null,dialogToken='',ownModal=false,permissionOrigins=[];
  const modal=sharedModal||document.createElement('dialog');
  if(!sharedModal){ownModal=true;document.body.append(modal);}
  const localActive=()=>!disposed&&host.isConnected;
  const allProducts=()=>Array.isArray(snapshot.products)?snapshot.products:[];
  const allRuns=()=>Array.isArray(snapshot.runs)?snapshot.runs:[];
  const shops=()=>Array.isArray(snapshot.connection?.erp?.shops)?snapshot.connection.erp.shops:[];
  const catalog=()=>Array.isArray(snapshot.catalog?.entries)?snapshot.catalog.entries:Array.isArray(snapshot.catalog)?snapshot.catalog:[];
  const selectedProducts=()=>allProducts().filter(row=>selected.has(toId(row)));
  const currentRun=()=>allRuns().find(run=>!terminalRuns.has(run.status))||allRuns()[0];
  const get=id=>host.querySelector(`[data-wb="${id}"]`);
  function remember(){viewDrafts.set(view,{workflow,quantity,sourceMode,urls,shop,filter,keyword,sort,page,pageSize});}
  function alert(message){notify(String(message||''));}
  function setBusy(delta){busy=Math.max(0,busy+delta);if(localActive())updateActions();}
  async function command(action,payload={},success=''){
    setBusy(1);
    try{const result=await request(action,payload);if(!localActive())return result;if(success)alert(success);await refresh();return result;}
    catch(cause){if(localActive()){error=cause?.message||'操作未完成，请重试。';permissionOrigins=Array.isArray(cause?.origins)?cause.origins:Array.isArray(cause?.permissions)?cause.permissions:[];paintError();alert(error);}throw cause;}
    finally{setBusy(-1);}
  }
  function paintError(){if(!localActive())return;get('error').textContent=error;get('error').hidden=!error;const node=get('permissions');if(node){node.hidden=!permissionOrigins.length;node.innerHTML=permissionOrigins.length?'<span>本次操作需要访问实际返回的地址。</span>'+button('授权所需地址','grant-permissions'):'';}}
  async function grantPermissions(origins){if(!Array.isArray(origins)||!origins.length)return;if(typeof onGrantPermissions!=='function')return alert('请在扩展中授予本次实际图片或服务地址的访问权限。');try{await onGrantPermissions([...new Set(origins)]);permissionOrigins=[];await refresh();alert('访问权限已更新，请重新核对当前任务。');}catch(cause){alert(cause?.message||'未获得访问权限。');}}
  function field(name,value,extra=''){return `<input name="${name}" value="${escapeHtml(value??'')}" ${extra}>`;}
  function pickImage(row,extra=''){const src=productImage(row);return src?`<img src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" ${extra}>`:'<span class="wb-no-image" aria-label="尚未读取图片">—</span>';}
  function formMarkup(){return `<section class="surface wb-create"><div class="wb-section-head"><h2>创建任务</h2><span data-wb="connection" class="muted" role="status">正在核对希音与妙手会话…</span></div>
    <form data-wb="start-form"><fieldset class="wb-modes"><legend class="sr-only">处理方式</legend>${[['collect_edit','采集并改品','采集入箱 → AI 改品 → 保存待上架'],['collect','仅采集','采集到妙手，之后再改品'],['edit','仅改品','优化已采集商品，保存后待上架']].map(([id,title,help])=>`<label class="wb-mode"><input type="radio" name="workflow" value="${id}" ${workflow===id?'checked':''}><span><strong>${title}</strong><small>${help}</small></span></label>`).join('')}</fieldset>
    <div class="wb-run-fields"><label><span data-wb="source-label">采集来源</span><select name="sourceMode" data-wb="source-mode"><option value="auto" ${sourceMode==='auto'?'selected':''}>希音墨西哥站 · 自动选款</option><option value="links" ${sourceMode==='links'?'selected':''}>指定商品链接</option></select></label><label>本次数量${field('quantity',quantity,'type="number" min="1" step="1" required placeholder="填写件数" inputmode="numeric"')}</label><label>改品使用店铺<select name="shop" data-wb="shop"><option value="">正在读取店铺…</option></select></label><button class="primary" type="submit" data-wb="start">开始处理</button></div>
    <div class="wb-form-foot"><p data-wb="mode-help"></p><div>${button('粘贴商品链接','links','class="wb-link"')}${button('查看工艺模板','templates','class="wb-link"')}</div></div>
    <label class="wb-urls" data-wb="url-field" ${sourceMode==='links'?'':'hidden'}>希音墨西哥站商品链接<textarea name="urls" rows="3" placeholder="粘贴商品详情链接，每行一条">${escapeHtml(urls)}</textarea></label></form></section>`;}
  function skeleton(){
    host.innerHTML=`<section class="wb-workspace" aria-label="商品工作台"><div class="wb-toolbar"><p data-wb="scope" class="muted">希音墨西哥站 · 妙手 TikTok 采集箱</p><div>${button('导入商品记录','import','class="wb-link"')}${button('导出商品记录','export','class="wb-link"')}${button('工作台设置','settings')}</div><input data-wb="import-file" type="file" accept=".json,application/json" hidden></div><p class="notice error wb-error" role="alert" data-wb="error" hidden></p><div class="notice wb-permissions" data-wb="permissions" hidden></div>
    <div class="surface wb-stats" data-wb="stats" aria-label="商品统计"></div>${view==='workbench'?formMarkup():''}
    ${view!=='workbench-tasks'?'<div data-wb="current-task"></div>':''}
    ${view==='workbench-tasks'?'<section class="surface wb-history"><div class="wb-section-head"><h2>任务记录</h2>'+button('刷新记录','refresh')+'</div><div data-wb="tasks"></div></section>':`<section class="surface wb-products"><div class="wb-product-head"><div class="wb-tabs" data-wb="tabs" role="tablist" aria-label="商品状态"></div>${button('回收站','recycle','class="wb-link" data-wb="recycle"')}</div>
    <div class="wb-list-actions"><label class="sr-only" for="wb-search-${view}">搜索商品</label><input id="wb-search-${view}" data-wb="search" type="search" placeholder="搜索商品标题、货源 ID 或模板" value="${escapeHtml(keyword)}"><select data-wb="sort" aria-label="按更新时间排序"><option value="newest" ${sort==='newest'?'selected':''}>最近更新优先</option><option value="oldest" ${sort==='oldest'?'selected':''}>最早更新优先</option></select><span data-wb="selected" class="muted"></span><div class="wb-bulk" data-wb="bulk"></div></div>
    <div class="wb-table-wrap" data-wb="table" tabindex="0" role="region" aria-label="工作台商品列表"><table class="wb-table"><colgroup><col class="wb-col-select"><col class="wb-col-product"><col class="wb-col-source"><col class="wb-col-template"><col class="wb-col-status"><col class="wb-col-time"><col class="wb-col-actions"></colgroup><thead><tr><th><input type="checkbox" data-wb="select-all" aria-label="选择当前页商品"></th><th>商品信息</th><th>来源</th><th>工艺模板</th><th>当前状态</th><th>更新时间</th><th>操作</th></tr></thead><tbody data-wb="rows"></tbody></table></div><footer class="wb-pagination"><span data-wb="range"></span><div>${button('上一页','previous','data-wb="previous"')}<span data-wb="page"></span>${button('下一页','next','data-wb="next"')}<select data-wb="page-size" aria-label="每页数量">${[20,50,100].map(n=>`<option value="${n}" ${pageSize===n?'selected':''}>${n} 条/页</option>`).join('')}</select></div></footer></section><p class="wb-note">待上架商品已通过保存核验；点击「预览上架」选择店铺并确认提交。</p>`}</section>`;
    if(view==='workbench'){updateMode();updateShops();}
    paint();
  }
  function updateMode(){
    const form=get('start-form');if(!form)return;
    const mode=form.querySelector('[name=workflow]:checked')?.value||workflow;workflow=mode;
    const source=get('source-mode'),label=get('source-label'),shopSelect=get('shop');
    if(mode==='edit'){source.disabled=true;label.textContent='商品来源';source.options[0].textContent=selected.size?'所选的已采集商品':'妙手 TikTok 采集箱';get('url-field').hidden=true;}
    else{source.disabled=false;label.textContent='采集来源';source.options[0].textContent='希音墨西哥站 · 自动选款';source.value=sourceMode;get('url-field').hidden=sourceMode!=='links';}
    shopSelect.disabled=mode==='collect';
    const count=Number(quantity),suffix=Number.isSafeInteger(count)&&count>0?` ${count} 件`:'';
    get('start').textContent=({collect_edit:'开始处理',collect:'开始采集',edit:'开始改品'}[mode])+suffix;
    get('mode-help').textContent={collect_edit:'优先采集销量较高、工艺匹配的手机壳；改品完成后保存，等待上架确认。',collect:'采集并确认入箱，完成后进入「待改品」；本次不调用 AI。',edit:'从已采集商品生成文案、应用模板，保存核验后进入「待上架」。'}[mode];
    remember();
  }
  function updateShops(){
    const select=get('shop');if(!select)return;
    if(document.activeElement===select||pointerDown)return;
    const list=shops().filter(item=>!item.site||String(item.site).toUpperCase()==='MX');
    const valid=new Set(list.map(item=>String(item.name??item.id)));
    if(!shop&&valid.has(snapshot.settings?.temporaryShop))shop=snapshot.settings.temporaryShop;
    if(shop&&!valid.has(shop))shop='';
    const html='<option value="">选择改品店铺</option>'+list.map(item=>`<option value="${escapeHtml(item.name??item.id)}" ${String(item.name??item.id)===shop?'selected':''}>${escapeHtml(item.name??item.id)}${item.site?' · '+escapeHtml(item.site):''}</option>`).join('');
    if(select.innerHTML!==html)select.innerHTML=html;
    const text=get('connection');if(text)text.textContent=connectionText();
  }
  function connectionText(){
    const connection=snapshot.connection||{};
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
    const ids=[...selected],ready=workbenchPublishableIds(allProducts(),ids),pending=selectedProducts().filter(row=>uncertainStatuses.has(row.status));
    if(get('selected'))get('selected').textContent=`已选 ${selected.size} 件`;
    const container=get('bulk');if(container){
      const markup=recycle?`${button('恢复所选','restore',`data-wb-busy ${!ids.length||busy?'disabled':''}`)}${button('彻底删除','purge',`class="secondary-danger" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`:
      `${view==='workbench'?button('改品所选','edit-selected',`data-wb-busy ${!ids.length||busy?'disabled':''}`):''}${button(`预览上架${ready.length?' '+ready.length+' 件':''}`,'preview-publish',`class="wb-accent" data-wb-busy ${!ready.length||busy?'disabled':''}`)}${pending.length?button('查询上架结果','check-publish',`data-wb-busy ${busy?'disabled':''}`):''}${button('移入回收站','remove',`class="wb-link" data-wb-busy ${!ids.length||busy?'disabled':''}`)}`;
      if(container.innerHTML!==markup&&!pointerDown)container.innerHTML=markup;
    }
    const submit=get('start');if(submit)submit.disabled=Boolean(busy||!received);
  }
  function productRows(rows){
    return rows.map(row=>{
      const id=toId(row),status=workbenchProductState(row),title=row.title||row.sourceTitle||'尚未读取商品标题';
      const action=status.key==='review'?'查看问题':status.key==='published'?'查看上架结果':status.key==='collected'?'开始改品':'查看改品';
      const note=row.error||row.stage|| (status.key==='ready'?'保存核验通过':'');
      return `<tr data-wb-row="${escapeHtml(id)}" class="${selected.has(id)?'wb-selected-row':''}"><td><input type="checkbox" data-wb-select="${escapeHtml(id)}" aria-label="选择商品 ${escapeHtml(row.sid||title)}" ${selected.has(id)?'checked':''}></td>
        <td><div class="wb-product">${pickImage(row)}<div><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><small>货源 ID：${escapeHtml(row.sid||'—')}</small></div></div></td>
        <td><span>SHEIN<small>墨西哥站 · MX</small></span></td><td>${escapeHtml(row.template||'待匹配')}<small>${escapeHtml(row.evidence||'')}</small></td><td><span class="wb-state wb-state--${status.tone}">${escapeHtml(status.label)}</span>${note?`<small class="wb-row-note" title="${escapeHtml(note)}">${escapeHtml(note)}</small>`:''}</td>
        <td>${escapeHtml(timestamp(updatedAt(row)))}<small>${escapeHtml(row.temporaryShop||'')}</small></td><td><div class="wb-row-actions">${button(recycle?'查看详情':action,'detail',`data-id="${escapeHtml(id)}"`)}${button('处理记录','product-records',`data-id="${escapeHtml(id)}"`)}${recycle?button('恢复','restore-one',`data-id="${escapeHtml(id)}"`):''}</div></td></tr>`;
    }).join('');
  }
  function updateProducts(force=false){
    if(view==='workbench-tasks')return;
    const result=workbenchProductPage(allProducts(),{filter,keyword,sort,page,pageSize,recycle});page=result.page;
    const tabs=[['all',recycle?'回收站':'全部',recycle?result.counts.removed:result.counts.all],...(!recycle?[...(result.counts.candidate?[['candidate','待采集',result.counts.candidate]]:[]),['collected','待改品',result.counts.collected],['ready','待上架',result.counts.ready],['review','待复核',result.counts.review],['published','已上架',result.counts.published],...(result.counts.pending?[['pending','上架待回查',result.counts.pending]]:[])]:[])];
    const tabHtml=tabs.map(([id,label,count])=>`<button type="button" class="wb-tab" role="tab" data-wb-filter="${id}" aria-selected="${filter===id}">${label} <small>${count}</small></button>`).join('');
    const tabHost=get('tabs');if(tabHost.innerHTML!==tabHtml)tabHost.innerHTML=tabHtml;
    const recycleButton=get('recycle');recycleButton.textContent=recycle?'返回商品':'回收站';
    const rows=get('rows'),table=get('table'),signature=JSON.stringify([result.rows,[...selected],recycle,received,keyword,filter]);
    if(force||signature!==lastListSignature){
      const focused=document.activeElement,selectionId=focused?.dataset?.wbSelect;
      const top=table.scrollTop,left=table.scrollLeft;
      rows.innerHTML=result.rows.length?productRows(result.rows):`<tr><td colspan="7" class="wb-empty"><strong>${!received?'正在读取工作台…':recycle?'回收站暂无商品':keyword?'没有找到匹配的商品':filter==='ready'?'暂无待上架商品':'暂无商品记录'}</strong><p>${!received?'请稍候。':recycle?'移入回收站的记录会显示在这里。':filter==='ready'?'商品保存并重开核验通过后，将显示在这里。':'创建采集任务，或导入本扩展此前导出的商品记录。'}</p></td></tr>`;
      table.scrollTop=top;table.scrollLeft=left;lastListSignature=signature;
      if(selectionId)Array.from(rows.querySelectorAll('[data-wb-select]')).find(el=>el.dataset.wbSelect===selectionId)?.focus({preventScroll:true});
    }
    get('range').textContent=result.matches.length?`显示第 ${(page-1)*pageSize+1}–${Math.min(page*pageSize,result.matches.length)} 项，共 ${result.matches.length} 项`:'共 0 项';
    get('page').textContent=`第 ${page} / ${result.pages} 页`;
    get('previous').disabled=page<=1;get('next').disabled=page>=result.pages;
    const ids=result.rows.map(toId),selectAll=get('select-all');selectAll.checked=ids.length>0&&ids.every(id=>selected.has(id));selectAll.indeterminate=ids.some(id=>selected.has(id))&&!selectAll.checked;selectAll.disabled=!ids.length;
    updateStats(result.counts);updateActions();remember();
  }
  function runButtons(run){
    const id=escapeHtml(run.id);
    if(run.pending?.kind==='ai')return button('核对 AI 请求','ack-run-ai',`data-id="${id}" data-pending-id="${escapeHtml(run.pending.id||'')}"`);
    if(['queued','running','pausing','paused'].includes(run.status))return `${button(run.status==='paused'?'继续任务':'暂停任务','run-control',`data-id="${id}" data-command="${run.status==='paused'?'resume':'pause'}"`)}${button('停止任务','run-control',`data-id="${id}" data-command="stop"`)}`;
    if(['blocked','interrupted','stopped','failed'].includes(run.status))return button('继续核对','run-control',`data-id="${id}" data-command="retry"`);
    return '';
  }
  function updateTasks(){
    const signature=JSON.stringify(allRuns());if(signature===lastTaskSignature)return;lastTaskSignature=signature;
    const run=currentRun(),current=get('current-task');
    if(current)current.innerHTML=run?`<section class="surface wb-current-task"><div><div class="wb-current-title"><strong>当前任务 · ${escapeHtml(modeNames[run.workflow]||'商品处理')}</strong><span class="wb-state wb-state--active">${escapeHtml(runState(run))}</span><small>已完成 ${countDone(run)} / ${Number(run.quantity)||0} 件</small></div><progress max="${Math.max(1,Number(run.quantity)||1)}" value="${countDone(run)}" aria-label="当前任务进度"></progress><p class="muted">${escapeHtml(run.stage||run.note||(run.current?'正在处理货源 '+run.current:'任务记录已保存'))}</p></div><div class="wb-task-actions">${runButtons(run)}${button('任务详情','run-detail',`class="wb-link" data-id="${escapeHtml(run.id)}"`)}</div></section>`:'';
    const history=get('tasks');if(!history)return;
    history.innerHTML=allRuns().length?`<div class="wb-table-wrap"><table class="wb-runs-table"><thead><tr><th>任务</th><th>状态</th><th>进度</th><th>更新时间</th><th>操作</th></tr></thead><tbody>${[...allRuns()].sort((a,b)=>updatedAt(b)-updatedAt(a)).map(item=>`<tr><td><strong>${escapeHtml(modeNames[item.workflow]||'商品处理')}</strong><small>${escapeHtml(item.id)}</small>${item.note?`<small>${escapeHtml(item.note)}</small>`:''}</td><td>${escapeHtml(runState(item))}</td><td>${countDone(item)} / ${Number(item.quantity)||0} 件</td><td>${escapeHtml(timestamp(updatedAt(item)))}</td><td><div class="wb-row-actions">${runButtons(item)}${button('查看记录','run-detail',`data-id="${escapeHtml(item.id)}"`)}</div></td></tr>`).join('')}</tbody></table></div>`:'<div class="wb-empty"><strong>暂无任务记录</strong><p>采集、改品和上架任务会在这里保留步骤与实际结果。</p>'+button('创建处理任务','navigate-workbench','class="primary"')+'</div>';
  }
  function paint(){
    if(!localActive())return;
    if(pointerDown){pendingPaint=true;return;}
    pendingPaint=false;paintError();
    const scope=get('scope');scope.textContent=`希音墨西哥站 · ${snapshot.connection?.erp?.connected?'妙手会话已核对':'妙手会话待核对'}${snapshot.settings?.temporaryShop?' · 改品店铺：'+snapshot.settings.temporaryShop:''}`;
    updateShops();updateProducts();updateTasks();
    if(view==='workbench-tasks')updateStats(workbenchProductPage(allProducts()).counts);
  }
  async function refresh(){
    if(!localActive())return;
    if(loading){refreshAgain=true;return;}
    loading=true;
    try{
      const next=await request('state',{});
      if(!localActive())return;
      const nextAccount=String(next?.connection?.erp?.accountId||'');
      if(received&&account!==nextAccount){accountVersion++;selected.clear();shop='';page=1;permissionOrigins=[];invalidateModal();}
      account=nextAccount;snapshot={settings:{},products:[],runs:[],connection:{},...next};
      const requiredOrigins=snapshot.origins||snapshot.permissions;
      if(Array.isArray(requiredOrigins)&&requiredOrigins.length)permissionOrigins=requiredOrigins;
      if(!Array.isArray(snapshot.products))snapshot.products=[];
      if(!Array.isArray(snapshot.runs))snapshot.runs=[];
      const valid=new Set(allProducts().map(toId));selected=new Set([...selected].filter(id=>valid.has(id)));
      if(!received&&!shop)shop=snapshot.settings.temporaryShop||'';
      received=true;error='';paint();
    }catch(cause){if(localActive()){error=cause?.message||'读取工作台失败，请重试。';paintError();}}
    finally{loading=false;if(refreshAgain){refreshAgain=false;queueMicrotask(()=>void refresh());}}
  }
  function closeModal(){if(dialogToken&&modal.dataset.workbenchOwner===dialogToken&&modal.open)modal.close();}
  function invalidateModal(){
    if(!dialogToken||modal.dataset.workbenchOwner!==dialogToken)return;
    dialogAbort?.abort();if(modal.open)modal.close();
    modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;modal.innerHTML='';dialogToken='';
  }
  function openModal(title,body,footer='',{wide=false,drawer=false}={}){
    if(!localActive())return null;
    if(modal.open&&modal.dataset.workbenchOwner!==dialogToken){alert('请先关闭当前弹窗。');return null;}
    dialogAbort?.abort();dialogAbort=new AbortController();const dialogSignal=dialogAbort.signal;
    dialogToken=globalThis.crypto?.randomUUID?.()||String(Date.now());modal.dataset.workbenchOwner=dialogToken;
    const owner=dialogToken;
    modal.classList.add('wb-modal');modal.classList.toggle('wb-modal-drawer',drawer);
    modal.innerHTML=`<section class="modal-layout ${wide?'modal-layout--wide':'modal-layout--compact'} wb-dialog"><header class="modal-head"><div><h2>${escapeHtml(title)}</h2></div>${button('×','close-dialog','class="modal-close" aria-label="关闭弹窗"')}</header><div class="modal-body" data-wb-dialog-body>${body}</div>${footer?`<footer class="modal-foot">${footer}</footer>`:''}</section>`;
    modal.addEventListener('click',event=>{const target=event.target.closest('[data-wb-action]');if(target?.dataset.wbAction==='close-dialog')closeModal();},{signal:dialogSignal});
    modal.addEventListener('close',()=>{if(!modal.open&&modal.dataset.workbenchOwner===owner){modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;}},{signal:dialogSignal});
    if(!modal.open)modal.showModal();return {node:modal,signal:dialogSignal};
  }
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
  function showSettings(){
    const settings=snapshot.settings||{},capability=snapshot.capability;
    const context=openModal('工作台设置',`${renderConnectionNotice()}<form data-wb-settings class="wb-settings-form"><section><div class="wb-section-head"><h3>本人 AI</h3>${button('打开 AI 配置','ai-settings','class="wb-link"')}</div><p class="muted">沿用插件配置中的服务地址、模型与本次会话密钥。</p><div class="wb-settings-actions">${button('测试看图与结构化输出','probe')}<span>${capability?.passed||capability?.ok||capability?.testedAt?'已有测试记录；参数变化后需重新测试。':'尚未完成当前配置的能力测试。'}</span></div></section>
    <section><h3>机型与规则</h3><label>最新且实际支持的机型<textarea name="latestModels" rows="3" placeholder="每行一个完整机型名称">${escapeHtml((settings.latestModels||[]).join('\n'))}</textarea></label><div class="wb-two-fields"><label>机型核对来源${field('modelsReferenceUrl',settings.modelsReferenceUrl,'type="url" placeholder="https://"')}</label><label>最近核对日期${field('modelsReviewedOn',settings.modelsReviewedOn,'type="date"')}</label></div><div class="wb-two-fields"><label>图片匹配置信度${field('minimumConfidence',settings.minimumConfidence??.9,'type="number" min="0" max="1" step="0.01" required')}</label><label>改品使用店铺<select name="temporaryShop"><option value="">选择店铺</option>${shops().map(item=>`<option value="${escapeHtml(item.name??item.id)}" ${String(item.name??item.id)===settings.temporaryShop?'selected':''}>${escapeHtml(item.name??item.id)}</option>`).join('')}</select></label></div></section>
    <section><h3>AI 调用额度</h3><div class="wb-two-fields"><label>每批最多调用次数${field('maxApiCalls',settings.maxApiCalls??30,'type="number" min="1" step="1" required')}</label><label>每件最多调用次数${field('maxCallsPerProduct',settings.maxCallsPerProduct??4,'type="number" min="1" step="1" required')}</label></div><p class="muted">调用次数会持久保存；未知结果不自动重发。费用以本人服务商的实际账单为准。</p></section></form>`,button('取消','close-dialog')+button('保存设置','save-settings','class="primary"'),{wide:true});
    if(!context)return;
    context.node.addEventListener('click',event=>{const action=event.target.closest('[data-wb-action]')?.dataset.wbAction;
      if(action==='ai-settings'){closeModal();onOpenAiSettings();}
      if(action==='probe')void probe();
      if(action==='save-settings')void (async()=>{
        const form=context.node.querySelector('[data-wb-settings]');if(!form.reportValidity())return;
        const values=Object.fromEntries(new FormData(form));const next={...snapshot.settings,...values,latestModels:String(values.latestModels||'').split(/[\n,，]+/).map(x=>x.trim()).filter(Boolean),minimumConfidence:Number(values.minimumConfidence),maxApiCalls:Number(values.maxApiCalls),maxCallsPerProduct:Number(values.maxCallsPerProduct)};
        try{await command('settings',{settings:next},'工作台设置已保存。');shop=next.temporaryShop;closeModal();updateShops();}catch{}
      })();
    },{signal:context.signal});
  }
  async function probe(){
    closeModal();
    if(!await confirmDialog('测试本人 AI','将向插件配置中的 AI 服务发送一次看图与结构化输出测试，按该服务商规则计费。测试不会处理商品。','开始测试'))return;
    try{await command('probe',{},'当前模型已通过能力测试。');showSettings();}catch{}
  }
  function showTemplates(){
    const list=catalog();
    const context=openModal('工艺模板',`<p class="muted">沿用工艺目录中的名称与参考图，只引用现有同名 SKU 模板。</p><label class="wb-template-search">搜索工艺模板<input type="search" data-wb-template-search placeholder="输入工艺或模板名称"></label><div class="wb-template-grid" data-wb-template-grid></div>`,button('返回工作台','close-dialog'),{wide:true});
    if(!context)return;
    const draw=needle=>context.node.querySelector('[data-wb-template-grid]').innerHTML=list.filter(entry=>String(entry.name||entry).includes(needle)).map(entry=>{const name=entry.name||entry;const image=imageSource(entry.image?.startsWith('references/')?'workbench-assets/'+entry.image.replace(/^references\//,''):entry.image||'');return `<article>${image?`<img alt="" loading="lazy" src="${escapeHtml(image)}">`:''}<strong>${escapeHtml(name)}</strong></article>`;}).join('')||'<p class="wb-empty">尚未读取到匹配的工艺目录。</p>';
    draw('');context.node.querySelector('[data-wb-template-search]').addEventListener('input',event=>draw(event.target.value.trim()),{signal:context.signal});
  }
  function showRecords(id,runId){
    const row=allProducts().find(item=>toId(item)===String(id)),run=allRuns().find(item=>String(item.id)===String(runId));
    let events=run?.events||allRuns().flatMap(item=>(item.events||[]).filter(event=>String(event.productId??event.id??event.sid??'')===String(id)||Boolean(row?.sid)&&String(event.sid??'')===String(row.sid)).map(event=>({...event,runId:item.id})));
    if(!Array.isArray(events))events=[];
    const body=`${run?`<div class="wb-record-summary"><strong>${escapeHtml(modeNames[run.workflow]||'商品处理')} · ${escapeHtml(runState(run))}</strong><p>已完成 ${countDone(run)} / ${Number(run.quantity)||0} 件</p><p>${escapeHtml(run.note||run.stage||'')}</p></div>`:`<p class="muted">货源 ${escapeHtml(row?.sid||id)}</p>`}<ol class="wb-events">${events.map(event=>`<li><small>${escapeHtml(timestamp(event.at??event.time??event.createdAt))}${event.stage?' · '+escapeHtml(event.stage):''}</small><p>${escapeHtml(event.message??event.text??event.note??event.type??'已记录步骤')}</p></li>`).join('')||'<li>暂无逐步事件记录。</li>'}</ol>`;
    openModal(run?'任务详情':'商品处理记录',body,button('关闭记录','close-dialog'),{wide:true});
  }
  function pendingIdentifier(row){return row.pending?.id||row.pending?.operationId||'';}
  function showDetail(id){
    const row=allProducts().find(item=>toId(item)===String(id));if(!row)return alert('商品记录已变化，请刷新后重试。');
    const status=workbenchProductState(row),draft=row.manualDraft||row.draft||row.verified||{},historicalDraft=row.historicalDraft;
    const analysis=row.analysis||{},issues=analysis.imageIssues||analysis.image_issues||[];
    const images=Array.isArray(row.sourceImages)?row.sourceImages:Array.isArray(row.source?.urls)?row.source.urls:[];
    const locked=Boolean(row.removed||row.pending||uncertainStatuses.has(row.status)||['publishing','processing','collecting','saving'].includes(row.status));
    const pendingKind=row.pending?.kind||'',rowOrigins=row.origins||row.permissions||[];
    const context=openModal('改品详情',`<div class="wb-detail-product">${pickImage(row)}<div><h3>${escapeHtml(row.title||row.sourceTitle||'尚未读取商品标题')}</h3><p>货源 ID：${escapeHtml(row.sid||'—')}</p><span class="wb-state wb-state--${status.tone}">${escapeHtml(status.label)}</span></div></div>
      ${row.error?`<p class="notice error">${escapeHtml(row.error)}</p>`:''}${row.pending?`<p class="notice">上次${{ai:' AI 请求',collect:'采集',claim:'认领',save:'保存',publish:'发布'}[pendingKind]||'操作'}结果需要核对，请先处理下方核验操作。</p>`:''}
      <section class="wb-detail-section"><div class="wb-section-head"><h3>工艺与 SKU 模板</h3>${button('查看匹配依据','detail-basis','class="wb-link"')}</div><strong>${escapeHtml(row.template||analysis.template||analysis.template_name||'待匹配')}</strong><p class="muted">${escapeHtml(row.evidence||analysis.evidence||analysis.material_evidence||'尚未取得工艺判断依据。')}</p><div class="wb-two-fields"><div><small>改品使用店铺</small><p>${escapeHtml(row.temporaryShop||'尚未选择')}</p></div><div><small>已核对适配机型</small><p>${escapeHtml((analysis.models||analysis.supported_models||[]).map(item=>typeof item==='string'?item:item.name).join(' / ')||'尚未核对')}</p></div></div></section>
      <form data-wb-detail-form><section class="wb-detail-section"><h3>AI 优化文案</h3><p class="muted">使用我的 AI 配置 · 西班牙语</p><label>西语标题<textarea name="title" rows="2" required ${locked?'disabled':''}>${escapeHtml(draft.title||(historicalDraft?'':row.title)||'')}</textarea></label><label>西语描述<textarea name="description" rows="5" required ${locked?'disabled':''}>${escapeHtml(draft.description||'')}</textarea></label></section></form>
      ${historicalDraft?`<section class="wb-detail-section" data-wb-historical-draft><h3>导入的历史文案（仅供参考）</h3><p class="muted">历史内容未应用到当前商品，也不代表本次已保存或通过核验。</p><label>历史西语标题<textarea rows="2" readonly>${escapeHtml(historicalDraft.title||'')}</textarea></label><label>历史西语描述<textarea rows="5" readonly>${escapeHtml(historicalDraft.description||'')}</textarea></label></section>`:''}
      <section class="wb-detail-section"><div class="wb-section-head"><h3>描述图片</h3><small>来源产品图 · ${images.length} 张</small></div><div class="wb-source-images">${images.map((url,index)=>{const safe=imageSource(url);return safe?`<img src="${escapeHtml(safe)}" alt="来源产品图 ${index+1}" loading="lazy" referrerpolicy="no-referrer">`:'';}).join('')||'<p class="muted">尚未读取来源产品图。</p>'}</div></section>
      ${status.key==='ready'?'<div class="wb-verified"><strong>保存核验通过</strong><p>已重新打开同一商品，内容与 SKU 应用结果已核对。</p></div>':''}
      <div class="wb-detail-recovery">${Array.isArray(rowOrigins)&&rowOrigins.length?button('授权图片访问','detail-permissions'):''}${!row.removed&&(['collect','claim'].includes(pendingKind)||!row.pending&&['needs_review','collected'].includes(row.status))?button('核验入箱','verify-collection'):''}${!row.removed&&uncertainStatuses.has(row.status)?button('查询上架结果','detail-check-publish'):''}${pendingKind==='ai'?button('核对 AI 请求','ack-ai'):''}${['prepareShop','template','fill'].includes(pendingKind)?button('登记妙手核对','ack-erp'):''}${row.status==='needs_review'&&!row.pending&&!issues.length?button('复核工艺匹配','review-template'):''}</div>
      <p class="wb-note">修改文案后需再次保存并重新打开核验，才能进入上架预览。</p>`,
      button('返回列表','close-dialog')+button('重新生成','regenerate',locked?'disabled':'')+button('保存并核验','save-detail',`class="primary" ${locked?'disabled':''}`),{wide:true,drawer:true});
    if(!context)return;
    context.node.addEventListener('click',event=>{
      const action=event.target.closest('[data-wb-action]')?.dataset.wbAction;
      if(action==='detail-basis')alert(row.evidence||analysis.evidence||analysis.material_evidence||'尚未取得匹配依据。');
      if(action==='detail-permissions')void grantPermissions(rowOrigins);
      if(action==='review-template'){closeModal();showReview(row);}
      if(action==='verify-collection')void command('verifyCollection',{id:toId(row)},'已查询当前入箱状态。').then(()=>{closeModal();showDetail(id);}).catch(()=>{});
      if(action==='detail-check-publish')void command('checkPublish',{ids:[toId(row)]},'已查询上架结果。').then(()=>{closeModal();showDetail(id);}).catch(()=>{});
      if(action==='ack-ai')void (async()=>{closeModal();if(await confirmDialog('核对 AI 请求','请先在本人 AI 服务后台核对本次请求与费用。确认后只解除这条未知请求的阻断，不会自动重新生成。','我已核对服务记录'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row)},'核对已记录。请自行决定是否重新生成。');}catch{}})();
      if(action==='ack-erp')void (async()=>{closeModal();if(await confirmDialog('登记妙手核对','请先在妙手核对该货源的改品店铺、SKU 模板和编辑内容。登记后不会自动保存或发布，重新处理需手动发起。','我已核对妙手商品'))try{await command('acknowledge',{id:toId(row),pendingId:pendingIdentifier(row)},'妙手核对已记录。请自行决定是否继续处理。');}catch{}})();
      if(action==='regenerate')void (async()=>{closeModal();if(await confirmDialog('重新生成文案','将使用本人 AI 重新处理这件商品并保存核验，服务可能产生费用。','重新生成'))try{await command('start',{workflow:'edit',quantity:1,urls:[],ids:[toId(row)],regenerate:true},'已创建重新生成任务。');}catch{}})();
      if(action==='save-detail')void (async()=>{const form=context.node.querySelector('[data-wb-detail-form]');if(!form.reportValidity())return;const values=Object.fromEntries(new FormData(form)),saveButton=context.node.querySelector('[data-wb-action=save-detail]');saveButton.disabled=true;try{await command('saveDraft',{id:toId(row),title:values.title,description:values.description});await command('start',{workflow:'edit',quantity:1,urls:[],ids:[toId(row)]},'已创建保存核验任务。');closeModal();}catch{saveButton.disabled=false;}})();
    },{signal:context.signal});
  }
  function showReview(row){
    const context=openModal('复核工艺匹配',`<p>货源 ${escapeHtml(row.sid)} · ${escapeHtml(row.sourceTitle||row.title||'')}</p><p class="muted">仅在来源与参考图能核实同名模板时填写。复核不会清除图片风险。</p><form data-wb-review><label>同名工艺模板<select name="template" required><option value="">选择模板</option>${catalog().map(entry=>{const name=entry.name||entry;return `<option value="${escapeHtml(name)}" ${name===row.template?'selected':''}>${escapeHtml(name)}</option>`;}).join('')}</select></label><label>复核人${field('reviewer','','required')}</label><label>复核依据<textarea name="evidence" rows="4" required></textarea></label></form>`,button('取消','close-dialog')+button('保存复核','submit-review','class="primary"'),{wide:true});
    if(context)context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=submit-review]'))void(async()=>{const form=context.node.querySelector('[data-wb-review]');if(!form.reportValidity())return;try{await command('review',{id:toId(row),...Object.fromEntries(new FormData(form))},'工艺复核已保存。');closeModal();}catch{}})();},{signal:context.signal});
  }
  async function previewPublish(){
    const ids=workbenchPublishableIds(allProducts(),[...selected]);if(!ids.length)return alert('请先选择已通过保存核验的商品。');
    const list=shops().filter(item=>!item.site||String(item.site).toUpperCase()==='MX');
    const context=openModal('选择上架店铺',`${renderConnectionNotice()}<p>本次预览 ${ids.length} 件商品。</p><label>上架店铺<select data-wb-publish-shop><option value="">请选择上架店铺</option>${list.map(item=>`<option value="${escapeHtml(item.name??item.id)}">${escapeHtml(item.name??item.id)}</option>`).join('')}</select></label>`,button('返回列表','close-dialog')+button('核对上架清单','load-publish','class="primary"'));
    if(!context)return;
    context.node.addEventListener('click',event=>{if(event.target.closest('[data-wb-action=load-publish]'))void(async()=>{
      const value=context.node.querySelector('[data-wb-publish-shop]').value;if(!value)return alert('请选择实际授权的上架店铺。');
      const scopeVersion=accountVersion;
      try{const preview=await command('previewPublish',{ids,shop:value});if(localActive()&&!context.signal.aborted&&scopeVersion===accountVersion){closeModal();showPublishConfirmation(preview);}}catch{}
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
  async function exportRecords(){
    try{const data=await command('export');if(!localActive())return;const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=safeFilename();link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch{}
  }
  host.addEventListener('submit',event=>{
    if(event.target!==get('start-form'))return;event.preventDefault();
    void(async()=>{
      const form=event.target;if(!form.reportValidity())return;
      const values=Object.fromEntries(new FormData(form));workflow=values.workflow;quantity=values.quantity;shop=values.shop||'';urls=values.urls||'';
      const count=Number(quantity);if(!Number.isSafeInteger(count)||count<1)return alert('请输入大于 0 的整数件数。');
      const items=workflow==='edit'?[]:sourceMode==='links'?String(urls).split(/\r?\n/).map(x=>x.trim()).filter(Boolean):[];
      if(workflow!=='edit'&&sourceMode==='links'&&!items.length)return alert('请粘贴至少一条希音墨西哥站商品链接。');
      if(workflow!=='collect'&&!shop)return alert('请选择改品使用的实际店铺。');
      try{
        if(workflow!=='collect'&&shop!==snapshot.settings.temporaryShop)await command('settings',{settings:{...snapshot.settings,temporaryShop:shop}});
        await command('start',{workflow,quantity:count,urls:items,ids:workflow==='edit'?[...selected]:[]},'处理任务已创建，进度会在面板内更新。');
        remember();
      }catch{}
    })();
  },{signal});
  host.addEventListener('input',event=>{
    if(event.target===get('search')){keyword=event.target.value;page=1;updateProducts();}
    const form=get('start-form');if(form?.contains(event.target)){if(event.target.name==='quantity')quantity=event.target.value;if(event.target.name==='urls')urls=event.target.value;updateMode();}
  },{signal});
  host.addEventListener('change',event=>{
    const el=event.target;
    if(el.dataset.wbSelect){el.checked?selected.add(el.dataset.wbSelect):selected.delete(el.dataset.wbSelect);el.closest('tr').classList.toggle('wb-selected-row',el.checked);const ids=workbenchProductPage(allProducts(),{filter,keyword,sort,page,pageSize,recycle}).rows.map(toId),selectAll=get('select-all');selectAll.checked=ids.length>0&&ids.every(id=>selected.has(id));selectAll.indeterminate=ids.some(id=>selected.has(id))&&!selectAll.checked;updateActions();updateMode();return;}
    if(el===get('select-all')){const rows=workbenchProductPage(allProducts(),{filter,keyword,sort,page,pageSize,recycle}).rows;rows.forEach(row=>el.checked?selected.add(toId(row)):selected.delete(toId(row)));updateProducts(true);updateMode();return;}
    if(el===get('sort')){sort=el.value;page=1;updateProducts();}
    if(el===get('page-size')){pageSize=Number(el.value);page=1;updateProducts();}
    if(el.name==='workflow'){workflow=el.value;updateMode();}
    if(el===get('source-mode')){sourceMode=el.value;updateMode();}
    if(el===get('shop')){shop=el.value;remember();}
    if(el===get('import-file'))void(async()=>{
      const file=el.files?.[0];el.value='';if(!file)return;
      let data;try{data=JSON.parse(await file.text());}catch{return alert('商品记录不是有效的 JSON 文件。');}
      if(!await confirmDialog('导入商品记录','仅支持本扩展导出的商品记录格式，不支持旧 Python 工作台或任意 JSON 文件。导入不应用 AI、机型规则或店铺设置；历史文案仅供参考，历史核验不代表当前发布资格。','导入商品记录'))return;
      try{await command('import',{data},'商品记录已导入，请重新核对商品和店铺。');}catch{}
    })();
  },{signal});
  host.addEventListener('click',event=>{
    const target=event.target.closest('[data-wb-action],[data-wb-filter]');if(!target||!host.contains(target)||target.disabled)return;
    if(target.dataset.wbFilter){filter=target.dataset.wbFilter;page=1;updateProducts();return;}
    const action=target.dataset.wbAction,id=target.dataset.id;
    if(action==='refresh')void refresh();if(action==='settings')showSettings();if(action==='templates')showTemplates();
    if(action==='grant-permissions')void grantPermissions(permissionOrigins);
    if(action==='links'){sourceMode=sourceMode==='links'?'auto':'links';updateMode();if(sourceMode==='links')get('url-field').querySelector('textarea').focus();}
    if(action==='recycle'){recycle=!recycle;selected.clear();filter='all';page=1;updateProducts(true);}
    if(action==='previous'){page--;updateProducts();}if(action==='next'){page++;updateProducts();}
    if(action==='detail')showDetail(id);if(action==='product-records')showRecords(id);
    if(action==='run-detail')showRecords(null,id);if(action==='run-control')void command('control',{runId:id,command:target.dataset.command}).catch(()=>{});
    if(action==='ack-run-ai')void(async()=>{if(await confirmDialog('核对 AI 测试请求','请先在本人 AI 服务后台核对这次测试请求与费用。登记后不会自动重新测试。','我已核对服务记录'))try{await command('acknowledge',{runId:id,pendingId:target.dataset.pendingId},'测试请求核对已记录，可自行决定是否重新测试。');}catch{}})();
    if(action==='preview-publish')void previewPublish();
    if(action==='check-publish')void command('checkPublish',{ids:selectedProducts().filter(row=>uncertainStatuses.has(row.status)).map(toId)},'已查询上架结果。').catch(()=>{});
    if(action==='edit-selected')void(async()=>{if(!selected.size)return;try{await command('start',{workflow:'edit',quantity:selected.size,ids:[...selected],urls:[]},'已创建所选商品的改品任务。');}catch{}})();
    if(['remove','restore','purge'].includes(action))void mutation(action,[...selected]);
    if(action==='restore-one')void mutation('restore',[id]);
    if(action==='export')void exportRecords();if(action==='import')get('import-file').click();
    if(action==='navigate-workbench')onNavigate('workbench');
  },{signal});
  host.addEventListener('pointerdown',()=>{pointerDown=true;},{capture:true,signal});
  const release=()=>{if(!pointerDown)return;pointerDown=false;setTimeout(()=>{if(pendingPaint)paint();else if(localActive())updateActions();},0);};
  win.addEventListener('pointerup',release,{capture:true,signal});win.addEventListener('pointercancel',release,{capture:true,signal});
  skeleton();void refresh();
  const interval=setInterval(()=>void refresh(),2500);
  return {refresh,destroy(){if(disposed)return;remember();disposed=true;clearInterval(interval);controller.abort();dialogAbort?.abort();closeModal();if(modal.dataset.workbenchOwner===dialogToken){modal.classList.remove('wb-modal','wb-modal-drawer');delete modal.dataset.workbenchOwner;}if(ownModal)modal.remove();}};
}

export {mountProductWorkbench,workbenchProductState,workbenchProductPage,workbenchPublishableIds};
