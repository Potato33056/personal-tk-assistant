import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const destination=path.join(root,'dist');await fs.mkdir(destination,{recursive:true});
for(const entry of await fs.readdir(path.join(root,'src'),{withFileTypes:true}))if(entry.isFile())await fs.copyFile(path.join(root,'src',entry.name),path.join(destination,entry.name));
await fs.copyFile(path.join(root,'CHANGELOG.md'),path.join(destination,'CHANGELOG.md'));
// Product-workbench reference resources are source assets, never runtime data.
await fs.cp(path.join(root,'src/workbench-assets'),path.join(destination,'workbench-assets'),{recursive:true});
const metrics=JSON.parse(await fs.readFile(path.join(root,'src/product-metrics.json'),'utf8'));
await fs.writeFile(path.join(destination,'product-metrics.json'),JSON.stringify(metrics,null,2));
for(const name of ['app.html','app.js','app.css','app-dialog-content.css','settings-workspace.css','studio-workspace.css','secondary-workspaces.css','native-dialog-style.js','nav-icons.js','icon-credits.txt','background.js','product-adapter.js','product-cache.js','product-actions.js','product-title-edit.js','flash-sale-adapter.js','flash-sale-model.js','flash-sale-task.js','opportunity-adapter.js','opportunity-model.js','opportunity-types.js','original-ui.json','providers.js','currency-rates.js','model.js','page-policy.js','page-entry.js','request-observer.js'])await fs.access(path.join(destination,name));
for(const name of ['workbench-client.js','workbench-workspace.js','workbench-workspace.css','workbench-model.js','workbench-store.js','workbench-engine.js','workbench-ai.js','workbench-bridge.js','workbench-executor.js','workbench-page-source.js','workbench-page-context.js','workbench-page-collector.js','workbench-page-claim.js','workbench-page-erp.js','workbench-assets/catalog.json','workbench-assets/rules.json','workbench-assets/data.json'])await fs.access(path.join(destination,name));
for(const name of ['core-data-pipeline.js','workbench-query.js'])await fs.access(path.join(destination,name));
await fs.access(path.join(destination,'workbench-tabs.js'));
for(const name of ['ui-theme.css','ui-appearance.js','ui-appearance-controls.js','ui-appearance-controls.css'])await fs.access(path.join(destination,name));
for(const name of ['workbench-phone-models.js','workbench-shops.js','workbench-assets/phone-models.json'])await fs.access(path.join(destination,name));
for(const name of ['duohong-client.js','duohong-workspace.js','duohong-workspace.css','duohong-list-view.js','duohong-draft-match.js','duohong-bridge.js','duohong-page.js','duohong-model-page.js','duohong-auto-entry.js','duohong-library.js','duohong-vision.js','duohong-vision-worker.js','duohong-shell-geometry.js','duohong-shell-index.js','duohong-shell-trim.js','duohong-reference-photo.js','workbench-assets/shell-geometry.json'])await fs.access(path.join(destination,name));
console.log('构建完成：'+destination);
