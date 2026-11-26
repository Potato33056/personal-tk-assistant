# Native controls interaction audit

This audit covers the injected site tools. Isolated browser and worker fixtures exercise merchant writes, site requests, downloads and AI calls without live accounts or services.

## Confirmed and fixed: 3

1. **Creator close did nothing in the actual host.** `creator-tools.js` called `onClose`, but the creator branch in `page-entry.js` never supplied it. Original `pages/tiktokCreator__chance__jsdWT.js:115–133` renders the floating toggle and conditional panel, and `:129` closes that panel; the close button is wired at `:179–182`. The native host now collapses its existing section and preserves capture state, with the existing toggle reopening it. A focused test loads the actual page policy, page entry and creator component; capture continues while collapsed, and reopening does not remount, cancel or download anything.
2. **Editing a ranking bound swallowed the first pointer click on Export.** Blur dispatched `change`, and `commitRange()` replaced the entire toolbar before pointerup/click. Original `pages/productRankingTools__chance__iyBpJ.js:333–358` normalizes on blur/Enter while keeping the React input/button tree; `:362–379` owns the adjacent export/collapse actions. The implementation now normalizes both existing input values in place and saves the same range. A real `page.mouse.click` immediately after editing fails before the fix and now exports the actual new range once.
3. **Editing the native product target region swallowed the first Start click.** The successful preference callback rebuilt the pressed toolbar. Original `components/PluginWindowLite__chance__bgpUO.js:440–460` updates the independent region value, and `:515–539` owns Start/Stop. Successful region saving now updates that same input in place. Chrome's real configuration-change notification also calls `refreshState()`, so toolbar/settings refreshes are deferred only until an active pointer gesture has delivered its click. The original state/merchant/config guards still run. Tests hold mouse-down, invoke that actual refresh method, then release once: Start receives the saved `GB` region and the settings Save closes once without losing the origin value. No extra confirmation or operation is added.

## Page/control coverage

Original paths below are relative to `tk-aurora-analysis/project/`; module references are under its `modules/` directory. The earlier detailed source studies remain applicable.

| Site tool | Actionable controls and states checked | Original evidence | Focused browser groups |
| --- | --- | --- | ---: |
| Native product management, including image/original-image intents | Exposure/day, Show AI, four optimization switches, independent region, conditional prompt/remove-brand, origin/settings, no-traffic detail/ranges/clear/confirm/cancel, image selection intent, Start/Stop, selection/pagination, unknown ACK and retirement | `pages/productManageTools__chance__eGUyh.js:43–70,84–147,238–307`; `components/PluginWindowLite__chance__bgpUO.js:419–539,625–841`; modules `7e3ae6f9c7e549dc7c5f.js`, `af76a7c94acf34495f12.js` | 20 |
| Native opportunity | Original top fields/toggles/settings save/cancel, actual row submission/collection, default native drawer, source Next/loading, Stop, distinct AI/ERP/Submit pending checks, collection navigation | `pages/productOpportunityOld__chance__6ZF8M.js:77–94,190–394`; `common/chanceUtil__chance__dqPZU.js:190–269,314–779`; `components/Settings__chance__6y5sT.js:25–225` | 9 |
| Registered editor and qualification | Actual title input events, legal fields/origin/incomplete size chart, official suggestions, native Update/confirmation, End optimization, qualification Start/Cancel/page-wrap/result; no further Update after stop/scope loss | `components/ProductEdit__chance__jujg9.js:34–84,111–294`; `pages/qualification__chance__iMYLI.js:21–151`; `common/chanceUtil__chance__dqPZU.js:107–129` | 6 |
| Native product ranking | Name/rank bounds, first-click export, collection mode/count/prices/speed, Cancel/Start/Stop/minimize/results/ACK, login dialog, settings-error visibility | `pages/productRankingTools__chance__iyBpJ.js:31–150,152–243,300–379`; `background/productRankings__background__aYxvh.js:80–223` | 8 |
| Merchant video and FastMoss | Detect, thresholds versus selected IDs, selection/play/download/cancel, progress, FastMoss count 30 and source clamp 1–300, worker file completion and Stop | `pages/shoppableVideos__chance__baxes.js:69–166`; `common/shoppableVideoTools__chance__bjbWO.js:9–220`; `pages/fastMossVideos__chance__3APnz.js:234–278` | 3 |
| Native flash-sale end | Keyword/max30, close-all clearing/disabling, original single confirmation/cancel, Start/Stop/reset, progress, pending reload/token ACK, SPA/flag retirement | `pages/flashSaleEndTools__chance__4jn1G.js:24,34–114,136–249,287–297`; module `3542dd60761dbf7500b0.js:22–105` | 7 |
| Public creator | Original order/date filters, counts, Load more, per-video open/download, batch 30 with delay, CSV, captured live updates, close/reopen, SPA scope | `pages/tiktokCreator__chance__jsdWT.js:99–164,179–240,261–386`; `common/tiktokCreatorTools__chance__1XRV5.js:70–214` | 9 |
| Affiliate | Floating drag versus click, default closed, 90% drawer, minimize/collapse/Escape/backdrop, actual identity readiness, one-time auto-open and scroll restoration | `components/AffiliateWorkspaceDrawer__chance__7uAJb.js:24–97`; `common/affiliateWorkspace__chance__e8Qfo.js:110–162` | 4 |
| Mercado | Prompts/brand/switch/config save/close, refresh, optimize/stop, logs, cache confirmation, error expansion/copy/close, pending ACK and account isolation | `pages/miaoshouMercadoLibre__chance__jtYnn.js:122–128,540–579,688–935` | 5 |

Source and worker tests cover requests, selection, numeric limits, file names and pagination. The native image controls are tested through their actual intent bridge.

## Deliberate service boundaries

- Affiliate's actual remote CRM forms were not distributed locally: `components/AffiliateCrmEmbed__chance__li7u6.js:314–327` renders the remote embed; `EmbedHostFrame__chance__l5GZb.js:20–38,128–150` supplies the original JWT/handshake. Its local identity/shell are implemented; no remote form or invitation result is fabricated.
- Native title **Clear cache** refers to author optimization records, not the local current-run confirmed IDs: `PluginWindowLite:316–324,544–559` sends `productRecord/delete`; `background/productRecord__background__63wZK.js:23–38` calls the original records API and author user information. The disabled entry is deliberate. Native Data export itself is marked under development by the source at `PluginWindowLite:560–563`.
- Native material-library and AI-video entries retain their actual unavailable state; this pass does not claim an implemented remote library or video-generation service. Native title/image, native opportunity optional brand detection and Mercado text continue to use the user's configured AI service where implemented.
- Merchant session/verification, FastMoss login/signature, ERP login and current-document/account binding remain real prerequisites. Ranking, creator capture/download, qualification, native opportunity's default DOM flow and Mercado's ERP protocol are not classified as author-cloud dependencies.

## Verification

- 16 focused unit files: **127/127 passed**, including recovered-factory comparisons, actual independent bridges, long IDs, source protocols and stale-scope rejection.
- Existing DOM smokes all passed: `native-product-tools` 10, `native-product-config` 10, `native-opportunity-tools` 9, `merchant-editor-tools` 6, `product-ranking-tools` 8, `video-download` 3, `flash-sale-end` 7, `creator-tools` 8, `affiliate-workspace` 4, `mercado-tools` 5.
- New `tests/native-page-entry-controls-smoke.mjs`: one host-level creator close/reopen/capture group passed.
- `node --check` passed for the three changed source files.
