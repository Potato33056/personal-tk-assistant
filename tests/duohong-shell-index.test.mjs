import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import {cachedGeometry, imageDigest, shellIndexVersion} from '../src/duohong-shell-index.js';

test('shipped measurements belong to the current 103 catalogue photographs and annotations', async () => {
  const assets = new URL('../src/workbench-assets/', import.meta.url);
  const catalog = JSON.parse(await fs.readFile(new URL('catalog.json', assets), 'utf8'));
  const cache = JSON.parse(await fs.readFile(new URL('shell-geometry.json', assets), 'utf8'));
  assert.equal(cache.version, shellIndexVersion);
  const photos = catalog.entries.filter(entry => entry.image && entry.shellFrame);
  assert.equal(photos.length, 103);
  assert.equal(Object.keys(cache.images).length, photos.length);
  for (const {image, sha256, shellFrame, visibleAccessories} of photos) {
    const name = image.split('/').pop();
    const record = cache.images[name];
    assert.equal(record.digest, sha256, name);
    assert.deepEqual(record.frame, shellFrame, name);
    assert.deepEqual(record.accessories, visibleAccessories ?? [], name);
    assert.ok(record.geometry.window.strength >= 0, name);
    assert.ok(record.geometry.trim.lip, name);
  }
});

test('stale source bytes, edited shell frames and accessory annotations require fresh measurements', async () => {
  const blob = new Blob(['photo one']);
  const geometry = {window: {strength: .5}, lenses: [], trim: {lip: {s: .5}}};
  const frame = [.1, .2, .6, .2, .1, .9];
  const entry = {url: 'https://catalogue.test/image1.jpeg', shellFrame: frame};
  const records = {'image1.jpeg': {digest: await imageDigest(blob), frame, accessories: [], geometry}};
  assert.equal(await cachedGeometry(entry, blob, records), geometry);
  assert.equal(await cachedGeometry(entry, new Blob(['photo two']), records), null);
  assert.equal(await cachedGeometry({...entry, shellFrame: frame.slice(1)}, blob, records), null);
  assert.equal(await cachedGeometry({...entry, visibleAccessories: ['ring']}, blob, records), null);
});
