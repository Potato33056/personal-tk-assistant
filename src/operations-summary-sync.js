import {isLocalShop,operationsShopKey} from './operations-model.js';
import {normalizeProductCount, readShopMetric} from './operations-summary-read.js';
import {isRateLimited, shopHealthPacer} from './shop-health-adapter.js';
import {uploadCatalog} from './operations-product-sync.js';

const interval = 15 * 60 * 60 * 1000;
const backoff = [5, 15, 30, 60].map(minutes => minutes * 60000);
export const groups = ['identity', 'sps', 'growth', 'deposit', 'funds', 'health', 'violations'];
const changed = () => Object.assign(new Error('首屏所属的账号、页面或店铺已切换。'), {scopeChanged:true});

export function matchesReceipt({sourceUrl, rawCount}, context, total, shop) {
  const count = normalizeProductCount(rawCount);
  if (count === null || total !== count || context?.sellerId !== shop.sellerId ||
      context.origin !== shop.origin || (context.region && context.region.toUpperCase().replace(/^LOCAL-/, '') !== shop.region)) return false;
  let source;
  try {source = new URL(sourceUrl);} catch {return false;}
  const matches = (name, value) => source.searchParams.getAll(name).length === 1 && source.searchParams.get(name) === value;
  return !source.username && !source.password && source.origin === shop.origin &&
    source.pathname === '/api/v1/product/local/products/list' && matches('oec_seller_id', shop.sellerId) &&
    matches('page_number', '1') && matches('tab_id', '2');
}

// Save only the receipt coordinates. A missing reply may mean the service
// already committed the data, so query its decision before another attempt.
export async function summaryReceipt(local,send,scope,pendingKey,{sequence,group}) {
  const answer=await send('summary/status',{...scope,sequence});
  if(!Array.isArray(answer?.groups)&&answer?.groups!==null)return;
  await local.remove(pendingKey);
  return {saved:!!answer.groups?.includes(group)};
}

export function summaryWriter(local,send,scope,pendingKey,sequence,autoId) {
  return async patch=>{
    const marker={sequence,group:patch.group};
    await local.set({[pendingKey]:marker});
    let reply;
    try {reply=await send('summary/finish',{key:scope.key,sequence,...(autoId?{autoId}:{}),...patch});}
    catch(error){if(error.scopeChanged||[401,403,409].includes(error.status))throw error;}
    if(typeof reply?.saved!=='boolean'){
      try{return await summaryReceipt(local,send,scope,pendingKey,marker);}
      catch(error){if(error.scopeChanged||[401,403,409].includes(error.status))throw error;return;}
    }
    await local.remove(pendingKey);
    return reply;
  };
}

// Compatibility with services that only support product-linked summaries.
export async function syncDueShopMetrics({bound, clockKey, local, save, now, accountScope, read = readShopMetric,
  pace = shopHealthPacer(), financeVersion = 0, healthEnabled = true, healthSynced = false}) {
  const clocks = (await local.get(clockKey))[clockKey] || {};
  const observedAt = now();
  const due = groups.filter(group => {
    if (group === 'deposit' && isLocalShop(bound.shop)) return false;
    if (!healthEnabled && (group === 'health' || group === 'violations')) return false;
    if (healthSynced && group === 'health') return false;
    if (financeVersion !== 1 && (group === 'deposit' || group === 'funds')) return false;
    const clock = clocks[group];
    return (clock?.successAt == null || observedAt - clock.successAt >= interval) &&
      observedAt >= (clock?.retryAt || 0);
  });
  let partial = false;
  for (const [index, group] of due.entries()) {
    await bound.assertPage();
    let value, failure;
    try {
      value = await read(bound, group, {pace, accountScope, financeVersion, now});
      if (group === 'deposit' && value === null) continue;
    } catch (error) {
      if (error.scopeChanged || error.productReadMessage) throw error;
      failure = error;
    }
    const verificationRequired = failure?.manualVerification;
    let stop = false;
    try {
      await bound.assertPage();
      if (failure || Object.keys(value).length) {
        try {
          const receipt = await save({group, observedAt, ...(failure ? {failed:true} : {value})});
          if (receipt?.saved !== true) return receipt?.saved === false ? 'partial' : 'unconfirmed';
        } catch (error) {
          if (error.scopeChanged || [401,403,409].includes(error.status)) throw error;
          // Never retry a possibly accepted write as a failed observation.
          if (!isRateLimited(failure)) failure = error;
        }
      }
    } finally {
      // The original shop still owes the wait even if a newer page or device won the write.
      if (failure) {
        stop = isRateLimited(failure);
        const fails = (clocks[group]?.fails || 0) + 1;
        const retryAt = now() + (stop ? 3600000 : backoff[Math.min(3, fails - 1)]);
        clocks[group] = {...clocks[group], fails, retryAt};
        if (stop) {
          for (const rest of due.slice(index + 1)) clocks[rest] = {...clocks[rest], retryAt};
        }
        await local.set({[clockKey]:clocks});
      }
    }
    if (!failure) {
      clocks[group] = {successAt:now()};
      await local.set({[clockKey]:clocks});
    }
    if (verificationRequired || failure?.manualVerification) return 'blocked';
    if (stop) return 'partial';
    if (failure || value?.funds?.statement_error || value?.funds?.payouts_error || value?.funds?.payouts_capped ||
        value?.deposit_account?.flows_error || value?.deposit_account?.refunds_error || value?.flows_capped || value?.refunds_capped) partial = true;
  }
  return partial ? 'partial' : 'completed';
}

export function createShopSummarySync({chrome, storedSession, request, bindSeller, fromApp, now = Date.now, read, refreshRisks}) {
  const active = new Map();
  const latest = new Map();
  let order = 0;
  return async function begin(sender, epoch) {
    const tabId = sender.tab?.id;
    if (!Number.isInteger(tabId) || !fromApp(sender) || sender.id !== chrome.runtime.id) return;
    const generation = ++order;
    const startedAt = now();
    const connection = await storedSession();
    if (!connection?.credential) return;
    const currentFrame = () => chrome.webNavigation.getFrame({tabId, frameId:0});
    const frame = await currentFrame();
    if (!frame?.documentId || frame.url !== sender.tab.url) return;
    const bound = await bindSeller(sender, epoch);
    const {bindingKey, sellerId, region, origin} = bound.shop;
    if (!bindingKey || bound.tabId !== tabId || bound.url !== frame.url) return;
    const key = operationsShopKey(bound.shop);
    const clockKey = 'operationsShopMetrics:' + JSON.stringify([connection.origin, connection.username, bindingKey, key]);
    if (generation < latest.get(clockKey)) return;
    latest.set(clockKey, generation);

    const assertPage = async () => {
      await bound.assertPage();
      const [current, session] = await Promise.all([currentFrame(), storedSession()]);
      if (current?.documentId !== frame.documentId || current.url !== bound.url ||
          session?.credential !== connection.credential || session.origin !== connection.origin ||
          session.username !== connection.username || latest.get(clockKey) !== generation) throw changed();
    };

    let used = false;
    return async function report(receipt, context, total, catalog) {
      if (used || !matchesReceipt(receipt, context, total, bound.shop)) return;
      used = true;
      const work = (active.get(clockKey) || Promise.resolve()).catch(() => {}).then(async () => {
        await assertPage();
        await bound.assertCurrent();
        await assertPage();
        const start = await request(connection, 'summary/start', {
          shop:{bindingKey, sellerId, region, origin}, observedAt:startedAt, financeVersion:1, autoSyncVersion:1, metricVersion:1,
          ...(catalog && !catalog.closed ? {productVersion:1}:{})
        });
        if (!Number.isSafeInteger(start?.sequence) || start.sequence < 1) return;
        const save = async patch => {
          await assertPage();
          return request(connection, 'summary/finish', {key, sequence:start.sequence, ...patch});
        };
        const result = await save({group:'count', observedAt:startedAt, value:{count:total}});
        if (result?.saved !== true) return;
        if (catalog && start.productVersion === 1) {
          catalog.enable(async items => {
            await assertPage();
            await bound.assertCurrent();
            return uploadCatalog({items,total,scope:{key,bindingKey,sequence:start.sequence},
              account:[connection.origin,connection.username],local:chrome.storage.local,assertPage,now,
              request:(route,body)=>request(connection,route,body),
              refresh:async()=>refreshRisks?.(connection,bound,assertPage)});
          });
        } else catalog?.discard();
        if (start.metricVersion === 1) return;
        const metricScope = {...bound, documentId:frame.documentId, sourceUrl:receipt.sourceUrl,
          payoutRateChars:start.payoutRateChars, assertPage};
        await syncDueShopMetrics({bound:metricScope, clockKey, local:chrome.storage.local, now, save, read,
          accountScope:connection.credential, financeVersion:start.financeVersion, healthEnabled:start.healthEnabled!==false});
      });
      active.set(clockKey, work);
      try {await work;}
      finally {if (active.get(clockKey) === work) active.delete(clockKey);}
    };
  };
}
