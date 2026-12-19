import {operationsEscape as e} from '../src/operations-ui.js';
import {picture} from './web-products.js';
import {sourceControl,sourcePanel} from './web-selection-sources.js';
import {checkedFavorite,priceText,selectionFilter,selectionPage,selectionRows,yuanText} from './web-selection-model.js';

const intro='本机模拟榜单 · 点「查询」读取本站样例，不会查询极光或消耗额度。';
const number=n=>n==null?'—':n.toLocaleString('zh-CN');
const field=(row,value)=>`<td data-measure="${row}">${value}</td>`;
function rowMarkup(row,selected,blocked){
  const name=e(row.title),url='/tk/selection/sample/'+row.site+'/'+row.id;
  const star=row.marked?'取消收藏':'收藏';
  return `<tr data-selection-item="${row.id}">
    <td><input type="checkbox" data-item-check aria-label="选择 ${name}" ${selected?'checked':''}></td>
    <td><div class="product-cell">${picture({illustration:row.illustration})}<div>
      <a href="${url}" title="在新标签页查看模拟商品" target="_blank" rel="noopener noreferrer">${name}</a>
      <small>${row.category?`<span class="selection-leaf">${e(row.category[1])}</span>`:''}${e(row.shop)} · ${row.site}</small></div></div></td>
    <td>${sourceControl(row)}</td>
    ${field('price',e(priceText(row))+'<small>'+(row.yuan===null?'':'≈ ')+e(yuanText(row.yuan))+'</small>')}
    ${field('sales',number(row.sales))}
    ${field('growth',(row.growth>0?'+':'')+number(row.growth))}
    ${field('rating',number(row.rating))}${field('comments',number(row.comments))}
    <td><button type="button" data-item-star aria-label="${star} · ${name}" aria-pressed="${row.marked}" title="${star}"
      ${blocked?'disabled':''}><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 15 9 22 10 17 15 18.2 22 12 18.5 5.8 22 7 15 2 10 9 9Z" stroke-linejoin="round" stroke="currentColor" stroke-width="1.7" fill="${row.marked?'currentColor':'none'}"/></svg></button></td>
  </tr>`;
}

export function mountSelectionList(form,categories,applySort,{request,expired,preview}){
  const at=s=>form.querySelector(s),inputs=form.elements,scroll=at('.selection-scroll');
  const body=at('tbody'),empty=at('.selection-empty'),message=at('[data-selection-status]');
  const all=at('thead input[type=checkbox]'),count=at('.selection-pages span');
  const summary=at('.selection-chosen'),selected=at('[data-selection-count]'),uncheck=at('[data-selection-clear]');
  const [prev,next]=form.querySelectorAll('.selection-pages button');
  const run=at('[type=submit]'),reset=at('[type=reset]'),exportButton=at('[data-selection-export]');
  const chosen=new Set(),sources=sourcePanel(form,{request,expired,preview});
  let rows=null,filter={},site='',version=0,busy=false,blocked=false;
  let index=1,key='sales',descending=true,view;
  form.classList.add('selection-sample');
  at('.selection-intro p').textContent='按站点、销量和涨量筛选本机模拟商品。';
  at('.selection-hint').textContent='价格按本币筛选。人民币金额为示例，商品标题仅打开本机预览。';
  exportButton.title='原站导出列和跨页范围未核实，模拟榜单不导出。';
  all.setAttribute('aria-label','选择本页商品');
  const inform=(text,error=false)=>{
    message.textContent=text;
    message.classList.toggle('selection-warning',error);
  };
  const focus=selector=>at(selector)?.focus({preventScroll:true});
  function select(){
    const n=view.items.filter(row=>chosen.has(row.id)).length;
    all.disabled=!view.items.length;
    all.checked=!all.disabled&&n===view.items.length;
    all.indeterminate=!all.checked&&n>0;
    summary.hidden=!n;
    selected.textContent=n?'已勾选 '+n+' 个':'';
    count.textContent=rows===null?'共 — 条':'共 '+view.total+' 条 · '+view.index+' / '+view.pages;
    if(chosen.size)count.textContent+=' · 本页已选 '+chosen.size+' 条';
  }
  function paint(start=true){
    sources.close();
    view=selectionPage(rows||[],filter,{key,descending,page:index,size:Number(inputs.pageSize.value),
      favorite:inputs.favorite.checked,white:inputs.whiteLabel.checked,stock:inputs.inStock.checked});
    index=view.index;
    const visible=new Set(view.items.map(row=>row.id));
    for(const id of chosen)if(!visible.has(id))chosen.delete(id);
    body.innerHTML=view.items.map(row=>rowMarkup(row,chosen.has(row.id),blocked||busy)).join('');
    if(preview)body.querySelectorAll('a').forEach((link,i)=>preview(link,view.items[i]));
    prev.disabled=index<=1;next.disabled=index>=view.pages;
    empty.hidden=view.total>0;
    empty.textContent=rows===null?'暂无数据':'没有符合条件的模拟商品';
    select();
    if(start)scroll.scrollTop=0;
  }
  function clear(){
    sources.close(true);
    version++;rows=null;filter={};site='';blocked=false;index=1;chosen.clear();
    form.removeAttribute('aria-busy');run.disabled=false;
    inform(intro);paint();
  }
  function sort(by,desc){
    key=by;descending=desc;
    applySort(key,descending);
    index=1;paint();
  }
  const list=async country=>selectionRows(await request('selection/list',{site:country}),country);
  const fresh=(sequence,country)=>sequence===version&&inputs.country.value===country;
  async function query(){
    if(busy||run.disabled)return;
    const country=inputs.country.value;
    let criteria;
    try{criteria=selectionFilter(Object.fromEntries(new FormData(form)),categories.filter());}
    catch(err){inform(err.message,true);inputs.namedItem(err.key)?.focus();return;}
    const current=++version;
    run.disabled=true;form.setAttribute('aria-busy','true');inform('正在读取本机样例…');
    try{
      const data=await list(country);
      if(!fresh(current,country))return;
      site=country;rows=sources.merge(data);filter=criteria;index=1;blocked=false;chosen.clear();
      inform(preview?'本机模拟 · 收藏与网页按站点共享，重新查询可查看更新。':'本机模拟 · 只显示样例。收藏按站点保存在本机，重新查询可查看更新。');
      paint();
    }catch(err){
      if(!fresh(current,country))return;
      if(err.status===401&&form.isConnected)return expired();
      clear();inform('未读到完整的模拟榜单，请重新查询。',true);
    }finally{
      if(current===version){run.disabled=false;form.removeAttribute('aria-busy');}
    }
  }
  async function favorite(row){
    if(!row||blocked||busy||run.disabled||site!==inputs.country.value)return;
    const current=++version;
    const draft={site,id:row.id,revision:row.revision,marked:!row.marked};
    busy=true;form.setAttribute('aria-busy','true');
    run.disabled=reset.disabled=true;
    for(const input of form.querySelectorAll('[name=country],[data-item-star]'))input.disabled=true;
    inform('正在核对本机收藏…');
    try{
      const result=checkedFavorite(await request('selection/favorite',draft),draft);
      const data=await list(draft.site);
      if(!fresh(current,draft.site))return;
      const saved=data.find(p=>p.id===row.id);
      if(!saved||saved.revision!==result.revision||saved.marked!==result.marked)throw new Error();
      rows=sources.merge(data);
      inform((saved.marked?'已收藏':'已取消收藏')+' · '+row.title+'（本机模拟）');
    }catch(err){
      if(!fresh(current,draft.site))return;
      if(err.status===401&&form.isConnected)return expired();
      blocked=true;
      inform('收藏状态还未确认，请点「查询」核对，避免重复操作。',true);
    }finally{
      busy=false;run.disabled=reset.disabled=false;form.removeAttribute('aria-busy');
      for(const input of form.querySelectorAll('[name=country]'))input.disabled=false;
      if(current===version){
        paint(false);
        if(form.isConnected)focus(blocked?'[type=submit]':at('[data-selection-item="'+row.id+'"]')?
          '[data-selection-item="'+row.id+'"] [data-item-star]':'[name=favorite]');
      }
    }
  }
  form.addEventListener('submit',event=>{event.preventDefault();void query();});
  form.addEventListener('reset',event=>{
    if(busy){event.preventDefault();return;}
    key='sales';descending=true;applySort(key,true);clear();
  });
  form.addEventListener('change',({target})=>{
    if(target.name==='country'){clear();return;}
    if(target.name==='whiteLabel'&&target.checked)return sort('growth',true);
    if(['favorite','whiteLabel','inStock','pageSize'].includes(target.name)){index=1;paint();return;}
    if(target===all){
      for(const item of body.querySelectorAll('[data-item-check]')){
        item.checked=all.checked;
        const id=item.closest('tr').dataset.selectionItem;
        if(all.checked)chosen.add(id);else chosen.delete(id);
      }
    }else if(target.matches('[data-item-check]')){
      const id=target.closest('tr').dataset.selectionItem;
      if(target.checked)chosen.add(id);else chosen.delete(id);
    }else return;
    select();
  });
  form.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b||b.disabled)return;
    if(b===uncheck){
      chosen.clear();
      for(const input of body.querySelectorAll('[data-item-check]:checked'))input.checked=false;
      select();
      all.focus({preventScroll:true});
    }else if(b===prev||b===next){
      index+=b===next?1:-1;chosen.clear();paint();
      if(b.disabled)(b===next?prev:next).focus({preventScroll:true});
    }else if(b.dataset.selectionSort){
      const by=b.dataset.selectionSort;
      sort(by,key===by?!descending:true);
    }else if(b.hasAttribute('data-selection-source')){
      const id=b.closest('tr').dataset.selectionItem;
      sources.show(b,view.items.find(row=>row.id===id));
    }else if(b.hasAttribute('data-item-star')){
      const id=b.closest('tr').dataset.selectionItem;
      void favorite(view.items.find(row=>row.id===id));
    }
  });
  clear();
}
