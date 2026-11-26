import {assertMerchantProductMediaScope,productMediaUrl} from './product-media.js';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rejectedCodes=new Set(['INVALID_CONFIG','INVALID_URL','MISSING_KEY','MISSING_MODEL','INVALID_MODEL','MISSING_PROMPT','INVALID_COUNT','INVALID_IMAGE','INVALID_SIZE','UNSUPPORTED_CAPABILITY']);
const stopStatuses=new Set([401,402,403,429]);
const labels={loading:'读取详情',ready:'待提交',detailError:'详情失败',pending:'结果待核对',sending:'生成中',done:'已完成',failed:'生成失败'};

async function runPool(items,work,stopped){
  let index=0;
  await Promise.all(Array.from({length:Math.min(3,items.length)},async()=>{
    while(!stopped()&&index<items.length){
      await work(items[index++]);
    }
  }));
}

export async function submitProductImageBatch(items,{prepare,generate,saveTask,flushed=()=>{},isCurrent=()=>true,
  signal,markPending,clearPending,update,verifyScope=()=>{},withItem=(item,operation)=>operation(),createId=()=>crypto.randomUUID()}){
  await prepare(items);
  let halted=false;
  let saving=Promise.resolve();
  const record=task=>{
    saving=saving.then(()=>saveTask({...task})).catch(()=>{flushed();});
    return saving;
  };
  const stopped=()=>halted||signal.aborted||!isCurrent();
  await runPool(items,item=>withItem(item,async()=>{
    if(stopped())return;
    const task={id:createId(),kind:'image',productId:item.id,sellerId:item.sellerId,region:item.region,origin:item.origin,sourceImages:item.sourceImages,
      model:item.model,prompt:item.input.prompt,createdAt:Date.now(),status:'生成中'};
    let entered=false,marked=false;
    try{
      await verifyScope();
      if(stopped())return;
      marked=await markPending(item,task);
      if(!marked){update(item,'pending','该商品还有一笔请求待核对。');halted=true;return;}
      if(stopped()){
        await clearPending(item,task.id);
        return;
      }
      entered=true;
      update(item,'sending','');
      const started=record(task);
      const result=await generate(item.input,signal);
      await started;
      Object.assign(task,{status:'已完成',text:result.text||'',images:result.images||[],remoteId:result.id||''});
      update(item,'done','');
      await record(task);
      try{await clearPending(item,task.id);}catch{flushed();}
    }catch(error){
      const status=Number(error?.status);
      const rejected=rejectedCodes.has(error?.code)||error?.code==='HTTP_ERROR'&&status>=400&&status<500&&status!==408;
      const uncertain=entered&&(signal.aborted||!rejected);
      if(uncertain||!marked||stopStatuses.has(status)||rejectedCodes.has(error?.code))halted=true;
      const text=error?.message||'生成请求失败。';
      if(marked&&!uncertain)await clearPending(item,task.id).catch(()=>{});
      update(item,uncertain?'pending':'failed',text);
      if(entered)await record(Object.assign(task,{status:uncertain?'待核对':'生成失败',error:text}));
    }
  }),stopped);
}

function pendingRecords(expected){
  const storage=chrome.storage.local;
  const prefix='product-image-pending:'+encodeURIComponent(JSON.stringify([expected.sellerId,expected.region,expected.origin]))+':';
  const key=id=>prefix+id;
  const access=(id,operation)=>navigator.locks?navigator.locks.request(key(id),operation):operation();
  return {
    async list(items){
      const data=await storage.get(items.map(item=>key(item.id)));
      return items.filter(item=>data[key(item.id)]).map(item=>item.id);
    },
    withItem(item,operation){return access(item.id,operation);},
    async claim(item,task){
      const name=key(item.id);
      if((await storage.get(name))[name])return false;
      await storage.set({[name]:{id:task.id,model:task.model,createdAt:task.createdAt}});
      return true;
    },
    async clear(item,id){
      const name=key(item.id);
      const record=(await storage.get(name))[name];
      if(record&&(!id||record.id===id))await storage.remove(name);
    }
  };
}

export function openProductImageBatch(dialog,{targets,total,model,expected,contextEpoch,readDetail,prepare,generate,isCurrent,onBusy,onSave,providerType}){
  const listeners=new AbortController();
  const view=targets.map(product=>({id:product.id,title:product.title,prompt:product.title||'',status:'loading',
    selected:true,images:[],refs:new Set(),files:[]}));
  const records=pendingRecords(expected);
  let controller,loading=true,running=false,readBlocked=false;
  const live=()=>!listeners.signal.aborted&&isCurrent();
  const busy=()=>onBusy?.(running);
  dialog.innerHTML=`<form data-image-batch-form class="modal-layout modal-layout--wide product-image-batch-dialog"><div class="modal-head"><h2>AI图片优化</h2><button type="button" class="modal-close" aria-label="关闭" data-image-batch="close"><span aria-hidden="true">×</span></button></div><div class="modal-body">
    ${total>targets.length?`<p role="status">单次最多获取 ${targets.length} 个商品，已按当前顺序选取前 ${targets.length} 个（共 ${total} 个）。</p>`:''}
    <p class="notice">使用已配置的图片服务生成。确认后才会发送提示词和参考图，按服务商规则计费。</p>
    ${providerType==='gemini'?'<p>当前 Gemini 协议每次生成 1 张。</p>':''}
      <div class="parameters">
        <label>图片尺寸 <input type="text" name="size" value="auto" placeholder="宽x高或 auto"></label>
        <label>每件图片数 <input type="number" name="count" min="1" step="1" value="1" required></label>
      </div>
      <div data-image-batch-items>${view.map((item,index)=>`<details data-image-batch-item="${index}" ${view.length===1?'open':''}></details>`).join('')}</div>
      <p role="status" data-image-batch-status></p>
      <p role="alert" data-image-batch-error></p></div>
      <div class="modal-foot"><button type="button" data-image-batch="stop" hidden>停止生成</button>
        <button type="submit" class="primary">确认生成</button></div>
    </form>`;
  const form=dialog.querySelector('form');
  const boxes=[...form.querySelectorAll('[data-image-batch-item]')];
  const status=form.querySelector('[data-image-batch-status]');
  const error=form.querySelector('[data-image-batch-error]');
  const submit=form.querySelector('[type="submit"]');
  const stop=form.querySelector('[data-image-batch="stop"]');
  const close=dialog.querySelector('[data-image-batch="close"]');
  function renderRow(item){
    const box=boxes[view.indexOf(item)];
    const editable=!running&&item.status==='ready';
    box.innerHTML=`<summary>${esc(item.title||item.id)} · ${labels[item.status]}</summary>
      ${item.error?`<p>${esc(item.error)}</p>`:''}
      ${item.status==='pending'?`<p>请先在服务商记录中核对该请求和扣费。</p><button type="button" data-image-batch="ack" ${running?'disabled':''}>我已核对服务商记录</button>`:''}
      ${item.status==='detailError'?'<button type="button" data-image-batch="retry-detail">重读商品详情</button>':''}
      ${item.status==='ready'?`<fieldset ${editable?'':'disabled'}>
        <label class="check"><input type="checkbox" data-image-batch-selected ${item.selected?'checked':''}>加入本次生成</label>
        <label class="image-batch-prompt">商品提示词 <textarea rows="2" data-image-batch-prompt>${esc(item.prompt)}</textarea></label>
        <fieldset class="image-batch-references"><legend>参考图</legend><div class="image-batch-reference-grid">${item.images.length?item.images.map((image,index)=>`<label class="check image-batch-reference">
          <input type="checkbox" aria-label="${esc(image.label)}" data-image-batch-ref="${index}" ${item.refs.has(image.url)?'checked':''}>
          <img src="${esc(image.url)}" referrerpolicy="no-referrer" alt="" loading="lazy" width="96" height="96"><span>${esc(image.label)}</span></label>`).join(''):'<p>该商品没有可用图片。</p>'}</div>
          <label class="image-batch-upload">上传本机参考图 <input type="file" data-image-batch-files multiple accept="image/png,image/jpeg,image/webp,image/gif"></label>
          ${item.files.length?`<p>已选 ${item.files.length} 张本机图片。</p>`:''}
        </fieldset>
      </fieldset>`:''}`;
  }
  function renderStatus(){
    const count=k=>view.filter(item=>item.status===k).length;
    status.textContent=loading?`正在读取商品详情 · ${view.length-count('loading')}/${view.length}`:
      `待提交 ${view.filter(item=>item.status==='ready'&&item.selected).length}，已完成 ${count('done')}，失败 ${count('detailError')+count('failed')}，待核对 ${count('pending')}。`;
    submit.disabled=loading||running||readBlocked||count('loading')>0||count('pending')>0||!view.some(item=>item.status==='ready'&&item.selected);
    stop.hidden=!running;
    close.disabled=running;
  }
  function set(item,statusName,message=''){
    if(!live())return;
    Object.assign(item,{status:statusName,error:message});
    renderRow(item);
    renderStatus();
  }
  async function loadDetail(item){
    try{
      const detail=await readDetail(item.id);
      if(!live())return;
      const images=detail.images.filter(image=>productMediaUrl(image.url));
      Object.assign(item,{title:detail.productName||item.title,prompt:detail.productName||item.prompt,images,
        refs:new Set(images[0]?[images[0].url]:[])});
      set(item,'ready');
    }catch(problem){
      if(!live())return;
      if(problem.scopeChanged){readBlocked=true;error.textContent=problem.message;}
      set(item,'detailError',problem.message);
    }
  }
  function stopGeneration(){controller?.abort();}
  function closeDialog(){if(!running)dialog.close();}
  const listen={signal:listeners.signal};
  dialog.addEventListener('close',()=>{
    stopGeneration();
    listeners.abort();
  },listen);
  dialog.addEventListener('cancel',event=>{
    if(running){event.preventDefault();stopGeneration();}
  },listen);
  dialog.addEventListener('click',async event=>{
    const action=event.target.closest('[data-image-batch]')?.dataset.imageBatch;
    if(action==='close'){closeDialog();return;}
    if(action==='stop'){stopGeneration();return;}
    const index=event.target.closest('[data-image-batch-item]')?.dataset.imageBatchItem;
    const item=view[index];
    if(!item||!live()||running||readBlocked)return;
    if(action==='retry-detail'){set(item,'loading');await loadDetail(item);}
    if(action==='ack'){
      try{await records.withItem(item,()=>records.clear(item));if(live()){set(item,'loading');await loadDetail(item);}}
      catch(problem){if(live())error.textContent=problem.message;}
    }
  },listen);
  form.addEventListener('input',event=>{
    const target=event.target;
    const item=view[target.closest('[data-image-batch-item]')?.dataset.imageBatchItem];
    if(!item||running)return;
    if(target.hasAttribute('data-image-batch-selected'))item.selected=target.checked;
    if(target.hasAttribute('data-image-batch-prompt'))item.prompt=target.value;
    if(target.hasAttribute('data-image-batch-ref')){
      const media=item.images[Number(target.dataset.imageBatchRef)];
      if(media)target.checked?item.refs.add(media.url):item.refs.delete(media.url);
    }
    if(target.hasAttribute('data-image-batch-files'))item.files=[...target.files];
    renderStatus();
  },listen);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    event.stopPropagation();
    if(submit.disabled||!live())return;
    const chosen=view.filter(item=>item.status==='ready'&&item.selected);
    const invalid=chosen.find(item=>!item.prompt.trim());
    if(invalid){error.textContent=`请填写商品「${invalid.title||invalid.id}」的提示词。`;boxes[view.indexOf(invalid)].open=true;return;}
    const values=new FormData(form);
    const size=String(values.get('size')||'').trim(),count=Number(values.get('count'));
    if(providerType==='gemini'&&count!==1){error.textContent='当前 Gemini 协议每次生成 1 张，请修改图片数。';return;}
    if(chosen.some(item=>item.files.some(file=>!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)))){
      error.textContent='本机参考图需为 PNG、JPEG、WebP 或 GIF。';return;
    }
    controller=new AbortController();
    running=true;
    error.textContent='';
    busy();
    view.forEach(renderRow);
    renderStatus();
    try{
      await submitProductImageBatch(chosen.map(row=>({id:row.id,row,sellerId:expected.sellerId,region:expected.region,origin:expected.origin,model,
        sourceImages:row.images.filter(image=>row.refs.has(image.url)).map(image=>({...image,productId:row.id,sellerId:expected.sellerId,region:expected.region})),
        input:{prompt:row.prompt.trim(),images:[...row.refs,...row.files],size,count}})),{
        prepare,generate,saveTask:onSave,isCurrent:live,signal:controller.signal,
        verifyScope:()=>assertMerchantProductMediaScope(expected,contextEpoch),
        markPending:records.claim,clearPending:records.clear,withItem:records.withItem,update:(item,next,message)=>set(item.row,next,message),
        flushed:()=>{if(live())error.textContent='部分生成记录未能保存，请在服务商查看。';}
      });
    }catch(problem){if(live())error.textContent=problem.message;}
    finally{
      running=false;
      busy();
      if(live()){view.forEach(renderRow);renderStatus();}
    }
  },listen);
  view.forEach(renderRow);
  renderStatus();
  if(!dialog.open)dialog.showModal();
  void (async()=>{
    try{
      const pending=new Set(await records.list(view));
      for(const item of view)if(pending.has(item.id))set(item,'pending');
      await runPool(view.filter(item=>!pending.has(item.id)),loadDetail,()=>!live()||readBlocked);
    }catch(problem){
      readBlocked=true;
      if(live())error.textContent=problem.message;
    }finally{
      loading=false;
      if(live())renderStatus();
    }
  })();
}
