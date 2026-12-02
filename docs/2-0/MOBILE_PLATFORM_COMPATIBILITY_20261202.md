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
