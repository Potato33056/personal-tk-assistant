// AiAgentProductImagePicker owner 3a70:83–186,231–559. Reads cached products, then their real media.
import {clearProductImage} from './product-media.js';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const id=product=>String(product.product_id??product.id);
const name=product=>String(product.product_name??product.title??product.name??'');
const category=product=>String(product.category_id??product.categoryId??'');
const secondCategory=product=>String(product.second_category_id??product.secondCategoryId??'');
export const IMAGE_STUDIO_PICKER_PAGE_SIZE=12;
export function imageStudioPickerCategoryIds(categories,selected){
  const ids=new Set([String(selected)]),pending=[String(selected)];
  const flat=[];const visit=(items,parent)=>{for(const item of items){flat.push({...item,treeParent:parent});if(item.children)visit(item.children,String(item.id));}};visit(categories);
  while(pending.length){const parent=pending.pop();for(const item of flat){const key=String(item.id),path=item.path??[];
    if(!ids.has(key)&&(String(item.parent_id??item.parentId??item.treeParent??'')===parent||path.map(String).includes(parent))){ids.add(key);pending.push(key);}
  }}
  return ids;
}
export function filterImageStudioPickerProducts(products,{keyword='',categoryId='',categories=[]}={}){
  const term=keyword.trim().toLocaleLowerCase(),ids=categoryId?imageStudioPickerCategoryIds(categories,categoryId):null;
  return products.filter(product=>(!term||`${name(product)} ${id(product)}`.toLocaleLowerCase().includes(term))&&(!ids||ids.has(category(product))||ids.has(secondCategory(product))));
}
export function imageStudioPickerMediaGroup(product,detail,expected){
  if(detail.productId!==id(product)||detail.sellerId!==undefined&&detail.sellerId!==expected.sellerId||detail.region!==undefined&&detail.region!==expected.region)throw new Error('商品所属店铺已变化，请重新选择');
  const seen=new Set();
  return {productId:id(product),productName:detail.productName,countryName:detail.countryName?.trim()==='目标国家'?'':detail.countryName?.trim()||'',
    images:detail.images.map(image=>({...image,url:clearProductImage(image.url)})).filter(image=>image.url&&!seen.has(image.url)&&seen.add(image.url))};
}
export function imageStudioPickerCapacity(maxCount,existingUrls){return Math.max(0,Math.floor(maxCount)-new Set(existingUrls).size);}
export function renderImageStudioPicker(state){
  const existing=new Set(state.existingUrls),capacity=imageStudioPickerCapacity(state.maxCount,state.existingUrls);
  const selected=state.selectedImages.filter(image=>!existing.has(image.url)),busy=state.disabled||state.confirming;
  const matches=filterImageStudioPickerProducts(state.products,{keyword:state.keyword,categoryId:state.categoryId,categories:state.categories});
  const pages=Math.max(1,Math.ceil(matches.length/12)),page=Math.min(state.page,pages),products=matches.slice((page-1)*12,page*12);
  const known=new Map(state.categories.map(item=>[String(item.id),item.name??item.label??String(item.id)])),used=new Set();
  for(const product of state.products){
    for(const [key,label] of [[category(product),product.category_name??product.categoryName],[secondCategory(product),product.second_category_name??product.secondCategoryName]]){
      if(key){used.add(key);if(!known.has(key))known.set(key,label||key);}
    }
  }
  const image=(group,item,index)=>{
    const added=existing.has(item.url),checked=selected.some(value=>value.url===item.url);
    return `<div class="image-studio-picker-image"><button type="button" class="picker-image-select" data-picker-image="${esc(item.url)}" aria-label="选择图片 ${esc(group.productName)} ${esc(item.label)}" aria-pressed="${checked}" ${busy||added||!checked&&selected.length>=capacity?'disabled':''}><span class="picker-selection-check" aria-hidden="true"></span><img class="studio-reference" src="${esc(item.url)}" alt="${esc(item.label)}"><small>${added?'已添加':esc(item.label)}</small></button><button type="button" data-picker-preview="${esc(group.productId)}:${esc(item.source)}:${index}" aria-label="预览图片 ${esc(item.label)}">预览</button></div>`;
  };
  return `<div data-image-studio-picker class="modal-layout modal-layout--wide product-media-picker"><div class="modal-head"><h2>${state.mode==='product'?'选择要替换的商品':'选择商品图片'}</h2></div><div class="modal-body">${state.mode==='product'?'':`<p class="picker-steps"><span class="${state.step==='products'?'current':''}">1 选择商品</span><span class="picker-step-arrow" aria-hidden="true">→</span><span class="${state.step==='images'?'current':''}">2 选择图片</span></p>`}
    ${capacity===0?'<p class="notice">当前任务的参考图片已达上限，请先移除图片再添加。</p>':''}
    ${state.step==='products'?`<div class="toolbar picker-filters"><label class="field">搜索商品名称或 ID<input type="search" data-picker-search value="${esc(state.keyword)}" placeholder="搜索商品名称 / 商品 ID"></label>
      <label class="field">筛选商品类目<select data-picker-category><option value="">全部类目</option>${[...known].filter(([key])=>used.has(key)).map(([key,label])=>`<option value="${esc(key)}" ${key===state.categoryId?'selected':''}>${esc(label)}</option>`).join('')}</select></label></div>
      ${state.loadingProducts?'<p role="status">正在读取当前店铺商品</p>':state.productsError?`<p class="warning" role="alert">${esc(state.productsError)}</p><button type="button" data-picker-action="reload">重试</button>`:
        !state.products.length?'<p>还没有可选商品</p><p class="muted">请先在商品管理加载商品，再回来选择图片。</p><button type="button" data-picker-action="reload">重新读取</button>':!products.length?'<p>没有符合条件的商品</p>':`
      <div class="fields picker-product-grid">${products.map(product=>`<button type="button" data-picker-product="${esc(id(product))}" aria-label="选择商品 ${esc(name(product))}" aria-pressed="${state.selectedProducts.has(id(product))}" ${busy?'disabled':''}>
        ${product.image_url||product.image?`<img class="studio-reference" src="${esc(product.image_url??product.image)}" alt="">`:''}<span class="picker-product-info"><strong>${esc(name(product))}</strong><small>ID: ${esc(id(product))}</small><small>${esc(product.category_name??product.categoryName??product.second_category_name??product.secondCategoryName??'未分类')}</small></span><span class="picker-selection-check" aria-hidden="true"></span></button>`).join('')}</div>
      <div class="pagination"><span>当前店铺 · ${matches.length} 个商品</span><button type="button" data-picker-page="${page-1}" ${page===1?'disabled':''}>上一页</button><span>${page} / ${pages}</span><button type="button" data-picker-page="${page+1}" ${page===pages?'disabled':''}>下一页</button></div>`}`:
      `<p class="muted">点击图片勾选，点击放大图标查看原图。已有素材无需重复添加。</p>${state.groups.map(group=>`<section><h3>${esc(group.productName)} <small>ID: ${esc(group.productId)}</small></h3>${group.error?`<p class="warning" role="alert">${esc(group.error)}</p>`:!group.images.length?'<p class="muted">该商品暂无可用图片</p>':
        ['main','sale','detail'].map(source=>{const images=group.images.filter(item=>item.source===source);return images.length?`<h4>${{main:'商品主图',sale:'规格图片',detail:'详情图片'}[source]} ${images.length}</h4><div class="studio-references">${images.map((item,index)=>image(group,item,index)).join('')}</div>`:'';}).join('')}</section>`).join('')}
      ${state.loadingImages?'<p role="status">正在加载所选商品图片</p>':''}${state.groups.some(group=>group.error)?`<button type="button" data-picker-action="retry-images" ${busy||state.loadingImages?'disabled':''}>重试图片加载</button>`:''}`}
    ${state.error?`<p class="warning" role="alert">${esc(state.error)}</p>`:''}
    </div><div class="modal-foot modal-foot-split"><span>${state.step==='products'?`已选 ${state.selectedProducts.size} 个商品`:`已选 ${selected.length} 张图片 · 最多再添加 ${capacity} 张`}</span><div class="actions">
      ${state.step==='images'?`<button type="button" data-picker-action="back" ${busy?'disabled':''}>返回选商品</button>`:''}<button type="button" data-picker-action="cancel" ${state.confirming?'disabled':''}>取消</button>
      ${state.mode==='product'?`<button type="button" class="primary" data-picker-action="confirm-product" ${busy||!state.ready||state.selectedProducts.size!==1?'disabled':''}>替换到这个商品</button>`:state.step==='products'?`<button type="button" class="primary" data-picker-action="next" ${busy||!state.ready||!state.selectedProducts.size||capacity===0?'disabled':''}>下一步：选择图片</button>`:
        `<button type="button" class="primary" data-picker-action="confirm" ${busy||state.loadingImages||!state.ready||!selected.length||selected.length>capacity?'disabled':''}>添加图片</button>`}</div></div></div>`;
}
export function mountImageStudioPicker(container,{products=[],categories=[],expected,maxCount,existingUrls=[],readProducts=async()=>products,
  readMedia,assertScope,isCurrent=()=>container.isConnected,disabled=false,onConfirm=()=>{},onClose=()=>{},onPreview,mode='images'}={}){
  const state={products:[],categories,expected,maxCount,existingUrls,disabled,mode,step:'products',keyword:'',categoryId:'',page:1,
    selectedProducts:new Set(),selectedImages:[],groups:[],ready:false,loadingProducts:false,loadingImages:false,confirming:false,productsError:'',error:''};
  let revision=0,disposed=false,painting=false;
  const current=()=>!disposed&&isCurrent(),validScope=()=>!!expected?.sellerId&&!!expected?.region;
  const paint=()=>{if(current()&&!painting){painting=true;try{container.innerHTML=renderImageStudioPicker(state);}finally{painting=false;}}};
  const fail=message=>{state.error=message;paint();};
  const loadProducts=async()=>{
    const run=++revision;state.loadingProducts=true;state.ready=false;state.productsError='';state.products=[];paint();
    if(!validScope()){state.productsError='请先在商品管理加载当前店铺的商品';state.loadingProducts=false;paint();return;}
    try{const loaded=await readProducts();if(!current()||run!==revision)return;state.products=loaded;state.ready=true;}
    catch(error){if(current()&&run===revision)state.productsError=error.message;}
    finally{if(current()&&run===revision){state.loadingProducts=false;paint();}}
  };
  const loadImages=async()=>{
    if(state.confirming||disabled||!state.ready||!state.selectedProducts.size||!current())return;
    const run=++revision,selected=[...state.selectedProducts].map(key=>state.products.find(product=>id(product)===key)).filter(Boolean);
    state.step='images';state.loadingImages=true;state.groups=[];state.selectedImages=[];state.error='';paint();
    for(let start=0;start<selected.length;start+=3){
      if(!current()||run!==revision)return;
      const groups=await Promise.all(selected.slice(start,start+3).map(async product=>{
        try{return imageStudioPickerMediaGroup(product,await readMedia(id(product),expected),expected);}
        catch(error){return {productId:id(product),productName:name(product),images:[],error:error.message};}
      }));
      if(!current()||run!==revision)return;state.groups.push(...groups);paint();
    }
    if(current()&&run===revision){state.loadingImages=false;paint();}
  };
  const filter=event=>{
    const input=event.target;
    if(painting||!container.contains(input))return;
    if(input.hasAttribute('data-picker-search')&&event.type==='input'){
      const start=input.selectionStart,end=input.selectionEnd;state.keyword=input.value;state.page=1;paint();
      const next=container.querySelector('[data-picker-search]');next?.focus();if(next&&start!==null)next.setSelectionRange(start,end);
    }else if(input.hasAttribute('data-picker-category')&&event.type==='change'){state.categoryId=input.value;state.page=1;paint();container.querySelector('[data-picker-category]')?.focus();}
  };
  const click=async event=>{
    const button=event.target.closest?.('button');if(!button||button.disabled||!container.contains(button))return;
    if(button.dataset.pickerProduct){const key=button.dataset.pickerProduct;if(state.mode==='product')state.selectedProducts=new Set([key]);else state.selectedProducts.has(key)?state.selectedProducts.delete(key):state.selectedProducts.add(key);paint();return;}
    if(button.hasAttribute('data-picker-page')){state.page=Number(button.dataset.pickerPage);paint();return;}
    if(button.hasAttribute('data-picker-image')){
      const url=button.dataset.pickerImage,index=state.selectedImages.findIndex(image=>image.url===url);
      if(index>=0)state.selectedImages.splice(index,1);
      else for(const group of state.groups){const image=group.images.find(image=>image.url===url);if(!image)continue;
        const siblings=group.images.filter(item=>item.source===image.source);
        state.selectedImages.push({url,imageId:image.id,label:image.label,productId:group.productId,productName:group.productName,countryName:group.countryName,
          source:image.source,index:siblings.indexOf(image),sellerId:expected.sellerId,region:expected.region});break;}
      paint();return;
    }
    if(button.hasAttribute('data-picker-preview')){
      const [productId,source,index]=button.dataset.pickerPreview.split(':'),image=state.groups.find(group=>group.productId===productId)?.images.filter(image=>image.source===source)[Number(index)];
      if(image){if(onPreview)onPreview(image);else{const node=container.ownerDocument.createElement('dialog');node.className='modal';node.innerHTML=`<div class="modal-layout modal-layout--wide module-image-preview"><div class="modal-head"><h2>${esc(image.label)}</h2><button type="button" class="modal-close" aria-label="关闭"><span aria-hidden="true">×</span></button></div><div class="modal-body"><img src="${esc(image.url)}" alt="${esc(image.label)}"></div></div>`;node.querySelector('button').onclick=()=>node.close();node.addEventListener('close',()=>{node.remove();button.focus();});container.ownerDocument.body.append(node);node.showModal();}}return;
    }
    switch(button.dataset.pickerAction){
      case 'cancel':revision++;onClose();break;
      case 'reload':await loadProducts();break;
      case 'confirm-product':{
        if(state.confirming||disabled||!state.ready||state.selectedProducts.size!==1)return;
        const product=state.products.find(product=>state.selectedProducts.has(id(product)));if(!product)return;
        state.confirming=true;state.error='';paint();
        try{await assertScope(expected);if(!current())return;await onConfirm({productId:id(product),productName:name(product),sellerId:expected.sellerId,region:expected.region});if(current())onClose();}
        catch(error){if(current())fail(error.message);}finally{if(current()){state.confirming=false;paint();}}break;
      }
      case 'next':case 'retry-images':await loadImages();break;
      case 'back':revision++;state.loadingImages=false;state.step='products';state.error='';paint();break;
      case 'confirm':{
        if(state.confirming||state.loadingImages||disabled||!state.ready)return;
        const selected=state.selectedImages.filter(image=>!new Set(state.existingUrls).has(image.url));
        if(!selected.length||selected.length>imageStudioPickerCapacity(state.maxCount,state.existingUrls))return;
        state.confirming=true;state.error='';paint();
        try{
          await assertScope(expected);if(!current())return;
          const latestExisting=typeof existingUrls==='function'?existingUrls():state.existingUrls;
          const latestMax=typeof maxCount==='function'?maxCount():state.maxCount;
          const remaining=selected.filter(image=>!new Set(latestExisting).has(image.url));
          if(!remaining.length||remaining.length>imageStudioPickerCapacity(latestMax,latestExisting)){fail('图片数量已变化，请重新选择');return;}
          await onConfirm(remaining);if(current())onClose();
        }catch(error){if(current())fail(error.message);}
        finally{if(current()){state.confirming=false;paint();}}
        break;
      }
    }
  };
  // Snapshot getters at render time; confirmation re-reads them after the real scope assertion.
  if(typeof existingUrls==='function')state.existingUrls=existingUrls();
  if(typeof maxCount==='function')state.maxCount=maxCount();
  const cancel=event=>{if(state.confirming)event.preventDefault();};
  container.addEventListener('click',click);container.addEventListener('input',filter);container.addEventListener('change',filter);container.addEventListener('cancel',cancel);
  const controller={state,ready:loadProducts(),dispose(){disposed=true;revision++;container.removeEventListener('click',click);container.removeEventListener('input',filter);container.removeEventListener('change',filter);container.removeEventListener('cancel',cancel);}};
  return controller;
}
