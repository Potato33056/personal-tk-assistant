# Design
One native extension module; standalone Python repository stays unchanged. Approved references: ../previews/jiguang-workbench-copy-v2 and original phonecase-workbench docs/project-spec.md.

## Shared contracts
RPC: chrome.runtime.sendMessage({type:'WORKBENCH',action,payload}); response {ok:true,data} or {ok:false,error,code,outcomeUnknown,requestNotSent}.
Trusted sender must be the extension app.html document (not content scripts or external pages).
State: {settings,products:[],runs:[],connection:{erp:{connected,accountId,shops:[{id,name,site}]},source:{connected},message}}.
Product records: {id,sid,url,title,sourceTitle,image,template,evidence,status,stage,error,updatedAt,temporaryShop,accountId,analysis,draft,verified,sourceImages,removed,pending}.
Statuses use collected/saved_verified/needs_review/published/submitted/publish_unknown/publish_failed plus running phases; UI maps to 待改品/待上架/待复核.
Settings fields: temporaryShop, latestModels (array), modelsReferenceUrl, modelsReviewedOn, minimumConfidence, maxApiCalls, maxCallsPerProduct.
Actions:
state; settings {settings}; start {workflow:'collect_edit'|'collect'|'edit',quantity,urls:[],ids:[]};
control {runId,command:'pause'|'resume'|'stop'|'retry'};
previewPublish {ids,shop} -> {token,shop,site:'MX',products,expiresAt};
confirmPublish {token,typed}; checkPublish {ids}; verifyCollection {id};
remove/restore/purge {ids}; saveDraft {id,title,description}; review {id,template,reviewer,evidence};
export -> versioned current-account product records; import {data}; probe -> explicit own-provider image/JSON capability test;
acknowledge {id,pendingId} or probe {runId,pendingId} records an explicit manual check without automatically retrying the operation.
Mutations return command results; UI requests state afterward. state may include catalog/capability metadata but never keys.
UI export mountProductWorkbench(host,{view,request,onNavigate,onOpenAiSettings,onGrantPermissions,modal,notify}) -> {destroy()}. Views workbench, workbench-publish, workbench-tasks. request(action,payload) implements RPC. onGrantPermissions accepts actual origin patterns after explicit user gesture. No app.js/manifest edits by UI agent.
Executor export createWorkbenchExecutor({chromeApi,checkpoint,context,onAttention}) -> object:
context() returns connection; discover(workflow,quantity,skip Set); sourceDetails(item);
collect(row,mark); erp(action,details); publish(row,shop,mark); publication(row); cleanup(row).
ERP details and expected proof use original chrome-extension/erp-page.js contract. Executor keeps tab/document/account binding, never activates user tabs. It can persist tabs as part of engine state.
Backend installWorkbenchBridge({chromeApi,createExecutor}) registers RPC and alarm recovery. Backend owns model/store/engine/bridge/AI. Executor is passed by parent integration.
Model analysis/draft payload follows original Python semantics; own config and scoped session credential read from existing settings/aiCredential, never another key.

## Durability
Independent IndexedDB, atomic state writes and serialized ownership. Persist mutation/paid claims before execution. Recovery reads uncertain saves/publications/collections instead of repeating actions. MV3 suspension, stale documents, account changes, pause and stop are explicit.
Never grant an ERP write using a document ID as account identity. Persist runtime per run. A new current-account command discards another account's tab/document ownership, while old runs stay pinned and query-only on unknown outcomes.
Resources live under src/workbench-assets with full 103 images/catalog/rules plus existing compact reference sheets; build copies recursively.

## Ownership
UI agent: workbench-workspace.js + workbench-workspace.css and UI tests only.
Executor agent: workbench-executor.js and workbench-page-* modules + executor tests only.
Backend agent: workbench-model/store/engine/bridge/ai modules + backend tests only.
Parent: app/platform/background/manifest/build integration, assets, documentation, release and cross-system review.
