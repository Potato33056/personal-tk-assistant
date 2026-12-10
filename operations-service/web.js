import {operationsEscape as e, operationsSelection, renderOperationsOverview} from './operations-ui.js';

const host = document.querySelector('#workspace');
const status = document.querySelector('#status');
let data, view = {}, pairing = '';

async function request(route, input) {
  const result = await fetch('/api/v1/' + route, input === undefined ? {} : {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)
  });
  const value = await result.json();
  if (!result.ok) throw Object.assign(new Error(value.error), {status: result.status});
  return value;
}

function render() {
  if (!data) {
    host.innerHTML = '<form id="login"><label>星轨账号 <input name="username" autocomplete="username" required></label><label>密码 <input name="password" type="password" autocomplete="current-password" required></label><button>登录</button></form>';
    return;
  }
  host.innerHTML = `<section class="operations-controls"><button type="button" data-action="refresh">刷新</button>
    <button type="button" data-action="pair">生成设备配对码</button><button type="button" data-action="logout">退出</button>
    ${pairing ? `<label>设备配对码 <input readonly value="${e(pairing)}"></label> <small>10 分钟内可用</small>` : ''}</section>
    ${renderOperationsOverview(data, view)}
    <section><h2>已连接设备</h2>
    ${data.devices?.length ? `<ul>${data.devices.map(device => `<li>${e(device.label)} <button type="button" data-device="${e(device.id)}">撤销连接</button></li>`).join('')}</ul>` : '<p>尚未配对设备。</p>'}</section>`;
}

async function load() {
  try {data = await request('overview');}
  catch (error) {if (error.status !== 401) throw error; data = null;}
  render();
}

host.addEventListener('submit', async event => {
  if (event.target.id !== 'login') return;
  event.preventDefault();
  const button = event.target.querySelector('button');
  button.disabled = true;
  try {
    await request('login', Object.fromEntries(new FormData(event.target)));
    status.textContent = '';
    await load();
  } catch (error) {status.textContent = error.message;}
  finally {button.disabled = false;}
});

host.addEventListener('click', async event => {
  const button = event.target.closest('button[type=button]');
  if (!button) return;
  const next = operationsSelection(button, view);
  if (next) {view = next; render(); return;}
  button.disabled = true;
  try {
    status.textContent = '';
    if (button.dataset.action === 'pair') {pairing = (await request('pairings', {})).code; render();}
    if (button.dataset.action === 'refresh') await load();
    if (button.dataset.action === 'logout') {await request('logout', {}); pairing = ''; view = {}; await load();}
    if (button.dataset.device) {await request('devices/revoke', {id: button.dataset.device}); await load();}
  } catch (error) {status.textContent = error.message;}
  finally {button.disabled = false;}
});

load().catch(error => {status.textContent = error.message;});
