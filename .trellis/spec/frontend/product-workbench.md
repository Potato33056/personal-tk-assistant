# Product Workbench

## Source and scope

This is an explicitly requested additional module, sourced from the user's phonecase-workbench V2 / Chrome executor 0.9.4. Existing Aurora modules still follow TK Aurora 3.2.2. The approved V2 preview supplies copy and layout, never production products, shops, tasks, connection or verification evidence.

## Contracts

- Keep native in-panel collection/editing, publication management and task history in their own navigation group and store. Do not iframe localhost or require a separate Python server.
- Review the [workbench screen inventory](../../../notes/product-workbench.md#ui-step-8) before changing publication, batch history or settings. Use the same account totals for status filters. Keep filtered totals, cross-page selection, preview IDs and pending-result IDs separate. A row preview ignores the batch selection. Reset goes to ready, except inside the recycle bin.
- History filters the current page of summaries. Never leave an unrelated batch visible after filtering or paging. Fetch the individual items and event log only when the operator opens the record. Preserve pending results and the explicit verification, recovery and stop controls.
- Settings navigation moves focus within the mounted forms. Preserve drafts, session-only credentials and the distinction between immediate preferences and explicitly saved configuration. Run the publication preview, task history, settings UI and product management browser checks from [the browser suite](../../../tools/test-browser.mjs).
- Follow [the product management layout](../../../notes/product-workbench.md#ui-step-7) for the embedded Miaoshou workspace. Keep a single source tab list. Use the local task list for verified edit states. Never infer a verified save from an unpublished ERP item.
- Keep the first collection free of editing and AI until explicitly enabled. Deduplicate pasted links by source ID and preserve manual quantity overrides. Separate the ERP page selection from cross-page local records. Keep filters, identifiers and progress readable in both themes.
- Publication preview reads only the selected account's MX titles for matching ERP and shop IDs. A known difference prevents approval. Unavailable target data stays pending. Keep typed confirmation, expiration, the original four-field readback and post-submit reconciliation.
- Keep collection settings separate from editing existing items. A row action targets that row alone. Batch edits require explicit selection and a reviewed set of eligible IDs under the same account and source. Preserve selection on appearance changes and clear it on source changes. Repeated edits and publication previews retain the engine's verification gates.
- Authenticate privileged WORKBENCH RPC to the extension app.html document. Native website scripts cannot send arbitrary executor jobs.
- Bind every operation to the real ERP account, exact shop, source ID, document and route. A TikTok seller, browser tab ID or document ID cannot substitute for an ERP account.
- A newly authorized command for a different live account gets fresh owned tabs/documents. Persist execution runtime per run; ordinary state reads never retarget an old task. Account changes invalidate workbench-owned UI dialogs and delayed confirmation responses.
- Normal automation uses owned inactive tabs and never activates a user tab on success or failure. Login/challenge steps pause and report the actual reason.
- Before collection, check actual source category/material and source proof. Treat plugin start/result signals as observations and require source-ID-specific box verification before claim. Unknown collection/claim intents are reconciled first.
- The text-only copy request uses the current scoped session credential. The optional text capability test is bound to provider/base/model/protocol. Keep image bytes out of the request.
- Persist paid and write intent before authorization, then record actual receipt. AI HTTP 408 and 5xx responses leave the paid request pending with an unknown outcome even when the gateway returns a readable body. Check unknown outcomes by reading. Do not re-emit on startup, alarm, retry or restored history.
- saved_verified means the same product was reopened and title, description, description images and SKU matched. Draft edits invalidate verification and publication approval.
- Edit and cross-shop publication preparation use the SKU names and order already in the target editor. Compare the captured values again before filling, and preserve earlier unresolved template operations for manual reconciliation.
- Saving manual copy must not silently regenerate or charge. Recognize the extension's previously verified text and applied SKU so the original copy remains available. Compare the live supplier evidence, SKU, image URLs and shop before saving a prepared draft.
- Publication approval is ten-minute, one-use and bound to content, selected products, ERP account and explicit shop/site. submitted is not published. Recovery preserves publish_unknown until actual result is checked.
- Import is explicit, schema checked and cannot manufacture live verification. Do not import credentials, historical machine through-flags or raw screenshots as authority.
- Version-1 exports contain current-account source records and sanitized historical copy, not a full task database backup. Imported copy is readonly reference, settings are not applied, and legacy Python/SQLite conversion is a separate unsupported path.
- Verification continuation must match the current waiting ID and task state and freshly validate the actual account, source, site and document. Active Step A allows up to three seconds for a cleared challenge to settle and resumes after 1.5 seconds of stability once the core DOM and original source are readable. Other verification continues explicitly. Open only the owned verification tab on explicit action. If ERP identity is unavailable, expose redacted verification attention without old-account rows or shops.
- Query-only collection, save and publication checks apply atomically against the captured full row fingerprint and revision, with an indexed idle check in the same transaction. An intervening run or changed pending intent makes the result stale; it must not overwrite products, differences or runtime.
- Schema 6 keeps heavy records separate from indexed summaries, events and calls. Default product, run and history pages use bounded cursors. Search may scan summaries. Upgrades preserve account ownership, pending intent, receipts, calls and approvals. The v5 migration to v6 corrects collection counters that credited historical product status to a later failed collection. Chromium migration coverage includes v1, v2 and v5.
- Reuse valid edited copy against the same original text, supplier evidence, SKU, images and applicable rules. Persist the copy with its paid receipt so a retry can reuse it even after an interruption. Selected retries retain successful rows and accumulated call audit/budget. Report processed separately from succeeded, review and skipped.

- Edit-only runs use the exact selected record IDs or native pending-box references. Revalidate each native ERP ID, supplier ID, shop and account. A native binding or proof mismatch is a visible stop.
- A source-discovery challenge with zero selected products and no pending calls/writes can yield to independent edit-only work, settings and capability preparation. Preserve its runtime/checkpoint; actual workers, unresolved mutations and continuation still require exclusive execution.
- Miaoshou generation receipts compare complete normalized JSON values independently of object key order. Persist recovered output before acknowledgement; read-only title recovery cannot invoke a provider. Archive acknowledged results and validate their task/account/product/site and current title before offering save. Reopening a saved result rechecks actual ERP content.
- Treat a manual-only save as an explicit execution constraint. A changed source, draft or SKU invalidates it before any paid operation. Preserve targeted-retry and remaining-work counts separately.
- Deduplicate source links by supplier ID before enforcing quantity. Require stable detail attributes when screening and again before dispatch. For SHEIN collection use the current document's matching productInfo JSON when its material and type are complete. Otherwise wait for rendered detail attributes and retain any verified exclusion fields from that product. Never execute the inline script or use conflicting product IDs. A detail read timeout skips the item and frees its slot. Verify the account, product ID, SHEIN site and idle button in the dispatch document. Listen before clicking. A submission response must match the request UUID and supplier ID before it triggers foreground readback. Persist confirmed clicks independently of response delivery. If the source document changes after dispatch, the pending click holds its slot and later candidates use a clean execution binding. On each due account readback, check all pending rows for that account against the same fresh TikTok list. For a click without a submission response, require the original supplier ID and a record created at or after that click. Preserve empty or unavailable results and end readback on a verified TikTok match or confirmed current-attempt failure. Credit the original batch after it closes, without dispatching replacements. Restore background readback after restart. After a challenge, resume observing the original attempt or retry a provably unsent click.
- Read supplier product evidence independently from the live ERP SKU. A title must contain a verified latest model from their intersection and may include other supported models. Pin the official or explicit manual model list to the run. If a latest model cannot be verified, retain the two inputs and move the item to review before any paid text work.
- Polish existing Spanish copy in a single text request. Keep the title when it already passes. For an empty description use a fixed Spanish compatibility sentence if the supplier product type and title models are verified. Keep unresolved factual conflicts in review. Preserve historical AI records, including pending vision requests.
- Keep the ERP shop ID, platform name and nickname distinct. Display the Miaoshou nickname and select by ID. Legacy names require a unique current-account match. Resolve the live nickname for native-page actions only after validating the real ID and document. Settings must finish their initial read before opening an editable form.
- Collection goals count confirmed new TikTok box entries, including verified claims. Reserve each slot transactionally before execution. Pending collection and claim retain ownership and occupy slots through restart and readback. Skip preexisting or published goods and continue the persisted selection cursor until the goal, an external block, or exhaustion. Named links are the explicit candidate pool. Copy and save outcomes never change the collection quota.
- Automatic collection takes one item at a time from the SHEIN Mexico phone case popularity list, then new arrivals, in page order. Wait for Miaoshou's duplicate check and the matching card badge to agree. Recheck the card before dispatch. Skip collected and repeated IDs. End a feed when its page is empty, repeated or has no usable next page. Screen hard material exclusions using the title and readable detail attributes.
- For listing collection, verify a unique TikTok unpublished record for the original supplier ID and account, created at or after the click to the second. Discard an incomplete scan if the total changes during pagination after submission. Preserve the pending slot for fresh background readback. Only the explicit link flow with a pre-click snapshot can use the observed redirect's receipt if its source had no pending-box row before the click. Persist both IDs in that case, bind downstream ERP actions to the verified receipt and count each ERP record once.
- Show only operation types supported by the original run and its item evidence. A collection timeout or missing readback preserves the original operation. An operator can explicitly continue a legacy claim after verified common-box evidence and a fresh duplicate check. New collection runs leave distribution to Miaoshou. Automatic follow-up writes require a live authorized run and are not restored after an extension restart.
- The current or recent task card shows task details and at most one state-dependent primary action. Its readback action uses the existing read-only query. Task details keep resume, stop, claim, targeted retry, and manual confirmation separate so the original eligibility and authorization checks still apply.
- Keep worker closure separate from the displayed inbox result. Derive the card, task history and open detail from the same quota summary. Pending allocation reserves its slot and continues background checks even when the oldest pending operation reaches the five-minute review label. Refresh the open record page on changes to that batch only. Respect the dialog owner and account generation. Never resubmit from a display refresh.
- Allow a pending query-only rewrite on the managed SHEIN product tab to settle for up to three seconds before clicking. Verify the same site, product ID, path, fragment, window and document. Only an initial read-only navigation may bind a replacement document for the original product. After a rewrite recheck any affected proof and any unsent dispatch. Preserve challenge handling. A dispatched click must only be reconciled by readback.
- Reuse collection tabs only from the extension's session registry for the same ERP account, browser window and role. Rebind the actual document before navigating a borrowed idle tab. Lease tabs during use, protect pending and verification tabs, and close duplicate idle tabs only when their recorded documents still match. Never adopt or close ordinary user tabs or trust a persisted tab ID as session ownership.
- Read the source image URLs from the editor and preserve their order through filling and reopening. Shortcut receipts still require live content and image-position readback. Keep origin permission lists unchanged.

## Validation

Use independent functional tests for durable queue recovery and mutation correlation, real installed MV3 fixtures for sender/document and asset availability, and pointer-driven internal dialog/layout tests. Record actual supplier/ERP/provider acceptance separately. Shipping reference subdirectories requires the build, manifest, updater and package hash verification to agree on allowed relative paths; reject traversal, links and duplicate names.

## Scenario: paged state and manual verification recovery

### 1. Scope / Trigger

The schema-4 store, privileged RPC and explicit verification continuation cross the UI, background engine and owned website documents.

### 2. Signatures

`{type:'WORKBENCH',action,payload}` returns `{ok:true,data}` or `{ok:false,error,code,requestNotSent,outcomeUnknown}`. Actions include `state`, `detail`, `records`, `catalog`, `openVerification`, `resumeVerification` and `retryIssues`.

### 3. Contracts

- `state({query,selectedIds,knownRevision,knownQueryKey,refreshConnection})`: query contains view/filter/issueKind/keyword/sort/page/pageSize/recycle. Allowed page sizes are 20/50/100. Returns compact products/runs, counts, selection, pageInfo/runPageInfo, connection, revision and queryKey. Matching revision and queryKey may return unchanged without lists.
- `detail({id})` reads one actual-account product, including source/draft/evidence/differences and compatible/missing/invalidated/unknown AI reuse metadata. `records({id,runId,page,pageSize})` returns independent bounded event/call pages and totals. `catalog` is lazy.
- `openVerification({runId})` and `resumeVerification({runId})` resolve the current persisted waiting ID; the caller cannot supply a new source or authority. Resume rechecks the waiting ID after fresh website probes before changing runtime.
- `retryIssues({runId,ids})` reuses the original run and call audit; unknown pending operations require reconciliation. Publication failures use result queries and a fresh explicit approval rather than this retry path.

### 4. Validation & Error Matrix

| Condition | Required result |
| --- | --- |
| Website/content sender calls privileged RPC | WORKBENCH_SENDER, requestNotSent |
| Invalid message payload | WORKBENCH_INVALID, requestNotSent |
| Different ERP account/source/document | Reject scope; do not retarget old work |
| Changed row/revision or new run during query | WORKBENCH_STALE; no product/difference/runtime write |
| Challenge still visible | Keep waiting; do not launch or replay writes |
| ERP logged out | Redacted verificationAttention only; no old rows/shops |

### 5. Good / Base / Bad Cases

Good: manual verification reloads the same source and explicit continue freshly binds its new document. Base: unchanged polling omits heavy lists. Bad: a late idle query clears a new run's collection pending, or history exposes another account's product.

### 6. Tests Required

`workbench-stale-query.test.mjs` holds query results across actual engine.start and verifies the newer pending and save differences survive. `workbench-store-smoke.mjs` checks legacy migrations, account-owned history, indexed pages and transactional idle rejection. Installed `workbench-app-smoke.mjs` checks real sender/document binding and challenge recovery; `workbench-flow-ui-smoke.mjs` checks paging, lazy detail, explicit verification and selected issue flows at 1k/5k/10k.

### 7. Wrong vs Correct

Wrong: check idle, await a remote query, then clear pending unconditionally.

Correct: capture row fingerprint and revision, await the query, then compare both and recheck indexed idle state inside the same readwrite transaction before applying the result and runtime.
