import {icon} from './web-shell.js';
import {pathFor} from './web-filters.js';

// Empty states verified without any TikTok grant. A website session, a shop
// binding and each kind of third-party authorization have distinct scopes.
const publishTabs = [['','发视频'],['data','视频数据'],['accounts','账号']];

function empty(page,heading,description,action,note) {
  return `<section class="ops-panel web-auth-required web-ads-empty">
    <div class="ads-symbol">${icon(page,26)}</div>
    <h3>${heading}</h3><p>${description}</p>
    ${action}
    ${note?`<small>${note}</small>`:''}
  </section>`;
}
const connect=(title)=>`<button class="primary" type="button" disabled>${title}</button>`;

function publishing(tab,sample) {
  const controls=publishTabs.map(([key,title])=>`<button type="button" data-publish-tab="${key}" aria-pressed="${tab===key}">${title}</button>`).join('');
  return `<p>将视频发布到 TikTok 账号，查看已发布视频的表现。</p>
    <div class="product-pair web-ads-tabs" role="group" aria-label="发布与账号">${controls}</div>
    ${sample?`<section class="pub-work" data-publishing aria-busy="true"><p role="status">正在读取模拟发布账号…</p></section>`:
      (tab==='accounts'?'<h3>TikTok 账号</h3>':'')+empty('ads/publish',tab==='accounts'?'还没有连 TikTok 账号':'先连接你的 TikTok 账号',
      '需要使用准备发布视频的 TikTok 账号登录并同意授权。',connect('连接 TikTok 账号'),
      'TikTok 发布授权待接入。店铺或广告账户的授权不包含视频发布权限。')}`;
}
export function adsMarkup(view,publishingSample=false,advertisingSample=false,adDetached=false) {
  const {page,tab}=view;
  let body;
  if(page==='ads/publish')body=publishing(tab||'',publishingSample);
  else if(page==='ads'&&advertisingSample)body=`<section class="ad-work" data-advertising aria-busy="true"><p role="status">正在读取模拟广告计划…</p></section>`;
  else if(advertisingSample&&adDetached&&['ads/bc','ads/rules'].includes(page))
    body=empty(page,'还没有连接广告账户',page==='ads/bc'?'连接广告户后可查看所属的商务中心。':'连接广告户后可查看计划并试运行规则。',
      `<a class="web-ads-link" data-go-ads href="${pathFor('ads')}">去连接广告户</a>`,'仅限本机模拟，不会更改实际投放。');
  else if(page==='ads/bc'&&advertisingSample)body=`<section class="ad-work bc-work" data-ad-center aria-busy="true"><p role="status">正在读取模拟商务中心…</p></section>`;
  else if(page==='ads/rules'&&advertisingSample)body=`<section class="ad-work rule-work" data-ad-rules aria-busy="true"><p role="status">正在读取本机规则…</p></section>`;
  else if(page==='ads/bc')body=`<div class="web-between"><p>查看已连接广告户所属的商务中心。</p>
    <button type="button" data-bc-refresh>${icon('sync',16)} 刷新</button></div>
    ${empty(page,'先在「TikTok 广告」里连接广告户','商务中心根据已连接的广告户显示。',
      '<button class="primary" type="button" data-go-ads>去连接广告户</button>','广告账户授权待接入。')}
    <p data-bc-status role="status"></p>`;
  else if(page==='ads/rules')body=`<p>根据条件调整 GMV Max 计划开关、日预算和 ROI 目标。新规则先试运行，只记录预计的调整。</p>
    ${empty(page,'还没有连接广告账户','先在「TikTok 广告」连接广告账户，再为其中的计划创建规则。',
      `<a class="web-ads-link" href="${pathFor('ads')}">去连接广告账户</a>`,'广告与规则服务待接入，当前不会执行规则。')}`;
  else body=`<p>连接广告账户后可查看 GMV Max 和其他广告的花费、订单及 ROI。批量开关、调整日预算和 ROI 目标或删除计划会立即影响 TikTok 投放。</p>
    ${empty('ads','还没有连接广告账户','连接后可查看计划表现、调整预算和设置自动规则。',connect('连接广告账户'),
      '广告账户授权待接入。绑定店铺不会授予广告账户访问权限。')}`;
  return `<div data-ads-access class="web-ads">${body}</div>`;
}
