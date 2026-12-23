import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {once} from 'node:events';
import {mkdir, readFile, realpath} from 'node:fs/promises';
import {createServer as createHttpServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {createServer as createLockServer} from 'node:net';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Pool} from 'pg';
import {HEALTH_BATCH_SIZE, HEALTH_SYNC_INTERVAL, OPERATIONS_SECTIONS, accountReviewHealth, accountViolationHealth, mergeOperationsSnapshot, operationsShopKey, operationsSnapshot, sharedHealthSnapshot, violationHealth} from '../src/operations-model.js';
import {acceptHealthBatch} from './health-batches.mjs';
import {reserveAuto,releaseAuto,liveAuto,readReceipt,rememberSellerType} from './auto-sync.mjs';
import {reserveUnread,finishUnread,publicUnread,unreadOverview,unreadVersion} from './customer-unread.mjs';
import {operationsEscape} from '../src/operations-ui.js';
import {productImageAddress} from '../src/operations-product-fingerprint.js';
import {startShopSummary, finishShopSummary} from './shop-summary.mjs';
import {cachedQuotes} from './fxapi.mjs';
import {changeDepositMarker, depositMarker, financeDetails, markerSchema, publicShopSummary} from './finance-summary.mjs';
import {publishingProfiles,savePublishingLabels,seedPublishing,changePublishingConnection,sampleAuthors} from './publishing-samples.mjs';
import {receiveSample} from './publishing-media.mjs';
import {validCsvQuery} from './web-csv.js';
import {sampleVideoSource} from './publishing-library.mjs';
import {selectionSamples as createSelectionSamples} from './selection-samples.mjs';
import {loadOwnerData,ownerEvidence,ownerSelection} from './owner-data.mjs';
import {ownerQueries} from './read-owner.mjs';
import {publishingVideos} from './publishing-videos.mjs';
import {initPostingReceipts,localPostHistory,changePostingReceipt} from './publishing-receipts.mjs';
import {seedPostingTimes,postingTimes,changePostingTime} from './publishing-time.mjs';
import {musicSamples} from './web-posting-sound.js';
import {initialCampaigns,advertisingReport} from './advertising-samples.mjs';
import {createAdConnections} from './advertising-connections.mjs';
import {mockAdChanges} from './advertising-changes.mjs';
import {centerReport} from './advertising-centers.mjs';
import {createAdStudio} from './advertising-studio.mjs';
import {createRuleSamples} from './advertising-rules.mjs';
import {publicationDirectory,publicationHistory} from './advertising-posts.mjs';
import {productFlags,productSchema,productSync,saveOwnCheck} from './product-sync.mjs';
import {badgeRows,changeKeyword,productPage,webRiskCounts} from './product-risk.mjs';

const hour = 3600000;
const day = hour * 24;
const deviceSessionLifetime = day * 7;
const handoffLifetime = 60_000;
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
  ALTER TABLE operations_sessions ADD COLUMN IF NOT EXISTS handoff_digest text;
  ALTER TABLE operations_sessions ADD COLUMN IF NOT EXISTS handoff_expires_at bigint;
  CREATE UNIQUE INDEX IF NOT EXISTS operations_sessions_handoff ON operations_sessions(handoff_digest)
    WHERE handoff_digest IS NOT NULL;
  CREATE TABLE IF NOT EXISTS operations_devices (
    id text PRIMARY KEY, digest text UNIQUE NOT NULL, label text NOT NULL, created_at bigint NOT NULL
  );
  ALTER TABLE operations_devices ADD COLUMN IF NOT EXISTS expires_at bigint;
  CREATE TABLE IF NOT EXISTS operations_bindings (
    binding_key text PRIMARY KEY, bound_at bigint NOT NULL
  );
  ALTER TABLE operations_bindings ADD COLUMN IF NOT EXISTS shelved boolean NOT NULL DEFAULT false;
  ALTER TABLE operations_bindings ADD COLUMN IF NOT EXISTS shelved_at bigint;
  ALTER TABLE operations_bindings ADD COLUMN IF NOT EXISTS revoked boolean NOT NULL DEFAULT false;
  ALTER TABLE operations_bindings ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;
  CREATE TABLE IF NOT EXISTS operations_shops (
    shop_key text PRIMARY KEY,
    seller_id text NOT NULL, region text NOT NULL, origin text NOT NULL, name text NOT NULL,
    bound_at bigint NOT NULL, ignored boolean NOT NULL DEFAULT false,
    snapshot jsonb NOT NULL DEFAULT '{}', sync_sequence integer NOT NULL DEFAULT 0,
    sync_device text, started_at bigint, finished_at bigint
  );
  CREATE SEQUENCE IF NOT EXISTS operations_summary_sequence;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS summary jsonb;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS summary_request jsonb;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS sync_batch jsonb;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS auto_sync jsonb;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS metric_sync jsonb;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS web_remark text NOT NULL DEFAULT '';
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS web_remark_revision integer NOT NULL DEFAULT 0;
  ALTER TABLE operations_shops ADD COLUMN IF NOT EXISTS avatar_url text;
  CREATE TABLE IF NOT EXISTS operations_sync_clocks (
    shop_key text REFERENCES operations_shops(shop_key), device_id text REFERENCES operations_devices(id) ON DELETE CASCADE,
    attempted_at bigint NOT NULL, PRIMARY KEY (shop_key, device_id)
  );
  CREATE TABLE IF NOT EXISTS operations_binding_sites (
    binding_key text REFERENCES operations_bindings(binding_key),
    shop_key text REFERENCES operations_shops(shop_key),
    PRIMARY KEY (binding_key, shop_key)
  );
  CREATE INDEX IF NOT EXISTS operations_binding_sites_shop ON operations_binding_sites(shop_key);
  CREATE TABLE IF NOT EXISTS operations_grant_clocks (
    device_id text REFERENCES operations_devices(id) ON DELETE CASCADE,
    binding_key text REFERENCES operations_bindings(binding_key),
    seller_id text NOT NULL, region text NOT NULL, attempted_at bigint NOT NULL,
    PRIMARY KEY (device_id, binding_key, seller_id, region)
  );
  ${productSchema}
`;

function shopRecord(row, shelved = false, web = false, at, fixtureMode=false) {
  const snapshot = sharedHealthSnapshot(row.snapshot);
  return {key: row.shop_key, sellerId: row.seller_id, region: row.region, origin: row.origin,
    ...(web&&[1,2].includes(row.seller_type)?{sellerType:row.seller_type}:{}),
    ...(web&&row.seller_type!==2&&['seller_type','denied','request'].includes(row.deposit_issue)?{depositIssue:row.deposit_issue}:{}),
    name: row.name, boundAt: Number(row.bound_at), ignored: row.ignored, shelved, snapshot,
    ...violationHealth(snapshot?.violations),
    ...accountReviewHealth([{key:row.shop_key,snapshot}],at),
    ...(row.summary ? {summary:publicShopSummary(row.summary,web,at,fixtureMode)} : {})};
}

const sellerGrant = key => typeof key === 'string' && /^\d{1,32}(?:[A-Z][A-Z0-9-]{0,15}|-DEFT)$/.test(key);

// Only a confirmed binding or an authorized sync identifies both ends of this link.
// Old interval clocks omit the origin. They cannot be used to reconstruct ownership.
async function linkSite(tx, bindingKey, shopKey) {
  const {rows} = await tx.query(`INSERT INTO operations_binding_sites (binding_key, shop_key)
    VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [bindingKey, shopKey]);
  if (!rows.length) return;
  // A different grant must not inherit the retained snapshot of a removed grant.
  const prior = await tx.query(`SELECT 1 FROM operations_binding_sites JOIN operations_bindings USING (binding_key)
    WHERE shop_key = $1 AND revoked LIMIT 1`, [shopKey]);
  if (prior.rows.length) throw fail(409, '请使用原店铺授权重新绑定，其他授权不能接收历史记录。');
  await tx.query(`UPDATE operations_shops SET auto_sync=NULL,metric_sync=metric_sync-'customerUnread'
    WHERE shop_key=$1 AND (auto_sync IS NOT NULL OR metric_sync ? 'customerUnread')`,[shopKey]);
  await tx.query('UPDATE operations_bindings SET revision = revision + 1 WHERE binding_key = $1', [bindingKey]);
}

async function overview(db, fixtureMode, web, at,markers=false,penalty,unreadSession) {
  const {rows} = await db.query(`SELECT o.health_enabled,
    (SELECT json_agg(s ORDER BY s.bound_at, s.shop_key) FROM (
      SELECT shop_key, seller_id, region, origin, name, bound_at, ignored, snapshot,
        ${web?"web_remark, web_remark_revision, avatar_url, metric_sync->'customerUnread' AS customer_unread,":''}
        ${markers?'deposit_mark_at, deposit_mark_revision,':''}
        metric_sync->'sellerType' AS seller_type, metric_sync->>'depositIssue' AS deposit_issue,
        CASE WHEN NOT $1::boolean THEN summary - 'funds' - 'deposit'
          WHEN metric_sync->>'sellerType'='2' OR metric_sync->>'depositIssue'='seller_type' THEN summary - 'deposit'
          ELSE summary END AS summary FROM operations_shops
    ) s) AS shops,
    (SELECT json_agg(g ORDER BY g.bound_at DESC, g.binding_key) FROM (
      SELECT b.*, ARRAY(SELECT shop_key FROM operations_binding_sites WHERE binding_key = b.binding_key ORDER BY shop_key) AS sites
      FROM operations_bindings b
    ) g) AS grants FROM operations_owner o WHERE singleton = 1`, [web]);
  const {health_enabled:healthEnabled, shops, grants} = rows[0];
  const memberships = new Map();
  for (const grant of grants || []) {
    for (const key of grant.sites) {
      if (!memberships.has(key)) memberships.set(key, []);
      if (!grant.revoked) memberships.get(key).push(grant);
    }
  }
  const bindings = (grants || []).filter(g => !g.revoked).map(g => {
    const manageable = sellerGrant(g.binding_key) && g.sites.length > 0 && g.sites.every(key => memberships.get(key).length === 1);
    return {bindingKey:g.binding_key, boundAt:Number(g.bound_at), siteKeys:g.sites, revision:g.revision,
      shelved:g.shelved, manageable, canUnbind:manageable && !g.shelved};
  });
  const owners=markers?new Map(bindings.map(b=>[b.bindingKey,b])):null;
  const unreadItems=[];
  const visible = (shops || []).flatMap(shop => {
    const active = memberships.get(shop.shop_key);
    if (!active) return [shopRecord(shop,false,false,at)]; // Legacy snapshot, no confirmed link yet.
    if (!active.length) return []; // Keep history hidden until this authorization is restored.
    const item=shopRecord(shop, active.every(grant => grant.shelved), web, at, fixtureMode);
    if(web) {
      if(!item.shelved&&active.length===1&&sellerGrant(active[0].binding_key)){
        const unread=publicUnread(shop.customer_unread,active[0].binding_key,at);
        if(unread)item.customerUnread=unread;
        if(unreadSession)unreadItems.push({key:item.key,bindingKey:active[0].binding_key,revision:active[0].revision,customerUnread:unread});
      }
      // A legacy shelf has no timestamp. Do not guess from the binding or
      // the latest sync, or attribute a time to a site with multiple owners.
      if(item.shelved && active.length===1 && sellerGrant(active[0].binding_key)) {
        const stamp=Number(active[0].shelved_at);
        if(Number.isSafeInteger(stamp) && stamp>0)item.shelvedAt=stamp;
      }
      if(shop.web_remark_revision>0) {
        item.remarkRevision=shop.web_remark_revision;
        if(shop.web_remark)item.remark=shop.web_remark;
      }
      // Website metadata only. No merchant field or user-provided image is assumed.
      if(productImageAddress(shop.avatar_url))item.avatar_url=shop.avatar_url;
    }
    if(markers&&active.length===1){
      const marker=depositMarker(shop,owners.get(active[0].binding_key));
      if(marker)item.depositMark=marker;
    }
    return [item];
  });
  if(web && visible.length)await webRiskCounts(db,visible,penalty);
  // Retain the plugin's account scope and the website's read-only history.
  // Only the website's operational total excludes shelved grants.
  const included=web ? visible.filter(s=>!s.shelved) : visible;
  const summary={...accountViolationHealth(included),...accountReviewHealth(included,at)};
  return {healthEnabled, shops:visible, ...(Object.keys(summary).length ? {summary} : {}), ...(bindings.length ? {bindings} : {}),
    ...(unreadSession?{customerUnreadAt:at,customerUnreadVersion:unreadVersion(unreadSession,unreadItems)}:{})};
}

async function lockBindingSites(tx,bindingKey,revision,allowed=()=>true) {
  const changed = () => fail(409, '店铺授权或关联站点已变化，请刷新后核对。');
  const {rows:[grant]} = await tx.query('SELECT * FROM operations_bindings WHERE binding_key = $1 FOR UPDATE', [bindingKey]);
  if (!grant || !sellerGrant(bindingKey) || grant.revoked || grant.revision !== revision || !allowed(grant)) throw changed();
  // Lock linked sites in stable order. A site can have independent sync clocks under two grants.
  const {rows} = await tx.query(`SELECT s.shop_key FROM operations_shops s JOIN operations_binding_sites l USING (shop_key)
    WHERE l.binding_key = $1 ORDER BY s.shop_key FOR UPDATE OF s`, [bindingKey]);
  if (!rows.length) throw changed();
  const keys = rows.map(row => row.shop_key);
  const other = await tx.query(`SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key)
    WHERE l.shop_key = ANY($1::text[]) AND b.binding_key <> $2 AND NOT b.revoked LIMIT 1`, [keys, bindingKey]);
  if (other.rows.length) throw changed();
  return keys;
}

async function saveShopRemark(tx, input) {
  const {bindingKey,revision,key,remark,remarkRevision}=input||{};
  const version=n=>Number.isSafeInteger(n)&&n>=0;
  if(!sellerGrant(bindingKey)||!version(revision)||!version(remarkRevision)||typeof key!=='string'||!key||
      typeof remark!=='string'||remark.length>50||!remark.isWellFormed()||/[\x00-\x1f\x7f]/.test(remark)||
      Object.keys(input).length!==5)throw fail(400,'请核对站点和备注，备注最多 50 个字。');
  const keys=await lockBindingSites(tx,bindingKey,revision);
  if(!keys.includes(key))throw fail(409,'店铺与授权不匹配，请刷新后核对。');
  // The grant may span many sites. A label belongs to the exact site, never
  // to the grant or the seller ID. Clearing it also advances the revision.
  const {rows:[updated]}=await tx.query(`UPDATE operations_shops
    SET web_remark=$1,web_remark_revision=web_remark_revision+1
    WHERE shop_key=$2 AND web_remark_revision=$3 RETURNING web_remark_revision`,[remark.trim(),key,remarkRevision]);
  if(!updated)throw fail(409,'该站点的备注已变化，请刷新后核对。');
  return {ok:true,key,remarkRevision:updated.web_remark_revision};
}

// A missing response is not proof of removal. Keep the receipt on the
// revoked grant and scope it to the issuing device login and revision.
function removalProof(input,digest) {
  const {requestId,bindingKey,revision}=input||{};
  if(typeof requestId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(requestId)||
      !sellerGrant(bindingKey)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647)
    throw fail(400,'请核对本次解绑申请。');
  return hash(JSON.stringify([digest,bindingKey,revision,requestId]));
}

// Offer a restore only from one of the original sites. A previous login,
// another site or a new removal invalidates the confirmation automatically.
async function rebindOffer(db,shop,grant,digest) {
  if(!grant?.revoked||!sellerGrant(shop.bindingKey))return;
  const {rows}=await db.query('SELECT shop_key FROM operations_binding_sites WHERE binding_key=$1 ORDER BY shop_key',[shop.bindingKey]);
  const keys=rows.map(r=>r.shop_key);
  const site=operationsShopKey(shop);
  if(!keys.includes(site))return;
  return {keys,count:keys.length,ticket:hash(JSON.stringify(['rebind',digest,shop.bindingKey,grant.revision,site,keys]))};
}

async function changeBinding(tx, input, unbind, now, proof) {
  const {bindingKey, revision, shelved} = input || {};
  if (!bindingKey || typeof bindingKey !== 'string' || !Number.isSafeInteger(revision) || revision < 0 ||
      (!unbind && typeof shelved !== 'boolean')) throw fail(400, '请核对店铺授权和操作。');
  const keys=await lockBindingSites(tx,bindingKey,revision,grant=>unbind?!grant.shelved:grant.shelved!==shelved);
  await tx.query(`UPDATE operations_shops SET auto_sync=NULL,metric_sync=metric_sync-'customerUnread'
    WHERE shop_key=ANY($1::text[]) AND (auto_sync IS NOT NULL OR metric_sync ? 'customerUnread')`,[keys]);
  if (unbind) {
    await tx.query('UPDATE operations_bindings SET revoked = true, revision = revision + 1, removal_proof = $2 WHERE binding_key = $1', [bindingKey,proof??null]);
    // Refuse late finishes without deleting snapshots, clocks or the site's own ignore flag.
    await tx.query(`UPDATE operations_shops SET sync_device = NULL, sync_batch = NULL,
      summary_request = NULL, metric_sync = metric_sync-'request'-'login' WHERE shop_key = ANY($1::text[])`, [keys]);
    await tx.query('UPDATE operations_product_runs SET cancelled=true WHERE shop_key=ANY($1::text[]) AND completed_at IS NULL',[keys]);
  } else {
    await tx.query(`UPDATE operations_bindings SET shelved = $2, shelved_at = $3, revision = revision + 1
      WHERE binding_key = $1`, [bindingKey, shelved, shelved ? now() : null]);
  }
  return keys;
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
  return {...shop, bindingKey: sellerGrant(value.bindingKey) ? value.bindingKey : operationsShopKey(shop)};
}

export function passwordHash(password, salt = token(16)) {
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

function cleanSnapshot(payload, observedAt, {fragment = false} = {}) {
  const source = payload?.snapshot || {};
  const status = Object.fromEntries(OPERATIONS_SECTIONS.map(type => [type, {
    complete: source[type]?.complete === true,
    ...(['violations','reviews'].includes(type) && source[type]?.requestFailed===true ? {requestFailed:true,complete:false} : {}),
    error: String(source[type]?.error || '').slice(0, 400),
    ...(Number.isSafeInteger(source[type]?.pages) ? {pages: source[type].pages} : {}),
    ...(type==='reviews' && Number.isSafeInteger(source.reviews?.cutoffTime) && source.reviews.cutoffTime>0 ? {cutoffTime:source.reviews.cutoffTime} : {}),
    ...(Number.isSafeInteger(source[type]?.total) ? {total: source[type].total} : {})
  }]));
  const select = (type, identifier) => {
    const rows = source[type]?.records;
    if (!Array.isArray(rows)) return null;
    // Keep the existing per-section bound. A truncated or unidentifiable list
    // must not replace a complete snapshot or report a successful empty read.
    if (rows.length > 1000) throw fail(413, '同步记录超过接收上限，本次未保存。');
    if (rows.some(row => typeof row?.[identifier] !== 'string' || !row[identifier].trim())) {
      throw fail(400, '同步记录缺少有效编号，本次未保存。');
    }
    // A complete violation read must account for the reported records. Review
    // totals include other ratings and cannot be checked against the shared subset.
    if (!fragment && type === 'violations' && status.violations.complete &&
        status.violations.total > new Set(rows.map(row => row.record_id.trim())).size) {
      throw fail(400, '违规记录少于声明的总数，本次未保存。请核对读取结果。');
    }
    return rows;
  };
  const score = source.score?.value;
  const rawStats = source.stats?.value;
  const stats = rawStats && Object.fromEntries(
    ['total', 'service', 'product', 'other'].flatMap(key => ['count', 'rate'].map(field => {
      const k = key + '_' + field;
      const n=rawStats[k];
      return [k, n>=0 && (field==='count'?Number.isSafeInteger(n):Number.isFinite(n)&&n<=1) ? n : null];
    }))
  );
  if(stats)for(const key of ['stats_start_time','stats_end_time','violation_count']){
    if(Number.isSafeInteger(rawStats[key]) && rawStats[key]>=0)stats[key]=rawStats[key];
  }
  const snapshot = operationsSnapshot({finishedAt: observedAt, shop: {
    ...(Object.hasOwn(source, 'shop_status') ? {shop_status: source.shop_status} : {}),
    recent_records: select('violations', 'record_id'),
    recent_negative_reviews: select('reviews', 'review_id'),
    review_count: source.reviews?.requestFailed ? undefined : source.reviews?.review_count,
    neutral_review_count: source.reviews?.neutral_review_count,
    positive_review_count: source.reviews?.positive_review_count,
    health_score: Number.isFinite(score) ? score : null,
    negative_review_stats: stats || null
  }, readStatus: {...status, score: status.score.complete && Number.isFinite(score) && score>=0,
    stats: status.stats.complete && !!stats && Object.entries(stats).some(([key,n])=>!key.startsWith('stats_') && n!=null)}});
  if (!snapshot.violations.records) snapshot.violations.complete = false;
  if (!snapshot.reviews.records) snapshot.reviews.complete = false;
  snapshot.score.error = status.score.error;
  snapshot.stats.error = status.stats.error;
  return snapshot;
}

// The installation page is public before login. Use only a static deployment
// setting, without credentials, query string or fragment.
function publicPluginSite(value) {
  if(typeof value!=='string'||!/^https:\/\/[^/\s\\?#][^\s\\?#]*$/i.test(value))return '';
  try {
    const url=new URL(value);
    // An old deployment may still point its installer at the retired site.
    if(/(^|\.)91jiguang\.com\.*$/i.test(url.hostname))return '';
    return url.protocol==='https:' && !url.username && !url.password ? url.href : '';
  } catch {return '';}
}

async function checkSession(db,deviceRoute,digest,now,lock=false) {
  const suffix=lock?' FOR SHARE':'';
  const {rows:[current]}=deviceRoute
    ? await db.query('SELECT expires_at FROM operations_devices WHERE digest=$1'+suffix,[digest])
    : await db.query('SELECT expires_at FROM operations_sessions WHERE digest=$1'+suffix,[digest]);
  // Compare after the database wait. A check with a timestamp passed into
  // the query can still accept a session that expired while it was running.
  if(!(Number(current?.expires_at)>now())){
    throw fail(401,deviceRoute?'登录已失效，请在星轨插件中重新登录。':'请登录星轨运营中心。');
  }
  return Number(current.expires_at);
}

// A test may supply an opaque CSV response. The public UI does not establish
// the server's columns, formatting, record limit or a local data conversion.
async function csvBindings(db,page,params,digest,at) {
  const {rows}=await db.query(`SELECT b.binding_key,b.revision,b.shelved,s.shop_key,s.seller_id
    FROM operations_bindings b JOIN operations_binding_sites x ON b.binding_key=x.binding_key
    JOIN operations_shops s ON x.shop_key=s.shop_key WHERE NOT b.revoked
    ORDER BY b.binding_key,s.shop_key`);
  await checkSession(db,false,digest,at);
  const selected=params.get(page==='violations'?'shop':'keyword');
  const sites=selected?rows.filter(s=>s.seller_id===selected):rows;
  if(!sites.length||selected&&(sites.length!==1||page==='violations'&&sites[0].shelved))
    throw fail(409,'请刷新店铺后重试。');
  return JSON.stringify(rows);
}

export async function createOperationsService({db, webOrigin, username, password, now = Date.now, fixtureMode = false, tls, requireOwner = false, pluginSite, publishSamples = false, adsSamples = false, penaltySamples, selectionSamples = false, selectionEmbed = false, csvSample, sampleSheetKeys, previewCatalog,ownerData,readKeyFile,referenceRates}) {
  await db.exec(schema);
  await db.exec('ALTER TABLE operations_bindings ADD COLUMN IF NOT EXISTS removal_proof text');
  const localMarkers=fixtureMode&&['127.0.0.1','localhost','[::1]'].includes(new URL(webOrigin).hostname);
  const ownerMarkers=!fixtureMode||localMarkers;
  if(ownerMarkers)await db.exec(markerSchema);
  const localPublishing=localMarkers && publishSamples===true;
  const localCsv=localMarkers&&typeof csvSample==='function';
  // The offline kit explicitly names its seeded sites. A regular local
  // fixture, a device or a mixed account never enables generated sheets.
  const sheetSites=localMarkers&&!localCsv&&Array.isArray(sampleSheetKeys)&&sampleSheetKeys.length?
    new Set(sampleSheetKeys):null;
  const penalty=localMarkers&&Array.isArray(penaltySamples)&&penaltySamples.length?
    (await import('./penalty-samples.mjs')).createPenaltySamples(penaltySamples,now):null;
  const campaigns=localMarkers&&adsSamples===true?initialCampaigns(now()):null;
  const adAccess=campaigns?await createAdConnections(db,now):null;
  const adChanges=campaigns?mockAdChanges(campaigns,adAccess):null;
  // These loopback fixtures have one server and a fixed roster. Remember
  // committed changes, including a disconnect followed by an immediate reconnect.
  let publisherRevision=0;
  const publisherChanges=new Map();
  // A records snapshot may still contain the IDs of a just-deleted post.
  // A schedule edit must not invalidate a read of independent post history.
  let postRevision=0,scheduleRevision=0;
  // A list may already have read a shop when a second client changes its
  // grant. Fence in-flight replies, including a change followed by a restore.
  let shopRevision=0;
  const shopChanges=new Map();
  function changedShops(keys){
    shopRevision++;
    for(const key of keys)shopChanges.set(key,shopRevision);
  }
  if(localPublishing){
    await seedPublishing(db);
    await initPostingReceipts(db);
    await seedPostingTimes(db);
  }
  const published=localPublishing&&campaigns?publicationDirectory(sampleAuthors()):null;
  const studio=campaigns?createAdStudio(campaigns,now(),published,adChanges.recordStudio):null;
  const rules=studio?createRuleSamples(campaigns,studio,now(),adAccess):null;
  if (username && password) {
    await db.query('INSERT INTO operations_owner (singleton, username, password_hash) VALUES (1, $1, $2) ON CONFLICT DO NOTHING',
      [username, passwordHash(password)]);
  }
  const findOwner = async () => (await db.query('SELECT * FROM operations_owner WHERE singleton = 1')).rows[0];
  if (requireOwner && !await findOwner()) throw new Error('新数据库需要先设置星轨账号和密码。');
  const personal=!fixtureMode&&ownerData?.username&&ownerData.username===(await findOwner())?.username?ownerData:null;
  if(ownerData&&!personal)console.warn('自备清单与当前星轨账号不匹配，已跳过。');
  const evidenceSource={...(penalty||ownerEvidence(personal,now)),now};
  const selection=localMarkers&&selectionSamples===true?await createSelectionSamples(db):
    Array.isArray(personal?.selection)?await ownerSelection(db,personal.selection):null;
  const embeddedSelection=!!selection&&(selection.owner?loopback(new URL(webOrigin).hostname):selectionEmbed===true);
  const assets = new Map(await Promise.all([
    ['/', './index.html', 'text/html; charset=utf-8'],
    ['/app.js', './web.js', 'text/javascript; charset=utf-8'],
    ['/app.css', './web.css', 'text/css; charset=utf-8'],
    ['/web-layout.css','./web-layout.css','text/css; charset=utf-8'],
    ['/web-intro.css','./web-intro.css','text/css; charset=utf-8'],
    ['/web-selection.css','./web-selection.css','text/css; charset=utf-8'],
    ['/web-publishing.css','./web-publishing.css','text/css; charset=utf-8'],
    ['/web-advertising.css','./web-advertising.css','text/css; charset=utf-8'],
    ['/web-rules.css','./web-rules.css','text/css; charset=utf-8'],
    ...['web-dashboard', 'web-metrics', 'web-filters', 'web-csv', 'web-export', 'web-sample-sheet', 'web-demo', 'web-demo-clock', 'web-demo-violations', 'web-demo-finance', 'web-details', 'web-table', 'web-shop-picker', 'web-money', 'web-finance',
      'web-finance-status', 'web-shell', 'web-charts', 'web-overview', 'web-intro', 'web-products','web-product-demo','web-product-model',
      'web-intro-globe','web-intro-land',
      'web-selection','web-selection-tree','web-selection-th','web-selection-menus','web-ads','web-violation-groups','web-violation-advice',
      'web-selection-model','web-selection-list','web-selection-preview','web-selection-detail',
      'web-selection-source-model','web-selection-sources',
      'web-advertising','web-ad-model','web-ad-chart','web-ad-connections',
      'web-ad-batch-model','web-ad-batch',
      'web-bc-model','web-bc',
      'web-ad-studio-model','web-ad-studio','web-ad-plan','web-ad-videos',
      'web-rule-model','web-rule-templates','web-rule-form','web-rule-presets','web-rule-scope','web-rule-log','web-rule-editor','web-rules',
      'web-ad-posts',
      'web-publish-model','web-publishing','web-publish-connection','web-video-model','web-video-reader','web-video-cover','web-video-editor',
      'web-video-sources','web-sample-video',
      'web-video-data','web-video-stats','web-video-workbook','web-posting-time','web-posting-controls','web-posting-receipts',
      'web-posting-list','web-posting-settings','web-posting-music','web-posting-sound','web-local-mix'].map(name =>
      ['/' + name + '.js', './' + name + '.js', 'text/javascript; charset=utf-8']),
    ['/operations-ui.js', '../src/operations-ui.js', 'text/javascript; charset=utf-8'],
    ['/operations-model.js', '../src/operations-model.js', 'text/javascript; charset=utf-8']
  ].map(async ([route, file, type]) => [route, {data: await readFile(new URL(file, import.meta.url)), type}])));
  const localSuite=localMarkers&&localPublishing&&selection&&campaigns&&sheetSites&&typeof previewCatalog==='function';
  if(embeddedSelection) {
    assets.set('/web-selection-embed.js',{type:'text/javascript; charset=utf-8',
      data:await readFile(new URL('./web-selection-embed.js',import.meta.url))});
  }
  if(localSuite){
    const shell=assets.get('/');
    shell.data=Buffer.from(shell.data.toString()
      .replace('<span>网页已登录</span>','<span>本机模拟 · 已登录</span>')
      .replace('使用插件里的星轨账号，查看各店已同步的数据。','请填写启动窗口里的本次密码。此入口仅使用本机模拟店。')
      .replace('name="username" autocomplete="username"',()=>'name="username" value="'+operationsEscape(username)+'" readonly autocomplete="off"')
      .replace('autocomplete="current-password"','autocomplete="off"'));
  }
  const site=publicPluginSite(pluginSite);
  if(site) {
    const shell=assets.get('/');
    shell.data=Buffer.from(shell.data.toString().replace('<!--plugin-site-->',()=>
      `<meta name="xinggui-plugin-site" content="${operationsEscape(site)}">`));
  }
  for (const page of ['/tk', '/tk/intro', '/tk/shops', '/tk/health', '/tk/violations', '/tk/deposits', '/tk/funds',
    '/tk/products','/tk/keywords','/tk/penalty-library','/tk/selection','/tk/ads','/tk/ads/rules',
    '/tk/ads/publish','/tk/ads/bc']) assets.set(page, assets.get('/'));
  // The website and its Node tests use the same relative imports. Only these source modules are public.
  for (const path of ['/operations-model.js', '/operations-ui.js']) assets.set('/src' + path, assets.get(path));
  if(localPublishing)assets.set('/src/store-zip.js',{
    data:await readFile(new URL('../src/store-zip.js',import.meta.url)),type:'text/javascript; charset=utf-8'
  });
  // Older service bundles omit the plugin's region labels and suggestion renderer.
  for (const [name,fallback] of [
    ['shop-health-model.js','export const healthCountryName = code => code; export const healthSyncTime = () => null; export const lowHealthScore = () => null;'],
    ['shop-health-suggestion.js','export const suggestionContent = (node,text) => { node.textContent = text || "暂无建议内容"; };']
  ]) {
    const data = await readFile(new URL('../src/' + name, import.meta.url)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return fallback;
    });
    assets.set('/src/' + name, {data, type:'text/javascript; charset=utf-8'});
  }
  // Earlier standalone Windows bundles shipped only the two shared operations modules.
  // Keep those bundles readable if the optional appearance layer was not copied.
  const appearance = [
    ['/ui-theme.css', 'text/css'],
    ['/operations-workspace.css', 'text/css'],
    ['/ui-appearance.js', 'text/javascript']
  ];
  const styles = await Promise.all(appearance.map(async ([route]) => {
    try {return await readFile(new URL('../src' + route, import.meta.url));}
    catch (error) {if (error.code !== 'ENOENT') throw error; return null;}
  }));
  const hasAppearance = styles.every(Boolean);
  appearance.forEach(([route, mime], i) => assets.set(route, {
    data: hasAppearance ? styles[i] : mime === 'text/css' ? '' : 'export const createUiAppearance = null;',
    type: mime + '; charset=utf-8'
  }));
  const secure = webOrigin.startsWith('https:') ? '; Secure' : '';
  const authority = new URL(webOrigin).host.toLowerCase();
  const readOnly=!fixtureMode&&ownerQueries({db,origin:webOrigin,file:readKeyFile,now,
    overview:at=>overview(db,false,true,at,true,evidenceSource),source:evidenceSource,revision:()=>shopRevision});

  async function authenticate(input) {
    const owner = await findOwner();
    if (!owner || input?.username !== owner.username || typeof input.password !== 'string' || input.password.length > 256 ||
        !timingSafeEqual(Buffer.from(owner.password_hash), Buffer.from(passwordHash(input.password, owner.password_hash.split(':')[0])))) {
      throw fail(401, '账号或密码有误。');
    }
    return owner.username;
  }

  async function cancelDeviceReads(tx, id) {
    await tx.query(`UPDATE operations_shops SET sync_device = NULL, sync_batch = NULL
      WHERE sync_device = $1 AND finished_at IS NULL`, [id]);
    await tx.query("UPDATE operations_shops SET auto_sync=NULL WHERE auto_sync->>'deviceId'=$1",[id]);
    await tx.query(`UPDATE operations_shops SET metric_sync=metric_sync #- '{customerUnread,ticket}'
      WHERE metric_sync->'customerUnread'->'ticket'->>'deviceId'=$1`,[id]);
  }

  async function startDeviceSession(tx, username, browserId, unreadVersion) {
    if (browserId !== undefined && (typeof browserId !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(browserId))) {
      throw fail(400, '浏览器标识无效。');
    }
    const id = browserId ? 'browser-' + hash(browserId) : token(12);
    const credential = token();
    const stamp = now();
    await tx.query(`INSERT INTO operations_devices (id, digest, label, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (id) DO UPDATE SET digest = EXCLUDED.digest, expires_at = EXCLUDED.expires_at`,
      [id, hash(credential), username, stamp, stamp + deviceSessionLifetime]);
    if (browserId) await cancelDeviceReads(tx, id);
    return {credential, username,unbindReceipt:true,autoSyncVersion:1,...(unreadVersion===1?{unreadVersion:1}:{}),
      ...(embeddedSelection?{[selection.owner?'selectionOwner':'selectionSample']:true}:{})};
  }

  const handle = async (req, res) => {
    const json = (status, data, headers = {}) => {
      res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers});
      res.end(JSON.stringify(data));
    };
    try {
      if (tls && req.headers.host?.toLowerCase() !== authority) throw fail(421, '请使用星轨运营中心配置的 HTTPS 地址。');
      const {pathname} = new URL(req.url, webOrigin);
      // Only this empty, loopback-only shell can be framed. It never reads
      // website cookies. The extension handles the three sample operations.
      if (embeddedSelection && req.method==='GET' && pathname==='/embed/tiktok-selection') {
        const params=new URL(req.url,webOrigin).searchParams;
        if (req.headers.host!==authority || params.size!==2 ||
            !/^[A-Z]{2}$/.test(params.get('country')||'') || params.get('scroll')!=='inner')
          throw fail(400,'请从星轨销量榜单打开。');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
          'Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'self' chrome-extension:; form-action 'none'"});
        return res.end(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>销量榜单 · ${selection.owner?'星轨自备清单':'星轨本机模拟'}</title>
          <link rel="stylesheet" href="/ui-theme.css"><link rel="stylesheet" href="/app.css">
          <link rel="stylesheet" href="/operations-workspace.css"><link rel="stylesheet" href="/web-layout.css">
          <link rel="stylesheet" href="/web-selection.css"><script type="module" src="/web-selection-embed.js"></script>
          </head><body><main class="operations selection-embed">
            <div id="workspace" class="operations-workspace"${selection.owner?' data-owner-list':''}>请从星轨插件的销量榜单打开。</div>
          </main></body></html>`);
      }
      if (req.method === 'GET' && assets.has(pathname)) {
        const asset = assets.get(pathname);
        res.writeHead(200, {'Content-Type': asset.type, 'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'self'; img-src 'self' https:"+
            (localPublishing?" blob:":"")+"; media-src 'self' blob:; base-uri 'self'; frame-ancestors 'none'"});
        return res.end(asset.data);
      }
      if (req.method === 'GET' && pathname === '/api/health') return json(200, {ok: true, ...(fixtureMode ? {fixtures: true} : {})});
      if(readOnly&&pathname.startsWith('/api/v1/tk/'))return await readOnly(req,new URL(req.url,webOrigin),json);
      const webLogin = pathname === '/api/v1/login';
      const deviceLogin = pathname === '/api/v1/device/login';
      const deviceHandoff = pathname === '/api/v1/device/handoff' && req.method === 'POST';
      const deviceRoute = pathname.startsWith('/api/v1/device/');
      const cookie = /(?:^|; )xinggui_session=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
      let device;
      let deviceDigest;
      if (deviceRoute) {
        if (deviceHandoff) {
          // Only the extension background exchanges the one-use code, without website cookies.
          if (req.headers.cookie || (req.headers.origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin))) {
            throw fail(403, '请通过星轨插件完成登录。');
          }
        } else if (!deviceLogin) {
          const bearer = /^Bearer ([\w-]+)$/.exec(req.headers.authorization || '')?.[1];
          if (bearer) {
            deviceDigest = hash(bearer);
            device = (await db.query('SELECT id FROM operations_devices WHERE digest = $1 AND expires_at > $2', [deviceDigest, now()])).rows[0];
          }
          if (!device) throw fail(401, '登录已失效，请在星轨插件中重新登录。');
        }
      } else {
        if (req.method !== 'GET' && req.headers.origin !== webOrigin) throw fail(403, '网页来源不匹配。');
        if (!webLogin) {
          const session = cookie && (await db.query('SELECT 1 FROM operations_sessions WHERE digest = $1 AND expires_at > $2', [hash(cookie), now()])).rows[0];
          if (!session) throw fail(401, '请登录星轨运营中心。');
        }
      }
      // A successful initial check doesn't authorize handing data to a
      // session that expired, signed out or was replaced during the read.
      // Check the original credential, never another login on the same device.
      // Writes and their receipts keep their own transactional checks.
      const readsAds=adAccess&&(pathname.startsWith('/api/v1/advertising/')||pathname==='/api/v1/publishing/records');
      const adVersion=readsAds?adAccess.scope().revision:null;
      const readsProfiles=localPublishing&&['accounts','records','times','videos'].some(name=>
        pathname==='/api/v1/publishing/'+name);
      const publisherVersion=publisherRevision;
      const recordsVersion=postRevision,timesVersion=scheduleRevision;
      const shopVersion=shopRevision;
      const replyRead=async (pending,shopScope)=>{
        const result=await pending;
        await checkSession(db,deviceRoute,deviceRoute?deviceDigest:hash(cookie),now);
        if(shopVersion!==shopRevision&&(shopScope===true||shopChanges.get(shopScope)>shopVersion))
          throw fail(409,'店铺状态已变化，请刷新后重新核对。');
        if(readsAds&&adVersion!==adAccess.scope().revision)
          throw fail(409,'广告账户连接已变化，请刷新列表再核对。');
        if(readsProfiles&&publisherVersion!==publisherRevision){
          const key=pathname==='/api/v1/publishing/videos'?result.account:'all';
          if(key==='all'||publisherChanges.get(key)>publisherVersion)
            throw fail(409,'发布账号已变化，请重新读取。');
        }
        if(pathname==='/api/v1/publishing/records'&&recordsVersion!==postRevision)
          throw fail(409,'发布记录已变化，请刷新记录。');
        if(pathname==='/api/v1/publishing/times'&&timesVersion!==scheduleRevision)
          throw fail(409,'模拟排期已变化，请刷新列表。');
        return json(200,result);
      };
      // Lock the login before any shop rows. Logout and same-device login
      // take effect before this transaction starts or after it commits.
      // Expiry can still occur at any await and must abort the entire write.
      const saveWithSession=action=>db.transaction(async tx=>{
        const expiresAt=await checkSession(tx,deviceRoute,deviceRoute?deviceDigest:hash(cookie),now,true);
        const sessionTime=()=>{
          const stamp=now();
          if(!(expiresAt>stamp))throw fail(401,'登录已失效，请重新登录。');
          return stamp;
        };
        const result=await action(tx,sessionTime);
        sessionTime();
        return result;
      });
      if (req.method === 'GET') {
        if(selection?.preview&&pathname.startsWith('/tk/selection/sample/')){
          const match=/^\/tk\/selection\/sample\/([A-Z]{2})\/(demo-\d{2})(?:\/(offer-\d{2}))?$/.exec(pathname);
          if(!match||req.url!==pathname)throw fail(404,'模拟商品不存在。');
          const html=selection.preview(match[1],match[2],match[3]);
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
            'Content-Security-Policy':"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
          return res.end(html);
        }
        if(penalty&&pathname==='/api/v1/device/penalty/missing') {
          const params=new URL(req.url,webOrigin).searchParams;
          const input=Object.fromEntries(params);
          if(Object.keys(input).length!==params.size||!/^[1-9]\d*$/.test(input.sequence))throw fail(400,'请核对补查请求。');
          input.sequence=Number(input.sequence);
          return json(200,await db.transaction(tx=>penalty.run(tx,'missing',input,deviceDigest)));
        }
        if (pathname === '/api/v1/device/product-flags') return await replyRead(productFlags(db));
        if (pathname === '/api/v1/device/health') {
          const unread=new URL(req.url,webOrigin).searchParams.get('unreadVersion')==='1';
          return await replyRead({healthEnabled:(await findOwner()).health_enabled,autoSyncVersion:1,...(unread?{unreadVersion:1}:{})});
        }
        if(pathname==='/api/v1/finance/rates'&&referenceRates&&!fixtureMode) {
          const params=new URL(req.url,webOrigin).searchParams;
          const codes=params.get('currencies');
          if(params.size!==1||!codes||!/^[A-Z]{3}(?:,[A-Z]{3})*$/.test(codes))throw fail(400,'请核对币种。');
          return await replyRead(referenceRates(codes.split(',')));
        }
        if (pathname === '/api/v1/overview' || pathname === '/api/v1/device/overview') {
          const params=new URL(req.url,webOrigin).searchParams;
          if(params.get('view')==='customerUnread'){
            if(deviceRoute)throw fail(403,'请登录网页查看未读统计。');
            return await replyRead(unreadOverview(db,hash(cookie),params.get('version'),now,sellerGrant),true);
          }
          const unreadSession=!deviceRoute&&req.headers['x-xinggui-unread']==='1'?hash(cookie):undefined;
          const result=await overview(db, fixtureMode, !deviceRoute, now(),ownerMarkers&&!deviceRoute,evidenceSource,unreadSession);
          if(localPublishing&&!deviceRoute)result.publishingSample=true;
          if(localCsv&&!deviceRoute&&result.bindings?.length)result.csvSample=true;
          if(!fixtureMode&&!deviceRoute&&result.shops.length){
            if(referenceRates)result.referenceRates=true;
            // Export the visible reading. An unrelated data update does not
            // invalidate it, but a new login or changed membership does.
            result.ownerExport=hash(JSON.stringify(['owner-export',hash(cookie),
              result.shops.map(s=>s.key),result.bindings?.map(b=>[b.bindingKey,b.revision])]));
          }
          if(sheetSites&&!deviceRoute&&result.shops.length&&result.bindings?.every(b=>b.manageable)) {
            const bound=new Set(result.bindings.flatMap(b=>b.siteKeys));
            if(bound.size===result.shops.length&&result.shops.every(shop=>shop.origin===webOrigin&&
              shop.key===operationsShopKey(shop)&&sheetSites.has(shop.key)&&bound.has(shop.key))) {
              // Rechecked from the same authenticated overview immediately before download.
              result.sheetRevision=hash(JSON.stringify(['sheet',hash(cookie),result.bindings,result.shops]));
            }
          }
          if(selection&&!deviceRoute)result[selection.owner?'selectionOwner':'selectionSample']=true;
          if(campaigns&&!deviceRoute){
            result.advertisingSample=true;
            result.sampleAdScope=adAccess.scope();
          }
          return await replyRead(result,true);
        }
        const csv=localCsv&&/^\/api\/v1\/export\/(deposits|funds|violations)$/.exec(pathname);
        if(csv){
          if(req.headers.origin&&req.headers.origin!==webOrigin||
            req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')
            throw fail(403,'网页来源不匹配。');
          const page=csv[1],params=new URL(req.url,webOrigin).searchParams;
          if(!validCsvQuery(page,params))throw fail(400,'请核对导出条件。');
          const signature=()=>csvBindings(db,page,params,hash(cookie),now);
          const before=await signature();
          const sample=await csvSample(page,Object.freeze(Object.fromEntries(params)));
          if(before!==await signature())throw fail(409,'店铺已有变化，请刷新后重试。');
          if(!Buffer.isBuffer(sample?.bytes)||!sample.bytes.length||
            sample.disposition!==undefined&&!/^[\x20-\x7e]{1,1024}$/.test(sample.disposition))
            throw fail(502,'未取得模拟文件。');
          res.writeHead(200,{'Content-Type':'text/csv','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
            'Content-Disposition':sample.disposition||'attachment'});
          return res.end(sample.bytes);
        }
        if(localPublishing&&pathname==='/api/v1/publishing/accounts')return await replyRead(publishingProfiles(db));
        if(localPublishing&&pathname==='/api/v1/publishing/records'){
          const {accounts}=await publishingProfiles(db);
          const history=published?publicationHistory(published,accounts,adAccess):{sample:true,rows:[]};
          const active=new Set(accounts.map(a=>a.key));
          const local=(await localPostHistory(db)).map(row=>active.has(row.account)?row:{...row,disconnected:true});
          return await replyRead({...history,local});
        }
        if(localPublishing&&pathname==='/api/v1/publishing/times')return await replyRead(postingTimes(db,now));
        throw fail(404, '接口不存在。');
      }
      if (req.method !== 'POST') throw fail(405, '请求方法不支持。');
      if(localPublishing&&(pathname==='/api/v1/publishing/video'||pathname==='/api/v1/publishing/cover')){
        return json(200,await receiveSample(req,pathname.endsWith('/cover'),async()=>{
          await checkSession(db,false,hash(cookie),now);
          return true;
        }));
      }
      const input = await body(req);
      if(selection&&(!deviceRoute||embeddedSelection)) {
        const endpoint=deviceRoute?'/api/v1/device/selection/':'/api/v1/selection/';
        if(pathname===endpoint+'list')return await replyRead(selection.read(input));
        if(pathname===endpoint+'sources')return await replyRead(selection.sources(input));
        if(pathname===endpoint+'favorite')return json(200,await saveWithSession(tx=>selection.favorite(tx,input)));
      }
      if(penalty&&['/api/v1/device/penalty/query','/api/v1/device/penalty/details'].includes(pathname)) {
        return json(200,await db.transaction(tx=>penalty.run(tx,pathname.split('/').at(-1),input,deviceDigest)));
      }
      if(adAccess&&pathname==='/api/v1/advertising/connection'){
        const session=hash(cookie);
        await checkSession(db,false,session,now);
        return json(200,await adAccess.change(input,session));
      }
      const adRevision=req.headers['x-xinggui-sample-revision'];
      if(studio&&pathname==='/api/v1/advertising/report'){
        const stamp=now();
        studio.settle(stamp);
        const report=advertisingReport(campaigns,input,stamp,adAccess.active());
        report.sampleAdScope=adAccess.scope();
        return await replyRead(report.disconnected?report:rules.addMembership(report));
      }
      if(rules&&pathname==='/api/v1/advertising/rules')return await replyRead(rules.read(input,now()));
      if(rules&&pathname==='/api/v1/advertising/rules-preview'){
        adAccess.authorize(adRevision);
        return await replyRead(rules.preview(input,now()));
      }
      if(rules&&(pathname==='/api/v1/advertising/rules-change'||pathname==='/api/v1/advertising/rules-receipt')){
        const auth=await db.query('SELECT expires_at FROM operations_sessions WHERE digest=$1',[hash(cookie)]);
        if(!(auth.rows[0]?.expires_at>now()))throw fail(401,'请重新登录星轨。');
        if(pathname.endsWith('/rules-change'))adAccess.authorize(adRevision);
        return json(200,pathname.endsWith('/rules-change')?rules.apply(input,now()):rules.review(input));
      }
      if(campaigns&&pathname==='/api/v1/advertising/center')return await replyRead(centerReport(input,adAccess.active()));
      if(studio&&pathname==='/api/v1/advertising/studio'){
        if(typeof input?.account==='string'&&!adAccess.has(input.account))throw fail(403,'广告账户未连接。');
        const sample=studio.read(input,now());
        sample.stores=sample.stores.filter(s=>adAccess.has(s.owner));
        return await replyRead(sample);
      }
      if(studio&&(pathname==='/api/v1/advertising/submit'||pathname==='/api/v1/advertising/receipt')){
        const auth=await db.query('SELECT expires_at FROM operations_sessions WHERE digest=$1',[hash(cookie)]);
        if(!(auth.rows[0]?.expires_at>now()))throw fail(401,'请重新登录星轨。');
        if(pathname.endsWith('/submit'))adAccess.authorize(adRevision,input?.rows);
        return json(200,pathname.endsWith('/submit')?studio.apply(input,now()):studio.review(input));
      }
      if(adChanges&&pathname==='/api/v1/advertising/adjustments'){
        adAccess.authorize(adRevision);
        return await replyRead(adChanges.history(input,adAccess));
      }
      if(adChanges&&(pathname==='/api/v1/advertising/adjust'||pathname==='/api/v1/advertising/review')){
        const auth=await db.query('SELECT expires_at FROM operations_sessions WHERE digest=$1',[hash(cookie)]);
        if(!(auth.rows[0]?.expires_at>now()))throw fail(401,'请重新登录星轨。');
        if(pathname.endsWith('/adjust'))adAccess.authorize(adRevision,input?.rows);
        return json(200,pathname.endsWith('/adjust')?adChanges.apply(input,now()):adChanges.review(input));
      }
      if(localPublishing&&pathname==='/api/v1/publishing/library')return await replyRead(sampleVideoSource(input));
      if(localPublishing&&pathname==='/api/v1/publishing/music')return await replyRead(musicSamples(input));
      if(localPublishing&&pathname==='/api/v1/publishing/videos'){
        return await replyRead(publishingVideos(db,input));
      }
      if(localPublishing&&['/api/v1/publishing/labels','/api/v1/publishing/times','/api/v1/publishing/connection',
          '/api/v1/publishing/receipts'].includes(pathname)){
        let changed=false;
        const result=await saveWithSession((tx,sessionTime)=>{
          if(pathname==='/api/v1/publishing/labels')return savePublishingLabels(tx,input,sessionTime);
          if(pathname==='/api/v1/publishing/connection')return changePublishingConnection(tx,input,now);
          const action=pathname==='/api/v1/publishing/receipts'?changePostingReceipt:changePostingTime;
          return action(tx,input,now,()=>{changed=true;});
        });
        // Replays, lookups and rolled-back transactions leave both lists valid.
        if(changed){
          if(pathname==='/api/v1/publishing/receipts')postRevision++;
          else scheduleRevision++;
        }
        if(pathname==='/api/v1/publishing/connection')publisherChanges.set(result.key,++publisherRevision);
        return json(200,result);
      }
      if(pathname==='/api/v1/products'){
        const result=productPage(db,input,evidenceSource);
        return await replyRead(localSuite&&input?.page==='products'?result.then(previewCatalog):result,input?.page!=='keywords');
      }
      if(pathname==='/api/v1/device/products/risks')return await replyRead(badgeRows(db,input,{source:evidenceSource}),input?.key);
      if(pathname==='/api/v1/device/products/own-check'){
        const saved=await saveWithSession((tx,sessionTime)=>saveOwnCheck(tx,input,sessionTime));
        return json(200,saved);
      }
      if(/^\/api\/v1\/keywords\/(add|remove|import)$/.test(pathname)){
        return json(200,await saveWithSession(tx=>changeKeyword(tx,pathname.split('/').pop(),input,now)));
      }
      if(pathname==='/api/v1/device/product-flags') {
        const flags=await saveWithSession(tx=>productFlags(tx,input));
        return json(200,flags);
      }
      if(/^\/api\/v1\/device\/products\/(preflight|begin|upload|complete|status|performance|performance-ids|performance-status)$/.test(pathname)) {
        const action=pathname.split('/').pop();
        return json(200,await db.transaction(tx=>productSync(tx,action,input,deviceDigest,now)));
      }
      if (pathname === '/api/v1/finance/details') return await replyRead(financeDetails(db,input),input?.key);
      if (pathname === '/api/v1/finance/mark') {
        if(!ownerMarkers)throw fail(403,'远程联测服务未开启人工标记。');
        return json(200,await saveWithSession((tx,sessionTime)=>
          changeDepositMarker(tx,input,async (binding,revision)=>{
            const keys=await lockBindingSites(tx,binding,revision);
            return {keys,at:sessionTime()};
          })));
      }
      if (webLogin) {
        await authenticate(input);
        const value = token();
        await db.query('INSERT INTO operations_sessions (digest, expires_at) VALUES ($1, $2)', [hash(value), now() + day]);
        return json(200, {ok: true}, {'Set-Cookie': 'xinggui_session=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400' + secure});
      }
      if (pathname === '/api/v1/logout') {
        await db.query('DELETE FROM operations_sessions WHERE digest = $1', [hash(cookie)]);
        return json(200, {ok: true}, {'Set-Cookie': 'xinggui_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict' + secure});
      }
      if (pathname === '/api/v1/handoff') {
        // Keep only the latest code on the issuing session. Web logout revokes any unclaimed code.
        const handoff = token();
        const stamp = now();
        await db.transaction(async tx => {
          const {rows:[issued]} = await tx.query(`UPDATE operations_sessions SET handoff_digest = $1, handoff_expires_at = $2
            WHERE digest = $3 AND expires_at > $4 RETURNING expires_at`, [hash(handoff), stamp + handoffLifetime, hash(cookie), stamp]);
          const at = now();
          if (!(Number(issued?.expires_at) > at && stamp + handoffLifetime > at)) throw fail(401, '登录交接已失效，请重新登录。');
        });
        return json(200, {handoff});
      }
      if (deviceHandoff) {
        const invalid = () => fail(401, '登录交接已失效，请在星轨插件中重新登录。');
        if (typeof input?.handoff !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.handoff)) throw invalid();
        if (!input.browserId) throw fail(400, '浏览器标识无效。');
        const session = await db.transaction(async tx => {
          // Keep both deadlines under the same row lock until the device and
          // its outstanding reads are settled. A late exchange rolls back both.
          const digest = hash(input.handoff);
          const {rows:[source]} = await tx.query(`SELECT handoff_expires_at, expires_at,
            (SELECT username FROM operations_owner WHERE singleton = 1) AS username
            FROM operations_sessions WHERE handoff_digest = $1 FOR UPDATE`, [digest]);
          const deadline = Math.min(Number(source?.expires_at), Number(source?.handoff_expires_at));
          if (!source?.username || !(deadline > now())) throw invalid();
          await tx.query(`UPDATE operations_sessions SET handoff_digest = NULL, handoff_expires_at = NULL
            WHERE handoff_digest = $1`, [digest]);
          const result = await startDeviceSession(tx, source.username, input.browserId,input.unreadVersion);
          if (!(deadline > now())) throw invalid();
          return result;
        });
        return json(200, session);
      }
      if (deviceLogin) {
        const user = await authenticate(input);
        return json(200, await db.transaction(tx => startDeviceSession(tx, user, input.browserId,input.unreadVersion)));
      }
      if (pathname === '/api/v1/device/logout') {
        await db.transaction(async tx => {
          const updated = await tx.query('UPDATE operations_devices SET expires_at = $1 WHERE id = $2 AND digest = $3 RETURNING id', [now(), device.id, deviceDigest]);
          if (updated.rows.length) await cancelDeviceReads(tx, device.id);
        });
        return json(200, {ok: true});
      }
      if (pathname === '/api/v1/health' || pathname === '/api/v1/device/health') {
        const enabled = input.enabled === true;
        await saveWithSession(async tx => {
          await tx.query('UPDATE operations_owner SET health_enabled = $1 WHERE singleton = 1', [enabled]);
          // Re-enabling the switch must not revive a read started before it was turned off.
          if (!enabled) await tx.query('UPDATE operations_shops SET sync_device = NULL, sync_batch = NULL WHERE finished_at IS NULL AND sync_device IS NOT NULL');
          if (!enabled) await tx.query(`UPDATE operations_shops SET
            auto_sync=CASE WHEN auto_sync->>'productEnabled'='true' OR auto_sync->>'metricEnabled'='true' OR auto_sync->>'performanceEnabled'='true'
              THEN auto_sync-'healthEnabled'-'healthAllowed' END,
            summary_request=summary_request-'healthEnabled'
            WHERE auto_sync IS NOT NULL OR summary_request ? 'healthEnabled'`);
        });
        if(!enabled)penalty?.invalidate();
        return json(200, {healthEnabled: enabled,...(deviceRoute?{autoSyncVersion:1}:{})});
      }
      if (pathname === '/api/v1/shops/remark') {
        return json(200,await db.transaction(async tx=>{
          const {rows:[auth]}=await tx.query('SELECT expires_at FROM operations_sessions WHERE digest=$1 AND expires_at>$2 FOR SHARE',[hash(cookie),now()]);
          if(!auth)throw fail(401,'请重新登录星轨。');
          const receipt=await saveShopRemark(tx,input);
          if(Number(auth.expires_at)<=now())throw fail(401,'请重新登录星轨。');
          return receipt;
        }));
      }
      if(pathname==='/api/v1/device/shops/unbind-receipt'){
        const proof=removalProof(input,deviceDigest);
        const {bindingKey,revision,requestId}=input;
        const {rows}=await db.query(`SELECT 1 FROM operations_bindings
          WHERE binding_key=$1 AND revoked AND revision=$2 AND removal_proof=$3`,[bindingKey,revision+1,proof]);
        return await replyRead(rows.length?{ok:true,bindingKey,revision,requestId}:{ok:false});
      }
      if (pathname === '/api/v1/shops/shelve' || pathname === '/api/v1/device/shops/unbind') {
        const proof=deviceRoute&&input?.requestId!==undefined?removalProof(input,deviceDigest):null;
        const keys=await db.transaction(async tx => {
          const {rows:[valid]} = deviceRoute
            ? await tx.query('SELECT expires_at FROM operations_devices WHERE digest = $1 AND expires_at > $2 FOR UPDATE', [deviceDigest, now()])
            : await tx.query('SELECT expires_at FROM operations_sessions WHERE digest = $1 AND expires_at > $2 FOR UPDATE', [hash(cookie), now()]);
          if (!valid) throw fail(401, '登录已失效，请重新登录。');
          const changed=await changeBinding(tx, input, deviceRoute, now,proof);
          // Waiting on the grant or a linked site may outlast the session.
          if (!(Number(valid.expires_at)>now())) throw fail(401, '登录已失效，请重新登录。');
          return changed;
        });
        changedShops(keys);
        penalty?.invalidate(keys);
        if(proof)return json(200,{ok:true,bindingKey:input.bindingKey,revision:input.revision,requestId:input.requestId});
        return json(200, {ok:true});
      }
      if (pathname === '/api/v1/device/shops/status') {
        const shop = sellerIdentity(input.shop);
        const {rows:[grant]} = await db.query('SELECT revoked,revision FROM operations_bindings WHERE binding_key = $1', [shop.bindingKey]);
        const status = {bound: grant?.revoked === false, ...(grant?.revoked ? {revoked:true} : {})};
        if(input.ownCheck===true&&status.bound)status.checkRevision=grant.revision;
        if(input.reconnect===true&&grant?.revoked){
          const offer=await rebindOffer(db,shop,grant,deviceDigest);
          if(offer)status.rebind={count:offer.count,ticket:offer.ticket};
        }
        // A grant may cover several sites. Badge caches require the exact, unambiguous link.
        if (input.productSite === true) {
          status.productSite = status.bound && (await badgeRows(db, {
            key: operationsShopKey(shop), bindingKey: shop.bindingKey
          }, {statusOnly:true})).enabled;
        }
        return await replyRead(status,operationsShopKey(shop));
      }
      if (pathname === '/api/v1/device/shops/bind') {
        const shop = sellerIdentity(input.shop);
        let restored;
        const result = await saveWithSession(async tx => {
          await tx.query('INSERT INTO operations_bindings (binding_key, bound_at) VALUES ($1, $2) ON CONFLICT DO NOTHING', [shop.bindingKey, now()]);
          const {rows:[grant]} = await tx.query('SELECT revoked, shelved, revision FROM operations_bindings WHERE binding_key = $1 FOR UPDATE', [shop.bindingKey]);
          if(grant.revoked||input.rebindTicket!==undefined){
            const offer=await rebindOffer(tx,shop,grant,deviceDigest);
            if(!offer||offer.ticket!==input.rebindTicket)throw fail(409,'请在原店铺重新确认绑定和恢复历史。');
            await tx.query('UPDATE operations_bindings SET revoked=false,bound_at=$2,revision=revision+1,removal_proof=NULL WHERE binding_key=$1',[shop.bindingKey,now()]);
            restored=await lockBindingSites(tx,shop.bindingKey,grant.revision+1);
          }
          const {rows} = await tx.query(`INSERT INTO operations_shops (shop_key, seller_id, region, origin, name, bound_at)
            VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (shop_key)
            DO UPDATE SET name = EXCLUDED.name RETURNING *`, [operationsShopKey(shop), shop.sellerId, shop.region, shop.origin, shop.name, now()]);
          await linkSite(tx, shop.bindingKey, rows[0].shop_key);
          await rememberSellerType(tx,rows[0].shop_key,rows[0].metric_sync??{},input.shop.sellerType);
          return shopRecord(rows[0], grant.shelved,false,now(),fixtureMode);
        });
        if(restored)changedShops(restored);
        return json(200, {shop: result});
      }
      if (pathname === '/api/v1/device/shops/ignore') {
        const {keys,ignored}=input||{};
        if(typeof ignored!=='boolean'||!Array.isArray(keys)||!keys.length||
            keys.some(key=>typeof key!=='string'||!key.trim()||key.includes('\0'))||new Set(keys).size!==keys.length)
          throw fail(400,'请重新核对勾选的店铺和忽略操作。');
        await db.transaction(async tx => {
          const {rows:[auth]}=await tx.query('SELECT expires_at FROM operations_devices WHERE digest=$1 AND expires_at>$2 FOR SHARE',[deviceDigest,now()]);
          if(!auth)throw fail(401,'登录已失效，请重新登录。');
          const locked=await tx.query('SELECT shop_key FROM operations_shops WHERE shop_key = ANY($1::text[]) ORDER BY shop_key FOR UPDATE', [keys]);
          if(locked.rows.length!==keys.length)throw fail(409,'所选店铺已变化，请刷新列表核对。');
          const removed = await tx.query(`SELECT 1 FROM operations_binding_sites l JOIN operations_bindings b USING (binding_key)
            WHERE l.shop_key = ANY($1::text[]) GROUP BY l.shop_key HAVING bool_and(b.revoked) LIMIT 1`, [keys]);
          if (removed.rows.length) throw fail(409, '所选店铺已解除绑定，请刷新列表核对。');
          await tx.query(`UPDATE operations_shops SET ignored = $1,
            auto_sync = CASE WHEN NOT $1 THEN auto_sync WHEN auto_sync->>'productEnabled'='true' OR auto_sync->>'metricEnabled'='true' OR auto_sync->>'performanceEnabled'='true'
              THEN auto_sync-'healthEnabled'-'healthAllowed' END,
            summary_request = CASE WHEN $1 THEN summary_request-'healthEnabled' ELSE summary_request END,
            sync_batch = CASE WHEN $1 AND finished_at IS NULL THEN NULL ELSE sync_batch END,
            sync_device = CASE WHEN $1 AND finished_at IS NULL THEN NULL ELSE sync_device END
            WHERE shop_key = ANY($2::text[])`, [ignored, keys]);
          if(!(Number(auth.expires_at)>now()))throw fail(401,'登录已失效，请重新登录。');
        });
        changedShops(keys);
        if(ignored)penalty?.invalidate(keys);
        return json(200, {ok: true});
      }
      if((input?.task!==undefined||input?.unreadVersion!==undefined||input?.unreadShop!==undefined)&&
          ['/api/v1/device/auto/start','/api/v1/device/auto/finish','/api/v1/device/summary/status'].includes(pathname)){
        if(input.task!=='customerUnread'||input.unreadVersion!==1)throw fail(400,'请核对未读统计版本。');
        if(pathname.endsWith('/start')){
          const shop=sellerIdentity(input.unreadShop);
          if(!sellerGrant(shop.bindingKey))return json(200,{skipped:'unbound'});
          return json(200,await saveWithSession((tx,time)=>reserveUnread(tx,operationsShopKey(shop),shop.bindingKey,
            device.id,deviceDigest,time,input.resumeMetrics===true)));
        }
        return json(200,await saveWithSession((tx,time)=>finishUnread(tx,input,deviceDigest,time,pathname.endsWith('/status'))));
      }
      if(pathname==='/api/v1/device/auto/start'){
        const shop=sellerIdentity(input?.shop);
        if(!sellerGrant(shop.bindingKey))return json(200,{skipped:'unbound'});
        return json(200,await saveWithSession((tx,time)=>reserveAuto(tx,operationsShopKey(shop),shop.bindingKey,device.id,deviceDigest,time,input)));
      }
      if(pathname==='/api/v1/device/auto/finish'){
        return json(200,await saveWithSession((tx,time)=>releaseAuto(tx,input,deviceDigest,time)));
      }
      if(pathname==='/api/v1/device/sync/status'||pathname==='/api/v1/device/summary/status'){
        return json(200,await saveWithSession((tx,time)=>readReceipt(tx,input,deviceDigest,time,pathname.endsWith('/summary/status'))));
      }
      if (pathname === '/api/v1/device/summary/start' || pathname === '/api/v1/device/summary/finish') {
        const result = await saveWithSession(async tx => {
          if (pathname.endsWith('/start')) {
            const shop = sellerIdentity(input?.shop);
            if (!sellerGrant(shop.bindingKey)) return {skipped:'unbound'};
            const start=await startShopSummary(tx, operationsShopKey(shop), shop.bindingKey, deviceDigest, input.observedAt, now, input.financeVersion,input.productVersion,input);
            return start.sequence && input.productVersion===1 ? {...start,productVersion:1}:start;
          }
          return finishShopSummary(tx, input, deviceDigest, now, fixtureMode);
        });
        return json(200, result);
      }
      if (pathname === '/api/v1/device/sync/start') {
        const stamp = now();
        const current = sellerIdentity(input.shop);
        const key = operationsShopKey(current);
        // Even an ignored or recently read site may have just been linked.
        // Recheck expiry on those early returns as well.
        const result = await saveWithSession(async tx => {
          const automatic=input.autoId!==undefined;
          const negotiated=automatic||input.autoSyncVersion===1;
          const binding = (await tx.query('SELECT bound_at,shelved FROM operations_bindings WHERE binding_key = $1 AND NOT revoked FOR UPDATE', [current.bindingKey])).rows[0];
          if (!binding) return {skipped: 'unbound'};
          if (automatic && binding.shelved) return {skipped:'shelved'};
          const enabled = (await tx.query('SELECT health_enabled FROM operations_owner WHERE singleton = 1 FOR SHARE')).rows[0]?.health_enabled;
          if (!enabled) return {skipped: 'disabled'};
          if(!automatic)await tx.query(`INSERT INTO operations_shops (shop_key, seller_id, region, origin, name, bound_at)
            VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
          [key, current.sellerId, current.region, current.origin, current.name, binding.bound_at]);
          const shop = (await tx.query(`SELECT ignored,started_at,finished_at,auto_sync,
            sync_batch->>'autoId' AS started_by,sync_batch->>'expiresAt' AS manual_until,
            metric_sync->'login'->'snapshot' AS refresh FROM operations_shops WHERE shop_key = $1 FOR UPDATE`, [key])).rows[0];
          const refresh=automatic&&shop?.auto_sync?.loginRefresh&&shop.refresh&&shop.started_by!==input.autoId&&
            !(shop.manual_until>stamp&&shop.finished_at==null);
          if(automatic){
            if(!liveAuto(shop?.auto_sync,input.autoId,deviceDigest,now(),'healthEnabled',current.bindingKey))return {skipped:'unbound'};
            if(!refresh&&shop.started_at!=null && Number(shop.started_at)+HEALTH_SYNC_INTERVAL>stamp)
              return {skipped:'interval',nextSyncAt:Number(shop.started_at)+HEALTH_SYNC_INTERVAL};
          }else await linkSite(tx, current.bindingKey, key);
          if (shop.ignored) return {skipped: 'ignored'};
          // Keep the pre-upgrade interval until it expires. R4 has no grant on its clock rows.
          const cutoff = stamp - HEALTH_SYNC_INTERVAL;
          const force=automatic?!!refresh:input.force===true;
          if (!force) {
            const legacy = await tx.query(`SELECT 1 FROM operations_sync_clocks
              WHERE shop_key = $1 AND device_id = $2 AND attempted_at > $3`, [key, device.id, cutoff]);
            if (legacy.rows.length) return {skipped: 'interval'};
          }
          const clock = await tx.query(`INSERT INTO operations_grant_clocks
            (device_id, binding_key, seller_id, region, attempted_at) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (device_id, binding_key, seller_id, region) DO UPDATE SET attempted_at = EXCLUDED.attempted_at
            WHERE $6 OR operations_grant_clocks.attempted_at <= $7 RETURNING attempted_at`,
          [device.id, current.bindingKey, current.sellerId, current.region, stamp, force, cutoff]);
          if (!clock.rows.length) return {skipped: 'interval'};
          const batch = negotiated||input.batchSize===HEALTH_BATCH_SIZE ? {owner:deviceDigest,
            ...(input.batchSize===HEALTH_BATCH_SIZE?{batchId:token(16)}:{}),
            ...(automatic?{autoId:input.autoId}:negotiated?{expiresAt:stamp+hour}:{})} : null;
          const {rows} = await tx.query(`UPDATE operations_shops SET sync_sequence = sync_sequence + 1, sync_device = $2,
            started_at = $3, finished_at = NULL, sync_batch = $4 WHERE shop_key = $1 RETURNING sync_sequence`,
            [key, device.id, stamp, batch&&JSON.stringify(batch)]);
          return {sequence: rows[0].sync_sequence, ...(batch?.batchId ? {batchId:batch.batchId, batchSize:HEALTH_BATCH_SIZE} : {})};
        });
        return json(200, result);
      }
      if (pathname === '/api/v1/device/sync/finish' || pathname === '/api/v1/device/sync/batch') {
        const split = pathname.endsWith('/batch');
        const key = String(input.key || '');
        let fresh;
        if (!Number.isSafeInteger(input.sequence)) throw fail(400, '同步编号无效。');
        const receipt = await db.transaction(async tx => {
          const {rows:[auth]} = await tx.query('SELECT expires_at FROM operations_devices WHERE digest=$1 AND expires_at>$2 FOR SHARE', [deviceDigest, now()]);
          if (!auth) throw fail(401, '登录已失效，请重新登录。');
          // Take the account lock before the site lock, in the same order as the toggle.
          const enabled = (await tx.query('SELECT health_enabled FROM operations_owner WHERE singleton = 1 FOR SHARE')).rows[0]?.health_enabled;
          if (!enabled) return {saved:false};
          const {rows} = await tx.query('SELECT * FROM operations_shops WHERE shop_key = $1 FOR UPDATE', [key]);
          const shop = rows[0];
          if (!shop || shop.ignored || shop.sync_sequence !== input.sequence || shop.sync_device !== device.id) return {saved:false};
          const batch = shop.sync_batch;
          if (batch?.batchId !== input.batchId || (batch && batch.owner !== deviceDigest) ||
              batch?.autoId!==input.autoId || (batch?.autoId&&!liveAuto(shop.auto_sync,batch.autoId,deviceDigest,now(),'healthEnabled')) ||
              (batch?.expiresAt<=now() && shop.finished_at===null) ||
              (split ? !batch?.batchId || (shop.finished_at !== null && !batch.hashes) : batch?.hashes)) return {saved:false};
          const stamp = now();
          if (!(Number(auth.expires_at) > stamp)) throw fail(401, '登录已失效，请重新登录。');
          const part = split && acceptHealthBatch(batch, input, stamp, cleanSnapshot);
          if (split && !part.next) return part.receipt;
          if (shop.finished_at !== null) return {saved:true};
          // Older saved sections may have only the last successful read time.
          if (OPERATIONS_SECTIONS.some(type => (shop.snapshot[type]?.attemptedAt ?? shop.snapshot[type]?.observedAt) > stamp)) return {saved:false};
          if (split && !part.completed) {
            await tx.query('UPDATE operations_shops SET sync_batch = $1 WHERE shop_key = $2', [JSON.stringify(part.next), key]);
          } else {
            if (!split && batch?.batchId && (input.snapshot?.violations?.records?.length ?? 0) +
                (input.snapshot?.reviews?.records?.length ?? 0) > HEALTH_BATCH_SIZE) throw fail(400, '请分批同步记录。');
            const incoming = split ? part.completed : cleanSnapshot(input, stamp);
            const snapshot = mergeOperationsSnapshot(shop.snapshot, incoming, {newerSequence:true});
            const final = split ? part.next : batch;
            await tx.query(`UPDATE operations_shops SET snapshot = $1, finished_at = $2, sync_batch = $4,
              metric_sync=metric_sync #- '{login,snapshot}' WHERE shop_key = $3`,
              [JSON.stringify(snapshot), stamp, key, final && JSON.stringify(final)]);
            if (penalty && incoming.violations.complete) fresh = snapshot;
          }
          if (!(Number(auth.expires_at) > now())) throw fail(401, '登录已失效，请重新登录。');
          return split ? part.receipt : {saved:true};
        });
        const penaltySample=fresh&&penalty.offer({key,sequence:input.sequence,snapshot:fresh,deviceDigest});
        return json(200, {...receipt,...(penaltySample?{penaltySample}:{})});
      }
      throw fail(404, '接口不存在。');
    } catch (error) {
      if (!error.status) console.error(error);
      if (!res.headersSent) json(error.status || 500, {error: error.status ? error.message : '运营中心暂时无法处理请求。'});
    }
  };
  const server=tls ? createHttpsServer({minVersion: 'TLSv1.2', ...tls}, handle) : createHttpServer(handle);
  if(rules){
    const cleanup=setInterval(()=>rules.expire(now()),3600000);
    cleanup.unref();
    server.once('close',()=>clearInterval(cleanup));
  }
  return server;
}

const closeServer = server => new Promise((done, reject) => server.close(error => error ? reject(error) : done()));

export async function lockDatabaseDirectory(directory) {
  // The listener belongs to the process and the OS releases it even after a forced stop.
  const windows = process.platform === 'win32';
  const key = hash(windows ? directory.toLowerCase() : directory);
  const address = (windows ? '\\\\.\\pipe\\xinggui-operations-' : '\0xinggui-operations-') + key;
  const lock = createLockServer(socket => socket.destroy());
  lock.listen(address);
  try {await once(lock, 'listening');}
  catch (error) {
    if (error.code === 'EADDRINUSE') throw new Error('这个数据库目录已经由另一个星轨运营中心进程使用。');
    throw error;
  }
  return () => closeServer(lock);
}

async function openDatabase(env) {
  const embedded = env.XINGGUI_OPERATIONS_DB_DIR;
  const fixture = env.XINGGUI_OPERATIONS_TEST_DB;
  if (embedded && fixture) throw new Error('请只配置一个星轨数据库目录。');
  if (embedded || fixture) {
    const {PGlite} = await import('@electric-sql/pglite');
    if (fixture) return {db: new PGlite(fixture)};
    const directory = resolve(embedded);
    await mkdir(directory, {recursive: true});
    const canonical = await realpath(directory);
    const release = await lockDatabaseDirectory(canonical);
    try {return {db: new PGlite(canonical), release};}
    catch (error) {await release(); throw error;}
  }
  if (!env.DATABASE_URL && !env.PGHOST) throw new Error('请配置本地数据库目录或 PostgreSQL 连接。');
  const pool = new Pool({connectionString: env.DATABASE_URL});
  return {db: {
    exec: sql => pool.query(sql),
    query: (sql, args) => pool.query(sql, args),
    close: () => pool.end(),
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
  }};
}

const loopback = host => ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host.toLowerCase());

async function startFromEnvironment(env) {
  const port = Number(env.XINGGUI_OPERATIONS_PORT || 4336);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('星轨监听端口无效。');
  const host = env.XINGGUI_OPERATIONS_HOST || '127.0.0.1';
  const origin = new URL(env.XINGGUI_OPERATIONS_ORIGIN || 'http://127.0.0.1:' + port);
  if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('请填写星轨运营中心的完整服务来源地址，只包含协议、主机和端口。');
  }
  const pfx = env.XINGGUI_OPERATIONS_CERT_PFX;
  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && env.XINGGUI_OPERATIONS_TEST_DB && loopback(origin.hostname) && loopback(host) && !pfx)) {
    throw new Error('共享服务需要使用 HTTPS 地址。');
  }
  if (pfx && Number(origin.port || 443) !== port) throw new Error('HTTPS 地址中的端口必须与监听端口一致。');
  if (!pfx && !loopback(host)) throw new Error('监听局域网地址需要配置 PFX 证书。');
  if (env.XINGGUI_OPERATIONS_PASSWORD?.length > 256) throw new Error('星轨账号密码不能超过 256 个字符。');
  const tls = pfx ? {pfx: await readFile(resolve(pfx)), passphrase: env.XINGGUI_OPERATIONS_CERT_PASSWORD} : undefined;
  const {db, release} = await openDatabase(env);
  const closeDatabase = async () => {
    try {await db.close();}
    finally {await release?.();}
  };
  let server;
  try {
    server = await createOperationsService({db, webOrigin: origin.origin, tls, requireOwner: true,
      referenceRates:cachedQuotes(),
      username: env.XINGGUI_OPERATIONS_USERNAME, password: env.XINGGUI_OPERATIONS_PASSWORD,
      pluginSite: env.XINGGUI_OPERATIONS_PLUGIN_SITE,
      ownerData:await loadOwnerData(env.XINGGUI_OPERATIONS_OWNER_DATA),
      readKeyFile:loopback(host)?env.XINGGUI_OPERATIONS_READ_KEY_FILE:undefined,
      fixtureMode: env.XINGGUI_OPERATIONS_FIXTURES === '1'});
    server.listen(port, host);
    await once(server, 'listening');
  } catch (error) {
    await closeDatabase();
    throw error;
  }
  console.log('星轨运营中心 ' + origin.origin);
  let shuttingDown = false;
  const stop = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {await closeServer(server);}
    finally {await closeDatabase();}
  };
  for (const signal of [...(process.platform === 'win32' ? ['SIGBREAK'] : []), 'SIGINT', 'SIGTERM']) {
    process.on(signal, () => {void stop().catch(error => {console.error(error.message); process.exitCode = 1;});});
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {await startFromEnvironment(process.env);}
  catch (error) {console.error(error.message); process.exitCode = 1;}
}
