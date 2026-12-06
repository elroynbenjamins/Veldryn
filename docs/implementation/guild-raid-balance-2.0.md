# Guild raid balance: current release and 2.0

## December 7 UTC cutover

Frostfall 2026: triple maximum HP and personal damage capacity once, retain all attempt receipts, earned milestones and recorded damage. Nine attempts over the full event, not weekly resets.

Weekly raids starting December 7: use the existing server activity definition (latest character level >=10 and three distinct 5-minute presence buckets during the previous 7 days, minimum one). Keep roster eligibility fixed at creation. Use active count for existing HP bracket selection and multiplier: 1–3 ×1.5; 4–6 ×2; 7–10 ×2.5; 11–20 ×3. Three attempts, three minutes each. No changes to previous encounters, damage computation or reward amounts. Existing weekly 28% contribution cap and 11% attempt cap (with role weighting) remain; note small-guild completion limitation for 2.0 balance validation.

The review SQL is not a migration or a deployment. Apply only after staging rehearsal, client compatibility, CI and cutover sequencing. If a new weekly encounter already exists, stop and explicitly reconcile; do not silently modify an underway raid. Verify old rows and all rewards are unchanged.

## 2.0 only

Use authoritative Combat 2.0 simulations for actual attack, physical defence, elemental ward, attack cadence and boss abilities. Give each class meaningful contribution through damage, mitigation, healing, shields and debuffs without fabricated combat events. Keep three weekly and nine full-event attempts as a starting point; design contribution limits and boss HP around actual damage distribution so eligible players can use their attempts. Avoid a fixed personal cap that makes small-roster completion mathematically impossible. Validate all nine classes, small guilds, large guilds, and low/medium/high gear progression before deployment. No advanced combat mechanics in the December balance patch.
