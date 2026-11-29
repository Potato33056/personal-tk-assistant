# Read-only Duohong order workbench

## Goal

Implement verified V6 order reading, real pagination and matching preview only, with independent account scope and no remote writes.

## Requirements

- Add the approved pane as a fourth Product Workbench view. Read the authenticated Duohong V6 order page, support previous/next native pagination, and preview native production codes alongside purchase attributes.
- Leave a placeholder gallery entry. Exclude saving, SKU memory, order pushes, scheduled processing, and paid AI.
- Bind results to the actual tab, document, company and account. Preserve long IDs as strings and exclude buyer details. Do not guess private endpoints or read unobserved fields.

## Acceptance Criteria

- [ ] Installed extension fixture pages the actual fixture DOM, renders multiple order lines, and opens the preview without any business write.
- [ ] Late/cross-scope requests do not mix records. Distinguish login, empty, pagination and parsing failures.
- [ ] Update user documentation and the executable contract. Build and tests pass.

## Notes

- User explicitly approved the layout and this implementation slice in chat. The P0 notes record live observations and outstanding write receipts.
