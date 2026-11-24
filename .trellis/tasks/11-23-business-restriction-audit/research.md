# Audit evidence ledger

Prior confirmed defect: flash.oepnRegion/European menu fallback was incorrectly used to gate candidate/read/create APIs; fixed in0.2.21. Current audit looks for the same category in all implemented modules, without widening into unfinished features.

Each finding must identify the current restriction, original owning code/contract, observable valid behavior blocked, and fix or retention reason.

## Corrected

- Flash partial dataset: app required loaded===total and no error before preview. Original e75b75729e4ed3ab0f66:125-155 returns validated partial pages; a5515a6e7f731bed0e9e:656-659,718-742 makes that snapshot usable. Allow loaded current-scope rows after loading stops; keep counts/error and per-page validation.
- Flash decimal discount/reduction: HTML default step1 rejected fractions; original a5515a6e7f731bed0e9e:2095-2146 InputNumber allows decimals. Use step any for price/discount fields; retain explicit hour step and integer count/limit controls.
- Traffic cleanup: exact loaded===total precondition absent from original16e2feb26a2bad9f7b15:1546-1549, which filters its loaded dataset. Allow loaded rows once loading stops, while requiring actual metrics and normal merchant checks.
- Official AI local edit route: original ProductEdit__chance__jujg9:140 supports optional local/ segment. Accept same-origin same-product platform redirect in the one-shot intent and content entry; keep seller verification and manual platform save.
- Optional opportunity config: e7d15fa7a53b53e1121f:703-732 sends base body even with absent/unmatched config; current helper threw. Match source exactly, including numeric0 type, without inventing type values. UI page options remain20/50/100, API validates positive integer rather than using those menu options as a whitelist.
- Merchant binding metadata: methods__background__klPCJ:478-492 uses global_seller for author merchant binding, whereas shop region resolver:508-517 and tiktokApi__background__cp2NQ:888-905 use current shop identity. Personal merchant adapter did not use global_seller yet required it. Require successful response and actual seller ID/region, not unrelated author-binding metadata.
- Title schema: d0c7994e6006c277ff7e:116-118 permits null/absent selling method ID. Personal helper rejected explicit null. Preserve original nullable semantics and all actual editable-state checks.
- Own AI adapter/UI mismatch: provider already supports GIF/auto dimensions and array outputs, but UI excluded GIF, capped references at15MB, fixed three sizes and count1. Remove these personal UI gates and Blob20MB gate; native Images forwards chosen positive count once, Gemini retains1 because no implemented quantity parameter. Service/transport limitations still apply. Remove240-character model ID and256..32768 explicit token-budget clamp. Model listing follows protocol cursors instead of silently stopping after10 pages; repeated cursor is malformed response, and unknown gateway pagination remains reported as incomplete.

## Retained after source checks

- Region host list matches original REGION_NAME_MAP (methods:508-517; constant__chance__54el5:205-259), not just low-level fallback URL logic. Do not widen unknown countries.
- Flash groups10..2000/default70 and group integer precision: a5515:1906-1913 and constant__chance__54el5:81-83. Discount1..89, override limit0..999 integer and valid final prices: flashSaleSkuSettings__chance__2Jjk8:48-74. Hour minimum0.2, step0.1, extension0..48: a5515:2014-2038. Timezone/72h segmentation and conflict cap follow existing documented originals.
- Official edit two-minute lifetime has original evidence in backgroundMethods__background__1C5sJ:15, called productEdit__background__jkOnD:33. Keep it, plus tab/one-shot/product/origin binding. Do not remove controls based solely on suspicion.
- Special product, single warehouse, normal status, title255/schema rules, SKU integrity restrictions match original d0c7994e6006c277ff7e:75-127,179-183,242-265. Keep; do not enable unsupported transformations.
- Column minimum4, exposure fields and filters, product page options/transport100, opportunity UI pages/export100/empty-export check match cited original notes and offline source comparisons. No personal loaded-count/export cap added.
- READ/RPC origin/epoch/doc/store checks, credential-safe observer allowlist, request pending/verification/permissions and write locks are actual context/transport controls. Keep.
- page-policy route/display switches match notes/page-integration; page-entry native tools without implementation, originalPage placeholders, author-service-dependent infringement/rankings/submission and non-free studio modes remain explicitly unfinished. They are not implemented actions artificially denied by author flags. No new backend integrations enabled.

## Coverage

All19 source JS files inventoried via FastCtx gate search and owner reads: app, background, product-adapter/actions/title-edit/cache, flash adapter/model/task, opportunity adapter/model/types, page-policy/entry, request-observer, platform/providers/model and icon-only nav-icons. Original business field metadata checked where consumed. Own AI resource/transport guards (HTTPS/host permissions, supported bitmap formats, no credential redirects, local proxy25MB body, deadlines) retained separately from model-specific business capabilities.
