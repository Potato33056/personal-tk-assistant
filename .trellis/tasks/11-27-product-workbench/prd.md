# Product workbench integration
Approved by the user after the V2 previews; "开始吧，注意规范文档" authorizes implementation of the agreed scope.

## Requirements
- Add a 商品工作台 group alongside 核心功能 and 店铺管理, with 采集改品, 上架管理, 任务记录.
- Implement the V2 copy and existing light commerce layout inside the extension. Details/settings/confirmations stay internal.
- Deliver collect_edit, collect and edit flows; SHEIN MX funda selection by visible sales with phone-case/material checks; reuse existing source collector plugin.
- Port own-AI analysis/copy, 103-reference matching, same-name SKU application, source-image insertion and save/reopen verification.
- Publishing uses explicit authorized ERP shop, content-bound ten-minute single-use confirmation, genuine receipt reading, and unknown-outcome recovery without automatic re-submission.
- Use an independent durable store and restart-safe queue; no Python service or separate execution extension in ordinary operation.
- Preserve original modules, own AI credentials, shop/account isolation and unrelated workspace changes.
- Existing workbench Python rules are the source for this added module; TK Aurora remains the source for existing modules.
- Export/import is explicit and schema checked. Never promote imported proof to a fresh live verification.
- Only offline fixtures and isolated MV3 tests are authorized during development; real supplier collection, paid AI, ERP writes and publishing remain separately accepted.

## Acceptance
All three pages and dialogs operate on real persistent empty-by-default state, no preview data in production.
Collection waits for observed start/result and checks source IDs before claim; no foreground tab activation.
Save verification and publishing states remain distinct and uncertain mutations are durable.
Meaningful offline recovery/security tests, built extension browser checks, full existing regression, build and package verification pass.
Document source evidence, changes, simulated checks and outstanding real acceptance. Build/package/commit/push after checks.
