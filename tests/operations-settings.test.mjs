import assert from 'node:assert/strict';
import test from 'node:test';
import {mountOperationsSettings} from '../src/operations-settings.js';

const scope = {accountOrigin: 'https://ops.test', accountUsername: 'fixture'};
const session = {authenticated: true, origin: scope.accountOrigin, username: scope.accountUsername};
const ok = data => ({ok: true, data});
const enabled = healthEnabled => ok({healthEnabled});

function fixture(...responses) {
  const calls = [], elements = new Map(), listeners = new Set();
  const productCalls=[],productReplies=[];
  const host = {
    isConnected: true,
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, {
        addEventListener(type, fn) { this[type] = fn; },
        removeEventListener(type) { delete this[type]; }
      });
      return elements.get(selector);
    }
  };
  const ready = mountOperationsSettings(host, {
    epoch: 15,
    changes: {addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn)},
    send: async request => {
      if(request.type==='OPERATIONS_PRODUCT_FLAGS'){
        productCalls.push(request);
        return productReplies.shift()??ok({risk_badges_enabled:false,product_auto_sync_enabled:false});
      }
      calls.push(request); return responses.shift();
    }
  });
  return {
    html:host.innerHTML, calls, ready, listeners, toggle: host.querySelector('[data-ops-health-switch]'),
    login: host.querySelector('a'), status: host.querySelector('#ops-settings-status'),
    retry: host.querySelector('[data-ops-settings-reload]'),productCalls,productReplies,
    auto:host.querySelector('[data-ops-product-auto]'),badges:host.querySelector('[data-ops-risk-badges]'),
    productStatus:host.querySelector('#ops-products-status'),reload:host.querySelector('[data-ops-products-reload]')
  };
}
test.afterEach(() => mountOperationsSettings(null));

test('health settings do not read or write store data without login', async () => {
  const ui = fixture(ok({authenticated: false}));
  await ui.ready;
  assert.equal(ui.login.hidden, false);
  assert.equal(ui.toggle.disabled, true);
  assert.equal(ui.auto.disabled,true);
  assert.equal(ui.badges.disabled,true);
  assert.deepEqual(ui.productCalls,[]);
  await ui.toggle.change();
  assert.deepEqual(ui.calls, [{type:'OPERATIONS_CONNECTION', contextEpoch:15}]);
});

test('health settings save on change with the original account only, accepting the server value', async () => {
  const ui = fixture(ok(session), enabled(false), enabled(true), enabled(false));
  await ui.ready;
  for (const checked of [true, false]) {
    ui.toggle.checked = checked;
    const save = ui.toggle.change();
    assert.equal(ui.toggle.disabled, true);
    await ui.toggle.change();
    await save;
    assert.equal(ui.toggle.checked, checked);
    assert.equal(ui.toggle.disabled, false);
  }
  assert.deepEqual(ui.calls, [
    {type:'OPERATIONS_CONNECTION', contextEpoch:15},
    {type:'OPERATIONS_OVERVIEW', contextEpoch:15, ...scope},
    {type:'OPERATIONS_HEALTH', contextEpoch:15, ...scope, enabled:true},
    {type:'OPERATIONS_HEALTH', contextEpoch:15, ...scope, enabled:false}
  ]);
});

test('failed health save restores previous switch and requires a read, never repeats the write', async () => {
  const ui = fixture(ok(session), enabled(true), {ok:false,error:'offline'}, ok(session), enabled(false));
  await ui.ready;
  ui.toggle.checked = false;
  await ui.toggle.change();
  assert.equal(ui.toggle.checked, true);
  assert.equal(ui.toggle.disabled, true);
  assert.match(ui.status.textContent, /待核对/);
  assert.equal(ui.retry.hidden, false);
  await ui.retry.click();
  assert.equal(ui.toggle.checked, false);
  assert.equal(ui.toggle.disabled, false);
  assert.equal(ui.calls.filter(item => item.type==='OPERATIONS_HEALTH').length, 1);
});

test('session replacement invalidates a delayed read and detaches listeners on navigation', async () => {
  const late = Promise.withResolvers();
  const ui = fixture(ok(session), late.promise);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ui.calls.length, 2);
  for (const changed of ui.listeners) changed({operationsAccountSession:{}}, 'local');
  late.resolve(enabled(true));
  await ui.ready;
  assert.equal(ui.toggle.checked, false);
  assert.equal(ui.toggle.disabled, true);
  assert.doesNotMatch(ui.status.textContent, /fixture/);
  mountOperationsSettings(null);
  assert.equal(ui.listeners.size, 0);
  assert.equal(ui.toggle.change, undefined);
});

test('155 independent account product switches use the server receipt and never activate health',async()=>{
  const ui=fixture(ok(session),enabled(false));
  await ui.ready;
  assert.match(ui.html,/健康分、二审、违规和差评/);
  assert.match(ui.html,/自动同步商品目录、可售库存、关联促销和商品经营指标/);
  assert.match(ui.html,/本地今天及前 7 天。店铺经营数据、保证金和回款按各自的周期自动同步/);
  const read={type:'OPERATIONS_PRODUCT_FLAGS',contextEpoch:15,...scope};
  assert.deepEqual(ui.productCalls,[read]);
  assert.equal(ui.auto.disabled,false);
  assert.equal(ui.badges.disabled,false);
  const late=Promise.withResolvers();
  ui.productReplies.push(late.promise);
  ui.auto.checked=true;
  const save=ui.auto.change();
  await ui.badges.change();
  assert.deepEqual(ui.productCalls,[read,{...read,name:'product_auto_sync_enabled',enabled:true}]);
  assert.equal(ui.toggle.disabled,false);
  late.resolve(ok({product_auto_sync_enabled:true,risk_badges_enabled:false}));
  await save;
  assert.equal(ui.auto.checked,true);
  assert.equal(ui.badges.checked,false);
  ui.productReplies.push({ok:false,error:'offline'});
  ui.badges.checked=true;
  await ui.badges.change();
  assert.equal(ui.badges.checked,false);
  assert.equal(ui.auto.checked,true);
  assert.equal(ui.badges.disabled,true);
  assert.match(ui.productStatus.textContent,/待核对/);
  ui.productReplies.push(ok({product_auto_sync_enabled:true,risk_badges_enabled:true}));
  await ui.reload.click();
  assert.equal(ui.badges.checked,true);
  assert.deepEqual(ui.productCalls.slice(2),[{...read,name:'risk_badges_enabled',enabled:true},read]);
  assert.equal(ui.calls.length,2);
  assert.equal(ui.toggle.checked,false);
});

test('155 a late product response respects signout and unsupported servers keep health usable',async()=>{
  const ui=fixture(ok(session),enabled(true));
  ui.productReplies.push({ok:false,status:404});
  await ui.ready;
  assert.equal(ui.toggle.checked,true);
  assert.equal(ui.toggle.disabled,false);
  assert.equal(ui.badges.disabled,true);
  const late=Promise.withResolvers();
  ui.productReplies.push(late.promise);
  const read=ui.reload.click();
  for(const listener of ui.listeners)listener({operationsAccountSession:{}},'local');
  late.resolve(ok({risk_badges_enabled:true,product_auto_sync_enabled:true}));
  await read;
  assert.equal(ui.auto.disabled,true);
  assert.equal(ui.auto.checked,false);
  assert.equal(ui.badges.disabled,true);
  assert.equal(ui.badges.checked,false);
  mountOperationsSettings(null);
  assert.equal(ui.auto.change,undefined);
  assert.equal(ui.badges.change,undefined);
});
