// Optional maintenance step after replacing the catalogue photographs or measurements.
// Uses the same Chromium and image pipeline as the extension's browser tests.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'src');
const origin = 'https://catalogue.test';
const browser = await chromium.launch({executablePath: testChromeExecutable(path.join(root, 'reports')), headless: true});
try {
  const page = await browser.newPage();
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType: 'text/html', body: '<title>Material catalogue</title>'});
    const filename = path.resolve(source, '.' + url.pathname);
    if (!filename.startsWith(source + path.sep)) return route.abort();
    await route.fulfill({path: filename, contentType: url.pathname.endsWith('.js') ? 'text/javascript' : undefined});
  });
  await page.goto(origin);
  const index = await page.evaluate(async () => {
    const {loadMaterialCatalogue} = await import('./duohong-auto-entry.js');
    const {describeImage} = await import('./duohong-vision.js');
    const {imageDigest, shellIndexVersion} = await import('./duohong-shell-index.js');
    const materials = await loadMaterialCatalogue(new AbortController().signal);
    const images = {};
    for (const reference of materials) {
      if (!reference.shellFrame) continue;
      const blob = await (await fetch(reference.url)).blob();
      const accessories = reference.visibleAccessories ?? [];
      const {geometry} = await describeImage(blob, 'material', reference.shellFrame, accessories);
      const filename = new URL(reference.url).pathname.split('/').pop();
      images[filename] = {digest: await imageDigest(blob), frame: reference.shellFrame, accessories, geometry};
    }
    if (!Object.keys(images).length) throw new Error('目录中没有可测量的实物图');
    return {version: shellIndexVersion, images};
  });
  const output = path.join(source, 'workbench-assets', 'shell-geometry.json');
  const temporary = output + '.' + process.pid + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(index) + '\n');
  await fs.rename(temporary, output);
  console.log(`已为 ${Object.keys(index.images).length} 张广墨实物图生成壳体参考索引。`);
} finally {
  await browser.close();
}
