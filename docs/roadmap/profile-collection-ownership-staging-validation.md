# Cosmetic ownership cutover: staging validation
The exact SQL draft at 6b55e5b287e93684f91d19b3a75eaaf96bc0f5ee was rehearsed on hosted staging in an explicit transaction, ending in ROLLBACK.
- All 55 standard projection tuples: owned, unowned, malformed and wrong-slot assertions passed.
- Service-role grant on a non-tester staging account: all eight standard and four retained Luxe collection IDs accepted.
- First Nightreaver grant added the exact frame, effect and both portraits, advanced revision once and preserved all unrelated state.
- Repeating the grant was a no-op; all four Luxe duplicate grants were no-ops.
- Retired Gloamward grant and authenticated direct grant attempts were rejected.
- After rollback, both the new grant function and audit table were absent.
No production writes or persistent staging grants were made.

Remaining release gates: numbered migration and generated bundle reconciliation; green focused mobile/Edge validation on the latest head; apply migration to staging and deploy matching staging Edge; authenticated grant/equip and public profile smoke on actual client; coordinated production migration/Edge deployment and compatible client availability. Verify both existing server capability flags in the target environment. Do not enable checkout or grant unowned cosmetics. Preserve historical ownership. Five retained scenes still need approved HD background assets.
