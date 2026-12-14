import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {once} from 'node:events';
import fs from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {chromium, testChromeExecutable} from '../../tests/browser-runtime.mjs';

if (process.platform !== 'win32') throw new Error('请在 Windows 电脑上运行此验收。');

const root = fileURLToPath(new URL('../../', import.meta.url));
const reports = path.join(root, 'reports');
await fs.mkdir(reports, {recursive: true});
const directory = await fs.mkdtemp(path.join(reports, 'operations-windows-https-'));
const dataRoot = path.join(directory, 'data');
const launcher = fileURLToPath(new URL('./Start-Operations.ps1', import.meta.url));
const acceptanceAccount = {username: 'windows-acceptance-fixture', password: randomBytes(24).toString('base64url')};
const workAccount = {username: 'windows-work-fixture', password: randomBytes(24).toString('base64url')};
const shop = {sellerId: '9007199254740993999', bindingKey: '9007199254740994000US',
  region: 'US', origin: 'https://seller-us.tiktok.com', name: 'HTTPS 部署模拟店'};
const record = {record_id: 'windows-deployment-fixture', reason: '测试快照'};
const report = {passed: false, loopbackOnly: true, realStores: false, checks: []};
const execute = promisify(execFile);
const launched = [];
const api = (route, options) => ({route: '/api/v1/' + route, ...options});
const port = await freePort();
const origin = 'https://127.0.0.1:' + port;
let browser;

async function freePort() {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const {port: free} = probe.address();
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return free;
}

function request({route, ca, servername, body, credential}) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const headers = payload === undefined ? {} : {'Content-Type': 'application/json', Origin: origin};
  if (credential) headers.Authorization = 'Bearer ' + credential;
  return new Promise((resolve, reject) => {
    const req = https.request(origin + route, {ca, servername, headers, rejectUnauthorized: true,
      method: payload === undefined ? 'GET' : 'POST', agent: false}, async res => {
      try {
        const certificate = res.socket.getPeerX509Certificate();
        const key = certificate.publicKey.export({type: 'spki', format: 'der'});
        const content = [];
        for await (const chunk of res) content.push(chunk);
        resolve({status: res.statusCode, data: JSON.parse(Buffer.concat(content).toString()),
          certificatePin: createHash('sha256').update(key).digest('base64')});
      } catch (error) {
        reject(error);
      }
    });
    req.setTimeout(2000, () => req.destroy(new Error('本机 HTTPS 请求超时。')));
    req.once('error', reject);
    req.end(payload);
  });
}

async function runLauncher(mode, credentials) {
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([name]) => !/^XINGGUI_OPERATIONS_/i.test(name)));
  if (credentials) {
    env.XINGGUI_OPERATIONS_USERNAME = credentials.username;
    env.XINGGUI_OPERATIONS_PASSWORD = credentials.password;
  }
  const child = spawn('pwsh.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', launcher,
    '-Mode', mode, '-LanAddress', '127.0.0.1', '-Port', String(port), '-DataRoot', dataRoot], {
    cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  const state = {child, mode, output: '', finished: false};
  launched.push(state);
  child.once('error', error => {state.error = error;});
  state.closed = new Promise(resolve => child.once('close', () => {
    state.finished = true;
    resolve();
  }));
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', text => {state.output = (state.output + text).slice(-20000);});
  }
  const caFile = path.join(dataRoot, mode.toLowerCase(), 'tls', 'operations-ca.pem');
  let lastError;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (state.error || state.finished) throw new Error(`${mode} 启动失败。`, {cause: state.error});
    try {
      state.ca = await fs.readFile(caFile);
      const response = await request({route: '/api/health', ca: state.ca});
      assert.equal(response.status, 200);
      assert.deepEqual(response.data, mode === 'Acceptance' ? {ok: true, fixtures: true} : {ok: true});
      state.certificatePin = response.certificatePin;
      return state;
    } catch (error) {
      lastError = error;
      await delay(250);
    }
  }
  throw new Error(`${mode} 的 HTTPS 服务未就绪。`, {cause: lastError});
}

async function stopLauncher(state) {
  if (!state.child.pid || state.finished) return;
  // Kill the test-owned launcher tree to exercise recovery after an abrupt exit.
  try {
    await execute('taskkill.exe', ['/PID', String(state.child.pid), '/T', '/F'], {windowsHide: true, timeout: 10000});
  } catch (error) {
    if (!state.finished && state.child.exitCode === null) throw error;
  }
  const closed = await Promise.race([state.closed.then(() => true), delay(6000, false, {ref: false})]);
  assert.ok(closed, `${state.mode} 的测试服务未退出。`);
}

async function startBrowser(certificatePin) {
  const extension = path.join(directory, 'extension');
  await fs.cp(path.join(root, 'src'), extension, {recursive: true});
  await fs.copyFile(path.join(root, 'CHANGELOG.md'), path.join(extension, 'CHANGELOG.md'));
  const manifestFile = path.join(extension, 'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestFile, 'utf8'));
  manifest.name = '星轨运营中心 · HTTPS 部署验收';
  manifest.host_permissions.push('https://127.0.0.1/*');
  await fs.writeFile(manifestFile, JSON.stringify(manifest));
  browser = await chromium.launchPersistentContext(path.join(directory, 'chrome-profile'), {
    executablePath: testChromeExecutable(reports), headless: true, ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-background-networking', '--disable-extensions-except=' + extension,
      '--load-extension=' + extension, '--enable-unsafe-extension-debugging',
      '--ignore-certificate-errors-spki-list=' + certificatePin]
  });
  await browser.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin || url.protocol === 'chrome-extension:' ? route.continue() : route.abort();
  });
}

try {
  const first = await runLauncher('Acceptance', acceptanceAccount);
  const service = options => request({...options, ca: first.ca});
  await assert.rejects(request({route: '/api/health'}), {
    code: /^(?:SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_GET_ISSUER_CERT_LOCALLY|UNABLE_TO_VERIFY_LEAF_SIGNATURE)$/
  });
  await assert.rejects(request({route: '/api/health', ca: first.ca, servername: 'incorrect.invalid'}),
    {code: 'ERR_TLS_CERT_ALTNAME_INVALID'});
  report.checks.push('HTTPS certificate chain and 127.0.0.1 SAN validated using the generated public CA; missing trust and wrong hostname rejected');

  const login = await service(api('device/login', {body: acceptanceAccount}));
  assert.equal(login.status, 200);
  assert.equal(login.data.username, acceptanceAccount.username);
  const {credential} = login.data;
  const device = (route, body) => service(api('device/' + route, {body, credential}));
  assert.equal((await device('health', {enabled: true})).status, 200);
  const bound = await device('shops/bind', {shop});
  assert.equal(bound.status, 200);
  const sync = await device('sync/start', {shop, force: true});
  assert.equal(sync.status, 200);
  assert.ok(Number.isSafeInteger(sync.data.sequence));
  const finish = await device('sync/finish', {key: bound.data.shop.key, sequence: sync.data.sequence,
    snapshot: {violations: {complete: true, records: [record]}, reviews: {complete: true, records: []}}});
  assert.deepEqual(finish.data, {saved: true});

  await startBrowser(first.certificatePin);
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent('serviceworker');
  const webpage = await browser.newPage();
  await webpage.goto(origin);
  await webpage.locator('#login [name=username]').fill(acceptanceAccount.username);
  await webpage.locator('#login [name=password]').fill(acceptanceAccount.password);
  await webpage.locator('#login button').click();
  await webpage.getByRole('button', {name: shop.name + ' · US', exact: true}).waitFor();
  const cookie = (await browser.cookies(origin)).find(value => value.name === 'xinggui_session');
  assert.ok(cookie?.secure && cookie?.httpOnly && cookie.sameSite === 'Strict');

  const extensionPage = await browser.newPage();
  await extensionPage.goto(new URL('app.html?view=operations', worker.url()).href);
  const loginForm = extensionPage.locator('[data-ops-login]');
  await loginForm.locator('[name=origin]').fill(origin);
  await loginForm.locator('[name=username]').fill(acceptanceAccount.username);
  await loginForm.locator('[name=password]').fill(acceptanceAccount.password);
  await loginForm.getByRole('button', {name: '登录', exact: true}).click();
  await extensionPage.getByRole('button', {name: shop.name + ' · US', exact: true}).waitFor();
  report.checks.push('web and extension signed in with the same fixture account over HTTPS and displayed the same synthetic shop');
  report.browserTrust = 'isolated Chromium allowed only the CA-validated leaf SPKI; the Windows trust store was not changed';

  await stopLauncher(first);
  const resumed = await runLauncher('Acceptance');
  assert.equal(resumed.certificatePin, first.certificatePin);
  const persisted = await device('overview');
  assert.equal(persisted.status, 200);
  assert.equal(persisted.data.healthEnabled, true);
  assert.deepEqual(persisted.data.shops.map(entry => entry.snapshot.violations.records), [[record]]);
  await webpage.reload();
  await webpage.getByRole('button', {name: shop.name + ' · US', exact: true}).waitFor();
  await extensionPage.reload();
  await extensionPage.getByRole('button', {name: shop.name + ' · US', exact: true}).waitFor();
  await browser.close();
  browser = null;
  report.checks.push('abrupt launcher restart recovered HTTPS identity, account sessions, and the synthetic stored snapshot without reinitialization');

  await stopLauncher(resumed);
  const work = await runLauncher('Work', workAccount);
  assert.notEqual(work.certificatePin, first.certificatePin);
  const workRequest = options => request({...options, ca: work.ca});
  assert.equal((await workRequest(api('device/login', {body: acceptanceAccount}))).status, 401);
  const workLogin = await workRequest(api('device/login', {body: workAccount}));
  assert.equal(workLogin.status, 200);
  const workOverview = await workRequest(api('device/overview', {credential: workLogin.data.credential}));
  assert.deepEqual(workOverview.data, {healthEnabled: false, shops: []});
  report.checks.push('work mode uses a separate HTTPS identity and data directory, accepts only its own owner, and starts with no fixtures or stores');
  report.passed = true;
} catch (error) {
  report.error = error.stack;
  if (error.cause) report.cause = error.cause.stack;
  process.exitCode = 1;
} finally {
  const cleanup = await Promise.allSettled([browser?.close(), ...launched.map(stopLauncher)]);
  const failures = cleanup.filter(result => result.status === 'rejected');
  if (failures.length) {
    report.cleanupErrors = failures.map(result => result.reason.message);
    report.passed = false;
    process.exitCode = 1;
  }
  if (!report.passed) report.launcherOutput = launched.map(({mode, output}) => ({mode, output}));
  const resultFile = path.join(directory, 'result.json');
  await fs.writeFile(resultFile, JSON.stringify(report, null, 2));
  console.log(resultFile);
}
