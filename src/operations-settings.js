import {sendBackgroundMessage} from './background-message-retry.js';
import {matchesOperationsBuild, reloadOperations} from './operations-model.js';

// These switches belong to the signed-in account, independently of local page tools.
let unmount;
export function mountOperationsSettings(host, {
  epoch, send = sendBackgroundMessage, changes = globalThis.chrome?.storage?.onChanged
} = {}) {
  unmount?.();
  unmount = null;
  if (!host) return;

  host.innerHTML = `<label class="settings-row">
    <span>店铺健康统计</span>
    <input type="checkbox" role="switch" aria-label="店铺健康统计" data-ops-health-switch
      aria-describedby="ops-settings-scope ops-settings-status" disabled>
  </label>
  <div class="ops-settings-note">
    <p id="ops-settings-scope">此设置对同一星轨账号的所有采集浏览器生效。开启后，已绑定且未忽略的在用店铺可同步健康分、二审、违规和差评。</p>
    <p id="ops-settings-status" role="status"></p>
    <a href="app.html?view=account" target="_blank" rel="noopener noreferrer" hidden>登录星轨账号</a>
    <button type="button" data-ops-settings-reload hidden>重新读取</button>
  </div>
  <label class="settings-row">
    <span>商品自动同步</span>
    <input type="checkbox" role="switch" aria-label="商品自动同步" data-ops-product-auto
      aria-describedby="ops-auto-scope ops-products-status" disabled>
  </label>
  <div class="ops-settings-note"><p id="ops-auto-scope">开启后自动同步商品目录、可售库存、关联促销和商品经营指标。经营指标默认读取本地今天及前 7 天。店铺经营数据、保证金和回款按各自的周期自动同步。请保持已绑定店铺的商家后台页面打开并登录。已搁置的店铺暂停自动读取。</p></div>
  <label class="settings-row">
    <span>商品风险徽标</span>
    <input type="checkbox" role="switch" aria-label="商品风险徽标" data-ops-risk-badges
      aria-describedby="ops-risk-scope ops-products-status" disabled>
  </label>
  <div class="ops-settings-note">
    <p id="ops-risk-scope">开启后，已绑定店铺的商家商品页会在商品 ID 旁显示已有的风险提示。两个商品设置均对同一星轨账号生效。</p>
    <p id="ops-products-status" role="status"></p>
    <button type="button" data-ops-products-reload hidden>重新读取商品设置</button>
  </div>`;
  const toggle = host.querySelector('[data-ops-health-switch]');
  const status = host.querySelector('#ops-settings-status');
  const login = host.querySelector('a');
  const retry = host.querySelector('[data-ops-settings-reload]');
  const controls={product_auto_sync_enabled:host.querySelector('[data-ops-product-auto]'),
    risk_badges_enabled:host.querySelector('[data-ops-risk-badges]')};
  const productStatus=host.querySelector('#ops-products-status');
  const productRetry=host.querySelector('[data-ops-products-reload]');
  let flags=null, productGeneration=0;
  let account = null, enabled = false, generation = 0;
  const current = id => id === generation && host.isConnected;
  const request = async (action, input = {}) => {
    const result = await send({type: 'OPERATIONS_' + action, contextEpoch: epoch, ...input});
    if (!result?.ok) throw Object.assign(new Error(result?.error || '运营中心未响应。'), {status: result?.status});
    return result.data;
  };
  function reset(message, offerLogin = false) {
    generation++;
    resetProducts();
    account = null;
    toggle.disabled = true;
    toggle.checked = false;
    login.hidden = !offerLogin;
    retry.hidden = false;
    status.textContent = message;
  }
  function resetProducts(){
    productGeneration++;
    flags=null;
    for(const control of Object.values(controls)){control.checked=false;control.disabled=true;}
    productStatus.textContent='';
    productRetry.hidden=true;
  }
  async function products(name){
    if(!account || !host.isConnected || (name&&controls[name].disabled))return;
    const id=++productGeneration;
    for(const control of Object.values(controls))control.disabled=true;
    productRetry.hidden=true;
    productStatus.textContent=name?'正在保存商品设置…':'正在读取商品设置…';
    try{
      const result=await request('PRODUCT_FLAGS',{...account,...(name?{name,enabled:controls[name].checked}:{})});
      if(id!==productGeneration||!host.isConnected)return;
      if(!Object.keys(controls).every(key=>typeof result?.[key]==='boolean'))throw new Error('服务未返回商品设置。');
      flags=result;
      for(const [key,control] of Object.entries(controls)){control.checked=flags[key];control.disabled=false;}
      productStatus.textContent=name?'商品设置已保存。':'';
    }catch(error){
      if(id!==productGeneration||!host.isConnected)return;
      if(error.status===401)return reset('登录已失效，请重新登录。',true);
      if(error.status===409)return reset('星轨账号或服务地址已变更，请重新读取。');
      for(const [key,control] of Object.entries(controls))control.checked=flags?.[key]===true;
      productRetry.hidden=false;
      productStatus.textContent=name?'商品设置保存结果待核对，请重新读取。':
        error.status===404?'当前服务尚未支持商品设置。':'商品设置读取失败，请重新读取。';
    }
  }
  function display(data) {
    if (typeof data?.healthEnabled !== 'boolean') throw new Error('服务未返回统计开关状态。');
    enabled = data.healthEnabled;
    toggle.checked = enabled;
    toggle.disabled = false;
    status.textContent = account.accountUsername + ' · ' + (enabled ? '已开启' : '已关闭');
  }
  function failure(error, saving) {
    if (error.status === 401) return reset('登录已失效，请重新登录。', true);
    if (error.status === 409) return reset('星轨账号或服务地址已变更，请重新读取。');
    // A lost response does not prove whether the server changed the setting.
    toggle.checked = saving && enabled;
    toggle.disabled = true;
    retry.hidden = false;
    status.textContent = (saving ? '保存结果待核对，请重新读取。' : '未能读取开关状态。') + error.message;
  }
  async function load() {
    const id = ++generation;
    resetProducts();
    toggle.disabled = true;
    login.hidden = retry.hidden = true;
    status.textContent = '正在读取店铺健康统计设置…';
    try {
      const session = await request('CONNECTION');
      if (!current(id)) return;
      if (!matchesOperationsBuild(session)) return reset(reloadOperations);
      if (!session?.authenticated) return reset('请先在个人中心登录星轨账号。', true);
      if (!session.origin || !session.username) throw new Error('缺少账号信息，请重新登录。');
      account = {accountOrigin: session.origin, accountUsername: session.username};
      const healthRead=request('OVERVIEW', account).then(data=>{if(current(id))display(data);});
      await Promise.all([healthRead,products()]);
    } catch (error) {
      if (current(id)) failure(error, false);
    }
  }
  async function save() {
    if (!account || toggle.disabled || !host.isConnected) return;
    const id = ++generation;
    toggle.disabled = true;
    status.textContent = '正在保存…';
    try {
      const data = await request('HEALTH', {...account, enabled: toggle.checked});
      if (current(id)) display(data);
    } catch (error) {
      if (current(id)) failure(error, true);
    }
  }
  function sessionChanged(updated, area) {
    if (area === 'local' && Object.hasOwn(updated, 'operationsAccountSession')) {
      reset('星轨登录状态已变化，请重新读取。');
    }
  }
  changes?.addListener(sessionChanged);
  const readProducts=()=>products();
  const saveAuto=()=>products('product_auto_sync_enabled');
  const saveBadges=()=>products('risk_badges_enabled');
  controls.product_auto_sync_enabled.addEventListener('change',saveAuto);
  controls.risk_badges_enabled.addEventListener('change',saveBadges);
  productRetry.addEventListener('click',readProducts);
  toggle.addEventListener('change', save);
  retry.addEventListener('click', load);
  unmount = () => {
    generation++;
    productGeneration++;
    controls.product_auto_sync_enabled.removeEventListener('change',saveAuto);
    controls.risk_badges_enabled.removeEventListener('change',saveBadges);
    productRetry.removeEventListener('click',readProducts);
    changes?.removeListener(sessionChanged);
    toggle.removeEventListener('change', save);
    retry.removeEventListener('click', load);
  };
  return load();
}
