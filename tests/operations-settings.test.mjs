import assert from 'node:assert/strict';
import test from 'node:test';
import {mountOperationsSettings} from '../src/operations-settings.js';

const scope = {accountOrigin: 'https://ops.test', accountUsername: 'fixture'};
const session = {authenticated: true, origin: scope.accountOrigin, username: scope.accountUsername};
const ok = data => ({ok: true, data});
const enabled = healthEnabled => ok({healthEnabled});

function fixture(...responses) {
  const calls = [], elements = new Map(), listeners = new Set();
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
    send: async request => { calls.push(request); return responses.shift(); }
  });
  return {
    calls, ready, listeners, toggle: host.querySelector('[data-ops-health-switch]'),
    login: host.querySelector('a'), status: host.querySelector('#ops-settings-status'),
    retry: host.querySelector('[data-ops-settings-reload]')
  };
}
test.afterEach(() => mountOperationsSettings(null));

test('health settings do not read or write store data without login', async () => {
  const ui = fixture(ok({authenticated: false}));
  await ui.ready;
  assert.equal(ui.login.hidden, false);
  assert.equal(ui.toggle.disabled, true);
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
