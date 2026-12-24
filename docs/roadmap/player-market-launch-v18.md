# Player Market — V18 launch economy and client (2026-12-21)

> Since V24 the Market opens per account, for testers first: see `docs/operations/player-market-tester-runbook.md`. That page replaces
> every opening and closing step below. `market_buy_units_v19` was replaced by `market_buy_units_v21`, any amount can be bought, and
> gear trades too.

Supersedes the "what is still missing" half of
`player-market-launch-readiness-v12.md`. The private backend described there
was complete; what did not exist was a way for a player to reach it, and an
approved set of numbers for it to enforce. Both exist now.

## What shipped

| Piece | Where |
| --- | --- |
| Authenticated client surface (9 RPCs) | `backend/supabase/migrations/20261224191000_market_authenticated_surface_v18.sql` |
| Approved launch economy (generated) | `backend/supabase/release-candidates/market_release_activation_v18.sql` |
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

## V19: material rows (approved 2026-12-22)

The owner approved buying by MATERIAL rather than by listing, so
`20261224191500_market_material_depth_and_fill_v19.sql` adds the read model and
the fill the screen needs. It activates nothing and grants nothing new to the
private schema; it is a third step in the deployment order below.

Three wrappers are granted to `authenticated`:

- `market_depth_v19` — one row per material: units for sale, listing count and
  the cheapest live unit price, with the caller's own listings marked.
- `market_material_v19` — everything the amount sheet needs in one round trip:
  the corridor, the lot size, the depth, and the ladder of purchasable amounts.
- `market_buy_units_v19` — buys one rung: the cheapest whole listings summing
  to that amount, settled in a single transaction.

Two constraints shaped it and were not worked around:

1. **A purchase is whole-offer.** `market_purchase_stack_offer_v3` refuses
   unless the expected quantity equals the offer's, because custody transfers a
   held stack rather than splitting one. The amounts a player may buy are
   therefore exactly the cumulative sums of the cheapest listings, and the
   ladder is produced by the same function that performs the fill — the screen
   cannot offer an amount the market would refuse. An amount no prefix fills is
   refused as `market_fill_not_available`, never rounded.
2. **Every gate still runs per offer.** The V16 level policy, the V17
   throttles and the gold-conservation checks stay inside the purchase routine.
   A ten-offer fill is ten settlements in one transaction: if the tenth is
   refused, none of them happened, so a buyer never holds part of what they
   asked for. A fill is capped at ten offers.

The quoted total is sent back with the purchase; a plan that now costs more is
refused as `market_fill_price_changed` rather than charged.

Still graph-free. The corridor, the cheapest live listing and the depth behind
it replace what a median line would have said.

Proof: `backend/tests/market-v19-surface-static.cjs` and
`backend/tests/market-v19-depth-sql-disposable.cjs` (both in
`npm run test:market-readiness`), plus `apps/mobile/tests/market-screen-ui.cjs`.
The disposable suite also asserts that the new eligible-offer view and the V12
browse read model agree offer-for-offer, so a depth row can never advertise
stock that cannot be bought.

The V19 migration is deliberately NOT in
`backend/supabase/tests/run_market_v12_full_stack_ci.sh`: that script checks the
private chain compiles and that nothing is enabled afterwards, and the V18/V19
public surface is not part of it. The disposable PGlite suite installs all 29
files on a clean cluster instead.

## V20: no listing may undercut the vendor (2026-12-23)

The rule, for both kinds of asset: a seller at a corridor's floor must still net
at least what the game's own vendor pays for one unit, after the 5% fee. Below
that line the Market is a Gold faucet rather than a trade — buy the cheapest
legal copy, sell it to the vendor, keep the difference.

V18 settled this for the 27 launch materials by rebasing every floor on
`ceil(vendor / 0.95)`. Equipment never had it enforced, and equipment is priced
in the one shape that can take it away: a gear corridor is a per-tier anchor
scaled by `rarity x quality x enhancement`, and the quality term is
`0.70 + quality * 0.006`, so the worst legal copy — common, quality 0,
unenhanced — is quoted at 0.70 of the stored floor. A floor checked by hand at
authoring time therefore stops being checked once it is quoted.

**It does not currently happen.** The shipped tier anchors sit far enough above
vendor value that even the worst copy clears it by 3.65x at the narrowest, so
nothing is leaking today and this is a guard, not a fix. What it stops is the
margin being spent by accident later: lowering a tier anchor, flattening the
quality curve, or approving a per-item gear corridor would each have let the
rule quietly cease to hold with no test failing.

`20261224192000_market_vendor_floor_guard_v20.sql` does three things, and
activates nothing:

- adds `vendor_unit_gold` to `private.market_price_bands_v10` and backfills the
  27 materials from `backend/online/market-release-policy-v18.ts`, the same
  source the activation migration was generated from;
- constrains the table so a declared floor must clear its vendor price
  (`market_price_band_clears_vendor_v20`) and an approved corridor must declare
  one at all (`market_approved_band_declares_vendor_v20`);
- clamps `private.market_quote_price_band_v10` **after** the rarity/quality
  scaling, so the quoted floor is what gets checked, not the stored one. A
  vendor floor above the corridor cap returns `vendor_floor_above_cap` rather
  than quoting at a loss-making price.

Equipment priced from the per-tier fallback alone is now refused outright
(`vendor_floor_undeclared`): a tier anchor knows a tier, not an item, so it
cannot say what the vendor pays for one specific piece. No shipped 2.0 gear id
(`T<n>P_`, `T<n>X_`) ever matched that path, so nothing loses a price it had.

Equipment transfers stay off — `market_equipment_guard_v8` keeps its hard-false
constraint and this migration does not touch it. The point is that switching
them on later cannot mint Gold.

Proof: `backend/online/tests/market-vendor-floor-v20.ts` checks all 1,350 gear
quotes (9 tiers x 6 rarities x 5 qualities x 5 enhancement ranks) clear vendor
value and that the 27 materials stay exactly where V18 put them;
`backend/tests/market-v20-vendor-floor-sql-disposable.cjs` proves the table
refusals bite and that a corridor which clears the vendor when stored but not
when scaled is quoted at the clamped floor. Both are in
`npm run test:market-readiness` (19 suites).

Like V19 it is deliberately NOT in `run_market_v12_full_stack_ci.sh`; the
disposable suite installs all 30 files on a clean cluster instead.

## Deployment order (production)

1. Apply `20261224191000_market_authenticated_surface_v18.sql`. Nothing changes
   for players: every wrapper still answers `market_disabled`.
2. Apply `20261224191500_market_material_depth_and_fill_v19.sql`. Still nothing
   changes: the material rows and the fill answer `market_disabled` too.
3. Apply `20261224192000_market_vendor_floor_guard_v20.sql`. Still inert: it
   constrains corridors and clamps quotes, and every material corridor already
   satisfies it.
4. Apply `20261224192500_market_partial_fills_v21.sql`. Still inert, and the
   largest of the inert steps: it re-creates the resource settlement routine
   (without the listing-time lot check, which must not judge a stack the
   market itself cut), redefines the eligible-offer view for the same reason,
   and adds the split, the fill plan, the quote and the buy wrapper.
5. Apply `20261224193000_market_category_fees_v22.sql`. Still inert, but this
   is the step that MOVES DATA: it raises 19 of the 27 resource floors to
   clear the vendor at 8%, and adds a `fee_basis_points` column to the price
   bands and to the completed-sale ledger. Rows written before it keep 500 and
   stay valid. It must never be applied without V21, because both re-create
   the settlement routine and V22's copy is the later one.
6. Apply `20261221151000_market_release_activation_v18.sql`. The Market opens.
   This is the only step a player can see, and the only one to undo.
7. Apply `20261224193500_market_t5_purchase_floor_v23.sql`, then
   `20261224194000_market_equipment_catalogue_v23.sql` and
   `20261224194500_market_equipment_surface_v23.sql`, in that order. Still
   inert: the equipment guard is untouched, so every gear wrapper answers
   market_equipment_disabled. The catalogue file is authoritative -- it
   DELETES equipment rows it does not list, so a narrowed tier range really
   narrows -- and the T5 floor must land first or T5 gear would be listed
   and unbuyable.
8. Ship a client build (the two release flags in
   `apps/mobile/src/core/release-flags.ts` are already on; without the steps
   above the client simply shows no Market entry).

Steps 1 to 5 are inert and can land well before step 6; step 6 is reversible
with the kill switch. V21 and V22 go together or not at all.

**Those four are not the whole cutover.** Production (`nyjwigipamnvpdvpauuv`) was
checked on 2026-12-23 by object existence rather than migration names, and it
holds only the early custody foundation: 17 `private.market_*` tables and
functions, through `20261108175500_market_gold_purchase_private_v3`. It has no
price bands, no lot or tax policy, no browse read model, no acquisition or abuse
policy, no public wrappers. The Market cutover is therefore **30 migrations**:
the 22 private-chain files from
`20261108181000_market_purchase_claims_private_v4.sql` through
`20261224191000_market_authenticated_surface_v18.sql` in version order, then
V19, then V20, then V21 and V22, then the three V23 equipment files,
then activation. Opening gear trading is a further step again: it needs a
reviewed migration dropping market_equipment_guard_v8's CHECK, which no file
in this chain does.

**Apply activation out of version order, last.** Its version
(`20261221151000`) sorts BEFORE V19 (`20261222160000`) and V20
(`20261223090000`), so applying the chain in plain version order -- or running
`supabase db push` -- opens the Market before the material rows and the vendor
floor exist. Everything except activation is inert, so the first 24 can land in
any sitting; only the last step is visible, and the kill switch
(`update private.market_runtime_guard_v1 set trading_enabled=false`) closes it.

No client build is needed beyond `main`: both release flags are already on and
the navigation entry appears only when `market_status_v18` says the server is
open.

## Still open

- Live rollout: staging QA with real accounts, production backup, a controlled
  cohort, telemetry and an on-call procedure. Nothing in this pass replaces
  that.
- Equipment trading: needs a per-item or `T1P_`-aware tier band, a decision on
  character binding, and a valuation for enchant rank, quality and gems.
- Price review from real sales: the V11 recommendation model still requires 30
  settled trades, 10 distinct buyers and sellers and human review. No corridor
  moves automatically.
