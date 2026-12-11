# Skill and Exploration capture deployment — December 11, 2026

- Exact candidates at commit `85d584fdd54b778a669be01b94e1ca82cf9b0edd`: skill-projection and skill-observation SQL combined in one transaction; scouting-capture SQL separately. Applied via hosted migration API; no duplicate automatic migration is introduced.
- Staging migration history: `20261211102034 remembrance_2026_skill_observation`, `20261211102036 remembrance_2026_scouting_capture`.
- Production history: `20261211102640 remembrance_2026_skill_observation`, `20261211102642 remembrance_2026_scouting_capture`.
- Separate recovery transactions succeeded: production 585 skill observations, 563 valid metrics (all playable accounts), 15 unique Exploration claims. Both triggers enabled, zero errors, zero frozen snapshots.
- Read-only structure preflight: all 563 playable production saves have roster/skills arrays; all 553 canonical Exploration mirrors match account ownership, scope and XP. Staging has older incomplete saves; valid projection deliberately omits stale mirrors. Rollback fixture with canonical XP=200 and mirrored legacy XP=100000 verified shared skill counted once, and stale mirror rejected.
- All six new private tables have RLS enabled and no direct SELECT access to anon, authenticated or service_role.
- No event activation, finalizer replacement, permanent rollup activation, or gameplay reward changes. Need real post-install capture monitoring, Edge reader/bundle deployment and supported client UI before new finalizer installation. Do not blanket-push candidate migration IDs already installed on hosted environments.
- Third hero gate corrected to 650 on this branch with four regression-test files. Build checks pending; do not revert the existing committed bundle's intended 650 rule.
