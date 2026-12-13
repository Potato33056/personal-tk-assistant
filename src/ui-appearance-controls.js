// Appearance is independent of the settings forms and the workbench render cycle.
const modes = {light:'浅色', dark:'深色', system:'跟随系统'};
const densities = {standard:'标准', compact:'紧凑'};
const icons = {
  light:'<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  dark:'<path d="M9 2a10 10 0 1 1-7 15A11 11 0 0 0 9 2Z"/>',
  system:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M1 20h22"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10v.5"/>'
};

function icon(key) {
  return `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
}

// A fixed, non-interactive swatch of the light/dark interface, independent of the current theme.
function swatch(dark) {
  const [canvas, panel, tile, line] = dark
    ? ['#0e1726','#1d2e47','#446084','#3d526e']
    : ['#ecf1f7','#ffffff','#cbdaf0','#d7e0ee'];
  return `<svg viewBox="0 0 300 166" preserveAspectRatio="none" aria-hidden="true">
    <path fill="${canvas}" d="M0 0h300v166H0z"/>
    <path fill="#162743" d="M0 0h60v166H0z"/>
    <rect x="10" y="15" width="24" height="8" rx="3" fill="#f5f8ff"/>
    <rect x="7" y="40" width="46" height="11" rx="3" fill="#3168dc"/>
    <path d="M12 67h28M12 85h28M12 103h28" stroke="#748aa8" stroke-width="4" stroke-linecap="round"/>
    <rect x="71" y="19" width="68" height="7" rx="3" fill="#93a9c7"/>
    <rect x="245" y="17" width="43" height="11" rx="3" fill="#3168dc"/>
    <rect x="71" y="40" width="218" height="102" rx="5" fill="${panel}"/>
    ${[48,72,96,120].map(y=>`<rect x="79" y="${y}" width="13" height="13" rx="3" fill="${tile}"/>
      <path d="M102 ${y+6.5}h79m61 0h36" stroke="${line}" stroke-width="4" stroke-linecap="round"/>`).join('')}
  </svg>`;
}

function themeOption(key) {
  return `<label class="xg-choice xg-theme-choice">
    <span class="xg-swatch" aria-hidden="true">${swatch(key==='dark')}${key==='system'?swatch(true):''}</span>
    <span class="xg-theme-title">${icon(key)}${modes[key]}</span>
    <input type="radio" name="xg-theme" value="${key}" data-xg-pref="theme" aria-label="${modes[key]}">
  </label>`;
}

function densityOption(key) {
  const compact = key==='compact';
  return `<label class="xg-choice xg-density-choice">
    <svg width="46" height="38" viewBox="0 0 46 38" aria-hidden="true">
      <path d="${compact?'M10 10h26M10 16h26M10 22h26M10 28h26':'M10 10h26M10 19h26M10 28h26'}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    </svg>
    <span>${densities[key]}<small id="xg-${key}-hint">${compact?'普通列表行高 54 px 起，一屏显示更多记录':'普通列表行高 64 px 起，适合查看商品详情'}</small></span>
    <input type="radio" name="xg-density" value="${key}" data-xg-pref="density" aria-label="${densities[key]}" aria-describedby="xg-${key}-hint">
  </label>`;
}

export function appearanceSettings() {
  return `<section class="surface settings-card xg-appearance" aria-labelledby="xg-appearance-title">
    <header class="settings-card-head"><h2 id="xg-appearance-title">外观设置</h2></header>
    <div class="settings-card-body">
      <fieldset>
        <legend>主题模式</legend>
        <p>切换后立即生效，保留已勾选的商品和正在填写的内容。</p>
        <div class="xg-choices xg-themes">${Object.keys(modes).map(themeOption).join('')}</div>
      </fieldset>
      <fieldset>
        <legend>显示密度</legend>
        <p>调整普通列表行高和控件间距，文字大小保持不变。</p>
        <div class="xg-choices xg-densities">${Object.keys(densities).map(densityOption).join('')}</div>
      </fieldset>
    </div>
    <footer>${icon('info')}<span>只影响星轨界面，妙手、TikTok 等网站保留原有外观。</span><span>外观设置自动保存</span></footer>
  </section>`;
}

export function appearanceToggle() {
  return `<button type="button" data-xg-toggle="dark" aria-label="切换到深色模式" title="切换到深色模式">
    ${['dark','light'].map(key=>`<span class="xg-target-${key}">${icon(key)}<span class="nav-label">${modes[key]}模式</span></span>`).join('')}
  </button>`;
}

function nextTheme(appearance) {
  return appearance.get().resolvedTheme==='dark' ? 'light' : 'dark';
}

// Called after a normal app render and on appearance changes. Never remount an active control.
export function syncAppearanceControls(root, appearance) {
  const current = appearance.get();
  for (const input of root.querySelectorAll('.xg-appearance input[data-xg-pref]')) {
    input.checked = current[input.dataset.xgPref]===input.value;
  }
  const button = root.querySelector('[data-xg-toggle]');
  if (button) {
    const next = nextTheme(appearance);
    button.dataset.xgToggle = next;
    button.title = `切换到${modes[next]}模式`;
    button.setAttribute('aria-label',button.title);
  }
}

export function bindAppearanceControls(root, appearance, notify) {
  let latest = 0;
  async function change(key,value) {
    const id = ++latest;
    // The controller owns error reporting and rolls back a failed write.
    const saved = await appearance.set({[key]:value});
    if (saved && latest===id && appearance.get()[key]===value) notify('外观设置已保存');
  }
  function select(event) {
    const input = event.target;
    if (input.matches('.xg-appearance input[data-xg-pref]:checked')) {
      void change(input.dataset.xgPref,input.value);
    }
  }
  function toggle(event) {
    if (event.target.closest('[data-xg-toggle]')) void change('theme',nextTheme(appearance));
  }
  function preserveEditor(event) {
    // A mouse click on the sidebar must not blur the editor and submit a field change.
    if (event.button===0 && event.target.closest('[data-xg-toggle]')) event.preventDefault();
  }
  root.addEventListener('change',select);
  root.addEventListener('click',toggle);
  root.addEventListener('mousedown',preserveEditor);
  return ()=>{
    ++latest;
    root.removeEventListener('change',select);
    root.removeEventListener('click',toggle);
    root.removeEventListener('mousedown',preserveEditor);
  };
}
