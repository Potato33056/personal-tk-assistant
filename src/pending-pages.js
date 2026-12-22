// Static source-backed controls only. This module never reads or writes merchant data.
export function renderPendingPage(page,{esc,btn,fields,onOpenImageStudio=false}={}){
  const pending='<p class="notice" role="status">此页尚未读取店铺数据。以下空位不代表真实统计或真实空列表。</p>';
  if(page.id==='violations'||page.id==='reviews'){
    const reviews=page.id==='reviews';
    const groups=reviews?page.problemGroups:page.healthScoreGroups?.map(group=>group.label);
    return `<div class="original-view secondary-workspace pending-workspace">${pending}<div class="toolbar">${btn('导出')}${btn('同步当前店铺')}${btn('刷新')}</div>
      <div class="fields">${(page.statistics||[]).map(label=>`<div class="surface"><span>${esc(label)}</span><p>—</p><small>尚未接通</small></div>`).join('')}</div>
      <section class="surface"><h2>${reviews?'差评问题分布':'健康分分布'}</h2><p>${(groups||[]).map(esc).join(' · ')}</p><p>尚未读取统计</p></section>
      <section class="surface"><h2>筛选</h2>${fields(page.fields||[])}</section>
      <div class="split"><section class="surface"><div class="toolbar"><label class="check"><input type="checkbox" disabled>全选</label>${btn((reviews?'差评率':'健康分')+' 高→低')}</div><p>尚未读取店铺列表</p></section>
      <section class="surface"><p>${esc(page.selectShopState)}</p><p class="muted">店铺健康统计开关、同步、导出与明细均待接入。</p>${btn(page.disabledAction)}</section></div></div>`;
  }
  if(page.id==='resources'){
    return `<div class="workspace-stack secondary-workspace resources-workspace"><p class="notice">选择模式后可先编辑素材。点击生成时才会使用你配置的 AI 服务，可能产生费用。</p>
      <section class="surface resource-section"><div class="resource-section-head"><h2>星轨 AI 图片工作台</h2><div class="actions">${onOpenImageStudio?'<button type="button" data-nav="studio">进入工作台</button>':''}</div></div>
      <div class="fields resource-grid">${(page.imageOptions||[]).map(item=>`<article class="resource-card"><h3>${esc(item.title)}</h3><p class="resource-description">${esc(item.description)}</p><div class="resource-card-actions">${btn('打开'+item.title,onOpenImageStudio?'open-resource-studio':'',`data-mode="${esc(item.mode)}"`)}</div></article>`).join('')}</div><p class="muted resource-footnote">生成后，可到任务记录选择商品与图片位置，确认替换。</p></section>
      <section class="surface resource-section resource-video"><h2>带货视频</h2><p>星轨尚未接入视频生成、视频智能体和视频转提示词。</p></section></div>`;
  }
  if(page.id==='rankings')return `<div class="original-view secondary-workspace pending-workspace">
    <section class="surface secondary-empty" role="status"><h2>暂无可用的选品清单</h2>
      <p>请在商家后台使用热卖榜采集导出工具条，或在星轨运营中心查看已导入的选品清单。</p>
    </section></div>`;
  return null;
}
