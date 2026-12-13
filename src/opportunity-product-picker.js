// Aurora v3.3.2 selection, quick filters and ordering (8iho1, 1zEP6).
import {filterProducts} from './model.js';
const days=[3,7,15,30];
const sizes=[50,100,200,500];
const sorts=[
  ['create_time',-1,'上架时间：新的在前'],['create_time',1,'上架时间：旧的在前'],
  ['update_time',-1,'修改时间：新的在前'],['impression_cnt',1,'曝光：少的在前'],
  ['impression_cnt',-1,'曝光：多的在前'],['unit_sold_cnt',-1,'销量：多的在前'],
  ['unit_sold_cnt',1,'销量：少的在前'],['min_price',1,'价格：低的在前'],
  ['min_price',-1,'价格：高的在前'],['total_stock',-1,'库存：多的在前']
];
const number=value=>{
  const converted=Number(String(value?.amount??value??'').replaceAll(',','').trim());
  return Number.isFinite(converted)?converted:0;
};
const metric=(product,key)=>number(product.stats?.[key]);

export function filterOpportunityPickerProducts(products,{query='',recent=0,inStock=false,noExposure=false,noSales=false,
  selectedOnly=false,selected=new Set(),sort=0,now=Date.now(),categoryIds=[],days=0,updateDays=0,duplicateTitleOnly=false,exposure=[]}={}){
  const keyword=query.trim(),terms=keyword.split(/[\s,，;；、|]+/).filter(Boolean);
  const ids=terms.length>1&&terms.every(term=>/^\d{6,}$/.test(term))?new Set(terms):null;
  const [field,direction]=sorts[sort];
  const value=product=>field==='impression_cnt'||field==='unit_sold_cnt'?metric(product,field):number(product[field]);
  const matches=products.filter(product=>{
    const id=String(product.product_id);
    return ids?ids.has(id):id===keyword||product.product_name.toLowerCase().includes(keyword.toLowerCase());
  });
  const base=categoryIds.length||days||updateDays||duplicateTitleOnly||exposure.length?
    filterProducts(matches.map(product=>({product,title:product.product_name,categoryId:product.category_id,
      create_time:product.create_time,update_time:product.update_time,gmvInfos:{stats:product.stats}})),
    {categoryIds,days,updateDays,duplicateTitleOnly,exposure},now).map(row=>row.product):matches;
  return base.filter(product=>{
    const id=String(product.product_id);
    if(recent&&(!number(product.create_time)||Math.ceil(Math.abs(now-number(product.create_time)*1000)/86400000)>recent))return false;
    return (!inStock||number(product.total_stock)>0)&&(!noExposure||metric(product,'impression_cnt')<=0)&&
      (!noSales||metric(product,'unit_sold_cnt')<=0)&&(!selectedOnly||selected.has(id));
  }).sort((a,b)=>(duplicateTitleOnly?a.product_name.localeCompare(b.product_name):0)||
    (value(a)-value(b))*direction||String(a.product_id).localeCompare(String(b.product_id)));
}

export function openOpportunityProductPicker(modal,{load,readCached,loadCategories,exposureFields,initialIds,onApply,layout,escape,safeUrl,onScopeChanged}){
  const selected=new Set(initialIds),filters={selected,recent:0,sort:0,exposure:[]};
  const draft={query:'',days:'',updateDays:'',categories:[],exposure:{}};
  let products=[],categories=[],loading=false,loaded=false,complete=false,showExposure=false,error='',request=0,page=1,size=50;
  const current=()=>modal.open&&modal.querySelector('[data-opportunity-product-picker]')?.dataset.picker===key;
  const key=crypto.randomUUID();
  const button=(label,action,attributes='')=>`<button type="button" data-picker-action="${action}" ${attributes}>${label}</button>`;
  function paint(){
    const previous=modal.querySelector('[data-opportunity-product-picker]');
    const active=previous?.contains(document.activeElement)?document.activeElement:null;
    const focusId=active?.matches('[data-picker-product]')?active.value:null;
    const {scrollLeft=0,scrollTop=0}=previous?.querySelector('.table-wrap')??{};
    const bodyTop=previous?.querySelector('.modal-body').scrollTop??0;
    const filtered=filterOpportunityPickerProducts(products,filters);
    const knownMetrics=products.some(product=>Object.keys(product.stats??{}).length);
    const pages=Math.max(1,Math.ceil(filtered.length/size));
    page=Math.min(page,pages);
    const visible=filtered.slice((page-1)*size,page*size);
    const inventoryIds=new Set(products.map(product=>String(product.product_id)));
    const validIds=[...selected].filter(id=>inventoryIds.has(id));
    const missing=loaded?selected.size-validIds.length:0;
    const selectedHere=visible.filter(product=>selected.has(String(product.product_id))).length;
    const selectedInFilter=filtered.filter(product=>selected.has(String(product.product_id))).length;
    const restoreAll=missing>0&&!validIds.length;
    const empty=loading?'正在读取商品…':error?'请重新加载商品。':!products.length?
      (complete?'未找到店铺商品。':'请先点「加载全店商品」，再搜索或勾选。'):'没有符合条件的商品，请调整筛选。';
    const applyHint=restoreAll?'已选商品全部缺失，确定后将恢复全店范围。请先重新加载商品。':
      validIds.length?'确定后只保存选择，返回列表再提报。':'未选商品，确定后使用全店范围。返回列表再提报。';
    const status=loading?'正在读取商品及曝光数据…':error?escape(error):`共 ${filtered.length} 件，已选 ${selected.size} 件`;
    const chip=(key,label,active,extra='')=>button(label,key,`aria-pressed="${!!active}" ${extra}`);
    const body=`<div class="opportunity-picker-controls"><div class="toolbar"><input data-picker-query aria-label="商品名称或 ID" placeholder="商品名称 / 商品 ID（多个 ID 用逗号或空格隔开）" value="${escape(draft.query)}">
      ${button('搜索','search',loading?'disabled':'')}${button(complete?'重新加载商品':'加载全店商品','load',loading?'disabled':'')}
      <select data-picker-sort aria-label="商品排序">${sorts.map((entry,index)=>`<option value="${index}" ${index===filters.sort?'selected':''}>${entry[2]}</option>`).join('')}</select></div>
      <div class="actions"><label>商品类目 <select multiple data-picker-categories aria-label="商品类目" size="2">${categories.map(category=>`<option value="${escape(category.id)}" ${draft.categories.includes(String(category.id))?'selected':''}>${escape(category.label??category.name)}</option>`).join('')}</select></label>
      <label>上架天数不少于 <input type="number" data-picker-days value="${escape(draft.days)}"></label>
      <label>修改天数不少于 <input type="number" data-picker-update-days value="${escape(draft.updateDays)}"></label>
      ${chip('duplicateTitleOnly','重复标题',filters.duplicateTitleOnly)}</div>
      <div class="actions">${days.map(day=>chip('recent',`近 ${day} 天上架`,filters.recent===day,`data-days="${day}"`)).join('')}
      ${chip('noExposure','无曝光',filters.noExposure,!knownMetrics&&!filters.noExposure?'disabled':'')}
      ${chip('noSales','无出单',filters.noSales,!knownMetrics&&!filters.noSales?'disabled':'')}
      ${chip('inStock','有库存',filters.inStock)}${chip('selectedOnly','只看已选',filters.selectedOnly)}
      ${filters.recent||filters.noExposure||filters.noSales||filters.inStock||filters.selectedOnly?button('清除快捷筛选','reset-quick'):''}
      ${chip('exposure',`曝光筛选${filters.exposure.length?`（${filters.exposure.length}）`:''}`,showExposure)}</div>
      ${showExposure?`<div class="opportunity-picker-exposure">
        ${exposureFields.map(field=>{
          const key=escape(field.key??field.field),filter=draft.exposure[key]??{operator:'lt',value:''};
          return `<label>${escape(field.label)} <select data-picker-exposure-operator="${key}" aria-label="${escape(field.label)}运算符">${[['lt','小于'],['gt','大于'],['eq','等于']].map(([op,label])=>`<option value="${op}" ${filter.operator===op?'selected':''}>${label}</option>`).join('')}</select>
            <input type="number" step="any" data-picker-exposure-value="${key}" aria-label="${escape(field.label)}" value="${escape(filter.value)}"></label>`;
        }).join('')}${button('应用筛选','apply-exposure')}${button('重置','reset-exposure')}</div>`:''}
      ${!loading&&products.length&&!knownMetrics?'<p class="hint">曝光数据尚未加载，点「搜索」重新读取。</p>':''}
      ${missing&&!restoreAll?`<p class="opportunity-picker-warning">当前商品数据缺少 ${missing} 件已选商品。确定后仅保留找到的 ${validIds.length} 件。</p>`:''}
      <div class="opportunity-picker-scope">
        <div role="status"><strong>${status}</strong>${!loading&&!error&&selected.size?`<span>本页已选 ${selectedHere} 件 · 其他页 ${selectedInFilter-selectedHere} 件 · 筛选外 ${validIds.length-selectedInFilter} 件</span>`:''}</div>
        <span id="opportunity-picker-range">${filtered.length?`${complete?'':'仅显示已加载的商品。'}全选、清除筛选结果中的选择会影响全部 ${pages} 页，保留筛选外的勾选。`:'翻页或更改筛选会保留已选商品。'}</span>
        <div class="actions">${button('全选筛选结果','all',`aria-describedby="opportunity-picker-range" ${filtered.length?'':'disabled'}`)}
        ${button('清除筛选结果中的选择','unselect',`aria-describedby="opportunity-picker-range" ${filtered.length?'':'disabled'}`)}
        ${button('清空全部已选','clear',selected.size?'':'disabled')}</div>
      </div></div>
      <div class="table-wrap" role="region" aria-label="可选商品" tabindex="0"><table><thead><tr><th scope="col">选择</th><th scope="col">商品</th><th scope="col">价格</th><th scope="col">曝光</th><th scope="col">销量</th><th scope="col">库存</th></tr></thead>
      <tbody>${visible.map(product=>{
        const id=escape(product.product_id),name=escape(product.product_name),image=safeUrl(product.image);
        return `<tr><td><input type="checkbox" data-picker-product value="${id}" aria-label="选择 ${name}" ${selected.has(String(product.product_id))?'checked':''}></td>
          <td><div class="product-info">${image?`<img src="${escape(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}<div><p>${name}</p><small>ID: ${id}</small></div></div></td>
          <td>${escape(product.min_price)}</td><td>${knownMetrics?metric(product,'impression_cnt'):'—'}</td><td>${knownMetrics?metric(product,'unit_sold_cnt'):'—'}</td><td>${escape(product.total_stock)}</td></tr>`;
      }).join('')||`<tr><td colspan="6" class="empty">${empty}</td></tr>`}</tbody></table></div>`;
    const footer=`<div class="pagination">${button('上一页','prev',page===1?'disabled':'')}<span>${page} / ${pages}</span>
      ${button('下一页','next',page===pages?'disabled':'')}<select data-picker-size aria-label="每页条数">${sizes.map(option=>`<option ${size===option?'selected':''}>${option}</option>`).join('')}</select></div>
      <span id="opportunity-picker-apply-hint" class="${restoreAll?'opportunity-picker-warning':''}">${loading||!loaded?'':applyHint}</span>
      <div class="actions">${button('取消','cancel')}${button(validIds.length?`确定（${validIds.length} 个商品）`:'确定（全店商品）','apply',`class="primary" aria-describedby="opportunity-picker-apply-hint" ${loading||!loaded?'disabled':''}`)}</div>`;
    modal.innerHTML=layout('选择要提报的商品',body,{size:'match',attributes:`data-opportunity-product-picker data-picker="${key}"`,footer});
    const host=modal.querySelector('[data-opportunity-product-picker]');
    const input=host.querySelector('[data-picker-query]');
    // 在长列表中连续勾选时，保持滚动位置和键盘焦点。
    if(bodyTop)host.querySelector('.modal-body').scrollTop=bodyTop;
    if(focusId!==null){
      host.querySelector('.table-wrap').scrollTo(scrollLeft,scrollTop);
      host.querySelector(`[data-picker-product][value="${CSS.escape(focusId)}"]`)?.focus({preventScroll:true});
    }else if(active?.matches('[data-picker-query]')){
      input.focus({preventScroll:true});input.setSelectionRange(active.selectionStart,active.selectionEnd);
    }
    host.addEventListener('input',event=>{
      const target=event.target;
      if(target===input)draft.query=input.value;
      if(target.matches('[data-picker-days]'))draft.days=target.value;
      if(target.matches('[data-picker-update-days]'))draft.updateDays=target.value;
      const key=target.dataset.pickerExposureValue??target.dataset.pickerExposureOperator;
      if(key){
        draft.exposure[key]??={operator:'lt',value:''};
        draft.exposure[key][target.matches('[data-picker-exposure-value]')?'value':'operator']=target.value;
      }
    });
    input.addEventListener('keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();search(input.value);}
    });
    host.addEventListener('change',event=>{
      const target=event.target;
      if(target.matches('[data-picker-sort]')){filters.sort=Number(target.value);page=1;}
      else if(target.matches('[data-picker-size]')){size=Number(target.value);page=1;}
      else if(target.matches('[data-picker-categories]')){draft.categories=[...target.selectedOptions].map(option=>option.value);return;}
      else if(target.matches('[data-picker-product]')){
        if(target.checked)selected.add(target.value);else selected.delete(target.value);
      }else return;
      paint();
    });
    host.addEventListener('click',event=>{
      const target=event.target.closest('[data-picker-action]');
      if(!target)return;
      const action=target.dataset.pickerAction;
      switch(action){
        case 'cancel':modal.close();return;
        case 'apply':modal.close();onApply(validIds);return;
        case 'search':search(input.value);return;
        case 'load':void refresh(load);return;
        case 'exposure':showExposure=!showExposure;break;
        case 'apply-exposure':filters.exposure=Object.entries(draft.exposure).filter(([,item])=>item.value!=='').map(([key,item])=>({key,...item}));showExposure=false;page=1;break;
        case 'reset-exposure':draft.exposure={};filters.exposure=[];page=1;break;
        case 'reset-quick':Object.assign(filters,{recent:0,noExposure:false,noSales:false,inStock:false,selectedOnly:false});page=1;break;
        case 'recent':filters.recent=filters.recent===Number(target.dataset.days)?0:Number(target.dataset.days);page=1;break;
        case 'prev':page--;break;
        case 'next':page++;break;
        case 'clear':selected.clear();break;
        case 'all':for(const product of filtered)selected.add(String(product.product_id));break;
        case 'unselect':for(const product of filtered)selected.delete(String(product.product_id));break;
        default:filters[action]=!filters[action];page=1;
      }
      paint();
    });
  }
  function search(query){
    filters.query=query;filters.days=draft.days;filters.updateDays=draft.updateDays;
    filters.categoryIds=categories.filter(category=>category.path?.some(id=>draft.categories.includes(String(id)))).map(category=>category.id);page=1;
    if(products.length&&!products.some(product=>Object.keys(product.stats??{}).length))void refresh(load);
    else paint();
  }
  async function refresh(read){
    const attempt=++request;loading=true;error='';paint();
    try{
      const result=await read();
      if(current()&&attempt===request){products=result.products;complete=result.complete;loaded=true;}
    }catch(failure){
      if(!current()||attempt!==request)return;
      if(failure.scopeChanged){onScopeChanged();return;}
      error=failure.message;
    }finally{
      if(current()&&attempt===request){loading=false;paint();}
    }
  }
  paint();if(!modal.open)modal.showModal();
  void loadCategories().then(data=>{if(current()){categories=data.categories;paint();}},failure=>{if(current()&&failure.scopeChanged)onScopeChanged();});
  void refresh(readCached);
}
