# Legacy equipment artwork retirement — 2026-12-11

Production read-only audit: 586 saved game states; 1,620 V33 catalogue pieces; 268 IDs referenced in saves, profiles, presets or normalized custody; 1,352 not referenced. Of 94 static legacy sheets, 64 were candidates before checking acquisition. T1–T5 legacy recipes remain in the canonical recipe registry and the shared forge start path accepts them. Four saves have seven reserved V33 jobs (all T1); do not remove their recipe definitions or invalidate claims. Pending jobs must be included in the eventual ownership audit, as recipe IDs are not exact item IDs.

## Phase 1

- Unregister and remove four unreleased T6/T7 WebPs (250,104 raw bytes). No T6/T7 save, profile, preset or reserved job references found. Preserve all item and recipe definitions and EQ2 artwork.
- Prevent old V33 set recipes from reopening the legacy picker, generic crafting browser or recipe codex; hide retired recipe sources from working-toward navigation. The Workshop remains the equipment entry point.
- Existing queued jobs, inventory and gear remain unchanged. No database or Edge deployment.

## Merge gates / follow-up

This is a draft pending CI and review. Before deleting the other candidate sheets: enforce server-side rejection of **new** V33 craft reservations across all entry points while preserving existing claims and cancellations; update historical tests to use fixture-only legacy starts or EQ2 recipes; verify production deployment and supported client versions. Re-run the production audit with queued output IDs, reward sources, historical restore and shared asset references. Do not remove assets still used by a pending craft or new acquisition path. Re-measure native package savings (raw WebP sizes are not AAB/IPA size). Remove unreachable legacy set-browser implementation and historical UI tests after equivalent Workshop coverage. 
