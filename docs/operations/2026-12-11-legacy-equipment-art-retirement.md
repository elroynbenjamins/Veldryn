# Legacy equipment artwork retirement — 2026-12-11

Production read-only audit: 586 saved game states; 1,620 V33 catalogue pieces; 268 IDs referenced in saves, profiles, presets or normalized custody; 1,352 not referenced. Of 94 static legacy sheets, 64 were candidates before checking acquisition. T1–T5 legacy recipes remain in the canonical recipe registry and the shared forge start path accepts them. Four saves have seven reserved V33 jobs (all T1); do not remove their recipe definitions or invalidate claims. Pending jobs must be included in the eventual ownership audit, as recipe IDs are not exact item IDs.

## Phase 1

- Unregister and remove four unreleased T6/T7 WebPs (250,104 raw bytes). No T6/T7 save, profile, preset or reserved job references found. Preserve all item and recipe definitions and EQ2 artwork.
- Prevent old V33 set recipes from reopening the legacy picker, generic crafting browser or recipe codex; hide retired recipe sources from working-toward navigation. The Workshop remains the equipment entry point.
- Existing queued jobs, inventory and gear remain unchanged. No database or Edge deployment.

## Merge gates / follow-up

This is a draft pending CI and review. Before deleting the other candidate sheets: enforce server-side rejection of **new** V33 craft reservations across all entry points while preserving existing claims and cancellations; update historical tests to use fixture-only legacy starts or EQ2 recipes; verify production deployment and supported client versions. Re-run the production audit with queued output IDs, reward sources, historical restore and shared asset references. Do not remove assets still used by a pending craft or new acquisition path. Re-measure native package savings (raw WebP sizes are not AAB/IPA size). Remove unreachable legacy set-browser implementation and historical UI tests after equivalent Workshop coverage. 

## Phase 2 — acquisition boundary

The shared public command executor (used by backend/online/gameplay.ts) now rejects all CRAFT_V33_T[1-9][PX] recipe IDs before new craft reservation or prerequisite processing. The app local craft entrypoint uses the same fence. The underlying historical recipe and reservation helpers remain intact for pre-cutover fixtures and claim/cancel compatibility; they are not public command entrypoints. Tests cover every V33 recipe ID, atomic rejection of batch/prerequisite requests, existing job claim and cancellation, and a real EQ2 public craft. CI and production Edge bundle regeneration/deployment remain necessary before the other sheets may be deleted. No change to production data.

The seven pending jobs map to T1_013, T1_018, and T1_025, all among the retained artwork sets. Recheck after the server fence is deployed; do not rely on the initial snapshot.

## Phase 3 — generated bundle and refreshed audit

The four-hunk gameplay Edge diff from CI run 48780524039 was applied exactly to the existing generated file; output length matches the canonical regenerated candidate (3,480,285 characters). No manual logic divergence. Subsequent CI is required to verify byte parity. Production re-audit including reserved job output IDs found 269 referenced catalogue IDs in 586 saves, with 60 remaining candidate sheets and 30 retained. Candidate/retention manifest is in `2026-12-11-legacy-equipment-art-candidates.json`. Item Inspect now excludes retired recipe sources and ingredient uses, and legacy gear no longer presents a crafting path in Quick Inspect. The historical planner helper remains for compatibility tests and claim summaries. Do not remove the remaining assets until the reservation fence is deployed and a final audit completes. The earlier premium showcase assertion mismatch (26 vs 14) is unrelated and remains a CI blocker.
