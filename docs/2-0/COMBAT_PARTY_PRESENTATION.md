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
  active effects, death or relationship updates. Cards use fixed 104dp height,
  46% stage width up to 168dp (a lone enemy uses 90%, capped at 280dp),
  stable 2dp borders, 8dp row gap and 48dp arena gap. Stage heights are
  272/384/496dp for 2/3/4 rows; no changes mid-fight. A separate 58dp boss
  warning strip is reserved only for encounters with a boss.
  Portraits use a shared size/endpoint geometry, so effects avoid the name and
  health text. `projectCombatCardStateV2` accepts optional encounter/revision/
  actor/cursor-bound HP, shield and status values from the authoritative host.
  Unknown values show empty reserved lanes, not fake full health.
- A fixed 16dp feedback lane uses the confirmed event amount, signed damage,
  heal/shield styling or MISS. Latest visible cue per target; no accumulation
  or invented amounts. Reduced motion is static. Companions remain owner-bound
  assist cameos in this lane, shown only at the existing recorded assist cue.
  No extra formation slot or inferred companion hit.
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
Full mobile CI, accessibility/device testing and production release are separate gates.

## Completed dungeon replay comparison

`DungeonReplayFormationV2` connects the existing ordered cooperative roster,
completed server replay and the host's exact cue index. It uses
`playbackCombatantState` and `playbackCombatantStatuses` without creating another
network request or playback clock. `dungeonReplayEventsV2` takes only the
displayed prefix, including correct same-timestamp ordering. Casts, phases and
assist activations do not become damage. The existing inspection callback is
reused. Recorded cast duration and explicitly known interruptibility are shown;
a remaining time is shown only when supplied in a valid scoped projection.
Missing/ambiguous roster IDs fail closed.

The comparison is only loaded with
`__DEV__ && EXPO_PUBLIC_COMBAT_FORMATION_V2_REVIEW === '1'`, for completed
non-anticipation replays. The original stage and playback controls remain.
The existing dungeon roster supplies profile icon IDs, but viewer-relative
friend/guild mappings still require host integration.

GuildRaidTheater / GuildPveEncounter currently expose aggregate shared boss HP
and attempt contribution, not a confirmed per-character three-actor replay.
Do not invent individual HP, healing, shields or hits from those aggregates.
The three-owned-character guild preview is synthetic until a verified roster,
actor state and recorded combat events are available. Party events also need
their authorized replay delivery/host integration. The live screens have not
been migrated or released by this pass.

Focused execution of fetched pure source with TypeScript annotations removed:
96 geometry combinations, 480 portrait endpoints, 13 dungeon prefix checks,
8 boss warning checks and 11 feedback formatting checks passed. This is not
a full TypeScript compilation, native rendering test or CI result.
