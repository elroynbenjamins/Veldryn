# Permanent Chronicle rollup staging installation — Dec 11, 2026

Exact candidate files from 6db8a7f70eafb13f6733ab6be821ff13d2bd0538 installed via hosted migration API:
- 20261211104328 chronicle_stats_rollup_v1
- 20261211104329 chronicle_online_adapter_v1
- 20261211104332 chronicle_rollup_scheduler_inactive_v1

Readback: raw/daily/monthly tables installed, exception queue installed, cron registered but inactive, no ingress trigger attached. No production rollup installation.

Synthetic rollback-only performance sample: 10,000 old source records and one hot record, three additive metrics, one synthetic account, 16 bounded compaction calls in one transaction. All 10,001 receipt identities represented in the sum; exact metric object conservation. 10,000 old rows reduced to one monthly row; one hot row retained. Elapsed 84.1 ms for compaction loop plus after-read; not a production benchmark or multi-session latency guarantee. Verified rollback of raw/daily/monthly rows, synthetic account and watermark changes; scheduler remains inactive.

New exact reconciliation candidate resolves only an exception whose account, source receipt ID, original settlement time and metric object exactly match an existing counted raw receipt. Rollback test passed: identical duplicate resolved once, changed identity remains pending, no aggregate mutation, unresolved exception blocks cleanup, no authenticated execute permission. No auto-resolution of revision resets. Candidate is not installed yet.

Release gate: exact-head bundle generation/TypeScript checks were still queued. No old artifact promoted. New extended finalizer with dungeon totals was rehearsed but not installed, because the production reader must understand the new keys first. Existing 2026 capture and reveal schedule unchanged. Production dungeon count 1,736, zero new dungeon settlements since install, zero errors. Remaining: real settlement failure/source expiry recovery, revision reset procedure, multi-session lock tests, production-compatible reader, finalizer, and enable rollup only after verification.
