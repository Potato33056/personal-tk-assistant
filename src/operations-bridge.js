import {HEALTH_BATCH_SIZE, HEALTH_SYNC_INTERVAL, UNCONFIRMED_BIND, UNCONFIRMED_HEALTH_SYNC, healthSyncBatches, matchesOperationsProfile, normalizeOperationsOrigin, operationsProtocol, operationsShopKey, operationsSnapshot, packagedOrigin, sharedHealthSnapshot, sharedShopMetrics} from './operations-model.js';
import {createShopSummarySync} from './operations-summary-sync.js';
import {createProductRiskBridge} from './operations-product-risk.js';
import {createPenaltyFlow} from './operations-penalty-flow.js';
import {createAutoSync,autoStatusKey,dueAlarm,recoveryAlarm} from './operations-auto-sync.js';
import {createUnreadSync,unreadAlarm,unreadRecovery} from './operations-unread-sync.js';

const sessionKey = 'operationsAccountSession';
const browserKey = 'operationsBrowserId';
const loginKey = 'operationsLoginPreferences';
const websiteKey = 'operationsWebsiteLogin';
// R5 test profiles can have the same HTTPS origin. A first login in the full
// build establishes the new session without discarding task records or clocks.
const stamp = packagedOrigin ? {fixedOrigin: true} : {};
// An upgrade may retain a previous service address. Ignore it without deleting user data.
function savedProfile(value) {
  if (!value?.origin) return;
  try {
    const origin = normalizeOperationsOrigin(value.origin);
    return origin === value.origin ? value : {...value, origin};
  } catch {return undefined;}
}
const scopedLogin = value => matchesOperationsProfile(value) ? savedProfile(value) : undefined;
export async function readOperationsSession(chrome) {
  return scopedLogin((await chrome.storage.local.get(sessionKey))[sessionKey]);
}
const loginPath = '/?auth=login&from=tk-plugin';
const authLock = 'operations-account-auth';
const tabKey = 'operationsSellerTab';
const tabShopKey = id => 'operationsCurrentShop:' + id;
const sellerKey = 'operationsObservedSeller';
const alarmName = 'operations-health-sync';
const loginAlarm = 'operations-login-recovery';
const settingsLifetime = 6 * 60 * 60 * 1000;
const unconfirmedStart = '未能确认同步请求，未读取店铺健康数据。';
const unknownBinding = '未能确认授权状态，请先刷新列表核对。';
const accountKey = connection => JSON.stringify([connection.origin, connection.username]);
const localSelectionOrigin = origin => {
  try {
    const url=new URL(origin);
    return url.origin===origin && ['http:','https:'].includes(url.protocol) &&
      ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  } catch {return false;}
};
const settingsKey = connection => 'operationsHealth:' + accountKey(connection);

function syncKey(connection, shop) {
  return 'operationsSync:' + JSON.stringify([
    connection.origin, connection.username, shop.bindingKey, shop.sellerId, shop.region
  ]);
}

// Runs in an isolated world in the specific tab opened by Personal Center.
// Only a success/failure signal crosses into the page. No device token or password does.
function listenForWebsiteLogin(expectedUrl) {
  if (window !== top || location.href !== expectedUrl) return;
  document.addEventListener('xinggui:website-login', async () => {
    delete document.documentElement.dataset.xingguiLoginReady;
    let ok = false;
    try {
      if (location.href !== expectedUrl) return;
      const response = await fetch('/api/v1/handoff', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}',
        credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(20000)
      });
      if (response.ok) {
        const {handoff} = await response.json();
        const result = await chrome.runtime.sendMessage({type: 'OPERATIONS_WEBSITE_HANDOFF', handoff});
        ok = result?.ok === true;
      }
    } catch { /* Only report status to the page. */ }
    finally {document.dispatchEvent(new Event(ok ? 'xinggui:login-ok' : 'xinggui:login-error'));}
  }, {once: true});
  document.documentElement.dataset.xingguiLoginReady = '1';
  document.dispatchEvent(new Event('xinggui:login-ready'));
}

function sharedShop(shop) {
  if(!shop)return shop;
  return {...shop,
    ...(shop.snapshot?{snapshot:sharedHealthSnapshot(shop.snapshot)}:{}),
    ...(shop.summary?{summary:sharedShopMetrics(shop.summary)}:{})};
}

async function operationsRequest(connection, route, input) {
  const result = await fetch(connection.origin + '/api/v1/device/' + route, {
    ...(input === undefined ? {} : {method: 'POST', body: JSON.stringify(input)}),
    headers: {'Content-Type': 'application/json', ...(connection.credential ? {Authorization: 'Bearer ' + connection.credential} : {})},
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
  });
  if (!result.ok) {
    const response = await result.json().catch(() => null);
    throw Object.assign(new Error(response?.error || '星轨运营中心请求失败。'), {status: result.status});
  }
  const response = await result.json();
  if (route === 'shops/bind' && response?.shop) response.shop = sharedShop(response.shop);
  if ((route === 'overview' || route === 'health') && Array.isArray(response?.shops)) {
    response.shops = response.shops.map(sharedShop);
  }
  return response;
}

export function createOperationsBridge({chrome, bindSeller, bindCachedSeller, readHealth, readMetric, readUnread, isMerchant, discoverSellers, now = () => Date.now()}) {
  const pending = new Map();
  const local = chrome.storage.local;
  const storedSession = () => readOperationsSession(chrome);
  const websiteLogin = async () => scopedLogin((await chrome.storage.session.get(websiteKey))[websiteKey]);
  async function stopAutomatic(){
    if(!automatic)return;
    automatic.cancel();
    await chrome.storage.session.remove(autoStatusKey);
    await chrome.alarms.clear(dueAlarm);
    await chrome.alarms.clear(recoveryAlarm);
    await chrome.alarms.clear(loginAlarm);
    if(readUnread){
      await chrome.alarms.clear(unreadAlarm);
      await chrome.alarms.clear(unreadRecovery);
    }
  }
  async function activateAlarm() {
    const minutes = HEALTH_SYNC_INTERVAL / 60000;
    if (!await chrome.alarms.get?.(alarmName)) {
      await chrome.alarms.create(alarmName, {delayInMinutes: minutes, periodInMinutes: minutes});
    }
  }
  const appUrl = new URL(chrome.runtime.getURL('app.html'));
  const fromApp = sender => {
    try {const url = new URL(sender.url);return url.protocol === appUrl.protocol && url.host === appUrl.host && url.pathname === appUrl.pathname;}
    catch {return false;}
  };
  const assertAccount = (connection, message) => {
    if (connection.origin !== message.accountOrigin || connection.username !== message.accountUsername) {
      throw Object.assign(new Error('星轨账号或运营中心地址已切换，请刷新后重试。'), {status: 409});
    }
  };

  function assertCurrentSession(connection, current) {
    if (!current?.credential) throw Object.assign(new Error('请登录星轨运营中心。'), {status:401});
    if (connection.credential !== current.credential || accountKey(connection) !== accountKey(current)) {
      throw Object.assign(new Error('星轨登录状态已变化，请刷新列表。'), {status:409});
    }
  }

  async function request(connection, route, input) {
    if ((await storedSession())?.credential !== connection.credential) {
      throw Object.assign(new Error('请登录星轨运营中心。'), {status: 401});
    }
    try {return await operationsRequest(connection, route, input);}
    catch (error) {
      if (error.status === 401) await navigator.locks.request(authLock, async () => {
        if ((await storedSession())?.credential !== connection.credential) return;
        await chrome.storage.local.remove(sessionKey);
        await stopAutomatic();
        await chrome.alarms.clear(alarmName);
      });
      throw error;
    }
  }

  // A timeout or an unreadable response does not tell us whether the server committed a write.
  async function healthRequest(connection, route, input, uncertain) {
    try {return await request(connection, route, input);}
    catch (error) {
      if (error.status === 408 || error.status >= 500 || error instanceof SyntaxError || error instanceof TypeError ||
          ['AbortError','TimeoutError'].includes(error.name) ||
          /^(?:failed to fetch|signal timed out|the operation timed out)\.?$/i.test(error.message)) {
        throw Object.assign(new Error(uncertain), {status:error.status});
      }
      throw error;
    }
  }

  async function sendHealth(connection, bound, ticket, snapshot) {
    const batches = ticket.batchId && healthSyncBatches(snapshot);
    if (!batches || batches.length === 1) {
      const reply = await healthRequest(connection, 'sync/finish', {...ticket, snapshot}, UNCONFIRMED_HEALTH_SYNC);
      if (typeof reply?.saved !== 'boolean' || reply.skipped || reply.error) throw new Error(UNCONFIRMED_HEALTH_SYNC);
      return reply;
    }
    for (const batch of batches) {
      if (batch.part > 1) await bound.assertCurrent();
      const reply = await healthRequest(connection, 'sync/batch', {...ticket, ...batch}, UNCONFIRMED_HEALTH_SYNC);
      if (!reply || reply.skipped || reply.error) throw new Error(UNCONFIRMED_HEALTH_SYNC);
      if (reply.saved === false && reply.received == null) return {saved:false};
      const last = batch.part === batches.length;
      if (reply.received !== batch.part || reply.saved !== last) {
        throw new Error(UNCONFIRMED_HEALTH_SYNC);
      }
      if (last) return reply;
    }
  }

  // Order setting reads and writes so an earlier overview cannot undo a later toggle.
  let settingsQueue = Promise.resolve();
  let settingsRevision = 0;
  function withSettings(operation) {
    const result = settingsQueue.then(operation);
    settingsQueue = result.catch(() => {});
    return result;
  }

  const products=createProductRiskBridge({chrome,storedSession,request,bindSeller,isMerchant,now});
  const penalty=createPenaltyFlow({local,storedSession,request,now});
  const automatic=discoverSellers && createAutoSync({chrome,storedSession,request,discoverSellers,
    runShort:readUnread&&createUnreadSync({chrome,request,read:readUnread}),shortAlarm:unreadAlarm,shortRecovery:unreadRecovery,
    observeSeller,cachedSellers,collect,checkReceipt,refreshRisks:products.refresh,now,readMetric});
  // An extension update can retain a login from before automatic scheduling.
  // Share a single probe. A legacy service can be upgraded while this worker is still running.
  let negotiated;
  async function supportsAuto(connection){
    if(!automatic)return false;
    if(connection.autoSyncVersion===1)return true;
    if(negotiated?.credential!==connection.credential||negotiated?.retryAt<=now()){
      const probe=request(connection,'health').then(reply=>reply?.autoSyncVersion===1,async error=>{
        if(error.status===404)return false;
        await automatic.retryOnDisconnect(connection,error);
        throw error;
      });
      const entry={credential:connection.credential,probe};
      negotiated=entry;
      probe.then(supported=>{if(!supported)entry.retryAt=now()+300000;},
        ()=>{if(negotiated===entry)negotiated=undefined;});
    }
    return negotiated.probe;
  }
  async function trigger(connection,options={}){
    // A retained login must not probe the service after its origin permission was revoked.
    if(automatic&&connection.autoSyncVersion!==1&&!await chrome.permissions.contains({origins:[connection.origin+'/*']}))
      return {skipped:'permission'};
    if(await supportsAuto(connection)){
      const loginRefresh=connection.loginRefresh===true&&!options.afterHealth;
      return automatic.scan(connection,{...options,loginRefresh,
        onLoginChecked:loginRefresh&&!options.page?()=>navigator.locks.request(authLock,async()=>{
          const current=await storedSession();
          assertCurrentSession(connection,current);
          if(!current.loginRefresh)return;
          delete current.loginRefresh;
          delete current.sellerOrigins;
          await local.set({[sessionKey]:current});
          await chrome.alarms.clear(loginAlarm);
        }):undefined});
    }
    if(options.alarm){
      const [bound]=await cachedSellers(connection,new Set(),()=>{},true);
      if(bound)return collect(connection,bound);
      return;
    }
    if(options.bound)return;
    if(options.page){
      const {sender,epoch}=options.page;
      return collect(connection,await observeSeller(connection,sender,epoch));
    }
    return collectObserved(connection);
  }

  async function readSettings(connection, route, input) {
    let result;
    try {result = await request(connection, route, input);}
    catch (error) {
      if (route !== 'health' || input !== undefined || error.status !== 404) throw error;
      // R4 exposes this flag with the shared list only.
      result = await request(connection, 'overview');
    }
    const current = await storedSession();
    if (route === 'overview') assertCurrentSession(connection, current);
    if (typeof result.healthEnabled === 'boolean' && current?.credential === connection.credential) {
      await local.set({[settingsKey(connection)]: {enabled: result.healthEnabled, checkedAt: now()}});
      settingsRevision++;
    }
    return result;
  }

  function healthEnabled(connection, force) {
    return withSettings(async () => {
      const key = settingsKey(connection);
      const cached = (await local.get(key))[key];
      const age = now() - cached?.checkedAt;
      if (!force && typeof cached?.enabled === 'boolean' && age >= 0 && age < settingsLifetime) return cached.enabled;
      try {
        const result = await readSettings(connection, 'health');
        if (typeof result.healthEnabled !== 'boolean') throw new Error('未能确认店铺健康统计状态。');
        return result.healthEnabled;
      } catch (error) {
        if (error.status === 401 || typeof cached?.enabled !== 'boolean') throw error;
        // Keep the old timestamp so an unsuccessful refresh is retried.
        return cached.enabled;
      }
    });
  }

  // Serialize hint updates across sites. A hint is never proof of a login or binding.
  const observations=new Map(),merchants=new Map();
  let hintsQueue=Promise.resolve();
  function editHints(connection,edit){
    const work=hintsQueue.then(async()=>{
      const hints=await readHints();
      assertCurrentSession(connection,await storedSession());
      const next=edit(hints);
      if(!next)return;
      if(next.length)await local.set({[sellerKey]:next});
      else await local.remove(sellerKey);
    });
    hintsQueue=work.catch(()=>{});
    return work;
  }
  async function readHints(){
    const value=(await local.get(sellerKey))[sellerKey];
    return (Array.isArray(value)?value:[value]).filter(h=>h?.shop?.bindingKey&&h.shop.sellerId&&
      h.shop.region&&h.shop.origin&&(!packagedOrigin||h.fixedOrigin===true)&&isMerchant(h.pageOrigin));
  }
  const sameSite=(a,b)=>a.bindingKey===b.bindingKey&&operationsShopKey(a)===operationsShopKey(b);
  // A cached read must also notice A → B → A when both changes happened between
  // two of its identity calls. Pin the observation, not just the final seller ID.
  function identify(url,shop){
    const previous=merchants.get(url);
    if(previous&&sameSite(previous,shop))return previous;
    const identity={...shop};
    merchants.set(url,identity);
    return identity;
  }
  function rememberSeller(connection,pageOrigin,shop,valid){
    const account=accountKey(connection);
    const {bindingKey,sellerId,region,origin}=shop;
    return editHints(connection,hints=>{
      if(!valid())return;
      const hint={...stamp,account,pageOrigin,shop:{bindingKey,sellerId,region,origin}};
      return [hint,...hints.filter(h=>h.account!==account||h.pageOrigin!==pageOrigin||!sameSite(shop,h.shop))];
    });
  }
  async function observeSeller(connection, sender, epoch) {
    const currentTabKey = tabShopKey(sender.tab.id);
    const revision=Symbol();
    observations.set(currentTabKey,revision);
    const bound=await bindSeller(sender,epoch);
    assertCurrentSession(connection,await storedSession());
    const account = accountKey(connection);
    const current=()=>observations.get(currentTabKey)===revision;
    if(!current())throw Object.assign(new Error('店铺已切换。'),{scopeChanged:true});
    await chrome.storage.session.set({[currentTabKey]: {account, epoch, url: bound.url, key: operationsShopKey(bound.shop)}});
    const origin=new URL(bound.url).origin;
    identify(origin,bound.shop);
    await rememberSeller(connection,origin,bound.shop,current);
    return bound;
  }

  async function collectObserved(connection) {
    const tab = (await chrome.storage.session.get(tabKey))[tabKey];
    if (!tab || (await chrome.tabs.get(tab.id))?.url !== tab.url) return;
    const bound = await observeSeller(connection, {tab: {id: tab.id}}, tab.epoch);
    return collect(connection, bound);
  }

  async function cachedSellers(connection,excluded,failed,legacy=false) {
    if(!bindCachedSeller)return [];
    const account=accountKey(connection),sites=[];
    const hints=(await readHints()).filter(h=>h.account===account);
    const origins=new Set(hints.map(h=>h.pageOrigin));
    // A verified top frame can have closed between merchant and plugin login.
    if(!legacy&&connection.loginRefresh)for(const url of connection.sellerOrigins??[])if(isMerchant(url))origins.add(url);
    for(const url of origins){
      if(excluded.has(url))continue;
      try{
        const candidates=hints.filter(h=>h.pageOrigin===url);
        let shop;
        const prior=merchants.get(url);
        const assertCurrent=async()=>{
          assertCurrentSession(connection,await storedSession());
          const origins=[url+'/*'];
          if(shop&&shop.origin!==url)origins.push(shop.origin+'/*');
          if(!legacy&&!await chrome.permissions.contains({origins}))
            throw Object.assign(new Error('商家站点权限已撤销。'),{sellerPermission:true,scopeChanged:true});
          if(shop&&(merchants.get(url)!==shop||!(await readHints()).some(h=>h.account===account&&h.pageOrigin===url&&sameSite(shop,h.shop))))
            throw Object.assign(new Error('定时检查的店铺身份已变更。'),{scopeChanged:true});
        };
        await assertCurrent();
        const bound=await bindCachedSeller({url,assertCurrent});
        if(merchants.get(url)!==prior&&!sameSite(merchants.get(url),bound.shop)){
          await failed({scopeChanged:true});
          continue;
        }
        shop=identify(url,bound.shop);
        if(candidates.length&&!candidates.some(h=>sameSite(bound.shop,h.shop))){
          await failed({scopeChanged:true});
        }else{
          if(!candidates.length)await rememberSeller(connection,url,bound.shop,()=>true);
          await assertCurrent();
          // Only this verified path can run without a merchant document. A lost
          // tab during an ordinary read must never become a background grant.
          sites.push(legacy?bound:{...bound,tabless:true});
        }
      }catch(error){await failed(error);}
      if(legacy)break;
    }
    return sites;
  }

  // Persist only a ticket, never the payload. A lost final receipt can then be
  // checked once on the next event, including after a service worker restart.
  const receiptKey=(connection,shop)=>'operationsHealthReceipt:'+JSON.stringify([accountKey(connection),shop.bindingKey,operationsShopKey(shop)]);
  async function checkReceipt(connection,bound){
    const key=receiptKey(connection,bound.shop);
    const ticket=(await local.get(key))[key];
    if(!ticket)return;
    const uncertain=()=>Object.assign(new Error(UNCONFIRMED_HEALTH_SYNC),{uncertain:true});
    let receipt;
    try{receipt=await request(connection,'sync/status',ticket);}
    catch(error){if([401,403,409].includes(error.status))throw error;throw uncertain();}
    if(!receipt||receipt.error||receipt.sequence!==ticket.sequence||
        (receipt.saved!==true&&!(receipt.saved===false&&receipt.terminal===true)))throw uncertain();
    assertCurrentSession(connection,await storedSession());
    const current=(await local.get(key))[key];
    if(current?.sequence!==ticket.sequence||current.batchId!==ticket.batchId)throw uncertain();
    await local.remove(key);
    if(receipt.saved===true)return {saved:true,problems:[],recordCount:null};
  }
  async function collect(connection, bound, {force = false,autoId,loginRefresh=false,onSnapshot} = {}) {
    const key = operationsShopKey(bound.shop);
    const modern=!!autoId||await supportsAuto(connection);
    const clockKey = syncKey(connection, bound.shop)+(modern?':'+bound.shop.origin:'');
    const sharedKey = JSON.stringify([connection.credential, clockKey]);
    const active = pending.get(sharedKey);
    if (active) {
      const result = await active.work;
      if (key !== active.key || (force && !active.force && ['interval', 'disabled'].includes(result.skipped))) {
        return collect(connection, bound, {force,autoId,loginRefresh,onSnapshot});
      }
      return result;
    }
    const work = (async () => {
      if (!autoId && !await healthEnabled(connection, force)) return {skipped: 'disabled'};
      if(modern&&!autoId){
        const confirmed=await checkReceipt(connection,bound);
        if(confirmed)return confirmed;
      }
      const clock = (await local.get(clockKey))[clockKey];
      if (!force && !(autoId && loginRefresh) && clock?.nextSyncAt > now()) return {skipped: 'interval'};
      await penalty.before(connection,bound.shop);
      await bound.assertCurrent();
      const nextSyncAt = now() + HEALTH_SYNC_INTERVAL;
      const revision = settingsRevision;
      const start = await healthRequest(connection, 'sync/start',
        {shop: bound.shop, force, batchSize: HEALTH_BATCH_SIZE,...(autoId?{autoId}:modern?{autoSyncVersion:1}:{})}, unconfirmedStart);
      if (!start || start.error || (start.skipped &&
          (typeof start.skipped !== 'string' || start.sequence != null))) throw new Error(unconfirmedStart);
      if (start.skipped === 'disabled') {
        await withSettings(async () => {
          if (revision === settingsRevision) {
            await local.set({[settingsKey(connection)]: {enabled: false, checkedAt: now()}});
            settingsRevision++;
          }
        });
      }
      if (start.skipped) return {skipped:start.skipped};
      const {sequence} = start;
      if (!Number.isSafeInteger(sequence) || sequence <= 0) throw new Error(unconfirmedStart);
      const ticket = {key, sequence,...(autoId?{autoId}:{})};
      // Older services acknowledge just the sequence. A partial batch ticket is not a legacy reply.
      if ('batchId' in start || 'batchSize' in start) {
        if (start.batchSize !== HEALTH_BATCH_SIZE || typeof start.batchId !== 'string' || !start.batchId.trim()) {
          throw new Error(unconfirmedStart);
        }
        ticket.batchId = start.batchId;
      }
      assertCurrentSession(connection, await storedSession());
      let snapshot, rateLimited, deniedParts;
      try {
        // Reserve the interval before the first request, including failed attempts.
        await local.set({[clockKey]: {lastSentAt: clock?.lastSentAt || 0, nextSyncAt}});
        const result = await readHealth(bound, {expected: bound.shop}, connection.credential);
        await bound.assertCurrent();
        const {violations:main,score,reviews,stats} = result.readStatus;
        deniedParts = result.readStatus.deniedParts;
        if (main.requestFailed && !score && !stats && !reviews?.complete && !deniedParts?.length)
          throw Object.assign(new Error(main.error || '违规记录读取失败。'),{rateLimited:result.readStatus.rateLimited});
        rateLimited = result.readStatus.rateLimited;
        snapshot = operationsSnapshot(result);
      } catch (error) {
        // A missing merchant identity is not a failed read attributed to the previous shop.
        if (error.scopeChanged || error.productReadMessage) throw error;
        const detail = {error: error.message};
        await request(connection, 'sync/finish', {...ticket,
          snapshot: {violations: detail, reviews: detail, score: detail, stats: detail}}).catch(() => {});
        throw error;
      }
      const marker=receiptKey(connection,bound.shop);
      // Cover the gap between the health upload and acquiring a metrics lease.
      // The alarm rediscovers live pages and asks for due work, never replays data.
      if(modern&&force&&!rateLimited)await automatic.recheck(connection).catch(()=>{});
      if(modern)await local.set({[marker]:{key,sequence,...(ticket.batchId?{batchId:ticket.batchId}:{})}});
      let result;
      try{
        result=await sendHealth(connection, bound, ticket, snapshot);
        if(modern)await local.remove(marker);
      }catch(error){
        if(!modern||error.message!==UNCONFIRMED_HEALTH_SYNC){
          if(modern)await local.remove(marker);
          throw error;
        }
        result=await checkReceipt(connection,bound);
        if(!result)throw error;
      }
      if (result.saved === true) await local.set({[clockKey]: {lastSentAt: now(), nextSyncAt}});
      // The summary uses the same merchant endpoints. A denial is local to
      // this round, never part of the stored snapshot or the upload.
      if(result.saved===true)onSnapshot?.(deniedParts?{...snapshot,deniedParts}:snapshot);
      if(result.penaltySample&&result.saved===true&&!rateLimited) {
        // Receipt for this primary read is final. An optional fixture
        // lookup cannot fail or replay the primary sync.
        penalty.after(connection,bound,{key,sequence,job:result.penaltySample,saved:result.saved,rateLimited})
          .catch(()=>{});
      }
      const problems = [
        ...(!snapshot.violations.complete ? ['违规记录'] : []),
        ...(snapshot.score.error ? ['健康分'] : []),
        ...(!snapshot.reviews.complete ? ['差评'] : []),
        ...(snapshot.stats.error ? ['商责差评率'] : [])
      ];
      const recordCount = result.saved === true && snapshot.violations.complete && Array.isArray(snapshot.violations.records)
        ? snapshot.violations.records.length : null;
      return {saved: result.saved, problems, recordCount, ...(autoId?{scoreRead:snapshot.score.complete}:{}),
        ...(rateLimited ? {rateLimited: true} : {})};
    })();
    pending.set(sharedKey, {work, force, key});
    try {return await work;}
    finally {if (pending.get(sharedKey)?.work === work) pending.delete(sharedKey);}
  }

  async function signIn(origin, route, input) {
    const browserId = (await chrome.storage.local.get(browserKey))[browserKey] || crypto.randomUUID();
    const result = await operationsRequest({origin}, route, {...input, browserId,...(readUnread?{unreadVersion:1}:{})});
    if (!result?.username || !result.credential) throw new Error('登录未完成，请重新登录。');
    const previous = await storedSession();
    const next = {...stamp, origin, credential: result.credential, username: result.username};
    if(result.autoSyncVersion===1)next.autoSyncVersion=1;
    if(readUnread&&result.unreadVersion===1)next.unreadVersion=1;
    const repeated=previous?.credential===next.credential&&accountKey(previous)===accountKey(next);
    if(automatic){
      if(!repeated||previous.loginRefresh)next.loginRefresh=true;
      if(repeated&&previous.sellerOrigins)next.sellerOrigins=previous.sellerOrigins;
      const tab=(await chrome.storage.session.get(tabKey))[tabKey];
      if(tab?.sellerOrigins){
        next.sellerOrigins=tab.sellerOrigins;
        delete tab.sellerOrigins;
        await chrome.storage.session.set({[tabKey]:tab});
      }
    }
    // Each explicit login gets a fresh UI generation. Never expose the
    // device credential to the app or the embedded selection document.
    if((result.selectionSample===true||result.selectionOwner===true) && localSelectionOrigin(origin)) next.selectionId=crypto.randomUUID();
    if(next.selectionId&&result.selectionOwner===true)next.selectionOwner=true;
    if(result.unbindReceipt===true)next.unbindSession=crypto.randomUUID();
    await chrome.storage.session.remove(websiteKey);
    if(!repeated)await stopAutomatic();
    await chrome.storage.local.set({[sessionKey]: next, [browserKey]: browserId, [loginKey]: {origin, username: result.username}});
    await chrome.storage.local.remove('operationsDevice');
    await activateAlarm();
    if(next.loginRefresh)await chrome.alarms.create(loginAlarm,{when:now()+300000});
    if (previous && previous.origin !== origin) await operationsRequest(previous, 'logout', {}).catch(() => {});
    return next;
  }

  // Outside of this explicit, single-use grant the default is always to refuse.
  async function openLogin(origin) {
    if (await storedSession()) throw new Error('插件已登录，请刷新个人中心。');
    const tab = await chrome.tabs.create({url: 'about:blank'});
    await chrome.storage.session.set({[websiteKey]: {...stamp, origin, tabId: tab.id}});
    try {await chrome.tabs.update(tab.id, {url: origin + loginPath});}
    catch (error) {await chrome.storage.session.remove(websiteKey); throw error;}
  }
  chrome.webNavigation?.onDOMContentLoaded?.addListener(details => {
    if (details.frameId !== 0 || !details.documentId) return;
    void navigator.locks.request(authLock, async () => {
      const grant = await websiteLogin();
      if (!grant || grant.documentId || details.tabId !== grant.tabId ||
          details.url !== grant.origin + loginPath || await storedSession()) return;
      await chrome.storage.session.set({[websiteKey]: {...grant, documentId: details.documentId}});
      await chrome.scripting.executeScript({
        target: {tabId: details.tabId, documentIds: [details.documentId]},
        world: 'ISOLATED', func: listenForWebsiteLogin, args: [details.url]
      });
    }).catch(() => {}); // A closed or navigated tab has no authority to complete login.
  }, {url: [{pathEquals: '/', queryEquals: loginPath.slice(2)}]});
  chrome.tabs?.onRemoved?.addListener(tabId => {
    observations.delete(tabShopKey(tabId));
    void chrome.storage.session.remove(tabShopKey(tabId));
    void navigator.locks.request(authLock, async () => {
      if ((await websiteLogin())?.tabId === tabId) await chrome.storage.session.remove(websiteKey);
    }).catch(() => {});
  });

  async function redeemWebsiteLogin(message, sender) {
    const denied = new Error('本次网站登录已失效，请从个人中心重新打开。');
    if (sender.frameId !== 0 || !sender.tab?.id || !sender.documentId ||
        typeof message.handoff !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(message.handoff)) throw denied;
    const grant = await websiteLogin();
    if (!grant || grant.tabId !== sender.tab.id || grant.documentId !== sender.documentId ||
        sender.url !== grant.origin + loginPath || await storedSession()) throw denied;
    const frame = await chrome.webNavigation.getFrame({tabId: grant.tabId, frameId: 0});
    if (!frame || frame.documentId !== sender.documentId || frame.url !== sender.url ||
        !await chrome.permissions.contains({origins: [grant.origin + '/*']})) throw denied;
    await chrome.storage.session.remove(websiteKey);
    return signIn(grant.origin, 'handoff', {handoff: message.handoff});
  }

  // Call under authLock. Only a confirmed current-grant removal clears the seller identity.
  async function signOut(connection, clearSeller) {
    if (connection) {
      try {
        const result = await operationsRequest(connection, 'logout', {});
        if (clearSeller && result?.ok !== true) throw new Error('退出结果待核对。');
      } catch (error) {if (error.status !== 401) throw error;}
    }
    if (clearSeller) {
      observations.clear();
      await editHints(connection,hints=>hints.filter(h=>h.account!==accountKey(connection)||h.shop.bindingKey!==clearSeller));
      await chrome.storage.session.remove(tabKey);
      const keys = Object.keys(await chrome.storage.session.get(null));
      for (const key of keys) if (key.startsWith(tabShopKey(''))) await chrome.storage.session.remove(key);
    }
    await chrome.storage.session.remove(websiteKey);
    await local.remove(sessionKey);
    await stopAutomatic();
    await chrome.alarms.clear(alarmName);
  }

  async function unbind(connection, message, sender) {
    const {bindingKey, revision, currentBindingKey} = message;
    if(connection.unbindSession!==message.unbindSession)
      throw Object.assign(new Error('登录状态已变化，请重新核对授权。'),{status:409});
    if (!bindingKey || !currentBindingKey || !Number.isSafeInteger(revision)) throw new Error('请刷新后核对店铺授权。');
    const bound = await bindSeller(sender, message.contextEpoch);
    if (bound.shop.bindingKey !== currentBindingKey) {
      throw Object.assign(new Error('当前店铺已切换，请刷新授权列表。'), {status:409});
    }
    await bound.assertCurrent();
    const input={bindingKey,revision};
    if(connection.unbindSession)input.requestId=crypto.randomUUID();
    const matches=value=>value?.ok===true && (!input.requestId ||
      (value.requestId===input.requestId&&value.bindingKey===bindingKey&&value.revision===revision));
    let receipt;
    try{receipt=await request(connection,'shops/unbind',input);}
    catch(error){
      if(!input.requestId||error.status&&error.status!==408&&error.status<500)throw error;
    }
    // Read once on a lost or ambiguous response. Never replay the removal.
    if(input.requestId&&!matches(receipt)){
      assertCurrentSession(connection,await storedSession());
      receipt=await request(connection,'shops/unbind-receipt',input);
    }
    if(!matches(receipt))throw new Error('解绑结果待核对。');
    if((await storedSession())?.credential!==connection.credential)return {unbound:true,accountChanged:true};
    automatic?.cancel();
    products.invalidate(bindingKey);
    if (bindingKey !== currentBindingKey) {
      await editHints(connection,hints=>{
        const kept=hints.filter(h=>h.account!==accountKey(connection)||h.shop.bindingKey!==bindingKey);
        if(kept.length!==hints.length)return kept;
      });
      return {unbound:true};
    }
    // The seller or plugin session can change while the service is processing the write.
    try {
      return await navigator.locks.request(authLock, async () => {
        if ((await storedSession())?.credential !== connection.credential) return {unbound:true, accountChanged:true};
        await bound.assertCurrent();
        await signOut(connection, bindingKey);
        return {unbound:true, signedOut:true};
      });
    } catch {
      return {unbound:true, logoutUnconfirmed:true};
    }
  }

  async function send(message, sender) {
    if(message.type==='OPERATIONS_PRODUCT_RISKS')return products.load(message,sender);
    if (message.type === 'OPERATIONS_WEBSITE_HANDOFF') {
      const connection = await navigator.locks.request(authLock, () => redeemWebsiteLogin(message, sender));
      void trigger(connection).catch(() => {});
      return null;
    }
    if (message.type === 'OPERATIONS_AUTO') {
      if (sender.frameId !== 0 || !sender.tab?.id || !sender.documentId) return {skipped: 'page'};
      const frame = await chrome.webNavigation.getFrame({tabId: sender.tab.id, frameId: 0});
      if (!frame || frame.documentId !== sender.documentId || !isMerchant(frame.url)) return {skipped: 'page'};
      try{if(new URL(frame.url).origin!==new URL(sender.url).origin)return {skipped:'page'};}
      catch{return {skipped:'page'};}
      const epoch = message.contextEpoch;
      const connection = await storedSession();
      const tab={id:sender.tab.id,url:frame.url,epoch};
      if(automatic&&!connection){
        const previous=(await chrome.storage.session.get(tabKey))[tabKey];
        tab.sellerOrigins=[...new Set([...(previous?.sellerOrigins??[]),new URL(frame.url).origin])];
      }
      await chrome.storage.session.set({
        [tabKey]: tab,
        [tabShopKey(sender.tab.id)]: null
      });
      if (!connection) return {skipped: 'login'};
      return trigger(connection,{page:{sender,epoch},resumeMetrics:message.resumeMetrics===true});
    }
    if (!fromApp(sender)) throw new Error('请在星轨工作台操作。');
    if (message.type === 'OPERATIONS_LOGIN' || message.type === 'OPERATIONS_OPEN_LOGIN') {
      const origin = normalizeOperationsOrigin(message.origin);
      const allowed = await chrome.permissions.contains({origins: [origin + '/*']});
      if (!allowed) throw new Error('请授予星轨运营中心访问权限。');
      if (message.type === 'OPERATIONS_OPEN_LOGIN') return navigator.locks.request(authLock, () => openLogin(origin));
      const connection = await navigator.locks.request(authLock, async () => {
        // An empty login form may have been waiting for a permission prompt
        // while a different tab finished signing in. Recheck under the lock.
        if (message.onlyWhenSignedOut && await storedSession())
          throw Object.assign(new Error('另一页面已登录，已保留当前账号。'), {status:409});
        return signIn(origin, 'login', {username: message.username, password: message.password});
      });
      void trigger(connection).catch(() => {});
      return {origin, username: connection.username};
    }
    if (message.type === 'OPERATIONS_LOGOUT') {
      await navigator.locks.request(authLock, async () => {
        const connection = await storedSession();
        if (connection) assertAccount(connection, message);
        await signOut(connection);
      });
      return null;
    }
    const connection = await storedSession();
    if (message.type === 'OPERATIONS_SELECTION') {
      const active=connection?.selectionId && localSelectionOrigin(connection.origin) &&
        sender.id===chrome.runtime.id && (sender.frameId===0 || sender.tab?.url?.startsWith(connection.origin+'/'));
      if(message.action==='open')return active?{origin:connection.origin,selectionId:connection.selectionId,...(connection.selectionOwner?{owner:true}:{})}:null;
      if(!active || message.selectionId!==connection.selectionId)
        throw Object.assign(new Error('本机选品登录已变化，请重新打开销量榜单。'),{status:401});
      if(!['list','sources','favorite'].includes(message.action)||!message.input||typeof message.input!=='object')
        throw new Error('不支持此选品操作。');
      const data=await request(connection,'selection/'+message.action,message.input);
      assertCurrentSession(connection,await storedSession());
      if(!(connection.selectionOwner?data?.owner===true:data?.sample===true)||data.site!==message.input.site)throw new Error('请重新查询当前站点。');
      return data;
    }
    if (message.type === 'OPERATIONS_CONNECTION') {
      const profile = connection || savedProfile((await chrome.storage.local.get(loginKey))[loginKey]);
      const origin = packagedOrigin || profile?.origin || '';
      return {...stamp, ...(packagedOrigin ? {operationsProtocol} : {}), authenticated: Boolean(connection), origin, username: profile?.origin === origin ? profile.username || '' : ''};
    }
    if (!connection) throw Object.assign(new Error('请登录星轨运营中心。'), {status: 401});
    assertAccount(connection, message);
    if(message.type==='OPERATIONS_OWN_CHECK'){
      const bound=await bindSeller(sender,message.contextEpoch),{shop}=bound;
      if(operationsShopKey(shop)!==message.key)throw new Error('店铺已变化，检测结果只保留在本机。');
      assertCurrentSession(connection,await storedSession());
      if(message.action==='prepare'){
        const status=await request(connection,'shops/status',{shop,ownCheck:true});
        assertCurrentSession(connection,await storedSession());
        return {revision:status.bound?status.checkRevision:null};
      }
      if(message.action!=='save'||!Number.isInteger(message.revision))throw new Error('请重新核对店铺授权。');
      const {requestId,productId,signature,titleHit,imageHit,score,checkedAt}=message.receipt;
      const reply=await request(connection,'products/own-check',{key:message.key,bindingKey:shop.bindingKey,
        revision:message.revision,requestId,productId,signature,titleHit,imageHit,score,checkedAt});
      assertCurrentSession(connection,await storedSession());
      if(reply?.saved!==true||reply.requestId!==requestId)throw new Error('未确认运营中心收到结果。');
      if(reply.matched)await products.refresh(connection,bound,bound.assertPage).catch(()=>{});
      return {saved:true,matched:reply.matched===true};
    }
    if(message.type==='OPERATIONS_PRODUCT_FLAGS'){
      const flags=await products.flags(connection,message.name===undefined?undefined:{name:message.name,enabled:message.enabled});
      if(message.name==='product_auto_sync_enabled'&&automatic){
        automatic.cancel();
        void trigger(connection).catch(()=>{});
      }
      return flags;
    }
    if (message.type === 'OPERATIONS_OVERVIEW') {
      const result = await withSettings(() => readSettings(connection, 'overview'));
      if(automatic){
        const notice=(await chrome.storage.session.get(autoStatusKey))[autoStatusKey];
        if(notice?.account===accountKey(connection))result.autoStatus=notice.message;
      }
      if (message.includeCurrentBinding && sender.tab?.id && result.bindings?.length) {
        if(connection.unbindSession)result.unbindSession=connection.unbindSession;
        // The label is advisory. Recheck the actual seller before and after removal.
        try {
          const bound = await bindSeller(sender, message.contextEpoch);
          await bound.assertPage();
          result.currentBindingKey = bound.shop.bindingKey;
        } catch {result.currentBindingKey = '';}
      }
      if (message.includeCurrentShop && sender.tab?.id) {
        // Used for pinning only. Binding and writes always re-read the merchant identity.
        const key = tabShopKey(sender.tab.id);
        const cached = (await chrome.storage.session.get(key))[key];
        result.currentShopKey = cached && cached.account === accountKey(connection) &&
          cached.epoch === message.contextEpoch && cached.url === sender.tab.url ? cached.key : '';
      }
      // The same username may have a new session by the time seller identity
      // and the current tab have been resolved.
      assertCurrentSession(connection, await storedSession());
      return result;
    }
    if (message.type === 'OPERATIONS_UNBIND') return unbind(connection, message, sender);
    if (message.type === 'OPERATIONS_IGNORE'){
      const result=await request(connection,'shops/ignore',{keys:message.keys,ignored:message.ignored});
      automatic?.cancel();
      if(automatic)void trigger(connection).catch(()=>{});
      return result;
    }
    if (message.type === 'OPERATIONS_HEALTH') {
      const result = await withSettings(() => readSettings(connection, 'health', {enabled: message.enabled}));
      automatic?.cancel();
      if(!result.healthEnabled&&automatic)void trigger(connection).catch(()=>{});
      if (result.healthEnabled) void (async () => {
        if(await supportsAuto(connection))return automatic.scan(connection);
        if (sender.tab?.id && isMerchant(sender.tab.url)) {
          const bound = await observeSeller(connection, sender, message.contextEpoch);
          return collect(connection, bound);
        }
        return collectObserved(connection);
      })().catch(() => {});
      return result;
    }
    const bound = await observeSeller(connection, sender, message.contextEpoch);
    if (message.type === 'OPERATIONS_CURRENT_SHOP') {
      const status = await healthRequest(connection, 'shops/status', {shop: bound.shop,reconnect:true}, unknownBinding);
      await bound.assertPage();
      if(status?.revoked){
        const rebind=status.rebind;
        if(!rebind?.ticket||!Number.isSafeInteger(rebind.count)||rebind.count<1)
          throw new Error('该授权已解除，请从原绑定站点确认重新绑定。');
        return {shop:bound.shop,alreadyBound:false,rebind};
      }
      if (typeof status?.bound !== 'boolean' || status.error) throw new Error(unknownBinding);
      return {shop: bound.shop, alreadyBound:status.bound};
    }
    if (message.type === 'OPERATIONS_BIND' || message.type === 'OPERATIONS_SYNC') {
      if (operationsShopKey(bound.shop) !== message.key || bound.shop.bindingKey !== message.bindingKey) {
        throw new Error('当前店铺已切换，请重新操作。');
      }
      await bound.assertCurrent();
      if (message.type === 'OPERATIONS_SYNC') {
        const sync=await collect(connection,bound,{force:true});
        if(automatic&&!sync.rateLimited)void trigger(connection,{bound,resumeMetrics:true,afterHealth:true}).catch(()=>{});
        return sync;
      }
      const result = await healthRequest(connection, 'shops/bind', {shop: bound.shop,
        ...(message.rebindTicket?{rebindTicket:message.rebindTicket}:{})}, UNCONFIRMED_BIND);
      if (!result?.shop || result.error || result.shop.key !== message.key || operationsShopKey(result.shop) !== message.key) {
        throw new Error(UNCONFIRMED_BIND);
      }
      assertCurrentSession(connection, await storedSession());
      await chrome.storage.session.set({[tabKey]: {id: sender.tab.id, url: bound.url, epoch: message.contextEpoch}});
      // The confirmed binding is part of the already requested manual sync.
      try {result.sync = await collect(connection, bound, {force: true});}
      catch (error) {
        result.sync = {error: error.message};
        if(error.scopeChanged||error.manualVerification||error.productReadMessage||error.rateLimited)return result;
      }
      if(automatic&&!result.sync.rateLimited)void trigger(connection,{bound,resumeMetrics:true,afterHealth:true}).catch(()=>{});
      return result;
    }
    throw new Error('未知运营中心操作。');
  }

  chrome.alarms?.onAlarm?.addListener(alarm => {
    const shortOnly=alarm.name===unreadAlarm||alarm.name===unreadRecovery;
    if(shortOnly&&(!automatic||!readUnread))return;
    if(!shortOnly&&![alarmName,dueAlarm,recoveryAlarm,loginAlarm].includes(alarm.name))return;
    return (async () => {
      const connection = await storedSession();
      if(connection&&shortOnly)return automatic.scan(connection,{shortOnly:true});
      if(connection)await trigger(connection,{alarm:true});
    })().catch(() => {});
  });
  async function resume(){
    const connection=await storedSession();
    if(!connection)return;
    await activateAlarm();
    if(automatic)await trigger(connection);
  }
  chrome.runtime.onStartup?.addListener(()=>resume().catch(()=>{}));
  chrome.runtime.onInstalled?.addListener(()=>resume().catch(()=>{}));
  if(automatic)globalThis.addEventListener?.('online',()=>resume().catch(()=>{}));
  // This capability stays inside the service worker. Never accept a count,
  // source URL or seller grant through an OPERATIONS_* message.
  send.beginProductList = createShopSummarySync({chrome, storedSession, request, bindSeller, fromApp, now,
    refreshRisks:products.refresh});
  return send;
}
