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

Only after approval, run the reviewed owner-only scheduler operator candidate.
Launch/closure use 2-second lock and 15-second statement timeouts; the existing
Chronicle finalizer has a 30-second statement timeout and retries through Jan 7.
Separate closing job runs from January 8 00:00 UTC and retries if necessary.
No job is installed by the inert handover migration. Do not run blanket migration push. Emergency disable consumes the
existing approval permanently; do not reset consumed_at to rearm.

Historical seven-day-window hosted staging rollback test, Dec 2 (repeat for the revised schedule): real pre-cutoff no-op, simulated launch
with missing approval/provenance, still-enabled Frostfall, incomplete food
backfill, success with atomic runtime attestation, consumed approval after
manual disable, idempotent grace closure and preserved archive provenance.
Independent readback: no candidate table/function, no attestations, neither
event enabled. No production writes or cron schedules in this pass.

## Final release sequence — December 17 follow-up
Do not run these as blanket migrations or install from an unreviewed PR. The
production New Year runtime remains disabled and its current claim cutoff
remains Jan 12 until the new schedule migration is approved.

1. Consolidate the exact Expo 58.1.4 package/lock correction from #2654 (already
   copied byte-for-byte to #2660). Rebuild and validate the final release head;
   any later shared-engine change must regenerate the Edge bundles.
2. Build the actual production Android/iOS artifacts from the approved release
   head. The candidate `eas.json` production profile explicitly enables
   `EXPO_PUBLIC_REMEMBRANCE_2026=true` to embed the private client capability,
   including future archive reads. This is a source change on the draft only,
   not a remote EAS environment update, store build, server authority change or
   festival activation. Verify the resolved build env and actual binary rather
   than assuming the EAS dashboard has the same value.
3. Rehearse native launch, sealed/pending/ready/archived states, small screens,
   font scaling, reduced motion, account switching and voucher redemption on
   staging. Verify real CAS and commit-time expiry protection. A passing source
   contract or native compile is not a device interaction test.
4. Review the migration candidates and exact generated artifacts. Deploy
   matching Edge code before the new Chronicle writer can expose extended
   metrics. Apply the reviewed three-day schedule-only, extended finalizer,
   redemption guard and inert handover migration in the agreed
   order, with bounded locks and readback. Do not reapply historical capture
   migrations or edit Frostfall. Keep Remembrance disabled.
5. Verify the production service-only RPC permissions, private ledger ACLs,
   capture readiness, diagnostics, and source eligibility. Run the read-only
   `remembrance-2026-source-release-evidence.sql` before deciding on source
   attestations. Dec 17 evidence: 79 Veilbreak and 187 Frostfall accounts with
   positive progression, all ten rewards from each source owned by eligible
   non-QA accounts. Enabled runtime rows have in-window update marks
   Oct 10 12:14:50.6233 UTC and Dec 3 00:00:00.117635 UTC respectively.
   The marks are not independently proven first-publication instants.
   Only if the release owner accepts these reviewed marks as evidence of actual
   release, use the separate source-attestation operator candidate, replacing
   its UNAPPROVED sentinel in the reviewed execution copy. If evidence changes,
   stop and re-review. No source attestation automatically enables Remembrance.
6. Verify `REMEMBRANCE_2026_AUTHORITY=true` in the actual production Edge
   environment after approval. Active deployed versions observed Dec 17:
   gameplay v153, coop v109; the available connector cannot read secret values
   and fetching deployed gameplay source failed. Do not infer the flag or
   bundle parity from deployment version. Confirm authenticated read is null
   before publication, and no new redemption can succeed.
7. Only with explicit owner release approval, record the private one-shot
   launch-control evidence and execute the reviewed scheduler operator script.
   The script checks the exact source provenance, current date, capture seeds,
   installed finalizer version, enabled append-only redemption trigger,
   revised disabled runtime, and original
   Frostfall/finalizer jobs. It updates the existing Chronicle job in place,
   never creates a duplicate. Launch and closure remain separately scheduled.
8. Read back the three job identities and approved commands without invoking
   them: Frostfall closes by Dec 29, Remembrance opens after it closes,
   Chronicle freezes at Dec 31, retrying every five minutes through Jan 7 on
   temporary failure; claim expiry Jan 8 00:00 UTC. Success removes the
   finalizer job; no source rows or already frozen snapshots are rewritten.

If generation is still unsuccessful at the Jan 8 retry deadline, retain
all frozen ledgers and investigate the cause. The owner may run the exact
reviewed `private.finalize_remembrance_chronicle_2026()` after the cutoff in a
fresh READ COMMITTED transaction with bounded lock/statement timeouts, after
checking the installed version and capture readiness. The immutable INSERT
ON CONFLICT DO NOTHING contract preserves existing snapshots. Do not replace,
reseed from live post-cutoff state, or regenerate published snapshots.

### Follow-up rehearsal evidence
The revised scheduler was rehearsed on hosted staging in a rollback transaction:
same finalizer job ID, no early freeze, incomplete capture fails without
removing the retry job, Jan 1 retry succeeds and removes the job. Independent
readback confirmed zero relevant jobs, source attestations and snapshots,
no launch-control table, disabled event and original staging cutoff.
The source-attestation operator default refused execution with
`source_review_required`; the production evidence query was read-only.
No production environment, scheduler, attestation or activation was changed.

### Database redemption and revised scheduler — latest hosted rehearsal
The new private candidate `remembrance-2026-redemption-guard-candidate.sql`
does nothing for an unchanged or absent 2026 receipt ledger. A new receipt
must append exactly one valid canonical reward, respect category quotas and
ownership, use an eligible account, and have source/event provenance. The
database checks the actual write-time clock and current locked event row,
independently of the earlier Edge load timestamp. Ledger deletion/rewrite and
late grants fail atomically. No client role can execute the guard functions.
The migration is a release candidate only; it is not installed on either
hosted environment. The scheduler now requires the exact guard version and
enabled trigger before registration and again before publication.

Hosted staging rollback with the actual load and CAS commit RPCs passed:
disabled/unattested/missing-source rejection, persisted pet and all four
voucher categories on a separate fixture account, stale revisions, changed
request hash, identical replay, no duplicate spending, missing ownership,
ledger deletion, exact Jan 8 cutoff, historical receipt replay after expiry,
and unrelated ordinary saves after closure. The independent readback found
no fixture accounts, no guard, no snapshots, no attestations and disabled
event. The backend HTTP adapter tests remain mocked; native authenticated
device redemption is still a release gate.

Hosted staging rollback of the complete revised scheduler passed: no
registration with missing guard, no launch while its trigger is disabled,
Frostfall overlap retries, one-shot publication and automatic job cleanup,
existing finalizer job updated in place, simulated Jan 2 recovery generated
snapshots and removed the retry job, Jan 8 closure and persistent archive
provenance. No staging job, launch approval, attestation, snapshot or guard
persisted. Production readback confirms disabled event, old Jan 12 cutoff,
zero attestations, zero snapshots, zero launch/close jobs and no new guard.

The disposable finalizer CI now includes a separate database fixture for
the voucher guard, and generates a CLI-named guard migration artifact along
with the extended finalizer and three-day schedule. Wait for the final-head
CI result before using any artifact; earlier artifacts lack this guard.
