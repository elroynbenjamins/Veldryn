# Veldryn Player Market — V12 launch-readiness gate (2026-11-10)

> **Superseded in part, 2026-12-21.** The gates this page lists as BLOCKED —
> the protected gateway, the Marketplace UI, the initial price/lot approvals
> and the abuse ceilings — were answered by the V18 pass. Read
> [player-market-launch-v18.md](player-market-launch-v18.md) for the launch
> economy, the authenticated surface, the client and the deployment order; the
> sections below remain the record of the private backend and of what the
> release model requires. The launch is **resources only**, so every equipment
> statement below still holds.

**Release status before V18: BLOCKED / PRIVATE / NO PLAYER TRADES.** Do not set `PLAYER_MARKET_RELEASED`, `MARKET_EDGE_TRANSPORT_RELEASED`, `trading_enabled`, `snapshot_bridge_ready`, `equipment_transfers_enabled`, per-item `tradable`, or any price/lot `approved` flag to true merely because this backend passes synthetic tests.

## What is real and verified

- **Zero player transactions**. Staging's Market offers, purchase receipts, deliveries, escrow and Gold settlement tables remain empty.
- Full **23-migration private backend** now compiles as a chain in disposable PostgreSQL 17. That includes custody, resource and exact Forge equipment listings, cancellation/expiry, buyer purchase, return/delivery claims, Inbox projections, manual item price bands, minimum-lot policies, 5% seller Gold tax, completed-sale analytics and verified listings browse.
- Every real-sale and ownership mutation runs inside the existing server transaction with revision fences and idempotency receipts. New resource/gear lifecycle tests run with synthetic users and *ROLLBACK*, including refused below-floor prices, min-lot rejection, double-purchase safeguards, Gold conservation, preserved exact gear receipts, cancellation, expiry and Inbox claim; they leave no records and cannot loosen a deployed market gate.
- **Staging only:** all 23 private migration layers installed and queried. Both hard-false global/equipment flags remain false, approved tradability/price/lot counts remain zero, verified actual sales return `[]`, public/client EXECUTE is denied. Production receives none of this new Market schema.
- **Historical completed-sale prices:** `private.market_completed_sale_history_v13` is a durable, immutable, server-owned per-offer ledger written by a trigger on the **committed purchase receipt** within the same transaction. It records per-unit Gold, lot size, burned 5% tax, settlement time, and equipment rarity/quality/enchant rank. It never records unsold asking prices, expired/cancelled listings, synthetic client samples, or failed purchases. An idempotent retry cannot create another sale row. The only graph projection is a private, ungranted 7/30/90-day UTC daily median/min/max/volume read model; it suppresses days with fewer than three completed transactions **or** fewer than three distinct buyers and sellers. The mobile `MarketPriceHistoryChart` is authored but unmounted, and renders a genuine empty state when zero transactions exist. **Owner decision 2026-12-06: the first released Market screen ships with no price graphs at all** — the chart is deferred past first release and must not be treated as nearly-finished launch UI; the ledger keeps recording sales meanwhile, so no history is lost by waiting. Staging: **0 historic sales**, no client access and disabled Chart RPC. 
- **Browser model:** `private.market_browse_verified_offers_v12` returns only current unbound, verified, escrow-held, policy-approved, within-range offers, with bounded sorting/filtering and a restricted equipment summary. It never sends raw Forge receipts or seller account identities. The function is private, ungranted and returns `market_disabled` on staging.

## Blocking launch checklist

| Gate | Requirement | Status |
| --- | --- | --- |
| Runtime safety | Keep hard-false release guards and private grants until explicit review | **PASS / remains OFF** |
| Database migrations | Dependency-ordered staging reconciliation and PG17 integration | **PASS / disposable PG17 17.6 — the full 26-migration chain and all four fixtures run clean from an empty cluster, exit 0. Six defects were found and fixed on that first run; see the V16 progression doc.** |
| Synthetic economy | Buy once, tax once, cancellation/expiry, no duplicate claims or gear IDs | **PASS / disposable CI** |
| Price history | Immutable settlement ledger, 7/30/90-day median graph, suppressed thin days | **PASS / STAGING / UI DEFERRED PAST FIRST RELEASE** |
| Price launch | Initial manual item approvals; zero-sale data must never reprice | **BLOCKED / no initial approvals** |
| Protected gateway | Verify Supabase Auth token; bind account from Auth, not client; server-only access to private RPC; rate limits | **BLOCKED / no mounted transport** |
| Marketplace UI | Search/filter/sort, item detail, seller offer management, listing form, confirmation, buy states | **BLOCKED / not mounted** |
| Inbox equipment | Select buyer character/equipment pouch; distinguish exact gear claim from stack claim | **CLIENT READY / BLOCKED on transport** |
| Abuse controls | Per-account value limits, velocity throttles, repeated-pair monitoring, transaction receipts and traceability | **PASS on PG17 / UNAPPROVED — the throttle refuses every purchase until owner-approved ceilings replace the provisional ones** |
| Release switch | Separate explicit reviewed migration for launch constraints, operational kill switches, rollback drill | **BLOCKED / NOT AUTHORIZED — the eight constraints to drop are inventoried below** |
| Live rollout | Private staging QA, production backup, controlled cohort, telemetry and on-call incident procedure | **BLOCKED** |

## Release activation inventory (2026-12-06)

Everything below is OFF and must stay OFF. This section exists so that turning
the Market on is one reviewed migration against a known list, rather than a
search across 26 files. The list is enforced, not just written down:
`backend/tests/market-release-gates-static.cjs` reads the gate set out of the
post-rollback release check in `run_market_v12_full_stack_ci.sh` and fails if
any gate can be enabled without dropping a constraint, or if its table is not
RLS-enabled and revoked from the API roles.

There are exactly **eight** launch gates, over seven private tables. Each is
unsettable: the "on" value violates a CHECK constraint, so activation requires
dropping that constraint by name.

| Constraint to drop | Then set | Needs an owner decision first |
| --- | --- | --- |
| `market_runtime_guard_v1_trading_enabled_check` | `trading_enabled = true` | no |
| `market_runtime_guard_v1_snapshot_bridge_ready_check` | `snapshot_bridge_ready = true` | no |
| `market_item_policy_v1_tradable_check` | `tradable = true`, per approved item | yes — which items are tradable |
| `market_equipment_guard_v8_equipment_transfers_enabled_check` | `equipment_transfers_enabled = true` | no |
| `market_price_bands_v10_unapproved_check` | `approved = true`, per reviewed band | yes — initial manual price approvals |
| `market_equipment_tier_bands_v10_unapproved_check` | `approved = true`, per tier | yes — initial tier bands |
| `market_listing_lot_policies_v11_unapproved_check` | `approved = true`, per item | yes — minimum lot sizes |
| `market_abuse_limit_policy_v17_unapproved_check` | `owner_approved = true` and real `max_value` | yes — the five ceilings |

Not a release gate, despite looking like one:

- `market_custody_assets_v1.held_quantity = 0` is relaxed by
  `20261108173000_market_atomic_stack_reservation_private_v2`, the migration
  that owns the first code path able to create a hold. Its column comment used
  to say a release migration had to relax it, which was wrong and has been
  corrected.
- `market_equipment_tier_policy_v16.owner_approved` is seeded **true** for the
  owner-approved T1–T4 floors. It records an approval rather than gating one,
  so it deliberately carries no hard-false constraint. T5–T9 remain
  `provisional_unapproved` with a null floor, which is what makes those tiers
  unpurchasable.

Grants are separate from gates and are **not** listed here, because the set
depends on the authenticated transport that does not exist yet. Every private
RPC is currently revoked from `public, anon, authenticated, service_role`. Two
deliberate exceptions to keep revoked at launch:

- `market_completed_price_chart_v13` — price graphs are deferred past the first
  release, held by `backend/tests/market-launch-surface-static.cjs`.
- `market_abuse_usage_v17` and `market_assert_purchase_within_limits_v17` — the
  thresholds are server-only on purpose; publishing a window and a ceiling to
  the client tells an abuser how to stay under them.

### Why a defaulted flag was not good enough

Three of these eight gates — the two price-band tables and the lot policy —
previously only *defaulted* to false. An ordinary `UPDATE` would have switched
them on, with no migration and no review, while reading identically to the
gates that genuinely could not be flipped. They now carry named hard-false
constraints like the rest. Nothing about this changes behaviour while the
Market is off; it changes what it takes to turn part of it on by accident.

## No-data price policy

All initial 35 resource corridors and T1–T9 equipment tier anchors remain **manually curated** and unapproved. A weekly median will not be calculated from zero sale history, fake offers, test receipts or unsold asking prices. Any later range recommendation needs 30 unique *settled* trades, 10 distinct buyers **and** sellers, a six-day data span, a correct 5% Gold ledger, and wash-trading concentration checks; it must be human-reviewed.

## Release QA cases, beyond already passing tests

1. Price race: list with an approved price, change the item policy/price band, prove the buyer cannot pay stale pricing and the seller can recover the still-held item.
2. Inventory/backpack/full bank: claim into valid storage or keep a durable pending entitlement; never deliver partial items or lose a unique Forge receipt.
3. Simultaneous players and devices: duplicate BUY/CLAIM/CANCEL idempotency, buyer/rival race, purchase-first vs cancel-first, delayed response replay.
4. Exact gear: rare/epic/mythic quality, enchant rank, stat gem, effect gem, *persisted percentage roll*, owner rebound, saved loadouts and locked/favorite restrictions.
5. Seller payout: total buyer debit = seller credit + integer Gold burned; fee only once, rounded up, shown before confirmation; no fee for cancel/expiry.
6. Cross-account security: forged account IDs, forbidden RPC grants, arbitrary price/receipt injection, stale revisions, request-key reuse, malicious pagination and JSON.
7. Multiplayer economy: launch item-level restrictions, 20 active listing ceiling, volume and money limits, event-bound resources and scarce gem restrictions.
8. Observability: server logs by stable transaction ID, pending delivery queue metrics, support-safe error codes, privacy-preserving suspicious account controls.

**Important deployment note:** staging's historic market migrations were applied through named Supabase migration calls, not a fresh CLI `db push`. Before any automated production migration job, reconcile the resulting staging migration history against the timestamped SQL files in GitHub. Do not re-run all old migrations blindly or weaken the release constraints.

## Current code entrypoints

- Source price and tax models: `backend/online/market-price-bands-v10.ts`, `market-economy-policy-v11.ts`
- Unmounted Auth/request contract: `backend/online/market-auth-boundary.ts`
- Private listing browser: `backend/supabase/migrations/20261110110000_market_verified_browse_private_v12.sql`
- Synthetic CI: `backend/supabase/tests/run_market_v12_full_stack_ci.sh`
- Current mobile Market Inbox is intentionally gated: `apps/mobile/src/screens/MarketInboxPanel.tsx`

The Market roadmap entry may remain visible for voting. **No real Market navigation/action should be exposed until every blocking gate is satisfied and release is explicitly approved.**
