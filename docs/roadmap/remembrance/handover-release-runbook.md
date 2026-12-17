# Remembrance 2026 handover (release candidate)

The candidate is inert on installation. It contains no cron.schedule, no event
enable outside the guarded function, and no automatic source-event attestations.
Do not promote/install until disposable CI and hosted rollback review pass.

## Operator gates (all required before arming)
- Matching released production Edge bundles, server authority flag and mobile
  build flag; authenticated staged reads, native UI and redemption rehearsal.
- Review actual Veilbreak and Frostfall publication evidence. Insert each source
  attestation only from verified operational records, within that source's
  actual release window; planned dates or prelaunch QA are not evidence.
- Check all six capture/seed readiness records, current private ACLs, the existing December 31
  finalizer job, the event's exact schedule and retired expedition mapping.
- Confirm Frostfall closing automation is intact. Do not edit Frostfall from
  the Remembrance routine. Freeze the reviewed launch commit and evidence.
- Record owner approval in the private launch-control row; do not allow clients
  or service_role to create approvals. The release function does not itself
  prove mobile store availability or Edge configuration: these are operator gates.

Only after approval, prepare bounded owner-run cron invocations with 2-second lock
and 15-second statement timeouts; retry during the launch window, unschedule
on publication or when the launch window ends. Separate closing job runs at
January 8 00:00 UTC and retries if necessary. Neither job is installed by this
candidate. Do not run blanket migration push. Emergency disable consumes the
existing approval permanently; do not reset consumed_at to rearm.

Historical seven-day-window hosted staging rollback test, Dec 2 (repeat for the revised schedule): real pre-cutoff no-op, simulated launch
with missing approval/provenance, still-enabled Frostfall, incomplete food
backfill, success with atomic runtime attestation, consumed approval after
manual disable, idempotent grace closure and preserved archive provenance.
Independent readback: no candidate table/function, no attestations, neither
event enabled. No production writes or cron schedules in this pass.
