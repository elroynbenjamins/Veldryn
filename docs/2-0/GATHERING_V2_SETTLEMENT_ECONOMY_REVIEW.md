# Gathering 2.0 — settlement and economy review, pass 2

Hidden review only. Not a source registry, runtime activation, item/XP grant, authenticated receipt, database adapter or migration.

## Source integration evidence

Pinned predecessor: `dd34e8ceaca9c17075783373cb224eb45411fd42`.
Dedicated gathering review run 46305309348 passed on that exact head. Mobile core validation run 46305309404 failed at Expo SDK dependency compatibility; no dependency edits in this pass.

Actual existing gameplay is in `apps/mobile/src/core/game.ts` (gathering settlement and startGathering/startHerbalism), with node definitions in content/skills.ts and content/herbalism.ts. `backend/online/gameplay.ts` also resolves exact gathering nodes for trusted weighted activity contribution. Existing claim-local RNG seed includes lastClaimAtMs; do not silently change existing 1.x reward behavior. Actual server must adopt an activity-owned stable ordinal for NEW 2.0 resource rolls, preserving old node/essence/pet/event/XP behavior and existing in-flight saves. Existing source authorization and progression work must be reconciled, not bypassed.

The isolated fixture freezes activity identity, node, source location, profession level eligibility, method, pace and entropy; validates source shape against the catalogue; advances complete cycles and yield remainders; uses separate deterministic action-ordinal yield/rare domains; caps elapsed eligibility at 24h and consumes excess; rehearses compare-and-swap revision replay. Herbalism's four existing methods keep their time/yield/rare tradeoffs in this fixture. Fixture-only WeakMap and ledger are NOT authentication, persistence, transaction isolation, live HMAC key management or proof of ownership. All results deny grant, commit and trade. No XP payout or bonus stacking is implemented in this fixture.

## Expected gathering effort

All figures are provisional baseline labor across professions per single candidate recipe, assuming all relevant nodes unlocked, no bonuses, no market purchase, no travel, and no processing time/Gold. Rare discovery base chance 1.5% per completed action; common yield 1–2. The rare estimates credit incidental discoveries while gathering other ingredients in the same profession/tier and use the fastest node for residual rare effort. They are expected values, not guaranteed times or live prices.

| Tier | Standard routes (minutes) | Optional rare routes (minutes) |
| --- | ---: | ---: |
| 1 | 2.11–4.33 | 39.22 |
| 2 | 3.22–6.33 | 61.44 |
| 3 | 4.61–8.83 | 89.22 |
| 4 | 6.00–11.33 | 117.00 |
| 5 | 7.39–13.83 | 144.78 |

Binder recipes are the largest standard gathering-labor sink at each tier, meals the smallest. No mandatory rare in the 35 standard candidates; 20 optional rare recipes. Do not equate this with the existing Equipment 2.0 piece cost or actual consumer economy. The prior catalogue's pace/quantities are provisional; maintain legacy loot and preserve real recipe identity and output-batch quantities until reconciled with EQ2 V6/V11/V12. Before release, simulate full equipment sets, potions, tools, inventory capacity and aggregate supply/demand with exact processing overhead and approved economy targets.

## Remaining required runtime work

1. Reconcile all 80 target sources and 20 rare discoveries against trusted registration/zone and independent-career travel gates; preserve legacy source entitlement and materials.
2. Persist server-owned activity snapshot, secret version, ordinal and fractional progress; use authenticated server time and account revision, lock original activity and award lots atomically; test concurrency, restart and cross-account isolation with disposable DB.
3. Validate source identity and original receipt in Equipment/Market custody before any new stack enters inventory/Bank. Keep existing EQ2_ ban until the coordinated migration, registration, and source/processing receipts are approved.
4. Integrate exact current crafting input/output quantities, profession XP, Gold and craft time; no automatic changes to live recipes or materials.
5. Author tools, skill mastery, seasonal/weather balance, localized item art and compact UI with device QA. T6–T9 catalogue remains future work.

No deploy, live flags, inventory changes or main merge.
