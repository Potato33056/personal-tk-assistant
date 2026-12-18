import {skuPairs} from './duohong-sku.js';
import {duohongOrderImage} from './duohong-auto-entry.js';
import {designStem,isDesignFilename,listDesignImages,loadDesignScopes,scopePermission} from './duohong-library.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusText = {unknown:'待核对',verified:'已核实',unsent:'未提交',rejected:'未成功',partial:'部分保存'};
const timeFormat=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});

export function deskPanels(document,signal) {
  const dialog=document.createElement('dialog');
  dialog.className='dh-order-panel';
  dialog.setAttribute('aria-labelledby','dh-order-title');
  document.body.append(dialog);
  let scope;
  const close=()=>{
    scope?.abort();
    if (dialog.open) dialog.close();
  };
  signal.addEventListener('abort',()=>{ close(); dialog.remove(); },{once:true});
  dialog.addEventListener('cancel',()=>scope?.abort());
  function show(title,body,actions='') {
    scope?.abort();
    scope=new AbortController();
    dialog.innerHTML='<header><h2 id="dh-order-title">'+esc(title)+'</h2><button type="button" data-dismiss aria-label="关闭">×</button></header>'+
      '<div class="dh-order-body">'+body+'</div><footer>'+actions+'<button type="button" data-dismiss>关闭</button></footer>';
    for (const button of dialog.querySelectorAll('[data-dismiss]')) button.addEventListener('click',close,{signal:scope.signal});
    if (!dialog.open) dialog.showModal();
    return scope.signal;
  }
  const table=(columns,rows)=>'<table><thead><tr>'+columns.map(c=>'<th>'+esc(c)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';

  function catalogue() {
    show('SKU 对照表','<input type="search" placeholder="搜索材质、颜色或缩写组合" aria-label="搜索材质或缩写" autofocus><p role="status"></p><div data-pairs></div>');
    const input=dialog.querySelector('input');
    const update=()=>{
      const term=input.value.trim().toUpperCase();
      const rows=skuPairs.filter(pair=>[pair.material,pair.color,'-'+pair.matCode+'-'+pair.colorCode].some(value=>value.toUpperCase().includes(term)));
      dialog.querySelector('p').textContent='颜色明细 · '+rows.length+' / '+skuPairs.length+' 组。实际可选范围以工厂目录为准。';
      dialog.querySelector('[data-pairs]').innerHTML=table(['SKU ID 后缀','材质','颜色','机型及在售限制'],
        rows.map(p=>['-'+p.matCode+'-'+p.colorCode,p.material,p.color,p.restriction||'—']));
    };
    input.addEventListener('input',update);
    update();
  }

  function photo(line,simulated) {
    const sample=simulated && Number.isInteger(line.sampleImage) && line.sampleImage>=0 && line.sampleImage<9;
    const url=simulated?'':duohongOrderImage(line.image);
    const picture = sample?'<div class="dh-sample-photo" role="img" aria-label="模拟商品图"></div>':
      url?'<img src="'+esc(url)+'" alt="商品原图" referrerpolicy="no-referrer">':'暂无可用图片';
    show('订单商品图','<p>'+esc(line.skuId)+' · '+esc(line.attributes)+'</p><div class="dh-zoom">'+picture+'</div>',
      '<button type="button" data-zoom="out">缩小</button><button type="button" data-zoom="in">放大</button>');
    const node=dialog.querySelector('.dh-zoom > *');
    if (!node) return;
    if (sample) node.style.backgroundPosition=(line.sampleImage%3)*50+'% '+Math.floor(line.sampleImage/3)*50+'%';
    let size=100;
    for (const control of dialog.querySelectorAll('[data-zoom]')) control.onclick=()=>{
      size=Math.max(50,Math.min(300,size+(control.dataset.zoom==='in'?25:-25)));
      node.style.width=size+'%';
    };
  }

  function gallery(apply,simulated) {
    const active=show('选择图片名称','<p>只回填图片名称，不上传文件。也可以直接输入图片名称。</p>'+
      '<label>本地图片 <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp,image/avif"></label>'+
      '<p data-feedback role="status"></p><input type="search" aria-label="筛选图库" placeholder="按名称筛选图库"><div data-library></div>');
    const feedback=dialog.querySelector('[data-feedback]');
    const files=dialog.querySelector('[type=file]');
    const query=dialog.querySelector('[type=search]');
    const output=dialog.querySelector('[data-library]');
    const use=name=>{
      if (active.aborted) return;
      if (!isDesignFilename(name) || !designStem(name).trim()) { feedback.textContent='请选择有效的图片文件。'; return; }
      close();apply(designStem(name));
    };
    files.onchange=()=>{ if(files.files[0])use(files.files[0].name); };
    const entries=[];
    const draw=()=>{
      const term=query.value.trim().toLowerCase();
      const matches=entries.filter(file=>file.name.toLowerCase().includes(term));
      feedback.textContent='找到 '+matches.length+' 张图片'+(matches.length>100?'，显示前 100 张，请缩小搜索范围':'');
      const buttons=matches.slice(0,100).map(file=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=file.path || file.name;button.onclick=()=>use(file.name);
        return button;
      });
      output.replaceChildren(...buttons);
    };
    query.oninput=draw;
    async function load(){
      if (simulated) entries.push(...['631003MX000268','631003MX000217','631003MX000312'].map(id=>({name:id+'.png'})));
      else {
        feedback.textContent='正在读取已授权图库…';
        let skipped=0;
        for (const item of await loadDesignScopes()) {
          active.throwIfAborted();
          if (await scopePermission(item)!=='granted') {skipped++;continue;}
          const list=await listDesignImages(item,active);
          for (const file of list.entries) entries.push(file);
          skipped+=list.skipped;
        }
        if (skipped && !active.aborted) feedback.before(document.createTextNode('部分图库未获授权或无法读取。'));
      }
      if (!active.aborted) draw();
    }
    load().catch(()=>{if (!active.aborted) feedback.textContent='图库读取不完整，请选择本地文件或手动填写。';});
  }

  function records(session,order,verify) {
    const {state}=session;
    const logs=session.records().filter(l=>!order||l.id===order.id&&l.shop===order.shop);
    const intro=order?'<p>'+esc(order.shop)+' · '+esc(order.id)+'</p>'+table(['原始 SKU ID','生产型号','材质','颜色','图片名称','数量'],
      order.lines.map(l=>[l.skuId,l.values.model,l.values.material,l.values.color,l.values.design,l.quantity])):'';
    const rows=logs.map(l=>[timeFormat.format(l.time),l.shop,l.id,(l.automatic?'自动':'手动')+(l.action==='save'?'保存':'推单'),
      l.count+' 条 / '+l.quantity+' 件',statusText[l.outcome],l.detail||'']);
    for (const item of state.nativePending || []) {
      if (!order || item.orderId===order.id && (!item.shop || item.shop===order.shop))
        rows.push(['—',item.shop || '—',item.orderId,'保存型号','—','待核对','请在订单行查结果']);
    }
    const empty=order?.status==='pushed'?'当前订单源显示已推工厂，本页没有该次操作记录。':'当前范围暂无操作记录。';
    show((state.simulated?'本机模拟 · ':'')+(order?'订单结果':'操作记录'),intro+(rows.length?
      table(['时间','店铺','订单编号','操作','子单 / 件数','核对结果','说明'],rows):'<p>'+empty+'</p>')+
      '<p>已推工厂仅表示多鸿确认推送。结果不明时请先核对，避免重复提交。</p>',
      !order && logs.some(l=>l.outcome==='unknown') ?
        '<button type="button" data-check-receipts class="primary">核对全部未确认结果</button>' : '');
    const check=dialog.querySelector('[data-check-receipts]');
    if (check) check.onclick=()=>{close();verify();};
  }
  function observed(result) {
    show('核对多鸿现有资料','<p>'+esc(result.shop)+' · '+esc(result.orderId)+' · '+esc(result.status)+'</p>'+
      table(['原始 SKU ID','工厂','型号','材质','颜色','图片值','数量'],result.lines.map(line=>
        [line.skuId,line.factory,line.model,line.material,line.color,line.image,line.quantity].map(x=>x===''?'（空）':x)))+
      '<p>已逐条打开原生编辑器核对并取消，本次没有保存或推送。</p>');
  }
  function approve(ready,submit) {
    show('仅补填型号','<p>仅修改这条多鸿订单的型号，保留其他原始字段。确认后会写入多鸿。</p>'+
      table(['订单号','原始 SKU ID','工厂','型号','数量'],[[ready.orderId,ready.skuId,ready.before.factory,ready.model,ready.before.quantity]])+
      '<p>原编码　'+esc(ready.before.code)+'</p><p>预期编码　'+esc(ready.afterCode)+'</p>',
      '<button type="button" data-confirm-model class="primary">确认保存型号</button>');
    dialog.querySelector('[data-confirm-model]').onclick=()=>{close();submit(ready.approvalId);};
  }
  function confirmSave(rows,push,submit,{scope,preview,simulated}) {
    const details=rows.map(({order,item})=>{
      const {factory,model,material,color,design}=item.patch;
      return [order.shop,order.id,item.skuId,factory||'保留',model||'保留',material||'保留',
        color||'保留',design||'保留',item.quantity];
    });
    const targets=[...new Set(rows.map(r=>r.order))];
    const skip=scope.filter(order=>!targets.includes(order));
    const groups=[['new','新链接'],['old','旧链接'],['mixed','混合单'],['invalid','手动复核']]
      .map(([kind,label])=>[label,targets.filter(o=>o.kind===kind).length])
      .filter(([,n])=>n).map(([label,n])=>label+' '+n+' 单').join(' · ');
    const status={review:'待复核',unknown:'结果待核对',partial:'待补齐',pushed:'已推工厂',waiting:'已保存',kept:'已保留原单',queued:'待匹配'};
    const range=preview?'本页当前筛选':'本次选择';
    const summary=preview || scope.length>1 ? '<p><strong>'+range+' '+scope.length+' 单，可保存 '+targets.length+
      ' 单，跳过 '+skip.length+' 单</strong></p><p>'+groups+'。旧链接仅保存工厂和型号，混合单按商品分别保存。</p>':'';
    const omitted=skip.length?'<details><summary>查看跳过的 '+skip.length+' 单和原因</summary>'+
      table(['店铺','订单号','跳过原因'],skip.map(o=>[o.shop,o.id,o.reason || status[o.status]]))+'</details>':'';
    show(preview?'预览批量保存':simulated?'本机模拟保存':'确认保存到多鸿',summary+omitted+
      (simulated?'<p>仅在本机模拟，不写入多鸿。</p>':'<p>确认后将逐条保存到多鸿并重新打开核对。标为「保留」的字段不会改动。</p>')+
      table(['店铺','订单号','SKU ID','工厂','型号','材质','颜色','图片名称','数量'],details)+
      (push?'<p>保存核对后将自动推送 '+push+' 单到工厂。</p>':'<p>本次只保存，不推单。</p>'),
      '<button type="button" data-confirm-save class="primary">'+(simulated?'确认模拟保存':push?'确认保存并自动推单':'确认保存')+'</button>');
    dialog.querySelector('[data-confirm-save]').onclick=()=>{close();submit();};
  }
  function confirmAuto(name,push,enable) {
    const action=name==='auto-save'?'自动保存':'自动推单';
    show('开启多鸿'+action+'？','<p>这会操作真实订单。仅在本页打开并可见时，约每 20 秒读取当前多鸿待审核第一页，处理启用后新出现的订单。切换账号、翻页或重开工作台后需重新开启。</p>'+
      '<p>仅处理多鸿当前筛选范围。工作台内的搜索和筛选不会限制自动操作。</p>'+
      (push?'<p>全新链接的订单保存核对成功后会直接推送到工厂。旧链接和混合单始终要手动推送。</p>':
        '<p>仅保存，不推单。旧链接只保存工厂和型号。</p>'),
      '<button type="button" data-confirm-auto class="primary">开启'+action+'</button>');
    dialog.querySelector('[data-confirm-auto]').onclick=()=>{close();enable();};
  }
  return {close,catalogue,photo,gallery,records,observed,approve,confirmSave,confirmAuto};
}
