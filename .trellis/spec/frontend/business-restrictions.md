# Business Preconditions

## Internal use across the project

Follow the [internal-use rules](../../../CONTRIBUTING.md#internal-use) in the extension, product workbench, operations website and service. Add a blocking check only for a concrete failure. Keep optional data optional and allow scoped partial reads and exports. Continue independent rows after an isolated failure. Report failures together, retain unresolved writes and check receipts before retrying. Preserve authorization, account and shop scope, financial accuracy and explicit confirmation of irreversible or live actions. Avoid speculative roles, quota gates and duplicate prompts. Document approved local rules separately from verified original behavior and live acceptance.

## Scope / Trigger

Apply to any new disabled control, early return, throw, region/type list, size/count cap or data-read prerequisite in implemented workflows.

## Signatures

`buildOpportunityListRequest(options, config)` accepts optional config and positive integer pageSize; type.extraGet is a source-backed optional override. `readMerchantIdentity` needs successful response plus actual shop seller_id/region/local identity, not author merchant-binding metadata. Official editor intents accept either /product/edit/id or /product/local/edit/id for the same origin/product, with unchanged seller checks and lifetime.

## Contracts

Source menu visibility and UI option lists are not automatically API authorization/validation. Preserve the original owner's semantics, including optional/null fields. No invented region/type values are necessary to send an original base request. Validated current-scope partial product pages may be used after loading stops; keep error/count visibility and exclude failed-page data. Own AI Images forwards positive count once and dimensions stay service-defined. The direct Gemini adapter accepts one image per request; source named workflows translate their visible count into explicit sequential one-image requests, preserve per-product references and stop on unknown outcomes. Do not invent a Gemini quantity parameter. Known model-list protocols follow cursors, not a personal page cap.

## Validation & Error Matrix

| Condition | Outcome |
| --- | --- |
| Optional opportunity config absent/unmatched | Original base body |
| Later flash page fails | Retain usable validated rows/error, allow exact loaded selection |
| Field permits decimals in original InputNumber | No accidental HTML step1 |
| Same-shop/product local edit route redirect | Accept; still check tab, origin, seller and one-shot intent |
| Readonly/audit/special-product/schema failure from original | Reject as original |
| Shop switch, platform denial/verification, unknown write | Keep existing scope/permission/pending controls |
| No implemented workflow or author-service dependency | Keep honest pending state; do not generic-enable it |

## Good / Base / Bad Cases

Base: unchanged standard request. Good: compare optional config/body against isolated original function, or prove that a selected validated row survives a later-page failure. Bad: require a menu flag or complete-store count because evidence is missing, then write tests that merely assert the new arbitrary block.

## Tests Required

Every removed gate needs an observable previously-blocked valid case, and affected shop/permission guards must retain negative checks. Prefer original-function comparisons for request/schema semantics. All real-network/paid/merchant acceptance remains separate from mocks.

## Wrong vs Correct

Wrong: remove all limits because some were personal additions. Correct: source-check each owner; retain original group10..2000, discount1..89, SKU integer limits, two-minute native editor lifecycle and original title/schema restrictions. Complete audit evidence is in the archived business-restriction-audit task.
