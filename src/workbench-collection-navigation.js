const sourceHosts = ['www.shein.com.mx', 'shein.com.mx'];
const maxHops = 20;

function parsedUrl(value) {
  try { return new URL(value); } catch { return null; }
}

function sourcePage(url) {
  return url?.protocol === 'https:' && !url.port && sourceHosts.includes(url.hostname);
}

function locationLabel(url) {
  if (!url || !['http:', 'https:'].includes(url.protocol)) return '';
  if (!sourcePage(url)) return url.origin;
  const sid = url.pathname.match(/-p-(\d{1,20})\.html$/)?.[1];
  const verification = url.pathname.match(/^\/(?:risk\/challenge|captcha|user\/auth\/login|login)(?=\/|$)/i)?.[0];
  return url.origin + (sid ? `/p-p-${sid}.html` : verification || '/');
}

function initiatorOrigin(value) {
  if (value === 'null') return value;
  const url = parsedUrl(value);
  if (url?.protocol === 'chrome-extension:') return `chrome-extension://${url.hostname}`;
  return ['http:', 'https:'].includes(url?.protocol) ? url.origin : '';
}

export function observeCollectionNavigation({chromeApi, tabId, url, now, onUrlChanged}) {
  const original = parsedUrl(url);
  const from = locationLabel(original);
  const hops = [], disposers = [];
  let dispatchAt, omitted = 0;

  function append(observer, location, fields = {}) {
    if (dispatchAt === undefined || !location) return;
    if (hops.length >= maxHops) { omitted++; return; }
    hops.push({observer, at: now(), url: location, ...fields});
  }

  function listen(event, listener, filter) {
    if (!event?.addListener || !event.removeListener) return;
    try {
      if (filter) event.addListener(listener, filter);
      else event.addListener(listener);
      disposers.push(() => event.removeListener(listener));
    } catch {
      // Diagnostics can degrade when a browser API is unavailable.
    }
  }

  const requestFilter = {tabId, urls: sourceHosts.map(host => `https://${host}/*`), types: ['main_frame']};
  const navigationFilter = {url: sourceHosts.map(host => ({schemes: ['https'], hostEquals: host}))};
  const frame = details => details.tabId === tabId && details.frameId === 0;

  const request = (observer, details) => {
    if (!frame(details) || details.type !== 'main_frame') return;
    const url = parsedUrl(details.url);
    if (!sourcePage(url)) return;
    const initiator = initiatorOrigin(details.initiator);
    const redirectTo = locationLabel(parsedUrl(details.redirectUrl));
    append(observer, locationLabel(url), {
      requestId: details.requestId,
      browserAt: details.timeStamp,
      ...(initiator ? {initiator} : {}),
      ...(redirectTo ? {redirectTo} : {}),
      ...(Number.isInteger(details.statusCode) ? {httpStatus: details.statusCode} : {})
    });
  };

  const navigation = (observer, details) => {
    if (!frame(details)) return;
    const url = parsedUrl(details.url);
    if (!sourcePage(url)) return;
    append(observer, locationLabel(url), {
      browserAt: details.timeStamp,
      transitionType: details.transitionType,
      transitionQualifiers: details.transitionQualifiers
    });
  };

  listen(chromeApi.webRequest?.onBeforeRequest, details => request('webRequest.onBeforeRequest', details), requestFilter);
  listen(chromeApi.webRequest?.onBeforeRedirect, details => request('webRequest.onBeforeRedirect', details), requestFilter);
  listen(chromeApi.webNavigation?.onBeforeNavigate, details => navigation('webNavigation.onBeforeNavigate', details), navigationFilter);
  listen(chromeApi.webNavigation?.onCommitted, details => navigation('webNavigation.onCommitted', details), navigationFilter);
  listen(chromeApi.webNavigation?.onHistoryStateUpdated, details => navigation('webNavigation.onHistoryStateUpdated', details), navigationFilter);
  listen(chromeApi.tabs.onUpdated, (id, change) => {
    if (id !== tabId || dispatchAt === undefined || !change?.url) return;
    onUrlChanged(change.url);
    append('tabs.onUpdated', locationLabel(parsedUrl(change.url)));
  });

  return {
    begin() { dispatchAt = now(); return dispatchAt; },
    finish(pageNavigation, lastUrl) {
      for (const dispose of disposers.splice(0)) dispose();
      if (dispatchAt === undefined) return {};
      const last = locationLabel(parsedUrl(lastUrl));
      if (last && last !== from && !hops.some(hop => hop.url === last)) append('tabs.get', last);
      return {
        dispatchAt,
        ...(hops.length || pageNavigation ? {navigationDiagnostics: {from, hops, omitted, ...(pageNavigation ? {pageNavigation} : {})}} : {})
      };
    }
  };
}

export function describeCollectionNavigation({hops, omitted, pageNavigation}) {
  const messages = hops.map((hop, index) => [
    `${index + 1}/${hops.length} ${new Date(hop.at).toISOString()}`,
    hop.observer,
    hop.redirectTo ? `${hop.url} → ${hop.redirectTo}` : hop.url,
    hop.httpStatus && `HTTP ${hop.httpStatus}`,
    hop.requestId && `请求 ${hop.requestId}`,
    hop.observer.startsWith('webRequest.') && `请求发起来源 ${hop.initiator ?? '未提供'}`,
    hop.transitionType && `导航类型 ${hop.transitionType}`,
    hop.transitionQualifiers?.join(', ')
  ].filter(Boolean).join(' · '));
  if (pageNavigation) {
    const {at, from, to, navigationType, userInitiated, sameDocument, stack} = pageNavigation;
    messages.push([
      `${new Date(at).toISOString()} · navigation.navigate · ${from} → ${to}`,
      navigationType && `页面导航类型 ${navigationType}`,
      typeof userInitiated === 'boolean' && `页面标记用户发起 ${userInitiated}`,
      typeof sameDocument === 'boolean' && `同一文档 ${sameDocument}`,
      stack?.length && `观测堆栈 ${stack.join(' → ')}`
    ].filter(Boolean).join(' · '));
  }
  if (omitted) messages.push(`另有 ${omitted} 条导航事件超过记录上限。`);
  return messages;
}
