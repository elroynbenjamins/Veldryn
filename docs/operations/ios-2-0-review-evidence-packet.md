# Veldryn 2.0.0 — Guideline 2.1 review evidence packet

Internal checklist and draft; do not send until every statement describes the exact submitted binary and the requested attachments are present. Never store reviewer passwords, personal player data or Apple credentials in this document.

## Evidence already observed (2026-12-09)

- [Native simulator run](https://github.com/elroynbenjamins/Veldryn/actions/runs/48277496961), source `c2af1b15`: successful unsigned Release compile, simulator launch, read-only guest-entry smoke. The authenticated gameplay job was skipped.
- [PR #2438 native run](https://github.com/elroynbenjamins/Veldryn/actions/runs/48282140299): production Expo configuration check passed without Sign in with Apple. This is not signed archive entitlement verification.
- Production account deletion intake and ownership permissions were read-only verified. Hardened manual fulfillment and populated synthetic SQL rehearsal were completed; rollback-only rehearsal is not a real end-to-end account deletion.
- Production review account exists, confirmed, with a password configured and one character. Actual device login and accessible representative content still require verification.
- No physical-device recording, actual StoreKit transaction, full release approval or App Store Connect submission is asserted here.

## Recording checklist

Use a physical iPhone running the latest supported OS as requested by App Review, with the exact submitted build (or clearly identify an authorized release-equivalent build and explain any difference). Show app launch and typical flow; record only disposable QA accounts and sandbox purchases. Avoid exposing passwords, other players' private chat, real payment details, tokens or administrative controls.

1. Launch from the home screen and show the entry panel, email sign-in or guest entry, and character creation (role/class choice, name, review).
2. Show tutorial/first combat, skills and stat choices, gathering, inventory/equipment and representative dungeon gameplay. Use the progressed review account for content that is gated.
3. Show social features and the actual report/block controls, and identify support. Do not claim moderation features that cannot be demonstrated.
4. Open Account settings and online account deletion. On a disposable QA account, show confirmation and receipt, then demonstrate withdrawal or use the verified fulfillment workflow separately. Do not submit a deletion request on the reviewer account.
5. For products included in the release, use Apple sandbox purchase and restore; show the authoritative in-game benefit, subscription management and restore outcome. Record any failure, not a simulated success.
6. Verify support and privacy URLs open publicly on the physical device. In-app privacy URL is `https://elroynbenjamins.github.io/veldryn/privacy/`; website is `https://playveldryn.com/`. External web access could not independently verify either URL on 2026-12-09; this is not evidence that the URLs are down.
7. Record candidate SHA, EAS build ID, bundle ID `com.elroybenjamins.veldryn`, marketing version, build number, iPhone model and OS version with the evidence.

## Draft response — fill missing facts before sending

Thank you for reviewing Veldryn. Please find the requested details below.

**1. Screen recording:** [Attach physical-device recording and specify device, OS and build.]

**2. Application purpose and audience:** Veldryn is an idle online RPG for players who enjoy character progression and fantasy role-playing games. Players choose from different classes with distinct combat roles, develop their abilities, make stat and equipment choices, and explore different builds. The game combines idle progression with social events, cooperative dungeons, guilds and other multiplayer activities. It is designed for players who enjoy progressing at their own pace while participating in optional social content. [Ensure the App Store age rating accurately reflects the submitted content.]

**3. Access and setup:** No additional installation files are needed for the ordinary app flow. The approved iOS launch scope uses email/password and guest accounts. [Verify exact candidate and provide working demo credentials privately in App Review Information, plus tested steps to reach representative content. Do not include passwords in Git.]

**4. External services:** The game uses an online backend hosted by Supabase for authentication, game state and multiplayer services. App Store purchases use StoreKit and server-side Apple transaction verification when enabled. [Verify the complete external service and SDK list against the final binary; disclose additional applicable services and their purposes.]

**5. Regional differences:** [Confirm availability, language, content and any region-dependent functionality or restrictions before responding. Do not assume there are no differences.]

**6. Authorization:** [Confirm ownership/licenses of all included artwork, music, trademarks and other protected material; explain any applicable authorizations. Confirm whether regulated activities exist. Do not claim rights not verified.]

**7. In-app purchases:** [Include only products actually enabled and configured in the submitted build, verified by real sandbox purchase and restore.] The current source maps permanent VIP to `vip`, permanent VIP+ to `vipplus`, and the monthly Supporter subscription to `Supporter` (case-sensitive). Users manage subscriptions through the App Store. [Confirm prices/availability in App Store Connect and explain how reviewers reach the store. Explain any products omitted from the release.]

Account deletion is requested inside the app with explicit confirmation; the current UI states fulfillment within 30 days and withdrawal until deletion begins. The manual procedure is not instantaneous and must not be described as automatic. Sign in with Apple is deliberately excluded from the approved first-release scope; do not advertise it unless the actual build supports it with verified authorization revocation.

## Send gate

Complete the device recording, exact-candidate QA, reviewer login, public support/privacy URL check, and applicable purchase evidence. Remove placeholders and reconcile against the original full Guideline 2.1 message before sending. Copy the completed response into the App Review Information Notes field and respond to the reviewer in App Store Connect. Keep manual release selected if the owner wants control over public release timing. No submission is performed by this document.
