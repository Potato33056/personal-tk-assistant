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

Category queries have a different contract (`a5515a6e7f731bed0e9e:1463–1550`). Stage all pages and commit the category, applied query, rows, and selection only after a complete read. On failure retain the previous applied rows and selection, retain the failed query separately, show its error, and block activity creation until successful retry or reset. Never roll back old-shop data after scope invalidation.

Keep the full-shop dataset separate from category results. Reset clears category/error/filter/selection state and restores that existing full-shop dataset without a new read. Explicit sync reads the applied query, not an unsubmitted draft category, preserves the current page (clamped to the result), and keeps only still-present, eligible selected IDs. A failed first sync page must not erase an existing same-shop dataset; later full-shop partial reads retain the existing partial-read behavior. A new category clears selection only when it commits.

Browser checks must cover a held category request, failure on a later page with no partial category rows exposed, creation blocked during/error after the query, retry/reset recovery, no-network reset, local same-category search, sync despite a different draft category, preserved page/selection, pruning missing IDs, and in-flight page invalidation. Help and preview-scope UI must not send merchant writes. Source help text is versioned reference behavior, not a fresh verification of current platform policy.

When a failed full-shop sync retains rows with `nextPage=1`, the sync retry must start a replacement dataset; they must not append page one to the retained ID set and report duplicates. Preserve later-page continuation when `nextPage>1`. Category text inputs stay editable during reads; consume only draft values actually applied by the completed request. Reset invalidates the category revision, and stale success/error/finally callbacks must not overwrite a newer task or clear its loading state.

## Source entrance and confirmation parity

The original `a5515a6e7f731bed0e9e:2439–2456` has a primary View shop activities button that opens the current merchant activity URL, and a dynamic Create activity button: whole shop, filtered all, or `(N)` selected. Do not replace this with a generic preview button or a plain link. The original already has one confirmation (`:893–1058`); keep its summary, default required title prefix, and confirm/cancel semantics. Verify actual popup navigation, all three labels, and zero writes before confirmation or after cancellation/blank prefix. Tests must follow the source controls; never retain renamed controls merely to avoid changing test locators.

Live SKU edits are local until activity creation. Source `flashSaleSkuSettings:48–75` validates overrides at creation, not at an extra Save SKU step. A present price override with an empty value stays invalid in previews and builders; it never inherits the global value. Switching price mode clears the prior number. An explicit limit-input clear means `limitTotal:0`; editing price alone must not alter a limit override or its inheritance. No new flash payload field may be inferred from an editable but unused original form field.

## Wrong vs Correct

Wrong: HTTP 502 causes automatic smaller-group retries, or a later RPC error erases exclusions. Correct: preserve pending and stop on ambiguity; preserve cumulative progress on the exception.

Region host mappings do not prove platform availability, but author-menu flags are not merchant API preconditions. Original flash.oepnRegion/European fallback controls menu rendering only. Do not add a European whitelist or require CLF before reading/creating in the personal edition. Resolve the current merchant's supported API route and keep seller/region/origin, verification and platform permissions. Actual CLF remains unknown and relevant only to reproducing author-menu visibility. Regression fixtures must cover Thai local/cross-border routing and permission denials; user screenshots of original Thai data are separate from personal real-shop acceptance. This corrects the 0.2.20 interpretation.

## 0.2.34 audit corrections

The activity consumer (`a551...:96–104`) owns only `abnormal_infos[0].overlap_promotion_list`; do not combine later abnormal records and widen exclusion. Preserve each seller promotion's ID/name/type together, including same-name distinct IDs. The source More activities action is read-only. Older caches missing detail IDs cannot have IDs invented.

Local merchants wait 5000ms between promotion batches and before known-error recovery; cross-border merchants do not add a fixed delay (`a551...:1111–1143,1223`, `d8...:247,277,286,444`). Pass the same wait dependency to the runner and recheck stop/scope after it. A new discount configuration initializes at now+300 seconds through start+7603200 seconds, formatting both instants in the verified shop timezone. Do not restore old discount dates or overwrite explicitly edited/cleared drafts during sync.

The current full audit is `research/0.2.34-project-audit.md` in the active parity task. It explicitly retains unresolved form persistence, SKU editor interactions, exclusion snapshot refresh, cache failure visibility and confirmation-time differences. Do not represent the covered fixes as complete parity.

## 0.2.35 follow-through

The six promotion groups above are implemented in `research/0.2.35-promotion-differences.md`. Save the source form whitelist only after confirmation; keep SKU overrides ephemeral and strip discount dates on save/restore. The shared SKU editor resolves inherited values directly, uses the source modes, 20-row pagination and editable rows in both single/bulk views. Do not restore the extra inheritance option or an extra Save SKU step.

For an open SKU editor, keep the selected SKU keys and table position on updates within a page. Use the original total and numbered pagination for more than 20 SKU rows. Use the source fixed action column, currency prefix and purchase-limit formatter. The bulk entrance checks the source product scope and merchant readiness separately from creation prerequisites.

Exclusion metadata updates preserve membership/time and untouched category records. Serialize exclude/restore/refresh through one worker queue. A refresh rereads current membership before writing so a restored item cannot resurrect. UI hydration must overlay storage events received while its read was in flight; do not follow a late RPC with a stale manual set/delete. Drop old-scope reads before registering a watcher.

Snapshot saves propagate failure and await persistence. A saved partial snapshot remains usable after later-page failure, including after reopening. Cold save failure leaves rows readable and creation unavailable as in the original; a failed background check/update of a complete saved snapshot retains the prior usable snapshot and reports the failure. Filter reset during a full-shop read does not cancel it. Scope invalidation still wins over every save/read callback.

Flash custom windows are created once at confirmed task start. Hours windows sample the clock at each outer activity's first batch after inter-batch waits. Discount confirmation writes its resolved dates back into the form/summary and resolves again immediately before each batch without a second confirmation. Progress uses the actual current request; only the original four flash record categories truncate display to their last 50 entries. Counts and execution targets remain complete; discount/unknown records have no invented display cap.

## Activity configuration controls

Use the original button-style radio groups for timeType/mode and original units, low-price tag, examples and limits layout (`a551...:1898–2188`). Keep Taste styling. Capture drafts on input, not only blur/change, and preserve a focused same-view configuration field across async redraws. Hidden controls are disabled without discarding their values. Group preferences are already loaded before app boot; the original group loading flag means preference readiness, and its busy flag means creation, not merchant-list reading. Do not block local group edits merely because products are loading.

Original Arco InputNumber (`160cf...:116–123,187–194,235–250`) uses step only for increments. Manual decimals have no step-grid constraint; only explicit precision rounds. Normalize current value before stepping (typed 0.1 with min0.2 and step0.1 increases to0.3); clamp/round on blur/Enter. Empty first step initializes at zero or positive min. Mouse down acts immediately, holds repeat at1000ms then200ms, release/leave stops, and min/max disable the matching arrow. Keep current numeric draft/focus while pages arrive. Fractional extension counts follow the actual original loop/total; do not impose a personal integer check or round the total. Fractional hours follow the original millisecond additions before converting each endpoint to Unix seconds.

## Screenshot and control review (0.2.38)

Use source fixed columns 300/100/180/auto/220 (120 excluded), images60 and two-line titles. One auto activity column absorbs extra width; specifying every column width causes browser redistribution on wide screens. Virtual spacers and actual row heights must agree, including long Thai titles and IDs. Test real-shaped high inventory, currency ranges and multiple activities at several widths and deep scroll offsets. A first activity tag plus a total-count link is the source display; show all names/IDs/types in the original read-only detail dialog, not all tags in the row. Preserve the source SKU customized indicator.

Restore inline searchable/changeOnSelect/clearable category selection and only the two multiple activity-exclusion options. Category selection is disabled during category loading or creation; exclusion selection during candidate loading or creation. Query/reset preserve the excluded view; excluded count is not query-filtered, excluded data is not paginated, and restore-all switches to available. Remove extra visible field labels and complete-read status while retaining accessible names/status.

Creation progress is the source inline status bar, not a running modal, floating panel or extra confirmation. Keep configuration editable but candidate actions disabled. Keep the original final result modal and refresh immediately on completion; rebind a completed same-shop task when replacing the candidate state, never across shop invalidation. Read the latest saved group size after confirmation and before chunking. SKU numeric inputs have explicit price precision2/limit precision0, currency/%OFF units and hide controls; batch-empty means unchanged. Sort only the original product numeric range field: missing values do not justify inventing a SKU/formatted-price fallback.

Full-shop and category reads have independent source revisions. Query remains usable during a full read; category reads can finish before the first full-page identity response, verifying their own actual merchant scope through the adapter. Keep the live full handle in the category view, invalidate old full callbacks when a replacement starts, and let reset restore that handle without another request. Failed category queries displaying full data inherit full loading; late full data cannot replace an applied category. Refresh the handle's own full snapshot after background completion so reset cannot restore older A after B succeeded. Category creation completion starts both a fresh full read and an active category read. Test held page1/page2/category, failure/reset, A→B and exact unique final IDs, with no real writes.

## Approved promotion workspace (0.2.44)

Use the approved promotion layout with the common light commerce palette. The shop activities button lives in the page heading. The candidate tabs and list actions precede the filter form, and group-size Save remains inside the activity form after the limits. Flash list tabs and pagination are gated during a full-shop read or creation. The advantages notice lives in the existing help dialog and uses the original persistent dismissal key. Official requirements remain visible after dismissal.

Use the same height for mounted rows, scroll offsets and virtual spacers. Flash uses 60px and discount uses 84px. Verify rows with multiple activities on touch screens and the configured SKU indicator at desktop column widths.
