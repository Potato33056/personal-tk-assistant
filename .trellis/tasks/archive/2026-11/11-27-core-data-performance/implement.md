# Implementation
1. Verify request/cache/render contracts; add scheduler ordering/dedupe/cancellation tests.
2. Migrate cache to page records; test old snapshots, late generations and partial failures.
3. Integrate target-page priority, progressive metrics and memoized/batched UI.
4. Apply safe read dedupe/refresh reductions to opportunity/promotions without changing business defaults.
5. Add 1k/5k/10k benchmark fixtures and real interaction assertions; run relevant regressions.
6. Report resources/files to parent; no version bump, commits or live operations.
