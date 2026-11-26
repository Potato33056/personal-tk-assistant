# Secondary workspace responsive follow-up

Reviewed the existing collection, current-shop health/reviews, currency, settings, resources and public-version surfaces against the approved light commerce structure and the 0.2.40/0.2.41 notes. The gallery does not provide independent business-page mocks for these secondary modules; their existing controls, real data fields and service-gap messages remain unchanged.

## Confirmed fixes

- Several secondary controls remained 30–40px tall inside narrow workspaces because their module selectors overrode the shared viewport rules. `secondary-workspaces.css` now gives the existing buttons, text fields, selects and resource actions 44px targets at an actual container width of 540px or less, and on coarse pointers. Settings uses its existing 600px container boundary. Desktop density, collection columns and contained horizontal scrolling are preserved.
- Health/review renders replaced the focused control. A 300ms keyword debounce lost focus and selection; removing a dirty search input could also synchronously dispatch `change` and re-enter `innerHTML` replacement. `shop-health-workspace.js` restores the same original control and selection and guards that DOM replacement. A temporarily disabled read control regains its own position after completion; the two existing `read` buttons remain distinct. Filters, requests, selection semantics, export and unavailable author-service controls are unchanged.

## Offline evidence

- `node tests/workspace-responsive-smoke.mjs`: 63 layouts passed, with no issues, page errors or unexpected requests. Includes the existing seven width/height combinations, real isolated collection IndexedDB, long review text/IDs, currency data, resources and version logs. Added checks cover 44px controls in a 320px workspace inside a 1440px viewport, the actual trailing collection action after horizontal scrolling, and health/review search, checkbox and refresh focus.
- `node --test --test-reporter=dot tests/collection-workspace.test.mjs tests/shop-health.test.mjs tests/currency-rates.test.mjs tests/pending-pages.test.mjs tests/version-updates.test.mjs`: 30 passed.
- `node tests/parity-workspaces-smoke.mjs`: four existing groups passed, including configuration persistence/reset, health filters/export, resource actions and scoped collection writes.
- Current screenshots reuse the existing ignored `reports/0.2.41-*-390.png` paths; the collection and review screenshots were inspected after the changes. No real merchant, ERP or AI requests were performed.
