import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Pool} from 'pg';
import {HEALTH_SYNC_INTERVAL, OPERATIONS_SECTIONS, mergeOperationsSnapshot, operationsShopKey, operationsSnapshot} from '../src/operations-model.js';

const hour = 3600000;
const day = hour * 24;
const hash = token => createHash('sha256').update(token).digest('hex');
const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
const fail = (status, message) => Object.assign(new Error(message), {status});
const schema = `
  CREATE TABLE IF NOT EXISTS operations_owner (
    singleton integer PRIMARY KEY CHECK (singleton = 1),
    username text NOT NULL,
    password_hash text NOT NULL,
    health_enabled boolean NOT NULL DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS operations_sessions (
    digest text PRIMARY KEY, expires_at bigint NOT NULL
  );
  CREATE TABLE IF NOT EXISTS operations_pairings (
    digest text PRIMARY KEY, expires_at bigint NOT NULL
  );
  CREATE TABLE IF NOT EXISTS operations_devices (
    id text PRIMARY KEY, digest text UNIQUE NOT NULL, label text NOT NULL, created_at bigint NOT NULL
  );
  CREATE TABLE IF NOT EXISTS operations_bindings (
    binding_key text PRIMARY KEY, bound_at bigint NOT NULL
  );
  CREATE TABLE IF NOT EXISTS operations_shops (
    shop_key text PRIMARY KEY,
    seller_id text NOT NULL, region text NOT NULL, origin text NOT NULL, name text NOT NULL,
    bound_at bigint NOT NULL, ignored boolean NOT NULL DEFAULT false,
    snapshot jsonb NOT NULL DEFAULT '{}', sync_sequence integer NOT NULL DEFAULT 0,
    sync_device text, started_at bigint, finished_at bigint
  );
  CREATE TABLE IF NOT EXISTS operations_sync_clocks (
    shop_key text REFERENCES operations_shops(shop_key), device_id text REFERENCES operations_devices(id) ON DELETE CASCADE,
    attempted_at bigint NOT NULL, PRIMARY KEY (shop_key, device_id)
  );
`;

function shopRecord(row) {
  return {key: row.shop_key, sellerId: row.seller_id, region: row.region, origin: row.origin,
    name: row.name, boundAt: Number(row.bound_at), ignored: row.ignored, snapshot: row.snapshot};
}

function sellerIdentity(value) {
  const sellerId = typeof value?.sellerId === 'string' ? value.sellerId : '';
  const region = typeof value?.region === 'string' ? value.region : '';
  const origin = typeof value?.origin === 'string' ? value.origin : '';
  if (!/^\d{1,32}$/.test(sellerId) || !/^[A-Z]{2}$/.test(region) ||
      !/^https:\/\/[-.a-z0-9]+\.(?:tiktok\.com|tiktokshopglobalselling\.com|tokopedia\.com)$/.test(origin)) {
    throw fail(400, '无法确认店铺或站点。');
  }
  const shop = {sellerId, region, origin, name: String(value.name || sellerId).trim().slice(0, 150) || sellerId};
  const binding = typeof value.bindingKey === 'string' && /^\d{1,32}(?:[A-Z][A-Z0-9-]{0,15}|-DEFT)$/.test(value.bindingKey);
  return {...shop, bindingKey: binding ? value.bindingKey : operationsShopKey(shop)};
}

function passwordHash(password, salt = token(16)) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) throw fail(413, '同步数据超过大小限制。');
    chunks.push(chunk);
  }
  try {return JSON.parse(Buffer.concat(chunks).toString());} catch {throw fail(400, '请求数据无效。');}
}

function cleanSnapshot(payload, observedAt) {
  const source = payload?.snapshot || {};
  const status = Object.fromEntries(OPERATIONS_SECTIONS.map(type => [type, {
    complete: source[type]?.complete === true,
    error: String(source[type]?.error || '').slice(0, 400),
    ...(Number.isSafeInteger(source[type]?.pages) ? {pages: source[type].pages} : {}),
    ...(Number.isSafeInteger(source[type]?.total) ? {total: source[type].total} : {})
  }]));
  const select = (type, identifier) => Array.isArray(source[type]?.records)
    ? source[type].records.filter(record => typeof record?.[identifier] === 'string' && record[identifier]).slice(0, 1000)
    : null;
  const score = source.score?.value;
  const rawStats = source.stats?.value;
  const stats = rawStats && Object.fromEntries(
    ['total', 'service', 'product', 'other'].flatMap(key => ['count', 'rate'].map(field => {
      const k = key + '_' + field;
      return [k, Number.isFinite(rawStats[k]) ? rawStats[k] : null];
    }))
  );
  const snapshot = operationsSnapshot({finishedAt: observedAt, shop: {
    recent_records: select('violations', 'record_id'),
    recent_negative_reviews: select('reviews', 'review_id'),
    health_score: Number.isFinite(score) ? score : null,
    negative_review_stats: stats || null
  }, readStatus: {...status, score: status.score.complete, stats: status.stats.complete}});
  if (!snapshot.violations.records) snapshot.violations.complete = false;
  if (!snapshot.reviews.records) snapshot.reviews.complete = false;
  snapshot.score.error = status.score.error;
  snapshot.stats.error = status.stats.error;
  return snapshot;
}

export async function createOperationsService({db, webOrigin, username, password, now = Date.now, fixtureMode = false}) {
  await db.exec(schema);
  if (username && password) {
    await db.query('INSERT INTO operations_owner (singleton, username, password_hash) VALUES (1, $1, $2) ON CONFLICT DO NOTHING',
      [username, passwordHash(password)]);
  }
  const assets = new Map(await Promise.all([
    ['/', './index.html', 'text/html; charset=utf-8'],
    ['/app.js', './web.js', 'text/javascript; charset=utf-8'],
    ['/app.css', './web.css', 'text/css; charset=utf-8'],
    ['/operations-ui.js', '../src/operations-ui.js', 'text/javascript; charset=utf-8'],
    ['/operations-model.js', '../src/operations-model.js', 'text/javascript; charset=utf-8']
  ].map(async ([route, file, type]) => [route, {data: await readFile(new URL(file, import.meta.url)), type}])));
  const secure = webOrigin.startsWith('https:') ? '; Secure' : '';
  const findOwner = async () => (await db.query('SELECT * FROM operations_owner WHERE singleton = 1')).rows[0];

  return createServer(async (req, res) => {
    const json = (status, data, headers = {}) => {
      res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers});
      res.end(JSON.stringify(data));
    };
    try {
      const {pathname} = new URL(req.url, webOrigin);
      if (req.method === 'GET' && assets.has(pathname)) {
        const asset = assets.get(pathname);
        res.writeHead(200, {'Content-Type': asset.type, 'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'self'; img-src 'self' https:; base-uri 'self'; frame-ancestors 'none'"});
        return res.end(asset.data);
      }
      if (req.method === 'GET' && pathname === '/api/health') return json(200, {ok: true, ...(fixtureMode ? {fixtures: true} : {})});
      const login = pathname === '/api/v1/login';
      const claim = pathname === '/api/v1/device/claim';
      const deviceRoute = pathname.startsWith('/api/v1/device/');
      const cookie = /(?:^|; )xinggui_session=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
      let device;
      if (deviceRoute && !claim) {
        const bearer = /^Bearer ([\w-]+)$/.exec(req.headers.authorization || '')?.[1];
        if (bearer) device = (await db.query('SELECT id FROM operations_devices WHERE digest = $1', [hash(bearer)])).rows[0];
        if (!device) throw fail(401, '设备连接已失效，请重新配对。');
      } else if (!claim) {
        if (req.method !== 'GET' && req.headers.origin !== webOrigin) throw fail(403, '网页来源不匹配。');
        if (!login) {
          const session = cookie && (await db.query('SELECT 1 FROM operations_sessions WHERE digest = $1 AND expires_at > $2', [hash(cookie), now()])).rows[0];
          if (!session) throw fail(401, '请登录星轨运营中心。');
        }
      }
      if (req.method === 'GET') {
        if (pathname === '/api/v1/overview' || pathname === '/api/v1/device/overview') {
          const [owner, shops, devices] = await Promise.all([findOwner(), db.query('SELECT * FROM operations_shops ORDER BY bound_at, shop_key'),
            device ? null : db.query('SELECT id, label, created_at FROM operations_devices ORDER BY created_at')]);
          return json(200, {healthEnabled: owner.health_enabled, shops: shops.rows.map(shopRecord), devices: devices?.rows});
        }
        throw fail(404, '接口不存在。');
      }
      if (req.method !== 'POST') throw fail(405, '请求方法不支持。');
      const input = await body(req);
      if (login) {
        const owner = await findOwner();
        if (!owner || input.username !== owner.username || typeof input.password !== 'string' || input.password.length > 256 ||
            !timingSafeEqual(Buffer.from(owner.password_hash), Buffer.from(passwordHash(input.password, owner.password_hash.split(':')[0])))) {
          throw fail(401, '账号或密码有误。');
        }
        const value = token();
        await db.query('INSERT INTO operations_sessions VALUES ($1, $2)', [hash(value), now() + day]);
        return json(200, {ok: true}, {'Set-Cookie': 'xinggui_session=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400' + secure});
      }
      if (pathname === '/api/v1/logout') {
        await db.query('DELETE FROM operations_sessions WHERE digest = $1', [hash(cookie)]);
        return json(200, {ok: true}, {'Set-Cookie': 'xinggui_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict' + secure});
      }
      if (pathname === '/api/v1/pairings') {
        const code = token(9);
        await db.query('INSERT INTO operations_pairings VALUES ($1, $2)', [hash(code), now() + 10 * 60000]);
        return json(200, {code});
      }
      if (claim) {
        const label = String(input.label || '').trim().slice(0, 80);
        if (!label || typeof input.code !== 'string') throw fail(400, '请填写设备名称和配对码。');
        const id = token(12), credential = token();
        await db.transaction(async tx => {
          const result = await tx.query('DELETE FROM operations_pairings WHERE digest = $1 AND expires_at > $2 RETURNING digest', [hash(input.code.trim()), now()]);
          if (!result.rows.length) throw fail(400, '配对码已使用或已过期。');
          await tx.query('INSERT INTO operations_devices VALUES ($1, $2, $3, $4)', [id, hash(credential), label, now()]);
        });
        return json(200, {id, label, credential});
      }
      if (pathname === '/api/v1/devices/revoke') {
        await db.query('DELETE FROM operations_devices WHERE id = $1', [String(input.id || '')]);
        return json(200, {ok: true});
      }
      if (pathname === '/api/v1/device/disconnect') {
        await db.query('DELETE FROM operations_devices WHERE id = $1', [device.id]);
        return json(200, {ok: true});
      }
      if (pathname === '/api/v1/health' || pathname === '/api/v1/device/health') {
        const enabled = input.enabled === true;
        await db.query('UPDATE operations_owner SET health_enabled = $1 WHERE singleton = 1', [enabled]);
        return json(200, {healthEnabled: enabled});
      }
      if (pathname === '/api/v1/device/shops/bind') {
        const shop = sellerIdentity(input.shop);
        const {rows} = await db.transaction(async tx => {
          await tx.query('INSERT INTO operations_bindings VALUES ($1, $2) ON CONFLICT DO NOTHING', [shop.bindingKey, now()]);
          return tx.query(`INSERT INTO operations_shops (shop_key, seller_id, region, origin, name, bound_at)
            VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (shop_key)
            DO UPDATE SET name = EXCLUDED.name RETURNING *`, [operationsShopKey(shop), shop.sellerId, shop.region, shop.origin, shop.name, now()]);
        });
        return json(200, {shop: shopRecord(rows[0])});
      }
      if (pathname === '/api/v1/device/shops/ignore') {
        const keys = Array.isArray(input.keys) ? input.keys.filter(key => typeof key === 'string') : [];
        if (keys.length) await db.query('UPDATE operations_shops SET ignored = $1 WHERE shop_key = ANY($2::text[])', [input.ignored === true, keys]);
        return json(200, {ok: true});
      }
      if (pathname === '/api/v1/device/sync/start') {
        const stamp = now();
        const current = sellerIdentity(input.shop);
        const key = operationsShopKey(current);
        const result = await db.transaction(async tx => {
          await tx.query(`INSERT INTO operations_shops (shop_key, seller_id, region, origin, name, bound_at)
            SELECT $1, $2, $3, $4, $5, bound_at FROM operations_bindings WHERE binding_key = $6
            ON CONFLICT DO NOTHING`, [key, current.sellerId, current.region, current.origin, current.name, current.bindingKey]);
          const shop = (await tx.query('SELECT ignored FROM operations_shops WHERE shop_key = $1 FOR UPDATE', [key])).rows[0];
          if (!shop) return {skipped: 'unbound'};
          if (shop.ignored) return {skipped: 'ignored'};
          const enabled = (await tx.query('SELECT health_enabled FROM operations_owner WHERE singleton = 1')).rows[0]?.health_enabled;
          if (!enabled) return {skipped: 'disabled'};
          const clock = await tx.query(`INSERT INTO operations_sync_clocks (shop_key, device_id, attempted_at) VALUES ($1, $2, $3)
            ON CONFLICT (shop_key, device_id) DO UPDATE SET attempted_at = EXCLUDED.attempted_at
            WHERE $4 OR operations_sync_clocks.attempted_at <= $5 RETURNING attempted_at`,
          [key, device.id, stamp, input.force === true, stamp - HEALTH_SYNC_INTERVAL]);
          if (!clock.rows.length) return {skipped: 'interval'};
          const {rows} = await tx.query(`UPDATE operations_shops SET sync_sequence = sync_sequence + 1, sync_device = $2,
            started_at = $3, finished_at = NULL WHERE shop_key = $1 RETURNING sync_sequence`, [key, device.id, stamp]);
          return {sequence: rows[0].sync_sequence};
        });
        return json(200, result);
      }
      if (pathname === '/api/v1/device/sync/finish') {
        const key = String(input.key || '');
        if (!Number.isSafeInteger(input.sequence)) throw fail(400, '同步编号无效。');
        const saved = await db.transaction(async tx => {
          const {rows} = await tx.query('SELECT * FROM operations_shops WHERE shop_key = $1 FOR UPDATE', [key]);
          const shop = rows[0];
          const enabled = (await tx.query('SELECT health_enabled FROM operations_owner WHERE singleton = 1')).rows[0]?.health_enabled;
          if (!shop || shop.ignored || !enabled || shop.sync_sequence !== input.sequence || shop.sync_device !== device.id) return false;
          if (shop.finished_at !== null) return true;
          const stamp = now();
          const snapshot = mergeOperationsSnapshot(shop.snapshot, cleanSnapshot(input, stamp));
          await tx.query('UPDATE operations_shops SET snapshot = $1, finished_at = $2 WHERE shop_key = $3', [JSON.stringify(snapshot), stamp, key]);
          return true;
        });
        return json(200, {saved});
      }
      throw fail(404, '接口不存在。');
    } catch (error) {
      if (!error.status) console.error(error);
      if (!res.headersSent) json(error.status || 500, {error: error.status ? error.message : '运营中心暂时无法处理请求。'});
    }
  });
}

async function openDatabase() {
  if (process.env.XINGGUI_OPERATIONS_TEST_DB) {
    const {PGlite} = await import('@electric-sql/pglite');
    return new PGlite(process.env.XINGGUI_OPERATIONS_TEST_DB);
  }
  if (!process.env.DATABASE_URL && !process.env.PGHOST) throw new Error('缺少共享服务 PostgreSQL 的连接配置。');
  const pool = new Pool({connectionString: process.env.DATABASE_URL});
  return {
    exec: sql => pool.query(sql),
    query: (sql, args) => pool.query(sql, args),
    async transaction(run) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const value = await run(client);
        await client.query('COMMIT');
        return value;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {client.release();}
    }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.XINGGUI_OPERATIONS_PORT || 4336);
  const host = process.env.XINGGUI_OPERATIONS_HOST || '127.0.0.1';
  const webOrigin = new URL(process.env.XINGGUI_OPERATIONS_ORIGIN || 'http://127.0.0.1:' + port).origin;
  if (!webOrigin.startsWith('https:') && !process.env.XINGGUI_OPERATIONS_TEST_DB) throw new Error('共享服务需要配置 HTTPS 域名。');
  const server = await createOperationsService({db: await openDatabase(), webOrigin,
    username: process.env.XINGGUI_OPERATIONS_USERNAME, password: process.env.XINGGUI_OPERATIONS_PASSWORD,
    fixtureMode: process.env.XINGGUI_OPERATIONS_FIXTURES === '1'});
  server.listen(port, host, () => console.log('星轨运营中心 ' + webOrigin));
}
