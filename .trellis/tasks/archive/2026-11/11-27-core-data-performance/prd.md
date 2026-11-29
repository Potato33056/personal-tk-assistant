# Core large-data performance
## Requirements
- Prioritize visible product pages and target-page navigation ahead of full-store background reads.
- Load visible metrics first and full-store metrics progressively; missing metrics stay unknown and global filtering/statistics reflect completeness.
- Preserve source-backed two-slot product reads, original request shapes and user page-size choices. Dedupe exact in-flight scope/query; scope changes and verification/denial cancel or abandon the right group.
- Reuse derived rows and batch UI paints; do not map/sort/filter/render the growing full store after every two pages. Preserve active inputs/pointer targets.
- Transactional per-page cache updates with safe v1 migration/generation guards. Retain usable old cache and show snapshot freshness; same total does not prove fresh content.
- Promotions retain serial 1000-item pages and valid partial-row eligibility. Opportunities retain real server paging, types/query/export semantics.
- Parent audits collections/AI histories; optimize only demonstrated repeated/full reads, retain already bounded behavior.
## Acceptance
1k/5k/10k fixtures measure first usable rows, complete reads, requests, paints and writes; visible target-page priority while background is pending; old account/date/filter results cannot commit. No invented API filters, false zero metrics, false full-store labels or added business gates. Full existing regression passes; no real shop/paid actions.
## Dependencies
Independent of workbench implementation. Core agent owns app.js, product-cache/adapter/platform/background and new core helpers/tests; parent owns manifest/build and other histories. Preserve workbench mounts/contracts.
