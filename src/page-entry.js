// Automatic page entry and per-page surfaces. Business controls stay disabled until their original flow is connected.
(() => {
  if(globalThis.__tkPersonalEntryInstalled)return;
  globalThis.__tkPersonalEntryInstalled=true;
  const rootId='tk-personal-page-root';
  let flags={},policy,root,shadow,frame,drawer,entry,toolbox,lastUrl='',busy=false,epoch=0,sellerId='',retiring=false,stopped=false,mini=false;
  let storedOverflow=null,timer,entryPosition=null,sellerScope=null,panelId='';
  const styles=`:host {
      color-scheme: light dark;
      --surface: light-dark(#fff, #161f2c);
      --soft: light-dark(#eef2f7, #202c3d);
      --ink: light-dark(#142236, #e7edf7);
      --muted: light-dark(#53647a, #a6b6cd);
      --line: light-dark(#dce3ed, #334159);
      --accent: light-dark(#1954c9, #92b5ff);
      --on-accent: light-dark(#fff, #101b2c);
      color: var(--ink);
      font: 14px/1.5 "Segoe UI", "Microsoft YaHei UI", sans-serif;
    }
    * { box-sizing: border-box }
    button, input { font: inherit; color: inherit }
    button {
      cursor: pointer; background: var(--surface); border: 1px solid var(--line); border-radius: 8px;
      padding: 7px 10px; transition: background-color 140ms, border-color 140ms;
    }
    button:hover:enabled { background: var(--soft); border-color: var(--accent) }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
    button:disabled, input:disabled { opacity: .7; cursor: default }
    .entry {
      position: fixed; right: 24px; top: 48%; z-index: 2147483500;
      display: flex; align-items: center; gap: 9px; padding: 6px 11px 6px 6px;
      box-shadow: 0 5px 18px #17273d24; color: var(--ink); font-weight: 650;
      touch-action: none; user-select: none;
    }
    .badge {
      display: grid; place-items: center; width: 34px; height: 34px; border-radius: 7px;
      background: var(--accent); color: var(--on-accent); font-size: 18px;
    }
    .tools {
      position: fixed; left: 24px; bottom: 24px; z-index: 2147483499;
      max-width: min(760px, calc(100vw - 48px)); max-height: 45vh; overflow: auto;
      display: flex; flex-direction: column; gap: 8px;
    }
    .tool {
      padding: 12px 14px; border: 1px solid var(--line); border-radius: 8px;
      background: var(--surface); box-shadow: 0 4px 12px #17273d18;
    }
    .tool-head { display: flex; align-items: center; justify-content: space-between; gap: 13px }
    .tool h3 { margin: 0; font-size: 14px; font-weight: 650 }
    .tool small { font-size: 12px; color: var(--muted) }
    .tool-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 9px }
    .tool label { display: flex; align-items: center; gap: 7px }
    .tool input { accent-color: var(--accent) }
    .tool input[type=number] { width: 70px }
    .close-tool { padding: 1px 8px; font-size: 18px }
    .overlay { position: fixed; inset: 0; z-index: 2147483600; display: flex; justify-content: flex-end; background: #0a152773 }
    .drawer { position: relative; width: 90vw; height: 100dvh; background: var(--surface); box-shadow: -12px 0 38px #0a152733 }
    .drawer iframe { display: block; width: 100%; height: 100%; border: 0 }
    .close {
      position: absolute; top: 11px; right: 13px; z-index: 2;
      width: 40px; height: 40px; padding: 0; font-size: 24px; line-height: 1;
    }
    .overlay[hidden], .tool.collapsed .tool-controls, .tool.collapsed small { display: none }
    .official-editor-status { position: fixed; z-index: 2147483599; bottom: 18px; right: 18px; max-width: min(330px,calc(100vw - 36px)); padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 6px 20px #0a15272a }
    .official-editor-status p { margin: 0 0 8px }
    @media (max-width: 540px) {
      .drawer { width: 100vw }
      .close { top: 8px; right: 8px; width: 44px; height: 44px }
      .entry { right: 12px; padding: 5px }
      .entry .name { display: none }
      .tools { left: 12px; bottom: 12px; max-width: calc(100vw - 24px) }
    }
    @media (prefers-reduced-motion: reduce) { button { transition: none } }`;
  function send(message){return chrome.runtime.sendMessage(message).catch(()=>null);}
  function lockPage(){if(storedOverflow===null){storedOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';}}
  function unlockPage(){if(storedOverflow!==null){document.documentElement.style.overflow=storedOverflow;storedOverflow=null;}}
  function destroyFrame(){frame?.remove();frame=null;drawer?.remove();drawer=null;busy=false;retiring=false;panelId='';unlockPage();entry?.setAttribute('aria-expanded','false');}
  function close(manual=true){if(manual&&busy&&!confirm('有任务正在进行，关闭会停止本地等待，服务端请求不一定取消。是否继续关闭？'))return;destroyFrame();}
  function invalidate(){
    epoch++;send({type:'PAGE_CONTEXT_CHANGED',epoch});
    if(!frame)return;
    if(busy){retiring=true;drawer.hidden=true;unlockPage();setTimeout(()=>{if(retiring)destroyFrame();},5000);}
    else destroyFrame();
  }
  function ensureRoot(){
    if(root?.isConnected)return;
    root=document.createElement('div');root.id=rootId;shadow=root.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=styles;shadow.append(style);document.documentElement.append(root);
  }
  async function applyOfficialEditorSuggestions(){
    if(!/^\/product\/(?:local\/)?edit\/\d+$/.test(location.pathname))return;
    const editorEpoch=epoch;
    const claimed=await send({type:'CLAIM_OFFICIAL_EDITOR'});
    if(epoch!==editorEpoch||!claimed||claimed.ok&&!claimed.data)return;
    if(claimed.ok&&claimed.data.url!==location.href)return;
    ensureRoot();
    const banner=document.createElement('aside'),status=document.createElement('p'),closeButton=document.createElement('button');
    banner.className='official-editor-status';
    status.setAttribute('role','status');
    closeButton.type='button';closeButton.textContent='关闭';
    closeButton.addEventListener('click',()=>banner.remove());
    banner.append(status,closeButton);shadow.append(banner);
    if(!claimed.ok){status.textContent=claimed.error;return;}

    status.textContent='正在等待商家页面的官方 AI 建议…';
    // v3.2.2 ProductEdit: locate suggestion controls in the native form and skip brand fields.
    const sourceControls='form .core-btn-secondary.core-btn-size-small, form .cursor-pointer.text-neutral-text1.text-body-s-medium.flex.items-center';
    const aiLabel=/(?:AI\s*建议|AI\s+suggestions?)/i;
    const requestLabel=/^(?:(?:使用|查看|生成)\s*)?AI\s*建议$|^(?:(?:get|view|generate)\s+)?AI\s+suggestions?$/i;
    const applyLabel=/^(?:应用|apply)(?:\s*AI\s*(?:建议|suggestions?))?$/i;
    const requested=new Set(),applied=new Set();
    const active=()=>banner.isConnected&&location.href===claimed.data.url&&epoch===editorEpoch;
    const startedAt=Date.now(),deadline=startedAt+15000;
    const visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility==='visible';
    let lastClick=0;
    while(active()&&Date.now()<deadline){
      if([...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(visible)){
        status.textContent='请先处理商家页面的弹窗，再检查官方建议。';return;
      }
      for(const control of document.querySelectorAll(sourceControls)){
        const field=control.closest('div[id]');
        const label=field?.querySelector('label')?.innerText||'';
        if(!active())return;
        if(!field||!label||/(?:品牌|brand|แบรนด์)/i.test(field.id+' '+label)||control.matches(':disabled,[disabled],[aria-disabled="true"]')||
          control instanceof HTMLButtonElement&&control.type==='submit'||!visible(control))continue;
        const name=(control.innerText||'').replace(/\s+/g,' ').trim();
        if(applyLabel.test(name)&&!applied.has(field.id)&&(requested.has(field.id)||aiLabel.test(name)||aiLabel.test(field.innerText))){
          applied.add(field.id);control.click();lastClick=Date.now();
        }else if(requestLabel.test(name)&&!requested.has(field.id)&&!applied.has(field.id)){
          requested.add(field.id);control.click();lastClick=Date.now();
        }
      }
      if(applied.size&&[...requested].every(id=>applied.has(id))&&Date.now()-lastClick>1000&&Date.now()-startedAt>=8000)break;
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    if(!active())return;
    status.textContent=applied.size?`已触发 ${applied.size} 项官方建议的应用。请检查表单，在商家页面确认更新。`:
      '未找到可应用的官方 AI 建议。请在商家编辑页检查。';
  }
  function open(view){
    reconcile();
    if(!policy.canOpenMain)return;
    if(retiring)return;
    ensureRoot();
    if(frame){
      drawer.hidden=view?false:!drawer.hidden;
      if(drawer.hidden)unlockPage();else lockPage();
      entry?.setAttribute('aria-expanded',String(!drawer.hidden));
      if(view&&!busy)void send({type:'PANEL_OPEN_VIEW',panelId,view});
      return;
    }
    drawer=document.createElement('div');drawer.className='overlay';drawer.id='personal-tk-aurora-panel';
    const panel=document.createElement('section');panel.className='drawer';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','TK极光');
    frame=document.createElement('iframe');panelId=crypto.randomUUID();const url=new URL(chrome.runtime.getURL('app.html'));url.searchParams.set('embedded','1');url.searchParams.set('epoch',String(epoch));url.searchParams.set('panel',panelId);if(view||policy.defaultView==='opportunities')url.searchParams.set('view',view||policy.defaultView);frame.src=url.href;frame.title='TK极光 · 个人试用版';
    const openingFrame=frame;frame.addEventListener('load',()=>{if(frame===openingFrame&&!drawer?.hidden)openingFrame.focus();});
    const closeButton=document.createElement('button');closeButton.className='close';closeButton.textContent='×';closeButton.setAttribute('aria-label','关闭');closeButton.onclick=()=>close();
    panel.append(frame,closeButton);drawer.append(panel);drawer.addEventListener('click',event=>{if(event.target===drawer)close();});shadow.append(drawer);lockPage();entry?.setAttribute('aria-expanded','true');
  }
  function makeEntry(){
    if(!policy.mainEntry)return;
    entry=document.createElement('button');entry.className='entry';entry.dataset.openMain='';entry.setAttribute('aria-label','TK极光');entry.setAttribute('aria-expanded',String(!!frame&&!drawer?.hidden));
    const badge=document.createElement('span');badge.className='badge';badge.textContent='极';badge.setAttribute('aria-hidden','true');const name=document.createElement('span');name.className='name';name.textContent='TK极光';entry.append(badge,name);
    let start=null,moved=false;
    entry.addEventListener('pointerdown',event=>{if(event.button!==0)return;start={x:event.clientX,y:event.clientY,left:entry.getBoundingClientRect().left,top:entry.getBoundingClientRect().top};moved=false;entry.setPointerCapture(event.pointerId);});
    entry.addEventListener('pointermove',event=>{if(!start)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)+Math.abs(dy)>5)moved=true;if(moved){entryPosition={left:Math.max(0,Math.min(innerWidth-entry.offsetWidth,start.left+dx)),top:Math.max(0,Math.min(innerHeight-entry.offsetHeight,start.top+dy))};entry.style.right='auto';entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';}});
    entry.addEventListener('pointerup',()=>{start=null;});entry.addEventListener('pointercancel',()=>{start=null;});entry.addEventListener('click',()=>{if(moved){moved=false;return;}open();});shadow.append(entry);
    entryPosition??={left:Math.max(0,Math.min(260,innerWidth-260)),top:Math.max(0,innerHeight-220)};entry.style.right='auto';entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';
  }
  function makeTools(){
    if(!policy.tools.length)return;
    toolbox=document.createElement('aside');toolbox.className='tools';toolbox.setAttribute('aria-label','极光页面工具');
    for(const tool of policy.tools){
      const section=document.createElement('section');section.className='tool'+(mini?' collapsed':'');section.dataset.pageTool=tool.id;
      const head=document.createElement('div');head.className='tool-head';const title=document.createElement('h3');title.textContent=tool.label;
      const collapse=document.createElement('button');collapse.className='close-tool';collapse.textContent=mini?'⌃':'⌄';collapse.setAttribute('aria-label','收起工具条');collapse.onclick=()=>{section.classList.toggle('collapsed');collapse.textContent=section.classList.contains('collapsed')?'⌃':'⌄';};head.append(title,collapse);section.append(head);
      const status=document.createElement('small');status.textContent=tool.id==='opportunities'?'可查看当前商机列表，提报和采集待接入':'页面工具已识别；业务尚未接通';section.append(status);
      const controls=document.createElement('div');controls.className='tool-controls';
      for(const control of tool.buttons){
        if(control.kind){const label=document.createElement('label');label.textContent=control.label;const input=document.createElement('input');input.type=control.kind;input.disabled=true;label.prepend(input);controls.append(label);}
        else{const button=document.createElement('button');button.textContent=control.label;button.disabled=!control.view;button.title=control.view?'':'初版尚未接通';if(control.view)button.onclick=()=>open(control.view);controls.append(button);}
      }
      section.append(controls);toolbox.append(section);
    }
    shadow.append(toolbox);
  }
  function reconcile(force=false){
    if(stopped)return;
    const next=TKPagePolicy.resolve(location.href,flags);
    if(policy&&next.contextKey!==policy.contextKey)invalidate();
    if(!force&&lastUrl===location.href&&root?.isConnected)return;
    policy=next;lastUrl=location.href;
    entry?.remove();entry=null;toolbox?.remove();toolbox=null;
    if(!next.supported){if(!busy){destroyFrame();root?.remove();root=null;}return;}
    ensureRoot();makeEntry();makeTools();
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(message?.type==='TOGGLE_PANEL'){reconcile();open(message.view);respond({ok:!!frame});}
    if(message?.type==='PAGE_TOOLS_CHANGED'){flags=message.flags||{};reconcile(true);}
    if(frame&&message.panelId===panelId){
      if(message.type==='PANEL_CLOSE'){close();return;}
      if(message.type==='PANEL_STATE'){
        busy=message.busy===true;
        if(!sellerId&&/^\d+$/.test(message.sellerId||''))sellerId=message.sellerId;
        if(message.sellerId&&message.apiOrigin&&(!sellerScope||sellerScope.sellerId===message.sellerId&&sellerScope.origin===message.apiOrigin&&!sellerScope.region))
          sellerScope={sellerId:message.sellerId,origin:message.apiOrigin,region:String(message.region||'').toUpperCase()};
        if(retiring&&!busy)destroyFrame();
      }
    }
  });
  window.addEventListener('popstate',()=>reconcile());window.addEventListener('hashchange',()=>reconcile());
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&frame&&drawer&&!drawer.hidden){event.preventDefault();event.stopPropagation();close();}});
  window.addEventListener('tk-personal-seller-context',event=>{
    try{
      const detail=JSON.parse(event.detail);
      if(!/^\d+$/.test(detail.sellerId))return;
      const region=String(detail.region||'').toUpperCase();
      const changed=!!(sellerId&&sellerId!==detail.sellerId||sellerScope&&(
        sellerScope.sellerId!==detail.sellerId||sellerScope.origin!==detail.origin||region&&sellerScope.region&&sellerScope.region!==region));
      if(changed){invalidate();reconcile(true);}
      sellerId=detail.sellerId;
      sellerScope={sellerId,origin:detail.origin,region:region||(!changed&&sellerScope?.region)||''};
    }catch{}
  });
  window.addEventListener('resize',()=>{if(entry?.style.left){entry.style.left=Math.max(0,Math.min(innerWidth-entry.offsetWidth,parseFloat(entry.style.left)))+'px';entry.style.top=Math.max(0,Math.min(innerHeight-entry.offsetHeight,parseFloat(entry.style.top)))+'px';}});
  window.addEventListener('pagehide',()=>{stopped=true;clearInterval(timer);unlockPage();});
  window.addEventListener('pageshow',()=>{if(stopped){stopped=false;timer=setInterval(()=>reconcile(),500);reconcile(true);}});
  send({type:'GET_PAGE_TOOLS'}).then(data=>{flags=data?.flags||{};reconcile(true);timer=setInterval(()=>reconcile(),500);});
  void applyOfficialEditorSuggestions();
})();
