import {sendBackgroundMessage} from './background-message-retry.js';

// This switch belongs to the signed-in account, not to the nine local page tools.
let unmount;
export function mountOperationsSettings(host, {
  epoch, send = sendBackgroundMessage, changes = globalThis.chrome?.storage?.onChanged
} = {}) {
  unmount?.();
  unmount = null;
  if (!host) return;

  host.innerHTML = `<label class="settings-row">
    <span>店铺健康统计</span>
    <input type="checkbox" role="switch" aria-label="店铺健康统计" data-ops-health-switch
      aria-describedby="ops-settings-scope ops-settings-status" disabled>
  </label>
  <div class="ops-settings-note">
    <p id="ops-settings-scope">此设置对同一星轨账号的所有采集浏览器生效。开启后，已绑定且未忽略的店铺可同步违规和差评。</p>
    <p id="ops-settings-status" role="status"></p>
    <a href="app.html?view=operations" target="_blank" rel="noopener noreferrer" hidden>登录星轨账号</a>
    <button type="button" data-ops-settings-reload hidden>重新读取</button>
  </div>`;
  const toggle = host.querySelector('[data-ops-health-switch]');
  const status = host.querySelector('#ops-settings-status');
  const login = host.querySelector('a');
  const retry = host.querySelector('[data-ops-settings-reload]');
  let account = null, enabled = false, generation = 0;
  const current = id => id === generation && host.isConnected;
  const request = async (action, input = {}) => {
    const result = await send({type: 'OPERATIONS_' + action, contextEpoch: epoch, ...input});
    if (!result?.ok) throw Object.assign(new Error(result?.error || '运营中心未响应。'), {status: result?.status});
    return result.data;
  };
  function reset(message, offerLogin = false) {
    generation++;
    account = null;
    toggle.disabled = true;
    toggle.checked = false;
    login.hidden = !offerLogin;
    retry.hidden = false;
    status.textContent = message;
  }
  function display(data) {
    if (typeof data?.healthEnabled !== 'boolean') throw new Error('服务未返回统计开关状态。');
    enabled = data.healthEnabled;
    toggle.checked = enabled;
    toggle.disabled = false;
    status.textContent = account.accountUsername + ' · ' + (enabled ? '已开启' : '已关闭');
  }
  function failure(error, saving) {
    if (error.status === 401) return reset('登录已失效，请重新登录。', true);
    if (error.status === 409) return reset('星轨账号或服务地址已变更，请重新读取。');
    // A lost response does not prove whether the server changed the setting.
    toggle.checked = saving && enabled;
    toggle.disabled = true;
    retry.hidden = false;
    status.textContent = (saving ? '保存结果待核对，请重新读取。' : '未能读取开关状态。') + error.message;
  }
  async function load() {
    const id = ++generation;
    toggle.disabled = true;
    login.hidden = retry.hidden = true;
    status.textContent = '正在读取店铺健康统计设置…';
    try {
      const session = await request('CONNECTION');
      if (!current(id)) return;
      if (!session?.authenticated) return reset('请先在 TK 运营中心登录。', true);
      if (!session.origin || !session.username) throw new Error('缺少账号信息，请重新登录。');
      account = {accountOrigin: session.origin, accountUsername: session.username};
      const data = await request('OVERVIEW', account);
      if (current(id)) display(data);
    } catch (error) {
      if (current(id)) failure(error, false);
    }
  }
  async function save() {
    if (!account || toggle.disabled || !host.isConnected) return;
    const id = ++generation;
    toggle.disabled = true;
    status.textContent = '正在保存…';
    try {
      const data = await request('HEALTH', {...account, enabled: toggle.checked});
      if (current(id)) display(data);
    } catch (error) {
      if (current(id)) failure(error, true);
    }
  }
  function sessionChanged(updated, area) {
    if (area === 'local' && Object.hasOwn(updated, 'operationsAccountSession')) {
      reset('星轨登录状态已变化，请重新读取。');
    }
  }
  changes?.addListener(sessionChanged);
  toggle.addEventListener('change', save);
  retry.addEventListener('click', load);
  unmount = () => {
    generation++;
    changes?.removeListener(sessionChanged);
    toggle.removeEventListener('change', save);
    retry.removeEventListener('click', load);
  };
  return load();
}
