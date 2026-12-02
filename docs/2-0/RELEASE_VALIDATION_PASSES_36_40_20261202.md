# 2.0 release validation passes 36–40 — 2026-12-02

HOLD. Read-only staging evidence, no migrations or deployments. Hidden branch only.

- #2008 73f746344e071f0d34bf9f022cb9f87d002008e3: 7/9 listed workflows passed; expanded-set final leak guard failed on stale generated marker; skills run 46753842815 failed actual numerical assertions (432-pair ratio 0.8429306526262472 below 0.85, and two baseline wins turned into losses). Do not relax.
- #2012 d47f41cc909e92b62983b532315404b2f4cf9a22: 21/27 passed, six failed. Dedicated gathering, progression, regional PG17, choice, loadout, enemies and mobile UX green.
- #1917 705ecb2c5d97de15ec9af2ee132dfa9e504f2bab: shared engine green; 8/15 listed passed, 4 failed, 3 running at inspection. Branch subsequently advanced to 2449d81fbedcab70bb0e4a4ffd0067bbf8a54fa0; fresh runs queued at inspection.
- Exact-head Edge artifact 15584361190, run 46839451457: successful regeneration; provenance checkout=head=705ecb2c5d97de15ec9af2ee132dfa9e504f2bab, base=d47f41cc909e92b62983b532315404b2f4cf9a22. ZIP contents checked against SHA256SUMS. Gameplay 8be18d5887447cae2b9d8b631feb150e235087f6d42a1a02c1f6279f673e91cd; coop b83f3d1539ca1cd828ae45a346ccc8037d217fd9dde2c9d1281ed1fb0b2a5b04. Patch bb7adcf9903afb9f2864e5c3ec9800cbf7a64577d06c6a9280487bb10c22f777. NOT imported; now historical, regenerate on latest head. Never apply merged-checkout artifacts to a different source tree. No weakened leakage tests.
- Mobile core fails at generated Edge byte parity, not a demonstrated native defect; native 2.0 performance still untested.

## Actual staging preflight

Separate staging project PostgreSQL 17.6. Migration ledger lacks 20261118124500 and 20261118213000. Both private tables and all four server RPCs absent. Nine required legacy dependency columns match types. Gameplay v38, coop v40 active; no assertion of candidate source parity.
Nine persisted online snapshots, all JSON objects, nonnegative revisions, no detected active ID mismatch. All nine lack otherCharacters entirely. Relational inventory confirms exactly one owned active character in each; none have multiple or zero relational characters. No player data values copied.
Strict existing migration adapter rejects those snapshots. Add separate review-only adapter for omission plus same-snapshot complete relational roster proof. Reject unknown or mismatched ownership/revision, explicit malformed roster, multiple characters, missing active identity. No runtime route or write authority. Dedicated regressions added; fresh CI required. Do not infer this result from staging to production.

## Independent feature integration and migration rehearsal

Market #1916 still lacks authoritative issuer/physical custody/wallet settlement; Party Events #2043 lacks durable certificate and actual reward/Inbox custody; activity loadouts #1925 and World Boss #1915 require ancestry/dependency reconciliation with the canonical stack. Do not blindly merge conflicting old branches or authorize fixture rewards. No balance or feature activation changes.

Migration prerequisites: full relational roster read under same snapshot and revision; conservation across active/parked XP, gold, gems, resources, inventory exact IDs, overflow/Bank, saved loadouts, queues/in-flight receipts, pets/companions/cosmetics/entitlements. Rehearse on disposable PG17 or approved isolated staging after backup/restore and migration review. Atomic commit, idempotency, stale revision, duplicate award, lost acknowledgment, cross-owner rejection and rollback tests required. Actual full migration rehearsal and reward persistence remain blocked. Neither staging nor production has been modified.

## Follow-up 2026-12-02 — Pass 45 actual staging skill-shape check
9 snapshots, 9 relationally verified single rosters, 108 skill rows, 0 duplicate groups, 0 invalid active numeric shapes. Exactly 9 unknown V2 profession IDs, all historical hunting; 0 of those rows have XP > 0 or level > 1. No invalid XP or skill levels. The original strict projection rejected every save even after omitted-roster compatibility. Preserve Hunting exact values separately in read-only projection; no inferred XP or V2 profession registration. If any progressed Hunting is encountered, requiresLegacySkillPolicy=true (active or parked), blocking future conversion until a separately approved policy exists. Unknown other skill IDs, duplicates and malformed values still fail. Source saves untouched. Fresh CI required. This is staging shape evidence, not actual player migration execution or production coverage.
