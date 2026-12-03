# Passes 41–46: hidden release validation (2026-12-02)

HOLD. No runtime routes or deployment. 

## Synchronization
Exact #2008 head 73f746344e071f0d34bf9f022cb9f87d002008e3 run 46753842815, job 143023905366. The Bellbeast Bastion/Ravager/Knife Dancer/Stonecaller case first diverges at 2.2 seconds: synchronized Stonecaller basic attack advances from 2.3 seconds to 2.2 seconds, changing the legacy shared RNG cursor; the two damage actors lose their following critical rolls. The 9s damage ratio is 0.8429306526262472; 30s damage ratio is effectively 1. This is strong sequencing evidence, not proof all failures share one cause. Legacy long-window also reports two lost victories. Independent action-stream QA V1 and corrected full-range QA V2 short matrices pass four seed batches each. Corrected full-range QA V2 long matrices pass four seed batches too. 432 matched pairs per batch. Do not remove the legacy gates, change existing replay RNG, or approve V2 without an explicitly versioned server-owned RNG policy bound to persisted encounter digest, immutable recovery and mixed-version regression coverage.

## Edge
Current #1917 head 2449d81fbedcab70bb0e4a4ffd0067bbf8a54fa0 exact-head artifact 15584627777 run 46840492067, base d47f41cc909e92b62983b532315404b2f4cf9a22. ZIP hash bd09c8fdd6dc5d88305f9034fef8fd86aa2ef34a76c4008af45571701185f6bc verified, provenance and all internal SHA256SUMS verified; both generated bundles lack all four previously reported private marker strings. Gameplay 8be18d5887447cae2b9d8b631feb150e235087f6d42a1a02c1f6279f673e91cd; coop b83f3d1539ca1cd828ae45a346ccc8037d217fd9dde2c9d1281ed1fb0b2a5b04. Not imported. Verify exact branch head and patch before import; never deploy from hidden branches.

## Legacy migration
#2088 head 9e0ec882f4dd6f604bdde146b18aee92786ed634 dedicated Progression 2.0 run 46840656479 success. Edge parity remains red (46840656451); no merge until dependency reconciliation. Previous staging read-only check identified 9 single-owned-character saves with omitted roster and both hidden migrations absent. No full player conversion or conservation rehearsal has been performed.

## Reward transaction hardening
Snapshot caller scope and receipt before first await; validate the detached plan; separate grant/Inbox writer scope copies; pin approved policy configuration and writer functions; reject additional PostgreSQL transaction-control aliases. Added mutation/lost-ack and transaction-control tests to existing private suite. SQL writer callbacks remain trusted internal code; regex is not a SQL sandbox. This does not create actual wallet, XP, inventory, Inbox or issuer persistence. No schema or economy changes. Fresh CI required.

## Consolidation
Target hidden Gathering/Progression only. World Boss #1915, Party Events #2043, Market #1916, Loadouts #1925 remain separate until source custody, reward authority and common branch ancestry are reconciled. #1925 is currently unmergeable against main; do not merge to main. Native performance and actual staging rehearsal remain blocked.
