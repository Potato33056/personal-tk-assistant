# Workbench flow optimization
## Scope
Deliver the eight workbench recommendations approved by the user, preserving V2/Taste layout and original collection/edit/save/publication rules.
## Requirements
- Durable waiting_verification state with exact owned tab/site/source/account, manual open and continue actions, safe explicit document rebinding after challenge navigation. Human wait is separate from collector deadlines; sent intents reconcile query-only.
- Actionable skip/review/permission/verification/known failure/unknown categories. Pause shared login/scope problems, isolate item-specific issues and retain successes.
- Discovery/source/collect/box/analysis/copy/template/fill/save-reopen progress with source ID, stage elapsed time and distinct processed/succeeded/review/skipped counts.
- Selected-issue retry only; retain successful results, consumed budget and call audit. Unknown paid/write requests never replay.
- Discovery scanned/eligible/duplicate/skipped progress before all candidates finish.
- Internal original/new copy, supported models/evidence and explicit save mismatch fields. Manual copy is never silently regenerated.
- Bounded list/history summaries, lazy detail/events/catalog and revision-aware polling; no full heavy state every 2.5s.
- Explain compatible AI reuse/invalidation and next call implications, bound to source/image hashes/model/protocol/rules/catalog.
## Acceptance
Restart/migration and real engine+executor tests cover challenge reload/redirect, wrong source/account, pending request preservation, selected retries and budgets. 10k summaries stay bounded, UI works at desktop/tablet/390px with pointer/focus retained; installed MV3 fixtures required. No external business actions.
## Dependencies
Backend/UI share design.md. Parent owns app/manifest/build/version/docs/release.
