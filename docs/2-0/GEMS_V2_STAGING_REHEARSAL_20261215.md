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

## Not verified — still open for a later gate

Staging holds zero rows in `regional_combat_receipts_v1` and
`expedition_runs` and has no account data, so these checklist items in
step 2 could NOT be exercised and remain untested:

- old receipt replay
- failed receipt rejection
- exactly one grant across retries

These need the dedicated staging QA identity and seeded receipts. They
should be completed before step 3 (deploying compatible consumers), and
before any production activation is considered.

## Rollback

Nothing in this rehearsal activates anything. Every new encounter still
defaults to legacy generation 1, and the release fence returns false.
