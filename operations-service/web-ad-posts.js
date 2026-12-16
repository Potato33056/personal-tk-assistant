import {operationsEscape as e} from '../src/operations-ui.js';
import {pageUrl} from './web-filters.js';
import {table,when} from './web-table.js';
import {isPublishedId,matchesVideo,checkLinks} from './web-ad-studio-model.js';

const modes={direct:'直接发布',inbox:'草稿箱'};
const states={inbox:'已到草稿箱',published:'已发布',failed:'没发成',sending:'正在传'};
const known=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
export function historyRows(data,accounts,available=[]){
  const bad=()=>{throw new Error('无法核对本机发布记录。');};
  if(data?.sample!==true||!Array.isArray(data.rows))bad();
  const ids=new Set(),keys=new Set();
  return data.rows.map(r=>{
    const detached=r?.disconnected===true;
    const profile=detached?{displayName:'已断开的模拟账号'}:accounts.find(a=>a.key===r?.owner&&!a.reconnect);
    if(detached&&(!available.some(a=>a.key===r.owner)||accounts.some(a=>a.key===r.owner)||r.author!==null||r.eligible))bad();
    if(!profile||(!detached&&r.author!=='@'+profile.username)||typeof r.title!=='string'||!r.key||keys.has(r.key)||
       !known(states,r.status)||!known(modes,r.mode)||typeof r.eligible!=='boolean'||
       !Number.isSafeInteger(r.publishedAt)||r.publishedAt<0||r.publishedAt>8640000000000000||
       (r.id!==null&&(!isPublishedId(r.id)||ids.has(r.id))))bad();
    keys.add(r.key);if(r.id)ids.add(r.id);
    const link=r.eligible&&r.mode==='direct'&&r.status==='published'&&isPublishedId(r.id)?pageUrl('ads',{hang:r.id}):null;
    return {profile,r,link};
  });
}

export async function loadPostHistory({root,request,rows,expired,available}){
  const section=document.createElement('section');
  section.className='ops-panel pub-times';
  section.setAttribute('data-published','');
  root.append(section);
  section.innerHTML='<p role="status">正在读取本机发布记录…</p>';
  try{
    const data=await request('publishing/records');
    if(!section.isConnected)return;
    const entries=historyRows(data,rows,available);
    const body=entries.map(({profile,r,link})=>`<tr data-post="${e(r.key)}">
      <td class="pub-wrap">${e(r.title)}</td><td class="pub-wrap">${e(profile.displayName)}<small>${e(r.author||'')}</small></td>
      <td>${states[r.status]}</td><td>${modes[r.mode]}</td><td>${e(when(r.publishedAt))}</td>
      <td>${link?`<a href="${e(link)}" aria-label="拿去投广告 · ${e(r.title)}">拿去投广告</a>`:'—'}</td></tr>`);
    section.innerHTML=`<h3>发布记录</h3><p>本机样例 · 已发布且有挂车权限的视频可转到新建计划。打开计划不会投放。</p>
      ${table(['视频','账号','状态','发法','时间','操作'],body,'模拟发布记录','pub-table')}`;
  }catch(error){
    if(!section.isConnected)return;
    if(error.status===401)return expired();
    section.innerHTML='<p role="alert">暂时未能读取发布记录。</p><button type="button">重试</button>';
    section.querySelector('button').onclick=()=>{section.remove();void loadPostHistory({root,request,rows,expired,available});};
  }
}

const mark=b=>b?' checked':'';
const deny=b=>b?' disabled':'';
const button=title=>`<button type="button" class="primary" data-white-done>${title}</button>`;
export function whitePicker({dialog,draw,warn,store,row,initial='',onDone,onCancel}){
  const at=q=>dialog.querySelector(q);
  const scope=row.scope==='some'?row.products:[];
  const picked=new Map(row.links.map(v=>[v.video,v.product]));
  let product,filter='',query=initial;
  const links=()=>[...picked].map(([video,product])=>({video,product}));
  const name=id=>store.products.find(p=>p.id===id)?.name??id;
  const allowed=p=>!p.blocked&&(row.scope==='all'||scope.includes(p.id));
  const rows=()=>store.white.filter(v=>matchesVideo(v,query));
  const reason=v=>v.denied.includes(product)?'不能挂这个商品':picked.has(v.id)&&picked.get(v.id)!==product?'已选挂 '+name(picked.get(v.id)):'';
  const eligible=()=>rows().filter(v=>!reason(v));
  const adjust=(id,set)=>set?picked.set(id,product):picked.delete(id);
  const finish=()=>{
    const result=links();
    const message=checkLinks(result,store,scope,row.videos);
    if(message)return warn(message);
    if(row.scope==='some'&&result.length&&!scope.length)return warn('请先指定要推广的商品。');
    onDone(result);
  };
  function paintGoods(){
    const items=store.products.filter(p=>p.name.toLowerCase().includes(filter)||p.id.includes(filter));
    const body=items.map(p=>`<tr><td>${e(p.name)}<small>${e(p.id)}</small></td><td>${e(p.sold??'—')}</td>
      <td>${allowed(p)?`<button type="button" data-white-item="${p.id}">选这个</button>`:e(p.blocked||'不在指定商品中')}</td></tr>`);
    at('[data-white-list]').innerHTML=items.length?table(['要挂的商品','已售','选择'],body,'要挂的商品'):'<p>没有找到商品。</p>';
    for(const b of dialog.querySelectorAll('[data-white-item]'))b.onclick=()=>{product=b.dataset.whiteItem;render();};
  }
  function paintVideos(){
    const candidates=eligible();
    const head=`<label><input type="checkbox" data-white-all${deny(!candidates.length)}${mark(candidates.length&&candidates.every(v=>picked.get(v.id)===product))}>本页可挂视频</label>`;
    const body=rows().map(v=>`<tr><td><label><input type="checkbox" data-white-video="${v.id}"${deny(reason(v))}${mark(picked.get(v.id)===product)}>
      <span>${e(v.title)}<small>${e(v.author)} · ${e(v.id)}</small></span></label></td>
      <td>${e(reason(v)||name(product))}</td></tr>`);
    at('[data-white-list]').innerHTML=body.length?table([head,'商品'],body,'能挂这个商品的视频','studio-videos'):
      '<p>未找到匹配的视频。请核对所选广告户和视频授权。</p>';
    const all=at('[data-white-all]');
    if(all)all.onchange=()=>{for(const v of candidates)adjust(v.id,all.checked);paintVideos();};
    for(const box of dialog.querySelectorAll('[data-white-video]'))box.onchange=()=>{adjust(box.dataset.whiteVideo,box.checked);paintVideos();};
    at('[data-white-total]').textContent='已选白号视频 '+picked.size+' 条 · 和手选视频共 '+(picked.size+row.videos.length)+' / 50 条';
  }
  function render(){
    const caption=product?`<div class="ad-wrap"><b>挂商品 · ${e(name(product))}</b><button type="button" data-white-switch>换商品</button></div>`:
      '<p>先选要挂的商品，再勾白号视频。已选的视频保留，换商品后可继续勾选其他视频。</p>';
    const placeholder=product?'搜标题，或粘贴视频链接':'搜商品名或商品 ID';
    draw(`<h3>选白号视频（挂车） · ${e(store.name)}</h3>${caption}
      <input type="search" aria-label="${placeholder}" placeholder="${placeholder}" data-white-query value="${e(product?query:filter)}">
      <div data-white-list></div><small data-white-total></small>`,
      '<button type="button" data-white-cancel>取消</button>'+button('确定'));
    at('[data-white-query]').oninput=({target})=>{
      if(product){query=target.value;paintVideos();}else{filter=target.value.trim().toLowerCase();paintGoods();}
    };
    at('[data-white-cancel]').onclick=onCancel;
    at('[data-white-done]').onclick=finish;
    if(product){
      at('[data-white-switch]').onclick=()=>{product='';query='';render();};
      paintVideos();
    }else paintGoods();
  }
  render();
}
