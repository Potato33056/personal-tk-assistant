# Journal - Potato33056 (Part 1)

> AI development session journal
> Started: 2026-11-23

---



## Session 1: v0.2.20 flash sale recovery
<!-- trellis-session: v=2 fp=b165b56dedb3693c -->

**Date**: 2026-11-23
**Task**: v0.2.20 flash sale recovery
**Branch**: `codex/flash-sale-recovery`

### Summary

Audited static versus dynamic region gates; implemented source-backed price exclusion and overlap recovery while retaining unknown-outcome pending stop.

### Main Changes

- Retained Taste, feature entries and deferred author authentication; actual CLF values remain missing.
- Preserved exclusion history on retry RPC exceptions and synchronized delayed activity names with actual shop-time windows.

### Git Commits

| Hash | Message |
|------|---------|
| `83fd9ac` | feat: recover explicit flash sale price and activity conflicts |

### Testing

- [OK] Build v0.2.20; 120 offline tests; both browser suites and final page-integration rerun passed. Real network requests: 0; real shop login: false.

### Status

[OK] **Completed**

### Next Steps

- Obtain legitimate region CLF evidence; separately accept candidate data, price failures and overlap outcomes in the users real shop. Unknown-outcome batch splitting remains deferred.


## Session 2: v0.2.20 package and GitHub publication
<!-- trellis-session: v=2 fp=e34b4d32845f3430 -->

**Date**: 2026-11-23
**Task**: v0.2.20 package and GitHub publication
**Branch**: `codex/flash-sale-recovery`

### Summary

Rebuilt and published the latest v0.2.20 update ZIP; pushed main, codex/flash-sale-recovery and v0.2.20 tag to GitHub.

### Main Changes

- Connected local and GitHub histories after confirming their v0.2.19 tree hashes were identical; no force push and existing workspace changes preserved.

### Git Commits

| Hash | Message |
|------|---------|
| `78ebbf6` | chore: connect matching v0.2.19 repository histories |
| `83fd9ac` | feat: recover explicit flash sale price and activity conflicts |

### Testing

- [OK] Build passed; all 25 ZIP files match dist exactly; manifest version 0.2.20; package SHA256 128646fcce8d0a0c210f8a47426d824efed511fa5f0ea8ffc8fdfed0d24f807f.

### Status

[OK] **Completed**

### Next Steps

- Use TK-assistant-latest.zip with the update helper and reload the browser extension; real-shop acceptance remains pending.
