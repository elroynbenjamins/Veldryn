# Chronicle 2026 capture-only release candidate

This independent database-only candidate is split out of PR #2070 because the live receipt retention window is approximately seven days. It does not activate the festival, grant rewards, expose RPCs, require mobile changes or require generated Edge bundles. Keep the candidate SQL outside automatic migrations until disposable CI and representative full-schema tests pass.

The canonical storage candidate, extractor fixtures and concurrency fixtures originate in #2070. After this candidate is reviewed and merged, reconcile the shared files in #2070 against main rather than installing a second copy of the same schema. The later authority/read RPCs depend on this schema.

## Verified live receipt shape (read-only audit)

The current live stored primary-resource records use activity.kind, reward.items arrays containing itemId and quantity, and reward.kills. Segmented activityResults exist. Observed primary IDs match the explicit allowlist; incidental ASTERFALL_MINERAL_ESSENCE and ASTERFALL_BOTANICAL_ESSENCE must not be counted. Do not infer the finished activity from state.activity (which may already refer to the next queued action). Historical data remains partial.

## Deployment gate

1. Run isolated SQL fixture and two-session cutoff check. Inspect current production table shape, receipt retention, existing migration names and trigger conflicts. Verify historical QA provenance and representative full-schema backfill/per-write cost. The bounded installation transaction aborts rather than waiting indefinitely for a table lock.
2. Generate the actual migration using the repository/Supabase CLI migration workflow after review; no automatic migration or live installation is authorized by this draft. Schedule a low-traffic installation and observe gameplay p95 latency, receipt commit errors and lock waits.
3. Read back the installed trigger, capture rows and aggregate checks against retained receipts; verify no public grants. Compare per-account totals without exporting private data. If capture harms gameplay, disable only its receipt trigger in a reviewed bounded transaction; retain captured ledger rows, then repair and backfill the still-retained gap. Never drop the ledger as a routine rollback.
4. Schedule the immutable finalizer after Dec 31 00:00 UTC only after end-to-end testing. No scheduler is installed here. Future festival UI/authority must remain disabled until #2070 is ready.

## Two-phase deployment revision

A bounded read-only live-schema benchmark on Dec 1 inspected 8,769 currently retained eligible receipts; a SQL projection of the extraction logic took 5,619.732 ms (not a write/trigger benchmark). The receipt relation was approximately 220 MB. Four existing AFTER INSERT triggers are enabled. No Remembrance storage relations existed and the festival was disabled. The original whole-history write-blocking install lock is therefore replaced with a short DDL/trigger installation and separate online backfill.

After disposable CI passes, the pinned Supabase CLI prepares a migration artifact byte-for-byte identical to the validated SQL. The workflow never links to a hosted project, deploys or commits the migration. Promote only the reviewed artifact to the migration history after representative full-schema tests and deployment approval.

**Production operator sequence (not executed):**
1. Verify current receipt schema, trigger compatibility, free capacity, migration history, role grants and latency baseline. Confirm the capture relations do not already exist. Use the exact reviewed migration in the normal controlled deployment path, not a blanket push of unrelated migrations.
2. Install-only migration uses a two-second lock timeout and thirty-second statement timeout. No historical receipt scan occurs under the write-blocking installation lock. Verify the trigger is enabled, private grants are denied, and the singleton has an installation timestamp with null backfilled_at.
3. Immediately invoke the owner-only backfill in a separate transaction: set a bounded statement_timeout (e.g. 30 seconds) and lock_timeout (e.g. 2 seconds) and call private.backfill_remembrance_2026(). Commit and read back backfilled_at and tracked_since. It has no write-blocking receipt table lock, deduplicates against live capture, and can be retried before cutoff. A failed sweep rolls back rather than certifying an incomplete history. Keep watch on database CPU, locks and gameplay error/latency rates. The live trigger remains installed during a backfill retry.
4. Verify aggregate extraction totals against retained receipts; avoid exporting player-level records. Check the write cost and failure behavior with all four real receipt triggers in a representative full-schema environment before production. A capture trigger exception would currently reject that receipt transaction; this must be deliberately validated and addressed if unsafe, rather than silently dropping data. If deployment is unhealthy, use a reviewed bounded trigger disable, preserve the ledger, and repair/backfill before the cutoff.
5. The finalizer now rejects missing backfill completion. It still waits for pre-cutoff receipt transactions and excludes post-cutoff activity. Schedule it only after end-to-end testing and review the job identity, timezone, retry policy and post-run checks. No live scheduler, release attestation or festival activation in this candidate.

The fixture verifies capture-before-backfill, repeat recovery, recovery while an unrelated receipt writer is open, incomplete snapshot refusal, and prior cutoff/immutability behavior. Full production-equivalent write/load testing remains outstanding.
