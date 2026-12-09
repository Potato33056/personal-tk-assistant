# Product Workbench

## Source and scope

This is an explicitly requested additional module, sourced from the user's phonecase-workbench V2 / Chrome executor 0.9.4. Existing Aurora modules still follow TK Aurora 3.2.2. The approved V2 preview supplies copy and layout, never production products, shops, tasks, connection or verification evidence.

## Contracts

- Keep native in-panel collection/editing, publication management and task history in their own navigation group and store. Do not iframe localhost or require a separate Python server.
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
- Deduplicate source links by supplier ID before enforcing the requested quantity. Require stable rendered detail attributes at screening and before dispatch. If an attribute read times out, skip the item and release its slot. Verify the account and recheck the product ID, SHEIN site and idle button in the dispatch document. URL parameters may change without changing product identity. Listen in that document before clicking. Require a submission request for the clicked supplier ID and a success response with the same request UUID. Request fresh lists immediately and at 5, 20 and 60 seconds after success, checking the TikTok inbox first and the common inbox when needed. Preserve the slot through empty or unavailable results. A matching current-attempt failure may release the slot while the run is active. Close the foreground run at its confirmed count when submitted items remain unresolved. Check due submissions in account-scoped batches about every ten minutes using the extension alarm, restore the alarm after browser restart, and credit the original run on a verified TikTok match. Stop checking that item on a verified TikTok match or current-attempt failure. Keep the slot when 120 seconds pass without a confirmed submission response. After a challenge, resume observing the original attempt or retry a provably unsent click.
- Read supplier product evidence independently from the live ERP SKU. A title must contain a verified latest model from their intersection and may include other supported models. Pin the official or explicit manual model list to the run. If a latest model cannot be verified, retain the two inputs and move the item to review before any paid text work.
- Polish existing Spanish copy in a single text request. Keep the title when it already passes. For an empty description use a fixed Spanish compatibility sentence if the supplier product type and title models are verified. Keep unresolved factual conflicts in review. Preserve historical AI records, including pending vision requests.
- Keep the ERP shop ID, platform name and nickname distinct. Display the Miaoshou nickname and select by ID. Legacy names require a unique current-account match. Resolve the live nickname for native-page actions only after validating the real ID and document. Settings must finish their initial read before opening an editable form.
- Collection goals count confirmed new TikTok box entries, including verified claims. Reserve each slot transactionally before execution. Pending collection and claim retain ownership and occupy slots through restart and readback. Skip preexisting or published goods and continue the persisted selection cursor until the goal, an external block, or exhaustion. Named links are the explicit candidate pool. Copy and save outcomes never change the collection quota.
- Automatic collection takes one item at a time from the SHEIN Mexico phone case popularity list, then new arrivals, in page order. Skip collected and repeated IDs. End a feed when its page is empty, repeated or has no usable next page. Screen hard material exclusions using the title and readable detail attributes. Prefer the original source ID in the TikTok unpublished box. A confirmed click in the bound tab may also use its observed redirect's receipt if that source had no pending-box row before the click. Persist both IDs, bind downstream ERP actions to the verified receipt and count each ERP record once. A pending receipt holds its own slot.
- Show only operation types supported by the original run and its item evidence. A collection timeout or missing readback preserves the original operation. An operator can explicitly continue a legacy claim after verified common-box evidence and a fresh duplicate check. New collection runs leave distribution to Miaoshou. Automatic follow-up writes require a live authorized run and are not restored after an extension restart.
- The current or recent task card shows task details and at most one state-dependent primary action. Its readback action uses the existing read-only query. Task details keep resume, stop, claim, targeted retry, and manual confirmation separate so the original eligibility and authorization checks still apply.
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
