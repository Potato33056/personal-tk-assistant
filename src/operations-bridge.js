import {HEALTH_SYNC_INTERVAL, normalizeOperationsOrigin, operationsShopKey, operationsSnapshot} from './operations-model.js';

const sessionKey = 'operationsAccountSession';
const browserKey = 'operationsBrowserId';
const loginKey = 'operationsLoginPreferences';
const websiteKey = 'operationsWebsiteLogin';
const loginPath = '/?auth=login&from=tk-plugin';
const authLock = 'operations-account-auth';
const tabKey = 'operationsSellerTab';
const alarmName = 'operations-health-sync';
const pending = new Map();

// Runs in an isolated world in the specific tab opened by Personal Center.
// Only a success/failure signal crosses into the page. No device token or password does.
function listenForWebsiteLogin(expectedUrl) {
  if (window !== top || location.href !== expectedUrl) return;
  document.addEventListener('xinggui:website-login', async () => {
    delete document.documentElement.dataset.xingguiLoginReady;
    let ok = false;
    try {
      if (location.href !== expectedUrl) return;
      const response = await fetch('/api/v1/handoff', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}',
        credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(20000)
      });
      if (response.ok) {
        const {handoff} = await response.json();
        const result = await chrome.runtime.sendMessage({type: 'OPERATIONS_WEBSITE_HANDOFF', handoff});
        ok = result?.ok === true;
      }
    } catch { /* Only report status to the page. */ }
    finally {document.dispatchEvent(new Event(ok ? 'xinggui:login-ok' : 'xinggui:login-error'));}
  }, {once: true});
  document.documentElement.dataset.xingguiLoginReady = '1';
  document.dispatchEvent(new Event('xinggui:login-ready'));
}

async function operationsRequest(connection, route, input) {
  const result = await fetch(connection.origin + '/api/v1/device/' + route, {
    ...(input === undefined ? {} : {method: 'POST', body: JSON.stringify(input)}),
    headers: {'Content-Type': 'application/json', ...(connection.credential ? {Authorization: 'Bearer ' + connection.credential} : {})},
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  const response = await result.json();
  if (!result.ok) throw Object.assign(new Error(response.error || '星轨运营中心请求失败。'), {status: result.status});
  return response;
}

export function createOperationsBridge({chrome, bindSeller, readHealth, isMerchant}) {
  const storedSession = async () => (await chrome.storage.local.get(sessionKey))[sessionKey];
  const websiteLogin = async () => (await chrome.storage.session.get(websiteKey))[websiteKey];
  const activateAlarm = () => chrome.alarms.create(alarmName, {periodInMinutes: HEALTH_SYNC_INTERVAL / 60000});
  const appUrl = new URL(chrome.runtime.getURL('app.html'));
  const fromApp = sender => {
    try {const url = new URL(sender.url);return url.protocol === appUrl.protocol && url.host === appUrl.host && url.pathname === appUrl.pathname;}
    catch {return false;}
  };
  const assertAccount = (connection, message) => {
    if (connection.origin !== message.accountOrigin || connection.username !== message.accountUsername) {
      throw Object.assign(new Error('星轨账号或运营中心地址已切换，请刷新后重试。'), {status: 409});
    }
  };

  async function request(connection, route, input) {
    if ((await storedSession())?.credential !== connection.credential) {
      throw Object.assign(new Error('请登录星轨运营中心。'), {status: 401});
    }
    try {return await operationsRequest(connection, route, input);}
    catch (error) {
      if (error.status === 401) await navigator.locks.request(authLock, async () => {
        if ((await storedSession())?.credential !== connection.credential) return;
        await chrome.storage.local.remove(sessionKey);
        await chrome.alarms.clear(alarmName);
      });
      throw error;
    }
  }

  async function collectObserved(connection) {
    const tab = (await chrome.storage.session.get(tabKey))[tabKey];
    if (!tab || (await chrome.tabs.get(tab.id)).url !== tab.url) return;
    const bound = await bindSeller({tab: {id: tab.id}}, tab.epoch);
    return collect(connection, bound);
  }

  async function collect(connection, bound, {force = false} = {}) {
    const key = operationsShopKey(bound.shop);
    const sharedKey = JSON.stringify([connection.credential, bound.shop.bindingKey, key]);
    const active = pending.get(sharedKey);
    if (active) return active;
    const work = (async () => {
      await bound.assertCurrent();
      const start = await request(connection, 'sync/start', {shop: bound.shop, force});
      if (start.skipped) return start;
      const {sequence} = start;
      let snapshot;
      try {
        const result = await readHealth(bound, {expected: bound.shop});
        await bound.assertCurrent();
        snapshot = operationsSnapshot(result);
      } catch (error) {
        const detail = {error: error.message};
        await request(connection, 'sync/finish', {key, sequence,
          snapshot: {violations: detail, reviews: detail, score: detail, stats: detail}}).catch(() => {});
        throw error;
      }
      const result = await request(connection, 'sync/finish', {key, sequence, snapshot});
      const problems = [
        ...(!snapshot.violations.complete ? ['违规记录'] : []),
        ...(!snapshot.reviews.complete ? ['差评'] : [])
      ];
      return {saved: result.saved, problems};
    })();
    pending.set(sharedKey, work);
    try {return await work;}
    finally {if (pending.get(sharedKey) === work) pending.delete(sharedKey);}
  }

  async function signIn(origin, route, input) {
    const browserId = (await chrome.storage.local.get(browserKey))[browserKey] || crypto.randomUUID();
    const result = await operationsRequest({origin}, route, {...input, browserId});
    if (!result?.username || !result.credential) throw new Error('登录未完成，请重新登录。');
    const previous = await storedSession();
    const next = {origin, credential: result.credential, username: result.username};
    await chrome.storage.session.remove(websiteKey);
    await chrome.storage.local.set({[sessionKey]: next, [browserKey]: browserId, [loginKey]: {origin, username: result.username}});
    await chrome.storage.local.remove('operationsDevice');
    await activateAlarm();
    if (previous && previous.origin !== origin) await operationsRequest(previous, 'logout', {}).catch(() => {});
    return next;
  }

  // Outside of this explicit, single-use grant the default is always to refuse.
  async function openLogin(origin) {
    if (await storedSession()) throw new Error('插件已登录，请刷新个人中心。');
    const tab = await chrome.tabs.create({url: 'about:blank'});
    await chrome.storage.session.set({[websiteKey]: {origin, tabId: tab.id}});
    try {await chrome.tabs.update(tab.id, {url: origin + loginPath});}
    catch (error) {await chrome.storage.session.remove(websiteKey); throw error;}
  }
  chrome.webNavigation?.onDOMContentLoaded?.addListener(details => {
    if (details.frameId !== 0 || !details.documentId) return;
    void navigator.locks.request(authLock, async () => {
      const grant = await websiteLogin();
      if (!grant || grant.documentId || details.tabId !== grant.tabId ||
          details.url !== grant.origin + loginPath || await storedSession()) return;
      await chrome.storage.session.set({[websiteKey]: {...grant, documentId: details.documentId}});
      await chrome.scripting.executeScript({
        target: {tabId: details.tabId, documentIds: [details.documentId]},
        world: 'ISOLATED', func: listenForWebsiteLogin, args: [details.url]
      });
    }).catch(() => {}); // A closed or navigated tab has no authority to complete login.
  }, {url: [{pathEquals: '/', queryEquals: loginPath.slice(2)}]});
  chrome.tabs?.onRemoved?.addListener(tabId => {
    void navigator.locks.request(authLock, async () => {
      if ((await websiteLogin())?.tabId === tabId) await chrome.storage.session.remove(websiteKey);
    }).catch(() => {});
  });

  async function redeemWebsiteLogin(message, sender) {
    const denied = new Error('本次网站登录已失效，请从个人中心重新打开。');
    if (sender.frameId !== 0 || !sender.tab?.id || !sender.documentId ||
        typeof message.handoff !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(message.handoff)) throw denied;
    const grant = await websiteLogin();
    if (!grant || grant.tabId !== sender.tab.id || grant.documentId !== sender.documentId ||
        sender.url !== grant.origin + loginPath || await storedSession()) throw denied;
    const frame = await chrome.webNavigation.getFrame({tabId: grant.tabId, frameId: 0});
    if (!frame || frame.documentId !== sender.documentId || frame.url !== sender.url ||
        !await chrome.permissions.contains({origins: [grant.origin + '/*']})) throw denied;
    await chrome.storage.session.remove(websiteKey);
    return signIn(grant.origin, 'handoff', {handoff: message.handoff});
  }

  async function send(message, sender) {
    if (message.type === 'OPERATIONS_WEBSITE_HANDOFF') {
      const connection = await navigator.locks.request(authLock, () => redeemWebsiteLogin(message, sender));
      void collectObserved(connection).catch(() => {});
      return null;
    }
    if (message.type === 'OPERATIONS_AUTO') {
      if (sender.frameId !== 0 || !sender.tab?.id || !isMerchant(sender.url)) return {skipped: 'page'};
      const frame = await chrome.webNavigation.getFrame({tabId: sender.tab.id, frameId: 0});
      if (!frame || frame.documentId !== sender.documentId || !isMerchant(frame.url)) return {skipped: 'page'};
      const epoch = message.contextEpoch;
      await chrome.storage.session.set({[tabKey]: {id: sender.tab.id, url: frame.url, epoch}});
      const connection = await storedSession();
      if (!connection) return {skipped: 'login'};
      const bound = await bindSeller(sender, epoch);
      return collect(connection, bound);
    }
    if (!fromApp(sender)) throw new Error('请在星轨工作台操作。');
    if (message.type === 'OPERATIONS_LOGIN' || message.type === 'OPERATIONS_OPEN_LOGIN') {
      const origin = normalizeOperationsOrigin(message.origin);
      const allowed = await chrome.permissions.contains({origins: [origin + '/*']});
      if (!allowed) throw new Error('请授予星轨运营中心访问权限。');
      if (message.type === 'OPERATIONS_OPEN_LOGIN') return navigator.locks.request(authLock, () => openLogin(origin));
      const connection = await navigator.locks.request(authLock, () =>
        signIn(origin, 'login', {username: message.username, password: message.password}));
      void collectObserved(connection).catch(() => {});
      return {origin, username: connection.username};
    }
    if (message.type === 'OPERATIONS_LOGOUT') {
      await navigator.locks.request(authLock, async () => {
        const connection = await storedSession();
        if (connection) {
          assertAccount(connection, message);
          try {await operationsRequest(connection, 'logout', {});}
          catch (error) {if (error.status !== 401) throw error;}
        }
        await chrome.storage.session.remove(websiteKey);
        await chrome.storage.local.remove(sessionKey);
        await chrome.alarms.clear(alarmName);
      });
      return null;
    }
    const connection = await storedSession();
    if (message.type === 'OPERATIONS_CONNECTION') {
      const profile = connection || (await chrome.storage.local.get(loginKey))[loginKey];
      return {authenticated: Boolean(connection), origin: profile?.origin || '', username: profile?.username || ''};
    }
    if (!connection) throw Object.assign(new Error('请登录星轨运营中心。'), {status: 401});
    assertAccount(connection, message);
    if (message.type === 'OPERATIONS_OVERVIEW') return request(connection, 'overview');
    if (message.type === 'OPERATIONS_IGNORE') return request(connection, 'shops/ignore', {keys: message.keys, ignored: message.ignored});
    if (message.type === 'OPERATIONS_HEALTH') {
      const result = await request(connection, 'health', {enabled: message.enabled});
      if (result.healthEnabled) void (async () => {
        if (sender.tab?.id && isMerchant(sender.tab.url)) {
          const bound = await bindSeller(sender, message.contextEpoch);
          return collect(connection, bound);
        }
        return collectObserved(connection);
      })().catch(() => {});
      return result;
    }
    const bound = await bindSeller(sender, message.contextEpoch);
    if (message.type === 'OPERATIONS_CURRENT_SHOP') {
      const {bound: alreadyBound} = await request(connection, 'shops/status', {shop: bound.shop});
      await bound.assertPage();
      return {shop: bound.shop, alreadyBound};
    }
    if (message.type === 'OPERATIONS_BIND' || message.type === 'OPERATIONS_SYNC') {
      if (operationsShopKey(bound.shop) !== message.key || bound.shop.bindingKey !== message.bindingKey) {
        throw new Error('当前店铺已切换，请重新操作。');
      }
      await bound.assertCurrent();
      if (message.type === 'OPERATIONS_SYNC') return collect(connection, bound, {force: true});
      const result = await request(connection, 'shops/bind', {shop: bound.shop});
      await chrome.storage.session.set({[tabKey]: {id: sender.tab.id, url: bound.url, epoch: message.contextEpoch}});
      // The confirmed binding is part of the already requested manual sync.
      try {result.sync = await collect(connection, bound, {force: true});}
      catch (error) {result.sync = {error: error.message};}
      return result;
    }
    throw new Error('未知运营中心操作。');
  }

  chrome.alarms?.onAlarm?.addListener(alarm => {
    if (alarm.name !== alarmName) return;
    void (async () => {
      const connection = await storedSession();
      if (connection) await collectObserved(connection);
    })().catch(() => {});
  });
  chrome.runtime.onStartup?.addListener(() => {
    void storedSession().then(connection => {if (connection) return activateAlarm();}).catch(() => {});
  });
  return send;
}
