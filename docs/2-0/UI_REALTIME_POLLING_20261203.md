# Pass 31D — realtime and polling ownership

Stacked on #2279. Candidate only, no deployment.

## Implemented
- Existing per-account/channel shared chat cache and subscription remain the sole owner. Ignore repeated identical SUBSCRIBED status callbacks; reconnect after a real disconnect still catches up. Preserve 350 ms insert batching, 15 s fallback and 60 s subscribed watchdog.
- Suspend dormant/background feeds, clear timers and stop queued history rereads. Already-dispatched request may finish; interrupted work or invalidation marks a catch-up for next activation. A rapid resume joins existing read and requests one serial catch-up, not a parallel read. Block filtering/local revision and logout disposal remain intact. Watchdog schedules from the settled read after realtime invalidations.
- Party provider remains mounted for authenticated gameplay. A passive chat reopen can reuse a confirmed projection for up to five seconds, or join an in-flight read without queuing a duplicate. Forced post-action refresh remains fresh. Invalidate reuse on error/account change/background. Preserve 30 s joined and 120 s idle polling.
- Badge and party queued follow-ups stop while backgrounded; resume uses existing immediate authoritative refresh. Dependent guild badge reads and social RPC fallback are fenced by foreground/account ownership.
- Recruitment already had foreground and browse-only visibility; retain it and add synchronous foreground guards for late recruitment/chat timer callbacks. Existing live dungeon chat cadence stays five seconds. Co-op status changes may shorten, but never postpone, an already scheduled watchdog. Existing combat, decision, reward and command cadence unchanged.
- Foreground tasks ignore late callbacks even before listener cleanup.

## Validation
Exact cache blob 0dee28a0cdeb138632423f8452f586829a9fd6ff compiled with TypeScript 5.8.3 strict, Node 22.16 local harness passed 26 assertions (shared reads, catch-up, blocking, failures, logout, suspended queued requests, rapid resume). Extended existing chat cache and React lifecycle suites and co-op watchdog regression; whole React harness and full CI not executed here. No actual network traffic or battery measurements.

## Remaining
Profile real WebSocket subscriptions and traffic on native devices. The Supabase client already owns a shared transport; this pass does not replace Postgres change payloads with broadcast or change RLS, nor reduce live vote timing. A minimal authorized invalidation channel or cursor-based live dungeon chat would require a separately verified server contract. Do not remove watchdog/reconnect fallback or raw-message authorization. Pass 31E: exact-head build, reconcile failing contracts, regenerate canonical Edge bundles, run request-budget and actual staging/device comparisons; then final release acceptance.
