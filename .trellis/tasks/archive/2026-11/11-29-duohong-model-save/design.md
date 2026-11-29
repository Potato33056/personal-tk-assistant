# Design

Keep native order reads as before. Use a scoped single-model approval bound to the native order, source document, filter/account scope and snapshot. Save with one native confirmation. Persist a protected intent before authorizing a click. Use read-only reconciliation for ambiguous results.
