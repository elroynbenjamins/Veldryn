# CI benchmark baseline — 2026-11-30

Read-only GitHub Actions measurements. All timestamps UTC. Queue = first actual job started_at minus workflow created_at; job runtime = job completed_at minus job started_at. Do not use run_started_at as a proxy for runner allocation (it equalled created_at in these runs). Successful single-job samples selected from the latest successful run listing; iOS staging gameplay was intentionally skipped. Not a random or comprehensive sample.

| Workflow | Run ID | Created | Actual job start | Job completion | Queue | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| Mobile Core | 46403330857 | 10:47:51 | 12:20:41 | 12:24:51 | 92m50s | 4m10s |
| Mobile Core | 46402881503 | 10:44:59 | 12:07:13 | 12:11:32 | 82m14s | 4m19s |
| Mobile UX | 46403562629 | 10:49:24 | 12:21:50 | 12:25:20 | 92m26s | 3m30s |
| Mobile UX | 46403330678 | 10:47:51 | 12:19:57 | 12:23:36 | 92m06s | 3m39s |
| Q-Mode | 46404111758 | 10:53:02 | 12:24:48 | 12:27:39 | 91m46s | 2m51s |
| Q-Mode | 46404069620 | 10:52:45 | 12:23:27 | 12:26:17 | 90m42s | 2m50s |
| iOS native | 46403562404 | 10:49:23 | 10:50:23 | 11:18:54 | 1m00s | 28m31s |

Linux samples spent roughly 95–97% of elapsed time waiting. Queue pressure is the priority, not eliminating assertions. Earlier snapshot: 904 queued, 381 in progress; current snapshot: 245 queued, 383 in progress (pending states excluded; runs are not runner slots). Not a causal comparison because PR #2044 is unmerged. The completed-run listing includes many cancelled superseded runs on PR #2044; do not treat cancelled runs as successful benchmarks. Frequent pushes can still restart current validation.

## Candidate iOS run (in progress)

Run 46416750887, PR #2044 head 0b9d2b221a16882b2939704d91c00cbe0479b4d0. Created 12:14:47, actual job started 12:15:44. Completed steps: pnpm install 13s (baseline 6s), CocoaPods install 2m17s (baseline 2m41s), simulator compilation 9m15s (baseline 10m46s). Simulator launch/Maestro and complete job outcome were not yet available. Cache restore step completed but hit/miss and cache save are not verified; no causation inferred from a single pair. Android and Linux candidate runs still pending/queued.

## Post-merge comparison protocol

Compare at least five successful first-attempt runs per workflow on comparable runner platform, event, dependency hash and workload. Record p50/p90 queue and job durations separately, runner-minutes (sum jobs), cancelled/superseded counts, cache hit/miss, failure rates and selected-test counts. Report sample sizes, include pending runs separately, and do not infer savings from cancelled runs or changes in background demand. Verify all routing decisions against full checks before enabling focused execution. Keep current PR head stable while checks are running; only update if required by branch policy, conflicts or confirmed fixes.

## Shared external check

All nine observed non-draft main-targeting PRs showed failed Workers Builds: veldryn. GitHub check summary did not expose actual logs. Main wrangler.jsonc invokes bash website/build-assets.sh and serves ./website. Verified all eight referenced asset paths exist and have nonzero size on main commit 31a99a89d70822df90f3262d92d4ae988ff52d92. This rules out missing/empty source assets on that snapshot only; does not establish build cause. Existing Cloudflare Pages inspection workflow is not the Workers Builds log source. Inspect Workers & Pages > veldryn > Builds and the build log, then verify root directory, build/deploy commands and build watch paths; do not change production settings or waive required checks without evidence and authorization.
