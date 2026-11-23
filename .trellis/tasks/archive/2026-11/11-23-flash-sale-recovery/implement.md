# Execution

- [x] Read README, AGENTS, product notes and original modules.
- [x] Record requirements, boundary and evidence.
- [x] Implement/unit test recovery runner with Trellis implement agent.
- [x] Normalize adapter responses and connect runner/results to app.
- [x] Extend isolated browser checks for exclusions and delay/custom behavior.
- [x] Build, offline test, browser test and Trellis review.
- [x] Update version/docs and learned specs; record simulation vs real acceptance.
- [x] Commit selected changes, record journal and archive task.

Validation: npm run build, npm test, npm run test:browser. Reuse local browser tooling. No real shop session is supplied; record as not exercised. Rollback: revert selected source/docs commit. Pending key format remains unchanged.

## Progress

2026-11-23: Initial build and 118 offline assertions passed. Trellis review found retry-RPC exceptions dropped exclusion/delay history; runner now attaches flashSaleRecovery to the original error and app preserves it. Added a regression covering price exclusion, delay, then ambiguous RPC failure. Browser dependency was absent; installed Playwright Core without lifecycle scripts or persistent dependency changes. Browser suite running against isolated fixtures.

Final validation: build 0.2.20 passed; 120 offline tests passed (0 failed/skipped); both browser suites passed. Recovery browser scenarios: price 3→2 products/2 requests, partial overlap 3→2/2, full overlap 3→3/2 with 2-hour shift and actual-time naming, custom 3/1 and no shift, exclusion→502 3→2/2 and persistent pending marker. First browser run had a text-locator mismatch on a result cell with details; corrected assertion and reran full suite. Final review also fixed RPC exception request-count display and synchronized delayed activity names with actual store-time windows; offline and page integration rerun. Screenshots for exclusion and delay reviewed. Real shop login false, external requests zero; actual shop acceptance and CLF payloads remain explicitly pending.

Work committed as 83fd9ac on codex/flash-sale-recovery; local tag v0.2.20. Existing AGENTS/.gitattributes and Trellis bootstrap changes remain outside this task's commits. Journal and archive follow this work commit.
