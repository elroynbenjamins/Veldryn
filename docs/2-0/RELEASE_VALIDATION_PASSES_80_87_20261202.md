# Passes 80–87: canonical Gold projection review (2026-12-02)
HOLD. Hidden review only, no live deployment.

The previous account lock commit e756626 was made on already closed #2089 after its merge. Base 6408c743 has the exact original pre-lock store/test blobs. Backport exact account-lock changes; correct the settlement contract order. #2088 and #2089 were merged into hidden #2012, not main. Latest base workflows at inspection: 25 successful, Edge parity running, Combat 2.0 skills failed. Mobile core now succeeds. No gate removed.

Implement an explicit Gold-only review mode inside the existing unmounted receipt transaction. Use verified active character and snapshot identity, existing wallet/character Gold, safe integer bounds, row locks, compare-and-set writes and revision increment. Read back each projection, reject drift, unsupported resources and parked characters. The encounter receipt is the unique settlement source; no independent credit API, no separate wallet. No implicit default, no approved policy or actual Inbox writer. Mixed grants are blocked until canonical Essence/material/XP and Inbox adapters are available. Parked character payout is explicitly not supported yet. Existing writer mode remains unchanged apart from account lock. No balance coefficients or public routing changed.

Added synthetic disposable PGlite actual SQL test (no external DB) covering three projections, revision, 16 retries, Inbox failure rollback, parked rejection, non-Gold rejection, overflow, drift. Fresh CI required; this is not yet a full real PG17 concurrency test or a representative player migration rehearsal.

Remaining: canonical account Essence ownership and material delivery policy, versioned XP curves, independent committed RNG reservation, final Edge status, downstream branch integration, full representative asset conservation and actual PostgreSQL concurrent save/reward rehearsal.
