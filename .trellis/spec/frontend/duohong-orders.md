# Duohong Order Reads

## 1. Scope and trigger

Apply this contract to the `workbench-orders` tab in Product Workbench. It reads `https://fx.obrase.com/hpiApp/web-shell/home2.html#/orderV6` in an existing signed-in Chrome tab and uses the native paginator. The working view follows the active order scope in Duohong. Keep the gallery entry available as an informational dialog. Real writes require separate evidence for saving, reopening the same child order and obtaining the production receipt.

## 2. Signatures

- `mountDuohongWorkspace(host, {modal, isolated})` returns `{destroy()}`. The app owns the host and shared modal.
- `requestDuohong('read', {})` loads the current page. A read with `{connection}` checks the previously loaded page before opening its preview.
- `requestDuohong('page', {direction, connection})` accepts `'next'` or `'previous'`. The background bridge accepts the two RPC actions from the extension's `app.html` document and targets the native order page's top frame.
- Successful responses use `{ok: true, data: {connection, status, page, pages, total, pageSize, orders}}`. Failures use `{ok: false, code}`.

## 3. Data and behavior

- The connection binds the Chrome tab and document to the observed company, account, filter and page scope. Each fresh read and each successful page transition issues a new token. Only request the specific host permission on an explicit user gesture.
- Order IDs, product IDs, SKU IDs, attributes and existing production codes stay strings. Each order retains its own product lines, with quantity read for each line. A parent order count and a product line count have different meanings.
- Build the snapshot from visible, structurally grounded fields. A valid empty page requires explicit native empty-state evidence. Distinguish unreadable or incomplete pages from a verified empty result.
- In the live V6 layout, read the active native status label in `#orderV2 .statusTab.status-wp`, accounting for the help icon and count. Keep warehouse and factory statuses distinct.
- The two verified Element UI paginators may bracket the same V6 order table. Require their page numbers and control states to agree, then click only the upper adjacent-page button. Wait for a transient mismatch during paging. Reject ambiguous, hidden, or unsafe controls. Confirm the expected page and fresh order IDs once the extracted order and line fields stabilize under the same scope.
- For the live V6 table, parse each child `tr.dropDiv` inside the native nested product table once and take its quantity from that row. A malformed child cannot fall back to parsing the aggregate wrapper as another product. Keep separate child rows even when their SKU matches.
- Render values as text and keep the current snapshot in memory. Exclude buyer and shipping fields. A source thumbnail uses an eligible same-origin image if available. The matching preview reports the evidence in the source order and marks production matching as pending.

## 4. Validation and error handling

| Condition | Expected behavior |
| --- | --- |
| Missing optional host grant | Show an explicit authorization control |
| Missing native tab or visible login | Explain which tab or login is needed |
| Tab, document, visible order scope or current page changes | Clear stale records and offer a fresh read |
| Partial or unfamiliar order markup | Show a read error and allow retry |
| Disabled or ambiguous paginator, loading, or transition timeout | Return no next-page records and read again before retrying |
| A request completes after unmount or dialog close | Discard the response |

## 5. Examples

| Case | Expected result |
| --- | --- |
| An order has two different purchased variants | Show two SKU lines under the same parent number |
| Current code is incomplete, such as `520005----无图` | Show the original source value and keep production matching pending |
| Company changed after a read | Reject bound preview and pagination through the prior connection |
| An extension content script requests `DUOHONG_ORDERS` | Reject the sender |
| Save or push is requested over the bridge | Reject the operation |

## 6. Verification

`tests/duohong-orders-smoke.mjs` drives the built MV3 extension against an isolated V6 fixture. Cover current-page reads, adjacent native page transitions, multi-line IDs, account and stale-page rejection, the matching dialog, layout, and zero write interactions. Fixture data and screenshot evidence describe simulated verification. Record signed-in page observations and installed extension verification against real orders in [the V6 verification record](../../../notes/duohong-order-v6-verification.md).

## 7. Correct and incorrect patterns

| Use | Avoid |
| --- | --- |
| Recheck the document and scope before using the snapshot | Continue from a stale tab, account or page |
| Keep an order grouped with its original product lines | Flatten lines or convert a long ID to a number |
| Show source fields and any evidence gaps | Generate a factory code or present a successful match from a nonempty code |
| Use the known native pagination controls | Guess a network endpoint or click a search, save, push or upload control |
