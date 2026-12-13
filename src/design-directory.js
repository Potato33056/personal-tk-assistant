import {chooseDesignDirectory} from './duohong-library.js';
import {createUiAppearance} from './ui-appearance.js';

createUiAppearance({root:document.documentElement});

const button = document.querySelector('button');
const status = document.querySelector('[role=status]');
button.addEventListener('click', async () => {
  button.disabled = true;
  status.textContent = '请在系统窗口中选择文件夹。';
  try {
    const name = await chooseDesignDirectory();
    status.textContent = '已选择「' + name + '」，可以返回订单。';
    await chrome.storage.session.set({designDirectorySelection: {name, change: crypto.randomUUID()}});
    window.close();
  } catch (error) {
    status.textContent = error.name === 'AbortError' ? '已取消，可重新选择。' : '目录未能读取，可重选或将文件夹拖入订单页的图库。';
  } finally {
    button.disabled = false;
  }
});
