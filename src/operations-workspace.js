import {sendBackgroundMessage} from './background-message-retry.js';
import {normalizeOperationsOrigin, operationsShopKey} from './operations-model.js';
import {operationsEscape as e, operationsSelection, renderOperationsOverview} from './operations-ui.js';

const syncStatus = {disabled: '请先开启店铺健康统计。', ignored: '当前店铺已忽略。', unbound: '当前店铺尚未授权，请重试。', interval: '当前店铺尚未到自动同步时间。'};
function syncMessage(result = {}) {
  if (result.error) return result.error;
  if (result.skipped) return syncStatus[result.skipped] || '';
  if (!result.saved) return '同步未保存，请刷新列表核对。';
  return result.problems?.length ? result.problems.join('、') + '本次未完整读取，请查看最近同步状态。' : '已同步当前店铺。';
}

let unmount;
export function mountOperationsWorkspace(host, {canRead, extension, epoch, health = false, onAccount = () => {}, onShared = () => {}}) {
  unmount?.();
  unmount = null;
  if (!host) return;
  if (!extension) {
    host.textContent = '请在星轨扩展中登录运营中心。';
    return;
  }
  let generation = 0, disposed = false, authorizing = false;
  const active = () => !disposed && host.isConnected;
  let account, data, view = {}, message = '', busy = false;
  let confirmation = null, showLogin = false, lastOrigin = '', lastUsername = '', isError = false;
  async function request(action, input = {}) {
    const start = generation;
    const result = await sendBackgroundMessage({type: 'OPERATIONS_' + action, contextEpoch: epoch, ...input});
    if (!active() || (start !== generation && action !== 'LOGIN' && action !== 'LOGOUT')) {
      throw Object.assign(new Error('登录状态已变化，请刷新后再试。'), {stale:true});
    }
    if (!result?.ok) throw Object.assign(new Error(result?.error || '运营中心请求失败。'), {status: result?.status});
    return result.data;
  }
  const accountRequest = (action, input = {}) => request(action, {
    ...input, accountOrigin: account.origin, accountUsername: account.username
  });
  function clearView() {
    account = data = confirmation = null;
    view = {};
    if (health && active()) onShared(null, {});
  }
  const loginForm = () => `<form data-ops-login class="ops-login">
    <label>运营中心地址<input name="origin" type="url" required placeholder="https://…" value="${e(lastOrigin)}"></label>
    <label>星轨账号<input name="username" required autocomplete="username" placeholder="输入星轨账号" value="${e(lastUsername)}"></label>
    <label>密码<input name="password" type="password" required maxlength="256" autocomplete="current-password" placeholder="输入密码"></label>
    ${status()}
    <div class="operations-controls">
      ${health ? `<button type="button" data-ops-action="cancel" ${busy ? 'disabled' : ''}>取消</button>` : ''}
      <button type="submit" class="primary" ${busy ? 'disabled' : ''}>${busy?'登录中…':'登录'}</button>
    </div></form>`;
  const status = () => `<p data-ops-status role="status" class="${isError?'ops-error':''}">${e(message)}</p>`;
  function render() {
    if (!active()) return;
    if (health) {
      host.innerHTML = `<div class="operations-controls ops-sync">
        <div><strong>${account?.authenticated ? e(account.username) : '星轨账号未登录'}</strong>
        <small>${!account?.authenticated ? '登录后可将当前店铺的数据同步到运营中心。' :
          !data ? '暂时无法读取健康统计状态，请刷新。' : !data.healthEnabled ? '开启后，已绑定的店铺可自动同步违规和差评。' :
          canRead ? '仅同步当前商家后台的店铺，首次同步需确认绑定。' : '请在已登录的商家后台同步当前店铺。'}</small></div>
        ${account?.authenticated && !data ? '<button type="button" data-ops-action="reload">刷新列表</button>' :
        data?.healthEnabled ? `<button type="button" class="primary" data-ops-action="sync" ${canRead && !busy ? '' : 'disabled'}>同步当前店铺</button>` :
        `<button type="button" class="primary" data-ops-action="enable" ${busy ? 'disabled' : ''}>${account?.authenticated ? '开启店铺健康统计' : '登录星轨账号'}</button>`}
      </div>${!showLogin ? status() : ''}
      ${showLogin ? `<dialog data-ops-dialog aria-labelledby="operations-login-title">
        <h2 id="operations-login-title">星轨账号登录</h2>${loginForm()}
      </dialog>` : ''}
      ${confirmation ? `<dialog data-ops-dialog aria-labelledby="operations-bind-title">
        <h2 id="operations-bind-title">确认绑定店铺</h2>
        <p>绑定至 <strong>${e(account.username)}</strong>，并同步该店的违规和差评。</p>
        <dl><dt>当前店铺</dt><dd>${e(confirmation.name || confirmation.sellerId)}</dd>
          <dt>店铺 ID</dt><dd>${e(confirmation.sellerId)}</dd><dt>站点</dt><dd>${e(confirmation.region)}</dd></dl>
        <div class="operations-controls">
          <button type="button" class="primary" data-ops-action="bind" ${busy ? 'disabled' : ''}>确认绑定</button>
          <button type="button" data-ops-action="cancel" ${busy ? 'disabled' : ''}>取消</button>
        </div>
      </dialog>` : ''}`;
      host.querySelector('[data-ops-dialog]')?.showModal();
      return;
    }
    if (!account?.authenticated) {
      host.innerHTML = `<div class="ops-welcome ops-panel">
        <div><h2>登录星轨账号</h2><p>所有采集浏览器使用同一地址和账号。</p>${loginForm()}</div>
        <aside><h2>首次使用</h2><ol>
          <li><strong>登录并开启健康统计</strong><p>在商家后台进入「扣分违规」或「差评管理」。</p></li>
          <li><strong>确认要同步的店铺</strong><p>点击「同步当前店铺」，核对店名和站点后确认绑定。</p></li>
          <li><strong>回到这里查看多店数据</strong><p>刷新列表，查看各店的同步时间、临期申诉和未回复差评。</p></li>
        </ol></aside></div>`;
      return;
    }
    host.innerHTML = `<div class="operations-controls ops-account">
      <span>星轨账号　<strong>${e(account.username)}</strong></span>
      <a target="_blank" rel="noopener noreferrer" href="${e(account.origin)}">在网页打开运营中心</a>
      <button type="button" data-ops-action="logout" ${busy ? 'disabled' : ''}>退出登录</button>
      <button type="button" data-ops-action="reload" ${busy ? 'disabled' : ''}>刷新列表</button>
    </div>
    ${status()}
    ${data ? renderOperationsOverview(data, view) : '<p class="ops-empty">暂未获取店铺数据，请刷新列表。</p>'}`;
  }
  function shareOverview() {
    if (!health || !active()) return;
    const current = account;
    const change = async (keys, ignored) => {
      if (!active() || !current?.authenticated || current !== account || busy || confirmation) throw new Error('店铺或登录状态已变化，请刷新列表。');
      const changing = Array.isArray(keys);
      if (changing && (!keys.length || typeof ignored !== 'boolean' ||
          keys.some(key => !data?.shops.some(s => s.key === key && s.ignored !== ignored)))) {
        throw new Error('店铺选择已失效，请刷新后重新勾选。');
      }
      busy = true;
      let saved = false;
      try {
        if (changing) {
          await accountRequest('IGNORE', {keys, ignored});
          saved = true;
        }
        await load();
      } catch (err) {
        if (!err.stale && (saved || err.status === 409)) {data = null; if (active()) onShared(null, {});}
        handleError(err);
        if (saved && !err.stale) {
          message = '已保存，列表未能刷新。请刷新列表核对。';
          throw new Error(message);
        }
        throw err;
      } finally {busy = false; render();}
    };
    onShared(data, {scope: current?.authenticated ? JSON.stringify([current.origin,current.username]) : '',
      ignore:change, refresh:()=>change()});
  }
  async function load() {
    const next = await request('CONNECTION');
    if (!next.authenticated || !account?.authenticated || next.origin !== account.origin || next.username !== account.username) {
      if (account || data) clearView();
      account = next;
    }
    lastOrigin = account.origin || lastOrigin;
    lastUsername = account.username || lastUsername;
    data = account.authenticated ? await accountRequest('OVERVIEW') : null;
    shareOverview();
  }
  const shopScope = shop => ({key: operationsShopKey(shop), bindingKey: shop.bindingKey});
  function handleError(error, action) {
    if (error.stale) return;
    isError = true;
    message = error.message === 'Failed to fetch' ? '无法连接运营中心，请检查服务地址和网络。' : error.message;
    if (error.status !== 401) return;
    clearView();
    if (health && (action === 'sync' || action === 'bind')) {
      showLogin = true;
      message = '请先登录后重试。';
    }
    if (health && action === 'enable') onAccount();
  }
  async function doAction(action) {
    switch (action) {
      case 'reload': await load(); break;
      case 'logout': await accountRequest('LOGOUT'); clearView(); break;
      case 'sync': {
        const {shop, alreadyBound} = await accountRequest('CURRENT_SHOP');
        if (!active()) return;
        if (!alreadyBound) {confirmation = shop; break;}
        const result = await accountRequest('SYNC', shopScope(shop));
        message = syncMessage(result);
        await load();
        break;
      }
      case 'cancel': confirmation = null; showLogin = false; break;
      case 'bind': {
        const pendingShop = confirmation;
        confirmation = null;
        render();
        const result = await accountRequest('BIND', shopScope(pendingShop));
        message = '已绑定。' + syncMessage(result.sync);
        await load();
        break;
      }
      case 'enable': {
        if (!account?.authenticated) {
          await load();
          if (!account?.authenticated) onAccount();
          break;
        }
        await accountRequest('HEALTH', {enabled: true});
        message = '已开启店铺健康统计。';
        await load();
        break;
      }
    }
  }
  host.addEventListener('submit', async event => {
    if (event.target.hasAttribute('data-ops-filter-form')) {
      event.preventDefault();
      if (!busy) {
        view = Object.fromEntries(new FormData(event.target));
        view.keyword = view.keyword.trim();
        render();
        host.querySelector('[data-ops-filter-form] input')?.focus();
      }
      return;
    }
    if (!event.target.hasAttribute('data-ops-login')) return;
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.target));
    lastOrigin = fields.origin;
    lastUsername = fields.username;
    event.target.elements.password.value = '';
    busy = true; message = ''; isError = false; render();
    try {
      const origin = normalizeOperationsOrigin(fields.origin);
      if (!await chrome.permissions.request({origins: [origin + '/*']})) throw new Error('运营中心访问权限未授予。');
      if (!active()) return;
      authorizing = true;
      try {await request('LOGIN', {origin, username: fields.username, password: fields.password});}
      finally {authorizing = false;}
      if (showLogin) message = '已登录，请重试同步。';
      showLogin = false;
      await load();
    } catch (error) {handleError(error);}
    finally {busy = false; render();}
  });
  host.addEventListener('click', async event => {
    const button = event.target.closest('button[type=button]');
    if (!button || busy) return;
    const next = operationsSelection(button, view);
    if (next) {
      const previous = view;
      const left = host.querySelector('.operations-scroll')?.scrollLeft || 0;
      view = next;
      render();
      let target;
      if (button.hasAttribute('data-ops-all') && previous.shop) {
        target = host.querySelector(`[data-ops-shop="${CSS.escape(previous.shop)}"]`);
      } else if (button.dataset.opsRecord) {
        target = host.querySelector(`[data-ops-record="${CSS.escape(button.dataset.opsRecord)}"][data-ops-store="${CSS.escape(button.dataset.opsStore)}"]`);
        const table = host.querySelector('.operations-scroll');
        if (table) table.scrollLeft = left;
      } else if (button.dataset.opsTab) {
        target = host.querySelector('[data-ops-tab][aria-pressed=true]');
      } else if (previous.pending && button.hasAttribute('data-ops-all')) {
        target = host.querySelector(`[data-ops-pending="${previous.type}"]`);
      }
      (target || host.querySelector('[data-ops-all], [data-ops-filter-form] input'))?.focus();
      return;
    }
    const action = button.dataset.opsAction;
    if (!action) return;
    busy = true; message = ''; isError = false; render();
    try {await doAction(action);}
    catch (error) {
      handleError(error, action);
      if (error.status === 409) await load().catch(handleError);
    }
    finally {busy = false; render();}
  });
  host.addEventListener('cancel', event => {
    if (!event.target.hasAttribute('data-ops-dialog')) return;
    event.preventDefault();
    if (!busy) {confirmation = null; showLogin = false; message = ''; render();}
  }, {capture: true});
  // Revoke the old in-memory list (including export and binding controls) immediately across tabs.
  const changes = globalThis.chrome?.storage?.onChanged;
  function onSessionChange(update, area) {
    if (area !== 'local' || !Object.hasOwn(update, 'operationsAccountSession') || !active()) return;
    generation++;
    clearView();
    showLogin = false;
    message = '';
    isError = false;
    render();
    if (update.operationsAccountSession.newValue && !authorizing) void load().catch(handleError).finally(render);
  }
  changes?.addListener(onSessionChange);
  unmount = () => {disposed = true; generation++; changes?.removeListener(onSessionChange);};
  host.innerHTML = '<p role="status">正在核对星轨登录状态…</p>';
  void load().catch(handleError).finally(render);
}
