# Luxe 2.0.1 cutover checklist (2026-12-09)

The four active production collection grants already exist for the owner. Do not grant again or turn on commerce. Production still has the old pet/title validation and lacks atomic worn-badge readback. The four exact source candidates below were applied inside a staging transaction and rolled back. All four equips, preserved independent pet/title, matching badge/name, duplicate replay, undo and wallet invariance passed on an existing staging fixture. No permanent staging DDL or data writes.

Additional rollback rehearsal on the same staging fixture passed missing prior badge preference, badge-only equip/undo, stale equip replay preserving a later manual badge selection, expired undo rejection and wallet invariance. Additional rollback rehearsal passed stale revision rejection, grant revocation, stale equip replay sanitation (scene/frame/name/badge), revoked undo and new equip rejection and wallet invariance. Simultaneous transactions and erasure-lock concurrency remain separate checks.

## Assembly
`node tools/assemble-luxe-four-set-authority.mjs --check` validates the pinned four reviewed SQL Git blob hashes.
`node tools/assemble-luxe-four-set-authority.mjs --emit` produces one review transaction. It contains the private cleanup helper, not a call to clean any account. Do not rewrite migration history or apply the output as an untracked permanent change; generate a new migration with the installed CLI after verification.

## Release gate (not an automatic deployment)
1. Confirm production old RPC fingerprints/ACLs and candidate anchors, rollback source and maintenance fence. Production source capture must remain local or private, never upload to the public repository. Existing gameplay Edge source retrieval via connector failed. Establish exact current source or a private backup through the operator path.
2. Run remaining staging concurrent transactions and erasure-lock checks; repeat the passed badge/undo/replay assertions against the release schema. Verify exact canonical Edge generated source and complete regression suite.
3. Enforce old-client compatibility or maintenance fence before any schema transition. Do not enable a new client or Edge against the old pet-dependent authority. Do not push unrelated migration drift.
4. Apply the exact reviewed SQL in one transaction through migration tooling; deploy matching canonical gameplay bundle and check service flags with the operator; keep purchase flags off. Do not perform a full-set equip on the owner's behalf.
5. Under the established writer fence, re-audit exact retired pet fields and affected account count; invoke scoped private cleanup only for the verified owner after compatibility checks. Verify expected state/revision, no other saved mutations, idempotency, and no retired IDs in live saves.
6. Owner verifies all four sets in the installed production 2.0.1 build: wardrobe, Quick Equip, badge/name, relaunch, undo, alternate ordinary pet, public profile on second account. Verify reduced motion and physical-device performance. Do not publish products or event currency.

The deployment workflow is manual and broad; do not dispatch its migrations-on path simply to apply this one correction. No live flags or deployment are changed by this assembly.
