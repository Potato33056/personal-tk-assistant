import {tkCheckLookup,tkCheckScope} from './tk-infringement.js';

// Keep the selection shown at confirmation fixed while other pages load.
export function mountOwnCheck({host,engine,context,products,selected,loaded,total,loading,
  settings,prepare,live,getProduct,changed,busy,esc}){
  const {snapshot,run}=engine;
  const scope=tkCheckScope(products,selected,tkCheckLookup(context,snapshot));
  const targets=products.filter(p=>(!selected.size||selected.has(p.id))&&(p.image||p.title?.trim()))
    .map(({id,title,image})=>({id,title,image}));
  const summary=scope.selected?'已选 '+scope.selected+' 件，当前筛选保留 '+scope.matched+' 件':'按全部筛选页处理，共 '+scope.filtered+' 件';
  host.innerHTML='<div class="tk-check-scope">'+
    '<strong data-ready-count></strong><p>'+summary+'。'+(scope.missing?'缺主图 '+scope.missing+' 件，可选仅标题。':'')+
    (loading||loaded<total?'仅处理打开时已读取的 '+loaded+' 件。':'')+'</p>'+
    '<div data-check-options></div><div data-check-report role="status"></div></div>';
  const options=host.querySelector('[data-check-options]'),report=host.querySelector('[data-check-report]');
  let withImage=scope.targets.length>0,force=false,running=false;
  const eligible=p=>withImage?!!p.image:!!p.title?.trim();
  const button=(label,action,primary=false)=>'<button type="button" data-own-action="'+action+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';
  const pending=()=>targets.filter(p=>snapshot.unresolved.has(p.id));
  const match=p=>{const item=getProduct(p.id);return item&&item.title===p.title&&item.image===p.image;};
  function render(){
    const lookup=tkCheckLookup(context,snapshot);
    const ready=targets.filter(eligible);
    host.querySelector('[data-ready-count]').textContent='可检测 '+ready.length+' 件';
    const valid=ready.filter(p=>{const hit=lookup.get(p);return hit&&(!withImage||hit.result.imageChecked);});
    const validIds=new Set(valid.map(p=>p.id));
    const count=ready.filter(p=>!snapshot.unresolved.has(p.id)&&(force||!validIds.has(p.id))).length;
    const reviews=pending();
    options.innerHTML=(targets.length?
      '<fieldset><legend>检测范围</legend><label><input type="radio" name="tk-ai-mode" value="vision" '+(withImage?'checked':'')+'> 标题和主图</label>'+
      '<label><input type="radio" name="tk-ai-mode" value="title" '+(!withImage?'checked':'')+'> 仅标题</label></fieldset>'+
      (valid.length?'<label><input type="checkbox" data-force-check '+(force?'checked':'')+'> 重新检测已有结果的 '+valid.length+' 件</label>':'')+
      (reviews.length?'<details><summary>待核对 '+reviews.length+' 件，已跳过</summary><p>请先核对 AI 服务记录。确认后保留原请求号，允许下一次手动检测。</p>'+
        reviews.map(p=>{const task=snapshot.unresolved.get(p.id);return '<p>'+esc(p.title||p.id)+' · '+esc(task.model)+'<br>本机任务 '+esc(task.id)+' · '+esc(new Date(task.at).toLocaleString())+'</p>'+
        '<button type="button" data-review="'+esc(p.id)+'" data-request="'+esc(task.id)+'">已核对这件商品</button>';}).join('')+'</details>':'')+
      '<p class="muted">使用 '+esc(settings.provider.textModel||'插件配置的文字模型')+'。发送站点、标题'+(withImage?'和主图，需支持识图':'')+'，可能产生服务费用。AI 仅作风险初筛。</p>'+
      '<p class="muted">'+(settings.login?'向已绑定的星轨店铺回传图文检测摘要。仅标题结果保留在本机。':'未登录运营中心，结果仅保留在本机。')+'</p>'+
      '<div class="actions">'+(count?button('开始检测 '+count+' 件','check',true):'<span>没有需要新检测的商品</span>')+
      (settings.login&&targets.some(p=>lookup.get(p)?.result.imageChecked)?button('仅回传已有图文结果','share'):'')+'</div>':
      '<p>请先读取并选择有标题或主图的商品。</p>');
  }
  options.onchange=event=>{
    if(event.target.name==='tk-ai-mode'){withImage=event.target.value==='vision';force=false;}
    if(event.target.hasAttribute('data-force-check'))force=event.target.checked;
    render();
  };
  options.onclick=async event=>{
    const target=event.target.closest('button');
    if(!target||running||!live())return;
    const action=target.dataset.ownAction||'review',reviewId=target.dataset.request;
    const lookup=tkCheckLookup(context,snapshot);
    const rows=targets.filter(p=>{
      if(action==='review')return p.id===target.dataset.review;
      const prior=lookup.get(p)?.result;
      if(action==='share')return prior?.imageChecked;
      return !snapshot.unresolved.has(p.id)&&eligible(p)&&(force||!prior||withImage&&!prior.imageChecked);
    });
    running=true;busy(true);
    const controller=new AbortController(),modal=host.closest('dialog');
    let stop=false;
    const close=()=>{stop=true;controller.abort();};
    modal.addEventListener('close',close,{once:true});
    const counts={hit:0,clear:0,failed:0,pending:0,skipped:0,cached:0,matched:0,waiting:0,local:0};
    let current=0,note='';
    options.innerHTML='<progress class="dialog-export-progress" aria-label="检测进度" value="0" max="'+Math.max(rows.length,1)+'"></progress>'+button('停止后续任务','stop');
    const halt=options.querySelector('button');
    halt.onclick=()=>{stop=true;halt.disabled=true;halt.textContent='等待当前任务结束';};
    function paint(){
      const progress=options.querySelector('progress');
      if(progress)progress.value=current;
      report.textContent=(action==='review'?(current?'已核对，未重新提交。':'正在保存核对记录…'):(stop?'已停止 · ':'')+'已处理 '+current+' / '+rows.length+' 件'+
        (action==='check'?' · 疑似风险 '+counts.hit+' · 未发现 '+counts.clear+' · 失败 '+counts.failed+' · 待核对 '+counts.pending:'')+
        (counts.skipped?' · 跳过 '+counts.skipped:'')+(counts.cached?' · 已有结果 '+counts.cached:'')+
        (counts.matched?' · 已归集 '+counts.matched:'')+(counts.waiting?' · 已回传，待在售图文匹配 '+counts.waiting:'')+
        (counts.local?' · 仅本机 '+counts.local:''))+(note?'。'+note:'');
    }
    try{
      paint();
      const grant=action!=='review'&&settings.login&&(withImage||action==='share')?await prepare().catch(()=>null):null;
      for(const p of rows){
        if(stop||!live())break;
        if(!match(p)){counts.skipped++;current++;note='商品图文已变化，请刷新后核对。';paint();continue;}
        const result=await run(p,{provider:settings.provider,force,withImage,action,revision:grant?.revision,reviewId,
          signal:controller.signal,live:()=>live()&&match(p)});
        current++;
        if(Object.hasOwn(counts,result.status))counts[result.status]++;
        if(result.delivery)counts[result.delivery]++;
        if(result.message)note=result.message;
        if(result.stop)stop=true;
        if(live())paint();
      }
    }catch(error){note=error.message;stop=true;if(live())report.textContent=note;}
    finally{
      running=false;force=false;busy(false);modal.removeEventListener('close',close);
      if(live())render();
      changed();
    }
  };
  render();
}
