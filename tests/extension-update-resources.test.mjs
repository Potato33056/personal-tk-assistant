// Run the actual Windows updater against disposable fixtures; never a user's install.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const helper=fileURLToPath(new URL('../tools/extension-update.ps1',import.meta.url));
const ps=(args)=>spawnSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass',...args],{encoding:'utf8',windowsHide:true});
const quote=value=>"'"+value.replaceAll("'","''")+"'";
async function fixture(folder,version,name='TK极光 · 个人试用版'){
  await fs.mkdir(path.join(folder,'workbench-assets/images'),{recursive:true});
  await fs.mkdir(path.join(folder,'workbench-assets/sheets'),{recursive:true});
  await fs.writeFile(path.join(folder,'manifest.json'),JSON.stringify({name,version,manifest_version:3,background:{service_worker:'background.js'},web_accessible_resources:[{resources:['workbench-assets/*','workbench-assets/images/*','workbench-assets/sheets/*']}]}));
  for(const name of ['app.html','app.js','app.css','background.js','original-ui.json','product-metrics.json'])await fs.writeFile(path.join(folder,name),'fixture');
  await fs.writeFile(path.join(folder,'workbench-assets/catalog.json'),'{}');
  await fs.writeFile(path.join(folder,'workbench-assets/images/image1.jpeg'),'fixture-image');
  await fs.writeFile(path.join(folder,'workbench-assets/sheets/catalog-1.jpg'),'fixture-sheet');
}
test('Windows release helper packages nested references and installs them with a backup',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tk-workbench-release-'));
  const source=path.join(root,'source'),release=path.join(root,'release'),install=path.join(root,'install');
  await fs.mkdir(release);await fixture(source,'0.2.78','星轨 · 个人试用版');await fixture(install,'0.2.77');
  const publish=ps(['-File',helper,'-Mode','Publish','-SourcePath',source,'-SharedFolder',release,'-ConfigPath',path.join(root,'publish.json')]);
  assert.equal(publish.status,0,publish.stdout+publish.stderr);
  const update=ps(['-File',helper,'-Mode','Update','-InstallPath',install,'-SharedFolder',release,'-ConfigPath',path.join(root,'update.json')]);
  assert.equal(update.status,0,update.stdout+update.stderr);
  const manifest=JSON.parse(await fs.readFile(path.join(install,'manifest.json'),'utf8'));
  assert.equal(manifest.version,'0.2.78');assert.equal(manifest.name,'星轨 · 个人试用版');
  assert.equal(await fs.readFile(path.join(install,'workbench-assets/images/image1.jpeg'),'utf8'),'fixture-image');
  assert.equal((await fs.readdir(root)).filter(name=>name.startsWith('install.backup-0.2.77-')).length,1);
});
test('Windows release helper rejects traversal before replacing the installation',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'tk-workbench-malicious-'));
  const release=path.join(root,'release'),install=path.join(root,'install');await fs.mkdir(release);await fixture(install,'0.2.59');
  const archive=path.join(release,'TK-assistant-latest.zip');
  const create=ps(['-Command',`Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::Open(${quote(archive)},[IO.Compression.ZipArchiveMode]::Create); try { $e=$z.CreateEntry('dist/../escape.js'); $w=[IO.StreamWriter]::new($e.Open()); $w.Write('bad'); $w.Dispose() } finally { $z.Dispose() }`]);
  assert.equal(create.status,0,create.stderr);
  const update=ps(['-File',helper,'-Mode','Update','-InstallPath',install,'-SharedFolder',release,'-ConfigPath',path.join(root,'update.json')]);
  assert.notEqual(update.status,0);
  assert.equal(JSON.parse(await fs.readFile(path.join(install,'manifest.json'),'utf8')).version,'0.2.59');
  assert.equal((await fs.readdir(root)).some(name=>name.includes('.backup-')||name==='escape.js'),false);
});
