# Veldryn 2.0 — ASO launch package

Status: draft; never publish against 1.x or submit for review before release approval.
English metadata: [en-US.json](en-US.json). The copy intentionally avoids unverified numerical claims and unreleased systems. The existing marketing/play-store-v1 pack remains untouched.

## Release verification
- Pin exact Android and iOS release source SHA and build IDs; verify all metadata against both signed builds.
- Review class roles, idle settlement, crafting, dungeons, guilds, companions, pets, regions and cosmetics against the release. Test a new account and migrated account.
- Only add nine-class, skill-tree, blueprint and Exploration 2.0 claims after corresponding authoritative features pass release acceptance. Review code evidence in docs/2-0/UI_WORLD_PROGRESSION_20261203.md, docs/2-0/UI_PASSIVE_TREE_REFINEMENT_20261203.md, tools/review-eq2-blueprint-discovery.mjs and backend/src/server/combat/v2/combined-class-mastery-balance-review.ts. Presence of review code is not proof of shipping readiness.
- Keep Player Market, Companion Trials, VIP gifting, future World Boss features and Guild Raid out of marketing until released.
- Confirm co-op dungeons are available on both platforms. Do not promise offline internet-free play, live action combat, free rewards, population, or rankings.
- Follow docs/operations/ios-direct-app-review-handoff.md and all outstanding platform policy, commerce, deletion and signed-device gates. No submission or deployment is authorized by this package.

## Creative production brief
Reuse the established deep navy/teal, warm gold, ivory text and original Veldryn wordmark. Real gameplay dominates each image; use only existing artwork or separately approved promotional illustrations. No invented UI. Keep overlays short, readable at thumbnail size, and within platform guidance. Capture from the final signed native build; use the existing apps/mobile/src/dev/StoreCaptureReview.tsx and marketing/play-store-v1 tooling as reference for controlled fixture and cropping, not as evidence of native release behavior. Use fictional names and staged social content; no personal data.

| Order | Headline | Required release capture |
| --- | --- | --- |
| 1 | Idle Progress. Real Adventure. | Character overview with active idle activity and equipment |
| 2 | Build Your Own Hero | Class selection with roles |
| 3 | Conquer Dungeons Together | Actual party combat, Tank/Damage/Support visible |
| 4 | Master Your Abilities | Final approved ability and stat trees |
| 5 | Gather. Craft. Upgrade. | Real skills and crafting screens |
| 6 | Discover Powerful Loot | Equipment 2.0, actual affixes and recipes |
| 7 | Explore a Fantasy Realm | Exploration 2.0, real unlocked routes |
| 8 | Adventure Together | Guild projects, fictional roster |
| 9 (iOS) | Collect Loyal Companions | Companion collection and pets |
| 10 (iOS) | Make Your Hero Unique | Profile customization |

If any 2.0-only screen is not ready, defer the asset or use an accurate evergreen feature; do not mock it as shipping gameplay.

Deliverables: Android 8 x 1080x1920 RGB PNG/JPEG screenshots, 1024x500 feature graphic, 512x512 icon; iOS up to 10 native-sized screenshots per required device family, including 1320x2868 for supported 6.9-inch portrait capture, and 1024x1024 icon. Confirm current device-size requirements in the consoles, including iPad if supported. Preserve originals and record build, fixture, crop, dimensions and license/provenance in a manifest. Check text legibility, safe areas, localization, screenshot authenticity and platform acceptance. Existing feature graphic may serve as fallback only after confirming artwork and brand remain appropriate. Trailer: 20–30 seconds of real gameplay, opening with hero and combat, then crafting and group play; avoid fictional interfaces.

## Experiment plan
- Baseline first; retain current icon. Compare hero-first and dungeon-first creatives, one variable at a time, via Play Store listing experiments and Apple Product Page Optimization (eligible creative assets only).
- Do not interpret low-traffic tests as statistically conclusive. Predefine metric, allocation, minimum detectable effect and duration; record sample counts and uncertainty.
- Prioritize English; localize store copy and screenshot text in Spanish, German, French, Portuguese and other locales only when game language support and acquisition evidence justify it.
- Keyword hypotheses: idle MMORPG, idle RPG, AFK RPG, online idle RPG, multiplayer idle RPG, pixel art RPG, idle crafting RPG. No measured volume or rank data yet. Similarweb connected but credit limit returned 403; do not retry or buy a plan automatically.
- Competitors: IdleMMO, Idle Clans, SimpleMMO, Melvor Idle; review real listing assets, not competitor trademark insertion.

## Measurement and reviews
- Export 28-day pre-launch baseline from Play Console (store visitors, acquisitions, conversion by traffic source and country, search terms where available). Apple baseline begins at launch; use App Analytics impressions, product page views, first-time downloads and conversion with platform definitions.
- Compare weekly and 28-day windows; distinguish first-time acquisitions from reinstalls and device metrics from account metrics. Join to privacy-safe aggregated onboarding, tutorial completion, first boss, first dungeon and D1/D7/D30 retention by install cohort when instrumentation supports it. Do not invent attribution.
- Keep daily growth reporting distinct from store acquisitions. Avoid sensitive player identifiers and unnecessary event data.
- Search for existing native review implementation before changing dependencies. Default-branch code search for requestReview found unrelated moderation usage; expo-store-review search found no result, not proof of absence. Verify package and Account Rate action before implementing.
- Proposed native review eligibility: at least three active days and meaningful progression (first completed dungeon or comparable achievement), no blocking modal, no repeated immediate prompts, no rating-based gating, no incentives. Use official native API and its limits, retain manual Rate action, test both platforms; never track whether the OS displayed a prompt as a confirmed review.
- No analytics or native review code changed by this package.

## Console handoff
1. Validate metadata character limits: Play title 30, short description 80, full description 4000, release notes 500; Apple name/subtitle 30 each, keywords 100 bytes (ASCII here), promo 170, description 4000. Recheck after edits.
2. Upload final approved assets and copy to draft 2.0 listings. Confirm privacy disclosures, age rating, IAP, device support, support URL and account deletion against the actual build.
3. Nominate the iOS debut for App Store editorial consideration if eligible; describe independent development and authentic released features only.
4. Obtain release approval before publishing Google Play changes or submitting for Apple review. Choose manual release where appropriate.
5. Record the approved metadata snapshot and build IDs, then monitor conversion and retention after launch.

## Official guidance
- Google Play metadata: https://support.google.com/googleplay/android-developer/answer/9859152
- Google Play preview assets: https://support.google.com/googleplay/android-developer/answer/9866151
- Apple product page: https://developer.apple.com/app-store/product-page/
- Apple screenshot sizes: https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/
- Apple product page optimization: https://developer.apple.com/app-store/product-page-optimization/
