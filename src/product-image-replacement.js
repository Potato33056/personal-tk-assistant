import {PRODUCT_MAX_MAIN_IMAGES,assertProductImageEditable,productReplacementSlots,targetOptionsForProduct,defaultReplacementTarget,sourcePlacementForImage} from './product-image-replacement-model.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const completeBinding=candidate=>typeof candidate.productId==='string'&&!!candidate.productId&&typeof candidate.sellerId==='string'&&!!candidate.sellerId&&typeof candidate.region==='string'&&!!candidate.region;
export function createProductImageReplacementState(candidates){return {candidates:candidates.map(candidate=>({...candidate})),products:{},assignments:{},error:'',closed:false};}
export function assignReplacementTarget(state,key,value){const candidate=state.candidates.find(item=>item.key===key);if(!candidate)return;
  const options=state.products[candidate.productId]?.options||[];if(value&&!options.some(option=>option.value===value))throw new Error('所选图片位置已变化，请重新读取商品');
  if(value&&!value.includes(':append:'))for(const item of state.candidates)if(item.key!==key&&item.productId===candidate.productId&&state.assignments[item.key]===value)state.assignments[item.key]='';state.assignments[key]=value;
}
export function buildProductImageReplacementJobs(state){
  const groups=new Map();for(const candidate of state.candidates){if(!completeBinding(candidate))continue;const product=state.products[candidate.productId];if(product?.status!=='ready')continue;
    const target=product.options.find(option=>option.value===state.assignments[candidate.key]);if(!target)continue;
    if(!candidate.groupId||!candidate.sourceId||!Number.isInteger(candidate.resultIndex)||candidate.resultIndex<0||typeof candidate.resultUrl!=='string'||!candidate.resultUrl)throw new Error('生成结果来源缺失，请重新打开任务记录');
    const key=JSON.stringify([candidate.sellerId,candidate.region,candidate.productId]);if(!groups.has(key))groups.set(key,{productId:candidate.productId,productName:product.product.product_name||candidate.productName,sellerId:candidate.sellerId,region:candidate.region,items:[],trigger:'manual',groupKind:'studio'});
    const {kind,mode,index,imageId,label}=target;groups.get(key).items.push({groupId:candidate.groupId,sourceId:candidate.sourceId,resultIndex:candidate.resultIndex,resultUrl:candidate.resultUrl,target:{kind,mode,index,...(imageId?{imageId}:{}),label}});
  }
  for(const job of groups.values()){
    const product=state.products[job.productId],used=new Set();let appended=0;for(const item of job.items){if(item.target.mode==='append'){appended++;continue;}const key=item.target.kind+':'+item.target.index;if(used.has(key))throw new Error('同一个位置安排了多张结果，请为每个位置只保留一张');used.add(key);}
    if(product.product.images.length+appended>PRODUCT_MAX_MAIN_IMAGES)throw new Error('新增主图后超过 9 张上限，请改为覆盖已有主图');
  }
  return [...groups.values()];
}
export function renderProductImageReplacement(state,{uploadAvailable=true,canPickProduct=true}={}){
  let jobs=[],problem='';try{jobs=buildProductImageReplacementJobs(state);}catch(error){problem=error.message;}const count=jobs.reduce((sum,job)=>sum+job.items.length,0);
  const groups=new Map();for(const candidate of state.candidates){const key=completeBinding(candidate)?candidate.productId:'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(candidate);}
  return `<style>[data-product-image-replacement]{width:960px;max-width:calc(100vw - 24px);max-height:90vh;box-sizing:border-box;padding:24px;border:1px solid var(--line,#d4d9df);border-radius:12px;background:var(--surface,#fff);color:var(--ink,#16233b)}[data-product-image-replacement] header,[data-product-image-replacement] footer{display:flex;gap:12px;align-items:center;justify-content:space-between}[data-product-image-replacement] .replacement-grid{display:grid;gap:16px}[data-product-image-replacement] section{padding:16px 0;border-top:1px solid var(--line,#d4d9df)}[data-product-image-replacement] .replacement-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;padding:12px 0}[data-product-image-replacement] .replacement-picture{display:flex;gap:10px;align-items:center;min-width:0}[data-product-image-replacement] img{width:100px;height:100px;object-fit:contain}[data-product-image-replacement] select{width:100%;max-width:320px}[data-product-image-replacement] small{display:block}[data-product-image-replacement] [role=alert]{color:var(--danger,#a22)}@media(max-width:600px){[data-product-image-replacement]{padding:12px}[data-product-image-replacement] .replacement-row{grid-template-columns:1fr}[data-product-image-replacement] footer{flex-wrap:wrap}}</style>
    <header><h3>替换商品图片</h3><button type="button" data-replacement-close>关闭</button></header><p>${state.candidates.length} 张结果 · ${[...groups.keys()].filter(Boolean).length} 个商品</p>
    <div class="replacement-grid">${[...groups].map(([id,candidates])=>{const product=state.products[id],ready=product?.status==='ready',options=product?.options||[];
      return `<section><header><strong>${esc(id?(product?.product?.product_name||candidates[0].productName||id):`这 ${candidates.length} 张结果还没有关联商品`)}</strong>${!id||product?.status!=='loading'?`<button type="button" data-replacement-pick="${esc(id)}" ${canPickProduct?'':'disabled'}>${id?'换商品':'选择商品'}</button>`:''}</header>
      ${id?`<small>商品 ID ${esc(id)}${product?.product?.images?` · 主图 ${product.product.images.length}/9`:''}</small><p role="status">${esc(product?.status==='loading'?'读取中':product?.error||'')}</p>${product?.status==='error'?`<button type="button" data-replacement-refresh="${esc(id)}">重试读取</button>`:''}`:'<p>选择当前店铺里要换图的商品，选定后会和任务关联。</p>'}
      ${candidates.map(candidate=>{const target=options.find(option=>option.value===state.assignments[candidate.key]);return `<div class="replacement-row" data-replacement-result="${esc(candidate.key)}"><div><label>目标位置<select data-replacement-target="${esc(candidate.key)}" ${ready?'':'disabled'}><option value="">未安排位置</option>${['main','sale','detail'].map(kind=>{const values=options.filter(value=>value.kind===kind);return values.length?`<optgroup label="${{main:'主图',sale:'规格图',detail:'详情图'}[kind]}">${values.map(value=>`<option value="${esc(value.value)}" ${value.value===state.assignments[candidate.key]?'selected':''}>${esc(value.label)}</option>`).join('')}</optgroup>`:'';}).join('')}</select></label>
        <div class="replacement-picture">${target?.url?`<button type="button" data-replacement-preview="current" data-result-key="${esc(candidate.key)}"><img src="${esc(target.url)}" alt="当前 ${esc(target.label)}"></button>`:'<span>未选择原图</span>'}<small>${esc(target?.label||'')}</small></div></div>
        <div class="replacement-picture"><button type="button" data-replacement-preview="result" data-result-key="${esc(candidate.key)}"><img src="${esc(candidate.resultUrl)}" alt="生成结果 ${candidate.resultIndex+1}"></button><small>生成结果 ${candidate.resultIndex+1}</small></div></div>`;}).join('')}</section>`;}).join('')}</div>
    ${state.error||problem?`<p role="alert">${esc(state.error||problem)}</p>`:''}${uploadAvailable?'':'<p role="alert">TikTok 图片上传链路尚未接入</p>'}
    <footer><div><strong>将替换 ${count} 张</strong><small>确认后在后台替换，窗口会关闭，可以继续其他操作；结果和失败原因在任务记录里查看。</small></div><div><button type="button" data-replacement-close>取消</button><button type="button" data-replacement-confirm ${uploadAvailable&&count&&!problem?'':'disabled'}>确认替换${count?' ('+count+')':''}</button></div></footer>`;
}
export function mountProductImageReplacementDialog(container,{candidates,readSnapshot,readDetail,assertScope,onSubmit,onPickProduct,onProductChosen=()=>{},onClose=()=>{},onError=()=>{},onPreview,isCurrent=()=>container.isConnected,uploadAvailable=true}={}){
  const state=createProductImageReplacementState(candidates),dialog=container.ownerDocument.createElement('dialog');dialog.setAttribute('data-product-image-replacement','');container.append(dialog);
  let disposed=false,revision=0,preview=null;const loadRevisions=new Map(),current=()=>!disposed&&!state.closed&&isCurrent(),paint=()=>{if(current())dialog.innerHTML=renderProductImageReplacement(state,{uploadAvailable,canPickProduct:typeof onPickProduct==='function'});};
  const close=()=>{if(state.closed)return;state.closed=true;onClose();dialog.close();};
  const load=async id=>{const selected=state.candidates.filter(candidate=>candidate.productId===id&&completeBinding(candidate));if(!selected.length)return;const requested=++revision,first=selected[0],scope={sellerId:first.sellerId,region:first.region};
    loadRevisions.set(id,requested);const active=()=>current()&&loadRevisions.get(id)===requested;state.products[id]={status:'loading'};paint();try{
      if(selected.some(candidate=>candidate.sellerId!==scope.sellerId||candidate.region!==scope.region))throw new Error('目标商品的店铺或地区不一致，请重新选择商品');
      await assertScope(scope);let snapshot,blocked='';try{snapshot=await readSnapshot(id,scope);}catch(error){if(!active()||typeof readDetail!=='function')throw error;snapshot=await readDetail(id,scope);blocked='暂时无法读取编辑表单，只能预览不能替换：'+error.message;}
      await assertScope(scope);if(!active()||!state.candidates.some(candidate=>candidate.productId===id))return;
      if(snapshot.product?.product_id!==id||snapshot.sellerId!==scope.sellerId||snapshot.region!==scope.region)throw new Error('商品店铺已变化，请重新选择商品');
      const slots=productReplacementSlots(snapshot.product),options=targetOptionsForProduct(slots,snapshot.product.images?.length);if(!blocked)try{assertProductImageEditable(snapshot.product,snapshot.schema);}catch(error){blocked=error.message;}
      state.products[id]={status:blocked?'blocked':'ready',product:snapshot.product,schema:snapshot.schema,slots,options,error:blocked};
      const occupied=new Set(selected.map(candidate=>state.assignments[candidate.key]).filter(value=>value&&!value.includes(':append:')));
      for(const candidate of selected){if(state.assignments[candidate.key]!==undefined)continue;
        // Only a recorded placement or exact source-image URL match can preselect an existing slot.
        const placement=candidate.placement||(candidate.sourceImage?.url?sourcePlacementForImage(snapshot.product,candidate.sourceImage):null),target=defaultReplacementTarget({...candidate,placement},options);
        state.assignments[candidate.key]=target&&!occupied.has(target.value)?target.value:'';if(state.assignments[candidate.key])occupied.add(target.value);
      }
    }catch(error){if(active())state.products[id]={status:'error',options:[],error:error.message};}finally{if(active())paint();}return requested;
  };
  const pick=async id=>{if(typeof onPickProduct!=='function')return;const selected=state.candidates.filter(candidate=>(completeBinding(candidate)?candidate.productId:'')===id);const product=await onPickProduct();if(!product||!current())return;
    if(!completeBinding(product))throw new Error('所选商品缺少真实店铺或地区，请重新选择');await assertScope({sellerId:product.sellerId,region:product.region});if(!current())return;
    for(const candidate of selected){Object.assign(candidate,{productId:product.productId,productName:product.productName,sellerId:product.sellerId,region:product.region,placement:null,sourceImage:null});delete state.assignments[candidate.key];}
    onProductChosen(selected.map(({groupId,sourceId})=>({groupId,sourceId})),product);paint();if(current())await load(product.productId);
  };
  const showPreview=(url,label)=>{if(onPreview){onPreview(url,label);return;}preview?.remove();preview=container.ownerDocument.createElement('dialog');preview.innerHTML=`<button type="button">关闭</button><img src="${esc(url)}" alt="${esc(label)}" style="max-width:80vw;max-height:75vh">`;preview.querySelector('button').addEventListener('click',()=>preview.close());preview.addEventListener('close',()=>{preview?.remove();preview=null;});container.append(preview);preview.showModal();};
  const click=async event=>{const button=event.target.closest?.('button');if(!button||button.disabled)return;try{
    state.error='';if(button.hasAttribute('data-replacement-close')){close();return;}if(button.hasAttribute('data-replacement-refresh')){await load(button.dataset.replacementRefresh);return;}
    if(button.hasAttribute('data-replacement-pick')){await pick(button.dataset.replacementPick);return;}
    if(button.hasAttribute('data-replacement-preview')){const candidate=state.candidates.find(item=>item.key===button.dataset.resultKey),target=state.products[candidate.productId]?.options.find(option=>option.value===state.assignments[candidate.key]);const result=button.dataset.replacementPreview==='result';if(result||target?.url)showPreview(result?candidate.resultUrl:target.url,result?'生成结果':'当前 '+target.label);return;}
    if(button.hasAttribute('data-replacement-confirm')){const jobs=buildProductImageReplacementJobs(state);if(!jobs.length)return;for(const job of jobs)await assertScope({sellerId:job.sellerId,region:job.region});if(!current())return;
      const task=onSubmit(jobs);close();void Promise.resolve(task).catch(onError);}
  }catch(error){if(current()){state.error=error.message;paint();}}};
  const change=event=>{const key=event.target.dataset.replacementTarget;if(!key)return;try{assignReplacementTarget(state,key,event.target.value);state.error='';}catch(error){state.error=error.message;}paint();};
  const cancel=event=>{event.preventDefault();if(!preview?.open)close();};dialog.addEventListener('click',click);dialog.addEventListener('change',change);dialog.addEventListener('cancel',cancel);paint();dialog.showModal();
  for(const id of new Set(state.candidates.filter(completeBinding).map(candidate=>candidate.productId)))void load(id);
  return {state,load,dispose(){disposed=true;revision++;preview?.remove();dialog.close();dialog.remove();}};
}
