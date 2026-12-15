# Stat Tree 2.1 — Specialization & Mastery (draft)
 
Release hold: **do not merge or deploy this branch as-is**. The baseline is main at 024ee37b3d1f9bb5d8b3f08c30fadf3f2da170be. Gems 2.0 is separately under review in PR #2627 (fix/2.0.2-gems-v2-cutover-recovery); do not merge or cherry-pick its entire candidate into this branch. Reconcile against its eventual approved implementation.

## Implemented foundation

- All 27 path themes reauthored; six distinct displayed primary stats in each six-node trunk; max primary-stat concentration seven of 31 nodes (was as high as 13). Geometry, connections, IDs and point budget unchanged. Introduce penetration and critical damage, both already present in stat authority caps. Remove repeated Speed and duplicate visible HP/Ability Power themes. 
- Mobile source and generated server mirror updated; appropriate stat icons. All 27 keystones named individually. Current keystone stat packages remain active in this branch's source; the planned proc effects are explicitly not active. Names are provisional and must not be presented as proc descriptions until runtime is ready.
- Draft mastery catalogue: 27 stable node IDs, specific trigger/action, provisional coefficient/cap, durations/cooldowns and gem-family references. Pure draft math for three stat conversions, two missing-health effects, overheal shields and per-resource-spend scaling. No integration into live actor build/runtime. Release disabled.
- Added regressions for diversity, IDs, numeric boundary cases and actual connected allocation of all 972 nodes. The existing cap regression previously sanitized an isolated non-root node to an empty allocation and therefore did not exercise that node.
- Read-back source analysis: 27 paths match mobile/backend, all six trunk stats distinct, all used stats present in policy caps, 27 matching mastery names/IDs. Full compiler, generated bundle checks, runtime simulations and migrations have not been run.

## Gem reuse strategy

The native candidate exposes channels through native-effect-gem-channels.ts and native-effect-channel-math-v2.ts. Existing effect-gem-trigger-review.ts calculations and effect-gem-private-damage-authority.ts provide reference trigger/state semantics. The latter is a gated authority, not a generic talent interface.

Use shared event eligibility, bounded math and deterministic state transitions; never mint simulated gem copies, bypass socket ownership, count talents toward resonance, or grant gem grades. Separate talent source IDs (e.g. V2_MASTERY:CLASS:PATH:K), trusted allocation snapshots and per-actor/source/target state. Gem and mastery modifiers must use explicit combined caps and documented order. Secondary generated damage/heals/shields cannot award class resources, trigger additional procs or re-arm their source. Keep per-encounter one-use state across endurance rooms. Handle replays and simultaneous fatalities deterministically.

Examples: retaliation queues, cadence cooldown reductions, execution/missing-health calculations, bulwark mitigation, mercy overheal shields, guardian's gift recipient logic, aegis barrier provenance, ruin/opportunist periodic-effect identity and last-stand survival. A reference does not imply matching semantics or existing live behavior.

## Remaining implementation, in order

1. Reconcile stat consumers, display units, combined caps, CP projection and generated Edge bundles. Keep new names/values behind a coordinated release. Version the constellation and invalidate or translate old allocations safely; do not silently fail saved builds.
2. Author the 216 non-bridge Major and 27 bridge-Major effects individually, with role-specific branch identities and distinct trade-offs. Keep minor nodes modest. Replace uniform Keystone stat packages with smaller authored static rewards plus the unique mechanic; use penalties selectively.
3. Require 12 non-bridge path points including the Keystone (11 before purchase), subject to playtests. Preserve topology; implement identical availability, refund, sanitization and authoritative validation, including path-local point counting, multi-keystone builds, explicit locked-reason UI and saved-build migration. Do not silently auto-allocate unrelated nodes. Offer free reset on release, preserve loadouts and allow safe reset of obsolete selections.
4. Implement trusted server compilation of talent IDs, then integrate shared trigger primitives after #2627 is ready. Test ordinary hunt, story boss, regional boss, cooperative dungeon, world/guild boss and party modes. Keep immutable encounter snapshots; no mid-fight mutable effect switching unless a supported deterministic boundary allows it.
5. Update mobile node detail, active summary, names, icons and previews to show exact mechanics, trigger, magnitude, cooldown and trade-off; no display of unimplemented effects as active.
6. Simulate all 18 existing class specializations across gear tiers, pure and hybrid builds, solo/party encounters, low/high HP, multiple gem wearers and same-family gem+mastery cases. Validate time-to-kill, effective healing, damage taken, win rate and proc count. Add targeted replay, cooldown, recursion, cap, target, save/refund and reset regression tests.
7. Only then rebuild all canonical Edge bundles, run targeted local checks and a single consolidated CI run, review staging and obtain explicit release approval.

No production data, feature flags, economy, gem inventory or other branches are modified by this draft.
