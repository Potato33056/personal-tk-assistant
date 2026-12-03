import {recognizeDuohongModels} from './duohong-model-page.js';
import {isDesignFilename, listDesignImages, loadDesignIndex, saveDesignIndex} from './duohong-library.js';
import {confirmedPrint, describeImage, rankPrints, rankShells} from './duohong-vision.js';
import {cachedGeometry, shellIndexVersion} from './duohong-shell-index.js';

const cdn = /(?:^|\.)(?:ibyteimg\.com|tiktokcdn(?:-us|-eu)?\.com)$/;
const designIndexVersion = 2;

export function duohongOrderImage(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return '';
    if (url.origin === 'https://fx.obrase.com') return url.href;
    return cdn.test(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

function productionFields(code) {
  const [, factory = '', material = '', model = '', color = '', image = ''] =
    String(code || '').match(/^(\d{1,24})-([^-]*)-([^-]*)-([^-]*)-(.*)$/) ?? [];
  const name = image.trim();
  // The native code can also end in 无图 or a numeric image reference.
  const design = name === '无图' || /^\d+$/.test(name) ? '' : name;
  return {factory, material, model, color, design};
}

export function productionDraft(line) {
  return {
    ...productionFields(line.code),
    quantity: Number.isSafeInteger(line.quantity) && line.quantity > 0 ? String(line.quantity) : ''
  };
}

export function entryModelCandidates(line) {
  return recognizeDuohongModels(line.attributes, {requireCompleteAlternatives: true});
}

export function designFiles(files) {
  return Array.from(files).filter(file => file.size > 0 && isDesignFilename(file.name));
}

export function materialDraftName(name) {
  return name.replace(/\s*(?:\[只支持彩绘\]?|【新材质】?)\s*$/u, '').trim();
}

export function recordedMaterialReferences(shop, line, orders, catalogue) {
  const {factory} = productionFields(line.code);
  if (!shop || !line.productId || !factory) return [];
  const byName = new Map(catalogue.map(reference => [materialDraftName(reference.name), reference]));
  const references = new Map();
  for (const order of orders) {
    if (order.shop !== shop) continue;
    for (const other of order.lines) {
      if (other === line || other.productId !== line.productId) continue;
      const fields = productionFields(other.code);
      if (fields.factory !== factory || !fields.material || !fields.model || !fields.color) continue;
      const reference = byName.get(fields.material);
      if (!reference) continue;
      const sameSku = Boolean(line.skuId && other.skuId === line.skuId);
      const previous = references.get(fields.material);
      if (!previous || sameSku) references.set(fields.material, {...reference, sameSku});
    }
  }
  return [...references.values()].sort((first, second) => Number(second.sameSku) - Number(first.sameSku));
}

function yieldToPage() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

async function imageBlob(url, signal) {
  const credentials = new URL(url).origin === 'https://fx.obrase.com' ? 'include' : 'omit';
  const response = await fetch(url, {signal, credentials, redirect: 'error'});
  if (!response.ok) throw new Error('图片读取失败');
  return response.blob();
}

async function indexEntries(entries, read, purpose, signal, onProgress = () => {}, saved = new Map(), catalogueIndex) {
  const indexed = new Array(entries.length);
  let cursor = 0;
  let scanned = 0;
  let nextNotice = 0;
  async function worker() {
    while (cursor < entries.length) {
      signal.throwIfAborted();
      const position = cursor++;
      try {
        const blob = await read(entries[position]);
        const entry = entries[position];
        const previous = saved.get(entry.relative);
        const unchanged = previous && previous.size === blob.size && previous.modified === blob.lastModified;
        const measured = catalogueIndex ? await cachedGeometry(entry, blob, catalogueIndex) : null;
        const descriptor = unchanged ? previous.descriptor :
          await describeImage(blob, purpose, entry.shellFrame, entry.visibleAccessories, measured);
        indexed[position] = entry.handle ? {...entry, file: blob, descriptor} : {...entry, descriptor};
      } catch {
        signal.throwIfAborted();
      }
      scanned++;
      if (performance.now() >= nextNotice || scanned === entries.length) {
        onProgress(scanned, entries.length);
        nextNotice = performance.now() + 200;
      }
      if (scanned % 12 === 0 || scanned === entries.length) {
        await yieldToPage();
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(4, entries.length)}, worker));
  return indexed.filter(Boolean);
}

export function indexDesignFiles(files, signal, onProgress, paths) {
  onProgress?.(0, files.length);
  const entries = files.map(file => ({name: file.name, path: paths?.get(file) || file.webkitRelativePath || file.name, file}));
  return indexEntries(entries, entry => entry.file, 'design', signal, onProgress);
}

export async function indexDesignScope(scope, signal, onProgress, onList) {
  const {entries, skipped} = await listDesignImages(scope, signal, onList);
  onProgress?.(0, entries.length);
  const old = await loadDesignIndex(scope.id).catch(() => null);
  const saved = new Map(old?.version === designIndexVersion ? old.images.map(image => [image.relative, image]) : []);
  const images = await indexEntries(entries, entry => entry.handle.getFile(), 'design', signal, onProgress, saved);
  signal.throwIfAborted();
  if (!skipped) {
    const records = images.map(({relative, file, descriptor}) =>
      ({relative, size: file.size, modified: file.lastModified, descriptor}));
    await saveDesignIndex(scope.id, {version: designIndexVersion, recursive: scope.recursive, images: records}).catch(() => {});
  }
  return {images, skippedDirectories: skipped, skippedFiles: entries.length - images.length};
}

export async function loadMaterialCatalogue(signal) {
  const root = new URL('./workbench-assets/', import.meta.url);
  const response = await fetch(new URL('catalog.json', root), {signal});
  if (!response.ok) throw new Error('广墨材质参考图未加载');
  const catalog = await response.json();
  return catalog.entries.flatMap(({name, image, shellFrame, visibleAccessories}) => {
    const filename = /^references\/images\/(image\d+\.(?:jpe?g|png))$/i.exec(image)?.[1];
    return typeof name === 'string' && filename
      ? [{name, shellFrame, visibleAccessories, url: new URL('images/' + filename, root).href}]
      : [];
  });
}

export async function indexMaterials(catalogue, signal) {
  let measurements;
  try {
    const response = await fetch(new URL('./workbench-assets/shell-geometry.json', import.meta.url), {signal});
    if (response.ok) {
      const index = await response.json();
      if (index.version === shellIndexVersion) measurements = index.images;
    }
  } catch {
    signal.throwIfAborted();
  }
  return indexEntries(catalogue, entry => imageBlob(entry.url, signal), 'material', signal, undefined, undefined, measurements);
}

// Each child owns its worker so leaving a draft can stop its active CPU work.
async function analyzeOrderBlob(blob, signal) {
  if (typeof Worker !== 'function') return describeImage(blob, 'order');
  const bitmap = await createImageBitmap(blob, {resizeQuality: 'high'});
  let worker;
  try {
    signal.throwIfAborted();
    worker = new Worker(new URL('./duohong-vision-worker.js', import.meta.url), {type: 'module'});
    return await new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason);
      const cleanup = () => signal.removeEventListener('abort', abort);
      signal.addEventListener('abort', abort, {once: true});
      worker.onmessage = ({data}) => {
        cleanup();
        if (data.error) reject(new Error(data.error));
        else resolve(data.descriptor);
      };
      worker.onerror = event => {
        cleanup();
        event.preventDefault();
        reject(new Error('壳体图像工作线程未加载'));
      };
      try { worker.postMessage(bitmap, [bitmap]); }
      catch (error) { cleanup(); reject(error); }
    });
  } catch {
    signal.throwIfAborted();
    // A host that blocks module workers can still run the identical measurements.
    return describeImage(blob, 'order');
  } finally {
    worker?.terminate();
    bitmap.close();
  }
}

async function orderDescriptor(line, file, signal) {
  signal.throwIfAborted();
  if (file) return analyzeOrderBlob(file, signal);
  const url = duohongOrderImage(line.image);
  if (!url) throw new Error('当前子单没有可用图片');
  return analyzeOrderBlob(await imageBlob(url, signal), signal);
}

export async function describeEntryPhoto(line, file, signal) {
  if (!file && !duohongOrderImage(line.image)) {
    return {error: '多鸿这条子单未读到图片。请刷新订单，或补选本行图片。'};
  }
  try {
    const source = await orderDescriptor(line, file, signal);
    signal.throwIfAborted();
    return {source};
  } catch {
    signal.throwIfAborted();
    return {error: '已找到本行图片，但图片下载或解码失败。可补选本行图片后重试。'};
  }
}

export function matchEntryMaterials(source, references) {
  const ranked = source ? rankShells(source, references) : [];
  const [first, second] = ranked;
  const confirmed = first && !second?.exact && (first.exact ||
    (first.samePhoto && !second?.samePhoto) || (!second?.samePhoto && first.confirmedOutline));
  return {materials: ranked.map(({entry}) => entry), matchedMaterial: confirmed ? first.entry : null};
}

export function matchEntryDesigns(source, designs) {
  const ranked = source ? rankPrints(source, designs) : [];
  return {designs: ranked.map(({entry}) => entry), matchedDesign: source ? confirmedPrint(source, ranked) : null};
}
