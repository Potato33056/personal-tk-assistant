# Flash Sale Recovery Contract

## Scope / Trigger

Use for changes to flash-sale task recovery, adapter response decoding or result UI. Business evidence lives in `notes/product-adapter.md`. Retain the Taste interface and platform merchant identity checks.

## Signatures

`runFlashSaleBatch(options, config, {create, shouldStop, onAttempt, nameForWindow, wait})` in `src/flash-sale-task.js` runs one planned group. Options contain name/start/end/products/expected; config snapshots timeType/hours at preview. `create(options)` calls the existing extension RPC. On delay, nameForWindow formats the actual new start in the shop timezone, matching the original delayed activity naming.

## Contracts

The adapter returns status created/failed/unknown, code/message/details, optional stop/pending. Failed details contain exact string id and SKU failure message. Runner returns the terminal response plus name/start/end/delayCount/excluded/attempts. Each exclusion contains id/message/type (price or conflict). Each attempt records the actual requested window.

If create throws, propagate the original Error with `flashSaleRecovery` attached. The app catch must spread this progress before applying its existing unknown/failed classification. Unknown outcomes retain the background's `flash-sale-pending:<region>:<sellerId>` marker; retries use the same background lock and identity checks as initial requests.

## Validation & Error Matrix

| Input/result | Action |
| --- | --- |
| Exact product abnormal, valid failed IDs, first retry | Exclude whole failed products, retry nonempty remainder |
| Same price failure after retry | Terminal failure |
| Code 17003212 or original overlap message, partial failure | Exclude identified products and retry remainder |
| All conflict, hours mode | Shift both endpoints by hours, at most five times |
| All conflict, custom mode | Fail with fixed-window explanation |
| Missing/foreign/non-string failure IDs | No automatic writes; show recovery explanation |
| unknown, stop or pending | No retry/split/shift |
| User stop or scope invalidated during wait | Stop before next request |

## Good / Base / Bad Cases

Base: successful first request returns one created result. Good recovery: failure identifies A, create B/C succeeds, UI still shows A's exclusion/reason. Bad response: failure omits IDs; do not guess them from message text or selected products.

## Tests Required

Run offline runner/adapter tests plus browser integration for RPC/UI changes. Assert exact long IDs, unchanged SKU prices/limits, finite retry cap, actual shifted endpoints, custom no-shift, pending persistence and stop behavior. Simulations and real-shop acceptance are separate records.

Original partial snapshots are usable: a later-page failure does not invalidate validated earlier pages in the same scope. Keep the failed count/message and allow preview/create from loaded rows after loading stops; never submit unvalidated failed-page data. Original global discount/reduction inputs permit decimals, so do not impose HTML's default integer step on them.

## Wrong vs Correct

Wrong: HTTP 502 causes automatic smaller-group retries, or a later RPC error erases exclusions. Correct: preserve pending and stop on ambiguity; preserve cumulative progress on the exception.

Region host mappings do not prove platform availability, but author-menu flags are not merchant API preconditions. Original flash.oepnRegion/European fallback controls menu rendering only. Do not add a European whitelist or require CLF before reading/creating in the personal edition. Resolve the current merchant's supported API route and keep seller/region/origin, verification and platform permissions. Actual CLF remains unknown and relevant only to reproducing author-menu visibility. Regression fixtures must cover Thai local/cross-border routing and permission denials; user screenshots of original Thai data are separate from personal real-shop acceptance. This corrects the 0.2.20 interpretation.
