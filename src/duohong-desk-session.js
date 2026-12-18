import {completionIssues} from './duohong-sku.js';
import {orderKey,orderRevision,orderScope,describeOrder,filterOrders,createArrivalTracker,createOrderFlow,savePlan} from './duohong-order-flow.js';

const blankFilter = {tab:'all',shop:'',link:'all',query:''};
const selectedRows = state => state.visible.filter(order => state.selected.has(order.index));
const editableFields = ['factory','model','material','color','design'];
const active = order => !['pushed','unknown','kept','queued'].includes(order.status);
export const eligibleSelection = order => active(order) && order.lines.length > 0;

async function draftId(snapshot, order) {
  const source = JSON.stringify([orderScope(snapshot),orderKey(order),orderRevision(order)]);
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
  return 'xinggui.dh.draft.' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}

export function createDeskSession({storage, adapter, signal, simulated=false, autoMatch=true}) {
  const state = {...blankFilter, simulated, snapshot:null, orders:[], visible:[], selected:new Set(),
    autoMatch, scan:null, reviewIndex:null,
    autoIds:new Set(), busy:false, autoSave:false, autoPush:false, issue:'', message:'', editor:null, confirm:null,
    canSave:adapter.capabilities.save, canPush:adapter.capabilities.push,
    canAutomate:adapter.capabilities.save && adapter.capabilities.push, canSeed:simulated, stats:{saved:0,pushed:0}};
  const track = createArrivalTracker();
  const autoParents = new Set();
  let flow;
  let entries = new Map();
  const ctx = order => entries.get(orderKey(order));
  const records = () => flow?.records() ?? [];
  // The native ledger and submission lock live in the worker. The foreground
  // never retries a request if a response is lost.
  const nativeFlow={
    records:()=>state.snapshot.nativeDesk.records,
    pending:()=>Object.fromEntries(nativeFlow.records().filter(r=>r.outcome==='unknown').map(r=>[orderKey(r),r])),
    async submit(action,orders,{automatic=false,completion}={}) {
      const outcomes=[];
      for (const order of orders) {
        signal.throwIfAborted();
        if (state.snapshot.orders[order.index]?.deskProof!==order.deskProof || !order.deskProof)
          throw new Error('该单已变化，请重新读取。');
        const changes=action==='save'?savePlan(order,completion):[];
        let reply;
        try {
          reply=await adapter.send(state.snapshot.connection,{action,orderId:order.id,shop:order.shop,
            proof:order.deskProof,changes,automatic});
        } catch (error) {
          if (error.code==='DUOHONG_MODEL' && error.detail) {
            reply={outcome:'unsent',detail:error.detail};
          } else {
            try { await bind(await adapter.read()); } catch { clear(); }
            throw Object.assign(new Error('连接中断，请刷新并查询结果，切勿重复提交。'),{detail:error.detail});
          }
        }
        outcomes.push(reply.outcome);
        if (reply.outcome!=='verified') {
          state.issue=[state.issue,order.id+'　'+(reply.detail||'结果待核对，请勿重复提交。')].filter(Boolean).join('　');
        }
      }
      return outcomes;
    },
    async check(record) {
      const reply=await adapter.check(state.snapshot.connection,record.operation||record.deskPending);
      if (reply.outcome!=='verified') state.issue=reply.detail;
      return reply.outcome;
    }
  };

  function project() {
    const pending = flow?.pending() || {};
    state.orders = state.snapshot?.orders.map((source,index) => {
      const entry=ctx(source);
      const order = describeOrder(state.snapshot,index,{...entry, pending:!!source.deskPending || !!pending[orderKey(source)]});
      if (state.nativePending?.some(record => record.orderId === source.id && (!record.shop || record.shop===source.shop))) {
        order.status = 'unknown';
        order.matchNeeded = false;
        order.reason = '请在图库与型号工具核对原型号保存回执';
      }
      if (active(order) && entry.matchIssue) {
        order.matchIssue=entry.matchIssue;
        order.reason=entry.matchIssue;
        order.status=entry.kept?'kept':'review';
        order.matchNeeded=false;
      }
      if (active(order) && state.scan?.todo.has(index)) {
        order.status='queued';
        order.matchNeeded=false;
      }
      return order;
    }) || [];
    state.autoIds = new Set(state.orders.filter(automaticPushEligible).map(o=>o.index));
    filter();
  }
  function filter(patch = {}) {
    Object.assign(state,patch);
    state.visible = filterOrders(state.orders,state);
    if (!state.visible.some(o=>o.index===state.reviewIndex)) state.reviewIndex=null;
    const visible = new Set(state.visible.filter(eligibleSelection).map(o=>o.index));
    for (const index of state.selected) if (!visible.has(index)) state.selected.delete(index);
  }
  function reset() { filter(blankFilter); }
  function automaticPushEligible(order) {
    return state.autoPush && autoParents.has(orderKey(order)) && order.kind === 'new' &&
      !order.lines.some(l => l.changed || l.reviewed) && ['ready','waiting'].includes(order.status);
  }

  async function bind(snapshot, observe=false) {
    signal.throwIfAborted();
    const prior=state.snapshot;
    const sameScope=prior && orderScope(prior)===orderScope(snapshot) &&
      ['tabId','documentId','scope'].every(k=>prior.connection[k]===snapshot.connection[k]);
    const samePage=sameScope && prior.page === snapshot.page && prior.status === snapshot.status;
    const previous = new Set(samePage ? selectedRows(state).map(o=>orderKey(o)+o.revision) : []);
    if (!sameScope) {
      Object.assign(state,blankFilter,{autoSave:false,autoPush:false,stats:{saved:0,pushed:0}});
      autoParents.clear();
    }
    if (!samePage) {
      autoParents.clear();
      Object.assign(state,blankFilter);
    }
    const rows=await Promise.all(snapshot.orders.map(async order => {
      const id=await draftId(snapshot,order);
      const old=samePage && ctx(order);
      const edits = JSON.parse(storage.getItem(id) || '{}');
      return [orderKey(order), old?.id===id ? {...old,edits} : {id,edits,lookups:{}}];
    }));
    signal.throwIfAborted();
    const arrivals=track(snapshot,observe && samePage);
    entries=new Map(rows);
    const connected=!!snapshot.nativeDesk && !!adapter.send;
    flow=simulated ? createOrderFlow({adapter,storage,scope:orderScope(snapshot),signal}) : connected?nativeFlow:null;
    if (!simulated) {
      state.canSave=connected && snapshot.status==='待审核' && Boolean(snapshot.page);
      state.canPush=connected && ['待审核','待推送'].includes(snapshot.status) && Boolean(snapshot.page);
      state.canAutomate=state.canSave && snapshot.page===1;
      state.autoSave=state.canAutomate && !!snapshot.nativeDesk.autoSave;
      state.autoPush=state.canAutomate && !!snapshot.nativeDesk.autoPush;
    }
    state.snapshot=snapshot;
    state.scan=state.reviewIndex=null;
    state.canSeed=simulated && snapshot.page===1;
    state.selected.clear();
    state.editor=null;
    state.confirm=null;
    project();
    state.visible.filter(o=>previous.has(orderKey(o)+o.revision) && eligibleSelection(o)).forEach(o=>state.selected.add(o.index));
    return simulated ? arrivals : arrivals.filter(k=>snapshot.orders.some(o=>orderKey(o)===k && o.deskArrival));
  }
  function clear() {
    adapter.forget?.();
    state.scan=state.reviewIndex=null;
    state.snapshot=null;
    state.confirm=state.editor=null;
    state.autoSave=state.autoPush=false;
    state.nativePending=[];
    state.hasLegacyPending=false;
    if (!simulated) state.canSave=state.canPush=state.canAutomate=false;
    state.selected.clear();
    autoParents.clear();
    entries.clear();
    flow=null;
    project();
  }

  async function refresh(action='read', value) {
    let data;
    try {
      if (action==='seed') {
        if (!simulated || !state.canSeed) return;
        adapter.seed();
      }
      data=action==='page' ? await adapter.page(value,state.snapshot.connection) :
        action==='status' ? await adapter.status(value,state.snapshot.connection) :
          await adapter.read(action==='poll'?state.snapshot.connection:undefined);
      if (!simulated) {
        state.nativePending=await adapter.pending();
        state.hasLegacyPending=state.nativePending.length>0;
      }
      const arrivals=await bind(data,action==='read' || action==='seed' || action==='poll');
      if (state.autoPush) for (const key of arrivals) autoParents.add(key);
      project();
      if (state.autoSave && arrivals.length) {
        if (!simulated) {
          // Resolve slash alternatives and a blank factory against the current
          // native catalogue. Never use an inferred global factory constant.
          for (const order of state.orders.filter(o=>active(o) && arrivals.includes(orderKey(o)) && o.kind!=='invalid')) {
            for (const [child,line] of order.lines.entries()) {
              if (!line.candidates.length || line.values.factory && line.candidates.length===1) continue;
              try { await lookup(order.index,child); }
              catch(error) {
                if (!['DUOHONG_MODEL','DUOHONG_MODEL_ATTRIBUTES'].includes(error.code)) throw error;
                ctx(order).lookups[child]={factory:'',model:''};
                state.issue=error.detail || '部分新订单的在售型号未核实。';
              }
            }
          }
          project();
        }
        const targets=state.orders.filter(o=>arrivals.includes(orderKey(o)) && o.status==='ready' &&
          o.kind !== 'invalid' && !o.lines.some(l=>l.changed));
        if (targets.length) await save(targets,true);
      }
    } catch(error) {
      clear();
      throw error;
    }
  }

  async function toggle(name,checked) {
    if (!state.canAutomate || !state.snapshot) return;
    if (!simulated) {
      const arm={save:name==='auto-save'?checked:state.autoSave,push:name==='auto-push'?checked:state.autoPush};
      try {
        const latest=await adapter.arm(state.snapshot.connection,arm);
        autoParents.clear();
        await bind(latest);
        state.message='已更新开关。仅处理开启后待审核第一页新出现的订单。';
      } catch (error) { clear(); throw error; }
      return;
    }
    if (checked) {
      const prior=state.snapshot, current=await adapter.read();
      await bind(current);
      if (orderScope(prior)!==orderScope(current) || prior.page!==current.page || prior.status!==current.status ||
          ['tabId','documentId','scope'].some(k=>prior.connection[k]!==current.connection[k]))
        throw new Error('订单范围已变化，请重新确认开关');
    }
    if (name==='auto-push') {
      state.autoPush=checked;
      autoParents.clear();
    } else if (name==='auto-save') state.autoSave=checked;
    project();
  }

  async function save(targets,automatic=false,completion) {
    if (!flow || !state.canSave) throw new Error('当前仅支持核对和本地草稿');
    if (state.scan?.running || targets.some(o=>state.orders[o.index]!==o))
      throw new Error('匹配结果已更新，请重新预览。');
    const planned=targets.filter(o=>o.status===(completion?'partial':'ready'));
    if (!planned.length) throw new Error('没有可保存的订单');
    const saved=[], pushed=[];
    let uncertain=0, failed=0;
    for (const order of planned) {
      signal.throwIfAborted();
      const key=orderKey(order);
      const [outcome]=await flow.submit('save',[order],{automatic,completion,context:ctx});
      if (outcome==='verified') {
        saved.push(key);
        if (automatic) state.stats.saved++;
      } else if (outcome==='unknown') uncertain++;
      else failed++;
    }
    await afterWrite();
    for (const order of state.orders) {
      if (!saved.includes(orderKey(order)) || order.status !== 'waiting' || !automaticPushEligible(order)) continue;
      const [outcome]=await flow.submit('push',[order],{automatic:true,context:ctx});
      if (outcome==='verified') {
        pushed.push(orderKey(order));
        state.stats.pushed++;
      } else if (outcome==='unknown') uncertain++;
      else failed++;
    }
    if (pushed.length || uncertain || failed) await afterWrite();
    state.message='已保存 '+saved.length+' 单'+(pushed.length?'，已自动推送 '+pushed.length+' 单':'')+
      (uncertain?'，'+uncertain+' 单结果待核对':'')+(failed?'，'+failed+' 单失败，请查看记录':'')+
      (planned.length<targets.length?'，跳过 '+(targets.length-planned.length)+' 单':'');
  }
  function selection(index) {
    return index==null ? selectedRows(state) : state.visible.filter(o=>o.index===index);
  }
  async function afterWrite() {
    const prior=state.snapshot;
    try {
      const latest=await adapter.read();
      if (orderScope(latest)!==orderScope(prior)) throw new Error('账号已变化，请切回原账号核对结果。');
      if (!simulated) {
        state.nativePending=await adapter.pending();
        state.hasLegacyPending=state.nativePending.length>0;
      }
      await bind(latest);
    } catch(error) {
      clear();
      throw error;
    }
  }
  function preparePush(index) {
    if (!state.canPush || state.editor || state.confirm) return;
    const targets=selection(index).filter(o=>o.status==='waiting');
    if (!targets.length) throw new Error('请先补齐并保存整单资料');
    state.confirm=targets;
  }
  async function push() {
    const targets=state.confirm;
    if (!flow || !targets?.length) return;
    state.confirm=null;
    const results=await flow.submit('push',targets,{context:ctx});
    const count=outcome=>results.filter(r=>r===outcome).length;
    reset();
    await afterWrite();
    state.message='已推工厂 '+count('verified')+' 单'+(count('unknown')?'，'+count('unknown')+' 单待核对，请勿重复推送':'')+
      (count('rejected')+count('unsent')?'，未成功 '+(count('rejected')+count('unsent'))+' 单，见记录':'');
  }
  async function verify(index) {
    if (!flow) throw new Error('原型号保存记录请从图库与型号工具核对');
    const targets=index==null ? Object.values(flow.pending()) :
      state.orders.filter(o=>o.status==='unknown'&&o.index===index);
    let count=0;
    for (const order of targets) if(await flow.check(order)==='verified') count++;
    await afterWrite();
    state.message='本次核对成功 '+count+' 单，未重新提交';
  }

  function edit(index, child) {
    const order=state.orders[index], line=order?.lines[child];
    if (!line || !active(order)) return;
    state.reviewIndex=null;
    const mode=order.status==='partial'&&line.kind==='old'&&!line.filled?'complete':order.status==='review'?'review':'edit';
    const basicOnly=state.canSave && line.kind==='old' && line.confirmed!=='full' && mode!=='complete';
    const lookupFactory=!simulated && (line.needsLookup || line.checkSource) && !line.values.factory;
    state.editor={index,child,mode,basicOnly,lookupFactory,values:{...line.values},issues:[...line.issues],original:{...line.values}};
  }
  function update(field,value) {
    const editor=state.editor;
    if (!editor || !editableFields.includes(field)) return;
    if (editor.lookupFactory && field==='factory') return;
    if (editor.basicOnly && !['factory','model'].includes(field)) return;
    if (editor.mode==='complete' && !['material','color','design'].includes(field)) return;
    if (field==='material'&&value!==editor.values.material) editor.values.color='';
    editor.values[field]=value.slice(0,240);
    editor.issues=[];
  }
  function restore() {
    const editor=state.editor;
    if (!editor) return;
    const order=state.orders[editor.index];
    const entry=ctx(order);
    const base=describeOrder(state.snapshot,editor.index,{lookups:entry.lookups}).lines[editor.child];
    editor.values={...base.values};
    editor.issues=base.issues;
    editor.restore=true;
  }
  async function apply() {
    const editor=state.editor;
    if (!editor) return;
    const {index,child,values,original}=editor;
    const order=state.orders[index];
    if (editor.mode==='complete') {
      editor.issues=completionIssues(values,{availableModels:state.snapshot.availableModels});
      if (editor.issues.length) return;
      if (state.canSave) return save([order],false,{child,values});
    }
    const entry=ctx(order);
    const patch=editor.restore ? {} : {...entry.edits[child]};
    const base=editor.restore ? describeOrder(state.snapshot,index,{lookups:entry.lookups}).lines[child].values : original;
    for (const key of editableFields) if (values[key]!==base[key]) patch[key]=values[key];
    const edits={...entry.edits,[child]:patch};
    if (order.reason==='请人工核对订单备注') edits.notesChecked=true;
    storage.setItem(entry.id,JSON.stringify(edits));
    entry.edits=edits;
    state.editor=null;
    autoParents.delete(orderKey(order));
    project();
    state.message='已更新当前子单草稿，尚未提交至多鸿';
  }

  async function lookup(index,child) {
    const order=state.orders[index],line=order.lines[child];
    const result=await adapter.lookup(state.snapshot.connection,order,line);
    signal.throwIfAborted();
    ctx(order).lookups[child]=result;
    project();
    if (state.editor) {
      // A successful lookup can move a row out of the review filter. The
      // editor must remain visible until the user applies or cancels it.
      if (!state.visible.some(o=>o.index===index)) filter({tab:'all'});
      const next=state.orders[index].lines[child];
      for (const k of ['factory','model']) {
        if (state.editor.values[k]===state.editor.original[k]) state.editor.values[k]=state.editor.original[k]=next.values[k];
      }
      state.editor.issues=next.issues;
    }
    state.message='原生目录已核对工厂和型号，尚未保存';
  }

  async function collectMatches(order,allLines=false,page=false) {
    const original=state.snapshot;
    const results={};
    for (const [child,line] of order.lines.entries()) {
      if (allLines ? line.skuIssue || !line.skuId || !line.candidates.length : !line.needsLookup) continue;
      if (page && (line.confirmed || line.reviewed || line.changed)) continue;
      signal.throwIfAborted();
      try {
        const value=await adapter.lookup(original.connection,order,line);
        signal.throwIfAborted();
        if (original!==state.snapshot || !value?.factory || !line.candidates.includes(value.model))
          throw Object.assign(new Error('商品或型号已变化，请刷新订单。'),{code:'DUOHONG_CHANGED'});
        results[child]=value;
      } catch(error) {
        signal.throwIfAborted();
        if (original!==state.snapshot) throw Object.assign(new Error('订单页已变化。'),{code:'DUOHONG_CHANGED'});
        if (!['DUOHONG_MODEL','DUOHONG_MODEL_ATTRIBUTES'].includes(error.code)) throw error;
        const which=order.lines.length>1?'第 '+(child+1)+' 件商品':'这件商品';
        const issue=which+'未匹配。'+(error.detail || '请核对购买属性和多鸿的型号目录。');
        if (page) ctx(order).matchIssue=issue;
        else state.issue=(allLines ? order.id+'　' : '')+issue+' 本次没有保存或推单。';
        return null;
      }
    }
    // Apply one complete observation, never the first half of a failed order.
    const entry=ctx(order);
    Object.assign(entry.lookups,results);
    if (allLines && Object.keys(results).length) entry.matchIssue='';
    if (!page) project();
    return results;
  }

  // Scope is always the bound native page. Local filters only change the view.
  // Catalogue calls are serial because V6 has a single editor. Pause between
  // parents so neither a half-observed order nor an open editor can escape.
  function pageCandidate(order) {
    return !simulated && order.deskProof && order.status !== 'kept' && !order.deskPending &&
      ['ready','review'].includes(order.status) && order.kind!=='invalid' &&
      order.id && order.shop && state.snapshot.orders[order.index].status==='已付款' &&
      state.orders.filter(other=>orderKey(other)===orderKey(order)).length===1 &&
      !order.lines.some(line=>line.changed || line.skuIssue || !line.skuId) &&
      order.lines.some(line=>!line.confirmed && !line.reviewed && line.candidates.length);
  }

  async function matchPage(paint,mode='auto') {
    if (!state.canSave || !state.snapshot || state.snapshot.status!=='待审核' || state.editor ||
        state.confirm || state.scan?.running || (mode==='auto' && !state.autoMatch)) return;
    const original=state.snapshot;
    if (!state.scan?.paused || mode==='restart') {
      state.scan=null;
      project();
      const todo=state.orders.filter(o=>pageCandidate(o) && (mode==='restart' || !ctx(o).checked));
      state.scan={todo:new Set(todo.map(o=>o.index)),current:null};
    }
    const scan=state.scan;
    state.reviewIndex=null;
    Object.assign(scan,{running:true,pause:false,paused:false});
    try {
      for (const index of scan.todo) {
        signal.throwIfAborted();
        if (scan.pause || original!==state.snapshot) break;
        scan.current=index;
        project();
        paint();
        const order=state.orders[index];
        await collectMatches(order,true,true);
        if (original!==state.snapshot) return;
        const entry=ctx(order);
        entry.checked=true;
        if (entry.matchIssue) autoParents.delete(orderKey(order));
        scan.todo.delete(index);
      }
    } finally {
      Object.assign(scan,{running:false,paused:!!scan.todo.size,current:null});
      if (scan.stop && scan===state.scan) state.scan=null;
      if (!signal.aborted && original===state.snapshot) project();
    }
  }

  function pauseMatch() {
    if (state.scan?.running) state.scan.pause=true;
  }

  function setAutoMatch(enabled) {
    state.autoMatch=enabled;
    const scan=state.scan;
    if (scan?.running) {
      scan.stop=scan.pause=!enabled;
    } else if (!enabled && scan?.paused) {
      state.scan=null;
      project();
    }
  }

  function keepOriginal(index,kept) {
    const order=state.orders[index];
    if (!order?.matchIssue || state.scan?.running || state.editor || state.confirm) return;
    ctx(order).kept=kept;
    state.reviewIndex=null;
    autoParents.delete(orderKey(order));
    project();
  }

  async function retryMatch(index) {
    const order=state.orders[index];
    if (!order?.matchIssue || !pageCandidate(order) || state.scan?.running || state.editor || state.confirm) return;
    await collectMatches(order,true,true);
    state.reviewIndex=null;
    project();
  }

  async function matchOrder(index) {
    const order=state.orders[index];
    if (!order?.matchNeeded || order.status!=='review' || simulated || !state.canSave || state.editor || state.confirm) return;
    if (!await collectMatches(order)) return;
    const next=state.orders[index];
    if (next.status==='ready' && state.tab==='review') filter({tab:'all'});
    state.message=next.status==='ready' ?
      (next.kind==='old'?'工厂和型号已匹配。核对后点「保存工厂和型号」。':'已匹配。请核对资料后保存。') :
      '已查多鸿目录。'+(next.reason || '请核对剩余商品。');
  }

  async function checkSelection() {
    if (simulated || !adapter.lookup || !state.snapshot || state.editor || state.confirm) return;
    const chosen=selection();
    let checked=0, unresolved=0;
    for (const order of chosen) {
      if (!eligibleSelection(order)) continue;
      const results=await collectMatches(order,true);
      if (!results) return;
      for (const [child,line] of state.orders[order.index].lines.entries()) {
        if (!results[child] || line.issues.length) unresolved++;
        else checked++;
      }
    }
    state.message='已核对 '+checked+' 条子单'+(unresolved?'，另有 '+unresolved+' 条需复核':'')+'，未保存或推送';
  }

  async function inspect(index) {
    const order=state.orders[index], snapshot=state.snapshot;
    const result=await adapter.inspect(snapshot.connection,order);
    signal.throwIfAborted();
    if (result.accountScope!==snapshot.accountScope || result.orderId!==order.id || result.shop!==order.shop ||
        result.status!==snapshot.status || result.orderStatus!==snapshot.orders[index].status ||
        result.lines?.length!==order.lines.length || result.lines.some((line,i)=>['productId','skuId','code','attributes','quantity']
          .some(k=>line[k]!==order.lines[i][k]))) throw new Error('原订单已变化，请刷新后重试');
    return result;
  }
  return {state,filter,reset,refresh,clear,toggle,selection,save,preparePush,push,verify,edit,update,restore,apply,lookup,
    matchPage,pauseMatch,setAutoMatch,keepOriginal,retryMatch,matchOrder,checkSelection,inspect,records};
}
