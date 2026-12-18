import {spawnSync} from 'node:child_process';

// Every surface runs in the isolated Chrome for Testing runtime; no user's profile is used.
const scripts=[
  'ui-appearance-smoke','native-dialog-appearance-smoke','workbench-product-management-smoke','workbench-publish-preview-smoke',
  'workbench-task-history-smoke','workbench-settings-ui-smoke',
  'tk-products-ui-smoke','tk-opportunities-ui-smoke','tk-health-ui-smoke',
  'tk-promotions-ui-smoke','flash-ui-smoke','tk-secondary-ui-smoke','duohong-ui-smoke','duohong-desk-smoke','duohong-live-desk-smoke',
  'browser-smoke','page-entry-responsive-smoke','page-integration-smoke','page-tools-integration-smoke','ai-history-smoke','ai-history-race-smoke','flash-config-smoke','promotion-progress-smoke','promotion-filter-controls-smoke','promotion-layout-diagnostic','promotion-loading-smoke',
  'image-studio-form-smoke','image-studio-picker-smoke','image-studio-upload-smoke','studio-set-workflows-smoke','studio-workspace-layout-smoke','workspace-responsive-smoke',
  'parity-workspaces-smoke','title-workspace-smoke','title-app-integration-smoke','miaoshou-workspace-smoke',
  'flash-sale-end-smoke','product-ranking-tools-smoke','video-download-smoke','creator-tools-smoke','native-product-tools-smoke',
  'product-image-replacement-smoke','product-image-replacement-worker-smoke','product-image-replacement-app-smoke','extra-tools-integration-smoke',
  'miaoshou-page-tools-smoke','miaoshou-image-history-smoke','mercado-tools-smoke','merchant-editor-tools-smoke','native-opportunity-tools-smoke','native-product-config-smoke','native-page-entry-controls-smoke','affiliate-workspace-smoke',
  'erp-dialogs-smoke','module-dialog-visual-smoke','native-dialog-gallery-smoke','app-dialog-gallery-smoke',
  'product-metric-header-smoke','opportunity-controls-smoke','promotion-narrow-filters-smoke','workbench-workspace-smoke','workbench-flow-ui-smoke','workbench-store-smoke','workbench-app-smoke','core-data-performance-smoke','core-local-data-smoke','duohong-orders-smoke','duohong-model-save-smoke','platform-drawer-smoke'
];
for(const script of scripts){
  console.log('\nBrowser check: '+script);
  const result=spawnSync(process.execPath,['tests/'+script+'.mjs',...(script==='promotion-layout-diagnostic'?['--assert']:[])],{stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}
console.log('\nAll '+scripts.length+' isolated browser scripts passed.');
