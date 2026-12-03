# iOS 1.2.0 release acceptance — scope freeze (2026-12-03)

Review-only candidate, PR #2250. Do not deploy or enable release flags from this
document. Main and live Android must retain their current behavior.

## Required user outcomes

Apple's [account deletion guidance](https://developer.apple.com/go/?id=ar-ad-support)
allows a reasonable manual or delayed completion process, with clear timing
and confirmation. It requires an easy-to-find in-app initiation option,
including for automatically created guest accounts, and actual deletion of
the account and associated personal data except justified legal retention.
A support-only or indefinite request queue is not an adequate replacement.
If Sign in with Apple is offered, the associated token revocation requirement
applies. Explain continuing subscription billing and cancellation.

This does not require every future erasure automation to ship in 1.2.0.
However, neither a simulated completion nor an unstaffed manual process is
release evidence. The following acceptance gates remain open:

1. **Account deletion completion:** choose and approve a staffed, bounded
   manual workflow or a validated automatic worker; prove actual completion
   on disposable linked AND guest accounts including personal/shared data,
   authentication, provider effects and applicable subscription guidance.
   Verify no other player's progress, purchases, rewards or shared assets
   are lost. Define disclosed completion timing, confirmation and legally
   justified retention; do not invent a retention policy.
2. **Runtime write protection:** actual authenticated gateway tests, complete
   writer coverage for the selected deletion process and safe cutover/drain.
   If a maintenance drain is used, prove enforcement and recovery before
   deleting anything. Storage may be omitted from a particular account's
   removal sequence only after independent evidence of no owned data or
   uploads; empty staging is not production evidence.
3. **Commerce:** native iOS sandbox/TestFlight purchase, restore, renewal,
   upgrade, cancellation/refund, cross-account isolation and interrupted
   settlement; verify Android Google Play behavior remains unchanged.
4. **Builds:** exact release candidate CI, including lock regressions,
   generated Edge bundle consistency, iOS signing/build and native device
   smoke tests, Android regressions, privacy/metadata and App Review access.
5. **Approval:** no release flag activation, migration, production credentials
   or publishing until the preceding gates have verified evidence and the
   actual rollout has been approved.

## Stop adding speculative launch features

Prefer finishing existing integration and acquiring real release evidence over
adding further optional worker variants. Keep the 2.0 feature work separate.
Do not infer an App Store approval from a database rehearsal. Current 52-script
managed rollback validates composition and specific synthetic cases only.
The shared-lock bootstrap fast path avoids repeated provisioning DML and
exclusive account locks on already provisioned accounts; actual HTTP latency,
concurrent load, PostgREST JWT validation and runtime deployment remain untested.
The bootstrap still makes one extra RPC per verified authentication; do not
cache authorization or remove write-time session checks to reduce that count.

CI lock tests are committed; a passing run is required before claiming
concurrency validation. No real Auth or Storage deletion has been performed.
