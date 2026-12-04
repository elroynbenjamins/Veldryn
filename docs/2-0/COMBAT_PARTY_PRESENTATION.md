# Combat 2.0 — portrait-first party presentation

Approved design standard: enemies on top, allies on the bottom, for cooperative
dungeons (including Q-Mode), party events, guild bosses and multiplayer world
bosses. The shared private 2.0 replay stage implements this layout. Existing
production encounter screens remain unchanged until their authorized hosts are
integrated; this document does not imply they have been migrated.

## Identity rules

| Participant | Primary artwork | Indicators |
| --- | --- | --- |
| Viewer | Selected public profile icon, class fallback | Gold border, actual encounter class/role |
| Real player | Selected public profile icon, class fallback | Actual encounter class/role, friend and/or guild badge if known |
| Player Echo | Original player's selected public profile icon, class fallback | Echo label, actual encounter class/role, explicit cached relationships |
| Generated NPC | Class combat portrait | NPC label, actual encounter class/role |
| Enemy | Existing enemy art or regional atlas cell | Enemy styling, never a player icon |
| Equipped companion | Owner-bound assist portrait when applicable | No extra persistent party slot |

Friend and guild badges are independent. If the relationship is not known,
show neither; never infer social identity from names, class or a guild crest.
The profile icon is cosmetic and must not determine combat class, role or stats.
Use one primary portrait, not a second redundant large class portrait.

## Integration contract

- `coopPortraitActorsV2` accepts existing ordered coop roster slots and explicit
  viewer-relative friend/guild member IDs already resolved by the host. A host
  maps its cached account-level relationships to encounter member IDs before
  calling this adapter. Do not fetch an account icon or social relationship per
  combatant during playback. Do not expose private account IDs in a replay.
- `CombatActorPortraitV2` reuses existing local profile/atlas, class, role and
  monster artwork. Explicit null icon selection prevents an account lookup.
- `partyVisualAnchorsV2` places one to four participants per team in centered,
  stable rows, at most two cards per row. One centered, two side-by-side,
  three front pair plus centered rear, four 2 × 2. Allies face enemies from
  the bottom. Enemy rows mirror the formation. Host roster order is fixed;
  for the three-owned-character guild boss use tank, damage, support order.
  Positions do not affect gameplay, targeting, or stats. `CombatReplayCueLayerV2` draws effects in a separate non-interactive
  overlay. Portrait inspection can be supplied by the host without interrupting
  playback; the QA fixture demonstrates the callback.
- Reserve a stable portrait/label slot; never move actors due to health, shields,
  active effects, death or relationship updates. Cards use fixed 88dp height,
  46% stage width up to 168dp, stable 2dp borders, 8dp row gap and 48dp arena
  gap. Stage heights are 240/336/432dp for 2/3/4 rows; no changes mid-fight.
  Portraits use a shared size/endpoint geometry, so effects avoid the name and
  health text. `projectCombatCardStateV2` accepts optional encounter/revision/
  actor/cursor-bound HP, shield and status values from the authoritative host.
  Unknown values show empty reserved lanes, not fake full health.
- Companions remain owner-bound assist cameos; this pass does not replace the
  existing dungeon companion assist presentation.
- For modes with more than four participants, use a separate explicit
  viewer-focused group/summary design. Never silently omit participants and
  pretend the full raid fits into a four-slot party formation.

## Validation

Private synthetic party review uses bundled profile icon IDs, one friend, one
guild member and a player Echo with both badges. Runtime policy cases cover
NPC/monster exclusion, fallback and malformed IDs, and duplicate roster
rejection. The separate synthetic guild boss review uses three owned characters,
front pair and centered support, with selectable focus. Formation regressions
cover all 16 roster counts at six viewport widths (96 combinations), exact
portrait anchors, no overlap, stable slots and invalid state rejection.
Full mobile CI, real host adapters, accessibility/device testing
and production release are separate gates.
