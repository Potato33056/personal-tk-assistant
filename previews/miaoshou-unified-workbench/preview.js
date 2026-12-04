const iconPaths = {
  products: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4m-9 4L3 8m9 4v9M7.5 5.5l9 5"/>',
  'workbench-publish': '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
  'workbench-tasks': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  settings: '<path d="m10 3-1 3-3 1-3 1v4l3 1 1 3 1 3h4l1-3 3-1 3-1v-4l-3-1-1-3-1-3z" transform="translate(1 1)"/><circle cx="12" cy="12" r="3"/>',
  collapse: '<path d="m15 18-6-6 6-6"/>'
};
document.querySelectorAll('[data-icon]').forEach(button => {
  const path = iconPaths[button.dataset.icon];
  button.insertAdjacentHTML('afterbegin', '<svg class="nav-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>');
});

const products = [
  {image:12, title:'Funda protectora transparente para iPhone 17 Pro Max con bordes reforzados, soporte magnético y protección de la cámara', price:'26.90', stock:128, time:'14:32', template:'大孔仿液态TPU', status:'待上架', note:'保存核验通过'},
  {image:13, title:'Funda flexible de TPU con bordes mate y protección para la cámara', price:'21.50', stock:96, time:'14:26', template:'待匹配', status:'待改品', note:'已确认入箱'},
  {image:3, title:'Funda antideslizante para teléfono con acabado satinado y esquinas reforzadas', price:'23.80', stock:64, time:'14:11', template:'大孔仿液态TPU', status:'待复核', note:'请核对材质匹配依据'},
  {image:19, title:'Funda ligera con marco protector y borde elevado para la cámara', price:'29.90', stock:75, time:'13:58', template:'彩银壳', status:'已上架', note:'墨西哥样品店 · MX'},
  {image:34, title:'Funda suave con textura fina para teléfono y botones de fácil acceso', price:'25.60', stock:160, time:'13:42', template:'彩银壳', status:'上架待回查', note:'等待核对妙手结果'}
].map((product,index)=>({...product, id:'900719925474099345'+(index+1), sourceId:String(9000001+index), date:'2026-12-03'}));

const table=document.querySelector('#table');
const filters=document.querySelector('#filters');
const actions=document.querySelector('#list-actions');
const selection=document.querySelector('#selection');
const pager=document.querySelector('#pager');
const dialog=document.querySelector('#preview-dialog');
const tabs=[...document.querySelectorAll('[data-tab]')];
const tabNames={public:'公用采集箱',tiktok:'TikTok 采集箱',store:'店铺产品',workbench:'改品记录'};
let active='tiktok';
let selected=new Set([products[0].id,products[2].id]);
const productImage=number=>'../../src/workbench-assets/images/image'+number+'.jpeg';
const button=(label,extra='')=>'<button type="button" '+extra+'>'+label+'</button>';
const sub=text=>'<small class="sub">'+text+'</small>';
const statusClass=status=>status==='待复核'||status==='上架待回查'?'review':status==='待改品'?'collect':'';
const choice=(row)=>'<input type="checkbox" data-choice="'+row.id+'" aria-label="勾选商品 '+row.id+'" '+(selected.has(row.id)?'checked':'')+'>';
const editActions={'待复核':'查看问题','待改品':'开始改品','已上架':'查看上架结果','上架待回查':'查询上架结果'};
const productCell=(row,index,workbench)=>`<div class="product">
  <button type="button" class="thumb" aria-label="查看原图" data-detail="${index}"><img src="${productImage(row.image)}" alt=""></button>
  <div><strong class="title" title="${row.title}">${row.title}</strong>
  <span class="item-id">${workbench?'货源 ID':'商品 ID'}　${workbench?row.sourceId:row.id}</span></div></div>`;

function renderTable(){
  const workbench=active==='workbench', store=active==='store';
  const columns=workbench?['','商品信息','货源','工艺模板','处理状态','更新时间 / 改品店铺','操作']:
    ['','商品信息','货源','店铺 / 站点','价格',store?'销量':'库存',store?'发布时间':'采集时间','操作'];
  const widths=workbench?['45px','','13%','13%','14%','17%','165px']:
    ['45px','','9%','13%','7%','6%','12%','212px'];
  table.innerHTML=`<colgroup>${widths.map(width=>width?'<col style="width:'+width+'">':'<col>').join('')}</colgroup>
    <thead><tr>${columns.map((column,i)=>i?'<th scope="col">'+column+'</th>':'<th scope="col"><input id="select-all" type="checkbox" aria-label="全选当前页"></th>').join('')}</tr></thead>
    <tbody>${products.map((row,index)=>workbench?`<tr><td>${choice(row)}</td><td>${productCell(row,index,true)}</td>
      <td>SHEIN${sub('墨西哥站 · MX')}</td><td>${row.template}</td>
      <td><span class="badge ${statusClass(row.status)}">${row.status}</span>${sub(row.note)}</td>
      <td class="number">${row.date} ${row.time}${sub('墨西哥样品店 · MX')}</td>
      <td><div class="row-links">${button(editActions[row.status]||'查看改品','data-detail="'+index+'"')}${button('处理记录','data-action="job"')}</div></td></tr>`:
    `<tr><td>${choice(row)}</td><td>${productCell(row,index,false)}</td>
      <td>SHEIN${sub('<button class="link" type="button" data-detail="'+index+'" style="padding:0;min-height:0;font-size:11px">查看货源 ↗</button>')}</td>
      <td>${active==='public'?'公用采集箱':'墨西哥样品店'}${sub(active==='public'?'未认领':'墨西哥 · MX / 店铺 ID 82501')}</td>
      <td class="number">${store?'MX$':'¥'} ${row.price}</td><td class="number">${row.stock}</td>
      <td class="number">${row.date} ${row.time}</td>
      <td><div class="row-links">${button(store?'商品详情':'改品预览','data-detail="'+index+'"')}${store?button('下架','class="danger"'):button('改标题')+button('修图')+button('删除','class="danger"')}</div></td></tr>`).join('')}</tbody>`;
  updateSelection();
}

function updateSelection(){
  const workbench=active==='workbench',store=active==='store';
  const master=document.querySelector('#select-all');
  master.checked=selected.size===products.length;
  master.indeterminate=selected.size>0&&!master.checked;
  const count='<span class="selected">本页已选 <strong>'+selected.size+'</strong> 件</span>';
  const disabled=selected.size?'':'disabled';
  const pickedStatus=status=>products.some(row=>selected.has(row.id)&&row.status===status);
  const commands=workbench?button('改品所选',disabled)+button('预览上架','class="accent" '+(pickedStatus('待上架')?'':'disabled'))+button('处理所选问题',pickedStatus('待复核')?'':'disabled')+button('移入回收站','class="link" '+disabled):
    (store?'':button('AI 改标题','class="accent"')+button('AI 修图')+button('AI 检测侵权','disabled title="原作者检测服务待接入"'))+
    button(store?'下架重复':'删除重复')+button(store?'下架所选':'删除所选','class="danger" '+disabled);
  selection.innerHTML=count+'<div class="select-actions">'+commands+'</div>';
}

function renderView(){
  const workbench=active==='workbench',store=active==='store',publicBox=active==='public';
  tabs.forEach(tab=>tab.setAttribute('aria-selected',String(tab.dataset.tab===active)));
  actions.innerHTML=workbench?button('导入商品记录','class="link"')+button('导出商品记录','class="link"')+button('回收站')+button('刷新列表'):
    button('导出 Excel')+button('刷新');
  filters.innerHTML=workbench?
    '<div class="status-tabs" aria-label="处理状态">'+['全部 5','待改品 1','待上架 1','待复核 1','已上架 1','上架待回查 1'].map((label,i)=>button(label,'aria-pressed="'+(i===0)+'"')).join('')+'</div>'+
      '<div class="controls right"><input type="search" aria-label="搜索改品记录" placeholder="搜索标题、货源 ID 或模板"><select aria-label="排序"><option>最近更新优先</option><option>最早更新优先</option></select><select aria-label="问题类型"><option>全部问题类型</option></select></div>':
    (publicBox?'<label>分组 <select aria-label="公用采集箱分组"><option>全部分组</option><option>手机壳样品</option></select></label>':'')+
    (store?'<label>店铺 <select aria-label="店铺"><option>墨西哥样品店</option></select></label><input aria-label="商品名称" placeholder="商品名称"><input aria-label="产品 ID" placeholder="产品 ID">'+button('查询'):'')+
    '<label>侵权筛选 <select aria-label="侵权筛选" disabled><option>全部</option></select><select aria-label="侵权概率" disabled><option>概率不限</option></select></label>'+
    '<label><input type="checkbox"> 只看本页重复</label><label><input type="checkbox"> 查全部</label>';
  pager.innerHTML='<span class="muted">共 '+products.length+' 件<span class="table-note"> · '+tabNames[active]+'</span></span><nav aria-label="商品分页">'+
    button('上一页','disabled')+button('1','aria-current="page"')+button('下一页','disabled')+'<select aria-label="每页数量">'+
    (workbench?[20,50,100]:[100,300,500,1000]).map(value=>'<option>'+value+' 条/页</option>').join('')+'</select></nav>';
  renderTable();
}

function openDialog(html){
  dialog.innerHTML=html+'<footer><form method="dialog"><button>关闭</button></form></footer>';
  if(!dialog.open)dialog.showModal();
}

function showDetail(row){
  const fields=active==='workbench'?
    [['完整标题',row.title],['货源 ID',row.sourceId],['货源','SHEIN · 墨西哥站'],['工艺模板',row.template],['处理状态',row.status],['处理结果',row.note],['改品店铺','墨西哥样品店 · MX'],['更新时间',row.date+' '+row.time]]:
    [['完整标题',row.title],['商品 ID',row.id],['货源','SHEIN · '+row.sourceId],['店铺名称','墨西哥样品店'],['店铺 ID','82501'],['目标站点','墨西哥 · MX'],['价格','¥ '+row.price],['库存',row.stock],['采集时间',row.date+' '+row.time]];
  openDialog('<h2>商品详情</h2><img height="116" src="'+productImage(row.image)+'" alt="商品参考图"><dl>'+fields.map(([label,value])=>'<dt>'+label+'</dt><dd>'+value+'</dd>').join('')+'</dl>');
}

function showJob(){
  openDialog('<h2>最近任务 · 采集并改品</h2><dl><dt>任务状态</dt><dd>已完成</dd><dt>已处理</dt><dd>8 / 8 件</dd><dt>结果</dt><dd>成功 6 件，待复核 1 件，跳过 1 件</dd><dt>处理步骤</dt><dd>选款 → 来源核对 → 采集 → 入箱核验 → 工艺分析 → SKU 模板 → 文案 → 填写 → 保存核验</dd></dl>');
}

function showLinks(){
  openDialog('<h2>指定希音墨西哥站商品链接</h2><label>商品详情链接<textarea rows="3" placeholder="每行一条"></textarea></label>');
}

document.querySelector('#paste').addEventListener('click',showLinks);
document.querySelector('#job-detail').addEventListener('click',showJob);
document.querySelector('#task-source').addEventListener('change',event=>{if(event.target.selectedIndex===1)showLinks();});
const modes=[...document.querySelectorAll('[data-mode]')];
const taskCount=document.querySelector('#task-count');
const taskSource=document.querySelector('#task-source');
const taskShop=document.querySelector('#task-shop');
const taskStart=document.querySelector('#start');
let mode='collect_edit';
function updateTask(){
  modes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
  taskSource.disabled=mode==='edit';
  taskSource.options[0].textContent=mode==='edit'?'所选的已采集商品':'希音墨西哥站 · 自动选款';
  if(mode==='edit')taskSource.selectedIndex=0;
  document.querySelector('#source-label').textContent=mode==='edit'?'商品来源':'采集来源';
  document.querySelector('#paste').disabled=mode==='edit';
  taskShop.disabled=mode==='collect';
  taskStart.textContent=({collect_edit:'开始处理',collect:'开始采集',edit:'开始改品'})[mode]+(taskCount.value?' '+taskCount.value+' 件':'');
}
modes.forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.mode;updateTask();}));
taskCount.addEventListener('input',updateTask);
tabs.forEach(tab=>tab.addEventListener('click',()=>{
  active=tab.dataset.tab;
  selected=new Set(active==='workbench'?[products[0].id]:[]);
  renderView();
}));
table.addEventListener('click',event=>{
  const detail=event.target.closest('[data-detail]');
  if(detail)showDetail(products[Number(detail.dataset.detail)]);
  if(event.target.closest('[data-action="job"]'))showJob();
});
table.addEventListener('change',event=>{
  if(event.target.id==='select-all'){
    selected=new Set(event.target.checked?products.map(row=>row.id):[]);
    renderTable();
  }else if(event.target.dataset.choice){
    if(event.target.checked)selected.add(event.target.dataset.choice);
    else selected.delete(event.target.dataset.choice);
    updateSelection();
  }
});
renderView();
