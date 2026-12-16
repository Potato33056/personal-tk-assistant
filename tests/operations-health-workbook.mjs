import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Health exports are uncompressed OOXML with inline strings. Inspect the file the
// browser actually saved, independently of the shop model and export functions.
export async function downloadHealthWorkbook(page, numberOfShops, panel = page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'), panel.locator('[data-health-action=export]').click()
  ]);
  assert.ok(download.suggestedFilename().startsWith('店铺健康_' + numberOfShops + '店_'));
  const bytes = await fs.readFile(await download.path());
  const files = {};
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    assert.equal(bytes.readUInt16LE(offset + 8), 0);
    const names = offset + 30 + bytes.readUInt16LE(offset + 26);
    const start = names + bytes.readUInt16LE(offset + 28);
    const end = start + bytes.readUInt32LE(offset + 18);
    files[bytes.toString('utf8', offset + 30, names)] = bytes.toString('utf8', start, end);
    offset = end;
  }
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  return page.evaluate(files => {
    const xml = part => {
      const doc = new DOMParser().parseFromString(files['xl/' + part + '.xml'], 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Invalid workbook XML in ' + part);
      return doc;
    };
    const sheet = n => [...xml('worksheets/sheet' + n).querySelectorAll('row')].slice(1).map(row =>
      [...row.querySelectorAll('c')].map(cell => cell.textContent));
    return {
      names: [...xml('workbook').querySelectorAll('sheet')].map(el => el.getAttribute('name')),
      summary: sheet(1), details: sheet(2)
    };
  }, files);
}
