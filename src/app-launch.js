// Authorize an ERP drawer before importing any application or reading extension storage.
async function attachErpDrawer() {
  const origin = location.ancestorOrigins?.[0];
  if (window === window.parent || !['https://fx.obrase.com', 'https://erp.91miaoshou.com'].includes(origin)) return;
  const panel = new URLSearchParams(location.search).get('panel');
  if (window.parent !== window.top || !panel) throw new Error('请从当前页面的星轨入口打开工作台。');
  const proof = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      window.removeEventListener('message', receive);
      reject(new Error('工作台入口已失效，请关闭后从当前页面重新打开。'));
    }, 5000);
    function receive(event) {
      if (event.source !== window.parent || event.origin !== origin || event.data?.type !== 'XINGGUI_PANEL_PROOF'
        || event.data.panel !== panel || typeof event.data.proof !== 'string') return;
      window.removeEventListener('message', receive);
      clearTimeout(timeout);
      resolve(event.data.proof);
    }
    window.addEventListener('message', receive);
    window.parent.postMessage({type:'XINGGUI_PANEL_READY',panel}, origin);
  });
  const result = await chrome.runtime.sendMessage({type:'ATTACH_ERP_PANEL',panel,proof});
  if (!result?.ok) throw new Error('工作台与当前平台页面的连接已失效，请重新打开。');
  if (origin === 'https://erp.91miaoshou.com') {
    // The host close button is above the iframe, even above a native modal.
    // Observe the shared dialog itself so Esc, teardown and delayed reads agree.
    const modal = document.getElementById('modal');
    let active = false;
    new MutationObserver(() => {
      const open = modal.open && modal.classList.contains('wb-modal');
      if (open === active) return;
      active = open;
      window.parent.postMessage({type:'XINGGUI_WORKBENCH_DIALOG',panel,open}, origin);
    }).observe(modal, {attributes:true, attributeFilter:['open','class']});
  }
}

try {
  await attachErpDrawer();
  await import('./app.js');
} catch (error) {
  document.body.textContent = error.message || '工作台加载失败，请刷新页面。';
}
