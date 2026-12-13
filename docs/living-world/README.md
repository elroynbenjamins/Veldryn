# Veldryn Living World preview

The Android test app installs as **Veldryn Living** (`com.elroybenjamins.veldryn.living`). Its manifest removes network and billing permissions, backups and the production URI handler. It uses a debug signature and an offline save. No account login is needed. The package is for local evaluation only.

## Try it

1. Transfer `Veldryn-Living.apk` to an Android ARM64 phone and open it. With USB debugging already enabled, `adb install -r Veldryn-Living.apk` also works.
2. On a fresh installation, Rowan starts a hunt in Ironwood Forest. Watch the health bars, ability row, hit reactions and reward totals. Expand **Combat details** for the latest skill cues and narration. The pause icon turns off scene motion only. The hunt continues.
3. **Change** opens the regional navigator. **Food · Collect** opens the existing activity dashboard. Use Character for equipment and stats, Skills for professions and class options, and Inventory for storage and item actions. Home remains a separate shortcut in the existing navigation.
4. To reset this sample, clear **Veldryn Living** storage only. That deletes its local progress. Do not clear the main game's data.

The fixture uses the default level 10 Wayfinder selection from the server catalogue, compiled once with `completeUnlockedSkillSlotsV2` and `compileGameplayCompactSkillsV2`. Only the first hunt has that frozen selection. Subsequent local hunts can use the legacy technique. No client-side skill compiler or changes to combat math are included. Network-only features are unavailable.

## Build and validate

Use the repository's pinned mobile dependencies and Android SDK. On Windows, use a short checkout path, the hoisted pnpm layout and the checked-in expo-iap patch. From apps/mobile, run `pwsh -NoProfile -File scripts/living-preview.ps1`. The script selects the preview manifest with the Gradle property `livingPreview`, disables Expo dotenv loading and server gameplay, validates package identity, launcher and permissions, then copies the APK to the mobile directory. Use only this script for the Android preview. No EAS upload, release submission or migrations are required.

Run `node ../../tools/run-mobile-core-tests.mjs --match living-preview` for the one-minute replay test. This measures projection CPU time on the host. It cannot measure native frame pacing, memory or battery consumption.

## Rendering and art

The live surfaces share HuntingPreview and the existing foreground replay store. Combat resolution and offline settlement remain in the game core. The 750 ms projection interval can coalesce hits. Only observed events trigger effects. Direct casts use non-periodic hit timestamps and support skills use projected deadlines when available. A circular arrow marks the authored duration when there is no reliable countdown. Empty slots indicate missing selections.

React Native Animated and the existing stepped PixelFx sheets support the current transforms, transparency and particles on both native platforms. A separate Skia canvas or Reanimated runtime would add native dependencies and build work without replacing the existing projection. Reassess after device profiling or when moving to articulated animations. Regional images are static bundled resources, decoded on demand by Image. No per-frame texture downloads or independent combat timers are used.

- The 576 × 576 transparent heroes.png atlas contains nine 192 × 192 cells in row-major order. See the typed class map in LivingScene.tsx. Keep boots at the lower edge, a dark outline, upper-left lighting and a right-facing three-quarter pose. A typical head occupies about one quarter of a cell. Leave effects outside the base sprite.
- Render at 84, 104 or 122 logical pixels according to the surface. Normalized slot anchors cover helmet, armor, weapon and shield. A full sprite override can replace the baked appearance. Slot-specific depth masks and an equipment catalogue remain future work.
- Use lowercase biome names for 768 × 512 JPGs, with ground around the lower third. The current three scenes use a shared lighting and particle layer. Old Mines and Ashlands reuse existing art. Ashlands is still gated.
- Existing monster artwork and regional atlases supply encounter identities. Actor motion uses a single pose per class with native transforms and event-driven multi-frame effects. Future animation sheets should use one row per action, fixed pivots, 6–10 held frames per second, and the same contact points. Bespoke attack, victory and defeat pose sets are still needed.
