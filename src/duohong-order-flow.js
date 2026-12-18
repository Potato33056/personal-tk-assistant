import {matchSkuLine, completionIssues, isLegacyReference} from './duohong-sku.js';

export const orderKey = order => JSON.stringify([order.shop, order.id]);
export const orderScope = snapshot => snapshot.accountScope || snapshot.connection.scope;
const viewBinding = ({connection,page,status}) => JSON.stringify([
  connection.tabId,connection.documentId,connection.scope,page,status
]);
const fields = ['factory', 'model', 'material', 'color', 'design'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A change of contents invalidates a reviewed selection. A change of contents must
// never hide an uncertain receipt for the same parent order.
export function orderRevision(order) {
  return JSON.stringify([order.status, order.notes, order.deskProof, order.lines.map(line => [
    line.productId, line.skuId, line.attributes, line.quantity, line.code,
    line.values, line.confirmed, line.skuRaw, line.skuIssue, line.reviewed, line.image
  ]), order.pushed, order.notesChecked]);
}

export function describeOrder(snapshot, index, {edits = {}, lookups = {}, pending = false} = {}) {
  const source = snapshot.orders[index];
  const unique = snapshot.orders.filter(o => orderKey(o) === orderKey(source)).length === 1;
  const configured = snapshot.factoryOptions?.length === 1 ? snapshot.factoryOptions[0].code : '';
  const lines = source.lines.map((line, i) => {
    const lookup = lookups[i];
    const availableModels = snapshot.availableModels ?? (lookup ? [lookup.model] : undefined);
    const match = matchSkuLine(line, {factory:configured || lookup?.factory, availableModels,
      edits:{...line.reviewed, ...edits[i]}});
    const {kind, values, issues, parsed, candidates} = match;
    const problems = [...issues];
    if (line.skuIssue || !line.skuId) problems.unshift('原始 SKU ID 不完整');
    if (lookup && (values.factory !== lookup.factory || configured && configured !== lookup.factory))
      problems.unshift('工厂已变化，请重新核对');
    if (lookup && values.model !== lookup.model) problems.unshift('型号已变化，请重新核对目录');
    if (line.reviewed && Object.keys(line.reviewed).some(k => line.reviewed[k] !== line.values?.[k]))
      problems.unshift('保存的资料与复核结果不符');
    if (line.confirmed === 'full') problems.push(...completionIssues(values, {availableModels}));
    const changed = fields.some(k => Object.hasOwn(edits[i] || {}, k) && values[k] !== line.values?.[k]);
    const needsLookup = match.needsFactory && !!candidates.length && !line.skuIssue && !!line.skuId;
    const checkSource = !!snapshot.nativeDesk && match.needsFactory && !candidates.length && isLegacyReference(line);
    if (checkSource) problems.unshift('请在多鸿核对购买属性和工厂');
    return {...line, kind, values, issues:[...new Set(problems)], candidates, needsLookup, checkSource,
      matCode:parsed.matCode, colorCode:parsed.colorCode, changed, filled:line.confirmed === 'full' && !changed};
  });
  const types = new Set(lines.map(line => line.kind));
  const kind = types.has('invalid') ? 'invalid' : types.size > 1 ? 'mixed' : lines[0]?.kind || 'invalid';
  const hasOld = types.has('old');
  const factories = new Set(lines.map(line=>line.values.factory).filter(Boolean));
  const manualNote = (source.notes || []).some(note => note.kind === 'flag' || /缺货|取消|暂缓|不要发|先联系|等通知|改款/.test(note.text));
  const reason = !unique || !source.id || !source.shop || !lines.length ? '订单或店铺标识不完整' :
    source.status !== '已付款' ? '请核对付款状态' :
    factories.size>1 ? '同一订单有多个工厂，请在多鸿核对' :
    lines.flatMap(line => line.issues)[0] || (manualNote && !source.notesChecked && !edits.notesChecked ? '请人工核对订单备注' : '');
  const complete = lines.length > 0 && lines.every(line => line.filled);
  const basicSaved = hasOld && lines.every(line => line.filled ||
    (line.kind === 'old' && line.confirmed === 'basic' && !line.changed));
  const status = pending ? 'unknown' :
    source.pushed || snapshot.status === '已推工厂' ? 'pushed' :
    reason || !(snapshot.status==='待审核'||snapshot.status==='待推送'&&complete) ? 'review' :
      complete ? 'waiting' : basicSaved ? 'partial' : 'ready';
  const matchNeeded = !!snapshot.nativeDesk && status==='review' && unique && !!source.shop && !!source.id &&
    snapshot.status==='待审核' && source.status==='已付款' && factories.size<=1 &&
    lines.some(l=>l.needsLookup);
  return {...source, lines, kind, hasOld, index, status, matchNeeded, view:viewBinding(snapshot), reason:reason ||
    (status === 'review' ? '请在待审核页核对生产资料' : ''), revision:orderRevision(source)};
}

export function orderNotes(order) {
  return (order.notes || []).filter(note => ['flag','buyer'].includes(note.kind) && note.text?.trim());
}

export function filterOrders(orders, {tab='all', shop='', link='all', query=''}) {
  const term = query.trim().toLowerCase();
  return orders.filter(o => (tab === 'all' || tab === o.status || tab === 'notes' && orderNotes(o).length) && (!shop || o.shop === shop) &&
    (link === 'all' || o.kind === link) && (!term || [o.id, ...o.lines.flatMap(l => [l.skuId,l.skuRaw,l.values.design])]
      .some(field => String(field || '').toLowerCase().includes(term))));
}

export function newOrders(previous, next) {
  if (!previous || next.status !== '待审核' || previous.status !== next.status || previous.page !== next.page ||
    orderScope(previous) !== orderScope(next) ||
    ['tabId','documentId','scope'].some(k => previous.connection[k] !== next.connection[k])) return [];
  const prior = new Set(previous.orders.map(orderKey));
  return next.orders.filter(o => !prior.has(orderKey(o))).map(orderKey);
}

export function savePlan(order, completion, options = {}) {
  const completing = completion != null;
  if (order.status !== (completing ? 'partial' : 'ready')) throw new Error('订单状态已变化，请刷新');
  if (completing && (!Number.isSafeInteger(completion.child) ||
      order.lines[completion.child]?.kind !== 'old' || order.lines[completion.child].filled))
    throw new Error('请核对需补齐的子单');
  return order.lines.flatMap((line, child) => {
    if (completing && child !== completion.child || !completing && line.filled) return [];
    const basic = !completing && line.kind === 'old' && line.confirmed !== 'full';
    if (basic && line.confirmed === 'basic' && !line.changed) return [];
    const values = completing ? {...line.values, ...completion.values} : line.values;
    const keys = basic ? ['factory','model'] : completing ? ['material','color','design'] : fields;
    if (!basic) {
      const issues = completionIssues({...values, model:line.values.model}, options);
      if (issues.length) throw new Error(issues[0]);
    }
    if (keys.some(k => !String(values[k] ?? '').trim())) throw new Error('请补齐生产资料');
    return [{child, productId:line.productId, skuId:line.skuId, quantity:line.quantity,
      reviewed:line.changed || completing || line.kind === 'invalid',
      patch:Object.fromEntries(keys.map(k => [k,values[k]])), stage:basic ? 'basic' : 'full'}];
  });
}

// Fallback for the single-document simulation when Web Locks aren't available.
const queues = new Map();
function serialize(key, fn) {
  const next = (queues.get(key) || Promise.resolve()).then(fn,fn);
  queues.set(key,next);
  return next.finally(()=>{ if (queues.get(key)===next) queues.delete(key); });
}

// The receipt is scoped to the shop and parent, never to the displayed row index.
// Claims are recorded before handing control to a transport. A lost return path
// stays pending until a read-only lookup proves an outcome.
export function createOrderFlow({adapter, storage, scope, lock=globalThis.navigator?.locks, signal}) {
  if (!storage || !scope) throw new Error('缺少订单核对记录或账号范围');
  const storageKey = 'xinggui.dh.receipts.v1.' + scope;
  const readBook = () => {
    const data = JSON.parse(storage.getItem(storageKey) ?? '{"pending":{},"history":[]}');
    if (!data?.pending || !Array.isArray(data.history)) throw new Error('无法读取核对记录');
    return data;
  };
  const write = book => storage.setItem(storageKey, JSON.stringify(book));
  const exclusive = fn => lock ? lock.request(storageKey, fn) : serialize(storageKey, fn);
  const records = () => {
    const data = readBook();
    return [...Object.values(data.pending),...data.history].sort((a,b) => b.time-a.time);
  };
  function finish(claim, outcome, detail='') {
    const book = readBook();
    if (book.pending[claim.key]?.operation !== claim.operation) throw new Error('回执已更新，请重新读取');
    if (outcome === 'unknown') {
      book.pending[claim.key] = {...claim, detail, outcome};
    } else {
      delete book.pending[claim.key];
      book.history.unshift({...claim, detail, outcome, time:Date.now()});
      book.history.length = Math.min(300, book.history.length);
    }
    write(book);
    return outcome;
  }

  async function verify(claim) {
    let result;
    try { result = await adapter.verify(claim); } catch {}
    if (result?.operation !== claim.operation || result?.key !== claim.key || result?.action !== claim.action ||
        result?.scope !== scope || !['verified','rejected','unsent'].includes(result.outcome))
      return finish(claim, 'unknown', '结果待核对，请勿重复提交');
    return finish(claim, result.outcome, result.detail);
  }

  function submit(action, orders, {automatic=false, completion, context=()=>({})}={}) {
    return exclusive(async () => {
      const book = readBook();
      if (!['save','push'].includes(action) || !orders.length ||
          (completion && (orders.length !== 1 || automatic || action !== 'save')) ||
          new Set(orders.map(orderKey)).size !== orders.length)
        throw new Error('请重新选择订单');
      if (adapter.capabilities?.[action] !== true) throw new Error('当前连接未开放此操作');
      const snapshot = await adapter.read();
      if (scope !== orderScope(snapshot)) throw new Error('订单账号已切换');
      if (snapshot.status !== '待审核' || !Array.isArray(snapshot.availableModels) ||
          snapshot.factoryOptions?.length !== 1 || !snapshot.factoryOptions[0]?.code)
        throw new Error('未核对当前订单范围、唯一工厂或在售型号');
      const batch = orders.map(order => {
        const key = orderKey(order);
        if (order.view!==viewBinding(snapshot)) throw new Error('订单页面已切换，请重新核对');
        if (book.pending[key]) throw new Error('有待核对的操作，只能查询结果');
        const index = snapshot.orders.findIndex(o => orderKey(o) === key);
        if (index < 0 || orderRevision(snapshot.orders[index]) !== order.revision) throw new Error('订单已变化，请刷新核对');
        const current = describeOrder(snapshot, index, context(order));
        if (!same(order.lines.map(l=>l.values),current.lines.map(l=>l.values))) throw new Error('草稿已变化，请重新确认');
        if (automatic && (current.kind === 'invalid' || current.lines.some(l => l.changed) ||
          action === 'push' && (current.kind !== 'new' || current.lines.some(l => l.reviewed))))
          throw new Error('该订单需要手动操作');
        if (action === 'push' && (current.status !== 'waiting' || !current.lines.every(l => l.filled)))
          throw new Error('整单尚未全部保存核对');
        const changes = action === 'save' ? savePlan(current,completion,{availableModels:snapshot.availableModels}) : [];
        if (action === 'save' && !changes.length) throw new Error('没有可保存的子单');
        const claim = {operation:crypto.randomUUID(),key,scope,shop:current.shop,id:current.id,action,
          automatic,time:Date.now(),outcome:'unknown',count:current.lines.length,
          quantity:current.lines.reduce((sum,l) => sum+l.quantity,0)};
        return {claim,changes,revision:current.revision};
      });
      signal?.throwIfAborted();
      for (const {claim} of batch) book.pending[claim.key] = claim;
      write(book);
      let acknowledgements;
      try {
        acknowledgements = await adapter.submit(action, batch);
      } catch {
        return batch.map(() => 'unknown');
      }
      const outcomes = [];
      for (const {claim} of batch) {
        const matching = Array.isArray(acknowledgements) ? acknowledgements.filter(r => r?.operation === claim.operation &&
          r.key === claim.key && r.scope === scope && r.action === action) : [];
        const ack = matching.length === 1 && matching[0];
        if (!ack) outcomes.push('unknown');
        else if (ack.outcome === 'unsent' || ack.outcome === 'rejected') outcomes.push(finish(claim,ack.outcome,ack.detail));
        else outcomes.push(await verify(claim));
      }
      return outcomes;
    });
  }
  function check(order) {
    return exclusive(async () => {
      const claim = readBook().pending[orderKey(order)];
      if (!claim || claim.scope !== scope || (order.operation && claim.operation!==order.operation))
        throw new Error('没有匹配的待核对操作');
      return verify(claim);
    });
  }
  return {submit,check,records,pending:() => readBook().pending};
}

// Keep an explicit baseline. Opening a page, changing switches or paging is never
// a trigger. The same order arriving twice is not a second authorization.
export function createArrivalTracker() {
  let bound = '', previous;
  const seen = new Set();
  return (snapshot, observe = false) => {
    const scope = orderScope(snapshot);
    if (bound !== scope) { seen.clear(); bound = scope; }
    const incoming = observe ? newOrders(previous,snapshot).filter(k => !seen.has(k)) : [];
    previous = snapshot;
    for (const order of snapshot.orders) seen.add(orderKey(order));
    return incoming;
  };
}
