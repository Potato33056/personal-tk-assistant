# Workbench shared contracts
## Ownership
Backend agent: workbench-engine/store/model/ai/bridge/executor/page-* and backend/executor tests. UI agent: workbench-workspace.js/.css and focused UI tests. Parent: integration/manifest/build/docs/release. Do not edit another role's files.
## Read RPC
state payload may be {query:{view,filter,keyword,sort,page,pageSize,recycle},selectedIds:[],knownRevision}. Return existing settings/connection/capability/revision plus bounded product/run summaries, counts, pageInfo and selection eligibility. Real UI always sends query. Old full-state small-fixture shape remains accepted.
Product summaries contain display fields and boolean verified/pending; heavy source/analysis/draft/receipts/events are lazy.
detail {id} returns current-account full product.
records {id?,runId?,page?,pageSize?} returns bounded events/calls and run summary.
catalog returns original names/reference paths and is cached by UI.
If revision/query/selection unchanged, unchanged:true can omit lists but must return current connection. Query and account changes reject stale asynchronous responses; account change clears selection and owned dialogs.
## Verification RPC
openVerification {runId}: only explicit user click activates the exact recorded owned challenge tab; validate actual tab, do not accept arbitrary caller URL.
resumeVerification {runId}: inspect actual account, source ID, allowed route and absent challenge; rebind only the authorized document, preserve sent pending intent and reconcile before any fresh attempt. Discovery resumes readonly if unsent.
retryIssues {runId,ids?}: targets eligible issues only; retain successes, old call audit and consumed budget. Unknown operations expose read/ack actions.
Persist run.waiting {site,tabId,url,sourceId,accountId,phase,startedAt,...}; waiting_verification is nonterminal. Item issue {kind,code,stage,message,retryable}; progress has stageStartedAt/sourceId/counters.
## Data and compatibility
Use indexed bounded read methods, migrating v1 atomically if normalized. Preserve engine/memory-store adapter compatibility and all durable unknown/approval records. Avoid whole-state read/serialization for page rendering and one-run checks. Shared ERP editors/writes stay serial.
AI provenance includes source/image hashes/provider/model/rules/catalog. Show reuse/invalidation without calling; valid manual save remains noncharging.
Backend must send final RPC metadata names to UI before changing them.
