# Stat Tree staged rollout — 2026-12-10

Candidate: PR #2523, branch fix/2-0-1-stat-skill-tree-consolidated.
This record is not a production approval.

## Staging database

The exact release candidate `backend/supabase/release-candidates/gameplay-tree-authority-v2.sql` at revision `98015813de0ba1dbe517fcc50ba197411ef0c7de` was applied to the staging project only using the recorded migration `20261210130649_gameplay_tree_authority_v2`. Do not reapply the CREATE TRIGGER statement to that environment. No production migration or flag changes were made.

Verified against hosted staging:
- All three functions exist; both public RPCs allow only service-role execution. The trigger function denies direct service, anonymous, and authenticated execution.
- Revision trigger is enabled on the existing private choice loadout table.
- All ten consistent active character snapshots return the correct empty-build response.
- A transaction-scoped synthetic build insert increments the gameplay revision exactly once; an update increments it again. The new revision returns the inserted node ID; old revisions, foreign account scopes, and non-sequential build revisions reject. All probe writes were rolled back; original gameplay revision restored.
- A stale regional reservation is rejected before the legacy receipt writer.
- No security advisor finding for the new objects.

These probes verify database plumbing, not the client or canonical node catalog. There were no persisted choice builds in staging before the probe.

## Remaining hosted release gates

1. Finish Mobile Core and focused Stat/Skill Tree tests. The retired healing-potion Frost Wyrm review passed on the above source revision. Do not waive failed assertions.
2. Stage the reviewed choice-loadout endpoint using the existing restricted QA deployment workflow on main. The production endpoint exists but its private storage currently has no saved builds; do not infer working public persistence from endpoint existence.
3. Deploy the reviewed gameplay candidate to staging. Set only the staging Stat Tree gates (SOLO_STAT_TREE_AUTHORITY and REGIONAL_STAT_TREE_AUTHORITY) with explicit positive millisecond cutovers after database and transport verification. Leave both skill authority flags disabled. The live Edge deliberately excludes the private skill engine.
4. Authenticate the dedicated staging QA identity; create a legal Stat Tree allocation through the actual endpoint, read back its revision and stats, start a new hunt, settle it across offline and live boundaries, resolve a regional boss receipt, reset allocation, and verify stale/replayed requests cannot duplicate rewards. Check legacy active hunts retain the old frozen allocation.
5. Verify the exact production migration plan and deploy only the reviewed Stat Tree slice after staging succeeds. Never change skill authority flags as part of this rollout. Do not overwrite concurrent gameplay fixes.

Rollback: disable the Stat Tree authority flags for new encounters if a hosted issue is detected; already-frozen activities and receipts must remain resolvable. Do not drop the revision fence or delete players' allocations while writes or claims are active. A rollback must be coordinated with the choice transport and existing receipt contract.

Remaining scope: complete compact skill mechanics, World Boss and Guild Boss authority; party dungeons/events deferred to 2.1.0.
