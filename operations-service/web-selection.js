import {categoryRows,selectionCategories} from './web-selection-tree.js';
import {categoryMenus} from './web-selection-menus.js';
import {mountSelectionList} from './web-selection-list.js';

const countries = [
  ['US','美国'], ['JP','日本'], ['TH','泰国'], ['SG','新加坡'], ['MY','马来'],
  ['PH','菲律宾'], ['VN','越南'], ['MX','墨西哥'], ['GB','英国']
];
const toggles = [['favorite','我的收藏'], ['whiteLabel','潜力白牌'], ['inStock','国内有货']];
const sortable = [['price','售价'], ['sales','销量'], ['growth','近期涨量'], ['rating','评分'], ['comments','评论']];
const pending = '选品榜待接入。可填写筛选条件，当前不会发送查询。';

function sortHeading([key,label]) {
  if (key === 'growth') return `<th scope="col">
    <button type="button" class="web-sort" data-selection-sort="growth" disabled title="开启潜力白牌后按近期涨量降序排列。涨量为相邻两次采集的销量差。">近期涨量<span aria-hidden="true">↓</span></button>
  </th>`;
  const selected = key === 'sales';
  return `<th scope="col"${selected ? ' aria-sort="descending"' : ''}>
    <button type="button" class="web-sort" data-selection-sort="${key}">${label}<span aria-hidden="true">${selected ? '↓' : '↕'}</span></button>
  </th>`;
}

export function selectionMarkup() {
  return `<form class="selection-page" data-selection data-selection-form autocomplete="off" aria-label="截流选品">
    <div class="selection-intro">
      <p>按国家和类目筛选 TikTok 爆品，一键匹配国内货源。</p>
      <a href="https://vi.91jiguang.com/tk/selection" target="_blank" rel="noopener noreferrer">前往极光截流选品 ↗</a>
    </div>
    <section class="ops-panel selection-filters" aria-label="选品筛选">
      <div class="selection-sites" role="radiogroup" aria-label="站点">
        ${countries.map(([code,label])=>`<label><input type="radio" name="country" value="${code}"${code==='TH'?' checked':''}>
          <span>${label} <b>${code}</b></span></label>`).join('')}
      </div>
      <p class="selection-hint">需要对应国家网络，点击商品标题可查看详情采集。</p>
      <div class="selection-fields">
        <label>商品标题关键词<input type="search" name="keyword"></label>
        <label>店铺名称<input type="search" name="shop"></label>
        <label>选择类目<button type="button" name="category" class="selection-picker" aria-haspopup="dialog"><span>请选择</span></button></label>
        <label>最低价<input name="minPrice" inputmode="decimal"></label>
        <label>最高价<input name="maxPrice" inputmode="decimal"></label>
        <label>最低销量<input name="minSales" inputmode="numeric"></label>
        <label>最高销量<input name="maxSales" inputmode="numeric"></label>
        <div class="selection-actions"><button type="submit" class="primary">查询</button><button type="reset">重置</button></div>
      </div>
      <div class="selection-category-menu" data-selection-categories popover="auto" role="dialog" aria-label="泰国商品类目">
        <input type="search" aria-label="搜索类目" placeholder="搜索类目" data-selection-category-search>
        <small data-selection-category-summary role="status">勾选上级会同时选中全部下级。</small>
        <div class="selection-options">
          <div data-selection-category-rows>${categoryRows(selectionCategories().rows())}</div>
          <p data-selection-category-empty hidden>无匹配的类目</p>
        </div>
      </div>
      <p class="ops-notice selection-status" role="status" data-selection-status>${pending}</p>
    </section>
    <section class="ops-panel selection-results" aria-label="选品列表">
      <div class="selection-tools">
        ${toggles.map(([key,label])=>`<label><input type="checkbox" role="switch" name="${key}">${label}</label>`).join('')}
        <div class="selection-chosen" hidden>
          <span data-selection-count role="status"></span>
          <button type="button" data-selection-clear>取消勾选</button>
        </div>
        <button type="button" data-selection-export disabled title="暂无可勾选的商品">导出数据</button>
      </div>
      <div class="operations-scroll selection-scroll" tabindex="0" role="region" aria-label="选品表格">
        <table aria-label="截流选品商品">
          <thead><tr>
            <th scope="col"><input type="checkbox" disabled aria-label="全选商品"></th>
            <th scope="col">商品信息</th><th scope="col">国内同款</th>
            ${sortable.map(sortHeading).join('')}<th scope="col">收藏</th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <p class="selection-empty">暂无数据</p>
      <footer class="web-pages selection-pages">
        <span>共 — 条</span>
        <select name="pageSize" aria-label="每页条数"><option value="10" selected>10 条/页</option><option value="20">20 条/页</option></select>
        <button type="button" disabled>上一页</button><button type="button" disabled>下一页</button>
      </footer>
    </section>
  </form>`;
}

function bindCategories(form) {
  const trigger = form.querySelector('[name=category]');
  const menu = form.querySelector('[data-selection-categories]');
  const search = menu.querySelector('[data-selection-category-search]');
  const empty = menu.querySelector('[data-selection-category-empty]');
  const options=menu.querySelector('.selection-options');
  const list=menu.querySelector('[data-selection-category-rows]');
  const caption=menu.querySelector('[data-selection-category-summary]');
  let categories=selectionCategories(),region='TH';
  // Native auto popovers handle outside clicks and stay above a scrolling table.
  trigger.popoverTargetElement = menu;
  function describe() {
    const selected=categories?.labels()||[];
    const siteName=countries.find(([code])=>code===region)?.[1]||'';
    menu.ariaLabel=siteName+'商品类目';
    trigger.querySelector('span').textContent = trigger.disabled ? '类目待接入' :
      selected.length > 1 ? `${selected[0]} + ${selected.length-1}` : selected[0] || '请选择';
    trigger.title = trigger.disabled ? '该站点的类目待接入' : selected.join('、') || '选择'+siteName+'商品类目';
    caption.textContent=(selected.length ? `已选 ${selected.length} 项。` : '')+'勾选上级会同时选中全部下级。';
  }
  function paint() {
    const rows=categories?.rows()??[];
    list.innerHTML=categoryRows(rows);
    for(const checkbox of list.querySelectorAll('[data-partial]'))checkbox.indeterminate=true;
    empty.hidden=rows.length>0;
  }
  function filter() {
    categories?.search(search.value);
    paint();
    options.scrollTop=0;
  }
  function site(country) {
    if (menu.matches(':popover-open')) menu.hidePopover();
    region=country;
    search.value = '';
    options.scrollTop=0;
    // Even sites with identical labels get a fresh selection. Switching
    // countries needs neither a catalog query nor an asynchronous response.
    const data=categoryMenus.get(country);
    categories=data?selectionCategories(data):null;
    trigger.disabled=!categories;
    paint();
    describe();
  }
  menu.addEventListener('toggle', () => {
    if (menu.matches(':popover-open')) search.focus({preventScroll:true});
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target === search) event.preventDefault();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    menu.hidePopover();
    trigger.focus({preventScroll:true});
  });
  search.addEventListener('input', filter);
  function repaint(control) {
    const top=options.scrollTop;
    paint();
    options.scrollTop=top;
    const next=list.querySelector(control);
    next?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest'});
  }
  menu.addEventListener('click', event=>{
    const key=event.target.closest('[data-category-branch]')?.dataset.categoryBranch;
    if(!key||!categories)return;
    categories.toggle(key);
    repaint(`[data-category-branch="${key}"]`);
  });
  menu.addEventListener('change', ({target})=>{
    const key=target.dataset.categoryKey;
    if(!key||!categories)return;
    categories.select(key,target.checked);
    search.value='';
    describe();
    repaint(`[data-category-key="${key}"]`);
  });
  form.addEventListener('change', ({target})=>{
    if (target.name === 'country') site(target.value);
  });
  form.addEventListener('reset', ()=>site('TH'));
  describe();
  return {filter:()=>categories?.filter()??null};
}

// The page shell reuses the host when navigating. Keep listeners on the disposable form only.
const mounted = new WeakSet();
export function mountSelection(host,sample=null) {
  const form = host.matches('[data-selection-form]') ? host : host.querySelector('[data-selection-form]');
  if (!form || mounted.has(form)) return;
  mounted.add(form);
  const status = form.querySelector('[data-selection-status]');
  const categories=bindCategories(form);
  const buttons = form.querySelectorAll('[data-selection-sort]:enabled');
  function applySort(key, descending) {
    for (const button of form.querySelectorAll('[data-selection-sort]')) {
      const active = button.dataset.selectionSort === key;
      const heading = button.closest('th');
      if (active) heading.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else heading.removeAttribute('aria-sort');
      button.querySelector('span').textContent = button.dataset.selectionSort==='growth' ? '↓' : active ? descending ? '↓' : '↑' : '↕';
    }
  }
  if(sample)return mountSelectionList(form,categories,applySort,sample);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      applySort(button.dataset.selectionSort, button.closest('th').getAttribute('aria-sort') !== 'descending');
    });
  }
  form.addEventListener('change', ({target})=>{
    if(target.name==='whiteLabel'&&target.checked)applySort('growth',true);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    status.textContent = '选品榜尚未接入，未发送查询。可前往极光截流选品查看。';
  });
  form.addEventListener('reset', () => {
    applySort('sales', true);
    status.textContent = pending;
  });
}
