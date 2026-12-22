// The merchant's native ranking toolbar stays on the authorized seller page.
import {mountSampleRanking} from './selection-sample.js';

export function domesticImage(value) {
  if(typeof value!=='string')return '';
  const raw=value.trim();
  if(!/^https?:\/\/[^/?#\\\s]/i.test(raw)||/[\u0000-\u001f\\\u007f]/.test(raw))return '';
  try {
    const image=new URL(raw);
    if(!image.hostname||image.username||image.password||!['http:','https:'].includes(image.protocol))return '';
    return image.href;
  } catch {return '';}
}

export function domesticUrl(value) {
  const image=domesticImage(value);
  if(!image)return '';
  const url=new URL('https://aibuy.1688.com/landingpage');
  url.searchParams.set('bizType','cbu');
  url.searchParams.set('customerId','cbu');
  url.searchParams.set('outImageAddress',image);
  return url.href;
}

export function rankingPanel() {
  return `<div class="secondary-workspace pending-workspace ranking-panel" data-ranking-panel>
    <div class="ranking-panel-head">
      <span role="status">正在读取店铺地区…</span>
    </div>
    <div class="ranking-panel-body"></div>
  </div>`;
}

export function mountRankingPanel(host,region) {
  if(!host||region===null)return;
  return mountSampleRanking(host,region);
}

export function domesticThumbnail(image,title,preview,esc) {
  const url=domesticImage(image);
  if(!url)return preview;
  return `<div class="domestic-thumbnail">${preview}
    <button type="button" class="domestic-trigger" data-action="domestic-match" data-image="${esc(url)}"
      data-title="${esc(title||'')}" aria-haspopup="dialog" aria-label="查找${esc(title||'当前商品')}的国内同款">国内同款</button>
  </div>`;
}

export function openDomesticMatch(image,title,trigger) {
  const src=domesticUrl(image);
  if(!src||!trigger?.isConnected||document.querySelector('dialog[open]'))return;
  title=typeof title==='string'?title.trim():'';
  const dialog=document.createElement('dialog');
  dialog.className='domestic-drawer';
  dialog.setAttribute('aria-label','国内同款');
  dialog.innerHTML=`<header><h2>国内同款</h2><span></span>
    <button type="button" autofocus aria-label="关闭国内同款">关闭</button></header>`;
  dialog.querySelector('span').textContent=title||'';
  const frame=document.createElement('iframe');
  frame.title=(title?title+' - ':'')+'1688 国内同款';
  frame.loading='lazy';
  frame.allow='clipboard-read; clipboard-write; fullscreen';
  frame.referrerPolicy='no-referrer-when-downgrade';
  frame.setAttribute('credentialless','');
  frame.src=src;
  dialog.append(frame);
  dialog.querySelector('button').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(trigger.isConnected)trigger.focus({preventScroll:true});
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
}
