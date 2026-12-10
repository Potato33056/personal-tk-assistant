import {sendBackgroundMessage} from './background-message-retry.js';
import {operationsShopKey} from './operations-model.js';
import {operationsEscape as e, operationsSelection, renderOperationsOverview} from './operations-ui.js';
import {healthExportSheets} from './shop-health-model.js';
import {shopHealthWorkbook} from './shop-health-export.js';

const syncStatus = {disabled: '请先开启店铺健康统计。', ignored: '当前店铺已忽略。', unbound: '请先绑定当前店铺。', interval: '当前店铺尚未到自动同步时间。'};
function syncMessage(result = {}) {
  if (result.error) return result.error;
  if (result.skipped) return syncStatus[result.skipped] || '';
  if (!result.saved) return '同步未保存，请刷新列表核对。';
  return result.problems?.length ? result.problems.join('、') + '本次未完整读取，请查看最近同步状态。' : '已同步当前店铺。';
}

export function mountOperationsWorkspace(host, {mode = '', canRead, extension, epoch, download, showLocal}) {
  if (!host) return;
  if (!extension) {
    host.textContent = '请加载星轨扩展后连接运营中心。';
    if (mode) showLocal();
    return;
  }
  const active = () => host.isConnected;
  const selected = new Set();
  let connection, data, view = {type: mode}, message = '', busy = false;
  let confirmation = null, filter = '';
  async function request(action, input = {}) {
    const result = await sendBackgroundMessage({type: 'OPERATIONS_' + action, contextEpoch: epoch, ...input});
    if (!result?.ok) throw new Error(result?.error || '运营中心请求失败。');
    return result.data;
  }
  function render() {
    if (!active()) return;
    if (!connection && mode) {
      host.hidden = true;
      showLocal();
      return;
    }
    host.hidden = false;
    if (!connection) {
      host.innerHTML = `<div class="operations-results"><p>在星轨运营中心网页生成配对码，然后连接当前浏览器。</p>
        <form data-ops-pair class="operations-controls">
          <label>运营中心地址 <input name="origin" type="url" required placeholder="https://"></label>
          <label>设备名称 <input name="label" required maxlength="80"></label>
          <label>配对码 <input name="code" required autocomplete="off"></label>
          <button ${busy ? 'disabled' : ''}>连接设备</button>
        </form><p data-ops-status role="status">${e(message)}</p></div>`;
      return;
    }
    const shops = (data?.shops || []).filter(shop => !filter || (filter === 'ignored' ? shop.ignored : !shop.ignored));
    const rows = mode ? shops.map(shop => `<label><input type="checkbox" data-ops-select="${e(shop.key)}" ${selected.has(shop.key) ? 'checked' : ''}>${e(shop.name)} · ${e(shop.region)}</label>`).join('') : '';
    host.innerHTML = `<div class="operations-controls">
      ${mode ? '' : `<a target="_blank" rel="noopener noreferrer" href="${e(connection.origin)}">在网页打开运营中心</a>
        <button type="button" data-ops-action="disconnect" ${busy ? 'disabled' : ''}>断开当前设备</button>
        <button type="button" data-ops-action="identify" ${canRead && !busy ? '' : 'disabled'}>绑定当前店铺</button>`}
      ${!data || data.healthEnabled ? '' : `<button type="button" data-ops-action="enable" ${busy ? 'disabled' : ''}>开启店铺健康统计</button>`}
      <button type="button" data-ops-action="sync" ${canRead && !busy && data?.healthEnabled ? '' : 'disabled'}>同步当前店铺</button>
      <button type="button" data-ops-action="reload" ${busy ? 'disabled' : ''}>刷新列表</button>
    </div>
    ${confirmation ? `<div class="operations-controls"><strong>绑定 ${e(confirmation.name || confirmation.sellerId)} · ${e(confirmation.region)}</strong>
      <button type="button" data-ops-action="bind" ${busy ? 'disabled' : ''}>确认绑定</button><button type="button" data-ops-action="cancel" ${busy ? 'disabled' : ''}>取消</button></div>` : ''}
    <p data-ops-status role="status">${e(message)}</p>
    ${mode && data ? `<div class="operations-controls">
      <label>忽略状态 <select data-ops-ignore-filter><option value="">全部</option><option value="active" ${filter === 'active' ? 'selected' : ''}>未忽略</option><option value="ignored" ${filter === 'ignored' ? 'selected' : ''}>已忽略</option></select></label>
      <button type="button" data-ops-action="export" ${busy || !shops.length ? 'disabled' : ''}>导出</button>
      <button type="button" data-ops-action="ignore" ${busy || !selected.size ? 'disabled' : ''}>忽略</button>
      <button type="button" data-ops-action="unignore" ${busy || !selected.size ? 'disabled' : ''}>移除忽略</button>
    </div>${rows ? '<div class="operations-controls">' + rows + '</div>' : ''}` : ''}
    ${data ? renderOperationsOverview({...data, shops}, view) : ''}`;
  }
  async function load() {
    connection = await request('CONNECTION');
    data = connection ? await request('OVERVIEW') : null;
  }
  async function doAction(action) {
    switch (action) {
      case 'reload': await load(); break;
      case 'disconnect': await request('DISCONNECT'); connection = data = null; break;
      case 'identify': confirmation = await request('CURRENT_SHOP'); break;
      case 'cancel': confirmation = null; break;
      case 'bind': {
        const result = await request('BIND', {key: operationsShopKey(confirmation)});
        confirmation = null;
        message = '已绑定。' + syncMessage(result.sync);
        await load();
        break;
      }
      case 'enable': {
        try {await request('HEALTH', {enabled: true});}
        finally {await load();}
        break;
      }
      case 'sync': {
        const result = await request('SYNC');
        message = syncMessage(result);
        await load();
        break;
      }
      case 'ignore': case 'unignore':
        await request('IGNORE', {keys: [...selected], ignored: action === 'ignore'});
        selected.clear();
        await load();
        break;
      case 'export': {
        const relevant = data.shops.filter(shop => selected.size ? selected.has(shop.key) : !filter || (filter === 'ignored' ? shop.ignored : !shop.ignored));
        const rows = relevant.map(({sellerId, region, name, snapshot}) => ({
          shop_id: sellerId, region_code: region, shop_name: name, health_score: snapshot.score?.value,
          violation_count: snapshot.violations?.total,
          recent_records: snapshot.violations?.records?.map(record => ({...record, violation_type: record.type, violation_create_time: record.create_time})),
          negative_review_count: snapshot.reviews?.records?.length, recent_negative_reviews: snapshot.reviews?.records,
          negative_review_rate: snapshot.stats?.value?.total_rate, negative_review_stats: snapshot.stats?.value,
          latest_sync_time: Math.max(snapshot.violations?.observedAt || 0, snapshot.reviews?.observedAt || 0)
        }));
        const sheets = healthExportSheets(rows, mode === 'reviews' ? 'negativeReviews' : 'violations', {
          formatDate: value => value ? new Date(Number(value) < 1e12 ? Number(value) * 1000 : Number(value)).toLocaleString('zh-CN') : '-'
        });
        download(shopHealthWorkbook(sheets), '星轨店铺健康.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        break;
      }
    }
  }
  host.addEventListener('submit', async event => {
    if (!event.target.hasAttribute('data-ops-pair')) return;
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.target));
    const button = event.target.querySelector('button');
    busy = true;button.disabled = true;message = '';
    try {
      const origin = new URL(fields.origin).origin;
      if (!await chrome.permissions.request({origins: [origin + '/*']})) throw new Error('运营中心访问权限未授予。');
      connection = await request('PAIR', {...fields, origin});
      await load();
    } catch (error) {
      message = error.message;
      const status = host.querySelector('[data-ops-status]');
      if (status) status.textContent = message;
    } finally {
      busy = false;button.disabled = false;
      if (connection) render();
    }
  });
  host.addEventListener('change', event => {
    if (event.target.hasAttribute('data-ops-ignore-filter')) {filter = event.target.value; selected.clear(); view = {type: mode};}
    else if (event.target.dataset.opsSelect) {
      if (event.target.checked) selected.add(event.target.dataset.opsSelect);
      else selected.delete(event.target.dataset.opsSelect);
    } else return;
    render();
  });
  host.addEventListener('click', async event => {
    const button = event.target.closest('button[type=button]');
    if (!button || busy) return;
    const next = operationsSelection(button, view);
    if (next) {view = next; render(); return;}
    const action = button.dataset.opsAction;
    if (!action) return;
    busy = true; message = ''; render();
    try {await doAction(action);}
    catch (error) {message = error.message;}
    finally {busy = false; render();}
  });
  void load().catch(error => {message = error.message;}).finally(render);
}
