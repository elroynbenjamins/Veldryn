# Stat Tree 2.1 — Specialization & Mastery (draft)
 
Release hold: **do not merge or deploy this branch as-is**. The baseline is main at 024ee37b3d1f9bb5d8b3f08c30fadf3f2da170be. Gems 2.0 is separately under review in PR #2627 (fix/2.0.2-gems-v2-cutover-recovery); do not merge or cherry-pick its entire candidate into this branch. Reconcile against its eventual approved implementation.

## Implemented foundation

- All 27 path themes reauthored; six distinct displayed primary stats in each six-node trunk; max primary-stat concentration seven of 31 nodes (was as high as 13). Geometry, connections, IDs and point budget unchanged. Introduce penetration and critical damage, both already present in stat authority caps. Remove repeated Speed and duplicate visible HP/Ability Power themes. 
- Mobile source and generated server mirror updated; appropriate stat icons. All 27 keystones named individually. Current keystone stat packages remain active in this branch's source; the planned proc effects are explicitly not active. Names are provisional and must not be presented as proc descriptions until runtime is ready.
- Draft mastery catalogue: 27 stable node IDs, specific trigger/action, provisional coefficient/cap, durations/cooldowns and gem-family references. Pure draft math for three stat conversions, two missing-health effects, overheal shields and per-resource-spend scaling. No integration into live actor build/runtime. Release disabled.
- Added regressions for diversity, IDs, numeric boundary cases and actual connected allocation of all 972 nodes. The existing cap regression previously sanitized an isolated non-root node to an empty allocation and therefore did not exercise that node.
- Read-back source analysis: 27 paths match mobile/backend, all six trunk stats distinct, all used stats present in policy caps, 27 matching mastery names/IDs. Full compiler, generated bundle checks, runtime simulations and migrations have not been run.

## Pass 2 — Major identities and mastery investment

- All 216 path Majors and 27 bridge Majors now have individually authored unique names and static reward weights. The primary stat remains aligned with the route, but reward weighting varies by slot (focused, mixed, secondary-weighted, or reserved for conditional effects).
- Added 54 conditional path-Major candidates (b0n and b2m per path) and 27 conditional bridge candidates (x2), with explicit values, caps, trigger eligibility, durations, cooldowns and source boundaries. The remaining 162 path Majors are static alternatives. Together with 27 Keystones this gives 108 candidate mechanic identities. None of these new conditional mechanics has an active combat consumer.
- Added a shared, disabled 12-point mastery rule: 11 non-bridge points before purchase and the Keystone as the twelfth. Path-local counting, direct allocation, route purchase, refunds and whole-allocation sanitization use the same policy when explicitly enabled. Bridge points and other paths cannot satisfy the requirement. No automatic filler allocation. Preserve legacy behavior by default until versioned migration and UI locked reason are implemented.
- Added regression fixtures for all 243 unique Major names, all 81 conditional Major/Bridge identities, all 27 investment paths, budget/refund bypass prevention, and bridge exclusions. Exact repository read-back confirms mobile/server authoring and investment function parity; 243 unique names, 81 conditional Major/Bridge rows, 27 Keystone rows, 108 noncolliding IDs. Full TypeScript compile, regression execution, generated Edge bundles and gameplay simulation remain unrun.
- Current static packages still use path-based stat pairs and a common slot-weight schedule; future tuning may differentiate the exact packages per branch further. Keystone static trade-offs remain unchanged pending runtime balancing.

## Gem reuse strategy

The native candidate exposes channels through native-effect-gem-channels.ts and native-effect-channel-math-v2.ts. Existing effect-gem-trigger-review.ts calculations and effect-gem-private-damage-authority.ts provide reference trigger/state semantics. The latter is a gated authority, not a generic talent interface.

Use shared event eligibility, bounded math and deterministic state transitions; never mint simulated gem copies, bypass socket ownership, count talents toward resonance, or grant gem grades. Separate talent source IDs (e.g. V2_MASTERY:CLASS:PATH:K), trusted allocation snapshots and per-actor/source/target state. Gem and mastery modifiers must use explicit combined caps and documented order. Secondary generated damage/heals/shields cannot award class resources, trigger additional procs or re-arm their source. Keep per-encounter one-use state across endurance rooms. Handle replays and simultaneous fatalities deterministically.

Examples: retaliation queues, cadence cooldown reductions, execution/missing-health calculations, bulwark mitigation, mercy overheal shields, guardian's gift recipient logic, aegis barrier provenance, ruin/opportunist periodic-effect identity and last-stand survival. A reference does not imply matching semantics or existing live behavior.

## Remaining implementation, in order

1. Reconcile stat consumers, display units, combined caps, CP projection and generated Edge bundles. Keep new names/values behind a coordinated release. Version the constellation and invalidate or translate old allocations safely; do not silently fail saved builds.
2. Major/Bridge authoring first pass complete (216/27 names, 81 conditional candidates). Refine the per-path static packages and distinct trade-offs, tune conditional effects together with gems, and replace uniform Keystone stat packages with smaller authored static rewards plus the unique mechanic; use penalties selectively.
3. Shared candidate 12-point rule implemented and disabled. Complete versioned saved-build migration, explicit locked-reason UI, server mutation and replay coverage, free reset and multi-keystone simulations before enabling. Do not silently auto-allocate unrelated nodes or invalidate saved builds.
4. Implement trusted server compilation of talent IDs, then integrate shared trigger primitives after #2627 is ready. Test ordinary hunt, story boss, regional boss, cooperative dungeon, world/guild boss and party modes. Keep immutable encounter snapshots; no mid-fight mutable effect switching unless a supported deterministic boundary allows it.
5. Update mobile node detail, active summary, names, icons and previews to show exact mechanics, trigger, magnitude, cooldown and trade-off; no display of unimplemented effects as active.
6. Simulate all 18 existing class specializations across gear tiers, pure and hybrid builds, solo/party encounters, low/high HP, multiple gem wearers and same-family gem+mastery cases. Validate time-to-kill, effective healing, damage taken, win rate and proc count. Add targeted replay, cooldown, recursion, cap, target, save/refund and reset regression tests.
7. Only then rebuild all canonical Edge bundles, run targeted local checks and a single consolidated CI run, review staging and obtain explicit release approval.

No production data, feature flags, economy, gem inventory or other branches are modified by this draft.
