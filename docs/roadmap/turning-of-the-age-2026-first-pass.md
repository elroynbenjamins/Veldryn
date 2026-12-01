# Turning of the Age — 2026/27 Remembrance Festival

Status: revised owner-approved direction; foundation in development. This supersedes the original Chronicle Rite, dungeon and pre-launch teaser plan. The legacy content is intentionally not released. Do not enable the production event until the Remembrance-specific server and mobile release gates pass.

## Approved UTC schedule

- Dec 29, 2026 00:00: shop opens; personal Chronicle is sealed until reveal.
- Dec 31, 2026 00:00: freeze and reveal the 2026 account Chronicle. Statistics exclude activity on Dec 31 and later.
- Jan 5, 2027 00:00: end of festival; claim-only window begins.
- Jan 12, 2027 00:00: all vouchers expire. Chronicle remains privately accessible in Account archive.
- No New Year pre-launch teaser or pet reveal. Calendar dates may remain visible. In-event Chronicle countdown is permitted only from Dec 29 until Dec 31.

## Remembrance Shop

- One pet voucher, one companion voucher, two emote vouchers per account per season. No purchase, currency, grind, character-level gate or previous festival participation required. Accounts created before Jan 1, 2027 qualify for 2026; newly eligible accounts can redeem during the remaining window.
- 2026 eligible origins: The Veilbreak (EVT_ANNUAL_010_2026) and Frostfall (EVT_ANNUAL_012_2026), released collectibles only. Include verified drop-only, milestone, discovery and shop collectibles; exclude unreleased assets, unrelated rewards, consumables, premium-exclusive items not offered by the event, and all old Turning-specific rewards.
- Display every eligible item with its original event, art, name, rarity and details. Owned items visibly locked; choose two distinct unowned emotes. No replacement currency if a category is already complete.
- Future annual catalog should be frozen from that year's actually released event collectible lists, not inferred from planned calendar or all authored assets.
- Authoritative backend must bind account to authenticated identity, verify enabled event and UTC window, verify a season-specific reward allowlist and canonical cross-event ownership, atomically lock the account/season, decrement the appropriate entitlement and grant the canonical account-wide collectible in one transaction. Retry must be idempotent and not consume a voucher on duplicate ownership, failure or concurrent redemption. Never trust a client-supplied count, time, account ID, reward kind or grant payload.

## Adventurer's Chronicle

- Private account-bound recap aggregating all characters with server-verified records. Show account creation date, monsters defeated, ore mined, wood collected, fish caught, herbs gathered and crafting totals only when complete and trustworthy. Optional character counts and favorite activity if verifiable.
- Exclude active days for 2026. Include active days from 2027 once reliable coverage exists. Do not claim exact playtime from presence estimates, or infer idle/inactive time from missing records.
- Build an immutable annual snapshot as of 2026-12-31T00:00:00Z using timestamped authoritative records; no post-cutoff activity. Capture necessary cumulative counters at the boundary if historical records cannot reconstruct them; label partial coverage or omit incomplete metrics. Do not expose data early even through APIs. Archive per account and season with no public ranking.
- Before reveal, show sealed Chronicle, warm celestial theme and server-time countdown. No personal values or hidden payload. After reveal, show actual values or an honest pending state if snapshot settlement is delayed.

## Implementation and gates

1. Retire old teaser UI and old gameplay plan; keep existing schedule and production disabled.
2. Add reusable season and voucher policy, boundary/ownership tests (foundation; policy is not a grant implementation).
3. Audit exact eligible released collectible IDs and canonical account ownership paths; freeze server-side catalog.
4. Implement transactional account-wide entitlements, redemption receipts, authorization and concurrency/retry tests.
5. Verify historical metric sources and implement snapshot generation, private read/reveal gate, archive and missing-data behavior.
6. Build compact two-tab Event UI (Your Year / Remembrance Shop), voucher confirmation, owned locks, sealed countdown, archive entry; localize supported languages and reuse original collectible art.
7. Validate legacy event modules cannot activate: no daily/weekly tasks, currencies, dungeon, new pets/companions/emotes, community projects or shop grind. Preserve Veilbreak/Frostfall ownership and prior claims.
8. Test staging, cutoff boundaries, account switches, duplicates, simultaneous requests, replay, disabled event, future year isolation, small mobile screens and accessibility; only activate after explicit release approval.

Production schedule was verified Dec 1; do not reapply the historical schedule migration against enabled events. No production changes are part of the foundation branch.
