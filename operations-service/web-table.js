import {operationsEscape as e} from '../src/operations-ui.js';
import {operationsTimestamp} from '../src/operations-model.js';
import {regionName, shopName, officialName, shopCode} from './web-filters.js';

const chinaTime = new Intl.DateTimeFormat('zh-CN', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit',
  day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
export function when(value) {
  const stamp = operationsTimestamp(value);
  return stamp && Number.isFinite(new Date(stamp).getTime()) ? chinaTime.format(stamp).replaceAll('/','-') : '—';
}
export const label = shop => shopName(shop)+' · '+(shop.region || '—');
export function shopButton(shop) {
  return `<button type="button" aria-haspopup="dialog" data-ops-shop="${e(shop.key)}">${e(label(shop))}</button>`;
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
  return `<select name="shop" aria-label="按店铺筛选"><option value="">全部店铺</option>${items.map(([key,text])=>
    `<option value="${e(key)}" ${key===selected?'selected':''}>${e(text)}</option>`).join('')}</select>`;
}
