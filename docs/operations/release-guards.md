# Release guards

Each guard exists because the mistake behind it reached players once. Run them from the
repository root after `pnpm --dir backend install` and `pnpm --dir apps/mobile install`.
Every script marked * also has `--self-test`, which proves that it still catches the mistake.

| Guard | Mistake it stops | Command |
| --- | --- | --- |
| Edge bundle check * | A function imports something its shared file does not export and dies at start. | `node tools/check-edge-functions-bundle.mjs` |
| Bundle parity | A changed game rule is missing from the committed bundle, so production keeps the old one. | `node tools/verify-gameplay-edge.mjs`, `node tools/verify-choice-edge.mjs`, `node tools/build-world-boss-edge.mjs --check` |
| Migration rewrites * | A new migration replaces a function from an old copy and undoes a later fix, as happened to the co-op gem rate. Also double or too old versions. | `node tools/check-migration-rewrites.mjs --base origin/main` |
| Migration replay * | A migration does not apply. | `node tools/replay-migrations-pglite.mjs` |
| Database functions exist * | The app or a server function calls a database function that is not there or that players may not call. | `node tools/check-rpc-exists.mjs` |
| Production drift * | Production code was changed by hand and the next migration overwrites or breaks it. | `node tools/check-production-drift.mjs` |
| Hooks lint | A React hook after an early return crashes a screen. | `pnpm --dir apps/mobile lint` |
| Merge gate | Any of the above, a type error or a failing test is merged. | runs by itself on every pull request |
| Deployment | A commit without a green merge gate, or only a part of the game functions, is deployed. | GitHub, Actions, *Deploy Supabase (manual)* |

The scouting function has no committed bundle, so only its build is checked.

## When a guard refuses your migration

* *Rewrites a patched function*: start from the current body (production, or the replayed
  database), keep what the later migrations changed, and name the last one in the file:
  `-- rebased-on: 20261224130614`. Better still, patch only the lines you need.
* *Does not apply*: fix the migration. `tools/replay-known-unreplayable.json` is only for old
  files that needed a production state nobody can rebuild.
* *Database function missing*: add the migration. If the mode is still closed, name its gate in
  `tools/rpc-not-released.json` and remove the entry when the mode opens.
* *Not later than the newest migration*: give it a later version. Only a file that production has
  already run keeps its production version, with the first line
  `-- Already applied in production as version <version>.`

## Production drift

The check compares hashes of functions, policies, triggers and grants with
`tools/production-functions.json`. It never reads player data. Two ways to run it:

1. In the Supabase SQL editor run `tools/production-snapshot.sql`, export the result as JSON, then
   `node tools/check-production-drift.mjs --export <file>`.
2. Set `VELDRYN_READONLY_DATABASE_URL` and run it without options. For the daily run, store the
   same value in GitHub: Settings, Secrets and variables, Actions, New repository secret. Use a role
   that can only read the catalogue, never the `postgres` password:

   ```sql
   create role drift_reader login password '<long random password>' connection limit 2;
   alter role drift_reader set default_transaction_read_only=on;
   grant usage on schema supabase_migrations, extensions to drift_reader;
   grant select (version,name) on supabase_migrations.schema_migrations to drift_reader;
   ```

Without the secret the daily run ends green and says that it was skipped. After you have reviewed
a reported difference, record the new state with `--write` and commit the file.

## Switch on the merge gate (owner, once)

Do this after `merge-gate` has been green on `main` at least once; before that GitHub does not
offer it in the list.

1. GitHub, the repository, **Settings**, **Rules**, **Rulesets**, **New ruleset**, **New branch ruleset**.
2. Ruleset name `main`. Enforcement status **Active**. Leave the bypass list empty.
3. Target branches, **Add target**, **Include default branch**.
4. Tick **Restrict deletions** and **Block force pushes**.
5. Tick **Require a pull request before merging**. Required approvals 0 is enough if you work alone.
6. Tick **Require status checks to pass**, then **Require branches to be up to date before merging**.
   **Add checks**, type `merge-gate`, choose the entry with source **GitHub Actions**. Add no other check.
7. **Create**.

To undo it, open the ruleset and set the enforcement status to **Disabled**.

From then on nobody pushes to `main` directly, workflows included. Stale bundles are rebuilt on the
branch: Actions, *Rebuild shared gameplay Edge bundles*, **Run workflow**, choose the branch. GitHub
starts no checks for that commit, so run *Merge gate* on the branch afterwards or push once more.

## The red Cloudflare check

`Workers Builds: veldryn` fails on every pull request. It does not come from this repository's
workflows and is not part of the merge gate; do not add it as a required check. A check that is always
red teaches people to ignore red. In the Cloudflare dashboard: **Workers & Pages**, **veldryn**,
**Settings**, **Build**. Either correct the build settings there or choose **Disconnect** for the Git repository.

## Emergency

*Deploy Supabase (manual)* accepts an `emergency_reason` (at least 15 characters) instead of a green
merge gate. The reason, the commit and the hash of every bundle are shown in the run summary.
