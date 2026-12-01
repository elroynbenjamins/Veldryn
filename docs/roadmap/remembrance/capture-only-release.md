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
