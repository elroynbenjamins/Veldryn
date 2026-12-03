# Pass 38A — 2.0 mobile compatibility (2026-12-02)
Status: source corrections committed; exact-head CI and device/native builds unverified. Hidden draft #2172 only.

## Actual pre-fix CI
Baseline 9a568812014ccc0649e766f693b756c2e525982f.
- Mobile core run 46957878799: frozen pnpm lockfile install and Expo dependency compatibility both passed. Failed at generated gameplay/co-op Edge parity before app typecheck and core runtime tests.
- Mobile UX 46957879482 and loadouts 46957878814: TS18047 at game.ts:311 (state.character nullable after recovery assignment).
- Equipment browser 46957879590: TS5112, explicit file compilation with TS6 needs --ignoreConfig.
- Skills 46957879534 and Tool vault 46957879968: missing ClassResourceMeterV2; Skills also lacked eq2-mobile-authority-graph.cjs.
- Server choice progression 46957879919: unresolved V2 combat type/RNG contracts, server-to-mobile rootDir errors and assertion shim gaps. Not addressed by mobile fixes.
- Prior hidden Gathering 2.0 resource review succeeded; does not establish full app compatibility.

## Corrections
- 65535af89848aa0daed02a0328b9451737a532d6: capture/recheck recovered character and reuse its identity through queue preparation; preserve review boundary and queue failure handling.
- 011376367ad914751a68350a115a0f3aacf19f9e: explicit TS6 standalone equipment browser compile, no weakened strict checks.
- 82da0b9cfccbc17b43328afcfb7b824a98542e84 and 4d37491c01c08aa53302b624be291efdbd873825: restore exact source blobs from prior consolidated #2012 head 4c6864f1677142300ba7164e0d8449661a996f4c; meter remains hidden, graph checks remain enforced.
- 5e11b2b981de3deb8820ed7f0cbdd5a95addfb7d: separate source-validation and two Metro exports with frozen dependencies, Node 22.16.0 matching EAS, dotenv disabled and explicit offline/preview environment. Android export retains existing size ceilings. iOS export only reports size, no invented iOS budget. No store signing, EAS build or publishing.

## Release hold and subsequent passes
1. Confirm exact-head mobile compile, authority graph, catalogue and two Metro exports; fix any newly surfaced source errors.
2. Recover server-only V2 type/RNG contracts from the pinned original stack without enabling V2 in live engine; resolve private compiler roots and shared type issues.
3. Review current main sync and regenerated Edge provenance after source acceptance; never skip or relax parity.
4. Actual unsigned/signed native builds, launch and platform-specific auth/billing/keyboard/safe-area smoke on devices are separate gates. No iOS App Store or Android release submitted here.
5. Pass 38B: narrow screen layouts and large fonts, 38C: measured assets/memory, 38D: request frequency/reconnect, 38E: combat and gathering runtime, 38F: end-to-end regression. Device/measurement evidence required.

No version, app identifiers, dependency upgrades, native configs, production database or feature activation changes. All fixes stay on rebuilt hidden 2.0 core; no merge to main or 1.2.0.


## Pass 38B — responsive preview refinement
- Added shared layout-only policy for 320/360/390/412 logical widths, 568/640/844 heights and font scales 1/1.25/1.5/2. Gear grid calculates exact pixel-independent cell width from measured inner content (3 columns compact, 4 standard, 2 at large text). No cap on font scaling.
- Activity loadout editor now uses shared GameModalSurface with fullscreen on short/large-text windows, measured gear grid and scrollable keyboard-aware form; save remains outside form scroll. No live save.
- Passive tree native Modal gets its own SafeAreaProvider, bounded scrollable selected-node/route footer, wrapping large-text header, grouped node metadata and explicit list rendering batches. Map interaction and authority unchanged.
- Equipment browser filters collapse by default with selected summary, smaller compact artwork, fullscreen inspect at short/large-text dimensions. Existing virtualized list preserved.
- Skills preview tabs wrap 2 per row in compact mode; large-text header wraps, connected scroll permits taps with keyboard. No live navigation.
- Isolated JS execution of actual fetched policy blob b5ff45559e9459f2f509062546c94abe15bb60bd (type annotations removed) and committed test logic: 144 grid cases, 48 viewport policies, 5 invalid-input checks passed. Test wired to Node 22 strip-types in existing platform smoke source job. No React Native rendering, native devices, accessibility audit, timing or performance measurements performed.
- Scope deliberately limited to four hidden previews, not live Inventory, combat HUD, tutorials or animated cosmetics. Those and actual visual comparisons, safe-area/keyboard devices, translated strings, 38A CI/backend blockers still require validation. No main merge or deployment.


## Pass 38C — asset and rendering performance
- Actual earlier 38A workflow 46976326335, Android job 143804723171: 151.1 MiB logical export, 135.8 MiB assets (1465 files), 15.2 MiB JS/Hermes; existing 200/190/16 MiB ceilings passed. iOS job 143804723721 export passed, du -sh 155M (allocated disk usage, not logical bytes). These are offline/preview exports, not full activated 2.0, installed size or native memory. JS budget utilization 95% based on rounded data.
- Passive tree avoids search on map/stats, detail labels outside map or during drag, and route planning on closed modal. Existing coalesced camera and memoized graph retained. No timing claims.
- Hidden equipment catalogue builds a lazy per-piece search/profession index and sorts once rather than per keystroke. Added 432 canonical direct-filter equivalence cases; full catalogue execution still pending. No artwork/recipe/drop-rate changes.
- Added read-only platform export auditor with extension totals, largest assets and SHA-256 duplicate groups. Self-test passed locally on byte-identical Git blob 100ccd109057a65fc1878456b47a1bd0d110014b (verified git hash-object). Both platform jobs produce JSON reports; Android budget unchanged. No deletion/compression or iOS budget invented. Duplicate counts and actual decoded memory not yet measured.
- Existing cosmetic motion module already has shared foreground/reduced-motion subscriptions, inactive gates and viewport hooks. Audio already trims idle effects, releases effects in background and pauses music; not altered. Caller-by-caller visibility and native decoder memory still need device tests. Live inventory remains untouched.
- Prior platform source CI failed because shared backend noble dependencies were not installed; catalogue test failed TS2688 missing Node types. Both workflows now install frozen backend dependencies; standalone catalogue passes explicit existing backend @types root. Full CI still required; authority graph not bypassed. Prior mobile UX handbook assertion and Edge/backend failures remain unresolved.
- No main merge, live flags, production changes, build version or asset removal. Next 38D request cadence, deduplication and reconciliation, followed by 38E runtime performance; 38C remains partially validated, actual mobile profiling pending.


## Pass 38D — request deduplication and synchronization
- Reviewed existing live useOnlineGame, social notification counts, dungeon weekly reminder and session-pending-store. Existing online refresh single flight, foreground gates and social adaptive polling are retained. The weekly reminder uses a foreground guard with a five-minute timer; no live cadence changes or production traffic measurements in this pass.
- Rebuilt branch advanced from 2fbcc77713dd5fdd3ae6296c7ec84f759056992f to 7e9b9af64333c96cb3f12a603ab73c8625f1b478 during inspection. Rechecked exact head and unchanged repository blobs before writing; no history overwrite.
- PassiveTreeRepositoryV2 and ChoiceLoadoutRepositoryV2 now share contiguous refresh calls per authenticated repository instance. Enqueueing any mutation immediately invalidates the refresh handle so reads before and after mutations stay ordered; clearing a completed older task cannot clear a newer task. No persistent snapshot TTL or cross-account cache.
- Passive tree execute now reports recovered_refresh when recovering an old pending command, matching loadout behavior. New user intent must be deliberate after recovery. Keep exact durable request ID, revision checks, definitive-error behavior, and post-recovery authoritative read. No auto-resubmit with new IDs, no batching writes or changing settlement.
- Added tools/test-v2-repository-sync-review.mjs to existing isolated client CI. 62 assertions passed in isolated JS execution of fetched blobs f5e23eb229c6ebbd2635741d5ddc6d820a194d46 and a65943dfacb9e357a082368920e59ddb4bb924b4 (TypeScript annotations removed, JSON-clone stand-in); exact Node/TypeScript CI still pending. Both synthetic 20-call bursts produced one read each (95% fewer calls for that burst only), and read-write-read barriers, failure recovery, stale revisions, lost response and foreign pending recovery verified. Not an actual production traffic reduction.
- Scope only hidden Skills/passive-tree and choice loadout repositories. Independent instances never coalesce; actual transport/session binding, durable storage across app restarts and cross-instance write coordination remain separate validation requirements. No actual dungeon, gathering, combat or inventory traffic measured; next pass should address runtime performance, not weaken authoritative receipts.
- No production database, polling cadence, release flag, live route, 1.2.0 main merge, or deployment changes.
