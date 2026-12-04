"use strict";

export function inspectPage(requestedSourceId = null, observeOnly = false, scope = {}) {
  if (location.href !== scope.url) return {status: 'sourceChanged', requestNotSent: true, scopeChanged: true};
  const {hostname, pathname, protocol} = location;
  const visible = element => element.getClientRects().length > 0
    && getComputedStyle(element).visibility === "visible";
  const normalize = text => text.replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, "").trim();
  const matchVisible = (selector, text) => [...document.querySelectorAll(selector)]
    .some(element => visible(element) && normalize(element.textContent).startsWith(text));

  if (protocol !== "https:") return {status: "unsupported"};
  if (hostname === "erp.91miaoshou.com") {
    if ([...document.querySelectorAll("input[type=password]")].some(visible)
        || matchVisible("button,a", "立即登录")) {
      return {status: "login"};
    }
    if (pathname === "/tiktok/collect_box/items" &&
        (matchVisible("label", "货源ID") || matchVisible("label", "未发布"))) {
      return {status: "erpReady"};
    }
    if (pathname.replace(/\/$/, "") === "/common_collect_box/items" && matchVisible("label", "货源ID")) {
      return {status: "commonReady"};
    }
    return {status: "erpOther"};
  }
  if (hostname !== "www.shein.com.mx" && hostname !== "shein.com.mx") {
    return {status: hostname === "shein.com" || hostname.endsWith(".shein.com") ? "region" : "unsupported"};
  }
  if (/\/risk\/challenge|\/captcha/.test(pathname)
      || [...document.querySelectorAll("iframe[src*=captcha]")].some(visible)) {
    return {status: "verification"};
  }
  const sourceId = pathname.match(/(?:-p-|\/p-p-)(\d+)/)?.[1];
  if (!sourceId) return {status: "sheinOther"};
  if (requestedSourceId !== null && requestedSourceId !== sourceId) {
    return {status: "sourceChanged", sourceId, requestNotSent: true, scopeChanged: true};
  }
  const attempts = globalThis.__tkWorkbenchCollectorAttempts ??= new Map();
  const attempt = attempts.get(sourceId);
  if (observeOnly) return attempt?.read() || {status: "collectionUnavailable", sourceId};
  if (attempt) {
    if (attempt.read().status === "collectionLoading") return {status: "collectionLoading", sourceId};
    return {status: "collectionTriggered", sourceId};
  }

  const roots = [document];
  const buttons = new Set();
  for (const root of roots) {
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
      const directText = [...element.childNodes].filter(child => child.nodeType === Node.TEXT_NODE)
        .map(child => child.textContent).join("");
      if (normalize(directText) === "采集此商品" && visible(element)) {
        buttons.add(element.closest("button,[role=button]") || element);
      }
    }
  }
  function visibleSignal(element) {
    if (!visible(element)) return false;
    for (let el = element; el; el = el.parentElement || el.getRootNode().host) {
      if (el.matches('[hidden],[aria-hidden="true"],[inert]') || getComputedStyle(el).opacity === "0") return false;
    }
    return true;
  }
  function signals() {
    const entries = [];
    for (const root of roots) {
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const node = texts.currentNode;
        const parent = node.parentElement;
        const text = normalize(node.textContent || "");
        if (!parent || text.length > 240 || !/采集|加载中|读取商品|正在加载|已存在/.test(text)) continue;
        const duplicate = /^(?:采集失败[，：:！!\s]*)?(?:该)?(?:商品|产品)?(?:已采集(?:过|(?=$|[，,。！!：:]))|已经采集|已存在)/.test(text);
        const status = duplicate ? "collectionDuplicate"
          : /^(?:(?:商品|产品)?采集成功|成功采集(?:商品|产品)?)(?:$|[\s，,。！!：:]|\d)/.test(text) ? "collectionSucceeded"
          : /^(?:(?:商品|产品)?采集(?:失败|异常)|无法采集)(?:$|[\s，,。！!：:]|该|此)/.test(text) ? "collectionFailed"
          : /^(?:(?:正在)?采集中|正在采集(?:商品|产品)?|加载中|正在加载|正在读取商品(?:信息)?)(?:\s*(?:[.…，,。!！]|请稍候))*$/.test(text)
            ? "collectionLoading" : null;
        if (status && visibleSignal(parent)) entries.push({text, status});
      }
    }
    return entries;
  }
  function watch(baseline) {
    const previous = new Set(baseline.filter(entry => entry.status !== "collectionLoading").map(entry => entry.text));
    let pendingResult;
    let terminal;
    let started = false;
    let quietSince = null;
    let lastObservedAt = 0;
    function read() {
      if (terminal) return {...terminal, sourceId};
      if (location.href !== scope.url || location.pathname !== pathname) {
        terminal = {status: "collectionUnavailable"};
        observer.disconnect();
        return {...terminal, sourceId};
      }
      const now = Date.now();
      lastObservedAt = now;
      const active = signals();
      const notices = active.filter(entry => entry.status !== "collectionLoading");
      for (const text of previous) {
        if (!notices.some(entry => entry.text === text)) previous.delete(text);
      }
      const finished = notices.find(entry => !previous.has(entry.text));
      if (finished) pendingResult = {status: finished.status, message: finished.text};
      if (active.some(entry => entry.status === "collectionLoading") && pendingResult?.status !== "collectionFailed") {
        started = true;
        quietSince = null;
        return {status: "collectionLoading", sourceId};
      }
      if (pendingResult) {
        terminal = pendingResult;
        observer.disconnect();
        return {...terminal, sourceId};
      }
      if (!started) return {status: "collectionWaiting", sourceId};
      quietSince ??= now;
      // A stable end of visible loading permits one ERP lookup, never a success verdict.
      const status = now - quietSince >= 12000 ? "collectionQuiet" : "collectionAwaitingResult";
      return {status, sourceId};
    }
    const observer = new MutationObserver(() => {
      if (Date.now() - lastObservedAt >= 150) read();
    });
    for (const root of roots) {
      observer.observe(root, {childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ["class", "style", "hidden", "aria-hidden"]});
    }
    setTimeout(() => observer.disconnect(), 195000);
    attempts.set(sourceId, {read});
    read();
  }
  const baseline = signals();
  if (buttons.size === 1 && baseline.some(entry => entry.status === "collectionLoading")) {
    if (requestedSourceId !== null) watch(baseline);
    return {status: "collectionLoading", sourceId};
  }
  if (!buttons.size) return {status: "collectorMissing", sourceId};
  if (buttons.size !== 1) return {status: "collectorAmbiguous", sourceId};
  const [button] = buttons;
  if (typeof button.click !== "function" || button.closest(':disabled,[aria-disabled="true"],[inert]')) {
    return {status: "collectorDisabled", sourceId};
  }
  if (requestedSourceId === null) return {status: "collectReady", sourceId};
  if (location.href !== scope.url) return {status: 'sourceChanged', requestNotSent: true, scopeChanged: true};
  watch(baseline);
  button.click();
  attempts.get(sourceId).read();
  return {status: "collectionTriggered", sourceId};
}
