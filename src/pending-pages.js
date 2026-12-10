// Static source-backed controls only. This module never reads or writes merchant data.
export function renderPendingPage(page,{esc,btn,fields}={}){
  const pending='<p class="notice" role="status">此页业务尚未接通，未读取店铺或原服务数据；以下空位不代表真实统计或真实空列表。</p>';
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
    return `<div class="workspace-stack secondary-workspace resources-workspace">
      <section class="surface resource-section"><h2>AI 图片工作台</h2>
        <div class="fields resource-grid">${(page.imageOptions||[]).map(item=>`<article class="resource-card"><h3>${esc(item.title)}</h3><p class="resource-description">${esc(item.description)}</p><div class="resource-card-actions">${btn('在插件内生成，可替换回商品','open-resource-studio',`data-mode="${esc(item.mode)}"`)}</div></article>`).join('')}</div>
        <p class="muted resource-footnote">图片创作使用本人服务。生成后可在任务记录中选择商品与图片位置，确认替换。</p>
      </section></div>`;
  }
  if(page.id==='rankings')return '<div class="secondary-workspace pending-workspace"><p class="surface secondary-empty" role="status">销量榜单暂未接入</p></div>';
  return null;
}
