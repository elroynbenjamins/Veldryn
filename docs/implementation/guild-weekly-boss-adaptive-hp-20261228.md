# Weekly Guild Boss — more HP for guilds that clear it too easily

Target reset: **Monday 2026-12-28 00:00 UTC**. Weekly bosses only. Seasonal/event HP,
attempt caps, personal damage caps, milestones, rewards and every existing encounter
are untouched, and HP stays frozen at the encounter's first creation.

## What changed

`create_guild_pve_encounter_v2` multiplies the weekly HP base
(`greatest(75000, 40000 × active participants − 100000)`, unchanged) by a per-guild
difficulty multiplier of **1.00x–1.75x in 0.05 steps**, for weeklies starting on or
after 2026-12-28.

## How "too easily" is measured

`guild_pve_weekly_clear_pressure_v1(guild, asof)` — **attempts spent to land the
killing blow ÷ attempts the accounts that actually raided had that week**, averaged
over the guild's recent weeks.

* Pressure 1.0 — the raid needed everything it had. No change.
* Pressure 0.5 — half the raid's attempts were still unspent at the kill.
* Pressure 0.33 — the boss died on a third of the attempts available.

`guild_pve_weekly_difficulty_v1` = `clamp(1.00, 1.75, floor_to_0.05(0.85 / pressure))`.
The 0.85 keeps ~15% slack against attempts those same raiders demonstrably had, so a
raise never asks for capacity the guild has not already shown.

Attempt damage is clamped server-side to 11% of max HP per attempt and 28% lifetime,
so recorded damage cannot measure overkill — attempts spent can, and it stays
meaningful after HP moves, because the clamps scale with HP too.

## Evidence gates (HP never moves on noise)

* Only the **3 most recent finished weekly encounters within 35 days** count.
* At least **2** such weeks must exist, and **every one of them must have been
  defeated** — a single missed kill cancels the increase outright.
* The denominator counts only accounts that **attempted before the kill**, so idle
  members never inflate a guild's HP.
* Attempts after the kill are ignored.

## Self-correction

The multiplier is recomputed from history at each weekly creation; nothing is stored.
A guild that finds the raised boss harder records higher pressure and falls back
toward 1.00x on its own, as does a guild whose roster thins out. The raise and the
decay are both bounded and gradual.

## Verification

* `tools/test-guild-weekly-boss-adaptive-hp-db.mjs` — applies the real migration files
  in disposable PostgreSQL (PGlite) and checks the base case, the 1.75x cap, the 1.25x
  mid step, a strained guild at 1.00x, the failed-week and thin-evidence gates, idle
  members, stale history, the untouched 2026-12-21 week, untouched event HP, frozen HP
  and migration idempotency. Wired in
  `.github/workflows/guild-weekly-boss-adaptive-hp-validation.yml`.
* `tools/weekly-guild-boss-balance-review.{mjs,test.mjs}` — `pressure()`/`difficulty()`
  mirror of the SQL ladder, in the existing weekly balance review workflow.

## Not covered here

The client shows no reason for a guild's higher HP; Raid Hall copy explaining an
adjusted threat level would be a separate UI change.
