import {readDuohongPage} from './duohong-page.js';
import {operateDuohongModel, recognizeDuohongModels} from './duohong-model-page.js';
import {trustedWorkbenchSender} from './workbench-bridge.js';
import {createNativeOrders,targetOf} from './duohong-native-orders.js';
import {pushDuohongOrder} from './duohong-push-page.js';
import {lookupFactory} from './duohong-sku.js';

const permission = {origins: ['https://fx.obrase.com/*']};
const orderUrl = 'https://fx.obrase.com/hpiApp/web-shell/home2.html*';
const modelActions = new Set(['inspectOrder', 'lookupModel', 'prepareModel', 'saveModel', 'verifyModel', 'pendingModels','deskSubmit','deskVerify']);
const pendingKey = 'duohong.model.pending.v1';
const approvalKey = 'duohong.model.approval.v1';
const approvalAge = 3 * 60 * 1000;
const preparationDetails = {
  'order-scope': '请回到与工作台相同的待审核订单页。',
  'order-table': '未能识别当前多鸿订单表。',
  'order-payment': '未能在同一订单行核对已付款状态。',
  'order-child': '未能在同一订单中唯一核对商品和 SKU。',
  'order-fields': '未能核对该商品行的生产编码和数量。',
  'editor-trigger': '未能在该商品行确认原生编辑入口。',
  'editor-obstructed': '多鸿订单范围已变化，或原生页面有弹窗。',
  'editor-open': '未定位到同一子订单的原生编辑器。',
  'editor-loading': '多鸿原生编辑器加载超时。请确认多鸿页面已加载，再重新识别。',
  'editor-login': '原生编辑器要求重新登录多鸿。',
  'editor-method': '读不到多鸿的录单方式。请关闭多鸿弹窗，刷新订单后重新匹配。无需手填工厂编号。',
  'editor-method-two': '多鸿正在用「方式 2」。请在多鸿的商品编辑窗切回「方式 1」，再回星轨重新匹配。',
  'editor-child': '原生编辑器中的商品、SKU 或购买规格无法与列表核对。',
  'editor-fields': '原生方式1的型号、工厂、材质、颜色、图片或数量控件缺失或重复。',
  'editor-factory': '未能核对唯一可用的工厂编号。请检查这件商品的工厂选项。',
  'legacy-conflict': '原编码与多鸿现有生产资料不一致。请先核对原单，未覆盖已有资料。',
  'editor-quantity': '原生方式1的数量与订单列表不一致，或数量不可读取。',
  'editor-code-conflict': '同一子订单的列表编码与方式1中的当前编码不同。请在多鸿核对生产字段后重新读取。',
  'editor-changed': '生产字段不符合本次型号补填的范围。',
  'catalogue-open': '未能打开当前工厂的原生型号目录。',
  'catalogue-option': '原生工厂目录未找到唯一匹配的型号。',
  'catalogue-timeout': '工厂目录未在时限内核对完通用型号，请重新识别。',
  'catalogue-selected': '未能确认原生编辑器已选中该型号。',
  'catalogue-document': '原生编辑器页面在选择型号时已变化。',
  'catalogue-settle': '原生编辑器选中型号后的生产字段尚未稳定。',
  'catalogue-fields': '核对目录时，原生编码或其他生产字段发生变化。',
  'editor-close': '原生编辑弹窗尚未关闭，请回多鸿核对。'
};
const messages = {
  DUOHONG_PERMISSION: '请授权读取多鸿订单页。',
  DUOHONG_TAB: '请打开一个多鸿「我的订单（V6）」标签页。',
  DUOHONG_LOGIN: '请先登录多鸿。',
  DUOHONG_SCOPE: '多鸿订单页面或查询范围已变化，请重新读取。',
  DUOHONG_PARSE: '未能识别完整的多鸿订单列表。',
  DUOHONG_PAGE: '未能确认多鸿翻页结果，请重新读取。',
  DUOHONG_STATUS: '未能确认多鸿订单状态切换，请核对原页后重新读取。',
  DUOHONG_BUSY: '多鸿订单正在读取、翻页或保存，请稍候。',
  DUOHONG_MODEL: '不能核实该子订单或工厂型号，请检查多鸿原生编辑页。',
  DUOHONG_MODEL_ATTRIBUTES: '购买规格中没有可唯一识别的机型。',
  DUOHONG_CHANGED: '订单字段或确认已变化，请重新核对。',
  DUOHONG_PENDING: '这笔订单有待核对的保存结果。'
};

function failure(code) {
  return {ok: false, code, error: messages[code]};
}

function isOrderTab(tab) {
  try {
    const url = new URL(tab?.url);
    return Number.isSafeInteger(tab.id) && url.origin === 'https://fx.obrase.com'
      && !url.username && !url.password && url.pathname === '/hpiApp/web-shell/home2.html'
      && /^#\/orderV6(?:\?|$)/.test(url.hash);
  } catch {
    return false;
  }
}

function validConnection(connection) {
  return Boolean(connection && Number.isSafeInteger(connection.tabId)
    && typeof connection.documentId === 'string' && connection.documentId.length > 0 && connection.documentId.length < 100
    && typeof connection.scope === 'string' && /^[a-f0-9]{64}$/.test(connection.scope)
    && typeof connection.token === 'string' && /^[a-f0-9-]{36}$/.test(connection.token)
    && (connection.page === null || (Number.isSafeInteger(connection.page) && connection.page > 0)));
}

function sameConnection(first, second) {
  return Boolean(first && second && first.tabId === second.tabId && first.documentId === second.documentId
    && first.scope === second.scope && first.page === second.page && first.token === second.token);
}

const nativeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const nativeSku = value => typeof value === 'string' && value && value.trim() === value
  && !/[\p{Cc}\p{Cf}\uFFFD…⋯]|\.{3,}/u.test(value);
const validLine = line => nativeId(line.productId) && nativeSku(line.skuId) && !line.skuIssue
  && (!line.nativeChild || /^[A-Za-z0-9_.-]{1,160}$/.test(line.nativeChild))
  && Number.isSafeInteger(line.quantity) && line.quantity > 0;
const sameLine = (line, state) => state && line.code === state.code
  && (!line.nativeChild || line.nativeChild === state.childKey)
  && line.quantity === state.quantity && line.attributes === state.attributes;
const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const validModel = value => typeof value === 'string' && /^[\p{L}\p{N}#.+/()（） _-]{1,80}$/u.test(value);
const sameTarget = (a, b) => a.orderId === b.orderId && a.skuId === b.skuId && a.productId === b.productId && a.shop === b.shop;
// Legacy receipts have only the original salted view. Never infer that an
// unbound legacy intent belongs to a different account and allow a replay.
const sameAccount = (record, snapshot) => Boolean(snapshot && (!Object.hasOwn(record, 'accountScope')
  || record.accountScope === snapshot.accountScope));
const currentOwner = sender => ({tabId: sender.tab?.id, documentId: sender.documentId});

function confirmedLine(snapshot, target, lookup = false) {
  if (!snapshot || (!lookup && snapshot.status !== '待审核')) return null;
  const orders = snapshot.orders.filter(order => order.id === target.orderId && (!target.shop || order.shop === target.shop));
  if (orders.length !== 1) return null;
  const [order] = orders;
  if (!order.shop || (!lookup && (order.status !== '已付款' || order.lines.length !== 1))) return null;
  const lines = order.lines.filter(line => line.skuId === target.skuId && line.productId === target.productId);
  if (lookup && Object.hasOwn(target, 'lineIndex')) {
    if (!Number.isSafeInteger(target.lineIndex) || target.lineIndex < 0) return null;
    const line = order.lines[target.lineIndex];
    if (!lines.includes(line) || !validLine(line)) return null;
    if (lines.length > 1 && (!line.nativeChild || order.lines.filter(item => item.nativeChild === line.nativeChild).length !== 1)) return null;
    return {order, line, lineIndex: target.lineIndex};
  }
  return lines.length === 1 && validLine(lines[0]) ? {order, line: lines[0]} : null;
}

function publicFields(fields) {
  if (!fields) return undefined;
  const {model, code, factory, material, color, image, quantity, attributes} = fields;
  return {model, code, factory, material, color, image, quantity, attributes};
}

export function installDuohongBridge({chromeApi = globalThis.chrome, validatePanel} = {}) {
  const desk=createNativeOrders(chromeApi.storage?.local);
  const locks = new Set();
  const issued = new Map();
  const invalidated = new Set();
  let modelBusy = false;
  let saltReady;
  let accountSaltReady;

  async function loadSalt(storage, key) {
    const records = await storage.get(key);
    if (uuid(records[key])) return records[key];
    if (Object.hasOwn(records, key)) throw new Error('多鸿身份校验值不可用。');
    const salt = crypto.randomUUID();
    await storage.set({[key]: salt});
    return salt;
  }

  function scopeSalt() {
    // A read-only scope remains comparable when Chrome restarts the worker.
    saltReady ??= loadSalt(chromeApi.storage.session, 'duohongScopeSalt').catch(error => {
      saltReady = undefined;
      throw error;
    });
    return saltReady;
  }

  function accountSalt() {
    // Only the account hash persists across browser sessions. It is never
    // accepted in place of a tab, document or current view capability.
    accountSaltReady ??= loadSalt(chromeApi.storage.local, 'duohong.account.salt.v1').catch(error => {
      accountSaltReady = undefined;
      throw error;
    });
    return accountSaltReady;
  }

  async function orderTabFor(sender, tabId) {
    const windowId = sender.tab?.windowId;
    if (sender.pinnedOrderTab !== undefined) {
      if (Number.isInteger(tabId) && tabId !== sender.pinnedOrderTab) return null;
      tabId = sender.pinnedOrderTab;
    }
    if (Number.isInteger(tabId)) {
      const tab = await chromeApi.tabs.get(tabId).catch(() => null);
      return isOrderTab(tab) && (!Number.isInteger(windowId) || windowId === tab.windowId) ? tab : null;
    }
    const tabs = await chromeApi.tabs.query({url: orderUrl, ...(Number.isInteger(windowId) ? {windowId} : {})});
    const matches = tabs.filter(isOrderTab);
    return matches.length === 1 ? matches[0] : null;
  }

  async function execute(tab, documentId, func, command) {
    const target = documentId ? {tabId: tab.id, documentIds: [documentId]} : {tabId: tab.id, frameIds: [0]};
    const results = await chromeApi.scripting.executeScript({target, world: 'ISOLATED', func, args: [command]});
    const result = results[0];
    if (results.length !== 1 || result.frameId !== 0 || typeof result.documentId !== 'string'
      || (documentId && result.documentId !== documentId)) return null;
    const latest = await chromeApi.tabs.get(tab.id);
    return !invalidated.has(tab.id) && isOrderTab(latest) && latest.url === tab.url ? result : null;
  }

  async function probe(tab, documentId, binding) {
    const result = await execute(tab, documentId, readDuohongPage, {
      action: 'read', salt: binding.salt, accountSalt: await accountSalt(),
      scope: binding.connection.scope, page: binding.connection.page, modelBinding: true
    });
    const data = result?.result?.data;
    return result?.result?.ok && data?.viewProof && /^[a-f0-9]{64}$/.test(data.accountScope)
      && data.scope === binding.connection.scope && data.page === binding.connection.page
      && sameAccount(binding, data) ? result : null;
  }

  async function inspectOrder(tab, payload, binding, snapshot) {
    const {connection, orderId, shop} = payload;
    const order = snapshot?.orders.find(item => item.id === orderId && item.shop === shop);
    if (!order?.lines.length || !order.lines.every(validLine)
      || !sameConnection(issued.get(tab.id), connection)) return failure('DUOHONG_CHANGED');
    const children = new Set();
    const lines = [];
    for (const [lineIndex, line] of order.lines.entries()) {
      const {productId, skuId} = line;
      const target = {orderId, shop, productId, skuId, lineIndex, lineCount: order.lines.length};
      if (line.nativeChild) target.nativeChild = line.nativeChild;
      const result = await execute(tab, connection.documentId, operateDuohongModel, {
        action: 'inspect', target, status: snapshot.status, viewProof: snapshot.viewProof, salt: binding.salt
      });
      const inspected = result?.result;
      if (!inspected || inspected.reason === 'order-scope') return failure('DUOHONG_CHANGED');
      if (!inspected.ok) {
        const detail = Object.hasOwn(preparationDetails, inspected.reason) ? preparationDetails[inspected.reason] : undefined;
        return {...failure('DUOHONG_MODEL'), detail};
      }
      const {before} = inspected;
      if (!sameLine(line, before) || !before.childKey || children.has(before.childKey)) return failure('DUOHONG_CHANGED');
      children.add(before.childKey);
      lines.push({productId, skuId, ...publicFields(before)});
    }
    // Return a single all-or-nothing observation. A sibling can be replaced
    // while another child's native editor is open, even in the same document.
    const final = (await probe(tab, connection.documentId, binding))?.result.data;
    const observedOrder = final?.orders.find(item => item.id === orderId && item.shop === shop);
    if (!sameConnection(issued.get(tab.id), connection) || final?.viewProof !== snapshot.viewProof
      || final.accountScope !== snapshot.accountScope || final.status !== snapshot.status
      || JSON.stringify(observedOrder) !== JSON.stringify(order)) return failure('DUOHONG_CHANGED');
    return {ok: true, data: {accountScope: final.accountScope, orderId, shop, status: final.status, orderStatus: order.status, lines}};
  }

  async function runDesk(action,payload,sender,pending) {
    const {connection}=payload;
    if (!validConnection(connection)||!sameConnection(issued.get(connection.tabId),connection)) return failure('DUOHONG_SCOPE');
    const tab=await orderTabFor(sender,connection.tabId);
    if (!tab) return failure('DUOHONG_TAB');
    if (locks.has(tab.id)) return failure('DUOHONG_BUSY');
    locks.add(tab.id);
    const check=()=>{
      if (!sameConnection(issued.get(tab.id),connection) || invalidated.has(tab.id))
        throw new Error('订单标签页或连接发生变化，请重新读取。');
    };
    try {
      const salt=await scopeSalt();
      const current=async()=>{
        check();
        const response=await execute(tab,connection.documentId,readDuohongPage,
          {action:'read',salt,accountSalt:await accountSalt(),modelBinding:true});
        check();
        return response?.result?.ok?response.result.data:null;
      };
      const fresh=async()=>{
        check();
        const result=await probe(tab,connection.documentId,{connection,salt});
        check();
        return result?.result.data;
      };
      const snapshot=await fresh();
      if (!snapshot) return failure('DUOHONG_SCOPE');
      const call=async(func,command)=>{
        check();
        const result=await execute(tab,connection.documentId,func,command);
        check();
        return result?.result;
      };
      const base=data=>({salt,viewProof:data.viewProof,status:data.status});
      const io={current,fresh,
        async inspect(order,index,data) {
          if (!validLine(order.lines[index])) throw new Error('第 '+(index+1)+' 条平台标识或数量无法核实。');
          const result=await call(operateDuohongModel,{action:'inspect',target:targetOf(order,order.lines[index],index),...base(data)});
          if (!result?.ok) throw new Error('第 '+(index+1)+' 条子单。'+
            (preparationDetails[result?.reason] || '原生资料无法核实，请刷新。'));
          return result.before;
        },
        async lookup(order,index,data,models) {
          const result=await call(operateDuohongModel,{action:'lookup',target:targetOf(order,order.lines[index],index),
            ...base(data),models});
          if (!result?.ok) throw new Error('第 '+(index+1)+' 条子单。'+
            (preparationDetails[result?.reason] || '未核对到工厂和型号。'));
          return result;
        },
        async save(order,index,data,before,patch) {
          const result=await call(operateDuohongModel,{action:'saveLine',target:targetOf(order,order.lines[index],index),
            ...base(data),before,patch});
          if (result && !result.detail) result.detail=preparationDetails[result.reason]||'';
          return result;
        },
        push:(order,data)=>call(pushDuohongOrder,{order,...base(data)})
      };
      const data=await desk.submit(snapshot,{...payload,verify:action==='deskVerify'},sender,pending,io);
      return {ok:true,data};
    } catch (e) {
      return {...failure('DUOHONG_MODEL'),detail:e.message||'请刷新订单并核对未确认记录。'};
    } finally {
      locks.delete(tab.id);
      invalidated.delete(tab.id);
    }
  }

  async function changeModel(action, payload, sender) {
    const owner = currentOwner(sender);
    if (!Number.isSafeInteger(owner.tabId) || typeof owner.documentId !== 'string' || !owner.documentId) return failure('DUOHONG_SCOPE');
    if (!await chromeApi.permissions.contains(permission)) return failure('DUOHONG_PERMISSION');
    if (modelBusy) return failure('DUOHONG_BUSY');
    modelBusy = true;
    let lockedTab = null;
    let receiptId;
    try {
      const records = (await chromeApi.storage.local.get(pendingKey))[pendingKey] ?? [];
      const pending = records.filter(record => record.outcome !== 'verified' && record.outcome !== 'unsent');
      if (action==='deskSubmit'||action==='deskVerify') return await runDesk(action,payload,sender,pending);
      const savedApproval = action === 'saveModel' && uuid(payload.approvalId)
        ? (await chromeApi.storage.session.get(approvalKey))[approvalKey] : null;
      const receipt = action === 'verifyModel' && uuid(payload.receiptId)
        ? records.find(record => record.id === payload.receiptId) : null;
      const lookup = action === 'lookupModel';
      const inspecting = action === 'inspectOrder';
      const preparing = action === 'prepareModel';
      const bindingNew = lookup || inspecting || preparing;
      if (bindingNew && (!validConnection(payload.connection)
        || !sameConnection(issued.get(payload.connection.tabId), payload.connection)
        || !nativeId(payload.orderId)
        || (inspecting ? typeof payload.shop !== 'string' || !payload.shop : !nativeSku(payload.skuId) || !nativeId(payload.productId))
        || (preparing && !/^(?:\d+|[A-Za-z0-9_-]{8,64})$/.test(payload.skuId))
        || Object.hasOwn(payload, 'model') || Object.hasOwn(payload, 'models'))) return failure('DUOHONG_CHANGED');
      if (action === 'saveModel' && (!savedApproval || savedApproval.id !== payload.approvalId
        || savedApproval.owner.tabId !== owner.tabId
        || savedApproval.owner.documentId !== owner.documentId)) return failure('DUOHONG_CHANGED');
      if (savedApproval && Date.now() - savedApproval.createdAt > approvalAge) {
        await chromeApi.storage.session.remove(approvalKey);
        return {ok: true, data: {outcome: 'unsent', receiptId: savedApproval.id, reason: 'DUOHONG_CHANGED'}};
      }
      if (action === 'verifyModel' && !receipt) return failure('DUOHONG_CHANGED');
      if (action === 'pendingModels' && !pending.length) return {ok: true, data: {pending: []}};
      const binding = bindingNew ? {connection: payload.connection, salt: await scopeSalt()} : savedApproval ?? receipt;
      const tab = await orderTabFor(sender, bindingNew || savedApproval ? binding.connection.tabId : undefined);
      if (!tab) return failure('DUOHONG_TAB');
      if (locks.has(tab.id)) return failure('DUOHONG_BUSY');
      locks.add(tab.id);
      lockedTab = tab.id;

      if (action === 'pendingModels') {
        const visible = [];
        for (const record of pending) {
          const snapshot = await probe(tab, undefined, record);
          if (confirmedLine(snapshot?.result.data, record.target)) {
            const {orderId, shop, skuId} = record.target;
            visible.push({receiptId: record.id, orderId, shop, skuId, model: record.model});
          }
        }
        return {ok: true, data: {pending: visible}};
      }

      const probeResult = await probe(tab, receipt ? undefined : binding.connection.documentId, binding);
      const savedTarget = savedApproval?.target ?? receipt?.target;
      const nativeSnapshot = probeResult?.result.data;
      if (inspecting) return await inspectOrder(tab, payload, binding, nativeSnapshot);
      const found = confirmedLine(nativeSnapshot, savedTarget ?? payload, lookup);
      if (!found) return failure('DUOHONG_CHANGED');
      const boundLookup = lookup && Object.hasOwn(payload, 'proof');
      if (boundLookup && await desk.proof(found.order) !== payload.proof) return failure('DUOHONG_CHANGED');
      const target = {orderId: found.order.id, skuId: found.line.skuId, productId: found.line.productId, shop: found.order.shop};
      if (found.lineIndex !== undefined) {
        target.lineIndex = found.lineIndex;
        target.lineCount = found.order.lines.length;
        if (found.line.nativeChild) target.nativeChild = found.line.nativeChild;
      }
      if (bindingNew && !sameConnection(issued.get(tab.id), payload.connection)) return failure('DUOHONG_CHANGED');

      if (receipt?.outcome === 'unsent') return {ok: true, data: {outcome: 'unsent', receiptId: receipt.id}};
      if ((preparing || savedApproval) && await desk.blocked(nativeSnapshot.accountScope,
          {shop:target.shop,id:target.orderId})) return failure('DUOHONG_PENDING');

      if ((bindingNew || savedApproval) && pending.some(record =>
        sameTarget(record.target, target) && sameAccount(record, nativeSnapshot))) return failure('DUOHONG_PENDING');
      if (bindingNew) {
        const options = {requireCompleteAlternatives: lookup};
        const models = recognizeDuohongModels(found.line.attributes, options);
        if (!models.length || !models.every(validModel)) return failure('DUOHONG_MODEL_ATTRIBUTES');
        const result = await execute(tab, probeResult.documentId, operateDuohongModel, {
          action: lookup ? 'lookup' : 'prepare', target, models, status: nativeSnapshot.status,
          viewProof: nativeSnapshot.viewProof, salt: binding.salt
        });
        const prepared = result?.result;
        if (boundLookup) {
          // A conflict inside the cancelled editor can be local to one order.
          // Never continue a batch on a stale list, even after a failed lookup.
          const latest = (await probe(tab, probeResult.documentId, binding))?.result.data;
          const fresh = confirmedLine(latest, payload, true);
          if (!fresh || latest.viewProof !== nativeSnapshot.viewProof || latest.status !== nativeSnapshot.status
              || latest.accountScope !== nativeSnapshot.accountScope || !sameConnection(issued.get(tab.id), payload.connection)
              || await desk.proof(fresh.order) !== payload.proof) return failure('DUOHONG_CHANGED');
          if (prepared?.reason === 'editor-code-conflict')
            return {...failure('DUOHONG_MODEL'), detail:preparationDetails[prepared.reason]};
          if (['editor-close','editor-obstructed','editor-login','catalogue-document'].includes(prepared?.reason))
            return {...failure('DUOHONG_CHANGED'), detail:preparationDetails[prepared.reason]};
        }
        const verifiedModels = recognizeDuohongModels(prepared?.before?.attributes, options);
        if (!prepared?.ok || !sameLine(found.line, prepared.before) || !models.includes(prepared.model)
          || verifiedModels.length !== models.length || !verifiedModels.every((name, index) => name === models[index])) {
          if (lookup && ['order-scope', 'editor-code-conflict', 'catalogue-fields'].includes(prepared?.reason)) {
            return failure('DUOHONG_CHANGED');
          }
          const detail = Object.hasOwn(preparationDetails, prepared?.reason) ? preparationDetails[prepared.reason] : undefined;
          return {...failure('DUOHONG_MODEL'), detail};
        }
        if (lookup) {
          const factory = lookupFactory(found.line, prepared);
          if (!factory)
            return {...failure('DUOHONG_MODEL'), detail:'多鸿已有其他型号。请点「查看详情」核对多鸿原单。'};
          return {ok: true, data: {model: prepared.model, factory}};
        }
        const approval = {id: crypto.randomUUID(), owner, target, ...binding, accountScope: nativeSnapshot.accountScope, createdAt: Date.now(),
          model: prepared.model, before: prepared.before, afterCode: prepared.afterCode};
        await chromeApi.storage.session.set({[approvalKey]: approval});
        return {ok: true, data: {approvalId: approval.id, orderId: target.orderId, skuId: target.skuId,
          before: publicFields(approval.before), afterCode: approval.afterCode, model: approval.model}};
      }

      if (savedApproval) {
        // Consume the approval and durably record the uncertain operation before granting a native click.
        if (!sameLine(found.line, savedApproval.before)) return failure('DUOHONG_CHANGED');
        await chromeApi.storage.session.remove(approvalKey);
        const {owner: ignoredOwner, ...entry} = savedApproval;
        await chromeApi.storage.local.set({[pendingKey]: [...records, entry]});
        receiptId = entry.id;
      } else {
        receiptId = receipt.id;
      }
      const command = {action: receipt ? 'verify' : 'save', target, before: binding.before, model: binding.model,
        afterCode: binding.afterCode, viewProof: probeResult.result.data.viewProof, salt: binding.salt};
      const result = await execute(tab, probeResult.documentId, operateDuohongModel, command);
      const {outcome, observed, reason} = result?.result ?? {};
      if (outcome === 'verified' || (savedApproval && outcome === 'unsent')) {
        const completed = records.filter(record => record.id !== receiptId && ['verified', 'unsent'].includes(record.outcome));
        const {owner: ignoredOwner, ...retained} = binding;
        completed.push({...retained, id: receiptId, outcome});
        await chromeApi.storage.local.set({[pendingKey]: [
          ...pending.filter(record => record.id !== receiptId), ...completed.slice(-20)
        ]});
      }
      return {ok: true, data: {outcome: ['verified', 'unsent'].includes(outcome) ? outcome : 'unknown',
        receiptId, observed: publicFields(observed), reason}};
    } catch {
      if (receiptId) return {ok: true, data: {outcome: 'unknown', receiptId}};
      return failure('DUOHONG_MODEL');
    } finally {
      if (lockedTab !== null) {
        locks.delete(lockedTab);
        invalidated.delete(lockedTab);
      }
      modelBusy = false;
    }
  }

  async function handle(message, sender) {
    try {
      const binding=await validatePanel?.(sender,'duohong');
      if(binding)sender={...sender,pinnedOrderTab:binding.tabId};
    } catch { return failure('DUOHONG_SCOPE'); }
    const action = message.action;
    const payload = message.payload ?? {};
    if (typeof payload !== 'object' || Array.isArray(payload)) return failure('DUOHONG_SCOPE');
    if (modelActions.has(action)) return changeModel(action, payload, sender);
    const rechecking = action === 'recheck';
    const switching = action === 'status';
    if (action !== 'read' && action !== 'page' && !switching && !rechecking) return failure('DUOHONG_SCOPE');
    const {connection, direction, status} = payload;
    if (connection !== undefined && !validConnection(connection)) return failure('DUOHONG_SCOPE');
    if (rechecking && !connection) return failure('DUOHONG_SCOPE');
    if (connection && !rechecking && !sameConnection(issued.get(connection.tabId), connection)) return failure('DUOHONG_SCOPE');
    if (action === 'page' && (!connection?.page || !['next', 'previous'].includes(direction))) return failure('DUOHONG_SCOPE');
    if (switching && (!connection || typeof status !== 'string' || !status || status.length > 20)) return failure('DUOHONG_SCOPE');
    if (!await chromeApi.permissions.contains(permission)) return failure('DUOHONG_PERMISSION');

    const tab = await orderTabFor(sender, connection?.tabId);
    if (!tab) return failure(connection?'DUOHONG_SCOPE':'DUOHONG_TAB');
    if (locks.has(tab.id)) return failure('DUOHONG_BUSY');
    locks.add(tab.id);
    // Consume the current page capability before clicking. A retry must first read the visible page.
    try {
      if (connection && !rechecking && !sameConnection(issued.get(tab.id), connection)) return failure('DUOHONG_SCOPE');
      if (action === 'page' || switching) issued.delete(tab.id);
      const target = connection
        ? {tabId: tab.id, documentIds: [connection.documentId]}
        : {tabId: tab.id, frameIds: [0]};
      const command = {action: rechecking ? 'read' : action, salt: await scopeSalt(), accountSalt: await accountSalt(),
        ...(payload.desk===true?{deskBinding:true}:{}),
        ...(connection ? {page: connection.page, scope: connection.scope} : {}),
        ...(action === 'page' ? {direction} : {}), ...(switching ? {status} : {})};
      const results = await chromeApi.scripting.executeScript({target, world: 'ISOLATED', func: readDuohongPage, args: [command]});
      const result = results[0];
      if (results.length !== 1 || result.frameId !== 0 || typeof result.documentId !== 'string' || !result.documentId
        || (connection && result.documentId !== connection.documentId)) return failure('DUOHONG_SCOPE');
      const latest = await chromeApi.tabs.get(tab.id);
      if (invalidated.has(tab.id) || !isOrderTab(latest) || latest.url !== tab.url) return failure('DUOHONG_SCOPE');
      const reply = result.result;
      if (!reply?.ok) {
        if (reply?.code !== 'DUOHONG_BUSY' && !rechecking) issued.delete(tab.id);
        return failure(Object.hasOwn(messages, reply?.code) ? reply.code : 'DUOHONG_PARSE');
      }
      const {scope, ...data} = reply.data;
      const present = issued.get(tab.id);
      const sameView = present?.documentId === result.documentId && present.scope === scope && present.page === data.page;
      const token = rechecking && sameView ? present.token : action === 'read' && connection ? connection.token : crypto.randomUUID();
      const nextConnection = {tabId: tab.id, documentId: result.documentId, scope, page: data.page, token};
      if (!validConnection(nextConnection) || !/^[a-f0-9]{64}$/.test(data.accountScope)) return failure('DUOHONG_PARSE');
      if (payload.arm!==undefined && (!connection || action!=='read'||payload.desk!==true)) return failure('DUOHONG_SCOPE');
      const continuation=present?.token===payload.continueDesk ? present?.token : null;
      const output=payload.desk===true ? await desk.decorate(data,nextConnection,sender,payload.arm,continuation) : data;
      if (invalidated.has(tab.id)) return failure('DUOHONG_SCOPE');
      issued.set(tab.id, nextConnection);
      return {ok: true, data: {...output, connection: nextConnection}};
    } catch {
      return failure(connection ? 'DUOHONG_SCOPE' : 'DUOHONG_PARSE');
    } finally {
      locks.delete(tab.id);
      invalidated.delete(tab.id);
    }
  }

  const listener = (message, sender, sendResponse) => {
    if (message?.type !== 'DUOHONG_ORDERS') return false;
    if (!trustedWorkbenchSender(chromeApi, sender)) {
      sendResponse(failure('DUOHONG_SCOPE'));
      return false;
    }
    handle(message, sender).then(sendResponse, () => sendResponse(failure('DUOHONG_PARSE')));
    return true;
  };
  const forget = tabId => {
    issued.delete(tabId);
    if (locks.has(tabId)) invalidated.add(tabId);
  };
  const observeNavigation = (tabId, change) => {
    if (change.url || change.status === 'loading') forget(tabId);
  };
  chromeApi.runtime.onMessage.addListener(listener);
  chromeApi.tabs.onRemoved?.addListener(forget);
  chromeApi.tabs.onUpdated?.addListener(observeNavigation);
  return {
    dispose() {
      chromeApi.runtime.onMessage.removeListener(listener);
      chromeApi.tabs.onRemoved?.removeListener(forget);
      chromeApi.tabs.onUpdated?.removeListener(observeNavigation);
    }
  };
}
