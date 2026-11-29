# Core design
Use a scoped two-slot priority read scheduler keyed by origin/region/seller/epoch and normalized request. Promote visible pages, dedupe in-flight reads and abandon stale results; no aggressive verification retries.
Product pages require stable source offsets: an unloaded page jump must not slice the compact loaded array and show wrong products. Filter/sort partial-data meaning stays explicit, exports and batch targets retain original semantics.
Cache pages are independent records with metadata generations checked inside write transactions; migrate old snapshots without losing valid rows. Retain snapshots during real background freshness reads and label snapshot time.
Metrics use supported product_ids for visible IDs and original full-store pagination; every progressive result binds date/store/serial. Document extra visible-priority requests rather than claiming unmeasured request reduction.
Memoize rows on dataset/filter/sort/metric revisions; batch refreshes without replacing active controls. Promotions stay serial and opportunities server-paged. New source modules must be reported to parent for WAR/build integration.
