import {operationsSelection, renderOperationsOverview} from './operations-ui.js';
import {createUiAppearance} from './ui-appearance.js';

const host = document.querySelector('#workspace');
const status = document.querySelector('#status');
const login = document.querySelector('#login');
const loginError = document.querySelector('#login-error');
const session = document.querySelector('#session');
const retry = document.querySelector('#retry');
const healthGuide = document.querySelector('#health-guide');
const healthButton = healthGuide.querySelector('[data-action="enable-health"]');
const pluginLogin = document.querySelector('#plugin-login');
const pluginButton = pluginLogin.querySelector('[data-action="plugin-login"]');
const pluginStatus = document.querySelector('#plugin-login-status');
let data, view = {}, busy = false;

const fromPlugin = () => location.pathname === '/' && location.search === '?auth=login&from=tk-plugin' && !location.hash;
let pluginTimeout;
function showPluginState(state) {
  clearTimeout(pluginTimeout);
  pluginLogin.hidden = !state;
  pluginButton.hidden = state !== 'ready';
  pluginStatus.dataset.state = state;
  pluginStatus.textContent = ({
    ready: '使用当前网页账号登录此浏览器中的星轨插件。',
    pending: '正在等待星轨插件确认登录…',
    success: '星轨插件已登录。',
    error: '未确认插件登录。请回到星轨插件查看登录状态，如未登录，请从插件重新发起。'
  })[state] || '';
}

// The ready marker only controls the UI. The extension verifies the grant and document.
const pluginReady = () => fromPlugin() && document.documentElement.dataset.xingguiLoginReady === '1';
function onPluginReady() {
  if (!pluginReady() || session.hidden) return;
  if (pluginStatus.dataset.state === 'pending') document.dispatchEvent(new Event('xinggui:website-login'));
  else if (pluginLogin.hidden) showPluginState('ready');
}
function notifyPlugin() {
  if (!fromPlugin() || session.hidden) return;
  showPluginState('pending');
  pluginTimeout = setTimeout(() => showPluginState('error'), 30_000);
  onPluginReady();
}
if (fromPlugin()) {
  document.addEventListener('xinggui:login-ready', onPluginReady);
  login.querySelector('small').textContent = '登录后，此浏览器中的星轨插件将尝试使用同一账号登录。退出网页不影响插件同步。';
  pluginButton.addEventListener('click', () => {
    if (!busy && pluginStatus.dataset.state === 'ready') notifyPlugin();
  });
  for (const [event, state] of [['xinggui:login-ok', 'success'], ['xinggui:login-error', 'error']]) {
    document.addEventListener(event, () => {
      if (pluginStatus.dataset.state === 'pending') showPluginState(state);
    });
  }
}

if (createUiAppearance) {
  const controls = document.querySelector('#appearance');
  const warning = document.querySelector('#appearance-error');
  const sync = state => {
    for (const select of controls.querySelectorAll('select')) select.value = state[select.name];
  };
  const appearance = createUiAppearance({
    root: document.documentElement, onChange: sync,
    onError: (_, action) => {
      warning.textContent = action === 'save' ? '外观未保存，已恢复原设置。' : '无法读取外观设置，已使用默认外观。';
    }
  });
  appearance.ready.then(state => {sync(state); controls.hidden = false;});
  controls.addEventListener('change', ({target}) => {
    warning.textContent = '';
    void appearance.set({[target.name]: target.value});
  });
}

async function request(route, input) {
  let result, value;
  try {
    result = await fetch('/api/v1/' + route, input === undefined ? {} : {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)
    });
    value = await result.json();
  } catch {
    throw Object.assign(new Error('未收到运营中心的有效响应，请检查连接。'), {status: result?.status});
  }
  if (!result.ok) throw Object.assign(new Error(value.error || '运营中心请求失败。'), {status: result.status});
  return value;
}

function signedOut(message = '') {
  data = null;
  view = {};
  host.replaceChildren();
  host.hidden = session.hidden = healthGuide.hidden = true;
  showPluginState('');
  status.textContent = '';
  login.reset();
  login.hidden = false;
  loginError.textContent = message;
}

function render() {
  host.innerHTML = renderOperationsOverview(data, view, {healthGuide: true});
  host.hidden = false;
}

// Restore the list origin even if identical record IDs appear in different shops.
function showSelection(next, button) {
  const previous = view;
  const list = host.querySelector('.operations-scroll');
  const scrollLeft = list?.scrollLeft;
  view = next;
  render();
  let target;
  if (button.hasAttribute('data-ops-all') && previous.shop) {
    target = host.querySelector(`[data-ops-shop="${CSS.escape(previous.shop)}"]`);
  } else if (button.hasAttribute('data-ops-record')) {
    const {opsRecord, opsStore} = button.dataset;
    target = host.querySelector(`[data-ops-record="${CSS.escape(opsRecord)}"][data-ops-store="${CSS.escape(opsStore)}"]`);
    const scroller = host.querySelector('.operations-scroll');
    if (scroller) scroller.scrollLeft = scrollLeft || 0;
  } else if (button.hasAttribute('data-ops-tab')) {
    target = host.querySelector('[data-ops-tab][aria-pressed=true]');
  } else if (button.hasAttribute('data-ops-all') && previous.pending) {
    target = host.querySelector(`[data-ops-pending="${CSS.escape(previous.type)}"]`);
  }
  (target || host.querySelector('[data-ops-all], [data-ops-filter-form] input'))?.focus();
}

async function run(action) {
  if (busy) return;
  if (action === 'login' && login.hidden) return;
  if (action === 'enable-health' && (session.hidden || healthGuide.hidden || data?.healthEnabled !== false)) return;
  busy = true;
  retry.hidden = true;
  status.classList.remove('error');
  loginError.textContent = '';
  const submit = login.querySelector('button');
  submit.disabled = healthButton.disabled = pluginButton.disabled = true;
  for (const button of session.querySelectorAll('button')) button.disabled = true;
  host.setAttribute('aria-busy', 'true');
  try {
    if (action === 'logout') {
      status.textContent = '正在退出网页…';
      await request('logout', {});
      signedOut();
      return;
    }
    if (action === 'enable-health') {
      healthButton.textContent = '正在开启…';
      const result = await request('health', {enabled: true});
      if (result?.healthEnabled !== true) throw new Error('未确认健康统计已开启。');
      data.healthEnabled = true;
      healthGuide.hidden = true;
      status.textContent = '健康统计已开启。请在商家后台的星轨插件中绑定或同步店铺。';
      return;
    }
    if (action === 'login') {
      submit.textContent = '正在登录…';
      const credentials = Object.fromEntries(new FormData(login));
      login.elements.password.value = '';
      const result = await request('login', credentials);
      if (result?.ok !== true) throw new Error('未确认网页登录成功，请检查连接。');
      login.reset();
      login.hidden = true;
      session.hidden = false;
      notifyPlugin();
    }
    status.textContent = '正在读取店铺数据…';
    data = await request('overview');
    const form = host.querySelector('[data-ops-filter-form]');
    const draft = form && new FormData(form);
    session.hidden = false;
    if (pluginReady() && pluginLogin.hidden) showPluginState('ready');
    healthGuide.hidden = data.healthEnabled !== false;
    render();
    const refreshed = host.querySelector('[data-ops-filter-form]');
    if (draft && refreshed) {
      for (const [key, value] of draft) {
        const field = refreshed.elements.namedItem(key);
        if (field && (!field.options || [...field.options].some(option => option.value === value))) field.value = value;
      }
    }
    status.textContent = '';
  } catch (error) {
    if (!login.hidden) {
      loginError.textContent = error.message;
      login.elements.password.focus();
    } else if (error.status === 401) {
      signedOut(session.hidden || action === 'logout' ? '' : '网页登录已失效，请重新登录。');
    } else {
      healthGuide.hidden = true;
      status.classList.add('error');
      const hint = action === 'enable-health' ? '请刷新列表核对开关状态。' :
        action === 'logout' ? '尚未确认退出，请重试。' : data ? '仍显示上次读取的数据。' : '';
      status.textContent = error.message + hint;
      retry.hidden = !session.hidden;
    }
  } finally {
    busy = false;
    host.removeAttribute('aria-busy');
    submit.textContent = '登录';
    healthButton.textContent = '开启健康统计';
    submit.disabled = healthButton.disabled = pluginButton.disabled = false;
    for (const button of session.querySelectorAll('button')) button.disabled = false;
  }
}

login.addEventListener('submit', event => {event.preventDefault(); void run('login');});
retry.addEventListener('click', () => run('refresh'));
healthButton.addEventListener('click', () => run('enable-health'));
session.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) void run(button.dataset.action);
});
host.addEventListener('submit', event => {
  event.preventDefault();
  if (!event.target.hasAttribute('data-ops-filter-form')) return;
  const fields = new FormData(event.target);
  view = {keyword: String(fields.get('keyword') || '').trim(), region: fields.get('region'), status: fields.get('status')};
  render();
  host.querySelector('[data-ops-filter-form] input')?.focus();
});
host.addEventListener('click', event => {
  const button = event.target.closest('button[type=button]');
  if (!button) return;
  const next = operationsSelection(button, view);
  if (next) showSelection(next, button);
});

void run('initial');
