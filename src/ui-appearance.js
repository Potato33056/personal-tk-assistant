// Separate keys let one window change the theme while another adjusts density.
export const uiAppearanceKeys = Object.freeze({theme:'xinggui.ui.theme', density:'xinggui.ui.density'});
const fields = Object.keys(uiAppearanceKeys);
const choices = {theme:['light', 'dark', 'system'], density:['standard', 'compact']};
const normalized = (field, value) => choices[field].includes(value) ? value : choices[field][0];

// Only these two public values may cross from trusted storage into page tools.
export function readUiAppearance(values) {
  return {
    theme: normalized('theme', values?.[uiAppearanceKeys.theme]),
    density: normalized('density', values?.[uiAppearanceKeys.density])
  };
}

// The standalone preview has its own origin. Never fall back to the merchant's
// localStorage when the extension is unavailable or its context is invalid.
function appearanceStorage(env, receive) {
  const keys = Object.values(uiAppearanceKeys);
  if (env.chrome?.runtime?.id || import.meta.url.startsWith('chrome-extension:')) {
    const {local, onChanged} = env.chrome.storage;
    function changed(changes, area) {
      if (area !== 'local') return;
      const patch = {};
      for (const key of keys) if (Object.hasOwn(changes, key)) patch[key] = changes[key].newValue;
      receive(patch);
    }
    onChanged?.addListener(changed);
    return {
      load: () => local.get(keys),
      save: values => local.set(values),
      stop: () => onChanged?.removeListener(changed)
    };
  }
  const storage = env.localStorage;
  function changed(event) {
    if (event.storageArea !== storage) return;
    if (event.key === null) receive(Object.fromEntries(keys.map(key => [key, undefined])));
    else if (keys.includes(event.key)) receive({[event.key]:event.newValue});
  }
  env.addEventListener('storage', changed);
  return {
    load: () => Object.fromEntries(keys.map(key => [key, storage.getItem(key)])),
    save(values) {
      for (const [key, value] of Object.entries(values)) {
        storage.setItem(key, value);
        receive({[key]:value});
      }
    },
    stop: () => env.removeEventListener('storage', changed)
  };
}

// Supply an extension-owned Element or ShadowRoot. Content scripts use
// external:true and sync({theme, density}) from the limited background message.
export function createUiAppearance({root, external = false, onChange, onError} = {}, env = globalThis) {
  const target = root?.host?.dataset ? root.host : root;
  const media = env.matchMedia?.('(prefers-color-scheme: dark)');
  const saved = readUiAppearance();
  const pending = {};
  const revisions = {theme:0, density:0};
  let state, storage, destroyed = false;

  function paint() {
    if (destroyed) return;
    const theme = pending.theme?.theme ?? saved.theme;
    const density = pending.density?.density ?? saved.density;
    const resolvedTheme = theme === 'system' ? (media?.matches ? 'dark' : 'light') : theme;
    if (state?.theme === theme && state.density === density && state.resolvedTheme === resolvedTheme) return;
    const previous = state;
    state = Object.freeze({theme, density, resolvedTheme});
    if (target) {
      target.dataset.xgTheme = resolvedTheme;
      target.dataset.xgThemeMode = theme;
      target.dataset.xgDensity = density;
    }
    if (previous) onChange?.(state);
  }
  function receive(values) {
    if (destroyed) return;
    for (const field of fields) {
      const key = uiAppearanceKeys[field];
      if (!Object.hasOwn(values, key)) continue;
      saved[field] = normalized(field, values[key]);
      revisions[field]++;
    }
    paint();
  }
  function sync(values) {
    if (!external || destroyed || !values) return;
    const patch = {};
    for (const field of fields) if (Object.hasOwn(values, field)) patch[uiAppearanceKeys[field]] = values[field];
    receive(patch);
  }
  async function load() {
    if (!external) {
      try {
        storage = appearanceStorage(env, receive);
        const values = readUiAppearance(await storage.load());
        // A storage event can arrive before this initial snapshot.
        for (const field of fields) if (!revisions[field]) saved[field] = values[field];
      } catch (error) {
        if (!destroyed) onError?.(error, 'load');
      }
      paint();
    }
    return state;
  }
  async function save(patch) {
    const start = {...revisions};
    const names = Object.keys(patch);
    let failure;
    try {
      await storage.save(Object.fromEntries(names.map(name => [uiAppearanceKeys[name], patch[name]])));
      for (const name of names) if (start[name] === revisions[name]) saved[name] = patch[name];
    } catch (error) {
      failure = error || new Error('未能保存外观设置。');
    }
    // A failed write rolls back to the last durable value, unless a newer
    // choice is already on screen. Never overwrite a newer storage event.
    for (const name of names) if (pending[name] === patch) delete pending[name];
    paint();
    if (failure && !destroyed) onError?.(failure, 'save');
    return !failure;
  }
  function set(values) {
    if (external || destroyed || !values) return Promise.resolve(false);
    const names = fields.filter(name => Object.hasOwn(values, name));
    if (!names.length || names.some(name => !choices[name].includes(values[name]))) return Promise.resolve(false);
    const patch = Object.fromEntries(names.map(name => [name, values[name]]));
    for (const name of names) pending[name] = patch;
    writes = writes.then(() => save(patch));
    const result = writes;
    paint();
    return result;
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    media?.removeEventListener('change', paint);
    storage?.stop();
  }

  paint();
  media?.addEventListener('change', paint);
  const ready = load();
  let writes = ready;
  return {ready, get: () => state, set, sync, destroy};
}
