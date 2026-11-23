# Boundary and evidence

Original `ProductOpportunityModal__chance__5yFRY.js:422,1202` uses flash.oepnRegion/European fallback only to render menu items. `modules/a5515a6e7f731bed0e9e.js:215-247` fetches promotion products; `tiktokApi__background__cp2NQ.js:888-988` validates shop scope then calls the merchant endpoint without that feature gate; create follows the same merchant checks at 991 onward. `constantRegion__chance__kYXlZ.js:12-44` maps LOCAL-TH and cross-border routing.

Incorrect personal behavior lives in `src/flash-sale-adapter.js` readFlashSalePage and verifyFlashSaleSeller. Remove OMNIA_REGIONS checks, keeping merchantApiOrigin as supported routing validation. Remove unreachable availability-unconfirmed handling and flash state region field from app. API body, prices, recovery and storage key shape stay unchanged. Product-button copy must describe loading via current merchant session, not missing author config.

Tests update European-only assertions to country/local route assertions, add Thai create and platform denial/verification cases. Browser replaces old US-unconfirmed assertion with actual empty candidate read and adds Thai local/cross-border fixture phases. No live user screenshot data copied into source/test fixtures.
