// Aurora v3.3.2 public export tools (2clbN, 6YRb6, fWSaW, lKgjT).
// This store is scoped to its public site and does not use the order or ERP databases.
const tiktokCardLinks='a.P2-Regular';
const sheinCards='.product-card.product-list__item, .j-expose__product-item.product-card';
const headers=['商品ID','商品标题','商品链接','商品主图','价格','价格(无小数点)','销量','导出时间'];
const columns=['productId','title','link','mainImage','fullPrice','priceNumber','sold'];
const inner=element=>element?.innerText?.trim()??'';
const soldAmount=(value,isShein)=>{
  const match=isShein?value.toLowerCase().replace(/\s+/g,'').match(/([\d,.]+)(k|w|万)?\+?/):
    value.trim().match(/([\d.]+)\s*([KM]?)/i);
  if(!match)return 0;
  const number=isShein?Number(match[1].replaceAll(',','')):parseFloat(match[1]);
  const factor=({k:1000,m:1000000,w:10000,'万':10000})[match[2]?.toLowerCase()]??1;
  return Math.round(number*factor)||0;
};
function sheinUrl(value,location){
  return value?.startsWith('//')?location.protocol+value:value?.startsWith('/')?location.origin+value:value||'';
}

export function readPublicExportCards(document,{shein=false,now=Date.now()}={}){
  const records=new Map();
  if(shein){
    for(const card of document.querySelectorAll(sheinCards)){
      const anchor=card.querySelector('a[data-id][data-title]')||card.querySelector('a.goods-title-link')||card.querySelector('a.S-product-card__img-container');
      const picture=card.querySelector('img.crop-image-container__img')||card.querySelector('img');
      const link=sheinUrl(anchor?.href,document.location),productId=card.querySelector('a[data-id]')?.dataset.id||link.match(/-p-(\d+)\.html/i)?.[1];
      if(!link||!productId||records.has(productId))continue;
      const priceNumber=inner(card.querySelector('.product-item__camecase-wrap span'))||inner(card.querySelector('.normal-price-ctn__sale-price span'))||anchor.dataset.price||'';
      records.set(productId,{productId,link,title:anchor.dataset.title||anchor.getAttribute('aria-label')||inner(anchor)||card.getAttribute('aria-label')||'',
        mainImage:sheinUrl(picture?.src||picture?.dataset.src||picture?.closest('.crop-image-container')?.dataset.beforeCropSrc,document.location),
        fullPrice:anchor.dataset.price||priceNumber,priceNumber,sold:soldAmount(anchor.dataset.salesLabel||inner(card.querySelector('.product-card__sales-label')),true),gatherTime:now});
    }
  }else{
    for(const anchor of document.querySelectorAll(tiktokCardLinks)){
      const card=anchor.closest('.flex-grow-0.h-auto'),link=card?.querySelector('a')?.href,productId=link?.split('/').at(-1);
      if(!productId||records.has(productId))continue;
      records.set(productId,{productId,link,title:inner(card.querySelector('h3')),mainImage:card.querySelector('img')?.src||'',
        fullPrice:inner(card.querySelector('.SmallText1-Semibold')),priceNumber:inner(card.querySelector('.H2-Semibold')),
        sold:soldAmount(card.querySelector('span[class^="P3-Regular"]')?.textContent||'',false),gatherTime:now});
    }
  }
  return [...records.values()];
}

export function publicExportCsv(rows,now=new Date()){
  const date=now.toLocaleString(),field=value=>'"'+String(value??'').replaceAll('"','""')+'"';
  return [headers,...rows.map(row=>[...columns.map(key=>row[key]??''),date])].map(row=>row.map(field).join(',')).join('\n');
}

function publicExportDatabase(indexedDB){
  let opening;
  async function request(stores,mode,operation){
    opening??=new Promise((resolve,reject)=>{
      const open=indexedDB.open('xinggui-public-export-products',1);
      open.onupgradeneeded=()=>{
        open.result.createObjectStore('products',{keyPath:'productId'});
        open.result.createObjectStore('settings');
      };
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    const db=await opening;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode),result=operation(tx);
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  const products=(mode,fn)=>request('products',mode,tx=>fn(tx.objectStore('products')));
  const settings=(mode,fn)=>request('settings',mode,tx=>fn(tx.objectStore('settings')));
  return {
    list:()=>products('readonly',store=>store.getAll()),
    count:()=>products('readonly',store=>store.count()),
    save:rows=>products('readwrite',store=>{for(const row of rows)store.put(row);}),
    clear:()=>products('readwrite',store=>store.clear()),
    read:key=>settings('readonly',store=>store.get(key)),
    write:(key,value)=>settings('readwrite',store=>store.put(value,key)),
    exported:count=>settings('readwrite',store=>{
      const previous=store.get('exported');
      previous.onsuccess=()=>store.put((previous.result||0)+count,'exported');
    })
  };
}

function nextTikTokCards(document){
  return [...document.querySelectorAll('.flex.w-full button.Headline-Semibold')].find(button=>['查看更多','View more'].includes(inner(button)))||
    document.querySelector('.sui-pagination__next');
}
async function waitForCards(document,before,signal){
  const start=Date.now();
  while(!signal.aborted&&Date.now()-start<30000){
    const rows=readPublicExportCards(document);
    const exhausted=[...document.querySelectorAll('.P4-Semibold.text-color-UIText1')].some(node=>inner(node).includes('No more'));
    if(exhausted||rows.map(row=>row.productId).join('|')!==before)return {rows,exhausted};
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  return null;
}

export async function gatherPublicProducts(document,limit,signal,{onPage=()=>{}}={}){
  const shein=/(^|\.)shein\./i.test(document.location.hostname);
  let rows=readPublicExportCards(document,{shein});
  if(!shein){
    while(!signal.aborted&&rows.length<limit){
      const next=nextTikTokCards(document);
      if(!next||next.disabled||next.getAttribute('aria-disabled')==='true')break;
      const before=rows.map(row=>row.productId).join('|');
      next.click();onPage(rows.length);
      const update=await waitForCards(document,before,signal);
      if(!update)break;
      rows=update.rows;
      if(update.exhausted)break;
    }
  }
  return rows.slice(0,limit);
}

export async function mountPublicExportTools(host,{gatherLabel,status,isCurrent=()=>host.isConnected}){
  const document=host.ownerDocument,window=document.defaultView,db=publicExportDatabase(window.indexedDB);
  let busy=false,run=null;
  host.innerHTML=`<label>采集上限 <input name="limit" type="number" min="1" step="1" value="200"></label>
    <button type="button" data-public-gather></button>
    <details><summary>导出筛选</summary><label>价格最小 <input name="min" type="number" step="any"></label>
    <label>价格最大 <input name="max" type="number" step="any"></label>
    <label>导出数量 <input name="output" type="number" min="1" step="1"></label></details>
    <button type="button" data-public-export>导出数据</button>
    <button type="button" data-public-clear>清空</button>`;
  const button=host.querySelector('[data-public-gather]'),exportButton=host.querySelector('[data-public-export]'),clearButton=host.querySelector('[data-public-clear]');
  const input=name=>host.querySelector(`[name="${name}"]`);
  async function update(message=''){
    const [count,exported]=await Promise.all([db.count(),db.read('exported')]);
    if(!isCurrent())return;
    button.textContent=run?'停止采集':gatherLabel;
    button.disabled=busy&&!run;exportButton.disabled=clearButton.disabled=busy||!count;
    status.textContent=`本地 ${count} 件 · 已导出 ${exported??0} 件${message?' · '+message:''}`;
  }
  async function perform(operation){
    if(busy||!isCurrent())return;
    busy=true;let message='';
    try{await update();message=await operation();}
    catch(error){message=error.message;}
    finally{busy=false;run=null;await update(message);}
  }
  button.addEventListener('click',()=>{
    if(run){run.abort();return;}
    if(!input('limit').reportValidity()||!input('limit').value)return;
    void perform(async()=>{
      run=new AbortController();const limit=Number(input('limit').value);
      await db.write('limit',limit);await update();
      const rows=await gatherPublicProducts(document,limit,run.signal,{onPage:count=>{
        if(isCurrent())status.textContent=`自动翻页（${count}/${limit}）`;
      }});
      if(!isCurrent())return '';
      if(!rows.length)return '未找到可采集的商品数据';
      await db.save(rows);
      return `已采集并存储 ${rows.length} 条商品数据`;
    });
  });
  clearButton.addEventListener('click',()=>void perform(async()=>{
    const count=await db.count();
    if(count&&window.confirm(`确定要清空本地存储的 ${count} 条数据吗？`)){await db.clear();return '本地数据已清除';}
    return '';
  }));
  exportButton.addEventListener('click',()=>void perform(async()=>{
    const min=input('min').value,max=input('max').value,limit=parseInt(input('output').value,10),date=new Date();
    const filtered=(await db.list()).filter(row=>{
      const price=parseFloat(row.priceNumber||'0');
      return (!min||!(price<Number(min)))&&(!max||!(price>Number(max)));
    });
    const rows=limit>0?filtered.slice(0,limit):filtered;
    if(!rows.length)return '筛选后无符合条件的商品';
    const timestamp=date.toISOString().replace(/[:.]/g,'-').slice(0,19);
    for(let start=0;start<rows.length;start+=5000){
      const url=URL.createObjectURL(new Blob([publicExportCsv(rows.slice(start,start+5000),date)],{type:'text/csv;charset=utf-8;'}));
      const link=document.createElement('a');
      link.href=url;link.download=`products-normal-${rows.length>5000?'part'+(start/5000+1)+'-':''}${timestamp}.csv`;
      document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
    }
    await db.exported(rows.length);
    const count=await db.count();
    if(count&&isCurrent()&&window.confirm(`导出完成！是否删除本地已存储的 ${count} 条数据？`))await db.clear();
    return `成功导出 ${rows.length} 条商品数据`;
  }));
  input('limit').value=await db.read('limit')??200;
  await update();
  return {dispose(){run?.abort();}};
}
