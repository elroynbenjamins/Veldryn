# Veldryn 2.2 World Boss — release checklist V156

Status: **NOT READY FOR RELEASE**. Branch source only. No tests, database
migrations or deployment performed for this pass. This checklist supersedes
scattered readiness summaries; the detailed V142 handoff and V155 database
order remain authoritative for implementation specifics.

## Owner decisions retained

- Five preparation days, two battle days, seven recovery days.
- Realm-wide contributions; 25 Premium Currency across personal milestones.
- Cosmetic set price 250 Premium Currency; no Sigil conversion.
- 10% gear from earned chests; guaranteed randomized shop gear, missing slots
  first. Current provisional 80 Sigils / one purchase per featured event.
- First HP 125% of approved damage forecast, not an actual selected value.
- Earned rewards retained; expired shops remain closed.

## Gate A — code and scope

- [x] Candidate implementation and single staging assembly exist.
- [x] Shared canonical command hash, preparation and standard commit path.
- [x] Explicit no-write rejection for unsupported gathering preview commands;
  transport/SQL uncertainty still retains the pending request.
- [ ] Compile exact branch head, verify all imports/contracts/generated bundles.
- [ ] Expand normal gameplay coverage or implement a proven reciprocal routing
  fence. The selected-account preview is NOT a complete ordinary writer:
  combat, crafting, companion and other commands remain outside its scope.
- [ ] Complete private commerce authority and normal guild quest telemetry.
- [ ] Connect authoritative gathering preview to actual client gameplay display.
- [ ] Review queue transitions, parked characters, activity cursor and
  normal/other-writer compatibility; no silent legacy activity adoption.

## Gate B — staging-only integration

- [ ] Approve V155 SQL sequence; establish real erasure gate provisioning.
- [ ] Install dedicated private SQL pool with real one-connection transactions.
- [ ] Certify actual schema permissions and function/trigger definitions.
- [ ] Mount authenticated route and stable, exclusive staging account selection.
- [ ] Verify ordinary gameplay and external writers cannot bypass reservations
  or frozen gathering snapshots. Do not select real player accounts.
- [ ] Establish actual commerce, roster, regional and other combat authority.
- [ ] Approve event calendar, HP targets, contributors and secret management.
- [ ] Register operator jobs only after delivery and identity validation.

## Gate C — economy, UI and assets

- [ ] Approve final shop price/limit and first-event HP using real data.
- [ ] Verify 20 registered gathering icons visually and find/complete ten
  missing Fishing registrations, three boss portraits and twelve premium
  cosmetic pieces. Verify cache/currency/shop art and native ownership.
- [ ] Localize candidate panels and error/status copy.
- [ ] Verify mobile layouts, account isolation, accessibility and reduced motion.
- [ ] Verify actual acquisition, equip, rate, queue, switching and receipts.

## Gate D — targeted validation, later

- [ ] Authoritative save and wallet CAS; rollback on receipt/snapshot failure.
- [ ] Concurrent raid starts, late settlement, interrupted/cross-device recovery.
- [ ] Donation cap, personal catch-up, milestone and purchase idempotency.
- [ ] Gear roll/missing slot protection, actual entitlement and delivery retry.
- [ ] Previous-event reward reconciliation, retention and old receipt replay.
- [ ] Ordinary writer reciprocity, erasure and account/character cascades.
- [ ] Exact-head staging device QA and approval before any production rollout.

No gate is certified by this document. Keep flags off. No bulk deletion or
destructive rollback after any event row exists. Unsupported ordinary
gameplay is a hard release blocker, not a feature to hide from players.
