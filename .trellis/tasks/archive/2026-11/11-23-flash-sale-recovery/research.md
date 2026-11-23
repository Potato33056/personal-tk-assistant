# Focused source audit

Dynamic product entry: `modules/16e2feb26a2bad9f7b15.js:2260` checks `flash.oepnRegion`. Recovered project/resources contain consumers and CLF transport/cache but no literal list. API host maps do not establish enabled countries.

Standalone: `project/components/ProductOpportunityModal__chance__5yFRY.js:422` ORs config with OM_ALL_REGIONS for version >=2.3.12. `constantRegion__chance__kYXlZ.js:8-10` lists GB UK IE NO AT BE CZ DE ES FR GR HU IT NL PL PT and LOCAL- variants. Personal adapter holds raw country and local separately. US/TH remain unconfirmed.

`modules/d8a6edb4a296381631ba.js:226-255`: exact product abnormal plus failed_products excludes whole products once. Lines 257-295 exclude partial overlaps; all overlaps shift by config.hours (default 4) at most five times, never custom. Preserve failed SKU details. Lines 376-420 split only unknown transient outcomes; keep personal pending-stop policy. `tiktokApi__background__cp2NQ.js:1033-1067` distinguishes unknown transport/parse/HTTP failures from explicit business responses.
