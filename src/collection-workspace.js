import {download} from './platform.js';
import * as platform from './platform.js';
import {selectMiaoshouSyncRecords,MIAOSHOU_LOGIN_URL,MIAOSHOU_COLLECT_BOX_URL} from './miaoshou-collection.js';

const sources={1688:'国内货源',amazon:'亚马逊货源'};
const statuses={pending:'待采集',collecting:'采集中',success:'成功',failed:'失败'};
const pageSizes=[20,50,100];
const columns=['商品信息','货源价','店铺','货源销量','来源商机','采集状态','妙手同步','采集时间','操作'];
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const sourceName=source=>typeof source==='string'&&Object.hasOwn(sources,source)?sources[source]:'';
const rowDate=(record,locale)=>record.collection_time?new Date(record.collection_time).toLocaleString(locale):'';

export function collectionScope(scope){
  const {origin,region,sellerId}=scope??{};
  if(typeof sellerId!=='string'||!/^\d+$/.test(sellerId)||typeof region!=='string'||!region)return '';
  try{
    const url=new URL(origin);
    if(url.protocol==='https:'&&url.origin===origin)return JSON.stringify([origin,region.toUpperCase(),sellerId]);
  }catch{/* No verified merchant origin. */}
  return '';
}

let opening;
const wrapRecord=(scope,record)=>({scope,id:record.id,record,platformKey:record.platform,sortTime:Number.isFinite(Number(record.collection_time))?Number(record.collection_time):0,statusKey:String(record.collection_status||''),syncKey:record.sync_to_miaoshou?1:0,leadKey:String(record.source_opportunity_id??'').trim()});
function database(){
  if(!opening){
    opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('tk-personal-collections',2);
      request.onupgradeneeded=event=>{
        const store=event.oldVersion?request.transaction.objectStore('records'):request.result.createObjectStore('records',{keyPath:['scope','id']});
        if(!store.indexNames.contains('scope'))store.createIndex('scope','scope');
        for(const [name,path] of [['scopePlatformTime',['scope','platformKey','sortTime','id']],['scopeStatus',['scope','statusKey']],['scopeSynced',['scope','syncKey']],['scopeLeadPlatform',['scope','leadKey','platformKey']]])if(!store.indexNames.contains(name))store.createIndex(name,path);
        if(event.oldVersion){const cursor=store.openCursor();cursor.onsuccess=()=>{const entry=cursor.result;if(entry){entry.update(wrapRecord(entry.value.scope,entry.value.record));entry.continue();}};}
      };
      request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
      request.onerror=()=>reject(request.error);
    }).catch(error=>{opening=null;throw error;});
  }
  return opening;
}

async function transaction(scope,mode,operation){
  const key=collectionScope(scope);
  if(!key)throw new Error('未确认当前店铺，无法访问采集数据。');
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('records',mode);
    let result;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error??new Error('采集数据事务已取消。'));
    try{operation(tx.objectStore('records'),key,value=>{result=value;});}
    catch(error){tx.abort();reject(error);}
  });
}

export function readCollectionRecords(scope){
  return transaction(scope,'readonly',(store,key,done)=>{
    const get=store.index('scope').getAll(key);
    get.onsuccess=()=>done(get.result.map(item=>item.record));
  });
}
// Normal browsing returns one indexed page; explicit export/sync keeps the full-reader API.
export function readCollectionPage(scope,{platform='1688',keyword='',page=1,pageSize=20}={}){
  if(!sourceName(platform))return Promise.reject(new Error('无法识别采集货源。'));
  const size=pageSizes.includes(Number(pageSize))?Number(pageSize):20,requested=Math.max(1,Math.floor(Number(page)||1)),needle=String(keyword).toLowerCase();
  return transaction(scope,'readonly',(store,key,done)=>{
    const stats={total:0,success:0,failed:0,synced:0,1688:0,amazon:0};
    const result={stats,rows:[],total:0,page:1,pages:1,pageSize:size};done(result);
    const count=(index,range,field)=>{const request=index.count(range);request.onsuccess=()=>{stats[field]=request.result;};};
    const bySource=store.index('scopePlatformTime'),range=source=>IDBKeyRange.bound([key,source,-Infinity],[key,source,Infinity,[]]);
    count(store.index('scope'),key,'total');count(store.index('scopeStatus'),[key,'success'],'success');count(store.index('scopeStatus'),[key,'failed'],'failed');count(store.index('scopeSynced'),[key,1],'synced');
    count(bySource,range('1688'),'1688');count(bySource,range('amazon'),'amazon');
    const applyTotal=total=>{result.total=total;result.pages=Math.max(1,Math.ceil(total/size));result.page=Math.min(requested,result.pages);};
    if(!needle){
      const total=bySource.count(range(platform));total.onsuccess=()=>{
        applyTotal(total.result);if(!total.result)return;
        const request=bySource.openCursor(range(platform),'prev');let advanced=false;
        request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;if(!advanced){advanced=true;const offset=(result.page-1)*size;if(offset){cursor.advance(offset);return;}}result.rows.push(cursor.value.record);if(result.rows.length<size)cursor.continue();};
      };
    }else{
      const request=bySource.openCursor(range(platform),'prev');let total=0,last=[];
      request.onsuccess=()=>{const cursor=request.result;if(!cursor){applyTotal(total);if(result.page<requested)result.rows=last;return;}const row=cursor.value.record;if([row.product_name,row.product_id,row.shop_name].some(value=>String(value??'').toLowerCase().includes(needle))){if(total%size===0)last=[];last.push(row);if(total>=(requested-1)*size&&total<requested*size)result.rows.push(row);total++;}cursor.continue();};
    }
  });
}
export function readCollectedOpportunityPlatforms(scope,leadIds){
  const wanted=[...new Set(leadIds.map(id=>String(id).trim()).filter(Boolean))];
  return transaction(scope,'readonly',(store,key,done)=>{const result=new Map();done(result);for(const id of wanted)for(const source of Object.keys(sources)){const request=store.index('scopeLeadPlatform').getKey([key,id,source]);request.onsuccess=()=>{if(request.result!==undefined){if(!result.has(id))result.set(id,new Set());result.get(id).add(source);}};}});
}
export function collectedOpportunityPlatforms(records,leadIds){
  const wanted=new Set(leadIds);
  const result=new Map();
  for(const {source_opportunity_id:id,platform} of records){
    const lead=typeof id==='string'?id.trim():Number.isSafeInteger(id)?String(id):'';
    if(!lead||!wanted.has(lead)||!sourceName(platform))continue;
    if(!result.has(lead))result.set(lead,new Set());
    result.get(lead).add(platform);
  }
  return result;
}

export function addCollectionRecords(scope,records){
  if(!Array.isArray(records)||records.some(record=>typeof record?.id!=='string'||!record.id||!sourceName(record.platform))){
    return Promise.reject(new Error('采集记录缺少有效的记录 ID 或货源。'));
  }
  return transaction(scope,'readwrite',(store,key)=>{
    for(const record of records)store.add(wrapRecord(key,record));
  });
}
export function markCollectionRecordsSynced(scope,ids){
  return transaction(scope,'readwrite',(store,key,done)=>{
    let updated=0;
    for(const id of ids){
      const request=store.get([key,id]);
      request.onsuccess=()=>{
        const current=request.result;
        // Refreshing a successful sync must never resurrect a concurrently deleted local record.
        if(current){store.put(wrapRecord(key,{...current.record,sync_to_miaoshou:true}));updated++;}
        done(updated);
      };
    }
    done(0);
  });
}

export function removeCollectionRecords(scope,platform,ids){
  if(!sourceName(platform))return Promise.reject(new Error('无法识别采集货源。'));
  if(ids!==undefined&&!Array.isArray(ids))return Promise.reject(new Error('缺少要删除的记录 ID。'));
  const selected=ids===undefined?null:new Set(ids);
  return transaction(scope,'readwrite',(store,key,done)=>{
    const request=store.index('scope').openCursor(key);
    let removed=0;
    request.onsuccess=()=>{
      const cursor=request.result;
      if(!cursor){done(removed);return;}
      const {record,id}=cursor.value;
      if(record.platform===platform&&(!selected||selected.has(id))){
        cursor.delete();
        removed++;
      }
      cursor.continue();
    };
  });
}

export function collectionPage(records,{platform='1688',keyword='',page=1,pageSize=20}={}){
  const stats={total:records.length,success:0,failed:0,synced:0,1688:0,amazon:0};
  const needle=keyword.toLowerCase(),matching=[];
  for(const row of records){
    if(row.collection_status==='success')stats.success++;
    if(row.collection_status==='failed')stats.failed++;
    if(row.sync_to_miaoshou)stats.synced++;
    if(sourceName(row.platform))stats[row.platform]++;
    if(row.platform===platform&&(!needle||[row.product_name,row.product_id,row.shop_name].some(value=>String(value??'').toLowerCase().includes(needle))))matching.push(row);
  }
  matching.sort((left,right)=>(right.collection_time||0)-(left.collection_time||0));
  const pages=Math.max(1,Math.ceil(matching.length/pageSize)),current=Math.min(Math.max(1,page),pages);
  return {stats,matching,rows:matching.slice((current-1)*pageSize,current*pageSize),page:current,pages};
}

export function collectionCsv(records){
  const header=['商品链接','名称','图片链接','最低价格','最高价格','店铺名称','店铺ID','商品ID','国家','平台','销量','一级类目','二级类目','三级类目','品牌','评分','评论数','来源商机','采集时间'];
  const quote=value=>{
    const text=String(value??'');
    const formula=/^\s*[=+\-@]/.test(text)&&!/^[-+]?(?:\d[\d,]*\.?\d*|\.\d+)%?$/.test(text);
    return '"'+(formula?"'"+text:text).replaceAll('"','""')+'"';
  };
  const rows=records.map(row=>[row.product_link,row.product_name,Array.isArray(row.product_images)?row.product_images.join('|'):'',row.min_price,row.max_price,
    row.shop_name,row.shop_id,row.product_id,row.country,row.platform,row.sales_count,row.category_1,row.category_2,row.category_3,
    row.brand_name,row.rating||'',row.review_count||'',row.source_opportunity_id,rowDate(row)]);
  return '\ufeff'+[header,...rows].map(row=>row.map(quote).join(',')).join('\r\n');
}

function imageSource(record){
  try{
    const url=new URL(record.product_images?.[0]);
    return ['http:','https:'].includes(url.protocol)?url.href:'';
  }catch{return '';}
}

function rowMarkup(record,disabled,syncDisabled){
  const {id,product_name:name,product_id:productId,min_price:min,max_price:max,shop_name:shop,sales_count:sales,source_opportunity_id:opportunity,
    collection_status:status,sync_to_miaoshou:synced}=record;
  const image=imageSource(record);
  const price=min!==''&&min!=null&&Number.isFinite(Number(min))?'¥'+Number(min).toFixed(2):'—';
  const priceRange=Number.isFinite(Number(max))&&Number(max)>Number(min)?'<small>– ¥'+Number(max).toFixed(2)+'</small>':'';
  return `<tr><td><input type="checkbox" data-collection-id="${esc(id)}" aria-label="选择商品 ${esc(productId||name)}" ${disabled}></td>
    <td><div class="product-info">${image?`<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}<div class="product-details">
      <span class="product-title" title="${esc(name)}">${esc(name||'—')}</span><small>ID: ${esc(productId)}</small></div></div></td>
    <td class="numeric"><div class="product-price">${price}${priceRange}</div></td><td>${esc(shop||'—')}</td><td class="numeric">${esc(sales||0)}</td>
    <td>${esc(opportunity||'—')}</td><td><span class="pill collection-state collection-state--${esc(Object.hasOwn(statuses,status)?status:'pending')}">${esc(Object.hasOwn(statuses,status)?statuses[status]:statuses.pending)}</span></td>
    <td><span class="collection-sync-state${synced?' is-synced':''}">${synced?'已同步':'未同步'}</span></td><td>${esc(rowDate(record,'zh-CN')||'—')}</td>
    <td><div class="actions">${synced?'':`<button type="button" data-collection-action="sync-one" data-id="${esc(id)}" ${syncDisabled?'disabled':''}>同步妙手</button>`}
      <button type="button" class="secondary-danger" data-collection-action="delete" data-id="${esc(id)}" ${disabled}>删除</button></div></td></tr>`;
}

function collectionDialogForm(){
  const form=document.createElement('form');
  form.method='dialog';
  form.className='modal-layout modal-layout--compact module-confirm-dialog collection-confirm-dialog';
  // The shared modal cancels bubbled submits. Keep native dialog return values for these two forms.
  form.addEventListener('submit',event=>event.stopPropagation());
  return form;
}

function syncCompletion(modal,controller,count,single,name){
  if(!modal||modal.open)return Promise.resolve('keep');
  const form=collectionDialogForm();
  form.innerHTML=`<div class="modal-head"><h2>同步完成</h2></div><div class="modal-body"><p>${single?'已成功同步商品到妙手':`已成功同步 ${count} 个商品到妙手`}</p>
    ${single?`<p class="muted">${esc(name)}</p>`:''}
    <p><a href="${MIAOSHOU_COLLECT_BOX_URL}" target="_blank" rel="noopener noreferrer">查看妙手采集箱 →</a></p>
    <p>${single?'是否删除此商品数据？':'是否删除已同步的商品数据？'}</p><p class="warning">注意：删除后无法恢复</p></div>
    <div class="modal-foot"><button value="keep">保留数据</button><button class="danger-primary" value="delete">${single?'删除商品':'删除已同步商品'}</button></div>`;
  modal.replaceChildren(form);modal.returnValue='';modal.showModal();
  return new Promise(resolve=>{
    const cancel=()=>{if(modal.open&&modal.contains(form))modal.close('keep');};
    modal.addEventListener('close',()=>{controller.signal.removeEventListener('abort',cancel);resolve(controller.signal.aborted?'keep':modal.returnValue||'keep');},{once:true});
    controller.signal.addEventListener('abort',cancel,{once:true});
  });
}

function choose(modal,controller,title,message,choices){
  if(!modal||modal.open)return Promise.resolve('');
  const form=collectionDialogForm();
  form.innerHTML=`<div class="modal-head"><h2>${esc(title)}</h2></div><div class="modal-body"><p>${esc(message)}</p></div>
    <div class="modal-foot"><button value="">取消</button>${choices.map(([id,label])=>`<button class="${id==='confirm'?'danger-primary':id==='all'?'primary':''}" value="${esc(id)}">${esc(label)}</button>`).join('')}</div>`;
  modal.replaceChildren(form);
  modal.returnValue='';
  modal.showModal();
  return new Promise(resolve=>{
    const finish=()=>{
      controller.signal.removeEventListener('abort',cancel);
      resolve(controller.signal.aborted?'':modal.returnValue);
    };
    const cancel=()=>{if(modal.open&&modal.contains(form))modal.close('');};
    modal.addEventListener('close',finish,{once:true});
    controller.signal.addEventListener('abort',cancel,{once:true});
  });
}

let openWorkspace;
export function mountCollectionWorkspace(host,{scope,trial=false,loading=false,error='',modal,epoch,onBusy=()=>{},onScopeChanged=()=>{},miaoshou}={}){
  const previous=openWorkspace;
  previous?.controller.abort();
  openWorkspace=null;
  if(!host)return;
  const key=collectionScope(scope);
  if(!key&&!trial){
    host.innerHTML=`<div class="secondary-workspace collection-workspace"><p class="notice${error?' error':''}" role="${error?'alert':'status'}">${esc(error||(loading?'正在读取店铺身份…':'请在已登录的商家后台打开采集管理。'))}</p></div>`;
    return;
  }
  const workspace=previous?.key===key?previous.workspace:{platform:'1688',keyword:'',page:1,pageSize:20,selected:new Set(),records:[],busy:false,loaded:false,message:'',error:''};
  const controller=new AbortController(),{signal}=controller;
  const canSync=!!key&&(typeof miaoshou?.sync==='function'||platform.isExtension&&typeof platform.syncMiaoshouRecords==='function');
  const pendingKey=scope?`miaoshou-sync-pending:${scope.region}:${scope.sellerId}`:'';
  openWorkspace={key,workspace,controller};
  host.innerHTML=`<div class="secondary-workspace collection-workspace">
    <div class="toolbar collection-source-bar" role="group" aria-label="货源"></div>
    <form class="toolbar secondary-search" data-collection-search role="search" aria-label="筛选当前货源">
    <input type="search" aria-label="搜索商品名称/ID/店铺" placeholder="搜索商品名称/ID/店铺" value="${esc(workspace.keyword)}">
    <button type="submit">搜索</button><button type="button" data-collection-action="refresh">刷新</button></form><div class="collection-results" data-collection-results></div></div>`;
  const results=host.querySelector('[data-collection-results]');
  let page,querySerial=0,searchTimer;
  signal.addEventListener('abort',()=>clearTimeout(searchTimer),{once:true});
  function updateSelection(){
    const count=workspace.selected.size,all=results.querySelector('[data-collection-all]');
    all.checked=!!page.rows.length&&page.rows.every(row=>workspace.selected.has(row.id));
    all.indeterminate=count>0&&!all.checked;
    results.querySelectorAll('[data-collection-id]').forEach(input=>{input.checked=workspace.selected.has(input.dataset.collectionId);});
    // The selection is page-local. Only the sync action reads all matching pages.
    const scopeText=results.querySelector('[data-collection-count]');
    if(count){
      const target=selectMiaoshouSyncRecords(page.rows,workspace);
      scopeText.textContent=`本页已选 ${count} 项 · 可同步 ${target.records.length} 项。翻页或重新搜索会清空勾选。`;
    }else{
      scopeText.textContent=workspace.loaded&&page.total?`${workspace.keyword?'当前搜索':'当前货源'}共 ${page.total} 项 · 未勾选时同步所有页的匹配项，跳过已同步和缺少链接的商品。`:'';
    }
    results.querySelector('[data-collection-action="delete-selected"]').disabled=workspace.busy||!count;
    const sync=results.querySelector('[data-collection-sync]');
    sync.textContent=count?'同步选中到妙手':'同步全部到妙手';
    sync.disabled=workspace.busy||!canSync||!!workspace.pending||workspace.syncUnknown===true||!page.total;
  }
  function draw({top=false}={}){
    const {platform,records,busy}=workspace;
    page=workspace.pageData||collectionPage(records,workspace);
    page.total??=page.matching?.length??0;
    if(!workspace.pageData&&workspace.stats)page.stats=workspace.stats;
    workspace.page=page.page;
    const visible=new Set(page.rows.map(row=>row.id));
    for(const id of workspace.selected){if(!visible.has(id))workspace.selected.delete(id);}
    const oldTable=results.querySelector('.table-wrap');
    const scrollTop=top?0:(oldTable?.scrollTop||0),scrollLeft=oldTable?.scrollLeft||0;
    const disabled=busy?'disabled':'',stats=page.stats;
    const alert=workspace.error||workspace.message;
    const noMatches=workspace.keyword.trim()&&stats[platform]>0;
    const empty=busy&&!workspace.loaded?'正在读取采集数据…':!workspace.loaded&&workspace.error?'无法显示采集数据，请刷新重试。':
      noMatches?'没有匹配的商品，清空搜索词可查看该货源的全部记录。':
      `<span>暂无${sourceName(platform)}采集数据</span>${key?'<br>可到「商品机会」采集同款。':''}`;
    host.querySelector('.collection-source-bar').innerHTML=`
      ${Object.entries(sources).map(([source,label])=>`<button type="button" data-collection-action="platform" data-source="${source}" aria-pressed="${platform===source}" ${disabled}>${source==='1688'?'1688':'Amazon'} ${label} (${stats[source]})</button>`).join('')}
      <span class="muted collection-statline" role="status">${workspace.loaded?`全部货源 · 总计 ${stats.total} · 成功 ${stats.success} · 失败 ${stats.failed} · 已同步 ${stats.synced}`:''}</span>`;
    results.innerHTML=`
      ${alert?`<p class="notice ${workspace.error?'error':'success'}" role="${workspace.error?'alert':'status'}">${esc(alert)}</p>`:''}
      ${workspace.loginRequired?`<p><a href="${MIAOSHOU_LOGIN_URL}" target="_blank" rel="noopener noreferrer">打开妙手ERP登录账户</a></p>`:''}
      ${workspace.pending||workspace.syncUnknown?`<div class="collection-pending"><p role="status">妙手同步结果待确认，请先查看采集箱，勿重复提交。 <a href="${MIAOSHOU_COLLECT_BOX_URL}" target="_blank" rel="noopener noreferrer">查看妙手采集箱</a></p><button type="button" data-collection-action="ack-sync" ${disabled}>已在妙手采集箱核对</button></div>`:''}
      <div class="collection-data-panel"><div class="toolbar collection-command-bar"><span data-collection-count class="select-count" role="status"></span>
      <button type="button" class="secondary-danger" data-collection-action="clear" ${busy||!stats[platform]?'disabled':''}>清空${sourceName(platform)}</button>
      <button type="button" class="secondary-danger" data-collection-action="delete-selected">批量删除</button>
      <button type="button" data-collection-action="export" ${busy||!page.total?'disabled':''}>导出数据</button>
      <button type="button" class="primary" data-collection-sync data-collection-action="sync-all">同步全部到妙手</button></div>
      <div class="table-wrap" role="region" tabindex="0" aria-label="采集商品列表" aria-busy="${busy}"><table class="collection-table">
        <thead><tr><th scope="col"><input type="checkbox" data-collection-all aria-label="选择当前页商品" ${busy||!page.rows.length?'disabled':''}></th>
        ${columns.map(name=>`<th scope="col">${name}</th>`).join('')}</tr></thead>
        <tbody>${page.rows.map(row=>rowMarkup(row,disabled,busy||!canSync||!!workspace.pending||workspace.syncUnknown)).join('')||`<tr><td colspan="10" class="empty"><span class="empty-message">${empty}</span></td></tr>`}</tbody></table></div>
      <div class="pagination"><span>${busy&&!workspace.loaded?'正在读取记录…':`共 ${page.total} 条`}</span>
        <button type="button" data-collection-action="prev" ${busy||page.page===1?'disabled':''}>上一页</button>
        <span>${page.page} / ${page.pages}</span><button type="button" data-collection-action="next" ${busy||page.page===page.pages?'disabled':''}>下一页</button>
        <label>每页 <select aria-label="每页采集商品数量" data-collection-size ${disabled}>${pageSizes.map(size=>`<option value="${size}" ${size===workspace.pageSize?'selected':''}>${size}</option>`).join('')}</select> 条</label></div></div>`;
    const table=results.querySelector('.table-wrap');
    table.scrollTop=scrollTop;
    table.scrollLeft=scrollLeft;
    host.querySelector('[data-collection-action="refresh"]').disabled=busy;
    updateSelection();
  }
  async function load({top=false}={}){
    const revision=++querySerial,query={platform:workspace.platform,keyword:workspace.keyword,page:workspace.page,pageSize:workspace.pageSize};
    workspace.busy=true;workspace.error='';
    draw({top});
    try{
      let data=key?await readCollectionPage(scope,query):{...collectionPage([],query),total:0};
      const pending=miaoshou?.readPending?await miaoshou.readPending():key&&typeof platform.readLocal==='function'?
        (await platform.readLocal([pendingKey]))[pendingKey]:null;
      if(signal.aborted||revision!==querySerial)return;
      workspace.records=data.rows;workspace.pageData=data;workspace.stats=data.stats;workspace.loaded=true;workspace.pending=pending??null;
      if(pending?.status==='synced'&&Array.isArray(pending.recordIds)){
        workspace.syncUnknown=true;
        await markCollectionRecordsSynced(scope,pending.recordIds);
        if(signal.aborted||revision!==querySerial)return;
        await acknowledgeReceipt(pending);
        if(signal.aborted||revision!==querySerial)return;
        workspace.pending=null;workspace.syncUnknown=false;data=await readCollectionPage(scope,query);
        if(signal.aborted||revision!==querySerial)return;
        workspace.records=data.rows;workspace.pageData=data;workspace.stats=data.stats;workspace.message='已恢复妙手同步标记。';
      }
    }catch(error){
      if(!signal.aborted&&error.scopeChanged)onScopeChanged(error);
      if(!signal.aborted&&revision===querySerial)workspace.error=workspace.pending?.status==='synced'?`妙手已同步，本地标记恢复未完成：${error.message}。请先核对采集箱，勿重复提交。`:'加载采集数据失败，请刷新重试。';
    }
    finally{if(!signal.aborted&&revision===querySerial){workspace.busy=false;draw({top});}}
  }
  async function syncRows(id){
    if(!canSync||workspace.pending||workspace.syncUnknown)return;
    const source=workspace.platform,keyword=workspace.keyword,selected=new Set(workspace.selected);
    let confirmedUpload=false;
    workspace.busy=true;workspace.error='';workspace.message='';workspace.loginRequired=false;draw();onBusy(true);
    try{
      if(platform.isExtension&&!miaoshou&&chrome.permissions?.request){
        if(!await chrome.permissions.request({origins:['https://erp.91miaoshou.com/*']}))throw new Error('未授予妙手ERP访问权限。');
      }
      if(signal.aborted)return;
      const fresh=await readCollectionRecords(scope);
      if(signal.aborted)return;
      const target=selectMiaoshouSyncRecords(fresh,{platform:source,keyword,selected,id});
      if(!target.urls.length)throw new Error(target.missingLinks?'没有有效的商品链接可以同步':selected.size?'选中的商品已全部同步':'当前货源没有需要同步的商品（全部已同步）');
      workspace.message=`正在同步 ${target.records.length} 个商品到妙手…`;draw();
      const sync=miaoshou?.sync??(options=>platform.syncMiaoshouRecords(options,epoch));
      const result=await sync({urls:target.urls,recordIds:target.records.map(record=>record.id),expected:scope,runId:crypto.randomUUID()});
      if(result?.status==='synced'){
        confirmedUpload=true;workspace.syncUnknown=true;workspace.pending=result.pending??null;
        await markCollectionRecordsSynced(scope,target.records.map(record=>record.id));
        if(signal.aborted)return;
        if(result.pending)await acknowledgeReceipt(result.pending);
        if(signal.aborted)return;
        workspace.pending=null;workspace.syncUnknown=false;
        workspace.message=`成功同步 ${target.records.length} 个商品${target.missingLinks?`，另有 ${target.missingLinks} 条记录缺少有效链接`:''}`;
        const refreshed=await readCollectionPage(scope,workspace);if(signal.aborted)return;workspace.pageData=refreshed;workspace.stats=refreshed.stats;workspace.records=refreshed.rows;draw();
        if(await syncCompletion(modal,controller,target.records.length,!!id,target.records[0]?.product_name)==='delete'&&!signal.aborted){
          await removeCollectionRecords(scope,source,target.records.map(record=>record.id));
          workspace.message=`已删除 ${target.records.length} 条已同步数据`;
        }
        workspace.selected.clear();
      }else if(result?.status==='unknown'){
        workspace.error=result.message||'妙手同步结果待确认，请先查看采集箱。';
        workspace.syncUnknown=true;
        workspace.pending=result.pending??(typeof platform.readLocal==='function'?(await platform.readLocal([pendingKey]))[pendingKey]:null);
      }else throw Object.assign(new Error(result?.message||'同步失败'),{code:result?.code});
      if(!signal.aborted){const data=await readCollectionPage(scope,workspace);if(!signal.aborted){workspace.pageData=data;workspace.stats=data.stats;workspace.records=data.rows;}}
    }catch(error){
      if(!signal.aborted&&error.scopeChanged)onScopeChanged(error);
      if(!signal.aborted){workspace.error=confirmedUpload?`妙手已同步，本地采集记录未能更新：${error.message}。请先核对采集箱，勿重复提交。`:error.message;workspace.message='';workspace.loginRequired=error.code==='miaoshou-login';}
    }finally{workspace.busy=false;onBusy(false);if(!signal.aborted)draw();}
  }
  async function acknowledgeReceipt(pending){
    const acknowledge=miaoshou?.acknowledge??(marker=>platform.acknowledgeMiaoshouSync(scope,epoch,marker));
    await acknowledge(pending);
  }
  async function acknowledgeSync(){
    workspace.busy=true;workspace.error='';draw();onBusy(true);
    try{
      await acknowledgeReceipt(workspace.pending);
      if(!signal.aborted){workspace.pending=null;workspace.syncUnknown=false;workspace.message='已核对妙手同步结果。';}
    }catch(error){if(!signal.aborted&&error.scopeChanged)onScopeChanged(error);if(!signal.aborted)workspace.error=error.message;}
    finally{workspace.busy=false;onBusy(false);if(!signal.aborted)draw();}
  }
  async function deleteRows(action,id){
    const platform=workspace.platform;
    const rows=action==='delete'?page.rows.filter(row=>row.id===id):page.rows.filter(row=>workspace.selected.has(row.id));
    const clear=action==='clear';
    const count=clear?page.stats[platform]:rows.length;
    if(!count)return;
    const title=clear?'确认清空':action==='delete'?'确认删除':'确认批量删除';
    const prompt=clear?`确定清空${sourceName(platform)}的 ${count} 条采集数据吗？`:
      action==='delete'?`确定要删除商品“${rows[0].product_name||rows[0].product_id}”吗？`:`确定要删除选中的 ${count} 个商品吗？`;
    if(await choose(modal,controller,title,prompt,[['confirm',clear?'清空数据':'确认删除']])!=='confirm'||signal.aborted)return;
    workspace.busy=true;workspace.error='';workspace.message='';draw();
    try{
      const removed=await removeCollectionRecords(scope,platform,clear?undefined:rows.map(row=>row.id));
      if(signal.aborted)return;
      workspace.selected.clear();
      workspace.message=`已删除 ${removed} 条采集记录`;
      await load();
    }catch{if(!signal.aborted){workspace.busy=false;workspace.error='删除采集数据失败，请重试。';draw();}}
  }
  async function exportRows(){
    let rows;
    const source=workspace.platform,query={platform:source,keyword:workspace.keyword,page:1,pageSize:workspace.pageSize},total=page.total,selected=page.rows.filter(row=>workspace.selected.has(row.id));
    if(selected.length){
      const result=await choose(modal,controller,'选择导出范围',`当前搜索匹配 ${total} 项，已选 ${selected.length} 项。`,
        [['selected',`仅导出选中项 (${selected.length}条)`],['all',`导出全部 (${total}条)`]]);
      if(!result||signal.aborted)return;
      if(result==='selected')rows=selected;
    }
    try{
      if(!rows)rows=collectionPage(await readCollectionRecords(scope),query).matching;
      if(signal.aborted||!rows.length)return;
      download(collectionCsv(rows),`${sourceName(source)}_采集数据_${Date.now()}.csv`,'text/csv;charset=utf-8');
      workspace.error='';workspace.message=`已导出 ${rows.length} 条采集数据`;
    }catch{workspace.message='';workspace.error='导出采集数据失败，请重试。';}
    draw();
  }
  const search=host.querySelector('[data-collection-search]'),input=search.querySelector('input');
  const changeQuery=()=>{workspace.pageData=null;workspace.records=[];workspace.loaded=false;workspace.selected.clear();workspace.message='';};
  const searchByKeyword=(immediate=false)=>{
    clearTimeout(searchTimer);querySerial++;workspace.keyword=input.value;workspace.page=1;changeQuery();
    workspace.busy=true;draw({top:true});
    if(immediate)void load({top:true});else searchTimer=setTimeout(()=>void load({top:true}),150);
  };
  input.addEventListener('input',()=>searchByKeyword(),{signal});
  search.addEventListener('submit',event=>{event.preventDefault();searchByKeyword(true);},{signal});
  host.addEventListener('click',event=>{
    const button=event.target.closest('[data-collection-action]');
    if(!button||workspace.busy)return;
    const action=button.dataset.collectionAction;
    if(action==='refresh'){workspace.message='';void load();}
    if(action==='export')void exportRows();
    if(action==='sync-one'||action==='sync-all')void syncRows(action==='sync-one'?button.dataset.id:undefined);
    if(action==='ack-sync')void acknowledgeSync();
    if(['clear','delete','delete-selected'].includes(action))void deleteRows(action,button.dataset.id);
    if(action==='platform'||action==='prev'||action==='next'){
      if(action==='platform'){workspace.platform=button.dataset.source;workspace.page=1;}
      else workspace.page+=action==='next'?1:-1;
      changeQuery();void load({top:true});
    }
  },{signal});
  results.addEventListener('change',event=>{
    const field=event.target;
    if(field.matches('[data-collection-size]')){
      workspace.pageSize=Number(field.value);workspace.page=1;changeQuery();void load({top:true});
    }else if(field.matches('[data-collection-all]')){
      workspace.selected=new Set(field.checked?page.rows.map(row=>row.id):[]);updateSelection();
    }else if(field.matches('[data-collection-id]')){
      const id=field.dataset.collectionId;
      if(field.checked)workspace.selected.add(id);else workspace.selected.delete(id);
      updateSelection();
    }
  },{signal});
  void load();
}
