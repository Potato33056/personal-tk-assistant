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

## 0.2.34 whole-project audit

Review all 14 navigation entries and the injected page tools against their owning v3.2.2 modules. Separate confirmed divergence, acknowledged implementation gaps, authorized adaptations (Taste, own AI, deferred author accounts), and missing live evidence. Correct source-backed defaults, control types, numeric input restrictions and read-only details without introducing replacement business flows. Disabled pending controls must not display fabricated statistics or pretend a cloud setting was read. Keep the prior live opportunity/merchant-read evidence independent of every new fixture result.

Promotion fixes restore local-store batch pacing, fresh discount dates and the original first abnormal-info activity owner. Product image previews reuse the recovered clear-image algorithm while preserving raw signature suffixes. AI creative controls are source-owned; restore the missing optional product category and use the original code-point description validation. Public resources may open recovered public URLs; health, remote rankings, source updates and unsupported AI workflows remain explicitly pending.

## 0.2.35 confirmed promotion differences

Restore source-confirmed form preferences on confirmation, excluding SKU overrides and discount dates. Unify single/bulk SKU editing with source effective values, modes and 20-row paging. Serialize exclusion changes in the background so refresh cannot resurrect a concurrently restored product; keep exclusion time while refreshing present products and subscribe other panels to the same scoped storage. Observe snapshot persistence failures, preserve readable/partial data, and use the original saved-snapshot readiness for creation. Reset filters during a full-shop read must leave that read running. Compute flash timelines after confirmation, with a fresh clock per hours round, and normalize discount dates before summarizing them. No extra confirmation, author account, live write or guessed API fields.

## 0.2.36 activity configuration

Match the original radio-button groups, field units/prefixes, low-price tag, required indicators and existing example/help text within Taste. Capture valid/empty configuration drafts on input and preserve focus during asynchronous list redraws. Original InputNumber step controls increment from the current value; step is not a manual-input divisibility constraint. Only explicit precision rounds a field. Keep hidden values while disabling hidden inputs, and keep independent group-save behavior. Compare fractional hours/extensions with the actual recovered runner; do not add an integer restriction absent from its owner.

## 0.2.38 screenshot and promotion parity

Use the screenshot to reproduce stretched fixed columns and variable row heights. Restore the source table's 300/100/180/auto/220 column allocation (120 for excluded actions), 60px images, two-line titles and matching virtual row height. Restore the original inline searchable category selection, two-option multiple activity exclusion, full excluded count/list, view-preserving queries and restore-all transition. Replace the blocking progress dialog with the source inline status bar and enforce the source busy controls; refresh after creation without requiring a dialog close. Match SKU precision and units and read the saved group size after confirmation. Source-owned missing numeric price values remain a documented source limitation; do not invent SKU fallback sorting. Keep Taste, existing scope/uncertain-write protections, own AI and separate real/fixture evidence.

## 0.2.39 dialog layout

Use the approved ecommerce gallery for the visual hierarchy. Keep source-backed fields and actions attached to their existing handlers. In the extension app, use a modal layout with header, scrollable body, and optional footer. Plugin dialogs on merchant and ERP pages use their own scoped stylesheet. Keep host-page controls outside those styles. In promotions, show the list and configuration side by side when both fit. Keep the candidate table's virtual row geometry and provide local horizontal scrolling when needed. The SKU editor uses a batch sidebar, a scrollable table and a persistent pagination/action footer. Check narrow and wide layouts against fixtures and record real-shop evidence separately.

## 0.2.40 workspace layout

Apply the approved commerce palette to the main shell, catalog and opportunity tables, AI workspaces, configuration, and secondary navigation views. Keep the current region and store status visible in the page heading. Preserve existing inputs, fieldsets, actions, accessibility names and persistence. Limit wide table overflow to the table region, to preserve action reachability and modal alignment. Derive the catalog's CSS row heights and virtual-window arithmetic from the same values and measure desktop and touch rows against browser fixtures.

## 0.2.41 responsive layout

Adapt the navigation to the panel viewport and the form layouts to the actual workspace widths. Keep the merchant drawer width nondecreasing when the host window grows. On narrow panels, preserve access to trailing table actions by reducing the frozen area and keeping horizontal overflow inside each table. Test short landscape slots separately from tall phone widths so that reachable controls and scroll regions are verified.

## 0.2.42 wide promotion layout

Use the available block size for long candidate lists in the wide promotion pane. Keep pagination outside the inner table scroll region. Short lists retain their natural height. Allocate the extra column width to product information and give activity and action columns bounded widths. Check the 2304px embedded app width represented by the 2560px merchant viewport.
