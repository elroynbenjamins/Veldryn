# CI final refinement — 2026-11-30

Reviewed candidate PR #2044 at exact head 0b9d2b221a16882b2939704d91c00cbe0479b4d0. Against its original base 17d3203732df007dfe75f718b81dc2ab943c3f05, the candidate changes 31 existing workflow definitions, two test helpers and one CI lifecycle document only. No gameplay, production deployment, app source, dependency versions or database migrations are changed. Current main snapshot 71dd3cb6073b7834befc44da6cb0e27863b277d1 had no overlapping paths in the returned comparison (36 files, 39 commits ahead of original base). This is not a substitute for final mergeability and merge-result validation.

## Verified static contracts

- The committed mobile batch planner was evaluated against current main package scripts: 11 compiled checks and four direct Node commands retained in the complete UX batch; eight compiled and four direct checks in the Core batch. No pre/post hooks exist for these scripts on the inspected main snapshot.
- Current backend scripts retain the original Q-Mode compilation and ten Node assertions, with two distinct compiler configs; regional rotation still compiles the project needed by Endurance; companion test runner retains its own compiler.
- Routing remains observation only; required check and job names preserved. Historical automatic triggers removed only for five read-only definitions tied to verified merged branches. Existing old branch copies and queued runs unaffected.
- Native changes preserve fresh builds, exact artifact handoffs, emulator/simulator checks, staging-only explicit gameplay and cleanup. Candidate iOS run 46416750887 passed CocoaPods install, unsigned release simulator compile and launch; Maestro verification and full run conclusion pending at review.
- Harden the read-only merge report against skipped/neutral/unknown conclusions, changed PR merge metadata, and main moving during the report. Classification cannot remain visible-green after detecting a stale snapshot. All 22 triage assertions must pass. No merge authorization is inferred.

## Release gate remaining

Keep the exact current candidate head stable while checks are pending. The repository has auto-merge disabled, required policy is inaccessible (403), and Cloudflare Workers Builds: veldryn is failing. The full candidate suite and Android job have not completed. Investigate the actual Cloudflare log before changing build settings, rerunning or merging; do not waive failures. Recheck all current head and merge-result requirements, resolve any actual conflicts, verify approval policy, then integrate only the authorized changes. The companion readiness and benchmark branch should be reviewed separately, without retriggering active candidate runs just for documentation. Post-merge performance measurement and selective-routing enforcement are still outstanding.
