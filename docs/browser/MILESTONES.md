# Asterfall browser playtest

The experiment lives on codex/browser-world in apps/browser. Production services, mobile accounts and live economy data are separate. The original implementation already had reusable progression concepts, combat identities and artwork. The early browser version had two maps, rectangular barriers, simplified attacks and limited interaction. Review of the mobile classes, launch combat, skill catalogs and the existing browser simulation informed this slice.

## Development record

- 503fd68e1 and 262e94c39 established shared local sessions, dialogue, the Journal, directional animation and combat windups.
- 3d76bc42b connected the five overworld regions and added landmarks, light, weather and ambient activity.
- 38f80665c and 9a107c2b1 added four roles, twelve skills, hunt assistance, gathering and repeated harvesting. The browser uses its own balance projection. Base gathering durations are divided by six before the tool bonus. Ordinary resources take roughly 2.1 to 2.4 seconds.
- 9112eec03 linked the guided crafting path, inventory and wayseal equipment.
- 04fba74b2 introduced the Greenfields material grid, canopy layers, river, solid resources and temporary passage. A four-pixel material cell is distinct from the 16-pixel navigation grid. The shared server owns resource stock, regrowth and passability.
- a71b43f8f added the private Vault, three AI roles, route choice, telegraphed hazards, two boss phases and a single-claim chest. c1adbed1c added synthesized audio and mix settings.
- c18c2e095 refined movement, woodland interactions, combat, camera and network payloads. The health bars, hotbar layout and map frame were retained at the player's request.

## Refinement checks

1. **Environment.** Inspected painted tree sprites and the first playable ford. The straight trunk bases and bare banks stood out. Added tapered bark, irregular roots, grass overlap, bank shading and shallows. Replayed the crossing and inspected woods.png and across.png.
2. **Movement.** The original motion check had a single pace and subpixel camera offsets. Added Shift walking and snapped camera translation. The movement test measures 10 versus 22 pixels over two steps. Rechecked desktop and touch-sized play.
3. **Combat.** Shared attacks were hard to distinguish at impact. Added local critical hit stop and retained authoritative timing. Rechecked the shared wolf kill and the windup, interruption and dodge tests.
4. **Enemy behavior.** Straight pursuits could stick against a new solid trunk. Added detour routing with a retry interval. A simulated pup now reaches a player around a tree without entering its footprint.
5. **Harvesting.** Canopies obscured strikes and progress was difficult to judge. Adjusted transparency, added falling leaves and an arc around the worker and interpolated the tool pose. The browser felled the tree, crossed the log and caught a perch. A second player's simulated presence prevented regrowth underfoot.
6. **Dungeon.** The first arena was visually repetitive and the boss overlapped the top display. Added room-specific dressing, a pulsing core and adjusted vertical framing. Replayed the route and tested all four classes, optional paths, defeat and repeat claims.
7. **Clarity.** Remote labels and health bars competed with the player. Reduced distant labels, kept quest cues and inspected town, phone, fight and river captures. Preserved the HUD layout.
8. **Audio.** Testing the sliders caught focus trapping after adjusting volume. Escape now restores keyboard interaction. Added a faster phase-two pulse. A browser probe observed Web Audio oscillator creation, stored music volume zero and then used the keyboard to open Pack. Audio fidelity has not been evaluated on physical speakers.
9. **Guidance.** The first full route sometimes selected ore in a different zone. Restricted searches to the active area. Updated the tracker around the forge and Abbey, the Journal instructions and the repeat harvest hint. Replayed from a fresh Dawnkeeper to the chest and verified the signet after reload.
10. **Performance.** The server sent every zone to everyone. Changed it to cache zone-specific object lists per step. At the point of comparison an empty initial snapshot dropped from 6,602 characters to 577 for town before adding town trees. Rechecked two connected clients, shared kill, chat, purchase and reconnect. Headless frame callbacks exceeded 60 per second on the short setup sample. That is not a hardware performance guarantee.

## Scope and next work

Greenfields uses a material map through its playable center. Mill scenery and borders are painted. Other regions still have painted base art with interactive objects, barriers and layered effects. The first five Vault stages share an arena, and the final arena has separate artwork. The party is simulated, while the overworld supports multiple actual sessions on the same local server. No simulated players are advertised as online.

This is a local slice. The single wayseal slot, class sheets, mirrored directions, tiered recipes and synthesized score leave room for visible equipment layers, more handcrafted environments, production formula parity, extended balance testing and a full cooperative dungeon service. Terrain state is per server lifetime. Public deployment requires authentication, persistent world design, moderation and load testing.

Use npm test in apps/browser and see its README for the two optional real-time browser checks. All test sessions use disposable data.
