# Business parity design

Use the recovered v3.2.2 source as the reference for business data and control flow. Merchant requests use the current seller, region and tab. The existing Taste component styles remain the presentation layer.

Promotion candidates share the original search endpoint and seller-scoped exclusions. Category requests have an independent candidate load. Flash sale and product discount have separate group defaults, form validation, write endpoints, payloads and batch result handling. The shared merchant write lock and pending record cover ambiguous writes of either promotion kind.

Public currency requests use the original CDN path with credentials omitted. The original 1688 URL embeds the inventory surface. Browser fixtures intercept both sources.

The source audit records remaining implementation gaps and third-party dependencies by module. A successful fixture verifies its covered behavior. The user screenshot independently verifies release 0.2.23 candidate reading for a Thai merchant.

## 0.2.32 flash-sale workspace

Keep the existing Taste controls and the recorded 0.2.31 opportunity acceptance checkpoint. Align flash-sale query/sync behavior with `a5515a6e7f731bed0e9e:1463–1550`: stage a category dataset until every page succeeds, then commit query/rows/selection together. On category failure retain the previous applied rows and selection, show the failed query, and block creation until successful retry or reset. Shop invalidation always clears both staged and committed data.

Keep the full-shop dataset available while viewing a category so reset returns to it without requesting it again. Explicit sync reloads the applied category or whole shop, preserves the current page and still-valid selected IDs, and refreshes activity flags. Preserve useful full-shop partial reads. Add the source-backed sync/help entrances and clearly state whether preview targets selected products, all filtered products, or the full shop. Do not change write endpoints or unknown-result recovery, add author accounts, or perform live writes.

## 0.2.33 original flash entrances

Match the source and supplied screenshot's actual controls, not renamed substitutes. Restore a primary View shop activities button opening the current merchant's original activity URL in a new tab, and the dynamic whole-shop / filtered-all / selected-count Create flash sale activity button. Its existing source-owned confirmation remains, with source summary fields and a populated, required title prefix. Keep selection/exclusion scope identical regardless of the visible excluded tab. Remove the redundant reload action, permanent invented scope heading and added SKU-count column; use source Query, Save and SKU settings labels. Keep Taste styling, current identity boundaries, unknown-result handling and actual payload contracts; enabling the source customer-limit input must not invent a field absent from the flash payload.
