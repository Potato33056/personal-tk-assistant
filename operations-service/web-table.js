import {operationsEscape as e} from '../src/operations-ui.js';
import {operationsTimestamp} from '../src/operations-model.js';
import {regionName, shopName, officialName, shopCode} from './web-filters.js';
import {shopInitial,installShopPicker} from './web-shop-picker.js';

const chinaTime = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit',
  day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
export function when(value) {
  const stamp = operationsTimestamp(value);
  return stamp && Number.isFinite(new Date(stamp).getTime()) ? chinaTime.format(stamp).replaceAll('/','-') : '—';
}
export function whenWithSeconds(value) {
  const date = when(value);
  return date === '—' ? date : date + ':' + String(new Date(operationsTimestamp(value)).getUTCSeconds()).padStart(2,'0');
}
export const label = shop => shopName(shop)+' · '+(shop.region || '—');
export const badge = (label,tone) => `<span class="web-pill" data-tone="${tone}">${e(label)}</span>`;
export function shopButton(shop) {
  return `<button type="button" aria-haspopup="dialog" aria-expanded="false" data-ops-shop="${e(shop.key)}" data-name="${e(officialName(shop))}"
    data-remark="${e(shop.remark||'')}" data-code="${e(shopCode(shop)||'')}" data-country="${e(regionName(shop))}">${shopInitial(shop)}${e(label(shop))}</button>`;
}
export function shopCell(shop,{edit='',management=false}={}) {
  const code = shopCode(shop);
  const name=edit?`<div class="web-shop-name">${shopButton(shop)}${edit}</div>`:shopButton(shop);
  const country=management?e(regionName(shop))+' · ':'';
  return `${name}<small>${country}${shop.remark ? e(officialName(shop))+' · ' : ''}${e(code || shop.sellerId || '—')}${!management && shop.shelved === true ? ' · 已搁置' : ''}</small>`;
}
export function table(head,rows,title='',style='') {
  return `<div class="operations-scroll ${style}" tabindex="0"><table ${title?'aria-label="'+e(title)+'"':''}>
    <thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`;
}
// Keep the list footer bounded even for large catalogs. Page numbers never
// include a search draft and the ellipsis is a separator, not a control.
export function pageButtons(index,count) {
  const pages=count<=7?Array.from({length:count},(_,i)=>i+1):
    [...new Set([1,index-1,index,index+1,count])].filter(n=>n>0&&n<=count);
  const buttons=pages.map((n,i)=>{
    const gap=n-pages[i-1]>1?'<span aria-hidden="true">…</span>':'';
    return `${gap}<button type="button" data-page-number="${n}"${n===index?' aria-current="page" class="primary"':''}>${n}</button>`;
  }).join('');
  return `<div class="web-page-numbers" role="group" aria-label="列表分页">
    <button type="button" data-page-prev aria-label="上一页" title="上一页"${index<=1?' disabled':''}></button>
    ${buttons}
    <button type="button" data-page-next aria-label="下一页" title="下一页"${index>=count?' disabled':''}></button></div>`;
}
export function sortButton(key,title,current,direction,scope='list') {
  const active = current===key;
  const asc = active && direction==='asc';
  // The extra sync column keeps its existing two directions. The public
  // finance, shop and health headers restore their own default order.
  const restore = asc && (['catalog','violations','currency','flows','refunds'].includes(scope) ||
    scope==='list'&&key!=='sync');
  const hint = (active ? asc ? '，当前升序' : '，当前降序' : '') +
    (restore ? '，恢复默认顺序' : active && !asc ? '，切换为升序' : '，切换为降序');
  return `<button type="button" class="web-sort" data-sort="${key}" data-table="${scope}" data-direction="${restore?'':active && !asc?'asc':'desc'}"
    aria-label="${e(title+hint)}">${e(title)} <span aria-hidden="true">${active ? asc ? '↑' : '↓' : '↕'}</span></button>`;
}
export function installTableTools(host) {
  installShopPicker(host);
  host.addEventListener('error',event=>{
    if(event.target.matches?.('img[data-shop-avatar]'))event.target.remove();
    if(event.target.matches?.('.catalog-evidence img,.web-catalog-image img')) {
      const notice=document.createElement('span');
      notice.className='catalog-no-image';
      notice.textContent='主图未加载';
      event.target.replaceWith(notice);
    }
  },true);
  const tipTypes=['money','penalty','sync','keyword','brand','shop'];
  const tip=tipTypes.map(type=>'[data-'+type+'-tip]').join(',');
  let owner,card,timer,openingFrame;
  const close=()=>{
    clearTimeout(timer);
    if(openingFrame!=null)cancelAnimationFrame(openingFrame);
    openingFrame=null;
    if(owner?.matches(tip))owner.removeAttribute('aria-describedby');
    card?.remove();
    owner=card=null;
  };
  function position() {
    const rect=owner.getBoundingClientRect();
    card.style.left=Math.max(8,Math.min(rect.left,innerWidth-card.offsetWidth-12))+'px';
    const above=rect.top-card.offsetHeight-4,below=rect.bottom+4;
    const top=below+card.offsetHeight+8>innerHeight && rect.top>innerHeight-rect.bottom ? above : below;
    card.style.top=Math.max(8,Math.min(top,innerHeight-card.offsetHeight-8))+'px';
  }
  const leave=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(!card?.matches(':hover,:focus-within') && !owner?.matches(`:is(${tip}):focus-visible`))close();
    },180);
  };
  function reveal(node) {
    if(node===owner && card?.isConnected) {clearTimeout(timer);return;}
    close();
    owner=node;
    card=document.createElement('div');
    card.setAttribute('popover','manual');
    if(node.matches(tip)) {
      const kind=tipTypes.find(type=>node.hasAttribute('data-'+type+'-tip'));
      card.className='web-'+kind+'-tip';
      card.id=kind+'-explanation';
      card.setAttribute('role','tooltip');
      card.textContent=node.dataset[kind+'Tip'];
      host.append(card);
      node.setAttribute('aria-describedby',card.id);
    } else {
      card.className='web-copy-panel';
      const fields=[['店名','name'],['备注','remark'],['ShopCode','code'],['国家 / 地区','country']];
      card.innerHTML=fields.filter(([,key])=>node.dataset[key]).map(([name,key])=>
        `<div><span>${name}</span><b>${e(node.dataset[key])}</b>${key!=='country' && node.dataset[key]!=='—'?
          `<button type="button" data-copy="${key}" aria-label="复制${name}">复制</button>`:''}</div>`).join('')+'<small role="status"></small>';
      const avatar=node.querySelector('img[data-shop-avatar]');
      if(avatar)card.querySelector('b')?.prepend(avatar.parentElement.cloneNode(true));
      node.after(card);
    }
    card.showPopover();
    position();
    // The browser can scroll a table cell into view before delivering its
    // queued scroll events. Keep the copy actions through that opening frame.
    openingFrame=requestAnimationFrame(()=>{
      openingFrame=null;
      if(owner?.isConnected)position();
    });
    card.addEventListener('pointerleave',leave);
    card.addEventListener('focusout',leave);
    if(node.matches(tip))return;
    card.addEventListener('click',async event=>{
      const key=event.target.closest('[data-copy]')?.dataset.copy;
      if (!key || !owner) return;
      const message=card.querySelector('small');
      try {await navigator.clipboard.writeText(node.dataset[key]);message.textContent='已复制';}
      catch {message.textContent='复制失败，请选中文字复制';}
      if(message.isConnected)position();
    });
  }
  host.addEventListener('pointerover',event=>{
    if(event.pointerType==='touch') return;
    const node=event.target.closest(`[data-ops-shop],${tip}`);
    if(node) reveal(node);
  });
  host.addEventListener('pointerout',event=>{if(owner?.contains(event.target) && !owner.contains(event.relatedTarget)) leave();});
  host.addEventListener('focusin',event=>{
    if(event.target.matches(`:is([data-ops-shop],${tip}):focus-visible`)) reveal(event.target);
    else if(!card?.contains(event.target)) close();
  });
  // Hovering a row does not move focus from the navigation or the document.
  // Return focus only when the user was inside the floating panel itself.
  document.addEventListener('keydown',event=>{
    if(!card || event.key!=='Escape')return;
    if(card.contains(document.activeElement))owner?.focus({preventScroll:true});
    close();
  });
  host.addEventListener('click',event=>{
    const node=event.target.closest(tip);
    if(node)reveal(node);
  });
  document.addEventListener('pointerdown',event=>{
    if(!card?.contains(event.target) && !(owner?.matches(tip) && owner.contains(event.target)))close();
  });
  host.addEventListener('focusout',event=>{
    if(event.target===owner && owner?.matches(tip) && !card?.contains(event.relatedTarget))close();
  });
  document.addEventListener('scroll',event=>{if(card && openingFrame==null && !card.contains(event.target)) close();},true);
  window.addEventListener('resize',close);
  // Discard detached data immediately when navigation or logout clears a list.
  new MutationObserver(()=>{if(owner && !owner.isConnected) close();}).observe(host,{childList:true});
}
