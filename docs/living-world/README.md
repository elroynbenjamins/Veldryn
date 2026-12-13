# Veldryn Living World preview

The Android test app installs as **Veldryn Living** (`com.elroybenjamins.veldryn.living`). Its manifest removes network and billing permissions, backups and the production URI handler. It uses a debug signature and an offline save. No account login is needed. The package is for local evaluation only.

## Try it

1. Transfer `Veldryn-Living.apk` to an Android ARM64 phone and open it. With USB debugging already enabled, `adb install -r Veldryn-Living.apk` also works.
2. Open **Rootbound Vault**. Tap any future room to scout its risk and reward. Pick a connected room, then confirm at the bottom. Fight the hound or take the shrine for an immediate boon. Aim for two elites if you want to test the limits of your build.
3. Check party health and gifts by tapping the strip under the title. Health and cooldowns carry over. Camps restore 35% of maximum health and revive fallen allies. Elite victories and treasure rooms add critical chance. Boons stack until the run ends. Defeat the Rootbound Heart in room six to win.
4. Use the back chevron to leave and **World → Dungeon** to resume during this app session. Restarting the process discards the expedition. The offline practice party uses your class and three companions with preset level 25 stats. The English practice run has no entry costs or account rewards. The separate online Solo and Live route component shows a fork when the server offers two or three visible choices. Tap a node to inspect, then the original card to choose or vote. Future online rooms stay hidden.
5. The sample character also starts a hunt in Ironwood Forest. Open Combat to watch the hunt and expand **Combat details** for skill cues. **Change** opens the regional navigator.
6. To reset this sample, clear **Veldryn Living** storage only. That deletes its local progress. Do not clear the main game's data.

The fixture uses the default level 10 Wayfinder selection from the server catalogue, compiled once with `completeUnlockedSkillSlotsV2` and `compileGameplayCompactSkillsV2`. Only the first hunt has that frozen selection. Subsequent local hunts can use the legacy technique. No client-side skill compiler or changes to combat math are included. Network-only features are unavailable.

## Build and validate

Use the repository's pinned mobile dependencies and Android SDK. On Windows, use a short checkout path, the hoisted pnpm layout and the checked-in expo-iap patch. From apps/mobile, run `pwsh -NoProfile -File scripts/living-preview.ps1`. The script selects the preview manifest with the Gradle property `livingPreview`, disables Expo dotenv loading and server gameplay, validates package identity, launcher and permissions, then copies the APK to the mobile directory. Use only this script for the Android preview. No EAS upload, release submission or migrations are required.

Run `node ../../tools/run-mobile-core-tests.mjs --match living-preview` for the one-minute replay test. This measures projection CPU time on the host. It cannot measure native frame pacing, memory or battery consumption.

## Dungeon validation

Run node ../../tools/run-mobile-core-tests.mjs --match vault-practice from apps/mobile. The deterministic sample covered all nine classes and six room types across 72 expeditions, with 62 wins and 10 losses. These scripted choices are a regression check, not an estimate of player win rates. A separate host run of 201 combat rooms measured 11.6 ms median and 26.0 ms p95 for enterRoom while builds were running. The combat simulator runs synchronously. Profile on a phone before expanding enemy counts.

[Route](vault.png) · [Battle](battle.png) · [Draft](boons.png) · [Recap](recap.png) · [Small screen](small.png)

Screens captured from the offline Expo web export at 390 × 844 and 320 × 680. Native device performance and multiplayer playtesting remain outstanding. Combat playback samples up to 18 events. Skip and reduced motion leave the simulated outcome unchanged.

## Rendering and art

The live surfaces share HuntingPreview and the existing foreground replay store. Combat resolution and offline settlement remain in the game core. The 750 ms projection interval can coalesce hits. Only observed events trigger effects. Direct casts use non-periodic hit timestamps and support skills use projected deadlines when available. A circular arrow marks the authored duration when there is no reliable countdown. Empty slots indicate missing selections.

React Native Animated and the existing stepped PixelFx sheets support the current transforms, transparency and particles on both native platforms. A separate Skia canvas or Reanimated runtime would add native dependencies and build work without replacing the existing projection. Reassess after device profiling or when moving to articulated animations. Regional images are static bundled resources, decoded on demand by Image. No per-frame texture downloads or independent combat timers are used.

- The 576 × 576 transparent heroes.png atlas contains nine 192 × 192 cells in row-major order. See the typed class map in LivingScene.tsx. Keep boots at the lower edge, a dark outline, upper-left lighting and a right-facing three-quarter pose. A typical head occupies about one quarter of a cell. Leave effects outside the base sprite.
- Render at 84, 104 or 122 logical pixels according to the surface. Normalized slot anchors cover helmet, armor, weapon and shield. A full sprite override can replace the baked appearance. Slot-specific depth masks and an equipment catalogue remain future work.
- Use lowercase biome names for 768 × 512 JPGs, with ground around the lower third. The current three scenes use a shared lighting and particle layer. Old Mines and Ashlands reuse existing art. Ashlands is still gated.
- Existing monster artwork and regional atlases supply encounter identities. Actor motion uses a single pose per class with native transforms and event-driven multi-frame effects. Future animation sheets should use one row per action, fixed pivots, 6–10 held frames per second, and the same contact points. Bespoke attack, victory and defeat pose sets are still needed.
