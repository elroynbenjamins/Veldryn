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
