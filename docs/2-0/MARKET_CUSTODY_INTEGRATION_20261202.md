# Hidden 2.0 integration: Market original custody slice

Source: #1916, exact commit `524948466ce476bbaf0495e3f09347c7984f893f`. These four files are copied byte-for-byte; the only additional file is a dedicated read-only CI workflow. They were absent from the consolidated #1917 head `dd30e82635e834bc4e09c747eb5ddcd87ce219fc`.

The integrated mobile GameState still uses version 6/11, ten matching GearSlot keys, maximum five character loadouts and exact instance maps. The custody reader is deliberately stricter than legacy normalization: absent optional pouches/maps or incomplete rosters deny inspection. It must not be treated as a canonical serializer or a listing gate. It protects exact-copy saved loadouts across the roster, including inaccessible entitlement slots, and conservatively denies unresolved legacy definition reservations.

Both diagnostics return marketAuthorized:false and canCommit:false. No public import, service role, SQL migration, market listing, real item/Gold movement or feature flag is added. A trusted source issuer, complete normalized account readback under lock, template validation, independent digest, market authorization and settlement remain separate release requirements. World Boss chest-origin items are not Forge-origin items and must not be automatically admitted. Do not copy stale shared GameState or generated Edge files from #1916.

The rest of the Market branch stays open and unmerged. Party V96/V97 files are absent from this integration base and require their parent dependency slice; do not copy the V133 patch alone. Activity Loadouts already shares byte-identical World Boss catalogue, exact-copy catalogue and unlock helpers; current transition and gathering settlement have additional storage/cumulative-tool changes. Preserve them.
