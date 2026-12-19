# 2.0.5 talent integration — private Major/bridge candidate

Base: 30376e8964d2e1e673a61ae8a613c19bc9869c41. Source: feature/stat-tree-2.1-specialization-mastery, selective port.
No production activation, migration, balance changes, stat graph replacement, mobile board changes, or bundle rebuild in this pass.

- 81 candidate Major and bridge talents use stable existing node IDs and the current constellation allocation compiler. The original 27 mastery/Keystone definitions are retained for design comparison only: the candidate authority will not issue any of them because existing Keystones already grant live Gem 2.0 families.
- Pure runtime, charge state, cap/synergy math and preview text are imported without changing their previous numbers. Preview copy is not connected to the released UI. Names are provisional and not the current node names.
- Candidate authority is in-process only and validates class, level, graph, point budget and policy version; callers must eventually perform trusted database ownership and saved-loadout revision checks. No request-body adapter or active consumer.
- Added current-graph normalized-event test for every Major and bridge, source/recursion rejection, charge retention, deterministic replay, and every live Keystone's retained gem family. Existing pure charge and synergy fixtures are also ported. Tests must be executed in a full checkout; not claimed passed by source inspection.

## Remaining release gates

1. Run targeted compile and these three fixtures; reconcile with live engine and native gem provenance before any actual application.
2. Author a bounded static-vs-talent reward budget and decide replacement (not duplicate stacking) for the 27 Keystone candidates. Preserve current policy and saved builds until migration is reviewed.
3. Integrate server-confirmed immutable combat snapshots and deterministic activity settlement/replay across ordinary hunts, regional bosses, dungeons and other supported modes. No generated secondary procs or resource recursion; gem and talent caps must be reconciled in actual native engine phases.
4. Add server-confirmed node labels and descriptions to the current visual board, feature gated. No preview claims on live saved trees.
5. Native tests, matched class/role/tier balance matrix, generated bundle parity, staging and explicit release approval.

## Tester UI and repeatable verification

- The existing local-only tester modal opts into candidate descriptions on the existing board. The ordinary board defaults to no preview; confirmed totals also suppress preview. Existing Keystone gem descriptions remain intact; any proposed replacement is explicitly labelled not active. No change to graph, saved allocations, points, or production behaviour.
- `cd backend && npm run test:talents-2.0.5` compiles the backend and executes the three focused fixtures. Direct checkout from the available runtime failed DNS for github.com; this command has not yet been executed. Mobile render/typecheck remains pending.

## Pass 2 — private incoming-damage hook

- Restore the missing checkpoint contract imported by the isolated runtime, and exclude V2_MASTERY/MASTERY_ resource generation in both current server and compact runtimes. Added server regression assertions.
- Private shared-engine solo nonboss review now accepts only selections whose conditional nodes are damage_taken -> damage_reduction. It rejects mixed authorities, gems, alchemy, persisted state, unsupported selections, forged/changed input and production. Native enemy direct actions only; actual surviving HP loss primes a timed, source-deduplicated mitigation window that applies on later actions, never to the triggering hit. No shield, retaliation, DoT or true-damage hook, no live compact hunt settlement or reward route.
- Added matched engine fixture for Knife Dancer Veiled Edge, deterministic replay, unchanged control, exact input identity and unsupported selection. Focused command extended. Full checkout/compilation and engine test execution remain pending.

## Pass 3 — private solo offensive, spend, speed, healing and periodic hooks

- Retain the current allocation and stat graph; gem-free review now rejects selected Keystones explicitly, and all unsupported Major/bridge trigger/action pairs fail closed. No stat reward or talent coefficient changes.
- The private shared engine now consumes offensive cast queues at actual cast completion, before class spending. Critical charges consume only on successful direct critical hits; full-spend penetration applies to eligible direct hits, including simplified Ward; nature charges affect only nature direct hits. Source-deduplicated budgets apply across phases. Real resource spend hooks use actual before/after stacks, not requested costs. Speed uses existing simplified projection when available. Mitigation is applied only on later direct enemy actions.
- Direct authored self-heals can use missing-HP healing and queued heal echoes; spender self-heals and echo HP bypass all native heal/resource hooks and respect missing HP and the shared cap. Other-skill cooldown reduction is limited to eligible authored cooldowns. Actual applied native debuffs can queue damage/crit or weaken the enemy. Native DoT application objects carry independent elapsed tick identity including misses; generated and true-damage ticks are excluded.
- Shield/ally effects and shield-depletion provenance remain unported; no mixed gem/Keystone review, party, boss, persistence or live compact hunt settlement. Synthetic review fixtures are not a balance result. No production code activation, migration or deploy.

- Added current-graph fixture coverage for all 81 selection routes (including rejection of unported combinations), explicit Keystone/gem exclusion, 12 controlled action-phase groups, and matched private-engine speed, full-spend critical and periodic comparisons. Native compiler/engine execution remains pending. Duplicate registration of the same periodic object cannot reset its ramp.

## Pass 4 — private solo barrier lifecycle and native shield provenance

- Port the independently owned talent barrier ledger, source-specific replacement, expiry, replay display and aggregate 12% max-HP cap. Secondary shields absorb residual nontrue enemy damage after native shields, without granting resources, reflecting, or re-entering any native shield-depletion hook. Talent absorption has separate lifecycle traces; the ordinary damage `absorbed` field and native shield pool remain native-only. Tactical AI with shield talents is explicitly rejected pending shield-read reconciliation.
- Native grant and FIFO absorption provenance is tracked for current authored shield abilities. Unknown aggregate mutations invalidate eligibility rather than generate a proc. Only surviving original direct hostile hits can trigger native shield-absorb or depletion talents. Shield expiry and secondary talent absorption do not qualify. Spender shields and overheal shields use capped source-aware grant math. All five ally-only talents remain excluded until party actor ownership and recipient selection are integrated.
- Added manual phase checks for spender shields, overheal shields, native shield absorption, unknown provenance, depletion healing and critical queue; added a matched actual-engine barrier fixture and ported ledger regression. No full compiler/engine execution yet. No live engine or production deployment.

## Extended pass verification evidence

- Source evaluated at fac91162dc3ed5f9f59c2de5a45b4e372c765ef2: 108 current-graph legal node routes, 567 graph/authority checks, and 10,487 catalogue assertions using real allocation/compiler/runtime function bodies. All 81 Major/bridge positive paths, 1,782 synthetic/ineligible observation rejection cases, 12 queued-critical retention cases, and all 27 existing Keystone gem families retained. Source catalogue/authority/runtime/graph unchanged by the later shield slice.
- Source evaluated at 7f410692ec83c58f7b78f6b27aeec341084385c0: 143 adapter phase/selection assertions passed, covering all 76 implemented solo-hook nodes and rejection of unsupported selections (routes may contain additional unsupported nodes); five ally-only nodes remain. Separate 44 barrier ledger assertions passed. Total non-overlapping isolated assertion calls for this pass: 11,241. Harness explicitly removed TypeScript annotations/imports, supplied a test NODE_ENV and JSON clone shim, and used a local assert wrapper. No full repository compilation or real engine simulation claimed. Initial harness syntax errors were corrected without changing runtime behavior; one new test expectation was corrected to the authored 1.5% Foundation Stones Major value (not the 3.5% Keystone proposal).
- Split pure adapter checks from matched actual-engine tests without changing their assertions. New `cd backend && npm run test:talents-2.0.5:unit` compiles the focused dependency graph and runs isolated regressions. `npm run test:talents-2.0.5` retains full backend compilation and includes matched shared-engine fixtures. Both native commands remain pending: direct git checkout fails github.com DNS; no automatic CI results were present for the reviewed head, no manual workflow dispatch.
- Current solo release blocker: tactical shield-aware AI, real gem/Keystone ownership and combined caps, actual compact hunt settlement, all five ally-only effects, party/boss/endurance context, migration/replay and balance. No stat tree geometry, persisted allocation, production game data or authored talent amounts changed.

## Party authority and cross-player adapter (private)

- Explicit 2–4-player roster authority, one allocation per actor, unique character IDs, matching class/resource/level and encounter, exact input/state roster binding. All five ally-only Major/bridge pairs are accepted only in party scope. Gem/Keystone ownership, bosses, room carry, production and public payloads remain excluded.
- Per-player runtime, cooldown/charge/speed state, recipient-specific native and secondary shields, shared recipient shield cap, source-owned healing/mitigation and deterministic lowest-health ally targeting. Actual hostile surviving HP loss crossing 30% alerts other living party members; already-low, lethal and secondary events cannot trigger. No healing/shield recursion. Enemy weaken windows combine across owners; personal reductions do not leak to teammates.
- Shared review engine binds initialized actors before actions. Tactical AI remains excluded with shield talents; authored-priority private combat only. No live activation.

## Private party and tactical protection review

- Port optional read-only shield projection from the specialization branch after verifying its diff contains only shield reads and impact-time tracking. Existing callers default to native shield reads. The private engine now passes native plus nonexpired talent barriers to support targeting, emergency prioritization, predicted pressure, redundant-shield suppression and damage/tank tactical decisions. Future-impact projection excludes talent shields expiring at or before impact; native pool remains unchanged. No tactical shield prohibition in the private review.
- Added party phase tests for all 81 legal allocation routes, three spender shields and two low-health rescue talents, exact threshold, deterministic tie break, dead recipients, per-owner cooldown, same-node distinct ownership, cross-player healing/native absorption and roster/identity fences. Source checks remain pending native execution.

## First native Gem 2.0 coexistence slice (private QA)

- Explicit four-player mixed authority binds exact native gem, enemy and equipment tokens to the same input and allocation roster. Existing native gem compiler/receipt custody remains mandatory; verified equipment account, character and revision must match the talent allocation. No raw combat gem arrays, legacy or mixed-generation socket projections, Keystone virtual copies, or production. Normal talent-only authority still rejects mixed channels.
- Ten native families are admitted: Momentum, Execution, Predator, Ruin, Bulwark, Last Stand, Benediction, Guardian's Gift, Cadence and Opportunist. Four HP/provenance-heavy families (Aegis, Mercy, Retaliation, Sustenance, including merged Renewal) fail closed until the secondary lane is reconciled. Existing gem-only behavior is not modified or suppressed.
- Resolved gem damage and talent damage share a 25% direct / 20% periodic incremental budget, Speed 8%, direct reduction 18%, received healing 25%. Gem output retains priority even when already above the candidate cap. Use actual phase output, not raw rolls or resonance percentages; no double multiplication. Critical damage and penetration retain their independent talent caps. No claim of live compact Gem 2.0 or existing Keystone custody integration yet.
- Ported prior pure reconciliation tests. Full native mixed-engine integration and matched gear/ability fixture execution remain pending.

## Party verification and matched mixed-engine fixtures

- At fb2fc9cfc583113c745278209aa732b227e347bb, actual source bodies evaluated with TypeScript annotation stripping, real current constellation compiler/authority, real per-node runtime, actual adapter and barrier ledger: 143/143 existing solo assertions and 154/154 new party assertions passed. The first harness run accidentally shadowed the fixture barrier variable; rerun with separated source names resolved that harness-only failure, no runtime correction needed. Five ally mechanics and all 81 party allocation routes passed.
- Real Forge actors carry exact display class names rather than canonical IDs. The review now accepts either the exact canonical ID or its exact authored display name, still requiring the canonical resource and level. Added actual-engine test with proper four-role persisted binding and verified native gem projection. Checks empty mixed allocation replay parity, genuine gem and talent outputs, exact pair identity, mismatched build revision and ten allowed/four excluded families. These matched engine cases are committed, not claimed executed.

- Gem/talent reconciliation source at d97c30f5e18bd3e8b88c1d945713336072a7bf99 passed 33/33 isolated assertions (actual math and regression source, TypeScript syntax stripped). Added further party cap, simultaneous crossing, multi-owner debuff and mixed pair binder cases; native execution of actual-engine fixtures remains pending.

## Extended party/gem pass final evidence

- At 24962b38fce73c2b3f4dbcf450089913e9bff4bb, re-evaluated latest source using the actual current graph, allocation authority, runtime, shared barrier ledger, adapter, class name catalogue and committed solo/party fixtures. Passed 143 solo and 168 party assertions, including all 81 party selection routes, all five ally mechanics, recipient-wide 12% cap, one rescue per native action, distinct-owner enemy weakening, and exact mixed pair/build identity. This is 311 adapter assertions, not a native shared-engine battle run. Together with 33 separate resolved gem budget assertions, 344 non-overlapping assertions passed in the extended pass. The binder-only fixture uses synthetic opaque placeholders intentionally; the independent native enemy/gear/gem issuer tests are in the unexecuted matched shared-engine suite.
- Direct git checkout still fails github.com DNS; no full native TypeScript compiler or actual matched battle run claimed. No live data, stat policy, Keystone effects, generated deployment bundles, database migrations, merge, or deployment. Current mixed scope intentionally rejects four native families with secondary HP or shield provenance, and all existing Keystone virtual copies. Next release gates are full native compiler/engine execution, the remaining gem provenance and current Keystone custody, then compact ordinary hunt settlement and real combat balance with the current static node values.

## Private native gem HP provenance integration

- Port exact timed Aegis authored/bonus split and untimed bonus/Sustenance provenance, shared across wearers without duplicating recipient ledgers. Original gem absorption order remains external, untimed bonus, timed segments. Only actually consumed authored Aegis base can trigger native talent absorption or depletion; bonus/secondary HP cannot. Expiry is not depletion.
- Secondary Mercy and Sustenance consume the recipient-wide 12% talent shield budget; if a later gem grant exceeds the combined budget, trim newest talent protection only, with explicit budget-limited trace and no shield-break or expiry proc. Aegis authored HP is not secondary capacity. Native gem healing, recovery and kill effects retain priority and existing terminal paths, without recursive dispatch. Gem defensive thresholds inspect original HP before talent recovery. Future tactical reads exclude both expiring owned gem segments and talent barriers.
- All fourteen native families are admitted in the explicitly paired private four-player QA scope. Raw gem arrays, legacy/mixed generation projections, Keystone custody and actual ordinary-hunt integration remain excluded. This is implementation, not measured mixed-engine validation.

- Hardening: an empty mixed allocation does not turn on the ownership sidecar or alter tactical shield reads, preserving the original gem-only battle semantics. The sidecar reports untimed absorption separately rather than changing the gem runtime's historical timed-absorption return used by reflection. Synthetic phase tests exercise gem priority, newest-talent trimming, no generated shield break and timed Aegis native-only observations; matched shared-engine fixtures now admit all 14 native families and retain mixed-generation rejection.

## Current compact-hunt Keystone custody repair (candidate branch)

- Source audit found two existing compact issues relevant to talents: a virtual grade-3 Keystone was appended after socket validation, so three worn matching copies could reach a runtime that accepts only ranks I–III; in-flight stat-tree edits queued only numeric effects and left old Keystone families on subsequent enemies.
- Physical sockets retain priority at the existing successor rank-III cap. One canonical grade-3/100% virtual copy is admitted only if capacity remains; no socket replacement, fabricated fourth rank, or changed worn magnitude. Validate family names against actual catalogue and reject duplicates/malformed lists as a whole. This is an explicit conservative balance choice, not a confirmed live incident.
- Pending ordinary-hunt builds now carry exact authoritative family lists including explicit empty refunds. Same-revision stale family repair is allowed only with identical static effects. Previous interval/current enemy keep original build; at first successful enemy boundary, reproject the offense, defense, support and Sustenance lanes, retaining the Sustenance cooldown when that family remains. No boss/dungeon expansion, no deployment, no generated bundle update. Added mobile regression fixtures for capacity and family-only edits/refunds, native test run pending.

## Authoritative gameplay reader reconciliation

- The current `backend/online/gameplay-tree-authority-v2.ts` actually returned numeric effects and skills only, although the older effect-bearing Keystone document described the family transport as complete. The separate choice-loadout compiler emitted families, but ordinary gameplay was reading the other path. The candidate now compiles exact selected Keystone families from the same authenticated SQL result and class-combat-skill point budget as static stats. The existing `gameplay.ts` projection spread carries it through without a new client command, SQL schema or RPC.
- Added authenticated readback test for a connected Keystone route, explicit refund, static/family revision agreement and disconnected allocation rejection. Same-revision pending family repair now also checks static effects are unchanged. Deployment remains unperformed; live production behavior has not been inspected directly.

## First private compact ordinary-hunt offensive review

- Added a function-valued second argument to the existing damage-led hunt planner; no serialized option or live caller supplies it. The private online adapter validates the actual Major allocation and rejects unsupported trigger/action pairs, incoming HP lanes, absent resource lanes, allocated Keystones (until exact frozen gem custody is bound), and ambiguous aggregated crit damage. Native basic/direct hits, actual offense resource spends and hostile applied modifiers are the only dispatch sources. Talent speed consumes remaining gem Speed headroom and direct damage uses resolved gem contribution rather than item rolls. Generated counters, periodic hits, companion output and simulated enemy pressure do not trigger this slice. No new RNG roll or reward settlement path. Committed focused native integration fixtures, not yet executed.
- Corrected the new authenticated Keystone readback fixture to use 100,000 combined class XP (level 9; seven required path points), rather than 10,000 (level 4).

- Boundary hardening: immediate family changes when progress is zero now discard stale support/defense checkpoints and retain Sustenance state only if both projections own that family. Post-simulation apply keeps newly settled checkpoints; absent defense checkpoints explicitly clear instead of accidentally spreading the old one forward. Added an immediate refund regression fixture.

## Verification evidence for extended pass

- 21 assertions executed from the committed gem mastery provenance implementation and its dedicated test source: timed native/bonus Aegis split, depletion, untimed ownership, recipient isolation and pool guards.
- 276 isolated assertions executed against the actual native/legacy gem catalogues and extracted Keystone copy/confirmation functions: 14 native families, ranks 0–3, physical priority, exact virtual identity/grade, duplicate/malformed family rejection and legacy successor caps.
- 144 isolated assertions executed against the actual generated constellation and authenticated gameplay family/stat compilation bodies: all 27 Keystone paths, point-budget limits, disconnected selections, duplicates, all-three-path allocations and explicit empty refunds.
- Total this pass: 441 isolated assertions. These checks ran in the available JavaScript executor after removing TypeScript-only syntax. Full native compilation, complete combat simulations, mobile settlement/readback tests and the compact planner integration suite remain pending: direct GitHub checkout was blocked by DNS. No release, live DB change, generated deployment bundle or merge to main.

## Compact offensive review extension

- Exact periodic application identity (skill ID, authored effect index, application clock) and one-based elapsed tick index now enter the talent runtime before damage resolution. Reapplying resets Black Stitch, and a gem extension preserves the same application. Ramping shares the existing periodic gem damage cap. No periodic tick can trigger direct-hit effects.
- Added nature-only queues, Thorn Flight spender consumption and deterministic other-skill cooldown reduction using actual remaining cooldowns. Mixed-element aggregate casts are rejected when the selected talent needs nature attribution. Support resource lanes remain unavailable in this private planner. Native regression fixtures added; no native compilation claimed.

## Actual ordinary-hunt settlement observation seam

- Private bounded observer uses the existing `simulateCombat` path and exact frozen compact profile. It observes hostile actual HP loss before food/healing, actual class shield absorption/depletion, direct native heal attempted/effective amounts, and actual support resource spending including delayed cast completion. Fatigue, food, companion recovery, HoT and gem renewal do not enter these native observations. Mixed Aegis/Benediction shield amounts are explicitly marked ambiguous and cannot activate native shield talents. No mutation of reward calculation or production invocation. A separate talent intent comparison will consume these observations; no incoming talent output yet changes settlement.

## Authenticated settlement shadow comparison

- Exact active allocation is read from the existing authenticated SQL reader via a private callback after validation; the selected node IDs are not included in the public gameplay response. Frozen account, character, build revision, stat totals, Keystone families and empty enemy boundary must match. No shadow invocation on a pending, partial or Guard candidate encounter, and no production entrypoint. The candidate runtime receives actual resolved native settlement observations and returns intents and coverage, not changed HP or rewards. Separate action identities prevent a support spend from consuming its own queued heal on the same cast. Ambiguous mixed shields and fatal/stop-at-one observations are excluded. Enemy-local cooldowns are reset for this bounded diagnostic only; final durable carry policy is pending. Fixtures compare real unchanged settlement to normal preview, verify read scope and test shield ownership/cooldown rejection. Native execution remains pending.

## Private actual-settlement mitigation comparison

- A streaming review now records active source-specific damage-reduction windows from actual native settlement observations. The private candidate applies the incremental remaining multiplier to subsequent eligible enemy hits before native shields. The priming hit has already passed this hook; expiry uses a half-open interval, and windows clear at enemy boundaries. Native gem reduction retains priority within the 18% combined talent budget; food, fatigue, misses and ambiguous gem-enhanced shields cannot prime mitigation. A single authenticated allocation read feeds matched baseline/candidate previews. Candidate heals, shields and offensive changes are still not applied in this comparison. Added deterministic, expiry, reset, gem-headroom and no-mutation fixtures; native execution pending.

## Private actual-settlement secondary protection/recovery comparison

- Separate talent shield ledger applies to residual hostile damage after native class/gem layers, never feeding native shield resources, reflection, absorption or depletion. Mercy/Sustenance occupancy consumes recipient-wide 12% secondary shield capacity and later gem grants trim excess talent protection. Secondary heals drain after original native and gem healing, before food, capped by missing HP and 10% secondary recovery budget with same-clock gem recovery priority. No resurrection or feedback to native heal observations; no support cast-time recovery until its real shared clock is available. Enemy-boundary windows, queues and barriers clear in this bounded comparison; persistent/offline checkpoint policy still pending. Native direct offense, healing multipliers and queued attack effects are not applied here. Added isolated synthetic fixtures and matched actual-preview fixtures; native execution pending. The mitigation metric is named prevented incoming damage (not guaranteed HP saved), since existing shields may have absorbed it.

## CI compile repair

- GitHub Actions run 50089385290 (job 154431139651, commit 4b4797c) failed in mobile core compilation with TS2540 on the earlier shared adapter's `++lane.sequence`. The nested literal in a const tuple had inferred a readonly sequence. Keep the tuple readonly but construct its mutable lane separately. Also require exact amount/HP transitions in the private observation adapter before dispatch. Current commit needs a fresh compile run; do not treat the older failed run as a validation pass.

- Temporarily added a branch-only focused step to the existing regional CI runner (mobile Keystone/combat-power/hunt tests plus backend full talent and compact review scripts); no extra workflow job or deploy. Remove this branch-specific step or migrate it to the permanent test workflow before merging.

## Native mobile verification and exact overheal capture

- Run 50090615071/job 154435484649 at 22bc8d0 compiled the full mobile core successfully. Native Keystone test and all combat-power test groups passed (including family-only next-enemy changes/refunds and frozen stat/HP parity). Ordinary-hunt combat tests reported passes through Guard reflection/Knife self-heal/partial replay, but the suite stopped on a source-file relative path because the temporary CI step ran from repository root. Fixed the working directory and split backend checks into independent steps so a mobile test failure cannot prevent their execution. No backend result from that run.
- Private observation now captures the original attempted native support healing even when no native gem is equipped, including delayed completions, without altering unobserved resolver return shape or allowing an otherwise ineligible cast. Added exact attempted/effective and normal-response parity fixtures. Missing-HP healing multipliers still remain intent-only in actual settlement; no unsupported cast has been activated.

## Private partitioned settlement replay

- Extracted the existing non-awarding HUD replay state projection without changing its field updates. The private advance helper now carries food consumption, HP, preparation, native checkpoints, enemy HP and progress through the same projection, plus a diagnostic action offset. A matched comparison uses one authenticated allocation read and compares an uninterrupted protection preview against ordered smaller claims with the same in-process talent runtime. It checks kills, HP, food, enemy HP, progress, stop reason and applied mitigation/heal/absorption totals. Bounded to 64 partitions and 180 seconds, with a tiny tolerance for fractional clock rounding. No projected state is returned by the one-shot observer or written to production; no durable talent checkpoint or reward transaction has been introduced. Native chunk regression fixture added, execution pending.

## Native regression results and cooldown continuation

- Runs 50092251926 and 50093199303: mobile core compilation, full focused mobile suite, backend compilation and all shared talent engine tests passed. All 81 Major/Bridge positive paths, 1,782 negative observations, solo/party and 14 native gem coexistence fixtures executed successfully. Compact compile passed but both runs stopped at Thorn Flight's charge-consumption fixture (the original spender cooldown exceeded the 6s charge window). Commit a66795a shortened the fixture. The compact compilation, outgoing, settlement and gameplay checks now run as independent branch-only steps.
- Private settlement cooldowns carry across enemy changes on the authoritative absolute simulation clock. Only transient queues, barriers, speed and per-target applications clear. The previous draft reset cooldowns with every enemy, potentially allowing repeated mitigation/healing while farming weak enemies. A new fixture checks that a proc at 1000ms stays unavailable across enemy changes until exactly 9000ms. Room-local callers retain their existing relative clock contract.

## Native offensive observations enter actual settlement

- Optional plan metadata now captures original direct actions, exact actual outgoing resource spends, hostile applied modifiers and stable periodic applications. It follows the existing hit timeline to actual settlement and is not saved. Generated counter/proc strikes carry no native metadata, and the explicit source guard still rejects them. Actual surviving enemy HP and native damage excluding the attributed companion portion qualify hit observations. An offensive cast and its direct self-heal share one action identity. Resource-spend shields and enemy debuff mitigation use the same private protection runtime as incoming damage and support spends. The private candidate now also resolves bounded outgoing, nature, critical and ramping-periodic bonuses once on that original action. No production reward or live change. Added planner no-metadata parity, spend/protection, source exclusion and enemy-window reset fixtures.

## Private enemy-boundary continuation contract

- Added a versioned JSON-compatible cooldown receipt, bound to account/character, frozen class, exact build revision and selected-node digest, session start, next enemy index, absolute last-claim time, game revision and canonical projected state digest. Reject partial progress, mismatched state/selection, invalid per-node cooldowns, stale receipt chain or skipped game version. Only a trusted server store may supply a previous receipt; the digest is identity, not authentication. The private advance helper requires an exact completed enemy boundary and carries cooldowns into the next preview. No claim writes, database schema, signatures, or production activation. Mid-enemy persistent queues and barriers remain pending. Added serialization, scope, cooldown, stale chain and resumed-runtime fixtures.


## Private outgoing actual-settlement application

- Original native direct and periodic plan metadata now preserves the exact resolved gem damage multiplier; direct actions also preserve the pre-talent critical multiplier. The settlement review reconciles the selected talent fractions against existing gem headroom, the shared channel caps and the 3.0 critical ceiling before returning additive damage.
- Additive damage is applied once after the original native action and is never observed again, cannot generate class resources, cannot prime another talent and cannot claim companion damage. A duplicate action resolution is rejected. Later strikes against a talent-defeated enemy are skipped, while the reward remains at the existing encounter boundary so this private candidate cannot accelerate XP, gold or drops.
- Diagnostics distinguish every reviewed native action from actions that produced positive integer bonus damage. Small real hits may legitimately round to zero rather than receiving an artificial minimum. Isolated coverage verifies a 100-damage Ravager action receives +3 at 50% missing HP; the full hunt comparison verifies authenticated allocation, immutable source state and unchanged kill/reward count.
- This remains a private comparison path. No production caller, claim transaction, database migration, public payload or deployment was added.


## Verification — outgoing actual-settlement pass

- Verified from a shallow checkout of commit `d72bc11bf676accaa45a76ca56c7e888e40ac051` with the repository's frozen mobile and backend lockfiles.
- Full mobile core TypeScript compilation passed.
- Online backend TypeScript compilation passed.
- Focused mobile Keystone, Combat Power and ordinary-hunt suites passed.
- Compact outgoing planner, compact actual-settlement and authenticated gameplay suites passed. The actual-settlement result reports bounded outgoing application, allocation fences, native/mixed shield attribution and reward parity.
- Full shared talent engine suite passed: 81 authored positive paths, 1,782 ineligible/synthetic rejection cases, nine resource policies, solo and party adapters, barrier ownership, gem/talent reconciliation and Aegis native/bonus separation.
- GitHub Actions run 50404123786 remained blocked in repository checkout during this verification; the same workflow commands were executed directly against the branch checkout instead.
