# Duohong Order Workbench

## 1. Scope and trigger

Apply this contract to the `workbench-orders` tab in Product Workbench. Bind to the signed-in V6 page, use its native paginator and retain the model-only change and local production drafts. The SKU desk also supports native method 1 saves and whole-parent dispatch. Keep operational authority and response checks separate for these two actions.

The default desk matches each original SKU ID. The image-based draft, gallery index, material correction and undo contracts below also continue to apply to the separate gallery and model tools. Keep their session data and native receipts intact.

## 2. Signatures

- `read({desk:true, connection?, arm?, continueDesk?})` returns a fresh connection, `nativeDesk` switch state and public records, and `deskProof`, `deskPending` and `deskArrival` per parent. Only an explicit, confirmed opt-in sends `arm:{save,push}`. A new page instance cannot recover authority from persisted records.
- `deskSubmit({connection, action, shop, orderId, proof, automatic, changes})` accepts one parent. A save lists the child position, product ID, SKU ID, quantity, stage and exact patch for each changed line. The bridge derives permitted keys, rechecks the source and selected catalogue options, and owns all native clicks. A push requires fresh evidence for every child. All native writes and the older model-only operation share the worker lock.
- `deskVerify({connection, operation})` retrieves a pending claim for the current account. It may inspect and cancel a native editor. It never submits a save or push. Outcomes are `verified`, `unsent`, `partial`, `rejected` and `unknown`.

- `mountDuohongWorkspace(host, {modal, isolated})` returns `{destroy()}`. The app owns the host and shared modal.
- `parseSkuId(skuId)` returns `{kind, design, matCode, colorCode, material, color, issue}`. `matchSkuLine(line, {factory, edits, availableModels, pairModels})` keeps source fields and returns candidates, values and issues.
- `requestDuohong('lookupModel', {connection, orderId, shop, productId, skuId, lineIndex, proof})` uses the zero-based position in the parent. The desk sends the current parent’s `deskProof`. Recheck the entire order before opening the editor and after cancelling it. If the same product and SKU appear twice, require a unique native child key. Older callers may omit proof and use an unindexed lookup for a unique line.
- `requestDuohong('inspectOrder', {connection, orderId, shop})` returns `{accountScope, orderId, shop, status, orderStatus, lines}`. Each ordered line carries `productId, skuId, model, code, factory, material, color, image, quantity, attributes`. Cancel every native editor. Reject the entire result if the final parent, native children, account or document differ.
- `requestDuohong('read', {})` loads the current page. A read with `{connection}` checks the previously loaded page before opening its preview.
- `requestDuohong('recheck', {connection})` recreates a read connection for a matching preview when its worker-local capability is absent or rotated. It still reads the exact Chrome tab and document and compares the account, order view and page. The scope salt is local to the current Chrome extension session. The request never performs paging or native writes. Compare the ordered product-line identities and fields before generating a draft.
- `requestDuohong('page', {direction, connection})` accepts `'next'` or `'previous'`. The background bridge accepts the RPC actions from the extension's `app.html` document and targets the native order page's top frame.
- Successful reads include `connection`, `status`, `statusOptions`, `page`, `pages`, `total`, `pageSize` and `orders`. To switch native filters, pass one visible option and the current connection to `requestDuohong('status', {status, connection})`.
- `prepareModel({connection, orderId, skuId, productId})` derives the model from freshly read purchase attributes. It returns a single-use `approvalId`, the exact identifiers and model, a protected subset of before fields, and the expected `afterCode`. Preparation checks one stable, enabled, exact catalogue entry and the preserved fields, then cancels the draft. Preparation leaves catalogue selection and native confirmation to the separate save action.
- `saveModel({approvalId})` accepts approval from the same app document for three minutes. The worker persists the intent before releasing the native click. Save outcomes are `verified`, `unsent` or `unknown`. `pendingModels({})` lists pending receipts for the matching current view, and `verifyModel({receiptId})` reopens the child without submitting.

## 3. Data and behavior

- For paid orders that lack a factory, expose a single order-level lookup when the purchased attributes supply a model candidate. Verify each missing factory against that line's unique option. Apply results together only after all lookups for that parent succeed. Keep an active editor visible if its row leaves the review filter. A read-only match must never submit a save or push.
- Keep a numeric SKU's 19-digit source reference intact, including an optional dash with one or two more digits. It supplies no production fields. A typed factory alone cannot verify it. Stop if the editor shows a different existing model, except for the exact split reference below. When a model cannot be recognized and the reference does not identify the factory, direct the operator to the native order.
- V6 can copy a 19-digit reference and its one- or two-digit suffix into factory and model respectively. Require a numeric platform SKU, both raw fields matching those parts verbatim including leading zeros, and empty material, colour and image. Resolve the sole enabled factory from that line's dropdown and the model from purchase attributes against its catalogue. Keep the original fields for cancellation and preflight. Recheck each affected child and both choices before the first sibling write.
- During a split-reference search V6 can restore the original suffix in the same model input. Allow this only when its placeholder matches the suffix and the open catalogue yields one exact enabled option. Two identical labels next to icons inside a single option can describe one model. Reject conflicting labels and separate duplicate options.
- For native radio buttons require exactly one visible two-choice method group, matching method labels and input values, and agreement between active styling, live checked state and any ARIA state. Preserve the verified ARIA-only layout. Distinguish method 2 from missing or contradictory evidence. Never change the method.

- Write an intent to `chrome.storage.local` under `duohong.orders.ledger.v1` before each native submission. Scope by hashed account, shop and parent. Keep outstanding claims separate from the latest 300 completed records and from the model-only ledger. A lost response must block both write paths until readback. Hide raw native child keys, shipping information and account names from the desk log.
- On a list without child IDs require an ordered, unique tuple of product ID, SKU ID and purchased attributes. Never use `index` or `iindex` as identity. Cross-check the editor route's `tid` and `moId` against its product group, then recheck raw code, quantity, all fields and sibling controls. If the list has native keys require one per child, all distinct. Reopen the same child after saving. An unchanged row can be verified by cancelling without a write.
- Keep every material suffix. Only for colour, one exact name or that same name followed by `[0]` can satisfy a sheet name. Reject multiple matches and retain the selected native label through confirmation and readback. Treat image-name readback as field evidence only.
- For a whole-parent push require one paid order, every saved child and the original notes. Check the single parent selection and the scoped `订单推送` control. Stop on a contradictory count, additional selections, split options or an unrecognized confirmation. Require same-account parent, lines and codes in the native result. A count change or a missing row leaves the receipt pending.
- Automatic matching defaults on for the current pending-review page. It only calls the read-only catalogue lookup, cancels editors and stages a whole parent before applying results. Pause between parents. Reuse unchanged observations within one bound page. Never replay a pending claim, override a manual correction or infer arrival status from the matching queue. A cancelled editor code conflict may be reviewed locally only after rechecking the view and complete parent proof. Invalidate the batch on a stale binding.
- Both native write switches start off. Bind opt-in to the desk document, V6 document, filters, pending-review first page and renewed connection. Track net growth after establishing the baseline. When other pages exist accept only new leading rows with overlap. A backfill or switch activation cannot authorize existing orders. Block automatic dispatch after manual edits, old links or uncertain outcomes.

- Treat platform SKU IDs as strings throughout. Only all-ASCII digits identify an old link. For a new link split at the two rightmost hyphens and require a nonempty design and one exact suffix from the user workbook. Preserve malformed or clipped text separately as `skuRaw` with `skuIssue`. Never use prices, thumbnails, titles, product IDs or existing production codes as classifiers.
- The V6 reader returns a separate `accountScope` hash for matching pending receipts across sessions. Continue to validate the original session-salted view and native child. Preserve pre-upgrade unresolved records without weakening the replay guard. Keep native keys and unredacted account values internal.
- The demo adapter is local to one tab. Its records in `xinggui.dh.receipts.v1.<scope>` are separate from `duohong.model.pending.v1`. At each switch activation take a fresh baseline. Record an intent by account, shop and parent before the adapter call. Verify acknowledgements by operation, scope, action, key and matching source readback. Lost or contradictory responses stay pending even when the row has left the page. Any production adapter requires worker-owned durable claims and verified evidence.

- The connection binds the Chrome tab and document to the observed company, account, filter and page scope. Each fresh read and each successful page transition issues a new token. Only request the specific host permission on an explicit user gesture.
- Order IDs, product IDs, SKU IDs, attributes and existing production codes stay strings. Each order retains its own product lines, with quantity read for each line. A parent order count and a product line count have different meanings.
- Build the snapshot from visible, structurally grounded fields. A valid empty page requires explicit native empty-state evidence. Distinguish unreadable or incomplete pages from a verified empty result.
- In the live V6 layout, read the active native status label in `#orderV2 .statusTab.status-wp`, accounting for the help icon and count. Keep warehouse and factory statuses distinct.
- The two verified Element UI paginators may bracket the same V6 order table. Require their page numbers and control states to agree, then click only the upper adjacent-page button. Wait for a transient mismatch during paging. Reject ambiguous, hidden, or unsafe controls. Confirm the expected page and fresh order IDs once the extracted order and line fields stabilize under the same scope.
- For the live V6 table, parse each child `tr.dropDiv` inside the native nested product table once and take its quantity from that row. A malformed child cannot fall back to parsing the aggregate wrapper as another product. Keep separate child rows even when their SKU matches.
- To locate the native editor, identify the outer table by the headers it owns. Read the paid control from the parent row and the purchased quantity from the child’s quantity cell. The parent paid control can be offset from the status heading, and the child may also contain a separate outbound quantity control.
- Render values as text and keep the current snapshot in memory. Read flag notes and buyer messages only from identified note elements of the correct order. Exclude buyer profile, address and other shipping fields. Identify a unique image within each child using either the order origin or an already granted TikTok media CDN. Do not use a parent or sibling image for a child with a missing or ambiguous image.
- Open the local entry draft from the bound order list. Batch processing and manual corrections must preserve the order, child and source association, including when two different orders have the same SKU. Revalidate the ordered child lines before matching. Use each child's own image to compare case construction against the bundled material reference photos and print patterns against files in the selected local design directories. Use the existing design name from the child's production code when available. For a missing name, keep ambiguous matches pending and fill a confirmed local file's name without its final image extension. Explicit edits, including an intentional blank, take priority over both sources. Keep the full file name and path in the library. The image preview uses the current child's image and candidates. Applying a choice changes only that child's draft. Closing the preview preserves the draft, scroll and focus. Local entry drafts do not invoke native editor writes.
- Follow the [Guangmo catalogue and entry rules](../../../notes/guangmo-catalog-spec.md) for material names, system model codes, compatible aliases and colour sale status. Check the complete values in the online catalogue, including market and 4G/5G qualifiers, within the relevant material and brand. Confirm availability for the material, system model and colour combination before native entry. The bundled photos provide material references.
- Save read-only directory handles, recursion flags and versioned design descriptors in extension-local IndexedDB. Pick directories in the standalone extension page and query their current grants before reading. Scan authorized roots only. Reuse descriptors for current files whose relative path, size and modification time agree. Treat inaccessible roots and skipped entries as incomplete coverage. Never send file contents through order RPCs.
- The separate model-only save contract covers a paid, pending-review order with one child, blank model/material/color, and an existing numeric factory/image code in the observed shape. Bind the same account, filter, document, order, platform identifiers, and native child before approving and immediately before clicking. Change only the model chosen from the native catalogue.
- The catalogue popup can be appended to the editor document body. Require the only newly opened catalogue in that document and a stable exact enabled option. Schedule repeated polling timers from separate message tasks so Chrome's background timer chaining does not stall a verification. Save checks that the option is selected and the search is closed before it can confirm.
- Preparation allows up to 12 seconds for the initial native editor fields to settle. The overall budget is 30 seconds for a single model and grows by five seconds per additional candidate up to 90 seconds. Closing, selection, saving and readback retain their own deadlines. Report editor loading, login, missing controls, unavailable factory code and quantity mismatch with separate messages.
- For native model-only approval, treat slash-separated model alternatives within a purchased variant as compatible. Check recognizable options in source order, preserve series and suffixes when expanding shorthand, and exclude unrelated slash-separated values such as colours from the catalogue lookup. Use the first exact unique enabled native option. Separate conflicting model fields still require review. The approval fixes the chosen option, and the bridge rejects caller-supplied models.
- Keep unknown intent in extension-local storage. Never show a submitted operation as verified unless the same native child can be reopened and the full saved code, model and preserved values agree. Keep the child identifier and comparison signature internal.

## 4. Validation and error handling

A material choice immediately changes the bound local child draft. A row-level correction returns to that row and supports undo of its latest change, restoring the prior value and manual override state. Only a review started from the pending batch continues to another child. In the embedded drawer, keep the page header, sidebar and footer inside the viewport when opening or closing a correction on a long list.

Keep every child and all six production fields in a single editable order list at every viewport size. Ellipsize overflowing product titles on one line and expose the full title on hover. Open material review on the correct child and preserve the list position when editing. The list and full draft share editable factory, model, material, colour and design name values. Keep purchased quantity read-only. Typing or explicitly clearing a field in either surface must affect only that child and survive rerunning automatic entry.

Group children under a clearly identified parent order. Show the flag note in red and the buyer message in blue below the parent with source labels and full text. Filter by parent, retaining both messages after review. The full draft must expose the same parent’s notes, including when another order shares the SKU. Preview saves for visible ready parents only, show exclusions and leave writing to the explicit confirmation. Checked batches keep their own selection scope.

| Condition | Expected behavior |
| --- | --- |
| Numeric or mixed parent | Save only factory and model on each unfilled old line. Preserve other fields. Require manual whole-parent push even after completion |
| Missing SKU, unknown suffix, conflicting values or unconfirmed model restrictions | Review that order. Continue other eligible orders |
| Either switch newly enabled, page or identity changes | Never treat existing rows as arrivals |
| Lost acknowledgement or unverifiable readback | Keep pending. Query by identity without resubmitting |
| Missing optional host grant | Show an explicit authorization control |
| Missing native tab or visible login | Explain which tab or login is needed |
| Tab, document, visible order scope or current page changes | Clear stale records and offer a fresh read |
| Partial or unfamiliar order markup | Show a read error and allow retry |
| Disabled or ambiguous paginator, loading, or transition timeout | Return no next-page records and read again before retrying |
| A request completes after unmount or dialog close | Discard the response |
| Invalid, expired or mismatched model approval | Stop before clicking the native button |
| The same native child displays a production code different from its list row | Close the native draft, report the code conflict and issue no approval |
| The native confirmation is clicked but exact readback is unavailable | Keep the pending receipt and permit read-only reconciliation |

## 5. Examples

| Case | Expected result |
| --- | --- |
| `631003MX000175-TYJT-GD` with `iPhone 16 Pro Max` | Candidate `苹果16PROMAX`, 天眼阶梯, 古董白 and `631003MX000175` |
| `000123` plus a valid new line | Complete the numeric line manually without replacing the new sibling |
| `White-2, iPhone 15.` and `White-2, iPhone 14 Pro.` on two numeric lines | Ignore the distinct color token, show 苹果15 and 苹果14PRO, and offer one parent lookup |
| Numeric SKU, reference `1234567890123456789-07`, raw factory `1234567890123456789`, model `07`, other production fields empty, purchase `iPhone 17 Pro Max` | Verify the only available factory and 苹果17PROMAX, cancel the editor and retain the original reference. A model of `7` fails the exact suffix check |
| A sibling changes during lookup or a later lookup fails | Discard the current parent’s staged matches and leave all production data untouched |
| `631003MX000175-TYJT-XX` | Retain the unknown suffix for review even after a manual correction |
| An order has two different purchased variants | Show two SKU lines under the same parent number |
| Current code is incomplete, such as `520005----无图` | Show the original source value and keep production matching pending |
| Company changed after a read | Reject bound preview and pagination through the prior connection |
| An extension content script requests `DUOHONG_ORDERS` | Reject the sender |
| Arbitrary save fields, an unverified push or a stale connection | Reject the operation |
| A mixed parent saves line one but line two is provably unsent | Show partial progress. Only line two remains in the next save plan |

## 6. Verification

Run `tests/duohong-live-desk-smoke.mjs` on a private, isolated build with synthetic V6 pages and blocked external traffic. Require nine saves, two whole-order confirmations, zero replays and zero external requests. Include the two-line legacy order, a split reference with restored suffix, cancellation and filter transitions. `tests/duohong-entry-repair.test.mjs` checks lookup failures, editor state and stale drafts. `tests/duohong-native-ledger.test.mjs` covers failed storage, stale scope, swapped or absent keys, partial completion, restart and switch baseline. Track signed-in read-only inspection separately from write verification. Production submissions are left to the user for this change.

Use `python tools/import-duohong-sku.py <workbook> --check` to compare the generated pairs. Run `node --test tests/duohong-*.test.mjs` for the pair matrix, all four switch modes, identity changes, stale edits, interrupted operations, paging, repeated SKU children and receipt recovery. The offline `tests/duohong-desk-smoke.mjs` exercises keyboard and pointer actions, same-page completion, manual confirmation, partial batch results and responsive views.

`tests/duohong-orders-smoke.mjs` covers passive reads and paging. `tests/duohong-model-save-smoke.mjs` exercises the built MV3 workbench against native-shaped simulated order and editor pages, including preflight, approval, exact readback and unknown result recovery. Record real native or extension actions, fixture evidence and remaining coverage in [the V6 verification record](../../../notes/duohong-order-v6-verification.md).

## 7. Correct and incorrect patterns

| Use | Avoid |
| --- | --- |
| `parseSkuId(line.skuId)` and ordered child identities | Coercing IDs to numbers, inventing missing codes or pushing only the eligible part of a mixed order |
| Recheck the document and scope before using the snapshot | Continue from a stale tab, account or page |
| Keep an order grouped with its original product lines | Flatten lines or convert a long ID to a number |
| Show source fields and any evidence gaps | Generate a factory code or present a successful match from a nonempty code |
| Use known native paginators and the exact approved action | Guess an endpoint, use combined save-and-push, upload files or push all orders |
