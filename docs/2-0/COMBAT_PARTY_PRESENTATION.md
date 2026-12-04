# Combat 2.0 — portrait-first party presentation

Approved design standard: enemies on top, allies on the bottom, for cooperative
dungeons (including Q-Mode), party events, guild bosses and multiplayer world
bosses. The shared private 2.0 replay stage implements this layout. Existing
production encounter screens remain unchanged until their authorized hosts are
integrated; this document does not imply they have been migrated.

## Identity rules

| Participant | Primary artwork | Indicators |
| --- | --- | --- |
| Viewer | Selected public profile icon, class fallback | Gold border, actual encounter class/role |
| Real player | Selected public profile icon, class fallback | Actual encounter class/role, friend and/or guild badge if known |
| Player Echo | Original player's selected public profile icon, class fallback | Echo label, actual encounter class/role, explicit cached relationships |
| Generated NPC | Class combat portrait | NPC label, actual encounter class/role |
| Enemy | Existing enemy art or regional atlas cell | Enemy styling, never a player icon |
| Equipped companion | Owner-bound assist portrait when applicable | No extra persistent party slot |

Friend and guild badges are independent. If the relationship is not known,
show neither; never infer social identity from names, class or a guild crest.
The profile icon is cosmetic and must not determine combat class, role or stats.
Use one primary portrait, not a second redundant large class portrait.

## Integration contract

- `coopPortraitActorsV2` accepts existing ordered coop roster slots and explicit
  viewer-relative friend/guild member IDs already resolved by the host. A host
  maps its cached account-level relationships to encounter member IDs before
  calling this adapter. Do not fetch an account icon or social relationship per
  combatant during playback. Do not expose private account IDs in a replay.
- `CombatActorPortraitV2` reuses existing local profile/atlas, class, role and
  monster artwork. Explicit null icon selection prevents an account lookup.
- `partyVisualAnchorsV2` places one to four participants per team in centered,
  stable rows, at most two cards per row. One centered, two side-by-side,
  three front pair plus centered rear, four 2 × 2. Allies face enemies from
  the bottom. Enemy rows mirror the formation. Host roster order is fixed;
  for the three-owned-character guild boss use tank, damage, support order.
  Positions do not affect gameplay, targeting, or stats. `CombatReplayCueLayerV2` draws effects in a separate non-interactive
  overlay. Portrait inspection can be supplied by the host without interrupting
  playback; the QA fixture demonstrates the callback.
- Reserve a stable portrait/label slot; never move actors due to health, shields,
  active effects, death or relationship updates. Cards use fixed 104dp height,
  46% stage width up to 168dp (a lone enemy uses 90%, capped at 280dp),
  stable 2dp borders, 8dp row gap and 48dp arena gap. Stage heights are
  272/384/496dp for 2/3/4 rows; no changes mid-fight. A separate 58dp boss
  warning strip is reserved only for encounters with a boss.
  Portraits use a shared size/endpoint geometry, so effects avoid the name and
  health text. `projectCombatCardStateV2` accepts optional encounter/revision/
  actor/cursor-bound HP, shield and status values from the authoritative host.
  Unknown values show empty reserved lanes, not fake full health.
- A fixed 16dp feedback lane uses the confirmed event amount, signed damage,
  heal/shield styling or MISS. Latest visible cue per target; no accumulation
  or invented amounts. Reduced motion is static. Companions remain owner-bound
  assist cameos in this lane, shown only at the existing recorded assist cue.
  No extra formation slot or inferred companion hit.
- For modes with more than four participants, use a separate explicit
  viewer-focused group/summary design. Never silently omit participants and
  pretend the full raid fits into a four-slot party formation.

## Validation

Private synthetic party review uses bundled profile icon IDs, one friend, one
guild member and a player Echo with both badges. Runtime policy cases cover
NPC/monster exclusion, fallback and malformed IDs, and duplicate roster
rejection. The separate synthetic guild boss review uses three owned characters,
front pair and centered support, with selectable focus. Formation regressions
cover all 16 roster counts at six viewport widths (96 combinations), exact
portrait anchors, no overlap, stable slots and invalid state rejection.
Full mobile CI, accessibility/device testing and production release are separate gates.

## Completed dungeon replay comparison

`DungeonReplayFormationV2` connects the existing ordered cooperative roster,
completed server replay and the host's exact cue index. It uses
`playbackCombatantState` and `playbackCombatantStatuses` without creating another
network request or playback clock. `dungeonReplayEventsV2` takes only the
displayed prefix, including correct same-timestamp ordering. Casts, phases and
assist activations do not become damage. The existing inspection callback is
reused. Recorded cast duration and explicitly known interruptibility are shown;
a remaining time is shown only when supplied in a valid scoped projection.
Missing/ambiguous roster IDs fail closed.

The comparison is only loaded with
`__DEV__ && EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW === '1'`, for completed
non-anticipation replays. The original stage and playback controls remain.
The existing dungeon roster supplies profile icon IDs, but viewer-relative
friend/guild mappings still require host integration.

GuildRaidTheater / GuildPveEncounter currently expose aggregate shared boss HP
and attempt contribution, not a confirmed per-character three-actor replay.
Do not invent individual HP, healing, shields or hits from those aggregates.
The three-owned-character guild preview is synthetic until a verified roster,
actor state and recorded combat events are available. Party events also need
their authorized replay delivery/host integration. The live screens have not
been migrated or released by this pass.

Focused execution of fetched pure source with TypeScript annotations removed:
96 geometry combinations, 480 portrait endpoints, 13 dungeon prefix checks,
8 boss warning checks and 11 feedback formatting checks passed. This is not
a full TypeScript compilation, native rendering test or CI result.


## Nonpaying group engine review

- `reviewGuildOwnedCombatV2` rehearses a new one-to-three character guild
  encounter with one account, fixed tank/damage/support order, unique character
  and actor identities, distinct equipped copies and a frozen combat digest.
  It requires a privileged verifier callback and executes the same private
  engine twice under the existing verified equipment-trait authority. The
  supplied callback is NOT a deployed database ownership verifier. The boss
  input and combat duration are review inputs; no new balance curve is approved.
  This does not consume an attempt, apply shared guild damage or award anything.
- `reviewPartyEventVisualReplayV2` uses the existing V96 two-run review
  and V95 audit parity checks. Its separate display-only return leaves the V96
  envelope and V97 ledger untouched. No new public route is exposed.
- `projectGroupVisualReviewV2` returns encounter-local aliases, class/role
  presentation metadata, recorded positive outcomes and actual final engine HP
  and shield state. It hashes bounded event chunks. Raw account, character,
  equipment, input, seed and contribution data are not included. It is not a
  certificate or independently authorized public response.
- `GroupVisualReviewPanelV2` validates the expected encounter/revision,
  roster, event order and final state before rendering the existing formation.
  Its inspection modal shows final known values only; intermediate HP/shields
  and status snapshots are absent, not reconstructed from damage events.
  The panel is not yet mounted in a real authorized host. Profile icon and
  relationship attachment from a trusted public roster remains to be wired.
- Elemental pixel run arrays for all 18 frames are immutable and precomputed;
  actor and card state lookups use memoized maps in the shared renderer.
  No additional timers, network calls or new assets.

Focused direct execution of fetched mobile logic with type annotations removed
passed six supported group roster fixtures, nine invalid-payload checks, and
18 immutable frame cache checks. Added engine regressions to the existing
hidden party event workflow test file. These engine regressions, full TS
compilation, native rendering and physical device checks still require CI.
Actual guild attempt reservation, independently persisted ownership/boss kit,
authoritative snapshot delivery, production social identity attachment and
reward settlement remain separate release gates.


## Recorded state and shared device preference — follow-up

Supersedes the previous final-only state presentation for group reviews.
The opt-in private engine sidecar records completed ticks at approximately
500ms intervals (the first completed tick at zero, plus exact terminal state).
For the standard 100ms tick and 180s fight this is at most 361 samples.
The recorder has a hard 362-frame guard. It copies HP, max HP, shield and
downed state; active periodic effects and classified timed modifiers become
deduplicated presentation categories. Unclassified modifiers are not inferred.
These are sampled state summaries, not a complete per-stack status ledger.

Guild-owned and Party Event review paths compare the captured frame digests
across both deterministic runs. Canonical events, CombatResult and existing
V95/V96/V97 receipt formats are unchanged. The optional projected frame array
uses encounter-local aliases and its own chunked digest. The decoder rejects
out-of-order, inconsistent, oversized or wrong-roster frame sets.

The group panel selects the last recorded sample no later than its replay
cursor, preserves that sample's timestamp, and displays the time. No client
health prediction, extrapolation or new network polling. The inspect modal
uses the same sample and shows its classified helpful/harmful statuses.
Final-only old review envelopes still render without invented intermediate
state. Engine-side capture remains review-only and is rejected in production.

A trusted host can supply `GroupPortraitBindingV2` for the expected encounter
and revision. Duplicate, foreign, stale or enemy aliases are rejected.
Cosmetics cannot modify role, class, focus or engine data. Viewer-relative
friend/guild badges apply to party-event members; owned guild characters do
not get fake social badges. The actual authenticated roster/cache mapping
is still required.

The four effect quality choices (Off, Minimal, Standard, Enhanced) now share
one device-local AsyncStorage key. Preview and private replay components use
the same preference; explicit host overrides remain supported. Serialized
writes prevent rapid taps from saving an earlier choice and pending initial
reads cannot replace an explicit selection. Reduced motion remains separate.
The public Settings screen is not changed by this pass.

Focused execution of fetched recorder and sample-selection code with TS
annotations removed: 19 checks passed including expiry, terminal replacement,
old sample immutability, no future sample, and 361 samples in a simulated
180s/100ms tick series. This does not execute the full combat engine or native
rendering. Added canonical-result parity, snapshot digest parity, decoder,
portrait and preference wiring regression assertions to the existing suites.
Full CI, authenticated ownership/boss kit, attempt reservation/settlement,
actual profile-cache integration and Android/iOS device testing remain gates.


## Strict compiled roster / delivery review

`readCompiledGuildOwnedReviewV2` accepts only an already authenticated
account/encounter scope and an owned focus character. A privileged reader must
load one frozen encounter, the independently verified build and exact-copy
receipt inputs, and the authored boss. The adapter runs the existing skill,
equipment, and exact trait receipt compilers, rejects foreign owners,
duplicate characters/actors/roles/copies, then sorts tank/damage/support.
The existing deterministic nonpaying guild rehearsal receives the compiled
actors, not player-supplied combat stats.

`readCompiledPartyVisualReviewV2` requires exactly one viewer in the frozen
roster, uses the existing complete party compiler, and checks each actor,
character, account and receipt revision/digest against the original roster
position. It calls the existing two-run visual review. Both readers remain
unreleased and reject production execution; neither implements SQL or HTTP.

A previous optional Party Event state-frame argument was attached to only
the compiled wrapper. Both frozen and compiled entrypoints now forward it
correctly. Frame projection bounds input before mapping and copies only
explicit presentation fields rather than spreading an internal state object.

Display settings exposes the shared effect quality choice only under the
existing explicit development formation flag. It is not a public release
setting until the combat presentation is released. The legacy display,
rewards and combat remain unchanged.

Release boundary: do not use a nonpaying review as an attempt/settlement
receipt. The live aggregate guild attempt endpoint cannot derive verified
per-character contributions from the old aggregate data. Before mounting a
new endpoint, implement a service-owned transaction binding guild membership,
weekly encounter identity, immutable account-owned roster and exact receipt
revisions, account-scoped attempt capacity (three weekly event-boss attempts
per account as approved), idempotent request/receipt identity, authoritative
boss HP and actual credited damage. Recheck under database locks and settle
once; failed/stale attempts must follow the explicitly approved attempt
policy. The new reader does not consume an attempt, decrement shared HP,
grant rewards or claim to verify the real DB. No balance or payout change.

Added regression assertions using existing synthetic ten-slot compiler
fixtures, including foreign ownership, duplicate characters, absent party
source and denied verifier. Full compilation/engine test execution remains
pending. The DB port, durable replay delivery, actual roster identity
mapping, CI/Edge parity and native device validation are still release gates.


## Weekly Guild Boss settlement rehearsal

The historical guild_pve_attempts_v3 schema and its RPC use a per-encounter
account key, an account/encounter lock, an aggregate stat-based damage
estimate and a duration-scaled cap. That migration is not proof of the
current deployed RPC. Do not edit or replay it to activate the 2.0 engine.

The isolated `guild-weekly-settlement-review.ts` transition implements the
approved **three weekly event-boss attempts per account**, independent of
which owned character is focused. It rejects new reservations when the
account quota is exhausted, a previous attempt is in progress, the boss is
already defeated or the encounter is closed/ineligible. Exact retries read
their existing receipt, and an identical frozen combat digest cannot be
reserved twice. The settlement transition accepts only private engine-issued
process-local evidence, bound to account/guild/encounter and reserved combat
digest, not an arbitrary JSON replay or client damage claim.

QA accounting decision, not a released balance policy: net boss HP lost in
the deterministic simulation (floored once) is clipped to the remaining
shared boss HP; precisely the same credited amount is added to personal
contribution. Healing, shielding, overkill and cosmetic events do not
directly count as damage. One accepted reservation consumes one attempt;
a reserved attempt settling after another member defeats the boss credits
zero, not a second reward. This zero-credit policy requires approval before
live activation. Retry of an exact settled result does not charge again.

The future transaction adapter must derive the weekly event identity and
account from server authority, lock the account/week quota and shared boss
row, reconcile any legacy attempts and active reservations, and assign a
unique frozen combat seed/digest per accepted request. A single shared boss
instance must not span multiple weekly identities. Membership/window checks
and receipt/HP/contribution updates must be atomic, with a durable immutable
result binding and idempotent retry after process restart. The process-local
review map is deliberately **not** suitable as durable authority. No DB
transaction or reward writer is implemented or deployed by this rehearsal.

Focused execution of fetched transition logic with TS annotations removed
and an injected mock evidence map: 28 checks passed (three sequential
attempts, fourth rejection, duplicate reservation, retry, ownership, zero
remaining HP and clipping). Existing engine-backed regression assertions
were added and the prior test block was moved after its canonical reference
result declaration. These do not replace full engine, database concurrency,
CI, native or migration tests.


## Concurrent settlement and consolidation follow-up

Supersedes the preceding QA zero-credit reservation policy. An accepted
pending attempt that settles after another member has already defeated the
shared boss is marked **voided**, credits zero and restores the reserved
account chance exactly once. A genuine zero-damage fight against a living
boss still consumes its attempt. Exact retries read the immutable receipt;
attempt serial numbers are not reused. Legacy usage above three is retained
and blocks new reservations, rather than resetting existing usage. These
are private proposed policies, not activated gameplay changes.

The new `guild-weekly-transaction-review.ts` orchestrates a single locked
transaction with validated account/week and boss scope, an atomic
compare-and-write port, readback comparison and detached response. The
read-only command can retrieve a completed or voided receipt without the
process-local engine evidence. The port must acquire consistent account/week
and shared-boss locks, preserve legacy usage, flag pending reservations in
other encounters, and roll back all changes on failure. No privileged
database repository or durable engine evidence implementation is supplied.

A disposable globally serialized store exercises duplicate concurrent
reservation, competing boss settlement, cross-encounter pending guard,
stale-target refund, legacy over-cap guard, and exact receipt retrieval.
The focused execution of fetched TypeScript logic with annotations removed
passed 19 checks with injected mock engine evidence. Added a separate
engine-backed concurrency regression to the existing hidden Party Event CI
workflow; its execution has not yet been verified. In-memory serialization
is not evidence of SQL transaction correctness or crash recovery.

Consolidation: main and this branch had one overlapping modified file
(`apps/mobile/src/screens/SettingsScreen.tsx`). Restored the branch's file to
its exact merge-base contents to remove our preview-specific Settings edit
without overriding main's newer UI. Shared local quality preference and the
private preview controls remain. Reattach the public Display selector to
the consolidated settings implementation after review.


## Isolated PostgreSQL settlement rehearsal

The SQL in `backend/review/sql/guild-weekly-settlement-review.sql` implements
an independent PostgreSQL ledger for nonpaying settlement review. It refuses
database names other than `veldryn_guild_review`, creates its own schema,
revokes public access, and is intentionally outside production migrations.
The hidden CI workflow provisions a fresh disposable PostgreSQL 16 service.

- Account/week row lock precedes shared boss row lock; one pending reservation
  per account/week and unique immutable request and combat digest keys.
- Boss identity is bound to a single week. Legacy attempts retain canonical
  source IDs, pending flags and account/week assignment. Existing usage above
  three stays exhausted; new week is independent. This is a fixture import
  contract, NOT a verified migration of existing production rows. A pending
  legacy receipt requires reconciliation before the eventual migration.
- Persisted outcome rows bind request, frozen combat digest, result digest
  and boss HP loss. Updates/deletes are rejected. Only the test operator
  inserts these rows; no independently certified engine result writer,
  privileged production storage adapter or real authorization is present.
- Settlement uses one database transaction for attempt status, shared boss
  HP and personal credited contribution; exact terminal retries return the
  stored receipt without requiring an in-memory engine object. The proposed
  defeated-target refund is preserved. No reward writes.
- Separate PostgreSQL connections in the regression script attempt duplicate
  reservation and simultaneous settlement, then assert total credited damage
  equals the shared HP loss, one voided reservation is refunded, and retries
  do not apply another delta. Additional fixtures exercise zero damage,
  fourth-attempt denial, legacy over-cap and pending usage, week rollover,
  reservation rollback, settlement rollback and immutable outcome evidence.

Source and CI wiring were read back from GitHub. PostgreSQL was unavailable
in the current execution environment, so SQL syntax/runtime, locking and
rollback assertions are NOT yet confirmed passing. The workflow must execute
before treating this as database validation. No hosted database changes,
production schema migration, authenticated delivery, durable verified outcome
writer, balance/reward changes, or device testing took place in this pass.


## Three critical settlement follow-ups

1. Corrected malformed dollar-quoted SQL blocks found by source inspection.
   The disposable PostgreSQL workflow now also exercises the locked outcome
   writer and legacy importer. Source delimiter checks are clean. PostgreSQL
   execution remains queued/unverified, not a passed database test.
2. `recordGuildDurableOutcomeReviewV2` accepts a server-owned reservation,
   reloads its exact request-scoped frozen roster (not current builds),
   recompiles and performs the existing deterministic engine review, and
   checks engine-issued account/guild/encounter/digest/HP evidence before
   the immutable first-write/identical-retry port. SQL
   `record_verified_review_outcome` locks account/week then shared boss,
   compares the reserved digest, refuses conflicting result rows, and returns
   the stored row. The TypeScript store/reader ports still require real
   privileged persistence implementations; SQL fixtures invoke the SQL
   writer separately, not through an authenticated engine-to-DB connection.
   The private review cannot certify a production outcome.
3. `guild-weekly-legacy-import-review.sql` imports the historical composite
   encounter/account/request key from a consistent export with explicitly
   supplied encounter-to-week mapping and timestamps. It preserves pending
   and over-cap attempts, rejects unknown/out-of-window mappings and
   conflicting repeated imports, and is only permitted before new attempts
   exist. The fixture imports eight old rows, verifies a zero-row exact retry,
   and tests conflicts, cap preservation and independent next week.
   No live export or migration was performed; week mapping must be approved
   from actual event records and pending attempts reconciled before cutover.

Direct execution of fetched outcome-writer logic with TypeScript annotations
removed and mocked compiler/evidence/storage passed 12 checks. Engine-backed
regression assertions added to the existing compiled ten-slot suite remain
unexecuted here. SQL fixtures and workflows remain private; no hosted schema,
reward, gameplay or device changes.


## Approved 2.0 Guild Boss / 2.8 Guild Raid split

Guild Boss remains the account's 1–3 owned characters (one centered, two
paired, three tank/damage front + centered support), three weekly attempts
per account, recorded net HP loss and shared milestone progression.
The 5×5 guild-wide Raid is a separate 2.8 scope: one selected character
per guild member, up to 20 participants on 25 tiles; meaningful positioning,
ranges and protection/healing, asynchronous five-day preparation and
two-day battle cycle. Do not mount the grid or add its mechanics to 2.0.
This is the approved direction, not an implemented raid engine.

### Balance and economy review

The hidden `guild-owned-balance-review.ts` matrix includes all nine actual
catalog classes through four tank/damage/support lineups, all seven nonempty
subsets per lineup, three regional synthetic boss fixtures, two equipment
profiles and two specialization/seed scenarios (336 cases, 180s maximum).
Each runs the compiled exact-copy engine review; no roster-size multipliers
or fake damage. Reports median net loss, zero-damage cases, survivors,
duration, recorded heal/shield events and coverage of the historical 1000
participation floor after one or three identical hypothetical attempts.
Three-identical-attempt coverage is a diagnostic, not a population clear
probability. The fixtures are regional synthetic QA opponents, not approved
guild boss kits. CI has not yet executed the full matrix.

The historical mobile catalog is not verified production reward data.
The nonpaying reward module illustrates a 50% reduction against that
reference only (250/500/1000 personal gold becomes 125/250/500, and
100/200/400 event currency becomes 50/100/200). Do not apply a second
reduction if the live event has already been reduced. Weekly non-event
reward values are unchanged. Odd indivisible item/candy quantities are
flagged; floor values are review candidates, not approved payouts.
Three owned characters do not multiply account milestone entitlements.
33 direct calculation checks passed after removing TS annotations; actual
balance and economy review still requires measured engine results and
authoritative current rewards.

### Arena polish

Four explicit guild presentation keys reuse existing bundled Frostfall and
weekly boss artwork. Single-boss arenas use a clipped darkened backdrop
behind the existing stable cards and authored boss portrait. Private
Frostbell Herald preview uses actual bundled artwork with synthetic combat.
Group host may supply matching encounter/revision arena key only for owned
guild review. No new raster bytes, network requests or geometry changes.
Added static UI assertions; device rendering and full CI are not verified.
No production balance, rewards, assets or deployment modified.


## Ten-pass Guild Boss follow-up

1. Rechecked CI and main divergence; the 336-case engine matrix and
   disposable PostgreSQL workflow were still pending/queued. Earlier iOS
   simulator job was cancelled. No claim of measured full-engine balance.
2. Matched each trio to its exact same-lineup, region, equipment profile
   and specialization/seed solo and duo subsets. Report best solo, best
   duo, trio net loss and ratios (null if denominator is zero).
3. Reward eligibility sensitivity now evaluates 250/500/1000/1500
   contribution thresholds as diagnostics, not approved entitlement rules.
   Exact shared milestone boundaries use integer arithmetic; personal
   credited damage cannot exceed shared loss, claimed milestones are
   unique, and all candidates remain nonclaimable.
4. Added the private verified-principal receipt boundary
   `guild-boss-viewer-review.ts`: derives account from a verified host
   principal, resolves guild/week/encounter on the server, rejects wrong
   scope and returns only a sanitized nonpaying receipt. Optional
   recomputation uses the exact frozen reservation writer. It is not a
   deployed route or implementation of authentication/storage ports.
5. Disposable SQL protects reservation identity and terminal receipt
   against updates/deletes and provides an exact account/guild/week/
   encounter/request receipt reader. Added SQL regression assertions for
   wrong guild/account and terminal mutation. Execution still pending.
6. Replay timeline preparation copies/validates/freezes the bounded event
   list once for an immutable event-array reference and revision. Prepared
   streams use binary-search cursor and freshness bounds instead of
   scanning the entire stream at each playback tick. Legacy direct
   projector calls retain original validation. Appends/replacements must
   provide a new event-array reference; a changed encounter/revision resets
   the cursor. No timing/network/authority changes.
7. Validate exact canonical formation before layout; reject duplicate,
   nonfinite, foreign or noncanonical anchors; reset effects when geometry
   changes. Valid 1–4 by 1–4 formations are unchanged.
8. Duplicate, unknown, oversized actor state rows now invalidate the card
   state map rather than silently selecting a conflicting record.
9. Owned group panel exposes wrapping 44dp focus chips with selected
   accessibility state. Focus is local to the revision and changes only
   presentation; accessibility uses "Focused", not misleading "You" for
   whichever owned character is selected.
10. Added runtime/UI/engine and SQL assertions to existing suites. Direct
    focused execution of fetched logic after TS annotation removal passed
    82 checks: 14 timeline (including 5000-row parity and rewind),
    48 canonical/invalid formation, 10 reward and 10 viewer scope.
    Viewer dependencies were mocked. This does not execute full engine,
    TypeScript build, SQL, React Native or physical device tests.

The approved 2.0 Guild Boss and later 2.8 guild-wide 5×5 Raid remain
separate. No numerical boss tuning or reward eligibility change is
justified before actual measured outputs and approved live reward data.
No public routes, production database changes, deployment or device
validation in this pass.


## Consolidation and exact dungeon replay follow-up

Reconciled the only overlapping engine file with main's newer stat/cadence
implementation. Reapplied only the optional presentation sidecars; canonical
combat result and main's new cadence logic remain unchanged by those hooks.
Created a two-parent merge commit `4a5aaddb54454167534edfa006ff4b650915728d`
on this feature branch from pinned main
`d865d24a68717b27b170301fa81b4db8214b708f`. Compared the merge tree with
that main commit before advancing the feature ref: exactly the expected
58 feature paths, zero commits behind pinned main. No write to main.

The dev-only dungeon comparison prepares one immutable action timeline
and cue-index visibility counts. Binary timestamp search is capped by the
exact displayed cue count, so later same-timestamp actions are never
revealed early. Prepared arrays are reused, the host memoizes ordered
roster, and replacement of a bounded replay resets visual history.
Reduced-motion effects clear on cursor or consumed-index changes.
Time-only status intervals are hidden during ambiguous same-timestamp
intermediate cues rather than guessing which action applied them. This is
conservative presentation behavior; no production dungeon playback changes
beyond stable roster memoization.

Backend group/guild review and mobile group decoder now check class/role
against the catalog. Solo display projection chunks the revision digest
for more than 1024 events (up to 5000); shorter streams keep the original
revision calculation. The canonical combat receipt format is unchanged.

Direct execution of fetched pure source with TS annotations removed:
37 dungeon prepared/prefix parity checks (5000 input cues, 4000 visible
actions, equal timestamps, rewind, malformed order, immutable copy).
Five solo projection checks using a mocked bounded digest passed, including
5000 rows, repeat revision, late-event change, short-replay compatibility
and over-cap rejection. Added actual compiled runtime/UI and backend
regression assertions; their execution is still required.

Balance matrix results, current deployed reward verification, SQL concurrency,
authenticated production storage, and signed native testing remain open.
Do not tune rewards/balance without measured evidence; keep 5x5 guild Raid
in 2.8. No production deployment or database changes.


## Release gate follow-up — 2026-12-04

- iOS native validation run 47371820505, job 145176422396: unsigned
  release simulator compilation failed in Metro because
  `guild-raid-art.ts` referenced an untracked
  `assets/guild-bosses/frostbell_herald.webp`. Corrected it to the tracked
  existing Frostbell Herald portrait used by the private arena. No new
  image bytes. Read back the feature tree and checked all 19 static
  requires across both guild artwork modules for exact path/case and
  nonzero blob size (19/19). Added dependency-free filesystem preflight
  to iOS native and Mobile UX workflows. Actual rebuild not yet verified.
- Reintegrated the shared device quality selector into the consolidated
  Display settings behind the existing dev-only formation review gate.
  Four options; reduced-motion precedence; no production activation.
  UI contract assertion added. Do not expose a public setting until
  the corresponding renderer is released and localized/device-tested.
- Read-only production catalog inspection on December 4 confirmed
  deployed `claim_guild_pve_v1` still uses the original event payouts:
  personal gold 250/500/1000, currency 100/200/400, candy 1/1/2,
  treasury gold 5000/10000/20000, XP 150/300/600. Personal contribution
  floor remains 1000. Existing historical reference values are therefore
  consistent with the deployed function at the observation time; the
  proposed 50% reduction has not been applied in that function. Do not
  claw back prior rewards. Indivisible candy/material rounding, earned
  milestone carryover, per-account claims, treasury once-per-encounter
  awards and the actual cutover still require review.
- Deployed attempt cap is duration-based (3 to 9), not a fixed seasonal
  weekly quota. Current Frostfall interval Dec 3–27 UTC has cap 9 and both
  active encounter rows were marked HP-tripled. Current ordinary weekly
  encounters Nov 30–Dec 7 UTC have cap 3. Aggregate read of the active
  encounters: Frostfall 22 attempts across 7 account-weeks, 2 account-weeks
  above 3, maximum 9, zero unresolved; ordinary weekly 24 attempts across
  10 account-weeks, zero above 3, maximum 3, zero unresolved. These are
  point-in-time aggregate observations, not migration records. No player
  identifiers copied to the repository.
- Corrected the offline importer to support multiple explicitly mapped
  half-open week intervals per legacy encounter. Reject overlapping
  intervals and any attempt without exactly one match. Preserve canonical
  source identities and immutable prior imports. Added a synthetic
  boundary attempt, overlap and end-fence fixtures. Read-only staging
  PostgreSQL CTE passed 5/5 interval cases; this does not execute the
  importer or validate concurrency. The production seasonal encounter
  itself must be split/reconciled into approved weekly boss scopes before
  cutover. Proposed UTC Monday boundary matches current weekly reset;
  exact seasonal week windows still need approval. No DB writes.
- Full 336-case balance matrix, integrated TypeScript/CI, actual
  PostgreSQL race tests, authenticated production settlement integration,
  signed iPhone/Android tests and release builds remain pending. No
  measured balance changes or production reward/attempt changes. Keep
  guild-wide 5x5 Raid in 2.8.
