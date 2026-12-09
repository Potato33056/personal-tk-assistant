"use strict";

export function inspectPage(requestedSourceId = null, observeOnly = false, scope = {}) {
  const {hostname, pathname, protocol} = location;
  const productId = path => path.match(/-p-(\d{1,20})\.html$/)?.[1];
  const changed = () => ({status: 'sourceChanged', requestNotSent: true, scopeChanged: true});
  if (!URL.canParse(scope.url)) return changed();
  const expected = new URL(scope.url);
  const sourceId = productId(pathname);
  const inScope = () => location.href === scope.url || (
    ['https://www.shein.com.mx','https://shein.com.mx'].includes(location.origin)
    && expected.origin === location.origin && sourceId && productId(expected.pathname) === sourceId
    && productId(location.pathname) === sourceId);
  if (!inScope()) return changed();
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
  const blocked = () => /\/risk\/challenge|\/captcha|\/(?:user\/auth|login)(?:\/|$)/i.test(pathname)
      || [...document.querySelectorAll(scope.challengeSelector || "iframe[src*=captcha],input[type=password]")].some(visibleSignal);
  if (blocked()) {
    return {status: "verification", requestNotSent: true};
  }
  if (!sourceId) return {status: "sheinOther"};
  if (requestedSourceId !== null && requestedSourceId !== sourceId) {
    return {status: "sourceChanged", sourceId, requestNotSent: true, scopeChanged: true};
  }
  const attempts = globalThis.__tkWorkbenchCollectorAttempts ??= new Map();
  const attempt = attempts.get(sourceId);
  if (observeOnly) return attempt?.read() || {status: "collectionUnavailable", sourceId};
  if (attempt) {
    return {status: "collectionAlreadyDispatched", sourceId, clickedAt:attempt.clickedAt};
  }
  const panels = [...document.querySelectorAll(".earth-wxt-collect-panel")].filter(visibleSignal);
  const buttons = panels.flatMap(panel => [...panel.querySelectorAll(
    ".earth-wxt-collect-panel-button-group earth-wxt-button.earth-wxt-button"
  )].filter(button => normalize(button.textContent) === "采集此商品" && visibleSignal(button)));
  const roots = [...new Set(panels.map(panel => panel.parentElement?.hasAttribute("data-v-app") ? panel.parentElement : panel))];
  const loadingText = /^(?:(?:正在)?采集中|正在采集(?:商品|产品)?|加载中|正在加载|正在读取商品(?:信息)?)(?:[.…，,。!！]|请稍候)*$/;
  function visibleSignal(element) {
    if (!visible(element)) return false;
    for (let el = element; el; el = el.parentElement || el.getRootNode().host) {
      if (el.matches('[hidden],[aria-hidden="true"],[inert]') || getComputedStyle(el).opacity === "0") return false;
    }
    return true;
  }
  function viewportLoading() {
    const {body, documentElement} = document;
    if (!body || !documentElement) return false;
    const {clientWidth:width, clientHeight:height} = documentElement;
    if (!width || !height) return false;
    const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const {parentElement, textContent} = texts.currentNode;
      if (!parentElement || !loadingText.test(normalize(textContent || "")) || !visibleSignal(parentElement)) continue;
      for (let el = parentElement; el && el !== body && el !== documentElement; el = el.parentElement) {
        const {position} = getComputedStyle(el);
        if (position !== "fixed" && position !== "absolute") continue;
        const {left, top, right, bottom} = el.getBoundingClientRect();
        if (left <= width * .05 && top <= height * .05 && right >= width * .95 && bottom >= height * .95) return true;
      }
    }
    return false;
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
          : loadingText.test(text) ? "collectionLoading" : null;
        if (status && visibleSignal(parent)) entries.push({text, status});
      }
    }
    return entries;
  }
  function watch(baseline) {
    const previous = new Set(baseline.filter(entry => entry.status !== "collectionLoading").map(entry => entry.text));
    const submissionWords = "已提交采集任务可前往采集箱查看或发布";
    const submissionText = /^已提交采集任务[，,]?可前往采集箱查看或发布[。.]?$/;
    const oldNotices = new Set();
    let submittedAt;
    let loadingCleared = false;
    function findNotice(node, accept) {
      const checkText = textNode => {
        const text = normalize(textNode.textContent || "").replace(/[，,。.]/g, "");
        if (!text || !submissionWords.includes(text)) return;
        for (let element = textNode.parentElement; element; element = element.parentElement) {
          const content = normalize(element.textContent || "");
          if (content.length > submissionWords.length + 2) return;
          if (submissionText.test(content) && visibleSignal(element)) {
            accept(element);
            return;
          }
        }
      };
      if (node.nodeType === 3) {
        checkText(node);
      } else {
        const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) checkText(texts.currentNode);
      }
    }
    if (document.body) findNotice(document.body, element => oldNotices.add(element));
    function readSubmission(records) {
      if (submittedAt !== undefined || attempts.get(sourceId)?.clickedAt === undefined || !inScope()) return;
      for (const element of oldNotices) {
        if (!element.isConnected || !submissionText.test(normalize(element.textContent || "")) || !visibleSignal(element))
          oldNotices.delete(element);
      }
      const accept = element => {
        for (const old of oldNotices) {
          if (old === element || old.contains(element) || element.contains(old)) return;
        }
        submittedAt ??= Date.now();
      };
      for (const record of records) {
        if (record.type === "childList") {
          for (const node of record.addedNodes) findNotice(node, accept);
        } else {
          findNotice(record.target, accept);
        }
        if (submittedAt !== undefined) {
          submissionObserver.disconnect();
          return;
        }
      }
    }
    const submissionObserver = new MutationObserver(readSubmission);
    if (document.body) submissionObserver.observe(document.body, {
      subtree:true, childList:true, characterData:true, attributes:true,
      attributeFilter:["class", "style", "hidden", "aria-hidden", "inert"]
    });
    let pendingResult;
    let terminal;
    let started = false;
    let quietSince = null;
    let lastObservedAt = 0;
    let navigationEvidence;
    const navigationApi = globalThis.navigation;
    const navigationHandler = event => {
      let destination;
      try { destination = new URL(event.destination.url); } catch { return; }
      if (destination.origin !== location.origin) return;
      const to = destination.pathname.match(/(?:-p-|\/p-p-)(\d{1,20})\.html$/)?.[1];
      if (!to || to === sourceId) return;
      read();
      const stack = String(new Error().stack || "").split("\n").slice(1, 7)
        .map(line => line.trim().match(/^at ([A-Za-z_$][\w.$]{0,89})(?: |$)/)?.[1])
        .filter(frame => frame && !/(?:^|\.)navigationHandler$/.test(frame));
      navigationEvidence ??= {from:sourceId,to,at:Date.now(),observer:"navigation.navigate",
        navigationType:event.navigationType,userInitiated:event.userInitiated,sameDocument:event.destination.sameDocument,stack};
    };
    const dispose = () => {
      observer.disconnect();
      submissionObserver.disconnect();
      navigationApi?.removeEventListener("navigate", navigationHandler);
    };
    function read() {
      readSubmission(submissionObserver.takeRecords?.() || []);
      const scoped = inScope();
      const active = scoped ? signals() : [];
      const loading = scoped && (active.some(entry => entry.status === "collectionLoading") || viewportLoading());
      if (scoped && submittedAt !== undefined) loadingCleared = !loading;
      if (submittedAt !== undefined && loadingCleared) return {
        status:"collectionSubmitted", sourceId, clickedAt:attempts.get(sourceId)?.clickedAt, submittedAt,
        ...(navigationEvidence ? {navigation:navigationEvidence} : {})
      };
      if (!scoped) {
        terminal = {status: "collectionUnavailable", ...(navigationEvidence ? {navigation:navigationEvidence} : {})};
        dispose();
        return {...terminal, sourceId};
      }
      const now = Date.now();
      lastObservedAt = now;
      if (submittedAt !== undefined && loading) return {status:"collectionLoading", sourceId, submissionNoticeSeen:true};
      if (terminal) return {...terminal, sourceId};
      const notices = active.filter(entry => entry.status !== "collectionLoading");
      for (const text of previous) {
        if (!notices.some(entry => entry.text === text)) previous.delete(text);
      }
      const finished = notices.find(entry => !previous.has(entry.text));
      if (finished) pendingResult = {status: finished.status, message: finished.text};
      if (loading && pendingResult?.status !== "collectionFailed") {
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
    navigationApi?.addEventListener("navigate", navigationHandler);
    setTimeout(dispose, 195000);
    attempts.set(sourceId, {read, navigation:()=>navigationEvidence});
    read();
  }
  const baseline = signals();
  if (baseline.some(entry => entry.status === "collectionLoading") || viewportLoading()) {
    return {status: "collectionLoading", sourceId, requestNotSent: true};
  }
  if (!buttons.length) return {status: "collectorMissing", sourceId, requestNotSent: true};
  if (buttons.length !== 1 || panels.length !== 1) return {status: "collectorAmbiguous", sourceId, requestNotSent: true};
  const [button] = buttons;
  if (typeof button.click !== "function" || button.closest(':disabled,[aria-disabled="true"],[inert],.earth-wxt-button--disabled')) {
    return {status: "collectorDisabled", sourceId, requestNotSent: true};
  }
  if (requestedSourceId === null) return {status: "collectReady", sourceId};
  if (!inScope()) return changed();
  if (blocked()) return {status: "verification", requestNotSent: true};
  watch(baseline);
  const clickedAt = Date.now();
  attempts.get(sourceId).clickedAt = clickedAt;
  button.click();
  const {submittedAt} = attempts.get(sourceId).read();
  const navigation = attempts.get(sourceId).navigation();
  return {status: "collectionTriggered", sourceId, clickedAt,
    ...(submittedAt !== undefined ? {submittedAt} : {}), ...(navigation ? {navigation} : {})};
}
