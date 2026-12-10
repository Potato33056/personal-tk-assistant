// Registered native ProductEdit flow, recovered from ProductEdit__chance__jujg9:23–294.
export const MERCHANT_EDITOR_UPDATE_LABELS=['更新','Update','Aktualisieren','Actualización','Atualizar','Mettre à jour','Aggiornare','Oppdater','Opdater','Uppdatera','อัปเดต','Cập nhật','Perbarui','Kemaskini','更新する','Pembaruan','product_edit_page_btn_update'];
export const MERCHANT_EDITOR_DEFAULTS={isAiTitle:false,nativeAi:true,closeSizeTable:false,originPreset:'中国',removeBrand:true,enableCustomPrompt:false};
export const merchantEditorPendingStorageKey=expected=>'merchant-editor-pending:'+JSON.stringify([expected.origin,expected.region,expected.sellerId]);
export const MERCHANT_EDITOR_ORIGIN_ALIASES={中国:['中国','中国大陆','Chinese','Mainland China'],本地:['本地','Local'],美国:['美国','America'],日本:['日本','Japan'],中国台湾:['中国台湾','China Taiwan'],墨西哥:['墨西哥','Mexico'],越南:['越南','Vietnam'],泰国:['泰国','Thailand'],英国:['英国','United Kingdom'],德国:['德国','Germany'],新西兰:['新西兰','New Zealand'],欧美:['欧美','Europe & America'],哥伦比亚:['哥伦比亚','Colombia'],欧洲:['欧洲','Europe'],加拿大:['加拿大','Canada'],UK:['UK','UK'],印度:['印度','India'],法国:['法国','France'],'South Africa':['South Africa','South Africa'],印度尼西亚:['印度尼西亚','Indonesia'],孟加拉国:['孟加拉国','Bangladesh'],瑞典:['瑞典','Sweden'],巴西:['巴西','Brasil'],阿根廷:['阿根廷','Argentina'],马来西亚:['马来西亚','Malaysia'],菲律宾:['菲律宾','Philippines'],澳大利亚:['澳大利亚','Australia'],智利:['智利','Chile'],韩国:['韩国','Korea'],新加坡:['新加坡','Singapore']};
const text=node=>node?.innerText??node?.textContent??'';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// ProductEdit and productEditPageText in Aurora v3.3.2 (jujg9, dUnVO).
const labelText=value=>value.replace(/[*＊]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const noOptions=new Set(['否','无','不','没有','no','none','nein','keine','kein','non','aucun','aucune','não','nao','nenhum','nenhuma','ninguno','ninguna','nessuno','nessuna','nee','nej','nei','nie','ei','ไม่','ไม่ใช่','ไม่มี','không','không có','tidak','tiada','tidak ada','いいえ','なし','아니요','아니오','없음']);
const originLabels=new Set(['原产地','region of origin','country of origin','country/region of origin','herkunftsland','ursprungsland','herkunftsregion','ursprungsregion',"pays d'origine","région d'origine",'país de origen','región de origen','país de origem','região de origem','paese di origine','regione di origine']);
const brandLabels=new Set(['品牌','brand','marke','marque','marca','merk','märke','merke','mærke','marka','ยี่ห้อ','แบรนด์','thương hiệu','merek','jenama','ブランド','브랜드']);
const syncTitle=/同步|同期|sync|sincron|sinkron|ซิงค์|đồng bộ/i;
const clipText=(value,max=60)=>{
  const summary=String(value??'').replace(/\s+/g,' ').trim();
  return summary.length>max?summary.slice(0,max)+'…':summary;
};
export function merchantEditorUpdateButton(root=globalThis.document){
  return [...root.querySelectorAll('.core-btn-primary')].find(button=>MERCHANT_EDITOR_UPDATE_LABELS.includes(text(button))||MERCHANT_EDITOR_UPDATE_LABELS.includes(text(button.querySelector('span'))));
}
export function merchantEditorSuggestionControls(root=globalThis.document){
  return [...root.querySelectorAll('form .core-btn-secondary.core-btn-size-small'),...root.querySelectorAll('form .cursor-pointer.text-neutral-text1.text-body-s-medium.flex.items-center')]
    .filter(control=>{
      const label=labelText(text(control.closest('div[id]')?.querySelector('label')));
      return !((text(control).includes('应用')||text(control).includes('AI 建议'))&&(label.includes('品牌')||brandLabels.has(label)));
    });
}
export function trimMerchantEditorTitle(value,max=255){
  if(!value)return '';let title=String(value);if(title.length<=max)return title;
  title=title.slice(0,max);const space=title.lastIndexOf(' ');if(space>-1)title=title.slice(0,space);return title.replace(/,+$/,'');
}
export async function dispatchMerchantEditorTitle(input,value,{wait=sleep,assertCurrent=async()=>{}}={}){
  const win=input.ownerDocument.defaultView,old=input.value;input.focus?.();
  await assertCurrent();const setter=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')?.set;
  if(setter)setter.call(input,value);else input.value=value;
  input._valueTracker?.setValue(old);
  input.dispatchEvent(typeof win.InputEvent==='function'?new win.InputEvent('input',{bubbles:true,cancelable:true,data:value,inputType:'insertText'}):new win.Event('input',{bubbles:true,cancelable:true}));
  input.dispatchEvent(new win.Event('change',{bubbles:true,cancelable:true}));await wait(0);await assertCurrent();
  for(const type of ['keydown','keypress','keyup'])input.dispatchEvent(new win.KeyboardEvent(type,{key:'Enter',code:'Enter',keyCode:13,which:13,charCode:13,bubbles:true,cancelable:true}));
  await wait(0);await assertCurrent();input.blur?.();
  for(const type of ['blur','focusout'])input.dispatchEvent(new win.FocusEvent(type,{bubbles:true,cancelable:true}));
  await wait(0);await wait(600);await assertCurrent();
}

export async function runMerchantEditor({config={},previewTitle,url=globalThis.location?.href}={},deps={}){
  const root=deps.document??globalThis.document,wait=deps.wait??sleep,now=deps.now??Date.now,settings={...MERCHANT_EDITOR_DEFAULTS,...config};
  const shouldStop=deps.shouldStop??(()=>false),assertCurrent=deps.assertCurrent??(async()=>{}),timeout=deps.timeoutMs??30000;
  let submitted=false,nativeSuggestionCount=0,title,productId='',step='';
  const progress=message=>{step=message;deps.onProgress?.({message,submitted,nativeSuggestionCount,productId});};
  const check=async()=>{if(shouldStop())throw Object.assign(new Error('已结束优化'),{stopped:true});await assertCurrent();if(shouldStop())throw Object.assign(new Error('已结束优化'),{stopped:true});};
  const pause=async ms=>{await check();await wait(ms);await check();};
  const poll=async(fn,milliseconds=timeout,allowMissing=false)=>{const deadline=now()+milliseconds;for(;;){await check();const value=fn();if(value)return value;if(now()>=deadline){if(allowMissing)return null;throw new Error('获取DOM元素超时，请检查商家编辑页面。');}await pause(100);}};
  const click=async node=>{await check();node.click();};
  const visible=deps.isVisible??(node=>{const style=root.defaultView.getComputedStyle(node);return style.display!=='none'&&style.visibility!=='hidden'&&style.opacity!=='0'&&node.offsetWidth>0&&node.offsetHeight>0;});
  const submissionMessage=message=>{
    const evidence=[message,...[...root.querySelectorAll('div[role="dialog"] .core-modal-title')].filter(visible).map(node=>'弹窗「'+text(node)+'」'),
      ...[...root.querySelectorAll('.core-form-message, .core-form-item-message')].filter(visible).map(text)];
    const details=[...new Set(evidence.map(value=>clipText(value)).filter(Boolean))].slice(0,3).join('；');
    return '点了更新但没确认提交成功'+(details?'，页面提示：'+details:'');
  };
  const closeIncompleteChart=async()=>{
    const section=root.querySelector('#productlisting_CB_size_chart_title'),toggle=section?.querySelector('.core-switch');
    if(!section||!toggle||toggle.disabled||!toggle.classList.contains('core-switch-checked'))return;
    const missing=[...section.querySelectorAll('input[id^="rows"]')].find(input=>!input.value);
    if(missing&&visible(missing)){await click(toggle);await pause(500);}
  };
  try{
    productId=new URL(url).pathname.match(/^\/product\/(?:local\/)?edit\/(\d+)\/?$/)?.[1]||'';
    if(!productId)throw new Error('请在已注册的商家商品编辑页运行优化。');
    progress('等待编辑页加载');
    await poll(()=>{if(root.querySelector('#something-went-wrong-page'))throw new Error('编辑页面加载失败，请检查网络连接或刷新页面');return merchantEditorUpdateButton(root)&&root.querySelector('div[contenteditable="true"]')&&!root.querySelectorAll('#popUpContainer .theme-arco-icon').length;});
    await pause(500);
    if(settings.closeSizeTable){progress('检测尺码表');await pause(300);await closeIncompleteChart();}
    progress('检测合规问题');await pause(1000);
    const legalWait=deps.timeoutMs??15000;
    let legalDeadline=now()+legalWait,remaining=Infinity;
    for(;;){
      await check();const groups=[...root.querySelectorAll('#preview-product-legal-properties .core-radio-group')].filter(group=>!group.querySelector('.core-radio-checked'));
      if(!groups.length)break;
      if(groups.length<remaining){remaining=groups.length;legalDeadline=now()+legalWait;}
      if(now()>=legalDeadline){
        const question=groups[0].closest('.core-form-item')||groups[0].closest('div[id]');
        const label=question?.querySelector('label:not(.core-radio), .core-form-label-item');
        throw new Error('合规问题没法自动选「否」，请先在编辑页手动答完：'+(clipText(text(label)||question?.textContent)||'未知问题'));
      }
      const negative=[...groups[0].querySelectorAll('label')].find(label=>!label.classList.contains('core-radio-checked')&&noOptions.has(labelText(text(label))));
      if(negative)await click(negative);
      await pause(500);
    }
    await pause(500);
    if(settings.closeSizeTable){progress('检测尺码表');await pause(300);await closeIncompleteChart();}
    const titleInput=await poll(()=>root.querySelector('input[data-id="product.publish.product_name"]'));
    if(!settings.nativeAi&&settings.isAiTitle){
      progress('填入新标题');await pause(1000);
      const generated=previewTitle??await deps.resolveTitle?.({productId,originalTitle:titleInput.value,config:settings});
      if(generated?.status==='unknown'||generated?.status==='pending')return {status:'pending',submitted:false,productId,message:generated.message||'标题结果待确认，请先核对本人服务任务。'};
      title=trimMerchantEditorTitle(typeof generated==='string'?generated.trim():String(generated?.title??generated?.t??'').trim());
      if(!title)throw new Error('AI处理标题失败，标题结果为空。');if(title.length<30)throw new Error('标题长度不足');
      await dispatchMerchantEditorTitle(titleInput,title,{wait,assertCurrent:check});
    }
    progress('设置原产地');
    const originLabel=[...root.querySelectorAll('form label')].find(label=>originLabels.has(labelText(text(label))));
    const originSelect=originLabel?.parentElement?.querySelector('.core-select');
    if(originSelect&&!originSelect.textContent){
      const preset=String(settings.originPreset??'').trim()||'中国',aliases=MERCHANT_EDITOR_ORIGIN_ALIASES[preset]??[preset];
      await click(originSelect);await pause(300);
      const option=[...root.querySelectorAll('.core-trigger-position-bottom .core-select-option')].find(option=>aliases.includes(text(option).trim()));
      if(option){await click(option);await pause(300);progress('原产地：'+preset);}
    }
    if(settings.nativeAi){
      progress('官方AI优化检测');const controls=await poll(()=>merchantEditorSuggestionControls(root).length,15000,true);
      if(controls){await pause(8000);
        for(const control of merchantEditorSuggestionControls(root))await click(control);await pause(500);
        const secondPass=merchantEditorSuggestionControls(root);for(const control of secondPass)await click(control);await pause(300);
        nativeSuggestionCount=secondPass.length;
      }
      if(nativeSuggestionCount&&titleInput.value?.length>255){title=trimMerchantEditorTitle(titleInput.value);await dispatchMerchantEditorTitle(titleInput,title,{wait,assertCurrent:check});}
    }
    progress('点击更新');
    const update=merchantEditorUpdateButton(root);if(!update)throw new Error('编辑页没找到「更新」按钮');
    await check();await deps.markPending?.({productId,url});await check();submitted=true;update.click();await pause(500);
    const confirmation=root.querySelector('.core-modal-footer .core-btn-primary');
    if(confirmation){await click(confirmation);await pause(500);
      const synchronization=[...root.querySelectorAll('div[role="dialog"]')].find(dialog=>syncTitle.test(text(dialog.querySelector('.core-modal-title'))));
      const syncConfirm=synchronization?.querySelector('.core-modal-footer .core-btn-primary');if(syncConfirm){await click(syncConfirm);await pause(500);}
    }
    progress('等待提交结果');
    const observed=await poll(()=>{
      if(!merchantEditorUpdateButton(root))return {};
      const message=root.querySelector('.core-message-content')?.textContent;
      return message?{message}:null;
    },timeout,true);
    if(!observed||observed.message)return {status:'pending',submitted,productId,nativeSuggestionCount,message:submissionMessage(observed?.message)};
    await pause(1500);return {status:'success',submitted,productId,nativeSuggestionCount,...(title?{title}:{})};
  }catch(error){
    if(submitted)return {status:'pending',submitted,productId,nativeSuggestionCount,message:error.message,scopeChanged:!!error.scopeChanged};
    return {status:error.stopped?'stopped':'failure',submitted:false,productId,nativeSuggestionCount,message:clipText(error.message,120)||(step?'编辑页操作失败，停在「'+step+'」':'编辑页操作失败'),scopeChanged:!!error.scopeChanged};
  }
}

export function mountMerchantEditorTools(host,{intent,bridge,document:root=globalThis.document,wait,now}={}){
  if(!host||!intent)return null;
  const state={running:true,stopping:false,status:'running',message:'等待页面加载中...'};let stopped=false,disposed=false;
  host.innerHTML='<p role="status"></p><button type="button" data-merchant-editor-stop>结束优化</button>';
  const draw=()=>{if(!disposed){host.querySelector('[role="status"]').textContent=state.message;host.querySelector('button').disabled=state.stopping||!state.running;}};
  const stop=()=>{if(stopped)return;stopped=true;state.stopping=true;state.message='结束优化！等待当前操作完成...';draw();void Promise.resolve(bridge.stop?.(intent)).catch(()=>{});};
  host.querySelector('button').addEventListener('click',stop);draw();
  const promise=runMerchantEditor(intent,{document:root,wait,now,shouldStop:()=>stopped||disposed,
    assertCurrent:()=>bridge.assertCurrent(intent),markPending:info=>bridge.markPending(intent,info),resolveTitle:input=>bridge.resolveTitle?.(intent,input),
    onProgress:progress=>{state.message=progress.message;draw();void Promise.resolve(bridge.progress?.(progress.message)).catch(()=>{});}}).then(async result=>{
      state.running=false;state.status=result.status;state.message=result.message||({success:'优化完成',failure:'优化失败',pending:'商品更新结果待确认',stopped:'已结束优化'})[result.status];
      let actual=result;
      try{const completed=await bridge.complete(intent,result);if(completed&&['success','failure','pending','stopped'].includes(completed.status)){actual=completed;state.status=completed.status;state.message=completed.message||({success:'优化完成',failure:'优化失败',pending:'商品更新结果待确认',stopped:'已结束优化'})[completed.status];}}
      catch(error){if(!result.submitted&&error.requestNotSent&&!error.outcomeUnknown)state.message=result.message||error.message;else{state.status='pending';state.message=error.message;}}
      draw();return actual;
    });
  return {state,promise,stop,destroy(){disposed=true;stopped=true;}};
}
