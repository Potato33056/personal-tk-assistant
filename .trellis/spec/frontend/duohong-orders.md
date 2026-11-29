# Duohong Order Workbench

## 1. Scope and trigger

Apply this contract to the `workbench-orders` tab in Product Workbench. Read the signed-in V6 order page, use its native paginator and support the verified native model-only change. Keep the gallery entry informational. Any production push needs its own protocol and receipt evidence.

## 2. Signatures

- `mountDuohongWorkspace(host, {modal, isolated})` returns `{destroy()}`. The app owns the host and shared modal.
- `requestDuohong('read', {})` loads the current page. A read with `{connection}` checks the previously loaded page before opening its preview.
- `requestDuohong('page', {direction, connection})` accepts `'next'` or `'previous'`. The background bridge accepts the RPC actions from the extension's `app.html` document and targets the native order page's top frame.
- Successful responses use `{ok: true, data: {connection, status, page, pages, total, pageSize, orders}}`. Failures use `{ok: false, code}`.
- `prepareModel({connection, orderId, skuId, productId})` derives the model from freshly read purchase attributes. It returns a single-use `approvalId`, the exact identifiers and model, a protected subset of before fields, and the expected `afterCode`. Preparation checks one stable, enabled, exact catalogue entry and the preserved fields, then cancels the draft. Preparation leaves catalogue selection and native confirmation to the separate save action.
- `saveModel({approvalId})` accepts approval from the same app document for three minutes. The worker persists the intent before releasing the native click. Save outcomes are `verified`, `unsent` or `unknown`. `pendingModels({})` lists pending receipts for the matching current view, and `verifyModel({receiptId})` reopens the child without submitting.

## 3. Data and behavior

- The connection binds the Chrome tab and document to the observed company, account, filter and page scope. Each fresh read and each successful page transition issues a new token. Only request the specific host permission on an explicit user gesture.
- Order IDs, product IDs, SKU IDs, attributes and existing production codes stay strings. Each order retains its own product lines, with quantity read for each line. A parent order count and a product line count have different meanings.
- Build the snapshot from visible, structurally grounded fields. A valid empty page requires explicit native empty-state evidence. Distinguish unreadable or incomplete pages from a verified empty result.
- In the live V6 layout, read the active native status label in `#orderV2 .statusTab.status-wp`, accounting for the help icon and count. Keep warehouse and factory statuses distinct.
- The two verified Element UI paginators may bracket the same V6 order table. Require their page numbers and control states to agree, then click only the upper adjacent-page button. Wait for a transient mismatch during paging. Reject ambiguous, hidden, or unsafe controls. Confirm the expected page and fresh order IDs once the extracted order and line fields stabilize under the same scope.
- For the live V6 table, parse each child `tr.dropDiv` inside the native nested product table once and take its quantity from that row. A malformed child cannot fall back to parsing the aggregate wrapper as another product. Keep separate child rows even when their SKU matches.
- To locate the native editor, identify the outer table by the headers it owns. Read the paid control from the parent row and the purchased quantity from the child’s quantity cell. The parent paid control can be offset from the status heading, and the child may also contain a separate outbound quantity control.
- Render values as text and keep the current snapshot in memory. Exclude buyer and shipping fields. A source thumbnail uses an eligible same-origin image if available. The matching preview reports the evidence in the source order and marks production matching as pending.
- The native save contract covers a paid, pending-review order with one child, blank model/material/color, and an existing numeric factory/image code in the observed shape. Bind the same account, filter, document, order, platform identifiers, and native child before approving and immediately before clicking. Change only the model chosen from the native catalogue.
- The catalogue popup can be appended to the editor document body. Require the only newly opened catalogue in that document and a stable exact enabled option. Schedule repeated polling timers from separate message tasks so Chrome's background timer chaining does not stall a verification. Save checks that the option is selected and the search is closed before it can confirm.
- Preparation allows up to 12 seconds for the initial native editor fields to settle within a 30-second overall budget. The two-candidate compatibility lookup has a 35-second overall budget. Closing, selection, saving and readback retain their own deadlines. Report editor loading, login, missing controls, unavailable factory code and quantity mismatch with separate messages.
- Recognize a complete model only from the purchased variant. Preserve model and network suffixes. Accept only checked compatibility groups for multi-model variants. The user-confirmed iPhone 16e/17e pair in either slash order checks `苹果16E` first and `苹果17E` second. Each must match one enabled native option exactly. The approval contains just the chosen option, and a save cannot substitute a different compatible model. For other variants with multiple device models or ambiguous extra fragments, return a review state without approval. The workbench has no model input, and the bridge rejects caller-supplied models.
- Keep unknown intent in extension-local storage. Never show a submitted operation as verified unless the same native child can be reopened and the full saved code, model and preserved values agree. Keep the child identifier and comparison signature internal.

## 4. Validation and error handling

| Condition | Expected behavior |
| --- | --- |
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
| An order has two different purchased variants | Show two SKU lines under the same parent number |
| Current code is incomplete, such as `520005----无图` | Show the original source value and keep production matching pending |
| Company changed after a read | Reject bound preview and pagination through the prior connection |
| An extension content script requests `DUOHONG_ORDERS` | Reject the sender |
| Arbitrary save fields or a push are requested over the bridge | Reject the operation |

## 6. Verification

`tests/duohong-orders-smoke.mjs` covers passive reads and paging. `tests/duohong-model-save-smoke.mjs` exercises the built MV3 workbench against native-shaped simulated order and editor pages, including preflight, approval, exact readback and unknown result recovery. Record real native or extension actions, fixture evidence and remaining coverage in [the V6 verification record](../../../notes/duohong-order-v6-verification.md).

## 7. Correct and incorrect patterns

| Use | Avoid |
| --- | --- |
| Recheck the document and scope before using the snapshot | Continue from a stale tab, account or page |
| Keep an order grouped with its original product lines | Flatten lines or convert a long ID to a number |
| Show source fields and any evidence gaps | Generate a factory code or present a successful match from a nonempty code |
| Use the known native paginators and the exact approved confirmation | Guess an endpoint or click a push, gallery or upload control |
