import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {analysisFingerprint,workbenchAnalysisProvenance,workbenchCopyProvenance} from '../src/workbench-model.js';

const resources=new URL('../src/workbench-assets/',import.meta.url);
test('workbench retains all 103 catalog references with original image digests',async()=>{
  const catalog=JSON.parse(await fs.readFile(new URL('catalog.json',resources),'utf8'));
  assert.equal(catalog.entries.length,103);
  assert.equal(new Set(catalog.entries.map(item=>item.name)).size,103);
  for(const item of catalog.entries){
    assert.match(item.image,/^references\/images\/[a-zA-Z0-9_.-]+$/);
    const data=await fs.readFile(new URL(item.image.replace(/^references\//,''),resources));
    assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256,item.name);
  }
  const sheets=JSON.parse(await fs.readFile(new URL('data.json',resources),'utf8'));
  assert.deepEqual(sheets.catalog,catalog.entries.map(entry=>entry.name));
  assert.equal(sheets.sheets.length,6);
  for(const filename of sheets.sheets)assert.ok((await fs.stat(new URL('sheets/'+filename,resources))).size>0);
});
test('G13 repairs the bracket without invalidating saved analysis or review evidence',async()=>{
  const currentCatalog=JSON.parse(await fs.readFile(new URL('catalog.json',resources),'utf8'));
  const entry=currentCatalog.entries.find(item=>item.name_cell==='G13');
  assert.equal(entry.name,'大视窗液态磁吸【新材质】');
  assert.equal(entry.image_cell,'H13');
  const previousCatalog=structuredClone(currentCatalog);
  const previousEntry=previousCatalog.entries.find(item=>item.name_cell==='G13');
  previousEntry.name='大视窗液态磁吸【新材质';
  delete previousEntry.legacy_name;
  const source={text:'iPhone 16 Pro',urls:['https://example.test/image.png'],sku:['iPhone 16 Pro'],imageHashes:['image']};
  const analysis={template_name:entry.name,confidence:.80,needs_review:true};
  const settings={latestModels:source.sku},signature='provider-signature';
  const hashes=catalog=>[
    analysisFingerprint(analysis,source,catalog),
    workbenchAnalysisProvenance(source,signature,settings,{catalog,rules:{}}),
    workbenchCopyProvenance(analysis,source,source.sku,signature,settings,{catalog,rules:{}})
  ];
  const saved=hashes(previousCatalog);
  assert.deepEqual(hashes(currentCatalog),saved);
  entry.sha256='changed-image';
  assert.notDeepEqual(hashes(currentCatalog),saved);
  entry.sha256=previousEntry.sha256;
  entry.name='其他材质';
  assert.notDeepEqual(hashes(currentCatalog),saved);
});
test('workbench resources ship no historical machine verification or private data',async()=>{
  assert.deepEqual((await fs.readdir(resources)).sort(),['catalog.json','data.json','images','phone-models.json','rules.json','sheets','shell-geometry.json']);
  const manifest=JSON.parse(await fs.readFile(new URL('../src/manifest.json',import.meta.url),'utf8'));
  assert.ok(manifest.permissions.includes('alarms'));
  assert.ok(manifest.host_permissions.includes('https://www.shein.com.mx/*'));
  assert.ok(!manifest.host_permissions.includes('https://*/*'));
  const exposed=manifest.web_accessible_resources.flatMap(group=>group.resources);
  assert.ok(exposed.includes('workbench-workspace.js'));
  for(const name of ['workbench-bridge.js','workbench-ai.js','workbench-engine.js','workbench-executor.js'])assert.ok(!exposed.includes(name));
});
