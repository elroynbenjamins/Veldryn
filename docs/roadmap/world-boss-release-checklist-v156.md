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

## V157 compatibility update

- Source implementation adds the existing native Herbalism, Processing, Alchemy and Faith foreground activity paths to the same locked gameplay bridge. World Boss gear applies only to mining, woodcutting and fishing. Native-to-gathering transitions freeze a new snapshot at the new start; gathering-to-native transitions settle and close the old snapshot atomically. No retrospective adoption of untracked ore/wood/fish activity. Native activity requires actual external custody proof. Added ordinary Forge craft/claim/cancel/move/prerequisite actions, travel and limited UI preferences to the non-queued path, still requiring standard commit/commerce certification.
- Travel's nested settlement now receives the same trusted gathering hook. Existing callers without the hook retain prior behavior. Native/ordinary actions with mixed or active gathering queues outside the existing queue allowlist remain blocked. Combat, training, exploration, companion actions and switches involving native foreground work are not integrated. No broad safe fallback, no production route. All of these transitions require targeted validation, including portable reservations and material/gold refunds, nested claims, queue boundaries and actual persisted receipts.

## V158 — ordinary solo combat candidate

Non-queued ordinary hunts now use the same normal command transaction and receipt as gathering. Gather-to-hunt closes the frozen gathering snapshot; hunt-to-gather creates a fresh one. Existing ordinary hunts retain their saved tree for settlement; new hunts require explicit staging policy and a revision-bound same-connection read of the saved combat slot, with compact skills only under their independent cutover. Empty slots follow existing semantics. The post-auto-loadout companion is checked against legacy and relational Scouting custody before commit. Host must prove reciprocal writers including choice and companion custody. Guard review, story/regional bosses, training, companion commands, Exploration, mixed queues and native roster switches remain outside this slice. No compile, tests, generated bundle rebuild, live host or deployment. All release gates remain open.

## V159 — companion commands and Scouting writer boundary

The candidate admits explicit companion recruitment, equip/unequip, level, ascension, mastery, housing/sanctuary upgrades, technique, bond rewards, training/essence claims, codex/showcase and legacy assignment claims only behind a new staging policy and host custody gate. The same normal save/receipt and gathering settlement transaction is used. Relational Scouting reservations are checked under the locked save; parked combat and settlement-free training receive conservative guards. Reserved companion progress and new equip overlaps are checked before commit and on readback. Retired dispatch, Trials and special battles remain closed in this bridge. Modern Scouting remains its own authoritative ledger: the hosted QA store accepts an optional same-connection mutation fence, with a World Boss candidate guard that permits reads/retries but blocks new writes during unresolved raid reservation, any gathering snapshot, or foreground/parked activity. This is a conservative interim fence, NOT simultaneous Scouting/gathering integration; host selection and installation still required. No runtime flags or deployment, migrations, tests or compilation.

## V160 — concurrent Scouting and foreground gameplay candidate

The hosted QA Scouting store now accepts a mutually exclusive V160 prepare-write hook. After an unpublished mutation preflight and under its existing account/save/ledger locks, the World Boss bridge validates actual activity authority and uses the ordinary claim command, frozen rate, canonical commit and internal receipt on that same connection. It rereads save/wallet/revision, recomputes Scouting against the settled state, then commits the existing Scouting ledger and save. Both writes roll back together. No foreground activity cursor or parked save may be modified by the Scouting projection; pure unchanged-save mutations need no foreground claim. New internal receipt namespace is blocked from the external candidate path. The staging assembly exports the hook and requires explicit concurrency policy, reciprocal custody and client refresh certification; actual runtime mounting remains pending. Raid reservations, parked foreground activities, queues, Guard review and untracked legacy gathering remain restricted. Failed initial affordability preflight still requires manual claim/retry; no replay is charged or granted twice. No compilation, tests, generated bundle rebuild, migration, production wiring or deployment.

## V161 — story boss transaction and regional receipt custody

- Fallen Knight story and weekly rematch commands now have a staging-only ordinary gameplay lane. Independent revision-bound tree/compact skill policy, canonical battle, tonic and weekly reward semantics, region-boss loadout and post-selection companion custody; the same normal receipt and frozen gathering settlement apply. The trusted boundary stops the prior foreground activity through the usual refund path (Faith/Alchemy/Processing escrow included). A story gate with no actual battle rolls back this stop. No World Boss bonus is applied to boss damage. Legacy ordinary callers keep their prior behavior.
- Added optional concrete regional receipt reader alongside (not instead of) the host's additional combat authority. All unresolved standard/elite/boss receipts and victories with unpaid eligible regional gem receipts block new World Boss/foreground operations. Read under party-account plus a nonblocking regional account lock. The unapplied V161 SQL guards new regional reservations and new regional gem settlements using the existing V137 reciprocal exclusion; committed retries are not new acquisitions. Requires V137 first, exact guard readiness and a host writer audit. Rollback removes only V161 triggers/functions.
- Sand Tyrant remains on the separate regional API. Safe atomic foreground-to-regional start/resolve and client routing remain pending. Frost Wyrm has a simulator on this branch but no entry in the actual regional encounter catalog; not advertised as integrated. Old victorious receipts missing gem settlement may require explicit reconciliation. No arbitrary expiry, no synthetic receipt or reward. No migrations, compilation, tests, generated bundle rebuild, PRs or deployment.

## V162 — regional API atomic start / resolve candidate

The existing authenticated regional route can now select a staging-only writer via the same stable account cohort as ordinary gameplay. For new regional starts, a pinned connection acquires party-account and the regional lock (nonblocking reverse-order protection), checks account erasure and V161 guard presence, reads the saved request receipt before any stop, verifies the active character and excludes parked activities/queues. It stops the existing supported foreground through the canonical command, frozen rate and normal receipt, then calls the existing regional runtime on an explicit same-connection RPC allowlist with independent tree/skill cutovers. A failed gate, cooldown, tonic or reservation rolls back the stop. Existing request replay never stops activity or consumes tonic. Resolve uses the same canonical simulation and regional gem settlement within one transaction; previously settled replays remain available, but interrupted old receipts with conflicting activity need operator reconciliation. Existing normal accounts remain on their normal runtime; missing candidate hook fails closed. Sand Tyrant and currently catalogued standard/elite encounters only; Frost Wyrm catalog/content routing remains pending. Requires staging host mounting, RPC/receipt compatibility, V161 guards and mobile refresh/retry validation. No tests, builds, migration, production wiring or deployment.

## V163 — mixed foreground queue candidate

Explicit opt-in extends V140 to Mining/Woodcutting/Fishing, Herbalism, ordinary combat, Faith, Alchemy and Processing queues. Existing queue reducer owns readiness, auto travel, loadout, escrow, offline caps, recovery and reward semantics. Per-launch frozen gathering binding, neutral Herbalism rates, exact goal-clock rebasing, final atomic snapshot replacement, and all-mode custody proof. Same-connection saved tree/compact skill and Scouting/legacy companion preflight for new combat handoffs; post-loadout verification before actual launch; invalid build pauses rather than replacing an already frozen hunt. New combat before cutover pauses. No legacy Exploration or Guard review. Forge remains its separate crafting queue. Mixed queue preview shares the same planner, no writes. Existing gathering-only policy remains default. Still blocked: cross-roster mixed queues, Scouting or regional starts while a queue is running, unrelated gameplay commands during queues; host certification, integration with later main changes and validation. No tests, builds, migration, production wiring or deployment.

## V164 — extended roster switch / parked mixed activities

Default-off policy requires V163 and ordinary combat authority. The ordinary candidate now routes character selection ahead of the queue-only command restriction. Exact outgoing active and incoming parked scope, external custody and per-character gathering snapshot proof; selected combat companion custody before/after. Outgoing canonical claim may advance a mixed queue and replace its gathering snapshot; both the claim and selection share one transaction and internal receipt. Incoming activity is not settled, restarted or re-frozen: its exact cursor, frozen tree, queued goals, recovery flags, carried inventory/overflow, skills, equipment and wallet are checked through the result and readback. Canonical idle/out-of-combat HP recovery is allowed; combat HP may not change on selection. Both character wallets and both snapshot digests are rechecked. Existing V139 gather-only behavior remains default. Native account-wide progression, shared bank, timed bonuses and other shared systems retain canonical semantics; parked rate isolation across unrelated account changes is not established by this pass. Scouting/Regional concurrent queued and parked writes remain restricted; Guard review, legacy exploration, class drills and untracked gathering remain excluded. No staging mount, build, tests, migration, production wiring or deployment.

## V165 — cross-system queued foreground / dormant roster boundary

Default-off policy builds on V164. Hosted Scouting mutations may settle a supported mixed foreground queue through the canonical claim and exact snapshot planner before recomputing the ledger operation on the fresh save; queued handoffs and rewards remain in the canonical normal receipt. Scouting itself may not alter the settled activity, queue/recovery/paused state, selected companion or parked snapshots. Regional entry can settle and stop a supported mixed queue through the same command path; its remaining pending entries are retained, not automatically restarted after combat. Reservation/tonic and result/gem writes must preserve the idle queue and dormant parked lanes. The existing regional account-wide exclusion still disallows any outstanding gathering snapshot. Dormant parked characters can retain queued entries and combat-recovery flags, but active parked earning, legacy training, legacy exploration and untracked snapshots fail closed. No attempt to claim all parked heroes or retroactively reprice shared bonuses. Regional stop retains canonical stop behavior (a natural handoff during the preceding settlement may consume a queue entry before stop); no new resume policy. Existing default behavior remains unchanged except tightened hosted Scouting save-projection invariants. First Scouting affordability simulation still precedes settlement; client revision and receipt recovery must be verified. No tests, builds, migration, production wiring or deployment.

## V166 — narrow parked gathering shared-input isolation

A separate default-off hosted Scouting opt-in permits a parked character's ordinary Mining, Woodcutting, Fishing or Herbalism to remain active during compatible Scouting writes. Require a real character/wallet, validated existing gathering binding where applicable, explicit frozen Exploration level and account scope, no active queue/handoff/recovery/legacy training on the parked active lane, no orphan/duplicate snapshot. The existing captured Exploration level remains authoritative for elapsed time; the next normal claim can capture the new shared level. Do not copy or freeze an entire account or simulate a parked reward. Compare the entire parked roster, shared bank/settings/remainders and all non-character-local save fields. Shared account keys are fail-closed except the validated monotonic Exploration XP mirror and companion-only material/essence/bondstone balances; compare permanent multipliers in the actual parked lane as a second check. Recheck original->foreground settlement->recomputed Scouting result in the same SQL transaction, including when no foreground settlement was needed. Any unsafe change rolls back the normal receipt and the Scouting write. This intentionally does NOT promise that all Scouting reward claims can proceed with active parked heroes: shared companion mastery/progress, pets, supplies, mastery, bank use, other account changes, active parked combat/crafting/queues, regional entry and unrelated writers remain outside the exception. No implicit retroactive repricing or background claim-all. Requires host audit, validation and future broader per-character settlement design. No tests, builds, migration, production wiring or deployment.

## V167 — common-clock roster settlement for hosted Scouting (candidate)

Separate default-off option on top of V164/V165. For a real Scouting mutation with active parked heroes, verify all owned roster lanes, wallets, gathering bindings and external/companion custody on the locked connection. Traverse the original parked roster order using the existing canonical claim+switch path, with the original transaction clock fixed for every step; restore original selection and roster order. Each active lane can be claimed at most once, retains normal continuing activity/queue semantics, and must be stopped or have its cursor exactly at the common boundary. The original Scouting write recomputes from the final canonical save with verified revision delta (at most six internal commits for three heroes). Reserve the internal request namespace; all receipts, contributions, wallet changes and the Scouting mutation share one transaction. Idempotent Scouting replay returns before traversal.

Conservative inter-lane guard: before any still-unsettled active hero's claim, compare its original/current projected local state, shared account state (with canonical character seasonal view), bank/settings/remainders, and roster progression inputs. If an earlier claim changes these shared inputs, roll back the entire operation rather than reprice unsettled time. This makes the candidate useful for one active parked hero with idle foreground, and compatible multi-active cases; it does NOT guarantee all combinations, especially simultaneous claims that change mastery, shared rewards or bank. No independent rate-snapshot merge, no claim-all policy for arbitrary writers, no regional entry exception; legacy drills/Exploration, Guard and untracked gathering remain excluded. V166 remains selectable when this new option is off. Requires real commit/wallet/client refresh verification and eventual stronger per-lane shared rate snapshots. No tests, builds, migration, production wiring or deployment.

## V168 — per-character gathering reward proof (candidate)

Default-off extension to V167. Capture a transaction-local, immutable reward proof for straightforward Mining/Woodcutting/Fishing/Herbalism at the original common clock and authoritative prepared projection. Bind account, hero, target, original cursor, gathering snapshot digest, offline allowance, current target profession multiplier and exact canonical claim reward including that hero's affinity XP and material remainders. Re-evaluate the proof against the freshly prepared active lane before its canonical claim, and compare the actual command reward before commit. No separate persisted grant, no client-provided rate, no replacement of the current account ledger. Other character XP and unrelated monotonic profession mastery records / long-term counters may advance if the relevant gathering inputs, offline cap and reward proof remain unchanged. Other reward remainders may change only outside the exact protected keys. All other shared save/account fields remain protected, including bank, entitlements, collections, supplies, companion progress, weekly orders and event state. Any mismatch rolls back the outer Scouting transaction. Exclude queues, goals, active idle rules, meal splits, Guard, combat, crafting and active Forge jobs from this relaxed path; V167 strict comparison remains for them. This is a narrow verified equivalence path, not a complete persistent bonus snapshot architecture, and may still reject most multi-active settlements when shared reward/progression ledgers change. Host proof, compile and integration validation pending. No tests, builds, migration, production wiring or deployment.

## V169 — ordinary combat and finite timed crafting reward equivalence (candidate)

Independent default-off extension to V168. Capture the canonical shadow claim at the original prepared common clock for ordinary hunts, alchemy and processing. Verify mode, account/character, activity cursor and frozen build/escrow, absence of gathering binding, offline cap, permanent multipliers, relevant profession yield and combat species/family damage/material bonuses, companion contribution and effective combat stats. Keep the actual shared XP/gold/material remainder keys protected; do not rename, copy or reset them. Compare exact canonical reward (including food, HP, kills, completion times, progress, next escrow, tree/cooldowns and material remainder results), and selected post-claim lane outcome. The actual command must match before commit. Unknown shared state stays protected: only monotonic profession, monster/family mastery and long-term counters may differ, and only if applicable rate and reward proof stays equal. Shared bank, collection, timed supply, companion progress, mastery material remainders, and all other account fields remain strict. Other character XP can change only if derived proof remains identical. No shadow grants or separate persistence. Exclude active goals, idle rules, queues, Guard, active meals, Forge jobs, seasonal Winter Hearth processing and shared Faith from relaxed verification; existing strict guard remains available. This is transaction-local equivalence, not a persisted across-session bonus freeze. Simultaneous claims that modify protected shared ledgers still roll back, and full multi-character compatibility is not established. No tests, builds, migration, production wiring or deployment.

## V170 — Faith ownership and mixed queue replay proof (candidate)

Default-off extension to V169. A migrated, ordinary Faith reservation can use native reward equivalence with exact per-character seasonal XP remainder, account Faith progress, Holy Water consumption/refund and final reservation. No change to XP curve, water cost or one-owner policy. Validate modern activity reservation and optional legacy practice mirror across all roster lanes; reject orphan/mismatched/duplicate escrow. The mixed queue planner now checks account Faith custody on preparation, launch and final snapshot even without the new roster replay gate; an occupied Faith launch pauses rather than reserving water for a second hero.

For supported mixed queue lanes, retain a transaction-local original prepared projection and original gathering binding digest. Once the lane is selected under lock, prepare a separate canonical queue planner for a discarded replay at the same clock, current verified tree revision and identical command/options. The real claim has an independent planner. Compare exact reward segments, contributions, queue, pause/recovery state, final character, inventory, bank, skills, world/quest progress, escrow, shared remainder results, gathering launch sequence and final snapshot digest before committing. Only monotonic unrelated profession/mastery/counter progression may differ before a later replay; all other shared fields and remainder values stay strict. Account-wide Faith XP, bank, event/candy, companion, weekly orders or other changed protected inputs still block unless the strict existing path applies; no relaxation for legacy Faith, Guard, active meals or concurrent Forge. The proof uses the currently verified queue tree at selection (not a historical parked tree RPC); same account lock and tree-writer exclusion must be audited by host. No shadow writes. No tests, builds, migration, production wiring or deployment.

## V171 — Frost Wyrm level-60 regional candidate

Register BOSS_003 / ZONE_015 as REGCOM_FROST_015_BOSS with direct level-60 gate, rather than reapplying legacy level conversion. Candidate-only start gate, same atomic regional writer, current active hero and relational level, published REG_003 Wyrmspine/boss records, and eight completed Frostmarch story steps for the same active content version (FRQ_008 unlocks the boss). Reuse existing Tier V readiness, full-health snapshot, selected Stat Tree/compact skills, optional carried tonic, story phases and launch-60 calibration candidate without authoring new combat numbers. Freeze distinct frost-wyrm-launch60-v171 balance version in reservation; require it at resolution and prohibit fallback to the generic engine. Sunscar catalog and legacy receipt behavior retained; existing 5-minute per-encounter cooldown and shared three-regional-boss-wins-per-UTC-day cap unchanged. Candidate cadence exposes descriptor only when enabled; mobile descriptor exported separately, no UI button yet. No ZONE_015 gem source authored, no rewards invented, no Frostmarch victory-to-story/Ashlands unlock mutation: decide those separately. Direct access query uses existing read-only registry/progress tables under candidate account lock, no new RPC or migration. Verify actual active content, story progression availability, level-60 calibration, client wiring/recovery and schema privileges before enabling. No tests, builds, migration, production wiring or deployment.
