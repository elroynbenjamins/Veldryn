# World Boss V113: remaining public-release concurrency gate

V113 uses the existing World Boss reservation, freeze and settlement cycle. It
checks interactive dungeon occupancy again under the locked save row in the
reservation transaction. Personal tonic debits are atomic with that reservation;
ordinary idle activities and companion missions remain independent.

**Do not treat this as reciprocal cross-mode exclusion.** The inherited V112
flow commits the World Boss reservation before the detached fight is played and
settled. A Q-mode / interactive dungeon admission that begins after that commit
can lock the save `FOR SHARE` but currently does not reciprocally read or reject
an existing World Boss reservation. A repeat of the same World Boss request
intentionally continues its reserved attempt, even if the save or other mode
changed after reservation. This is a separate public-release concurrency gate,
not a failure of selected-bag tonic ownership or V113 replay idempotency.

Keep the existing release/tester gates unchanged until the cross-mode admission
contract is resolved and verified. Do not introduce an unbounded shared busy
flag: a correct solution must define both admission directions, lock order,
reservation lifetime, worker crash/recovery and release, and must not block
ordinary idle activities or exploration. No such lock or migration is introduced
by the V113 UI/tonic/replay draft.

Before public activation, exercise genuinely concurrent PostgreSQL connections
for both start orderings, the interval after World Boss reservation commit and
before settlement, duplicate/retried requests, failed worker release, and
account-level cleanup. Verify that only authorized admission occurs, no player
is stranded, and inventory, refund, attempts, and saved activities retain exact
custody. The existing disposable PGlite runtime proves SQL/state semantics on a
single connection; it does not prove this concurrency gate. Physical iOS and
Android device checks of the updated presentation are also still required.
