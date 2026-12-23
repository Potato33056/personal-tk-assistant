# Native Workspace Bridges

## Scope

Applies to merchant page tools, registered native editor tabs, public video/creator pages, ERP workspaces and own-provider generation initiated from them.

## Contracts

- When replacing an unpacked extension in place, check the worker's `OPERATIONS_CONNECTION` protocol before showing login or reading an overview. A stale worker can see the new manifest and return the same fixed address. Reject unmarked or foreign sessions. Keep existing same-origin sessions marked `fixedOrigin` and check origin permission before probing the service. Verify the ID, pending receipts and sync deadlines with `tests/operations-upgrade-mv3-smoke.mjs` and the UI with `tests/operations-dashboard-ui-smoke.mjs`.
- Schedule recovery before merchant reads because a stopped MV3 worker can miss its cleanup. After reconnecting, check the original receipt before requesting fresh work. Test two persistent profiles against a shared service with `tests/operations-profiles-mv3-smoke.mjs`.
- Without a merchant document, use only trusted origins previously observed in this profile and re-read the actual seller. Never infer a session from cloud bindings. A new login can override ordinary success intervals only when `auto/start` grants that module and `loginRefresh`. Preserve pending receipts and retry deadlines. Cover same-session replay, overlapping profiles and A → B → A in `tests/operations-login-bridge.test.mjs` and `tests/operations-login-service.test.mjs`.
- Keep `customerUnread` leases, receipts and timestamps separate from ordinary sync. Verify the same shop and agent before and after the count. Only a fresh, confirmed shop snapshot contributes to the dashboard. Never sum across profiles or substitute review counts. Exercise 0 → 5 → 0 and late replies in `tests/operations-unread-sync.test.mjs` and `operations-service/acceptance-unread.mjs`.
- A later identity check may supply `sellerType` on the current `summary/finish` receipt. Pin the shop, binding, document and lease. For deposits, type 2 or `depositIssue: 'seller_type'` carries neither a value nor a failure. Reject conflicts and verify that only confirmed local status clears deposit retries in `tests/operations-auto-service.test.mjs`.
- Only a verified cached origin can start a tabless metric read. Recheck both origin permissions and the live binding across pages. Verify the passport subject before and after a cross-border deposit read without persisting it. Send `depositIssue: 'subject'` only on a negotiated lease. Preserve independent health and payout successes after another part fails. Test the no-tab login and due-only retry in `tests/operations-login-bridge.test.mjs`.

- Compare the original entry, defaults, conditional fields, selection, paging, confirmations, transport and result. A declared background endpoint is insufficient evidence for inventing a new visible action.
- Keep main-menu cloud rankings distinct from the merchant's native product ranking page. Likewise, local collections, ERP synchronization, ERP native editing, and Mercado editing are different flows.
- In the embedded Miaoshou drawer, place task creation and progress above the TikTok collection box and store products. TikTok uses in-box and workbench status filters in the same panel. Native actions use the ERP row and shop identity, and workbench actions use its record IDs. Publication management and task history remain in the sidebar. The collection executor still verifies public-box evidence before TikTok claim.
- Bind every content RPC to the extension ID, top frame, actual tab/document, route and epoch. Merchant identity includes the real seller, region and API origin; the editor frontend origin may differ from the API origin. Preserve same-product `/product/edit/` and `/product/local/edit/` redirects on first claim, then pin the claimed document.
- Chrome may retain the initial document URL in `sender.url` after SPA navigation. Check its origin, then validate the current tab route against the pinned document's MAIN `location.href`; do not use the stale sender path as the current route. Wait for the context-epoch handshake before mounting a replacement tool. Cover same-document navigation in real MV3 tests, including seller and ERP pages.
- Public creator/FastMoss tools require document and route verification without pretending they have a merchant identity. ERP writes and paid ERP workflows require the source's real `accountId`; a document ID is not an account ID.
- Keep privileged settings and credentials in trusted contexts. Safe defaults may expose model IDs and original prompts, never a Key, cookie, temporary upload credential or arbitrary storage dictionary.
- Read real committed React selection or the original DOM fields. Revalidate visible IDs before opening a workspace or granting a native submission. Do not infer a target from a title, deduplicated media index or absent URI.
- A registered native editor claim is required for automation. Opening the ordinary native editor from a title row must not implicitly run the registered automation.

## Writes and Unknown Outcomes

- Persist a unique operation claim before authorizing native Submit/Update, uploading ERP changes, or sending a paid request. Keep confirmed, known-unsent, known-rejected and unknown outcomes separate.
- Serialize shared merchant writes and pending acknowledgements. Stop before authorization is known unsent; after authorization, a lost response remains unknown. A stale acknowledgement must not erase a newer operation.
- Unknown paid outcomes survive modal closure, worker restart and history/cache clearing. Recover only actual compatible local task results; never simulate the author's query-only recovery, refund, quota or cloud metadata.
- Queue technical permission retries only when no merchant edit or paid request was sent. Derive origins from the configured provider or actual image/upload response. Do not guess CDN families or grant all HTTPS hosts as required permissions.
- Store compact references and receipts in Chrome local storage. Bitmap results live in IndexedDB. An image replacement submits only trusted task ID/result index plus an explicit current product/slot; the worker reconstructs URLs and uploaded assets.
- Apply asynchronous results only after rechecking generation, epoch and identity. Clearing the old shop's UI before an await is insufficient if a late result can assign its records afterwards.
- Serialize every title-cache mutation under the same origin-wide Web Lock, including generation/apply claims and manual uncertainty acknowledgements. Compare the durable request ID inside that lock before clearing or replacing a claim. A read followed by a separate awaited storage write is not a compare-and-set operation. Keep worker operation/caller IDs correlated for native-write acknowledgements.

## Validation

For ERP drawers, bind the extension frame to its launcher before loading the workspace. The registered frame, parent document, tab, route and epoch must agree on each ERP call. Restore the original seller workspace preference independently of ERP opens. In MV3 fixtures, open two same-URL order tabs with different orders, verify each child against its own SKU and image, and exercise close/reopen and SPA invalidation.

Use original factory comparisons for protocol and field semantics. Add real isolated MV3 checks for scripting argument serialization, resource availability, MAIN hooks, sender/document routing and registered editor lifecycles; mocks alone cannot establish those contracts. Reject `undefined` entries in `chrome.scripting.executeScript` argument arrays.

Recovered author source is an optional local audit input, not a repository dependency. All such unit-test reads must use `tests/source-reference.mjs` and its `sourceOnly` / `hasSourceReference` guard; prefer loading inside the guarded test callback. Never load an external factory unconditionally at module scope before the skip guard runs. Keep independent functional assertions unconditional, and verify build/tests from a clean tracked-file copy without the sibling analysis directory. An explicitly configured invalid reference path must still fail rather than hide a configuration error. After pushing, wait for the actual GitHub Actions conclusion; local success and a successful push do not establish CI success.

Fixture requests, fixture saves, actual browser decoding and real shop acceptance are separate facts. Public configuration evidence does not establish a merchant write, ERP save, paid model capability or download completion.
