# Archived Harvestwake event

Harvestwake did not run in 2026. The event is **archived source-only**: every asset stays in the
repository for a possible future edition, but nothing Harvestwake is imported by runtime code, so
none of it is bundled into a build.

React Native bundles an asset only when a `require()` references it. Keeping the files on disk
costs nothing in the shipped app; restoring the event means restoring the imports listed below.

## What was removed from the build

| File | What was removed |
|---|---|
| `src/theme/event-decoration-assets-active.ts` | the whole `EVENT_DECORATIONS` entry — `frame_harvestwake_festival.webp` + `events/harvestwake/badge.webp` |
| `src/theme/profile-background-assets.ts` | the `bg_harvestwake` preview; `bg_grand_storehouse` now previews from its own `grand_storehouse_wide_v2.webp` instead of borrowing the Harvestwake thumbnail |
| `src/theme/card-background-assets.ts` | the `bg_harvestwake` wide/square/portrait entry |
| `src/theme/profile-border-assets.ts` | `frame_amber_vine` and `frame_wheat_crown` (Harvestwake reward borders) |
| `src/theme/guild-raid-art.ts` | the `harvestwake` boss artwork; the key is gone from the visual-key union |
| `src/theme/event-backgrounds.ts` | Harvestwake art; the key now stands in with Bloomwake art to satisfy `Record<LiveEventVisualKey, number>`. This module has no importers. |
| `src/components/AnnualEventCalendarPanel.tsx` | `FESTIVAL_ART.harvestwake` (no calendar entry used it — Harvestwake has never been an annual event definition) |
| `src/components/coop/DungeonCombatStage.tsx` | the `harvestwake` stage and its `name.includes('harvest')` branch; harvest-named seasonal dungeons now use the neutral courtyard scene |
| `src/components/GuildRaidEncounter.tsx` | `harvestStage`; the `harvestwake` branch now falls through to `ruinsStage` |
| `src/core/guild-pve-encounters.ts` | the `EVT_ANNUAL_006` → "The Withered Harvester" mapping (see note below) |
| `src/components/StoreCollectionsPreview.tsx` | default season tab moved off Harvestwake to Frostfall; the Autumn tab itself is a season label, not event art |

### Note: the EVT_ANNUAL_006 mapping was wrong

`guild-pve-encounters.ts` mapped `EVT_ANNUAL_006` to the Harvestwake guild boss, but
`EVT_ANNUAL_006_2026` is **Suncrest Games** (`src/content/annual-events-v4.ts`). A Suncrest raid
would have rendered as "The Withered Harvester" on harvest art. Removing the mapping lets Suncrest
fall through to the generic `default_event` presentation. If Harvestwake returns it needs its own
annual event ID — do not reuse 006.

## What deliberately stays in source

Pure data, no assets, no bundle cost — kept so a future edition is a small change:

- `harvestwake` in `src/content/live-event-visual-keys.ts`, `src/theme/event-palette.ts`
  (`#d49a52`), the `Harvest Taffy` candy name in `src/content/live-events.ts`, and the `◆` glyph
  in `src/components/EventIdentityBadge.tsx`
- `bg_harvestwake`, `frame_amber_vine`, `frame_wheat_crown` definitions in
  `src/content/collectibles.ts` — already excluded from `COLLECTIBLES`, which filters the
  `event` collection group
- pet/companion metadata in `src/content/event-collectible-metadata.ts`,
  `event_collectibles_v2.json` and `src/content/event-companions-v2.ts`
  (`EVT_PET_011`, `EVT_PET_012`, `EVT_UNIT_006`)
- every asset under `assets/events/harvestwake/`, `assets/event_collectibles/harvestwake/`,
  `assets/card-backgrounds/harvestwake_*`, `assets/profile-backgrounds/bg_harvestwake.webp`,
  `assets/profile-borders/frame_amber_vine.webp`, `frame_wheat_crown.webp` and
  `assets/events-startup-v1/borders/frame_harvestwake_festival*.webp`
- the nine equipment sets in `art-review/event-sets-v1/production/manifest.json`

## Restoring the event

Harvestwake has never had a `LiveEventDef`, so it is not in `LIVE_EVENT_CATALOG` and cannot
activate. A real edition needs a definition with a new annual ID, a `liveEventVisuals` bundle in
`src/ui/live-event-visuals-active.ts`, and the imports in the table above restored.

Do not restore runtime imports until an actual Harvestwake release is approved.
