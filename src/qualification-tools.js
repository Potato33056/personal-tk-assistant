// Source page: qualification__chance__iMYLI:21–151 and chanceUtil__chance__dqPZU:107–129,781–783.
const text=node=>node?.innerText??node?.textContent??'';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function qualificationProducts(root=globalThis.document){
  return [...root.querySelectorAll('.text-neutral-text3.text-sm.flex.items-center.leading-sm.mt-2')].map(element=>{
    const id=text(element).split(':')?.[1]?.trim(),row=element.closest('tr');if(!id||!row)return null;
    const status=text(row.querySelector('.theme-arco-tag-content'));
    return status&&!['可售','Live'].includes(status)?null:{id,status};
  }).filter(Boolean);
}
export function qualificationNext(root=globalThis.document){
  const main=root.querySelector('#GEC-main');
  return main?.querySelector('.theme-arco-pagination-item.theme-arco-pagination-item-next')||main?.querySelector('.core-pagination-item.core-pagination-item-next')||main?.querySelector('.arco-pagination-item.arco-pagination-item-next')||null;
}
export const qualificationNextDisabled=next=>!next||next.classList.contains('theme-arco-pagination-item-disabled')||next.classList.contains('core-pagination-item-disabled');
export function readQualificationPage(root=globalThis.document){return {items:qualificationProducts(root),hasNext:!qualificationNextDisabled(qualificationNext(root))};}

// Serialized MAIN helper: deliberately self-contained, no module-closure references.
export function readQualificationPageInPage(expectedUrl){
  if(location.href!==expectedUrl||!location.pathname.includes('qualification'))return null;
  const items=[...document.querySelectorAll('.text-neutral-text3.text-sm.flex.items-center.leading-sm.mt-2')].map(element=>{
    const id=(element.innerText??element.textContent??'').split(':')?.[1]?.trim(),row=element.closest('tr');if(!id||!row)return null;
    const status=row.querySelector('.theme-arco-tag-content')?.innerText??row.querySelector('.theme-arco-tag-content')?.textContent??'';
    return status&&!['可售','Live'].includes(status)?null:{id,status};
  }).filter(Boolean);
  const main=document.querySelector('#GEC-main'),next=main?.querySelector('.theme-arco-pagination-item.theme-arco-pagination-item-next')||main?.querySelector('.core-pagination-item.core-pagination-item-next')||main?.querySelector('.arco-pagination-item.arco-pagination-item-next');
  return {items,hasNext:!!next&&!next.classList.contains('theme-arco-pagination-item-disabled')&&!next.classList.contains('core-pagination-item-disabled')};
}
export async function nextQualificationPage({isFirst=true}={},deps={}){
  const root=deps.document??globalThis.document,wait=deps.wait??sleep,now=deps.now??Date.now,assertCurrent=deps.assertCurrent??(async()=>{});
  const main=root.querySelector('#GEC-main');if(!main)return false;
  const next=qualificationNext(root),first=main.querySelectorAll('.theme-arco-pagination-item')[1],active=main.querySelector('.theme-arco-pagination-item.theme-arco-pagination-item-active');
  if(qualificationNextDisabled(next)){if(!isFirst||!active||text(active)==='1')return false;await assertCurrent();first?.click();}
  else{await assertCurrent();next.click();}
  const busy=()=>main.querySelector('.theme-arco-spin.theme-arco-spin-loading,.core-spin.core-spin-loading,.core-skeleton');
  const poll=async condition=>{const deadline=now()+30000;for(;;){await assertCurrent();if(condition())return;if(now()>=deadline)throw new Error('商品合规列表翻页未完成，请刷新后重试。');await wait(100);}};
  await poll(busy);await poll(()=>!busy());return true;
}

export function mountQualificationTools(host,{bridge,isCurrent=()=>host.isConnected,document:root=globalThis.document,wait,now,onBusy=()=>{}}={}){
  const state={running:false,stopping:false,success:0,failed:0,pendingCount:0,page:0,message:'',pending:null,error:''};
  let stopRequested=false,disposed=false;
  const current=()=>!disposed&&isCurrent();
  const check=()=>{if(!current())throw Object.assign(new Error('页面或店铺已切换，已停止商品合规优化。'),{scopeChanged:true});};
  const draw=()=>{
    if(!current())return;
    host.innerHTML=`<button type="button" data-qualification-action="${state.running?'stop':'start'}" ${state.pending||state.stopping?'disabled':''}>${state.running?'取消优化':'开始优化'}</button><p role="status"></p>`;
    host.querySelector('p').textContent=state.error||state.message;
    if(state.pending){const ack=root.createElement('button');ack.type='button';ack.dataset.qualificationAction='ack';ack.textContent='已在商家后台核对';host.append(ack);}
  };
  async function start(){
    if(state.running||state.pending)return;
    stopRequested=false;Object.assign(state,{running:true,stopping:false,success:0,failed:0,pendingCount:0,page:0,message:'正在准备商品合规优化...',error:''});onBusy(true);draw();
    try{
      const status=await bridge.state();check();if(status?.pending){state.pending=status.pending;state.message='商品更新结果待确认，请先在商家后台核对。';return;}
      for(;;){
        check();if(stopRequested)break;
        const page=await (bridge.readPage?.()??readQualificationPage(root));check();
        if(!page||!Array.isArray(page.items))throw new Error('未获取到需要处理的商品信息');
        if(!page.items.length&&!page.hasNext){state.message='未获取到需要处理的商品信息';break;}
        state.page++;state.message=`正在优化当前页面 ${page.items.length} 个商品`;draw();
        const result=await bridge.editProducts({ids:page.items.map(item=>item.id)});check();
        if(!result||!['successCount','failCount','pendingCount'].every(key=>Number.isSafeInteger(result[key])&&result[key]>=0))throw new Error('商品优化结果未确认，请在商家后台核对。');
        state.success+=result.successCount;state.failed+=result.failCount;state.pendingCount+=result.pendingCount;state.pending=result.pending??null;
        if(result.pendingCount||result.stop){state.message=`商品合规优化已停止，成功：${state.success} 个，失败：${state.failed} 个，待确认：${state.pendingCount} 个`;break;}
        state.message=`当前页面商品合规优化操作完成，成功：${result.successCount} 个，失败：${result.failCount} 个，进入下一页`;draw();
        if(stopRequested||!await (bridge.nextPage?.({isFirst:true})??nextQualificationPage({isFirst:true},{document:root,wait,now,assertCurrent:async()=>{check();if(stopRequested)throw Object.assign(new Error('已取消优化'),{stopped:true});}})))break;
      }
      if(!state.pending&&!state.message.startsWith('未获取'))state.message=`商品合规优化${stopRequested?'已取消':'操作完成'}，成功：${state.success} 个，失败：${state.failed} 个；记得刷新页面哦～`;
    }catch(error){if(!error.stopped)state.error='商品合规优化操作失败，'+error.message;}
    finally{state.running=false;state.stopping=false;onBusy(false);draw();}
  }
  async function stop(){if(!state.running)return;stopRequested=true;state.stopping=true;state.message='结束优化！等待当前操作完成...';draw();try{await bridge.stop();}catch(error){state.error=error.message;}}
  async function acknowledge(){try{await bridge.acknowledge(state.pending);state.pending=null;state.message='已核对商品更新结果。';state.error='';draw();}catch(error){state.error=error.message;draw();}}
  const click=event=>{const button=event.target.closest('[data-qualification-action]');if(!button||button.disabled)return;
    if(button.dataset.qualificationAction==='start')void start();else if(button.dataset.qualificationAction==='stop')void stop();else if(button.dataset.qualificationAction==='ack')void acknowledge();};
  host.addEventListener('click',click);draw();
  return {state,start,stop,destroy(){disposed=true;stopRequested=true;if(state.running)void Promise.resolve(bridge.stop()).catch(()=>{});host.removeEventListener('click',click);}};
}
