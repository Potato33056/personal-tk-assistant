# Design and change boundary

Current gap: adapter returns explicit business failures, while app submits each planned group once. Implement recovery in a separate task runner beside the flash model; keep merchant identity, HTTP decoding, pending markers and storage locks in the existing adapter/background.

- `src/flash-sale-task.js`: async batch recovery with injected create/stop/progress/wait callbacks. Returns one terminal result per planned group, plus attempt history, exclusions, actual start/end and delay count. Price exclusion uses original isRetry limit; conflict exclusion must make progress; full conflict shifts at most five times and only in hours mode.
- `src/flash-sale-adapter.js`: normalize platform failure fields once; preserve exact failed IDs/details. Unknown HTTP/network results remain unknown. No guessed transient classification.
- `src/app.js`: snapshot settings at preview, disclose automatic behavior before confirmation, render exclusions and shifted store-time windows. Every attempt uses existing platform method and pending lifecycle.
- Build/manifest include runner. Tests cover state transitions, response shapes and browser path through extension RPC/storage.
- Notes contain source evidence and separate simulation/real-shop tables; version advances to 0.2.20 after validation.

No CSS changes or author service calls. European fallback remains based on country plus local identity, equivalent to OM_ALL_REGIONS. Dynamic-region gaps remain documented. Scope/stop guards execute before every retry.

## Evidence

`../tk-aurora-analysis/modules/d8a6edb4a296381631ba.js:226-295`: price and overlap recovery. Lines 376-420 split unknown transient outcomes; deferred under existing 0.2.19 pending contract. `constantRegion__chance__kYXlZ.js:8-10`, `ProductOpportunityModal__chance__5yFRY.js:417-422`: independent menu fallback. `userInfo__background__9fn2w.js:35-45,88-96`, `mycrypto__chance__gmEeH.js:103-116`: CLF retrieval/cache without actual values.
