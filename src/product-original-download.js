import {assertMerchantProductMediaScope,productMediaUrl} from './product-media.js';
import {StoreZipWriter} from './store-zip.js';

const escapeText=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sanitize=value=>String(value||'').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'_').replace(/\s+/g,' ').replace(/^\.+|[. ]+$/g,'').trim().slice(0,60)||'规格图';
const rowNumber=value=>String(value).padStart(2,'0');

export function productOriginalFiles(detail){
  if(!/^\d+$/.test(detail.productId))throw new Error('商品 ID 无效。');
  const seen=new Set(),counts={main:0,sale:0};
  return detail.images.filter(image=>image.source==='main'||image.source==='sale')
    .sort((a,b)=>Number(b.source==='main')-Number(a.source==='main'))
    .flatMap(image=>{
      const url=productMediaUrl(image.url);
      if(!url||seen.has(url))return [];
      seen.add(url);
      const sale=image.source==='sale';
      const number=rowNumber(++counts[image.source]);
      const stem=sale?'SKU图/规格_'+number+'_'+sanitize(image.label):'商品主图/主图_'+number;
      return [{url,stem:detail.productId+'/'+stem,source:image.source,status:'待下载'}];
    });
}

function imageFormat(bytes){
  const ascii=(index,length)=>String.fromCharCode(...bytes.subarray(index,index+length));
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';
  if(bytes[0]===137&&ascii(1,7)==='PNG\r\n\x1a\n')return 'png';
  if(['GIF87a','GIF89a'].includes(ascii(0,6)))return 'gif';
  if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP')return 'webp';
  if(ascii(0,2)==='BM')return 'bmp';
  if(ascii(4,4)==='ftyp'){
    const brand=ascii(8,4);
    if(['avif','avis'].includes(brand))return 'avif';
    if(['heic','heix','hevc','hevx'].includes(brand))return 'heic';
  }
  return '';
}

export async function fetchProductOriginal(file,{signal,fetcher=fetch}={}){
  const url=productMediaUrl(file.url);
  if(!url)throw new Error('图片下载地址无效。');
  const deadline=AbortSignal.timeout(60000);
  const response=await fetcher(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:signal?AbortSignal.any([signal,deadline]):deadline});
  if(!response.ok)throw new Error(`图片下载失败（HTTP ${response.status}）。`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  const format=imageFormat(bytes);
  if(!format)throw new Error('下载内容无法识别为原图。');
  return {bytes,format};
}

async function workPool(items,concurrency,work,stopped){
  let index=0;
  await Promise.all(Array.from({length:Math.min(concurrency,items.length)},async()=>{
    while(!stopped()&&index<items.length)await work(items[index++]);
  }));
}

export async function archiveProductOriginals(files,{signal,isCurrent,download,progress=()=>{},fetchImage=fetchProductOriginal,baseName}){
  let archive=new StoreZipWriter(),part=1,batch=[],sent=0;
  const stopped=()=>signal.aborted||!isCurrent();
  function savePart(last){
    if(!batch.length)return;
    try{
      const suffix=part===1&&last?'':'_'+rowNumber(part);
      download(archive.finish(),baseName+suffix+'.zip','application/zip');
      for(const file of batch)file.status='已交给浏览器保存';
      sent+=batch.length;
    }catch(error){
      for(const file of batch)Object.assign(file,{status:'下载失败',error:error.message});
    }
    archive=new StoreZipWriter();batch=[];part++;
  }
  await workPool(files.filter(file=>file.status!=='已交给浏览器保存'),4,async file=>{
    file.status='下载中';
    file.error='';
    try{
      const {bytes,format}=await fetchImage(file,{signal});
      if(stopped()){file.status='待下载';return;}
      const path=file.stem+'.'+format;
      if(!archive.fits(path,bytes.length))savePart(false);
      archive.add(path,bytes);
      batch.push(file);
      file.status='已打包';
    }catch(error){
      Object.assign(file,{status:stopped()?'待下载':'下载失败',error:stopped()?'':error.message});
    }finally{progress();}
  },stopped);
  if(isCurrent())savePart(true);
  else for(const file of batch)file.status='待下载';
  progress();
  return sent;
}

export function openProductOriginalDownload(dialog,{targets,total,expected,contextEpoch,readDetail,isCurrent,onBusy,download}){
  const listeners=new AbortController();
  const rows=targets.map(product=>({id:product.id,title:product.title,files:[],status:'loading',selected:true}));
  let controller,running=false,scopeFailed=false,started=false;
  const live=()=>!listeners.signal.aborted&&isCurrent();
  dialog.innerHTML=`<div class="modal-layout modal-layout--wide product-original-dialog"><div class="modal-head"><h2>下载商品原图</h2><button type="button" class="modal-close" aria-label="关闭" data-product-original="close"><span aria-hidden="true">×</span></button></div><div class="modal-body">
    ${total>targets.length?`<p role="status">单次最多获取 ${targets.length} 个商品，已按当前顺序选取前 ${targets.length} 个（共 ${total} 个）。</p>`:''}
    <div class="original-table-head" aria-hidden="true"><span>选择</span><span>商品</span><span>原图明细</span></div><ul data-original-products></ul><p role="status" class="notice" data-original-status></p><p role="alert" data-original-error></p></div>
    <div class="modal-foot"><button type="button" data-product-original="stop" hidden>取消剩余下载</button>
      <button type="button" class="primary" data-product-original="confirm">下载原图</button></div></div>`;
  const list=dialog.querySelector('[data-original-products]');
  const status=dialog.querySelector('[data-original-status]');
  const error=dialog.querySelector('[data-original-error]');
  const close=dialog.querySelector('[data-product-original="close"]');
  const button=dialog.querySelector('[data-product-original="confirm"]');
  const cancel=dialog.querySelector('[data-product-original="stop"]');
  const chosen=()=>rows.filter(row=>row.selected&&row.status==='ready').flatMap(row=>row.files);
  function render(includeRows=true){
    if(!live())return;
    if(includeRows)list.innerHTML=rows.map((row,index)=>{
      const main=row.files.filter(file=>file.source==='main').length;
      const failed=row.files.filter(file=>file.status==='下载失败');
      const label=row.status==='loading'?'正在读取商品图片…':row.status==='error'?row.error:`主图 ${main} 张 · SKU 图 ${row.files.length-main} 张`;
      return `<li class="original-download-row">
        <label class="check"><input type="checkbox" aria-label="${escapeText(row.title||row.id)}" data-product-original-select="${index}" ${running||started||row.status!=='ready'?'disabled':''} ${row.selected?'checked':''}>
        <span class="original-product-identity">${row.files[0]?.url?`<img src="${escapeText(row.files[0].url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}<span><strong>${escapeText(row.title||row.id)}</strong><small>ID: ${escapeText(row.id)}</small></span></span></label><span class="original-file-count"> · ${escapeText(label)}</span>
        ${row.status==='error'&&!running&&!started&&!scopeFailed?`<button type="button" data-product-original="retry-detail" data-row="${index}">重读商品详情</button>`:''}
        ${failed.length?`<ul>${failed.map(file=>`<li>${escapeText(file.stem.split('/').at(-1))} · ${escapeText(file.error)}</li>`).join('')}</ul>`:''}
      </li>`;
    }).join('');
    const files=chosen();
    const queued=files.filter(file=>file.status==='待下载'||file.status==='下载失败').length;
    const completed=files.filter(file=>file.status==='已交给浏览器保存').length;
    const packed=files.filter(file=>file.status==='已打包').length;
    const failed=files.filter(file=>file.status==='下载失败').length;
    status.textContent=running?`正在下载 · 已打包 ${packed+completed}/${files.length}`:
      `${files.length} 张图片 · 已交给浏览器保存 ${completed} 张${failed?' · 下载失败 '+failed+' 张':''}`;
    button.textContent=queued?(completed||failed?'重试未完成下载':`下载 ${queued} 张原图（ZIP）`):'下载原图';
    button.disabled=running||scopeFailed||!queued||rows.some(row=>row.status==='loading');
    close.disabled=running;
    cancel.hidden=!running;
  }
  async function readProduct(row){
    row.status='loading';
    render();
    try{
      const detail=await readDetail(row.id);
      if(!live())return;
      const files=productOriginalFiles(detail);
      if(!files.length)throw new Error('该商品没有可下载的主图或规格图。');
      Object.assign(row,{status:'ready',title:detail.productName||row.title,files});
    }catch(problem){
      if(!live())return;
      Object.assign(row,{status:'error',error:problem.message});
      if(problem.scopeChanged){scopeFailed=true;error.textContent=problem.message;}
    }
    render();
  }
  async function confirm(){
    if(button.disabled||!live())return;
    const files=chosen();
    const origins=[...new Set(files.filter(file=>file.status!=='已交给浏览器保存').map(file=>new URL(file.url).origin+'/*'))];
    controller=new AbortController();
    running=true;
    error.textContent='';
    onBusy?.(true);
    render();
    try{
      if(!await chrome.permissions.request({origins}))throw new Error('未授予商品图片地址的下载权限。');
      if(!live()||controller.signal.aborted)return;
      await assertMerchantProductMediaScope(expected,contextEpoch);
      if(!live()||controller.signal.aborted)return;
      started=true;
      const date=new Date();
      const stamp=[date.getFullYear(),rowNumber(date.getMonth()+1),rowNumber(date.getDate())].join('')+'_'+
        [date.getHours(),date.getMinutes(),date.getSeconds()].map(rowNumber).join('');
      await archiveProductOriginals(files,{signal:controller.signal,isCurrent:live,download,progress:()=>render(false),baseName:'商品原图_'+stamp});
    }catch(problem){
      if(live()){scopeFailed=problem.scopeChanged===true;error.textContent=problem.message;}
    }finally{
      running=false;
      onBusy?.(false);
      render();
    }
  }
  const listen={signal:listeners.signal};
  dialog.addEventListener('close',()=>{controller?.abort();listeners.abort();},listen);
  dialog.addEventListener('cancel',event=>{
    if(running){event.preventDefault();controller?.abort();}
  },listen);
  dialog.addEventListener('click',async event=>{
    const target=event.target.closest('[data-product-original]');
    switch(target?.dataset.productOriginal){
      case 'close':if(!running)dialog.close();break;
      case 'stop':controller?.abort();break;
      case 'retry-detail':if(!running&&!started&&!scopeFailed)await readProduct(rows[Number(target.dataset.row)]);break;
      case 'confirm':await confirm();break;
    }
  },listen);
  list.addEventListener('change',event=>{
    const row=rows[event.target.dataset.productOriginalSelect];
    if(row)row.selected=event.target.checked;
    render();
  },listen);
  render();
  if(!dialog.open)dialog.showModal();
  void workPool(rows,3,readProduct,()=>!live()||scopeFailed);
}
