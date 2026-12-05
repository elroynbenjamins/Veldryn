# Apple payment / account-erasure integration (review only)

Release hold: do not deploy, enable checkout, activate account deletion or provision LOGIN roles from these candidates.

## Canonical dependency order

The Apple branch and erasure branch (#2201, head fec09737a02f4a94640ba2a8838d0a8856b2f6b9) contain byte-identical shared gate SQL (blob 555ed7a42f4a5eba06e182b4a480c6d5e38ac7e2). Keep **one** gate definition. The trusted erasure begin function is copied byte-for-byte from that head (blob 9f67147ff3c01d51c284acc0548a46dbfc9287e2).

The disposable integration fixture compiles, in order:
1. Synthetic Auth, intake/fence and source entitlement tables. These are fixture tables, not production migrations.
2. apple-erasure-serialization-gate-candidate.sql and account-erasure-begin-candidate.sql.
3. Apple permanent ledger and subscription settlement; existing source-aware badge functions.
4. Notification inbox and queue/receipt definitions.
5. Supporter atomic notification function, permanent atomic notification function.
6. Permanent writer grants (creates shared inert lock columns), Supporter writer grants.
7. Queue grants, receipt recovery function and grants.
8. Ingress/reader grants and executor preflight.

The gate must be provisioned by a trusted account lifecycle; absent gate or fence fails closed. Trusted erasure begin may seed a missing gate and must retain it through fence/job COMMIT. Notifications, preflight, recovery, settlement and the approved erasure transition share the same gate. Owner reads are only advisory snapshots; settlement rechecks the fence. Existing queue tasks may still be leased after fencing, but no payment writer can settle them and they must not be requeued automatically.

## Integration coverage

The fixture uses the actual trusted erasure begin function rather than manually toggling a fence, with pending request, valid session, short-lived one-use approval and blocked job. Checks failed approval rollback, idempotent approval replay, independent account isolation, both actual restricted payment writer denials after deletion begins, preflight denial, owner lookup denial, receipt recovery denial, and unchanged Apple ledger/receipt counts, projection and Supporter badge progression. Existing renewal, grace, refund and receipt-only recovery cases remain intact. Role names remain NOLOGIN placeholders.

## Remaining release blockers

- The Apple branch is not a full merge of #1452/#2201. The erasure intake migration, full worker, Auth revocation and UI must be reconciled with current main and current release flags; no blind overwrite of diverged branches.
- Interactive permanent checkout and subscription session helper currently take a fence-row lock directly. Consolidate the interactive transaction paths under the same gate-first ordering and validate real concurrent sessions before release. Audit all direct Auth deletion paths and gate provisioning/cleanup; the gate's restrictive FK deliberately blocks uncoordinated Auth deletion.
- The badge checkpoint is currently a SECURITY DEFINER with a broad trusted internal owner in the fixture. Audit the deployed function owner, existing Google/promo/source callers, and revoke only inappropriate grants. The integration does not prove that every production badge writer respects erasure.
- Canonical production migration, explicit default ACLs, schema exposure, role membership, actual credentials and restricted role connections, trusted Apple verifier hosting, independent signed provider/Sandbox device tests, signed release build and App Store submission are still outstanding.
- The combined fixture is rollback-only and sequential. Existing independent race tests remain; a real multi-connection race using all restricted writer identities and the trusted begin function is still required.

No production data or secrets were accessed. No migration or destructive action was executed.
