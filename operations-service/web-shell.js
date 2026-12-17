import {pages,pathFor} from './web-filters.js';

const symbols = {
  edit:'M14 5l5 5 M4 16 16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1z',
  home:'M3 3h7v9H3z M14 3h7v5h-7z M3 16h7v5H3z M14 12h7v9h-7z',
  intro:'M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3z M12 7v14',
  shops:'M4 11v10h16V11 M2 10l2-7h16l2 7q-3 4-5 0-3 4-5 0-3 4-5 0-3 4-5 0 M9 21v-6h6v6',
  health:'M3 12h5l3-8 3 16 3-8h4',
  deposits:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 9l4 4 4-4 M9 14h6 M12 13v4',
  funds:'M3 7h18v13H3z M3 7l14-4v4 M21 11h-6a2 2 0 0 0 0 5h6',
  closed:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M6 6l12 12',
  paid:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M9 15l2 2 4-4',
  month:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M8 15h8',
  deadline:'M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M12 9v4l3 2 M3 6l4-4 M17 2l4 4 M7 20l-1 2 M17 20l1 2',
  violations:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M12 7v6 M12 16v.1',
  shield:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
  pending:'M4 5h3m10 0h3v16H4V5 M8 3h8v4H8z M8 12h8 M8 16h5',
  reviews:'M3 4h18v13H9l-6 4z M7 9h10 M7 13h7',
  rate:'M4 20V5 M4 20h17 M8 13l4-4 3 3 6-8',
  products:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 5l9 5',
  keywords:'M3 3h10l8 8-10 10-8-8z M8 8h.1',
  'penalty-library':'M4 3h13v17H4z M8 7h5 M8 11h5 M20 6v15',
  selection:'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M6 11h2l2-4 2 6 2-3',
  ads:'M3 9h5l12-5v16L8 15H3z M8 9v6l2 6H6l-2-6',
  'ads/rules':'M3 6h18 M3 12h18 M3 18h18 M7 4v4 M16 10v4 M10 16v4',
  'ads/publish':'M4 3h16v18H4z M10 8l6 4-6 4z',
  'ads/bc':'M3 7h18v13H3z M8 7V4h8v3 M3 11l9 3 9-3 M12 12v4',
  rail:'M3 4h18v16H3z M10 4v16',
  top:'M3 4h18v16H3z M3 10h18',
  menu:'M3 5h18M3 12h18M3 19h18',
  close:'M5 5l14 14M19 5L5 19',
  theme:'M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10z',
  density:'M4 7h16M4 12h16M4 17h16M12 2v2m-2-2 2 2 2-2M12 22v-2m-2 2 2-2 2 2',
  refresh:'M20 10a8 8 0 1 0 0 4M20 4v6h-6',
  logout:'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
  sync:'M3 10h4l3-6 4 16 3-9h4',
  log:'M5 3h14v16q0 2-2 2H5z M9 8h6 M9 12h6 M9 16h4',
  external:'M10 5H4v15h15v-6 M14 4h6v6 M20 4l-9 9'
};
export const icon=(key,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${symbols[key]||symbols.home}"/></svg>`;

const commonGroups = [['店铺',['shops','health','deposits','funds']],['风控',['violations','products','keywords','penalty-library']],
  ['选品与货源',['selection','sourcing']]];
function navigation(page,guest) {
  const groups=[...commonGroups,guest?['广告',['ads','ads/rules']]:
    ['广告与视频',['ads','ads/rules','ads/publish','ads/bc']]];
  const badge=key=>{
    const label=key==='ads'?'内测':['deposits','funds','products','sourcing'].includes(key)?'新':'';
    return label?` data-${guest||key==='sourcing'?'mobile':'nav'}-badge="${label}"`:'';
  };
  const anchor=key=>key==='sourcing'?`<a href="https://huopan.91jiguang.com/" title="极光货盘" target="_blank" rel="noopener noreferrer"${badge(key)}>${icon('external')}<span>极光货盘</span></a>`:
    `<a href="${pathFor(key)}" title="${pages[key]}"${badge(key)} ${key===page?'aria-current="page"':''}>${icon(key)}<span>${pages[key]}</span></a>`;
  return `<nav class="web-nav" aria-label="TK运营中心"><strong>星轨</strong>
    ${anchor('home')}${anchor('intro')}
    ${groups.map(([name,keys])=>`<details class="web-group"><summary>${name}</summary>
      <div><span class="web-group-name" aria-hidden="true">${name}</span>${keys.map(anchor).join('')}</div></details>`).join('')}
    <button type="button" data-rail-fold></button></nav>`;
}

export function installShell(root) {
  const slot=root.querySelector('#nav-slot');
  const tools=root.querySelector('#site-tools');
  const button=root.querySelector('[data-layout]');
  const desktop=matchMedia('(min-width:1025px)');
  const toggle=root.querySelector('[data-mobile-nav]');
  const presentation=root.querySelector('[data-intro-menu]');
  const back=root.querySelector('[data-intro-back]');
  let compactIntro=false;
  toggle.innerHTML=icon('menu',20);
  // Keep the native selects and account controls. Icons only replace their
  // visual labels where the full text would wrap the toolbar onto extra rows.
  for(const [selector,symbol] of [['#site-tools summary','log'],['#session [data-action=refresh]','refresh'],['#session [data-action=logout]','logout']]){
    const control=root.querySelector(selector);
    control.title=control.textContent.trim();
    control.setAttribute('aria-label',control.title);
    control.insertAdjacentHTML('afterbegin',icon(symbol));
  }
  for(const select of root.querySelectorAll('#appearance select')){
    select.parentElement.insertAdjacentHTML('afterbegin',icon(select.name));
  }
  let drawer;
  function closeMenu() {
    if (!drawer) return;
    const nav=drawer.querySelector('.web-nav');
    drawer.close();
    drawer.remove();
    drawer=null;
    slot.append(nav);
    toggle.setAttribute('aria-expanded','false');
  }
  toggle.addEventListener('click',()=>{
    const nav=slot.querySelector('.web-nav');
    if (desktop.matches || !nav || drawer) return;
    dismiss(null);
    // Move the existing links into a modal. Only one set of routes and one
    // current item exist, even after a resize or a change of session.
    drawer=document.createElement('dialog');
    drawer.className='mobile-navigation';
    drawer.setAttribute('aria-label','运营中心菜单');
    drawer.innerHTML=`<button type="button" aria-label="收起菜单" autofocus>${icon('close',20)}</button><div></div>`;
    const content=drawer.querySelector('div');
    content.append(nav,tools.querySelector('details:last-of-type section').cloneNode(true));
    drawer.querySelector('button').addEventListener('click',closeMenu);
    drawer.addEventListener('click',event=>{if(event.target===drawer)closeMenu();});
    drawer.addEventListener('cancel',event=>{event.preventDefault();closeMenu();});
    slot.append(drawer);
    toggle.setAttribute('aria-expanded','true');
    drawer.showModal();
  });
  let mode='top';
  try {const saved=localStorage.getItem('xinggui.web.layout');if (['rail','fold'].includes(saved)) mode=saved;} catch {}
  function layout(save=false) {
    closeMenu();
    const state=desktop.matches && !compactIntro ? mode:'top';
    const side=state!=='top';
    root.dataset.layout=state;
    if(save) {
      try {localStorage.setItem('xinggui.web.layout',mode);} catch {
        root.querySelector('#appearance-error').textContent='布局仅在本次打开时有效。';
      }
    }
    button.innerHTML=icon(side?'top':'rail');
    button.title=side?'切换顶部布局':'切换侧栏布局';
    button.setAttribute('aria-label',button.title);
    toggle.hidden=compactIntro||desktop.matches||!slot.querySelector('.web-nav');
    presentation.hidden=root.dataset.view!=='intro';
    back.hidden=!compactIntro;
    root.toggleAttribute('data-intro-focus',compactIntro);
    if(!presentation.hidden){
      presentation.title=compactIntro?'展开完整菜单':'收起菜单进入全屏演示';
      presentation.setAttribute('aria-label',presentation.title);
      presentation.setAttribute('aria-expanded',String(!compactIntro));
      presentation.innerHTML=icon(compactIntro?'menu':'close',18);
    }
    for(const menu of slot.querySelectorAll('details')) menu.open=side||!desktop.matches;
    const fold=slot.querySelector('[data-rail-fold]');
    if(!fold) return;
    fold.title=state==='fold'?'展开侧栏':'收起侧栏';
    fold.setAttribute('aria-label',fold.title);
    fold.innerHTML=icon('rail')+'<span>'+fold.title+'</span>';
  }
  desktop.addEventListener('change',()=>layout());
  presentation.addEventListener('click',()=>{
    if(root.dataset.view!=='intro')return;
    dismiss(null);
    compactIntro=!compactIntro;
    layout();
    if(!desktop.matches&&!compactIntro)toggle.click();
  });
  button.addEventListener('click',()=>{mode=mode==='top'?'rail':'top'; layout(true);});
  slot.addEventListener('click',event=>{
    if(drawer && event.target.closest('a[href]') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) closeMenu();
    if(event.target.closest('[data-rail-fold]')) {
      mode=mode==='rail'?'fold':'rail';
      layout(true);
    }
  });
  function dismiss(except,keyboard=false) {
    for (const menu of root.querySelectorAll('.web-header details[open]')) {
      if (menu.contains(except) || (menu.closest('#nav-slot') && (!desktop.matches || root.dataset.layout!=='top'))) continue;
      menu.open=false;
      if(keyboard) menu.querySelector('summary').focus();
    }
  }
  document.addEventListener('click',event=>dismiss(event.target));
  document.addEventListener('focusin',event=>dismiss(event.target));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !root.querySelector('dialog[open]')) dismiss(null,true);
  });
  return (page,guest=false)=>{
    closeMenu();
    if(page!=='intro'||root.dataset.view!==page)compactIntro=page==='intro';
    root.dataset.view=page||'login';
    slot.innerHTML=page?navigation(page,guest):'';
    tools.hidden=!page;
    root.querySelector('#guest-login').hidden=!guest;
    layout();
  };
}

function installButton(available) {
  return `<button type="button" data-plugin-site ${available?'title="在新标签页打开星轨插件安装页"':
    'disabled title="请使用配套的星轨验收包，当前未提供下载地址。"'}>下载插件</button>`;
}

export function demoExportGuide(guest,hasPluginSite,action='export') {
  const help=guest?'登录星轨后，用插件确认绑定店铺，即可在这里查看自己的记录。':
    '在星轨插件中登录同一账号，进入商家后台确认绑定店铺后，再查看自己的记录。';
  const intro=action==='shelf'?'演示数据仅供查看，未变更店铺状态。':
    action==='remark'?'演示店铺仅供查看，绑定店铺后即可编辑备注。':'演示数据仅供查看，未生成文件。';
  return `<p>${intro}</p><p>${help}</p>
    ${guest||hasPluginSite?'':'<p class="web-note">当前未配置下载地址，请使用配套的星轨验收包。</p>'}
    <div class="operations-controls">
      <button type="button" data-close>先看看</button>
      ${guest?'<button type="button" class="primary" data-login>登录星轨</button>':installButton(hasPluginSite)}
    </div>`;
}

export function firstUse(demo,guest,hasPluginSite=false) {
  const title=guest?'这是演示数据':demo?'正在查看演示数据':'还没有绑定店铺';
  const description=guest ? '登录星轨后，在商家后台用插件确认绑定店铺，即可在这里查看已同步的数据。' :
    '在星轨插件登录同一账号，打开商家后台，在「扣分违规」或「差评管理」点「同步当前店铺」并确认绑定。';
  return `<section class="ops-panel web-first" data-demo-guide>
    <b class="web-pill" data-tone="warning">${demo?'演示':'首次使用'}</b>
    <div><h3>${title}</h3><p>${description}</p></div>
    <div class="operations-controls">
    ${guest?'<button type="button" class="primary" data-login>登录</button>':'<button type="button" class="primary" data-demo-refresh>已登录插件，刷新</button>'}
    ${installButton(hasPluginSite)}
    <a href="/tk/intro">看功能介绍</a>
    ${guest?'':`<button type="button" data-demo-toggle>${demo?'查看我的店铺':'查看演示数据'}</button>`}</div></section>`;
}
