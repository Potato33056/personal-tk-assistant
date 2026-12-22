import {icon} from './web-shell.js';
import {globeMarkup,installGlobe} from './web-intro-globe.js';

// Fixed public examples. Never pass a shop snapshot or request merchant data here.
const topics=[['home','总览'],['shield','店铺安全'],['funds','保证金']];
const safety=[
  ['shops','店铺状态','按状态找店','分开查看正常、限单、未出村、二审和封店的店铺。'],
  ['health','健康与评价','核对健康分和差评','按店查看健康分、近 30 天差评和未回复的评价。'],
  ['violations','违规与申诉','留意申诉期限','查看处罚和已有建议。可申诉且 3 天内到期的记录标红。'],
  ['products','侵权商品','排查商品风险','查看图片、标题或品牌词匹配的疑似侵权商品。']
];
const deposits=[
  ['funds','分币种查余额','按币种分别查看已同步的金额，未同步的店铺单独标明。'],
  ['closed','核对封店余额和冻结金额','按店核对保证金余额，冻结金额以平台明细为准。'],
  ['pending','查流水和退款进度','打开店铺明细查看收支和退款单。星轨样表导出仅限模拟店。']
];
const currencies=[
  ['美元','USD','$28,400','美国','冻结 $1,200'],
  ['英镑','GBP','£6,200','英国','未冻结'],
  ['马币','MYR','RM14,500','马来西亚','冻结 RM800']
];
const examples=['在用 7 家 · 待处理违规 12 条 · 搁置 1 家','健康分 96.8 · 临期申诉 1 条 · 未回复差评 3 条',
  'USD 28,400 · GBP 6,200 · MYR 14,500'];
const hints=[
  ['同步','在插件中登录并确认绑定'],['健康','先在健康与评价开启统计'],['申诉','3 天内到期标红'],
  ['保证金','封店余额单列'],['侵权','按商品查看疑似风险'],['站点','按国家或地区筛选店铺']
];
const number=i=>String(i+1).padStart(2,'0');
function summary(i,caption,content,notes,more) {
  const [key,title]=topics[i];
  return `<button type="button" class="intro-summary" data-topic="${i}" aria-label="了解${title}">
    <span class="intro-cap"><span class="intro-symbol">${icon(key,21)}</span>
      <span><strong>${title}</strong><small>${caption}</small></span><small>演示数据</small></span>
    ${content}
    <span class="intro-notes">${notes.map(([name,detail])=>`<span><b>${name}</b><span>${detail}</span></span>`).join('')}</span>
    <span class="intro-more">${more}<span aria-hidden="true">→</span></span></button>`;
}
function overview() {
  const health=summary(1,'违规 · 申诉 · 差评',`
    <span><span class="intro-amount">96.8<small> 分</small></span><small>店铺健康分</small></span>
    <svg class="intro-trend" aria-hidden="true" viewBox="0 0 300 46" preserveAspectRatio="none">
      <defs><linearGradient id="score-wash" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".18"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
        <path id="score-line" d="M4 38C33 37 45 16 76 19S122 9 152 13S195 6 222 10S266 4 295 7"/></defs>
      <path fill="url(#score-wash)" d="M4 38C33 37 45 16 76 19S122 9 152 13S195 6 222 10S266 4 295 7V46H4Z"/>
      <use href="#score-line" fill="none" stroke="currentColor" stroke-width="2"/>
      <circle cx="295" cy="7" r="4" fill="currentColor"/></svg>
    <span class="intro-stats">${['待处理违规','临期申诉','未回复差评'].map((s,j)=>
      `<span><small>${s}</small><b>${[2,1,3][j]} 条</b></span>`).join('')}</span>`,
    [['店铺状态','正常、限单、二审、封店等'],['申诉提醒','3 天内到期标红'],['侵权商品','比对图片和标题']],'了解 4 项安全检查');
  const money=summary(2,'余额 · 冻结 · 流水',`
    <span><span class="intro-amount">${currencies[0][2]}</span><small>美国店铺保证金 · 美元</small></span>
    <span class="intro-ratio"><small>未冻结 95.8%</small><small>已冻结 4.2%</small></span>
    <span class="intro-stats">${currencies.map(([name,code,amount])=>
      `<span><small>${name} ${code}</small><b>${amount}</b></span>`).join('')}</span>`,
    [['分币种','不同币种分开统计'],['冻结金额','单列冻结部分'],['收支流水','查看充值、扣款和提现']],'了解保证金明细');
  return `<article class="intro-overview" aria-label="多店总览">${health}${globeMarkup()}${money}</article>`;
}
function spotlight(isSafety) {
  const keys=isSafety?safety:deposits;
  const title=isSafety?'从店铺状态查到申诉期限':'逐笔核对保证金和退款';
  return `<div class="intro-details"><small>${isSafety?'店铺安全':'保证金'} · ${keys.length} 项</small>
    <h3>${title}</h3>
    ${keys.map(([key,...entry],i)=>{
      const [name,description]=entry.slice(-2);
      return `<a href="/tk/${isSafety?key:'deposits'}" ${isSafety?`data-safety-link="${i}"`:''}>
        <small>${number(i)}</small><span class="intro-symbol">${icon(key,20)}</span>
        <span><b>${name}</b><small>${description}</small></span><span aria-hidden="true">→</span></a>`;
    }).join('')}
  </div>`;
}
function security() {
  return `<article class="intro-details-page" aria-label="店铺安全" hidden>
    <div class="intro-radar">
      <div class="intro-key"><small>演示数据</small><small>${icon('deadline',15)} 申诉 3 天内到期标红</small></div>
      <div class="intro-orbits" aria-hidden="true">
        <div class="intro-sweep"></div>
        ${safety.map(([key,title],i)=>`<div class="intro-target" ${i?'hidden':''}>
          ${icon(key,30)}<small>${i+1} / 4</small><b>${title}</b></div>`).join('')}
      </div>
      <div role="group" aria-label="安全检查演示" class="intro-steps">
        ${safety.map(([,title],i)=>`<button type="button" data-step="${i}" aria-label="${title}" aria-pressed="${!i}">${number(i)}</button>`).join('')}
        <button type="button" data-step-pause>暂停</button>
      </div>
    </div>${spotlight(true)}</article>`;
}
function deposit() {
  return `<article class="intro-details-page intro-deposit" aria-label="保证金" hidden>
    <div class="intro-flow">
      <div class="intro-cards">${currencies.map(([label,code,value,site,state])=>
        `<div><small>${label} ${code}</small><b>${value}</b><small>${site}店铺</small><small>${state}</small></div>`).join('')}</div>
      <svg viewBox="0 0 600 144" preserveAspectRatio="none" aria-hidden="true">
        <g fill="none" stroke-width="1.6">
          <path d="M100 1 Q100 48 300 66 M300 1V66 M500 1 Q500 48 300 66"/>
          <path d="M300 66 Q150 80 150 143" class="flow-free"/>
          <path d="M300 66 Q450 80 450 143" class="flow-locked"/>
        </g>
        <circle cx="300" cy="66" r="10" stroke-width="2"/><circle cx="300" cy="66" r="4"/>
      </svg>
      <div class="intro-split"><span><small>美国店铺 · 未冻结</small><b>95.8%</b></span><span><small>美国店铺 · 已冻结</small><b>4.2%</b></span></div>
      <small>演示数据 · 占比仅按美元计算</small>
    </div>${spotlight(false)}</article>`;
}
function guide(guest) {
  return `<section class="ops-panel web-intro">
    <h3>从绑定店铺到查看待办</h3>
    <ol>
      <li><strong>登录星轨插件</strong><p>在各店铺的浏览器使用同一个星轨账号。健康统计和商品自动同步可分别开启。</p></li>
      <li><strong>打开商家后台并确认绑定</strong><p>首次绑定或撤销后重绑时，在「扣分违规」或「差评管理」选择「同步当前店铺」，核对店名和站点后确认。请保持商家后台登录。</p></li>
      <li><strong>在网页查看最近一次同步</strong><p>插件登录后，已绑定且在用的店铺会按权限自动同步。保证金、回款和店铺经营数据独立更新。网页刷新只读取已有记录，请核对各项同步时间。</p></li>
    </ol>
    <div class="operations-controls"><a href="/tk/health">健康与评价</a>查看健康分、近 30 天差评和回复情况。</div>
    <div class="operations-controls"><a href="/tk/violations">违规记录</a>查看申诉截止时间、处罚和已有的处理建议。3 天内到期的可申诉记录标红。</div>
    ${guest?`<div class="operations-controls"><small>数据大盘示例</small><b data-example>${examples[0]}</b></div>`:''}
  </section>`;
}
export function introduction(guest) {
  return `<section class="intro-feature">
    <div class="web-title"><b>星轨 · TK运营中心</b><h2 tabindex="-1">功能介绍</h2></div>
    <h3><span>店铺安全</span>与<em>保证金</em>，<wbr>多店一起看</h3>
    <p>在商家后台登录星轨插件并绑定店铺，<wbr>就能在这里查看同步的数据。</p>
    ${guest?`<div role="group" class="intro-topics" aria-label="介绍主题">
      ${topics.map(([key,s],i)=>`<button type="button" data-intro="${i}" aria-pressed="${!i}">${icon(key,16)}${s}</button>`).join('')}</div>
    ${overview()}${security()}${deposit()}`:`<article class="intro-details-page" aria-label="功能导航">${spotlight(true)}${spotlight(false)}</article>`}
    <ul class="intro-hints" aria-label="使用提示">${hints.map(([name,hint])=>`<li><b>${name}</b>${hint}</li>`).join('')}</ul>
    <div class="intro-links">${[['','进入数据大盘 →'],['/shops','店铺管理'],['/violations','违规记录'],['/products','侵权商品'],['/deposits','保证金管理']].map(
      ([url,title])=>`<a href="/tk${url}">${title}</a>`).join('')}</div>
  </section>${guide(guest)}`;
}

export function mountGlobe(root) {
  const panel=root.querySelector('.intro-feature');
  const tabs=panel.querySelectorAll('[data-intro]');
  const topics=panel.querySelectorAll('article');
  const steps=panel.querySelectorAll('[data-step]');
  const links=panel.querySelectorAll('[data-safety-link]');
  const targets=panel.querySelectorAll('.intro-target');
  const sweep=panel.querySelector('.intro-sweep');
  const pause=panel.querySelector('[data-step-pause]');
  let current=0;
  function showStep(n){
    current=n;
    steps.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(n===i));
      targets[i].hidden=n!==i;
      links[i].toggleAttribute('data-active',n===i);
    });
  }
  for(const [i,control] of [...steps.entries(),...links.entries()]){
    const activate=()=>showStep(i);
    control.addEventListener('pointerenter',activate);
    control.addEventListener('focus',activate);
    if(control.matches('button'))control.addEventListener('click',activate);
  }
  pause.addEventListener('click',()=>{
    const paused=topics[1].toggleAttribute('data-paused');
    pause.textContent=paused?'播放':'暂停';
  });
  sweep.addEventListener('animationiteration',()=>showStep((current+1)%steps.length));
  showStep(0);
  panel.addEventListener('click',event=>{
    const b=event.target.closest('[data-intro],[data-topic]');
    if(!b)return;
    const topic=Number(b.dataset.intro??b.dataset.topic);
    tabs.forEach((tab,i)=>{
      tab.setAttribute('aria-pressed',String(i===topic));
      topics[i].hidden=i!==topic;
    });
    root.querySelector('[data-example]').textContent=examples[topic];
    if(b.hasAttribute('data-topic')){
      tabs[topic].focus({preventScroll:true});
      panel.querySelector('.intro-topics').scrollIntoView({block:'nearest'});
    }
  });
  installGlobe(panel);
}
