# Product Workbench

## Source and scope

This is an explicitly requested additional module, sourced from the user's phonecase-workbench V2 / Chrome executor 0.9.4. Existing Aurora modules still follow TK Aurora 3.2.2. The approved V2 preview supplies copy and layout, never production products, shops, tasks, connection or verification evidence.

## Contracts

- Keep native in-panel collection/editing, publication management and task history in their own navigation group and store. Do not iframe localhost or require a separate Python server.
- Authenticate privileged WORKBENCH RPC to the extension app.html document. Native website scripts cannot send arbitrary executor jobs.
- Bind every operation to the real ERP account, exact shop, source ID, document and route. A TikTok seller, browser tab ID or document ID cannot substitute for an ERP account.
- A newly authorized command for a different live account gets fresh owned tabs/documents. Persist execution runtime per run; ordinary state reads never retarget an old task. Account changes invalidate workbench-owned UI dialogs and delayed confirmation responses.
- Normal automation uses owned inactive tabs and never activates a user tab on success or failure. Login/challenge steps pause and report the actual reason.
- Before collection, check actual source category/material and source proof. Keep start/result waits separate and require source-ID-specific box verification before claim. Unknown collection/claim intents are reconciled first.
- Own-provider analysis and structured copy use the current scoped session credential. Capability evidence is bound to provider/base/model/protocol; source and reference images are untrusted input, not executable instructions.
- Persist paid and write intent before authorization, then record actual receipt. Check unknown outcomes by reading, never re-emit on startup, alarm, retry or restored history.
- saved_verified means the same product was reopened and title, description, description images and SKU matched. Draft edits invalidate verification and publication approval.
- Saving manual copy must not silently regenerate or charge. Recognize the extension's own previously verified saved text/applied SKU against original source evidence and fresh image hashes; unrelated drift pauses for review.
- Publication approval is ten-minute, one-use and bound to content, selected products, ERP account and explicit shop/site. submitted is not published. Recovery preserves publish_unknown until actual result is checked.
- Import is explicit, schema checked and cannot manufacture live verification. Do not import credentials, historical machine through-flags or raw screenshots as authority.
- Version-1 exports contain current-account source records and sanitized historical copy, not a full task database backup. Imported copy is readonly reference, settings are not applied, and legacy Python/SQLite conversion is a separate unsupported path.

## Validation

Use independent functional tests for durable queue recovery and mutation correlation, real installed MV3 fixtures for sender/document and asset availability, and pointer-driven internal dialog/layout tests. Record actual supplier/ERP/provider acceptance separately. Shipping reference subdirectories requires the build, manifest, updater and package hash verification to agree on allowed relative paths; reject traversal, links and duplicate names.
