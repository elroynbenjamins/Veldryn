# Merge readiness and CI queue discipline

This read-only companion to the CI efficiency proposal intentionally does not modify branch protection, approve a PR, rerun jobs, push to a feature branch, or merge. Run with Node 22 and a read-only GitHub token:

```sh
node tools/report-pr-merge-readiness.mjs --self-test
node tools/report-pr-merge-readiness.mjs
node tools/report-pr-merge-readiness.mjs 2044 2006
```

The default report inspects non-draft main-targeting PRs, retrieves all latest check runs and commit statuses for each exact head, rechecks PR metadata and the main snapshot, and groups repeated failures. Skipped/neutral checks are reported separately, never counted as successes. A visible-green report is not permission to merge: inspect branch/ruleset requirements, approvals, required check identities and merge-result freshness separately.

## Integration order

1. Prioritize event-critical fixes, current-release regressions and production performance fixes over hidden 2.0 review branches; retain draft and stacked branches until independently approved for integration.
2. Finish a coherent change set, then push once. Do not push another cosmetic/refinement commit just to trigger CI. Prefer fixing a confirmed failure over rebasing or rerunning all jobs blindly.
3. Keep the current head while checks are running. Update against main only when conflict, required freshness, or a verified dependency requires it. After any update, validate the new head and merge result.
4. Investigate common external failures centrally before retrying many PRs. Never ignore a failing check merely because it also fails on other PRs. Preserve native smoke, release fences and security/migration checks.
5. Auto-merge only if the repository permits it, the required checks and approval policy are verified, and the user has authorized the exact scope. Do not weaken protections or bypass gates to save time.

Snapshot on 2026-11-30: repository auto-merge was disabled; branch-protection read returned HTTP 403. All nine non-draft main-targeting PR heads had the same failing Cloudflare Workers check. The cause was not visible in the GitHub check summary. Inspect the Cloudflare build logs and build configuration before changing anything. PR #2044 had an active iOS run; this companion was prepared on a separate branch to avoid superseding it.
