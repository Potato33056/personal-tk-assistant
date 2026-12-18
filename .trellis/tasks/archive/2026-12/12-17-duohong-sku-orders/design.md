# Technical boundary

Read notes/duohong-order-v6-verification.md, the relevant .trellis/spec/frontend files and notes/ui-* before changing UI. Old duohong-workspace/list-view only generates visual drafts and supports a narrow model-only confirmation. Preserve it as an accessible legacy tool. New default order view reuses the native page and client, original model recognizer, restricted thumbnails, and existing styles. Only SKU ID is the classifier. Do not synthesize production codes, endpoints or production success. Store claims before transport. Use isolated mock adapters only outside production. Validate real native writes exclusively against exact verified DOM evidence. Keep legacy receipts and refuse when unavailable.

- src/duohong-sku.js and duohong-sku-data.js provide the validated immutable pricing dictionary and deterministic match/order rules.
- src/duohong-desk-view.js and duohong-desk.css implement the approved responsive view. Retain ids as strings. Render untrusted text escaped.
- src/duohong-desk.js and order workflow modules own scope, fresh reads, opt-in automation, single-page editor state, selection, summary, and verification records. Integrate via workbench-orders; no site permissions added.
- Transport boundary uses request(action, payload) with connection bound to our native page. Distinguish verified, unsent, rejected and unknown. Never send live orders during testing.
- Rollback by restoring the old mount; never clear receipts, other branches or existing work.
