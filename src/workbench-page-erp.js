"use strict";

// Port of phonecase-workbench 0.9.4 ERP DOM contract; guarded by an owned document and ERP account.
export async function erpPage({action, sourceId, expectedItemId = '', status, shop, template, draft, expected, skip = [], limit = 1, scope = {}}) {
  const routeMatches = () => typeof scope.url === 'string' && location.href === scope.url;
  if (!routeMatches() || typeof scope.accountId !== 'string' || !scope.accountId) {
    return {error: '妙手文档或账号绑定无效，请刷新工作台连接。', requestNotSent: true, scopeChanged: true};
  }
  let mutated = false;
  async function account() {
    if (!routeMatches()) throw Object.assign(new Error('妙手页面已切换，操作已停止。'), {scopeChanged: true});
    const response = await fetch('/api/auth/account/getAccountInfo', {credentials: 'include', redirect: 'error', cache: 'no-store'});
    if (!response.ok) throw Object.assign(new Error('妙手登录状态读取失败。'),{verification:[401,403].includes(response.status),code:response.status===429?'WORKBENCH_THROTTLED':response.status>=500?'WORKBENCH_SERVICE':'WORKBENCH_ACCOUNT'});
    const current = await response.json();
    if(current?.result!=='success')throw Object.assign(new Error('请恢复妙手登录或完成页面验证。'),{verification:true});
    if (String(current.accountId ?? '') !== scope.accountId || !routeMatches()) {
      throw Object.assign(new Error('妙手账号或文档已变化，请核对任务。'), {scopeChanged: true});
    }
  }
  const box = location.pathname.replace(/\/$/, "");
  if (location.origin !== "https://erp.91miaoshou.com" ||
      !["/common_collect_box/items", "/tiktok/collect_box/items", "/tiktok/move_collect/history"].includes(box)) {
    return {error: "请先在日常 Chrome 登录妙手，然后重试。"};
  }
  const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible";
  const nodes = (selector, parent = document) => [...parent.querySelectorAll(selector)].filter(visible);
  const clean = value => String(value ?? "").replace(/[\u200b-\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim();
  const labelText = node => clean(node.innerText || node.textContent);
  const labels = (selector, name, parent) => nodes(selector, parent).filter(el => labelText(el) === name);
  const buttons = (name, parent) => labels("button,[role=button]", name, parent);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const activePanel = el => {
    if (!visible(el) || el.closest('[aria-hidden="true"],[inert]')) return false;
    // Vue keeps dismissed dialogs mounted until their leave transition runs.
    for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
      if ([...ancestor.classList].some(name => /-leave-(active|from|to)$/.test(name))) return false;
    }
    return true;
  };
  const editorNodes = () => nodes(".collect-box-editor-dialog-V2").filter(activePanel);
  const dialogs = () => nodes(".jx-dialog,.jx-overlay-message-box").filter(el => activePanel(el) && labelText(el));
  const change = (input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
  };
  function one(items, message) {
    if (items.length !== 1) throw new Error(message);
    return items[0];
  }
  async function wait(read, message, ms = 9000) {
    const end = Date.now() + ms;
    do {
      const value = read();
      if (value) return value;
      await sleep(120);
    } while (Date.now() < end);
    throw new Error(message);
  }
  function unique(read, message) {
    return wait(() => {
      const items = read();
      return items.length ? one(items, message) : null;
    }, message);
  }
  function click(el) {
    if (!routeMatches()) throw Object.assign(new Error('妙手页面已切换，操作已停止。'), {scopeChanged: true});
    if (!el.isConnected || !visible(el) || el.closest(':disabled,[aria-disabled="true"],[inert]')) {
      throw new Error("目标按钮暂不可用，请检查当前妙手页面。");
    }
    if (['prepareShop', 'template', 'fill', 'save', 'publishDialog', 'publishSubmit'].includes(action)) mutated = true;
    el.click();
  }
  const button = (name, parent) => unique(() => buttons(name, parent), "无法唯一定位「" + name + "」。");
  const field = (name, parent) => nodes(".jx-form-item", parent)
    .filter(el => [...el.children].some(child => child.matches("label") && labelText(child).replace(/\s/g, "").includes(name)))
    .flatMap(el => nodes("input.jx-input__inner", el));
  const rowSelector = ".pro-virtual-table__row";
  const sourceMatch = (node, sid) => new RegExp("货源\\s*[:：]\\s*\\(" + sid + "\\)(?!\\d)", "i").test(labelText(node));
  const assertRowIdentity = row => {
    if(!expectedItemId)return;
    const visibleId = row.getAttribute('data-collect-box-detail-id') || row.getAttribute('data-detail-id') ||
      labelText(row).match(/(?:妙手商品|商品|产品)\s*ID\s*[:：]\s*(\d+)\b/i)?.[1];
    if(visibleId && visibleId!==String(expectedItemId))
      throw Object.assign(new Error('当前妙手商品 ID 与原生勾选记录不一致。'),{scopeChanged:true});
  };
  const editorMatches = (editor,sid) => nodes('a[href*="shein.com.mx"]',editor).some(link=>{
    try{const url=new URL(link.href);return ['https://www.shein.com.mx','https://shein.com.mx'].includes(url.origin)&&
      !url.username&&!url.password&&url.pathname.match(/-p-(\d{1,20})\.html$/)?.[1]===sid;}catch{return false;}
  });
  let browserState = globalThis.__tkWorkbenchEditor ??= {};
  async function setStatus(value) {
    const tab = await unique(() => nodes('label:has(input[value="' + value + '"])'), "未找到妙手列表状态，请检查登录。");
    if (!tab.querySelector("input").checked) {
      click(tab);
      await sleep(550);
    }
    if (!tab.querySelector("input").checked) throw new Error("妙手未切换到要求的列表状态。");
  }
  async function findRow(sid, state) {
    if (!/^\d{1,20}$/.test(sid)) throw new Error("货源 ID 无效。");
    if (dialogs().length) throw new Error("妙手页面有待处理的提示，请查看操作标签页。");
    await setStatus(state);
    change(await unique(() => field("货源ID"), "未找到货源 ID 输入框。"), sid);
    click(await button("搜索"));
    await sleep(900);
    const result = await wait(() => {
      const matching = nodes(rowSelector).filter(row => box.endsWith("/history")
        ? new RegExp("(^|[^0-9])" + sid + "(?![0-9])").test(labelText(row))
        : sourceMatch(row, sid));
      if (matching.length) return {row: one(matching, "同一货源有多条记录，需确认处理对象。")};
      if (labels("div,span,p", "暂无数据").length) return {};
      return null;
    }, "妙手未返回明确的货源查询结果。");
    if(result.row)assertRowIdentity(result.row);
    return result.row;
  }
  async function requireRow(sid, state = "notPublished") {
    const row = await findRow(sid, state);
    if (!row) throw new Error("妙手列表未找到货源 " + sid + "。");
    return row;
  }
  function requireShopRow(sid, shopName) {
    return wait(() => {
      const rows = nodes(rowSelector).filter(row => sourceMatch(row, sid));
      return rows.length === 1 && nodes("span,div,[title]", rows[0]).some(el =>
        labelText(el) === shopName || clean(el.getAttribute("title")) === shopName);
    }, "妙手未显示这件商品已关联店铺「" + shopName + "」。");
  }
  async function closeShopProgress(selector) {
    let hint = "";
    const result = await wait(() => {
      const others = dialogs().filter(el => el !== selector && !el.contains(selector));
      const current = others.filter(el => !others.some(inner => el !== inner && el.contains(inner)));
      hint = current.map(labelText).join(" ").slice(0, 180);
      if (current.length !== 1) return null;
      const panel = current[0];
      const message = labelText(panel);
      if (!message.startsWith("提示")) return null;
      const count = key => message.match(new RegExp(key + "\\s*[:：]\\s*(\\d+)\\b"))?.[1];
      const total = count("总计");
      const pending = count("未完成");
      const success = count("成功");
      const failed = count("失败");
      if ([total, pending, success, failed].includes(undefined) || pending !== "0") return null;
      return {panel, message, total, success, failed};
    }, "等待妙手确认店铺关联结果超时。", 12000).catch(error => {
      throw new Error(hint ? error.message + " 妙手提示：" + hint : error.message);
    });
    const {panel, message, total, success, failed} = result;
    if (total !== "1" || success !== "1" || failed !== "0") {
      throw new Error("妙手未确认这件商品成功关联店铺。妙手提示：" + message.slice(0, 180));
    }
    click(await button("关闭", panel));
    await wait(() => !dialogs().includes(panel), "妙手的店铺关联结果窗口仍打开。");
  }
  async function selectShop(sid, name) {
    const row = await requireRow(sid);
    click(await button("选择店铺", row));
    const selector = await unique(() => dialogs().filter(el => labelText(el).startsWith("选择店铺")),
      "无法确认店铺选择窗口。");
    const stations = () => nodes("label.jx-radio:has(input[type=radio])", selector);
    const all = await unique(() => stations().filter(el => /^全部(?:\s|\(|$)/.test(labelText(el))), "找不到全部店铺分组。");
    if (!all.querySelector("input").checked) {
      click(all);
      await sleep(300);
    }
    const shops = () => nodes("label.jx-checkbox", selector).filter(el => labelText(el) !== "全选");
    const before = shops().filter(el => el.querySelector("input[type=checkbox]")?.checked);
    const mexico = one(nodes("label.jx-radio:has(input[type=radio])", selector)
      .filter(el => /^墨西哥(?:\s|\(|$)/.test(labelText(el))), "找不到墨西哥站店铺分组。");
    if (!mexico.querySelector("input").checked) {
      click(mexico);
      await wait(() => mexico.querySelector("input").checked, "无法切换到墨西哥站。");
      await sleep(300);
    }
    const options = await wait(() => {
      const list = shops();
      return list.length && list;
    }, "妙手没有显示可用的墨西哥站店铺。");
    let option = name ? one(options.filter(el => labelText(el) === name), "墨西哥站没有找到店铺「" + name + "」。")
      : options.find(el => el.querySelector("input")?.checked) || options[0];
    const selectedName = labelText(option);
    const alreadySelected = before.length === 1 && labelText(before[0]) === selectedName &&
      option.querySelector("input")?.checked;
    if (alreadySelected) {
      click(await button("取消", selector));
    } else {
      click(all);
      await sleep(300);
      for (const previous of shops().filter(el => el.querySelector("input")?.checked)) click(previous);
      click(mexico);
      await sleep(300);
      option = await unique(() => labels("label.jx-checkbox", selectedName, selector), "重新筛选后未找到已核对的墨西哥店铺。");
      if (!option.querySelector("input")?.checked) click(option);
      if (!option.querySelector("input")?.checked) throw new Error("无法核对选中的墨西哥店铺。");
      await account();
      click(await button("确定", selector));
      await closeShopProgress(selector);
    }
    await requireShopRow(sid, selectedName);
    const remaining = dialogs();
    if (!alreadySelected && remaining.includes(selector) &&
        remaining.every(el => el === selector || el.contains(selector))) {
      click(await button("取消", selector));
    }
    await wait(() => !dialogs().length, "店铺设置后妙手仍有待处理的窗口。").catch(error => {
      const hint = dialogs().map(labelText).join(" ").slice(0, 180);
      throw new Error(hint ? error.message + " 妙手提示：" + hint : error.message);
    });
    return {shop: selectedName};
  }
  async function getEditor(sid, name) {
    if (editorNodes().length) throw new Error("妙手已有打开的编辑窗口，请先检查或关闭后重试。");
    const row = await requireRow(sid);
    click(await button("编辑", row));
    const editor = await unique(editorNodes, "妙手未打开商品编辑窗口，请检查临时改品店铺。");
    await unique(() => nodes(".shop-name", editor), "当前改品窗口没有唯一的关联店铺。");
    if (labelText(nodes(".shop-name", editor)[0]) !== name) throw new Error("编辑窗口的店铺与本次选择不一致。");
    // The selected product in the editor exposes the original SHEIN source link.
    await wait(() => editorMatches(editor,sid), "编辑器没有显示当前货源链接。");
    const iframe = await unique(() => nodes("iframe.tox-edit-area__iframe", editor), "未找到描述编辑器。");
    const rich = await wait(() => iframe.contentDocument?.querySelector('body[contenteditable="true"]'), "描述编辑器未就绪。");
    browserState = globalThis.__tkWorkbenchEditor = {sid, shop: name, expectedItemId, editor, rich};
    return browserState;
  }
  function current(id, name) {
    const {sid, shop: opened, editor, rich} = browserState;
    if (sid !== id || opened !== name || (browserState.expectedItemId||'')!==expectedItemId || editorNodes().length !== 1 || editorNodes()[0] !== editor || !rich?.isConnected
        || !editorMatches(editor,id)
        || nodes(".shop-name", editor).length !== 1 || labelText(nodes(".shop-name", editor)[0]) !== name) {
      throw new Error("当前编辑器与本次货源或店铺不一致，请重新运行。");
    }
    return browserState;
  }
  const sku = editor => [...editor.querySelectorAll(
    '.scroll-menu-pane__content:has(.J_importSkuTemplate) input[placeholder="请输入选项名称"]'
  )].map(el => el.value.trim()).filter(Boolean);
  const richImages = rich => [...rich.querySelectorAll("img")].map(img => img.getAttribute("src"));
  async function sourceImages(editor) {
    const sidebar = nodes(".tox-sidebar .add-image-box-footer", editor);
    const trigger = sidebar.length ? one(sidebar, "未找到唯一的添加新图片入口。")
      : await unique(() => nodes('button[aria-label="图片上传"]', editor), "未找到「添加新图片」。");
    click(trigger);
    const menu = await unique(() => nodes(".jx-popper .picture-selector-list"), "无法确认图片来源菜单。");
    const source = await unique(() => labels("li,div,span,button", "使用来源图片", menu)
      .filter(el => !el.children.length), "未找到「使用来源图片」。");
    click(source);
    const dialog = await unique(() => dialogs().filter(el => el.matches(".jx-dialog:has(.picture-list-box)")),
      "未打开来源图片选择框。");
    const group = one(nodes(".picture-list-box > div:has(> .title)", dialog).filter(el => {
      return /^产品图/.test(labelText(el.querySelector(":scope > .title")));
    }), "无法唯一定位来源「产品图」分组。");
    const images = await wait(() => {
      const found = [...group.querySelectorAll(".picture-item img")];
      return found.length && found.every(img => img.getAttribute("src")) && found;
    }, "妙手尚未加载来源产品图。");
    return {dialog, group, images};
  }
  async function dismissPicture(dialog) {
    click(one(nodes(".jx-dialog__header .jx-dialog__close", dialog), "未找到来源图窗口关闭按钮。"));
    await wait(() => !activePanel(dialog), "来源图窗口仍打开。");
  }
  async function closeEditor(editor) {
    click(await button("取消", editor));
    await wait(() => !activePanel(editor), "编辑器仍打开，请查看妙手提示。");
  }
  function verifyValues({editor, rich}, want) {
    const title = one(field("产品标题", editor), "未找到产品标题。").value;
    const images = richImages(rich);
    const values = sku(editor);
    const differences=[];
    if(title!==want.title)differences.push('title');
    if(clean(rich.innerText)!==clean(want.description))differences.push('description');
    if(JSON.stringify(images)!==JSON.stringify(want.images))differences.push('images');
    if(want.sku&&JSON.stringify(values)!==JSON.stringify(want.sku))differences.push('sku');
    if(differences.length)throw Object.assign(new Error("重新读取的文案、来源图或 SKU 与本次草稿不一致。"),{
      differences,saveActual:{title,description:rich.innerText,images,sku:values}});
    return {title, description: want.description, images, sku: values};
  }

  try {
    await account();
    if (action === "lookup") {
      const row = await findRow(sourceId, status);
      return {found: Boolean(row), tiktok: Boolean(row && row.innerText.split("\n").some(line => clean(line) === "TikTok"))};
    }
    if (action === "candidates") {
      await setStatus("notPublished");
      const excluded = new Set(skip);
      const result = new Set();
      const pageHeads = new Set();
      while (result.size < limit) {
        const rows = await wait(() => {
          const current = nodes(rowSelector);
          return current.length || labels("div,span,p", "暂无数据").length ? {current} : null;
        }, "待发布列表尚未加载。");
        if (!rows.current.length || pageHeads.has(labelText(rows.current[0]))) break;
        pageHeads.add(labelText(rows.current[0]));
        let previous = "";
        while (result.size < limit) {
          const current = nodes(rowSelector);
          const signature = current.map(labelText).join("|");
          if (!current.length || signature === previous) break;
          previous = signature;
          for (const row of current) {
            const sid = labelText(row).match(/货源\s*[:：]\s*\((\d+)\)\s*shein\b/i)?.[1];
            if (sid && !excluded.has(sid)) result.add(sid);
            if (result.size >= limit) break;
          }
          const scroll = getScroll(current[0]);
          if (!scroll || scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2) break;
          scroll.scrollTop += Math.max(1, scroll.clientHeight * .8);
          await sleep(200);
        }
        const next = nodes(".jx-pagination button.btn-next").filter(el => !el.disabled && el.getAttribute("aria-disabled") !== "true");
        if (result.size >= limit || next.length !== 1) break;
        click(next[0]);
        await sleep(800);
      }
      return {ids: [...result]};
    }
    if (action === "prepareShop") {
      return await selectShop(sourceId, shop);
    }
    if (action === "source") {
      const {editor, rich} = await getEditor(sourceId, shop);
      const title = one(field("产品标题", editor), "无法确认来源标题。").value;
      const detailImages=richImages(rich);
      const values = sku(editor);
      const text = [title, rich.innerText, ...values].join("\n").slice(0, 22000);
      const {dialog, images} = await sourceImages(editor);
      const urls = images.map(el => el.src);
      await dismissPicture(dialog);
      await closeEditor(editor);
      return {text, title, urls, sku: values, detailImages};
    }
    if (action === "template") {
      const {editor} = await getEditor(sourceId, shop);
      click(await button("引用SKU模板", editor));
      const menu = await unique(() => nodes(".template-dropdown"), "SKU 模板菜单未打开。");
      click(await unique(() => labels('[role="menuitem"]', template, menu), "妙手中没有同名 SKU 模板「" + template + "」。"));
      const prompt = await unique(() => dialogs().filter(el => el.matches(".jx-overlay-message-box") &&
        labelText(el).includes("您确定引用此模板")), "SKU 模板引用出现不明提示。");
      await account();
      click(await button("确定", prompt));
      await wait(() => !activePanel(prompt), "SKU 模板引用提示仍打开。");
      await sleep(500);
      const values = sku(editor);
      if (!values.length) throw new Error("引用后没有可核对的 SKU 规格。");
      return {sku: values};
    }
    if (action === "fill") {
      const state = current(sourceId, shop);
      const {editor, rich} = state;
      const title = one(field("产品标题", editor), "未找到产品标题。");
      const append=expected.appendUrls||[];
      if(!Array.isArray(append)||expected.urls.length+append.length>30||append.some(value=>{
        try{
          const url=new URL(value),host=url.hostname.replace(/\.$/,'');
          return url.protocol!=="https:"||url.username||url.password||!host.includes(".")||/^\d+(?:\.\d+){3}$/.test(host);
        }catch{return true;}
      }))throw new Error("快捷结果图不符合图片规则，请先复核。");
      if(expected.shortcutTitle&&title.value.trim()!==expected.shortcutTitle||
         expected.detailSlots?.some(item=>richImages(rich)[item.index]!==item.url))
        throw new Error("快捷结果与当前编辑器内容或图位不一致，请先复核。");
      change(title, draft.title);
      rich.focus();
      const range = rich.ownerDocument.createRange();
      range.selectNodeContents(rich);
      const selection = rich.ownerDocument.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      if (!rich.ownerDocument.execCommand("insertText", false, draft.description)) {
        throw new Error("描述编辑器未接受文字，请在妙手中检查。");
      }
      rich.dispatchEvent(new Event("input", {bubbles: true}));
      const {dialog, group, images} = await sourceImages(editor);
      const urls = images.map(el => el.src);
      if (JSON.stringify(urls) !== JSON.stringify(expected.urls)) throw new Error("产品图与已检查的来源图不一致。");
      const check = one(nodes(":scope > .title .jx-checkbox", group), "未找到产品图分组全选。");
      if (!check.querySelector("input[type=checkbox]")?.checked) click(check);
      if (!check.querySelector("input[type=checkbox]")?.checked) throw new Error("产品图分组未完成全选。");
      click(await button("确定", dialog));
      await wait(() => !activePanel(dialog) && richImages(rich).length === images.length, "描述的来源图插入未核验。");
      if(append.length){
        rich.focus();
        const end=rich.ownerDocument.createRange();
        end.selectNodeContents(rich);
        end.collapse(false);
        selection.removeAllRanges();
        selection.addRange(end);
        const markup=append.map(url=>{
          const node=rich.ownerDocument.createElement("p"),image=rich.ownerDocument.createElement("img");
          image.setAttribute("src",url);
          node.append(image);
          return node.outerHTML;
        }).join("");
        if(!rich.ownerDocument.execCommand("insertHTML",false,markup))throw new Error("无法插入已核对的快捷结果图。");
        rich.dispatchEvent(new Event("input",{bubbles:true}));
      }
      const wanted = {title: draft.title, description: draft.description, images: [...images.map(el => el.getAttribute("src")),...append], sku: expected.sku};
      return verifyValues(state, wanted);
    }
    if (action === "save") {
      const state = current(sourceId, shop);
      verifyValues(state, expected);
      await account();
      click(await button("保存修改", state.editor));
      await sleep(1600);
      if (dialogs().some(el => el.matches(".jx-overlay-message-box") &&
        !el.closest(".collect-box-editor-dialog-V2"))) throw new Error("保存后妙手出现提示，请先查看页面。");
      if (activePanel(state.editor)) await closeEditor(state.editor);
      const reopened = await getEditor(sourceId, shop);
      const result = verifyValues(reopened, expected);
      await closeEditor(reopened.editor);
      return result;
    }
    if (action === "verifySaved") {
      const reopened = await getEditor(sourceId, shop);
      const result = verifyValues(reopened, expected);
      await closeEditor(reopened.editor);
      return result;
    }
    if (action === "cancelOwnEdit") {
      const {editor} = browserState;
      if (!editor || !activePanel(editor) || browserState.sid !== sourceId || browserState.shop !== shop ||
          (browserState.expectedItemId||'')!==expectedItemId || !editorMatches(editor,sourceId)) return {};
      const picture = dialogs().filter(el => el.matches(".jx-dialog:has(.picture-list-box)"));
      if (picture.length === 1) await dismissPicture(picture[0]);
      if (dialogs().some(el => el.matches(".jx-overlay-message-box"))) return {};
      click(await button("取消", editor));
      await sleep(250);
      const confirmation = dialogs().filter(el => el.matches(".jx-overlay-message-box"));
      if (confirmation.length === 1 && labelText(confirmation[0]).includes("还没保存修改")) {
        click(await button("确定", confirmation[0]));
      }
      await wait(() => !activePanel(editor), "编辑窗口尚未关闭。");
      return {};
    }
    if (action === "publishDialog" || action === "publishSubmit") {
      const names = ["产品发布成功后自动提报商机", "翻译已手动编辑的产品", "主图随机排序", "超过最大字符限制时",
        "产品标题超出", "规格名称超出", "选项名称超出", "超过250个SKU时", "过滤店铺已发布的产品"];
      if (action === "publishDialog") click(await button("发布", await requireRow(sourceId)));
      const dialog = await unique(() => nodes(".goods-release-dialog"), "未找到妙手发布确认窗口。");
      const sites = nodes("label.jx-radio-button", dialog);
      if (!labelText(dialog).startsWith("发布产品") || sites.length !== 1 || !/^墨西哥\s+1$/.test(labelText(sites[0]))) {
        throw new Error("无法确认发布窗口只包含一件墨西哥站商品。");
      }
      const option = one(labels("label.jx-checkbox", shop, dialog), "发布窗口未找到确认店铺。");
      const group = option.closest('[class*="checkbox-group"]');
      if (!group) throw new Error("无法确认发布店铺分组。");
      const selectedShopLabels = () => nodes("label.jx-checkbox", group)
        .filter(el => el.querySelector("input")?.checked && labelText(el) !== "全选");
      if (action === "publishDialog") {
        if (!option.querySelector("input")?.checked) click(option);
        for (const chosen of selectedShopLabels()) if (chosen !== option) click(chosen);
      }
      const selected = selectedShopLabels();
      if (selected.length !== 1 || selected[0] !== option ||
          !one(labels("label.jx-radio", "立即发布", dialog), "无法核对发布模式。").querySelector("input")?.checked) {
        throw new Error("妙手当前选中店铺或发布时间与确认信息不符。");
      }
      if (action === "publishDialog") {
        for (const name of names) {
          const el = one(nodes("label.jx-checkbox", dialog).filter(item => labelText(item).includes(name)),
            "无法确认发布选项「" + name + "」。");
          const desired = name === "过滤店铺已发布的产品";
          if (el.querySelector("input")?.checked !== desired) click(el);
          if (el.querySelector("input")?.checked !== desired) throw new Error("发布选项未生效。");
        }
        browserState.publish = {sourceId, shop, dialog};
        return {};
      }
      if (browserState.publish?.dialog !== dialog || browserState.publish.sourceId !== sourceId || browserState.publish.shop !== shop) {
        throw new Error("发布窗口已经变化，请重新确认。");
      }
      await account();
      browserState.publish = null;
      click(await button("确认发布", dialog));
      await wait(() => !visible(dialog), "妙手提交结果待核对，请检查发布记录。", 15000);
      return {submitted: true};
    }
    if (action === "publishResult") {
      for (const [key, value] of [["success", "published"], ["processing", "submitted"], ["fail", "publish_failed"]]) {
        const row = await findRow(sourceId, key);
        if (row && row.innerText.split("\n").some(part => clean(part) === shop)) return {status: value};
      }
      return {status: "publish_unknown"};
    }
    throw new Error("未知的妙手操作。");
  } catch (error) {
    return {error: error.message, scopeChanged: error.scopeChanged === true,verification:error.verification===true,code:error.code||'',
      requestNotSent: !mutated, outcomeUnknown: mutated,...(Array.isArray(error.differences)?{differences:error.differences,saveActual:error.saveActual}:{})};
  }

  function getScroll(row) {
    for (let el = row.parentElement; el; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
    }
    return null;
  }
}
