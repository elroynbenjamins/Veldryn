# Tutorial 2.0 — pass 7 returning players, replay and accessibility
2026-12-02 — review-only, unmounted. No gameplay, preference-storage migration, production or release changes.

## 7A — optional returning-player walkthrough
The returning-tour-review.ts projection requires committed migration evidence, coordinated release readiness, matching account/character/revision and an explicit available-topic allowlist. Fresh players, pending migration, stale evidence and release holds cannot receive the offer. Six topics cover overall/combat/class mastery levels, combat, equipment, professions, scouting and objectives. Never infer availability from an installed app version. A fresh install is not reliable proof of a new player. No mandatory popup: offer the walkthrough in existing Help & Guide, separate from the starter quest ladder. No quest reset, reward grants or progression changes.

## 7B — replay and preferences
Existing GameGuidePanel.tsx already provides searchable guides, categories, read indicators and screen-tour replay. Reuse it rather than add another help center. Versioned account-scoped preference projection separates read topics and dismissal. Dismissal removes the offer, not replay. A character switch requires fresh evidence for that character, while account preferences are retained. The host still needs durable serialized preference persistence, session isolation, guest conversion review and error recovery. Do not write to the legacy first-session preference key or treat local acknowledgement as gameplay proof.

## 7C — compact visual and accessibility review
ReturningTourReviewPopup.tsx reuses OnboardingModalShell with safe-area bounds, scrollable content, optional reduced motion and system close handling. Text is not artificially truncated; controls wrap, use accessible button roles and 48-unit minimum dimensions, progress has a numeric position and previous/next/close controls. No extra artwork or decorative modal animations. Component is unmounted and host-controlled; it does not own modal arbitration or read acknowledgements. Host should explicitly mark a topic read when requested by the player, never reset existing tutorial or grant rewards; validate actual screen-reader focus and final-step exit semantics. Integrate with existing single-popup arbitration, defer to pending activity rewards and don't force an automatic announcement. Device acceptance includes 320 logical px width, landscape, safe areas, font scaling, long localized strings, VoiceOver/TalkBack, reduced motion and Android back. These are acceptance targets, not measured passes.

## 7D — localization
returning-tour-review.ts in i18n defines the six topic title/body pairs plus four shared labels for en/de/es/nl/it/fr/ru/tr (128 strings total). Copy is draft, must match the final released vocabulary and undergo native speaker/layout QA. Only this walkthrough is localized here; the earlier starter evidence models are not yet fully connected to player-facing translated content.

## Validation
25 new regression scenarios (17 returning-tour logic/preference scenarios plus 8 language coverage checks) appended to existing first-session tutorial suite. Tests are authored, not confirmed executed. Previous head f9d95edf had four queued/in-progress validation workflows and AAB parity skipped at inspection. Require latest exact-head CI plus integrated host and real device rehearsal.

## Next
Pass 8A: connect review models to canonical authenticated state with real character, account, revision and route/recipe/receipt evidence; reconcile earlier partial passes. Pass 8B: actual nine-class first-session and migration rehearsal, localization and device tests. Do not activate from this branch. Progression foundation is now current-main #2174; Combat/Equipment/Gathering remain gated outside Tutorial. Story #2166 and Scouting #2165 are current-main hidden rebuilds, still unreleased and fail-closed.
