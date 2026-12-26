# Training Grounds — post-2.0.7 isolated development pass

This branch is not part of 2.0.7, production deployment, or release notes. The mobile entry is developer-only and requires explicit `EXPO_PUBLIC_TRAINING_GROUNDS_PREVIEW=true`. No signed build, backend deployment, production configuration or live player state change was made. There is no publicly activated feature.

## Working first pass

- Actual shared co-op combat engine and current authenticated saved character, equipment/copy custody, selected active skill/tree projection, companion assist and optional owned tonic from character inventory or bank. The tonic is applied to an isolated copy without consuming it. No reward, receipt, experience, achievement, playtime, progression, queue, companion mission or save mutation.
- Damage dummy HP, Armor and magical Ward controls; 30/60/120 sec; actual elapsed time and damage/DPS, direct and periodic breakdown from emitted engine events. The default legacy skill kit is explicitly labelled; Ward mode requires a selected V2 build. A target killed early ends the actual battle; no fictitious full-duration DPS.
- Survival dummy attack power, attack interval, and physical/fire/ice/shadow/arcane/nature type. Actual duration survived, HP damage, shield absorption and effective healing. No invented raw damage mitigation or overheal counters.
- Vertical arena uses approved 192px alpha WebP (`apps/mobile/assets/ui/training_grounds.webp`); dummy on top, current class at bottom. Results are not fake animations. Keep test A in screen memory and compare the same character/scenario, including owned tonic changes; no local/remote persistent results.
- New labels translated into all 11 supported languages. Build/skill names follow existing game content.

## Explicitly unfinished

Support drill with simulated allies, per-element separate resistances, exact overheal and raw-versus-mitigated trace, temporary copied gear/three skill variant/stat tree/stat editor and saved-preset selection are next phase. Only the current saved build and isolated owned tonic selection work here. No fabricated results for unavailable controls and no arbitrary client actor stats. A full future sandbox editor must validate owned equipment/companion custody and level/skill variant rules or clearly mark hypothetical stats, never feed an actual gameplay settlement. The current comparison pin is session-local and resets when leaving or switching character.

## Local/staging rehearsal only

From repository root, build a temporary isolated artifact: `node tools/build-training-grounds-preview.mjs I_UNDERSTAND_TRAINING_GROUNDS_STAGING_ONLY`. This is not a canonical deployment tool and writes only a temporary file. The entrypoint `backend/online/training-grounds-edge.ts` refuses the production project, requires exact nonproduction Supabase origin, explicit `TRAINING_GROUNDS_PREVIEW_ENABLED=true`, approved UUID account allowlist `TRAINING_GROUNDS_PREVIEW_ACCOUNTS`, and authority timestamp `TRAINING_GROUNDS_TREE_FROM_MS`. `TRAINING_GROUNDS_KEYSTONES` is separate and off by default; build refuses unavailable keystone execution rather than reporting false results. No credentials or real UUIDs are committed.

Use only an authorized staging deployment of that temporary artifact, never production; configure the matching staging app with the developer flag and sign in as an approved test account. The dedicated route is POST `/functions/v1/training-grounds/v1/run` with bounded config and current character ID only. Authenticated read service uses GET on the existing saved row and the canonical read-only selected-tree RPC, which validates account/character/revision. No canonical load RPC (which can insert a missing save), mutation RPC or live mode is reachable. Disabled or missing staging endpoint returns unavailable rather than sample DPS.
