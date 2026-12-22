// Automatic page entry and per-page surfaces. Business controls stay disabled until their original flow is connected.
(() => {
  if(globalThis.__tkPersonalEntryInstalled)return;
  globalThis.__tkPersonalEntryInstalled=true;
  const rootId='tk-personal-page-root';
  let appearance,appearanceValues,appearanceRevision=0;
  let flags={},policy,root,shadow,frame,drawer,entry,toolbox,lastUrl='',busy=false,epoch=0,sellerId='',retiring=false,stopped=false,mini=false;
  let storedOverflow=null,timer,entryPosition=null,sellerScope=null,panelId='',panelProof='',contextUpdate=Promise.resolve();
  const toolControllers=new Map();let toolResizeObserver=null,entryDragged=false,merchantEditorController=null,merchantEditorHost=null,orderGrantRevoked=false;
  const styles=`:host {
      color-scheme: light;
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
      padding: var(--xg-control-padding, 7px) 10px; transition: background-color 140ms, border-color 140ms;
    }
    button:hover:enabled { background: var(--soft); border-color: var(--accent) }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
    button:disabled, input:disabled { opacity: .7; cursor: default }
    .entry {
      position: fixed; left: 18px; bottom: 22px; z-index: 2147483500;
      display: grid; justify-items: center; gap: 5px; padding: 4px; background: transparent;
      border: 0; color: #effaff; font-weight: 650;
      touch-action: none; user-select: none;
    }
    .entry:hover:enabled { background: transparent }
    .entry .badge { display:grid; place-items:center; position:relative; isolation:isolate; width:48px; height:48px; border-radius:50%;
      background:radial-gradient(ellipse at 73% 18%,#4e809f,#182f50 54%,#0a172b 85%);box-shadow:0 2px 8px #14244366; }
    .entry .badge::before,.entry .badge::after {content:"";position:absolute;border-radius:50%;pointer-events:none}
    .entry .badge::before { inset:-2px;z-index:-1;background:conic-gradient(from 15deg,#395493,#92ebff 16%,#e5ffff 22%,#435e9d 39%,#33346a 55%,#be9dff 74%,#395493);mask:radial-gradient(circle,transparent 61%,black 67%);animation:xinggui-orbit 6s linear infinite }
    .entry .badge::after { inset:-4px;z-index:-2;box-shadow:0 0 10px 2px #67bfe475, -2px 0 12px #9586ef65 }
    .entry .orbit { width:34px;height:13px;transform:rotate(-34deg);border:1px solid #b6e8ff;border-bottom-color:#ae9af5;border-radius:50%;box-shadow:0 0 5px #7ec2f276 }
    .entry .core { position:absolute;top:11px;left:16px;color:#edfbff;font:23px/1 Georgia,serif }
    .entry .name {padding:2px 9px;border:1px solid #668296;border-radius:18px;background:linear-gradient(110deg,#14263a,#23354a);font-size:11px;letter-spacing:.025em;white-space:nowrap}
    .entry:hover .badge {filter:brightness(1.13)}
    @keyframes xinggui-orbit { to {transform:rotate(1turn)} }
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
    .overlay { position: fixed; inset: 0; z-index: 2147483600; display: flex; justify-content: flex-end; overflow: hidden; overscroll-behavior: contain; background: #0a152773 }
    .drawer { position: relative; flex: none; min-width: 0; width: max(90vw, min(680px, 100vw)); max-width: 100vw; height: 100dvh; background: var(--surface); box-shadow: -12px 0 38px #0a152733 }
    .drawer iframe { display: block; width: 100%; height: 100%; border: 0 }
    .close {
      position: absolute; top: max(11px, env(safe-area-inset-top)); right: max(13px, env(safe-area-inset-right)); z-index: 2;
      width: 44px; height: 44px; padding: 0; font-size: 24px; line-height: 1; touch-action: manipulation;
    }
    @media (min-width: 681px) {
      .drawer--orders .close { top: max(3px, env(safe-area-inset-top)); right: max(9px, env(safe-area-inset-right)); width: 32px; height: 32px; font-size: 20px }
    }
    @media (max-width: 1400px) { .drawer--orders { width: 100vw } }
    .overlay[hidden], .tool.collapsed .tool-controls, .tool.collapsed small { display: none }
    .official-editor-status { position: fixed; z-index: 2147483599; bottom: 18px; right: 18px; max-width: min(330px,calc(100vw - 36px)); padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 6px 20px #0a15272a }
    .official-editor-status p { margin: 0 0 8px }
    @media (max-width: 719px) {
      .close { top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)) }
    }
    @media (max-width: 540px) {
      .entry { left: 12px; padding: 5px }
      .tools { left: 12px; bottom: 12px; max-width: calc(100vw - 24px) }
    }
    @media (prefers-reduced-motion: reduce) { button { transition: none } .entry .badge::before {animation:none} }`;
  async function send(message){
    try{return await chrome.runtime.sendMessage(message);}
    catch(error){
      if(!/Could not establish connection\.?\s*Receiving end does not exist/i.test(error?.message??error))return null;
      try{
        const {sendBackgroundMessage}=await import(chrome.runtime.getURL('background-message-retry.js'));
        return await sendBackgroundMessage(message,{initialError:error});
      }catch{return null;}
    }
  }
  function lockPage(){if(storedOverflow===null){storedOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';}}
  function unlockPage(){if(storedOverflow!==null){document.documentElement.style.overflow=storedOverflow;storedOverflow=null;}}
  let observation=0,firstObservationInDocument=true;
  function observeOperationsShop(){
    if(stopped||!policy?.canReadProducts||navigator.onLine===false)return;
    const url=location.href, ticket=++observation;
    void contextUpdate.then(()=>{
      if(!stopped&&ticket===observation&&location.href===url){
        void send({type:'OPERATIONS_AUTO',contextEpoch:epoch,...(firstObservationInDocument?{resumeMetrics:true}:{})});
        firstObservationInDocument=false;
      }
    });
  }
  function destroyFrame(){frame?.remove();frame=null;drawer?.remove();drawer=null;busy=false;retiring=false;panelId='';panelProof='';unlockPage();entry?.setAttribute('aria-expanded','false');}
  function close(manual=true){
    if(manual&&drawer?.querySelector('.close')?.hidden){frame?.focus({preventScroll:true});return;}
    if(manual&&busy&&!confirm('有任务正在进行，关闭会停止本地等待，服务端请求不一定取消。是否继续关闭？'))return;
    destroyFrame();if(manual)entry?.focus({preventScroll:true});
  }
  function invalidate(){
    merchantEditorController?.destroy();merchantEditorController=null;merchantEditorHost?.remove();merchantEditorHost=null;
    disposeNativeTools();epoch++;contextUpdate=send({type:'PAGE_CONTEXT_CHANGED',epoch}).then(data=>{if(Number.isSafeInteger(data?.epoch))epoch=Math.max(epoch,data.epoch);});
    if(!frame)return;
    if(busy){retiring=true;drawer.hidden=true;unlockPage();setTimeout(()=>{if(retiring)destroyFrame();},5000);}
    else destroyFrame();
  }
  function removeRoot(){
    appearance?.destroy();appearance=null;
    root?.remove();root=null;shadow=null;
  }
  async function attachAppearance(container){
    try{
      const {createUiAppearance}=await import(chrome.runtime.getURL('ui-appearance.js'));
      if(container!==shadow||!container.host.isConnected)return;
      const link=document.createElement('link');
      link.rel='stylesheet';link.href=chrome.runtime.getURL('ui-theme.css');
      // Keep the complete light fallback until tokens are available, including under a strict host CSP.
      link.onload=()=>{
        if(container!==shadow||!container.host.isConnected)return;
        appearance=createUiAppearance({root:container,external:true});
        appearance.sync(appearanceValues);
      };
      link.onerror=()=>link.remove();
      container.append(link);
    }catch{/* A stale extension context retains the inline fallback until reload. */}
  }
  function ensureRoot(){
    if(root?.isConnected)return;
    if(root)removeRoot();
    root=document.createElement('div');root.id=rootId;shadow=root.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=styles;shadow.append(style);document.documentElement.append(root);
    void attachAppearance(shadow);
  }
  async function applyRegisteredMerchantEditor(){
    if(!/^\/product\/(?:local\/)?edit\/\d+$/.test(location.pathname))return;
    const editorEpoch=epoch;
    const claimed=await send({type:'MERCHANT_EDITOR_CLAIM',contextEpoch:editorEpoch});
    if(epoch!==editorEpoch||!claimed?.ok||!claimed.data)return;
    const intent=claimed.data;
    if(intent.url&&intent.url!==location.href)return;
    ensureRoot();
    const banner=document.createElement('aside');
    merchantEditorHost=banner;
    banner.className='official-editor-status';
    shadow.append(banner);
    if(intent.stop||intent.pending){banner.textContent='商品更新结果待核对，请先检查商品信息。';return;}
    const {mountMerchantEditorTools}=await import(chrome.runtime.getURL('merchant-editor-tools.js'));
    if(epoch!==editorEpoch||location.href!==intent.url||!banner.isConnected)return;
    const request=async(type,extra={})=>{const response=await send({type,token:intent.token,contextEpoch:editorEpoch,...extra});
      if(!response?.ok)throw Object.assign(new Error(response?.error||'商品编辑结果未确认。'),{scopeChanged:!!response?.scopeChanged,requestNotSent:!!response?.requestNotSent,outcomeUnknown:!!response?.outcomeUnknown});return response.data;};
    merchantEditorController=mountMerchantEditorTools(banner,{intent,bridge:{assertCurrent:()=>request('MERCHANT_EDITOR_VERIFY'),markPending:()=>request('MERCHANT_EDITOR_MARK'),progress:step=>request('MERCHANT_EDITOR_STEP',{step}),
      resolveTitle:(_intent,input)=>request('MERCHANT_EDITOR_TITLE',{originalTitle:input.originalTitle}),complete:(_intent,result)=>request('MERCHANT_EDITOR_RESULT',{result}),stop:()=>request('MERCHANT_EDITOR_STOP')}});
  }
  async function open(view,intentToken,highlightCollect=false){
    reconcile();
    await contextUpdate;
    if(stopped||orderGrantRevoked||lastUrl!==location.href)return;
    if(!policy.canOpenMain)return;
    if(retiring)return;
    ensureRoot();
    if(frame){
      drawer.hidden=view?false:!drawer.hidden;
      if(drawer.hidden){unlockPage();entry?.focus({preventScroll:true});}else{lockPage();frame.focus({preventScroll:true});}
      entry?.setAttribute('aria-expanded',String(!drawer.hidden));
      if(intentToken&&!busy)void send({type:'PANEL_NATIVE_INTENT',panelId,intentToken});
      else if(view&&!busy)void send({type:'PANEL_OPEN_VIEW',panelId,view,highlightCollect});
      return;
    }
    drawer=document.createElement('div');drawer.className='overlay';drawer.id=drawerId;
    const panel=document.createElement('section');panel.className='drawer';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','星轨工作台');
    if(policy.platform==='duohong')panel.classList.add('drawer--orders');
    frame=document.createElement('iframe');panelId=crypto.randomUUID();panelProof=crypto.randomUUID();
    const url=new URL(chrome.runtime.getURL('app.html'));url.searchParams.set('embedded','1');url.searchParams.set('epoch',String(epoch));url.searchParams.set('panel',panelId);
    if(policy.platform)url.searchParams.set('platform',policy.platform);
    if(intentToken)url.searchParams.set('intent',intentToken);
    // The ordinary seller launcher restores the last workspace; only contextual entries select a view.
    const contextualView=view||(policy.defaultView!=='products'?policy.defaultView:'');
    if(contextualView)url.searchParams.set('view',contextualView);
    frame.src=url.href;frame.title='星轨工作台';
    if(highlightCollect){const next=new URL(frame.src);next.searchParams.set('highlightCollect','1');frame.src=next.href;}
    const openingFrame=frame;frame.addEventListener('load',()=>{if(frame===openingFrame&&!drawer?.hidden)openingFrame.focus();});
    const closeButton=document.createElement('button');closeButton.className='close';closeButton.textContent='×';closeButton.setAttribute('aria-label','关闭');closeButton.onclick=()=>close();
    panel.append(frame,closeButton);drawer.append(panel);drawer.addEventListener('click',event=>{if(event.target===drawer)close();});shadow.append(drawer);lockPage();entry?.setAttribute('aria-expanded','true');
  }
  const drawerId='personal-tk-xinggui-panel';
  function makeEntry(){
    if(!policy.mainEntry)return;
    const feature=policy.platform==='duohong'?'订单匹配':policy.platform==='miaoshou'?'采集箱':policy.tools.some(tool=>tool.id==='products')?'商品管理':'工作台';
    entry=document.createElement('button');entry.className='entry';entry.dataset.openMain='';entry.setAttribute('aria-label','星轨，打开'+feature);entry.setAttribute('aria-controls',drawerId);entry.setAttribute('aria-expanded',String(!!frame&&!drawer?.hidden));
    const badge=document.createElement('span');badge.className='badge';badge.setAttribute('aria-hidden','true');
    const orbit=document.createElement('span');orbit.className='orbit';const star=document.createElement('span');star.className='core';star.textContent='✦';badge.append(orbit,star);
    const name=document.createElement('span');name.className='name';name.textContent='星轨 / '+feature;entry.append(badge,name);
    let start=null,moved=false;
    entry.addEventListener('pointerdown',event=>{if(event.button!==0)return;start={x:event.clientX,y:event.clientY,left:entry.getBoundingClientRect().left,top:entry.getBoundingClientRect().top};moved=false;entry.setPointerCapture(event.pointerId);});
    entry.addEventListener('pointermove',event=>{if(!start)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)+Math.abs(dy)>5)moved=true;if(moved){entryDragged=true;entryPosition={left:Math.max(0,Math.min(innerWidth-entry.offsetWidth,start.left+dx)),top:Math.max(0,Math.min(innerHeight-entry.offsetHeight,start.top+dy))};entry.style.right='auto';entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';}});
    entry.addEventListener('pointerup',()=>{start=null;});entry.addEventListener('pointercancel',()=>{start=null;});entry.addEventListener('click',()=>{if(moved){moved=false;return;}open();});shadow.append(entry);
    positionEntry();
  }
  function positionEntry(){
    if(!entry)return;
    const roomX=Math.max(0,innerWidth-entry.offsetWidth),roomY=Math.max(0,innerHeight-entry.offsetHeight);
    const toolsTop=toolbox?.isConnected?toolbox.getBoundingClientRect().top:innerHeight-12;
    if(!entryDragged)entryPosition={left:innerWidth<=540?12:20,top:toolsTop-entry.offsetHeight-8};
    if(!entryPosition)return;
    entryPosition.left=Math.max(0,Math.min(roomX,entryPosition.left));entryPosition.top=Math.max(0,Math.min(roomY,entryPosition.top));
    Object.assign(entry.style,{left:entryPosition.left+'px',top:entryPosition.top+'px',bottom:'auto'});
  }
  function makeTools(){
    // On a collection box the drawer owns the native list, its lifecycle and the account check.
    const pageTools=policy.tools.filter(tool=>!(policy.platform==='miaoshou'&&tool.id==='miaoshou'));
    if(!pageTools.length)return;
    toolbox=document.createElement('aside');toolbox.className='tools';toolbox.setAttribute('aria-label','星轨页面工具');
    for(const tool of pageTools){
      if(tool.id==='edit')continue;
      if(tool.id==='affiliate'){const host=document.createElement('div');host.dataset.pageTool=tool.id;toolbox.append(host);mountNativeTool(tool.id,host,document.createElement('small'));continue;}
      const section=document.createElement('section');section.className='tool'+(mini?' collapsed':'');section.dataset.pageTool=tool.id;
      const head=document.createElement('div');head.className='tool-head';const title=document.createElement('h3');title.textContent=tool.label;
      const controls=document.createElement('div');controls.className='tool-controls';controls.id='xinggui-tools-'+tool.id;
      const collapse=document.createElement('button');collapse.className='close-tool';collapse.setAttribute('aria-controls',controls.id);
      const renderCollapse=()=>{const collapsed=section.classList.contains('collapsed');collapse.textContent=collapsed?'展开':'收起';collapse.setAttribute('aria-expanded',String(!collapsed));collapse.setAttribute('aria-label',(collapsed?'展开':'收起')+tool.label);};
      collapse.onclick=()=>{section.classList.toggle('collapsed');renderCollapse();};renderCollapse();head.append(title,collapse);section.append(head);
      const status=document.createElement('small');status.textContent='正在连接页面工具';if(tool.id==='products')head.insertBefore(status,collapse);else section.append(status);
      if(['flashsales','rankings','videos','fastmoss','creator','products','miaoshou','qualification','mercado','opportunities','public-export'].includes(tool.id)){
        section.append(controls);toolbox.append(section);mountNativeTool(tool.id,controls,status);continue;
      }
      for(const control of tool.buttons){
        if(control.kind){const label=document.createElement('label');label.textContent=control.label;const input=document.createElement('input');input.type=control.kind;input.disabled=true;label.prepend(input);controls.append(label);}
        else{const button=document.createElement('button');button.textContent=control.label;button.disabled=!control.view;button.title=control.view?'':'初版尚未接通';if(control.view)button.onclick=()=>open(control.view);controls.append(button);}
      }
      section.append(controls);toolbox.append(section);
    }
    shadow.append(toolbox);
    toolResizeObserver=new ResizeObserver(positionEntry);toolResizeObserver.observe(toolbox);
  }
  function disposeNativeTools(){toolResizeObserver?.disconnect();toolResizeObserver=null;for(const entry of toolControllers.values()){entry.disposeAi?.();if(entry.controller?.destroy)entry.controller.destroy();else entry.controller?.dispose?.();}toolControllers.clear();}
  async function mountNativeTool(id,host,status){
    const token={};toolControllers.set(id,token);
    await contextUpdate;
    if(toolControllers.get(id)!==token||!host.isConnected)return;
    const toolEpoch=epoch;
    const isCurrent=()=>toolControllers.get(id)===token&&host.isConnected&&toolEpoch===epoch&&TKPagePolicy.resolve(location.href,flags).tools.some(tool=>tool.id===id);
    try{
      const request=async(type,options={},extra={})=>{
        const cleanup=type==='NATIVE_PRODUCT_STOP'||type==='NATIVE_OPPORTUNITY_REQUEST'&&['stop','finish','stopCollect'].includes(options.action);
        if(!isCurrent()&&!cleanup)throw new Error('页面工具已失效，请重新打开。');
        const result=await send({type,options,...extra,contextEpoch:toolEpoch});
        if(!result?.ok)throw Object.assign(new Error(result?.error||'工具请求未完成，请核对商家页面。'),{scopeChanged:result?.scopeChanged===true,configChanged:!!result?.configChanged,outcomeUnknown:result?result.outcomeUnknown===true:type==='FLASH_END_ONE',requestNotSent:!!result?.requestNotSent,knownResult:!!result?.knownResult,code:result?.code,origins:result?.origins,taskId:result?.taskId});
        return result.data;
      };
      let mount,options={isCurrent};
      if(id==='affiliate'){
        ({mountAffiliateWorkspace:mount}=await import(chrome.runtime.getURL('affiliate-workspace.js')));
        options.readIdentity=()=>request('AFFILIATE_WORKSPACE_IDENTITY');options.onAutoOpenConsumed=url=>{lastUrl=url;};
      }else if(id==='public-export'){
        ({mountPublicExportTools:mount}=await import(chrome.runtime.getURL('public-export-tools.js')));
        options.gatherLabel=policy.tools.find(tool=>tool.id===id).gatherLabel;options.status=status;
      }else if(id==='flashsales'){
        ({mountFlashSaleEnd:mount}=await import(chrome.runtime.getURL('flash-sale-end.js')));status.textContent='仅结束未开始状态的秒杀活动';options.bridge={
          list:options=>request('FLASH_END_LIST',options),end:options=>request('FLASH_END_ONE',options),
          getPending:options=>request('FLASH_END_PENDING',options),ackPending:options=>request('FLASH_END_ACK',options),saveKeyword:keyword=>request('FLASH_END_SAVE_KEYWORD',{}, {keyword})};
      }else if(id==='rankings'){
        ({mountProductRankingTools:mount}=await import(chrome.runtime.getURL('product-ranking-tools.js')));status.textContent='使用商家页面已加载的榜单请求';options.bridge={
          getState:()=>request('RANKING_STATE'),fetch:options=>request('RANKING_READ',options),savePreferences:options=>request('RANKING_PREFS',options),
          ackPending:options=>request('RANKING_ACK',options),collect:async options=>{const data=await request('RANKING_COLLECT',options);if(data.status==='synced'&&data.pending){
            try{await request('RANKING_ACK',{expected:options.expected,pendingToken:JSON.stringify(data.pending)});return {...data,pending:null};}
            catch(error){return {...data,stop:true,message:'妙手已确认接收，本地回执尚未确认：'+error.message};}
          }return data;}};
      }else if(id==='products'){
        ({mountNativeProductTools:mount}=await import(chrome.runtime.getURL('native-product-tools.js')));status.textContent='当前商家商品页';options.selectionStatus=status;options.bridge={getState:()=>request('NATIVE_PRODUCT_STATE'),selection:()=>request('NATIVE_PRODUCT_SELECTION'),
          risks:expected=>request('OPERATIONS_PRODUCT_RISKS',{expected}),
          metrics:options=>request('NATIVE_PRODUCT_METRICS',options),open:options=>request('NATIVE_PRODUCT_OPEN',options),savePreferences:options=>request('NATIVE_PRODUCT_PREFS',options),
          stop:options=>request('NATIVE_PRODUCT_STOP',options),ackPending:options=>request('NATIVE_PRODUCT_ACK',options)};
      }else if(id==='opportunities'){
        ({mountNativeOpportunityTools:mount}=await import(chrome.runtime.getURL('native-opportunity-tools.js')));status.textContent='当前商家商品机会页';
        options.request=options=>request('NATIVE_OPPORTUNITY_REQUEST',options);options.cleanup=options.request;
      }else if(id==='qualification'){
        ({mountQualificationTools:mount}=await import(chrome.runtime.getURL('qualification-tools.js')));status.textContent='商品合规优化';
        const call=options=>request('QUALIFICATION_REQUEST',options);options.bridge={state:()=>call({action:'state'}),editProducts:options=>call({action:'edit',...options}),stop:()=>call({action:'stop'}),acknowledge:pending=>call({action:'ack',pendingToken:pending})};
      }else if(id==='creator'){
        ({mountCreatorTools:mount}=await import(chrome.runtime.getURL('creator-tools.js')));status.textContent='当前达人主页视频';options.bridge={getState:()=>request('CREATOR_STATE'),download:options=>request('CREATOR_DOWNLOAD',options),cancel:()=>request('CREATOR_CANCEL')};
        options.onClose=()=>{const section=host.closest('[data-page-tool="creator"]');if(section&&!section.classList.contains('collapsed'))section.querySelector('.close-tool')?.click();};
      }else if(id==='miaoshou'){
        ({mountMiaoshouPageTools:mount}=await import(chrome.runtime.getURL('miaoshou-page-tools.js')));status.textContent='当前妙手会话';
        options.request=options=>request('MIAOSHOU_PAGE_REQUEST',options);
      }else if(id==='mercado'){
        ({mountMercadoTools:mount}=await import(chrome.runtime.getURL('mercado-tools.js')));status.textContent='当前美客多采集箱';
        options={...options,request:options=>request('MERCADO_TOOL_REQUEST',options),
          subscribeProgress:callback=>{const listener=(message,sender)=>{if(sender.id===chrome.runtime.id&&message?.type==='MERCADO_TOOL_PROGRESS'&&message.contextEpoch===toolEpoch&&isCurrent())callback(message);};chrome.runtime.onMessage.addListener(listener);return()=>chrome.runtime.onMessage.removeListener(listener);},
          subscribeCapture:callback=>{const listener=()=>{if(isCurrent())callback();};window.addEventListener('tk-personal-mercado-context',listener);return()=>window.removeEventListener('tk-personal-mercado-context',listener);}};
      }else{
        const kind=id==='videos'?'merchant':'fastmoss';
        mount=id==='videos'?(await import(chrome.runtime.getURL('video-download-tools.js'))).mountVideoDownloadTools:(await import(chrome.runtime.getURL('fastmoss-video-download.js'))).mountFastMossVideoTools;
        status.textContent='检测当前页面已加载的视频';options={...options,request:options=>request('VIDEO_TOOL_REQUEST',options,{kind}),
          subscribeProgress:callback=>{const listener=(message,sender)=>{if(sender.id===chrome.runtime.id&&message?.type==='VIDEO_TOOL_PROGRESS'&&message.kind===kind&&message.contextEpoch===toolEpoch&&isCurrent())callback(message.progress);};chrome.runtime.onMessage.addListener(listener);return()=>chrome.runtime.onMessage.removeListener(listener);},
          subscribeCapture:callback=>{const name=kind==='merchant'?'tk-personal-video-context':'tk-personal-fastmoss-video-context';const listener=()=>{if(isCurrent())callback();};window.addEventListener(name,listener);return()=>window.removeEventListener(name,listener);}};
      }
      if(!isCurrent())return;const controller=await mount(host,options);if(!isCurrent()){if(controller?.destroy)controller.destroy();else controller?.dispose?.();return;}token.controller=controller;
    }catch(error){if(isCurrent())status.textContent=error.message;}
  }
  function reconcile(force=false){
    if(stopped||orderGrantRevoked)return;
    const next=TKPagePolicy.resolve(location.href,flags);
    const changed=!policy||next.contextKey!==policy.contextKey;
    if(policy&&changed)invalidate();
    if(!force&&lastUrl===location.href&&root?.isConnected)return;
    policy=next;lastUrl=location.href;
    entry?.remove();entry=null;disposeNativeTools();toolbox?.remove();toolbox=null;
    if(!next.supported){if(!busy){destroyFrame();removeRoot();}return;}
    ensureRoot();makeEntry();makeTools();
    if(changed)observeOperationsShop();
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(message?.type==='UI_APPEARANCE_CHANGED'){
      appearanceRevision++;
      appearanceValues=message.appearance;
      appearance?.sync(appearanceValues);
      respond({ok:true});
      return;
    }
    if(message?.type==='DUOHONG_ENTRY_GRANT'&&location.origin==='https://fx.obrase.com'){
      orderGrantRevoked=!message.granted;
      if(orderGrantRevoked){destroyFrame();removeRoot();}
      else reconcile();
      return;
    }
    if(message?.type==='VERIFY_ERP_PANEL'){
      respond({ok:Boolean(frame?.isConnected&&!retiring&&panelId&&message.panel===panelId&&message.epoch===epoch&&
        ['duohong','miaoshou'].includes(policy?.platform)&&policy.contextKey===TKPagePolicy.resolve(location.href,flags).contextKey&&
        (!Object.hasOwn(message,'proof')||message.proof===panelProof))});return;
    }
    if(message?.type==='TOGGLE_PANEL'){reconcile();if((message.intentToken||message.highlightCollect)&&busy){respond({ok:false,error:'工作台任务正在进行，请稍后重试。'});return;}open(message.view,message.intentToken,message.highlightCollect===true).then(()=>respond({ok:!!frame}),()=>respond({ok:false}));return true;}
    if(message?.type==='PAGE_TOOLS_CHANGED'){flags=message.flags||{};reconcile(true);}
    if(message?.type==='NATIVE_PRODUCT_CONFIG_CHANGED'&&message.contextEpoch===epoch)void toolControllers.get('products')?.controller?.refreshState?.();
    if(message?.type==='NATIVE_PRODUCT_RISKS_CHANGED'&&message.contextEpoch===epoch){
      void toolControllers.get('products')?.controller?.refreshRisks?.(message.clearOnly===true);
      respond({ok:true});return;
    }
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
  window.addEventListener('message',event=>{
    if(!frame?.isConnected||!panelProof||event.source!==frame.contentWindow||event.origin!==new URL(chrome.runtime.getURL('app.html')).origin
      ||event.data?.panel!==panelId)return;
    const closeButton=drawer.querySelector('.close');
    if(event.data.type==='XINGGUI_WORKBENCH_DIALOG'&&policy.platform==='miaoshou'&&typeof event.data.open==='boolean'){
      closeButton.hidden=event.data.open;
      return;
    }
    if(event.data.type!=='XINGGUI_PANEL_READY')return;
    closeButton.hidden=false;
    frame.contentWindow.postMessage({type:'XINGGUI_PANEL_PROOF',panel:panelId,proof:panelProof},event.origin);
  });
  window.addEventListener('popstate',()=>reconcile());window.addEventListener('hashchange',()=>reconcile());
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&frame&&drawer&&!drawer.hidden){event.preventDefault();event.stopPropagation();close();}});
  window.addEventListener('tk-personal-seller-context',event=>{
    try{
      const detail=JSON.parse(event.detail);
      if(!/^\d+$/.test(detail.sellerId))return;
      const region=String(detail.region||'').toUpperCase();
      const firstObservation=!sellerScope;
      const changed=!!(sellerId&&sellerId!==detail.sellerId||sellerScope&&(
        sellerScope.sellerId!==detail.sellerId||sellerScope.origin!==detail.origin||region&&sellerScope.region&&sellerScope.region!==region));
      if(changed){invalidate();reconcile(true);}
      sellerId=detail.sellerId;
      sellerScope={sellerId,origin:detail.origin,region:region||(!changed&&sellerScope?.region)||''};
      if(changed||firstObservation)observeOperationsShop();
    }catch{}
  });
  window.addEventListener('resize',positionEntry);
  window.addEventListener('pagehide',()=>{stopped=true;merchantEditorController?.destroy();merchantEditorController=null;disposeNativeTools();clearInterval(timer);unlockPage();});
  async function loadPagePreferences(){
    const revision=appearanceRevision;
    const data=await send({type:'GET_PAGE_TOOLS'});
    if(data?.appearance&&revision===appearanceRevision){
      appearanceValues=data.appearance;
      appearance?.sync(appearanceValues);
    }
    return data;
  }
  let activation=0;
  function startPage(restored){
    stopped=false;
    const current=++activation;
    contextUpdate=loadPagePreferences().then(data=>{
      if(stopped||current!==activation)return;
      flags=data?.flags||{};
      if(Number.isSafeInteger(data?.epoch))epoch=Math.max(epoch,data.epoch);
      reconcile(true);
      timer=setInterval(()=>reconcile(),500);
      if(restored)observeOperationsShop();
      else void applyRegisteredMerchantEditor().catch(()=>{});
    });
  }
  window.addEventListener('online',observeOperationsShop);
  document.addEventListener('resume',observeOperationsShop);
  window.addEventListener('pageshow',()=>{if(stopped)startPage(true);});
  startPage(false);
})();
