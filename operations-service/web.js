import {pages, pageUrl, pathFor, readView, websiteScope} from './web-filters.js';
import {renderWebsite} from './web-dashboard.js';
import {handleDetails} from './web-details.js';
import {demoShops} from './web-demo.js';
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
let data, scope, examples, showDemo = true, busy = false;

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
  if (data) history.replaceState(null,'',pathFor(scope.view.page));
  data = scope = examples = null;
  showDemo = true;
  host.replaceChildren();
  host.hidden = session.hidden = healthGuide.hidden = true;
  showPluginState('');
  status.textContent = '';
  login.reset();
  login.hidden = false;
  loginError.textContent = message;
}

function render() {
  const empty = !data.shops.length;
  const demo = empty && showDemo;
  const now = Date.now();
  if (demo && !examples) examples = demoShops(now);
  scope = websiteScope(demo ? examples : data.shops, readView(new URL(location.href)), now);
  document.title = pages[scope.view.page] + ' · 星轨 TK运营中心';
  host.innerHTML = renderWebsite(scope, {demo,empty});
  host.hidden = false;
}

function navigate(url, trigger) {
  const controls = [...host.querySelectorAll('a,button,input,select')].filter(node=>!node.closest('dialog'));
  const source = trigger?.closest('dialog') ? host.querySelector('[data-return]') : trigger;
  history.replaceState({top:window.scrollY, left:host.querySelector('.operations-scroll')?.scrollLeft || 0,
    focus:controls.indexOf(source)},'');
  history.pushState(null,'',url);
  render();
  const filter = trigger?.closest('[data-ops-filter-form]');
  const target = filter ? host.querySelector('[name=keyword]') : host.querySelector('.web-title h2');
  target?.focus({preventScroll:true});
  if (!filter) window.scrollTo(0,0);
}
history.scrollRestoration = 'manual';
window.addEventListener('popstate', event => {
  if (!data) return;
  render();
  const entry = event.state;
  const table = host.querySelector('.operations-scroll');
  if (table) table.scrollLeft = entry?.left || 0;
  host.querySelectorAll('a,button,input,select')[entry?.focus]?.focus({preventScroll:true});
  window.scrollTo(0,entry?.top || 0);
});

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
    const result = await request('overview');
    if (!Array.isArray(result?.shops) || typeof result.healthEnabled !== 'boolean') throw new Error('无法确认店铺列表，请刷新后重试。');
    const switched = data && Boolean(data.shops.length) !== Boolean(result.shops.length);
    if (switched) {
      // Do not carry example shop keys or filters into an actual account, or vice versa.
      history.replaceState(null,'',pathFor(scope.view.page));
      examples = null;
      showDemo = true;
    }
    data = result;
    const form = host.querySelector('[data-ops-filter-form]');
    const draft = form && new FormData(form);
    session.hidden = false;
    if (pluginReady() && pluginLogin.hidden) showPluginState('ready');
    healthGuide.hidden = data.healthEnabled !== false;
    render();
    const refreshed = host.querySelector('[data-ops-filter-form]');
    if (!switched && draft && refreshed) {
      for (const [key, value] of draft) {
        const field = refreshed.elements.namedItem(key);
        if (field && field.type !== 'checkbox' && (!field.options || [...field.options].some(option => option.value === value))) field.value = value;
      }
      if (refreshed.elements.unreplied) refreshed.elements.unreplied.checked = draft.has('unreplied');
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
  if (!data || !event.target.hasAttribute('data-ops-filter-form')) return;
  const fields = Object.fromEntries(new FormData(event.target));
  const {page, storeQuery, unreplied, storeKind} = scope.view;
  if (page === 'violations') Object.assign(fields,{storeQuery,unreplied,storeKind});
  if (fields.dueDays) fields.sort = 'deadline';
  navigate(pageUrl(page,fields),event.submitter);
});
host.addEventListener('click', event => {
  if (!data) return;
  const anchor = event.target.closest('a[href]');
  if (anchor && anchor.origin === location.origin && !anchor.target && !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    navigate(anchor.href,anchor);
    return;
  }
  const button = event.target.closest('button[type=button]');
  if (!button || button.disabled) return;
  const v = scope.view;
  if (button.hasAttribute('data-demo-refresh')) return void run('refresh');
  if (button.hasAttribute('data-demo-toggle') && !data.shops.length) {
    showDemo = !showDemo;
    history.replaceState(null,'',pathFor(v.page));
    render();
    host.querySelector('[data-demo-toggle]')?.focus();
    return;
  }
  if (button.hasAttribute('data-ops-reset')) return navigate(pathFor(v.page),button);
  if (button.matches('[data-page-prev],[data-page-next]')) {
    return navigate(pageUrl(v.page,{...v,index:v.index+(button.hasAttribute('data-page-next')?1:-1)}),button);
  }
  if (!button.closest('dialog')) {
    host.querySelector('[data-return]')?.removeAttribute('data-return');
    button.setAttribute('data-return','');
  }
  handleDetails(host,scope,button);
});

void run('initial');
