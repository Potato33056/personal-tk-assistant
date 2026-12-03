"use strict";

export async function claimProduct(sourceId, state = "noClaimed", scope = {}) {
  if (location.href !== scope.url || !scope.accountId) return {status: 'claimWrongPage', requestNotSent: true, scopeChanged: true};
  const onCommonBox = () => location.href === scope.url && location.origin === "https://erp.91miaoshou.com"
    && location.pathname.replace(/\/$/, "") === "/common_collect_box/items";
  if (!onCommonBox() || !/^\d{1,20}$/.test(sourceId) || !["noClaimed", "claimed"].includes(state)) {
    return {status: "claimWrongPage", sourceId};
  }

  const visible = element => element.getClientRects().length > 0
    && getComputedStyle(element).visibility === "visible";
  const enabled = element => !element.closest(':disabled,[aria-disabled="true"],[inert]');
  const text = element => (element.innerText || element.textContent).replace(/[\s\u200b-\u200f]/g, "");
  const findActions = (root, selector, name) => [...root.querySelectorAll(selector)]
    .filter(element => visible(element) && enabled(element) && text(element) === name);
  const submitted = globalThis.__tkWorkbenchClaims ??= new Set();
  if (submitted.has(sourceId)) return {status: "claimTriggered", sourceId};

  const [controls]=await waitFor(()=>{
    const statusTabs=[...document.querySelectorAll('label:has(input[value="'+state+'"])')].filter(visible);
    const fields=[...document.querySelectorAll(".jx-form-item")]
      .filter(item=>[...item.querySelectorAll("label")].some(label=>visible(label)&&/^货源ID[:：]?$/.test(text(label))))
      .flatMap(item=>[...item.querySelectorAll("input.jx-input__inner")].filter(visible));
    const buttons=findActions(document,"button,[role=button]","搜索");
    return statusTabs.length===1&&fields.length===1&&buttons.length===1?[{label:statusTabs[0],field:fields[0],search:buttons[0]}]:[];
  },20000);
  if(!controls)return {status:'claimControls',sourceId,requestNotSent:true};
  const tab = controls.label.querySelector("input");
  if (!tab.checked) {
    controls.label.click();
    await new Promise(resolve => setTimeout(resolve, 600));
  }
  if (!tab.checked) return {status: "claimControls", sourceId};
  const field = controls.field;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, sourceId);
  field.dispatchEvent(new Event("input", {bubbles: true}));
  controls.search.click();

  async function waitFor(getMatches, timeout) {
    const deadline = performance.now() + timeout;
    do {
      if (!onCommonBox()) return [];
      const items = getMatches();
      if (items.length) return items;
      await new Promise(resolve => setTimeout(resolve, 160));
    } while (performance.now() < deadline);
    return [];
  }

  const sourceTag = new RegExp("货源[:：]\\(" + sourceId + "\\)(?!\\d)", "i");
  const rows = await waitFor(() => [...document.querySelectorAll(".pro-virtual-table__row")]
    .filter(row => visible(row) && sourceTag.test(text(row))), 8000);
  if (!rows.length) return {status: "claimMissing", sourceId};
  if (rows.length !== 1) return {status: "claimAmbiguous", sourceId};
  const [row] = rows;
  const rowAction = findActions(row, "button,[role=button]", "认领到");
  if (rowAction.length !== 1) return {status: "claimControls", sourceId};

  rowAction[0].click();
  const targets = await waitFor(() => [...document.querySelectorAll(".jx-dropdown__popper")]
    .filter(visible).flatMap(menu => findActions(menu, '[role="menuitem"]', "TikTok")), 3500);
  if (targets.length !== 1 || !row.isConnected || !sourceTag.test(text(row)) || !tab.checked) {
    return {status: "claimControls", sourceId};
  }
  let account;
  try {
    const response = await fetch('/api/auth/account/getAccountInfo', {credentials: 'include', redirect: 'error', cache: 'no-store'});
    if (response.ok) account = await response.json();
  } catch { /* A login failure is known unsent. */ }
  if (!onCommonBox() || account?.result !== 'success' || String(account.accountId ?? '') !== scope.accountId) {
    return {status: 'claimAccountChanged', requestNotSent: true, scopeChanged: true};
  }
  submitted.add(sourceId);
  targets[0].click();
  return {status: "claimTriggered", sourceId};
}
