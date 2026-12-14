import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

if (process.platform !== 'win32' || !path.isAbsolute(process.argv[2] || '')) {
  throw new Error('用法：在 Windows 运行 node oneclick-smoke.mjs <已解压验收包的绝对路径>。');
}

const bundle = path.resolve(process.argv[2]);
const launcher = path.join(bundle, '启动星轨运营中心验收.cmd');
const reports = fileURLToPath(new URL('../../reports/', import.meta.url));
await fs.mkdir(reports, {recursive: true});
const directory = await fs.mkdtemp(path.join(reports, 'operations-oneclick-'));
const dataRoot = path.join(directory, '临时 验收 数据');
const caFile = path.join(dataRoot, 'acceptance', 'tls', 'operations-ca.pem');
const windows = process.env.SystemRoot || 'C:\\Windows';
const system32 = path.join(windows, 'System32');
const fixtureAccount = {username: 'offline-oneclick-fixture', password: randomBytes(24).toString('base64url')};
const fixtureShop = {sellerId: '9007199254740993998', bindingKey: '9007199254740994001US',
  region: 'US', origin: 'https://seller-us.tiktok.com', name: '一键部署模拟店'};
const report = {passed: false, loopbackOnly: true, realStores: false, bundle, checks: []};
const execute = promisify(execFile);
const launched = [];

const portProbe = net.createServer();
portProbe.listen(0, '127.0.0.1');
await once(portProbe, 'listening');
const {port} = portProbe.address();
await new Promise((resolve, reject) => portProbe.close(error => error ? reject(error) : resolve()));
const origin = 'https://127.0.0.1:' + port;

function request(route, ca, {body, cookie, credential} = {}) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const headers = payload === undefined ? {} : {'Content-Type': 'application/json', Origin: origin};
  if (cookie) headers.Cookie = cookie;
  if (credential) headers.Authorization = 'Bearer ' + credential;
  return new Promise((resolve, reject) => {
    const req = https.request(origin + route, {ca, headers, rejectUnauthorized: true, agent: false,
      method: payload === undefined ? 'GET' : 'POST'}, async res => {
      try {
        const certificate = res.socket.getPeerX509Certificate().fingerprint256;
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        resolve({status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString()),
          cookie: res.headers['set-cookie']?.[0], certificate});
      } catch (error) {
        reject(error);
      }
    });
    req.setTimeout(2000, () => req.destroy(new Error('本机 HTTPS 请求超时。')));
    req.once('error', reject);
    req.end(payload);
  });
}

async function start(initial) {
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !/^(?:PATH|XINGGUI_OPERATIONS_.*|NODE_OPTIONS|NODE_EXTRA_CA_CERTS)$/i.test(key)));
  Object.assign(env, {
    Path: [system32, windows, path.join(system32, 'Wbem'), path.join(system32, 'WindowsPowerShell', 'v1.0')].join(';'),
    XINGGUI_SMOKE_LAUNCHER: launcher, XINGGUI_SMOKE_DATAROOT: dataRoot
  });
  if (initial) {
    env.XINGGUI_OPERATIONS_USERNAME = fixtureAccount.username;
    env.XINGGUI_OPERATIONS_PASSWORD = fixtureAccount.password;
  }
  // cmd expands fixed variable names once, keeping bundle and data paths in quotes.
  const command = `""%XINGGUI_SMOKE_LAUNCHER%" -LocalCheck -DataRoot "%XINGGUI_SMOKE_DATAROOT%" -Port ${port}"`;
  const child = spawn(path.join(system32, 'cmd.exe'), ['/d', '/v:off', '/s', '/c', command], {
    cwd: directory, env, windowsVerbatimArguments: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  const state = {child, output: '', finished: false};
  launched.push(state);
  child.once('error', error => {state.error = error;});
  state.closed = new Promise(resolve => child.once('close', () => {
    state.finished = true;
    resolve();
  }));
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', text => {state.output = (state.output + text).slice(-12000);});
  }
  let lastError;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (state.error || state.finished) throw new Error('一键脚本启动失败。', {cause: state.error});
    try {
      state.ca = await fs.readFile(caFile);
      const health = await request('/api/health', state.ca);
      assert.equal(health.status, 200);
      assert.deepEqual(health.data, {ok: true, fixtures: true});
      state.certificate = health.certificate;
      return state;
    } catch (error) {
      lastError = error;
      await delay(250);
    }
  }
  throw new Error('验收 HTTPS 服务未就绪。', {cause: lastError});
}

async function stop(state) {
  if (!state.child.pid || state.finished) return;
  try {
    await execute(path.join(system32, 'taskkill.exe'), ['/PID', String(state.child.pid), '/T', '/F'], {
      windowsHide: true, timeout: 10000
    });
  } catch (error) {
    if (!state.finished && state.child.exitCode === null) throw error;
  }
  const closed = await Promise.race([state.closed.then(() => true), delay(6000, false, {ref: false})]);
  assert.ok(closed, '一键验收进程未退出。');
}

try {
  await Promise.all([launcher, path.join(bundle, 'runtime', 'pwsh', 'pwsh.exe'),
    path.join(bundle, 'runtime', 'node', 'node.exe')].map(file => fs.access(file)));
  const first = await start(true);
  await assert.rejects(request('/api/health', undefined), {
    code: /^(?:SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_GET_ISSUER_CERT_LOCALLY|UNABLE_TO_VERIFY_LEAF_SIGNATURE)$/
  });
  report.checks.push('在仅含 Windows 系统路径的环境运行包内 CMD，使用包内运行时启动；验收 HTTPS 通过生成的公开 CA 严格验证。');

  const webLogin = await request('/api/v1/login', first.ca, {body: fixtureAccount});
  assert.equal(webLogin.status, 200);
  assert.match(webLogin.cookie, /^xinggui_session=/);
  for (const attribute of ['Secure', 'HttpOnly', 'SameSite=Strict']) assert.ok(webLogin.cookie.includes(attribute));
  const cookie = webLogin.cookie.split(';')[0];
  const deviceLogin = await request('/api/v1/device/login', first.ca, {body: fixtureAccount});
  assert.equal(deviceLogin.status, 200);
  assert.equal(deviceLogin.data.username, fixtureAccount.username);
  const {credential} = deviceLogin.data;
  assert.ok(credential);
  const bind = await request('/api/v1/device/shops/bind', first.ca, {body: {shop: fixtureShop}, credential});
  assert.equal(bind.status, 200);
  const overview = await request('/api/v1/overview', first.ca, {cookie});
  assert.equal(overview.status, 200);
  assert.deepEqual(overview.data.shops.map(shop => shop.name), [fixtureShop.name]);
  report.checks.push('网页会话和插件登录 API 使用同一个模拟验收账号，网页会话可读取隔离模拟店。');

  await stop(first);
  const resumed = await start(false);
  assert.equal(resumed.certificate, first.certificate);
  const persisted = await request('/api/v1/device/overview', resumed.ca, {credential});
  assert.equal(persisted.status, 200);
  assert.deepEqual(persisted.data.shops.map(shop => shop.name), [fixtureShop.name]);
  report.checks.push('从同一目录重新执行一键脚本，无需再次传入账号；证书、会话和模拟店仍可用。');
  report.passed = true;
} catch (error) {
  report.error = error.stack;
  if (error.cause) report.cause = error.cause.stack;
  process.exitCode = 1;
} finally {
  const cleanup = await Promise.allSettled(launched.map(stop));
  const failures = cleanup.filter(result => result.status === 'rejected');
  if (failures.length) {
    report.passed = false;
    report.cleanupErrors = failures.map(result => result.reason.message);
    process.exitCode = 1;
  }
  if (!report.passed) report.launcherOutput = launched.map(state => state.output.replaceAll(fixtureAccount.password, '(隐藏)'));
  const resultFile = path.join(directory, 'result.json');
  await fs.writeFile(resultFile, JSON.stringify(report, null, 2));
  console.log(resultFile);
}
