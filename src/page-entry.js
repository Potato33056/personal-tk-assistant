// Automatic page entry and per-page surfaces. Business controls stay disabled until their original flow is connected.
(() => {
  if(globalThis.__tkPersonalEntryInstalled)return;
  globalThis.__tkPersonalEntryInstalled=true;
  const rootId='tk-personal-page-root';
  let flags={},policy,root,shadow,frame,drawer,entry,toolbox,lastUrl='',busy=false,epoch=0,sellerId='',retiring=false,stopped=false,mini=false;
  let storedOverflow=null,timer,entryPosition=null,sellerScope=null,panelId='',contextUpdate=Promise.resolve();
  const toolControllers=new Map();let toolResizeObserver=null,entryDragged=false,merchantEditorController=null,merchantEditorHost=null;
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
    .overlay { position: fixed; inset: 0; z-index: 2147483600; display: flex; justify-content: flex-end; overflow: hidden; overscroll-behavior: contain; background: #0a152773 }
    .drawer { position: relative; flex: none; min-width: 0; width: max(90vw, min(680px, 100vw)); max-width: 100vw; height: 100dvh; background: var(--surface); box-shadow: -12px 0 38px #0a152733 }
    .drawer iframe { display: block; width: 100%; height: 100%; border: 0 }
    .close {
      position: absolute; top: max(11px, env(safe-area-inset-top)); right: max(13px, env(safe-area-inset-right)); z-index: 2;
      width: 44px; height: 44px; padding: 0; font-size: 24px; line-height: 1; touch-action: manipulation;
    }
    .overlay[hidden], .tool.collapsed .tool-controls, .tool.collapsed small { display: none }
    .official-editor-status { position: fixed; z-index: 2147483599; bottom: 18px; right: 18px; max-width: min(330px,calc(100vw - 36px)); padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 6px 20px #0a15272a }
    .official-editor-status p { margin: 0 0 8px }
    @media (max-width: 719px) {
      .close { top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)) }
    }
    @media (max-width: 540px) {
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
    merchantEditorController?.destroy();merchantEditorController=null;merchantEditorHost?.remove();merchantEditorHost=null;
    disposeNativeTools();epoch++;contextUpdate=send({type:'PAGE_CONTEXT_CHANGED',epoch}).then(data=>{if(Number.isSafeInteger(data?.epoch))epoch=Math.max(epoch,data.epoch);});
    if(!frame)return;
    if(busy){retiring=true;drawer.hidden=true;unlockPage();setTimeout(()=>{if(retiring)destroyFrame();},5000);}
    else destroyFrame();
  }
  function ensureRoot(){
    if(root?.isConnected)return;
    root=document.createElement('div');root.id=rootId;shadow=root.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=styles;shadow.append(style);document.documentElement.append(root);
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
    merchantEditorController=mountMerchantEditorTools(banner,{intent,bridge:{assertCurrent:()=>request('MERCHANT_EDITOR_VERIFY'),markPending:()=>request('MERCHANT_EDITOR_MARK'),
      resolveTitle:(_intent,input)=>request('MERCHANT_EDITOR_TITLE',{originalTitle:input.originalTitle}),complete:(_intent,result)=>request('MERCHANT_EDITOR_RESULT',{result}),stop:()=>request('MERCHANT_EDITOR_STOP')}});
  }
  function open(view,intentToken,highlightCollect=false){
    reconcile();
    if(!policy.canOpenMain)return;
    if(retiring)return;
    ensureRoot();
    if(frame){
      drawer.hidden=view?false:!drawer.hidden;
      if(drawer.hidden)unlockPage();else lockPage();
      entry?.setAttribute('aria-expanded',String(!drawer.hidden));
      if(intentToken&&!busy)void send({type:'PANEL_NATIVE_INTENT',panelId,intentToken});
      else if(view&&!busy)void send({type:'PANEL_OPEN_VIEW',panelId,view,highlightCollect});
      return;
    }
    drawer=document.createElement('div');drawer.className='overlay';drawer.id='personal-tk-aurora-panel';
    const panel=document.createElement('section');panel.className='drawer';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','TK极光');
    frame=document.createElement('iframe');panelId=crypto.randomUUID();const url=new URL(chrome.runtime.getURL('app.html'));url.searchParams.set('embedded','1');url.searchParams.set('epoch',String(epoch));url.searchParams.set('panel',panelId);if(intentToken)url.searchParams.set('intent',intentToken);if(view||policy.defaultView==='opportunities')url.searchParams.set('view',view||policy.defaultView);frame.src=url.href;frame.title='TK极光 · 个人试用版';
    if(highlightCollect){const next=new URL(frame.src);next.searchParams.set('highlightCollect','1');frame.src=next.href;}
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
    entry.addEventListener('pointermove',event=>{if(!start)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)+Math.abs(dy)>5)moved=true;if(moved){entryDragged=true;entryPosition={left:Math.max(0,Math.min(innerWidth-entry.offsetWidth,start.left+dx)),top:Math.max(0,Math.min(innerHeight-entry.offsetHeight,start.top+dy))};entry.style.right='auto';entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';}});
    entry.addEventListener('pointerup',()=>{start=null;});entry.addEventListener('pointercancel',()=>{start=null;});entry.addEventListener('click',()=>{if(moved){moved=false;return;}open();});shadow.append(entry);
    entryPosition??={left:Math.max(0,Math.min(260,innerWidth-260)),top:Math.max(0,innerHeight-220)};entry.style.right='auto';entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';
  }
  function makeTools(){
    if(!policy.tools.length)return;
    toolbox=document.createElement('aside');toolbox.className='tools';toolbox.setAttribute('aria-label','极光页面工具');
    for(const tool of policy.tools){
      if(tool.id==='edit')continue;
      if(tool.id==='affiliate'){const host=document.createElement('div');host.dataset.pageTool=tool.id;toolbox.append(host);mountNativeTool(tool.id,host,document.createElement('small'));continue;}
      const section=document.createElement('section');section.className='tool'+(mini?' collapsed':'');section.dataset.pageTool=tool.id;
      const head=document.createElement('div');head.className='tool-head';const title=document.createElement('h3');title.textContent=tool.label;
      const collapse=document.createElement('button');collapse.className='close-tool';collapse.textContent=mini?'⌃':'⌄';collapse.setAttribute('aria-label','收起工具条');collapse.onclick=()=>{section.classList.toggle('collapsed');collapse.textContent=section.classList.contains('collapsed')?'⌃':'⌄';};head.append(title,collapse);section.append(head);
      const status=document.createElement('small');status.textContent=tool.id==='opportunities'?'可查看当前商机列表，提报和采集待接入':'页面工具已识别；业务尚未接通';section.append(status);
      const controls=document.createElement('div');controls.className='tool-controls';
      if(['flashsales','rankings','videos','fastmoss','creator','products','miaoshou','qualification','mercado','opportunities'].includes(tool.id)){
        section.append(controls);toolbox.append(section);mountNativeTool(tool.id,controls,status);continue;
      }
      for(const control of tool.buttons){
        if(control.kind){const label=document.createElement('label');label.textContent=control.label;const input=document.createElement('input');input.type=control.kind;input.disabled=true;label.prepend(input);controls.append(label);}
        else{const button=document.createElement('button');button.textContent=control.label;button.disabled=!control.view;button.title=control.view?'':'初版尚未接通';if(control.view)button.onclick=()=>open(control.view);controls.append(button);}
      }
      section.append(controls);toolbox.append(section);
    }
    shadow.append(toolbox);
    toolResizeObserver=new ResizeObserver(()=>{
      if(!entry||entryDragged||!toolbox?.isConnected)return;
      const a=entry.getBoundingClientRect(),b=toolbox.getBoundingClientRect();
      if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top){
        entryPosition={left:Math.max(0,innerWidth-a.width-24),top:Math.max(0,Math.min(innerHeight-a.height,innerHeight*.35))};
        entry.style.left=entryPosition.left+'px';entry.style.top=entryPosition.top+'px';
      }
    });toolResizeObserver.observe(toolbox);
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
        if(!result?.ok)throw Object.assign(new Error(result?.error||'工具请求未完成，请核对商家页面。'),{scopeChanged:result?.scopeChanged===true,configChanged:!!result?.configChanged,outcomeUnknown:result?result.outcomeUnknown===true:type==='FLASH_END_ONE',requestNotSent:!!result?.requestNotSent,knownResult:!!result?.knownResult,code:result?.code,origins:result?.origins,permissionToken:result?.permissionToken,taskId:result?.taskId});
        return result.data;
      };
      let mount,options={isCurrent};
      if(id==='affiliate'){
        ({mountAffiliateWorkspace:mount}=await import(chrome.runtime.getURL('affiliate-workspace.js')));
        options.readIdentity=()=>request('AFFILIATE_WORKSPACE_IDENTITY');options.onAutoOpenConsumed=url=>{lastUrl=url;};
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
        ({mountNativeProductTools:mount}=await import(chrome.runtime.getURL('native-product-tools.js')));status.textContent='当前商家商品页';options.bridge={getState:()=>request('NATIVE_PRODUCT_STATE'),selection:()=>request('NATIVE_PRODUCT_SELECTION'),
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
        options.onClose=()=>{const section=host.closest('[data-page-tool="creator"]');if(!section)return;section.classList.add('collapsed');const toggle=section.querySelector('.close-tool');if(toggle)toggle.textContent='⌃';};
      }else if(id==='miaoshou'){
        ({mountMiaoshouPageTools:mount}=await import(chrome.runtime.getURL('miaoshou-page-tools.js')));status.textContent='当前妙手会话';
        options.request=options=>request('MIAOSHOU_PAGE_REQUEST',options);
        options.requestPermission=async permissionToken=>{const response=await send({type:'REQUEST_NATIVE_TOOL_PERMISSION',permissionToken,contextEpoch:toolEpoch});if(!response?.ok)throw new Error(response?.error||'图片地址授权未完成。');return response.data;};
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
    if(stopped)return;
    const next=TKPagePolicy.resolve(location.href,flags);
    if(policy&&next.contextKey!==policy.contextKey)invalidate();
    if(!force&&lastUrl===location.href&&root?.isConnected)return;
    policy=next;lastUrl=location.href;
    entry?.remove();entry=null;disposeNativeTools();toolbox?.remove();toolbox=null;
    if(!next.supported){if(!busy){destroyFrame();root?.remove();root=null;}return;}
    ensureRoot();makeEntry();makeTools();
  }
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(message?.type==='TOGGLE_PANEL'){reconcile();if((message.intentToken||message.highlightCollect)&&busy){respond({ok:false,error:'工作台任务正在进行，请稍后重试。'});return;}open(message.view,message.intentToken,message.highlightCollect===true);respond({ok:!!frame});}
    if(message?.type==='PAGE_TOOLS_CHANGED'){flags=message.flags||{};reconcile(true);}
    if(message?.type==='NATIVE_PRODUCT_CONFIG_CHANGED'&&message.contextEpoch===epoch)void toolControllers.get('products')?.controller?.refreshState?.();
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
  window.addEventListener('pagehide',()=>{stopped=true;merchantEditorController?.destroy();merchantEditorController=null;disposeNativeTools();clearInterval(timer);unlockPage();});
  window.addEventListener('pageshow',()=>{if(stopped){stopped=false;timer=setInterval(()=>reconcile(),500);reconcile(true);}});
  send({type:'GET_PAGE_TOOLS'}).then(data=>{flags=data?.flags||{};if(Number.isSafeInteger(data?.epoch))epoch=Math.max(epoch,data.epoch);reconcile(true);timer=setInterval(()=>reconcile(),500);void applyRegisteredMerchantEditor().catch(()=>{});});
})();
