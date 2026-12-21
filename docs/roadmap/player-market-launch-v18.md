# Player Market — V18 launch economy and client (2026-12-21)

Supersedes the "what is still missing" half of
`player-market-launch-readiness-v12.md`. The private backend described there
was complete; what did not exist was a way for a player to reach it, and an
approved set of numbers for it to enforce. Both exist now.

## What shipped

| Piece | Where |
| --- | --- |
| Authenticated client surface (9 RPCs) | `backend/supabase/migrations/20261221150000_market_authenticated_surface_v18.sql` |
| Approved launch economy (generated) | `backend/supabase/migrations/20261221151000_market_release_activation_v18.sql` |
| The policy those numbers come from | `backend/online/market-release-policy-v18.ts` |
| Generator + drift guard | `tools/generate-market-release-activation-v18.mjs`, `backend/tests/market-v18-surface-static.cjs` |
| End-to-end proof on disposable PG | `backend/tests/market-v18-launch-sql-disposable.cjs` |
| Client transport | `apps/mobile/src/online/market.ts`, `useMarketStatus.ts` |
| Screen | `apps/mobile/src/screens/MarketScreen.tsx` (Buy / Sell / Deliveries) |

## The three owner decisions

### 1. Scope: resources only

Equipment transfers stay OFF and `market_equipment_guard_v8` is not touched by
the activation migration, which asserts the guard is still false before it
commits. Three independent reasons, any one of which is sufficient:

- every V33 set in `equipment_catalog_t1_t9_v33.json` is authored
  `Character Bound? = Yes`;
- the V10 tier fallback only matches `^T[1-9]_` item ids, and every shipped
  piece is `T1P_001`/`T1X_001` shaped, so no gear piece can be priced at all;
- V15 leaves enchant rank, roll quality and socket gems explicitly unvalued.

Gems are out for the same reason as gear: no curated corridor, and scarcity is
the point of them.

### 2. Prices: the floor is the vendor price plus the fee

**33 of the 35 drafted V10 corridors had a floor below the vendor price.** That
is a Gold faucet, not a cheap listing: buy a stack at the floor, sell it to the
vendor, keep the difference, repeat. `itemVendorSellGold` for a material is
exactly `item.value`, so the launch floor is

```
min_unit_price = ceil(vendor_value / (1 - 0.05))
max_unit_price = min_unit_price × 6      (the DB CHECK ceiling, used in full)
```

The fee is in the floor on purpose: a seller who lists at the floor still nets
at least the vendor price, so the Market is never strictly worse than walking
to a vendor. Both properties are asserted per item in
`backend/online/tests/market-release-policy-v18.ts`.

Lot minimums are the curated V11 values, unchanged (x10 starter, x5 midtier,
x1 rare). The 5% sold-listing fee is unchanged, burned not transferred.

### 3. Catalog: 27 of the 35 drafted corridors

Eight drafted corridors have no released source under the V16 acquisition
policy — `BLACKGLASS_CORE`, `BLACKGLASS_INGOT`, `BLACKGLASS_ORE`,
`CINDER_HEART`, `CINDERWOOD_LOG`, `FROZEN_HEART`, `GEM_DUST`, `REGENT_SIGIL` —
so `market_assert_acquisition_level_v16` would refuse every purchase of them.
They stay non-tradable rather than advertising offers nobody can buy. They
become a one-line policy change once their sources ship.

### Abuse ceilings, sized against the measured economy

| Limit | Window | Ceiling |
| --- | --- | --- |
| `buyer_gold_outflow` | 24 h | 1,500,000 |
| `seller_gold_inflow` | 24 h | 1,500,000 |
| `buyer_purchase_velocity` | 1 h | 40 |
| `seller_sale_velocity` | 1 h | 30 |
| `counterparty_pair_trades` | 24 h | 6 |

The authored combat reference pays ~220 Gold/hour at T1 and ~1,320 at T4, and a
complete ten-piece T9 material list costs ~170,000 Gold at these floors
(~1,000,000 if every lot sells at the top of its corridor). 1,500,000 a day
therefore clears the largest honest purchase and still bounds how much Gold one
account can move to another, which is what real-money trading looks like. The
ceilings remain server-only: the client is told that a limit was hit, never
which one or how close it came.

## Client

Three tabs on one screen, UI 2.0 primitives, no new navigation shell:

- **Buy** — search, three sort chips, one compact row per listing (icon, name
  ×qty, unit and total Gold, Buy). The player's own listings show "Your
  listing" instead of a Buy button rather than failing at `market_self_trade_denied`.
- **Sell** — pick a stack, pick a whole lot, type a price, see
  buyer-pays / fee / you-receive before listing. The allowed corridor is one
  line of text.
- **Deliveries** — the existing `MarketInboxPanel`.

**No price graphs.** The authored `MarketPriceHistoryChart` stays unmounted
(owner decision, 2026-12-06, re-confirmed 2026-12-21), the chart RPC stays
revoked, and `backend/tests/market-launch-surface-static.cjs` plus
`apps/mobile/tests/market-screen-ui.cjs` both fail the build if a graph
reappears. The settlement ledger keeps recording every sale, so nothing is lost
by waiting.

The screen never decides what may be traded or what a price may be: the
tradable id list, the corridor, the lot size, the fee and the listing cap all
come from the server, and the navigation entry appears only when
`market_status_v18` reports the Market open.

## Safety properties, and where each is proved

- No client-supplied identity: every wrapper resolves `auth.uid()`; a wrapper
  taking an account id fails `market-v18-surface-static.cjs`.
- No private grant: all `private.market_*` routines stay revoked from
  `anon`, `authenticated` and `service_role`; asserted live in the disposable run.
- Request hashes are derived server-side; a client cannot replay one payload
  under another's receipt. Reserve and publish run in one transaction, so a
  hold can never strand without a listing.
- Gold conserves: buyer debit = seller credit + burned fee, checked against the
  immutable settlement ledger in the disposable run.
- Listing, buying and claiming all refuse after the kill switch.

## Kill switch

```sql
update private.market_runtime_guard_v1 set trading_enabled=false;
```

One statement closes the Market: every wrapper answers `market_disabled`, the
navigation entry disappears on the next open, held items expire back to their
owners, and nothing is lost.

## Deployment order (production)

1. Apply `20261221150000_market_authenticated_surface_v18.sql`. Nothing changes
   for players: every wrapper still answers `market_disabled`.
2. Apply `20261221151000_market_release_activation_v18.sql`. The Market opens.
3. Ship a client build (the two release flags in
   `apps/mobile/src/core/release-flags.ts` are already on; without step 1 and 2
   the client simply shows no Market entry).

Steps 1 and 2 can be hours or days apart, and step 2 is reversible with the
kill switch. Add both to the 2.0 production cutover list.

## Still open

- Live rollout: staging QA with real accounts, production backup, a controlled
  cohort, telemetry and an on-call procedure. Nothing in this pass replaces
  that.
- Equipment trading: needs a per-item or `T1P_`-aware tier band, a decision on
  character binding, and a valuation for enchant rank, quality and gems.
- Price review from real sales: the V11 recommendation model still requires 30
  settled trades, 10 distinct buyers and sellers and human review. No corridor
  moves automatically.
