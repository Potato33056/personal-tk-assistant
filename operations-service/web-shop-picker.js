import {operationsEscape as e} from '../src/operations-ui.js';
import {officialName, regionName, shopCode, shopName} from './web-filters.js';

export function shopInitial(shop) {
  const name=String(officialName(shop)).trim();
  const avatar=typeof shop.avatar_url==='string'&&/^https:\/\/(?:[\w.-]+\.)?(?:tiktokcdn(?:-eu|-us)?\.com|ibyteimg\.com)\//i.test(shop.avatar_url)
    ? `<img alt="" data-shop-avatar src="${e(shop.avatar_url)}" loading="lazy" referrerpolicy="no-referrer">`:'';
  return !name || name==='—' ? '' :
    `<span class="web-initial" aria-hidden="true">${e([...name][0])}${avatar}</span>`;
}

// Only one primary filter form is mounted in the workspace. Keep the full site
// key in the form, never resolve a choice by the displayed name or seller ID.
export function shopPicker(shops,selected) {
  const current=shops.find(s=>s.key===selected);
  const title=current ? shopName(current)+' · '+current.region : selected ? '当前店铺已不在列表中' : '全部店铺';
  const option=(value,text,sub='',shop,index=0)=>{
    const words=shop?[text,sub,shop.sellerId,shop.region].filter(Boolean).join(' '):'';
    return `<div id="shop-choice-${index}" role="option" data-key="${e(value)}" data-search="${e(words.toLowerCase())}"
      aria-selected="${value===(selected||'')}">${shop?shopInitial(shop):''}
      <span>${e(text)}${sub?`<span class="web-option-meta">${e(sub)}</span>`:''}</span></div>`;
  };
  return `<div class="web-picker">
    <input type="hidden" name="shop" value="${e(selected||'')}">
    <button data-shop-trigger type="button" role="combobox" aria-label="按店铺筛选" title="${e(title)}"
      aria-expanded="false" aria-haspopup="dialog" aria-controls="shop-picker-dialog">
      ${current?shopInitial(current):''}<span class="web-picker-title">${e(title)}</span><span aria-hidden="true">⌄</span>
    </button>
    ${selected?'<button type="button" data-shop-clear aria-label="清除店铺筛选" title="清除店铺筛选">×</button>':''}
    <div id="shop-picker-dialog" class="web-picker-dialog" role="dialog" aria-label="按店铺筛选" popover="auto">
      <input type="search" role="combobox" aria-label="搜备注 / 店名 / ShopCode / ID" aria-autocomplete="list"
        autocomplete="off" data-picker-search aria-expanded="true" aria-controls="shop-choices" placeholder="搜备注 / 店名 / ShopCode / ID">
      <div role="listbox" id="shop-choices" aria-label="店铺选项">
        ${option('','全部店铺')}${shops.map((shop,i)=>option(shop.key,shopName(shop),
          [shop.remark && officialName(shop),regionName(shop),shopCode(shop)||shop.sellerId,shop.shelved && '已搁置']
            .filter(Boolean).join(' · '),shop,i+1)).join('')}
      </div>
      <small role="status" hidden></small>
    </div>
  </div>`;
}

export function installShopPicker(host) {
  let active;
  function position() {
    if(!active?.box.isConnected){active=null;return;}
    const {button,panel}=active;
    const rect=button.getBoundingClientRect();
    if(rect.bottom<0 || rect.top>innerHeight)return panel.hidePopover();
    const below=innerHeight-rect.bottom-14, above=rect.top-14;
    const up=below<260 && above>below;
    panel.style.maxHeight=Math.max(104,Math.min(innerHeight-20,up?above:below))+'px';
    panel.style.left=Math.max(8,Math.min(rect.left,innerWidth-panel.offsetWidth-10))+'px';
    const top=up ? rect.top-panel.offsetHeight-4 : rect.bottom+4;
    panel.style.top=Math.max(8,Math.min(top,innerHeight-panel.offsetHeight-8))+'px';
  }
  function highlight(item) {
    const {search,list}=active;
    active.choice?.removeAttribute('data-current');
    active.choice=item;
    if(!item)return search.removeAttribute('aria-activedescendant');
    item.dataset.current='';
    search.setAttribute('aria-activedescendant',item.id);
    const top=item.offsetTop, bottom=top+item.offsetHeight;
    if(top<list.scrollTop)list.scrollTop=top;
    else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight;
  }
  function filter() {
    const {search,list,status}=active;
    const term=search.value.trim().toLowerCase();
    const matches=[];
    for(const row of list.children) {
      row.hidden=!!term && !row.dataset.search.includes(term);
      if(!row.hidden)matches.push(row);
    }
    active.matches=matches;
    status.hidden=!term;
    status.textContent=matches.length?'匹配 '+matches.length+' 家':'没有匹配店铺，保留原选择';
    position();
    if(active)highlight(matches.find(row=>row.getAttribute('aria-selected')==='true')||matches[0]);
  }
  function open(box) {
    const panel=box.querySelector('[popover]');
    if(panel.matches(':popover-open'))return panel.hidePopover();
    const button=box.querySelector('[data-shop-trigger]');
    const search=panel.querySelector('input');
    const list=panel.querySelector('[role=listbox]');
    panel.onbeforetoggle=event=>{
      if(event.newState!=='closed')return;
      button.setAttribute('aria-expanded','false');
      if(active?.panel===panel){highlight(null);active=null;}
    };
    panel.showPopover();
    active={box,panel,button,search,list,status:panel.querySelector('[role=status]')};
    button.setAttribute('aria-expanded','true');
    // The catalog used to have a persistent second search field. Keep its
    // unfinished query when the menu closes or the account sheet refreshes.
    if(!box.closest('[data-catalog-query]'))search.value='';
    filter();
    search.focus({preventScroll:true});
  }
  function select(box,key) {
    const field=box.querySelector('[name=shop]');
    box.querySelector('[data-picker-search]').value='';
    active?.panel.hidePopover();
    if(field.value===key)return box.querySelector('[data-shop-trigger]').focus({preventScroll:true});
    field.value=key;
    field.dispatchEvent(new Event('change',{bubbles:true}));
  }
  host.addEventListener('click',({target})=>{
    const box=target.closest('.web-picker');
    if(!box)return;
    if(target.closest('[data-shop-trigger]'))return open(box);
    if(target.closest('[data-shop-clear]'))return select(box,'');
    const option=target.closest('[role=option]');
    if(option && !option.hidden && box===active?.box)select(box,option.dataset.key);
  });
  host.addEventListener('input',({target})=>{if(target===active?.search)filter();});
  host.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    const {target,key}=event;
    if(target.matches('[data-shop-trigger]') && ['ArrowDown','ArrowUp'].includes(key)) {
      event.preventDefault();
      return open(target.closest('.web-picker'));
    }
    if(!active || target!==active.search)return;
    const {panel,button,box,matches,choice}=active;
    if(key==='Escape'||key==='Tab'){
      if(key==='Escape')event.preventDefault();
      panel.hidePopover();
      return button.focus({preventScroll:true});
    }
    if(key==='Enter'){
      event.preventDefault();
      if(choice)select(box,choice.dataset.key);
    } else if(key==='ArrowUp'||key==='ArrowDown'){
      event.preventDefault();
      const step=key==='ArrowUp'?-1:1;
      if(matches.length)highlight(matches[(matches.indexOf(choice)+step+matches.length)%matches.length]);
    }
  });
  window.addEventListener('resize',position);
  document.addEventListener('scroll',event=>{if(active && !active.panel.contains(event.target))position();},true);
  new MutationObserver(()=>{if(active && !active.box.isConnected)active=null;}).observe(host,{childList:true});
}
