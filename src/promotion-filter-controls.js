// Source controls: a5515a6e7f731bed0e9e.js:2245–2305.
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const choices=[[11,'排除折扣活动'],[9,'排除秒杀活动']];
const types=value=>[...new Set((Array.isArray(value)?value:[]).map(Number).filter(type=>choices.some(([id])=>id===type)))];
export function normalizeProductCategories(categories=[]){
  const entries=categories.filter(item=>item&&item.id!=null).map(item=>({...item,id:String(item.id),label:String(item.label??item.name??item.id)}));
  const index=new Map(entries.map(item=>[item.id,item]));
  return entries.map(item=>{
    let path=Array.isArray(item.path)&&item.path.length?item.path.map(String):null;
    if(!path){path=[item.id];let parent=String(item.parentId??item.parent_id??'');const seen=new Set(path);
      while(parent&&parent!=='0'&&index.has(parent)&&!seen.has(parent)){path.unshift(parent);seen.add(parent);const next=index.get(parent);parent=String(next.parentId??next.parent_id??'');}}
    const parts=item.label.split(' / '),name=item.name??(parts.length===path.length?parts.at(-1):item.label);
    const label=parts.length===path.length?item.label:path.map(id=>index.get(id)?.name??index.get(id)?.label??id).join(' / ');
    return {...item,path,name:String(name),label,level:path.length};
  });
}
function categoryOptions(categories,term,value){
  const rows=normalizeProductCategories(categories),wanted=new Set(),query=term.trim().toLocaleLowerCase();
  for(const row of rows)if(!query||row.label.toLocaleLowerCase().includes(query))for(const id of row.path)wanted.add(id);
  const shown=rows.filter(row=>wanted.has(row.id));
  return shown.length?shown.map(row=>`<li role="none"><button type="button" role="treeitem" aria-level="${row.path.length}" aria-selected="${row.id===String(value??'')}" data-promotion-category-id="${esc(row.id)}" class="promotion-category-option" style="--promotion-category-depth:${row.path.length-1}"><span>${esc(row.name)}</span>${query&&row.path.length>1?`<small class="promotion-category-path">${esc(row.label)}</small>`:''}</button></li>`).join(''):'<li role="none"><span role="status">暂无符合条件的类目</span></li>';
}
export function renderPromotionCategory({categories=[],value='',disabled=false}={}){
  const selected=normalizeProductCategories(categories).find(item=>item.id===String(value??''));
  return `<div class="promotion-category-control"><details class="promotion-category-dropdown" data-promotion-category-dropdown>
    <summary role="button" aria-label="商品类目" aria-expanded="false" aria-disabled="${!!disabled}" ${disabled?'tabindex="-1"':''}>${esc(selected?.label||'选择类目')}</summary>
    <div class="promotion-category-popup"><input type="search" data-promotion-category-search aria-label="搜索商品类目" placeholder="搜索商品类目" ${disabled?'disabled':''}>
      <ul role="tree" aria-label="商品类目选项" class="promotion-category-options" data-promotion-category-options>${categoryOptions(categories,'',value)}</ul></div>
  </details>${value?`<button type="button" data-promotion-category-clear aria-label="清空商品类目" ${disabled?'disabled':''}>×</button>`:''}</div>`;
}
export function mountPromotionCategory(host,{categories=[],value='',disabled=false,loadCategories,onChange,isCurrent=()=>true}={}){
  if(!host)return null;
  let state={categories,value,disabled},disposed=false,loaded=categories.length>0,loading=false,revision=0,query='',error='';
  const current=()=>!disposed&&host.isConnected&&isCurrent();
  const draw=(open=false)=>{
    if(!current())return;
    const previousSearch=host.querySelector('[data-promotion-category-search]');
    const focus=previousSearch===host.ownerDocument.activeElement?{start:previousSearch.selectionStart,end:previousSearch.selectionEnd}:null;
    host.innerHTML=renderPromotionCategory(state);const details=host.querySelector('details');
    details.open=open&&!state.disabled;details.querySelector('summary').setAttribute('aria-expanded',String(details.open));
    const search=host.querySelector('[data-promotion-category-search]');search.value=query;
    host.querySelector('[data-promotion-category-options]').innerHTML=loading?'<li role="none"><span role="status">正在读取类目…</span></li>':error?`<li role="none"><span role="alert">${esc(error)}</span></li>`:categoryOptions(state.categories,query,state.value);
    if(focus&&details.open&&!state.disabled){search.focus({preventScroll:true});search.setSelectionRange(focus.start,focus.end);}
  };
  const load=async()=>{
    if(loaded||loading||state.disabled||typeof loadCategories!=='function')return;
    const token=++revision;loading=true;error='';draw(true);
    try{const result=await loadCategories();if(!current()||token!==revision)return;
      const categories=Array.isArray(result)?result:result?.categories;if(!Array.isArray(categories))throw new Error('商品类目返回格式错误');
      state.categories=categories;loaded=true;
    }catch(reason){if(current()&&token===revision)error=reason.message||'商品类目读取失败';}
    finally{if(current()&&token===revision){loading=false;draw(host.querySelector('details')?.open);}}
  };
  const change=async next=>{
    if(!current()||state.disabled)return;
    state.value=next;query='';draw(false);
    try{await onChange?.(next);}catch(reason){if(current()){error=reason.message;draw(true);}}
  };
  const click=event=>{
    if(!current())return;
    if(event.target.closest('summary')&&state.disabled){event.preventDefault();return;}
    const option=event.target.closest('[data-promotion-category-id]');
    if(option){event.preventDefault();void change(option.dataset.promotionCategoryId);}
    if(event.target.closest('[data-promotion-category-clear]')){event.preventDefault();void change('');}
  };
  const input=event=>{
    if(!event.target.matches('[data-promotion-category-search]')||!current()||state.disabled)return;
    query=event.target.value;error='';host.querySelector('[data-promotion-category-options]').innerHTML=categoryOptions(state.categories,query,state.value);
  };
  const toggle=event=>{
    if(!event.target.matches('[data-promotion-category-dropdown]')||!current())return;
    if(state.disabled)event.target.open=false;
    event.target.querySelector('summary').setAttribute('aria-expanded',String(event.target.open));
    if(event.target.open)void load();
  };
  const keydown=event=>{
    if(!current()||state.disabled)return;
    if(event.key==='Escape'){host.querySelector('details').open=false;host.querySelector('summary').focus();event.preventDefault();return;}
    const options=[...host.querySelectorAll('[data-promotion-category-id]')],index=options.indexOf(event.target);
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&(index>=0||event.target.matches('[data-promotion-category-search]'))){
      const next=event.key==='Home'?0:event.key==='End'?options.length-1:event.key==='ArrowDown'?Math.min(options.length-1,index+1):Math.max(0,index-1);
      options[next]?.focus();event.preventDefault();
    }
  };
  const outside=event=>{if(current()&&!event.composedPath().includes(host))host.querySelector('details').open=false;};
  host.addEventListener('click',click);host.addEventListener('input',input);host.addEventListener('toggle',toggle,true);host.addEventListener('keydown',keydown);draw();
  host.ownerDocument.addEventListener('click',outside);
  return {update(next={}){
    if(disposed||Object.keys(next).every(key=>state[key]===next[key]))return;
    revision++;loading=false;if(next.categories)loaded=true;
    state={...state,...next};draw(host.querySelector('details')?.open);
  },destroy(){disposed=true;revision++;host.ownerDocument.removeEventListener('click',outside);host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('toggle',toggle,true);host.removeEventListener('keydown',keydown);host.replaceChildren();}};
}
export function renderPromotionExclusions({value=[],disabled=false}={}){
  const selected=types(value);
  return `<div class="promotion-exclusions-control"><details class="promotion-exclusions-dropdown" data-promotion-exclusions-dropdown>
    <summary role="button" aria-label="排除活动" aria-expanded="false" aria-disabled="${!!disabled}" ${disabled?'tabindex="-1"':''}>
      ${selected.length?selected.map(id=>`<span class="promotion-exclusion-chip"><span>${choices.find(([type])=>type===id)[1]}</span><button type="button" data-promotion-exclusion-remove="${id}" aria-label="移除${choices.find(([type])=>type===id)[1]}" ${disabled?'disabled':''}>×</button></span>`).join(''):'排除活动'}
    </summary><div class="promotion-exclusions-options" role="group" aria-label="排除活动选项">${choices.map(([id,label])=>`<label class="check"><input type="checkbox" value="${id}" data-promotion-exclusion-type ${selected.includes(id)?'checked':''} ${disabled?'disabled':''}>${label}</label>`).join('')}</div>
  </details></div>`;
}
export function mountPromotionExclusions(host,{value=[],disabled=false,onChange,isCurrent=()=>true}={}){
  if(!host)return null;
  let state={value:types(value),disabled},disposed=false;
  const current=()=>!disposed&&host.isConnected&&isCurrent();
  const draw=open=>{if(!current())return;host.innerHTML=renderPromotionExclusions(state);const details=host.querySelector('details');details.open=!!open&&!state.disabled;details.querySelector('summary').setAttribute('aria-expanded',String(details.open));};
  const change=async next=>{
    if(!current()||state.disabled)return;
    const active=host.ownerDocument.activeElement,focused=host.contains(active),
      type=active?.matches('[data-promotion-exclusion-type]')?active.value:null,
      remove=active?.dataset?.promotionExclusionRemove;
    state.value=types(next);const open=host.querySelector('details')?.open;draw(open);
    if(focused){const target=type?host.querySelector(`[data-promotion-exclusion-type][value="${type}"]`):
      remove?host.querySelector(`[data-promotion-exclusion-remove="${remove}"]`):null;(target??host.querySelector('summary'))?.focus();}
    await onChange?.([...state.value]);
  };
  const click=event=>{
    if(!current())return;
    const remove=event.target.closest('[data-promotion-exclusion-remove]');
    if(remove){event.preventDefault();void change(state.value.filter(type=>type!==Number(remove.dataset.promotionExclusionRemove)));return;}
    if(event.target.closest('summary')&&state.disabled)event.preventDefault();
  };
  const input=event=>{if(event.target.matches('[data-promotion-exclusion-type]'))void change([...host.querySelectorAll('[data-promotion-exclusion-type]:checked')].map(input=>Number(input.value)));};
  const toggle=event=>{if(event.target.matches('details')&&current()){if(state.disabled)event.target.open=false;event.target.querySelector('summary').setAttribute('aria-expanded',String(event.target.open));}};
  const keydown=event=>{if(event.key==='Escape'&&current()){host.querySelector('details').open=false;host.querySelector('summary').focus();event.preventDefault();}};
  const outside=event=>{if(current()&&!event.composedPath().includes(host))host.querySelector('details').open=false;};
  host.addEventListener('click',click);host.addEventListener('change',input);host.addEventListener('toggle',toggle,true);host.addEventListener('keydown',keydown);draw(false);
  host.ownerDocument.addEventListener('click',outside);
  return {update(next={}){
    const value=types(next.value??state.value),disabled=next.disabled??state.disabled;
    if(disposed||disabled===state.disabled&&value.join()===state.value.join())return;
    state={value,disabled};draw(host.querySelector('details')?.open);
  },destroy(){disposed=true;host.ownerDocument.removeEventListener('click',outside);host.removeEventListener('click',click);host.removeEventListener('change',input);host.removeEventListener('toggle',toggle,true);host.removeEventListener('keydown',keydown);host.replaceChildren();}};
}
