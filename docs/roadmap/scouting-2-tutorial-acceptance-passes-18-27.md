# Scouting 2.0 tutorial acceptance — passes 18–27

Scope: disposable/staging accounts only. This is a review checklist, not evidence that a device playthrough or production migration passed. Keep the 2.0 action, UI cutover, tutorial, HTTP registration and trusted gameplay options disabled until coordinated approval.

## Evidence captured

- Local isolated TypeScript compilation and execution of `apps/mobile/tests/scouting-action-queue-review.ts`: PASS. The queue, test, type catalogue, languages and translation files were copied from GitHub and all five Git blob hashes matched before execution.
- Queue file: `6e347354b398958343c2835c0d9e33d7165b3e0b`; regression test: `e9471ce3060b7ebf987743e3d044c67ff40da892`; translation file: `cc53a934ff9f041dc485383dcf344b9fb1427558`.
- This result validates a mocked transport/storage, not a real Android/iOS AsyncStorage install, RPC, database or production payout.
- Real-schema SQL, full ledger coordinator and online gameplay tests are CI candidates. Do not claim that they passed from source inspection.

## Native test matrix

Run the following uninterrupted on both an Android release candidate and a signed iPhone release candidate against disposable staging accounts. Record exact commit, build, server version, device/OS, locale, receipt IDs (redacted), before/after balances and outcome.

| Scenario | Expected | Android | iOS |
|---|---|---|---|
| Fresh guest, then registered account | Guest/link flow preserves character and tutorial scope | Not run | Not run |
| All three starter roles | QST_001/002 claims; choose exactly one starter, no class-role restriction | Not run | Not run |
| World navigation | Old Skills, Guide, reward and Companion links resolve to the one World entry | Not run | Not run |
| Free guide fallback | Equipped or busy starter does not block basic discovery | Not run | Not run |
| One idle companion | Can dispatch a route; cannot equip/use in Trial until report claimed | Not run | Not run |
| Practice and survey | Correct duration, one XP slot, survey requires companion, no premature elite identity | Not run | Not run |
| App kill / interrupted network | Retry the same pending nonce, receive exactly one receipt | Not run | Not run |
| Switch character and account | No stale response or cross-scope action | Not run | Not run |
| Ironwood story | Only settled discovery enables QST_003 under normal prerequisites; original reward once | Not run | Not run |
| Camp mission | Verified provisions/gold/materials debited once; all reward paths including overflow and weekly cap | Not run | Not run |
| Returning account | Retain XP, mapped routes, unlocked access and slots, including 4/5-character grandfathered rosters | Not run | Not run |
| Legacy report | Original settlement and no second reward; drain old queues before dispatch closure | Not run | Not run |
| Small viewport + font scaling | 44pt controls, scrollable content, no clipping, accessible busy/selected state | Not run | Not run |
| All eight languages | Action states translated; route/mission names, quest copy, error and layout reviewed | Not run | Not run |
| Offline, logout, session expiry | Pending operation retained; no optimistic grants | Not run | Not run |

## Critical acceptance gates

1. Implement actual transaction storage for full catalogue training/survey/camp. Use canonical saved-game lock/revision, canonical inventory/wallet/bank/overflow and companion progression. Persist frozen terms and no-drop outcomes with payout receipt. A reference ledger or an isolated SQL starter candidate is not this adapter.
2. Prove cross-writer serialization with gameplay, combat, Trial, legacy expedition and character deletion; no stale CAS can overwrite dispatch or reward. Test two distinct concurrent clients, not just serialized mocked calls.
3. Register authenticated HTTP endpoints with service-owned identity and verified settlement repository. Define a receipt-status/reconciliation protocol for definitive rejection versus uncertain commit so a permanently rejected pending action can be resolved without generating duplicate payouts. Keep the client queue fail-closed until then.
4. Initialize account XP and per-character access from canonical trusted saves, dry-run legacy migration on staging snapshots, compare exact balances and preserve eligible slots. Audit divergence between the SQL migration projection and canonical TypeScript slot/access calculation. Drain existing foreground/queued Exploration and legacy reports before flipping dispatch ownership; original claims must remain available.
5. Connect actual Missions and Collection views to server projections, achievements and special mission settlement. Validate account-wide rare cap and all payout components before opening.
6. Regenerate and verify Edge bundles, run exact-head CI and uninterrupted native tests. Review any failed or skipped checks and obtain explicit coordinated release approval. No activation by this checklist.
