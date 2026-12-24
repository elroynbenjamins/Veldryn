# Manual account deletion procedure

For iOS 2.0 and Android 2.0. The app lets a signed-in player (including a guest) request deletion under
Settings → Data & Privacy → Online account deletion. The app promises: **the account and its data are
deleted within 30 days of the request, and the request can be withdrawn until deletion starts.**
Nothing deletes accounts automatically. This procedure is how each request is fulfilled.

Who runs it: the owner, in the Supabase SQL editor of the production project.
How often: check for requests at least once a week, so no request waits longer than 30 days.
`node tools/check-deletion-requests.mjs` (section 1) does that check and flags anything approaching
the deadline.

## 1. Find open requests

Run this from the repository root:

```
node tools/check-deletion-requests.mjs
```

It lists every open request with the days it has waited and the days left of the 30-day promise, and
exits non-zero when one is overdue or within a week of its deadline. Add `--staging` for the staging
project. It only reads; it never deletes. Equivalent raw query, if the CLI is unavailable:

```sql
select account_id, request_id, status, requested_at, now() - requested_at as waiting
from private.online_account_deletion_requests_v1
where status in ('pending_review','reviewing','erasure_blocked')
order by requested_at;
```

A request is authentic by construction: only the signed-in owner of the account can create it, with a
typed confirmation and a live session. No further identity check is needed. Do not delete an account on
the strength of an email or a chat message; ask the player to submit the request in the app.

Wait at least 7 days after `requested_at` before deleting, so a player who changes their mind can
withdraw. A withdrawn request has status `cancelled` and must not be acted on.

## 2. Delete the account

Open [account-deletion-manual-procedure.sql](account-deletion-manual-procedure.sql), paste the account ID and current request ID on the marked line and run the whole script. It is a single transaction: either the account is
completely deleted or nothing changes.

Before execution, arrange a maintenance window and quiesce gameplay/social/background writers; the script takes short, fail-closed locks but does not prove complete cross-service writer fencing. Never operate on a real account without a verified current request.

What it does, in order:

1. Locks the current pending request, checks the exact request ID and seven-day withdrawal window, and refuses Apple-linked accounts or accounts with a separate erasure job. Acquires the Apple commerce serialization gate when installed.
2. Refuses in the cases of section 3.
3. For finished co-op runs the account started with other players, moves "started by" to another member
   so those players keep the run and their reward records.
4. Explicitly removes the target account's guild membership, account/device settings and profile showcase records (these may lack Auth foreign keys), event dungeon completions and Apple purchase records (bindings, transactions, subscription snapshots, stored notifications).
4a. Removes the account's World Boss records where that schema exists (Sigil wallet, ranking rows, replays, frozen parties, undelivered rewards, per-event record). They have no link to the sign-in record, so nothing else would remove them; the residual scan of step 6 covers that schema too. Checked on an embedded database on 2026-12-23 (`backend/tests/world-boss-account-deletion-v110.mjs`), not yet on staging.
5. Deletes the Auth user; declared foreign keys remove or detach dependent rows according to their constraints. Do not assume that all other data cascades.
6. Verifies Auth/session/identity absence and scans direct Auth foreign keys, conventionally named account UUID columns and storage ownership for residuals. Any match rolls back the transaction for developer review. This scan does not prove absence from arbitrary JSON/text, indirect identifiers, external services or backups; review those separately. Never silently waive shared, market, security or financial retention cases.

There are no file storage buckets on production, so there are no files to remove.

## 3. When the script stops

| Message | Meaning | What to do |
|---|---|---|
| `ACCOUNT_NOT_FOUND` | Wrong ID, or already deleted. | Check the ID. |
| `NO_OPEN_DELETION_REQUEST` | No pending request; it was withdrawn or already under separate review. | Do not delete; reconcile current status. |
| `REQUEST_CHANGED` | The request was replaced. | Refresh the queue and use the exact current request ID only. |
| `WITHDRAWAL_WINDOW_ACTIVE` | Seven days have not elapsed. | Wait until eligible. |
| `APPLE_AUTH_REVOCATION_REQUIRED` | The account uses Sign in with Apple. | Complete and verify the provider revocation workflow; never bypass the guard. |
| `APPLE_SERIAL_GATE_MISSING` / `ERASURE_JOB_EXISTS` | Commerce locking or a separate erasure job requires reconciliation. | Escalate to a developer; never bypass the guard. |
| `ACCOUNT_OWNS_A_GUILD` | Deleting would leave a guild without an owner. | Ask the player to hand over or disband the guild in the game, then run the script again. If the player does not respond, decide who takes the guild; this needs a developer. |
| `UNFINISHED_SHARED_COOP_RUN` | Other players are in a co-op run this account started. | Run the script again a day later. |
| `STAFF_ACCOUNT` | A staff or operator account with audit history. | Not handled here. Needs a developer. |
| `RESIDUAL_ACCOUNT_REFERENCE` / `AUTH_REFERENCE_REMAINS` / `STORAGE_REFERENCE_REMAINS` | A residual account reference remains. | The deletion has rolled back. Review the named dependency and its retention/shared-state policy; never blindly delete other players' records. |
| Any other error | Something this procedure did not foresee. Nothing was changed. | Keep the message and ask a developer. Do not remove checks from the script. |

If a request cannot be completed within 30 days, tell the player why before the deadline.

## 3a. The blocking cases and the default for each (owner decisions)

These are the records that stop or distort a plain account deletion. Each default below is what the
script does today. The owner approved these defaults on 2026-12-06; they remain the owner's to change.

| Case | What a plain delete would do | Recommended default |
|---|---|---|
| Guild ownership (`guilds.owner_account_id`) | Fail: a guild cannot lose its owner. | Refuse. The player hands over or disbands the guild first. Only 3 guilds exist on production today. |
| Co-op runs the account started (`expedition_runs.created_by`, cascade) | Delete the whole run, including other players' membership and reward records. | Finished runs with other players: hand "started by" to the earliest other member, so nothing of theirs is lost. Unfinished shared runs: refuse and retry a day later. Solo runs: deleted with the account. |
| Event dungeon completions (`event_dungeon_completions_v1.account_id`) | Fail. | Delete the account's own completion rows; they are personal progress. |
| Gift campaigns (`reward_gift_campaigns_v1.actor_id`) | Fail. Only staff create campaigns. | Refuse as a staff account; campaign history is an audit record. |
| Support and operations records (`ops_support_cases.created_by/assigned_to`, `ops_support_notes.created_by`, `ops_alerts`, `ops_remote_config*`, `ops_reset_definitions`) | Fail. These name the staff member who acted. | Refuse as a staff account. A player's own support cases (`ops_support_cases.account_id`) are deleted with the account. |
| Player Market (`private.market_*`, once installed) | Fail: trades must not disappear for the other player. | Hand over what other players bought from this account, then delete all its listings, deliveries and trades. Stops with `market_disabled` while the emergency stop is on (end it first), and with `MARKET_BUYER_STORAGE_FULL` when goods this account sold cannot be handed to the buyer: ask him to make room, or wait. |
| Apple purchase records (once hosted) | Fail: bindings and projection block deletion. | Delete the account's Apple rows. Apple keeps its own purchase records; ours tie a purchase to this account and have no use without it. |

## 4. Afterwards

- The request row disappears with the account, so the list in section 1 is the to-do list.
- Notify the player when deletion completes using an available verified contact or an agreed privacy-safe support channel. Do not require support contact to initiate deletion. For guests without a contact channel, record completion against the request ID and make confirmation available via privacy support. Do not retain email addresses in an operational deletion log.
- Keep a minimal private completion record (request ID, completion date and outcome), with restricted access and a documented retention period.
- Store subscriptions are not cancelled by deletion. The app tells the player to cancel in the App Store
  or Google Play; Apple and Google keep their own purchase records.
- A deleted player who signs up again starts empty. Past Apple purchases cannot be restored to the new
  account, because each purchase is tied to the deleted account.

## 5. What has and has not been verified

- The script was run on staging on 2026-12-06 against a non-existent account with a rollback: every
  statement is valid there. The unmodified script correctly refused with `ACCOUNT_NOT_FOUND`.
- On 2026-12-09 the exact hardened procedure successfully erased a synthetic guest and its request on hosted staging inside a rolled-back transaction. The exact guard rejected too-early, stale-ID and cancelled requests. No fixture survived. This is SQL rehearsal evidence, not a real signed-in device or populated-account deletion test.
- A subsequent populated staging SQL rehearsal on 2026-12-09 found that the original procedure left a guild membership behind. The revised procedure explicitly removes it and performs a fail-closed residual scan. Rehearsal passed with two synthetic characters, a guild, leader and member; the target character and membership were removed while the other account, character, gold, guild and leadership remained. Rollback left no fixtures behind. This does not cover every gameplay subsystem, actual device sessions or signed StoreKit purchases.
- **No real account has been deleted with it yet.** Before the first production use, delete one
  disposable staging account that has a character, a guild membership and a sandbox Apple purchase, and
  confirm the player can no longer sign in (step 9 of the sandbox test script).
- Foreign keys were read from production on 2026-12-06: 172 cascade, 20 set to empty, 11 block. Of the 11
  blocking ones, only guild ownership and event dungeon completions concern ordinary players; the rest
  are staff tables. New tables added later may add blockers; the script then stops safely.
- The owner confirmed on 2026-12-06: 30 days, the 7-day wait, and handing a finished co-op run to another
  member.
