# 2.2 World Boss database release order (V155)

**Unapplied. Not a migration or authorization to deploy.** All four scripts
remain under release-candidates; no copies are added to migrations.

1. Confirm the current staging baseline includes the real gameplay, guild,
   scouting (when enabled), cooperative, commerce and erasure authority
   referenced by the assembly. Review the existing erasure coordinator and
   gate/fence provisioning independently. Do not infer this from SQL names.
2. Apply `world_boss_runtime_v110.sql` once to a new private schema.
   Contains all 15 tables, current contribution/gear/premium columns and
   reward retry columns. Earlier review files are not separate dependencies.
3. Apply `world_boss_external_guards_v137.sql` after existing reservation
   writer inventory and reciprocal lock review.
4. Apply `world_boss_erasure_retention_v143.sql` after the existing
   erasure prerequisites. Includes V144 reward eligibility; no separate V144
   migration. The malformed dollar quote is corrected in this branch.
5. Apply `world_boss_release_guards_v155.sql`. It protects one outstanding
   raid per account across cycles, immutable point-event dates/HP/goal policy,
   nondecreasing capped camp points and nonincreasing remaining HP. Adds
   account/character FK indexes. Historical/legacy event conversion to point
   mode is rejected. Conflicts or duplicate reservations abort installation;
   investigate rather than deleting player records.
6. Run assembly structural readiness against the actual staging pool. Inspect
   exact ACLs (including inherited roles), index predicate and trigger
   definitions, erasure authority, real transaction driver, writer locks,
   optional RPCs and actual current user. Structural checks are necessary,
   not release certification. Check monotonic point counters, late raid
   settlement, simultaneous raid starts, lock contention, old reward archive,
   Auth/character cascades and ordinary gear/snapshot deletion.
7. Only then consider staging launch/host enable. Never run these scripts
   against production solely because the source appears correct.

## Rollback

Once any row exists, disable new ingress and scheduling, keep the schema
and all ownership, currencies, receipts, pending grants and reservations.
Resolve pending attempts and deliveries using the approved original policy;
do not clear reservations or drop guards to unblock players. Full schema
and V137 guard rollback scripts are restricted to wholly empty disposable
schemas, under table locks, with all writers already stopped. V143/V155
guards are not separately removed on a populated candidate. A partially
installed schema requires explicit operator review. No automatic cleanup,
DROP or migration execution in this pass.
