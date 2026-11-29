# Integration design
Use child designs for authoritative subsystem contracts. Branch codex/workbench-core-optimization; one checkout, explicit agent file ownership.
Original source: ab7f9d6c74140ff0945e uses two-slot product reads, 0–500ms staggering and saves every ten pages; d1730740928a73a92bf3 defines constants. 16e2feb26a2bad9f7b15 uses memoized virtual tables; e0fe2b8177790d47c7e5 loads independent full metrics; e75b75729e4ed3ab0f66 and flashSaleProductCacheDB use serial 1000-item promotion pages.
Keep business request shapes. Cache count equality is insufficient freshness evidence; retain usable snapshots while actual bounded background revalidation occurs. No new business gates.
Database migrations must be atomic and retain old pending intents/approvals/receipts. New verification actions explicitly rebind a document only after real account/source/challenge checks. No production fixture rows.
