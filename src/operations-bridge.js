import {HEALTH_SYNC_INTERVAL, operationsShopKey, operationsSnapshot} from './operations-model.js';

const deviceKey = 'operationsDevice';
const tabKey = 'operationsSellerTab';
const alarmName = 'operations-health-sync';
const pending = new Map();

function normalizeOrigin(value) {
  const address = new URL(value);
  const localhost = ['127.0.0.1', 'localhost'].includes(address.hostname);
  if (address.username || address.password || address.pathname !== '/' || address.search || address.hash ||
      (address.protocol !== 'https:' && !(address.protocol === 'http:' && localhost))) {
    throw new Error('请输入星轨运营中心的 HTTPS 地址。');
  }
  return address.origin;
}

async function operationsRequest(connection, route, input) {
  const result = await fetch(connection.origin + '/api/v1/device/' + route, {
    ...(input === undefined ? {} : {method: 'POST', body: JSON.stringify(input)}),
    headers: {'Content-Type': 'application/json', ...(connection.credential ? {Authorization: 'Bearer ' + connection.credential} : {})},
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  const response = await result.json();
  if (!result.ok) throw new Error(response.error || '星轨运营中心请求失败。');
  return response;
}

export function createOperationsBridge({chrome, bindSeller, readHealth, isMerchant}) {
  const storedDevice = async () => (await chrome.storage.local.get(deviceKey))[deviceKey];
  const activateAlarm = () => chrome.alarms.create(alarmName, {periodInMinutes: HEALTH_SYNC_INTERVAL / 60000});
  const appUrl = new URL(chrome.runtime.getURL('app.html'));
  const fromApp = sender => {
    try {const url = new URL(sender.url);return url.protocol === appUrl.protocol && url.host === appUrl.host && url.pathname === appUrl.pathname;}
    catch {return false;}
  };

  async function collect(connection, bound, {force = false} = {}) {
    const key = operationsShopKey(bound.shop);
    const sharedKey = JSON.stringify([connection.origin, connection.id, key]);
    const active = pending.get(sharedKey);
    if (active) return active;
    const work = (async () => {
      await bound.assertCurrent();
      const start = await operationsRequest(connection, 'sync/start', {shop: bound.shop, force});
      if (start.skipped) return start;
      const {sequence} = start;
      let snapshot;
      try {
        const result = await readHealth(bound, {expected: bound.shop});
        await bound.assertCurrent();
        snapshot = operationsSnapshot(result);
      } catch (error) {
        const detail = {error: error.message};
        await operationsRequest(connection, 'sync/finish', {key, sequence,
          snapshot: {violations: detail, reviews: detail, score: detail, stats: detail}}).catch(() => {});
        throw error;
      }
      const result = await operationsRequest(connection, 'sync/finish', {key, sequence, snapshot});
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

  async function send(message, sender) {
    if (message.type === 'OPERATIONS_AUTO') {
      if (sender.frameId !== 0 || !sender.tab?.id || !isMerchant(sender.url)) return {skipped: 'page'};
      const connection = await storedDevice();
      if (!connection) return {skipped: 'device'};
      const tab = {id: sender.tab.id, url: sender.url, epoch: message.contextEpoch};
      await chrome.storage.session.set({[tabKey]: tab});
      const bound = await bindSeller(sender, tab.epoch);
      return collect(connection, bound);
    }
    if (!fromApp(sender)) throw new Error('请在星轨工作台操作。');
    if (message.type === 'OPERATIONS_PAIR') {
      const origin = normalizeOrigin(message.origin);
      const allowed = await chrome.permissions.contains({origins: [origin + '/*']});
      if (!allowed) throw new Error('请授予星轨运营中心访问权限。');
      const result = await operationsRequest({origin}, 'claim', {label: message.label, code: message.code});
      const connection = {origin, ...result};
      await chrome.storage.local.set({[deviceKey]: connection});
      await chrome.storage.session.remove(tabKey);
      activateAlarm();
      return {origin, label: result.label};
    }
    const connection = await storedDevice();
    if (message.type === 'OPERATIONS_CONNECTION') return connection ? {origin: connection.origin, label: connection.label} : null;
    if (message.type === 'OPERATIONS_DISCONNECT') {
      if (connection) await operationsRequest(connection, 'disconnect', {}).catch(() => {});
      await chrome.storage.local.remove(deviceKey);
      await chrome.storage.session.remove(tabKey);
      await chrome.alarms.clear(alarmName);
      return null;
    }
    if (!connection) throw new Error('请先配对当前浏览器。');
    if (message.type === 'OPERATIONS_OVERVIEW') return operationsRequest(connection, 'overview');
    if (message.type === 'OPERATIONS_IGNORE') return operationsRequest(connection, 'shops/ignore', {keys: message.keys, ignored: message.ignored});
    if (message.type === 'OPERATIONS_HEALTH') {
      const result = await operationsRequest(connection, 'health', {enabled: message.enabled});
      if (result.healthEnabled && sender.tab?.id && isMerchant(sender.tab.url)) {
        const bound = await bindSeller(sender, message.contextEpoch);
        await collect(connection, bound);
      }
      return result;
    }
    const bound = await bindSeller(sender, message.contextEpoch);
    if (message.type === 'OPERATIONS_CURRENT_SHOP') return bound.shop;
    if (message.type === 'OPERATIONS_BIND') {
      if (operationsShopKey(bound.shop) !== message.key) throw new Error('当前店铺已切换，请重新确认。');
      await bound.assertCurrent();
      const result = await operationsRequest(connection, 'shops/bind', {shop: bound.shop});
      await chrome.storage.session.set({[tabKey]: {id: sender.tab.id, url: bound.url, epoch: message.contextEpoch}});
      try {result.sync = await collect(connection, bound);}
      catch (error) {result.sync = {error: error.message};}
      return result;
    }
    if (message.type === 'OPERATIONS_SYNC') return collect(connection, bound, {force: true});
    throw new Error('未知运营中心操作。');
  }

  chrome.alarms?.onAlarm?.addListener(alarm => {
    if (alarm.name !== alarmName) return;
    void (async () => {
      const connection = await storedDevice();
      const tab = (await chrome.storage.session.get(tabKey))[tabKey];
      if (!connection || !tab || (await chrome.tabs.get(tab.id)).url !== tab.url) return;
      const bound = await bindSeller({tab: {id: tab.id}}, tab.epoch);
      await collect(connection, bound);
    })().catch(() => {});
  });
  chrome.runtime.onStartup?.addListener(() => {
    void storedDevice().then(connection => {if (connection) activateAlarm();}).catch(() => {});
  });
  return send;
}
