import {operationsEscape as e} from '../src/operations-ui.js';
import {table} from './web-table.js';
import {metricText} from './web-ad-model.js';
import {editValue} from './web-ad-batch-model.js';
import {productIds,checkCampaign,hasChanges,newPlan,selectedPlan,planLimits} from './web-ad-studio-model.js';
import {videoPicker,creatorPanel} from './web-ad-videos.js';
import {whitePicker} from './web-ad-posts.js';

const checked=yes=>yes?' checked':'';
const off=yes=>yes?' disabled':'';
const option=(value,text,isCurrent)=>`<option value="${e(value)}"${isCurrent?' selected':''}>${e(text)}</option>`;
const radio=(name,value,text,row,deny=false)=>`<label><input type="radio" name="${name}" value="${value}"${checked(row[name]===value)}${off(deny)}>${text}</label>`;
const field=(row,key,label,deny=false)=>`<label>${e(label)} <input data-field="${key}" type="number" value="${e(row[key]??'')}" min="0" step="${key==='target'?'0.1':'0.01'}" inputmode="decimal"${off(deny)}></label>`;
const close='<button type="button" data-close>取消</button>';
const back='<button type="button" data-plan-back>返回修改</button>';
const next=(label,deny=false)=>`<button type="button" class="primary" data-plan-next${off(deny)}>${label}</button>`;
const scopeText=row=>row.scope==='all'?'所有商品':'指定商品';
const mediaText=row=>row.mode==='custom'?'手选 '+(row.videos.length+row.links.length)+' 条视频'+
  (row.links.length?'，其中白号 '+row.links.length+' 条':''):row.profiles.length?'自动选 · '+row.profiles.length+' 个账号':'只用商品图片';
function linked(row,store){
  if(!row.links.length||row.mode!=='custom')return '';
  return '<ul>'+row.links.map(pair=>{
    const title=store.white?.find(c=>c.id===pair.video)?.title;
    const name=store.products.find(p=>p.id===pair.product)?.name;
    return `<li>${e(title)}（${e(pair.video)}） · 挂 ${e(name)}（${e(pair.product)}）</li>`;
  }).join('')+'</ul>';
}
const dateText=stamp=>stamp?e(stamp.replace('T',' ')):'';
const schedule=(row,edit,multi)=>`<section>
  <h3>投放时间</h3><div class="ad-wrap">
    ${edit?'<span>开始 · '+(dateText(row.start)||'创建时')+'</span>':`<label>开始 <select data-start-type>
      ${option('now','现在',!row.timed)}${option('custom','指定时间',row.timed)}</select></label>
      ${row.timed?`<input type="datetime-local" aria-label="开始时间" value="${e(row.start)}" data-field="start">`:''}`}
    <label><input type="checkbox" data-end-type${checked(row.ending)}>设结束时间</label>
    ${row.ending?`<input type="datetime-local" aria-label="结束时间" value="${e(row.end)}" data-field="end">`:''}
  </div><small>${multi?'按各广告户的当地时间分别计算。':'按所选广告户时区计算。'}本机只记录设置，不会启动投放。</small></section>`;
const asDraft=row=>({...row,timed:!!row.start,ending:!!row.end,raw:row.products.join('\n')});

function goods(row,store,edit){
  return `<section><h3>推哪些商品</h3><div class="ad-wrap">
    ${edit?'<span>'+scopeText(row)+' · 建好后不能切换商品范围</span>':
    radio('scope','all','所有商品',row,!store.all)+radio('scope','some','指定商品',row)}
    ${row.scope==='some'?'<button type="button" data-products>从店里选商品</button>':''}
  </div>
  ${!store.all?'<p>这家店暂时只能推指定商品。</p>':''}
  ${row.scope==='some'?`<textarea data-field="raw" rows="2" aria-label="商品 ID" placeholder="粘贴商品 ID，用换行、逗号或空格分隔">${e(row.raw)}</textarea>
     <small>已识别 <b data-product-count>${row.products.length}</b> 件 · 最多 ${edit?planLimits.editing:planLimits.products} 件</small>`:
    '<small>包括店内在售商品和以后新上架的商品。</small>'}</section>`;
}
function profiles(row,store,edit){
  if(edit)return `<section><h3>视频方式</h3><p>${mediaText(row)} · 计划建好后不能更换方式。</p>${linked(row,store)}</section>`;
  const list=store.profiles.map(p=>`<label><input type="checkbox" data-profile="${e(p.id)}"${checked(row.profiles.includes(p.id))}>${e(p.name)}</label>`);
  const custom=row.mode==='custom';
  return `<section><h3>投哪些视频</h3>
    <div class="ad-wrap">${radio('mode','auto','自动选',row)}${radio('mode','custom','自己选',row)}</div>
    <div class="ad-wrap">${custom?`<button type="button" data-videos>选视频（${row.videos.length}）</button>`:list.join('')}
      ${custom&&store.white?.length?`<button type="button" data-white>选白号视频（挂车） · ${row.links.length}</button>`:''}
      <button type="button" data-creator>添加达人视频</button></div>
    ${linked(row,store)}
    <small>${custom?'最多手选 50 条，视频须关联要推广的商品。':row.profiles.length?'从选中的账号中自动选择视频。':'未选账号，只使用商品图片。'}</small></section>`;
}
function single(row,store,stores,edit,prior){
  const owner=store?`<span>广告户 · ${e(store.accountName)}（${e(store.owner)}） · ${e(store.zone)}</span>`:'';
  const select=edit?`<b>${e(store.name)}</b>`:`<select aria-label="选店铺" name="planStore">
    <option value="">先选店铺</option>${stores.map(s=>option(s.id,s.name,s===store)).join('')}</select>`;
  return `<div class="ad-wrap">${select}${owner}</div>`+(!store?'<p>选择店铺后会带出对应的广告户、商品和可用账号。</p>':`
    <label class="studio-name">计划名 <input data-field="name" maxlength="512" value="${e(row.name)}"></label>
    ${goods(row,store,edit)}
    <section><h3>总收入目标</h3><div class="ad-wrap">
      ${field(row,'target','ROI 目标',edit&&!prior.roiBidding)}${field(row,'budget','日预算 · '+store.currency)}
    </div><small>${edit&&!prior.roiBidding?'本计划不按 ROI 出价。':'ROI 目标最多一位小数，日预算最多两位小数。'}</small></section>
    ${profiles(row,store,edit)}
    ${schedule(row,edit,false)}`);
}
function multi(rows,stores,common){
  const allowed=stores.filter(s=>s.all);
  const body=stores.map((store,i)=>{
    const row=rows[i];
    return `<tr data-plan-row="${i}"><td><label><input type="checkbox" data-include="${i}"${checked(row.include)}${off(!store.all)}>
      ${e(store.name)}</label><small>${e(store.accountName)} · ${e(store.zone)}</small></td>
      <td>${store.all?'能建':'仅能指定商品'}</td>
      <td><input type="number" min="0" step="0.1" inputmode="decimal" data-field="target" value="${e(row.target)}" aria-label="${e(store.name)}的 ROI 目标"${off(!store.all)}></td>
      <td><label>${e(store.currency)} <input type="number" min="0" step="0.01" inputmode="decimal" data-field="budget" value="${e(row.budget)}" aria-label="${e(store.name)}的日预算"${off(!store.all)}></label></td></tr>`;
  });
  return `<p>每家店建一个全店计划，使用该店可用的全部账号自动选视频。</p>
    <div class="ad-wrap">${field(common,'target','统一填 ROI 目标')+field(common,'budget','统一填日预算')}
      <button type="button" data-fill>填到勾选的店</button></div>
    <small>日预算按各自币种填入，不换算或合计。</small>
    ${table([`<label><input type="checkbox" data-every${checked(allowed.length===rows.filter(r=>r.include).length)}>全选能建的店</label>`,'能否新建','ROI 目标','日预算'],body,'批量新建计划','studio-multi')}
    ${schedule(common,false,true)}`;
}
function confirmation(rows,stores,prior){
  const compare=(row,k,format=String)=>prior&&row[k]!==prior[k]?e(format(prior[k]))+' → '+e(format(row[k])):e(format(row[k]));
  return rows.map(row=>{
    const store=stores.find(s=>s.id===row.shop);
    const products=p=>p.map(id=>store.products.find(x=>x.id===id)?.name+'（'+id+'）').join('、');
    return `<section data-plan-confirmation><h3>${e(store.name)} · ${e(store.accountName)}</h3>
      <p>${compare(row,'name')}</p><p>${scopeText(row)} ${row.scope==='some'?compare(row,'products',products):''} · ${mediaText(row)}</p>
      ${linked(row,store)}
      <p>日预算 ${compare(row,'budget')} ${e(store.currency)} · ROI 目标 ${compare(row,'target',v=>v??'—')}</p>
      <p>${e(store.zone)} · 开始 ${dateText(row.start)||(prior?'创建时':'现在')} · 结束 ${compare(row,'end',v=>v.replace('T',' ')||'不设')}</p></section>`;
  }).join('');
}

function productPicker(dialog,store,row,limit,draw,warn,done){
  const picked=new Set(row.products);
  draw(`<h3>从店里选商品 · ${e(store.name)}</h3><input type="search" data-product-query placeholder="搜商品名或商品 ID" aria-label="搜商品名或商品 ID">
    <div data-pick-list></div><span role="status" data-product-picked></span>`,
    '<button type="button" data-pick-cancel>取消</button><button type="button" class="primary" data-pick-done>确定</button>');
  const at=key=>dialog.querySelector(key),q=at('[data-product-query]');
  const count=()=>{at('[data-product-picked]').textContent='已选 '+picked.size+' / '+limit+' 件';};
  function render(){
    const query=q.value.toLowerCase().trim();
    const items=store.products.filter(p=>p.blocked?p.id===query:p.name.toLowerCase().includes(query)||p.id.includes(query));
    const available=items.filter(p=>!p.blocked);
    const head=`<label><input data-products-all type="checkbox"${off(!available.length)}${checked(available.length&&available.every(p=>picked.has(p.id)))}>全选本页</label>`;
    const rows=items.map(p=>`<tr><td><label><input data-product="${p.id}" type="checkbox"${checked(picked.has(p.id))}${off(p.blocked)}>${e(p.name)}</label><small>${e(p.id)} ${e(p.blocked)}</small></td>
      <td>${e(metricText('price',p.price,store.currency))}</td><td>${e(p.sold??'—')}</td></tr>`);
    at('[data-pick-list]').innerHTML=rows.length?table([head,'价格','已售'],rows,'店里的商品'):'<p>未找到，输入完整商品 ID 可查看不可选的原因。</p>';
    count();
  }
  q.oninput=render;
  at('[data-pick-list]').onchange=({target})=>{
    const ids=target.hasAttribute('data-products-all')?[...dialog.querySelectorAll('[data-product]:enabled')].map(b=>b.dataset.product):[target.dataset.product];
    for(const id of ids)target.checked?picked.add(id):picked.delete(id);
    render();
  };
  at('[data-pick-cancel]').onclick=done;
  at('[data-pick-done]').onclick=()=>{
    if(picked.size>limit)return warn('最多选择 '+limit+' 件商品。');
    row.products=[...picked];row.raw=row.products.join('\n');
    done();
  };
  render();
}

export function planDialog({dialog,mode,setup,draw,submit,warn,alive,originVideo}){
  const edit=mode==='edit',batch=mode==='multi',prior=setup.plan;
  const selectable=source=>originVideo?source.filter(s=>s.white?.some(v=>v.id===originVideo)):source;
  let stores=selectable(setup.stores),store=edit?stores[0]:null,draft=edit?asDraft(selectedPlan(prior)):null;
  if(originVideo&&!stores.length){
    draw('<p role="alert">未找到这条视频的挂车权限，请从发布记录核对账号和广告户。</p>','<button type="button" data-close>关闭</button>');
    return;
  }
  const hint=originVideo?'<p>先选要投的店铺，再选商品和这条已发布的白号视频。确认创建前不会挂商品。</p>':'';
  const rows=batch?stores.map(s=>({...asDraft(newPlan(s,setup.now)),include:false})):[];
  const common={budget:'',target:'',timed:false,ending:false,start:'',end:''};
  const at=q=>dialog.querySelector(q);
  const active=()=>batch?common:draft;
  function preview(){
    const picked=batch?rows.filter(r=>r.include):[draft];
    if(!picked.length||!picked[0])return warn('请先选店铺。');
    if(picked.length>planLimits.shops)return warn('一次最多选 50 家。');
    const time=active();
    if(time.timed&&!time.start)return warn('请选择开始时间。');
    if(time.ending&&!time.end)return warn('请选择结束时间。');
    const ready=[];
    for(const source of picked){
      const {raw,timed,ending,include,...row}=source;
      const s=stores.find(item=>item.id===row.shop);
      if(row.scope==='some'){
        const ids=productIds(raw);
        if(ids.errors.length)return warn('请检查商品 ID · '+ids.errors.slice(0,3).join('、'));
        row.products=ids.ids;
      }else row.products=[];
      if(row.mode==='auto'){row.videos=[];row.links=[];}else row.profiles=[];
      row.start=time.timed?time.start:'';
      row.end=time.ending?time.end:'';
      row.budget=editValue('budget',row.budget);
      if(!edit||prior.roiBidding)row.target=editValue('target',row.target);
      row.name=row.name.trim();
      const error=checkCampaign(row,s,setup.now,prior,batch);
      if(error)return warn(s.name+' · '+error);
      if(prior&&!hasChanges(row,prior))return warn('没有需要修改的内容。');
      ready.push(row);
    }
    const label=edit?'确认修改':'确认创建';
    draw(`<p>${batch?'已选 '+ready.length+' 家，每店一个计划。':''}仅修改本机样例，服务重启后清空。</p>`+
      confirmation(ready,stores,prior),back+`<button type="button" class="primary" data-plan-confirm>${label}</button>`);
    at('[data-plan-back]').onclick=()=>form();
    at('[data-plan-confirm]').onclick=()=>submit(mode,ready);
    at('[data-plan-back]').focus();
  }
  function form(keep=false){
    draw(batch?multi(rows,stores,common):(!store?hint:'')+single(draft,store,stores,edit,prior),close+
      next(edit?'预览修改':batch?'预览创建（'+rows.filter(s=>s.include).length+'）':'预览创建',batch?!rows.some(r=>r.include):!store),keep);
    const bind=(selector,fn,event='onclick')=>{const control=at(selector);if(control)control[event]=fn;};
    for(const input of dialog.querySelectorAll('[data-field]')){
      const key=input.dataset.field,index=input.closest('[data-plan-row]')?.dataset.planRow;
      input.oninput=()=>{
        const row=index!=null?rows[Number(index)]:active();
        row[key]=input.value;
        if(key==='raw'){
          row.products=productIds(row.raw).ids;
          at('[data-product-count]').textContent=row.products.length;
        }
      };
    }
    function chooseWhite(initial=''){
      if(draft.scope==='some'&&!draft.products.length)return warn('请先指定商品，再选白号视频。');
      whitePicker({dialog,draw,warn,store,row:draft,initial,
        onDone:links=>{draft.links=links;form();},onCancel:()=>form()});
    }
    bind('[name=planStore]',({target})=>{
      store=stores.find(s=>s.id===target.value);
      draft=store?asDraft(newPlan(store,setup.now)):null;
      if(originVideo&&draft){
        draft.mode='custom';
        if(store.all)return chooseWhite(originVideo);
        form();
        return warn('这家店请先指定商品，再选白号视频。');
      }
      form();at('[name=planStore]').focus();
    },'onchange');
    bind('[data-plan-next]',preview);
    bind('[data-start-type]',({target})=>{active().timed=target.value==='custom';form(true);},'onchange');
    bind('[data-end-type]',({target})=>{active().ending=target.checked;form(true);},'onchange');
    if(batch){
      bind('[data-every]',({target})=>{rows.forEach((row,i)=>row.include=stores[i].all&&target.checked);form(true);},'onchange');
      for(const input of dialog.querySelectorAll('[data-include]')){
        input.onchange=()=>{rows[input.dataset.include].include=input.checked;form(true);};
      }
      bind('[data-fill]',()=>{
        if(!rows.some(r=>r.include))return warn('请先选店铺。');
        if(!common.budget&&!common.target)return warn('请填写统一的预算或 ROI 目标。');
        for(const row of rows.filter(r=>r.include)){
          if(common.budget)row.budget=common.budget;
          if(common.target)row.target=common.target;
        }
        form(true);
      });
      return;
    }
    if(!draft)return;
    for(const input of dialog.querySelectorAll('[type=radio]'))input.onchange=()=>{draft[input.name]=input.value;form(true);};
    for(const input of dialog.querySelectorAll('[data-profile]'))input.onchange=()=>{
      draft.profiles=[...dialog.querySelectorAll('[data-profile]:checked')].map(c=>c.dataset.profile);
      form(true);
    };
    bind('[data-products]',()=>productPicker(dialog,store,draft,edit?planLimits.editing:planLimits.products,draw,warn,()=>form()));
    bind('[data-videos]',()=>videoPicker(dialog,store,draft,setup.now,draw,warn,()=>form()));
    bind('[data-white]',()=>chooseWhite(draft.links.length?'':originVideo));
    bind('[data-creator]',()=>creatorPanel(dialog,store,draw,submit,()=>form(),async read=>{
      const fresh=await read();
      if(!alive())return;
      stores=selectable(fresh.stores);store=stores.find(s=>s.id===draft.shop);setup.now=fresh.now;
      form();
    }));
  }
  form();
}
