# 2.0 Winter Hearth corrective candidate (2026-12-09)

- Production and staging currently have the same donation body after CRLF normalization; both lack personal rewards. The previously committed migration regresses dynamic guild targets and uses an empty character_skills projection and the ranking-only XP curve.
- Candidate preserves dynamic targets (15k/25k/35k), guild milestones, lock order and receipt replay. Personal gold/XP is added to the locked authoritative save; gold mirror must agree before settlement. Owner-approved personal reward: 1 gold per log and 1/2/3/4/5/6 Woodcutting XP for Greenwood/Ironwood/Crownwood/Dunewood/Whitepine/Cinderwood respectively. Lights have no personal rewards. No old receipt is replayed.
- Live read-only audit found 18 production log receipts without personal reward fields; 9 affected accounts; 10,498 gold and 16,154 Woodcutting XP at revised rates. Use the read-only preview in this branch; reconcile separately with a dedicated idempotent compensation plan and verified historical character attribution, not by resubmitting donations.
- Production rebase preview: 539 characters (23 lower, 1 higher), 1078 class skill records (96 lower); 529 matching active character/save pairs have zero XP and level mismatches. Do not execute maintenance backfill without matching current client curve, mandatory version, paused writes, fresh backup and approved preview.
- Exploration release remains gated pending authoritative dispatch, claim and achievement settlement. Guild cosmetics remain gated; do not activate Fellowship Statue.
- Edge source retrieval failed for both functions on both environments; verify bundle hashes before redeploying.

## Required regression before promotion
1. New authenticated log donation: gold + quantity, XP + tier rate, exact level threshold, inventory decrement, one revision, receipt fields.
2. Repeat same request key: identical award, no extra gold, XP, inventory decrement or guild progress; reject conflicting payload.
3. Light donation: no personal reward; caps and guild milestone unchanged.
4. Dynamic guild target 15k, 25k and 35k; frozen existing goal honored.
5. Missing skill, stale wallet, malformed save or insufficient inventory: no partial writes.
6. Confirm save reload and next gameplay command retain XP/gold; parked characters unaffected. Confirm ACL unchanged and RLS/security regression passes.

This is a draft candidate, not an applied migration or a production authorization.

## Additional rollout findings
- Production and staging expose the authenticated context-bound v2 wrapper; v1 is service-only. Keep these grants unchanged. The candidate normalizes legacy receipt replay to zero personal rewards without re-debiting, preserves stored rewards when present, and includes characterId in future receipts for attribution.
- 4 affected accounts currently have one character, 5 have multiple; none of the 18 old receipts includes characterId. Do not assume the current active character was the donor.
- Staging has Winter Hearth disabled and no eligible existing donor save; create disposable test fixtures before end-to-end testing. No event flag changed in this pass.
- The client rate table and unit assertions use the same new linear rates; retain historical receipt parser maximum for backwards compatibility.
