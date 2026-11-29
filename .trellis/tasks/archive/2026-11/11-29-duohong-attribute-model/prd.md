# Recognize Duohong models from purchase attributes

## Goal

Infer one model from the current native purchase attributes, verify it against the same factory catalogue, and show the guarded save confirmation without manual entry.

## Requirements

- Use purchased attributes from the current V6 child order. Accept no model from the extension caller.
- Require one identifiable variant and one exact enabled catalogue entry. Preserve explicit device suffixes.
- Keep the existing save confirmation, receipt and readback checks. Leave push and gallery search out of scope.

## Acceptance Criteria

- A single recognition action opens the confirmation with the source spec, model and code diff, with zero writes during preparation.
- A bare or ambiguous model or an unavailable catalogue item issues no approval.
