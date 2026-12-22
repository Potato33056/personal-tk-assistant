import {sendBackgroundMessage} from './background-message-retry.js';
import {UNCONFIRMED_BIND, UNCONFIRMED_HEALTH_SYNC, isLocalShop, localDepositNote, matchesOperationsBuild, normalizeOperationsOrigin, operationsShopKey, packagedOrigin, reloadOperations} from './operations-model.js';
import {operationsEscape as e, operationsSelection, renderOperationsOverview} from './operations-ui.js';

const syncStatus = {disabled: '请先开启店铺健康统计。', ignored: '当前店铺已忽略。', unbound: '当前店铺尚未授权，请重试。', interval: '当前店铺尚未到自动同步时间。'};
const syncItems = shop => isLocalShop(shop) ? '资金和经营指标' : '资金、保证金和经营指标';
const depositHint = shop => isLocalShop(shop) ? localDepositNote+'。' : '';
function syncMessage(result,shop) {
  if (!result) return UNCONFIRMED_HEALTH_SYNC;
  if (result.error) return result.error;
  if (result.skipped) return Object.hasOwn(syncStatus,result.skipped) ? syncStatus[result.skipped] : UNCONFIRMED_HEALTH_SYNC;
  if (result.saved === false) return '同步未保存，请刷新列表核对。';
  if (result.saved !== true) return UNCONFIRMED_HEALTH_SYNC;
  const count = result.recordCount;
  const counted = Number.isSafeInteger(count) && count >= 0 && !result.problems?.includes('违规记录');
  if (result.problems?.length) {
    const records = counted ? '违规记录 ' + count + ' 条。' : '';
    const hint = result.rateLimited ? '已触发限流，请稍后重试。' : '请查看最近同步状态。';
    return records + result.problems.join('、') + '本次未完整读取，' + hint;
  }
  const records=counted?'违规记录 '+count+' 条':'违规记录数量待核对';
  return '店铺健康数据已同步，'+records+'。'+depositHint(shop)+syncItems(shop)+'另行检查，请保持商家后台已登录。';
}

export async function openOperationsWebsite(page) {
  const path = page === 'products' ? '/tk/products' : '/tk';
  if (packagedOrigin) return chrome.tabs.create({url: normalizeOperationsOrigin(packagedOrigin) + path});
  const response = await sendBackgroundMessage({type: 'OPERATIONS_CONNECTION'});
  if (!response?.ok) throw new Error(response?.error || '暂时无法读取运营中心地址。');
  // Self-hosted installations have no shared public hostname until first setup.
  const url = response.data?.origin ? normalizeOperationsOrigin(response.data.origin) + path
    : chrome.runtime.getURL('app.html?view=account');
  await chrome.tabs.create({url});
}

function accountBindings(data, busy, pending) {
  const grants = data?.bindings || [];
  const current = grant => grant.bindingKey === data.currentBindingKey;
  const sites = new Map((data?.shops || []).map(shop => [shop.key, shop]));
  const active = grants.filter(g => !g.shelved).sort((a,b) => Number(current(b)) - Number(current(a)) || b.boundAt - a.boundAt);
  const shelved = grants.filter(g => g.shelved);
  const siteList = grant => grant.siteKeys.map(key => sites.get(key)).filter(Boolean);
  const names = grant => siteList(grant).map(shop => (shop.name || shop.sellerId) + ' · ' + shop.region).join('、') || grant.bindingKey;
  const date = value => Number.isFinite(value) ? new Date(value).toLocaleDateString('zh-CN') : '—';
  const rows = active.map(grant => {
    const canRemove = grant.canUnbind && grant.manageable && data.currentBindingKey && !busy;
    const note = !grant.manageable ? '站点归属待核对' : !grant.canUnbind ? '解绑待核实' : '';
    return `<li>
      <div><strong>${e(names(grant))}</strong>${current(grant) ? '<span>当前店铺</span>' : ''}
        <small>${grant.siteKeys.length ? '授权标识 ' + e(grant.bindingKey) + ' · ' : ''}绑定于 ${e(date(grant.boundAt))}${note ? ' · ' + note : ''}</small>
      </div>
      <button type="button" data-ops-action="unbind" data-grant="${e(grant.bindingKey)}" ${canRemove ? '' : 'disabled'}>解除绑定</button>
    </li>`;
  }).join('');
  const empty = !data ? (busy ? '正在核对授权状态…' : '未能读取店铺授权，请刷新列表。') : sites.size && !grants.length ? '服务未提供授权明细，原有站点数据仍可查看。'
    : shelved.length ? '暂无在用店铺。' : '尚未绑定店铺。请在商家后台同步当前店铺并确认绑定。';
  return `<section class="ops-panel ops-bindings">
    <div class="ops-section-head">
      <div class="ops-heading"><h2>已绑定店铺</h2>${grants.length ? `<span>${shelved.length ?
        '在用 ' + active.length + ' · 已搁置 ' + shelved.length : '共 ' + active.length + ' 个授权'}</span>` : ''}</div>
      <button type="button" data-ops-action="reload" ${busy ? 'disabled' : ''}>刷新列表</button>
    </div>
    ${shelved.length ? `<p class="ops-notice" role="note" aria-label="已搁置 ${shelved.length} 家店铺">${shelved.some(current) ? '当前店铺已搁置。' : ''}搁置后仍保留授权，暂停自动同步和待办提醒。可在「TK运营中心 → 店铺管理 → 已搁置」还原。</p>` : ''}
    ${rows ? `<ul>${rows}</ul>` : `<p class="ops-foot">${empty}</p>`}
    ${active.some(g => g.canUnbind) && !data.currentBindingKey ? '<p class="ops-foot">请从已登录的商家后台打开个人中心，核对当前店铺后再解绑。</p>' : ''}
    ${active.some(g => g.manageable && !g.canUnbind) ? '<p class="ops-foot">当前服务未开放部分授权的解绑。</p>' : ''}
    ${pending ? `<dialog data-ops-dialog aria-labelledby="ops-unbind-title">
      <h2 id="ops-unbind-title">确认解除绑定？</h2>
      <p>将从账号 <strong>${e(pending.username)}</strong> 解除以下模拟店铺的授权。</p>
      <p><strong>${e(names(pending))}</strong><small>授权标识 ${e(pending.bindingKey)}</small></p>
      ${siteList(pending).map(shop => `<small>${e(shop.region)} · 店铺 ID ${e(shop.sellerId)} · ${e(shop.origin)}</small>`).join('')}
      <p>此授权下的全部站点将停止同步，历史数据保留。可在原站点重新绑定后查看。</p>
      ${current(pending) ? '<p class="ops-notice">这是当前店铺。解绑成功后将退出此浏览器的星轨插件并清除当前店铺身份。</p>' : ''}
      <div class="operations-controls">
        <button type="button" data-ops-action="cancel" autofocus>取消</button>
        <button type="button" data-ops-action="confirm-unbind" ${busy ? 'disabled' : ''}>确认解绑</button>
      </div>
    </dialog>` : ''}
  </section>`;
}

let unmount;
export function mountOperationsWorkspace(host, {canRead, extension, epoch, health = false, accountCenter = false, onAccount = () => {}, onShared = () => {}}) {
  unmount?.();
  unmount = null;
  if (!host) return;
  if (!extension) {
    host.textContent = '请在星轨扩展中登录运营中心。';
    return;
  }
  let generation = 0, disposed = false, authorizing = false, waitingAccess = null;
  const active = () => !disposed && host.isConnected;
  let account, data, view = {}, message = '', busy = false;
  const uncertainIgnore=new Set();
  let confirmation = null, confirmLogout = false, showLogin = false, lastOrigin = '', lastUsername = '', isError = false;
  async function request(action, input = {}) {
    const start = generation;
    const uncertain = action === 'BIND' ? UNCONFIRMED_BIND : action === 'SYNC' ? UNCONFIRMED_HEALTH_SYNC : '';
    let result;
    try {result = await sendBackgroundMessage({type: 'OPERATIONS_' + action, contextEpoch: epoch, ...input});}
    catch (error) {
      // Chrome can close a channel after the worker has already received the request.
      if (!uncertain || !/message (?:port|channel) closed|signal timed out/i.test(error.message)) throw error;
      result = {ok:false,error:uncertain};
    }
    if (!active() || (start !== generation && action !== 'LOGIN' && action !== 'LOGOUT')) {
      throw Object.assign(new Error('登录状态已变化，请刷新后再试。'), {stale:true});
    }
    if (result?.ok !== true) throw Object.assign(new Error(result?.error || uncertain || '运营中心请求失败。'), {status: result?.status});
    return result.data;
  }
  const accountRequest = (action, input = {}) => request(action, {
    ...input, accountOrigin: account.origin, accountUsername: account.username
  });
  function clearView() {
    account = data = confirmation = null;
    uncertainIgnore.clear();
    confirmLogout = false;
    view = {};
    if (health && active()) onShared(null, {});
  }
  const loginForm = () => `<form data-ops-login class="ops-login">
    <label>运营中心地址<input name="origin" type="url" required ${packagedOrigin ? 'readonly' : ''} placeholder="https://…" value="${e(packagedOrigin || lastOrigin)}"></label>
    <label>星轨账号<input name="username" required autocomplete="username" placeholder="输入星轨账号" value="${e(lastUsername)}"></label>
    <label>密码<input name="password" type="password" required maxlength="256" autocomplete="current-password" placeholder="输入密码"></label>
    ${status()}
    <div class="operations-controls">
      ${health ? `<button type="button" data-ops-action="cancel" ${busy ? 'disabled' : ''}>取消</button>` : ''}
      <button type="submit" class="primary" ${busy ? 'disabled' : ''}>${!busy || waitingAccess?.website ? '登录' : waitingAccess ? '等待授权…' : '登录中…'}</button>
      ${accountCenter ? `<button type="button" data-ops-action="website" ${busy ? 'disabled' : ''}>${waitingAccess?.website ? '等待授权…' : '网站登录'}</button>` : ''}
    </div></form>`;
  const status = () => `<p data-ops-status role="status" class="${isError?'ops-error':''}">${e(message)}</p>`;
  const autoText=value=>value?'本浏览器自动检查 · '+value:'';
  const autoStatus=()=>`<p data-auto-status role="status" ${data?.autoStatus?'':'hidden'}>${e(autoText(data?.autoStatus))}</p>`;
  function render() {
    if (!active()) return;
    if (account?.reloadRequired) {
      host.textContent = reloadOperations;
      return;
    }
    if (health) {
      if (account?.authenticated && !isError && data?.healthEnabled === false) {
        const shield = size => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 2c3 2 5 3 9 3v6c0 5-3.5 8.5-9 11-5.5-2.5-9-6-9-11V5c4 0 6-1 9-3Z"/><path d="m8 12 2.5 2.5 5.5-6"/></svg>`;
        host.innerHTML = `<div class="operations-controls ops-sync">
          <strong>${e(account.username)}</strong>
          <button type="button" data-ops-action="reload" ${busy ? 'disabled' : ''}>刷新列表</button>
        </div>
        <section class="ops-health-enable" aria-labelledby="ops-health-enable-title">
          <span class="ops-health-shield">${shield(28)}</span>
          <div>
            <h2 id="ops-health-enable-title">店铺健康统计尚未开启</h2>
            <p>开启后，插件会统计绑定的店铺违规信息和健康分数，用于感知名下店铺健康状态。</p>
            <div class="ops-health-notes"><span>按账号保存</span><span>只统计已绑定店铺</span><span>关闭后停止后续记录</span></div>
          </div>
          <button type="button" class="primary" data-ops-action="enable" ${busy ? 'disabled' : ''}>${shield(15)}开启店铺健康统计</button>
        </section>${status()}`;
        return;
      }
      const unknown = account?.authenticated && data?.healthEnabled !== true;
      host.innerHTML = `<div class="operations-controls ops-sync">
        <div><strong>${account?.authenticated ? e(account.username) : '星轨账号未登录'}</strong>
        <small>${!account?.authenticated ? '登录后可将当前店铺的数据同步到运营中心。' :
          unknown ? '暂时无法读取健康统计状态，请刷新。' :
          canRead ? '首次同步需确认绑定。已绑定店铺会自动检查，手动同步仅针对当前店铺。' : '请在已登录的商家后台同步当前店铺。'}</small></div>
        ${unknown ? '<button type="button" data-ops-action="reload">刷新列表</button>' :
        data?.healthEnabled === true ? `<button type="button" class="primary" data-ops-action="sync" ${canRead && !busy ? '' : 'disabled'}>同步当前店铺</button>` :
        `<button type="button" class="primary" data-ops-action="enable" ${busy ? 'disabled' : ''}>登录星轨账号</button>`}
      </div>${!showLogin ? status() : ''}
      ${account?.authenticated ? autoStatus() : ''}
      ${showLogin ? `<dialog data-ops-dialog aria-labelledby="operations-login-title">
        <h2 id="operations-login-title">星轨账号登录</h2>${loginForm()}
      </dialog>` : ''}
      ${confirmation ? `<dialog data-ops-dialog aria-labelledby="operations-bind-title">
        <h2 id="operations-bind-title">${confirmation.rebind?'确认重新绑定店铺':'确认绑定店铺'}</h2>
        ${confirmation.rebind?`<p>恢复原授权下 ${e(confirmation.rebind.count)} 个站点及其历史记录，保留原忽略设置。</p>`:''}
        <p>绑定至 <strong>${e(account.username)}</strong>。${depositHint(confirmation)}先同步店铺健康数据（含违规和差评），再自动检查${syncItems(confirmation)}。</p>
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
          <li><strong>开启健康统计</strong><p>在运营中心网页的「健康与评价」开启，也可在插件配置中开启。</p></li>
          <li><strong>确认要同步的店铺</strong><p>在商家后台打开「扣分违规」或「差评管理」，点「同步当前店铺」并核对店名和站点。</p></li>
          <li><strong>查看多店数据</strong><p>从「店铺管理 → TK运营中心」打开网页，查看各店的同步时间、临期申诉和未回复差评。</p></li>
        </ol></aside></div>`;
      return;
    }
    if (accountCenter) {
      host.innerHTML = `<div class="ops-account-layout"><section class="ops-panel ops-profile">
        <h2>星轨账号</h2>
        <dl><dt>当前账号</dt><dd>${e(account.username)}</dd>
          <dt>运营中心地址</dt><dd>${e(account.origin)}</dd></dl>
        ${autoStatus()}
        ${status()}
        <div class="operations-controls">
          <button type="button" data-ops-action="logout" ${busy ? 'disabled' : ''}>退出登录</button>
        </div>
        ${confirmLogout ? `<dialog data-ops-dialog aria-labelledby="ops-signout-title">
          <h2 id="ops-signout-title">退出插件登录？</h2>
          <p>退出后，此浏览器会停止同步。网页和其他浏览器的登录不受影响。</p>
          <div class="operations-controls">
            <button type="button" data-ops-action="cancel" autofocus>取消</button>
            <button type="button" data-ops-action="confirm-logout">确认退出</button>
          </div></dialog>` : ''}
      </section>${accountBindings(data, busy, confirmation)}</div>`;
      host.querySelector('[data-ops-dialog]')?.showModal();
      return;
    }
    host.innerHTML = `<div class="operations-controls ops-account">
      <span>星轨账号　<strong>${e(account.username)}</strong></span>
      <a target="_blank" rel="noopener noreferrer" href="${e(account.origin)}/tk">在网页打开运营中心</a>
      <button type="button" data-ops-action="logout" ${busy ? 'disabled' : ''}>退出登录</button>
      <button type="button" data-ops-action="reload" ${busy ? 'disabled' : ''}>刷新列表</button>
    </div>
    ${status()}
    ${data ? renderOperationsOverview(data, view) : '<p class="ops-empty">暂未获取店铺数据，请刷新列表。</p>'}`;
  }
  function shareOverview() {
    if (!health || !active()) return;
    const current = account;
    // A failed read or a change of filters cannot resolve an ambiguous write.
    // Only a new account-scoped overview can replace the last saved state.
    for(const shop of data?.shops||[])if(typeof shop.ignored==='boolean')uncertainIgnore.delete(shop.key);
    const needsRefresh=key=>uncertainIgnore.has(key);
    const change = async (keys, ignored) => {
      if (!active() || !current?.authenticated || current !== account || busy || confirmation) throw new Error('店铺或登录状态已变化，请刷新列表。');
      const changing = Array.isArray(keys);
      if (changing) {
        const selected = new Set(keys);
        const targets = (data?.shops || []).filter(shop => selected.has(shop.key));
        if(keys.some(needsRefresh))throw new Error('所选店铺的忽略状态待核对，请先刷新列表。');
        // A mixed selection ignores every checked shop. Only an all-ignored set can be restored.
        if (!targets.length || targets.length !== keys.length || ignored !== targets.some(shop => !shop.ignored)) {
          throw new Error('店铺选择已失效，请刷新后重新勾选。');
        }
      }
      busy = true; message = ''; isError = false;
      let saved = false;
      try {
        if (changing) {
          const result=await accountRequest('IGNORE', {keys, ignored});
          if(result?.ok!==true)throw new Error('未收到忽略状态的保存回执。');
          saved = true;
        }
        await load();
        if (saved && current === account && data?.healthEnabled === true) {
          const confirmed = new Set(data.shops.filter(shop => shop.ignored === ignored).map(shop => shop.key));
          isError = !keys.every(key => confirmed.has(key));
          message = isError ? '店铺状态与提交结果不一致，请刷新列表核对。' :
            ignored ? '已忽略 ' + keys.length + ' 个店铺' : '已移除 ' + keys.length + ' 个店铺的忽略';
        }
      } catch (err) {
        if (!err.stale && (saved || err.status === 409)) {data = null; if (active()) onShared(null, {});}
        // Keep the warning beside the last list. A timeout does not tell us whether a write reached the server.
        if (!saved && !err.stale && current === account && data?.healthEnabled === true) {
          const timedOut=err.status===408||/^(?:signal timed out|the operation timed out)\.?$/i.test(err.message);
          if(changing&&(timedOut||!err.status||err.status>=500)){
            for(const key of keys)uncertainIgnore.add(key);
            throw new Error((timedOut?'请求超时，':'')+'无法确认店铺状态是否已更新。请先刷新列表核对，避免重复提交。');
          }
          if(!changing&&timedOut)throw new Error('刷新超时，当前显示上次获取的店铺数据。请稍后刷新列表。');
        }
        handleError(err);
        if (saved && !err.stale) {
          message = '已保存，列表未能刷新。请刷新列表核对。';
          throw new Error(message);
        }
        throw err;
      } finally {busy = false; render();}
    };
    onShared(data, {scope: current?.authenticated ? JSON.stringify([current.origin,current.username]) : '',
      ignore:change, needsRefresh, refresh:()=>change()});
  }
  async function load() {
    const next = await request('CONNECTION');
    if (!matchesOperationsBuild(next)) {
      clearView();
      account = {reloadRequired:true};
      return;
    }
    if (!next.authenticated || !account?.authenticated || next.origin !== account.origin || next.username !== account.username) {
      if (account || data) clearView();
      account = next;
    }
    lastOrigin = account.origin || lastOrigin;
    lastUsername = account.username || lastUsername;
    data = account.authenticated ? await accountRequest('OVERVIEW', health && canRead ? {includeCurrentShop:true} :
      accountCenter && canRead ? {includeCurrentBinding:true} : {}) : null;
    shareOverview();
  }
  const shopScope = shop => ({key: operationsShopKey(shop), bindingKey: shop.bindingKey});
  async function refreshAfterSync(result, shop, bound = false) {
    const previous = account;
    const detail = syncMessage(result,shop);
    const receipt = (bound ? '已绑定。' : '') + detail;
    isError = detail === UNCONFIRMED_HEALTH_SYNC || !!result?.error || result?.saved === false;
    message = receipt;
    render();
    try {
      await load();
      if (account !== previous) message = '';
    } catch (error) {
      if (error.stale || account !== previous || error.status === 401 || error.status === 409) throw error;
      // The sync has its own receipt. A failed list refresh must not invite a duplicate submission.
      isError = true;
      message = receipt + '　列表刷新失败，请重新打开页面核对。';
    }
  }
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
  async function doAction(action, button) {
    switch (action) {
      case 'reload': await load(); break;
      case 'unbind': {
        const grant = data?.bindings?.find(g => g.bindingKey === button.dataset.grant);
        if (!accountCenter || !grant?.canUnbind || !grant.manageable || grant.shelved || !data.currentBindingKey) break;
        confirmation = {...grant, username:account.username, unbindSession:data.unbindSession};
        break;
      }
      case 'confirm-unbind': {
        if (!accountCenter || !confirmation?.canUnbind) break;
        const {bindingKey, revision, unbindSession} = confirmation;
        const currentBindingKey = data.currentBindingKey;
        confirmation = data = null;
        render();
        let receipt;
        try {
          receipt = await accountRequest('UNBIND', {bindingKey, revision, currentBindingKey, unbindSession});
          if (!receipt?.unbound) throw new Error();
        } catch (error) {
          if (error.stale || error.status && error.status !== 408 && error.status < 500) throw error;
          throw new Error('解绑结果待核对，请先刷新列表，避免重复提交。');
        }
        if (receipt.signedOut) {clearView(); break;}
        if (receipt.accountChanged) break;
        try {await load();}
        catch (error) {
          if (error.stale || error.status === 401) throw error;
          throw new Error('已解除绑定，列表刷新失败。请刷新列表核对。');
        }
        if (receipt.logoutUnconfirmed) throw new Error('已解除绑定，未确认插件退出。请核对当前店铺和登录状态。');
        if (data?.bindings?.some(g => g.bindingKey === bindingKey)) throw new Error('授权仍在列表中，请刷新核对。');
        message = '已解除绑定。';
        break;
      }
      case 'logout':
        if (accountCenter) {confirmLogout = true; break;}
        await accountRequest('LOGOUT'); clearView(); break;
      case 'confirm-logout':
        if (!confirmLogout) break;
        confirmLogout = false;
        render();
        await accountRequest('LOGOUT'); clearView(); break;
      case 'sync': {
        const {shop, alreadyBound,rebind} = await accountRequest('CURRENT_SHOP');
        if (!active()) return;
        if (!alreadyBound) {confirmation = {...shop,rebind}; break;}
        const result = await accountRequest('SYNC', shopScope(shop));
        await refreshAfterSync(result,shop);
        break;
      }
      case 'cancel': confirmation = null; showLogin = confirmLogout = false; break;
      case 'bind': {
        const pendingShop = confirmation;
        confirmation = null;
        render();
        const scope = shopScope(pendingShop);
        if(pendingShop.rebind)scope.rebindTicket=pendingShop.rebind.ticket;
        const result = await accountRequest('BIND', scope);
        if (result?.shop?.key !== scope.key) throw new Error(UNCONFIRMED_BIND);
        await refreshAfterSync(result.sync, pendingShop, true);
        break;
      }
      case 'enable': {
        const expected = account;
        try {
          // Recheck this account without binding or reading a merchant shop.
          await load();
          if (!account?.authenticated) {onAccount(); break;}
          if (account !== expected || data?.healthEnabled !== false) break;
          const result = await accountRequest('HEALTH', {enabled: true});
          if (result?.healthEnabled !== true) throw new Error('开启失败，请稍后重试');
          data = null;
          await load();
          if (account === expected && data?.healthEnabled === true) message = '已开启店铺健康统计';
        } catch (error) {
          // A 401 can remove the stored session before the background reply arrives.
          if (error.stale && active() && !account && !(await request('CONNECTION'))?.authenticated) onAccount();
          throw error;
        }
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
    await startLogin(event.target, false);
  });
  // The browser owns the permission prompt. A new session or a closed
  // workspace invalidates the attempt even if that prompt resolves later.
  function discardAccess() {
    if (!waitingAccess) return;
    waitingAccess.discarded = true;
    waitingAccess.password = '';
    waitingAccess = null;
    busy = false;
  }
  async function startLogin(form, website) {
    lastOrigin = form.elements.origin.value;
    lastUsername = form.elements.username.value;
    const username = lastUsername;
    const attempt = {website, password: website ? '' : form.elements.password.value};
    form.elements.password.value = '';
    waitingAccess = attempt;
    busy = true;
    isError = false;
    message = website ? '请在浏览器中确认访问权限，允许后将打开网站登录页。' :
      '请在浏览器中确认访问权限，允许后才会提交登录信息。';
    render();
    try {
      const origin = normalizeOperationsOrigin(lastOrigin);
      const allowed = await chrome.permissions.request({origins: [origin + '/*']});
      if (attempt.discarded || !active()) return;
      waitingAccess = null;
      if (!allowed) throw new Error('运营中心访问权限未授予。');
      if (website) {
        await request('OPEN_LOGIN', {origin});
        message = '请在新打开的网页完成登录，成功后插件会自动登录。';
        return;
      }
      message = '';
      render();
      authorizing = true;
      try {await request('LOGIN', {origin, username, password:attempt.password, onlyWhenSignedOut:true});}
      finally {authorizing = false;}
      if (showLogin) message = '已登录，请重试同步。';
      showLogin = false;
      await load();
    } catch (error) {
      if (attempt.discarded || !active()) return;
      handleError(error);
      if (error.status === 409) await load().catch(handleError);
    } finally {
      attempt.password = '';
      if (!attempt.discarded) {waitingAccess = null; busy = false; render();}
    }
  }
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
    if (action === 'website') {
      if (!button.form.elements.origin.reportValidity()) return;
      return startLogin(button.form, true);
    }
    busy = true; message = ''; isError = false; render();
    try {await doAction(action, button);}
    catch (error) {
      handleError(error, action);
      if (error.status === 409) await load().catch(handleError);
    }
    finally {busy = false; render();}
  });
  host.addEventListener('cancel', event => {
    if (!event.target.hasAttribute('data-ops-dialog')) return;
    event.preventDefault();
    if (!busy) {confirmation = null; showLogin = confirmLogout = false; message = ''; render();}
  }, {capture: true});
  // Revoke the old in-memory list (including export and binding controls) immediately across tabs.
  const changes = globalThis.chrome?.storage?.onChanged;
  function onSessionChange(update, area) {
    if(area==='session' && active() && (health||accountCenter) && account?.authenticated && update.operationsAutoStatus){
      const next=update.operationsAutoStatus.newValue;
      const message=next?.account===JSON.stringify([account.origin,account.username])?next.message:'';
      if(data)data.autoStatus=message;
      const note=host.querySelector('[data-auto-status]');
      if(note){note.textContent=autoText(message);note.hidden=!message;}
      return;
    }
    if (area !== 'local' || !Object.hasOwn(update, 'operationsAccountSession') || !active()) return;
    discardAccess();
    generation++;
    clearView();
    showLogin = false;
    message = '';
    isError = false;
    render();
    if (update.operationsAccountSession.newValue && !authorizing) void load().catch(handleError).finally(render);
  }
  changes?.addListener(onSessionChange);
  unmount = () => {disposed = true; discardAccess(); generation++; changes?.removeListener(onSessionChange);};
  host.innerHTML = '<p role="status">正在核对星轨登录状态…</p>';
  void load().catch(handleError).finally(render);
}
