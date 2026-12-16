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
export const label = shop => shopName(shop)+' · '+(shop.region || '—');
export function shopButton(shop) {
  return `<button type="button" aria-haspopup="dialog" data-ops-shop="${e(shop.key)}" data-name="${e(officialName(shop))}"
    data-remark="${e(shop.remark||'')}" data-code="${e(shopCode(shop)||'')}" data-country="${e(regionName(shop))}">${shopInitial(shop)}${e(label(shop))}</button>`;
}
export function shopCell(shop) {
  const code = shopCode(shop);
  return `${shopButton(shop)}<small>${shop.remark ? e(officialName(shop))+' · ' : ''}${e(code || shop.sellerId || '—')}${shop.shelved === true ? ' · 已搁置' : ''}</small>`;
}
export function table(head,rows,title='',style='') {
  return `<div class="operations-scroll ${style}" tabindex="0"><table ${title?'aria-label="'+e(title)+'"':''}>
    <thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody></table></div>`;
}
export function sortButton(key,title,current,direction,scope='list') {
  const active = current===key;
  const asc = active && direction==='asc';
  const hint = (active ? asc ? '，当前升序' : '，当前降序' : '') + (active && !asc ? '，切换为升序' : '，切换为降序');
  return `<button type="button" class="web-sort" data-sort="${key}" data-table="${scope}" data-direction="${active && !asc?'asc':'desc'}"
    aria-label="${e(title+hint)}">${e(title)} <span aria-hidden="true">${active ? asc ? '↑' : '↓' : '↕'}</span></button>`;
}
export function storeChooser(shops,selected) {
  const items = shops.map(s=>[s.key,[shopName(s),s.remark && officialName(s),regionName(s),shopCode(s),s.sellerId,s.shelved && '已搁置'].filter(Boolean).join(' · ')]);
  if (selected && !items.some(([key])=>key===selected)) items.push([selected,'当前店铺已不在列表中']);
  return `<div class="web-chooser"><input type="search" data-search-shop autocomplete="off" aria-label="搜索店铺选项" placeholder="搜索店铺" title="搜备注、店名、店码或 ID">
    <select name="shop" aria-label="按店铺筛选"><option value="">全部店铺</option>${items.map(([key,text])=>
    `<option value="${e(key)}" ${key===selected?'selected':''}>${e(text)}</option>`).join('')}</select>
    <small role="status" hidden></small></div>`;
}

export function installTableTools(host) {
  installShopPicker(host);
  host.addEventListener('input',({target})=>{
    if(!target.matches('[data-search-shop]')) return;
    const box=target.closest('.web-chooser'),select=box.querySelector('select'),status=box.querySelector('small');
    const term=target.value.trim().toLowerCase();
    let count=0;
    for(const option of select.options) {
      if(!option.value) continue;
      const match=option.textContent.toLowerCase().includes(term);
      option.hidden=!match && !option.selected;
      if(match) count++;
    }
    status.hidden=!term;
    status.textContent=count?'匹配 '+count+' 家，请选择店铺':'没有匹配店铺，保留原选择';
  });
  let owner,card,timer,openingFrame;
  const close=()=>{
    clearTimeout(timer);
    if(openingFrame!=null)cancelAnimationFrame(openingFrame);
    openingFrame=null;
    if(owner?.hasAttribute('data-money-tip'))owner.removeAttribute('aria-describedby');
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
      if(!card?.matches(':hover,:focus-within') && !owner?.matches('[data-money-tip]:focus-visible'))close();
    },180);
  };
  function reveal(node) {
    if(node===owner && card?.isConnected) {clearTimeout(timer);return;}
    close();
    owner=node;
    card=document.createElement('div');
    card.setAttribute('popover','manual');
    if(node.hasAttribute('data-money-tip')) {
      card.className='web-money-tip';
      card.id='money-explanation';
      card.setAttribute('role','tooltip');
      card.textContent=node.dataset.moneyTip;
      host.append(card);
      node.setAttribute('aria-describedby',card.id);
    } else {
      card.className='web-copy-panel';
      const fields=[['店名','name'],['备注','remark'],['ShopCode','code'],['国家 / 地区','country']];
      card.innerHTML=fields.filter(([,key])=>node.dataset[key]).map(([name,key])=>
        `<div><span>${name}</span><b>${e(node.dataset[key])}</b>${key!=='country' && node.dataset[key]!=='—'?
          `<button type="button" data-copy="${key}" aria-label="复制${name}">复制</button>`:''}</div>`).join('')+'<small role="status"></small>';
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
    if(node.hasAttribute('data-money-tip'))return;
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
    const node=event.target.closest('[data-ops-shop],[data-money-tip]');
    if(node) reveal(node);
  });
  host.addEventListener('pointerout',event=>{if(owner?.contains(event.target) && !owner.contains(event.relatedTarget)) leave();});
  host.addEventListener('focusin',event=>{
    if(event.target.matches(':is([data-ops-shop],[data-money-tip]):focus-visible')) reveal(event.target);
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
    const node=event.target.closest('[data-money-tip]');
    if(node)reveal(node);
  });
  document.addEventListener('pointerdown',event=>{
    if(!card?.contains(event.target) && !(owner?.hasAttribute('data-money-tip') && owner.contains(event.target)))close();
  });
  host.addEventListener('focusout',event=>{
    if(event.target===owner && owner?.hasAttribute('data-money-tip') && !card?.contains(event.relatedTarget))close();
  });
  document.addEventListener('scroll',event=>{if(card && openingFrame==null && !card.contains(event.target)) close();},true);
  window.addEventListener('resize',close);
  // Discard detached data immediately when navigation or logout clears a list.
  new MutationObserver(()=>{if(owner && !owner.isConnected) close();}).observe(host,{childList:true});
}
