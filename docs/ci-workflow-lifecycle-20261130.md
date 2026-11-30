# CI workflow lifecycle and legacy validation

This inventory records the first conservative legacy consolidation (2026-11-30). It does not authorize removal of required checks, deployments, branch deletion, or selective testing.

## Historical, manual-only definitions

| Workflow | Historical branch | Verified merged PR |
| --- | --- | --- |
| v1-0-10-aab-release-candidate.yml | release/1.0.10-aab-prep-20261115 | #1185 |
| v1-0-10-merge-conflict-diagnostics.yml | release/1.0.10-aab-prep-20261115 | #1185 |
| v1-0-11-integration-candidate.yml | release/1.0.11-clean-consolidation-20261120 | #1511 |
| branch-fixes-validation.yml | codex/2026-10-15-gameplay-fixes | #590 |
| v52-reconciliation.yml | development/v52-ui-integration | #1 |

Only the historical automatic push triggers are removed from the candidate mainline definitions; job names, conditions, permissions and commands are unchanged. Manual dispatch is retained. Historical version checks still expect their original versions. Use the appropriate historical ref if it exists. This change does not edit old branches or cancel runs already queued; workflows on old refs may retain their original triggers. Do not expect this change alone to materially reduce normal PR queue time.

## Keep active or review separately

- v1-0-9-merge-validation.yml: active focused badge/profile/weapon regression checks. Despite its name, retain automatic coverage.
- v1-0-11-final-mainline-validation.yml: PR #1560 closed without merge; retain until its staging and release coverage and required checks are reviewed. It has a version-specific metadata guard, not a generic current release gate.
- v1-0-10-reconcile-generated-edge.yml and v1-0-11-reconcile-generated-edge.yml: write-enabled historical reconciliation helpers. Do not dispatch or change without separate authorization and branch verification.
- one-time-merged-branch-cleanup.yml: write-enabled cleanup; do not modify or trigger as part of CI optimization.
- aab-release-asset-parity.yml: conditional historical release check; retain its existing check identity until branch protection is visible.
- Current mobile core, UX, backend, native, Edge parity, hidden-feature fences and event validation remain unchanged by legacy retirement.

## Lifecycle rule

New release-specific workflows should be opt-in unless they are reusable, current release gates. Before retiring a workflow, verify merged/replaced feature coverage, compare exact job names with required checks, and retain explicit diagnostics where useful. Do not delete historical refs or bypass failed checks to accelerate a merge. Benchmark actual queue and job durations separately.
