# Duohong Order Workbench

## 1. Scope and trigger

Apply this contract to the `workbench-orders` tab in Product Workbench. Read the signed-in V6 order page, use its native paginator, support the verified native model-only change and offer local production drafts. Any production push needs its own protocol and receipt evidence.

The default desk matches each original SKU ID. The image-based draft, gallery index, material correction and undo contracts below also continue to apply to the separate gallery and model tools. Keep their session data and native receipts intact.

## 2. Signatures

- `mountDuohongWorkspace(host, {modal, isolated})` returns `{destroy()}`. The app owns the host and shared modal.
- `parseSkuId(skuId)` returns `{kind, design, matCode, colorCode, material, color, issue}`. `matchSkuLine(line, {factory, edits, availableModels, pairModels})` keeps source fields and returns candidates, values and issues.
- `requestDuohong('lookupModel', {connection, orderId, shop, productId, skuId, lineIndex})` uses the zero-based position in the parent. If the same product and SKU appear twice, require a unique native child key. Older callers may omit the index for a unique line.
- `requestDuohong('inspectOrder', {connection, orderId, shop})` returns `{accountScope, orderId, shop, status, orderStatus, lines}`. Each ordered line carries `productId, skuId, model, code, factory, material, color, image, quantity, attributes`. Cancel every native editor. Reject the entire result if the final parent, native children, account or document differ.
- `requestDuohong('read', {})` loads the current page. A read with `{connection}` checks the previously loaded page before opening its preview.
- `requestDuohong('recheck', {connection})` recreates a read connection for a matching preview when its worker-local capability is absent or rotated. It still reads the exact Chrome tab and document and compares the account, order view and page. The scope salt is local to the current Chrome extension session. The request never performs paging or native writes. Compare the ordered product-line identities and fields before generating a draft.
- `requestDuohong('page', {direction, connection})` accepts `'next'` or `'previous'`. The background bridge accepts the RPC actions from the extension's `app.html` document and targets the native order page's top frame.
- Successful reads include `connection`, `status`, `statusOptions`, `page`, `pages`, `total`, `pageSize` and `orders`. To switch native filters, pass one visible option and the current connection to `requestDuohong('status', {status, connection})`.
- `prepareModel({connection, orderId, skuId, productId})` derives the model from freshly read purchase attributes. It returns a single-use `approvalId`, the exact identifiers and model, a protected subset of before fields, and the expected `afterCode`. Preparation checks one stable, enabled, exact catalogue entry and the preserved fields, then cancels the draft. Preparation leaves catalogue selection and native confirmation to the separate save action.
- `saveModel({approvalId})` accepts approval from the same app document for three minutes. The worker persists the intent before releasing the native click. Save outcomes are `verified`, `unsent` or `unknown`. `pendingModels({})` lists pending receipts for the matching current view, and `verifyModel({receiptId})` reopens the child without submitting.

## 3. Data and behavior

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
- The native save contract covers a paid, pending-review order with one child, blank model/material/color, and an existing numeric factory/image code in the observed shape. Bind the same account, filter, document, order, platform identifiers, and native child before approving and immediately before clicking. Change only the model chosen from the native catalogue.
- The catalogue popup can be appended to the editor document body. Require the only newly opened catalogue in that document and a stable exact enabled option. Schedule repeated polling timers from separate message tasks so Chrome's background timer chaining does not stall a verification. Save checks that the option is selected and the search is closed before it can confirm.
- Preparation allows up to 12 seconds for the initial native editor fields to settle. The overall budget is 30 seconds for a single model and grows by five seconds per additional candidate up to 90 seconds. Closing, selection, saving and readback retain their own deadlines. Report editor loading, login, missing controls, unavailable factory code and quantity mismatch with separate messages.
- For native model-only approval, treat slash-separated model alternatives within a purchased variant as compatible. Check recognizable options in source order, preserve series and suffixes when expanding shorthand, and exclude unrelated slash-separated values such as colours from the catalogue lookup. Use the first exact unique enabled native option. Separate conflicting model fields still require review. The approval fixes the chosen option, and the bridge rejects caller-supplied models.
- Keep unknown intent in extension-local storage. Never show a submitted operation as verified unless the same native child can be reopened and the full saved code, model and preserved values agree. Keep the child identifier and comparison signature internal.

## 4. Validation and error handling

A material choice immediately changes the bound local child draft. A row-level correction returns to that row and supports undo of its latest change, restoring the prior value and manual override state. Only a review started from the pending batch continues to another child. In the embedded drawer, keep the page header, sidebar and footer inside the viewport when opening or closing a correction on a long list.

Keep every child and all six production fields in a single editable order list at every viewport size. Ellipsize overflowing product titles on one line and expose the full title on hover. Open material review on the correct child and preserve the list position when editing. The list and full draft share editable factory, model, material, colour and design name values. Keep purchased quantity read-only. Typing or explicitly clearing a field in either surface must affect only that child and survive rerunning automatic entry.

Group children under a clearly identified parent order. Present each native flag note and buyer message in the parent header with its visible source label and full text. The full draft must expose the same parent’s notes, including when another order shares the SKU.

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
| `631003MX000175-TYJT-XX` | Retain the unknown suffix for review even after a manual correction |
| An order has two different purchased variants | Show two SKU lines under the same parent number |
| Current code is incomplete, such as `520005----无图` | Show the original source value and keep production matching pending |
| Company changed after a read | Reject bound preview and pagination through the prior connection |
| An extension content script requests `DUOHONG_ORDERS` | Reject the sender |
| Arbitrary save fields or a push are requested over the bridge | Reject the operation |

## 6. Verification

Use `python tools/import-duohong-sku.py <workbook> --check` to compare the generated pairs. Run `node --test tests/duohong-*.test.mjs` for the pair matrix, all four switch modes, identity changes, stale edits, interrupted operations, paging, repeated SKU children and receipt recovery. The offline `tests/duohong-desk-smoke.mjs` exercises keyboard and pointer actions, same-page completion, manual confirmation, partial batch results and responsive views.

`tests/duohong-orders-smoke.mjs` covers passive reads and paging. `tests/duohong-model-save-smoke.mjs` exercises the built MV3 workbench against native-shaped simulated order and editor pages, including preflight, approval, exact readback and unknown result recovery. Record real native or extension actions, fixture evidence and remaining coverage in [the V6 verification record](../../../notes/duohong-order-v6-verification.md).

## 7. Correct and incorrect patterns

| Use | Avoid |
| --- | --- |
| `parseSkuId(line.skuId)` and ordered child identities | Coercing IDs to numbers, inventing missing codes or pushing only the eligible part of a mixed order |
| Recheck the document and scope before using the snapshot | Continue from a stale tab, account or page |
| Keep an order grouped with its original product lines | Flatten lines or convert a long ID to a number |
| Show source fields and any evidence gaps | Generate a factory code or present a successful match from a nonempty code |
| Use the known native paginators and the exact approved confirmation | Guess an endpoint or click a push, gallery or upload control |
