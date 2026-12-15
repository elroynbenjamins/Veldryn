# Gems 2.0 reward cutover — staging rehearsal, 2026-12-15

Checklist step 2 of `GEMS_V2_REWARD_CUTOVER_CHECKLIST.md`.
This record is not a production approval. No production project was
read from or written to during this rehearsal.

Target: `Veldryn Staging 20260924` (`iqfmmpvwanvvmxcftfxw`) only.
Production (`Veldryn`, `nyjwigipamnvpdvpauuv`) was not touched.

## What was applied

1. `20261211113000_native_gem_reward_identity_prepare_v2` — four pure
   functions, no table or data change.
2. `release-candidates/native-gem-reward-versioned-cutover-v2.sql` — applied
   as written, outside the migration ledger, since the file is marked
   "RELEASE CANDIDATE ONLY. Not in the automatic migration sequence."

## Verified

### ACLs and function properties
All four identity functions and both fence functions are `immutable`/`stable`,
`strict` where applicable, and `search_path=''`. ACL on every one is exactly
`postgres=X/postgres | service_role=X/postgres` — no `public`, no `anon`,
no `authenticated`.

### Identity mapping
32 legacy reward ids map onto 21 distinct native families: 7 `stat2_*` and
14 `effect2_*`. This matches the client catalogue count exactly.
`native_gem_reward_raw_id_v2('stat_ward',3)` returns `raw_gem:stat2_fortitude:g3`.

### Rejection guards
| Input | Result |
|---|---|
| unknown legacy family | `unknown_legacy_gem_reward_family` |
| grade 0 | `invalid_gem_reward_grade` |
| grade 6 | `invalid_gem_reward_grade` |
| stat gem passed to recipe | `effect_recipe_required` |
| non-array knowledge | `invalid_gem_recipe_knowledge` |
| fewer than 20 cache tickets | `invalid_gem_cache_selection_tickets` |

### Recipe duplicate policy (predecessor protection)
| Player knowledge | recipeUnlockedId | dust |
|---|---|---|
| none | `recipe_gem_v2_effect2_momentum` | 0 |
| native v2 id | null | 25 |
| legacy predecessor `recipe_gem_critical_surge` | null | 25 |
| sibling predecessor `recipe_gem_momentum` | null | 25 |
| unrelated recipe only | `recipe_gem_v2_effect2_momentum` | 0 |

A player who already knew either 1.x predecessor receives dust, not a
spurious re-unlock. Historical knowledge is not discarded.

### Weekly cache selection
Always returns exactly 3 distinct successors, ordered by first ticket.
Reversing the 20-ticket roll order yields a different trio, so selection
follows the existing roll rather than a fixed list. A collapsing pair
(`effect_momentum` + `effect_critical_surge`) does not consume two slots.

### Source rates preserved
The patch script asserts the installed rate contract at unique anchors and
refuses an unknown contract rather than overwriting it. All five anchors
matched on staging and remain intact after patching:
`0.00046875`, `0.00375`/pity 240, `0.0075`/pity 100, coop `0.045`, coop pity 32.

### Release fences
- `native_gem_reward_reservations_released_v2()` returns `false`.
- `gem_reward_version` defaults to `1` on both
  `regional_combat_receipts_v1` and `expedition_runs`; zero rows are non-legacy.
- Both freeze triggers are attached.

### Version freeze behaviour
| Action | Result |
|---|---|
| insert defaulting to legacy | accepted, stored as 1 |
| insert V2 while fence false | `gem_reward_version_not_current` |
| mutate captured 1 -> 2 | `gem_reward_version_immutable` |
| rewrite to same version | accepted, unchanged |

The V2-insert rejection was observed on the real
`regional_combat_receipts_v1` table. The update-immutability case was
exercised against a temporary surrogate table carrying the same trigger
function, because the real table's rows require account and character
foreign keys that staging does not have. The surrogate was removed; both
real tables remain empty and both real triggers remain attached.

### Security advisors
133 findings on staging (128 "Anonymous Access Policies" plus six others).
None names any object created by this rehearsal.

## QA identity and live settlement tests

A dedicated QA identity was seeded on staging for this rehearsal, so the 14
pre-existing staging saves were not touched:

- account `0ea0ea0e-0000-4000-8000-000000000001` (`gems-v2-rehearsal-qa@staging.invalid`)
- character `59676c8a-fd28-4d57-992b-bb933546e66b` ("Rehearsal QA", IRONWARDEN)
- a fresh `online_game_states` row, inventory capacity 60, bank capacity 200

### Roll distribution over 4,000 previewed ZONE_010 keys
| Outcome | Configured | Observed |
|---|---|---|
| gem drop | 0.75% | 0.775% (31/4000) |
| effect recipe | 2% | 2.275% (91/4000) |
| regional catalyst | 5% | 4.975% (199/4000) |

Rolls span 0.000028 to 0.998571. `veldryn_hash_roll_v1` is full range, so the
half-range normalization defect recorded in `SYNC_CURSOR_RNG_CONTRACT_20261215.md`
is client side only and does not affect server reward rolls.

### 33 real settlements
33 ZONE_010 quests were settled for the QA account, 0 errors. Granted:
`REGIONAL_CATALYST` x4, `raw_gem:effect_execution:g3` x2 (correctly merged into
one stack), `raw_gem:effect_unyielding:g3` x1. Save revision advanced to exactly
33 and the pity counter tracked and reset correctly. Every reward used a
**legacy** identity, confirming the pre-release default.

### Old receipt replay — VERIFIED
Re-settling `quest:zone010:1077` returned `duplicate:true` and still reported
the original `raw_gem:effect_execution:g3`.

### Exactly one grant on retries — VERIFIED
10 consecutive retries of the same receipt key:

| Measure | Before | After |
|---|---|---|
| save revision | 33 | 33 |
| gem quantity | 2 | 2 |
| settlement rows for the key | - | 1 |

### Failed receipt rejection — VERIFIED
Tested with the release fence raised inside a transaction that was rolled back,
so the fence was never persistently true.

| Case | Result |
|---|---|
| defeated receipt (`victory:false`) | `native_gem_receipt_not_verified` |
| unknown / noncanonical receipt key | `native_gem_receipt_not_verified` |
| zone mismatch against a real receipt | `native_gem_receipt_not_verified` |
| genuine verified victory | settles normally |

### Native identity cutover — VERIFIED
The same receipt key `regional:00000000-0000-4000-8000-0000000000d2` settled
under each generation:

| Generation | Granted item |
|---|---|
| V1 (fence false, legacy default) | `raw_gem:effect_unyielding:g3` |
| V2 (fence released, receipt frozen at 2) | `raw_gem:effect2_bulwark:g3` |

`native_gem_reward_family_v2('effect_unyielding')` returns `effect2_bulwark`, so
the drop roll and family index are unchanged and only the item identity is
remapped. Selection ticket order and multiplicity are preserved as intended.

## State left on staging

The fence returns false, both freeze triggers are attached, and no receipt or
expedition row carries a non-legacy version. Everything created by the rejection
and cutover tests was rolled back. What remains is the deliberate QA fixture:
one account, one character, one save at revision 33, and its 33 legacy
settlement records. Staging now holds 16 users and 15 saves.

## Rollback

Nothing in this rehearsal activates anything. Every new encounter still
defaults to legacy generation 1, and the release fence returns false.

## Step 3 — compatible consumers deployed to staging

Run `49631180653` of `supabase-deploy.yml`, dispatched manually from `main`
at `3b15e3302` with `environment=staging`, `functions_only=true`,
`deploy_coop=true` and every `enable_*` activation input left false.

| Step | Result |
|---|---|
| Verify committed gameplay Edge bundle and skill capability | success |
| Clear unsupported gameplay skill authority | success |
| Deploy gameplay function | success |
| Deploy coop function | success |
| Deploy choice-loadouts function | skipped (not requested) |
| Apply migrations | skipped (`functions_only`) |
| Enable server-authoritative Stat Tree | skipped |
| Enable server-authoritative co-op Stat Tree | skipped |
| Enable compact solo/hunt Skills 2.0 authority | skipped |

Both endpoints serve and reject unauthenticated requests with HTTP 401
`invalid_session`. The committed bundles carry the native effect identities
the cutover needs (`effect2_` appears 111 times in gameplay and 100 times in
coop) and CI's own bundle verification step passed against them.

The database was unchanged by the deployment: the release fence still returns
false, no receipt or expedition row carries a non-legacy version, and the QA
save remains at revision 33 with its 33 legacy settlements.

### Still open after step 3

An authenticated end-to-end pass through the deployed endpoints as a signed-in
player was NOT performed. No credential was created for the QA identity and no
session token was minted. That pass needs a staging build of the app driven by
a real sign-in, and should be completed before step 4 activation is considered.
