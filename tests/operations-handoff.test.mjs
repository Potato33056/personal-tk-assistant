import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import test from 'node:test';

const serviceRequire = createRequire(new URL('../operations-service/package.json', import.meta.url));
let skip = false;
try {
  serviceRequire.resolve('pg');
  serviceRequire.resolve('@electric-sql/pglite');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  skip = 'Requires operations-service dependencies';
}

test('86: only the configured public HTTPS installation page may be offered in the website shell', {skip}, async()=>{
  const {createOperationsService}=await import('../operations-service/server.mjs');
  const webOrigin='https://operations.invalid';
  async function entry(pluginSite) {
    const server=await createOperationsService({db:{async exec(){}},webOrigin,pluginSite});
    const req={method:'GET',url:'/tk?pluginSite=https://elsewhere.invalid',headers:{host:'operations.invalid'}};
    return new Promise(resolve=>server.emit('request',req,{
      writeHead(code){assert.equal(code,200);},end(body){resolve(body.toString());}
    }));
  }
  for(const address of [undefined,'','/install','//other.invalid','http://other.invalid','https:///other.invalid',
    'javascript:void(0)','file:///C:/private','https://bad name.test','https://user:pass@site.invalid/',
    'https://91jiguang.com/','https://WWW.91JIGUANG.COM./plugin','https://vi.91jiguang.com:443/install',
    'https://site.invalid/?signature=secret','https://site.invalid/#secret','https://site.invalid/\nvalue']) {
    const html=await entry(address);
    assert.doesNotMatch(html,/xinggui-plugin-site|elsewhere\.invalid|secret|user:pass|91jiguang|极光/i);
  }
  const html=await entry('https://INSTALL.invalid/guide/one&two/$$&');
  assert.match(html,/<meta name="xinggui-plugin-site" content="https:\/\/install\.invalid\/guide\/one&amp;two\/\$\$&amp;">/);
  assert.doesNotMatch(html,/elsewhere\.invalid/);
});

test('website login hands off once to an independent plugin session', {skip}, async t => {
  const {PGlite} = serviceRequire('@electric-sql/pglite');
  const {createOperationsService} = await import('../operations-service/server.mjs');
  const db = new PGlite();
  t.after(() => db.close());
  // Start with the R4 table and an existing web session to exercise the in-place migration.
  const digest = s => createHash('sha256').update(s).digest('hex');
  let now = Date.UTC(2026, 11, 15);
  await db.exec('CREATE TABLE operations_sessions (digest text PRIMARY KEY, expires_at bigint NOT NULL)');
  await db.query('INSERT INTO operations_sessions VALUES ($1, $2)', [digest('fixture'), now + 20_000]);
  const account = {username: 'test', password: 'local-fixture-only'};
  const origin = 'https://operations.invalid';
  const extension = {origin: 'chrome-extension://' + 'a'.repeat(32)};
  const server = await createOperationsService({db, ...account, webOrigin: origin, now: () => now});
  function send(route, headers, input) {
    const req = Readable.from(input === undefined ? [] : [Buffer.from(JSON.stringify(input))]);
    const url = route.startsWith('/') ? route : '/api/v1/' + route;
    Object.assign(req, {url, method: input === undefined ? 'GET' : 'POST', headers});
    return new Promise(resolve => {
      let result;
      server.emit('request', req, {
        writeHead(status, headers) {result = {status, headers: new Headers(headers)};},
        end(body) {resolve({...result, data: Buffer.isBuffer(body) ? body.toString() : JSON.parse(body)});}
      });
    });
  }
  async function login() {
    const res = await send('login', {origin}, account);
    assert.deepEqual(res.data, {ok: true});
    assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=86400; Secure/);
    return {origin, cookie: res.headers.get('set-cookie').split(';')[0]};
  }
  async function issue(web) {
    const res = await send('handoff', web, {});
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Object.keys(res.data), ['handoff']);
    assert.match(res.data.handoff, /^[A-Za-z0-9_-]{43}$/);
    return res.data.handoff;
  }
  const exchange = (handoff, browserId = randomUUID(), headers = extension) =>
    send('device/handoff', headers, {handoff, browserId});
  const bearer = token => ({authorization: 'Bearer ' + token});

  await t.test('direct /tk link and the existing root serve the same protected website shell', async () => {
    const root = await send('/', {});
    const tk = await send('/tk', {});
    assert.equal(tk.status, 200);
    assert.equal(tk.data, root.data);
    assert.match(tk.data, /TK运营中心/);
    assert.match(tk.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal((await send('overview', {})).status, 401);
  });

  await t.test('R4 session remains valid but cannot issue across origins or outlive its cookie', async () => {
    const web = {origin, cookie: 'xinggui_session=fixture'};
    const foreign = {...web, origin: 'https://other.invalid'};
    assert.equal((await send('handoff', {origin}, {})).status, 401);
    assert.equal((await send('handoff', foreign, {})).status, 403);
    assert.equal((await send('handoff', web)).status, 404);
    assert.equal((await send('health', foreign, {enabled: true})).status, 403);
    assert.equal((await send('health', {origin}, {enabled: true})).status, 401);
    const code = await issue(web);
    assert.equal((await db.query('SELECT handoff_digest FROM operations_sessions')).rows[0].handoff_digest, digest(code));
    now += 20_000;
    assert.equal((await exchange(code)).status, 401);
    assert.equal((await send('handoff', web, {})).status, 401);
  });

  await t.test('reissue, expiry and logout invalidate unclaimed codes per web session', async () => {
    const web = await login();
    const first = await issue(web);
    const second = await issue(web);
    assert.notEqual(first, second);
    assert.equal((await exchange(first)).status, 401);
    now += 60_000;
    assert.equal((await exchange(second)).status, 401);
    const third = await issue(web);
    const other = await issue(await login());
    assert.equal((await send('logout', web, {})).status, 200);
    assert.equal((await exchange(third)).status, 401);
    assert.equal((await exchange(other)).status, 200);
  });

  await t.test('only the one-use code can create a plugin session and concurrent exchanges have one winner', async () => {
    const web = await login();
    const code = await issue(web);
    assert.equal((await send('device/overview', bearer(code))).status, 401);
    assert.equal((await exchange(web.cookie.split('=')[1])).status, 401);
    assert.equal((await exchange([code])).status, 401);
    assert.equal((await exchange(code, randomUUID(), {origin})).status, 403);
    assert.equal((await exchange(code, randomUUID(), {cookie: web.cookie})).status, 403);
    assert.equal((await exchange(code, 'bad-id')).status, 400);
    assert.equal((await send('device/handoff', extension, {handoff: code})).status, 400);
    const results = await Promise.all([exchange(code), exchange(code)]);
    assert.deepEqual(results.map(x => x.status).sort(), [200, 401]);
    const {data, headers} = results.find(x => x.status === 200);
    assert.deepEqual(Object.keys(data).sort(), ['autoSyncVersion', 'credential', 'unbindReceipt', 'username']);
    assert.equal(data.autoSyncVersion,1);
    assert.equal(data.unbindReceipt,true);
    assert.equal(data.username, account.username);
    assert.notEqual(data.credential, code);
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal(headers.has('set-cookie'), false);
    assert.equal((await exchange(code)).status, 401);
    const device = bearer(data.credential);
    assert.equal((await send('handoff', {...device, origin}, {})).status, 401);
    assert.equal((await send('device/overview', device)).data.healthEnabled, false);
    assert.equal((await send('logout', web, {})).status, 200);
    assert.equal((await send('device/overview', device)).status, 200);
    assert.equal((await send('device/logout', device, {})).status, 200);
    assert.equal((await send('device/overview', device)).status, 401);
  });

  await t.test('plugin logout preserves the website and the other browser, existing device lifetime is unchanged', async () => {
    const web = await login();
    const a = await exchange(await issue(web));
    const b = await exchange(await issue(web));
    assert.equal((await send('device/logout', bearer(a.data.credential), {})).status, 200);
    assert.equal((await send('overview', web)).status, 200);
    const device = bearer(b.data.credential);
    now += 7 * 86400_000 - 1;
    assert.equal((await send('device/overview', device)).status, 200);
    now++;
    assert.equal((await send('device/overview', device)).status, 401);
  });
});
