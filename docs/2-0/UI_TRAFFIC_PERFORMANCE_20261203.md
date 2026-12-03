# Pass 31 — performance and traffic discipline
Stacked on responsive UI #2271. Client-side candidate only. No deployment, database mutation, new RPC privilege or Edge regeneration.

## Implemented
- Online gameplay owns event registry refresh. App shell announcements are driven by confirmed account event state/server time; local-only mode retains its public polling path. Removes one 60-second online schedule loop; existing 120-second watchdog retained, and skips recently refreshed snapshots. Under continuous eligible foreground play, theoretical periodic ceiling changes from 90 to 30 event registry calls/hour (excluding initial/foreground/explicit reads and skip conditions). Not a measured overall traffic reduction.
- Existing authenticated visible_live_events RPC projects seven schedule columns and at most one row, preserving database ordering and filtering undated rows for online gameplay. Align derived claim end with SQL gameplay snapshot. Normalize null/empty/module ordering; actual event changes and crossed lifecycle boundaries still force authoritative refresh.
- Presence timers stop in background, existing 2-minute foreground cadence and 60-second guard retained. Passive guild membership requests share only overlapping requests, no completed role cache. Permission-sensitive reads stay fresh.
- Remembrance screen passive retries coalesce by scope; explicit refresh waits for older reads and starts a new read (important after a write). Scope/visit guards; foreground-only retry timers.
- Memoize item/activity artwork with stable primitive props; memoize private review derived health. Do not remove game animation.
- Extend existing opt-in in-memory Admin QA counters to direct Edge transport. Report known Content-Length bytes and coverage; no response body clone/read for diagnostics, no payload/token/ID logs, no new telemetry requests. Existing release-block response handling preserved.

## Required network contract for 2.0 integration
| Surface | Required read shape and lifetime |
| --- | --- |
| Home/header | Confirmed local account summary, no full inventory/market/guild history fetch per navigation |
| Activity/crafting | Local preview of cost/duration; one validated command when confirmed; no request per slider tick |
| Inventory/market | Paginated selected category, server-authorized filters, exact item instances; no full listing on unrelated screens |
| Chat | Active channel only; cursor/page history, bounded realtime invalidations and watchdog; no raw events as authority |
| Social | Small badge summary; roster/details only when opened; scope by account/membership |
| Combat/dungeon | Preserve deadline-aware realtime/watchdog; local replay of authoritative combat, no network per animation frame |
| Settings/cosmetics | Only selected screen details, one validated mutation; explicit fresh read after external writes |
| Recovery | Full snapshot when cold/stale/version gap, durable request ID/idempotent receipt; never drop custody fields |
Full snapshot still required by current gameplay repository. Design and validate optional versioned projections/deltas only after core reconciliation, with backwards compatibility, explicit invalidation and full-snapshot recovery. Do not omit authoritative state fields from current wire format.

## Remaining acceptance
Native release-build measurements, 15-minute idle, 15-minute gathering, quantity drags, repeated screen entry, chat and live dungeon; verify zero hidden screen traffic and stable 60 fps where supported using actual device profiler; inspect per-route request count, errors, latency, known response bytes and missing-length coverage. Compare before/after on identical scripted flows. Existing metrics exclude WebSocket frames, native purchases, and HTTP overhead; header byte counts may be encoded sizes. No claim of production savings or measured frame rate. Run full mobile compile, CI, authenticated RPC integration, account switches, event boundary/admin changes, receipt recovery, reduced-motion and device QA.
