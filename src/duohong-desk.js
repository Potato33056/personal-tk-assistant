import {requestDuohong,grantDuohongReadPermission} from './duohong-client.js';
import {mountDuohongWorkspace as mountTools,statusMessages} from './duohong-workspace.js';
import {createDeskSession,eligibleSelection} from './duohong-desk-session.js';
import {createDemoOrders} from './duohong-demo.js';
import {renderDesk} from './duohong-desk-view.js';
import {deskPanels} from './duohong-desk-panels.js';
import {savePlan} from './duohong-order-flow.js';

// Only a freshly bound V6 read can activate production actions.
export function nativeOrderSource(request) {
  let resume='';
  async function read(connection) {
    const last=resume;
    resume='';
    const data=await request('read',{desk:true,...(connection?{connection}:{}),...(last?{continueDesk:last}:{})});
    if (data.nativeDesk?.autoSave||data.nativeDesk?.autoPush) resume=data.connection.token;
    return data;
  }
  return {
    capabilities:{save:false,push:false},
    read,forget:()=>{resume='';},
    async arm(connection,arm) {
      resume='';
      const data=await request('read',{desk:true,connection,arm});
      if (data.nativeDesk?.autoSave||data.nativeDesk?.autoPush) resume=data.connection.token;
      return data;
    },
    page:(direction,connection)=>request('page',{desk:true,direction,connection}),
    status:(status,connection)=>request('status',{desk:true,status,connection}),
    send:(connection,fields)=>request('deskSubmit',{connection,...fields}),
    check:(connection,operation)=>request('deskVerify',{connection,operation}),
    pending:async()=> (await request('pendingModels')).pending,
    lookup:(connection,order,line)=>request('lookupModel',{connection,shop:order.shop,orderId:order.id,
      skuId:line.skuId,productId:line.productId,lineIndex:order.lines.indexOf(line),proof:order.deskProof}),
    inspect:(connection,order)=>request('inspectOrder',{connection,orderId:order.id,shop:order.shop})
  };
}

const fallbackNames = {
  DUOHONG_EXTENSION:'从安装的扩展读取多鸿，或点击「本机模拟」离线体验订单流程。',
  DUOHONG_MODEL:'原生编辑器未能核对全部字段，请回到多鸿确认。'
};

export function mountDuohongWorkspace(host, options={}) {
  const {isolated=false, request=requestDuohong,grant=grantDuohongReadPermission} = options;
  const doc=host.ownerDocument;
  const store=doc.defaultView.sessionStorage;
  const life=new AbortController();
  const {signal}=life;
  const panels=deskPanels(doc,signal);
  let session, tools, operation, current;
  let returnTo;
  const modeKey='xinggui.dh.mode';
  const matchKey='xinggui.dh.autoMatch';
  const selector='.dh-desk-scroll';

  function paint({reset=false,focus=''}={}) {
    if (signal.aborted || tools || !session) return;
    const state=session.state;
    const top=reset?0:host.querySelector(selector)?.scrollTop??0;
    const deskTop=host.querySelector('.dh-desk')?.scrollTop??0;
    const panelTop=host.querySelector('.desk-panel')?.scrollTop??0;
    const tabLeft=host.querySelector('.desk-tabs')?.scrollLeft??0;
    const active=doc.activeElement;
    const target=host.contains(active) && active.dataset.dh ? {...active.dataset}:null;
    const selection=target && typeof active.selectionStart==='number' ? [active.selectionStart,active.selectionEnd] : null;
    const outer=host.closest('.main');
    const outerTop=outer?.scrollTop;
    host.innerHTML=renderDesk(state);
    const all=host.querySelector('[data-dh="select-all"][aria-checked="mixed"]');
    if (all) all.indeterminate=true;
    const list=host.querySelector(selector);
    if (list) list.scrollTop=top;
    host.querySelector('.dh-desk').scrollTop=deskTop;
    host.querySelector('.desk-panel').scrollTop=panelTop;
    host.querySelector('.desk-tabs').scrollLeft=tabLeft;
    if (outer) outer.scrollTop=outerTop;
    const explicit=focus && host.querySelector(focus);
    const replacement=explicit || (target && [...host.querySelectorAll('[data-dh]:not(:disabled)')].find(node=>
      Object.entries(target).every(([key,value])=>node.dataset[key]===value)));
    if (replacement) {
      replacement.focus({preventScroll:true});
      if (explicit) explicit.scrollIntoView({block:'nearest'});
      else if (selection && replacement.setSelectionRange) replacement.setSelectionRange(...selection);
    }
  }

  function report(error) {
    const state=session.state;
    const code=error?.code;
    if (['DUOHONG_SCOPE','DUOHONG_CHANGED','DUOHONG_LOGIN'].includes(code)) session.clear();
    state.permissionRequired=code==='DUOHONG_PERMISSION';
    state.issue=error?.detail || fallbackNames[code] || statusMessages[code]?.join('。') || error?.message || '操作未确认，请重新读取';
  }
  async function run(task,{focus='',reset=false,refresh=false}={}) {
    if (!session || session.state.busy || signal.aborted) return;
    const binding=session;
    const state=binding.state;
    const original=state.snapshot;
    state.busy=true;
    state.issue=state.message='';
    paint();
    try {
      await task();
      if (refresh) state.permissionRequired=false;
      if (original!==state.snapshot && binding===session && !signal.aborted) await binding.matchPage(paint);
    } catch (e) {
      if (binding===session && !signal.aborted) report(e);
    } finally {
      state.busy=false;
      if (binding===session && !signal.aborted) paint({focus,reset});
    }
  }

  function mount(mode) {
    operation?.abort();
    panels.close();
    tools?.destroy();
    tools=null;
    session=null;
    host.replaceChildren();
    operation=new AbortController();
    if (mode==='tools') {
      tools=mountTools(host,{...options,returnToDesk:true});
      return;
    }
    const simulated=mode==='demo';
    const adapter=simulated?createDemoOrders(store):nativeOrderSource(request);
    session=createDeskSession({storage:store,adapter,signal:operation.signal,simulated,autoMatch:store.getItem(matchKey)!=='off'});
    if (!simulated && !isolated) {
      const timer=doc.defaultView.setInterval(()=>{
        const state=session?.state;
        if (!state || state.simulated || !state.snapshot || !(state.autoSave || state.autoPush) ||
            state.editor || state.confirm || state.busy || state.scan?.paused || state.reviewIndex!=null || state.selected.size || doc.hidden ||
            doc.querySelector('dialog[open]')) return;
        void run(()=>session.refresh('poll'));
      },20000);
      operation.signal.addEventListener('abort',()=>doc.defaultView.clearInterval(timer),{once:true});
    }
    if (isolated&&!simulated) {
      report({code:'DUOHONG_EXTENSION'});
      paint();
    } else void run(()=>session.refresh(),{refresh:true});
  }
  function switchMode(mode) {
    if (mode==='demo') store.setItem(modeKey,'demo');
    else store.removeItem(modeKey);
    mount(mode);
  }

  async function prepare(index,child) {
    const state=session.state;
    const order=state.orders[index],line=order.lines[child];
    if (state.simulated || order.lines.length!==1 || line.kind!=='old' || order.status==='unknown') return;
    const prepared=await request('prepareModel',{connection:state.snapshot.connection,orderId:order.id,shop:order.shop,
      skuId:line.skuId,productId:line.productId});
    if (signal.aborted || operation.signal.aborted) return;
    if (prepared.orderId!==order.id || prepared.skuId!==line.skuId || prepared.before.code!==line.code ||
        prepared.before.attributes!==line.attributes || prepared.before.quantity!==line.quantity)
      throw new Error('订单资料已变化，请重新读取');
    panels.approve(prepared,approvalId=>void run(async()=>{
      let outcome;
      try {
        const reply=await request('saveModel',{approvalId});
        outcome=reply.outcome;
      } finally {
        if (!signal.aborted) await session.refresh();
      }
      state.message=outcome==='verified'?'原生型号已保存并核对，未推单':outcome==='unsent'?'没有提交，请重新准备':'型号保存结果待核对，请勿重复提交';
    }));
  }
  async function nativeVerify(index) {
    const state=session.state;
    if (index==null || state.orders[index]?.deskPending) {
      const hasReceipts=session.records().some(r=>r.outcome==='unknown');
      if (hasReceipts) await session.verify(index);
      if (index!=null || !state.nativePending.length) return;
    }
    const visible=state.orders.filter(o=>index==null || o.index===index);
    const pending=state.nativePending.filter(r=>visible.some(o=>o.id===r.orderId&&(!r.shop||r.shop===o.shop)));
    let verified=0;
    for (const item of pending) {
      if (signal.aborted) return;
      const receipt=await request('verifyModel',{receiptId:item.receiptId});
      if (receipt.outcome==='verified') verified++;
    }
    if (!signal.aborted) await session.refresh();
    state.message='核对型号保存结果 '+verified+' / '+pending.length+' 单，未重新提交';
  }

  function saveChecked(index,completion,preview=false) {
    const {state}=session;
    const scope=preview?state.visible:session.selection(index);
    const targets=completion?[state.orders[index]]:scope.filter(o=>o.status==='ready');
    const submit=()=>run(()=>completion?session.apply():session.save(targets),{focus:'.dh-desk-editor'});
    if (state.simulated && !preview) return submit();
    const rows=targets.flatMap(order=>savePlan(order,completion).map(item=>({order,item})));
    if (!rows.length) throw new Error('没有可保存的子单。');
    const push=targets.filter(order=>state.autoIds.has(order.index)).length;
    panels.confirmSave(rows,push,submit,{scope,preview,simulated:state.simulated});
  }

  const number = s=>s==null?undefined:Number(s);
  function action(button) {
    const {dh:name, value}=button.dataset;
    const index=number(button.dataset.index);
    const child=number(button.dataset.child);
    if (signal.aborted) return;
    if (session?.state.scan?.running && name==='run-match') {
      session.pauseMatch();
      return paint();
    }
    if (session?.state.busy && !(session.state.scan?.running && ['tab','reset'].includes(name))) return;
    if (['demo','back','legacy'].includes(name)) return switchMode(name==='demo'?'demo':name==='legacy'?'tools':'native');
    if (!session) return;
    const {state}=session;
    const order=state.orders[index];
    if (!state.scan?.running) state.issue=state.message='';
    if (name==='run-match') return run(()=>session.matchPage(paint,state.scan?.paused?'resume':'restart'));
    if (name==='preview-save') return saveChecked(undefined,undefined,true);
    if (name==='review-match') state.reviewIndex=state.reviewIndex===index?null:index;
    if (name==='keep-original'||name==='undo-keep') session.keepOriginal(index,name==='keep-original');
    if (name==='retry-match') return run(()=>session.retryMatch(index));
    if (name==='sku-table') return panels.catalogue();
    if (name==='records'||name==='result') return panels.records(session,order,()=>run(()=>state.simulated?session.verify():nativeVerify()));
    if (name==='photo') return panels.photo(order.lines[child],state.simulated);
    if (name==='gallery') return panels.gallery(file=>{
      session.update('design',file);
      paint({focus:'.dh-desk-editor [data-field="design"]'});
    },state.simulated);
    if (name==='copy') return run(async()=>{
      await navigator.clipboard.writeText(child==null?order.id:order.lines[child].skuId || order.lines[child].skuRaw);
      state.message='已复制';
    });
    if (['refresh','seed','grant','next','previous'].includes(name)) {
      return run(async()=>{
        if (name==='grant' && !await grant()) throw Object.assign(new Error(),{code:'DUOHONG_PERMISSION'});
        if (!signal.aborted) await session.refresh(name==='seed'?'seed':name==='next'||name==='previous'?'page':'read',name);
      },{refresh:true,reset:name!=='refresh'});
    }
    if (name==='prepare-model') return run(()=>prepare(index,child));
    if (name==='match-order') {
      state.matching=index;
      return run(async()=>{
        try { await session.matchOrder(index); } finally { state.matching=null; }
      },{focus:'.desk-order[data-index="'+index+'"] .desk-actions button:first-child'});
    }
    if (name==='lookup') return run(()=>session.lookup(index,child));
    if (name==='check-selection') return run(()=>session.checkSelection());
    if (name==='inspect') return run(async()=>{
      const result=await session.inspect(index);
      if (!signal.aborted) panels.observed(result);
    });
    if (name==='verify') return run(()=>state.simulated?session.verify(index):nativeVerify(index));
    if (name==='save') return saveChecked(index);
    if (name==='apply' && state.editor?.mode==='complete' && state.canSave) {
      const {index,child,values}=state.editor;
      return saveChecked(index,{child,values});
    }
    if (name==='apply') return run(()=>session.apply(),{focus:'.dh-desk-editor'});
    if (name==='confirm-push') return run(()=>session.push());
    if (name==='tab') session.filter({tab:value});
    if (name==='filters') state.filtersOpen=!state.filtersOpen;
    if (name==='reset') session.reset();
    if (name==='clear') state.selected.clear();
    if (name==='edit') {
      returnTo=button.dataset;
      session.edit(index,child);
    }
    if (name==='restore') session.restore();
    if (name==='cancel-edit') state.editor=null;
    if (name==='push') session.preparePush(index);
    if (name==='cancel-push') state.confirm=null;
    const focus = name==='edit'?'.dh-desk-editor':name==='push'?'.dh-desk-confirm':
      name==='cancel-edit' && returnTo?'[data-dh="edit"][data-index="'+Number(returnTo.index)+'"]':'';
    paint({reset:['tab','reset'].includes(name),focus});
  }
  host.addEventListener('click',event=>{
    const button=event.target.closest('button[data-dh]');
    if (!button || button.disabled) return;
    try { action(button); } catch (error) { if(session){report(error);paint();} }
  },{signal});
  host.addEventListener('input',event=>{
    if (!session || session.state.busy || event.isComposing) return;
    const el=event.target;
    if (el.dataset.dh==='query') {session.filter({query:el.value});paint({reset:true});}
    else if (el.dataset.dh==='field' && el.type==='text') session.update(el.dataset.field,el.value);
  },{signal});
  host.addEventListener('compositionend',event=>{
    if (session && event.target.dataset.dh==='query') {session.filter({query:event.target.value});paint({reset:true});}
  },{signal});
  host.addEventListener('change',event=>{
    if (!session) return;
    const el=event.target;
    const {dh:name,index,field}=el.dataset;
    const {state}=session;
    if (name==='auto-match' && (!state.busy || state.scan?.running)) {
      session.setAutoMatch(el.checked);
      if (!state.simulated) store.setItem(matchKey,el.checked?'on':'off');
      if (el.checked && !state.busy) return void run(()=>session.matchPage(paint));
      return paint();
    }
    if (state.busy) return;
    if (!name || name==='query') return;
    if (name==='status') return void run(()=>session.refresh('status',el.value),{refresh:true,reset:true});
    if (name==='field') {
      session.update(field,el.value);
      if (el.type==='text') return;
    }
    if (name==='select') {
      if(el.checked)state.selected.add(Number(index));else state.selected.delete(Number(index));
    }
    if (name==='select-all') {
      state.selected.clear();
      if (el.checked) for (const order of state.visible.filter(eligibleSelection)) state.selected.add(order.index);
    }
    if (name==='auto-save'||name==='auto-push') {
      const enabled=el.checked;
      const change=()=>run(()=>session.toggle(name,enabled));
      if (state.simulated || !enabled) return void change();
      el.checked=false;
      return panels.confirmAuto(name,state.autoPush||name==='auto-push',change);
    }
    if (name==='shop'||name==='link') session.filter({[name]:el.value});
    paint({reset:name==='shop'||name==='link'});
  },{signal});
  host.addEventListener('keydown',event=>{
    if (!session || session.state.busy || event.key!=='Escape'||event.isComposing) return;
    const cancel=host.querySelector('[data-dh="cancel-edit"],[data-dh="cancel-push"]');
    if(cancel){event.preventDefault();event.stopPropagation();cancel.click();}
  },{signal});
  const gallery=new URLSearchParams(doc.location.search).get('gallery')==='1';
  mount(gallery?'tools':store.getItem(modeKey)==='demo'?'demo':'native');
  return {destroy() {
    life.abort();operation?.abort();tools?.destroy();
    host.replaceChildren();
  }};
}
