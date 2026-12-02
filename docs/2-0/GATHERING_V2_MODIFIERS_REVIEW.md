# Gathering 2.0 — tools, specialization and weather (pass 3)

Hidden proposal and executable fixtures only. No minted tools, new items, real equip permissions, new XP payout, UI, database writes, or live effects.

## Reuse instead of replacing existing systems

Existing #1644 defines the tier XP ranges 2–4 / 3–5 / 4–6 / 5–8 / 6–9 / 7–10 / 8–11 / 9–12 / 10–14 percent, one roll per tool, additive matching-skill XP and 60% cap. #1680 defines one active and one reserve physical copy per tier, only the active copy contributes, and settlement before swapping. Preserve both. The branch's current legacy Herbalism has no tool and no missing-tool penalty. New tool-less Herbalism must remain functional. Existing legacy tool IDs, blueprints, stats, and entitlements cannot be reclassified just because their name resembles a new candidate. Reconcile all proposed IDs with canonical 2.0 tool definitions before registration.

20 T1–T5 candidate tool entries (pickaxe, hatchet, rod, sickle). All recipes are placeholders using same-tier ore/timber/fibre with no mandatory rare material; reconcile processed ingredients, skill gate, Gold, blueprint/knowledge and crafting time with the real Smithing and independent-career tracks. No base tool-speed redesign is authorized here. New speed/rare affix candidate ranges T1–T5 2–4 / 3–5 / 4–6 / 5–7 / 6–8%. New modifiers are additive basis points; rare is relative to base probability. Reject duplicate tiers/copies, wrong profession, reserve slots and out-of-range rolls. Exact-copy mint/custody and migration proof remain outstanding. Null roll contributes zero, not a fabricated roll. T6–T9 XP policy retained, no tool definitions for those tiers yet.

## One specialization per profession, no new mandatory XP grind

| Profession | Speed + XP | Yield | Relative rare chance |
| --- | --- | --- | --- |
| Mining | Mineral Prospector | Deep Excavator | Gemseeker |
| Woodcutting | Forester | Timberwright | Heartwood Seeker |
| Fishing | Angler | Netmaster | Pearlseeker |
| Herbalism | Botanist | Cultivator | Wildseeker |

Proposed milestones at profession 25/50/75: speed +3/5/7% and XP +2/3/4%; yield +4/7/10%; relative rare +10/18/25%. This is a choice, not a separate grind or extra mastery levels. Existing per-node mastery stays independent. Actual integration must reconcile specialization, mastery, class affinity, gear, VIP, food and pets into an approved global budget. Fixture caps speed 45%, yield 25%, relative rare 75%, XP 60%; the cap applies only to modeled modifier sources, not a promise of full runtime cap. Method effects remain separate. Snapshot at start; changes must settle before restart.

## Environment

Uses existing season/weather IDs. Candidate spring yield +5%, summer speed +5%, autumn yield +3%; rain herbs +8% yield / fish +6% speed +4% yield; mist botanical relative rare +10%; storm mining +8% yield; Bloomwind wood +8% yield / botanical relative rare +15%; heatwave mining and Harvest Wind wood +6% speed; frost mining +6% yield. No new gating or resource availability based on weather. Replaces old environment modifier for *new* nodes only if approved; do not stack both weather systems. Legacy remains unchanged. Current fixture freezes a supplied environment; actual server must derive it from zone/time, not trust a client selection.

## Validation

Previous exact head 1e0e84422a37623b0e577118d39ee98ebafa3c21: dedicated gathering run 46305688778 success. Broad merge regression failed full mobile core suite; mobile validation failed Expo dependency compatibility. No broad fixes attempted.

New modifier and settlement tests validate 20 tools, 12 specializations, every targeted resource rate, source skill isolation, duplicate tier/copy and reserve rejection, locked levels, invalid weather and immutable combined method/tool/style/weather settlement. Exact new head CI pending. No actual source receipts or authenticated service wiring yet.
