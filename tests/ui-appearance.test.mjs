import test from 'node:test';
import assert from 'node:assert/strict';
import {createUiAppearance, readUiAppearance, uiAppearanceKeys} from '../src/ui-appearance.js';

const {theme, density} = uiAppearanceKeys;
const defaults = {theme:'light', density:'standard', resolvedTheme:'light'};
function events() {
  const listeners = new Set();
  return {
    addListener: fn => listeners.add(fn),
    removeListener: fn => listeners.delete(fn),
    fire(...args) { for (const fn of listeners) fn(...args); },
    count: () => listeners.size
  };
}
function fixture(initial = {}) {
  const values = {...initial}, reads = [], writes = [];
  const onChanged = events(), mediaChanges = events();
  const media = {
    matches:true,
    addEventListener: (_, fn) => mediaChanges.addListener(fn),
    removeEventListener: (_, fn) => mediaChanges.removeListener(fn)
  };
  function system(matches) {
    media.matches = matches;
    mediaChanges.fire({matches});
  }
  function update(patch) {
    Object.assign(values, patch);
    onChanged.fire(Object.fromEntries(Object.entries(patch).map(([key, newValue]) => [key, {newValue}])), 'local');
  }
  const local = {
    async get(keys) {
      reads.push(keys);
      return Object.fromEntries(keys.map(key => [key, values[key]]));
    },
    async set(patch) { writes.push(patch); update(patch); }
  };
  const env = {
    chrome:{runtime:{id:'fixture'}, storage:{local, onChanged}},
    matchMedia(query) { assert.equal(query, '(prefers-color-scheme: dark)'); return media; },
    get localStorage() { throw new Error('Unexpected host storage access'); }
  };
  return {env, local, reads, writes, values, system, update, mediaChanges, onChanged};
}

test('first use is light and standard, even on a dark system, with no business reads or writes', async () => {
  const f = fixture({settings:{model:'keep'}, tasks:[{id:1}], [theme]:'auto', [density]:false});
  const root = {dataset:{unrelated:'keep'}};
  const prefs = createUiAppearance({root}, f.env);
  assert.deepEqual(prefs.get(), defaults);
  assert.deepEqual(await prefs.ready, defaults);
  assert.deepEqual(root.dataset, {unrelated:'keep', xgTheme:'light', xgThemeMode:'light', xgDensity:'standard'});
  assert.deepEqual(f.reads, [[theme, density]]);
  assert.deepEqual(readUiAppearance(f.values), {theme:'light', density:'standard'});
  assert.equal(await prefs.set({settings:{}}), false);
  assert.equal(await prefs.set({theme:'dark', density:'unknown'}), false);
  assert.deepEqual(f.writes, []);
  assert.equal(await prefs.set({theme:'dark', settings:{}, tasks:[]}), true);
  assert.deepEqual(f.writes, [{[theme]:'dark'}]);
  assert.deepEqual(f.values.settings, {model:'keep'});
  assert.deepEqual(f.values.tasks, [{id:1}]);
  prefs.destroy();
});

test('system preference follows OS changes without writes, manual theme overrides it, and reopen restores both choices', async () => {
  const f = fixture(), states = [];
  const prefs = createUiAppearance({onChange: state => states.push(state)}, f.env);
  await prefs.ready;
  const saving = prefs.set({theme:'system'});
  assert.equal(prefs.get().resolvedTheme, 'dark');
  assert.equal(await saving, true);
  f.system(false);
  assert.equal(prefs.get().resolvedTheme, 'light');
  assert.deepEqual(f.writes, [{[theme]:'system'}]);
  await prefs.set({density:'compact'});
  prefs.destroy();
  prefs.destroy();
  assert.equal(f.mediaChanges.count(), 0);
  assert.equal(f.onChanged.count(), 0);
  f.system(true);
  assert.equal(states.length, 3);
  const again = createUiAppearance({}, f.env);
  assert.deepEqual(await again.ready, {theme:'system', density:'compact', resolvedTheme:'dark'});
  await again.set({theme:'light'});
  f.system(false);
  f.system(true);
  assert.equal(again.get().resolvedTheme, 'light');
  again.destroy();
});

test('independent windows synchronize disjoint edits, ignore session and business updates, and handle removal', async () => {
  const f = fixture(), states = [];
  const first = createUiAppearance({onChange: state => states.push(state)}, f.env);
  const second = createUiAppearance({}, f.env);
  await Promise.all([first.ready, second.ready]);
  f.onChanged.fire({[theme]:{newValue:'dark'}}, 'session');
  f.update({settings:{}, tasks:[]});
  assert.deepEqual(states, []);
  await Promise.all([first.set({theme:'dark'}), second.set({density:'compact'})]);
  assert.deepEqual(first.get(), {theme:'dark', density:'compact', resolvedTheme:'dark'});
  assert.deepEqual(second.get(), first.get());
  assert.deepEqual(f.writes, [{[theme]:'dark'}, {[density]:'compact'}]);
  f.onChanged.fire({[theme]:{}, [density]:{}}, 'local');
  assert.deepEqual(first.get(), defaults);
  assert.deepEqual(second.get(), defaults);
  first.destroy();
  second.destroy();
});

test('late snapshot cannot clobber a newer storage change or an early user edit', async () => {
  const f = fixture(), reading = Promise.withResolvers();
  f.local.get = () => reading.promise;
  const prefs = createUiAppearance({}, f.env);
  const saving = prefs.set({density:'compact'});
  f.update({[theme]:'system'});
  reading.resolve({[theme]:'light', [density]:'standard'});
  assert.equal(await saving, true);
  assert.deepEqual(prefs.get(), {theme:'system', density:'compact', resolvedTheme:'dark'});
  assert.deepEqual(f.writes, [{[density]:'compact'}]);
  prefs.destroy();
});

test('rapid writes serialize, a failed earlier write never undoes the newer choice, and a failure rolls back', async () => {
  const f = fixture(), errors = [], seen = [];
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  const save = f.local.set;
  let calls = 0;
  f.local.set = async patch => {
    calls++;
    if (calls === 1) { started.resolve(); await release.promise; }
    if (calls === 2) return save(patch);
    throw new Error('quota');
  };
  const prefs = createUiAppearance({
    onError: (error, phase) => errors.push([phase, error.message]),
    onChange: state => seen.push(state.theme)
  }, f.env);
  await prefs.ready;
  const first = prefs.set({theme:'dark'});
  await started.promise;
  const second = prefs.set({theme:'system'});
  assert.equal(prefs.get().theme, 'system');
  assert.equal(calls, 1);
  release.resolve();
  assert.deepEqual(await Promise.all([first, second]), [false, true]);
  assert.deepEqual(seen, ['dark', 'system']);
  assert.equal(await prefs.set({theme:'light'}), false);
  assert.deepEqual(prefs.get(), {theme:'system', density:'standard', resolvedTheme:'dark'});
  assert.deepEqual(errors, [['save', 'quota'], ['save', 'quota']]);
  prefs.destroy();
});

test('storage read failure is explicit, later save can recover, and a late acknowledgement respects another window', async () => {
  const f = fixture(), errors = [];
  f.local.get = async () => { throw new Error('read failed'); };
  const prefs = createUiAppearance({onError: (_, phase) => errors.push(phase)}, f.env);
  assert.deepEqual(await prefs.ready, defaults);
  assert.deepEqual(errors, ['load']);
  f.local.set = async patch => {
    f.update(patch);
    f.update({[theme]:'system'});
  };
  assert.equal(await prefs.set({theme:'dark'}), true);
  assert.equal(prefs.get().theme, 'system');
  prefs.destroy();
});

test('external shadow host only accepts appearance fields, follows the OS and never opens storage', async () => {
  const f = fixture(), host = {dataset:{}}, merchant = {dataset:{theme:'merchant'}};
  const env = {matchMedia:f.env.matchMedia, document:{documentElement:merchant}};
  const prefs = createUiAppearance({root:{host}, external:true}, env);
  await prefs.ready;
  prefs.sync({theme:'system', density:'compact', accountId:1, apiKey:'hidden'});
  assert.deepEqual(host.dataset, {xgTheme:'dark', xgThemeMode:'system', xgDensity:'compact'});
  f.system(false);
  assert.equal(host.dataset.xgTheme, 'light');
  assert.deepEqual(merchant.dataset, {theme:'merchant'});
  assert.equal(await prefs.set({theme:'dark'}), false);
  prefs.destroy();
  prefs.sync({theme:'dark'});
  f.system(true);
  assert.equal(host.dataset.xgTheme, 'light');
});

test('standalone preview keeps business keys intact and receives local storage changes only', async () => {
  const events = new EventTarget(), local = new Map([['personal-tk-v1','keep']]);
  const storage = {getItem:key => local.get(key), setItem:(key, value) => local.set(key, value)};
  const env = Object.assign(events, {localStorage:storage});
  const prefs = createUiAppearance({}, env);
  await prefs.ready;
  assert.equal(await prefs.set({theme:'dark'}), true);
  assert.deepEqual([...local], [['personal-tk-v1','keep'], [theme,'dark']]);
  const change = (storageArea, key, newValue) => events.dispatchEvent(Object.assign(new Event('storage'), {storageArea,key,newValue}));
  change({}, theme, 'light');
  assert.equal(prefs.get().theme, 'dark');
  change(storage, density, 'compact');
  assert.equal(prefs.get().density, 'compact');
  change(storage, null);
  assert.deepEqual(prefs.get(), defaults);
  prefs.destroy();
  change(storage, theme, 'dark');
  assert.deepEqual(prefs.get(), defaults);
});
