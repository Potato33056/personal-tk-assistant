import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium, testChromeExecutable} from '../tests/browser-runtime.mjs';

// Private input: [{"id":"anonymous-01","image":"original.jpg","expected":"exact catalogue name"}].
const [input, build = 'dist'] = process.argv.slice(2);
if (!input) throw new Error('用法：node tools/rank-material-photos.mjs <本地样本清单.json> [扩展目录]');
const samples = JSON.parse(await fs.readFile(input, 'utf8'));
assert.ok(Array.isArray(samples) && samples.length, '样本清单须为非空数组');
for (const {id, image, expected} of samples) {
  assert.ok([id, image, expected].every(value => typeof value === 'string' && value.trim()), '样本缺少 id、image 或 expected');
}
assert.equal(new Set(samples.map(row => row.id)).size, samples.length, '样本标识重复');
const directory = path.resolve(build);
const root = fileURLToPath(new URL('../', import.meta.url));
const {version} = JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8'));
const browser = await chromium.launch({executablePath: testChromeExecutable(path.join(root, 'reports')), headless: true});
try {
  const page = await browser.newPage({serviceWorkers: 'block'});
  const origin = 'https://material-eval.invalid';
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>材质回归</title>'});
    const photo = /^\/photo\/(\d+)$/.exec(url.pathname);
    if (photo && samples[Number(photo[1])]) {
      return route.fulfill({path: path.resolve(path.dirname(input), samples[Number(photo[1])].image)});
    }
    if (/^\/(?:[\w-]+\.js|workbench-assets\/(?:[\w-]+\.json|images\/image\d+\.(?:jpe?g|png)))$/i.test(url.pathname)) {
      return route.fulfill({path: path.join(directory, url.pathname.slice(1))});
    }
    return route.abort();
  });
  await page.goto(origin);
  // Only pixels and catalogue references reach the ranker. Join labels after it returns.
  const results = await page.evaluate(async ({count, version}) => {
    const {loadMaterialCatalogue, indexMaterials, describeEntryPhoto, matchEntryMaterials} = await import('./duohong-auto-entry.js');
    const {rankShells} = await import('./duohong-vision.js');
    const signal = new AbortController().signal;
    const catalogue = await loadMaterialCatalogue(signal);
    const refs = await indexMaterials(catalogue, signal);
    if (!refs.length || refs.length !== catalogue.length) throw new Error('材质参考图未全部加载');
    const output = [];
    for (let i = 0; i < count; i++) {
      const photo = await fetch('/photo/' + i);
      if (!photo.ok) throw new Error('子单原图读取失败');
      const {source, error} = await describeEntryPhoto({}, await photo.blob(), signal);
      if (!source) throw new Error(error || '子单原图未能识别');
      const {materials, matchedMaterial} = matchEntryMaterials(source, refs);
      let ranked = rankShells(source, refs, refs.length).map(hit => hit.entry);
      // 0.2.77/78 score each reference independently and return at most six.
      if (ranked.length < refs.length && ['0.2.77', '0.2.78'].includes(version)) {
        while (ranked.length < refs.length) {
          const seen = new Set(ranked);
          const batch = rankShells(source, refs.filter(ref => !seen.has(ref))).map(hit => hit.entry);
          if (!batch.length) break;
          ranked.push(...batch);
        }
      }
      if (ranked.length !== refs.length || new Set(ranked).size !== refs.length ||
          materials.some((entry, n) => entry !== ranked[n])) throw new Error('全库排名与录单候选不一致');
      output.push({names: ranked.map(ref => ref.name), matched: matchedMaterial?.name ?? null});
    }
    return output;
  }, {count: samples.length, version});
  const rows = samples.map(({id, expected}, i) => {
    const {names, matched} = results[i];
    const rank = names.indexOf(expected) + 1;
    assert.ok(rank > 0 && names.lastIndexOf(expected) + 1 === rank, '正确材质须唯一对应图册全名：' + expected);
    return {id, expected, rank, top6: names.slice(0, 6), matched};
  });
  console.log(JSON.stringify({version, catalogue: results[0].names.length, top6Hits: rows.filter(r => r.rank <= 6).length, rows}, null, 2));
} finally {
  await browser.close();
}
