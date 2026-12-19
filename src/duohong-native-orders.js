import {matchSkuLine, completionIssues, parseSkuId, sheetColor, isLegacyReference,
  isSplitLegacyReference, lookupFactory} from './duohong-sku.js';

const ledgerKey='duohong.orders.ledger.v1';
const parentKey=(scope,order)=>JSON.stringify([scope,order.shop,order.id]);
const ownerKey=sender=>JSON.stringify([sender.tab?.id,sender.documentId]);
const matches=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const columns=['factory','model','material','color','design'];
const keySet=(object,keys)=>matches(Object.keys(object).sort(),[...keys].sort());
const safeText=value=>typeof value==='string' && value.length>0 && value.length<=240 &&
  value===value.trim() && !/[\p{Cc}\p{Cf}\uFFFD]/u.test(value);
function requireThat(test,message) { if (!test) throw new Error(message); }
const digest=async value=>{
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
};
const identity=order=>digest(order.lines.map(line=>[line.productId,line.skuId,line.attributes,line.quantity,line.nativeChild]));
const proof=order=>digest([order.id,order.shop,order.status,order.notes,order.lines.map(l=>[
  l.productId,l.skuId,l.skuIssue,l.attributes,l.quantity,l.code,l.image,l.nativeChild
])]);
const view=(snapshot,connection)=>JSON.stringify([snapshot.accountScope,connection.tabId,connection.documentId,
  connection.scope,connection.page,snapshot.status]);
const valuesOf=state=>({factory:state.factory,model:state.model,material:state.material,color:sheetColor(state.color),design:state.image});
const targetOf=(order,line,index)=>({orderId:order.id,shop:order.shop,skuId:line.skuId,productId:line.productId,
  lineIndex:index,lineCount:order.lines.length,...(line.nativeChild ? {nativeChild:line.nativeChild} : {})});
const toPublic=({operation,shop,id,action,automatic,time,outcome,count,quantity,detail})=>
  ({operation,shop,id,action,automatic,time,outcome,count,quantity,detail:detail||''});
const nativeOutcome=(snapshot,order)=>{
  const status=order.status;
  if (status==='已推工厂' || snapshot.status==='已推工厂' && status==='已付款') return 'verified';
  if (status==='推送失败' || snapshot.status==='推送失败' && status==='已付款') return 'rejected';
  return 'unknown';
};
const currentChild=(line,state)=>state?.childKey && (!line.nativeChild||line.nativeChild===state.childKey) &&
  line.code===state.code && line.attributes===state.attributes && line.quantity===state.quantity;
// V6 exposes moId inside editTrade even when the list only has transient row
// indexes. Never use those indexes as identity for indistinguishable items.
const uniqueChildren=lines=>{
  const keyed=lines.some(line=>line.nativeChild!=null);
  if (keyed && !lines.every(l=>safeText(l.nativeChild))) return false;
  const keys=lines.map(l=>keyed?l.nativeChild:JSON.stringify([l.productId,l.skuId,l.attributes]));
  return new Set(keys).size===lines.length;
};
const savedFields=(line,state,wanted)=>currentChild(line,state) && state.code &&
  columns.every(key=>valuesOf(state)[key]===wanted[key]);
const manualNote=order=>order.notes?.some(note=>note.kind==='flag'||/缺货|取消|暂缓|不要发|先联系|等通知|改款/.test(note.text));

// This module is called only from the serialized V6 bridge. No native identifiers,
// order notes, unredacted account names or action capabilities go to the desk log.
export function createNativeOrders(storage) {
  const arms=new Map();
  async function read() {
    const value=(await storage.get(ledgerKey))[ledgerKey];
    if (value===undefined) return {pending:{},history:[],facts:{}};
    requireThat(value && value.pending && value.facts && Array.isArray(value.history),
      '无法读取原生订单回执，请先核对扩展存储。');
    return value;
  }
  const persist=book=>storage.set({[ledgerKey]:book});
  async function blocked(scope,order) {
    const book=await read(), key=parentKey(scope,order);
    return Boolean(book.pending[key] || book.facts[key]?.pushed);
  }
  async function decorate(data,connection,sender,arm,continuation) {
    const book=await read(), scope=data.accountScope;
    const key=ownerKey(sender), binding=view(data,connection);
    let active=arms.get(key);
    if (active?.binding!==binding || active.expires<Date.now() || !continuation || active.token!==continuation) {
      arms.delete(key);
      active=null;
    }
    if (arm!==undefined) {
      requireThat(data.status==='待审核'&&data.page===1&&sender.documentId&&Number.isSafeInteger(sender.tab?.id)&&
        typeof arm?.save==='boolean' && typeof arm.push==='boolean','请在待审核第一页开启自动操作。');
      active={binding,save:arm.save,push:arm.push,seen:new Set(),eligible:new Map()};
      if (arm.save||arm.push) arms.set(key,active);
      else arms.delete(key);
    }
    if (active) {
      active.token=connection.token;
      active.expires=Date.now()+90000;
      const incoming=data.orders.filter(o=>!active.seen.has(parentKey(scope,o)));
      // A previously unseen last row may simply have advanced from page two.
      // Require net growth, and on a full page only trust newly prepended rows.
      const grown=Number.isSafeInteger(data.total)&&Number.isSafeInteger(active.total)&&
        data.total-active.total>=incoming.length && incoming.length>0;
      const prepended=incoming.length<data.orders.length && incoming.every((o,i)=>data.orders[i]===o);
      const incremental=grown && (active.total===active.size || prepended);
      for(const o of data.orders) {
        const id=parentKey(scope,o);
        if (arm===undefined && incremental && !active.seen.has(id) && !book.facts[id] && !book.pending[id]) {
          active.eligible.set(id,{save:active.save,push:active.push,proof:await proof(o)});
        }
        active.seen.add(id);
      }
      active.total=data.total;
      active.size=data.orders.length;
    }
    const records=[...Object.values(book.pending),...book.history].filter(item=>item.scope===scope)
      .sort((a,b)=>b.time-a.time).map(toPublic);
    const orders=await Promise.all(data.orders.map(async order=>{
      const k=parentKey(scope,order), fact=book.facts[k], pending=book.pending[k];
      const same=fact && fact.identity===await identity(order);
      const lines=order.lines.map(({nativeChild,...line},i)=>{
        const mark=same && fact.lines?.[i];
        if (!mark || mark.code!==line.code || (nativeChild && mark.childKey!==nativeChild)) return line;
        const values={...mark.values};
        if (mark.stage==='basic' && /^(?:\d+|无图)$/.test(values.design)) values.design='';
        return {...line,confirmed:mark.stage,values,...(mark.reviewed?{reviewed:values}:{})};
      });
      return {...order,lines,deskProof:await proof(order),deskPending:pending?.operation||'',
        deskArrival:!!active?.eligible.has(k),
        pushed:Boolean(fact?.pushed || nativeOutcome(data,order)==='verified'),
        notesChecked:!!same && fact.notes===await digest(order.notes)};
    }));
    return {...data,orders,nativeDesk:{records,autoSave:!!active?.save,autoPush:!!active?.push}};
  }

  async function settle(book,entry,outcome,detail) {
    const {key}=entry;
    requireThat(book.pending[key]?.operation===entry.operation,'回执已变化，停止提交。');
    entry.detail=detail||'';
    entry.outcome=outcome;
    if (outcome!=='unknown') {
      if (outcome==='verified' && entry.action==='push') book.facts[key].pushed=true;
      delete book.pending[key];
      book.history.unshift({...toPublic(entry),scope:entry.scope});
      book.history.length=Math.min(book.history.length,300);
    }
    await persist(book);
    return toPublic(entry);
  }
  function remember(book,entry,observed) {
    const line=entry.inflight;
    const fact=book.facts[entry.key];
    fact.lines[line.index]={stage:line.stage,code:observed.code,values:line.values,rawColor:observed.color,
      childKey:observed.childKey,reviewed:line.reviewed};
    entry.saved++;
    delete entry.inflight;
  }
  async function verify(book,snapshot,payload,io) {
    const entry=Object.values(book.pending).find(x=>x.operation===payload.operation && x.scope===snapshot.accountScope);
    requireThat(entry,'该账号没有这笔待核对回执，请刷新订单。');
    const order=snapshot.orders.find(o=>o.id===entry.id&&o.shop===entry.shop);
    if (!order || entry.identity!==await identity(order))
      return settle(book,entry,'unknown','当前页没有完全匹配的原订单，请按订单号定位后再查结果。');
    const stillCurrent=async()=>{
      const now=await io.current();
      const row=now?.orders.find(o=>o.shop===entry.shop&&o.id===entry.id);
      return row && now.accountScope===entry.scope && now.status===snapshot.status &&
        now.viewProof===snapshot.viewProof && await proof(row)===await proof(order);
    };
    if (entry.action==='push') {
      if (!uniqueChildren(order.lines) || !order.lines.every((l,i)=>l.code===entry.codes[i] &&
          (!l.nativeChild || l.nativeChild===entry.children[i])))
        return settle(book,entry,'unknown','商品编码或子单已变化，请人工核对原单。');
      const outcome=nativeOutcome(snapshot,order);
      if (outcome!=='unknown' && !order.lines[0].nativeChild) {
        // V6 may render the same order number with replacement child rows.
        // The editor is the only source of moId on the unkeyed layout.
        for (const [i,line] of order.lines.entries()) {
          let actual;
          try { actual=await io.inspect(order,i,snapshot); } catch { /* leave pending */ }
          const mark=book.facts[entry.key]?.lines?.[i];
          if (!mark || mark.childKey!==entry.children[i] || actual?.childKey!==entry.children[i] ||
            !savedFields(line,actual,mark.values) || mark.rawColor!==actual.color)
            return settle(book,entry,'unknown','无法重新核对原子单及生产资料，请勿重复推送。');
        }
        if (!await stillCurrent()) return settle(book,entry,'unknown','核对期间订单已变化，请定位原单。');
      }
      return settle(book,entry,outcome,outcome==='verified'?'同一订单已推工厂':outcome==='rejected'?
        '多鸿显示该单推送失败，请核查原因。':'尚未看到逐单结果，请核对「已推工厂」或「推送失败」。');
    }
    const line=entry.inflight;
    if (!line) return settle(book,entry,entry.saved===entry.total?'verified':'partial','已核对已保存行，请刷新剩余资料。');
    const fresh=order.lines[line.index];
    const result=await io.inspect(order,line.index,snapshot);
    if (result?.childKey!==line.childKey || !savedFields(fresh,result,line.values) ||
      (line.needsChange && result.code===line.beforeCode) || !await stillCurrent())
      return settle(book,entry,'unknown','原生字段或子单没有完全匹配，请勿重复保存。');
    // If transport was lost before the exact option text came back, demand
    // separate raw-colour evidence from the ERP-generated list code.
    const rawMatch=line.rawColor!==undefined ? line.rawColor===result.color :
      fresh.code.startsWith([result.factory,result.material,result.model,result.color,''].join('-'));
    if (!rawMatch) return settle(book,entry,'unknown','颜色原文与提交值或列表编码不符，请核对原单。');
    remember(book,entry,result);
    return settle(book,entry,entry.saved===entry.total?'verified':'partial','已重新打开原子单核对，请刷新剩余资料。');
  }
  async function submit(snapshot,payload,sender,legacy,io) {
    // A later storage error or a scope change between two children cannot
    // turn a previously claimed (and possibly submitted) action into "unsent".
    let claimed;
    try {
      return await perform(snapshot,payload,sender,legacy,io,record=>{claimed=toPublic(record);});
    } catch (error) {
      if (!claimed) throw error;
      return {...claimed,outcome:'unknown',detail:'操作已登记，结果待核对，请先查结果。'};
    }
  }
  async function perform(snapshot,payload,sender,legacy,io,onClaim) {
    const book=await read();
    if (payload.verify) return verify(book,snapshot,payload,io);
    const {action,changes,automatic,connection}=payload;
    const scope=snapshot.accountScope, order=snapshot.orders.find(o=>o.shop===payload.shop&&o.id===payload.orderId);
    requireThat(['save','push'].includes(action)&&typeof automatic==='boolean'&&order?.shop&&order.lines.length&&
      order.status==='已付款' && (snapshot.status==='待审核'||action==='push'&&snapshot.status==='待推送') &&
      await proof(order)===payload.proof,'订单或页面已变化，请重新读取。');
    const key=parentKey(scope,order);
    requireThat(!book.pending[key] && !book.facts[key]?.pushed && !legacy.some(r=>r.target?.orderId===order.id&&
      (!r.target.shop||r.target.shop===order.shop) && (!r.accountScope||r.accountScope===scope)),
      '该订单已推送或有待核对记录，请先查询结果。');
    const id=await identity(order);
    const note=await digest(order.notes);
    const active=arms.get(ownerKey(sender)), eligible=active?.eligible.get(key);
    const kinds=order.lines.map(line=>parseSkuId(line.skuId).kind);
    requireThat(order.lines.every(l=>safeText(l.skuId)&&!l.skuIssue&&safeText(l.productId)&&
      Number.isSafeInteger(l.quantity)&&l.quantity>0),'平台编号或数量不完整，无法写入。');
    requireThat(uniqueChildren(order.lines),'无法唯一区分原生子订单，请在多鸿逐条核对。');
    if (automatic) {
      requireThat(active?.binding===view(snapshot,connection)&&active.token===connection.token&&active.expires>=Date.now()&&eligible?.[action] &&
        eligible.proof===payload.proof && !kinds.includes('invalid') && !manualNote(order) &&
        (action==='save'||kinds.every(kind=>kind==='new')),'此订单没有自动操作授权，请手动复核。');
      eligible[action]=false;
    }
    const fact=book.facts[key]?.identity===id ? book.facts[key] : {identity:id,lines:{}};
    book.facts[key]=fact;
    const entry={scope,key,id:order.id,shop:order.shop,identity:id,operation:crypto.randomUUID(),action,
      automatic,time:Date.now(),count:order.lines.length,quantity:order.lines.reduce((sum,l)=>sum+l.quantity,0),
      outcome:'unknown',detail:'已登记操作，结果待核对。',saved:0};
    const begin=async()=>{
      book.pending[key]=entry;
      await persist(book);
      onClaim(entry);
    };
    const checkPage=async(expected)=>{
      const next=await io.fresh();
      const found=next?.orders.find(o=>o.shop===order.shop && o.id===order.id);
      requireThat(next?.accountScope===scope && next.viewProof===snapshot.viewProof && next.status===snapshot.status &&
        found && await proof(found)===await proof(expected) &&
        matches(found.lines.map(l=>l.nativeChild),expected.lines.map(l=>l.nativeChild)),
        '页面、账号或订单字段已变化，已停止后续操作。');
      return next;
    };
    const originals=[];
    for (const [i,line] of order.lines.entries()) {
      const state=await io.inspect(order,i,snapshot);
      requireThat(currentChild(line,state) && !originals.some(s=>s.childKey===state.childKey) &&
        (!fact.lines[i] || fact.lines[i].childKey===state.childKey),
        '第 '+(i+1)+' 条子单的原值或身份不一致。');
      originals.push(state);
    }
    await checkPage(order);
    // Only a matching old reference split across two otherwise empty editor
    // controls can be replaced. Keep the original state for save and readback.
    const split=new Set(), factories=new Set();
    for (const [i,state] of originals.entries()) {
      if (action==='save' && isSplitLegacyReference(order.lines[i],state)) split.add(i);
      else if (state.factory) factories.add(state.factory);
    }
    if (action==='save' && Array.isArray(changes)) {
      for (const change of changes) if (change?.patch?.factory) factories.add(change.patch.factory);
    }
    requireThat(factories.size<=1,'同一订单有多个工厂，请在多鸿核对。');
    if (action==='push') {
      requireThat(fact.notes===note && order.lines.every((line,i)=>{
        const mark=fact.lines[i];
        return mark?.stage==='full' && mark.code===line.code && mark.childKey===originals[i].childKey &&
          mark.rawColor===originals[i].color &&
          (!automatic || !mark.reviewed) && savedFields(line,originals[i],mark.values) &&
          !completionIssues(mark.values).length;
      }),'请先逐条保存并重新核对全部生产资料。');
      entry.codes=order.lines.map(l=>l.code);
      entry.children=originals.map(s=>s.childKey);
      await begin();
      try {
        const result=await io.push(order,snapshot);
        if (result?.outcome==='unsent')
          return await settle(book,entry,'unsent',result.detail || '没有执行原生确认。');
        for (let retry=0;retry<3;retry++) {
          if (retry) await new Promise(resolve=>setTimeout(resolve,450));
          const latest=await io.current();
          if (!latest || latest.accountScope!==scope) break;
          const observed=latest.orders.find(o=>o.id===order.id&&o.shop===order.shop);
          if (!observed) break;
          if (nativeOutcome(latest,observed)!=='unknown')
            return await verify(book,latest,{operation:entry.operation},io);
        }
        return await settle(book,entry,'unknown',result?.detail ||
          '未读取到同单结果，请在多鸿定位该单后查询。');
      } catch { return toPublic({...entry,outcome:'unknown',detail:'推送结果不明，请先查询原单。'}); }
    }
    requireThat(Array.isArray(changes)&&changes.length>0&&changes.length<=order.lines.length &&
      new Set(changes.map(c=>c.child)).size===changes.length,'保存子单选择有误。');
    const verifiedAt=i=>{
      const line=order.lines[i], before=originals[i], mark=fact.lines[i];
      return mark && before && mark.childKey===before.childKey && mark.code===line.code &&
        mark.rawColor===before.color && savedFields(line,before,mark.values);
    };
    if (split.size) requireThat(order.lines.every((_,i)=>changes.some(change=>change.child===i) ||
      (!split.has(i) && verifiedAt(i))),'拆填旧编码的订单须包含所有尚未核对的子单。');
    const tasks=[], lookups=[];
    for(const change of changes) {
      const {child,patch,stage}=change;
      const line=order.lines[child], before=originals[child], mark=fact.lines[child];
      const old=kinds[child]==='old';
      const verified=verifiedAt(child);
      const completing=old && stage==='full' && verified && mark.stage==='basic';
      const basic=stage==='basic';
      const keys=basic?['factory','model']:completing?['material','color','design']:columns;
      requireThat(Number.isSafeInteger(child) && line && line.productId===change.productId &&
        line.skuId===change.skuId && line.quantity===change.quantity && patch &&
        (basic ? old && !(verified&&mark.stage==='full') :
          stage==='full' && (!old||!automatic&&verified)) && keySet(patch,keys) && keys.every(k=>safeText(patch[k])),
        '子单保存范围与原始 SKU 不一致。');
      const base=valuesOf(before),values={...base,...patch};
      const automaticMatch=matchSkuLine(line,{factory:values.factory,availableModels:[values.model]});
      const changed=keys.some(k=>values[k]!==automaticMatch.values[k]);
      if (split.has(child)) {
        requireThat(basic && !verified && /^\d{1,24}$/.test(values.factory) && values.factory!==base.factory,
          '拆填旧编码仅允许重新匹配工厂和型号。');
        requireThat(!changed && !automaticMatch.issues.length && automaticMatch.candidates.includes(values.model) &&
          (!automatic || !change.reviewed),'请按原购买属性重新匹配型号。');
        lookups.push({child,models:automaticMatch.candidates,values});
      } else {
        requireThat(!base.factory || values.factory===base.factory,'工厂已变化，请重新核对。');
        if (isLegacyReference(line) && basic) requireThat(!base.model || values.model===base.model,
          '多鸿已有其他型号。请先核对原单，未覆盖已有型号。');
      }
      if (automatic) requireThat(!changed&&!automaticMatch.issues.length&&!verified,
        '自动匹配与当前生产字段有冲突，请人工复核。');
      if (automatic && !split.has(child)) requireThat(keys.every(k=>!base[k] || base[k]===patch[k] ||
        k==='design' && /^(?:\d+|无图)$/.test(base[k])),'原生生产资料与自动匹配结果冲突，请人工复核。');
      const edits=completing&&mark.reviewed?{...patch,model:values.model}:patch;
      const manual=matchSkuLine(line,{factory:values.factory,availableModels:[values.model],edits});
      requireThat(!manual.issues.length,manual.issues[0]);
      if (!basic) {
        const issues=completionIssues(values);
        requireThat(!issues.length,issues[0]);
      }
      const reviewed=!!(completing||changed||change.reviewed||mark?.reviewed||automaticMatch.issues.length);
      tasks.push({index:child,stage,values,reviewed,childKey:before.childKey,patch,
        ...(!keys.includes('color')?{rawColor:before.color}:{}),
        needsChange:!savedFields(line,before,values),beforeCode:before.code});
    }
    if (automatic) requireThat(tasks.length===order.lines.length,'自动保存须包括全部子单。');
    entry.total=tasks.length;
    let current=snapshot;
    // Resolve every replacement before writing even the first sibling. A
    // matching user-supplied code alone is never native catalogue evidence.
    for (const {child,models,values} of lookups) {
      current=await checkPage(order);
      const match=await io.lookup(order,child,current,models);
      const original=originals[child];
      requireThat(match?.ok===true && match.before && /^[a-f0-9]{64}$/.test(original.editables) &&
        ['childKey','attributes','quantity','code','factory','model','material','color','image','editables']
          .every(k=>match.before[k]===original[k]),
        '第 '+(child+1)+' 条子单的原值或目录无法核实，未保存。');
      requireThat(lookupFactory(order.lines[child],match)===values.factory && match.model===values.model,
        '第 '+(child+1)+' 条子单的工厂或型号与多鸿目录不符，未保存。');
    }
    const expected=structuredClone(order);
    for (const task of tasks) {
      const {index,patch,values,childKey}=task;
      const line=expected.lines[index], before=originals[index];
      const unchanged=savedFields(line,before,values);
      if (unchanged) {
        // Existing values may be verified by reopening. Never rewrite the same fields.
        requireThat(!automatic,'当前子单已有生产值，请先人工核对。');
      }
      current=await checkPage(expected);
      entry.inflight=task;
      fact.notes=note;
      await begin();
      let result;
      try {
        result=await io.save(expected,index,current,before,patch);
        if (typeof result?.submittedColor==='string') task.rawColor=result.submittedColor;
        if (result?.outcome==='unsent') {
          return await settle(book,entry,entry.saved?'partial':'unsent',
            (entry.saved?'先前已保存 '+entry.saved+' 条。':'')+'第 '+(index+1)+' 条未保存。'+(result.detail || '请核对原生控件。'));
        }
        if (result?.outcome!=='verified'||result.observed?.childKey!==childKey ||
          task.needsChange && result.observed.code===task.beforeCode)
          return await settle(book,entry,'unknown',result?.detail||'保存后字段尚未核实，请查结果。');
        line.code=result.observed.code;
        requireThat(savedFields(line,result.observed,values),'保存后生产字段不一致。');
        current=await checkPage(expected);
        remember(book,entry,result.observed);
        await persist(book);
      } catch {
        return toPublic({...entry,outcome:'unknown',detail:'第 '+(index+1)+' 条结果待核对，请勿重复提交。'});
      }
    }
    if (eligible) eligible.proof=await proof(expected);
    return settle(book,entry,'verified','已逐项核对 '+entry.saved+' 条子单。');
  }
  return {blocked,decorate,submit,proof};
}

export {targetOf};
