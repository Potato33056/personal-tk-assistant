// Original native surface: productOpportunityOld__chance__6ZF8M + chanceUtil__chance__dqPZU.
import {normalizePromotionNumber,stepPromotionNumber} from './promotion-number.js';
import {nativeDialogCSS,nativeDialogLayout} from './native-dialog-style.js';
export const NATIVE_OPPORTUNITY_CONFIG_KEY='tk-cfg';
export const NATIVE_OPPORTUNITY_DEFAULTS={maxCount:50,startNum:1,errorSkip:true,qps:false,precision:false,keyword:false,autoEnroll:false,repeat:false,count:20,time:0,ai:true,singleTb:true,singleGather:false};
export function nativeOpportunityConfig(value={}){
  const config={...NATIVE_OPPORTUNITY_DEFAULTS};
  for(const key of ['errorSkip','qps','precision','keyword','autoEnroll','repeat','ai','singleTb','singleGather'])if(typeof value[key]==='boolean')config[key]=value[key];
  for(const key of ['maxCount','startNum','count','time'])if(value[key]===undefined&&Object.hasOwn(value,key))config[key]=undefined;else if(typeof value[key]==='number'&&Number.isFinite(value[key]))config[key]=value[key];
  return config;
}
export const normalizeNativeOpportunityBanList=value=>{
  if(typeof value==='string')try{value=JSON.parse(value);}catch{value=[value];}
  if(typeof value==='string')value=[value];return Array.isArray(value)?[...new Set(value.filter(item=>typeof item==='string').map(item=>item.trim()).filter(Boolean))]:[];
};
export function splitNativeOpportunityAiQueries(titles,max=2000){
  const batches=[];let batch=[],size=0;
  for(const title of [...new Set(titles)]){if(title.length>max)throw new Error('单条商品标题长度超出'+max+'，无法进行 AI 检测');
    if(batch.length&&size+1+title.length>max){batches.push(batch);batch=[];size=0;}size+=(batch.length?1:0)+title.length;batch.push(title);}
  if(batch.length)batches.push(batch);return batches;
}

// Self-contained so the worker can run this same DOM reader in MAIN in the bound document.
export function nativeOpportunityDom(root,{snapshotOnly=false,expectedUrl}={}){
  root??=globalThis.document;const win=root.defaultView??globalThis;
  if(expectedUrl&&win.location.href!==expectedUrl)return null;
  const text=node=>node?.innerText??node?.textContent??'',unique=values=>[...new Set(values)];
  const labels={submit:['提交','Submit','Enviar','Einreichen','Soumettre','Invia','Serahkan','送信','提交关联申请'],next:['下一步','下一个','Next','Siguiente','Weiter','Suivant','Successivo','Seterusnya','Próximo','次へ'],
    pick:['选择商品','选择产品','Seleccionar productos','Produkte auswählen','Choisis des produits','Seleziona i prodotti','Select products','Pilih produk','Selecione os produtos','商品を選択','绑定现有商品','Link existing product'],
    hot:['热门商品','Popular products','热门产品','Productos populares','Beliebte Produkte','Prodotti popolari','Produk popular','热招商品','高潜力商品'],
    entry:['提报拿奖励','Register','提报商品','Match product','Match products','Add new product','Dafter','Add products','Add product','Añadir producto','Add same category','Product opportunities','关联商品','Match','匹配','Tambah produk','Ajouter','Aggiungi prodotto','Produkt hinzufügen','Adicionar produto','Add similar product','商品を追加','添加产品','添加商品','添加同款商品','添加相同产品','One click to add','View details','查看详情','sc_product_opportunity_list_mode_view_detail','po_opportunity_add_similar_product','po_opportunity_one_click_add_product','一键添加']};
  const all=(selector,parent=root)=>[...parent.querySelectorAll(selector)],excluded=label=>!['只提报这个','采集商品同款'].some(value=>label?.includes(value));
  const first=(parent,selectors)=>selectors.map(selector=>parent?.querySelector(selector)).find(Boolean);
  const main=()=>root.querySelector('#GEC-main');
  const next=parent=>parent?.querySelector('.theme-arco-pagination-item.theme-arco-pagination-item-next')||parent?.querySelector('.core-pagination-item.core-pagination-item-next')||parent?.querySelector('.arco-pagination-item.arco-pagination-item-next');
  const disabled=button=>!button||button.classList.contains('theme-arco-pagination-item-disabled')||button.classList.contains('core-pagination-item-disabled');
  const buttons=()=>{
    let list=['.theme-arco-btn','.core-tabs-content .core-btn.core-btn-primary','.core-tabs-content .core-btn.core-btn-secondary','.core-tabs-content .core-btn.core-btn-primary-text','.core-table-cell .core-btn','div[class^="grid-layout-"] .pulse-button','div[class^="card-layout-"] .arco-btn','#GEC-main .core-grid .core-btn'].flatMap(selector=>all(selector)).filter(node=>excluded(text(node)));
    if(!list.length)list.push(...all('div[class^="grid-layout-"] .core-btn'),...all('#GEC-main .core-btn'));
    list=list.filter(node=>excluded(text(node)));
    if(win.location?.pathname==='/product/opportunity/search'){
      const grid=unique(list).filter(node=>node.closest('.core-grid-item')&&labels.entry.includes(node.textContent?.trim()));
      if(grid.length)return grid.sort((a,b)=>a.compareDocumentPosition(b)&win.Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
    }
    const label=labels.entry.find(value=>list.some(node=>value===node.textContent?.trim()));return unique(list.filter(node=>label===node.textContent?.trim()));
  };
  const content=row=>first(row,['div[class^="content-"].cursor-pointer','div[class^="_content"].cursor-pointer','div[data-uid^=opportunityinformation]','div[class^="_titleContainer"]','div[class^="titleContainer"]','div[class^="titleText"]','div[class^="_title_"]']);
  const rowFor=button=>button.closest('tr')||button.closest('.core-table-tr')||button.closest('.core-grid-item');
  const title=button=>{
    const row=rowFor(button),card=button.closest('div[class^="sc-"]'),compact=button.closest('div[class^="card-"]');
    let value=text(row?.querySelector('td'))||text(row?.querySelector('.core-table-td'))||text(row?.querySelector('td:nth-child(2)'))||text(row?.querySelector('.core-table-td:nth-child(2)'))||text(button.parentElement?.querySelector('div[data-uid^="opportunityinformation"]'))||text(card?.querySelector('.content.w-full.text-neutral-text1.text-body-m-medium.mb-4.cursor-pointer'))||text(first(card,['div[class^="_titleContainer"]','div[class^="titleContainer"]','div[class^="titleText"]']))||text(button.closest('.core-table-tr')?.querySelector('.content.w-full.text-neutral-text1.text-body-m-regular.mb-8.cursor-pointer'))||text(first(compact,['div[class^="title-"]','div[class^="card-title-"]','div[data-uid^=opportunityinformation]']))||text(content(row));
    value=value.split('\n')[0].replaceAll('新品','').trim();if(value.startsWith('New\u00a0'))value=value.replace('New\u00a0','');return value.trim();
  };
  const image=button=>{const row=button.closest('tr')||button.closest('.core-table-tr');return row?.querySelector('td img')?.src||row?.querySelector('.core-table-td img')?.src||row?.querySelector('td:nth-child(3) img')?.src||row?.querySelector('.core-table-td:nth-child(3) img')?.src||button.closest('.core-grid-item')?.querySelector('img')?.src||button.closest('.pulse-image-with-inner-footer')?.querySelector('img')?.src||button.closest('div[class^="card-wrapper-"]')?.querySelector('.core-image-img')?.src||button.closest('div[class^="card-"]')?.querySelector('.core-image-img')?.src||button.closest('div[class^="card-wrapper-"]')?.querySelector('.arco-image-img')?.src||button.closest('div[class^="card-"]')?.querySelector('.arco-image-img')?.src||'';};
  const descriptor=button=>({title:title(button),image:image(button),index:buttons().indexOf(button)});
  const modal=()=>all('.theme-arco-drawer,.core-drawer,.arco-drawer').at(-1)??null;
  const hot=()=>labels.hot.some(label=>all('.core-tabs-header-title.core-tabs-header-title-active').some(node=>text(node).includes(label)));
  const fingerprint=row=>{const value=text(row?.querySelector('.gs-table-cell-describe .arco-typography'));if(value)return value;const url=row?.querySelector('img')?.src;if(!url)return '';const parts=url.split('com');return parts.length>1?parts.slice(1).join(''):url;};
  const checkboxDisabled=checkbox=>['theme-arco-checkbox-disabled','core-checkbox-disabled','arco-checkbox-disabled'].some(name=>checkbox.classList.contains(name));
  const checkboxes=drawer=>all('.theme-arco-checkbox.theme-m4b-checkbox',drawer).concat(all('.core-checkbox',drawer),all('.arco-checkbox',drawer).filter(node=>!node.closest('th')));
  const titleInputs=drawer=>['.theme-arco-table tr div[contenteditable^="true"]','.core-table tr .ProseMirror','.pulse-input-textarea'].flatMap(selector=>all(selector,drawer));
  const inputRows=()=>{const drawer=modal();if(!drawer)return [];return titleInputs(drawer).map(input=>{
    const value=text(input)||input.value||'',cell=input.closest('.flex.flex-col.flex-1')||input.closest('.core-table-cell');
    const keywordClass=name=>name.startsWith('SeoTitleList__searchTagSelect')||name.startsWith('searchTag')||name.startsWith('_searchTag')||name.startsWith('pulse-tag-ng');
    const tags=cell?all('button,.pulse-tag-ng',cell).filter(button=>[...button.classList].some(keywordClass)):[];
    return {input,tags:tags.map(button=>({button,text:text(button),repeatLength:text(button).length>1?(value.match(RegExp(' '+text(button)+' ','gi'))||[]).length:1,
      selected:[...button.classList].some(name=>name.startsWith('SeoTitleList__searchTagSelect')||name.startsWith('_searchTagSelect')||name.startsWith('searchTagSelect'))}))};
  });};
  const errors=()=>{const drawer=modal();return drawer?['p[class^=FormErrorTips]','p[class^=sc-]','p.hoynti'].flatMap(selector=>all(selector,drawer)):[];};
  const actionButton=(kind,drawer=modal())=>drawer?['.theme-arco-btn.theme-arco-btn-primary','.core-btn.core-btn-primary','.arco-btn.arco-btn-primary'].flatMap(selector=>all(selector,drawer)).find(button=>labels[kind].some(label=>button.textContent?.includes(label))):null;
  const actionDisabled=button=>!!button?.disabled||button?.getAttribute('aria-disabled')==='true'||['theme-arco-btn-disabled','core-btn-disabled','arco-btn-disabled'].some(name=>button?.classList.contains(name));
  const snapshot=()=>{const drawer=modal(),submit=actionButton('submit');return {targets:buttons().map(descriptor),titles:buttons().map(title).map(value=>value.replaceAll('# ','')).filter(Boolean),hot:hot(),
    cardRanking:all('.text-neutral-text1,.text-head-l').some(node=>['商品卡片排名'].includes(node.textContent)),isAllStore:win.location?.pathname.includes('product-supply/business-opportunity/list'),
    modal:!!drawer,submit:!!submit,submitDisabled:actionDisabled(submit),errors:errors().map(text),modalTitles:drawer?titleInputs(drawer).map(input=>text(input)||input.value||''):[],
    rows:drawer?checkboxes(drawer).filter(node=>!checkboxDisabled(node)&&!node.closest('th')).map(node=>fingerprint(node.closest('tr'))).filter(Boolean):[]};};
  if(snapshotOnly)return snapshot();
  return {root,win,text,all,labels,main,next,disabled,buttons,content,rowFor,title,image,descriptor,modal,hot,fingerprint,checkboxDisabled,checkboxes,inputRows,errors,actionButton,actionDisabled,snapshot};
}

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function runNativeOpportunity({config=NATIVE_OPPORTUNITY_DEFAULTS,onlyTarget}={},deps={}){
  const dom=nativeOpportunityDom(deps.document),settings=nativeOpportunityConfig(config),wait=deps.wait??sleep,now=deps.now??Date.now,assertCurrent=deps.assertCurrent??(async()=>{}),shouldStop=deps.shouldStop??(()=>false);
  const started=now(),deadline=settings.time?started+settings.time*60000:Infinity,results=[],errorImages=[];let token,submitted=false,success=0,currentTitle='',round=0,stopped=false,pending=null;
  const progress=message=>deps.onProgress?.({message,success,round,currentTitle,results:[...results],running:true});
  const expired=()=>now()>=(deps.deadline?.()??deadline);
  const check=async()=>{if(shouldStop()||expired())throw Object.assign(new Error('已结束提报'),{stopped:true});await assertCurrent(token);if(shouldStop()||expired())throw Object.assign(new Error('已结束提报'),{stopped:true});};
  const refreshConfig=async()=>{if(deps.readConfig)Object.assign(settings,nativeOpportunityConfig(await deps.readConfig()));};
  const pause=async ms=>{await check();await wait(ms);await check();};
  const click=async node=>{await check();if(!node?.isConnected)throw new Error('原商机或弹窗已变化');node.click();};
  const poll=async(fn,timeout=30000)=>{const until=now()+timeout;for(;;){await check();const value=fn();if(Array.isArray(value)?value.length:value)return value;if(now()>=until)return null;await pause(100);}};
  const loading=async drawer=>{
    if(!drawer)return;const busy=()=>!drawer.isConnected||drawer.querySelector('.theme-arco-spin-loading-layer,.core-spin-loading-layer,.core-spin-loading,.arco-spin-loading-layer,.pulse-loading-icon');
    await poll(busy,1000);await poll(()=>!drawer.isConnected||!drawer.querySelector('.theme-arco-spin-loading-layer,.core-spin-loading-layer,.core-spin-loading,.arco-spin-loading-layer,.pulse-loading-icon'));
  };
  const close=async()=>{const drawer=dom.modal(),button=drawer?.querySelector('.theme-arco-drawer-close-icon,.core-drawer-close-icon,.theme-arco-drawer-mask,.core-drawer-mask');if(button){await click(button);await pause(500);}};
  const input=async(element,value)=>{const win=element.ownerDocument.defaultView,setter=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')?.set,old=element.value;
    await check();if(setter)setter.call(element,value);else element.value=value;element._valueTracker?.setValue(old);element.dispatchEvent(new win.Event('input',{bubbles:true}));element.dispatchEvent(new win.Event('change',{bubbles:true}));
    for(const type of ['keydown','keypress','keyup'])element.dispatchEvent(new win.KeyboardEvent(type,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true}));};
  const available=async(drawer,seen)=>{
    for(;;){await check();const list=await poll(()=>dom.checkboxes(drawer),3000)||[];if(!list.length||list.every(dom.checkboxDisabled))return [];
      const header=drawer.querySelector('table th .arco-checkbox'),hot=dom.hot();const choices=list.filter(box=>{
        if(dom.checkboxDisabled(box))return false;const row=box.closest('tr');if(!row)return false;
        const name=dom.fingerprint(row),status=dom.text(row.querySelector('.pulse-tag-ng'));if(['已下架','Deactivated'].includes(status)||name&&seen.includes(name))return false;
        if(!header){const title=dom.text(row.querySelector('div[class^=content],div[class^=_content],div[class^=index-module__content],span.core-typography.pulse-typography-text'));if(settings.keyword&&title.length>250&&!hot)return false;}
        return true;
      });if(choices.length)return choices.slice(0,20);
      const next=dom.next(drawer);if(dom.disabled(next))return [];await click(next);await loading(drawer);
    }
  };
  const submit=async(button,seen,target)=>{
    await refreshConfig();
    const drawer=dom.modal();if(!drawer)throw new Error('未找到弹窗 opportunityToSubmit');
    let choices=[],search=drawer.querySelector('form input')||drawer.querySelector('.pulse-flat-filter .core-input');
    let keyword=currentTitle,precision=settings.precision&&keyword.split(' ').length<6;
    if(precision&&search){while(keyword){await input(search,keyword);await pause(300);await loading(drawer);choices=await available(drawer,[...errorImages,...seen]);if(choices.length||keyword.split(' ').length===1)break;keyword=keyword.split(' ').pop();}
      if(!choices.length){await close();return {count:0,over:true,images:[]};}}
    if(!choices.length){if(search&&precision){await input(search,'');await pause(300);await loading(drawer);}choices=await available(drawer,[...errorImages,...seen]);}
    if(!choices.length){await close();return {count:0,over:true,images:[]};}
    for(const checkbox of choices){if(!checkbox.className.includes('disabled')&&!checkbox.closest('th')){await click(checkbox);if(settings.qps)await pause(900);}}
    (drawer.querySelector('.theme-arco-pagination,.core-pagination'))?.scrollIntoView({behavior:'smooth',block:'center'});await pause(500);
    const next=await poll(()=>dom.actionButton('next')||dom.actionButton('submit'));if(!next)throw new Error('未找到提交按钮');let submitButton=dom.actionButton('submit');
    if(dom.actionButton('next')){await click(next);submitButton=await poll(()=>dom.actionButton('submit'));await pause(500);}
    const finalDrawer=dom.modal();if(!finalDrawer)throw new Error('未找到弹窗 submit');
    const toggle=finalDrawer.querySelector('.theme-arco-drawer-footer .theme-arco-switch,.core-drawer-footer .core-switch');
    if(toggle&&(toggle.classList.contains('theme-arco-switch-checked')||toggle.classList.contains('core-switch-checked')))await click(toggle);
    const rows=dom.inputRows(),repeatImages=rows.filter(row=>row.tags.length&&row.tags.every(tag=>tag.repeatLength>1)).map(row=>dom.fingerprint(row.input.closest('tr')));
    const allRepeat=!!repeatImages.length&&!!rows.length&&repeatImages.length===rows.length;
    const images=choices.filter(box=>!dom.checkboxDisabled(box)).map(box=>dom.fingerprint(box.closest('tr'))).filter(Boolean);
    if(allRepeat){await close();return {count:0,over:false,images,alreadyApplied:true};}
    let bans=[];
    if(settings.keyword&&!dom.hot()&&settings.ai){progress('正在进行 AI智能 检测...');
      try{const result=await deps.detectBannedWords?.({token,target,titles:dom.snapshot().titles});if(!result)throw Object.assign(new Error('本人 AI 检测尚未接入'),{requestNotSent:true});bans=result.bans??result;if(result.warning)progress('AI检测失败：'+result.warning);}
      catch(error){if(error.outcomeUnknown)throw error;progress('AI检测失败：'+error.message);}
    }
    if(JSON.stringify(dom.descriptor(button))!==JSON.stringify(target))throw new Error('原商机已变化，尚未提交');
    const allBans=normalizeNativeOpportunityBanList(bans).filter(Boolean).join(' ').split(' ');
    if(currentTitle&&currentTitle.split(' ').every(word=>allBans.includes(word))){await close();return {count:0,over:false,images,skipped:true,reason:'包含品牌词'};}
    for(const row of rows)for(const tag of row.tags){if(settings.repeat&&tag.repeatLength>1&&tag.selected){await click(tag.button);await click(tag.button);}
      if(tag.repeatLength===0&&!tag.selected&&settings.keyword&&tag.text?.split(' ').every(word=>!allBans.includes(word))){row.input.selectionStart=row.input.selectionEnd=(row.input.value||dom.text(row.input)).length;await click(tag.button);}}
    submitButton=submitButton||await poll(()=>dom.actionButton('submit'));if(!submitButton)throw new Error('未找到提交按钮');if(dom.actionDisabled(submitButton))throw Object.assign(new Error('平台提交按钮尚不可用，请先核对原生表单'),{requestNotSent:true});await pause(500);
    await check();const claim=await deps.markPending({token,target,count:images.length});pending=claim;await check();if(JSON.stringify(dom.descriptor(button))!==JSON.stringify(target))throw new Error('原商机已变化，尚未点击提交');submitted=true;submitButton.click();
    const errors=dom.errors();if(errors.length){const failed=errors.map(node=>dom.fingerprint(node.closest('.theme-arco-table-tr,.core-table-tr,tr'))).filter(Boolean);errorImages.push(...failed);if(errorImages.length>500)errorImages.splice(0,errorImages.length-500);
      const result=await deps.reportResult({token,status:'failure',submitted:true,message:errors.map(dom.text).join('、')});pending=result?.pending??null;submitted=false;if(result?.status==='pending'||pending)throw Object.assign(new Error(result.message||'本次原生提报结果待核对'),{outcomeUnknown:true});await close();return {count:0,over:false,images:failed};}
    if(!await poll(()=>!dom.modal()))throw Object.assign(new Error('本次原生提报结果待核对，请勿重复提交'),{outcomeUnknown:true});
    const result=await deps.reportResult({token,status:'success',submitted:true});pending=result?.pending??null;submitted=false;
    if(result?.status==='pending'||pending)throw Object.assign(new Error(result.message||'本次原生提报结果待核对'),{outcomeUnknown:true});
    await close();return {count:images.length,over:false,images};
  };
  try{
    const begun=await deps.begin({onlyTarget});if(begun?.pending)return {status:'pending',success,results,pending:begun.pending,stopped:true};token=begun.token;
    await close();let first=true;
    for(;;){await check();let buttons=dom.buttons();if(onlyTarget)buttons=buttons.filter(button=>JSON.stringify(dom.descriptor(button))===JSON.stringify(onlyTarget));else if(first)buttons=buttons.slice(settings.startNum-1).length?buttons.slice(settings.startNum-1):buttons;
      if(!buttons.length)throw new Error('未找到提报拿奖励按钮');let button=buttons[0];
      while(button){await check();await refreshConfig();currentTitle=dom.title(button);const target=dom.descriptor(button);let seen=[];const rounds=settings.count||NATIVE_OPPORTUNITY_DEFAULTS.count;
        for(let attempt=0;attempt<rounds&&button.isConnected;attempt++){await check();round=attempt+1;progress('操作商品机会：'+currentTitle);button.scrollIntoView({behavior:'smooth',block:'start'});
          const grid=button.closest('.core-grid-item'),content=grid&&rootQueryTabs(dom.root)?dom.content(grid):null;await click(content||button);await pause(400);
          const drawer=dom.modal();if(!drawer)throw new Error('未找到弹窗 watch modal loading');await loading(drawer);
          const pick=[...dom.all('.theme-arco-drawer-footer button',drawer),...dom.all('.core-drawer-footer button',drawer)].find(node=>dom.labels.pick.includes(node.textContent));if(pick)await click(pick);
          const item=await submit(button,seen,target);seen=[...seen,...item.images];success+=item.count;results.push({title:currentTitle,round,status:item.skipped?'skipped':item.alreadyApplied?'already_applied':item.count?'success':'empty',count:item.count,...(item.reason?{message:item.reason}:{})});progress(item.skipped?'本次提报跳过，原因：'+item.reason:item.count?'提报成功'+item.count+'个商品，总共成功'+success+'个商品':'本次暂无可提报的商品');
          if(item.over)break;await pause(200);await pause(1000);
        }
        if(onlyTarget)break;const current=dom.buttons(),index=current.indexOf(button);button=current[index+1];
      }
      if(onlyTarget)break;const next=dom.next(dom.main());if(dom.disabled(next))break;await click(next);const main=dom.main();await poll(()=>main.querySelector('.theme-arco-spin.theme-arco-spin-loading,.core-spin.core-spin-loading,.core-skeleton'));await poll(()=>!main.querySelector('.theme-arco-spin.theme-arco-spin-loading,.core-spin.core-spin-loading,.core-skeleton'));first=false;
    }
  }catch(error){stopped=true;if(submitted||pending||error.outcomeUnknown){const result=token?await Promise.resolve().then(()=>deps.reportResult({token,status:'pending',submitted,message:error.message})).catch(()=>null):null;pending=result?.pending??pending;return {status:'pending',success,results,pending,stopped,message:error.message};}
    if(!error.stopped)results.push({title:currentTitle,round,status:'failed',message:error.message});return {status:error.stopped?'stopped':'failure',success,results,stopped,message:error.message};
  }finally{if(token)await Promise.resolve().then(()=>deps.finish({token})).catch(()=>{});}
  return {status:'success',success,results,pending,stopped};
}
const rootQueryTabs=root=>root.querySelectorAll('.core-tabs-header').length;

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export async function mountNativeOpportunityTools(host,{request,cleanup=request,isCurrent=()=>host.isConnected,document:root=host.ownerDocument,wait,now,onBusy=()=>{}}={}){
  const initial=await request({action:'state'});if(!isCurrent())return {destroy(){}};
  const state={config:nativeOpportunityConfig(initial.config),context:initial.context,pending:initial.pending??null,running:false,collecting:false,message:'',settings:null,startAt:null,countdown:''};let disposed=false,stopped=false,activeToken,scanTimer,countdownTimer;
  const current=()=>!disposed&&isCurrent(),dom=nativeOpportunityDom(root);let prefsTail=Promise.resolve(),lastPageShape='';
  const call=options=>{if(!current())throw Object.assign(new Error('商机页面已切换'),{scopeChanged:true,requestNotSent:true});return request({...options,expected:state.context});};
  const save=patch=>{state.config=nativeOpportunityConfig({...state.config,...patch});prefsTail=prefsTail.catch(()=>{}).then(()=>call({action:'save',config:patch}));void prefsTail.catch(error=>{state.message=error.message;paint();});};
  function paint(){if(!current())return;if(state.settings&&host.querySelector('[data-native-op-settings]')?.open){host.querySelector('[role="status"]').textContent=state.message;return;}const snapshot=dom.snapshot(),busy=state.running||state.collecting;lastPageShape=JSON.stringify([snapshot.cardRanking,snapshot.isAllStore]);host.innerHTML=`<style>${nativeDialogCSS}.native-op-settings-checks{display:flex;flex-wrap:wrap;gap:6px 18px}dialog[data-native-op-settings]{--native-dialog-width:620px}</style><div class="native-opportunity-controls"><label>第几个开始<input data-native-op-number="startNum" type="number" step="any" min="1" max="100" value="${esc(state.config.startNum??'')}" ${snapshot.cardRanking?'disabled':''}></label>${[['qps','速度降低'],['precision','精准搜索'],['keyword','添加关键词'],['repeat','去重复关键词']].map(([key,label])=>`<label><input type="checkbox" data-native-op-toggle="${key}" ${state.config[key]?'checked':''} ${snapshot.cardRanking||snapshot.isAllStore&&['precision','keyword','repeat'].includes(key)?'disabled':''}>${label}</label>`).join('')}<button type="button" data-native-op-action="settings">设置</button>${snapshot.cardRanking?'':`<button type="button" data-native-op-action="start" ${busy||state.pending?'disabled':''}>${state.config.startNum!==1&&state.config.startNum?'从'+state.config.startNum+'个开始提报(AI智能)':'自动整页提报(AI智能)'}</button>`}${busy?'<button type="button" data-native-op-action="stop">结束'+(state.collecting?'采集':'提报')+'</button>':''}<button type="button" data-native-op-action="open-collect" ${busy?'disabled':''}>采集页面商品同款</button></div><p role="status">${esc(state.message)}</p>${state.countdown?'<small data-native-op-deadline>'+esc(state.countdown)+'</small>':''}${state.pending?'<button type="button" data-native-op-action="ack">'+(state.pending.kind==='brand'?'已核对本人服务记录':state.pending.kind==='collect'?'已在妙手采集箱核对':'已在商家后台核对')+'</button>':''}`;
    if(state.settings){
      const form=root.createElement('dialog');form.dataset.nativeOpSettings='';
      form.innerHTML=`<header><h3>自动提报 - 精细设置</h3><button type="button" class="native-dialog-close" tabindex="-1" aria-label="关闭" data-native-op-action="close-settings">×</button></header>
        <h4>提报设置</h4><div class="native-dialog-grid"><label>提报轮数<input type="number" step="any" min="0" autofocus data-native-op-setting="count" value="${esc(state.settings.count??'')}"></label><label>定个时间（分）<input type="number" step="any" min="0" data-native-op-setting="time" value="${esc(state.settings.time??'')}"></label></div>
        <p>每单个商品机会提报，最多提报多少轮，1轮5个商品，20轮则能提报100个商品（看不懂就默认即可，别修改）</p><p>到时间自动停止，主打一个安心睡觉（单位为分钟，0则提报完成自动停止）</p>
        <div class="native-op-settings-checks">${[['ai','AI 检测'],['singleTb','单个提报'],['singleGather','单个采集']].map(([key,label])=>`<label><input type="checkbox" data-native-op-setting="${key}" ${state.settings[key]?'checked':''}>${label}</label>`).join('')}</div>
        <p class="native-dialog-notice">提报会AI自动检测剔除：品牌词、违规词、成人用品等关键词！</p><footer><button type="button" data-native-op-action="cancel-settings">取消</button><button type="button" class="native-dialog-primary" data-native-op-action="save-settings">保存</button></footer>`;
      nativeDialogLayout(form);host.append(form);form.addEventListener('cancel',event=>{event.preventDefault();state.settings=null;paint();host.querySelector('[data-native-op-action="settings"]')?.focus();});form.showModal();
    }
  }
  async function start(onlyTarget){if(state.running||state.collecting||state.pending)return;await prefsTail;stopped=false;state.running=true;state.startAt=state.config.time?(now??Date.now)():null;
    const deadline=()=>state.startAt!==null&&state.config.time?state.startAt+state.config.time*60000:Infinity;
    const countdown=()=>{if(state.startAt===null||!state.config.time){state.countdown='';return;}const remaining=deadline()-(now??Date.now)();state.countdown=remaining<=0?'提报结束':Math.ceil(remaining/60000)+' 分钟后结束';if(remaining<=0&&!stopped)void stop();paint();};
    countdown();if(state.startAt!==null)countdownTimer=setInterval(countdown,10000);onBusy(true);paint();try{
    const result=await runNativeOpportunity({config:state.config,onlyTarget},{document:root,wait,now,deadline,readConfig:async()=>{await prefsTail;return state.config;},shouldStop:()=>stopped||!current(),assertCurrent:token=>token?call({action:'verify',token}):Promise.resolve(),
      begin:async options=>{const result=await call({action:'begin',...options});activeToken=result.token;return result;},markPending:options=>call({action:'mark',...options}),reportResult:options=>call({action:'result',...options}),detectBannedWords:options=>call({action:'brand',...options}),finish:options=>call({action:'finish',...options}),
      onProgress:progress=>{state.message=progress.message;paint();}});state.pending=result.pending??null;state.message=result.status==='pending'?result.message||'提报结果待核对':result.status==='failure'?result.message:'提报完成，成功自动提报'+result.success+'个商品';
  }catch(error){state.message=error.message;}finally{activeToken=null;state.running=false;clearInterval(countdownTimer);state.startAt=null;state.countdown='';onBusy(false);paint();}}
  async function collect(target,button){
    if(state.running||state.collecting||state.pending)return;
    if(!target.image){state.message='未找到当前商机商品图片';paint();return;}
    if(!root.defaultView.confirm('将上传这条商机的商品主图到第三方 www.temaishuju.com 搜索 1688 同款，并把符合条件的商品链接写入当前登录的妙手采集箱。确认继续吗？'))return;
    stopped=false;state.collecting=true;onBusy(true);paint();
    try{
      const result=await call({action:'collect',target,uploadConfirmed:true});
      state.pending=result.pending??null;state.message=result.message||'采集完成，请前往妙手采集箱查看';
      if(button?.isConnected&&result.status==='synced')button.textContent='采集完成！';
    }catch(error){state.message=error.message;}finally{state.collecting=false;onBusy(false);paint();}
  }
  async function stop(){if(stopped)return;stopped=true;state.message='结束'+(state.collecting?'采集':'提报')+'，等待当前结果';paint();if(state.collecting)await call({action:'stopCollect'});else if(activeToken)await call({action:'stop',token:activeToken});}
  const generated=new Set();
  function scan(){if(!current())return;const page=dom.snapshot();if(JSON.stringify([page.cardRanking,page.isAllStore])!==lastPageShape)paint();for(const [index,button]of dom.buttons().entries()){
    for(const [key,label,action]of [['singleTb',(index+1)+' 只提报这个','single'],['singleGather','采集商品同款','collect']]){
      const parent=button.parentElement;if(!parent)continue;let own=[...parent.querySelectorAll('[data-native-op-row]')].find(node=>node.dataset.nativeOpRow===action);
      if(!state.config[key]){own?.remove();continue;}if(!own){own=root.createElement('button');own.type='button';own.dataset.nativeOpRow=action;own.addEventListener('click',event=>{event.stopPropagation();event.preventDefault();if(action==='single')void start(dom.descriptor(button));else void collect(dom.descriptor(button),own);});parent.insertBefore(own,button);generated.add(own);}if(own.textContent!=='采集完成！')own.textContent=label;own.disabled=state.running||state.collecting||!!state.pending;
    }
  }}
  const change=event=>{const input=event.target;if(input.dataset.nativeOpToggle){save({[input.dataset.nativeOpToggle]:input.checked});paint();}if(input.dataset.nativeOpNumber){save({[input.dataset.nativeOpNumber]:input.value===''?undefined:Number(input.value)});}if(input.dataset.nativeOpSetting&&state.settings){const value=input.type==='checkbox'?input.checked:normalizePromotionNumber(input.value,{min:0});state.settings[input.dataset.nativeOpSetting]=value===''?undefined:value;if(input.type!=='checkbox')input.value=value;}};
  const keydown=event=>{const input=event.target;if(input.matches('[data-native-op-setting][type="number"]')&&['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();input.value=stepPromotionNumber(input.value,{min:0},event.key==='ArrowUp'?1:-1);input.dispatchEvent(new root.defaultView.Event('change',{bubbles:true}));}};
  const click=event=>{const button=event.target.closest('[data-native-op-action]');if(!button||button.disabled)return;void(async()=>{switch(button.dataset.nativeOpAction){case'start':await start();break;case'stop':await stop();break;case'open-collect':await call({action:'openCollect'});break;case'settings':state.settings={...state.config};paint();break;case'cancel-settings':case'close-settings':state.settings=null;paint();host.querySelector('[data-native-op-action="settings"]')?.focus();break;case'save-settings':save(state.settings);state.settings=null;await prefsTail;scan();paint();break;case'ack':await call({action:'ack',pendingToken:state.pending});state.pending=null;state.message='已核对提报结果';paint();break;}})().catch(error=>{state.message=error.message;paint();});};
  host.addEventListener('change',change);host.addEventListener('keydown',keydown);host.addEventListener('click',click);paint();scan();scanTimer=setInterval(scan,500);
  const disposeRequest=options=>Promise.resolve().then(()=>cleanup({...options,expected:state.context}));
  return {state,start,stop,destroy(){disposed=true;stopped=true;clearInterval(scanTimer);clearInterval(countdownTimer);if(state.collecting)void disposeRequest({action:'stopCollect'}).catch(()=>{});if(activeToken){const token=activeToken;void disposeRequest({action:'stop',token}).finally(()=>disposeRequest({action:'finish',token})).catch(()=>{});}host.removeEventListener('change',change);host.removeEventListener('keydown',keydown);host.removeEventListener('click',click);for(const button of generated)button.remove();onBusy(false);}};
}
