import {readDuohongPage} from './duohong-page.js';
import {trustedWorkbenchSender} from './workbench-bridge.js';

const permission = {origins: ['https://fx.obrase.com/*']};
const orderUrl = 'https://fx.obrase.com/hpiApp/web-shell/home2.html*';
const messages = {
  DUOHONG_PERMISSION: '请授权读取多鸿订单页。',
  DUOHONG_TAB: '请打开一个多鸿「我的订单（V6）」标签页。',
  DUOHONG_LOGIN: '请先登录多鸿。',
  DUOHONG_SCOPE: '多鸿订单页面或查询范围已变化，请重新读取。',
  DUOHONG_PARSE: '未能识别完整的多鸿订单列表。',
  DUOHONG_PAGE: '未能确认多鸿翻页结果，请重新读取。',
  DUOHONG_BUSY: '多鸿订单正在读取或翻页，请稍候。'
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

export function installDuohongBridge({chromeApi = globalThis.chrome} = {}) {
  const locks = new Set();
  const issued = new Map();
  const invalidated = new Set();
  // The random salt makes the opaque account/filter scope useful only in this worker.
  const salt = crypto.randomUUID();

  async function handle(message, sender) {
    const action = message.action;
    if (action !== 'read' && action !== 'page') return failure('DUOHONG_SCOPE');
    const payload = message.payload ?? {};
    if (typeof payload !== 'object' || Array.isArray(payload)) return failure('DUOHONG_SCOPE');
    const {connection, direction} = payload;
    if (connection !== undefined && !validConnection(connection)) return failure('DUOHONG_SCOPE');
    if (connection && !sameConnection(issued.get(connection.tabId), connection)) return failure('DUOHONG_SCOPE');
    if (action === 'page' && (!connection?.page || !['next', 'previous'].includes(direction))) return failure('DUOHONG_SCOPE');
    if (!await chromeApi.permissions.contains(permission)) return failure('DUOHONG_PERMISSION');

    const windowId = sender.tab?.windowId;
    let tab;
    if (connection) {
      tab = await chromeApi.tabs.get(connection.tabId).catch(() => null);
      if (!isOrderTab(tab) || (Number.isInteger(windowId) && windowId !== tab.windowId)) return failure('DUOHONG_SCOPE');
    } else {
      const matches = (await chromeApi.tabs.query({url: orderUrl, ...(Number.isInteger(windowId) ? {windowId} : {})})).filter(isOrderTab);
      if (matches.length !== 1) return failure('DUOHONG_TAB');
      [tab] = matches;
    }
    if (locks.has(tab.id)) return failure('DUOHONG_BUSY');
    locks.add(tab.id);
    // Consume the current page capability before clicking. A retry must first read the visible page.
    try {
      if (connection && !sameConnection(issued.get(tab.id), connection)) return failure('DUOHONG_SCOPE');
      if (action === 'page') issued.delete(tab.id);
      const target = connection
        ? {tabId: tab.id, documentIds: [connection.documentId]}
        : {tabId: tab.id, frameIds: [0]};
      const command = {action, salt, ...(connection ? {page: connection.page, scope: connection.scope} : {}),
        ...(action === 'page' ? {direction} : {})};
      const results = await chromeApi.scripting.executeScript({target, world: 'ISOLATED', func: readDuohongPage, args: [command]});
      const result = results[0];
      if (results.length !== 1 || result.frameId !== 0 || typeof result.documentId !== 'string' || !result.documentId
        || (connection && result.documentId !== connection.documentId)) return failure('DUOHONG_SCOPE');
      const latest = await chromeApi.tabs.get(tab.id);
      if (invalidated.has(tab.id) || !isOrderTab(latest) || latest.url !== tab.url) return failure('DUOHONG_SCOPE');
      const reply = result.result;
      if (!reply?.ok) {
        if (reply?.code !== 'DUOHONG_BUSY') issued.delete(tab.id);
        return failure(Object.hasOwn(messages, reply?.code) ? reply.code : 'DUOHONG_PARSE');
      }
      const {scope, ...data} = reply.data;
      const token = action === 'read' && connection ? connection.token : crypto.randomUUID();
      const nextConnection = {tabId: tab.id, documentId: result.documentId, scope, page: data.page, token};
      if (!validConnection(nextConnection)) return failure('DUOHONG_PARSE');
      issued.set(tab.id, nextConnection);
      return {ok: true, data: {...data, connection: nextConnection}};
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
