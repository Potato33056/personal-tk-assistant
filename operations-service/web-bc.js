import {operationsEscape as e} from '../src/operations-ui.js';
import {table} from './web-table.js';
import {pageUrl} from './web-filters.js';
import {metricText} from './web-ad-model.js';
import {adAccess,adStatuses,availableLinks,bcRoles,bcTabs,linksForVideo,mediaRoles,readCenter} from './web-bc-model.js';

const role=(map,key)=>Object.hasOwn(map,key)?map[key]:'—';
const name=(data,id)=>data.advertisers.find(a=>a.id===id)?.name||'—';
const labels=(items,empty)=>items===null?'—':items.length?items.map(x=>e(x)).join('、'):empty;
const money=(v,currency)=>e(metricText('cost',v,currency));
function ads(data) {
  if(!data.advertisers.length)return '<p>暂无可查看的广告户。</p>';
  const rows=data.advertisers.map(a=>{
    const status=role(adStatuses,a.status);
    const action=a.connected?`<a data-bc-plan="${a.id}" href="${e(pageUrl('ads',{advertiser:a.id}))}">看计划</a>`:
      `<small>还没连</small><a href="${pageUrl('ads')}">去连接</a>`;
    return `<tr data-bc-ad="${a.id}"><td><b>${e(a.name)}</b><small>${a.id}${status==='—'?'':' · '+status}</small></td>
      <td>${role(bcRoles,a.role)}</td><td>${money(a.balance,a.currency)}</td><td>${money(a.spend7d,a.currency)}</td>
      <td class="bc-names">${labels(a.stores,'还没有')}</td><td>${action}</td></tr>`;
  });
  return `<p>模拟余额和近 7 天花费按广告户币种显示。未读到的数据用 — 表示。</p>`+
    table(['广告户','你的权限','可用余额','近 7 天花费','能建 GMV Max 的店','操作'],rows,'商务中心广告户','bc-ads');
}
function accounts(data) {
  const rows=data.accounts.map(account=>{
    const can=linksForVideo(account,data);
    const items=account.advertiserIds?.map(id=>name(data,id))??null;
    const actions=availableLinks(account,data);
    const label=can.length?'<span class="bc-eligible">能挂车</span>':'';
    const button=actions.length?`<button type="button" data-bc-link="${account.id}">绑到广告户</button>`:'';
    return `<tr data-bc-account="${account.id}">
      <td><b>${e(account.name)}</b> ${label}</td><td class="bc-names">${labels(account.roles.map(key=>role(mediaRoles,key)),'—')}</td>
      <td class="bc-names">${labels(items,'还没绑')}</td><td>${button||'—'}</td></tr>`;
  });
  return `<div class="web-between"><p>有现有视频授权，且已绑定本中心连接的广告户，才显示“能挂车”。</p>
    ${data.isAdmin?'<button type="button" disabled>授权新号</button>':''}</div>
    <p>${data.isAdmin?'扫码授权待接入。仅能预览本机可选的广告户，不会更改绑定。':'需要商务中心管理员授权新号或绑定广告户。'}</p>
    ${rows.length?table(['TikTok 号','号主给了','绑的广告户','操作'],rows,'商务中心 TikTok 号','bc-users'):'<p>商务中心还没有 TikTok 号。</p>'}`;
}
function shops(data) {
  const rows=data.shops.map(s=>{
    const relation=s.relation==='owner'?'店主':s.relation==='partner'?'合作伙伴'+(s.ownerName?'（店主为'+e(s.ownerName)+'）':''):'—';
    const granted=!s.exclusiveKnown?'—':s.exclusive?e(name(data,s.exclusive)):'还没授权';
    return `<tr data-bc-shop="${e(s.id)}"><td><b>${e(s.name)}</b></td><td class="bc-names">${relation}</td>
      <td>${role(adAccess,s.role)}</td><td>${granted}</td></tr>`;
  });
  return `<p>每家店只可独占授权给一个广告户建 GMV Max 计划。店铺关系在这里仅供查看。</p>`+
    (rows.length?table(['店铺','这个商务中心是','你能做','GMV Max 授权给'],rows,'商务中心店铺','bc-shops'):'<p>该商务中心还没有店铺。</p>');
}

export function centerPanel(data,tab) {
  const options=data.centers.map(c=>`<option value="${e(c.id)}"${c.id===data.id?' selected':''}>${e(c.name)} · ${c.count} 个广告户</option>`);
  const tabs=Object.entries(bcTabs).map(([id,title])=>`<button type="button" data-bc-tab="${id}" aria-pressed="${id===tab}">${title} ${data[id].length}</button>`);
  return `<div class="web-between">
    <div class="ad-wrap"><select aria-label="选择商务中心" name="bc">${options.join('')}</select>
    <span>你是这个商务中心的${data.isAdmin?'管理员':'成员'}</span></div>
    <button type="button" data-center-refresh>刷新</button></div>
    <div class="ad-wrap" role="group" aria-label="切换页签">${tabs.join('')}</div>
    <section class="ops-panel ad-section" data-center-detail="${tab}">${{advertisers:ads,accounts,shops}[tab](data)}</section>`;
}

function preview(root,button,account,data,openDialog) {
  const options=availableLinks(account,data);
  if(!options.length)return;
  const choices=options.map(a=>`<label><input type="checkbox" value="${a.id}"${options.length===1?' checked':''}>${e(a.name)} · ${a.id}</label>`);
  const d=openDialog(root,button,'把 '+account.name+' 绑到广告户',
    `<p>本机预览 · 只列出当前商务中心已连接且尚未绑定的广告户。</p>
      <div class="bc-options">${choices.join('')}</div><p>绑定待接入，不会向平台提交。</p>`,'bc-link');
  const footer=document.createElement('footer');
  footer.innerHTML='<span role="status"></span><button type="button" data-close>取消</button><button type="button" disabled>绑定</button>';
  d.append(footer);
  const update=()=>{footer.querySelector('span').textContent='已选 '+d.querySelectorAll('input:checked').length+' 个广告户';};
  d.addEventListener('change',update);
  update();
}

export async function mountCenters(root,state,{request,expired,openDialog}) {
  const s=state.business??={center:'',tab:'advertisers'};
  const abort=new AbortController();
  let version=0,data;
  const intro='<p>本机模拟 · 只显示当前商务中心的关系，未连接 TikTok。</p>';
  state.dispose=()=>{version++;abort.abort();};
  const live=()=>root.isConnected&&!abort.signal.aborted;
  const paint=()=>{root.innerHTML=intro+centerPanel(data,s.tab);};
  async function load(center,focus=''){
    const cycle=++version;
    root.setAttribute('aria-busy','true');
    if(!data)root.innerHTML=intro+'<p role="status">正在读取商务中心…</p>';
    else{
      const body=root.querySelector('[data-center-detail]');
      if(body)body.innerHTML='<p role="status">正在读取商务中心…</p>';
      for(const b of root.querySelectorAll('[data-bc-tab]'))b.disabled=true;
    }
    try{
      const result=await request('advertising/center',{center});
      if(cycle!==version||!live())return;
      data=readCenter(result,center);
      s.center=data.id;paint();
      if(focus)root.querySelector(focus)?.focus({preventScroll:true});
    }catch(error){
      if(cycle!==version||!live())return;
      if(error.status===401)return expired();
      data=null;
      root.innerHTML=intro+`<div class="ad-wrap"><p class="ad-error" role="alert">${e(error.message)}</p>
        <button type="button" data-center-retry>重试</button></div>`;
    }finally{if(cycle===version)root.removeAttribute('aria-busy');}
  }
  root.addEventListener('change',({target})=>{
    if(target.name==='bc'){
      s.center=target.value;
      void load(s.center,'[name=bc]');
    }
  },{signal:abort.signal});
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b||b.disabled)return;
    if(b.hasAttribute('data-center-refresh')||b.hasAttribute('data-center-retry'))return void load(s.center,'[data-center-refresh]');
    if(!data||root.hasAttribute('aria-busy'))return;
    const {bcTab,bcLink}=b.dataset;
    if(Object.hasOwn(bcTabs,bcTab)){
      s.tab=bcTab;paint();
      root.querySelector('[data-bc-tab="'+bcTab+'"]').focus({preventScroll:true});
    }
    const target=data.accounts.find(a=>a.id===bcLink);
    if(target)preview(root,b,target,data,openDialog);
  },{signal:abort.signal});
  await load(s.center);
}
