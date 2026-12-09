# Luxe four-collection simplification — implementation review

## Approved product contract (2026-12-09)
Active collections: Paradox Eternal, Sakura Enchantment, Draconic Dominion, Stormforged Sovereign.
Existing account-wide owner grants remain authoritative. Celestial and Abyssal are retired; preserve their historical definitions, assets and receipt compatibility. No ordinary animated collection changes.

Luxe = matching scene + frame, enhanced signature effects and themed showcase, collectible badge, animated account-wide name. Pets, titles and profile icons are independent. Changing a pet or clearing it never disables Luxe effects. Full equip must eventually select the matching badge and name; undo must preserve later independent changes. No currency, combat, or progression benefit.

## Included first pass
- Canonical full-set plan and Edge draft preserve current pet/title instead of overwriting them.
- Full set requires owned scene/frame and verified preset/grant, not a matching pet or title.
- Core presentation tier no longer depends on pet, title, badge. Existing themed renderers reused; Sakura/Stormforged can render without bundled matching pet artwork, center identity when no pet, show ordinary selected pet if present.
- Paradox signature effects no longer require matching pet.
- Guarded SQL review candidate uses current authoritative appearance for pet/title validation, keeps existing lock/receipt/fence and expires old undo records that changed pet/title. Not a deployment migration.
- Keep existing unlocked pets as individual cosmetics, avoiding loss of prior grants. Do not add new pet grants on future Luxe collection grants when ownership migration is implemented. Historical IDs remain available for migration compatibility.
- Existing palette names and artwork retained; existing badge ownership retained.
- Source regression expectations updated for independent pet/title.

## Remaining release gates (not implemented by this branch)
1. Integrate matching badge selection and readback with the authoritative full-set transaction and undo journal. Badge is an account-level selection in a separate preference store; never spoof a user session or write unverified badge IDs. Preserve independent edits and avoid overriding a later selected badge on undo. Include badge ID in receipt readback and refresh badge provider. Retain the single-badge selection rule.
2. Finish the pet entitlement migration: grandfather already-owned pets as individual entitlements, stop collection-derived pet grants for future owners, audit legacy tester aliases. Do not simply remove reserved IDs from sanitization. Keep title/icon selections independently owned and selectable.
3. Consolidate a shared Luxe showcase shell and polish pet-free Draconic/Paradox compositions; keep reduced-motion/inactive rendering, readable name/guild/badge and accessible compact fallback. Verify theme-specific signature effects on Android/iOS with and without pets.
4. Stage guarded SQL changes alongside corresponding Edge/client changes; ensure old clients cannot silently fail or overwrite independent slots. Run account-erasure fence, replay, revocation/regrant, undo, cross-account isolation and full badge/name/appearance transaction tests. Verify existing eight regular animated collections.
5. Update remaining legacy tests and run TypeScript, mobile UX, backend and staging DB tests; verify installed app on IScaredMeAHat before merge/deploy.

No production schema changes or deployment are authorized by this draft. Production account grant selection was already verified in the prior ownership pass.
