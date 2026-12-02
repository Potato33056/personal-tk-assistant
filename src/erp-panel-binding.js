const bindingKey = tabId => 'workbench.erpPanel:' + tabId;

export function createErpPanelBinding(chromeApi, getScope) {
  async function attach(sender, {panel,proof}) {
    const tabId = sender.tab?.id;
    if (!Number.isInteger(sender.frameId) || sender.frameId <= 0 || !tabId || !sender.documentId || typeof proof !== 'string'
      || !/^[a-f0-9-]{36}$/.test(panel) || new URL(sender.url).searchParams.get('panel') !== panel) return false;
    const scope = await getScope(sender);
    if (!['miaoshou','duohong'].includes(scope.platform)) return false;
    const [top] = await chromeApi.scripting.executeScript({target:{tabId,frameIds:[0]},func:()=>location.href});
    if (!top?.documentId || top.result !== scope.url) return false;
    const verified = await chromeApi.tabs.sendMessage(tabId, {type:'VERIFY_ERP_PANEL',panel,proof,epoch:scope.epoch},
      {documentId:top.documentId});
    if (!verified?.ok) return false;
    const binding = {tabId,frameId:sender.frameId,documentId:sender.documentId,topId:top.documentId,
      panel,platform:scope.platform,epoch:scope.epoch,scopeKey:scope.scopeKey};
    await chromeApi.storage.session.set({[bindingKey(tabId)]:binding});
    return true;
  }
  async function check(sender, platform) {
    if (!(sender.frameId > 0)) return null;
    const scope = await getScope(sender);
    if (scope.platform === 'seller') return null;
    const tabId = sender.tab?.id, key = bindingKey(tabId);
    const record = await chromeApi.storage.session.get(key);
    const binding = record[key];
    if (!binding || binding.documentId !== sender.documentId || binding.frameId !== sender.frameId
      || binding.platform !== scope.platform || (platform && platform !== scope.platform)
      || binding.epoch !== scope.epoch || binding.scopeKey !== scope.scopeKey
      || binding.panel !== new URL(sender.url).searchParams.get('panel')) throw new Error('工作台连接已失效，请从当前页面重新打开。');
    const verified = await chromeApi.tabs.sendMessage(tabId, {type:'VERIFY_ERP_PANEL',panel:binding.panel,epoch:scope.epoch}, {documentId:binding.topId});
    if (!verified?.ok) throw new Error('工作台连接已失效，请从当前页面重新打开。');
    return binding;
  }
  return {attach,check,clear:tabId=>chromeApi.storage.session.remove(bindingKey(tabId))};
}
