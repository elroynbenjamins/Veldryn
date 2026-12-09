# 2.0.1 gem cutover — preserve player investment

Status: read-only audit and candidate source mapping. No production activation, data migration, reward changes or balance changes. Run `node tools/review-gem-value-preservation-v2.mjs`.

## Findings
The authored V1 and merged V2 catalogs contain 32 and 21 families respectively. Across all five grades (160 old family/grade pairs), 13 old families have a lower corresponding nominal coefficient, eight have different mechanics that cannot be compared by the displayed number, and 11 show no lower nominal coefficient. No category is an approval to convert: combat units and stacking may differ. The simplified-stat review catalog is a separate, disabled authority candidate; the merged catalog still mentions removed stats. Reconcile this before activation.

Existing historical shard-to-V1 exchange migrations are separate from this proposal. Do not rerun or repurpose them for V1-to-V2 conversion.

## Proposed player protection
- Grandfather all existing raw/refined gems, socketed copies, saved loadouts, forge jobs and recipe knowledge; no forced trade, grade decrease, sale or removal.
- Keep existing functionality and distinguish legacy items in presentation. Any voluntary exchange must preview the actual effect, preserve grade and raw/refined state, and retain old copies when declined. Do not introduce a higher grade or grant duplicate copies as a blanket compensation.
- Do not use shared icon identity or the Codex aggregate as proof of mechanical equivalence. Keep individual identities and effect-resonance behavior explicit. If compatibility is impossible, require a separately approved lossless alternative and migration rehearsal.

## New reward cutover gates
1. Select the canonical merged mechanics and correct removed stats, units, effect thresholds and resonance. Wire item definitions, inventory/pouch, refinement, combining, socket validation, combat calculation and descriptions in both mobile and authoritative server; test existing and new IDs together.
2. Replace active monster, elite, regional, co-op and other reward source IDs at their actual authoritative settlement boundaries, including SQL, generated Edge bundles, cache choices and queued receipts. Audit script maps 13 declared V1 acquisition pools into deduplicated V2 candidates; this is not exhaustive production coverage. Preserve source-level chance and pity initially, review per-family distributions and grade demand before tuning. Do not emit unsupported IDs or silently discard earned rewards.
3. Validate conservation of existing quantities and exact socket placement across storage, characters, loadouts and pending work; test compatibility with old clients, replay/idempotence, and resonance caps. Validate nine classes and multiple grades, single and stacked gems, old and new builds; no forced migration based solely on a nominal comparison.
4. Stage and verify production schema, functions and generated bundles, then gate new drops on supported clients. Keep legacy definitions and art available while owned copies remain. No production state changes are authorized by this review.

Acceptance: new eligible rewards yield only supported V2 gem IDs after activation, old investments remain functional, and no existing item or grade is overwritten by a weaker alternative. The audit alone does not meet these acceptance criteria.
