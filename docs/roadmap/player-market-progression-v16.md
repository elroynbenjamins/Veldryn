# Veldryn Player Market — V16 character-level purchase restrictions

**Status:** HIDDEN, DESIGN DRAFT / MARKET T1–T4 EQUIPMENT LEVEL THRESHOLDS APPROVED BY OWNER (2026-11-12), NOT LIVE. Rarity premiums were also accepted. Later-tier market levels and per-SKU resource mapping remain provisional. No market rollout, public route, production migration, pricing approval, item tradability approval, or general equipment progression rebalance is authorized by this document.

## Why

Market purchases must not skip character progression. Existing V33 equipment items already expose `requiredLevel` calculated with `rebasedCombatLevelFromLegacyLevel`, and use `TIER_CHARACTER_LEVEL_FLOOR` before the XP rebase. **Reuse the actual per-item rebased `requiredLevel`; never compare a rebased character level to legacy raw tier floors.** Do not use account level, profession skill, highest roster character, or combat discipline levels.

## Equipment market purchase thresholds (rebased character levels)

| Tier | Existing in-game equipment floor | Market purchase minimum | Market approval | Equipment availability |
|---|---:|---:|---|---|
| T1 | 2 | **6** | **Owner approved** | released |
| T2 | 10 | **18** | **Owner approved** | released |
| T3 | 20 | **30** | **Owner approved** | released |
| T4 | 30 | **52** | **Owner approved** | released |
| T5 | 40 | **60** | Proposed follow-on minimum only; **not approved** | released in item catalog |
| T6 | 50 | **68** | Future placeholder; **not approved** | unreleased |
| T7 | 58 | **76** | Future placeholder; **not approved** | unreleased |
| T8 | 65 | **84** | Future placeholder; **not approved** | unreleased |
| T9 | 70 | **90** | Future placeholder; **not approved** | unreleased |

**Market and game progression are intentionally different.** Level 6/18/30/52 are **market purchase floors**, not changes to crafting, monster drops, quest loot, existing item `requiredLevel`, or ordinary equipment eligibility. The item's own `requiredLevel` can exceed its tier floor. Source: `apps/mobile/src/content/equipment-recipes-v33.ts`, `apps/mobile/src/content/equipment-items-v33.ts`, `apps/mobile/src/content/equipment-release.ts`, `apps/mobile/src/core/progression.ts`.

The T5 existing equipment floor of 40 must **not** accidentally become a market threshold of 40 below T4's approved 52. **Do not activate T5 market trading until a later-tier threshold is approved**; 60 is a coherent suggestion, not an owner decision. T6–T9 remain blocked while unreleased, even for eligible-level characters. Future floors should preserve a monotonic tier ladder while keeping attainable rarities within the maximum character level.

## Proposed additional market acquisition restriction by *actual crafted rarity*

| Rolled rarity | Additional character levels above exact equipment requirement |
|---|---:|
| Common | 0 |
| Uncommon | 0 |
| Rare | 2 |
| Epic | 4 |
| Legendary | 6 |
| Mythic | 8 |

**Approved T1–T4 gear purchase formula:** `max(exact item.requiredLevel, approved MARKET tier purchase floor) + rarity market premium`. Examples at the current market floor: T1 Common 6, T2 Rare 20, T3 Epic 34, T4 Legendary 58, T4 Mythic 60. An individual piece with a higher equipment level still uses that higher requirement before adding rarity premium. The rarity must be the persisted *rolled instance rarity*, not a default inferred from the tier, item ID, or asking-price multiplier. Quality, enchants, socket gems, attributes, set, or asking price do not reduce unlock levels. For T5 onward use the same formula **only after the market tier floors are individually approved**.

The rarity addition applies to buying a market listing, not a retroactive change to drop or self-crafting equipment eligibility. If market-owned gear can be routed via a shared bank or switched to a lower-level character, delivery/equip must also enforce the market-acquisition requirement or preserve the locked recipient/market provenance so the rule cannot be bypassed; do not impose a universal rarity equip change on existing crafted gear by accident.

## Resources, processed materials, gems, and tools

**Resource restrictions remain separately scoped to source/item policy**: the user's 6/18/30/52 change explicitly applies to *equipment market purchase tiers*, not automatically to materials. T1/2/3/4 resource floors provisionally remain 1/10/20/30, subject to per-SKU review. This lets lower-level gatherers sell useful materials without buying gear beyond their progression.

- Every tradeable stack SKU should get a **reviewed canonical source tier / required character level** in the server-side item policy, not a tier guessed from its sale price, name, or the *highest* recipe that consumes it.
- A material shared between T3 and T4 recipes remains T3-gated if its ordinary source is T3. Example proposal: Dunewood and Sunstone Ore are T3 (20); Frostiron from Frostmarch is T5 (40). A genuinely T4-only component is T4 (30). Early universal materials remain level 1.
- Raw, refined, and recipe output materials should use their own reviewed item requirement, not the buyer's Mining/Woodcutting/Smithing level. Buying a resource never bypasses skill requirements for *using* it.
- Tradable tools, tool blueprints and combat-effect gems should use their actual required level or source-tier policy; a standalone rare gem is not treated as 'Mythic gear' without a verified rarity rule of its own.
- Bound/quest/event-currency/guild currency, unverified or unreleased items remain blocked independent of level. Time-limited event materials need deliberate item-specific policy; no blanket event bypass.
- Listing can remain visible with a lock and `Requires Character Lv. N`; server grants no purchased item before eligibility. Browse may filter to `Can Buy Now`.

## Server-side enforcement contract (future hidden implementation)

1. Resolve authenticated account and the **currently active, account-owned character** from authoritative online state and the exact XP-derived rebased level, under the same account/revision lock as the purchase. Never trust an account level, level, tier, rarity, item payload, character ID, or level claims from the client.
2. Resolve an active offer's exact escrow-held SKU/Forge instance and its authenticated policy. Check tradeability, release status, class compatibility (for equipment), item identity, tier, source level, and *persisted crafted rarity*. Unknown/missing policy or malformed tier/rarity fails closed.
3. Check `buyer_level >= requirement` **inside both resource-stack and exact-equipment purchase transactions**, after locking/reloading the offer and before Gold movement, tax, delivery, sale receipt, or offer closure. Return a stable `market_level_required` code with safe requirement details from the server; the seller's offer remains active.
4. Perform the same check when selecting a delivery recipient or transferring market-acquired equipment to a lower-level character; remain pending rather than losing the purchased item. Future family/account-shared stores must not defeat this rule.
5. Preserve atomic Gold conservation, 5% seller completed-sale fee, existing V14/V15 draft min/max price decisions, 20 active listing policy, unique instance identity, immutable rolls/sockets, idempotency, cancel/expiry, and inbox settlement.
6. For better UX, show `Requires Lv. N`, class conflict, `Unreleased`, or `Not tradeable` as separate states. Disable purchase but keep relevant item detail readable. Requirements must be calculated using the same authoritative policy, not duplicated UI math.
7. Do not activate `PLAYER_MARKET_RELEASED`, `MARKET_EDGE_TRANSPORT_RELEASED`, `trading_enabled`, or ungranted private RPCs. All preparation remains inaccessible to players.

## Minimum acceptance tests

- Market T1 Common level 5 blocked / 6 eligible; T2 Common 17/18; T3 Common 29/30; T4 Common 51/52. A level-2 player may still craft or equip eligible T1 gear, but cannot buy it before level 6.
- The approved rarity offsets give T2 Rare 20, T3 Epic 34, T4 Legendary 58 and T4 Mythic 60 at their tier floors. T4 Mythic at level 59 is blocked and at level 60 eligible; higher individual item requirements are still respected.
- The released T5 tier must not be market-purchasable with its old level-40 floor once T4 requires level 52; pending explicit T5 approval, fail closed for T5 market acquisition. Future-tier placeholders never imply release.
- T3-gated Dunewood can be bought at 20 even when a T4 recipe also consumes it; T4-only material cannot be bought at 20.
- Character level must be derived from XP; an account with level-40 main and level-5 alt cannot buy T4 on the alt; profession level 99 cannot override this.
- A forged request replacing exact rarity/tier/item/character, stale state revision, rejected purchase, claimed delivery to low-level alt, malformed policy and unreleased T6+ all fail closed without Gold or receipt mutations.
- Legitimately self-crafted high-rarity gear is not silently nerfed by a market-only change; locked purchases must not leak or lose items.
- Existing V12/V15 hidden-market synthetic lifecycle, tax, pricing, cancellation, delivery and zero-activation assertions remain green.

**Next engineering task:** introduce a private, data-driven item acquisition-policy catalog and read-only eligibility preview, then wire it to both purchase RPCs plus claim and mobile locked-offer UI, under rollback-only integration tests. The owner-approved T1–T4 equipment floors and rarity offsets can now be used in hidden test-only policy; T5+ market floors and item-specific resource source-tier mapping still need review before trading is enabled.
## V16 implementation status (2026-12-05) — hidden policy catalog and enforcement landed

Both halves of the engineering task above are now implemented, **hidden and
fail-closed**. `MARKET_ACQUISITION_POLICY_RELEASED_V16` is `false`, every preview
carries `approved:false` and `canBuyNow:false`, the SQL objects are private and
ungranted, and `market_runtime_guard_v1` / `market_equipment_guard_v8` are
untouched. No item became tradable, no price or lot was approved, and no release
flag changed.

- `backend/online/market-acquisition-policy-v16.ts` — the policy catalog and
  read-only eligibility preview.
- `backend/supabase/migrations/20261205120000_market_acquisition_level_policy_private_v16.sql`
  — private policy tables and the gate inside both purchase RPCs and both buyer
  claim paths.
- Tests: `backend/online/tests/market-acquisition-policy-v16.ts`,
  `backend/tests/market-acquisition-v16-sql-static.cjs` (both in
  `npm run test:market-readiness`) and
  `backend/supabase/tests/player_market_v16_acquisition_level_gate.sql`
  (rollback-only, in `run_market_v12_full_stack_ci.sh`).

### Equipment

Owner-approved floors T1 6 / T2 18 / T3 30 / T4 52 and premiums 0/0/2/4/6/8, with
`max(exact item.requiredLevel, approved market tier floor) + rarity premium`. The
worked examples (T1 Common 6, T2 Rare 20, T3 Epic 34, T4 Legendary 58, T4 Mythic 60)
and a monotonic approved ladder are asserted. T5–T9 carry **recorded suggestions
only** (`ownerApproved:false`, and a SQL `null` floor under a CHECK that forbids an
approved tier without one), so T5 fails closed even at level 100 and cannot inherit
its old level-40 equipment floor; T6+ fails on both tier approval and release.
Coverage: 1620 catalog pieces, 720 policy-complete, 900 fail-closed.

### Stack SKUs — owner decision 2026-12-05

A stack's market purchase requirement is now the authored gate of its **cheapest
released source**, in the rebased character scale. This replaces the provisional
1/10/20/30 ladder in this document, which predated the XP rebase and did not match
live content: Sunscar's released gate is **26**, not 20, and Frostmarch's is **51**,
not 40. Rarity adds nothing to a stack — a rare gem is not Mythic gear.

`deriveMarketSourceEvidenceV16` derives sources from authored content only:
gathering and herb nodes via their **zone's** rebased character gate (never their
profession `unlockLevel`), monster drops via the rebased monster unlock level,
mining essence via its zone, dungeon rewards via the dungeon's minimum level, and
processed materials via the hardest input of their recipe, with cycle and depth
guards.

Of the 35 V10 draft corridors, 27 resolve a gate and 8 fail closed. Resolved
examples: Copper Ore / Copper Ingot 1, Wisp Dust 2, Ironwood Log 6, Aster-Iron
Ingot 13, Dunewood / Sunstone Ore / Amberglass 26, Astral Script 32, Glassbound
Core 38, Frostiron / Frostiron Ingot / Rimeglass 51, Choir Bloom 60.

Fail-closed, with no policy row at all: Blackglass Ore/Ingot/Core, Cinder Heart,
Cinderwood Log, Regent Sigil (Ashlands is still `inDevelopment` — correct), plus
**Frozen Heart** (Frostmarch boss drop, authored only in
`backend/src/server/equipment/equipment-resource-map-v25.ts`, not in client content)
and **Gem Dust** (a salvage output, not a gather, drop or recipe output). Those two
need an owner-reviewed entry in `MARKET_RESOURCE_SOURCE_OVERRIDES_V16`, which is
deliberately empty so an unmapped SKU never inherits a guessed level.

### Server enforcement

`private.market_assert_acquisition_level_v16` is called exactly once in
`market_purchase_stack_offer_v3`, `market_purchase_equipment_offer_v9`,
`market_claim_purchase_delivery_v4` and `market_claim_equipment_purchase_v9` —
after the release guard, the account locks, the idempotency receipt, the revision
fence and the reloaded offer/custody row, and **before** any Gold, delivery,
receipt, hold or offer mutation. The static test asserts that ordering per
function. It raises the stable `market_level_required`; the seller's offer stays
active and a blocked claim leaves the delivery `pending`.

The buyer level is derived from stored XP, never from a `character.level` field:
`private.character_level_xp_thresholds_v16` holds the 100 cumulative thresholds
generated from `characterTotalXpAtLevel`, so the server does not re-derive the
curve with its own float rounding, and the static test asserts every threshold
against the TypeScript curve. Equipment uses the **persisted rolled rarity** of
the escrowed receipt (`exact_receipt->>'rarity'`) or of the delivery receipt at
claim; stacks pass no rarity at all, and a rarity claim on a stack fails closed.
Claims additionally re-check the chosen recipient, so a purchase cannot be routed
to an ineligible character.

**Verification gap:** the migration and the new rollback-only SQL test have NOT
been run against PostgreSQL 17 — the Docker daemon was unavailable on the
authoring machine. The TypeScript catalog, the SQL/catalog parity test and the
call-ordering assertions all pass, but
`backend/supabase/tests/run_market_v12_full_stack_ci.sh` must be run on disposable
PG17 before this migration is trusted or applied anywhere, including staging. The
two existing V12 lifecycle fixtures were updated for the new gate (synthetic
snapshots now carry `xp`, and the synthetic Forge item gets a synthetic T1 policy
row inside the rollback), and that change is likewise unverified.

### Locked-offer UI (2026-12-05)

The policy now lives in `apps/mobile/src/core/market-acquisition-policy-v16.ts`,
beside `player-market-readiness.ts`, and `backend/online/market-acquisition-policy-v16.ts`
re-exports it and adds the coverage audit. The client and the server therefore read
**one** table; the only remaining copy of the requirement formula is the SQL one,
which the static parity test pins to the TypeScript branch for branch.

- `apps/mobile/src/core/market-offer-lock-state-v16.ts` turns a requirement into a
  single display state, so a screen performs no level, tier or rarity math:
  `market_closed`, `not_tradable`, `unreleased`, `policy_pending`,
  `class_conflict`, `requires_level`, `can_buy`. Precedence puts states the player
  cannot act on above ones they can work toward, so a locked offer never
  advertises `Requires Character Lv. 52` for an item that is not tradable or not
  released. `purchaseDisabled` is permanently true, and while
  `PLAYER_MARKET_RELEASED` is false every offer resolves to `market_closed`.
- `marketCanBuyNowOffersV16` backs the browse filter and is deliberately narrower
  than the badge: it keeps only offers with a complete policy whose level the buyer
  meets, and a forged buyer level empties it rather than widening it.
  `marketOfferLockSummaryV16` gives a browse header its per-state counts.
- `apps/mobile/src/components/MarketOfferLockBadge.tsx` renders the state. Authored
  and **unmounted**, like `MarketPriceHistoryChart`; it never renders an enabled
  purchase control.
- `apps/mobile/tests/market-offer-lock-state-v16.ts`, with paths and a test step
  added to `.github/workflows/hidden-market-foundation-validation.yml`.

**Drift caught by this work:** the TypeScript resolver ignored an instance rarity
passed for a stack SKU and returned its source gate, while
`private.market_acquisition_requirement_v16` already failed closed on that
combination. The TypeScript now fails closed too, with a
`stack_rarity_claim_invalid` blocker, and the static test gained TS/SQL
behavioural parity cases so this class of divergence cannot return silently.

### Equipment claim targets: the holder is chosen, not inherited

`private.market_claim_equipment_purchase_v9` rebinds an exact Forge receipt to
one character the buyer owns, and the V16 gate asserts that holder clears the
acquisition requirement **before** it branches on destination. So `bank` is not
an escape hatch: every destination binds the item to the chosen character. The
Inbox used to pass whoever happened to be active, which meant a player with a
qualifying main could still be refused because an alt was selected, with no way
to tell why.

- `apps/mobile/src/core/market-equipment-claim-targets-v16.ts` plans the claim:
  per-character expectation (`eligible`, `needs_level`, `requirement_unknown`),
  shortfall, and the recommended holder. It derives each level from **total XP**
  with `characterLevelFromXp`, the client twin of
  `private.market_character_level_from_xp_v16`, never from a stored `level`
  field, or the preview and the server would disagree at the boundary.
- It mirrors the server gate and nothing more. The gate checks level only, so a
  class restriction is reported as advice (`classMismatch`) and never as an
  expected refusal.
- `MarketInboxPanel` now shows a holder chooser for gear, with each character’s
  level and the level still needed, and claims to the chosen holder.

**A claim fails in the opposite direction to a purchase.** The purchase preview
fails closed, because granting what policy has not approved is the harm. A
delivery is already the player’s property, so withholding the claim control on
a client-side guess would strand it: every target stays `attemptable`, and
`market_claim_equipment_purchase_v9` remains the only authority — on refusal it
leaves the delivery pending with nothing granted.

**Known limitation:** `private.market_inbox_snapshot_v4` does not project the
delivery’s rolled rarity, so without one the plan reports the
rarity-independent minimum (the zero-premium floor) and labels it as a minimum
rather than the exact requirement. The test pins that the minimum never exceeds
the real requirement for any roll, so no workable character is ever hidden; the
cost is that a player may pick a holder the server then refuses, safely.
Projecting rarity is a one-column change to the inbox read model and should
land with the listing transport.
### Scope decision 2026-12-06: no price graphs on the first Market screen

The owner decided that the first released Market screen ships **without price
history graphs**. Players get the offer list and the locked-offer state; the
7/30/90-day median chart is deferred past first release, not cancelled.

Nothing was deleted, because nothing was wired up: `MarketPriceHistoryChart` was
already authored-and-unmounted, `private.market_completed_price_chart_v13` has no
client caller, and its EXECUTE grant is revoked from `anon` and `authenticated`.
So this decision is recorded rather than implemented — the point of writing it
down is that the chart must **not** be picked up as "nearly done UI" when the
listing transport finally lands. The settlement ledger
(`private.market_completed_sale_history_v13`) keeps recording completed sales
either way, so deferring the graph loses no history; the data will already be
there whenever the screen is wanted.

Anyone mounting the chart later must re-check the thin-day suppression (a UTC day
needs at least three completed sales from three distinct buyers **and** sellers)
before it can show real player prices — the suppression is the privacy and
manipulation control, not a cosmetic filter.
### V17 abuse controls (2026-12-06)

`20261206120000_market_abuse_controls_private_v17.sql` adds the per-account
value limits, velocity throttles and repeated-pair monitoring that the V12
launch gate listed as INCOMPLETE. Five limits: buyer purchase velocity, buyer
Gold outflow, seller sale velocity, seller Gold inflow, and trades between one
buyer/seller pair.

- **Usage is measured over `private.market_completed_sale_history_v13`**, the
  immutable per-offer settlement ledger. Only real settled trades fill a quota,
  so unsold listings, cancelled offers and failed purchases cannot inflate one,
  and `market_reject_history_edit_v13` means nothing can be edited to deflate
  one. Each window is read from its own policy row, so the SQL and the
  TypeScript share one number instead of keeping two.
- **The throttle is asserted in both purchase RPCs** after the release guard
  and the V16 level gate, and before the first mutation, so a refusal moves no
  Gold, creates no delivery and does not mark an offer sold.
- **Every limit ships unapproved behind a hard-false CHECK**, so the gate
  refuses every purchase until a separate reviewed migration drops that
  constraint with owner-approved numbers. An unreviewed throttle must never
  read as no throttle. The provisional numbers in the module are a starting
  point for that review, not policy.
- **The thresholds are server-only.** The V16 acquisition policy lives in mobile
  core because a player must be told why an offer is locked; a throttle is the
  opposite, since publishing the window and the ceiling in the client bundle
  tells an abuser how to stay under them. The client only ever receives
  `market_limit_reached`, and the test pins that this message leaks no window
  or ceiling.
- **Not duplicated:** the 20 active-listing ceiling is already enforced in both
  publish paths and covered by `player_market_seller_offers_v5.sql`. A second
  copy would only be a second number to drift.

Covered by `backend/online/tests/market-abuse-limits-v17.ts` (fail-closed
behaviour, and the arithmetic exercised against synthetic approved ceilings),
`backend/tests/market-abuse-v17-sql-static.cjs` (seed parity, call ordering, no
grants, no leaked thresholds; the ordering and seed assertions were both
verified non-vacuous) and
`backend/supabase/tests/player_market_v17_abuse_limits.sql` (rollback-only:
refusal while unapproved, inclusive ceilings, self-dealing, a deleted limit
row, pair isolation, and the committed gate still closed after rollback).

**Traceability needs no new ledger.** The settlement history already records
buyer, seller, item, per-unit Gold, lot size, burned tax and settlement time
per offer, and `market_action_receipts_v2` keys every action to its idempotency
receipt. What is missing is an operator read model over them, which belongs
with the Observability QA case rather than here.

**Still unverified:** like V16, this migration has never run. The two V12
lifecycle fixtures were patched to approve generous synthetic ceilings inside
their rollback blocks, because every purchase would otherwise now be refused;
that patch is unverified too until the PG17 run happens.


## Launch gate uniformity (2026-12-06)

The release model in this document says activation requires a reviewed
migration that drops a hard-false CHECK. That was true of five of the eight
gates. `market_price_bands_v10.approved`,
`market_equipment_tier_bands_v10.approved` and
`market_listing_lot_policies_v11.approved` merely *defaulted* to false, so an
ordinary `UPDATE` would have activated them — no migration, no review. On the
page both shapes read as "defaults false", which is why it went unnoticed.

All three now carry named hard-false constraints, matching
`market_abuse_limit_policy_v17`. The three lifecycle fixtures that approve
those tables drop the new constraints inside their existing rollback blocks,
exactly as they already did for the runtime guard and the item policy. No
behaviour changes while the Market is off.

Two findings worth recording because both were misleading rather than wrong:

- `market_custody_assets_v1.held_quantity = 0` carried a comment saying a
  release migration had to relax it. It is in fact relaxed by
  `20261108173000_market_atomic_stack_reservation_private_v2`, the migration
  that introduces the first path able to create a hold. The comment would have
  sent release day looking for a gate that does not exist, and has been
  corrected.
- `market_equipment_tier_policy_v16.owner_approved` is seeded **true** for
  T1–T4. It records an owner approval rather than gating one, so it correctly
  has no hard-false constraint and must not be given one.

The full inventory of what release must drop, and which entries need an owner
decision first, is in `player-market-launch-readiness-v12.md` under "Release
activation inventory".

### Two static guards, because the SQL still has not run

Neither guard executes SQL, and neither substitutes for the PG17 run.

- `backend/tests/market-release-gates-static.cjs` reads the gate set out of the
  post-rollback release check in `run_market_v12_full_stack_ci.sh` — so the
  list cannot drift from what CI enforces — and asserts every gate is
  unsettable without dropping a constraint, and that each gate table is
  RLS-enabled and revoked from the API roles.
- `backend/tests/market-migration-chain-static.cjs` replays all 26 migrations
  in CI order and resolves every `private.*` table, function and dropped
  constraint against what the chain has actually defined by that point. It
  understands PostgreSQL's generated constraint names and validates the column
  each one sits on, which is how a wrong drop target actually goes wrong. Both
  were probed by injecting the mistakes they exist to catch.

### Still outstanding before any trading

1. ~~Disposable PG17 run of the full 26-migration chain and its fixtures.~~
   **Done 2026-12-06 on PostgreSQL 17.6.** The whole suite runs clean from an
   empty cluster, exit 0, after fixing six real defects the first run exposed
   - including `pg_catalog.greatest(...)`, which made the V16 requirement
   function raise on every call, so the equipment level gate could never have
   worked. No static guard could have caught that; see the fix commit.
2. Mounting the locked-offer badge, which needs the authenticated listing and
   item-detail transport that the V12 gate still blocks.
3. Owner-approved numbers for the five V17 abuse limits, and the reviewed
   migration that drops their hard-false CHECK. Until then the throttle
   refuses every purchase.
4. Owner decisions: T5+ market tier floors, and reviewed override entries for
   Frozen Heart and Gem Dust.
5. Everything else the V12 launch-readiness gate blocks (protected gateway,
   release switch, live rollout) is unchanged by this work.
