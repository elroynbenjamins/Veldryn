# Luxe four-collection simplification — implementation review

## Approved product contract (2026-12-09)
Active collections: Paradox Eternal, Sakura Enchantment, Draconic Dominion, Stormforged Sovereign.
Existing account-wide owner grants remain authoritative. Celestial and Abyssal are retired; preserve their historical definitions, assets and receipt compatibility. No ordinary animated collection changes.

Luxe = matching scene + frame, enhanced signature effects and themed showcase, collectible badge, animated account-wide name. Ordinary pets, titles and profile icons are independent. All six Deluxe-specific pets and their runtime artwork are retired; no grandfathered pet entitlement. Changing a pet or clearing it never disables Luxe effects. Full equip must eventually select the matching badge and name; undo must preserve later independent changes. No currency, combat, or progression benefit.

## Included first pass
- Canonical full-set plan and Edge draft preserve current pet/title instead of overwriting them.
- Full set requires owned scene/frame and verified preset/grant, not a matching pet or title.
- Core presentation tier no longer depends on pet, title, badge. Existing themed renderers reused; Sakura/Stormforged can render without bundled matching pet artwork, center identity when no pet, show ordinary selected pet if present.
- Paradox signature effects no longer require matching pet.
- Guarded SQL review candidate uses current authoritative appearance for pet/title validation, keeps existing lock/receipt/fence and expires old undo records that changed pet/title. Not a deployment migration.
- Keep existing unlocked pets as individual cosmetics, avoiding loss of prior grants. Do not add new pet grants on future Luxe collection grants when ownership migration is implemented. Historical IDs remain available for migration compatibility.
- Existing palette names and artwork retained; existing badge ownership retained.
- Source regression expectations updated for independent pet/title.

## Second pass — badge and showcase integration
- Added four-set badge mapping, authoritative equip/undo SQL candidate, matching receipt check through Edge and mobile transport, provider refresh and full-set equipped indicator tied to current matching badge. Existing three-slot profile badge shelf stays untouched; the worn single badge is the set badge.
- Undo candidate records prior/applied worn badge preferences inside the existing bounded journal, compares before restoring, validates current entitlement via service-authorized identity projection, and returns verified current effective badge on replay. Existing manual changes are preserved. No new public role privileges.
- Staging read-only inspection confirmed exact equip/undo and pet/title patch anchors plus service access to badge preference table, unlock helper and badge identity projection. Direct commerce helper was not service-accessible; corrected candidate to use identity projection instead. No staging DDL applied; actual transaction/rollback test remains outstanding.
- All four live showcase paths use shared centered identity bounds without a pet. Draconic/Paradox live paths render independently selected pets as ordinary static art; historical review paths and artwork retained. Sakura/Stormforged no longer load special pet assets for showcase. Geometry and transport test expectations updated, not yet verified by completed CI.

## Third pass — historical independent-pet rehearsal (superseded by fourth pass)
- Added a private RLS-protected pet entitlement table candidate, backfilled exclusively from active authoritative collection grants; previously revoked collections are not resurrected. Future collection grants add no pet. Private appearance projection uses verified pet IDs independently of collection CAS, self-only readback exposes own pet IDs, and public profile sanitation remains authoritative. No new client table access.
- Edge/mobile distinguish explicit independent pet IDs (including empty) from legacy server responses, preserve authorized pet IDs on collection revocation, and reject forged pet IDs. Added independent-pet wardrobe, appearance and grant regression cases.
- 2026-12-09 staging rollback rehearsal: seeded existing Paradox grant on Cathly, applied all three SQL candidates inside a transaction, verified existing pet backfill, future Draconic grant without pet, stripping spoofed pet, preserving ordinary PET_001 and gold, revocation preserving independently owned Aeon while removing its background, and no unauthorized pet rendering. Transaction rolled back; independent table absent afterward and staging active grant count returned to zero.
- Second staging rollback rehearsal: executed authoritative Paradox full-set equip, verified matching name and badge, preservation of existing pet/title, idempotent replay, authoritative undo restoring prior badge/name/scene/frame, and unchanged wallet. All assertions passed; rolled back. No persistent staging schema or production writes.
- Production read-only grant audit: four active collections, two revoked. Backfill would preserve four currently owned pets; excludes previously revoked Celestial/Abyssal. Historical tester aliases still need audit.

## Fourth pass — complete Deluxe pet retirement (owner-approved)
- Replaced independent-pet grant table/backfill with retirement-only candidate. Keep exact historical identifiers reserved for sanitation and receipt compatibility, never grant them. No grandfathered ownership.
- Deleted 23 runtime WebP files (all six known pet icons, portraits, sprites and atlases), removed static asset imports, hid pet rows and blocked old aliases. Ordinary pets and the remaining Luxe scene/frame/name/badge artwork stay intact. Retained historical review helper contracts without live pet art. Blocked historical v3 archive install to prevent resurrection.
- Production read-only audit found exactly one saved state containing any of the retired IDs, belonging to IScaredMeAHat; no other affected account. No production data was modified in this pass.
- Staging rollback rehearsal of all three updated SQL candidates: retirement removes canonical and legacy alias pet IDs from unlocks, active and other character selections, preserves ordinary PET_001, gold and retained background grants. All four active collections passed authoritative equip, badge/name readback, duplicate replay and undo; gold and independent pet/title preserved. All temporary writes and DDL rolled back.
- Source regression expectations and retained art manifests updated; new negative asset test rejects all 23 retired static references/files. Full CI has not completed; current branch diverges from main.

## Fifth pass — durable mobile undo, canonical Edge output and visual polish
- Mobile undo uses a scoped server equip receipt, dedicated authenticated Edge route and durable idempotency key. No client-supplied preimage. UI refreshes badge/name authority and consumes the receipt on confirmed undo. Existing ten-minute database journal expiry remains authoritative. Added malformed-payload and transport replay regression cases.
- Staging rollback rehearsal verified that undo restores background/frame and leaves later manually changed worn badge/name untouched, with unchanged gold. No persistent database writes.
- GitHub Actions generated canonical gameplay/coop artifacts for 08db86bfd63dca7466084e085d41ccdb0678e065. Downloaded archive and checked both SHA-256 manifest entries and archive digest. Committed gameplay blob 207622c3b675c5c68a6f52ef4c037d149023269d, exactly matching the generated artifact; coop blob already identical. Read-back confirmed. Subsequent changes were tests and profile UI only.
- Corrected HTTP gameplay fixtures to verify preserved ordinary pet/title, matching badge, receipt and undo. Updated obsolete tester pet-art assertions. Sakura/Stormforged use the same protected portrait, name, badge and guild layout as the other Luxe themes, with distinct theme colors and native motion provider. Live adapter no longer infers matching badge from scene/frame. Added shared-layout bounds and badge-projection regression tests.
- Prior CI v1.0.9 regression and UI 2.0 source contracts passed. Prior Edge parity failures were stale generated output; updated bundle is byte-identical to CI artifact, new CI required. Other previously observed failures include Dungeon handbook activity-bar source assertion and NodeNext dynamic import extensions in account.ts (scouting compile). Keep unrelated fixes outside this PR unless necessary to integrate. Device rendering not yet visually verified.

## Remaining release gates
1. Extend passing four-set staging rehearsal to badge-only undo, no previous preference row, expiry/revocation, concurrent manual edits, stale receipt replay, and existing account-erasure lock. Full-set client undo is wired to authoritative receipt; verify on device and test expiry/revocation. Version/fence the old client contract before release.
2. Convert tested retirement candidate to a deployment migration, reconcile current raw save persistence and clean the owner’s stored retired pet IDs under the existing writer fence at rollout; do not grant any replacement pet. Keep title/icon selections independently owned and selectable.
3. Visually validate the polished shared Luxe identity layout and thematic compositions; keep reduced-motion/inactive rendering, readable name/guild/badge and accessible compact fallback. Verify theme-specific signature effects on Android/iOS with and without pets.
4. Stage guarded SQL changes alongside corresponding Edge/client changes; ensure old clients cannot silently fail or overwrite independent slots. Run account-erasure fence, replay, revocation/regrant, undo, cross-account isolation and full badge/name/appearance transaction tests. Verify existing eight regular animated collections.
5. Update remaining legacy tests and run TypeScript, mobile UX, backend and staging DB tests; verify installed app on IScaredMeAHat before merge/deploy.

No production schema changes or deployment have been made by this draft. Production account grant selection was already verified in the prior ownership pass.
