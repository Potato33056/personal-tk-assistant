# Large-data loading and history performance

## Scope

Product management, opportunities, promotions, local collection records, AI history and the product workbench. Technical optimizations preserve the original business requests, defaults and valid partial-result behavior.

## Contracts

- Product read concurrency remains two, promotions remain serial 1000-item pages. Priority scheduling changes order and deduplicates identical in-flight reads; it does not invent API filters, bypass challenges or retry denied/unknown mutations.
- Read identity includes actual API origin, seller/region, page epoch, route/document and normalized filters/date range where relevant. A late response cannot populate another shop, date range or query. Expiring a consumer must not authorize a paid/write retry.
- Preserve stable source offsets for unloaded target pages. Never slice a compact partial array and present those records as an unloaded remote page. Local filtered/sorted counts and full-store totals remain distinct until completeness is established.
- Missing metrics are unknown. Visible-first metrics and subsequent whole-store metrics must share range/scope guards; neither partial statistics nor cache count equality proves freshness.
- Store product pages independently from generation metadata. Compare generation within each update transaction. Complete means all expected pages and unique IDs are present and counts agree. Migration preserves valid old rows and durable pending/receipt records.
- Normal collection/history browsing uses indexed bounded pages and compact summaries, not getAll plus slicing of bitmap-heavy tasks. Full export/sync and explicit individual action reads retain their original target scope and actual full record.
- AI task locks and unknown-result behavior survive summary indexing/migration. A history read may label an abandoned task for review but never turn it into a completed result or re-send it.
- Batch expensive derivations/paints and reuse unchanged results. Keep focused controls, selection ranges and pressed targets mounted while responses arrive. Query changes clear stale eligibility and reject late paints.
- Keep request progress and outcome counts separate: processed is not succeeded, submitted is not published, cached is not freshly verified.

## Validation

Use deterministic 1k/5k/10k fixtures. Record first usable data, full completion, actual request and paint counts, page writes, UTF-8 payload bytes and full-record reads. Assert bounded work as dataset size grows; timings are fixture measurements, not real-shop guarantees. Cover old database migration, cross-tab task locks, late scope/date/query results, sparse target pages, partial failures and real pointer interactions in an installed MV3 fixture. Real network/paid/merchant acceptance is recorded separately.

## Indexed loading scenario

### 1. Scope / Trigger

Changing cache generations and splitting heavy histories requires explicit data and asynchronous response contracts.

### 2. Signatures

- `createReadScheduler({concurrency:2}).run(key, read, {scope,priority})`; `cancelScope(scope, reason, predicate)`.
- `getCachedProducts(context,{pages,generation})`, `prepareProductCache(data,force,prepared)`, `saveProductPages(context,generation,pages)`.
- `readCollectionPage(scope,{platform,keyword,page,pageSize})`; collection DB v2 maintains platform/time/status/sync/source indexes.
- `loadAiHistoryPage(legacyTasks,{kind,query,status,limit:8,offset:0})`; AI DB v2 maintains full tasks and compact summaries.

### 3. Contracts

Cache pages are keyed by scoped identity, generation and source page. Metadata carries total, pageSize, loadedPages, inheritedPages and snapshotAt. Inherited rows remain visibly cached until freshly read. AI history returns `{tasks,total,imageCount,hasMore,offset,limit}`; stable initial reads materialize eight full tasks, while one concurrent-change retry can materialize up to sixteen. Increasing the UI limit rereads the expanded visible range. No credentials are added to either database.

### 4. Validation & Error Matrix

| Condition | Required behavior |
| --- | --- |
| Generation changed before page write | Reject stale write in the transaction |
| Scope/date/document changed | Ignore old result and invalidate old eligibility |
| Active read cancelled | Keep its physical slot until settlement/timeout |
| Missing metric | Render unknown, never numeric zero |
| AI lock/status changed during history read | Recheck locks; at most one bounded retry; do not persist status from the reader |
| Revalidation fails | Retain explicitly cached view and truthful incomplete progress |

### 5. Good / Base / Bad Cases

Good: target source page receives priority and retains its original offsets. Base: current page appears while the rest loads. Bad: compact partial rows are presented as a different remote page, or equal counts are treated as proof of unchanged contents.

### 6. Tests Required

`core-data-pipeline.test.mjs` asserts deduplication, two physical slots and cancelled-key replacement. `core-data-performance-smoke.mjs` asserts 1k/5k/10k cold/warm/partial reads, target offsets, late-date rejection and generation guards. `core-local-data-smoke.mjs` asserts v1 migrations, 20 collection cursors, eight full AI reads, no heavy getAll on normal browsing and scope isolation. `ai-history-race-smoke.mjs` asserts live lock/status changes and no reader writes.

### 7. Wrong vs Correct

Wrong: `const all = await tasks.getAll(); return all.slice(0,8)` or `if (oldTotal === newTotal) markFresh()`.

Correct: query indexed summaries and read only visible full records. With an unchanged total, retain a complete cached snapshot until every fresh source page is validated. A partial cache may switch earlier to a larger current-read dataset; changed totals switch to the current-read dataset. Incomplete progress stays explicit.
