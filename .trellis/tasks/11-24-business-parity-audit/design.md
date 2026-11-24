# Business parity design

Use the recovered v3.2.2 source as the reference for business data and control flow. Merchant requests use the current seller, region and tab. The existing Taste component styles remain the presentation layer.

Promotion candidates share the original search endpoint and seller-scoped exclusions. Category requests have an independent candidate load. Flash sale and product discount have separate group defaults, form validation, write endpoints, payloads and batch result handling. The shared merchant write lock and pending record cover ambiguous writes of either promotion kind.

Public currency requests use the original CDN path with credentials omitted. The original 1688 URL embeds the inventory surface. Browser fixtures intercept both sources.

The source audit records remaining implementation gaps and third-party dependencies by module. A successful fixture verifies its covered behavior. The user screenshot independently verifies release 0.2.23 candidate reading for a Thai merchant.
