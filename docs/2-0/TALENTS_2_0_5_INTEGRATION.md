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
