# Pass 31C — screen-specific loading and read invalidation

Stacked on #2275; candidate only, not merged or deployed.

## Implemented
- Rankings: at most six validated pages, 20-second freshness, memory cache confined to a mounted Rankings view and authenticated viewer. Explicit refresh and 60-second foreground refresh bypass it. Clear on account switch, background and unmount. Board/page key includes account. Network reads timeout after 25 seconds; response session checked. Rankings remains unreleased.
- Chat: count-only data may be reused for 15 seconds on passive reopening, including a valid zero. Roster details are never served from count cache, and identities clear on close/background. Manual refresh bypasses cache. Late reads fenced by request ownership/account and foreground status.
- Achievements: only overlapping passive reads coalesce. No completed achievement/entitlement cache. Explicit retry fresh; generation fences invalidate in-flight reads at mutation start/completion (including ambiguous errors). Authenticated session checked; view remounts on account change. Local filtering memoized. Online Achievements remains unreleased.
- Home guild widget: GET guild-shop&section=attention-v1 returns only projection marker and readyCount. Authenticate and verify membership before reading. Legacy (non-batch) server path uses only weekly/event reward RPCs instead of eight detail RPCs, excluding unchanged membership lookup. Existing batch-enabled server keeps one batch RPC and projects only count onto wire; internal database work is unchanged in batch mode. Older server full response is validated and counted without a second HTTP request. Missing/malformed attention fails closed. Count preserves previous widget semantics, not an authorization or cap calculation; claims remain server-validated in the Hall. Home Muster read unchanged.

## Validation
Exact shared policy blob adb3984e26fe36d3ae1597b68707ba0762dd52c2 strictly compiled in isolation and 77 assertions passed on Node 22.16. Added source regressions and actual guild handler mock tests to existing suite. Full application/backend build and handler suite not run locally; generated Edge bundles untouched. No production traffic measured.

## Remaining
- Full Hall summary, construction, bank and cosmetics still use complete shop projections where needed; evaluate narrower independent sections and avoid duplicating batch reads. Do not cache guild permissions or ownership as authorization.
- Market 2.0 integration remains gated on core convergence; design bounded filtered pages and receipt-driven invalidation there, not a global cache.
- Validate native revisits, rapid screen changes, permissions/privacy, logout/account switches, pending claims and current snapshot refreshes. Benchmark real requests and compressed bytes after backend reconciliation, canonical Edge generation and staging rollout. Next 31D: realtime/subscription ownership and polling consolidation.
