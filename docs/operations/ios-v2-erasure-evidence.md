# Veldryn 2.0.0 account-erasure release evidence

The 1.2.0 review branch is implementation reference only. Before first iOS App Review, repeat end-to-end account erasure on the exact candidate source against authenticated staging using a disposable Apple-linked test identity. Use an authorized signed physical-iPhone installation from that source and separately verify the App Store archive's provenance; a separately signed device build is not the uploaded archive. Do not distribute TestFlight beta. Never put player identifiers, Apple tokens, credentials, or raw receipts in the repository or CI output.

Once an operator and independent reviewer have collected the record, run the offline consistency check from the repository root:

```sh
node tools/ios-v2-erasure-evidence.mjs /secure/path/receipt-index.json FULL_RELEASE_SHA EXACT_EAS_BUILD_ID REMOTE_BUILD_NUMBER
```

Supply the expected SHA, EAS store build ID and remote build number from the separately verified release record, not from the receipt index itself. The JSON packet has `schemaVersion: 1`, `marketingVersion: "2.0.0"`, `bundleIdentifier: "com.elroybenjamins.veldryn"`, the three pinned metadata fields `sourceSha`, `easBuildId`, `buildNumber` (strings), `lane: "authenticated-staging"`, `disposableAppleLinkedFixture: true`, `rehearsalRef`, `deviceBuildEvidenceRef` and `checks`. Each check object must supply `status: "passed"`, the same `rehearsalRef` and `sourceSha`, and its own distinct opaque `evidenceRef`. All references are opaque identifiers without URLs, secrets, or PII, to records kept with the reviewer.

| Check key | Independently inspect |
| --- | --- |
| `signedIphoneInAppDeletion` | Owner used in-app deletion on an authorized signed physical iPhone; same source and staging route proved. |
| `appleProviderAuthorizationRevoked` | Apple provider transport actually revoked the authorization for the staged identity; a mocked response or queued RPC does not count. |
| `sessionsRevoked` | Auth-layer verification shows prior sessions/refresh grants revoked; denial by the gameplay write fence alone does not count. |
| `authIdentityAbsent` | Actual Supabase identity removed, verified independently of the deletion request response. |
| `gameplayAndStorageErased` | Staged player data and owned storage absent or handled under the reviewed retention policy, with unrelated data unaffected. |
| `protectedWritesRejected` | Attempted protected writes during the deletion boundary were blocked. |

The checker reads only the local file, prints no receipt contents, and makes no network or data changes. It detects missing, skipped, reused and mismatched references; it does not fetch/authenticate receipts, certify actual deletion, or authorize upload. A reviewer must inspect the evidence and independently verify the staging ACL, route and provider setup. Reference CI, rollback-only checks and unsigned simulators cannot satisfy this rehearsal.

The 2.0 candidate currently keeps the Apple link path staging-only (`apps/mobile/src/online/apple-signin.ts`); the EAS guard (`apps/mobile/scripts/assert-ios-testflight.cjs`) rejects that capability on iOS production. This packet does not change those fences. Verify the exact production archive's intentionally chosen Apple authentication scope and separately review any future production enablement, independent iOS release policy, and provider/deletion wiring.
