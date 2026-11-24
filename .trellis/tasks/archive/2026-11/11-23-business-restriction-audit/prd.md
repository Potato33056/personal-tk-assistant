# Audit unintended business restrictions

## Goal

Audit implemented business gates against TK Aurora v3.2.2 and remove all confirmed personal-only restrictions without new features or unrelated operations.

## Requirements

- Audit all implemented UI and adapter restrictions against recovered TK Aurora v3.2.2, with special attention to author UI flags misused as platform gates, personal caps, defaults, selections, page prerequisites and pending messages.
- Fix every confirmed analogous personal-only restriction found in the audit. Keep original business validation, platform login/verification/permissions and shop isolation; keep author-account integration deferred.
- Do not enable unfinished functions, invent protocols/region values, redesign Taste, add features or perform live merchant writes.
- Record original evidence for each retained or removed gate, run checks appropriate to actual changes, deliver latest package and commit/push authorized maintenance updates.

## Acceptance Criteria

- [x] All 19 source JS files and business-field schema restrictions triaged; implemented restriction groups have source evidence or a concrete correction.
- [x] Confirmed mismatches fixed and regression-tested without removing legitimate platform/protocol controls.
- [x] Build, offline and affected browser simulations pass; simulated versus real acceptance remains explicit.
- [x] Updated package matches dist; task evidence and code committed/pushed.

## Notes

- User explicitly requested comprehensive correction of analogous mistakes and no unnecessary operations. This authorizes the audit and fixes; generic planning approval boilerplate does not add a further confirmation gate.
