import {operationsSelection, renderOperationsOverview} from './operations-ui.js';
import {createUiAppearance} from './ui-appearance.js';

const host = document.querySelector('#workspace');
const status = document.querySelector('#status');
const login = document.querySelector('#login');
const loginError = document.querySelector('#login-error');
const session = document.querySelector('#session');
const retry = document.querySelector('#retry');
let data, view = {}, busy = false;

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
  host.hidden = session.hidden = true;
  status.textContent = '';
  login.reset();
  login.hidden = false;
  loginError.textContent = message;
}

function render() {
  host.innerHTML = renderOperationsOverview(data, view);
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
  busy = true;
  retry.hidden = true;
  status.classList.remove('error');
  loginError.textContent = '';
  const submit = login.querySelector('button');
  submit.disabled = true;
  for (const button of session.querySelectorAll('button')) button.disabled = true;
  host.setAttribute('aria-busy', 'true');
  try {
    if (action === 'logout') {
      status.textContent = '正在退出网页…';
      await request('logout', {});
      signedOut();
      return;
    }
    if (action === 'login') {
      submit.textContent = '正在登录…';
      const credentials = Object.fromEntries(new FormData(login));
      login.elements.password.value = '';
      await request('login', credentials);
      login.reset();
      login.hidden = true;
      session.hidden = false;
    }
    status.textContent = '正在读取店铺数据…';
    data = await request('overview');
    const form = host.querySelector('[data-ops-filter-form]');
    const draft = form && new FormData(form);
    session.hidden = false;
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
      status.classList.add('error');
      status.textContent = error.message + (action === 'logout' ? '尚未确认退出，请重试。' : data ? '仍显示上次读取的数据。' : '');
      retry.hidden = !session.hidden;
    }
  } finally {
    busy = false;
    host.removeAttribute('aria-busy');
    submit.textContent = '登录';
    submit.disabled = false;
    for (const button of session.querySelectorAll('button')) button.disabled = false;
  }
}

login.addEventListener('submit', event => {event.preventDefault(); void run('login');});
retry.addEventListener('click', () => run('refresh'));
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
