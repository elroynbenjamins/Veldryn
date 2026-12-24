# Working prompt: next update (stability, translations, three tester-only modes)

Written 24 December 2026 from the repository, the open branches and read-only production logs.

## Goal

Ship an update that does not need a hotfix afterwards. In order of priority:

1. **Stability.** Fix what production is really reporting, and close the classes of mistake behind the recent hotfixes.
2. **Translations.** Every text already in the game is translated in all nine non-English languages.
3. **World Bosses, Party Events and Player Market** work end to end in production, visible only to accounts the owner lists.
4. **Compact, consistent UI and fewer server requests** in everything touched.

If time or risk forces a choice, a higher item wins. A mode that is not safe stays closed and is reported as not ready.

## Starting facts

- Work already done elsewhere is integrated, not rewritten: PR 2775 and `claude/serene-keller-e7rzpg` (translations), `claude/world-bosses-implementation-da56a8` (World Boss V112), and finished fixes that never reached `main`.
- Live production signals (24 h to 24 Dec 12:30 UTC): `solo_retaliation_incomplete_encounter`, `combat_tree_compile` failures on start, `SCOUTING_COMPANION_RESERVED`, copy-custody conflicts, `CPU Time exceeded`.
- Request load per day: about 100k `/auth/v1/user`, 49k `app_release_policy`, 42k `scouting/status` (p95 3.5 s), 36k `gameplay`.
- Several unmerged branches use the same migration version `20261224120000`.

## Rules

- **Production is read-only.** No migration, function deploy, secret, flag, config row or event is written to production or staging without the owner's explicit yes. Prepare each step so that it is one reviewed action.
- Push only to this session's branch. No pull request unless asked. Do not touch other people's branches.
- The server decides everything: ownership, prices, rewards, access. The client never unlocks a mode by itself.
- **Closed by default.** One allowlist mechanism for the three modes. A missing, malformed or disabled setting closes the mode for everybody. A player who is not listed gets the same answer as if the mode did not exist, and the app makes no recurring request for it.
- Gold and items are never duplicated or lost: every write is idempotent, atomic, and tested for retry, crash and two simultaneous requests.
- Never weaken, skip or delete a test to get green. A test may change only when the behaviour it describes was changed on purpose.
- Do not invent balance or economy numbers silently. Reuse the documented ones; list any new assumption for the owner.
- No personal player data in the repository, logs or reports.

## Steps

1. **Integrate** the branches above. Record the test baseline on `main` first, so old failures and new ones can be told apart.
2. **Understand** in parallel: recent hotfixes and their causes, production errors, request hot spots, and the true state of each mode.
3. **Stability.** Reproduce each production error in a test, fix the cause, keep the test. Add a cheap automatic guard for each hotfix class that can be checked by a machine.
4. **Translations.** Measure what is left after integration, fill it, and make a missing translation fail CI.
5. **Modes.** Shared gate, then per mode: schema with rollback, server, compact screen in all languages, tests on a real PostgreSQL.
6. **Review** the full diff adversarially: duplication and loss of items, access without permission, old app versions, races, request volume, small screens, long texts.
7. **Hand over** a short runbook: exact order, what each step changes, how to add a tester, how to close a mode, how to undo.

## Done means

- Type checks, unit, localization, bundle parity and database tests pass, and any remaining failure is shown to exist on `main` too.
- Each production error above is fixed with a test, or listed with its cause and why it is not fixed.
- For each mode, tests prove: a listed account can use it, another account cannot see or call it, and closing it stops writes.
- Screens were rendered and looked at on a small phone size, in English and in a long language.
- The final report separates what is verified, what is only tested locally, and what needs the owner or a real phone.
