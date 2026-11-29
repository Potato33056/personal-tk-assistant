import {isExtension} from './platform.js';

const orderOrigin = 'https://fx.obrase.com/*';

export async function grantDuohongReadPermission() {
  try {
    return await chrome.permissions.request({origins: [orderOrigin]});
  } catch {
    return false;
  }
}

export async function requestDuohong(action, payload = {}) {
  if (!isExtension) throw Object.assign(new Error('请在已安装的扩展中读取多鸿订单。'), {code: 'DUOHONG_EXTENSION'});
  const response = await chrome.runtime.sendMessage({type: 'DUOHONG_ORDERS', action, payload});
  if (!response?.ok) throw Object.assign(new Error('多鸿订单操作失败。'), {
    code: response?.code, detail: typeof response?.detail === 'string' ? response.detail : ''
  });
  return response.data;
}
