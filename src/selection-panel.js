// v3.3.2 SelectionCollectionEmbed and DomesticMatchDrawer. Only the region
// is sent to the ranking page. This is not the seller's native ranking tool.
import {mountSampleRanking} from './selection-sample.js';
const rankingOrigin='https://vi.91jiguang.com';

export function rankingUrl(region) {
  const country=String(region||'').trim().replace(/^LOCAL-/i,'').toUpperCase();
  const url=new URL('/embed/tiktok-selection',rankingOrigin);
  url.searchParams.set('country',/^[A-Z]{2}$/.test(country)?country:'TH');
  url.searchParams.set('scroll','inner');
  return url.href;
}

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

export function rankingMessage(event,frameWindow) {
  if(!frameWindow||event.origin!==rankingOrigin||event.source!==frameWindow)return null;
  const data=event.data;
  if(!data||typeof data!=='object'||data.source!=='jg-embed')return null;
  if(data.type==='resize'){
    const height=['number','string'].includes(typeof data.height)?Number(data.height):0;
    return Number.isFinite(height)&&height>0?{type:'loaded'}:null;
  }
  // The original account and billing channels are deliberately not connected.
  if(data.type!=='openDomesticMatch')return null;
  const image=domesticImage(data.imageUrl);
  if(!image)return null;
  return {type:'match',image,title:typeof data.title==='string'?data.title.trim():''};
}

export function rankingPanel(page,esc) {
  return `<div class="secondary-workspace pending-workspace ranking-panel" data-ranking-panel>
    <div class="ranking-panel-head">
      <span role="status">正在读取店铺地区…</span>
      <a href="${esc(page.fallbackUrl)}" target="_blank" rel="noopener noreferrer">${esc(page.fallbackLabel)}</a>
    </div>
    <div class="ranking-panel-body"></div>
  </div>`;
}

export function mountRankingPanel(host,region,openMatch) {
  if(!host||region===null)return;
  const url=rankingUrl(region);
  const standard=()=>mountOriginal(host,url,openMatch);
  if(globalThis.chrome?.runtime?.id)return mountSampleRanking(host,new URL(url),standard);
  return standard();
}

function mountOriginal(host,url,openMatch){
  const status=host.querySelector('[role=status]');
  const frame=document.createElement('iframe');
  frame.src=url;
  frame.title='销量榜单';
  frame.allow='clipboard-write';
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('credentialless','');
  const country=new URL(frame.src).searchParams.get('country');
  const scope=country+' · 榜单由原网站提供，星轨不传递账号凭据。';
  status.textContent='正在加载销量榜单 · '+scope;
  let finished=false;
  const receive=event=>{
    if(finished||!host.isConnected||!frame.isConnected)return;
    const message=rankingMessage(event,frame.contentWindow);
    if(message?.type==='loaded'){
      clearTimeout(timer);
      status.textContent=scope;
    }
    if(message?.type==='match')openMatch(message.image,message.title,frame);
  };
  const dispose=()=>{
    finished=true;
    clearTimeout(timer);
    window.removeEventListener('message',receive);
    frame.removeEventListener('error',failed);
    frame.remove();
  };
  const failed=()=>{
    if(finished)return;
    dispose();
    if(!host.isConnected)return;
    status.setAttribute('role','alert');
    status.textContent='销量榜单在当前浏览器加载失败，请在新标签页查看。';
  };
  const timer=setTimeout(failed,15000);
  frame.addEventListener('error',failed);
  window.addEventListener('message',receive);
  host.querySelector('.ranking-panel-body').append(frame);
  return dispose;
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
