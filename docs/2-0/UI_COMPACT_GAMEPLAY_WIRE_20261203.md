# Pass 31B — compact gameplay wire v1

Stacked on Pass 31A (#2273). Private integration candidate; no production activation.

## Transport
- Default is the existing full snapshot/receipt. Both client `EXPO_PUBLIC_GAMEPLAY_COMPACT_WIRE_V1=true` and server `GAMEPLAY_COMPACT_WIRE_V1=true` are required for negotiation. Existing clients and disabled server return unmodified legacy responses.
- After authentication and full authoritative projection, a SHA-256 token identifies the account, revision and canonical JSON state (including wallet, guild and event projections). Revision alone is insufficient. New server time and receipt metadata remain in each response.
- A matching GET may return an unchanged acknowledgement; a normal successfully committed command may return a top-level section replacement/removal delta only against the exact pre-command baseline and next revision. Arrays are replaced as whole sections, not patched by index; exact instance IDs remain intact. Full response if baseline unavailable, changed, unsupported, or patch not smaller. Encoding failure is a full response fallback.
- Full original receipt is persisted and replayed; stale/conflict, special full-set, private views and admin QA paths remain unchanged. No new mutation, RPC, auth grant, schema or settlement rule.
- Client baseline is memory-only serialized wire state scoped to repository/account; never use optimistic UI state or disk snapshot as delta baseline. Reject mismatched account, version, token, unsupported delta, unsafe keys, conflicting removal and malformed payload. A failed GET decode permits one ordinary full GET; a failed POST decode leaves the durable original request pending for existing receipt recovery, never automatically resends a mutation.
- CORS includes the negotiated headers at gameplay and release gate. Diagnostics retain only aggregate request counts/known response sizes, not tokens or bodies.

## Evidence
Exact GitHub blobs for codec, encoder and isolated test copied to local Node 22.16 / TypeScript compiler. Strict isolated compilation and test execution passed. Synthetic 300-instance fixture: legacy unchanged read 35,177 UTF-8 bytes vs 259 compact; ordinary small bank/character update 35,305 bytes vs 593 compact. These are uncompressed JSON sizes, not production measurements or request count reduction. Added authenticated actual-handler mock integration to existing gameplay-load suite; full CI not executed here. The server still performs its full authoritative read/projection and hash computation; database work is not reduced by this protocol.

## Release gates
1. Reconcile backend and core, run full strict compilation, all gameplay/receipt/custody and HTTP integration tests.
2. Regenerate canonical gameplay/coop Edge bundles and verify parity, never hand-edit generated files. No generated bundle changes in this candidate.
3. Enable both opt-ins only in disposable staging; compare exact decoded state/receipt with legacy, test changes at same revision, concurrent GET/POST, reconnect/account switch, older clients, unsupported flags, slow or malformed responses, stale conflicts and ambiguous-command recovery.
4. Benchmark actual compressed bytes, server CPU/hash time, memory, latency and request counts on release devices and staging. Compare against identical baseline flows and verify no extra normal-path requests. Disable compact mode if CPU/latency regressions outweigh savings.
5. Keep flags off until native and backend acceptance. Next: screen-specific read/cache invalidation with bounded lifetimes and explicit fresh reads after writes, then realtime/polling consolidation.
